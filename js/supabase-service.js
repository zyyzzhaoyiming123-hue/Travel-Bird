/* =========================================================
   Travel Bird · Supabase 数据服务
   ---------------------------------------------------------
   - 通过 CDN ESM 加载 supabase-js@2，无需构建
   - 只使用 publishable / anon key，受 RLS 约束
   - 初始化失败（离线 / CDN 不可用）时自动保持 local 模式，
     页面继续使用本地数据，不会白屏
   ========================================================= */
(function (global) {
  'use strict';

  var cfg = global.TB_SUPABASE || {};
  var CDN = cfg.cdn || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

  var S = {
    configured: !!(cfg.url && cfg.key),
    mode: 'local',      // local | remote
    state: 'connecting',// connecting | remote | offline | error | unconfigured
    ready: false,
    client: null,
    session: null,
    user: null,
    error: '',
    _authCbs: [],
    _statusCbs: [],
    _initPromise: null,
    _connecting: null,
    _retryTimer: null,
    _failCount: 0
  };

  function withTimeout(promise, ms, code) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise(function (_, reject) {
        setTimeout(function () {
          var err = new Error(code || 'TIMEOUT');
          err.code = 'TIMEOUT';
          reject(err);
        }, ms);
      })
    ]);
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function notifyStatus() {
    S._statusCbs.slice().forEach(function (cb) {
      try { cb(S.state); } catch (e) { console.warn('[TB_SB] status callback failed', e); }
    });
  }

  function scheduleRetry() {
    if (S._retryTimer) { return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { return; }
    // 一直保留自动重试（间隔 5s → 15s → 30s → 60s 封顶），避免一次失败后永久停在本地模式
    var delay = [5000, 15000, 30000, 60000][Math.max(0, Math.min(S._failCount - 1, 3))];
    S._retryTimer = setTimeout(function () {
      S._retryTimer = null;
      S.retry();
    }, delay);
  }

  function fail(state, message) {
    S.mode = 'local';
    S.state = state;
    S.error = String(message || 'INIT_FAILED');
    S.ready = true;
    S._failCount += 1;
    console.warn('[TB_SB] 云端连接失败，回退本地模式：', S.error);
    notifyStatus();
    scheduleRetry();
  }

  function pickError(res) {
    if (!res || !res.error) { return null; }
    var err = new Error(res.error.message || 'Supabase 请求失败');
    err.code = res.error.code || '';
    err.status = res.error.status || 0;
    err.details = res.error;
    return err;
  }

  function unwrap(res) {
    var err = pickError(res);
    if (err) { throw err; }
    return res.data;
  }

  function uid() {
    return S.user && S.user.id ? S.user.id : '';
  }

  // 网络类错误（而不是权限/RLS 错误）才说明「连不上云端」
  function isNetErr(e) {
    var m = String((e && (e.message || e)) || '');
    return /failed to fetch|networkerror|fetch failed|load failed|network request failed|timeout|timed out/i.test(m);
  }

  function loadModule() {
    var list = [];
    [CDN, 'https://esm.sh/@supabase/supabase-js@2', 'https://unpkg.com/@supabase/supabase-js@2/+esm'].forEach(function (u) {
      if (u && list.indexOf(u) === -1) { list.push(u); }
    });
    var i = 0;
    function next() {
      if (i >= list.length) { return Promise.reject(new Error('CDN_UNAVAILABLE')); }
      var url = list[i++];
      return withTimeout(import(url), 9000, 'CDN_TIMEOUT').catch(function (e) {
        console.warn('[TB_SB] CDN 加载失败，换下一个源：' + url, (e && e.message) || e);
        return next();
      });
    }
    return next();
  }

  // 健康探针只依赖 anon 可读的 badges 表（profiles / posts 对匿名用户 401 是正常权限，不代表服务故障）
  // 用原生 fetch 而不是 supabase-js：后者遇到断网会内部退避重试 7 秒以上，用来判定「服务不可用」太慢
  async function healthCheck() {
    var url = String(cfg.url || '').replace(/\/$/, '') + '/rest/v1/badges?select=id&limit=1';
    if (typeof fetch !== 'function') { return true; }
    var lastErr = null;
    for (var i = 0; i < 2; i++) {
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 7000) : null;
      try {
        var res = await fetch(url, {
          headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key },
          signal: ctrl ? ctrl.signal : undefined,
          cache: 'no-store'
        });
        if (res && res.status < 500) {
          // 有任何 HTTP 响应（含 401/403/404）都说明 Supabase 在线
          return true;
        }
        lastErr = new Error('HEALTH_HTTP_' + (res && res.status));
      } catch (e) {
        lastErr = e;
      } finally {
        if (timer) { clearTimeout(timer); }
      }
      if (i < 1) { await sleep(1000); }
    }
    throw lastErr || new Error('HEALTH_FAILED');
  }

  async function connectInner() {
    if (!S.configured) {
      S.mode = 'local';
      S.state = 'unconfigured';
      S.ready = true;
      notifyStatus();
      return S;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      fail('offline', 'OFFLINE');
      return S;
    }
    S.state = 'connecting';
    notifyStatus();
    try {
      if (!S.client) {
        var mod = await loadModule();
        S.client = mod.createClient(cfg.url, cfg.key, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });
        S.client.auth.onAuthStateChange(function (event, session) {
          S.session = session || null;
          S.user = S.session && S.session.user ? S.session.user : null;
          // onAuthStateChange 回调里不能直接 await 其他 Supabase 请求，
          // 交给同步层用 setTimeout 延后处理
          S._authCbs.slice().forEach(function (cb) {
            try { cb(event, S.session); } catch (e) { console.warn('[TB_SB] auth callback failed', e); }
          });
        });
      }
      await healthCheck();
      var got = await withTimeout(S.client.auth.getSession(), 8000, 'SESSION_TIMEOUT');
      if (got && got.error && !isNetErr(got.error)) {
        // 读不到本地会话只意味着「未登录」，不代表云端不可用
        console.warn('[TB_SB] 读取本地会话失败：', got.error.message || got.error);
      }
      S.session = got && got.data && got.data.session ? got.data.session : null;
      S.user = S.session && S.session.user ? S.session.user : null;
      S.mode = 'remote';
      S.state = 'remote';
      S.error = '';
      S.ready = true;
      S._failCount = 0;
      if (S._retryTimer) { clearTimeout(S._retryTimer); S._retryTimer = null; }
      notifyStatus();
    } catch (e) {
      // 失败不缓存 client，下一次重连会重新建连
      S.client = null;
      S.session = null;
      S.user = null;
      fail(
        typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error',
        (e && e.message) || e || 'INIT_FAILED'
      );
    }
    return S;
  }

  // 同一时刻只跑一条连接流程（自动重试和手动重试可能同时触发）
  function connect() {
    if (!S._connecting) {
      S._connecting = connectInner().then(
        function (r) { S._connecting = null; return r; },
        function (e) { S._connecting = null; throw e; }
      );
    }
    return S._connecting;
  }

  S.init = function () {
    if (S._initPromise) { return S._initPromise; }
    S._initPromise = connect();
    return S._initPromise;
  };

  // 手动/自动重连：清掉失败缓存后重新走一遍
  S.retry = function () {
    if (!S.configured) { return Promise.resolve(S); }
    if (S._retryTimer) { clearTimeout(S._retryTimer); S._retryTimer = null; }
    S._initPromise = null;
    return S.init();
  };

  S.onStatus = function (cb) {
    if (typeof cb === 'function') { S._statusCbs.push(cb); }
  };

  S.onAuth = function (cb) {
    if (typeof cb === 'function') { S._authCbs.push(cb); }
  };

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('online', function () {
      if (S.mode !== 'remote') { S._failCount = 0; S.retry(); }
    });
    global.addEventListener('offline', function () {
      if (S.state !== 'offline') { fail('offline', 'OFFLINE'); }
    });
  }

  S.isRemote = function () {
    return S.mode === 'remote' && !!S.client;
  };

  S.currentUser = function () {
    return S.user || null;
  };

  /* ---------------- Auth ---------------- */

  S.signUp = async function (email, password, nickname) {
    if (!S.isRemote()) { throw new Error('OFFLINE'); }
    var res = await S.client.auth.signUp({
      email: email,
      password: password,
      options: { data: { nickname: nickname || '' } }
    });
    var data = unwrap(res);
    if (data.session) {
      S.session = data.session;
      S.user = data.session.user || null;
    }
    return {
      user: data.user || null,
      session: data.session || null,
      needsConfirm: !data.session
    };
  };

  S.signIn = async function (email, password) {
    if (!S.isRemote()) { throw new Error('OFFLINE'); }
    var data = unwrap(await S.client.auth.signInWithPassword({ email: email, password: password }));
    S.session = data.session || null;
    S.user = data.user || (data.session && data.session.user) || null;
    return S.session;
  };

  S.signOut = async function () {
    if (!S.isRemote()) { return; }
    unwrap(await S.client.auth.signOut());
    S.session = null;
    S.user = null;
  };

  /* ---------------- Profiles ---------------- */

  S.fetchProfile = async function () {
    if (!uid()) { return null; }
    return unwrap(await S.client
      .from('profiles')
      .select('id,nickname,avatar_url,bio,home_city,current_bird_type,coins')
      .eq('id', uid())
      .maybeSingle());
  };

  S.updateProfile = async function (patch) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    var safe = {};
    ['nickname', 'avatar_url', 'bio', 'home_city', 'current_bird_type'].forEach(function (k) {
      if (patch && Object.prototype.hasOwnProperty.call(patch, k)) { safe[k] = patch[k]; }
    });
    return unwrap(await S.client
      .from('profiles')
      .update(safe)
      .eq('id', uid())
      .select('id,nickname,avatar_url,bio,home_city,current_bird_type,coins')
      .maybeSingle());
  };

  /* ---------------- Birds ---------------- */

  S.fetchBirds = async function () {
    if (!uid()) { return []; }
    return unwrap(await S.client
      .from('user_birds')
      .select('bird_type,nickname,level,is_active')
      .eq('user_id', uid())
      .order('created_at', { ascending: true })) || [];
  };

  S.saveBird = async function (birdType, birdName) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    // 先取消当前激活，再 upsert 选中的鸟
    unwrap(await S.client
      .from('user_birds')
      .update({ is_active: false })
      .eq('user_id', uid())
      .eq('is_active', true));
    return unwrap(await S.client
      .from('user_birds')
      .upsert({
        user_id: uid(),
        bird_type: birdType,
        nickname: birdName || '小鸟',
        is_active: true
      }, { onConflict: 'user_id,bird_type' })
      .select('bird_type,nickname,is_active')
      .maybeSingle());
  };

  /* ---------------- Friends ---------------- */

  S.fetchFriendships = async function () {
    if (!uid()) { return []; }
    return unwrap(await S.client
      .from('friendships')
      .select('id,requester_id,addressee_id,status,message,created_at,responded_at')
      .order('created_at', { ascending: false })) || [];
  };

  S.fetchPublicProfiles = async function (ids) {
    if (!uid() || !ids || !ids.length) { return []; }
    return unwrap(await S.client
      .from('public_profiles')
      .select('id,nickname,avatar_url,home_city,current_bird_type')
      .in('id', ids)) || [];
  };

  S.respondFriendship = async function (friendshipId, accept) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    return unwrap(await S.client
      .from('friendships')
      .update({ status: accept ? 'accepted' : 'ignored' })
      .eq('id', friendshipId)
      .select('id,status,responded_at')
      .maybeSingle());
  };

  /* ---------------- Invites ---------------- */

  S.createInvite = async function (message) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    return unwrap(await S.client
      .from('invites')
      .insert({ inviter_id: uid(), message: (message || '').slice(0, 200) })
      .select('token,message,status,expires_at')
      .single());
  };

  S.getInviteByToken = async function (token) {
    if (!S.isRemote() || !token) { return null; }
    var rows = unwrap(await S.client.rpc('get_invite_by_token', { p_token: token }));
    return rows && rows.length ? rows[0] : null;
  };

  S.acceptInvite = async function (token) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    return unwrap(await S.client.rpc('accept_invite', { p_token: token }));
  };

  /* ---------------- Postcards ---------------- */

  S.fetchPostcards = async function () {
    if (!uid()) { return []; }
    return unwrap(await S.client
      .from('postcards')
      .select('id,sender_id,recipient_id,region_id,image_url,message,visibility,created_at')
      .order('created_at', { ascending: false })
      .limit(30)) || [];
  };

  S.sendPostcard = async function (payload) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    return unwrap(await S.client
      .from('postcards')
      .insert({
        sender_id: uid(),
        recipient_id: payload.recipientId || null,
        region_id: payload.regionId || null,
        image_url: payload.imageUrl || null,
        message: (payload.message || '').slice(0, 500),
        visibility: payload.visibility || 'friends'
      })
      .select('id,region_id,message,visibility,created_at')
      .maybeSingle());
  };

  /* ---------------- Posts / Plans ---------------- */

  S.fetchPosts = async function () {
    if (!uid()) { return []; }
    var base = 'id,author_id,caption,city_id,region_id,place,trip_id,image_path,post_type,tags,visibility,created_at';
    var res = await S.client
      .from('posts')
      .select(base + ',like_count,comment_count')
      .order('created_at', { ascending: false })
      .limit(100);
    // 点赞/评论补丁还没执行时，退回不带计数的查询，避免整条动态流消失
    if (res.error && /like_count|comment_count|column .* does not exist/i.test(res.error.message || '')) {
      res = await S.client
        .from('posts')
        .select(base)
        .order('created_at', { ascending: false })
        .limit(100);
    }
    return unwrap(res) || [];
  };

  S.fetchMyPostLikes = async function () {
    if (!uid()) { return []; }
    return unwrap(await S.client
      .from('post_likes')
      .select('post_id')
      .eq('user_id', uid())) || [];
  };

  S.fetchPostComments = async function (postId) {
    if (!uid() || !postId) { return []; }
    var rows = unwrap(await S.client
      .from('post_comments')
      .select('id,post_id,user_id,content,reply_to_id,created_at')
      .eq('post_id', postId)
      .order('created_at', { ascending: false })
      .limit(200)) || [];
    // 取最近 200 条，再按时间正序展示
    return rows.slice().reverse();
  };

  S.addPostLike = async function (postId) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    return unwrap(await S.client
      .from('post_likes')
      .upsert({ post_id: postId, user_id: uid() }, { onConflict: 'post_id,user_id', ignoreDuplicates: true })
      .select('post_id'));
  };

  S.removePostLike = async function (postId) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    return unwrap(await S.client
      .from('post_likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', uid()));
  };

  S.addPostComment = async function (postId, content, replyToId) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    return unwrap(await S.client
      .from('post_comments')
      .insert({
        post_id: postId,
        user_id: uid(),
        content: (content || '').trim().slice(0, 200),
        reply_to_id: replyToId || null
      })
      .select('id,post_id,user_id,content,reply_to_id,created_at')
      .single());
  };

  S.fetchPostCounts = async function (postId) {
    if (!uid() || !postId) { return null; }
    return unwrap(await S.client
      .from('posts')
      .select('like_count,comment_count')
      .eq('id', postId)
      .maybeSingle());
  };

  S.createPost = async function (payload) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    var row = {
      author_id: uid(),
      caption: (payload.caption || '').slice(0, 500),
      city_id: payload.cityId || null,
      region_id: payload.cityId || null,
      place: (payload.place || '').slice(0, 60) || null,
      trip_id: payload.tripId || null,
      image_path: payload.imagePath || null,
      post_type: payload.type === 'plan' ? 'plan' : 'travel',
      tags: payload.tags || [],
      visibility: 'friends'
    };
    if (payload.clientId) { row.client_id = String(payload.clientId); }
    if (payload.createdAt) { row.created_at = payload.createdAt; }
    // 本地日志归属账号时用 client_id 幂等去重；普通发布没有 client_id，直接 insert
    if (row.client_id) {
      return unwrap(await S.client
        .from('posts')
        .upsert(row, { onConflict: 'author_id,client_id' })
        .select('id,created_at,image_path')
        .maybeSingle());
    }
    return unwrap(await S.client
      .from('posts')
      .insert(row)
      .select('id,created_at,image_path')
      .maybeSingle());
  };

  // 用 XHR 上传，才能拿到真实进度；路径固定为 uid/文件名
  S.uploadPostImage = function (file, onProgress) {
    return new Promise(function (resolve, reject) {
      if (!S.isRemote() || !uid()) { reject(new Error('AUTH_REQUIRED')); return; }
      var session = S.session;
      if (!session || !session.access_token) { reject(new Error('AUTH_REQUIRED')); return; }
      var allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (allowed.indexOf(file.type) < 0) { reject(new Error('UNSUPPORTED_IMAGE_TYPE')); return; }
      if (file.size > 5 * 1024 * 1024) { reject(new Error('IMAGE_TOO_LARGE')); return; }

      var ext = (file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (['jpg', 'jpeg', 'png', 'webp', 'gif'].indexOf(ext) < 0) {
        ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
      }
      var path = uid() + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
      var url = cfg.url.replace(/\/$/, '') + '/storage/v1/object/post-images/' +
        path.split('/').map(encodeURIComponent).join('/');
      var xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.setRequestHeader('apikey', cfg.key);
      xhr.setRequestHeader('Authorization', 'Bearer ' + session.access_token);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = function (e) {
        if (e.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300) { resolve({ path: path }); return; }
        var msg = 'UPLOAD_FAILED';
        try {
          var body = JSON.parse(xhr.responseText || '{}');
          msg = body.message || body.error || msg;
        } catch (e) {}
        reject(new Error(msg));
      };
      xhr.onerror = function () { reject(new Error('UPLOAD_NETWORK')); };
      xhr.send(file);
    });
  };

  S.signPostImage = async function (path) {
    if (!path || !S.isRemote()) { return ''; }
    var data = unwrap(await S.client.storage.from('post-images').createSignedUrl(path, 3600));
    return data && data.signedUrl ? data.signedUrl : '';
  };

  S.fetchPlans = async function () {
    if (!uid()) { return []; }
    return unwrap(await S.client
      .from('trips')
      .select('id,user_id,title,region_id,note,days,status,accept_companions,visibility,started_at,ended_at,created_at')
      .order('started_at', { ascending: true })
      .limit(100)) || [];
  };

  S.createPlan = async function (payload) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    var start = payload.date || new Date().toISOString().slice(0, 10);
    var startDate = new Date(start + 'T00:00:00+08:00');
    var endDate = new Date(startDate.getTime() + Math.max(1, payload.days || 1) * 86400000);
    return unwrap(await S.client
      .from('trips')
      .insert({
        user_id: uid(),
        title: (payload.title || '我的计划').slice(0, 80),
        region_id: payload.cityId || null,
        note: (payload.note || '').slice(0, 500) || null,
        days: Math.max(1, Math.min(60, payload.days || 1)),
        status: 'open',
        accept_companions: payload.acceptCompanions !== false,
        visibility: 'friends',
        started_at: startDate.toISOString(),
        ended_at: endDate.toISOString()
      })
      .select('id,started_at')
      .maybeSingle());
  };

  /* ---------------- 核心旅行数据：打卡 / 心愿单 ---------------- */

  var CHECKIN_FIELDS = 'id,client_id,region_id,city,place,note,photo_url,tags,privacy,verified,visited_on,checked_at,created_at';
  var CHECKIN_FALLBACK_FIELDS = 'id,region_id,city,note,photo_url,checked_at,created_at';

  S.fetchCheckins = async function () {
    if (!uid()) { return []; }
    var res = await S.client
      .from('checkins')
      .select(CHECKIN_FIELDS)
      .eq('user_id', uid())
      .order('checked_at', { ascending: false });
    // 迁移补丁还没执行时退回旧字段，避免整个拉取流程失败
    if (res.error && /client_id|place|tags|privacy|verified|visited_on|does not exist/i.test(res.error.message || '')) {
      res = await S.client
        .from('checkins')
        .select(CHECKIN_FALLBACK_FIELDS)
        .eq('user_id', uid())
        .order('checked_at', { ascending: false });
    }
    return unwrap(res) || [];
  };

  S.saveCheckin = async function (row) {
    if (!uid()) { throw new Error('AUTH_REQUIRED'); }
    var payload = {
      user_id: uid(),
      client_id: String(row.clientId),
      region_id: row.regionId,
      city: row.city || null,
      place: row.place || null,
      note: (row.note || '').slice(0, 500) || null,
      tags: row.tags || [],
      privacy: row.privacy === 'friends' ? 'friends' : 'private',
      verified: !!row.verified,
      visited_on: row.visitedOn || null
    };
    return unwrap(await S.client
      .from('checkins')
      .upsert(payload, { onConflict: 'user_id,client_id' })
      .select(CHECKIN_FIELDS)
      .maybeSingle());
  };

  S.deleteCheckin = async function (clientId) {
    if (!uid() || !clientId) { return; }
    return unwrap(await S.client
      .from('checkins')
      .delete()
      .eq('user_id', uid())
      .eq('client_id', String(clientId)));
  };

  S.fetchWishlist = async function () {
    if (!uid()) { return []; }
    var res = await S.client
      .from('wishlist_items')
      .select('region_id,created_at')
      .eq('user_id', uid())
      .order('created_at', { ascending: true });
    // 迁移补丁还没执行时不阻断其他旅行数据
    if (res.error) {
      console.warn('[TB_SB] 心愿单读取失败（可能需要执行旅行数据补丁）', res.error.message || res.error);
      return [];
    }
    return res.data || [];
  };

  S.addWishlist = async function (regionId) {
    if (!uid() || !regionId) { return; }
    return unwrap(await S.client
      .from('wishlist_items')
      .upsert({ user_id: uid(), region_id: regionId }, { onConflict: 'user_id,region_id', ignoreDuplicates: true })
      .select('region_id'));
  };

  S.removeWishlist = async function (regionId) {
    if (!uid() || !regionId) { return; }
    return unwrap(await S.client
      .from('wishlist_items')
      .delete()
      .eq('user_id', uid())
      .eq('region_id', regionId));
  };

  S.claimBadges = async function (badgeIds) {
    if (!uid() || !badgeIds || !badgeIds.length) { return; }
    return unwrap(await S.client.rpc('claim_user_badges', { p_badges: badgeIds }));
  };

  /* ---------------- Badges ---------------- */

  S.fetchBadges = async function () {
    if (!S.isRemote()) { return []; }
    return unwrap(await S.client
      .from('badges')
      .select('id,name,description,icon_url,bird_type,category,sort_order')
      .order('sort_order', { ascending: true })) || [];
  };

  S.fetchUserBadges = async function () {
    if (!uid()) { return []; }
    return unwrap(await S.client
      .from('user_badges')
      .select('badge_id,awarded_at')) || [];
  };

  global.TB_SB = S;

  // 提前初始化：app.js 里的写操作会读取 TB_SYNC，同步层自己等待 TB_SB.init()
  S.init();
})(window);
