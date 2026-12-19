/* =========================================================
   Travel Bird · 云端同步与账号 UI
   ---------------------------------------------------------
   - 登录/注册（邮箱密码）、会话保持、邮箱确认提示
   - 登录后把 profiles / user_birds / friendships /
     invites / postcards / badges 同步到现有界面
   - Supabase 未配置或连接失败时，完全保持本地体验
   ========================================================= */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var SB = window.TB_SB || null;
  var DATA = null;

  var ui = {
    mode: 'login',
    busy: false,
    error: '',
    notice: '',
    email: '',
    profile: null,
    badges: [],
    userBadges: {},
    badgesLoading: false,
    badgesLoaded: false
  };

  var pendingInviteToken = '';
  var pullPromise = null;
  var bootPulled = false;
  var lastAuthUid = '';

  function resetUserUi() {
    ui.profile = null;
    ui.userBadges = {};
    ui.badges = [];
    ui.badgesLoading = false;
    ui.badgesLoaded = false;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function nowSec() { return Math.floor(Date.now() / 1000); }
  function unix(ts) {
    var t = new Date(ts || 0).getTime();
    return isNaN(t) ? nowSec() : Math.floor(t / 1000);
  }

  function fmtErr(e) {
    var msg = (e && (e.message || e.error_description)) || String(e || '');
    if (/Invalid login credentials/i.test(msg)) { return '邮箱或密码不对，再检查一下。'; }
    if (/Email not confirmed/i.test(msg)) { return '邮箱还没确认：请去注册邮箱点确认链接，再回来登录。'; }
    if (/User already registered/i.test(msg)) { return '这个邮箱已经注册过了，直接登录试试。'; }
    if (/Password should be at least/i.test(msg)) { return '密码太短了，至少 6 位。'; }
    if (/email rate limit|over_email_send_rate_limit/i.test(msg)) {
      return '确认邮件发送太频繁（Supabase 免费邮件限制约 2 封/小时），请稍后再试；也可以在后台临时关闭邮箱确认。';
    }
    if (/rate limit|too many/i.test(msg)) { return '操作太频繁，等一会儿再试。'; }
    if (/AUTH_REQUIRED/i.test(msg)) { return '请先登录。'; }
    if (/INVITE_NOT_FOUND/i.test(msg)) { return '邀请不存在或链接不对。'; }
    if (/INVITE_EXPIRED/i.test(msg)) { return '这条邀请已经过期。'; }
    if (/INVITE_NOT_PENDING/i.test(msg)) { return '这条邀请已经被接受过或已失效。'; }
    if (/CANNOT_ACCEPT_OWN_INVITE/i.test(msg)) { return '这是你自己发出的邀请。'; }
    if (/PROFILE_NOT_FOUND/i.test(msg)) { return '账号资料还没建好，刷新页面再试。'; }
    if (/UNSUPPORTED_IMAGE_TYPE/i.test(msg)) { return '只支持 JPG / PNG / WebP / GIF 图片。'; }
    if (/IMAGE_TOO_LARGE/i.test(msg)) { return '图片超过 5MB，请压缩后再上传。'; }
    if (/UPLOAD_NETWORK/i.test(msg)) { return '图片上传网络中断，请重试。'; }
    if (/UPLOAD_FAILED/i.test(msg)) { return '图片上传失败，请重试。'; }
    if (/OFFLINE/i.test(msg)) { return '云服务暂时连不上，已回到本地模式。'; }
    return msg || '操作失败，请稍后再试。';
  }

  function isRemoteUser() {
    return !!(SB && SB.isRemote && SB.isRemote() && SB.user);
  }

  /* =========================================================
     账号入口
     ========================================================= */
  function nicknameOf() {
    var p = ui.profile || {};
    if (p.nickname) { return p.nickname; }
    if (SB && SB.user && SB.user.email) { return SB.user.email.split('@')[0]; }
    return '';
  }

  // 云端状态统一口径：区分「未登录」「连接中」「网络断开」「服务不可用」
  function cloudStatus() {
    if (!SB || !SB.configured) {
      return {
        key: 'unconfigured', face: '本', label: '本地',
        text: '未配置云端 · 本地模式', tip: '未配置云端，当前使用本地数据'
      };
    }
    var st = SB.state || (SB.mode === 'remote' ? 'remote' : (SB.ready ? 'error' : 'connecting'));
    if (st === 'remote') {
      return { key: 'remote', face: '登', label: '登录', text: '云端已连接 · 未登录', tip: '登录后同步到云端' };
    }
    if (st === 'connecting') {
      return { key: 'connecting', face: '…', label: '连接中', text: '正在连接云端…', tip: '正在连接云端，请稍等…' };
    }
    if (st === 'offline') {
      return { key: 'offline', face: '离', label: '离线', text: '网络已断开 · 本地模式', tip: '当前网络断开，联网后会自动重连云端' };
    }
    return { key: 'error', face: '重', label: '重连', text: '云端连接超时 · 本地模式', tip: '云端连接超时，打开账号面板可以重试' };
  }

  function updatePill() {
    var face = $('#tb-account-face');
    var label = $('#tb-account-label');
    var btn = $('#tb-account');
    if (!face || !label) { return; }
    if (SB && SB.user) {
      var name = nicknameOf();
      var avatar = (ui.profile && ui.profile.avatar_url) || '';
      face.innerHTML = avatar
        ? '<img src="' + esc(avatar) + '" alt="">'
        : esc((name || '我').slice(0, 1));
      label.textContent = name || '我的账号';
      if (btn) { btn.title = (SB.user.email || '') + ' · 已连接云端'; }
      return;
    }
    var cs = cloudStatus();
    face.textContent = cs.face;
    label.textContent = cs.label;
    if (btn) { btn.title = cs.tip; }
  }

  /* =========================================================
     账号弹窗
     ========================================================= */
  function openAccount(mode, notice) {
    ui.mode = mode === 'register' ? 'register' : 'login';
    ui.error = '';
    ui.notice = notice || '';
    renderAccount();
    var modal = $('#account-modal');
    if (modal) { modal.hidden = false; }
  }

  function renderAccount() {
    var body = $('#account-body');
    if (!body) { return; }
    var eyebrow = $('#account-eyebrow');
    var title = $('#account-title');
    var sub = $('#account-sub');
    if (SB && SB.user) {
      if (eyebrow) { eyebrow.textContent = 'ACCOUNT · 我的账号'; }
      if (title) { title.textContent = '我的账号'; }
      if (sub) { sub.textContent = '资料会保存到云端；旅币和徽章由服务端维护，这里只读展示。'; }
      renderProfile(body);
    } else {
      if (eyebrow) { eyebrow.textContent = 'ACCOUNT · 账号'; }
      if (title) { title.textContent = ui.mode === 'register' ? '注册 Travel Bird' : '登录 Travel Bird'; }
      if (sub) { sub.textContent = '登录后会把你的小鸟、好朋鸟和明信片保存到云端；不登录也可以先随便逛逛。'; }
      renderAuth(body);
    }
    updatePill();
  }

  function modeChip() {
    var cs = cloudStatus();
    var cls = cs.key === 'remote' ? '' : (cs.key === 'connecting' ? ' is-connecting' : ' is-local');
    return '<div class="account-mode-chip' + cls + '"><i></i>' + esc(cs.text) + '</div>';
  }

  function retryButtonHTML() {
    var cs = cloudStatus();
    if (cs.key !== 'error' && cs.key !== 'offline') { return ''; }
    return '<button class="account-retry" id="account-retry-cloud" type="button">重试连接</button>';
  }

  async function retryCloud() {
    if (!SB || !SB.retry) { return; }
    ui.error = '';
    ui.notice = '正在重试连接云端…';
    renderAccount();
    await SB.retry();
    if (SB.isRemote()) {
      if (SB.user) {
        ui.notice = '云端已重新连接，账号已恢复。';
        await pullAll();
      } else {
        ui.notice = '云端已连接，可以登录或注册了。';
      }
    } else {
      ui.notice = '';
      ui.error = SB.state === 'offline'
        ? '网络还没恢复，联网后会自动重连。'
        : '这次仍然没连上云端，稍后会自动再试，也可以再点一次「重试连接」。';
    }
    renderAccount();
  }

  function renderAuth(body) {
    var isReg = ui.mode === 'register';
    var status = '';
    if (ui.error) { status = '<div class="account-status is-error" role="alert">' + esc(ui.error) + '</div>'; }
    else if (ui.notice) { status = '<div class="account-status is-ok" role="status">' + esc(ui.notice) + '</div>'; }
    else { status = '<div class="account-status" role="status"></div>'; }

    body.innerHTML =
      '<div class="account-tabs" role="group" aria-label="登录或注册">' +
      '<button type="button" data-account-mode="login" class="' + (isReg ? '' : 'is-active') + '">登录</button>' +
      '<button type="button" data-account-mode="register" class="' + (isReg ? 'is-active' : '') + '">注册</button>' +
      '</div>' +
      '<form class="account-form" id="account-form" novalidate>' +
      '<label>邮箱<input id="account-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" value="' + esc(ui.email || '') + (ui.busy ? ' disabled' : '') + '"></label>' +
      '<label>密码<input id="account-password" name="password" type="password" autocomplete="' + (isReg ? 'new-password' : 'current-password') + '" placeholder="至少 6 位"' + (ui.busy ? ' disabled' : '') + '></label>' +
      (isReg ? '<label>昵称<input id="account-nickname" name="nickname" type="text" maxlength="40" placeholder="旅鸟"' + (ui.busy ? ' disabled' : '') + '></label>' : '') +
      status +
      '<button class="btn btn-primary" id="account-submit" type="submit"' + (ui.busy ? ' disabled' : '') + '>' +
      (ui.busy ? '处理中…' : (isReg ? '注册' : '登录')) + '</button>' +
      '</form>' +
      '<p class="account-note">邮箱确认目前是开启的：注册成功后要去邮箱点确认链接，再回来登录。没收到的话，先看看垃圾邮件或稍等一分钟再试。</p>' +
      '<div class="account-actions">' + modeChip() + retryButtonHTML() + '</div>';
  }

  function regionOptions(selected) {
    var list = window.REGIONS || [];
    var out = '<option value="">未设置</option>';
    list.forEach(function (r) {
      out += '<option value="' + esc(r.id) + '"' + (r.id === selected ? ' selected' : '') + '>' + esc(r.name) + '</option>';
    });
    return out;
  }

  function renderProfile(body) {
    var p = ui.profile || {};
    var name = nicknameOf();
    var avatar = p.avatar_url || '';
    var email = (SB && SB.user && SB.user.email) || '';

    if (!ui.badgesLoaded && !ui.badgesLoading) { loadBadges(); }

    var badgeHTML = ui.badges.length
      ? ui.badges.map(function (b) {
        var owned = !!ui.userBadges[b.id];
        var art = b.icon_url
          ? '<img src="' + esc(b.icon_url) + '" alt="">'
          : (b.bird_type
            ? '<img src="assets/images/birds/' + esc(b.bird_type) + '_front.webp" alt="" loading="lazy" decoding="async">'
            : esc(String(b.name || '✦').slice(0, 1)));
        return '<button class="account-badge' + (owned ? '' : ' is-locked') + '" type="button" data-badge-open="' + esc(b.id) + '" aria-label="查看' + esc(b.name || b.id) + '徽章详情">' +
          '<i>' + art + '</i>' +
          '<div><b>' + esc(b.name || b.id) + '</b>' +
          '<small>' + (owned ? '已获得' : '未获得') + '</small></div></button>';
      }).join('')
      : '<div class="account-badge is-locked"><i>…</i><div><b>徽章加载中</b><small>来自 badges 表</small></div></div>';

    body.innerHTML =
      '<div class="account-profile-head">' +
      '<span class="account-avatar">' + (avatar ? '<img src="' + esc(avatar) + '" alt="">' : esc((name || '我').slice(0, 1))) + '</span>' +
      '<div><b>' + esc(name || '旅行者') + '</b><small>' + esc(email) + '</small></div>' +
      '</div>' +
      '<form class="account-form" id="account-profile-form" novalidate>' +
      '<label>昵称<input id="account-prof-nickname" type="text" maxlength="40" value="' + esc(p.nickname || '') + '" placeholder="旅鸟"></label>' +
      '<label>头像图片地址<input id="account-prof-avatar" type="url" value="' + esc(avatar) + '" placeholder="https://…（可留空）"></label>' +
      '<label>常驻城市<select id="account-prof-city">' + regionOptions(p.home_city || '') + '</select></label>' +
      '<div class="account-status' + (ui.error ? ' is-error' : '') + '" id="account-prof-status">' + esc(ui.error || '') + '</div>' +
      '<button class="btn btn-primary" id="account-save" type="submit"' + (ui.busy ? ' disabled' : '') + '>' + (ui.busy ? '保存中…' : '保存资料') + '</button>' +
      '</form>' +
      '<div class="account-badges"><h3>我的徽章 · 只读 · 点击查看</h3><div class="account-badge-list">' + badgeHTML + '</div></div>' +
      '<div class="account-actions"><button class="account-signout" id="account-signout" type="button">退出登录</button>' + modeChip() + '</div>';
  }

  async function loadBadges() {
    if (!SB || !SB.isRemote()) { ui.badgesLoaded = true; return; }
    var badgeUid = SB.user && SB.user.id;
    if (!badgeUid) { ui.badgesLoaded = true; return; }
    ui.badgesLoading = true;
    try {
      var badges = await SB.fetchBadges();
      var mine = await SB.fetchUserBadges();
      if (!SB.user || SB.user.id !== badgeUid) { return; }
      // 账号面板只展示小鸟徽章；城市徽章由打卡 / 漫游 / 赠予数据驱动
      ui.badges = (badges || []).filter(function (b) { return b.category === 'bird'; });
      ui.userBadges = {};
      (mine || []).forEach(function (row) {
        ui.userBadges[row.badge_id] = { awardedAt: row.awarded_at || '' };
      });
    } catch (e) {
      console.warn('[TB_SYNC] 徽章读取失败', e);
    }
    if (!SB.user || SB.user.id !== badgeUid) { return; }
    ui.badgesLoading = false;
    ui.badgesLoaded = true;
    if (SB.user && !$('#account-modal').hidden) { renderAccount(); }
  }

  async function handleAuthSubmit(form) {
    if (!SB || !SB.isRemote()) {
      var st = SB && SB.state;
      if (st === 'connecting') {
        ui.error = '正在连接云端，等一两秒再点一次就好。';
      } else if (st === 'offline') {
        ui.error = '网络似乎断开了，本地模式照常可用；联网后会自动重连云端。';
      } else if (st === 'unconfigured') {
        ui.error = '这个站点没有配置云端账号，暂时不能登录。';
      } else {
        ui.error = '这次没连上云端（超时），已自动重试；也可以点下方「重试连接」马上再试。';
      }
      renderAccount();
      return;
    }
    var email = ($('#account-email') && $('#account-email').value || '').trim();
    var password = ($('#account-password') && $('#account-password').value || '');
    var nickname = ($('#account-nickname') && $('#account-nickname').value || '').trim();
    ui.email = email;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      ui.error = '填一个正确的邮箱地址吧。';
      renderAccount();
      return;
    }
    if (password.length < 6) {
      ui.error = '密码至少 6 位。';
      renderAccount();
      return;
    }
    ui.busy = true;
    ui.error = '';
    ui.notice = '';
    renderAccount();
    try {
      if (ui.mode === 'register') {
        var res = await SB.signUp(email, password, nickname || '旅鸟');
        if (res.needsConfirm) {
          ui.busy = false;
          ui.mode = 'login';
          ui.notice = '注册成功！确认邮件已发到 ' + email + '，请先点邮件里的确认链接，再回来这里登录。';
          renderAccount();
          return;
        }
        await pullAll();
        ui.busy = false;
        closeAccount();
        toast('注册成功，已经登录并同步到云端');
      } else {
        await SB.signIn(email, password);
        await pullAll();
        ui.busy = false;
        closeAccount();
        toast('已登录，云端数据已同步');
        if (pendingInviteToken) { acceptInvite(pendingInviteToken); }
      }
    } catch (e) {
      ui.busy = false;
      ui.error = fmtErr(e);
      renderAccount();
    }
  }

  async function handleProfileSave(form) {
    var nickname = ($('#account-prof-nickname') && $('#account-prof-nickname').value || '').trim();
    var avatar = ($('#account-prof-avatar') && $('#account-prof-avatar').value || '').trim();
    var city = ($('#account-prof-city') && $('#account-prof-city').value || '');
    var status = $('#account-prof-status');
    if (nickname.length > 40) {
      if (status) { status.textContent = '昵称最多 40 个字。'; status.className = 'account-status is-error'; }
      return;
    }
    if (!SB || !SB.user) { return; }
    ui.busy = true;
    ui.error = '';
    renderAccount();
    try {
      var patch = {
        nickname: nickname || '旅鸟',
        avatar_url: avatar || null,
        home_city: city || null
      };
      var saved = await SB.updateProfile(patch);
      ui.profile = saved || Object.assign({}, ui.profile, patch);
      if (DATA) { DATA.applyProfileLocal(patch); }
      ui.busy = false;
      renderAccount();
      toast('资料已保存到云端');
    } catch (e) {
      ui.busy = false;
      ui.error = fmtErr(e);
      renderAccount();
    }
  }

  async function handleSignOut() {
    if (!SB) { return; }
    try { await SB.signOut(); } catch (e) { console.warn('[TB_SYNC] 退出登录失败', e); }
    resetTravelState();
    lastAuthUid = '';
    resetUserUi();
    if (DATA) { DATA.clearRemote(); }
    closeAccount();
    updatePill();
    toast('已退出登录，回到本地模式');
  }

  function closeAccount() {
    var modal = $('#account-modal');
    if (modal) { modal.hidden = true; }
  }

  /* =========================================================
     远端 → 本地映射
     ========================================================= */
  async function mapFriendships(friendships) {
    var me = SB.user && SB.user.id;
    if (!me || !friendships.length) { return { friendRequests: [], outgoingRequests: [] }; }
    var others = [];
    friendships.forEach(function (f) {
      var other = f.requester_id === me ? f.addressee_id : f.requester_id;
      if (other && others.indexOf(other) < 0) { others.push(other); }
    });
    var profiles = [];
    try { profiles = await SB.fetchPublicProfiles(others); } catch (e) { console.warn('[TB_SYNC] 好友资料读取失败', e); }
    var pmap = {};
    (profiles || []).forEach(function (p) { pmap[p.id] = p; });

    var friendRequests = [];
    var outgoingRequests = [];
    friendships.forEach(function (f) {
      var incoming = f.addressee_id === me;
      var otherId = incoming ? f.requester_id : f.addressee_id;
      var prof = pmap[otherId] || {};
      var name = prof.nickname || '旅友';
      var item = {
        id: f.id,
        fromId: otherId,
        toId: otherId,
        direction: incoming ? 'incoming' : 'outgoing',
        status: f.status,
        name: name,
        cityId: prof.home_city || 'beijing',
        birdType: prof.current_bird_type || 'bluejay',
        birdName: '',
        initial: name.slice(0, 1),
        color: '#5c6ac4',
        message: f.message || '',
        ts: unix(f.created_at),
        acceptedAt: f.responded_at ? unix(f.responded_at) : 0,
        remote: true
      };
      if (f.status === 'accepted') {
        // 已通过的关系双方都放进好友列表，用于动态可见性
        item.fromId = otherId;
        friendRequests.push(item);
      } else if (incoming) {
        friendRequests.push(item);
      } else {
        outgoingRequests.push({
          id: f.id,
          inviteId: f.id,
          toId: otherId,
          toName: name,
          cityId: item.cityId,
          birdType: item.birdType,
          message: item.message,
          ts: item.ts,
          status: f.status,
          remote: true
        });
      }
    });
    return { friendRequests: friendRequests, outgoingRequests: outgoingRequests };
  }

  async function mapPostcards(postcards, allowedIds) {
    var me = SB.user && SB.user.id;
    var received = (postcards || []).filter(function (p) {
      if (p.sender_id === me) { return false; }
      // 只展示已通过好友的明信片，避免把公共明信片混进好朋鸟圈子
      return !allowedIds || !!allowedIds[p.sender_id];
    });
    if (!received.length) { return []; }
    var ids = [];
    received.forEach(function (p) { if (ids.indexOf(p.sender_id) < 0) { ids.push(p.sender_id); } });
    var profiles = [];
    try { profiles = await SB.fetchPublicProfiles(ids); } catch (e) { console.warn('[TB_SYNC] 明信片寄件人读取失败', e); }
    var pmap = {};
    (profiles || []).forEach(function (p) { pmap[p.id] = p; });

    return received.map(function (p) {
      var prof = pmap[p.sender_id] || {};
      return {
        id: 'pc-' + p.id,
        kind: 'card',
        from: prof.nickname || '一位朋友',
        cityId: p.region_id || 'beijing',
        badgeKind: 'gift',
        place: (p.message || '').slice(0, 30),
        birdType: prof.current_bird_type || 'bluejay',
        expr: '',
        ts: unix(p.created_at),
        replyTo: '',
        accepted: false,
        remote: true
      };
    });
  }

  async function fetchSocialSnapshot() {
    try {
      var posts = await SB.fetchPosts();
      var plans = await SB.fetchPlans();
      var myLikes = {};
      try {
        (await SB.fetchMyPostLikes()).forEach(function (l) { myLikes[l.post_id] = true; });
      } catch (likeErr) {
        // 点赞补丁未执行时不影响动态流
      }
      var ids = {};
      (posts || []).forEach(function (p) { if (p.author_id) { ids[p.author_id] = 1; } });
      (plans || []).forEach(function (p) { if (p.user_id) { ids[p.user_id] = 1; } });
      var profiles = await SB.fetchPublicProfiles(Object.keys(ids));
      var pmap = {};
      (profiles || []).forEach(function (p) { pmap[p.id] = p; });
      var signed = {};
      var withImage = (posts || []).filter(function (p) { return p.image_path; });
      await Promise.all(withImage.map(async function (p) {
        try { signed[p.image_path] = await SB.signPostImage(p.image_path); }
        catch (e) { signed[p.image_path] = ''; }
      }));
      function authorOf(id) {
        return pmap[id] || {};
      }
      return {
        posts: (posts || []).map(function (p) {
          var a = authorOf(p.author_id);
          var name = a.nickname || '旅人';
          return {
            id: p.id,
            userId: p.author_id,
            cityId: p.region_id || p.city_id || '',
            place: p.place || '',
            caption: p.caption || '',
            type: p.post_type === 'plan' ? 'plan' : 'travel',
            tags: p.tags || [],
            imageUrl: signed[p.image_path] || '',
            date: p.created_at,
            likes: p.like_count || 0,
            likeCount: p.like_count || 0,
            commentCount: p.comment_count || 0,
            likedByMe: !!myLikes[p.id],
            remote: true,
            comments: [],
            isMine: p.author_id === SB.user.id,
            authorName: name,
            authorInitial: String(name).slice(0, 1),
            authorBirdType: a.current_bird_type || ''
          };
        }),
        plans: (plans || []).map(function (p) {
          var a = authorOf(p.user_id);
          var name = a.nickname || '旅人';
          return {
            id: p.id,
            userId: p.user_id,
            cityId: p.region_id || '',
            date: String(p.started_at || '').slice(0, 10),
            days: p.days || 1,
            note: p.note || '',
            acceptCompanions: p.accept_companions !== false,
            companions: 0,
            status: p.status || 'open',
            visibility: p.visibility || 'friends',
            isMine: p.user_id === SB.user.id,
            authorName: name,
            authorInitial: String(name).slice(0, 1),
            authorBirdType: a.current_bird_type || ''
          };
        })
      };
    } catch (e) {
      console.warn('[TB_SYNC] 动态/计划同步失败，保留现有内容', e);
      return { posts: [], plans: [] };
    }
  }

  /* =========================================================
     核心旅行数据：打卡 / 心愿单 / 日志 / 徽章
     - 登录后先把当前账号本地缓存推到云端，再拉取云端并回填
     - 所有写入都带 client_id / region_id，重复执行不会产生重复数据
     ========================================================= */
  var travelPushTimer = 0;
  var travelPushing = null;
  var travelPending = false;
  var travelEpoch = 0;
  var travelBaseline = { checkins: null, wishlist: null, badges: '' };

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function dateFromISO(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return ''; }
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function postDateISO(value) {
    var m = /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/.exec(String(value || ''));
    if (!m) { return ''; }
    return m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]) + 'T12:00:00+08:00';
  }

  function mapCheckinRow(row) {
    return {
      id: String(row.client_id || ('ck_' + row.id)),
      cityId: row.region_id || '',
      date: row.visited_on || dateFromISO(row.checked_at),
      place: row.place || '',
      note: row.note || '',
      tags: Array.isArray(row.tags) ? row.tags.slice() : [],
      privacy: row.privacy === 'friends' ? 'friends' : 'private',
      verified: !!row.verified,
      cloudId: row.id
    };
  }

  function mapUserBadgeRows(rows) {
    var out = { explore: [], visit: [], gift: [] };
    (rows || []).forEach(function (row) {
      var m = /^(explore|visit|gift)_(.+)$/.exec(String(row.badge_id || ''));
      if (m && out[m[1]].indexOf(m[2]) < 0) { out[m[1]].push(m[2]); }
    });
    return out;
  }

  function localBadgeIds(store) {
    var out = [];
    ['explore', 'visit', 'gift'].forEach(function (kind) {
      ((store.badges || {})[kind] || []).forEach(function (id) {
        if (window.REGION_MAP && window.REGION_MAP[id]) { out.push(kind + '_' + id); }
      });
    });
    return out;
  }

  function setTravelBaseline() {
    if (!DATA) { return; }
    var st = DATA.getStore();
    var checkins = {};
    ((st.trips || {}).checkins || []).forEach(function (c) {
      if (c && c.id) { checkins[String(c.id)] = true; }
    });
    var wishlist = {};
    ((st.trips || {}).wishlist || []).forEach(function (id) { wishlist[id] = true; });
    travelBaseline = {
      checkins: checkins,
      wishlist: wishlist,
      badges: localBadgeIds(st).join('|')
    };
  }

  function resetTravelState() {
    travelEpoch += 1;
    clearTimeout(travelPushTimer);
    travelPushTimer = 0;
    travelPending = false;
    travelBaseline = { checkins: null, wishlist: null, badges: '' };
  }

  async function doPushTravel() {
    if (!isRemoteUser() || !DATA) { return true; }
    var epoch = travelEpoch;
    var st = DATA.getStore() || {};
    var trips = st.trips || {};
    var checkins = trips.checkins || [];
    var wishlist = trips.wishlist || [];
    var posts = trips.posts || [];
    var badgeIds = localBadgeIds(st);
    var tasks = [];
    var failed = false;

    function track(promise, label) {
      tasks.push(Promise.resolve(promise).catch(function (e) {
        failed = true;
        console.warn('[TB_SYNC] ' + label + '同步失败', e);
      }));
    }

    var currentCheckins = {};
    checkins.forEach(function (c) {
      if (!c || !c.id || !c.cityId) { return; }
      currentCheckins[String(c.id)] = true;
      var region = (window.REGION_MAP || {})[c.cityId] || {};
      track(SB.saveCheckin({
        clientId: c.id,
        regionId: c.cityId,
        city: region.name || null,
        place: c.place || null,
        note: c.note || null,
        tags: c.tags || [],
        privacy: c.privacy,
        verified: c.verified,
        visitedOn: c.date || null
      }), '打卡');
    });

    // 基线存在时才删除云端多余项，避免首次登录把云端数据误删
    if (travelBaseline.checkins) {
      Object.keys(travelBaseline.checkins).forEach(function (id) {
        if (!currentCheckins[id]) { track(SB.deleteCheckin(id), '打卡删除'); }
      });
    }

    var currentWishlist = {};
    wishlist.forEach(function (id) {
      if (!id) { return; }
      currentWishlist[id] = true;
      track(SB.addWishlist(id), '心愿单');
    });
    if (travelBaseline.wishlist) {
      Object.keys(travelBaseline.wishlist).forEach(function (id) {
        if (!currentWishlist[id]) { track(SB.removeWishlist(id), '心愿单删除'); }
      });
    }

    if (badgeIds.length) { track(SB.claimBadges(badgeIds), '徽章'); }

    // 本地日志（未登录 / 离线时产生）：按 client_id 幂等归属到本人账号
    posts.forEach(function (p) {
      if (!p || !p.id || !p.caption) { return; }
      track(SB.createPost({
        clientId: p.id,
        caption: p.caption,
        cityId: p.cityId,
        place: p.place,
        type: p.type,
        tags: p.tags,
        createdAt: postDateISO(p.date)
      }), '日志');
    });

    await Promise.all(tasks);
    if (epoch !== travelEpoch) { return false; }
    if (failed) { return false; }
    travelBaseline = {
      checkins: currentCheckins,
      wishlist: currentWishlist,
      badges: badgeIds.join('|')
    };
    return true;
  }

  function pushTravelNow() {
    if (!isRemoteUser() || !DATA) { return Promise.resolve(true); }
    if (travelPushing) {
      travelPending = true;
      return travelPushing;
    }
    travelPushing = doPushTravel().then(function (ok) {
      travelPushing = null;
      if (travelPending) {
        travelPending = false;
        return pushTravelNow();
      }
      return ok;
    }, function () {
      travelPushing = null;
      return false;
    });
    return travelPushing;
  }

  function pushTravel() {
    if (!isRemoteUser() || !DATA) { return; }
    clearTimeout(travelPushTimer);
    travelPushTimer = setTimeout(function () {
      travelPushTimer = 0;
      pushTravelNow();
    }, 350);
  }

  function pullAll() {
    if (!SB || !SB.user || !DATA) { return Promise.resolve(); }
    if (pullPromise) { return pullPromise; }
    var pullUid = SB.user.id;
    var currentPromise = (async function () {
      try {
        // 先把内存切到当前账号的独立缓存，再同步，避免账号之间串数据
        if (DATA.ensureUser) { DATA.ensureUser(pullUid); }
        var pushed = await pushTravelNow();
        if (!SB.user || SB.user.id !== pullUid) { return; }

        var profile = await SB.fetchProfile();
        ui.profile = profile || null;
        var birds = await SB.fetchBirds();
        var bird = null;
        (birds || []).some(function (b) { if (b.is_active) { bird = b; return true; } return false; });
        if (!bird && birds && birds.length) { bird = birds[birds.length - 1]; }
        var friendships = await SB.fetchFriendships();
        var friends = await mapFriendships(friendships || []);
        var acceptedIds = {};
        (friendships || []).forEach(function (f) {
          if (f.status !== 'accepted') { return; }
          var other = f.requester_id === pullUid ? f.addressee_id : f.requester_id;
          if (other) { acceptedIds[other] = true; }
        });
        var postcards = await SB.fetchPostcards();
        var invites = await mapPostcards(postcards || [], acceptedIds);
        var social = await fetchSocialSnapshot();

        var checkins = [];
        var wishlist = [];
        var badgeRows = [];
        try { checkins = await SB.fetchCheckins() || []; }
        catch (e) { console.warn('[TB_SYNC] 打卡读取失败，保留本地数据', e); }
        try { wishlist = await SB.fetchWishlist() || []; }
        catch (e) { console.warn('[TB_SYNC] 心愿单读取失败，保留本地数据', e); }
        try { badgeRows = await SB.fetchUserBadges() || []; }
        catch (e) { console.warn('[TB_SYNC] 徽章读取失败，保留本地数据', e); }

        // 异步过程中账号已切换 / 退出：丢弃这次拉取，绝不写入新账号
        if (!SB.user || SB.user.id !== pullUid || !DATA.getStore().profile.uid || DATA.getStore().profile.uid !== pullUid) {
          return;
        }

        DATA.applyRemote({
          profile: profile,
          bird: bird,
          replaceFriends: true,
          friendRequests: friends.friendRequests,
          outgoingRequests: friends.outgoingRequests,
          invites: invites
        });
        if (DATA.applyRemoteSocial) { DATA.applyRemoteSocial(social); }
        if (DATA.applyRemoteTravel) {
          DATA.applyRemoteTravel({
            checkins: (checkins || []).map(mapCheckinRow).filter(function (c) { return !!c.cityId; }),
            wishlist: (wishlist || []).map(function (r) { return r.region_id; }).filter(Boolean),
            badges: mapUserBadgeRows(badgeRows)
          }, { merge: !pushed });
        }
        setTravelBaseline();
        if (!ui.badgesLoaded) { loadBadges(); }
      } catch (e) {
        console.warn('[TB_SYNC] 云端数据同步失败，保留本地数据', e);
      } finally {
        if (pullPromise === currentPromise) { pullPromise = null; }
        updatePill();
      }
    })();
    pullPromise = currentPromise;
    return currentPromise;
  }

  /* =========================================================
     写操作
     ========================================================= */
  function requireLogin(label) {
    if (!SB || !SB.configured) { return true; }
    if (SB.mode !== 'remote') { return true; }
    if (SB.user) { return true; }
    openAccount('login', '登录后才能' + (label || '继续') + '。不登录也可以浏览全部内容。');
    return false;
  }

  function pushBird(type, name) {
    if (!isRemoteUser()) { return; }
    SB.saveBird(type, name).then(function () {
      return SB.updateProfile({ current_bird_type: type });
    }).catch(function (e) {
      toast('小鸟保存失败：' + fmtErr(e));
    });
  }

  function pushPostcard(payload) {
    if (!isRemoteUser() || !payload) { return; }
    SB.sendPostcard({
      regionId: payload.regionId || null,
      message: payload.message || payload.place || '',
      visibility: 'friends'
    }).then(function () {
      toast('明信片已保存到云端，好朋鸟登录后能看到');
    }).catch(function (e) {
      console.warn('[TB_SYNC] 明信片发送失败', e);
      toast('明信片云端保存失败：' + fmtErr(e));
    });
  }

  function createRemotePost(payload, onProgress) {
    if (!isRemoteUser()) { return Promise.reject(new Error('OFFLINE')); }
    var imagePath = '';
    var step = payload && payload.file
      ? SB.uploadPostImage(payload.file, onProgress).then(function (res) { imagePath = res.path; })
      : Promise.resolve();
    return step.then(function () {
      return SB.createPost({
        caption: payload.caption,
        cityId: payload.cityId,
        place: payload.place,
        tripId: payload.tripId,
        type: payload.type,
        tags: payload.tags,
        imagePath: imagePath
      });
    }).then(function (row) {
      return pullAll().then(function () { return row; });
    });
  }

  function createRemotePlan(payload) {
    if (!isRemoteUser()) { return Promise.reject(new Error('OFFLINE')); }
    return SB.createPlan(payload).then(function (row) {
      return pullAll().then(function () { return row; });
    });
  }

  function toggleRemoteLike(postId, liked) {
    if (!isRemoteUser()) { return Promise.reject(new Error('OFFLINE')); }
    var step = liked ? SB.addPostLike(postId) : SB.removePostLike(postId);
    return step.then(function () {
      return SB.fetchPostCounts(postId);
    }).then(function (counts) {
      return counts && typeof counts.like_count === 'number' ? counts.like_count : 0;
    });
  }

  function loadRemoteComments(postId) {
    if (!isRemoteUser()) { return Promise.reject(new Error('OFFLINE')); }
    return SB.fetchPostComments(postId).then(async function (rows) {
      var ids = {};
      (rows || []).forEach(function (c) { if (c.user_id !== SB.user.id) { ids[c.user_id] = 1; } });
      var profiles = await SB.fetchPublicProfiles(Object.keys(ids));
      var map = {};
      (profiles || []).forEach(function (p) { map[p.id] = p; });
      return (rows || []).map(function (c) {
        var mine = c.user_id === SB.user.id;
        var prof = map[c.user_id] || {};
        var name = mine ? (nicknameOf() || '我') : (prof.nickname || '旅人');
        return {
          id: c.id,
          userId: c.user_id,
          content: c.content,
          createdAt: c.created_at,
          replyToId: c.reply_to_id || '',
          authorName: name,
          authorInitial: String(name).slice(0, 1),
          authorAvatar: prof.avatar_url || '',
          authorBirdType: prof.current_bird_type || ''
        };
      });
    });
  }

  function addRemoteComment(postId, content, replyToId) {
    if (!isRemoteUser()) { return Promise.reject(new Error('OFFLINE')); }
    return SB.addPostComment(postId, content, replyToId).then(function (row) {
      return SB.fetchPostCounts(postId).then(function (counts) {
        var name = nicknameOf() || '我';
        return {
          comment: {
            id: row.id,
            userId: row.user_id,
            content: row.content,
            createdAt: row.created_at,
            replyToId: row.reply_to_id || '',
            authorName: name,
            authorInitial: String(name).slice(0, 1)
          },
          count: counts && typeof counts.comment_count === 'number' ? counts.comment_count : 0
        };
      });
    });
  }

  var inviteTimer = 0;
  function createFriendInvite(message) {
    if (!isRemoteUser()) { return; }
    clearTimeout(inviteTimer);
    inviteTimer = setTimeout(function () {
      SB.createInvite(message).then(function (inv) {
        if (!inv || !inv.token) { return; }
        var link = location.origin + location.pathname + '?inv=' + encodeURIComponent(inv.token);
        if (DATA) { DATA.setFriendInviteLink(link, message); }
      }).catch(function (e) {
        toast('邀请链接生成失败：' + fmtErr(e));
      });
    }, 420);
  }

  function acceptInvite(token) {
    if (!token) { return; }
    if (!SB || !SB.isRemote()) {
      toast('云端暂时不可用，稍后再试');
      return;
    }
    if (!SB.user) {
      pendingInviteToken = token;
      openAccount('login', '登录后就能通过这条好朋鸟邀请。');
      toast('请先登录，登录后会自动通过这条邀请');
      return;
    }
    toast('正在发送好友申请…');
    SB.acceptInvite(token).then(function (res) {
      pendingInviteToken = '';
      var status = res && res.status;
      if (status === 'accepted') {
        toast('你们已经是好朋鸟了，可以直接互相看到动态');
      } else if (res && res.reopened) {
        toast('已重新发出申请，等对方确认');
      } else {
        toast('申请已发出，等对方确认就能互相看到动态');
      }
      if (DATA) { DATA.finishRemoteInvite(); }
      pullAll();
    }).catch(function (e) {
      toast('接受邀请失败：' + fmtErr(e));
    });
  }

  function respondFriend(id, accept) {
    if (!isRemoteUser()) { return; }
    SB.respondFriendship(id, accept).then(function () {
      if (DATA) { DATA.markResponded(id, accept); DATA.refresh(); }
      toast(accept ? '已通过，你们现在可以互相看到动态了' : '已忽略，对方侧会显示「对方暂未回应」');
      pullAll();
    }).catch(function (e) {
      toast('处理申请失败：' + fmtErr(e));
    });
  }

  function showInviteLanding(token) {
    if (!SB || !SB.isRemote()) { return; }
    SB.getInviteByToken(token).then(function (row) {
      if (!row) {
        toast('这条邀请不存在或已经失效');
        return;
      }
      var rec = {
        id: 'inv-' + token,
        inviteToken: token,
        kind: 'friend',
        from: row.inviter_name || '一位朋友',
        cityId: '',
        birdType: row.inviter_bird_type || 'bluejay',
        birdName: '',
        message: row.message || '',
        uid: '',
        ts: nowSec(),
        inviteStatus: row.invite_status,
        expiresAt: row.expires_at
      };
      if (DATA) { DATA.openInviteLanding(rec); }
      if (row.invite_status && row.invite_status !== 'pending') {
        toast(row.invite_status === 'expired' ? '这条邀请已经过期了'
          : (row.invite_status === 'revoked' ? '这条邀请已被撤销' : '这条邀请已失效'));
      }
    }).catch(function (e) {
      console.warn('[TB_SYNC] 邀请读取失败', e);
    });
  }

  function readInviteToken() {
    var m = /[?&]inv=([^&]+)/.exec(location.search || '');
    if (!m) { return ''; }
    var raw = m[1];
    try { raw = decodeURIComponent(raw); } catch (e) {}
    // 30 天有效 token：去掉连字符的 uuid（32 位十六进制）
    if (/^[0-9a-f]{32}$/i.test(raw)) { return raw; }
    return '';
  }

  /* =========================================================
     事件绑定与启动
     ========================================================= */
  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) { return; }
    el.hidden = false;
    el.textContent = msg;
    requestAnimationFrame(function () { el.classList.add('is-show'); });
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      el.classList.remove('is-show');
      setTimeout(function () { el.hidden = true; }, 320);
    }, 2800);
  }

  function badgeCategoryLabel(category) {
    if (category === 'city') { return '城市徽章'; }
    if (category === 'special') { return '特别徽章'; }
    return '旅鸟徽章';
  }

  function formatBadgeDate(iso) {
    if (!iso) { return ''; }
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return ''; }
    return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function openBadgeDetail(id) {
    var modal = $('#badge-modal');
    if (!modal) { return; }
    var badge = null;
    for (var i = 0; i < ui.badges.length; i++) {
      if (String(ui.badges[i].id) === String(id)) { badge = ui.badges[i]; break; }
    }
    if (!badge) { return; }
    var owned = ui.userBadges[badge.id];
    var art = badge.icon_url
      ? '<img src="' + esc(badge.icon_url) + '" alt="">'
      : (badge.bird_type
        ? '<img src="assets/images/birds/' + esc(badge.bird_type) + '_front.webp" alt="" loading="lazy" decoding="async">'
        : '<span>' + esc(String(badge.name || '✦').slice(0, 1)) + '</span>');
    var desc = badge.description
      || (badge.category === 'city' ? '到访这座城市后点亮。'
        : (badge.category === 'special' ? '完成特别旅程后点亮。' : '在旅途中与这只小鸟相遇后点亮。'));
    var date = owned ? formatBadgeDate(owned.awardedAt) : '';

    var artEl = $('#badge-detail-art');
    if (artEl) { artEl.innerHTML = art; }
    var nameEl = $('#badge-detail-name');
    if (nameEl) { nameEl.textContent = badge.name || badge.id; }
    var catEl = $('#badge-detail-category');
    if (catEl) { catEl.textContent = badgeCategoryLabel(badge.category); }
    var descEl = $('#badge-detail-desc');
    if (descEl) { descEl.textContent = desc; }
    var stateEl = $('#badge-detail-state');
    if (stateEl) {
      stateEl.innerHTML = owned
        ? '<b>已获得</b><span>' + (date ? '获得于 ' + esc(date) : '已获得这枚徽章') + '</span>'
        : '<b>未获得</b><span>继续旅行，满足条件后自动点亮</span>';
    }
    modal.classList.toggle('is-locked', !owned);
    modal.hidden = false;
  }

  function closeBadgeDetail() {
    var modal = $('#badge-modal');
    if (modal) { modal.hidden = true; }
  }

  function bindUi() {
    var pill = $('#tb-account');
    if (pill) {
      pill.addEventListener('click', function () {
        openAccount('login');
        if (SB && SB.user) { loadBadges(); }
      });
    }
    var body = $('#account-body');
    if (body) {
      body.addEventListener('click', function (e) {
        var tab = e.target.closest('[data-account-mode]');
        if (tab) {
          ui.mode = tab.dataset.accountMode === 'register' ? 'register' : 'login';
          ui.error = '';
          ui.notice = '';
          renderAccount();
          return;
        }
        if (e.target.closest('#account-signout')) { handleSignOut(); return; }
        if (e.target.closest('#account-retry-cloud')) { retryCloud(); return; }
        var badgeBtn = e.target.closest('[data-badge-open]');
        if (badgeBtn) { openBadgeDetail(badgeBtn.dataset.badgeOpen); return; }
      });
      body.addEventListener('submit', function (e) {
        e.preventDefault();
        if (e.target.id === 'account-form') { handleAuthSubmit(e.target); }
        else if (e.target.id === 'account-profile-form') { handleProfileSave(e.target); }
      });
    }

    var badgeModal = $('#badge-modal');
    if (badgeModal) {
      badgeModal.addEventListener('click', function (e) {
        if (e.target === badgeModal || e.target.closest('#badge-detail-close')) {
          closeBadgeDetail();
        }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeBadgeDetail(); }
    });
  }

  async function boot() {
    DATA = window.TB_DATA || null;
    bindUi();
    if (!SB) { updatePill(); return; }

    // 连接状态变化（连接中 / 已连接 / 离线 / 超时 / 自动重连成功）实时反映到界面
    SB.onStatus(function (state) {
      updatePill();
      if (ui.busy) { return; }
      var modal = $('#account-modal');
      if (modal && !modal.hidden) { renderAccount(); }
      if (state === 'remote' && SB.user && !bootPulled) {
        bootPulled = true;
        setTimeout(function () { pullAll(); }, 0);
      }
    });

    updatePill();
    await SB.init();
    updatePill();

    SB.onAuth(function (event) {
      if (event === 'SIGNED_OUT') {
        pullPromise = null;
        resetTravelState();
        lastAuthUid = '';
        resetUserUi();
        if (DATA) { DATA.clearRemote(); }
        updatePill();
      } else if (event === 'SIGNED_IN') {
        // 切换账号时丢弃上一个账号还在路上的拉取与界面状态
        pullPromise = null;
        var signedUid = SB.user && SB.user.id || '';
        if (signedUid && signedUid !== lastAuthUid) {
          lastAuthUid = signedUid;
          resetTravelState();
          resetUserUi();
        }
        if (SB.user) {
          setTimeout(function () { pullAll(); }, 0);
        }
      } else if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') {
        var uid = SB.user && SB.user.id || '';
        if (uid && uid !== lastAuthUid) {
          lastAuthUid = uid;
          resetUserUi();
        }
        if (SB.user) {
          setTimeout(function () { pullAll(); }, 0);
        }
      }
    });

    if (SB.user) {
      await pullAll();
      bootPulled = true;
    }
    var token = readInviteToken();
    if (token) { showInviteLanding(token); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 30); });
  } else {
    setTimeout(boot, 30);
  }

  window.TB_SYNC = {
    requireLogin: requireLogin,
    isRemoteUser: isRemoteUser,
    pullAll: pullAll,
    pushTravel: pushTravel,
    resetTravelState: resetTravelState,
    pushBird: pushBird,
    pushPostcard: pushPostcard,
    createPost: createRemotePost,
    createPlan: createRemotePlan,
    toggleLike: toggleRemoteLike,
    loadComments: loadRemoteComments,
    addComment: addRemoteComment,
    createFriendInvite: createFriendInvite,
    acceptInvite: acceptInvite,
    respondFriend: respondFriend,
    showInviteLanding: showInviteLanding,
    openAccount: openAccount
  };
})();
