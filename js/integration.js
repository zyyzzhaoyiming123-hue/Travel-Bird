/* Travel Bird · 站点整合层
 * 1) 首次访问开场演示  2) 地球屏动态背景与夜光
 * 3) 无 WebGL 时的同源地球兜底  4) 小鸟表情互动
 * 5) 漂流瓶开瓶动效
 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LS_INTRO = 'tb.intro.seen.v1';
  var LS_WX = 'tb.weather.v1';

  function lsGet(k, d) {
    try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* =========================================================
     一、首页开场演示
     ========================================================= */
  var intro = $('#intro-cinema');
  var introFrame = $('#intro-frame');
  var introSkip = $('#intro-skip');
  var introTimer = 0;
  var introHideTimer = 0;

  function showIntro() {
    if (!intro || !introFrame) { return; }
    clearTimeout(introHideTimer);
    intro.hidden = false;
    intro.classList.remove('is-hiding');
    document.body.classList.add('intro-playing');
    introFrame.src = 'hero/index.html?embed=1&v=10';
    clearTimeout(introTimer);
    introTimer = setTimeout(finishIntro, 21500);
    try { introFrame.focus(); } catch (e) {}
  }

  function finishIntro() {
    if (!intro || intro.hidden || intro.classList.contains('is-hiding')) { return; }
    clearTimeout(introTimer);
    intro.classList.add('is-hiding');
    document.body.classList.remove('intro-playing');
    lsSet(LS_INTRO, '1');
    introHideTimer = setTimeout(function () {
      intro.hidden = true;
      intro.classList.remove('is-hiding');
      introFrame.removeAttribute('src');
    }, 900);
  }

  function bootIntro() {
    // 分享落地页优先：带 ?share= / ?inv= 时不播放开场
    if (/[?&](?:share|inv)=/.test(location.search || '')) { return; }
    if (lsGet(LS_INTRO, '') === '1') { return; }
    setTimeout(showIntro, 720);
  }

  window.addEventListener('message', function (e) {
    if (e && e.data && e.data.type === 'tb-hero-done') { finishIntro(); }
  });
  if (introSkip) { introSkip.addEventListener('click', finishIntro); }
  var replayBtn = $('#replay-intro');
  if (replayBtn) { replayBtn.addEventListener('click', showIntro); }

  /* =========================================================
     二、背景氛围（四雨 + 晴天）
     ========================================================= */
  var WX_KEYS = ['meteor', 'drift', 'wind', 'sparse', 'clear'];
  var wx = { hero: null, hub: null };
  var wxKey = (function () {
    var v = lsGet(LS_WX, 'meteor');
    return WX_KEYS.indexOf(v) >= 0 ? v : 'meteor';
  })();
  var dock = $('#wx-dock');
  var wxToggle = $('#wx-toggle');
  var wxPanel = $('#wx-panel');

  function sceneName() { return document.body.dataset.scene || 'hero'; }
  function isGlobeScene() { var s = sceneName(); return s === 'hero' || s === 'china'; }

  function syncBeam() {
    var night = wxKey !== 'clear';
    var hero = $('#hero-beam');
    var hub = $('#hub-beam');
    if (hero) { hero.classList.toggle('is-on', night); }
    if (hub) { hub.classList.toggle('is-on', night); }
  }

  function syncWxButtons() {
    if (!wxPanel) { return; }
    $$('.wx-option', wxPanel).forEach(function (b) {
      var on = b.getAttribute('data-wx') === wxKey;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (wxToggle) {
      wxToggle.classList.toggle('is-clear', wxKey === 'clear');
      wxToggle.setAttribute('aria-label', '背景氛围：' + (wxKey === 'clear' ? '晴天云海' : '夜雨'));
    }
  }

  function applyWeather(key, persist) {
    if (WX_KEYS.indexOf(key) < 0) { key = 'meteor'; }
    wxKey = key;
    if (persist) { lsSet(LS_WX, key); }
    document.body.classList.toggle('wx-clear', key === 'clear');
    document.body.classList.toggle('wx-night', key !== 'clear');
    if (wx.hero) { wx.hero.setMode(key); }
    if (wx.hub) { wx.hub.setMode(key); }
    syncWxButtons();
    syncBeam();
    syncWxRun();
  }

  function ensureWeather() {
    if (!window.WeatherFX) { return; }
    var hc = $('#hero-weather');
    if (hc && !wx.hero) {
      wx.hero = window.WeatherFX.create(hc, { mode: wxKey, density: 0.72 });
    }
    var bc = $('#hub-weather');
    if (bc && !wx.hub) {
      wx.hub = window.WeatherFX.create(bc, { mode: wxKey, density: 0.62 });
    }
  }

  function syncWxRun() {
    var s = sceneName();
    if (wx.hero) {
      if (s === 'hero' && !document.hidden) { wx.hero.resize(); wx.hero.start(); } else { wx.hero.stop(); }
    }
    if (wx.hub) {
      if (s === 'china' && !document.hidden) { wx.hub.resize(); wx.hub.start(); } else { wx.hub.stop(); }
    }
    if (dock) { dock.classList.toggle('is-show', isGlobeScene()); }
  }

  if (wxToggle) {
    wxToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !dock.classList.contains('is-open');
      dock.classList.toggle('is-open', open);
      wxToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  if (wxPanel) {
    wxPanel.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('[data-wx]');
      if (!b) { return; }
      applyWeather(b.getAttribute('data-wx'), true);
      dock.classList.remove('is-open');
      if (wxToggle) { wxToggle.setAttribute('aria-expanded', 'false'); }
    });
  }
  document.addEventListener('click', function (e) {
    if (dock && dock.classList.contains('is-open') && !e.target.closest('#wx-dock')) {
      dock.classList.remove('is-open');
      if (wxToggle) { wxToggle.setAttribute('aria-expanded', 'false'); }
    }
  });
  document.addEventListener('visibilitychange', syncWxRun);

  /* =========================================================
     三、2D 地球兜底（与游戏地球同贴图，无 WebGL 时仍清晰可见）
     ========================================================= */
  var EARTH_SRC = 'assets/images/globe/earth.jpg?v=7';

  function createCanvasGlobe(host, opts) {
    opts = opts || {};
    if (!host || !host.getContext === undefined) { /* noop */ }
    host.classList.add('canvas-globe-host');
    host.innerHTML = '';
    var canvas = document.createElement('canvas');
    canvas.className = 'canvas-globe';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    if (!ctx) { return null; }

    var W = 0, H = 0, DPR = 1, R = 0, cx = 0, cy = 0;
    var img = new Image();
    var ready = false;
    img.onload = function () { ready = true; };
    img.src = EARTH_SRC;

    var centerLng = 105 * Math.PI / 180;
    var drag = false, lastX = 0, moved = 0;
    var spin = 0;
    var raf = 0;
    var running = false;
    var last = 0;

    function resize() {
      W = host.clientWidth || window.innerWidth;
      H = host.clientHeight || window.innerHeight;
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      var scale = opts.scale || 0.34;
      R = Math.min(W, H) * (window.innerWidth < 720 ? scale * 0.92 : scale);
      cx = W * (opts.cx == null ? 0.5 : opts.cx);
      cy = H * (opts.cy == null ? 0.54 : opts.cy);
    }

    function project(lat, lng) {
      var la = lat * Math.PI / 180;
      var d = lng * Math.PI / 180 - centerLng;
      var z = Math.cos(la) * Math.cos(d);
      if (z <= 0.02) { return null; }
      return { x: cx + R * Math.cos(la) * Math.sin(d), y: cy - R * Math.sin(la), z: z };
    }

    function drawMarkers() {
      var list = window.REGIONS;
      if (!opts.markers || !list) { return; }
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (!r.marker) { continue; }
        var p = project(r.marker.lat, r.marker.lon);
        if (!p) { continue; }
        var a = 0.32 + p.z * 0.55;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff6e6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = a * 0.32;
        ctx.fillStyle = '#ffcf94';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawChinaGlow() {
      var p = project(35.5, 104.5);
      if (!p) { return; }
      var night = wxKey !== 'clear';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R * 0.42);
      g.addColorStop(0, night ? 'rgba(255,214,150,.40)' : 'rgba(255,236,196,.22)');
      g.addColorStop(0.42, night ? 'rgba(255,186,120,.14)' : 'rgba(255,220,170,.08)');
      g.addColorStop(1, 'rgba(255,190,130,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, R * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = night ? 0.95 : 0.6;
      ctx.fillStyle = '#fff5de';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!ready) { return; }

      // 大气层
      var at = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.22);
      at.addColorStop(0, 'rgba(190,228,255,0)');
      at.addColorStop(0.68, 'rgba(190,228,255,.20)');
      at.addColorStop(1, 'rgba(190,228,255,0)');
      ctx.fillStyle = at;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2);
      ctx.fill();

      // 球体：按经度分列贴图
      var texW = img.naturalWidth, texH = img.naturalHeight;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      var step = 1;
      for (var x = -R; x < R; x += step) {
        var ratio = Math.max(-0.999, Math.min(0.999, x / R));
        var dLon = Math.asin(ratio);
        var srcX = ((centerLng + dLon + Math.PI) / (Math.PI * 2)) * texW;
        srcX = ((srcX % texW) + texW) % texW;
        var sw = Math.max(1.2, texW / (Math.PI * R) * step * 1.1);
        ctx.drawImage(img, srcX, 0, sw, texH, cx + x, cy - R, step + 0.6, R * 2);
      }

      // 明暗与高光
      var sh = ctx.createRadialGradient(cx + R * 0.2, cy - R * 0.42, R * 0.08, cx, cy, R * 1.02);
      sh.addColorStop(0, 'rgba(255,255,255,.24)');
      sh.addColorStop(0.42, 'rgba(255,255,255,.08)');
      sh.addColorStop(0.76, 'rgba(4,18,30,.10)');
      sh.addColorStop(1, 'rgba(3,12,20,.46)');
      ctx.fillStyle = sh;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      drawChinaGlow();
      drawMarkers();
      ctx.restore();

      // 边缘柔光
      ctx.strokeStyle = 'rgba(235,246,255,.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, R - 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    function frame(now) {
      if (!running) { return; }
      raf = requestAnimationFrame(frame);
      var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      if (!drag && !opts.static) { spin += dt * 0.026; centerLng += dt * 0.026; }
      if (spin > Math.PI * 2) { spin -= Math.PI * 2; }
      draw();
    }

    function start() { if (running) { return; } running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    function stop() { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    canvas.addEventListener('pointerdown', function (e) {
      drag = true; lastX = e.clientX; moved = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) { return; }
      var dx = e.clientX - lastX;
      lastX = e.clientX;
      moved += Math.abs(dx);
      centerLng += dx * 0.006;
    });
    canvas.addEventListener('pointerup', function () {
      drag = false;
      if (moved < 6 && opts.onEnter) { opts.onEnter(); }
    });
    canvas.addEventListener('pointercancel', function () { drag = false; });

    window.addEventListener('resize', resize);
    resize();
    start();
    return { start: start, stop: stop, resize: resize, el: canvas };
  }

  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  function ensureHeroGlobeFallback(force) {
    var host = $('#globe-mount');
    if (!host) { return; }
    if (host.querySelector('canvas')) { return; }
    // 3D 初始化是异步的：WebGL 可用时先等它，避免两个地球叠在一起
    if (!force && webglAvailable()) { return; }
    // WebGL 不可用：用同源贴图的 2D 地球保证首屏完整
    createCanvasGlobe(host, {
      scale: 0.33, cx: 0.5, cy: 0.55,
      onEnter: function () { if (window.TB_APP) { window.TB_APP.goChina(); } else { var b = $('#btn-hero-map'); if (b) { b.click(); } } }
    });
    host.classList.add('is-fallback');
  }

  function ensureHubGlobeFallback(force) {
    var host = $('#hub-globe');
    if (!host || host.querySelector('canvas')) { return; }
    if (!force && webglAvailable()) { return; }
    if (host.dataset.fallbackDone === '1') { return; }
    host.dataset.fallbackDone = '1';
    createCanvasGlobe(host, { scale: 0.36, cx: 0.54, cy: 0.5, markers: true });
  }

  /* =========================================================
     四、小鸟表情互动
     ========================================================= */
  var EXPR = {
    bluejay: ['idle', 'blink', 'happy', 'kiss', 'flap'],
    macaw: ['cheer', 'curious', 'surprise', 'angry'],
    owl: ['doze', 'think', 'shy', 'map'],
    yellow_parrot: ['laugh', 'dance', 'love', 'sneeze']
  };
  var EXPR_LABEL = {
    idle: '安静地看你', blink: '眨眨眼', happy: '开心', flap: '振翅', kiss: '亲亲',
    cheer: '欢呼', curious: '好奇', surprise: '惊喜', angry: '假装生气',
    doze: '打盹', think: '思考', shy: '害羞', map: '认路',
    laugh: '大笑', dance: '跳舞', love: '比心', sneeze: '打喷嚏'
  };
  var exprIndex = {};
  var exprTimer = 0;

  function currentBirdType() {
    var active = $('.bird-option.is-active');
    if (active && active.dataset.type) { return active.dataset.type; }
    var home = $('#home-bird-3d');
    if (home && home.dataset.bird) { return home.dataset.bird; }
    return 'bluejay';
  }

  var EXPR_VERSION = '?v=9';
  var EXPR_CARD_VERSION = '?v=4';
  function exprPath(type, key) {
    if (type === 'bluejay') { return 'hero/assets/bird-' + key + '.webp' + EXPR_VERSION; }
    return 'assets/expressions/' + type + '-' + key + '.webp' + EXPR_CARD_VERSION;
  }

  function nextExpression(type) {
    var list = EXPR[type] || EXPR.bluejay;
    var i = exprIndex[type] == null ? -1 : exprIndex[type];
    i = (i + 1) % list.length;
    exprIndex[type] = i;
    return list[i];
  }

  function prefetchExpressions(type) {
    var list = EXPR[type] || EXPR.bluejay;
    list.forEach(function (k) { var im = new Image(); im.src = exprPath(type, k); });
  }

  /* 选鸟页 */
  var stageImg = $('#stage-expression');
  var stageMount = $('#stage-mount');
  var petBtn = $('#pet-bird');
  var stageNote = $('#stage-bird-note');

  function showStageExpression(key, initial) {
    if (!stageImg) { return; }
    var type = currentBirdType();
    var list = EXPR[type] || EXPR.bluejay;
    if (initial) {
      key = list[0];
      exprIndex[type] = 0;
    } else if (!key || list.indexOf(key) < 0) {
      key = nextExpression(type);
    }
    stageImg.src = exprPath(type, key);
    stageImg.hidden = false;
    stageImg.dataset.expr = key;
    if (stageMount) { stageMount.classList.add('is-expressing'); }
    var scene = $('#scene-bird');
    if (scene) {
      scene.classList.add('is-petting');
      clearTimeout(exprTimer);
      exprTimer = setTimeout(function () { scene.classList.remove('is-petting'); }, 620);
    }
    if (stageNote) {
      stageNote.textContent = initial
        ? '轻点小鸟，或按下面的按钮换表情'
        : '它' + (EXPR_LABEL[key] || '换了个表情') + ' · 再戳一下试试';
    }
  }

  function hideStageExpression() {
    if (stageImg) { stageImg.hidden = true; stageImg.removeAttribute('src'); }
    if (stageMount) { stageMount.classList.remove('is-expressing'); }
    if (stageNote) { stageNote.textContent = '轻点小鸟，也会换一个表情'; }
  }

  // 供选鸟卡片调用：切换后立即更新 2D 主视觉
  window.TB_EXPR = {
    show: function (key, initial) { showStageExpression(key, initial); },
    prefetch: function (type) { prefetchExpressions(type); }
  };

  if (petBtn) {
    petBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      showStageExpression();
    });
  }
  if (stageMount) {
    stageMount.addEventListener('click', function (e) {
      if (e.target.closest('#pet-bird')) { return; }
      showStageExpression();
    });
  }
  if (stageImg) {
    stageImg.addEventListener('click', function () { showStageExpression(); });
  }
  $$('.bird-option').forEach(function (b) {
    b.addEventListener('click', function () {
      exprIndex = {};
      prefetchExpressions(b.dataset.type || 'bluejay');
      setTimeout(function () { showStageExpression(null, true); }, 40);
    });
  });

  /* 鸟巢卡片 */
  function bindNestBird() {
    var home = $('#home-bird-3d');
    if (!home || home.dataset.exprBound === '1') { return; }
    if (!home.dataset.bird) { return; }
    home.dataset.exprBound = '1';
    home.classList.add('is-interactive-bird');
    var img = document.createElement('img');
    img.className = 'home-expression';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.hidden = true;
    home.appendChild(img);
    var tip = document.createElement('span');
    tip.className = 'home-expression-tip';
    tip.textContent = '摸一摸小鸟';
    home.appendChild(tip);

    function cycle(e) {
      if (e) { e.stopPropagation(); }
      var type = home.dataset.bird || currentBirdType();
      var key = nextExpression(type);
      img.src = exprPath(type, key);
      img.hidden = false;
      home.classList.add('is-expressing');
      home.classList.remove('is-petting');
      void home.offsetWidth;
      home.classList.add('is-petting');
      tip.textContent = '它' + (EXPR_LABEL[key] || '换了个表情');
      clearTimeout(exprTimer);
      exprTimer = setTimeout(function () { home.classList.remove('is-petting'); }, 620);
    }
    home.addEventListener('click', cycle);
    home.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycle(e); }
    });
    if (!home.hasAttribute('tabindex')) { home.setAttribute('tabindex', '0'); }
    home.setAttribute('role', 'button');
    home.setAttribute('aria-label', '摸一摸小鸟，切换表情');
  }

  /* =========================================================
     五、漂流瓶开瓶动效 + 随机祝福
     ========================================================= */
  var BLESSINGS = [
    '愿你此去，风从背后吹，路在脚边亮。',
    '把想见的海，装进下一段航程里。',
    '慢一点也没关系，风景不会先走。',
    '愿你在陌生的城里，遇见熟稔的温柔。',
    '这一程不必赶路，去成为路上的一部分。',
    '把小小的勇气带上，它会替你推开一扇门。',
    '愿你抬头有光，低头有路，身旁有风。',
    '世界很大，但总有一盏灯为你留着。',
    '愿你在山海之间，找到自己的节奏。',
    '每一次出发，都是给未来的一封回信。',
    '愿你路过的人间，处处值得。',
    '把今天的风收好，明天还要用。'
  ];

  function randomBlessing() {
    return BLESSINGS[(Math.random() * BLESSINGS.length) | 0];
  }

  function playBottleOpen() {
    var card = $('.bottle-card');
    var modal = $('#bottle-modal');
    var bless = $('#bottle-blessing');
    if (!modal || modal.hidden) { return; }
    if (bless) { bless.textContent = randomBlessing(); }
    if (!card) { return; }
    card.classList.remove('is-opening', 'is-revealed');
    void card.offsetWidth;
    card.classList.add('is-opening');
    clearTimeout(exprTimer);
    exprTimer = setTimeout(function () {
      card.classList.remove('is-opening');
      card.classList.add('is-revealed');
    }, 3400);
  }

  function watchBottleModal() {
    var modal = $('#bottle-modal');
    if (!modal) { return; }
    if (window.MutationObserver) {
      new MutationObserver(function () {
        if (!modal.hidden) { setTimeout(playBottleOpen, 60); }
      }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  /* =========================================================
     六、场景钩子
     ========================================================= */
  function iconSvg(id, cls) {
    return '<svg class="' + (cls || 'btn-ico') + '" viewBox="0 0 48 48" aria-hidden="true"><use href="assets/icons.svg#' + id + '"/></svg>';
  }

  function injectUiIcons() {
    var map = {
      '#btn-start': 'i-compass',
      '#btn-hero-map': 'i-map',
      '#btn-world-next': 'i-compass',
      '#btn-explore-map': 'i-map',
      '#btn-explore-travel': 'i-ticket',
      '#btn-nest-ground': 'i-footprint',
      '#btn-nest-map': 'i-map',
      '#bottle-stay': 'i-bottle',
      '#bottle-map': 'i-map',
      '#bottle-nest': 'i-nest',
      '#post-submit': 'i-postcard',
      '#plan-submit': 'i-ticket',
      '#checkin-submit': 'i-camera',
      '#trips-checkin': 'i-camera',
      '#trips-new-plan': 'i-calendar',
      '#hub-record': 'i-postcard'
    };
    Object.keys(map).forEach(function (sel) {
      var el = $(sel);
      if (!el || el.querySelector('.btn-ico')) { return; }
      el.insertAdjacentHTML('afterbegin', iconSvg(map[sel]));
    });
    var search = $('.hub-search');
    var input = $('#hub-search-input');
    if (search && input && !search.querySelector('svg')) {
      search.insertAdjacentHTML('afterbegin', iconSvg('i-search', 'search-ico'));
    }
    var filters = $$('.hub-filter');
    filters.forEach(function (f, i) {
      if (f.querySelector('.filter-ico')) { return; }
      var id = ['i-compass', 'i-pin', 'i-camera', 'i-bird'][i % 4];
      f.insertAdjacentHTML('afterbegin', iconSvg(id, 'filter-ico'));
    });
    [['#trips-tabs .seg-btn', ['i-heart', 'i-calendar', 'i-pin', 'i-bird']],
      ['#cabinet-tabs .seg-btn', ['i-compass', 'i-pin', 'i-bottle']]].forEach(function (pair) {
      $$(pair[0]).forEach(function (btn, i) {
        if (btn.querySelector('.seg-ico')) { return; }
        btn.insertAdjacentHTML('afterbegin', iconSvg(pair[1][i % pair[1].length], 'seg-ico'));
      });
    });
  }

  function onScene() {
    var s = sceneName();
    syncWxRun();
    if (s === 'bird') {
      prefetchExpressions(currentBirdType());
      setTimeout(function () { showStageExpression(null, true); }, 80);
    }
    if (s === 'home') { bindNestBird(); prefetchExpressions(currentBirdType()); }
    if (s === 'china') {
      setTimeout(function () { ensureHubGlobeFallback(false); }, 700);
      setTimeout(function () { ensureHubGlobeFallback(true); }, 2600);
    }
    if (s === 'hero') {
      ensureHeroGlobeFallback(false);
      var host = $('#globe-mount');
      if (host) { host.classList.remove('is-fallback-off'); }
    }
  }

  function observeScene() {
    if (!window.MutationObserver) { return; }
    new MutationObserver(onScene).observe(document.body, { attributes: true, attributeFilter: ['data-scene'] });
  }

  function boot() {
    document.body.classList.add('tb-ready');
    applyWeather(wxKey, false);
    ensureWeather();
    applyWeather(wxKey, false);
    syncWxRun();
    observeScene();
    onScene();
    injectUiIcons();
    setTimeout(injectUiIcons, 1200);
    watchBottleModal();
    bindNestBird();
    bootIntro();
    // WebGL 初始化失败时浏览器控制台会有报错，这里延迟兜底，不阻塞页面
    setTimeout(function () {
      ensureHeroGlobeFallback(false);
      if (sceneName() === 'china') { ensureHubGlobeFallback(false); }
    }, 900);
    setTimeout(function () {
      ensureHeroGlobeFallback(true);
      if (sceneName() === 'china') { ensureHubGlobeFallback(true); }
    }, 2800);
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }

  window.TB_INTEGRATION = {
    showIntro: showIntro,
    applyWeather: applyWeather,
    playBottleOpen: playBottleOpen
  };
})();
