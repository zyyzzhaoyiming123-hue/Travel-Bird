/* =========================================================
   Travel Bird · 三维地球组件（Globe.gl + Three.js）
   - 首页探索 / 我的旅程复用同一套地球渲染与数据图层
   - 本地资源：globe.gl（UMD）、three、GLTFLoader、内嵌 GLB
   - 无 WebGL 时由 app.js 回退到原有 SVG 地图
   ========================================================= */
(function (global) {
  'use strict';

  var STORE_KEY = 'travelbird_v3_store';
  var EARTH_R = 100;
  var IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(navigator.userAgent) || window.innerWidth < 720;

  function store() {
    try {
      var key = global.TB_STORE_KEY || STORE_KEY;
      return JSON.parse(localStorage.getItem(key) || '{}');
    } catch (e) { return {}; }
  }
  function social() { return global.TB_SOCIAL || { friends: [], posts: [], plans: [], friendsMap: {} }; }
  function regions() { return global.REGIONS || []; }
  function region(id) {
    var list = regions();
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) { return list[i]; } }
    return null;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function dateVal(s) { return new Date(String(s || '').replace(/\./g, '-')).getTime() || 0; }
  function kmBetween(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLon = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function cityLL(c) { return { lat: c.lat, lng: c.lng }; }

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(global.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  /* ---------------- 高清地球贴图（优先使用美术资源） ---------------- */
  var TEX_W = IS_MOBILE ? 1536 : 2048, TEX_H = TEX_W / 2;
  var ASSETS = global.TB_ASSETS || {};
  
  // 优先使用美术资源中的高清贴图
  var EARTH_URL = (ASSETS.globe && ASSETS.globe.earth) || null;
  var CLOUD_URL = (ASSETS.globe && ASSETS.globe.clouds) || null;
  
  // 如果美术资源不可用，回退到 Canvas 绘制方案
  function checkAssetAvailability(url, callback) {
    if (!url) { callback(false); return; }
    var img = new Image();
    img.onload = function () { callback(true); };
    img.onerror = function () { callback(false); };
    img.src = url;
  }
  
  // 同步检查（通过创建图片对象）
  (function verifyAssets() {
    var missing = false;
    // 这里保留原始 EARTH_URL，如果加载失败会在 globe-stage 内部回退
  })();
  function projX(lon) { return (lon + 180) / 360 * TEX_W; }
  function projY(lat) { return (90 - lat) / 180 * TEX_H; }
  function ringArea(ring) {
    var s = 0;
    for (var i = 0; i < ring.length - 1; i++) { s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]; }
    return Math.abs(s) / 2;
  }
  function chaikin(ring, iterations) {
    var pts = ring.slice();
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) { pts.pop(); }
    for (var k = 0; k < iterations; k++) {
      var out = [];
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i], q = pts[(i + 1) % pts.length];
        out.push([p[0] * 0.72 + q[0] * 0.28, p[1] * 0.72 + q[1] * 0.28]);
        out.push([p[0] * 0.28 + q[0] * 0.72, p[1] * 0.28 + q[1] * 0.72]);
      }
      pts = out;
    }
    return pts;
  }
  function unwrapRing(ring) {
    var pts = [], prev = ring[0][0], acc = 0;
    for (var i = 0; i < ring.length; i++) {
      var lon = ring[i][0], d = lon - prev;
      if (d > 180) { acc -= 360; } else if (d < -180) { acc += 360; }
      prev = lon;
      pts.push([lon + acc, ring[i][1]]);
    }
    return pts;
  }

  function earthTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = TEX_W; canvas.height = TEX_H;
    var ctx = canvas.getContext('2d');
    var world = global.WORLD_DATA || { countries: [] };

    // 海洋：柔和渐变 + 浅浅波纹
    var ocean = ctx.createLinearGradient(0, 0, 0, TEX_H);
    ocean.addColorStop(0, '#8fd4f4');
    ocean.addColorStop(0.42, '#6bbdea');
    ocean.addColorStop(0.6, '#5fb1e3');
    ocean.addColorStop(1, '#7cc9ef');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    for (var i = 0; i < 26; i++) {
      var y = 90 + i * 36;
      ctx.beginPath();
      for (var x = 0; x <= TEX_W; x += 24) {
        var yy = y + Math.sin((x / TEX_W) * Math.PI * (3 + i % 3) + i) * 7;
        if (x === 0) { ctx.moveTo(x, yy); } else { ctx.lineTo(x, yy); }
      }
      ctx.stroke();
    }
    ctx.restore();

    // 陆地：奶油绿 + 深一点的海岸描边
    var landGrad = ctx.createLinearGradient(0, 0, 0, TEX_H);
    landGrad.addColorStop(0, '#c9f3b9');
    landGrad.addColorStop(0.45, '#a4e2a3');
    landGrad.addColorStop(1, '#8fd694');

    var paths = [];
    world.countries.forEach(function (c) {
      var path = new Path2D(), has = false;
      for (var ri = 0; ri < c.p.length; ri++) {
        var ring = c.p[ri];
        if (ringArea(ring) < 0.32) { continue; }
        var pts = chaikin(unwrapRing(ring), 2);
        for (var i = 0; i < pts.length; i++) {
          var px = projX(pts[i][0]), py = projY(pts[i][1]);
          if (i === 0) { path.moveTo(px, py); } else { path.lineTo(px, py); }
        }
        path.closePath();
        has = true;
      }
      if (has) { paths.push(path); }
    });

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    paths.forEach(function (path) {
      for (var k = -1; k <= 1; k++) {
        ctx.save();
        ctx.translate(k * TEX_W, 0);
        ctx.fillStyle = landGrad;
        ctx.fill(path, 'evenodd');
        ctx.strokeStyle = '#5fae7b';
        ctx.lineWidth = 5;
        ctx.stroke(path);
        ctx.restore();
      }
    });

    // 极地薄雪
    var snowTop = ctx.createLinearGradient(0, 0, 0, 96);
    snowTop.addColorStop(0, 'rgba(255,255,255,0.95)');
    snowTop.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = snowTop;
    ctx.fillRect(0, 0, TEX_W, 96);
    var snowBottom = ctx.createLinearGradient(0, TEX_H, 0, TEX_H - 80);
    snowBottom.addColorStop(0, 'rgba(255,255,255,0.9)');
    snowBottom.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = snowBottom;
    ctx.fillRect(0, TEX_H - 80, TEX_W, 80);

    // 小岛上的浅色高光
    ctx.globalAlpha = 0.18;
    paths.forEach(function (path) {
      ctx.save();
      ctx.translate(0, -6);
      ctx.fillStyle = '#ffffff';
      ctx.fill(path, 'evenodd');
      ctx.restore();
    });
    ctx.globalAlpha = 1;

    return canvas.toDataURL('image/png');
  }

  function cloudTexture() {
    var cw = IS_MOBILE ? 768 : 1024, ch = cw / 2;
    var canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    var ctx = canvas.getContext('2d');
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var i = 0; i < 22; i++) {
      var cx = rnd() * cw;
      var cy = ch * 0.1 + rnd() * ch * 0.8;
      var scale = 12 + rnd() * 26;
      var puffs = 3 + Math.floor(rnd() * 4);
      for (var p = 0; p < puffs; p++) {
        var px = cx + (rnd() - 0.5) * scale * 2.4;
        var py = cy + (rnd() - 0.5) * scale * 0.7;
        var r = scale * (0.55 + rnd() * 0.9);
        var g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(255,255,255,0.82)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.42)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas.toDataURL('image/png');
  }

  /* ---------------- 组件 ---------------- */
  function GlobeStage(container, opts) {
    this.el = container;
    this.opts = opts || {};
    this.mode = this.opts.mode || 'hub';
    this.world = null;
    this.ready = false;
    this.active = false;
    this.birdType = 'bluejay';
    this.birdName = '';
    this.homeCity = this.opts.homeCity || 'beijing';
    this.bird = null;
    this.clouds = null;
    this.trail = null;
    this.trailPts = [];
    this.markerEls = {};
    this.markerData = {};
    this.filterFn = null;
    this.baseArcs = [];
    this.baseRings = [];
    this.flight = null;
    this.replay = null;
    this.replayAnim = null;
    this.lastT = 0;
    this.raf = 0;
    this.encountered = {};
    this.cityList = (this.opts.cities || []).filter(function (c) { return c && c.lat != null && c.lng != null; });
    this.byId = {};
    this.cityList.forEach(function (c) { this.byId[c.id] = c; }, this);
    this.init();
  }

  GlobeStage.supported = hasWebGL;
  GlobeStage.create = function (el, opts) {
    if (!el || !global.Globe || !hasWebGL()) { return null; }
    return new GlobeStage(el, opts);
  };

  GlobeStage.prototype.init = function () {
    var self = this;
    this.el.classList.add('globe-stage');
    this.el.innerHTML = '<div class="globe-loading"><i></i><span>正在展开三维地球…</span></div>';

    var w = this.el.clientWidth || window.innerWidth;
    var h = this.el.clientHeight || window.innerHeight;

    var world = this.world = global.Globe()(this.el)
      .width(w)
      .height(h)
      .backgroundColor('rgba(0,0,0,0)')
      .showAtmosphere(true)
      .atmosphereColor('#6cbdf0')
      .atmosphereAltitude(0.02)
      .globeImageUrl(EARTH_URL || (EARTH_URL = earthTexture()))
      .htmlElementsData(this.mode === 'hero' ? [] : this.cityList)
      .htmlElement(function (d) { return self.markerElement(d); })
      .htmlAltitude(0.012)
      .arcsData([])
      .arcColor(function (d) { return d.color || '#e2603f'; })
      .arcStroke(function (d) { return d.kind === 'real' ? 0.88 : (d.kind === 'plan' ? 0.5 : 0.4); })
      .arcDashLength(function (d) { return d.kind === 'real' ? 0.62 : 0.26; })
      .arcDashGap(function (d) { return d.kind === 'real' ? 0.02 : 0.4; })
      .arcDashAnimateTime(function (d) { return d.kind === 'plan' ? 5200 : (d.kind === 'friend' ? 7000 : 0); })
      .arcAltitudeAutoScale(0.55)
      .ringsData([])
      .ringColor(function () { return '#5aa9e6'; })
      .ringMaxRadius(4.2)
      .ringPropagationSpeed(0.9)
      .ringRepeatPeriod(1800)
      .onGlobeReady(function () {
        self.ready = true;
        if (self.world) {
          try {
            var r = self.world.renderer();
            r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            // 关闭 toneMapping 和 gamma 校正，防止小鸟 Sprite 边缘发灰
            if (r.toneMapping != null) { r.toneMapping = global.THREE.NoToneMapping || 0; }
            if (r.gammaFactor != null) { r.gammaFactor = 1.0; }
            if (r.outputColorSpace != null && global.THREE.SRGBColorSpace != null) {
              r.outputColorSpace = global.THREE.SRGBColorSpace;
            }
            // 地球贴图：线性过滤 + 各向异性 + sRGB，消除放大时的块状模糊
            try {
              var gm = self.world.globeMaterial && self.world.globeMaterial();
              var gmap = gm && gm.map;
              if (gmap && global.THREE) {
                gmap.magFilter = global.THREE.LinearFilter;
                gmap.minFilter = global.THREE.LinearMipmapLinearFilter;
                gmap.generateMipmaps = true;
                gmap.anisotropy = r.capabilities && r.capabilities.getMaxAnisotropy ? r.capabilities.getMaxAnisotropy() : 8;
                if (global.THREE.SRGBColorSpace && gmap.colorSpace != null) { gmap.colorSpace = global.THREE.SRGBColorSpace; }
                gmap.needsUpdate = true;
              }
            } catch (e) {}
          } catch (e) {}
        }
        self.resize();
        if (self.mode === 'hero') {
          // 地球真正就绪后再定一次机位，确保首屏直接正对中国
          try {
            self.world.pointOfView({ lat: startLat, lng: startLng, altitude: startAlt }, 1);
            if (self.world.controls()) {
              self.world.controls().autoRotate = false;
              self.world.controls().update();
            }
          } catch (e) {}
        }
        self.setMarkerStates();
        self.applyFilter();
        // 主光源放到中国所在经度一侧，正面柔光，整体提亮且避免硬边高光
        try {
          self.world.scene().traverse(function (o) {
            if (o.isDirectionalLight) {
              o.intensity = 0.82;
              o.position.set(0.22, 0.58, -0.78).normalize();
            }
            if (o.isAmbientLight) {
              o.intensity = 0.88;
            }
          });
        } catch (e) {}
        if (self.mode === 'trips') {
          setTimeout(function () { self.applyReplayView(); }, 500);
        }
        self.onReady();
      });

    // 材质：不改变贴图颜色，只保留轻微高光
    var mat = world.globeMaterial();
    if (mat) {
      if (mat.color) { mat.color.setHex(0xffffff); }
      if (mat.emissive) { mat.emissive.setHex(0x000000); mat.emissiveIntensity = 0; }
      if (mat.specular) { mat.specular.setHex(0x000000); }
      mat.shininess = 8;
    }

    var ctrl = world.controls();
    if (ctrl) {
      ctrl.enablePan = false;
      ctrl.enableDamping = true;
      ctrl.dampingFactor = 0.08;
      ctrl.rotateSpeed = 0.55;
      ctrl.zoomSpeed = 0.75;
      ctrl.minDistance = EARTH_R * 1.32;
      ctrl.maxDistance = EARTH_R * 5.2;
      ctrl.autoRotate = false;
    }

    var startLat = this.mode === 'trips' ? 30 : (IS_MOBILE ? 27 : 20);
    var startLng = this.mode === 'trips' ? 105 : (IS_MOBILE ? 108 : 105);
    var startAlt = this.mode === 'trips' ? 1.85 : (this.mode === 'hero' ? (IS_MOBILE ? 4.4 : 2.48) : (IS_MOBILE ? 2.1 : 1.45));
    world.pointOfView({ lat: startLat, lng: startLng, altitude: startAlt }, 0);
    try {
      if (this.mode !== 'hero') { world.camera().up.set(0.24, 1, 0).normalize(); }
      if (world.controls()) { world.controls().update(); }
    } catch (e) {}
    if (this.mode === 'hero') {
      // 首屏：等地球挂载后再定一次机位，避免从默认大西洋一路扫过来
      [1200, 2400, 4200, 6200].forEach(function (delay) {
        setTimeout(function () {
          try {
            if (self.world) { self.world.pointOfView({ lat: startLat, lng: startLng, altitude: startAlt }, 1); }
          } catch (e) {}
        }, delay);
      });
      // 与探索页保持一致：中国经度一侧正面柔光
      try {
        world.scene().traverse(function (o) {
          if (o.isDirectionalLight) {
            o.intensity = 0.82;
            o.position.set(0.22, 0.58, -0.78).normalize();
          }
        });
      } catch (e) {}
    }

    // 探索主地球不渲染云层，避免遮挡陆地与城市标记
    if (this.mode !== 'hub' && this.mode !== 'hero') { this.addClouds(); }
    if (this.opts.showBird !== false && this.mode !== 'hero') {
      this.loadBird();
      this.buildHitButton();
      this.buildEncounter();
    }
    this.refreshLayers();
    this.bindEvents();
    this.setActive(false);

    setTimeout(function () {
      if (self.world) { self.resize(); }
      var ld = self.el.querySelector('.globe-loading');
      if (ld) { ld.classList.add('is-done'); }
    }, 300);
  };

  GlobeStage.prototype.onReady = function () {
    if (this.opts.onReady) { this.opts.onReady(this); }
  };

  GlobeStage.prototype.markerElement = function (d) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'globe-city';
    btn.dataset.city = d.id;
    btn.innerHTML = '<span class="gc-order" hidden></span><span class="gc-avatar" hidden></span>' +
      '<span class="gc-pin"><i class="gc-dot"></i><span class="gc-label">' + esc(d.name) + '</span></span>';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (btn.classList.contains('is-dim')) { return; }
      if (this.opts.onCity) { this.opts.onCity(d.id); }
    }.bind(this));
    this.markerEls[d.id] = btn;
    this.markerData[d.id] = d;
    return btn;
  };

  GlobeStage.prototype.setMarkerStates = function () {
    var st = store();
    var trips = st.trips || {};
    var checkins = (trips.checkins || []).slice().sort(function (a, b) { return dateVal(a.date) - dateVal(b.date); });
    var plans = trips.plans || [];
    var soc = social();
    var friendMap = {};
    var posts = soc.posts || [];
    posts.forEach(function (p) {
      if (!friendMap[p.cityId]) {
        friendMap[p.cityId] = { userId: p.userId, post: p };
      }
    });
    (soc.friends || []).forEach(function (f) {
      if (f.cityId && !friendMap[f.cityId]) { friendMap[f.cityId] = { userId: f.id, post: null }; }
    });
    var real = {}, plan = {}, virtual = {};
    checkins.forEach(function (c) { real[c.cityId] = 1; });
    plans.forEach(function (p) { plan[p.cityId] = 1; });
    (st.badges && st.badges.explore || []).forEach(function (id) { virtual[id] = 1; });
    var visited = {};
    if (this.mode === 'trips' && this.replay && this.replay.visits) {
      this.replay.visits.slice(0, (this.replay.idx || 0) + 1).forEach(function (v) { visited[v.cityId] = 1; });
    }
    var birdCity = this.homeCity;
    if (this.mode === 'trips' && this.replay && this.replay.visits && this.replay.visits.length) {
      var bi = Math.min(this.replay.idx || 0, this.replay.visits.length - 1);
      birdCity = this.replay.visits[bi].cityId;
    }

    var self = this;
    Object.keys(this.markerEls).forEach(function (id) {
      var el = self.markerEls[id];
      var f = friendMap[id];
      el.classList.toggle('is-friend', !!f);
      el.classList.toggle('is-real', !!real[id] || !!visited[id]);
      el.classList.toggle('is-plan', !!plan[id]);
      el.classList.toggle('is-virtual', !!virtual[id]);
      el.classList.toggle('is-bird-city', id === birdCity);
      if (self.mode === 'trips' && self.replay && self.replay.visits) {
        var onRoute = visited[id] || !!plan[id];
        el.classList.toggle('is-dim', !onRoute);
        var orderEl = el.querySelector('.gc-order');
        var at = -1;
        self.replay.visits.forEach(function (v, vi) { if (v.cityId === id) { at = vi; } });
        var curIdx = Math.min(self.replay.idx || 0, self.replay.visits.length - 1);
        if (at >= 0 && at <= curIdx) {
          orderEl.hidden = false;
          orderEl.textContent = String(at + 1);
          el.classList.toggle('is-current', at === curIdx);
        } else {
          orderEl.hidden = true;
          el.classList.remove('is-current');
        }
      }
      var av = el.querySelector('.gc-avatar');
      if (av) {
        if (f) {
          var u = (soc.friends || []).filter(function (x) { return x.id === f.userId; })[0] || { initial: '友', color: '#c98a3a', name: '好友' };
          av.hidden = false;
          av.textContent = u.initial || u.name.slice(0, 1);
          av.style.background = u.color || '#c98a3a';
          av.title = u.name + ' 的足迹';
        } else {
          av.hidden = true;
        }
      }
    });
  };

  GlobeStage.prototype.refreshLayers = function () {
    if (!this.world) { return; }
    var st = store();
    var trips = st.trips || {};
    var checkins = (trips.checkins || []).slice().sort(function (a, b) { return dateVal(a.date) - dateVal(b.date); });
    var plans = (trips.plans || []).slice();
    var soc = social();
    var arcs = [];
    var rings = [];
    var visited = {};
    var idx = this.mode === 'trips' && this.replay ? (this.replay.idx || 0) : checkins.length - 1;

    for (var i = 0; i < checkins.length; i++) {
      var a = this.byId[checkins[i].cityId];
      if (!a) { continue; }
      visited[checkins[i].cityId] = 1;
      if (i > 0) {
        var b = this.byId[checkins[i - 1].cityId];
        if (b && (this.mode !== 'trips' || i <= idx)) {
          arcs.push({
            startLat: b.lat, startLng: b.lng, endLat: a.lat, endLng: a.lng,
            color: '#e2603f', kind: 'real'
          });
        }
      }
    }

    // 未来计划：从当前位置出发的虚线
    var anchorId = st.profile && st.profile.homeCity || this.homeCity;
    if (checkins.length) { anchorId = checkins[Math.max(0, Math.min(idx, checkins.length - 1))].cityId; }
    var anchor = this.byId[anchorId];
    if (anchor) {
      plans.forEach(function (p) {
        var c = this.byId[p.cityId];
        if (!c || c.id === anchor.id) { return; }
        arcs.push({
          startLat: anchor.lat, startLng: anchor.lng, endLat: c.lat, endLng: c.lng,
          color: '#e6ac45', kind: 'plan'
        });
      }, this);
      // 好友足迹：好友所在城市 → 好友旅行记录城市
      var friendPairs = {};
      (soc.friends || []).forEach(function (f) {
        var home = this.byId[f.cityId];
        if (!home) { return; }
        (soc.posts || []).forEach(function (p) {
          if (p.userId !== f.id) { return; }
          var c = this.byId[p.cityId];
          if (!c || c.id === home.id) { return; }
          var key = home.id + '>' + c.id;
          if (friendPairs[key]) { return; }
          friendPairs[key] = 1;
          arcs.push({
            startLat: home.lat, startLng: home.lng, endLat: c.lat, endLng: c.lng,
            color: '#f08a8a', kind: 'friend'
          });
        }, this);
      }, this);
    }

    // 虚拟探索：只做光环，不连线
    (st.badges && st.badges.explore || []).forEach(function (id) {
      var c = this.byId[id];
      if (!c || visited[id]) { return; }
      rings.push({ lat: c.lat, lng: c.lng, color: '#5aa9e6' });
    }, this);

    this.baseArcs = arcs.slice(0, 24);
    this.baseRings = rings;
    this.world.arcsData(this.baseArcs);
    this.world.ringsData(this.baseRings);
    this.setMarkerStates();
    this.applyFilter();
    var self = this;
    setTimeout(function () { if (self.ready) { self.setMarkerStates(); self.applyFilter(); } }, 120);
  };

  GlobeStage.prototype.setFilter = function (fn) {
    this.filterFn = fn || null;
    this.applyFilter();
  };

  GlobeStage.prototype.applyFilter = function () {
    if (!this.filterFn) {
      Object.keys(this.markerEls).forEach(function (id) {
        this.markerEls[id].classList.remove('is-filtered');
      }, this);
      return;
    }
    Object.keys(this.markerEls).forEach(function (id) {
      this.markerEls[id].classList.toggle('is-filtered', !this.filterFn(id));
    }, this);
  };

  /* ---------- 云层 ---------- */
  GlobeStage.prototype.addClouds = function () {
    if (!global.THREE || !this.world) { return; }
    var tex;
    try {
      tex = new global.THREE.TextureLoader().load(CLOUD_URL || (CLOUD_URL = cloudTexture()));
      tex.wrapS = global.THREE.RepeatWrapping;
    } catch (e) { return; }
    var geo = new global.THREE.SphereGeometry(EARTH_R * 1.012, IS_MOBILE ? 36 : 56, IS_MOBILE ? 24 : 36);
    var mat = new global.THREE.MeshPhongMaterial({
      color: 0xffffff,
      alphaMap: tex,
      transparent: true,
      opacity: IS_MOBILE ? 0.42 : 0.5,
      depthWrite: false,
      side: global.THREE.FrontSide
    });
    this.clouds = new global.THREE.Mesh(geo, mat);
    this.world.scene().add(this.clouds);
  };

  /* ---------- 小鸟 ---------- */
  GlobeStage.prototype.loadBird = function () {
    var self = this;
    var type = (this.opts.getBird && this.opts.getBird() || {}).type || 'bluejay';
    this.birdType = type;
    var palette = (global.BirdFactory && BirdFactory.TYPES[type] && BirdFactory.TYPES[type].colors) || null;

    function finish(obj) {
      self.bird = obj;

      // Sprite 小鸟自带合理尺寸（scale 9），根节点不再缩放
      var geoScale = self.mode === 'trips' ? (IS_MOBILE ? 7.2 : 7.8) : (IS_MOBILE ? 8.6 : 6.8);
      var finalScale = obj.userData.globeScale ? 1.0 : geoScale;
      obj.scale.setScalar(finalScale);

      // 按住按钮显示小鸟正视图图标
      self.updateHitBird(type);

      // 检查是否是 Sprite 小鸟（有 'bird-sprite' 子节点）
      var hasSprite = obj.getObjectByName('bird-sprite') != null;
      
      if (!hasSprite && palette) {
        // 只有旧的 3D 几何体小鸟才需要遍历应用颜色
        obj.traverse(function (o) {
          if (o.isMesh && o.material) {
            var n = o.material.name;
            if (n && palette[n]) {
              o.material = new global.THREE.MeshLambertMaterial({
                color: palette[n],
                flatShading: true,
                transparent: !!o.material.transparent,
                opacity: o.material.opacity == null ? 1 : o.material.opacity,
                side: o.material.side
              });
              o.material.name = n;
            }
          }
        });
      }
      
      // 查找翅膀（Sprite 小鸟有透明占位翅膀，3D小鸟有真实翅膀）
      obj.userData.wings = [obj.getObjectByName('wingL'), obj.getObjectByName('wingR')];
      obj.userData.head = obj.getObjectByName('head');
      obj.userData.tail = obj.getObjectByName('tail');
      
      // Sprite 小鸟不需要翅膀拍动动画，确保不报错
      if (hasSprite) {
        obj.userData.wings = [null, null];  // Sprite 不需要独立翅膀动画
      }
      
      // 画布内的 Sprite 只负责 3D 位置/尺寸计算，显示交给唯一的 DOM 小鸟
      var drawSprite = obj.getObjectByName('bird-sprite');
      if (drawSprite) { drawSprite.visible = false; }
      self.world.scene().add(obj);
      self.placeBird(self.homeCity, true);
      if (self.mode === 'trips' && self.replay) {
        self.setReplay(self.replay.visits, self.replay.plans, self.replay.idx);
      }
    }

    if (global.BirdFactory) {
      finish(global.BirdFactory.create(type));
    }
  };

  GlobeStage.prototype.setBird = function (type, name) {
    this.birdType = type || this.birdType;
    this.birdName = name || '';
    this.updateHitBird(this.birdType);
    if (!this.bird) { return; }
    var palette = (global.BirdFactory && BirdFactory.TYPES[this.birdType] && BirdFactory.TYPES[this.birdType].colors) || null;
    if (palette) {
      this.bird.traverse(function (o) {
        if (o.isMesh && o.material && o.material.name && palette[o.material.name]) {
          o.material.color.set(palette[o.material.name]);
        }
      });
    }
  };

  GlobeStage.prototype.setHome = function (cityId) {
    this.homeCity = cityId || this.homeCity;
    if (this.bird && (!this.flight || !this.flight.active)) { this.placeBird(this.homeCity, true); }
    this.refreshLayers();
  };

  GlobeStage.prototype.placeBird = function (cityId, instant) {
    var c = this.byId[cityId] || this.byId[this.homeCity] || this.cityList[0];
    if (!c || !this.bird) { return; }
    this.birdLat = c.lat; this.birdLng = c.lng;
    this.setBirdPos(c.lat, c.lng, this.mode === 'trips' ? 0.055 : 0.018);
    var up = this.bird.position.clone().normalize();
    var east = new global.THREE.Vector3().crossVectors(new global.THREE.Vector3(0, 1, 0), up);
    if (east.lengthSq() < 0.001) { east.set(1, 0, 0); }
    this.orientBird(east.normalize());
    this.showHit();
    if (instant) { this.updateHitBtn(); }
  };

  GlobeStage.prototype.setBirdPos = function (lat, lng, alt) {
    if (!this.bird || !this.world) { return; }
    // globe.gl 高度单位是地球半径倍数；Sprite 有效半径 4.5 世界单位 = 0.045
    // 待机最低 0.05（贴地不穿模），飞行中由 stepFlight 传入弧线高度
    var a = (alt == null) ? 0.05 : alt;
    if (a < 0.05) { a = 0.05; }
    this.birdAlt = a;
    var v = this.world.getCoords(lat, lng, a);
    this.bird.position.set(v.x, v.y, v.z);
    this.birdLat = lat; this.birdLng = lng;
  };

  GlobeStage.prototype.orientBird = function (forward) {
    if (!this.bird || !global.THREE) { return; }
    var up = this.bird.position.clone().normalize();
    var f = forward ? forward.clone() : new global.THREE.Vector3(0, 0, 1);
    f.sub(up.clone().multiplyScalar(f.dot(up)));
    if (f.lengthSq() < 0.000001) { f.set(1, 0, 0); }
    f.normalize();
    var right = new global.THREE.Vector3().crossVectors(up, f).normalize();
    var up2 = new global.THREE.Vector3().crossVectors(f, right).normalize();
    var m = new global.THREE.Matrix4().makeBasis(right, up2, f);
    this.bird.quaternion.setFromRotationMatrix(m);
  };

  GlobeStage.prototype.updateHitBird = function (type, flying, t) {
    if (!this.hitBtn) { return; }
    var hitImg = this.hitBtn.querySelector('.gbh-bird');
    if (!hitImg) { return; }
    var key = type || this.birdType || 'bluejay';
    var A = global.TB_ASSETS || {};
    var src = (A.birdsFront && A.birdsFront[key]) || (A.birds && A.birds[key]) || '';
    var rot = 0;
    if (flying) {
      var frames = (A.birdFlight && A.birdFlight[key]) || [];
      if (frames.length) {
        src = frames[Math.floor((t || 0) * 9) % frames.length] || src;
        rot = Math.sin((t || 0) * 6) * 4;
      }
    }
    if (src && hitImg.getAttribute('src') !== src) { hitImg.src = src; }
    hitImg.style.transform = 'translate(-50%, -50%) rotate(' + rot.toFixed(2) + 'deg)';
  };

  GlobeStage.prototype.buildHitButton = function () {
    var self = this;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'globe-bird-hit';
    b.hidden = true;
    b.setAttribute('aria-label', '按住小飞鸟起飞');
    b.innerHTML = '<span class="gbh-ring"></span><span class="gbh-halo"></span><img class="gbh-bird" alt="" draggable="false">';
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
      self.beginCharge(e);
    });
    b.addEventListener('pointerup', function (e) { e.preventDefault(); e.stopPropagation(); self.endCharge(); });
    b.addEventListener('pointercancel', function () { self.endCharge(); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    b.addEventListener('keydown', function (e) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        self.beginCharge(e);
        setTimeout(function () { self.endCharge(); }, 1500);
      }
    });
    this.el.appendChild(b);
    this.hitBtn = b;
    // loadBird 为同步创建，finish 早于按钮生成；这里补上正视图
    this.updateHitBird(this.birdType);
    window.addEventListener('pointerup', function (e) {
      if (self.charge) { self.endCharge(); }
    });
    window.addEventListener('blur', function () { if (self.charge) { self.endCharge(); } });
  };

  GlobeStage.prototype.showHit = function () {
    if (!this.hitBtn) { return; }
    this.hitBtn.hidden = false;
  };

  GlobeStage.prototype.updateHitBtn = function () {
    if (!this.hitBtn || !this.world || !this.bird) { return; }
    try {
      var cam = this.world.camera && this.world.camera();
      var bp = this.bird.position;
      // 小鸟转到地球背面时图层与 3D Sprite 一起隐藏，避免穿透球体
      if (cam && cam.position && bp &&
          (cam.position.x * bp.x + cam.position.y * bp.y + cam.position.z * bp.z) <= 0.02) {
        this.hitBtn.style.opacity = '0';
        return;
      }
      var w = this.el.clientWidth || 1;
      var h = this.el.clientHeight || 1;
      var center = bp.clone().project(cam);
      var cx = (center.x * 0.5 + 0.5) * w;
      var cy = (-center.y * 0.5 + 0.5) * h;
      // 用 Sprite 的世界尺寸投影出屏幕直径，保证缩放时图层与球面实时同步
      var sprite = this.bird.getObjectByName('bird-sprite');
      var half = 4.5;
      if (sprite && global.THREE) {
        var ws = new global.THREE.Vector3();
        sprite.getWorldScale(ws);
        if (ws.x > 0) { half = ws.x * 0.5; }
      }
      var right = new global.THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
      var edge = bp.clone().add(right.multiplyScalar(half)).project(cam);
      var diameter = Math.abs(edge.x - center.x) * w;
      if (!isFinite(diameter) || diameter < 8) { diameter = 62; }
      diameter = clamp(diameter, 12, 320);
      var hitSize = clamp(diameter * 1.24, 44, 360);
      this.hitBtn.style.setProperty('--bird-size', diameter.toFixed(1) + 'px');
      this.hitBtn.style.setProperty('--hit-size', hitSize.toFixed(1) + 'px');
      var visible = cx > -hitSize && cy > -hitSize && cx < w + hitSize && cy < h + hitSize;
      this.hitBtn.style.opacity = visible ? '1' : '0';
      this.hitBtn.style.transform = 'translate(' + (cx - hitSize / 2).toFixed(1) + 'px,' + (cy - hitSize / 2).toFixed(1) + 'px)';
      var flying = !!(this.flight && this.flight.active) || !!this.charge;
      this.updateHitBird(this.birdType, flying, performance.now() / 1000);
    } catch (e) {}
  };

  /* ---------- 蓄力 & 飞行 ---------- */
  GlobeStage.prototype.beginCharge = function (e) {
    var info = this.opts.getBird ? this.opts.getBird() : {};
    if (!info.name) {
      if (this.opts.onNeedBird) { this.opts.onNeedBird(); }
      return;
    }
    if (this.flight && this.flight.active) { return; }
    this.closeEncounter();
    this.encountered = {};
    this.charge = { start: performance.now(), power: 0, raf: 0 };
    this.el.classList.add('is-charging');
    document.body.classList.add('is-globe-flying');
    if (this.opts.onFlightStart) { this.opts.onFlightStart(); }
    var self = this;
    function tick(now) {
      if (!self.charge) { return; }
      self.charge.power = clamp((now - self.charge.start) / 2400, 0, 1);
      self.hitBtn.style.setProperty('--p', (self.charge.power * 360).toFixed(0) + 'deg');
      self.updateHudCharge(self.charge.power);
      self.charge.raf = requestAnimationFrame(tick);
    }
    this.charge.raf = requestAnimationFrame(tick);
    this.startLoop();
  };

  GlobeStage.prototype.endCharge = function () {
    if (!this.charge) { return; }
    var power = this.charge.power;
    cancelAnimationFrame(this.charge.raf);
    this.charge = null;
    this.el.classList.remove('is-charging');
    this.hitBtn.style.setProperty('--p', '0deg');
    if (power < 0.06) {
      // 蓄力取消：恢复待机
      if (this.bird && this.bird.userData.setFly) { this.bird.userData.setFly(false); }
      this.updateHudIdle();
      document.body.classList.remove('is-globe-flying');
      if (this.opts.onFlightCancel) { this.opts.onFlightCancel(); }
      return;
    }
    this.launch(power);
  };

  GlobeStage.prototype.friendCities = function () {
    var soc = social(), map = {};
    (soc.posts || []).forEach(function (p) {
      if (p.userId && this.byId[p.cityId]) { map[p.cityId] = 1; }
    }, this);
    return Object.keys(map).map(function (id) { return this.byId[id]; }, this);
  };

  GlobeStage.prototype.chooseDestination = function (power) {
    var start = this.byId[this.homeCity] || this.byId[this.birdLat ? this.homeCity : 'beijing'];
    if (!start) { start = this.cityList[0]; }
    var maxKm = 420 + 2900 * power;
    var pool = this.cityList.filter(function (c) {
      if (c.id === start.id) { return false; }
      var d = kmBetween(cityLL(start), cityLL(c));
      return d > 60 && d <= maxKm;
    });
    if (!pool.length) {
      pool = this.cityList.filter(function (c) { return c.id !== start.id; });
    }
    // 优先挑选“会经过好友城市”的航线，让偶遇更自然
    try {
      var startV = this.asVec3(this.world.getCoords(start.lat, start.lng, 0));
      var friends = this.friendCities();
      var hits = pool.filter(function (c) {
        if (!friends.length) { return false; }
        var endV = this.asVec3(this.world.getCoords(c.lat, c.lng, 0));
        return friends.some(function (fc) {
          if (fc.id === c.id || fc.id === start.id) { return false; }
          var prox = this.routeProximity(startV, endV, fc.lat, fc.lng);
          return prox && prox.crossKm < 300 && prox.frac > 0.15 && prox.frac < 0.85;
        }, this);
      }, this);
      if (hits.length && Math.random() < 0.8) {
        return hits[Math.floor(Math.random() * hits.length)];
      }
    } catch (e) {}
    return pool[Math.floor(Math.random() * pool.length)] || start;
  };

  GlobeStage.prototype.asVec3 = function (p) {
    if (!p) { return null; }
    if (p.isVector3) { return p.clone(); }
    return new global.THREE.Vector3(p.x, p.y, p.z);
  };

  GlobeStage.prototype.launch = function (power) {
    var start = this.byId[this.homeCity] || this.byId[this.birdLat ? this.homeCity : 'beijing'] || this.cityList[0];
    var dest = this.chooseDestination(power);
    if (!start || !dest) { return; }
    var km = Math.round(kmBetween(cityLL(start), cityLL(dest)));
    this.flight = {
      active: true, power: power, startId: start.id, destId: dest.id,
      start: { lat: start.lat, lng: start.lng }, dest: { lat: dest.lat, lng: dest.lng },
      t: 0, duration: 1.4 + clamp(km / 1400, 0, 2.2), paused: false,
      km: km, interp: null
    };
    this.flight.v0 = this.asVec3(this.world.getCoords(start.lat, start.lng, 0));
    this.flight.v1 = this.asVec3(this.world.getCoords(dest.lat, dest.lng, 0));
    this.flight.omega = Math.acos(clamp(this.flight.v0.clone().normalize().dot(this.flight.v1.clone().normalize()), -1, 1));
    this.trailPts = [];
    this.createTrail();
    this.el.classList.add('is-flying');
    document.body.classList.add('is-globe-flying');
    // 起飞：切换到飞行帧动画
    if (this.bird && this.bird.userData.setFly) { this.bird.userData.setFly(true); }
    this.updateHudFlight(km);
    this.startLoop();
  };

  GlobeStage.prototype.createTrail = function () {
    if (!global.THREE || !this.world) { return; }
    this.clearTrail();
    var g = new global.THREE.BufferGeometry();
    var pos = new Float32Array(160 * 3);
    g.setAttribute('position', new global.THREE.BufferAttribute(pos, 3));
    var m = new global.THREE.LineBasicMaterial({ color: 0xff7a4d, transparent: true, opacity: 0.92 });
    var line = new global.THREE.Line(g, m);
    line.frustumCulled = false;
    this.trail = line;
    this.trailCount = 0;
    this.world.scene().add(line);
  };

  GlobeStage.prototype.addTrailPoint = function (v, alt) {
    if (!this.trail) { return; }
    var arr = this.trail.geometry.attributes.position.array;
    var i = this.trailCount * 3;
    if (i + 2 >= arr.length) { return; }
    arr[i] = v.x; arr[i + 1] = v.y; arr[i + 2] = v.z;
    this.trailCount++;
    this.trail.geometry.setDrawRange(0, this.trailCount);
    this.trail.geometry.attributes.position.needsUpdate = true;
  };

  GlobeStage.prototype.clearTrail = function () {
    if (!this.trail || !this.world) { return; }
    this.world.scene().remove(this.trail);
    if (this.trail.geometry) { this.trail.geometry.dispose(); }
    if (this.trail.material) { this.trail.material.dispose(); }
    this.trail = null;
    this.trailCount = 0;
  };

  GlobeStage.prototype.stepFlight = function (dt) {
    var f = this.flight;
    if (!f || !f.active || f.paused) { return; }
    f.t = clamp(f.t + dt / f.duration, 0, 1);
    var t = f.t;
    var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    var v = this.slerpVec(f.v0, f.v1, ease, 1 + 0.055 + Math.sin(Math.PI * t) * 0.13);
    var ll = this.world.toGeoCoords(v);
    var prevPos = this.bird.position.clone();
    this.setBirdPos(ll.lat, ll.lng, 0.07 + Math.sin(Math.PI * t) * 0.05);
    var fw = new global.THREE.Vector3().subVectors(this.bird.position, prevPos);
    if (fw.lengthSq() > 0.0001) { this.orientBird(fw); }
    this.addTrailPoint(v);
    // 飞行时镜头平滑跟随并适当拉远，让小鸟和轨迹都清晰可见
    this.followCamera(ll.lat, ll.lng, 1.05);
    this.tryEncounter(ll);
    if (t >= 1) { this.land(); }
  };

  GlobeStage.prototype.slerpVec = function (v0, v1, t, radiusMul) {
    var a = v0.clone().normalize(), b = v1.clone().normalize();
    var dot = clamp(a.dot(b), -1, 1);
    var om = Math.acos(dot);
    var v;
    if (om < 0.0001) {
      v = a.clone();
    } else {
      var s = Math.sin(om);
      v = a.clone().multiplyScalar(Math.sin((1 - t) * om) / s)
        .add(b.clone().multiplyScalar(Math.sin(t * om) / s));
    }
    return v.normalize().multiplyScalar(EARTH_R * radiusMul);
  };

  GlobeStage.prototype.followCamera = function (lat, lng, alt) {
    if (!this.world) { return; }
    // duration=200ms 平滑跟随，不要瞬间跳转
    // altitude 单位是相对于 EARTH_R 的倍数：0.86 表示 1.86 倍地球半径
    this.world.pointOfView({ lat: lat, lng: lng, altitude: alt || 1.1 }, 180);
  };

  GlobeStage.prototype.routeProximity = function (v0, v1, lat, lng) {
    if (!global.THREE) { return null; }
    var a = v0.clone().normalize(), b = v1.clone().normalize();
    var p = this.asVec3(this.world.getCoords(lat, lng, 0)).normalize();
    var n = new global.THREE.Vector3().crossVectors(a, b);
    var total = Math.acos(clamp(a.dot(b), -1, 1));
    if (n.lengthSq() < 1e-8 || total < 1e-6) { return null; }
    n.normalize();
    var cross = Math.asin(clamp(Math.abs(p.dot(n)), -1, 1));
    var along = Math.atan2(new global.THREE.Vector3().crossVectors(a, p).dot(n), a.dot(p));
    return { crossKm: cross * 6371, frac: along / total };
  };

  GlobeStage.prototype.tryEncounter = function (ll) {
    var soc = social();
    var self = this;
    var candidates = [];
    (soc.posts || []).forEach(function (p) {
      if (!p.userId) { return; }
      var c = self.byId[p.cityId];
      if (!c) { return; }
      if (c.id === self.flight.startId || c.id === self.flight.destId) { return; }
      var u = (soc.friends || []).filter(function (f) { return f.id === p.userId; })[0];
      if (!u) { return; }
      var prox = self.routeProximity(self.flight.v0, self.flight.v1, c.lat, c.lng);
      if (!prox) { return; }
      if (prox.crossKm < 300 && prox.frac > 0.06 && prox.frac < 0.94 && !self.encountered[c.id]) {
        candidates.push({ cityId: c.id, dist: prox.crossKm, frac: prox.frac, post: p, friend: u });
      }
    });
    if (!candidates.length) { return; }
    candidates.sort(function (a, b) { return b.frac - a.frac; });
    var pick = candidates[0];
    this.encountered[pick.cityId] = 1;
    this.flight.paused = true;
    this.pendingEncounter = pick;
    this.showEncounter(pick);
  };

  GlobeStage.prototype.land = function () {
    var f = this.flight;
    if (!f) { return; }
    f.active = false;
    // 降落：恢复待机正视图
    if (this.bird && this.bird.userData.setFly) { this.bird.userData.setFly(false); }
    var dest = this.byId[f.destId];
    if (dest) {
      this.homeCity = dest.id;
      this.placeBird(dest.id, true);
    }
    this.updateHudLand(f.km, dest ? dest.name : '');
    this.el.classList.remove('is-flying');
    document.body.classList.remove('is-globe-flying');
    var self = this;
    setTimeout(function () {
      self.clearTrail();
      self.updateHudIdle();
      if (self.opts.onFlightEnd) { self.opts.onFlightEnd({ cityId: f.destId, km: f.km }); }
    }, 1200);
  };

  GlobeStage.prototype.resumeFlight = function () {
    if (this.flight) { this.flight.paused = false; }
    this.closeEncounter();
    if (this.flight && this.flight.active) {
      this.startLoop();
    }
  };

  GlobeStage.prototype.stopAtEncounter = function (cityId) {
    var f = this.flight;
    this.closeEncounter();
    if (!f) { return; }
    f.active = false;
    this.homeCity = cityId;
    this.placeBird(cityId, true);
    this.el.classList.remove('is-flying');
    document.body.classList.remove('is-globe-flying');
    this.updateHudLand(f.km, (this.byId[cityId] || {}).name || '');
    var self = this;
    setTimeout(function () {
      self.clearTrail();
      self.updateHudIdle();
      if (self.opts.onCity) { self.opts.onCity(cityId); }
      if (self.opts.onFlightEnd) { self.opts.onFlightEnd({ cityId: cityId, km: f.km, stopped: true }); }
    }, 500);
  };

  /* ---------- 好友偶遇浮窗 ---------- */
  GlobeStage.prototype.buildEncounter = function () {
    var self = this;
    var el = document.createElement('div');
    el.className = 'globe-encounter';
    el.hidden = true;
    el.innerHTML = '<div class="ge-card" role="dialog" aria-label="飞行途中的好友偶遇">' +
      '<button class="ge-close" type="button" aria-label="关闭">×</button>' +
      '<div class="ge-media"></div>' +
      '<div class="ge-user"><span class="ge-avatar"></span><div><b></b><small></small></div></div>' +
      '<p class="ge-caption"></p>' +
      '<div class="ge-actions">' +
      '<button class="btn btn-warm" data-ge-stop type="button">停下来看看</button>' +
      '<button class="btn btn-ghost" data-ge-save type="button">收藏城市</button>' +
      '<button class="link-btn" data-ge-resume type="button">继续飞行</button>' +
      '</div></div>';
    this.el.appendChild(el);
    this.encEl = el;
    el.querySelector('.ge-close').addEventListener('click', function () { self.resumeFlight(); });
    el.querySelector('[data-ge-resume]').addEventListener('click', function () { self.resumeFlight(); });
    el.querySelector('[data-ge-stop]').addEventListener('click', function () {
      if (self.pendingEncounter) { self.stopAtEncounter(self.pendingEncounter.cityId); }
    });
    el.querySelector('[data-ge-save]').addEventListener('click', function () {
      if (!self.pendingEncounter) { return; }
      if (self.opts.onSaveCity) { self.opts.onSaveCity(self.pendingEncounter.cityId); }
      var b = el.querySelector('[data-ge-save]');
      b.textContent = '已收藏';
      b.disabled = true;
    });
  };

  GlobeStage.prototype.showEncounter = function (pick) {
    if (!this.encEl) { return; }
    if (pick && pick.cityId) { this.encountered[pick.cityId] = 1; }
    var r = region(pick.cityId);
    var soc = social();
    var media = this.encEl.querySelector('.ge-media');
    try {
      media.innerHTML = soc.postcardSVG && r ? soc.postcardSVG(r, { variant: 2 }) : '';
    } catch (e) { media.innerHTML = ''; }
    media.style.setProperty('--accent', r ? r.theme.accent : '#e2603f');
    var av = this.encEl.querySelector('.ge-avatar');
    av.textContent = pick.friend.initial || pick.friend.name.slice(0, 1);
    av.style.background = pick.friend.color || '#c98a3a';
    this.encEl.querySelector('.ge-user b').textContent = pick.friend.name + ' 正在' + (r ? r.name : '这里');
    this.encEl.querySelector('.ge-user small').textContent = (r ? r.name : '') + ' · ' + (pick.post.date || '') + ' · 飞行途中偶遇';
    this.encEl.querySelector('.ge-caption').textContent = pick.post.caption || '';
    var save = this.encEl.querySelector('[data-ge-save]');
    save.textContent = '收藏城市';
    save.disabled = false;
    this.encEl.hidden = false;
    this.el.classList.add('has-encounter');
    var text = document.getElementById('gfh-text');
    if (text) { text.textContent = '途遇好友 · 停一停，看看 TA 的 ' + (r ? r.name : '城市'); }
  };

  GlobeStage.prototype.closeEncounter = function () {
    if (this.encEl) { this.encEl.hidden = true; }
    this.el.classList.remove('has-encounter');
    this.pendingEncounter = null;
    var text = document.getElementById('gfh-text');
    if (text && this.flight && this.flight.active && !this.flight.paused) {
      text.textContent = '飞行中 · 约 ' + this.flight.km + ' 公里 · 滚轮可缩放地球';
    }
  };

  /* ---------- HUD ---------- */
  GlobeStage.prototype.updateHudCharge = function (power) {
    var fill = document.getElementById('gfh-fill');
    var text = document.getElementById('gfh-text');
    var hud = document.getElementById('globe-flight-hud');
    if (hud) { hud.hidden = false; hud.classList.add('is-charging'); }
    if (fill) { fill.style.width = (power * 100).toFixed(0) + '%'; }
    if (text) { text.textContent = power > 0.02 ? ('蓄力 ' + Math.round(power * 100) + '% · 松开起飞') : '按住小飞鸟，盘旋越久飞得越远'; }
  };

  GlobeStage.prototype.updateHudFlight = function (km) {
    var fill = document.getElementById('gfh-fill');
    var text = document.getElementById('gfh-text');
    var hud = document.getElementById('globe-flight-hud');
    if (hud) { hud.hidden = false; hud.classList.remove('is-charging'); hud.classList.add('is-flying'); }
    if (fill) { fill.style.width = '100%'; }
    if (text) { text.textContent = '飞行中 · 约 ' + km + ' 公里 · 滚轮可缩放地球'; }
  };

  GlobeStage.prototype.updateHudLand = function (km, name) {
    var text = document.getElementById('gfh-text');
    if (text) { text.textContent = '降落在' + (name || '目的地') + ' · 约 ' + km + ' 公里'; }
  };

  GlobeStage.prototype.updateHudIdle = function () {
    var hud = document.getElementById('globe-flight-hud');
    if (hud) { hud.hidden = true; hud.classList.remove('is-charging', 'is-flying'); }
    var fill = document.getElementById('gfh-fill');
    if (fill) { fill.style.width = '0%'; }
  };

  /* ---------- 旅程回放 ---------- */
  GlobeStage.prototype.setReplay = function (visits, plans, idx) {
    this.replay = { visits: visits || [], plans: plans || [], idx: idx || 0 };
    this.refreshLayers();
    if (!visits || !visits.length) {
      if (this.bird) { this.placeBird(this.homeCity, true); }
      this.replayAnim = null;
      return;
    }
    var cur = visits[Math.min(idx, visits.length - 1)];
    var c = this.byId[cur.cityId];
    if (!c) { return; }
    var prev = idx > 0 ? visits[idx - 1] : null;
    if (prev && this.bird) {
      this.animateReplay(prev, cur);
    } else if (this.bird) {
      this.replayAnim = null;
      this.placeBird(cur.cityId, true);
      if (this.ready) { this.applyReplayView(600); }
    }
  };

  GlobeStage.prototype.applyReplayView = function (ms) {
    if (!this.replay || !this.replay.visits || !this.replay.visits.length || !this.world) { return; }
    var idx = Math.min(this.replay.idx || 0, this.replay.visits.length - 1);
    var c = this.byId[this.replay.visits[idx].cityId];
    if (!c) { return; }
    this.world.pointOfView({ lat: c.lat, lng: c.lng, altitude: 1.85 }, ms == null ? 600 : ms);
  };

  GlobeStage.prototype.animateReplay = function (from, to) {
    var a = this.byId[from.cityId], b = this.byId[to.cityId];
    if (!a || !b || !this.bird) { return; }
    var v0 = this.asVec3(this.world.getCoords(a.lat, a.lng, 0));
    var v1 = this.asVec3(this.world.getCoords(b.lat, b.lng, 0));
    this.replayAnim = { t: 0, v0: v0, v1: v1, to: b, duration: 0.85 };
    this.startLoop();
  };

  GlobeStage.prototype.stepReplay = function (dt) {
    var r = this.replayAnim;
    if (!r) { return; }
    r.t = clamp(r.t + dt / r.duration, 0, 1);
    var ease = r.t < 0.5 ? 2 * r.t * r.t : 1 - Math.pow(-2 * r.t + 2, 2) / 2;
    var v = this.slerpVec(r.v0, r.v1, ease, 1.06);
    var ll = this.world.toGeoCoords(v);
    var prevPos = this.bird.position.clone();
    this.setBirdPos(ll.lat, ll.lng, 0.06);
    var fw = new global.THREE.Vector3().subVectors(this.bird.position, prevPos);
    if (fw.lengthSq() > 0.0001) { this.orientBird(fw); }
    if (r.t >= 1) {
      this.replayAnim = null;
      this.placeBird(r.to.id, true);
      this.applyReplayView(700);
    }
  };

  /* ---------- 相机与缩放 ---------- */
  GlobeStage.prototype.focusCity = function (cityId, ms) {
    var c = this.byId[cityId];
    if (!c || !this.world) { return; }
    this.world.pointOfView({ lat: c.lat, lng: c.lng, altitude: IS_MOBILE ? 1.35 : 1.05 }, ms == null ? 1000 : ms);
  };

  GlobeStage.prototype.zoom = function (factor) {
    if (!this.world) { return; }
    var p = this.world.pointOfView();
    var alt = clamp(p.altitude / factor, 0.45, 3.4);
    this.world.pointOfView({ altitude: alt }, 260);
  };

  GlobeStage.prototype.resetView = function () {
    if (!this.world) { return; }
    var lat = this.mode === 'trips' ? 30 : 20;
    var alt = this.mode === 'trips' ? (IS_MOBILE ? 1.9 : 1.85) : (IS_MOBILE ? 2.1 : 1.45);
    this.world.pointOfView({ lat: lat, lng: 105, altitude: alt }, 800);
  };

  /* ---------- 循环 ---------- */
  GlobeStage.prototype.startLoop = function () {
    if (this.raf) { return; }
    var self = this;
    this.lastT = performance.now();
    function loop(now) {
      self.raf = 0;
      if (!self.active) { return; }
      var dt = Math.min(0.2, (now - self.lastT) / 1000);
      self.lastT = now;
      self.tick(dt, now);
      self.raf = requestAnimationFrame(loop);
    }
    this.raf = requestAnimationFrame(loop);
  };

  GlobeStage.prototype.tick = function (dt, now) {
    if (this.clouds) { this.clouds.rotation.y += dt * 0.006; }
    var t = now / 1000;
    
    // 调用小鸟自身的 update 函数（Sprite 小鸟有浮动/微摆动画）
    if (this.bird && this.bird.userData && this.bird.userData.update) {
      try { this.bird.userData.update(t); } catch (e) {}
    }
    
    var wings = this.bird && this.bird.userData.wings || [];
    var flap = this.charge ? 1 : (this.flight && this.flight.active ? 0.85 : 0);
    wings.forEach(function (w, i) {
      if (!w) { return; }
      var dir = i ? -1 : 1;
      if (flap) {
        w.rotation.z = dir * (0.18 + Math.sin(t * 16) * 0.72);
      } else {
        w.rotation.z = dir * (0.26 + Math.sin(t * 2.1) * 0.03);
      }
    });
    if (this.bird && this.bird.userData.head) {
      this.bird.userData.head.rotation.z = Math.sin(t * 1.1) * 0.035;
    }
    if (this.charge) { this.updateHitBtn(); return; }
    if (this.flight && this.flight.active) {
      this.stepFlight(dt);
      this.updateHitBtn();
      return;
    }
    if (this.replayAnim) { this.stepReplay(dt); this.updateHitBtn(); return; }
    if (this.bird) { this.updateHitBtn(); }
  };

  GlobeStage.prototype.setActive = function (on) {
    on = !!on;
    if (on === this.active) {
      if (on) { this.resize(); }
      return;
    }
    this.active = on;
    if (!this.world) { return; }
    if (on) {
      this.resize();
      this.world.resumeAnimation();
      if (this.mode === 'hero') {
        try {
          var c0 = this.world.controls();
          if (c0) { c0.autoRotate = false; c0.autoRotateSpeed = 0; c0.enableZoom = false; }
        } catch (e) {}
      }
      this.startLoop();
      if (this.hitBtn) { this.updateHitBtn(); }
    } else {
      this.world.pauseAnimation();
      if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
      this.closeEncounter();
      if (this.charge) { cancelAnimationFrame(this.charge.raf); this.charge = null; }
      if (this.flight && this.flight.active) {
        this.flight.active = false;
        this.clearTrail();
        this.placeBird(this.homeCity, true);
      }
      this.el.classList.remove('is-charging', 'is-flying');
      document.body.classList.remove('is-globe-flying');
      this.updateHudIdle();
    }
  };

  GlobeStage.prototype.resize = function () {
    if (!this.world) { return; }
    var w = this.el.clientWidth || window.innerWidth;
    var h = this.el.clientHeight || window.innerHeight;
    if (w < 10 || h < 10) { return; }
    this.world.width(w).height(h);
  };

  GlobeStage.prototype.bindEvents = function () {
    var self = this;
    this._onResize = function () { self.resize(); };
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', function () {
      if (!self.world) { return; }
      if (document.hidden) { self.world.pauseAnimation(); }
      else if (self.active) { self.world.resumeAnimation(); self.lastT = performance.now(); }
    });
    if (this.mode === 'hero') {
      try {
        var el = this.world.renderer().domElement;
        var sx = 0, sy = 0, moved = 0;
        el.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; moved = 0; });
        el.addEventListener('pointermove', function (e) {
          if (e.buttons) { moved += Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy); sx = e.clientX; sy = e.clientY; }
        });
        el.addEventListener('pointerup', function () {
          if (moved < 8 && self.opts.onEnter) { self.opts.onEnter(); }
        });
      } catch (e) {}
    }
  };

  GlobeStage.prototype.dispose = function () {
    if (this._onResize) { window.removeEventListener('resize', this._onResize); }
    if (this.raf) { cancelAnimationFrame(this.raf); }
    this.clearTrail();
    if (this.world) { this.world._destructor && this.world._destructor(); }
    this.world = null;
  };

  GlobeStage.earthTexture = earthTexture;
  GlobeStage.IS_MOBILE = IS_MOBILE;
  global.GlobeStage = GlobeStage;
})(window);
