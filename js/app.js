/* =========================================================
   旅行飞鸟 · 交互主逻辑
   场景一：海浪首页 + 3D 地球（可拖拽 / 点击落向中国）
   场景二：定位中国（3 秒过场）
   场景三：我的飞鸟（3D 鸟 + 所在地台 + 选择弹窗）
   ========================================================= */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var WORLD = window.WORLD_DATA || { countries: [], china: [] };
  var TYPES = window.BirdFactory.TYPES;
  var REGIONS = window.REGIONS || [];
  var REGION_MAP = window.REGION_MAP || {};

  var state = {
    scene: 'hero',
    birdType: 'bluejay',
    birdName: '',
    location: '北京',
    regionId: 'beijing',
    pendingRegion: '',
    bottleRegionId: 'beijing',
    zooming: false,
    continuing: false,
    editingCheckin: '',
    replayIndex: 0,
    replayYear: '',
    replayPlaying: false,
    replayTimer: 0,
    buddyCity: '',
    buddyMonth: '',
    friendUserId: '',
    friendTab: 'pending',
    incomingFriend: null,
    friendInviteMessage: '',
    encounterUserId: '',
    budgetCity: '',
    budgetDays: 3,
    playdateFriend: ''
  };

  var ChinaMap = { project: null };
  window.ChinaMap = ChinaMap;

  var hubGlobe = null;
  var heroGlobe = null;
  var tripGlobe = null;
  window.TB_STAGES = {
    get hub() { return hubGlobe; },
    get trip() { return tripGlobe; }
  };

  /* ---------------- 工具函数 ---------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function deg(r) { return r * Math.PI / 180; }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function normAngle(a) {
    while (a > Math.PI) { a -= Math.PI * 2; }
    while (a < -Math.PI) { a += Math.PI * 2; }
    return a;
  }

  // 经纬度 → 球面坐标（与贴图 UV 对齐）
  function latLonToVec(lat, lon, r) {
    var phi = deg(lat), lam = deg(lon);
    return new THREE.Vector3(
      r * Math.cos(phi) * Math.cos(lam),
      r * Math.sin(phi),
      -r * Math.cos(phi) * Math.sin(lam)
    );
  }

  function vecToLatLon(v) {
    var r = v.length();
    var lat = Math.asin(clamp(v.y / r, -1, 1)) * 180 / Math.PI;
    var lon = Math.atan2(-v.z, v.x) * 180 / Math.PI;
    return { lat: lat, lon: lon };
  }

  function disposeTree(root) {
    root.traverse(function (obj) {
      if (obj.geometry) { obj.geometry.dispose(); }
      if (obj.material) {
        var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(function (m) {
          if (m.map) { m.map.dispose(); }
          m.dispose();
        });
      }
    });
  }

  /* ---------------- 世界纹理绘制 ---------------- */
  var TEX_W = 4096, TEX_H = 2048;
  var texCanvas = document.createElement('canvas');
  texCanvas.width = TEX_W;
  texCanvas.height = TEX_H;
  var texCtx = texCanvas.getContext('2d');

  function projX(lon) { return (lon + 180) / 360 * TEX_W; }
  function projY(lat) { return (90 - lat) / 180 * TEX_H; }

  function unwrapRing(ring) {
    var pts = [];
    var prev = ring[0][0], acc = 0;
    for (var i = 0; i < ring.length; i++) {
      var lon = ring[i][0];
      var d = lon - prev;
      if (d > 180) { acc -= 360; }
      else if (d < -180) { acc += 360; }
      prev = lon;
      pts.push([lon + acc, ring[i][1]]);
    }
    return pts;
  }

  function pathRing(ctx, pts, offset) {
    for (var i = 0; i < pts.length; i++) {
      var x = projX(pts[i][0]) + offset;
      var y = projY(pts[i][1]);
      if (i === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
    }
    ctx.closePath();
  }

  /* ---------------- 三渲二 · 手绘贴纸风地球纹理 ---------------- */
  var INK = '#16264d';
  var OCEAN_TOP = '#2a4787';
  var OCEAN_BOTTOM = '#1d3266';
  var LAND = '#8bd598';
  var LAND_SHADE = '#6cba7e';
  var HILITE = '#ffd166';

  var styledWorld = null;

  function ringArea(ring) {
    var s = 0;
    for (var i = 0; i < ring.length - 1; i++) {
      s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    }
    return Math.abs(s) / 2;
  }

  // Chaikin 平滑，让海岸线变得圆润、像手绘贴纸
  function chaikin(ring, iterations) {
    var pts = ring.slice();
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
      pts.pop();
    }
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

  // 手绘抖动：给海岸线加一点不规则
  function wobble(pts, seed) {
    var out = new Array(pts.length);
    for (var i = 0; i < pts.length; i++) {
      out[i] = [
        pts[i][0] + Math.sin((i + seed) * 12.9898) * 0.15,
        pts[i][1] + Math.cos((i + seed) * 78.233) * 0.15
      ];
    }
    return out;
  }

  function buildStyledWorld() {
    styledWorld = [];
    WORLD.countries.forEach(function (c, ci) {
      var path = new Path2D();
      var hasRing = false;
      for (var ri = 0; ri < c.p.length; ri++) {
        var ring = c.p[ri];
        if (ringArea(ring) < 0.32) { continue; }
        var pts = wobble(chaikin(unwrapRing(ring), 2), ci * 5 + ri * 17);
        for (var i = 0; i < pts.length; i++) {
          var x = projX(pts[i][0]);
          var y = projY(pts[i][1]);
          if (i === 0) { path.moveTo(x, y); } else { path.lineTo(x, y); }
        }
        path.closePath();
        hasRing = true;
      }
      if (hasRing) { styledWorld.push({ id: c.id, path: path }); }
    });
  }

  function drawDoodles(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(126, 168, 232, 0.28)';
    for (var i = 0; i < 70; i++) {
      var x = ((i * 197 + 61) % TEX_W);
      var y = 60 + ((i * 379 + 43) % (TEX_H - 120));
      var r = 1.6 + (i % 3) * 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEarthLabel(ctx) {
    ctx.save();
    ctx.translate(projX(-148), projY(10));
    ctx.rotate(-0.075);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.font = 'italic 600 62px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
    ctx.fillText('earth', 0, 0);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-58, 40);
    ctx.quadraticCurveTo(0, 52, 62, 36);
    ctx.stroke();
    ctx.restore();
  }

  function drawWorld(highlightId) {
    if (!styledWorld) { buildStyledWorld(); }
    var ctx = texCtx;
    ctx.clearRect(0, 0, TEX_W, TEX_H);

    // 深蓝海洋（平涂）
    var ocean = ctx.createLinearGradient(0, 0, 0, TEX_H);
    ocean.addColorStop(0, OCEAN_TOP);
    ocean.addColorStop(1, OCEAN_BOTTOM);
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    // 轻微高光，保留一点球面感
    var glow = ctx.createRadialGradient(TEX_W * 0.34, TEX_H * 0.3, 20, TEX_W * 0.34, TEX_H * 0.3, TEX_W * 0.5);
    glow.addColorStop(0, 'rgba(120, 170, 235, 0.22)');
    glow.addColorStop(1, 'rgba(120, 170, 235, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    drawDoodles(ctx);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1) 先画粗描边层
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    styledWorld.forEach(function (c) {
      for (var k = -1; k <= 1; k++) {
        ctx.save();
        ctx.translate(k * TEX_W, 0);
        ctx.stroke(c.path);
        ctx.restore();
      }
    });

    // 2) 再平涂陆地，盖住内部描边，只留海岸线
    styledWorld.forEach(function (c) {
      for (var k = -1; k <= 1; k++) {
        ctx.save();
        ctx.translate(k * TEX_W, 0);
        ctx.fillStyle = LAND;
        ctx.fill(c.path, 'evenodd');
        ctx.strokeStyle = LAND;
        ctx.lineWidth = 2;
        ctx.stroke(c.path);
        ctx.restore();
      }
    });

    // 3) 鼠标悬停的国家高亮
    if (highlightId) {
      styledWorld.forEach(function (c) {
        if (c.id !== highlightId) { return; }
        for (var k = -1; k <= 1; k++) {
          ctx.save();
          ctx.translate(k * TEX_W, 0);
          ctx.fillStyle = HILITE;
          ctx.fill(c.path, 'evenodd');
          ctx.strokeStyle = INK;
          ctx.lineWidth = 4;
          ctx.stroke(c.path);
          ctx.restore();
        }
      });
    }

    drawEarthLabel(ctx);
  }

  /* ---------------- 地球拾取 ---------------- */
  function ringContains(ring, x, y) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1];
      var xj = ring[j][0], yj = ring[j][1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function countryContains(c, lon, lat) {
    var parity = 0;
    for (var i = 0; i < c.p.length; i++) {
      if (ringContains(c.p[i], lon, lat)) { parity = 1 - parity; }
    }
    return parity === 1;
  }

  function findCountry(lon, lat) {
    var list = WORLD.countries;
    for (var i = 0; i < list.length; i++) {
      var b = list[i].b;
      if (lon < b[0] - 0.4 || lon > b[2] + 0.4 || lat < b[1] - 0.4 || lat > b[3] + 0.4) { continue; }
      if (countryContains(list[i], lon, lat)) { return list[i]; }
    }
    return null;
  }

  function countryLabel(c) {
    if (!c) { return ''; }
    if (c.id === 'TWN') { return '中国台湾'; }
    if (c.id === 'HKG') { return '中国香港'; }
    if (c.id === 'MAC') { return '中国澳门'; }
    return c.n || c.e;
  }

  /* ---------------- 3D 地球场景 ---------------- */
  var GlobeView = (function () {
    var renderer, scene, camera, group, globeMesh, texture, mountEl;
    var moon, moonGroup, glowSprite;
    var rafId = null, running = false;
    var raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
    var clock = new THREE.Clock();
    var tooltip = $('#globe-tip');

    var dragging = false, pointerId = null;
    var lastX = 0, lastY = 0, moveDist = 0;
    var autoRotate = true;
    var zoomState = null, zoomDone = null;
    var highlightId = null, queuedHighlight = null;
    var hoverCountry = null;
    var width = 1, height = 1;
    var initialized = false;

    function init(mount) {
      if (initialized) { return; }
      mountEl = mount;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      if ('outputEncoding' in renderer) { renderer.outputEncoding = THREE.sRGBEncoding; }
      mount.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
      camera.position.set(0, 0, 5.15);

      group = new THREE.Group();
      group.rotation.order = 'XYZ';     // 先偏航、再俯仰
      group.rotation.y = -Math.PI;      // 初始面向亚洲
      group.rotation.x = deg(10);
      group.position.y = -0.48;         // 略向下，让地球从海浪中升起
      scene.add(group);

      scene.add(new THREE.AmbientLight(0xffffff, 0.92));
      var key = new THREE.DirectionalLight(0xffffff, 0.85);
      key.position.set(2.6, 2.6, 3.4);
      scene.add(key);
      var fill = new THREE.DirectionalLight(0xbfe4ff, 0.18);
      fill.position.set(-3, -1.4, -2.6);
      scene.add(fill);

      drawWorld(null);
      texture = new THREE.CanvasTexture(texCanvas);
      if ('encoding' in texture) { texture.encoding = THREE.sRGBEncoding; }
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

      // 三渲二：用阶梯色阶把光照压平成动画色块
      var toonSteps = new Uint8Array([255, 242, 226, 205]);
      var gradientMap = new THREE.DataTexture(toonSteps, toonSteps.length, 1, THREE.RedFormat);
      gradientMap.minFilter = THREE.NearestFilter;
      gradientMap.magFilter = THREE.NearestFilter;
      gradientMap.generateMipmaps = false;
      gradientMap.needsUpdate = true;

      globeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 96, 72),
        new THREE.MeshToonMaterial({ map: texture, gradientMap: gradientMap })
      );
      globeMesh.name = 'globe';
      group.add(globeMesh);

      // 很淡的边缘光，避免深色地球在浅色页面上显得生硬
      var atmo = new THREE.Mesh(
        new THREE.SphereGeometry(1.04, 48, 36),
        new THREE.MeshBasicMaterial({
          color: 0xaccdf0, transparent: true, opacity: 0.14,
          side: THREE.BackSide, depthWrite: false
        })
      );
      group.add(atmo);

      // 月球（手绘贴纸式小光点）
      moonGroup = new THREE.Group();
      group.add(moonGroup);
      moon = new THREE.Group();
      moon.position.set(1.95, 0.92, 0.3);

      var moonCanvas = document.createElement('canvas');
      moonCanvas.width = moonCanvas.height = 128;
      var mctx = moonCanvas.getContext('2d');
      mctx.beginPath();
      mctx.arc(64, 64, 33, 0, Math.PI * 2);
      mctx.fillStyle = '#ffdf8e';
      mctx.fill();
      mctx.lineWidth = 6;
      mctx.strokeStyle = INK;
      mctx.stroke();
      mctx.beginPath();
      mctx.arc(53, 52, 9, 0, Math.PI * 2);
      mctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      mctx.fill();
      var moonTex = new THREE.CanvasTexture(moonCanvas);
      var moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: moonTex, transparent: true, depthWrite: false
      }));
      moonSprite.scale.set(0.2, 0.2, 1);
      moon.add(moonSprite);

      var glowCanvas = document.createElement('canvas');
      glowCanvas.width = glowCanvas.height = 128;
      var gctx = glowCanvas.getContext('2d');
      var rg = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      rg.addColorStop(0, 'rgba(255,244,205,1)');
      rg.addColorStop(0.35, 'rgba(255,240,185,0.55)');
      rg.addColorStop(1, 'rgba(255,240,185,0)');
      gctx.fillStyle = rg;
      gctx.fillRect(0, 0, 128, 128);
      var glowTex = new THREE.CanvasTexture(glowCanvas);
      glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: 0xfff0b8, transparent: true, opacity: 0.16,
        depthWrite: false, blending: THREE.AdditiveBlending
      }));
      glowSprite.scale.set(0.27, 0.27, 1);
      moon.add(glowSprite);
      moonGroup.add(moon);

      // 背景光点
      var pGeo = new THREE.BufferGeometry();
      var count = 90;
      var arr = new Float32Array(count * 3);
      for (var i = 0; i < count; i++) {
        var r = 2.1 + Math.random() * 1.3;
        var theta = Math.random() * Math.PI * 2;
        var phi = Math.acos(2 * Math.random() - 1);
        arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        arr[i * 3 + 1] = r * Math.cos(phi) * 0.8;
        arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 0.6;
      }
      pGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      scene.add(new THREE.Points(pGeo, new THREE.PointsMaterial({
        color: 0x8ec9f0, size: 0.028, transparent: true, opacity: 0.55, depthWrite: false
      })));

      resize();
      window.addEventListener('resize', resize);

      var el = renderer.domElement;
      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('pointermove', onPointerMove);
      el.addEventListener('pointerup', onPointerUp);
      el.addEventListener('pointercancel', onPointerUp);
      el.addEventListener('pointerleave', function () { hideTooltip(); });

      initialized = true;
    }

    function resize() {
      if (!mountEl) { return; }
      width = mountEl.clientWidth || window.innerWidth;
      height = mountEl.clientHeight || window.innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    }

    function onPointerDown(e) {
      if (zoomState) { return; }
      dragging = true;
      pointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      moveDist = 0;
      autoRotate = false;
      hideTooltip();
      try { renderer.domElement.setPointerCapture(e.pointerId); } catch (err) {}
      renderer.domElement.style.cursor = 'grabbing';
    }

    function onPointerMove(e) {
      if (dragging) {
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        moveDist += Math.abs(dx) + Math.abs(dy);
        group.rotation.y += dx * 0.0052;
        group.rotation.x = clamp(group.rotation.x + dy * 0.0052, deg(-58), deg(58));
        return;
      }
      if (zoomState) { return; }
      updateHover(e);
    }

    function onPointerUp(e) {
      if (!dragging) { return; }
      dragging = false;
      try { renderer.domElement.releasePointerCapture(pointerId); } catch (err) {}
      renderer.domElement.style.cursor = 'grab';
      if (moveDist < 7) {
        var rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.intersectObject(globeMesh, false).length) {
          startZoom();
        }
      }
    }

    function updateHover(e) {
      var rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      var hits = raycaster.intersectObject(globeMesh, false);
      if (!hits.length) {
        if (hoverCountry) { hoverCountry = null; queuedHighlight = null; }
        hideTooltip();
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      var local = globeMesh.worldToLocal(hits[0].point.clone());
      var ll = vecToLatLon(local);
      var c = findCountry(ll.lon, ll.lat);

      if (c) {
        renderer.domElement.style.cursor = 'pointer';
        tooltip.textContent = countryLabel(c);
        tooltip.style.left = e.clientX + 'px';
        tooltip.style.top = e.clientY + 'px';
        tooltip.classList.add('is-show');
        if (hoverCountry !== c) {
          hoverCountry = c;
          queuedHighlight = c.id;
        }
      } else {
        hideTooltip();
        renderer.domElement.style.cursor = 'grab';
        if (hoverCountry) { hoverCountry = null; queuedHighlight = null; }
      }
    }

    function hideTooltip() {
      tooltip.classList.remove('is-show');
      tooltip.style.left = '-999px';
    }

    function redrawIfNeeded() {
      if (queuedHighlight !== highlightId) {
        highlightId = queuedHighlight;
        drawWorld(highlightId);
        texture.needsUpdate = true;
      }
    }

    function startZoom() {
      if (zoomState) { return; }
      autoRotate = false;
      hideTooltip();
      hoverCountry = null;
      queuedHighlight = null;
      var targetYaw = -Math.PI / 2 - deg(104.5);
      var targetPitch = deg(33);
      zoomState = {
        start: performance.now(),
        dur: 1600,
        startYaw: group.rotation.y,
        yawDelta: normAngle(targetYaw - group.rotation.y),
        startPitch: group.rotation.x,
        targetPitch: targetPitch,
        startZ: camera.position.z,
        targetZ: 1.7,
        startY: group.position.y
      };
      zoomDone = onZoomFinished;
      state.zooming = true;
    }

    function onZoomFinished() {
      state.zooming = false;
      beginChinaScene();
    }

    function updateZoom(now) {
      if (!zoomState) { return; }
      var p = clamp((now - zoomState.start) / zoomState.dur, 0, 1);
      var e = easeInOutCubic(p);
      group.rotation.y = zoomState.startYaw + zoomState.yawDelta * e;
      group.rotation.x = zoomState.startPitch + (zoomState.targetPitch - zoomState.startPitch) * e;
      group.position.y = zoomState.startY + (0 - zoomState.startY) * e;
      camera.position.z = zoomState.startZ + (zoomState.targetZ - zoomState.startZ) * e;

      moon.scale.setScalar(1 - e * 0.86);
      if (glowSprite) { glowSprite.material.opacity = 0.28 * (1 - e); }

      if (p >= 1) {
        var cb = zoomDone;
        zoomState = null;
        zoomDone = null;
        if (cb) { cb(); }
      }
    }

    function animate() {
      rafId = requestAnimationFrame(animate);
      var now = performance.now();
      var t = clock.getElapsedTime();

      redrawIfNeeded();
      updateZoom(now);

      if (!zoomState && autoRotate && !dragging) {
        group.rotation.y += 0.0006;
      }

      if (moonGroup) {
        moon.position.y = 0.92 + Math.sin(t * 0.9) * 0.035;
        moon.position.x = 1.95 + Math.cos(t * 0.7) * 0.02;
      }

      renderer.render(scene, camera);
    }

    function start() {
      if (!initialized || running || !renderer) { return; }
      running = true;
      clock.start();
      rafId = requestAnimationFrame(animate);
    }

    function stop() {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      clock.stop();
    }

    function resetView() {
      if (!initialized) { return; }
      zoomState = null;
      zoomDone = null;
      state.zooming = false;
      group.rotation.y = -Math.PI;
      group.rotation.x = deg(10);
      group.position.y = -0.48;
      camera.position.z = 5.15;
      moon.scale.setScalar(1);
      if (glowSprite) { glowSprite.material.opacity = 0.28; }
      autoRotate = true;
      hideTooltip();
      highlightId = null;
      queuedHighlight = null;
      drawWorld(null);
      texture.needsUpdate = true;
    }

    return {
      init: init,
      start: start,
      stop: stop,
      resize: resize,
      resetView: resetView
    };
  })();

  /* ---------------- 中国地图（SVG） ---------------- */
  function buildChinaMap() {
    var rings = (WORLD.china || []).slice();
    var twn = null;
    for (var i = 0; i < WORLD.countries.length; i++) {
      if (WORLD.countries[i].id === 'TWN') { twn = WORLD.countries[i]; break; }
    }
    if (twn) { rings = rings.concat(twn.p); }
    if (!rings.length) { return; }

    var pad = 44, VW = 800, VH = 640;
    var projected = rings.map(function (ring) {
      return ring.map(function (p) {
        var rad = deg(p[1]);
        var y = Math.log(Math.tan(Math.PI / 4 + rad / 2)) * 180 / Math.PI;
        return [p[0], -y];
      });
    });

    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    projected.forEach(function (ring) {
      ring.forEach(function (p) {
        if (p[0] < minX) { minX = p[0]; }
        if (p[0] > maxX) { maxX = p[0]; }
        if (p[1] < minY) { minY = p[1]; }
        if (p[1] > maxY) { maxY = p[1]; }
      });
    });

    var w = maxX - minX, h = maxY - minY;
    var scale = Math.min((VW - pad * 2) / w, (VH - pad * 2) / h);
    var offX = (VW - w * scale) / 2;
    var offY = (VH - h * scale) / 2;

    function map(p) {
      return [offX + (p[0] - minX) * scale, offY + (p[1] - minY) * scale];
    }

    // 暴露投影，供地域光点使用
    ChinaMap.project = function (lon, lat) {
      var rad = deg(lat);
      var y = -Math.log(Math.tan(Math.PI / 4 + rad / 2)) * 180 / Math.PI;
      return map([lon, y]);
    };

    var d = '';
    projected.forEach(function (ring) {
      ring.forEach(function (p, idx) {
        var q = map(p);
        d += (idx === 0 ? 'M' : 'L') + q[0].toFixed(1) + ',' + q[1].toFixed(1);
      });
      d += 'Z';
    });

    var cities = [];

    var citySvg = '';
    cities.forEach(function (city) {
      var rad = deg(city.lat);
      var y = -Math.log(Math.tan(Math.PI / 4 + rad / 2)) * 180 / Math.PI;
      var q = map([city.lon, y]);
      citySvg += '<g class="city-dot">' +
        '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="' + (city.main ? 5 : 3.6) + '" fill="' + (city.main ? '#e2603f' : '#26303b') + '"/>' +
        '<text x="' + q[0].toFixed(1) + '" y="' + (q[1] - 10).toFixed(1) + '" text-anchor="middle" font-size="13" fill="#5c6a78" font-family="PingFang SC, Microsoft YaHei, sans-serif">' + city.name + '</text>' +
        '</g>';
      if (city.main) {
        citySvg += '<circle class="ping" cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="8" fill="none" stroke="#e2603f" stroke-width="2"/>';
      }
    });

    var svg = $('#china-map');
    svg.innerHTML =
      '<defs>' +
      '<linearGradient id="chinaFill" x1="0" y1="0" x2="0.7" y2="1">' +
      '<stop offset="0" stop-color="#fdf9ef"/>' +
      '<stop offset="0.55" stop-color="#eef3e6"/>' +
      '<stop offset="1" stop-color="#dce8d7"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<path d="' + d + '" fill="url(#chinaFill)" stroke="#26303b" stroke-width="2.4" stroke-linejoin="round" fill-rule="evenodd"/>' +
      '<path d="' + d + '" fill="none" stroke="#fffdf7" stroke-width="1.2" stroke-dasharray="5 7" opacity="0.9"/>' +
      citySvg;
  }

  /* ---------------- 3D 飞鸟查看器 ---------------- */
  function BirdViewer(mount, opts) {
    opts = opts || {};
    this.mount = mount;
    this.hasPedestal = !!opts.pedestal;
    this.autoAmp = opts.autoAmp != null ? opts.autoAmp : 0.12;
    this.autoSpeed = opts.autoSpeed != null ? opts.autoSpeed : 0.3;

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    if ('outputEncoding' in renderer) { renderer.outputEncoding = THREE.sRGBEncoding; }
    mount.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    // V9：无台座时以小鸟中心（约 y=0.75）取景，画面不留下方空白
    this.lookY = opts.lookY != null ? opts.lookY : (this.hasPedestal ? 0.32 : 0.74);
    this.camera.position.set(0, opts.camY != null ? opts.camY : (this.hasPedestal ? 0.78 : 0.74), opts.camZ != null ? opts.camZ : (this.hasPedestal ? 3.05 : 2.55));
    this.camera.lookAt(0, this.lookY, 0);

    var hemi = new THREE.HemisphereLight(0xffffff, 0xd8efff, 0.7);
    this.scene.add(hemi);
    var keyLight = new THREE.DirectionalLight(0xffffff, 0.55);
    keyLight.position.set(2, 3, 4);
    this.scene.add(keyLight);
    var rim = new THREE.DirectionalLight(0xc3e8ff, 0.32);
    rim.position.set(-3, 1.6, -2.4);
    this.scene.add(rim);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    // V9：默认不再渲染台座/圆盘，小鸟直接悬浮于天空背景
    if (this.hasPedestal) { this.buildPedestal(); }

    this.bird = null;
    this.userYaw = 0;
    this.dragging = false;
    this.lastX = 0;
    this.rafId = null;
    this.running = false;
    this.clock = new THREE.Clock();
    this.entrance = 1;
    this.entranceStart = 0;

    var self = this;
    var el = renderer.domElement;
    el.addEventListener('pointerdown', function (e) {
      self.dragging = true;
      self.lastX = e.clientX;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      el.style.cursor = 'grabbing';
    });
    el.addEventListener('pointermove', function (e) {
      if (!self.dragging) { return; }
      var dx = e.clientX - self.lastX;
      self.lastX = e.clientX;
      self.userYaw += dx * 0.008;
    });
    el.addEventListener('pointerup', function () {
      self.dragging = false;
      el.style.cursor = 'grab';
    });
    el.addEventListener('pointerleave', function () {
      self.dragging = false;
      el.style.cursor = 'grab';
    });

    this.resize();
  }

  BirdViewer.prototype.buildPedestal = function () {
    var white = new THREE.MeshLambertMaterial({ color: 0xffffff });
    var base = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.98, 0.22, 64), white);
    base.position.y = -0.11;
    this.scene.add(base);

    var rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.028, 12, 80),
      new THREE.MeshLambertMaterial({ color: 0x58b0e8 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.002;
    this.scene.add(rim);

    var glow = new THREE.Mesh(
      new THREE.CircleGeometry(1.2, 64),
      new THREE.MeshBasicMaterial({ color: 0xa8d8f8, transparent: true, opacity: 0.32, depthWrite: false })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.235;
    this.scene.add(glow);

    var shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 48),
      new THREE.MeshBasicMaterial({ color: 0x6fa9d2, transparent: true, opacity: 0.18, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.004;
    shadow.scale.set(1, 0.5, 1);
    this.scene.add(shadow);
  };

  BirdViewer.prototype.setBird = function (typeKey, animate) {
    if (this.bird) {
      this.root.remove(this.bird);
      disposeTree(this.bird);
      this.bird = null;
    }
    var bird = window.BirdFactory.create(typeKey);
    var box = new THREE.Box3().setFromObject(bird);
    var size = box.getSize(new THREE.Vector3());
    var maxDim = Math.max(size.x, size.y, size.z) || 1;
    // Sprite 小鸟（尺寸 9 个世界单位）自动缩放到取景框内；旧 3D 小鸟保持原尺寸
    if (maxDim > 1.6) {
      bird.scale.setScalar(1.5 / maxDim);
      box.setFromObject(bird);
    }
    bird.position.y = -(box.min.y) + 0.004;
    bird.userData.baseY = bird.position.y;
    this.root.add(bird);
    this.bird = bird;

    if (animate) {
      this.entrance = 0;
      this.entranceStart = performance.now();
      this.root.scale.setScalar(0.4);
      this.root.position.y = 0.9;
    } else {
      this.entrance = 1;
      this.root.scale.setScalar(1);
      this.root.position.y = 0;
    }
  };

  BirdViewer.prototype.playEntrance = function () {
    if (!this.bird) { return; }
    this.entrance = 0;
    this.entranceStart = performance.now();
    this.root.scale.setScalar(0.4);
    this.root.position.y = 0.9;
  };

  BirdViewer.prototype.resize = function () {
    var w = this.mount.clientWidth || 1;
    var h = this.mount.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.camera.aspect = w / Math.max(h, 1);
    this.camera.updateProjectionMatrix();
  };

  BirdViewer.prototype.animate = function () {
    var self = this;
    this.rafId = requestAnimationFrame(function () { self.animate(); });
    var t = this.clock.getElapsedTime();
    var now = performance.now();

    if (this.bird && this.bird.userData.update) {
      this.bird.userData.update(t);
    }

    this.root.rotation.y = this.userYaw + Math.sin(t * this.autoSpeed) * this.autoAmp;

    if (this.entrance < 1) {
      var p = clamp((now - this.entranceStart) / 900, 0, 1);
      this.entrance = p;
      var e = easeOutBack(p);
      var s = 0.4 + 0.6 * e;
      this.root.scale.setScalar(p >= 1 ? 1 : s);
      this.root.position.y = p >= 1 ? 0 : (1 - p) * (1 - p) * 0.9;
    }

    this.renderer.render(this.scene, this.camera);
  };

  BirdViewer.prototype.start = function () {
    if (this.running) { return; }
    this.running = true;
    this.clock.start();
    var self = this;
    this.rafId = requestAnimationFrame(function () { self.animate(); });
    this.renderer.domElement.style.cursor = 'grab';
  };

  BirdViewer.prototype.stop = function () {
    this.running = false;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    this.clock.stop();
  };

  /* =========================================================
     V3 应用层：探索 Hub / 旅行圈 / 我的旅程 / 勋章柜 / 我的鸟巢
     ========================================================= */
  var SOCIAL = window.TB_SOCIAL || { friends: [], friendMap: {}, posts: [], plans: [], celebrities: {}, cultureSources: {}, note: '' };
  var CULTURE_SOURCES = SOCIAL.cultureSources || {};
  var CULTURE_SOURCE_DEFAULT = '城市公开文化资料 · 演示待核验';

  // 小鸟城市文化装扮：真实记录对应城市后解锁
  var DECOR = [
    { id: 'deco-beijing', cityId: 'beijing', name: '胡同纹样围巾', type: '围巾', color: '#b54a45' },
    { id: 'deco-hangzhou', cityId: 'zhejiang', name: '西湖丝巾', type: '围巾', color: '#5a9e8f' },
    { id: 'deco-chengdu', cityId: 'sichuan', name: '蜀锦小包', type: '旅行包', color: '#c96a8a' },
    { id: 'deco-shanghai', cityId: 'shanghai', name: '海派小帽', type: '帽子', color: '#c85a7a' },
    { id: 'deco-xian', cityId: 'shaanxi', name: '城墙徽章', type: '徽章', color: '#b0883f' },
    { id: 'deco-yunnan', cityId: 'yunnan', name: '山茶发饰', type: '发饰', color: '#c9554b' }
  ];
  var STORE_KEY = 'travelbird_v3_store';
  var STORE_USER_PREFIX = 'travelbird_v3_store:';
  var LEGACY_BADGE_KEY = 'travelbird_badges_2026';
  var activeStoreUid = '';
  var activeStoreKey = STORE_KEY;
  var travelSyncPaused = 0;
  var appReady = false;

  var BADGE_META = {
    explore: {
      label: '探索勋章', short: '探',
      hint: '在漫游中走进城市即可获得',
      empty: '去漫游'
    },
    visit: {
      label: '到访勋章', short: '访',
      hint: '真实旅行打卡后获得',
      empty: '去打卡'
    },
    gift: {
      label: '赠予勋章', short: '赠',
      hint: '打开朋友的漂流瓶后获得',
      empty: '找漂流瓶'
    }
  };

  function blankStore() {
    return {
      profile: {
        birdType: 'bluejay', birdName: '', homeCity: '', decor: '',
        avatarUrl: '',
        coins: 120, accessories: [], fragments: {}, guides: [],
        dailyDate: '', dailyTasks: [], dailyCounts: {}, dailyClaimed: {},
        birdGreets: {}, huntCount: 0, uid: ''
      },
      badges: { explore: [], visit: [], gift: [] },
      social: {
        likes: {}, comments: {}, replies: {}, joins: [], buddy: {}, follows: [], invites: [],
        friendRequests: [], outgoingFriendRequests: [], friendInvite: null
      },
      trips: { wishlist: [], plans: [], checkins: [], posts: [], cultureSaved: [] }
    };
  }

  function mergeStore(base, raw) {
    if (!raw || typeof raw !== 'object') { return base; }
    if (raw.profile) {
      base.profile.birdType = raw.profile.birdType || base.profile.birdType;
      base.profile.birdName = raw.profile.birdName || '';
      base.profile.homeCity = raw.profile.homeCity || '';
      if (raw.profile.avatarUrl) { base.profile.avatarUrl = raw.profile.avatarUrl; }
      base.profile.decor = raw.profile.decor || '';
      if (typeof raw.profile.coins === 'number') { base.profile.coins = Math.max(0, raw.profile.coins); }
      if (Array.isArray(raw.profile.accessories)) { base.profile.accessories = raw.profile.accessories.slice(); }
      if (raw.profile.fragments && typeof raw.profile.fragments === 'object') { base.profile.fragments = raw.profile.fragments; }
      if (Array.isArray(raw.profile.guides)) { base.profile.guides = raw.profile.guides.slice(); }
      if (raw.profile.dailyDate) { base.profile.dailyDate = raw.profile.dailyDate; }
      if (Array.isArray(raw.profile.dailyTasks)) { base.profile.dailyTasks = raw.profile.dailyTasks.slice(); }
      if (raw.profile.dailyCounts && typeof raw.profile.dailyCounts === 'object') { base.profile.dailyCounts = raw.profile.dailyCounts; }
      if (raw.profile.dailyClaimed && typeof raw.profile.dailyClaimed === 'object') { base.profile.dailyClaimed = raw.profile.dailyClaimed; }
      if (raw.profile.birdGreets && typeof raw.profile.birdGreets === 'object') { base.profile.birdGreets = raw.profile.birdGreets; }
      if (typeof raw.profile.huntCount === 'number') { base.profile.huntCount = raw.profile.huntCount; }
      if (raw.profile.uid) { base.profile.uid = String(raw.profile.uid); }
    }
    ['explore', 'visit', 'gift'].forEach(function (k) {
      if (raw.badges && Array.isArray(raw.badges[k])) { base.badges[k] = raw.badges[k].slice(); }
    });
    if (raw.social) {
      if (raw.social.likes) { base.social.likes = raw.social.likes; }
      if (raw.social.comments) { base.social.comments = raw.social.comments; }
      if (raw.social.replies) { base.social.replies = raw.social.replies; }
      if (Array.isArray(raw.social.joins)) {
        base.social.joins = raw.social.joins.slice();
        base.social.joins.forEach(function (pid) {
          if (!base.social.buddy[pid]) { base.social.buddy[pid] = 'pending'; }
        });
      }
      if (raw.social.buddy && typeof raw.social.buddy === 'object') {
        Object.keys(raw.social.buddy).forEach(function (pid) { base.social.buddy[pid] = raw.social.buddy[pid]; });
      }
      if (Array.isArray(raw.social.follows)) { base.social.follows = raw.social.follows.slice(); }
      if (Array.isArray(raw.social.invites)) { base.social.invites = raw.social.invites.slice(); }
      if (Array.isArray(raw.social.friendRequests)) { base.social.friendRequests = raw.social.friendRequests.slice(); }
      if (Array.isArray(raw.social.outgoingFriendRequests)) { base.social.outgoingFriendRequests = raw.social.outgoingFriendRequests.slice(); }
      if (raw.social.friendInvite && typeof raw.social.friendInvite === 'object') { base.social.friendInvite = raw.social.friendInvite; }
    }
    if (raw.trips) {
      ['wishlist', 'plans', 'checkins', 'posts', 'cultureSaved'].forEach(function (k) {
        if (Array.isArray(raw.trips[k])) { base.trips[k] = raw.trips[k]; }
      });
    }
    return base;
  }

  // 旧版本写入过演示好友/示例申请，加载时彻底清掉，避免任何情况下回填
  var DEMO_FRIEND_IDS = { shenhe: 1, linyi: 1, zhouye: 1, alan: 1, songzhi: 1, xiaoman: 1, qinghe: 1 };
  function isDemoFriendRow(row) {
    if (!row) { return true; }
    if (/^fr-(shenhe|linyi|zhouye|songzhi|xiaoman)$/.test(row.id || '')) { return true; }
    if (/^fo-demo/.test(row.id || '')) { return true; }
    if (/^demo/i.test(row.inviteId || '')) { return true; }
    if (DEMO_FRIEND_IDS[row.fromId] || DEMO_FRIEND_IDS[row.toId]) { return true; }
    return false;
  }
  function purgeLegacyDemoSocial(s) {
    if (!s || !s.social) { return; }
    s.social.friendRequests = (s.social.friendRequests || []).filter(function (r) { return !isDemoFriendRow(r); });
    s.social.outgoingFriendRequests = (s.social.outgoingFriendRequests || []).filter(function (r) { return !isDemoFriendRow(r); });
    delete s.social.friendSeeded;
    var greets = s.profile && s.profile.birdGreets;
    if (greets && typeof greets === 'object') {
      Object.keys(greets).forEach(function (key) {
        var id = key.split('|')[1];
        if (id && DEMO_FRIEND_IDS[id]) { delete greets[key]; }
      });
    }
  }

  function readStoreRaw(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function writeStoreRaw(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) {}
  }

  function parseStoreRaw(text) {
    if (!text) { return null; }
    try {
      var v = JSON.parse(text);
      return v && typeof v === 'object' ? v : null;
    } catch (e) { return null; }
  }

  function userStoreKey(uid) { return STORE_USER_PREFIX + uid; }

  function storeHasTravelData(raw) {
    if (!raw) { return false; }
    var trips = raw.trips || {};
    var badges = raw.badges || {};
    if (Array.isArray(trips.checkins) && trips.checkins.length) { return true; }
    if (Array.isArray(trips.wishlist) && trips.wishlist.length) { return true; }
    if (Array.isArray(trips.posts) && trips.posts.length) { return true; }
    return ['explore', 'visit', 'gift'].some(function (k) {
      return Array.isArray(badges[k]) && badges[k].length > 0;
    });
  }

  function unionList(base, extra, keyOf) {
    var out = Array.isArray(base) ? base.slice() : [];
    var seen = {};
    out.forEach(function (x) {
      var k = keyOf(x);
      if (k) { seen[k] = true; }
    });
    (Array.isArray(extra) ? extra : []).forEach(function (x) {
      var k = keyOf(x);
      if (k && !seen[k]) { seen[k] = true; out.push(x); }
    });
    return out;
  }

  // 把访客（未登录）阶段积累的旅行数据并入本人账号缓存
  function mergeGuestTravelInto(target, guest) {
    if (!target || !guest) { return; }
    var gt = guest.trips || {};
    var tt = target.trips;
    tt.checkins = unionList(tt.checkins, gt.checkins, function (x) { return x && x.id; });
    tt.wishlist = unionList(tt.wishlist, gt.wishlist, function (x) { return x; });
    tt.posts = unionList(tt.posts, gt.posts, function (x) { return x && x.id; });
    var gb = guest.badges || {};
    ['explore', 'visit', 'gift'].forEach(function (k) {
      target.badges[k] = unionList(target.badges[k], gb[k], function (x) { return x; });
    });
    if (guest.profile) {
      if (guest.profile.birdName && !target.profile.birdName) { target.profile.birdName = guest.profile.birdName; }
      if (guest.profile.birdType) { target.profile.birdType = guest.profile.birdType; }
      if (guest.profile.homeCity && !target.profile.homeCity) { target.profile.homeCity = guest.profile.homeCity; }
      if (guest.profile.avatarUrl && !target.profile.avatarUrl) { target.profile.avatarUrl = guest.profile.avatarUrl; }
      if (guest.profile.decor && !target.profile.decor) { target.profile.decor = guest.profile.decor; }
    }
  }

  // 升级兼容：旧版共享缓存如果已经写了 profile.uid，说明它属于某个账号，
  // 立刻迁移到该账号的独立 key，避免任何访客或其它账号读到它。
  function migrateLegacyOwnerStore() {
    var raw = parseStoreRaw(readStoreRaw(STORE_KEY));
    if (!raw) { return ''; }
    var owner = raw.profile && raw.profile.uid ? String(raw.profile.uid) : '';
    if (!owner) { return ''; }
    var key = userStoreKey(owner);
    var target = blankStore();
    var existing = parseStoreRaw(readStoreRaw(key));
    if (existing) { mergeStore(target, existing); }
    mergeStore(target, raw);
    target.profile.uid = owner;
    writeStoreRaw(key, JSON.stringify(target));
    writeStoreRaw(STORE_KEY, JSON.stringify(blankStore()));
    return owner;
  }

  // 旧版勋章只消费一次，之后删除旧 key，避免新账号继承
  function consumeLegacyBadges() {
    var text = readStoreRaw(LEGACY_BADGE_KEY);
    if (!text) { return []; }
    var ids = [];
    try {
      var arr = JSON.parse(text);
      if (Array.isArray(arr)) {
        arr.forEach(function (id) {
          if (REGION_MAP[id] && ids.indexOf(id) < 0) { ids.push(id); }
        });
      }
    } catch (e) {}
    try { window.localStorage.removeItem(LEGACY_BADGE_KEY); } catch (e) {}
    return ids;
  }

  var legacyOwnerUid = migrateLegacyOwnerStore();
  var legacyBadgeIds = consumeLegacyBadges();
  if (legacyBadgeIds.length) {
    var legacyBadgeKey = legacyOwnerUid ? userStoreKey(legacyOwnerUid) : STORE_KEY;
    var legacyBadgeStore = blankStore();
    var legacyRaw = parseStoreRaw(readStoreRaw(legacyBadgeKey));
    if (legacyRaw) { mergeStore(legacyBadgeStore, legacyRaw); }
    legacyBadgeIds.forEach(function (id) {
      if (legacyBadgeStore.badges.gift.indexOf(id) < 0) { legacyBadgeStore.badges.gift.push(id); }
    });
    if (legacyOwnerUid) { legacyBadgeStore.profile.uid = legacyOwnerUid; }
    writeStoreRaw(legacyBadgeKey, JSON.stringify(legacyBadgeStore));
  }

  function loadStoreFor(uid) {
    activeStoreUid = uid ? String(uid) : '';
    activeStoreKey = activeStoreUid ? userStoreKey(activeStoreUid) : STORE_KEY;
    // globe-stage.js 通过 window.TB_STORE_KEY 读取当前用户缓存
    window.TB_STORE_KEY = activeStoreKey;
    var s = blankStore();
    var raw = parseStoreRaw(readStoreRaw(activeStoreKey));
    if (raw) { mergeStore(s, raw); }
    if (activeStoreUid) { s.profile.uid = activeStoreUid; }
    purgeLegacyDemoSocial(s);
    return s;
  }

  // 当前账号第一次登录时，把访客阶段的旅行数据归属到本人账号（只发生一次）
  function claimGuestStore(uid) {
    if (!uid) { return; }
    var guest = parseStoreRaw(readStoreRaw(STORE_KEY));
    if (!guest) {
      writeStoreRaw(STORE_KEY, JSON.stringify(blankStore()));
      return;
    }
    var owner = guest.profile && guest.profile.uid ? String(guest.profile.uid) : '';
    if (owner && owner !== uid) { return; }
    if (storeHasTravelData(guest)) {
      var key = userStoreKey(uid);
      var target = blankStore();
      var existing = parseStoreRaw(readStoreRaw(key));
      if (existing) { mergeStore(target, existing); }
      mergeGuestTravelInto(target, guest);
      target.profile.uid = uid;
      writeStoreRaw(key, JSON.stringify(target));
    }
    // 不管有没有数据，访客缓存都清空，保证下一个账号不会继承
    writeStoreRaw(STORE_KEY, JSON.stringify(blankStore()));
  }

  function applyStoreToState() {
    state.birdType = store.profile.birdType || 'bluejay';
    state.birdName = store.profile.birdName || '';
    var home = store.profile.homeCity && REGION_MAP[store.profile.homeCity] ? store.profile.homeCity : 'beijing';
    state.regionId = home;
    state.bottleRegionId = home;
    state.editingCheckin = '';
  }

  function ensureUserStore(uid) {
    if (!uid) { return false; }
    uid = String(uid);
    if (activeStoreUid === uid) {
      if (store.profile.uid !== uid) { store.profile.uid = uid; }
      return false;
    }
    writeStoreRaw(activeStoreKey, JSON.stringify(store));
    if (!activeStoreUid) { claimGuestStore(uid); }
    store = loadStoreFor(uid);
    store.profile.uid = uid;
    clearRemoteMemory();
    if (window.TB_SYNC && typeof window.TB_SYNC.resetTravelState === 'function') {
      window.TB_SYNC.resetTravelState();
    }
    applyStoreToState();
    if (appReady) { refreshAfterRemote(); }
    return true;
  }

  function ensureGuestStore() {
    if (!activeStoreUid && activeStoreKey === STORE_KEY) {
      if (store.profile.uid) {
        store.profile.uid = '';
        saveStore();
      }
      return false;
    }
    writeStoreRaw(activeStoreKey, JSON.stringify(store));
    store = loadStoreFor('');
    clearRemoteMemory();
    if (window.TB_SYNC && typeof window.TB_SYNC.resetTravelState === 'function') {
      window.TB_SYNC.resetTravelState();
    }
    applyStoreToState();
    if (appReady) { refreshAfterRemote(); }
    return true;
  }

  var store = loadStoreFor('');

  // 云端动态 / 计划只放内存，登录后由 TB_SYNC 拉取；退出即清空
  var remotePosts = [];
  var remotePlans = [];
  var remoteComments = {};
  var remoteCommentsLoading = {};
  var commentVisible = {};
  var replyTarget = null;

  function remoteActive() {
    return !!(window.TB_SB && window.TB_SB.isRemote && window.TB_SB.isRemote() && window.TB_SB.user);
  }

  // 切号 / 退出时清空只存在于内存里的云端快照，避免短暂显示上一个账号的内容
  function clearRemoteMemory() {
    remotePosts = [];
    remotePlans = [];
    remoteComments = {};
    remoteCommentsLoading = {};
    commentVisible = {};
    replyTarget = null;
    state.friendUserId = '';
    state.incomingFriend = null;
    state.friendInviteLink = '';
  }

  function notifyTravelSync() {
    if (travelSyncPaused || !remoteActive()) { return; }
    if (window.TB_SYNC && typeof window.TB_SYNC.pushTravel === 'function') {
      window.TB_SYNC.pushTravel();
    }
  }

  function saveStore() {
    if (activeStoreUid) { store.profile.uid = activeStoreUid; }
    else if (store.profile.uid) { store.profile.uid = ''; }
    writeStoreRaw(activeStoreKey, JSON.stringify(store));
    if (hubGlobe) { hubGlobe.refreshLayers(); }
    if (typeof renderWallet === 'function') { renderWallet(); }
    notifyTravelSync();
  }

  /* =========================================================
     Supabase 同步桥
     - 未配置 / 连接失败时 TB_SYNC.requireLogin 返回 true，保持本地体验
     - 登录后由 supabase-sync.js 拉取远端数据，调用 applyRemote 合并
     ========================================================= */
  function requireLogin(label) {
    if (window.TB_SYNC && typeof window.TB_SYNC.requireLogin === 'function') {
      return window.TB_SYNC.requireLogin(label);
    }
    return true;
  }

  function refreshAfterRemote() {
    updateHubDock();
    renderWallet();
    renderHubFeed();
    renderFriendHub();
    renderInviteCircle();
    if (state.scene === 'home') { renderHome(); }
    else if (state.scene === 'travel') { renderTravel(); }
    else if (state.scene === 'trips') { renderTrips(); }
    else if (state.scene === 'cabinet') { renderCabinet(); }
    if (hubGlobe) { hubGlobe.setBird(state.birdType, state.birdName); }
    if (tripGlobe) { tripGlobe.setBird(state.birdType, state.birdName); }
    if (stageViewer && state.birdName) { stageViewer.setBird(state.birdType, false); }
    if (homeViewer && state.birdName) { homeViewer.setBird(state.birdType, false); }
    if (pickerNameInput) { pickerNameInput.value = state.birdName || ''; }
    buildBirdOptions();
  }

  function applyRemoteSnapshot(snap) {
    snap = snap || {};
    var p = snap.profile;
    if (p) {
      store.profile.uid = p.id || store.profile.uid;
      if (p.current_bird_type) {
        state.birdType = p.current_bird_type;
        store.profile.birdType = p.current_bird_type;
      }
      if (typeof p.coins === 'number') { store.profile.coins = Math.max(0, p.coins); }
      if (p.home_city) {
        store.profile.homeCity = p.home_city;
        if (REGION_MAP[p.home_city]) { state.regionId = p.home_city; }
      } else {
        store.profile.homeCity = '';
      }
      store.profile.avatarUrl = p.avatar_url || '';
      // 远端没有小鸟记录时，不再沿用本地演示小鸟
      if (snap.bird) {
        state.birdType = snap.bird.bird_type || state.birdType;
        state.birdName = snap.bird.nickname || '';
        store.profile.birdType = state.birdType;
        store.profile.birdName = state.birdName;
      } else {
        state.birdName = '';
        store.profile.birdName = '';
      }
    }
    if (snap.replaceFriends) {
      store.social.friendRequests = snap.friendRequests || [];
      store.social.outgoingFriendRequests = snap.outgoingRequests || [];
    }
    if (snap.invites) {
      var locals = (store.social.invites || []).filter(function (x) { return !x.remote; });
      store.social.invites = snap.invites.concat(locals).slice(0, 30);
    }
    travelSyncPaused++;
    try { saveStore(); } finally { travelSyncPaused--; }
    refreshAfterRemote();
  }

  function applyRemoteSocialSnapshot(snap) {
    snap = snap || {};
    remotePosts = snap.posts || [];
    remotePlans = snap.plans || [];
    if (state.scene === 'travel') { renderTravel(); }
    if (state.scene === 'trips') { renderTrips(); }
  }

  // 打卡 / 心愿单 / 徽章：登录后从云端恢复到当前账号的内存与本地缓存
  function applyRemoteTravelSnapshot(snap, options) {
    snap = snap || {};
    var merge = !!(options && options.merge);
    travelSyncPaused++;
    try {
      if (Array.isArray(snap.checkins)) {
        store.trips.checkins = merge
          ? unionList(store.trips.checkins, snap.checkins, function (x) { return x && x.id; })
          : snap.checkins.slice();
      }
      if (Array.isArray(snap.wishlist)) {
        store.trips.wishlist = merge
          ? unionList(store.trips.wishlist, snap.wishlist, function (x) { return x; })
          : snap.wishlist.slice();
      }
      if (snap.badges) {
        ['explore', 'visit', 'gift'].forEach(function (k) {
          if (Array.isArray(snap.badges[k])) {
            store.badges[k] = unionList(store.badges[k], snap.badges[k], function (x) { return x; });
          }
        });
      }
      saveStore();
    } finally {
      travelSyncPaused--;
    }
    if (appReady) { refreshAfterRemote(); }
  }

  function clearRemoteData() {
    clearRemoteMemory();
    if (window.TB_SYNC && typeof window.TB_SYNC.resetTravelState === 'function') {
      window.TB_SYNC.resetTravelState();
    }
    // 退出登录：切回访客缓存，绝不把上一个账号的数据留在内存里
    ensureGuestStore();
    store.profile.avatarUrl = '';
    store.social.friendRequests = (store.social.friendRequests || []).filter(function (r) { return !r.remote; });
    store.social.outgoingFriendRequests = (store.social.outgoingFriendRequests || []).filter(function (r) { return !r.remote; });
    store.social.invites = (store.social.invites || []).filter(function (r) { return !r.remote; });
    saveStore();
    if (appReady) { refreshAfterRemote(); }
  }



  /* =========================================================
     V2 增量：旅币 / 每日任务 / 好朋鸟 / 旅费罗盘 / 3D 鸟巢 / 打猎
     ========================================================= */
  var homeViewer = null;

  var ACCESSORIES = [
    { id: 'scarf', icon: '🧣', name: '莓果围巾' },
    { id: 'hat', icon: '👒', name: '麦秆小帽' },
    { id: 'goggles', icon: '🥽', name: '飞行护目镜' },
    { id: 'bag', icon: '🎒', name: '旅行小挎包' },
    { id: 'flower', icon: '🌺', name: '山茶发夹' }
  ];

  var DAILY_POOL = {
    flight2: { id: 'flight2', event: 'flight', title: '让小鸟飞 2 次', target: 2, coins: 10, hint: '按住地图上的小鸟，飞一段' },
    flight3: { id: 'flight3', event: 'flight', title: '让小鸟飞 3 次', target: 3, coins: 14, hint: '飞得越远，看到的城市越多' },
    greet1: { id: 'greet1', event: 'greet', title: '和 1 只好朋鸟打招呼', target: 1, coins: 8, hint: '去旅行圈找朋友的鸟' },
    wish1: { id: 'wish1', event: 'wish', title: '收藏 1 个想去的地方', target: 1, coins: 6, hint: '打开城市，点「想去」' },
    like3: { id: 'like3', event: 'like', title: '给旅行圈点 3 个赞', target: 3, coins: 6, hint: '喜欢就点一下' },
    checkin1: { id: 'checkin1', event: 'checkin', title: '记录 1 段真实旅行', target: 1, coins: 15, hint: '真实到访才计入成长' },
    bottle1: { id: 'bottle1', event: 'bottle', title: '打开 1 个漂流瓶', target: 1, coins: 8, hint: '去漫游终点看看' },
    hunt1: { id: 'hunt1', event: 'hunt', title: '派小鸟打猎 1 次', target: 1, coins: 10, hint: '它会带回攻略和碎片' }
  };
  var DAILY_GROUPS = [
    ['flight2', 'greet1', 'wish1'],
    ['flight3', 'like3', 'bottle1'],
    ['flight2', 'checkin1', 'greet1'],
    ['flight2', 'hunt1', 'wish1']
  ];

  var HUNT_ROUTES = [
    { icon: '🌿', name: '巷口觅食', desc: '在城里转一圈，捡回路边的小发现。', coins: 24, frags: 1, guideTitle: '巷口小路线' },
    { icon: '🧭', name: '近郊寻风', desc: '飞得远一点，遇见旧地图和野花。', coins: 38, frags: 2, guideTitle: '近郊风路线' },
    { icon: '🌙', name: '远方邮差', desc: '跟着月光飞，带回更稀有的碎片。', coins: 62, frags: 3, guideTitle: '远行邮差路线' }
  ];

  // 真实好朋鸟：只来自已通过的好友申请（云端读取），不再内置示例好友
  function friendFromRequest(req) {
    var person = friendPerson(req);
    return {
      id: req.fromId,
      name: person.name,
      cityId: person.cityId,
      initial: person.initial,
      color: person.color,
      bio: '',
      acceptedAt: req.acceptedAt || req.ts || 0,
      remote: !!req.remote,
      bird: {
        name: person.birdName,
        type: person.birdType,
        weekFlights: null,
        weekCities: [friendCityName(person.cityId)],
        lastSeen: '',
        mood: ''
      }
    };
  }

  function realFriends() {
    var out = [], seen = {};
    (store.social.friendRequests || []).forEach(function (r) {
      if (r.status !== 'accepted' || !r.fromId || seen[r.fromId]) { return; }
      seen[r.fromId] = true;
      out.push(friendFromRequest(r));
    });
    out.sort(function (a, b) { return (b.acceptedAt || 0) - (a.acceptedAt || 0); });
    return out;
  }

  function friendById(id) {
    if (!id) { return null; }
    var hit = SOCIAL.friends.filter(function (f) { return f.id === id; })[0];
    if (hit) { return hit; }
    var list = realFriends();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { return list[i]; }
    }
    return null;
  }

  function friendBirdData(friend) {
    if (!friend) { return null; }
    return friend.bird || { name: '小鸟', type: 'bluejay', weekFlights: 1, weekCities: ['杭州'], lastSeen: '不久前', mood: '正在路上' };
  }

  function birdPortraitSVG(typeKey) {
    var t = TYPES[typeKey] || TYPES.bluejay;
    
    // 优先使用真实 PNG 图片
    var ASSETS_CHECK = window.TB_ASSETS || {};
    var birdUrl = (ASSETS_CHECK.birds && ASSETS_CHECK.birds[typeKey]) || null;
    if (birdUrl) {
      return '<img class="bird-portrait-img" src="' + birdUrl + '" alt="' + escapeHTML(t.name) + '" loading="lazy" onerror="this.style.display=\'none\'">';
    }
    
    // 回退到 SVG 版本
    var c = t.colors;
    var face = c.face || c.belly || '#fffdf7';
    var crest = '';
    if (t.crest === 'spikes') {
      crest = '<path d="M52 23c-4-12 1-20 6-21 4 0 5 5 4 11l-2 12Z" fill="' + (c.crest || c.head) + '"/>' +
        '<path d="M62 20c-1-13 4-21 8-20 4 1 4 7 2 13l-2 10Z" fill="' + (c.head) + '"/>' +
        '<path d="M72 25c2-11 7-17 11-15 4 2 3 8 0 13l-4 8Z" fill="' + (c.crest || c.head) + '"/>';
    } else if (t.crest === 'single') {
      crest = '<path d="M58 22c-1-14 4-22 8-20 4 1 3 9 0 16l-2 8Z" fill="' + (c.crest || c.head) + '"/>';
    }
    var tailLen = t.key === 'magpie' ? 24 : (t.key === 'macaw' ? 18 : 12);
    return '<svg viewBox="0 0 120 120" role="img" aria-label="' + escapeHTML(t.name) + '">' +
      '<ellipse cx="60" cy="109" rx="27" ry="5" fill="rgba(38,48,59,.12)"/>' +
      '<path d="M36 80c-11 7-15 ' + (17 + tailLen) + ' -3 ' + (22 + tailLen) + ' 9 4 16-4 14-12-2-6-6-8-11-10Z" fill="' + (c.wingTip || c.wing) + '"/>' +
      '<path d="M84 80c11 7 15 ' + (17 + tailLen) + ' 3 ' + (22 + tailLen) + ' -9 4-16-4-14-12 2-6 6-8 11-10Z" fill="' + (c.wingTip || c.wing) + '"/>' +
      '<ellipse cx="60" cy="77" rx="34" ry="31" fill="' + c.body + '"/>' +
      '<ellipse cx="60" cy="82" rx="23" ry="25" fill="' + c.belly + '"/>' +
      '<path d="M32 67c-8 7-9 22 0 28 7 5 15 0 14-8-1-8-7-16-14-20Z" fill="' + c.wing + '"/>' +
      '<path d="M88 67c8 7 9 22 0 28-7 5-15 0-14-8 1-8 7-16 14-20Z" fill="' + c.wing + '"/>' +
      crest +
      '<circle cx="60" cy="42" r="30" fill="' + c.head + '"/>' +
      '<ellipse cx="48" cy="41" rx="9" ry="11" fill="' + face + '"/>' +
      '<ellipse cx="72" cy="41" rx="9" ry="11" fill="' + face + '"/>' +
      '<ellipse cx="49" cy="42" rx="5" ry="6" fill="#222839"/>' +
      '<ellipse cx="71" cy="42" rx="5" ry="6" fill="#222839"/>' +
      '<circle cx="51" cy="39" r="1.8" fill="#fffdf7"/><circle cx="73" cy="39" r="1.8" fill="#fffdf7"/>' +
      '<path d="M56 51h8l-4 6Z" fill="' + c.beak + '"/>' +
      '<ellipse cx="37" cy="56" rx="6" ry="4" fill="#f2a98d" opacity=".85"/>' +
      '<ellipse cx="83" cy="56" rx="6" ry="4" fill="#f2a98d" opacity=".85"/>' +
      '<path d="M52 105v5M68 105v5" stroke="' + c.feet + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '</svg>';
  }

  function myBirdPortrait() {
    return birdPortraitSVG(state.birdName ? state.birdType : 'bluejay');
  }

  function dayNumber() {
    var parts = todayISO().split('-');
    return Math.floor(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)) / 86400000);
  }

  function ensureDaily() {
    var p = store.profile;
    var today = todayISO();
    if (p.dailyDate === today && Array.isArray(p.dailyTasks) && p.dailyTasks.length) { return; }
    var group = DAILY_GROUPS[Math.abs(dayNumber()) % DAILY_GROUPS.length];
    p.dailyDate = today;
    p.dailyTasks = group.slice();
    p.dailyCounts = {};
    p.dailyClaimed = {};
    if (typeof saveStore === 'function') { saveStore(); }
  }

  function bumpDaily(event, amount) {
    ensureDaily();
    var p = store.profile;
    p.dailyCounts[event] = (p.dailyCounts[event] || 0) + (amount || 1);
    saveStore();
    if (state.scene === 'home') { renderNestGame(); }
  }

  function dailyTaskDone(task) {
    return Math.min(store.profile.dailyCounts[task.event] || 0, task.target);
  }

  function dailyTaskCanClaim(task) {
    return dailyTaskDone(task) >= task.target && !store.profile.dailyClaimed[task.id];
  }

  function claimDaily(id) {
    var task = DAILY_POOL[id];
    if (!task || !dailyTaskCanClaim(task)) { return; }
    store.profile.dailyClaimed[task.id] = true;
    store.profile.coins += task.coins;
    saveStore();
    toast('任务完成 · +' + task.coins + ' 旅币');
    renderNestGame();
    renderWallet();
  }

  function renderWallet() {
    var el = document.getElementById('tb-coins');
    if (el) { el.textContent = String(store.profile.coins || 0); }
  }

  function syncAccessories() {
    window.TB_ACCESSORIES = (store.profile.accessories || []).slice();
    window.TB_ACCESSORY_COLORS = { scarf: '#ef7a6d' };
  }

  function refreshBirdViewers() {
    if (stageViewer && state.birdName) { stageViewer.setBird(state.birdType, false); }
    if (homeViewer && state.birdName) { homeViewer.setBird(state.birdType, false); }
  }

  function toggleAccessory(id) {
    var p = store.profile;
    var at = p.accessories.indexOf(id);
    if (at >= 0) { p.accessories.splice(at, 1); }
    else { p.accessories.push(id); }
    syncAccessories();
    saveStore();
    refreshBirdViewers();
    if (state.scene === 'home') { renderHome(); }
    var item = ACCESSORIES.filter(function (x) { return x.id === id; })[0];
    toast((at >= 0 ? '已收起 · ' : '已换上 · ') + (item ? item.name : '装扮'));
  }

  function renderNestGame() {
    var box = $('#nest-game');
    if (!box) { return; }
    ensureDaily();
    var p = store.profile;
    var tasks = p.dailyTasks.map(function (id) {
      var t = DAILY_POOL[id];
      if (!t) { return ''; }
      var done = dailyTaskDone(t);
      var can = dailyTaskCanClaim(t);
      var claimed = !!p.dailyClaimed[t.id];
      return '<div class="nest-task' + (can || claimed ? ' is-done' : '') + '">' +
        '<div class="nest-task-top"><b>' + escapeHTML(t.title) + '</b><em>+' + t.coins + '</em></div>' +
        '<p>' + escapeHTML(t.hint) + '</p>' +
        '<div class="nest-task-bar"><i style="width:' + Math.min(100, done / t.target * 100) + '%"></i></div>' +
        '<button class="nest-task-claim" data-claim-task="' + t.id + '" type="button" ' + (can ? '' : 'disabled') + '>' +
        (claimed ? '今天已领取' : (can ? '领取 ' + t.coins + ' 旅币' : done + ' / ' + t.target)) + '</button></div>';
    }).join('');
    var outfits = ACCESSORIES.map(function (a) {
      var on = p.accessories.indexOf(a.id) >= 0;
      return '<button class="nest-outfit' + (on ? ' is-on' : '') + '" data-nest-outfit="' + a.id + '" type="button" title="' + escapeHTML(a.name) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + a.icon + '</button>';
    }).join('');
    var guide = p.guides && p.guides[0] ? '<div class="nest-guide"><b>最近带回的攻略 · ' + escapeHTML(p.guides[0].title) + '</b>' + escapeHTML(p.guides[0].text) + '</div>' : '<div class="nest-guide"><b>打猎会带回什么</b>旅币、城市碎片和一段可以真用的本地攻略。第一次出门，先派它去巷口看看。</div>';
    box.innerHTML = '<div class="nest-game-head"><div><span class="eyebrow">DAILY LITTLE THINGS · 今日小事</span>' +
      '<h2>让小鸟替你出门，也替你记住一点什么</h2>' +
      '<p>每天换 3 个小任务；完成后领取旅币。飞一次、打一次猎，或者只是去朋友那里打个招呼。</p></div>' +
      '<div class="nest-wallet-big"><span>旅币</span><b>' + (p.coins || 0) + '</b><small>枚</small></div></div>' +
      '<div class="nest-task-grid">' + tasks + '</div>' +
      '<div class="nest-actions-row"><button class="btn btn-warm" id="nest-hunt-btn" type="button">派小鸟去打猎</button>' +
      '<button class="btn btn-ghost" data-goto-travel type="button">去看看好朋鸟</button>' +
      '<div class="nest-wardrobe" aria-label="小鸟装扮">' + outfits + '</div></div>' + guide;
    renderWallet();
  }

  function mountHomeBird() {
    var mount = $('#home-bird-3d');
    if (!mount) { return; }
    try {
      if (!homeViewer) {
        homeViewer = new BirdViewer(mount, { autoAmp: 0.18, autoSpeed: 0.35, camY: 0.74, camZ: 2.6 });
      } else if (homeViewer.mount !== mount) {
        homeViewer.mount = mount;
        mount.appendChild(homeViewer.renderer.domElement);
      }
      homeViewer.setBird(state.birdType, false);
      homeViewer.resize();
    } catch (err) {
      console.error('Home bird viewer failed:', err);
    }
    if (state.scene === 'home' && homeViewer) { homeViewer.start(); } else if (homeViewer) { homeViewer.stop(); }
  }

  function cityDailyCost(regionId) {
    var map = {
      beijing: 620, shanghai: 650, zhejiang: 520, fujian: 480, sichuan: 460, yunnan: 450,
      shaanxi: 420, guangdong: 520, guangxi: 400, jiangsu: 480, chongqing: 450
    };
    return map[regionId] || 430;
  }

  function travelQuote(destId, days) {
    var from = REGION_MAP[state.regionId] || REGIONS[0];
    var to = REGION_MAP[destId] || REGIONS[0];
    if (!from || !to) { return null; }
    var km = Math.round(haversine(from.marker, to.marker));
    var rail = Math.round((25 + km * 0.44) / 5) * 5;
    var flight = Math.round((220 + km * 0.33) / 10) * 10;
    var railHours = 0.5 + km / 235;
    var flightHours = 1.7 + km / 720;
    var best = km < 600 ? 'rail' : (km > 1500 ? 'flight' : (railHours <= 6.5 ? 'rail' : 'flight'));
    var bestLabel = best === 'rail' ? '高铁二等座' : '飞机经济舱';
    var bestCost = best === 'rail' ? rail : flight;
    var total = Math.round(bestCost * 2 + cityDailyCost(to.id) * days);
    return {
      from: from, to: to, km: km, days: days,
      rail: rail, flight: flight, railHours: railHours, flightHours: flightHours,
      best: best, bestLabel: bestLabel, total: total
    };
  }

  function money(n) { return '¥' + Math.round(n).toLocaleString('zh-CN'); }
  function hoursText(h) { return h.toFixed(1).replace('.0', '') + ' h'; }

  function fareCompassHTML() {
    var current = REGION_MAP[state.regionId] || REGIONS[0];
    var destId = state.budgetCity;
    if (!REGION_MAP[destId]) { destId = store.trips.wishlist[0] || (current.id === 'beijing' ? 'zhejiang' : 'beijing'); }
    if (!REGION_MAP[destId]) { destId = REGIONS[0].id; }
    var days = Math.max(1, Math.min(14, parseInt(state.budgetDays, 10) || 3));
    state.budgetCity = destId;
    state.budgetDays = days;
    var q = travelQuote(destId, days);
    if (!q) { return ''; }
    var options = [
      { key: 'rail', label: '高铁二等座', price: q.rail, hours: q.railHours, icon: '🚄' },
      { key: 'flight', label: '飞机经济舱', price: q.flight, hours: q.flightHours, icon: '✈️' }
    ].map(function (o) {
      return '<div class="fare-option' + (q.best === o.key ? ' is-best' : '') + '">' +
        '<b>' + o.icon + ' ' + o.label + '</b> · 往返 ' + money(o.price * 2) + ' / 人<br>' +
        '单程约 ' + hoursText(o.hours) + (q.best === o.key ? ' · 推荐' : '') + '</div>';
    }).join('');
    var opts = REGIONS.map(function (r) {
      return '<option value="' + r.id + '"' + (r.id === destId ? ' selected' : '') + '>' + r.name + ' · ' + r.en + '</option>';
    }).join('');
    var advice = q.best === 'rail'
      ? (q.km < 600 ? '短途首选高铁：不用提前去机场，市区到市区更省时间。' : '高铁不超过 6.5 小时，算上进出站通常比飞机更稳。')
      : '距离较远，飞机更省时间；提前 2—3 周买票通常更便宜。';
    return '<section class="fare-compass" aria-label="旅费罗盘">' +
      '<div class="fare-head"><div><span class="eyebrow">FARE COMPASS · 旅费罗盘</span>' +
      '<h3>从' + current.name + '出发，去' + q.to.name + '要花多少？</h3>' +
      '<p>按直线距离和城市日常消费估算，给“想去的地方”一个可执行的预算。</p></div>' +
      '<span class="fare-badge">当前所在地 · ' + current.name + '</span></div>' +
      '<div class="fare-controls"><label>目的地<select id="trip-budget-city">' + opts + '</select></label>' +
      '<label>停留天数<input id="trip-budget-days" type="number" min="1" max="14" value="' + days + '"></label></div>' +
      '<div class="fare-metrics"><div class="fare-metric"><span>直线距离</span><b>' + q.km.toLocaleString('zh-CN') + ' km</b></div>' +
      '<div class="fare-metric"><span>性价比推荐</span><b>' + q.bestLabel + '</b></div>' +
      '<div class="fare-metric"><span>' + days + ' 天参考总预算</span><b>' + money(q.total) + '</b></div></div>' +
      '<div class="fare-options">' + options + '</div>' +
      '<p class="wish-fare" style="border:0;margin-top:8px;padding:0">' + advice + ' 不含购物与临时改签。</p>' +
      '</section>';
  }

  var fbStyle = 'palette';
  function renderFriendBirds() {
    var wrap = $('#friend-birds-week');
    if (!wrap) { return; }
    var friends = realFriends();
    if (!friends.length) {
      wrap.innerHTML = '<div class="fb-head"><div><h2>好朋鸟这一周</h2>' +
        '<p>朋友的小鸟也在路上。它们这一周去过哪里、飞了几次，都在这里。</p></div></div>' +
        '<div class="friend-birds-empty">' +
        '<span class="fbe-mark" aria-hidden="true">＋</span>' +
        '<div class="fbe-copy"><b>还没有好朋鸟</b>' +
        '<p>邀请朋友一起飞。双方通过后，这里会出现 TA 的小鸟和本周飞行路线。</p></div>' +
        '<button class="btn btn-primary" data-friend-invite type="button">邀请朋友一起飞</button>' +
        '</div>';
      var inviteBtn = wrap.querySelector('[data-friend-invite]');
      if (inviteBtn) { inviteBtn.addEventListener('click', openFriendInviteModal); }
      renderPlaydate();
      return;
    }
    var total = 0;
    var hasStats = false;
    // 低饱和色板，随机起点，同一批内尽量不重复
    var tones = ['#eef6fb', '#f2f8fc', '#e9f2f9', '#eef4f8', '#f4f9fc', '#e8f1f7'];
    var toneStart = Math.floor(Math.random() * tones.length);
    var cards = friends.map(function (f, i) {
      var b = friendBirdData(f);
      var flights = typeof b.weekFlights === 'number' ? b.weekFlights : null;
      if (flights !== null) { total += flights; hasStats = true; }
      var greeted = !!store.profile.birdGreets[todayISO() + '|' + f.id];
      var route = (b.weekCities || []).filter(Boolean).map(function (name) { return '<span>' + escapeHTML(name) + '</span>'; }).join('<i>→</i>');
      var tone = tones[(toneStart + i) % tones.length];
      var stats = flights === null
        ? '<span class="fb-week">已通过的好朋鸟</span>'
        : '<span class="fb-week">本周飞了 ' + flights + ' 次</span><span class="fb-last">' + escapeHTML(b.lastSeen || '') + '</span>';
      return '<article class="friend-bird-card" style="--fb-soft:' + escapeHTML((f.color || '#5c6ac4') + '18') + ';--fb-bg:' + tone + '">' +
        '<div class="fb-portrait">' + birdPortraitSVG(b.type) + '</div>' +
        '<div class="fb-copy"><div class="fb-name-line"><b>' + escapeHTML(f.name) + '的' + escapeHTML(b.name) + '</b><em>' + escapeHTML((TYPES[b.type] || {}).name || '') + '</em></div>' +
        '<p class="fb-bird-line">' + escapeHTML(b.mood || f.bio || '刚成为好朋鸟，等 TA 分享新的旅程。') + '</p>' +
        (route ? '<div class="fb-route">' + route + '</div>' : '') +
        '<div class="fb-stats">' + stats + '</div>' +
        '<button class="fb-greet" data-greet-bird="' + escapeHTML(f.id) + '" type="button" ' + (greeted ? 'disabled' : '') + '>' +
        (greeted ? '今天已经打过招呼啦' : '让我的小鸟打个招呼') + '</button></div></article>';
    }).join('');
    wrap.innerHTML = '<div class="fb-head"><div><h2>好朋鸟这一周</h2><p>朋友的小鸟也在路上。它们这一周去过哪里、飞了几次，都在这里。</p></div>' +
      '<div class="fb-head-tools"><span class="fb-total">' + (hasStats ? '本周共飞 <b>' + total + '</b> 次' : '只显示已通过的好朋鸟') + '</span>' +
      '<div class="fb-style-switch" role="group" aria-label="好友卡配色"><button class="fb-style-btn' + (fbStyle === 'palette' ? ' is-active' : '') + '" data-fb-mode="palette" type="button">色板</button>' +
      '<button class="fb-style-btn' + (fbStyle === 'plain' ? ' is-active' : '') + '" data-fb-mode="plain" type="button">纯白</button></div></div></div>' +
      '<div class="friend-bird-grid" data-fb-style="' + fbStyle + '">' + cards + '</div>';
    $$('[data-fb-mode]', wrap).forEach(function (btn) {
      btn.addEventListener('click', function () {
        fbStyle = btn.getAttribute('data-fb-mode') || 'palette';
        renderFriendBirds();
      });
    });
    renderPlaydate();
  }

  function renderPlaydate() {
    var el = $('#bird-playdate');
    if (!el) { return; }
    var f = friendById(state.playdateFriend);
    if (!f) {
      var keys = Object.keys(store.profile.birdGreets || {});
      var todayKey = todayISO() + '|';
      for (var i = keys.length - 1; i >= 0; i--) {
        if (keys[i].indexOf(todayKey) === 0) { f = friendById(keys[i].slice(todayKey.length)); break; }
      }
    }
    // 没有真实好朋鸟时不展示「碰一碰翅膀」，不再用示例好友兜底
    if (!f) { el.hidden = true; el.innerHTML = ''; return; }
    var b = friendBirdData(f);
    el.hidden = false;
    el.innerHTML = '<div class="pd-birds">' +
      '<div class="fb-portrait pd-expr-trigger" data-pd-expr-trigger="1" role="button" tabindex="0" aria-label="轻点切换我的小鸟表情">' + playdateExprHTML(state.birdType || 'bluejay', state.birdName || '我的小鸟') + '</div>' +
      '<div class="fb-portrait pd-expr-trigger" data-pd-expr-trigger="1" role="button" tabindex="0" aria-label="轻点切换好友小鸟表情">' + playdateExprHTML(b.type, b.name) + '</div></div>' +
      '<div class="pd-copy"><b>' + escapeHTML(state.birdName || '我的小鸟') + ' 和 ' + escapeHTML(f.name) + '的' + escapeHTML(b.name) + '碰了碰翅膀</b>' +
      '<p>在旅行圈里互相打了个招呼。' + escapeHTML(f.name) + '的鸟今天在' + escapeHTML((b.weekCities || [])[0] || '路上') + '，它们约好下次一起飞。</p></div>' +
      '<div class="pd-reward">友谊 +1<br>+5 旅币</div>';
    bindPlaydateExpressions(el);
  }

  function playdateExprHTML(type, alt) {
    var t = SHARE_EXPR[type] ? type : 'bluejay';
    var list = SHARE_EXPR[t];
    return '<img class="pd-expr-bird" src="' + cardExprPath(t, list[0][0]) + '" alt="' + escapeHTML(alt || '小鸟') + '" loading="lazy" decoding="async" ' +
      'data-pd-expr="' + t + '" data-pd-expr-i="0" draggable="false">';
  }

  function cyclePlaydateExpr(trigger) {
    var img = trigger && trigger.querySelector('img[data-pd-expr]');
    if (!img) { return; }
    var type = img.getAttribute('data-pd-expr');
    var list = SHARE_EXPR[type] || SHARE_EXPR.bluejay;
    var next = (parseInt(img.getAttribute('data-pd-expr-i'), 10) + 1) % list.length;
    img.setAttribute('data-pd-expr-i', next);
    img.src = cardExprPath(type, list[next][0]);
    img.classList.remove('is-pop');
    void img.offsetWidth;
    img.classList.add('is-pop');
  }

  function bindPlaydateExpressions(root) {
    $$('.pd-expr-trigger', root).forEach(function (trigger) {
      var timer = null;
      var longPressed = false;
      var start = function () {
        longPressed = false;
        clearTimeout(timer);
        timer = setTimeout(function () {
          longPressed = true;
          cyclePlaydateExpr(trigger);
        }, 420);
      };
      var end = function () { clearTimeout(timer); };
      trigger.addEventListener('pointerdown', start);
      trigger.addEventListener('pointerup', end);
      trigger.addEventListener('pointercancel', end);
      trigger.addEventListener('pointerleave', end);
      trigger.addEventListener('click', function (e) {
        e.preventDefault();
        if (longPressed) { longPressed = false; return; }
        cyclePlaydateExpr(trigger);
      });
      trigger.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          cyclePlaydateExpr(trigger);
        }
      });
    });
  }

  function greetFriendBird(friendId) {
    if (!state.birdName) {
      toast('先选一只飞鸟，才能和好朋鸟打招呼');
      setScene('bird');
      return;
    }
    var key = todayISO() + '|' + friendId;
    if (store.profile.birdGreets[key]) {
      toast('今天已经和它打过招呼啦，明天再来');
      state.playdateFriend = friendId;
      renderFriendBirds();
      return;
    }
    store.profile.birdGreets[key] = Date.now();
    store.profile.coins += 5;
    bumpDaily('greet');
    saveStore();
    state.playdateFriend = friendId;
    renderFriendBirds();
    renderWallet();
    toast('已经和好朋鸟打过招呼 · +5 旅币');
  }

  function showArrival(region, fromRegion, km) {
    var el = $('#tb-arrival');
    if (!el || !region) { return; }
    var city = $('#tb-arrival-city');
    var meta = $('#tb-arrival-meta');
    if (city) { city.textContent = region.name; }
    if (meta) { meta.textContent = '从' + (fromRegion ? fromRegion.name : state.location) + '出发 · 约 ' + Math.round(km || 0) + ' km'; }
    el.hidden = false;
    var timer = state.arrivalTimer;
    if (timer) { clearTimeout(timer); }
    state.arrivalTimer = setTimeout(function () {
      el.hidden = true;
      state.arrivalTimer = null;
    }, 3800);
  }

  function openHunt() {
    if (!state.birdName) {
      toast('先选一只飞鸟，再派它出门');
      setScene('bird');
      return;
    }
    state.huntRoute = typeof state.huntRoute === 'number' ? state.huntRoute : 1;
    var huntFriend = realFriends()[0];
    state.huntFriend = state.huntFriend || (huntFriend ? huntFriend.id : '');
    state.huntWithFriend = !!state.huntFriend && state.huntWithFriend !== false;
    var modal = $('#hunt-modal');
    if (!modal) { return; }
    renderHuntSetup();
    modal.hidden = false;
  }

  function renderHuntSetup() {
    var r = REGION_MAP[state.regionId] || REGIONS[0];
    var f = friendById(state.huntFriend) || realFriends()[0] || null;
    state.huntFriend = f ? f.id : '';
    if (!f) { state.huntWithFriend = false; }
    var b = f ? friendBirdData(f) : null;
    var sub = $('#hunt-sub');
    if (sub) { sub.textContent = '小鸟会在' + r.name + '转一圈，带回旅币、城市碎片和一段可以真用的攻略。'; }
    var routes = HUNT_ROUTES.map(function (route, i) {
      return '<button class="hunt-route' + (i === state.huntRoute ? ' is-active' : '') + '" data-hunt-route="' + i + '" type="button">' +
        '<span class="hr-icon">' + route.icon + '</span><b>' + route.name + '</b><p>' + route.desc + '</p>' +
        '<small>+' + route.coins + ' 旅币 · ' + route.frags + ' 碎片</small></button>';
    }).join('');
    var friendRow = f
      ? '<div class="hunt-friend-row"><div class="hunt-friend-left">' + birdPortraitSVG(b.type) +
        '<span>和 <b>' + escapeHTML(f.name + '的' + b.name) + '</b> 一起 · 多带回 1 枚碎片</span></div>' +
        '<button class="hunt-toggle' + (state.huntWithFriend ? ' is-on' : '') + '" id="hunt-friend-toggle" type="button" aria-label="是否和好朋鸟一起打猎"></button></div>'
      : '<div class="hunt-friend-row"><div class="hunt-friend-left"><span>还没有好朋鸟。去旅行圈邀请一位，就能和 TA 一起出门。</span></div></div>';
    $('#hunt-content').innerHTML = '<div class="hunt-route-grid">' + routes + '</div>' + friendRow +
      '<div class="hunt-actions"><button class="btn btn-warm" id="hunt-start-btn" type="button">让它出发</button></div>';
    bindHuntContent();
  }

  function bindHuntContent() {
    var wrap = $('#hunt-content');
    if (!wrap) { return; }
    wrap.querySelectorAll('[data-hunt-route]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.huntRoute = parseInt(btn.dataset.huntRoute, 10) || 0;
        renderHuntSetup();
      });
    });
    var toggle = $('#hunt-friend-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        state.huntWithFriend = !state.huntWithFriend;
        toggle.classList.toggle('is-on', state.huntWithFriend);
      });
    }
    var start = $('#hunt-start-btn');
    if (start) { start.addEventListener('click', startHunt); }
  }

  function startHunt() {
    if (!state.birdName) { return; }
    var r = REGION_MAP[state.regionId] || REGIONS[0];
    $('#hunt-content').innerHTML = '<div class="hunt-loading"><div class="hl-bird">🪶</div><b>' + escapeHTML(state.birdName) + '钻进风里了…</b>' +
      '<p>正在' + escapeHTML(r.name) + '的街巷里寻找亮晶晶的小东西。</p></div>';
    setTimeout(finishHunt, 1700);
  }

  function finishHunt() {
    var r = REGION_MAP[state.regionId] || REGIONS[0];
    var route = HUNT_ROUTES[state.huntRoute] || HUNT_ROUTES[1];
    var f = friendById(state.huntFriend);
    var withFriend = !!state.huntWithFriend && !!f;
    var coins = route.coins + (withFriend ? 8 : 0);
    var frags = route.frags + (withFriend ? 1 : 0);
    store.profile.coins += coins;
    store.profile.huntCount = (store.profile.huntCount || 0) + 1;
    store.profile.fragments[r.id] = (store.profile.fragments[r.id] || 0) + frags;
    var lm = (r.landmarks || [])[0];
    var kw = (r.keywords || []).slice(0, 2).map(function (k) { return k.word; }).join(' / ');
    var title = r.name + ' · ' + route.guideTitle;
    var text = '本地线索：' + kw + '。' + (lm ? '顺路去看看' + lm.name + '，' + lm.desc : '先沿老城慢慢走，别急着赶路。');
    store.profile.guides.unshift({ title: title, text: text, cityId: r.id, date: todayISO() });
    store.profile.guides = store.profile.guides.slice(0, 20);
    bumpDaily('hunt');
    saveStore();
    renderWallet();
    if (state.scene === 'home') { renderNestGame(); }
    $('#hunt-content').innerHTML = '<div class="hunt-result-title">' + escapeHTML(state.birdName) + '回来了，身上有风。</div>' +
      '<p class="hunt-result-sub">' + (withFriend && f ? '和' + escapeHTML(f.name) + '的' + escapeHTML(friendBirdData(f).name) + '一起，飞得比平时更远一点。' : '它自己去的，回来时嘴里叼着一小片风。') + '</p>' +
      '<div class="hunt-loot"><div class="hunt-loot-item"><span>🪙</span><b>+' + coins + ' 旅币</b><small>已放进钱包</small></div>' +
      '<div class="hunt-loot-item"><span>🧩</span><b>+' + frags + ' 碎片</b><small>' + escapeHTML(r.name) + ' · 共 ' + store.profile.fragments[r.id] + ' 枚</small></div>' +
      '<div class="hunt-loot-item"><span>📜</span><b>1 页攻略</b><small>收进鸟巢</small></div></div>' +
      '<div class="hunt-guide-card"><b>攻略残页 · ' + escapeHTML(title) + '</b><p>' + escapeHTML(text) + '</p></div>' +
      '<div class="hunt-actions"><button class="btn btn-primary" data-close="hunt-modal" type="button">收好，回鸟巢</button></div>';
    toast('打猎回来啦 · +' + coins + ' 旅币 · +' + frags + ' 碎片');
  }

  function hasBadge(kind, id) { return store.badges[kind].indexOf(id) >= 0; }

  function awardBadge(kind, id) {
    if (!REGION_MAP[id] || hasBadge(kind, id)) { return false; }
    store.badges[kind].push(id);
    saveStore();
    return true;
  }

  function anyBadge(id) {
    return hasBadge('explore', id) || hasBadge('visit', id) || hasBadge('gift', id);
  }

  function badgeArt(id) {
    return ((window.TB_ASSETS || {}).badges || {})[id] || '';
  }

  function badgeTotal() {
    return store.badges.explore.length + store.badges.visit.length + store.badges.gift.length;
  }

  function inWishlist(id) { return store.trips.wishlist.indexOf(id) >= 0; }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function todayDot() { return todayISO().replace(/-/g, '.'); }

  function displayDate(v) { return String(v || '').replace(/-/g, '.'); }

  function friendOfCity(id) {
    for (var i = 0; i < SOCIAL.friends.length; i++) {
      if (SOCIAL.friends[i].cityId === id) { return SOCIAL.friends[i]; }
    }
    return null;
  }

  function postsOfCity(id) {
    return SOCIAL.posts.filter(function (p) { return p.cityId === id; });
  }

  function friendPlansOfCity(id) {
    return SOCIAL.plans.filter(function (p) { return p.cityId === id; });
  }

  function myPlansOfCity(id) {
    return store.trips.plans.filter(function (p) { return p.cityId === id; });
  }

  function myCheckinsOfCity(id) {
    return store.trips.checkins.filter(function (c) { return c.cityId === id; });
  }

  function dateValue(v) { return String(v || '').replace(/[^0-9]/g, ''); }

  function realCheckins() {
    return store.trips.checkins.slice().sort(function (a, b) {
      return dateValue(a.date) - dateValue(b.date) || String(a.id).localeCompare(String(b.id));
    });
  }

  function visitedCityIds() {
    var seen = {};
    var out = [];
    realCheckins().forEach(function (c) {
      if (REGION_MAP[c.cityId] && !seen[c.cityId]) { seen[c.cityId] = 1; out.push(c.cityId); }
    });
    return out;
  }

  function growthStage() {
    var n = visitedCityIds().length;
    var key = n >= 10 ? 'mature' : (n >= 3 ? 'growing' : 'chick');
    var label = n >= 10 ? '成熟鸟' : (n >= 3 ? '成长鸟' : '幼鸟');
    var next = n >= 10 ? 0 : (n >= 3 ? 10 : 3);
    return {
      key: key, label: label, count: n, next: next,
      progress: next ? Math.min(1, n / next) : 1,
      remain: next ? Math.max(0, next - n) : 0
    };
  }

  function decorUnlocked(d) {
    return visitedCityIds().indexOf(d.cityId) >= 0;
  }

  function selectedDecor() {
    for (var i = 0; i < DECOR.length; i++) {
      if (DECOR[i].id === store.profile.decor) { return decorUnlocked(DECOR[i]) ? DECOR[i] : null; }
    }
    return null;
  }

  function cultureKey(cityId, name) { return cityId + ':' + name; }

  function cultureSaved(cityId, name) {
    return store.trips.cultureSaved.indexOf(cultureKey(cityId, name)) >= 0;
  }

  function buddyStatus(planId) { return store.social.buddy[planId] || ''; }

  function buddyLabel(status) {
    return status === 'confirmed' ? '已确认同行' : (status === 'pending' ? '已申请 · 待确认' : '想同行');
  }

  function confirmedBuddyCount() {
    var n = 0;
    Object.keys(store.social.buddy).forEach(function (pid) {
      if (store.social.buddy[pid] === 'confirmed') { n++; }
    });
    return n;
  }

  function personFollowed(cityId) { return store.social.follows.indexOf(cityId) >= 0; }

  function hasFriendContent(id) {
    return !!friendOfCity(id) || postsOfCity(id).length > 0;
  }

  function allPosts() {
    var mine = remoteActive() ? [] : store.trips.posts.map(function (p) {
      return {
        id: p.id, userId: 'me', cityId: p.cityId, date: p.date, place: p.place,
        caption: p.caption, tags: p.tags || [], likes: p.likes || 0, type: p.type || 'travel',
        days: p.days, companions: p.companions, comments: [], variant: p.variant || 0, isMine: true,
        imageUrl: p.imageUrl || ''
      };
    });
    return mine.concat(remotePosts, SOCIAL.posts);
  }

  function postUser(post) {
    if (post.authorName) {
      var tone = (TYPES[post.authorBirdType] || {}).colors;
      return {
        id: post.userId,
        name: post.authorName,
        initial: post.authorInitial || String(post.authorName).slice(0, 1),
        color: (tone && tone.body) || '#7b93a8',
        bio: 'Travel Bird'
      };
    }
    if (post.userId === 'me') {
      return { id: 'me', name: '我', initial: '我', color: '#e2603f', bio: 'Travel Bird' };
    }
    return SOCIAL.friendMap[post.userId] || { id: post.userId, name: '旅人', initial: '旅', color: '#7b93a8' };
  }

  function mergedComments(post) {
    var extra = store.social.comments[post.id] || [];
    return (post.comments || []).concat(extra);
  }

  function findPost(postId) {
    return allPosts().filter(function (p) { return String(p.id) === String(postId); })[0] || null;
  }

  function isRemotePost(post) {
    return !!(post && post.remote);
  }

  function postLiked(post) {
    return isRemotePost(post) ? !!post.likedByMe : !!store.social.likes[post.id];
  }

  function postLikeCount(post) {
    if (!post) { return 0; }
    return isRemotePost(post) ? (post.likeCount || 0)
      : (post.likes || 0) + (store.social.likes[post.id] ? 1 : 0);
  }

  function postCommentCount(post) {
    if (!post) { return 0; }
    if (isRemotePost(post)) { return post.commentCount || 0; }
    return mergedComments(post).length;
  }

  /* ---------------- 场景控制 ---------------- */
  var stageViewer = null;
  var autoPickerTimer = null;

  var SCENE_TABS = {
    china: 'china', explore: 'china', nest: 'china',
    travel: 'travel', trips: 'trips', cabinet: 'cabinet',
    home: 'home', bird: 'home', hero: ''
  };

  function setScene(name) {
    state.scene = name;
    ['hero', 'china', 'travel', 'trips', 'home', 'cabinet', 'explore', 'nest', 'bird'].forEach(function (k) {
      var el = $('#scene-' + k);
      if (el) { el.classList.toggle('is-active', k === name); }
    });
    document.body.dataset.scene = name;

    var activeTab = SCENE_TABS[name] || '';
    $$('.nav-link').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.tab === activeTab);
    });

    if (name !== 'home' && homeViewer) { homeViewer.stop(); }
    if (name !== 'explore' && name !== 'nest') {
      if (window.Explore) { Explore.stopAll(); }
    }
    if (name !== 'trips') { stopReplay(); }
    closeCityDrawer();
    if (hubGlobe && name !== 'china') { hubGlobe.setActive(false); }
    if (heroGlobe && name !== 'hero') { heroGlobe.setActive(false); }
    if (tripGlobe && name !== 'trips') { tripGlobe.setActive(false); }

    if (name === 'hero') {
      var hero = $('#scene-hero');
      if (hero) { hero.classList.remove('is-leaving'); }
      if (heroGlobe) {
        heroGlobe.resize();
        heroGlobe.setActive(true);
      } else {
        GlobeView.resetView();
        GlobeView.start();
      }
      if (stageViewer) { stageViewer.stop(); }
    } else if (name === 'china') {
      GlobeView.stop();
      if (stageViewer) { stageViewer.stop(); }
      renderHub();
    } else if (name === 'bird') {
      GlobeView.stop();
      // 选鸟页由 2D 表情图承担主视觉，3D 画布不参与渲染，避免贴图上传阻塞点击反馈
      if (stageViewer) { stageViewer.stop(); }
      $('#picker-location').textContent = state.location;
      prefetchPickerAnims();
      clearTimeout(autoPickerTimer);
      autoPickerTimer = setTimeout(function () {
        if (state.scene === 'bird') { revealPickerEntry(); }
      }, 700);
    } else if (name === 'explore') {
      GlobeView.stop();
      if (stageViewer) { stageViewer.stop(); }
      if (window.Explore) { Explore.enterRegion(state.regionId); }
      if (awardBadge('explore', state.regionId)) {
        toast('获得「' + (REGION_MAP[state.regionId] || {}).name + '」探索勋章');
      }
    } else if (name === 'nest') {
      GlobeView.stop();
      if (stageViewer) { stageViewer.stop(); }
      if (window.Explore) { Explore.enterNest(state.regionId); }
    } else {
      GlobeView.stop();
      if (stageViewer) { stageViewer.stop(); }
      if (name === 'travel') { renderTravel(); }
      else if (name === 'trips') { renderTrips(); }
      else if (name === 'cabinet') { renderCabinet(); }
      else if (name === 'home') { renderHome(); }
    }

    if (name === 'china' && hubGlobe) {
      setTimeout(function () {
        if (state.scene !== 'china' || !hubGlobe) { return; }
        hubGlobe.resize();
        hubGlobe.setActive(true);
      }, 40);
    }
    if (name === 'trips' && tripGlobe) {
      setTimeout(function () {
        if (state.scene !== 'trips' || !tripGlobe) { return; }
        tripGlobe.resize();
        tripGlobe.setActive(true);
      }, 40);
    }
  }

  function beginChinaScene() { setScene('china'); }
  window.TB_APP = {
    setScene: setScene,
    goChina: beginChinaScene,
    getHeroGlobe: function () { return heroGlobe; }
  };

  /* ---------------- 飞鸟选择（内联） ---------------- */
  var pickerNameInput = null;

  function buildBirdOptions() {
    var wrap = $('#bird-options');
    if (!wrap) { return; }
    wrap.innerHTML = '';
    window.BirdFactory.ORDER.forEach(function (key) {
      var t = TYPES[key];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bird-option' + (key === state.birdType ? ' is-active' : '');
      btn.dataset.type = key;
      // 平时显示静态首帧，点击/选中时播放一次表情动画
      var frames = SHARE_EXPR[key] || SHARE_EXPR.bluejay;
      var preloadAnim = function () {
        if (btn._animPrefetched) { return; }
        btn._animPrefetched = true;
        var pre = new Image();
        pre.src = cardExprPath(key, CARD_ANIM[key] || frames[0][0]);
      };
      // 悬停/聚焦时再取该鸟的表情动画，首屏不为四张卡片同时解码
      btn.addEventListener('pointerenter', preloadAnim);
      btn.addEventListener('focus', preloadAnim);
      btn.innerHTML =
        '<span class="option-swatch">' +
        '<img class="bird-portrait-img bird-option-anim" src="' + cardStillPath(key, frames[0][0]) + '" alt="' + escapeHTML(t.name) + '" loading="lazy" decoding="async" draggable="false" data-option-frame="0">' +
        '</span>' +
        '<span class="option-text">' +
        '<span class="option-name">' + t.name + '</span>' +
        '<span class="option-desc">' + t.desc + '</span>' +
        '</span>';
      btn.addEventListener('click', function () {
        state.birdType = key;
        $$('.bird-option', wrap).forEach(function (b) {
          b.classList.toggle('is-active', b.dataset.type === key);
        });
        var animKey = nextOptionExpr(btn, key, frames);
        if (window.TB_EXPR) {
          window.TB_EXPR.prefetch(key);
          window.TB_EXPR.show(animKey);
        }
        revealPickerEntry(true);
        playBirdOptionExpression(btn, key, frames, animKey);
      });
      wrap.appendChild(btn);
    });
  }

  // 进入选鸟页后再预取四只鸟的主表情动画，避免首屏同时拉取全部动画
  var pickerAnimsPrefetched = false;
  function prefetchPickerAnims() {
    if (pickerAnimsPrefetched) { return; }
    pickerAnimsPrefetched = true;
    window.BirdFactory.ORDER.forEach(function (key) {
      var frames = SHARE_EXPR[key] || SHARE_EXPR.bluejay;
      var im = new Image();
      im.src = cardExprPath(key, CARD_ANIM[key] || frames[0][0]);
    });
  }

  // 每次点击依次轮换到下一个表情，五套表情都能循环看到
  function nextOptionExpr(btn, key, frames) {
    var first = 0;
    for (var i = 0; i < frames.length; i++) {
      if (frames[i][0] === CARD_ANIM[key]) { first = i; break; }
    }
    if (btn._exprIdx == null) { btn._exprIdx = first; }
    else { btn._exprIdx = (btn._exprIdx + 1) % frames.length; }
    return frames[btn._exprIdx][0];
  }

  function playBirdOptionExpression(btn, key, frames, animKey) {
    var img = btn.querySelector('.bird-option-anim');
    if (!img) { return; }
    clearTimeout(btn._exprTimer);
    animKey = animKey || CARD_ANIM[key] || frames[0][0];
    var still = cardStillPath(key, frames[0][0]);
    var anim = cardExprPath(key, animKey);
    img.classList.remove('is-swapping');
    void img.offsetWidth;
    img.classList.add('is-swapping');
    // 先清空再设置同一地址，保证反复点击时动画从头播放
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    requestAnimationFrame(function () { img.src = anim; });
    img.setAttribute('data-option-frame', 'anim');
    btn._exprTimer = setTimeout(function () {
      img.src = still;
      img.setAttribute('data-option-frame', '0');
      img.classList.remove('is-swapping');
    }, CARD_EXPR_MS[animKey] || CARD_ANIM_MS[key] || 2200);
  }

  function revealPickerEntry(instant) {
    var panel = $('#picker-start');
    if (!panel) { return; }
    if (instant) { panel.classList.add('is-instant'); }
    panel.classList.add('is-show');
  }

  function updateHubDock() {
    var t = TYPES[state.birdType] || TYPES.magpie;
    var orb = $('#hub-bird-orb');
    if (orb) { orb.style.background = t.swatch; }
    var nm = $('#hub-bird-name');
    if (nm) { nm.textContent = state.birdName ? state.birdName + ' · ' + t.name : '还没有飞鸟'; }
    var dep = $('#hub-depart');
    if (dep) { dep.textContent = (REGION_MAP[state.regionId] || {}).name || state.location; }
  }

  function confirmBird() {
    if (!requireLogin('选择飞鸟')) { return; }
    var t = TYPES[state.birdType] || TYPES.magpie;
    var defaults = { macaw: '阿彩', magpie: '小喜', bluejay: '小蓝', cuckoo: '小杜' };
    var name = (pickerNameInput.value || '').trim() || defaults[state.birdType] || t.name;
    state.birdName = name;
    store.profile.birdType = state.birdType;
    store.profile.birdName = name;
    saveStore();
    if (window.TB_SYNC) { window.TB_SYNC.pushBird(state.birdType, name); }
    if (hubGlobe) { hubGlobe.setBird(state.birdType, state.birdName); }
    if (tripGlobe) { tripGlobe.setBird(state.birdType, state.birdName); }
    if (stageViewer) { stageViewer.setBird(state.birdType, false); }
    if (homeViewer) { homeViewer.setBird(state.birdType, false); }
    updateHubDock();

    if (state.pendingRegion && REGION_MAP[state.pendingRegion]) {
      state.regionId = state.pendingRegion;
      state.pendingRegion = '';
      setScene('explore');
      toast('「' + name + '」带你来到 ' + (REGION_MAP[state.regionId].name) + ' 的地面');
      return;
    }

    setScene('china');
    setTimeout(function () {
      pulseBird();
    }, 260);
  }

  /* ---------------- 探索 Hub ---------------- */
  function flowerMini(r) {
    var f = r.flower || { color: r.theme.accent, center: '#f2c14e', petals: 5, shape: 'round' };
    var petals = f.petals || 5;
    var parts = '';
    for (var i = 0; i < petals; i++) {
      var a = i * 360 / petals;
      parts += f.shape === 'point'
        ? '<path d="M0 0 C42 -60 116 -58 128 0 C116 58 42 60 0 0 Z" fill="' + f.color + '" transform="rotate(' + a + ')"/>'
        : '<ellipse cx="74" cy="0" rx="68" ry="39" fill="' + f.color + '" transform="rotate(' + a + ')"/>';
    }
    return '<svg viewBox="-140 -140 280 280" aria-hidden="true">' +
      '<circle r="122" fill="' + r.theme.accent + '" opacity="0.09"/>' + parts +
      '<circle r="30" fill="' + (f.center || '#f2c14e') + '"/></svg>';
  }

  /* ---------------- 三维地球（Globe.gl） ---------------- */
  function globeCities() {
    return REGIONS.map(function (r) {
      return {
        id: r.id, name: r.name, en: r.en, short: r.short,
        lat: r.marker.lat, lng: r.marker.lon, accent: r.theme.accent
      };
    });
  }

  function addWishByGlobe(id) {
    if (!id || !REGION_MAP[id]) { return; }
    if (store.trips.wishlist.indexOf(id) < 0) {
      store.trips.wishlist.push(id);
      bumpDaily('wish');
      saveStore();
      toast('已收藏「' + REGION_MAP[id].name + '」到想去清单');
    } else {
      toast('「' + REGION_MAP[id].name + '」已在想去清单');
    }
  }

  function ensureHeroGlobe() {
    if (heroGlobe || !window.GlobeStage) { return; }
    var host = $('#globe-mount');
    if (!host) { return; }
    heroGlobe = window.GlobeStage.create(host, {
      mode: 'hero',
      cities: [],
      showBird: false,
      homeCity: state.regionId,
      onEnter: function () { beginChinaScene(); }
    });
    if (heroGlobe) { document.body.classList.add('has-hero-globe'); }
  }

  function ensureHubGlobe() {
    if (hubGlobe || !window.GlobeStage) { return; }
    var host = $('#hub-globe');
    if (!host) { return; }
    hubGlobe = window.GlobeStage.create(host, {
      mode: 'hub',
      cities: globeCities(),
      homeCity: state.regionId,
      getBird: function () { return { type: state.birdType, name: state.birdName, home: state.regionId }; },
      onCity: function (id) { openCityDrawer(id); },
      onNeedBird: function () { toast('先选一只飞鸟，再按住它起飞'); setScene('bird'); },
      onFlightStart: function () { closeCityDrawer(); },
      onFlightEnd: function (res) {
        if (!res || !res.cityId) { return; }
        var fromRegion = REGION_MAP[state.regionId];
        var targetRegion = REGION_MAP[res.cityId];
        state.regionId = res.cityId;
        if (hubGlobe) { hubGlobe.setHome(res.cityId); }
        updateHubDock();
        updateFlightHint();
        if (targetRegion) { showArrival(targetRegion, fromRegion, res.km || 0); }
        bumpDaily('flight');
        if (!res.stopped) {
          setTimeout(function () {
            if (state.scene === 'china') { openCityDrawer(res.cityId); }
          }, 320);
        }
      },
      onSaveCity: addWishByGlobe,
      onFlightCancel: function () { toast('按住小飞鸟，盘旋越久飞得越远'); }
    });
    if (hubGlobe) {
      document.body.classList.add('has-globe');
      hubGlobe.setBird(state.birdType, state.birdName);
    }
  }

  function ensureTripGlobe() {
    if (tripGlobe || !window.GlobeStage) { return; }
    var host = $('#trip-globe');
    if (!host) { return; }
    tripGlobe = window.GlobeStage.create(host, {
      mode: 'trips',
      cities: globeCities(),
      homeCity: state.regionId,
      getBird: function () { return { type: state.birdType, name: state.birdName, home: state.regionId }; },
      onCity: function (id) { openCityDrawer(id); }
    });
    if (tripGlobe) {
      document.body.classList.add('has-trip-globe');
      tripGlobe.setBird(state.birdType, state.birdName);
    }
  }

  function renderHub() {
    ensureHubGlobe();
    if (hubGlobe) {
      hubGlobe.setBird(state.birdType, state.birdName);
      hubGlobe.setHome(state.regionId);
    }
    updateHubDock();
    renderHubFeed();
    renderHubCelebs();
    buildCityAlbum();
    applyHubFilter();
    resetMapView();
    placeBirdAt(state.regionId);
    updateFlightHint();
    var disc = $('#hub-disclaimer');
    if (disc) { disc.textContent = SOCIAL.note; }
  }

  function renderHubFeed() {
    var box = $('#hub-feed');
    if (!box) { return; }
    var posts = allPosts().slice(0, 3);
    box.innerHTML = posts.map(function (p) {
      var r = REGION_MAP[p.cityId];
      var u = postUser(p);
      if (!r) { return ''; }
      return '<button class="hub-feed-item" type="button" data-city="' + p.cityId + '">' +
        '<span class="hub-feed-media">' + SOCIAL.postcardSVG(r, { variant: 0 }) + '</span>' +
        '<span class="hub-feed-copy">' +
        '<span class="hub-feed-user" data-friend="' + p.userId + '"><i class="avatar avatar-sm" style="background:' + u.color + '">' + u.initial + '</i>' +
        '<b>' + escapeHTML(u.name) + '</b><small>' + r.name + ' · ' + displayDate(p.date) + '</small></span>' +
        '<span class="hub-feed-text">' + escapeHTML(p.caption) + '</span>' +
        '</span>' +
        '<span class="hub-feed-arrow">→</span>' +
        '</button>';
    }).join('');
  }

  function renderHubCelebs() {
    var box = $('#hub-celeb-list');
    if (!box) { return; }
    var ids = Object.keys(SOCIAL.celebrities).slice(0, 4);
    box.innerHTML = ids.map(function (id) {
      var c = SOCIAL.celebrities[id];
      var r = REGION_MAP[id];
      if (!c || !r) { return ''; }
      return '<button class="celeb-item" type="button" data-city="' + id + '">' +
        '<span class="celeb-badge" style="color:' + r.theme.accent + '">' + escapeHTML(c.name.slice(0, 1)) + '</span>' +
        '<span class="celeb-copy"><b>' + escapeHTML(c.name) + '<small>' + escapeHTML(c.title) + '</small></b>' +
        '<span>' + escapeHTML(c.quote) + '</span>' +
        '<em>' + escapeHTML(c.place) + '</em></span>' +
        '</button>';
    }).join('');
  }

  function buildCityAlbum() {
    var track = $('#city-album-track');
    if (!track) { return; }
    track.innerHTML = '';
    REGIONS.forEach(function (r) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'city-chip' + (anyBadge(r.id) ? ' is-badged' : '');
      btn.dataset.region = r.id;
      btn.title = r.name + ' · ' + r.tagline;
      btn.innerHTML =
        '<span class="city-chip-flower"><span class="city-stamp-char">' + (r.short || '城') + '</span></span>' +
        '<span class="city-chip-text"><strong>' + r.name + '</strong><small>' +
        escapeHTML(r.tagline) + '</small></span>' +
        '<span class="city-chip-go">→</span>';
      btn.addEventListener('click', function () { openCityDrawer(r.id); });
      track.appendChild(btn);
    });
  }

  function applyHubFilter() {
    var q = (state.hubSearch || '').trim().toLowerCase();
    var f = state.hubFilter || 'all';
    var shown = 0;
    var matches = {};

    REGIONS.forEach(function (r) {
      var c = SOCIAL.celebrities[r.id];
      var hay = [r.name, r.en, r.tagline, r.flower ? r.flower.name : '',
        c ? c.name + ' ' + c.place + ' ' + c.quote : '',
        (r.keywords || []).map(function (k) { return k.word; }).join(' ')].join(' ').toLowerCase();
      var match = !q || hay.indexOf(q) >= 0;
      if (match && f === 'friend') { match = hasFriendContent(r.id); }
      if (match && f === 'celebrity') { match = !!c; }
      if (match && f === 'badge') { match = anyBadge(r.id); }
      if (match) { shown++; }
      matches[r.id] = match;

      var marker = document.querySelector('.region-marker[data-region="' + r.id + '"]');
      if (marker) {
        marker.classList.toggle('is-dim', !match);
        marker.classList.toggle('is-match', match && (!!q || f !== 'all'));
        marker.classList.toggle('is-key', hasFriendContent(r.id) || !!c);
      }
      var chip = document.querySelector('.city-chip[data-region="' + r.id + '"]');
      if (chip) { chip.classList.toggle('is-dim', !match); }
    });

    var cap = $('#hub-map-caption');
    if (cap) {
      cap.textContent = (q || f !== 'all') ? ('筛出 ' + shown + ' 座城市') : ('全部 ' + REGIONS.length + ' 座城市');
    }
    if (hubGlobe) {
      hubGlobe.setFilter(function (id) { return !!matches[id]; });
    }
  }

  /* ---------------- 城市详情抽屉 ---------------- */
  function badgeChip(kind, id) {
    var earned = hasBadge(kind, id);
    var art = earned ? badgeArt(id) : '';
    return '<span class="badge-chip ' + (earned ? 'is-earned' : 'is-locked') + '">' +
      '<i>' + (art ? '<img src="' + art + '" alt="" loading="lazy">' : BADGE_META[kind].short) + '</i>' +
      BADGE_META[kind].label + '</span>';
  }

  function openCityDrawer(id) {
    var r = REGION_MAP[id];
    if (!r) { return; }
    if (state.scene !== 'china') {
      setScene('china');
    }
    state.drawerRegionId = id;
    state.regionId = id;
    clearFlightTrail();
    resetMapView();
    placeBirdAt(id);
    updateHubDock();
    updateFlightHint();

    var drawer = $('#city-drawer');
    var box = $('#city-drawer-inner');
    if (!drawer || !box) { return; }
    box.innerHTML = cityDrawerHTML(r);
    drawer.hidden = false;
    drawer.classList.add('is-open');
    document.body.classList.add('is-drawer-open');
    if (hubGlobe) {
      setTimeout(function () { if (hubGlobe) { hubGlobe.focusCity(id, 900); } }, 30);
    }
    updateHubDock();
    applyHubFilter();
  }

  function cityDrawerHTML(r) {
    var posts = postsOfCity(r.id);
    var plans = friendPlansOfCity(r.id).concat(myPlansOfCity(r.id));
    var celeb = SOCIAL.celebrities[r.id];
    var f = friendOfCity(r.id);
    var landed = myCheckinsOfCity(r.id);
    var wish = inWishlist(r.id);

    var postHTML = posts.length ? posts.slice(0, 2).map(function (p) {
      var u = postUser(p);
      return '<div class="drawer-post">' +
        '<div class="drawer-post-media">' + SOCIAL.postcardSVG(r, { variant: 1 }) + '</div>' +
        '<div class="drawer-post-body">' +
        '<div class="drawer-post-user" data-friend="' + p.userId + '"><i class="avatar avatar-sm" style="background:' + u.color + '">' + u.initial + '</i>' +
        '<b>' + escapeHTML(u.name) + '</b><small>' + escapeHTML(p.place) + ' · ' + displayDate(p.date) + '</small></div>' +
        '<p>' + escapeHTML(p.caption) + '</p>' +
        '<div class="drawer-post-tags">' + (p.tags || []).map(function (t) { return '<span>' + escapeHTML(t) + '</span>'; }).join('') + '</div>' +
        '</div></div>';
    }).join('') : '<div class="drawer-empty">' +
      '<p>还没有朋友在这里留下照片。' + (r.friend ? '先读读 ' + escapeHTML(r.friend.name) + ' 的祝福吧。' : '') + '</p>' +
      (r.friend ? '<p class="drawer-blessing">' + escapeHTML((r.friend.blessing || '').replace(/\{bird\}/g, state.birdName || '小旅')) + '</p>' : '') +
      '</div>';

    var planHTML = plans.length ? plans.map(function (p) {
      var u = p.userId === 'me' ? { name: '我', color: '#e2603f', initial: '我' } : (SOCIAL.friendMap[p.userId] || { name: '旅人', color: '#7b93a8', initial: '旅' });
      var status = buddyStatus(p.id);
      var joinBtn = p.userId === 'me' ? '' :
        '<button class="plan-join ' + (status ? 'is-on is-' + status : '') + '" data-join-plan="' + p.id + '" type="button">' +
        buddyLabel(status) + '</button>';
      return '<div class="drawer-plan">' +
        '<i class="avatar avatar-sm" data-friend="' + p.userId + '" style="background:' + u.color + '">' + u.initial + '</i>' +
        '<div><b>' + escapeHTML(u.name) + ' 计划 ' + displayDate(p.date) + ' 出发</b>' +
        '<small>' + p.days + ' 天 · ' + escapeHTML(p.note || '') + (p.acceptCompanions === false ? ' · 想一个人走' : ' · 欢迎同行') + '</small></div>' +
        joinBtn +
        '</div>';
    }).join('') : '<div class="drawer-empty"><p>还没有人公布计划。你可以成为第一个。</p></div>';

    var landmarkHTML = (r.landmarks || []).slice(0, 3).map(function (l, i) {
      var key = r.id + ':' + l.name;
      var saved = store.trips.cultureSaved.indexOf(key) >= 0;
      var src = CULTURE_SOURCES[key] || CULTURE_SOURCE_DEFAULT;
      return '<article class="v12-culture-card">' +
        '<div class="v12-culture-top"><b>' + escapeHTML(l.name) + '</b><em>' + escapeHTML(l.era) + '</em></div>' +
        '<p>' + escapeHTML(l.desc) + '</p>' +
        '<small class="v12-source">来源 · ' + escapeHTML(src) + '</small>' +
        '<div class="v12-culture-actions">' +
        '<button class="v12-mini-btn ' + (saved ? 'is-on' : '') + '" data-save-culture="' + r.id + ':' + i + '" type="button">' + (saved ? '✓ 已收藏' : '收藏地点') + '</button>' +
        '<button class="v12-mini-btn" data-plan-city="' + r.id + '" type="button">加入计划</button>' +
        '</div></article>';
    }).join('');

    var person = SOCIAL.celebrities[r.id];
    var route = person && person.route && person.route.length ? person.route.filter(function (id) { return REGION_MAP[id]; }) : [r.id];
    var routeHTML = route.map(function (id) {
      return '<button class="v12-route-chip" data-city="' + id + '" type="button">' + REGION_MAP[id].name + '</button>';
    }).join('<span class="v12-route-arrow">→</span>');
    var followed = personFollowed(r.id);
    var personHTML = person ? '<div class="v12-person" style="--person:' + r.theme.accent + '">' +
      '<div class="v12-person-head"><i class="avatar" style="background:' + r.theme.accent + '">' + escapeHTML(person.name.slice(0, 1)) + '</i>' +
      '<div><b>' + escapeHTML(person.name) + ' · ' + escapeHTML(person.title) + '</b><small>' + escapeHTML(person.place) + '</small></div>' +
      '<button class="v12-mini-btn ' + (followed ? 'is-on' : '') + '" data-follow-person="' + r.id + '" type="button">' + (followed ? '已关注' : '关注人物') + '</button></div>' +
      '<p class="v12-person-quote">' + escapeHTML(person.quote) + '</p>' +
      '<small class="v12-source">来源 · ' + escapeHTML(person.source || CULTURE_SOURCE_DEFAULT) + '</small>' +
      '<div class="v12-route"><span class="v12-route-label">主题路线</span>' + routeHTML + '</div>' +
      '<div class="v12-person-actions"><button class="v12-mini-btn" data-route-save="' + r.id + '" type="button">收藏整条路线</button>' +
      '<button class="v12-mini-btn" data-plan-city="' + r.id + '" type="button">加入计划</button></div>' +
      '</div>' : '';

    var kwHTML = (r.keywords || []).slice(0, 4).map(function (k) {
      return '<span class="kw-pill" style="--kw:' + r.theme.accent + '">' + escapeHTML(k.word) + '</span>';
    }).join('');

    // 优先使用真实城市 PNG 美术资产
    var cityImg = (window.TB_ASSETS && window.TB_ASSETS.cities && window.TB_ASSETS.cities[r.id]) || null;
    var heroMedia = cityImg
      ? '<img src="' + cityImg + '" class="drawer-hero-img" alt="' + escapeHTML(r.name) + '">'
      : SOCIAL.postcardSVG(r, { variant: 0 });

    return '<button class="drawer-close" id="drawer-close" type="button" aria-label="关闭">×</button>' +
      '<div class="drawer-hero">' +
      '<div class="drawer-hero-media">' + heroMedia + '</div>' +
      '<div class="drawer-hero-copy">' +
      '<span class="drawer-eyebrow" style="color:' + r.theme.accent + '">' + r.en + ' · CITY NOTES</span>' +
      '<h2>' + r.name + '</h2>' +
      '<p>' + escapeHTML(r.tagline) + '</p>' +
      '<div class="drawer-badges">' + badgeChip('explore', r.id) + badgeChip('visit', r.id) + badgeChip('gift', r.id) + '</div>' +
      '</div></div>' +
      '<div class="drawer-body">' +
      '<section class="drawer-section"><h3>城市印象</h3><p>' + escapeHTML(r.intro) + '</p>' +
      '<div class="kw-row">' + kwHTML + '</div>' +
      '<div class="drawer-meta"><span>城市地标 · <b>' + escapeHTML((r.landmarks && r.landmarks[0] ? r.landmarks[0].name : r.tagline)) + '</b></span>' +
      '<span>地方味道 · <b>' + escapeHTML((r.foods || []).join(' / ')) + '</b></span></div>' +
      (landed.length ? '<p class="drawer-landed">你已在这里打卡 ' + landed.length + ' 次。</p>' : '') +
      '</section>' +
      '<section class="drawer-section"><h3>好友照片与心得</h3>' + postHTML +
      (f ? '<button class="text-link" type="button" data-act="travel">去旅行圈看更多 →</button>' : '') +
      '</section>' +
      '<section class="drawer-section"><h3>好友未来计划</h3>' + planHTML + '</section>' +
      '<section class="drawer-section v12-culture"><div class="v12-sec-head"><h3>值得出发</h3>' +
      '<span class="v12-sec-badge">演示 · 来源已标注</span></div>' +
      '<p class="v12-sec-sub">历史古迹与人物足迹，收藏后可加入你的旅行计划；未核实内容不作事实发布。</p>' +
      '<h4 class="v12-sub-title">历史古迹 · 文化线索</h4>' +
      (landmarkHTML ? '<div class="v12-culture-grid">' + landmarkHTML + '</div>' : '<div class="drawer-empty"><p>这座城市的古迹卡片还在整理中。</p></div>') +
      '<h4 class="v12-sub-title">人物足迹 · 主题路线</h4>' + personHTML +
      '</section></div>' +
      '<div class="drawer-actions">' +
      '<button class="btn btn-ghost ' + (wish ? 'is-on' : '') + '" data-act="wish" type="button">' + (wish ? '♥ 已收藏' : '♡ 想去') + '</button>' +
      '<button class="btn btn-ghost" data-act="plan" type="button">＋ 创建计划</button>' +
      '<button class="btn btn-ghost" data-act="post" type="button">发布记录</button>' +
      '<button class="btn btn-ghost" data-act="checkin" type="button">＋ 记录旅行</button>' +
      '<button class="btn btn-ghost" data-act="share" type="button">分享给朋友</button>' +
      '<button class="btn btn-warm" data-act="roam" type="button">出发漫游</button>' +
      '</div>';
  }

  function closeCityDrawer() {
    var drawer = $('#city-drawer');
    if (!drawer || drawer.hidden) { return; }
    drawer.classList.remove('is-open');
    drawer.hidden = true;
    document.body.classList.remove('is-drawer-open');
  }

  function refreshDrawer() {
    var drawer = $('#city-drawer');
    if (drawer && !drawer.hidden && state.drawerRegionId) {
      var box = $('#city-drawer-inner');
      if (box) { box.innerHTML = cityDrawerHTML(REGION_MAP[state.drawerRegionId]); }
    }
  }

  function startRoam(id) {
    var r = REGION_MAP[id] || REGION_MAP[state.regionId];
    if (!r) { return; }
    if (!state.birdName) {
      state.pendingRegion = r.id;
      closeCityDrawer();
      toast('先选一只飞鸟，再出发漫游');
      setScene('bird');
      return;
    }
    state.regionId = r.id;
    closeCityDrawer();
    setScene('explore');
    toast('已来到 ' + r.name + ' · 循着地标跳进格子');
  }

  /* ---------------- 地图小鸟 · 按住盘旋飞行 ---------------- */
  var MAP_BASE = { x: 24, y: 39, w: 752, h: 562 };
  var MAP_MAX_ZOOM = 4;
  var mapView = { scale: 1, cx: MAP_BASE.x + MAP_BASE.w / 2, cy: MAP_BASE.y + MAP_BASE.h / 2 };
  var birdPos = { x: 400, y: 320 };
  var flight = {
    active: false, raf: 0, start: 0, power: 0, pts: [],
    startPt: null, pos: null, seed: 0, rot: -8,
    pointerId: null, simT: 0, bearing: 0, lastHint: 0
  };

  function flightBounds() {
    var pad = 10;
    return {
      minX: MAP_BASE.x + pad,
      maxX: MAP_BASE.x + MAP_BASE.w - pad,
      minY: MAP_BASE.y + pad,
      maxY: MAP_BASE.y + MAP_BASE.h - pad
    };
  }

  function regionPoint(id) {
    var r = REGION_MAP[id];
    if (!r || !ChinaMap.project) { return null; }
    var p = ChinaMap.project(r.marker.lon, r.marker.lat);
    return { x: p[0], y: p[1] };
  }

  // 盘旋半径随时间小幅增大，同时盘旋的“圆心”向地图内侧匀速漂移
  // 因此按得越久，飞得越远；而鸟本身一直在绕圈
  function flightPointAt(t) {
    var p = clamp(t / 2.6, 0, 1);
    var ease = Math.pow(p, 1.5);
    var travel = ease * 280;
    var bearing = flight.bearing + 0.22 * Math.sin(t * 0.9 + flight.seed);
    var orbitR = 4 + 26 * Math.pow(p, 0.9);
    var orbitA = flight.seed * 1.7 + t * (3.2 + 1.2 * p);

    var b = flightBounds();
    var m = orbitR + 6;
    var cx = clamp(flight.startPt.x + Math.cos(bearing) * travel, b.minX + m, b.maxX - m);
    var cy = clamp(flight.startPt.y + Math.sin(bearing) * travel * 0.85, b.minY + m, b.maxY - m);
    var x = clamp(cx + Math.cos(orbitA) * orbitR, b.minX, b.maxX);
    var y = clamp(cy + Math.sin(orbitA) * orbitR * 0.8, b.minY, b.maxY);
    return { x: x, y: y };
  }

  function stepFlight(dt) {
    flight.simT += dt;
    var next = flightPointAt(flight.simT);
    var prev = flight.pos;
    flight.rot = Math.atan2(next.y - prev.y, next.x - prev.x) * 180 / Math.PI;
    flight.pos = next;

    var last = flight.pts[flight.pts.length - 1];
    var dx = next.x - last.x, dy = next.y - last.y;
    if (dx * dx + dy * dy > 3) {
      flight.pts.push({ x: next.x, y: next.y });
      if (flight.pts.length > 640) {
        var dec = [];
        for (var i = 0; i < flight.pts.length; i += 2) { dec.push(flight.pts[i]); }
        flight.pts = dec;
      }
    }
  }

  function renderFlightTrail() {
    var trail = $('#flight-trail');
    if (!trail) { return; }
    var arr = [];
    for (var i = 0; i < flight.pts.length; i++) {
      arr.push(flight.pts[i].x.toFixed(1) + ',' + flight.pts[i].y.toFixed(1));
    }
    if (flight.pos) { arr.push(flight.pos.x.toFixed(1) + ',' + flight.pos.y.toFixed(1)); }
    trail.setAttribute('points', arr.join(' '));
  }

  function clientToMap(clientX, clientY) {
    var svg = document.getElementById('china-map');
    if (!svg || !svg.createSVGPoint || !svg.getScreenCTM) { return null; }
    var m = svg.getScreenCTM();
    if (!m) { return null; }
    var pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    var p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }

  function applyMapView() {
    var s = mapView.scale;
    var w = MAP_BASE.w / s;
    var h = MAP_BASE.h / s;
    var vx = clamp(mapView.cx - w / 2, MAP_BASE.x, MAP_BASE.x + MAP_BASE.w - w);
    var vy = clamp(mapView.cy - h / 2, MAP_BASE.y, MAP_BASE.y + MAP_BASE.h - h);
    mapView.cx = vx + w / 2;
    mapView.cy = vy + h / 2;
    var vb = vx + ' ' + vy + ' ' + w + ' ' + h;
    ['china-map', 'flight-map'].forEach(function (id) {
      var svg = document.getElementById(id);
      if (svg) { svg.setAttribute('viewBox', vb); }
    });
    var lvl = $('#map-zoom-level');
    if (lvl) { lvl.textContent = s.toFixed(1) + '×'; }
    updateBirdTransform();
  }

  function setMapZoom(next, focus) {
    mapView.scale = clamp(next, 1, MAP_MAX_ZOOM);
    var f = focus || birdPos;
    mapView.cx = f.x;
    mapView.cy = f.y;
    applyMapView();
  }

  function resetMapView() {
    mapView.scale = 1;
    mapView.cx = MAP_BASE.x + MAP_BASE.w / 2;
    mapView.cy = MAP_BASE.y + MAP_BASE.h / 2;
    applyMapView();
  }

  function updateBirdTransform(rotate) {
    var bird = $('#flight-bird');
    if (!bird) { return; }
    var p = (flight.active && flight.pos) ? flight.pos : birdPos;
    var s = 0.74 / Math.max(1, mapView.scale);
    var rot = rotate === undefined ? (flight.active ? flight.rot : -8) : rotate;
    bird.setAttribute('transform',
      'translate(' + p.x.toFixed(2) + ',' + p.y.toFixed(2) + ') rotate(' + rot.toFixed(1) + ') scale(' + s.toFixed(3) + ')');
    var t = TYPES[state.birdType] || TYPES.magpie;
    bird.style.color = state.birdName ? (t.colors && (t.colors.body || t.colors.wing)) || '#26303b' : '#9aa6b0';
    bird.classList.toggle('is-unset', !state.birdName);
  }

  function placeBirdAt(id) {
    var p = regionPoint(id);
    if (!p) { return; }
    birdPos = p;
    flight.pos = null;
    updateBirdTransform(-8);
  }

  function pulseBird() {
    var bird = $('#flight-bird');
    if (!bird) { return; }
    bird.classList.add('is-ready');
    setTimeout(function () { bird.classList.remove('is-ready'); }, 1500);
  }

  function clearFlightTrail() {
    var trail = $('#flight-trail');
    if (trail) { trail.setAttribute('points', ''); }
    var start = $('#flight-start');
    if (start) { start.setAttribute('opacity', '0'); }
    var land = $('#flight-land');
    if (land) {
      land.setAttribute('opacity', '0');
      land.setAttribute('r', '0');
      land.classList.remove('is-ping');
    }
    var bird = $('#flight-bird');
    if (bird) { bird.classList.remove('is-flying'); }
    var charge = document.querySelector('#flight-bird .fb-charge');
    if (charge) { charge.setAttribute('stroke-dasharray', '0 114'); }
  }

  function updateFlightHint(power) {
    var hint = $('#hub-flight-hint');
    if (!hint) { return; }
    if (!state.birdName) {
      hint.innerHTML = '<b>先选一只飞鸟</b><small>选好之后，它会先落在启程点的地图上</small>';
    } else if (power !== undefined && power !== null && power > 0.02) {
      hint.innerHTML = '<b>蓄力 ' + Math.round(power * 100) + '%</b><small>松开落地 · 按得越久，飞得越远</small>';
    } else {
      hint.innerHTML = '<b>按住地图上的小飞鸟</b><small>盘旋越久飞得越远 · 滚轮或双指可缩放看轨迹</small>';
    }
  }

  function startCharging() {
    if (!state.birdName) {
      toast('先选一只飞鸟，再按住它起飞');
      setScene('bird');
      return;
    }
    if (flight.active) { return; }
    closeCityDrawer();
    clearFlightTrail();

    var start = regionPoint(state.regionId) || birdPos;
    flight.active = true;
    flight.start = performance.now();
    flight.power = 0;
    flight.pts = [{ x: start.x, y: start.y }];
    flight.startPt = start;
    flight.pos = { x: start.x, y: start.y };
    flight.seed = Math.random() * Math.PI * 2;
    flight.rot = -8;
    flight.simT = 0;
    // 朝地图内侧随机偏转，保证有足够的飞行空间
    var centerAng = Math.atan2(
      MAP_BASE.y + MAP_BASE.h / 2 - start.y,
      MAP_BASE.x + MAP_BASE.w / 2 - start.x
    );
    flight.bearing = centerAng + (Math.random() - 0.5) * 1.8;
    flight.lastHint = 0;
    if (!state.continuing) { state.flightLeft = 3; }
    state.continuing = false;

    var trail = $('#flight-trail');
    if (trail) { trail.setAttribute('points', start.x + ',' + start.y); }
    var startDot = $('#flight-start');
    if (startDot) {
      startDot.setAttribute('cx', start.x);
      startDot.setAttribute('cy', start.y);
      startDot.setAttribute('opacity', '0.85');
    }
    var bird = $('#flight-bird');
    if (bird) { bird.classList.add('is-flying'); }
    var dep = $('#hub-depart');
    if (dep) { dep.textContent = '盘旋中…'; }
    updateFlightHint(0);
    flight.raf = requestAnimationFrame(tickFlight);
  }

  function tickFlight(now) {
    if (!flight.active) { return; }
    var elapsed = (now - flight.start) / 1000;
    flight.power = clamp(elapsed / 2.6, 0, 1);

    // 用固定步长补齐两帧之间的运动，低帧率下轨迹依旧顺滑
    var dt = 1 / 60;
    var guard = 0;
    while (flight.simT + dt <= elapsed + 0.001 && guard < 240) {
      stepFlight(dt);
      guard++;
    }

    updateBirdTransform(flight.rot);
    renderFlightTrail();

    var circumference = 2 * Math.PI * 18;
    var charge = document.querySelector('#flight-bird .fb-charge');
    if (charge) {
      charge.setAttribute('stroke-dasharray',
        (circumference * flight.power).toFixed(1) + ' ' + circumference.toFixed(1));
    }
    if (now - flight.lastHint > 90) {
      flight.lastHint = now;
      updateFlightHint(flight.power);
    }

    if (mapView.scale > 1.02) {
      mapView.cx = flight.pos.x;
      mapView.cy = flight.pos.y;
      applyMapView();
    }
    flight.raf = requestAnimationFrame(tickFlight);
  }

  function nearestRegion(x, y) {
    var best = null;
    var bestD = Infinity;
    REGIONS.forEach(function (r) {
      var p = regionPoint(r.id);
      if (!p) { return; }
      var d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) { bestD = d; best = r; }
    });
    return { region: best || REGIONS[0], dist: Math.sqrt(bestD) };
  }

  function haversine(a, b) {
    var R = 6371;
    var toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad;
    var dLon = (b.lon - a.lon) * toRad;
    var la1 = a.lat * toRad;
    var la2 = b.lat * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function finishCharging() {
    if (!flight.active) { return; }
    flight.active = false;
    flight.pointerId = null;
    if (flight.raf) { cancelAnimationFrame(flight.raf); flight.raf = 0; }
    var bird = $('#flight-bird');
    if (bird) { bird.classList.remove('is-flying'); }

    var circumference = 2 * Math.PI * 18;
    var charge = document.querySelector('#flight-bird .fb-charge');
    if (charge) { charge.setAttribute('stroke-dasharray', '0 ' + circumference.toFixed(1)); }

    var end = flight.pos || flight.startPt;
    var power = flight.power;

    if (power < 0.07) {
      toast('按住小飞鸟，盘旋越久飞得越远');
      clearFlightTrail();
      placeBirdAt(state.regionId);
      updateHubDock();
      updateFlightHint();
      return;
    }

    var near = nearestRegion(end.x, end.y);
    var target = near.region;
    var startRegion = REGION_MAP[state.regionId] || target;
    var km = Math.round(haversine(startRegion.marker, target.marker));
    showArrival(target, startRegion, km);
    bumpDaily('flight');

    var land = $('#flight-land');
    if (land) {
      land.setAttribute('cx', end.x);
      land.setAttribute('cy', end.y);
      land.setAttribute('r', '11');
      land.setAttribute('opacity', '0.9');
      land.classList.add('is-ping');
    }
    birdPos = { x: end.x, y: end.y };
    flight.pos = { x: end.x, y: end.y };
    updateBirdTransform(flight.rot);
    updateFlightHint(power);
    toast(km > 0 ? ('飞了约 ' + km + ' 公里 · 落在' + target.name) : ('在原地盘旋了一会儿 · 落在' + target.name));

    setTimeout(function () {
      if (state.scene !== 'china' || flight.active) { return; }
      clearFlightTrail();
      placeBirdAt(target.id);
      state.regionId = target.id;
      updateHubDock();
      updateFlightHint();
      if (state.flightLeft > 0 && pickEncounterPost(target.id)) {
        showEncounter(target.id);
      } else {
        openCityDrawer(target.id);
      }
    }, 560);
  }

  function pickEncounterPost(cityId) {
    var list = postsOfCity(cityId);
    return list.length ? list[0] : null;
  }

  function showEncounter(cityId) {
    var post = pickEncounterPost(cityId);
    if (!post) { openCityDrawer(cityId); return; }
    var r = REGION_MAP[cityId];
    var u = postUser(post);
    var visitors = {};
    postsOfCity(cityId).forEach(function (p) { visitors[p.userId] = 1; });
    SOCIAL.friends.forEach(function (f) { if (f.cityId === cityId) { visitors[f.id] = 1; } });

    $('#encounter-media').innerHTML = SOCIAL.postcardSVG(r, { variant: 2 });
    $('#encounter-media').style.setProperty('--accent', r.theme.accent);
    $('#encounter-avatar').style.background = u.color;
    $('#encounter-avatar').textContent = u.initial;
    $('#encounter-avatar').setAttribute('data-friend', post.userId);
    state.encounterUserId = post.userId;
    $('#encounter-title').textContent = u.name + ' 正在' + r.name;
    $('#encounter-meta').textContent = r.name + ' · ' + displayDate(post.date) + ' · 还有 ' + Math.max(1, Object.keys(visitors).length) + ' 位好友来过';
    $('#encounter-caption').textContent = post.caption;
    $('#encounter-left').textContent = String(state.flightLeft);
    state.encounterCity = cityId;
    $('#flight-encounter').hidden = false;
    document.body.classList.add('is-overlay-open');
  }

  function closeEncounter() {
    var el = $('#flight-encounter');
    if (el) { el.hidden = true; }
    document.body.classList.remove('is-overlay-open');
  }

  /* ---------------- 旅行圈 ---------------- */
  function renderTravel() {
    renderFriendHub();
    renderInviteCircle();
    renderFriendBirds();
    var feed = $('#travel-feed');
    if (!feed) { return; }
    var filter = state.travelFilter || 'all';
    var posts = allPosts();
    var approved = approvedFriendIds();
    if (filter === 'travel') {
      posts = posts.filter(function (p) { return p.type !== 'plan' && approved[p.userId]; });
    } else if (filter === 'plan') {
      posts = posts.filter(function (p) { return p.type === 'plan' && (p.isMine || approved[p.userId]); });
    } else if (filter === 'mine') {
      posts = posts.filter(function (p) { return p.isMine; });
    } else {
      posts = posts.filter(function (p) { return p.isMine || approved[p.userId]; });
    }

    feed.innerHTML = posts.length ? posts.map(feedCardHTML).join('') :
      '<div class="feed-empty"><h3>这里还很安静</h3><p>通过好友申请后，才能看到 TA 的动态；也可以先发布一条自己的旅行记录。</p></div>';

    var note = $('#travel-note');
    if (note) {
      note.textContent = '共 ' + posts.length + ' 条 · 仅显示已通过好朋鸟 · ' + SOCIAL.note;
    }
  }

  function feedCardHTML(p) {
    var r = REGION_MAP[p.cityId];
    if (!r) { return ''; }
    var u = postUser(p);
    var liked = postLiked(p);
    var comments = isRemotePost(p)
      ? (remoteComments[p.id] || [])
      : mergedComments(p);
    var commentPlaceholder = isRemotePost(p) && !remoteComments[p.id]
      ? '<p class="comment-empty">展开后加载最近评论。</p>'
      : commentsBlockHTML(p.id, p, comments);
    var typeLabel = p.type === 'plan' ? '同行招募' : '旅行记录';
    var ff = friendById(p.userId);
    var bd = ff ? friendBirdData(ff) : null;
    var feedBirdType = p.isMine ? (state.birdName ? state.birdType : null) : (bd ? bd.type : null);
    var feedBird = feedBirdType ? '<span class="feed-bird-avatar" title="' + escapeHTML(p.isMine ? (state.birdName || '我的小鸟') : (bd.name || '好朋鸟')) + '">' + birdPortraitSVG(feedBirdType) + '</span>' : '';
    return '<article class="feed-card" data-post="' + p.id + '">' +
      '<div class="feed-media"><div class="feed-media-art">' +
      (p.imageUrl
        ? '<img class="feed-photo" src="' + escapeHTML(p.imageUrl) + '" alt="" loading="lazy">'
        : SOCIAL.postcardSVG(r, { variant: (p.place || '').length % 3 })) + '</div>' +
      '<span class="feed-type ' + (p.type === 'plan' ? 'is-plan' : '') + '">' + typeLabel + '</span></div>' +
      '<div class="feed-body">' +
      '<div class="feed-user" data-friend="' + p.userId + '"><i class="avatar" style="background:' + u.color + '">' + u.initial + '</i>' +
      '<div class="feed-user-copy"><b>' + escapeHTML(u.name) + '</b>' +
      '<small>' + r.name + ' · ' + escapeHTML(p.place || '') + ' · ' + displayDate(p.date) + '</small></div>' +
      feedBird +
      (p.isMine ? '<span class="feed-mine">我的</span>' : '') + '</div>' +
      '<p class="feed-caption">' + escapeHTML(p.caption) + '</p>' +
      (p.type === 'plan' ? '<div class="feed-plan-meta"><span>' + (p.days || 3) + ' 天</span><span>' + (p.companions || 0) + ' 人想同行</span></div>' : '') +
      '<div class="feed-tags">' + (p.tags || []).map(function (t) { return '<span>' + escapeHTML(t) + '</span>'; }).join('') + '</div>' +
      '<div class="feed-foot">' +
      '<button class="feed-like ' + (liked ? 'is-liked' : '') + '" data-like="' + p.id + '" type="button">' +
      '<span>♥</span><b>' + postLikeCount(p) + '</b></button>' +
      '<button class="feed-comment" data-comments="' + p.id + '" type="button">评论 ' + postCommentCount(p) + '</button>' +
      '<button class="feed-open" data-city="' + p.cityId + '" type="button">去看看 →</button>' +
      '</div>' +
      '<div class="feed-comment-box" data-comment-box="' + p.id + '" hidden>' +
      '<div class="feed-comments" data-comment-list="' + p.id + '">' + commentPlaceholder + '</div>' +
      '<div class="comment-reply-tip" data-reply-tip="' + p.id + '" hidden>' +
      '<span>回复 <b></b></span><button data-reply-cancel="' + p.id + '" type="button" aria-label="取消回复">×</button></div>' +
      '<div class="feed-compose"><input data-comment-input="' + p.id + '" type="text" maxlength="200" placeholder="说点什么…（最多 200 字）">' +
      '<button data-comment-send="' + p.id + '" type="button">发送</button></div>' +
      '</div></div></article>';
  }

  function commentTime(iso) {
    if (!iso) { return ''; }
    var t = new Date(iso).getTime();
    if (isNaN(t)) { return ''; }
    var diff = Math.max(0, Date.now() - t);
    if (diff < 60000) { return '刚刚'; }
    if (diff < 3600000) { return Math.floor(diff / 60000) + ' 分钟前'; }
    if (diff < 86400000) { return Math.floor(diff / 3600000) + ' 小时前'; }
    var d = new Date(t);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function commentAvatarHTML(c) {
    var name = c.authorName || c.user || '旅人';
    var initial = c.authorInitial || String(name).slice(0, 1);
    if (c.authorAvatar) {
      return '<i class="comment-avatar"><img src="' + escapeHTML(c.authorAvatar) + '" alt="" loading="lazy"></i>';
    }
    if (c.authorBirdType && TYPES[c.authorBirdType]) {
      return '<i class="comment-avatar is-bird"><img src="assets/images/birds/' +
        c.authorBirdType + '_front.webp" alt="" loading="lazy" decoding="async"></i>';
    }
    var tone = (TYPES[c.authorBirdType] || {}).colors;
    return '<i class="comment-avatar" style="background:' + ((tone && tone.body) || '#9ab0c0') + '">' +
      escapeHTML(initial) + '</i>';
  }

  function commentItemHTML(c, list, postId) {
    var name = c.authorName || c.user || '旅人';
    var target = c.replyToId
      ? list.filter(function (x) { return String(x.id) === String(c.replyToId); })[0]
      : null;
    var replyName = c.replyName || (target && (target.authorName || target.user)) || '';
    var time = commentTime(c.createdAt || c.time);
    return '<div class="comment-item">' + commentAvatarHTML(c) +
      '<div class="comment-body"><div class="comment-meta"><b>' + escapeHTML(name) + '</b>' +
      (time ? '<time>' + escapeHTML(time) + '</time>' : '') +
      (c.id && String(c.id).indexOf('tmp') !== 0
        ? '<button class="comment-reply" data-comment-reply="' + c.id + '" data-comment-post="' + postId + '" type="button">回复</button>'
        : '') +
      '</div><p class="comment-text">' +
      (replyName ? '<span class="comment-reply-to">回复 <b>' + escapeHTML(replyName) + '</b>：</span>' : '') +
      escapeHTML(c.content || c.text || '') + '</p></div></div>';
  }

  function commentsBlockHTML(postId, post, list) {
    list = list || [];
    var remote = isRemotePost(post);
    var limit = remote ? Math.max(5, commentVisible[postId] || 5) : list.length;
    var shown = list.slice(0, limit);
    if (!list.length) { return '<p class="comment-empty">还没有评论，来留一句。</p>'; }
    var html = shown.map(function (c) { return commentItemHTML(c, list, postId); }).join('');
    if (remote && list.length > shown.length) {
      html += '<button class="comment-more" data-comments-more="' + postId + '" type="button">' +
        '展开更多（还有 ' + (list.length - shown.length) + ' 条）</button>';
    }
    return html;
  }

  function commentsHTML(list) {
    if (!list || !list.length) { return '<p class="comment-empty">还没有评论，来留一句。</p>'; }
    return list.map(function (c) { return commentItemHTML(c, list, ''); }).join('');
  }

  function paintLikeButton(postId, post, btn) {
    if (!btn || !post) { return; }
    btn.classList.toggle('is-liked', postLiked(post));
    var countEl = btn.querySelector('b');
    if (countEl) { countEl.textContent = postLikeCount(post); }
  }

  function toggleLike(postId, btn) {
    var post = findPost(postId);
    if (!post) { return; }

    if (isRemotePost(post)) {
      if (!requireLogin('点赞')) { return; }
      var next = !postLiked(post);
      var beforeLiked = !!post.likedByMe;
      var beforeCount = post.likeCount || 0;
      post.likedByMe = next;
      post.likeCount = Math.max(0, beforeCount + (next ? 1 : -1));
      paintLikeButton(postId, post, btn);
      if (next) { bumpDaily('like'); }
      var req = (window.TB_SYNC && TB_SYNC.toggleLike)
        ? TB_SYNC.toggleLike(postId, next)
        : Promise.reject(new Error('OFFLINE'));
      req.then(function (count) {
        post.likeCount = count;
        paintLikeButton(postId, post, btn);
      }).catch(function (e) {
        post.likedByMe = beforeLiked;
        post.likeCount = beforeCount;
        paintLikeButton(postId, post, btn);
        toast('点赞失败：' + ((e && e.message) || '请稍后重试'));
      });
      return;
    }

    var liked = !!store.social.likes[postId];
    if (liked) { delete store.social.likes[postId]; }
    else { store.social.likes[postId] = true; bumpDaily('like'); }
    saveStore();
    paintLikeButton(postId, post, btn);
  }

  function paintComments(postId, post) {
    repaintCommentList(postId, post);
    var btn = document.querySelector('[data-comments="' + postId + '"]');
    if (btn) { btn.textContent = '评论 ' + postCommentCount(post); }
  }

  function repaintCommentList(postId, post) {
    var box = document.querySelector('[data-comment-list="' + postId + '"]');
    var list = isRemotePost(post)
      ? (remoteComments[postId] || [])
      : mergedComments(post);
    if (box) { box.innerHTML = commentsBlockHTML(postId, post, list); }
    return list.length;
  }

  function beginReply(postId, commentId) {
    var post = findPost(postId);
    if (!post) { return; }
    var list = isRemotePost(post)
      ? (remoteComments[postId] || [])
      : mergedComments(post);
    var target = list.filter(function (c) { return String(c.id) === String(commentId); })[0];
    if (!target) { return; }
    replyTarget = {
      postId: postId,
      commentId: commentId,
      authorName: target.authorName || target.user || '旅人'
    };
    var tip = document.querySelector('[data-reply-tip="' + postId + '"]');
    if (tip) {
      tip.hidden = false;
      var b = tip.querySelector('b');
      if (b) { b.textContent = replyTarget.authorName; }
    }
    var input = document.querySelector('[data-comment-input="' + postId + '"]');
    if (input) { input.focus(); }
  }

  function cancelReply(postId) {
    if (replyTarget && replyTarget.postId === postId) { replyTarget = null; }
    var tip = document.querySelector('[data-reply-tip="' + postId + '"]');
    if (tip) { tip.hidden = true; }
  }

  function loadRemoteComments(postId) {
    var post = findPost(postId);
    if (!post || !isRemotePost(post) || remoteComments[postId] || remoteCommentsLoading[postId]) { return; }
    var box = document.querySelector('[data-comment-list="' + postId + '"]');
    if (box) { box.innerHTML = '<p class="comment-empty">正在加载评论…</p>'; }
    remoteCommentsLoading[postId] = true;
    var req = (window.TB_SYNC && TB_SYNC.loadComments)
      ? TB_SYNC.loadComments(postId)
      : Promise.reject(new Error('OFFLINE'));
    req.then(function (list) {
      remoteComments[postId] = list || [];
      paintComments(postId, post);
    }).catch(function () {
      if (box) { box.innerHTML = '<p class="comment-empty">评论加载失败，稍后再试。</p>'; }
    }).then(function () {
      delete remoteCommentsLoading[postId];
    });
  }

  function sendComment(postId, input) {
    var text = (input.value || '').trim();
    if (!text) { toast('先写一句评论吧'); return; }
    if (text.length > 200) { toast('评论最多 200 字'); return; }
    var post = findPost(postId);
    if (!post) { return; }
    var reply = replyTarget && replyTarget.postId === postId ? replyTarget : null;

    if (isRemotePost(post)) {
      if (!requireLogin('评论')) { return; }
      var temp = {
        id: 'tmp' + Date.now(),
        authorName: '我',
        content: text,
        replyToId: reply ? reply.commentId : '',
        replyName: reply ? reply.authorName : '',
        pending: true
      };
      if (!remoteComments[postId]) { remoteComments[postId] = []; }
      remoteComments[postId].push(temp);
      commentVisible[postId] = remoteComments[postId].length;
      post.commentCount = (post.commentCount || 0) + 1;
      input.value = '';
      cancelReply(postId);
      paintComments(postId, post);
      var req = (window.TB_SYNC && TB_SYNC.addComment)
        ? TB_SYNC.addComment(postId, text, reply ? reply.commentId : null)
        : Promise.reject(new Error('OFFLINE'));
      req.then(function (res) {
        var list = remoteComments[postId] || [];
        for (var i = 0; i < list.length; i++) {
          if (list[i] === temp || list[i].id === temp.id) {
            list[i] = res.comment;
            break;
          }
        }
        commentVisible[postId] = list.length;
        post.commentCount = res.count;
        paintComments(postId, post);
      }).catch(function (e) {
        remoteComments[postId] = (remoteComments[postId] || []).filter(function (c) {
          return c !== temp && c.id !== temp.id;
        });
        post.commentCount = Math.max(0, (post.commentCount || 1) - 1);
        input.value = text;
        if (reply) {
          replyTarget = reply;
          var tip = document.querySelector('[data-reply-tip="' + postId + '"]');
          if (tip) {
            tip.hidden = false;
            var b = tip.querySelector('b');
            if (b) { b.textContent = reply.authorName; }
          }
        }
        paintComments(postId, post);
        toast('评论失败：' + ((e && e.message) || '请稍后重试'));
      });
      return;
    }

    if (!store.social.comments[postId]) { store.social.comments[postId] = []; }
    store.social.comments[postId].push({
      id: 'c' + Date.now(),
      user: '我',
      text: text,
      replyToId: reply ? reply.commentId : '',
      replyName: reply ? reply.authorName : ''
    });
    saveStore();
    input.value = '';
    cancelReply(postId);
    paintComments(postId, post);
  }

  /* ---------------- 同行申请与好友主页（演示权限） ---------------- */
  function refreshBuddyUI() {
    if (state.scene === 'trips') { renderTrips(); }
    refreshDrawer();
    var fm = $('#friend-modal');
    if (fm && !fm.hidden && state.friendUserId) { renderFriendModal(state.friendUserId); }
  }

  function requestJoin(planId) {
    var status = buddyStatus(planId);
    if (status) {
      delete store.social.buddy[planId];
      saveStore();
      refreshBuddyUI();
      toast('已撤回同行申请（演示）');
      return;
    }
    store.social.buddy[planId] = 'pending';
    saveStore();
    refreshBuddyUI();
    toast('同行申请已发送 · 等待对方确认（演示）');
    var plan = SOCIAL.plans.filter(function (p) { return p.id === planId; })[0];
    setTimeout(function () {
      if (store.social.buddy[planId] !== 'pending') { return; }
      store.social.buddy[planId] = 'confirmed';
      saveStore();
      refreshBuddyUI();
      var u = plan ? SOCIAL.friendMap[plan.userId] : null;
      toast((u ? u.name : '对方') + ' 已接受 · 已确认同行（演示）');
    }, 1600);
  }

  function friendModalHTML(userId) {
    var u = SOCIAL.friendMap[userId];
    if (!u) { return ''; }
    var posts = allPosts().filter(function (p) { return p.userId === userId; }).slice(0, 3);
    var plans = SOCIAL.plans.filter(function (p) { return p.userId === userId; });
    var cities = {};
    posts.forEach(function (p) { cities[p.cityId] = 1; });
    plans.forEach(function (p) { cities[p.cityId] = 1; });
    var cityKeys = Object.keys(cities);
    var cityHTML = cityKeys.map(function (id) {
      var r = REGION_MAP[id];
      return r ? '<button class="v12-route-chip" data-city="' + id + '" type="button">' + r.name + '</button>' : '';
    }).join('');
    var postHTML = posts.length ? posts.map(function (p) {
      var r = REGION_MAP[p.cityId];
      return '<div class="v12-friend-post"><span class="v12-friend-thumb">' + SOCIAL.postcardSVG(r, { variant: 1 }) + '</span>' +
        '<div><b>' + escapeHTML((r || {}).name) + ' · ' + escapeHTML(p.place) + '</b>' +
        '<p>' + escapeHTML(p.caption) + '</p><small>' + displayDate(p.date) + ' · 好友可见</small></div></div>';
    }).join('') : '<p class="drawer-empty">TA 还没有公开的照片。</p>';
    var planHTML = plans.length ? plans.map(function (p) {
      var r = REGION_MAP[p.cityId];
      var status = buddyStatus(p.id);
      return '<div class="drawer-plan"><i class="avatar avatar-sm" style="background:' + u.color + '">' + u.initial + '</i>' +
        '<div><b>' + escapeHTML((r || {}).name) + ' · ' + displayDate(p.date) + '</b><small>' + escapeHTML(p.note || '') + ' · ' + (p.people || 1) + ' 人</small></div>' +
        '<button class="plan-join ' + (status ? 'is-on is-' + status : '') + '" data-join-plan="' + p.id + '" type="button">' + buddyLabel(status) + '</button></div>';
    }).join('') : '<p class="drawer-empty">暂时没有公开计划。</p>';

    return '<div class="v12-friend-head"><i class="avatar avatar-lg" style="background:' + u.color + '">' + u.initial + '</i>' +
      '<div><span class="eyebrow">FRIEND · 好友主页</span><h2 id="friend-modal-title">' + escapeHTML(u.name) + '</h2>' +
      '<p>' + escapeHTML(u.bio || '') + '</p><span class="v12-chip">已确认好友 · 演示关系</span></div></div>' +
      '<div class="v12-friend-body"><section><h3>TA 公开的城市</h3><div class="v12-route">' + (cityHTML || '<span class="v12-source">暂无公开城市</span>') + '</div></section>' +
      '<section><h3>最近的照片</h3>' + postHTML + '</section>' +
      '<section><h3>未来计划</h3>' + planHTML + '</section></div>' +
      '<div class="modal-actions"><button class="link-btn" type="button" data-close-friend>关闭</button>' +
      (cityKeys.length ? '<button class="btn btn-primary" data-friend-city="' + cityKeys[0] + '" type="button">看看 TA 的城市</button>' : '') + '</div>';
  }

  function renderFriendModal(userId) {
    var box = $('#friend-modal-inner');
    if (box) { box.innerHTML = friendModalHTML(userId); }
  }

  function openFriendModal(userId) {
    var u = SOCIAL.friendMap[userId];
    if (!u) { return; }
    state.friendUserId = userId;
    closeCityDrawer();
    renderFriendModal(userId);
    $('#friend-modal').hidden = false;
  }

  /* ---------------- 我的旅程 ---------------- */
  function renderTrips() {
    ensureTripGlobe();
    var stats = $('#trip-stats');
    if (stats) {
      var visited = store.badges.visit.length;
      stats.innerHTML = [
        ['想去', store.trips.wishlist.length, '个心愿'],
        ['计划', store.trips.plans.length, '次出发'],
        ['记录', store.trips.checkins.length, '次到达'],
        ['点亮', visited, '座城市'],
        ['同行', confirmedBuddyCount(), '次确认']
      ].map(function (s) {
        return '<div class="trip-stat"><span>' + s[0] + '</span><b>' + s[1] + '</b><small>' + s[2] + '</small></div>';
      }).join('');
    }

    $$('#trips-tabs .seg-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.tab === state.tripsTab);
    });

    renderTripReplay();

    var panel = $('#trips-panel');
    if (!panel) { return; }
    var tab = state.tripsTab || 'wishlist';

    if (tab === 'wishlist') {
      panel.innerHTML = wishlistHTML();
    } else if (tab === 'plans') {
      panel.innerHTML = plansHTML();
    } else if (tab === 'buddies') {
      panel.innerHTML = buddiesHTML();
    } else {
      panel.innerHTML = checkinsHTML();
    }
  }

  /* ---------------- V1.2 个人轨迹回放 ---------------- */
  function tripMapBase() {
    var svg = $('#trip-map');
    if (!svg) { return null; }
    if (svg.dataset.ready) { return svg; }
    var base = document.querySelectorAll('#china-map > path');
    if (!base.length) { buildChinaMap(); base = document.querySelectorAll('#china-map > path'); }
    base.forEach(function (p) {
      var c = p.cloneNode(true);
      c.setAttribute('stroke-width', p.getAttribute('stroke-width') || '2.4');
      svg.appendChild(c);
    });
    var layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    layer.setAttribute('id', 'trip-route-layer');
    svg.appendChild(layer);
    svg.dataset.ready = '1';
    return svg;
  }

  function tripCityPoint(id) {
    var r = REGION_MAP[id];
    if (!r || !ChinaMap.project) { return null; }
    var p = ChinaMap.project(r.marker.lon, r.marker.lat);
    return { x: p[0], y: p[1] };
  }

  function replayEvents() {
    var list = realCheckins().map(function (c) {
      return { type: 'visit', cityId: c.cityId, date: c.date, note: c.note || '', id: c.id };
    });
    var plans = store.trips.plans.slice().sort(function (a, b) { return dateValue(a.date) - dateValue(b.date); })
      .map(function (p) {
        return { type: 'plan', cityId: p.cityId, date: p.date, note: p.note || '', id: p.id };
      });
    if (state.replayYear) {
      list = list.filter(function (e) { return String(e.date).slice(0, 4) === state.replayYear; });
      plans = plans.filter(function (e) { return String(e.date).slice(0, 4) === state.replayYear; });
    }
    return { visits: list, plans: plans };
  }

  function renderTripReplay() {
    var svg = tripMapBase();
    if (!svg) { return; }
    var layer = svg.querySelector('#trip-route-layer');
    if (!layer) { return; }

    var data = replayEvents();
    var visits = data.visits;
    var plans = data.plans;
    var replayEl = $('#trip-replay');
    if (replayEl) { replayEl.classList.toggle('is-empty', !visits.length); }
    var years = {};
    realCheckins().forEach(function (c) { var y = String(c.date).slice(0, 4); if (y) { years[y] = 1; } });
    store.trips.plans.forEach(function (p) { var y = String(p.date).slice(0, 4); if (y) { years[y] = 1; } });

    var yearSel = $('#trip-year');
    if (yearSel) {
      var ys = Object.keys(years).sort();
      yearSel.innerHTML = '<option value="">全部年份</option>' + ys.map(function (y) {
        return '<option value="' + y + '">' + y + ' 年</option>';
      }).join('');
      yearSel.value = state.replayYear || '';
    }

    var maxIndex = Math.max(0, visits.length - 1);
    if (state.replayIndex > maxIndex) { state.replayIndex = maxIndex; }
    var idx = Math.max(0, Math.min(state.replayIndex, maxIndex));
    if (tripGlobe) { tripGlobe.setReplay(visits, plans, idx); }
    var slider = $('#trip-slider');
    if (slider) {
      slider.min = 0;
      slider.max = maxIndex;
      slider.value = idx;
      slider.disabled = visits.length === 0;
    }

    var html = '';
    if (visits.length) {
      var solid = visits.slice(0, idx + 1).map(function (e) {
        var p = tripCityPoint(e.cityId);
        return p ? p.x.toFixed(1) + ',' + p.y.toFixed(1) : '';
      }).filter(Boolean).join(' ');
      html += '<polyline points="' + solid + '" fill="none" stroke="#e2603f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"></polyline>';
      visits.forEach(function (e, i) {
        var p = tripCityPoint(e.cityId);
        if (!p) { return; }
        var on = i <= idx;
        html += '<g class="v12-trip-node' + (on ? ' is-on' : '') + '">' +
          '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (on ? 6 : 4) + '" fill="' + (on ? '#e2603f' : '#fffdf7') + '" stroke="#e2603f" stroke-width="2"/>' +
          '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 11).toFixed(1) + '" text-anchor="middle" font-size="11" fill="#5c3a2a" font-family="PingFang SC, Microsoft YaHei, sans-serif">' + (REGION_MAP[e.cityId] || {}).name + '</text>' +
          '</g>';
      });
    }

    // 未来计划：从最后一个真实到访点出发的虚线
    if (plans.length) {
      var anchor = visits.length ? tripCityPoint(visits[Math.min(idx, visits.length - 1)].cityId) : tripCityPoint(state.regionId);
      if (anchor) {
        var last = anchor;
        plans.forEach(function (e) {
          var p = tripCityPoint(e.cityId);
          if (!p) { return; }
          html += '<line x1="' + last.x.toFixed(1) + '" y1="' + last.y.toFixed(1) + '" x2="' + p.x.toFixed(1) + '" y2="' + p.y.toFixed(1) + '" stroke="#7b93a8" stroke-width="2" stroke-dasharray="5 6" opacity="0.8"></line>';
          html += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="5" fill="#fffdf7" stroke="#7b93a8" stroke-width="2"/>' +
            '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 10).toFixed(1) + '" text-anchor="middle" font-size="10" fill="#6b7f8f" font-family="PingFang SC, Microsoft YaHei, sans-serif">计划 · ' + (REGION_MAP[e.cityId] || {}).name + '</text>';
          last = p;
        });
      }
    }

    // 小鸟当前节点
    var cur = visits.length ? visits[Math.min(idx, visits.length - 1)] : null;
    var cp = cur ? tripCityPoint(cur.cityId) : null;
    if (cp) {
      html += '<g class="v12-replay-bird" transform="translate(' + cp.x.toFixed(1) + ',' + cp.y.toFixed(1) + ')">' +
        '<circle r="13" fill="#e2603f" opacity="0.13"></circle>' +
        '<path d="M-9 3c5-1 7-6 13-6 4 0 6 3 10 1-3 5-7 7-13 7-5 0-8-1-10-2z" fill="#e2603f"/>' +
        '<path d="M4 -3c2-3 5-5 9-5-2 3-4 5-9 5z" fill="#e2603f"/></g>';
    }
    layer.innerHTML = html;

    var now = $('#trip-now');
    if (now) {
      if (!visits.length) {
        now.innerHTML = '<b>还没有真实旅行记录</b><span>先点右上角「＋ 记录旅行」，补录第一段走过的路。</span>';
      } else {
        var curStage = growthStageAt(visits, idx);
        now.innerHTML = '<b>第 ' + (idx + 1) + ' / ' + visits.length + ' 站 · ' + (REGION_MAP[cur.cityId] || {}).name + '</b>' +
          '<span>' + displayDate(cur.date) + ' · ' + escapeHTML(cur.note || '到达') + ' · 当时 ' + curStage + '</span>';
      }
    }
    var note = $('#trip-replay-note');
    if (note) {
      note.textContent = plans.length
        ? '虚线为未来计划，不计入真实足迹；计划完成后请补录一条真实记录。'
        : '路线为城市间示意连线，不代表真实交通路线；自述记录与核验记录分开标注。';
    }
    var playBtn = $('#trip-play');
    if (playBtn) { playBtn.textContent = state.replayPlaying ? '❚❚ 暂停' : '▶ 播放'; }
  }

  function growthStageAt(visits, idx) {
    var seen = {};
    for (var i = 0; i <= idx && i < visits.length; i++) { seen[visits[i].cityId] = 1; }
    var n = Object.keys(seen).length;
    return n >= 10 ? '成熟鸟' : (n >= 3 ? '成长鸟' : '幼鸟');
  }

  function stopReplay() {
    state.replayPlaying = false;
    if (state.replayTimer) { clearInterval(state.replayTimer); state.replayTimer = 0; }
  }

  function toggleReplay() {
    var data = replayEvents();
    var total = data.visits.length;
    if (!total) { toast('先记录一段真实旅行，才能回放轨迹'); openCheckinModal(state.regionId); return; }
    if (state.replayPlaying) {
      stopReplay();
      renderTripReplay();
      return;
    }
    if (state.replayIndex >= total - 1) { state.replayIndex = 0; }
    state.replayPlaying = true;
    renderTripReplay();
    state.replayTimer = setInterval(function () {
      var d = replayEvents();
      if (state.replayIndex >= d.visits.length - 1) { stopReplay(); renderTripReplay(); return; }
      state.replayIndex += 1;
      renderTripReplay();
    }, 950);
  }

  function wishlistHTML() {
    var compass = fareCompassHTML();
    if (!store.trips.wishlist.length) {
      var suggestions = ['zhejiang', 'fujian', 'sichuan'].filter(function (id) { return REGION_MAP[id]; })
        .map(function (id) {
          var r = REGION_MAP[id];
          var q = travelQuote(id, 3);
          return '<button class="btn btn-ghost" data-city="' + id + '" type="button">' + r.name + ' · ' + (q ? q.km + ' km / ' + money(q.best === 'rail' ? q.rail : q.flight) : '') + '</button>';
        }).join('');
      return compass + '<div class="trips-empty"><h3>还没有想去的地方</h3><p>在探索地图上打开一座城，点一下「想去」；也可以先从上面的旅费罗盘挑一座。</p>' +
        '<div class="wish-suggestions">' + suggestions + '</div>' +
        '<button class="btn btn-primary" data-goto-map type="button">去探索地图</button></div>';
    }
    return compass + '<div class="wish-grid">' + store.trips.wishlist.map(function (id) {
      var r = REGION_MAP[id];
      if (!r) { return ''; }
      var q = travelQuote(id, 3);
      var fare = q ? '<p class="wish-fare">距你 <b>' + q.km.toLocaleString('zh-CN') + ' km</b> · ' +
        (q.best === 'rail' ? '高铁约 ' + hoursText(q.railHours) + ' / ' + money(q.rail) : '飞机约 ' + hoursText(q.flightHours) + ' / ' + money(q.flight)) +
        ' · 推荐 <b>' + q.bestLabel + '</b></p>' : '';
      return '<article class="wish-card">' +
        '<div class="wish-media">' + SOCIAL.postcardSVG(r, { variant: 1 }) + '</div>' +
        '<div class="wish-body"><div><b>' + r.name + '</b><small>' + r.en + ' · ' + escapeHTML(r.tagline) + '</small>' + fare + '</div>' +
        '<div class="wish-actions"><button data-city="' + id + '" type="button">查看城市</button>' +
        '<button data-remove-wish="' + id + '" type="button">移除</button></div></div>' +
        '</article>';
    }).join('') + '</div>';
  }

  function plansHTML() {
    var mine = remoteActive()
      ? remotePlans.filter(function (p) { return p.isMine; })
      : store.trips.plans;
    var html = '<div class="plan-list">';
    if (!mine.length) {
      html += '<div class="trips-empty compact"><h3>还没有自己的计划</h3><p>选一城、定个日子，朋友就能看到你的同行意向。</p></div>';
    } else {
      mine.forEach(function (p) {
        var r = REGION_MAP[p.cityId];
        if (!r) { return; }
        html += '<article class="plan-row">' +
          '<span class="plan-date"><b>' + displayDate(p.date).slice(5) + '</b><small>' + displayDate(p.date).slice(0, 4) + '</small></span>' +
          '<div class="plan-main"><b>' + r.name + ' · ' + p.days + ' 天</b><small>' + escapeHTML(p.note || '') + '</small></div>' +
          '<span class="plan-tag">' + (p.acceptCompanions === false ? '独自出发' : '欢迎同行') + '</span>' +
          '<div class="plan-actions"><button data-city="' + p.cityId + '" type="button">城市</button>' +
          '<button data-remove-plan="' + p.id + '" type="button">删除</button></div>' +
          '</article>';
      });
    }
    html += '</div>';

    var friends = remoteActive()
      ? remotePlans.filter(function (p) { return !p.isMine && p.status !== 'cancelled'; })
      : SOCIAL.plans;
    if (friends.length) {
      html += '<h3 class="trips-subhead">朋友的计划</h3><div class="friend-plan-grid">' +
        friends.map(function (p) {
          var r = REGION_MAP[p.cityId];
          if (!r) { return ''; }
          var tone = (TYPES[p.authorBirdType] || {}).colors;
          var u = {
            name: p.authorName || '旅人',
            color: (tone && tone.body) || '#7b93a8',
            initial: p.authorInitial || '旅'
          };
          return '<div class="friend-plan" data-city="' + p.cityId + '">' +
            '<i class="avatar avatar-sm" data-friend="' + p.userId + '" style="background:' + u.color + '">' + u.initial + '</i>' +
            '<div><b>' + escapeHTML(u.name) + ' · ' + r.name + '</b>' +
            '<small>' + displayDate(p.date) + ' · ' + p.days + ' 天 · ' + escapeHTML(p.note) + '</small></div>' +
            '<span>' + (p.companions || 0) + ' 人同行</span></div>';
        }).join('') + '</div>';
    }
    return html;
  }

  function checkinsHTML() {
    if (!store.trips.checkins.length) {
      return '<div class="trips-empty"><h3>还没有真实旅行记录</h3><p>去过的城市值得被认真记录，补录第一段旅行，小鸟也会慢慢长大。</p>' +
        '<button class="btn btn-primary" data-goto-checkin type="button">＋ 记录旅行</button></div>';
    }
    return '<div class="checkin-topbar"><button class="btn btn-ghost" data-goto-checkin type="button">＋ 记录旅行</button>' +
      '<span>按时间倒序 · 自述记录与核验记录分开标注</span></div>' +
      '<div class="checkin-list">' + store.trips.checkins.slice().reverse().map(function (c) {
      var r = REGION_MAP[c.cityId];
      if (!r) { return ''; }
      var tags = (c.tags || []).map(function (t) { return '<i>#' + escapeHTML(t) + '</i>'; }).join('');
      var priv = c.privacy === 'friends' ? '好友可见' : '仅本人';
      return '<article class="checkin-row">' +
        '<span class="checkin-medal" style="background:' + r.theme.accent + '">' + r.short + '</span>' +
        '<div class="checkin-main"><b>' + r.name + (c.place ? ' · ' + escapeHTML(c.place) : '') + '</b>' +
        '<small>' + displayDate(c.date) + ' · ' + escapeHTML(c.note || '到过这里') + '</small>' +
        '<div class="v12-record-meta"><span class="v12-chip">自述 · 未核验</span><span class="v12-chip">' + priv + '</span>' + tags + '</div></div>' +
        '<div class="checkin-actions"><button data-edit-checkin="' + c.id + '" type="button">编辑</button>' +
        '<button data-city="' + c.cityId + '" type="button">城市</button>' +
        '<button data-remove-checkin="' + c.id + '" type="button">删除</button></div>' +
        '</article>';
    }).join('') + '</div>';
  }

  function buddiesHTML() {
    var months = {};
    SOCIAL.plans.forEach(function (p) {
      var m = String(p.date).slice(0, 7);
      if (m) { months[m] = 1; }
    });
    var cityOpts = '<option value="">全部城市</option>' + SOCIAL.plans.map(function (p) {
      var r = REGION_MAP[p.cityId];
      return r ? '<option value="' + p.cityId + '">' + r.name + '</option>' : '';
    }).join('');
    var monthOpts = '<option value="">全部月份</option>' + Object.keys(months).sort().map(function (m) {
      return '<option value="' + m + '">' + m.replace('-', ' 年 ') + ' 月</option>';
    }).join('');

    var list = SOCIAL.plans.filter(function (p) {
      if (state.buddyCity && p.cityId !== state.buddyCity) { return false; }
      if (state.buddyMonth && String(p.date).slice(0, 7) !== state.buddyMonth) { return false; }
      return true;
    });

    var html = '<div class="v12-buddy-filter">' +
      '<select id="buddy-city-filter" aria-label="按目的地筛选">' + cityOpts + '</select>' +
      '<select id="buddy-month-filter" aria-label="按月份筛选">' + monthOpts + '</select>' +
      '<span>好友公开计划 · 申请后需对方确认（演示）</span></div>';

    if (!list.length) {
      return html + '<div class="trips-empty compact"><h3>没有匹配的同行计划</h3><p>换个城市或月份看看，也可以自己创建计划招募同伴。</p></div>';
    }
    html += '<div class="v12-buddy-grid">' + list.map(function (p) {
      var r = REGION_MAP[p.cityId];
      var u = SOCIAL.friendMap[p.userId] || { name: '旅人', color: '#7b93a8', initial: '旅', bio: '' };
      if (!r) { return ''; }
      var status = buddyStatus(p.id);
      return '<article class="v12-buddy-card">' +
        '<div class="v12-buddy-head"><i class="avatar avatar-sm" style="background:' + u.color + '">' + u.initial + '</i>' +
        '<div><b>' + escapeHTML(u.name) + ' · ' + r.name + '</b><small>' + escapeHTML(u.bio || '') + '</small></div>' +
        '<span class="v12-plan-date">' + displayDate(p.date) + '</span></div>' +
        '<p>' + escapeHTML(p.note || '') + '</p>' +
        '<div class="v12-buddy-tags"><span>' + p.days + ' 天</span><span>' + escapeHTML(p.budget || '预算待定') + '</span><span>' + escapeHTML(p.pace || '节奏待定') + '</span><span>' + (p.people || 1) + ' 人</span></div>' +
        '<div class="v12-buddy-actions">' +
        '<button class="v12-mini-btn" data-friend="' + p.userId + '" type="button">好友主页</button>' +
        '<button class="v12-join-btn ' + (status ? 'is-' + status : '') + '" data-join-plan="' + p.id + '" type="button">' + buddyLabel(status) + '</button>' +
        '</div></article>';
    }).join('') + '</div>';
    return html;
  }

  /* ---------------- 勋章柜 ---------------- */
  function renderCabinet() {
    var totalEl = $('#cabinet-total');
    if (totalEl) {
      totalEl.innerHTML = '<div class="cabinet-count"><b>' + badgeTotal() + '</b><span>/ ' + (REGIONS.length * 3) + '</span></div>' +
        '<div class="cabinet-mini">' +
        '<span>探 <b>' + store.badges.explore.length + '</b></span>' +
        '<span>访 <b>' + store.badges.visit.length + '</b></span>' +
        '<span>赠 <b>' + store.badges.gift.length + '</b></span>' +
        '</div>';
    }

    $$('#cabinet-tabs .seg-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.kind === state.cabinetKind);
    });

    var kind = state.cabinetKind || 'explore';
    var note = $('#cabinet-note');
    if (note) {
      note.textContent = BADGE_META[kind].label + ' · ' + store.badges[kind].length + ' / ' + REGIONS.length + ' · ' + BADGE_META[kind].hint;
    }

    var grid = $('#cabinet-grid');
    if (!grid) { return; }
    grid.className = 'cabinet-grid kind-' + kind;
    grid.innerHTML = REGIONS.map(function (r) {
      var earned = hasBadge(kind, r.id);
      var art = badgeArt(r.id);
      return '<button class="cabinet-badge ' + (earned ? 'is-earned' : 'is-locked') + '" type="button" ' +
        'data-badge-city="' + r.id + '" data-badge-kind="' + kind + '" title="' + r.name + ' · ' + BADGE_META[kind].label + '">' +
        '<span class="cabinet-art" style="--accent:' + r.theme.accent + ';--soft:' + r.theme.soft + '">' +
        (art ? '<img src="' + art + '" alt="' + escapeHTML(r.name) + '城市勋章" loading="lazy" decoding="async">' :
          '<span class="cabinet-medal">' +
          '<span class="cabinet-flower">' + flowerMini(r) + '</span>' +
          '<b>' + r.short + '</b></span>') +
        '<em class="cabinet-art-kind">' + BADGE_META[kind].short + '</em></span>' +
        '<span class="cabinet-city"><b>' + r.name + '</b><small>' + r.en + '</small></span>' +
        '<span class="cabinet-state">' + (earned ? '已获得' : BADGE_META[kind].empty) + '</span>' +
        '</button>';
    }).join('');
  }

  /* ---------------- 我的鸟巢 ---------------- */
  function renderHome() {
    var t = TYPES[state.birdType] || TYPES.magpie;
    var bird = $('#home-bird');
    if (bird) {
      var stage = growthStage();
      var sel = selectedDecor();
      var decorHTML = DECOR.map(function (d) {
        var unlocked = decorUnlocked(d);
        var on = store.profile.decor === d.id && unlocked;
        return '<button class="v12-decor-chip' + (on ? ' is-on' : '') + (unlocked ? '' : ' is-locked') + '" ' +
          'data-decor="' + d.id + '" type="button" ' + (unlocked ? '' : 'disabled') + ' title="' + escapeHTML(d.name) + '">' +
          '<i style="background:' + d.color + '"></i><span>' + escapeHTML(d.name) + '</span><small>' + (unlocked ? d.type : '未解锁') + '</small></button>';
      }).join('');
      bird.innerHTML = '<div class="bird-visual bird-visual-live" id="home-bird-3d" data-bird="' + state.birdType + '">' +
        '<span class="bird-3d-hint">拖动小鸟 · 转个身</span>' +
        '</div>' +
        '<div class="bird-copy"><span class="eyebrow">MY BIRD</span>' +
        '<h2>' + (state.birdName ? escapeHTML(state.birdName) : '还没有飞鸟') + '</h2>' +
        '<p>' + t.name + ' · ' + t.desc + '</p>' +
        '<p class="home-meta">启程点 · ' + escapeHTML(store.profile.homeCity || state.location) + '</p>' +
        '<button class="btn btn-ghost" data-act="switch" type="button">' + (state.birdName ? '换一只飞鸟' : '去挑一只飞鸟') + '</button>' +
        '<div class="v12-growth">' +
        '<div class="v12-growth-head"><span>小鸟成长</span><b>' + stage.label + '</b></div>' +
        '<div class="v12-growth-bar"><i style="width:' + (stage.progress * 100).toFixed(0) + '%"></i></div>' +
        '<p class="v12-growth-copy">' + (stage.next
          ? '已真实到访 ' + stage.count + ' 座城市 · 再记录 ' + stage.remain + ' 座成为「' + (stage.next === 3 ? '成长鸟' : '成熟鸟') + '」'
          : '已真实到访 ' + stage.count + ' 座城市 · 已是成熟鸟') + '</p>' +
        '<p class="v12-growth-note">虚拟飞行与赠予勋章不计入成长；编辑或删除记录会重新计算。</p>' +
        '<div class="v12-decor-row">' + decorHTML + '</div>' +
        '<p class="v12-decor-note">' + (sel ? '当前装扮 · ' + escapeHTML(sel.name) : '记录对应城市可解锁地方纹样围巾、帽子或旅行包。') + '</p>' +
        '</div></div>';
    }

    var stats = $('#home-stats');
    if (stats) {
      stats.innerHTML = '<span class="eyebrow">COLLECTION</span><h2>我的收集</h2>' +
        '<div class="home-stat-grid">' +
        [['探索勋章', store.badges.explore.length, 'explore'],
          ['到访勋章', store.badges.visit.length, 'visit'],
          ['赠予勋章', store.badges.gift.length, 'gift']].map(function (s) {
          return '<div class="home-stat"><b>' + s[1] + '</b><span>' + s[0] + '</span><small>/ ' + REGIONS.length + '</small></div>';
        }).join('') +
        '</div>' +
        '<div class="home-lines"><span>想去 <b>' + store.trips.wishlist.length + '</b></span>' +
        '<span>计划 <b>' + store.trips.plans.length + '</b></span>' +
        '<span>打卡 <b>' + store.trips.checkins.length + '</b></span></div>';
    }

    var recent = $('#home-recent');
    if (recent) {
      var items = store.trips.checkins.slice().reverse().slice(0, 3);
      recent.innerHTML = '<span class="eyebrow">RECENT</span><h2>最近的脚印</h2>' +
        (items.length ? items.map(function (c) {
          var r = REGION_MAP[c.cityId];
          if (!r) { return ''; }
          return '<button class="recent-item" data-city="' + c.cityId + '" type="button">' +
            '<span class="recent-dot" style="background:' + r.theme.accent + '"></span>' +
            '<span><b>' + r.name + '</b><small>' + displayDate(c.date) + ' · ' + escapeHTML(c.note || '到过这里') + '</small></span>' +
            '<em>→</em></button>';
        }).join('') : '<p class="home-empty">还没有打卡记录。去「我的旅程」记录一次真正的到达。</p>');
    }

    var bottles = $('#home-bottles');
    if (bottles) {
      bottles.innerHTML = '<span class="eyebrow">LETTERS</span><h2>收到的漂流瓶</h2>' +
        (store.badges.gift.length ? store.badges.gift.slice().reverse().slice(0, 4).map(function (id) {
          var r = REGION_MAP[id];
          if (!r) { return ''; }
          var f = r.friend || { name: '朋友', blessing: '' };
          var art = badgeArt(id);
          return '<button class="bottle-note" data-city="' + id + '" type="button">' +
            '<span class="bottle-note-seal"' + (art ? '' : ' style="background:' + r.theme.accent + '"') + '>' +
            (art ? '<img src="' + art + '" alt="' + escapeHTML(r.name) + '城市勋章" loading="lazy">' : r.short) + '</span>' +
            '<span><b>' + r.name + ' · ' + escapeHTML(f.name) + '</b>' +
            '<small>' + escapeHTML((f.blessing || '').replace(/\{bird\}/g, state.birdName || '小旅')).slice(0, 54) + '…</small></span>' +
            '</button>';
        }).join('') : '<p class="home-empty">在漫游终点打开漂流瓶，朋友的祝福会寄存在这里。</p>');
    }
    mountHomeBird();
    renderNestGame();
  }

  /* ---------------- 漂流瓶 ---------------- */
  function openBottleModal(id) {
    var r = REGION_MAP[id] || REGIONS[0];
    if (!r) { return; }
    bumpDaily('bottle');
    state.bottleRegionId = r.id;
    var isNew = awardBadge('gift', r.id);
    var friend = r.friend || { name: '朋友', blessing: '愿你在路上，遇见想遇见的人。{bird}' };
    var bird = state.birdName || '小旅';
    var msg = (friend.blessing || '').replace(/\{bird\}/g, bird);
    $('#bottle-tag').textContent = '来自 ' + r.name + ' 的漂流瓶';
    $('#bottle-city').textContent = r.name;
    $('#bottle-from').textContent = '—— ' + friend.name + ' 留在' + r.name + '的祝福';
    $('#bottle-msg').textContent = msg;
    var medal = $('#badge-medal');
    var medalArt = badgeArt(r.id);
    if (medal) {
      medal.innerHTML = medalArt
        ? '<img class="badge-medal-img" src="' + medalArt + '" alt="' + escapeHTML(r.name) + '城市勋章">'
        : r.short;
    }
    $('#badge-title').textContent = '获得「' + r.name + '」赠予勋章';
    $('#badge-exchange').textContent = '赠予勋章 · 已收集 ' + store.badges.gift.length + ' / ' + REGIONS.length +
      ' 枚 · 每一枚都来自一位朋友';
    $('#bottle-nest').textContent = '去 ' + friend.name + ' 的飞鸟巢';
    var bf = $('#bottle-flower');
    if (bf) { bf.innerHTML = flowerMini(r); }
    var reply = $('#bottle-reply');
    if (reply) { reply.value = store.social.replies[r.id] || ''; }
    $('#bottle-modal').hidden = false;
    buildCityAlbum();
    if (isNew) { renderHomeStatsSoon(); }
  }

  function renderHomeStatsSoon() {
    if (state.scene === 'home') { renderHome(); }
    if (state.scene === 'cabinet') { renderCabinet(); }
  }

  function closeBottleModal() {
    var el = $('#bottle-modal');
    if (el) { el.hidden = true; }
  }

  /* ---------------- 弹窗 ---------------- */
  function fillCitySelect(sel, value) {
    if (!sel) { return; }
    sel.innerHTML = REGIONS.map(function (r) {
      return '<option value="' + r.id + '">' + r.name + ' · ' + r.en + '</option>';
    }).join('');
    if (value && REGION_MAP[value]) { sel.value = value; }
  }

  function openPostModal(cityId) {
    fillCitySelect($('#post-city'), cityId || state.regionId);
    var type = $('#post-type');
    if (type) { type.value = 'travel'; }
    $('#post-place').value = '';
    $('#post-caption').value = '';
    $('#post-modal').hidden = false;
  }

  function submitPost() {
    if (!requireLogin('发布旅行圈动态')) { return; }
    var cityId = $('#post-city').value;
    var r = REGION_MAP[cityId];
    var caption = ($('#post-caption').value || '').trim();
    if (!r) { return; }
    if (!caption) { toast('先写一句心得吧'); $('#post-caption').focus(); return; }
    var type = $('#post-type').value;
    var place = ($('#post-place').value || '').trim() || r.name;
    var tags = ['#' + r.name, type === 'plan' ? '#同行招募' : '#我的记录'];
    var fileInput = $('#post-image');
    var file = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;

    if (remoteActive() && window.TB_SYNC && TB_SYNC.createPost) {
      var btn = $('#post-submit');
      var upload = $('#post-upload');
      var fill = $('#post-upload-fill');
      var label = $('#post-upload-label');
      if (btn) { btn.disabled = true; btn.textContent = '发布中…'; }
      if (file && upload) {
        upload.hidden = false;
        if (fill) { fill.style.width = '0%'; }
        if (label) { label.textContent = '正在上传照片… 0%'; }
      }
      TB_SYNC.createPost({
        cityId: cityId,
        place: place,
        caption: caption,
        type: type,
        tags: tags,
        file: file
      }, function (pct) {
        if (fill) { fill.style.width = pct + '%'; }
        if (label) { label.textContent = '正在上传照片… ' + pct + '%'; }
      }).then(function () {
        $('#post-modal').hidden = true;
        if (fileInput) { fileInput.value = ''; }
        if (upload) { upload.hidden = true; }
        toast('已发布到旅行圈');
        setScene('travel');
        renderTravel();
      }).catch(function (e) {
        console.warn('[post] 发布失败', e);
        var msg = (e && e.message) || '请稍后重试';
        if (/UPLOAD|IMAGE_|image/i.test(msg)) {
          toast('照片上传失败：' + msg);
          if (label) { label.textContent = '上传失败，可以换一张或去掉照片重试'; }
        } else {
          toast('发布失败：' + msg);
        }
      }).then(function () {
        var b = $('#post-submit');
        if (b) { b.disabled = false; b.textContent = '发布到旅行圈'; }
      });
      return;
    }

    if (file) {
      toast('照片上传需要登录云端账号，请先登录再发布');
      return;
    }

    var post = {
      id: 'my' + Date.now(),
      cityId: cityId,
      date: todayDot(),
      place: place,
      caption: caption,
      type: type,
      tags: tags,
      likes: 0,
      variant: Math.floor(Math.random() * 3)
    };
    store.trips.posts.unshift(post);
    saveStore();
    $('#post-modal').hidden = true;
    toast('已发布到旅行圈');
    setScene('travel');
  }

  function openPostModal(cityId) {
    fillCitySelect($('#post-city'), cityId || state.regionId);
    var type = $('#post-type');
    if (type) { type.value = 'travel'; }
    $('#post-place').value = '';
    $('#post-caption').value = '';
    var fileInput = $('#post-image');
    if (fileInput) { fileInput.value = ''; }
    var upload = $('#post-upload');
    if (upload) { upload.hidden = true; }
    $('#post-modal').hidden = false;
  }

  function openPlanModal(cityId) {
    fillCitySelect($('#plan-city'), cityId || state.regionId);
    $('#plan-date').value = todayISO();
    $('#plan-days').value = '3';
    $('#plan-accept').value = 'yes';
    $('#plan-note').value = '';
    $('#plan-modal').hidden = false;
  }

  function submitPlan() {
    if (!requireLogin('保存旅行计划')) { return; }
    var cityId = $('#plan-city').value;
    var r = REGION_MAP[cityId];
    if (!r) { return; }
    var date = $('#plan-date').value || todayISO();
    var days = Math.max(1, parseInt($('#plan-days').value, 10) || 3);
    var note = ($('#plan-note').value || '').trim();
    var acceptCompanions = $('#plan-accept').value !== 'no';

    if (remoteActive() && window.TB_SYNC && TB_SYNC.createPlan) {
      var btn = $('#plan-submit');
      if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
      TB_SYNC.createPlan({
        cityId: cityId,
        date: date,
        days: days,
        note: note,
        acceptCompanions: acceptCompanions,
        title: r.name + ' · ' + days + ' 天'
      }).then(function () {
        $('#plan-modal').hidden = true;
        state.tripsTab = 'plans';
        toast('计划已保存 · 好朋鸟可以看到你的同行意向');
        renderTrips();
      }).catch(function (e) {
        console.warn('[plan] 云端保存失败', e);
        toast('计划保存失败：' + ((e && e.message) || '请稍后重试'));
      }).then(function () {
        var b = $('#plan-submit');
        if (b) { b.disabled = false; b.textContent = '保存计划'; }
      });
      return;
    }

    store.trips.plans.push({
      id: 'pl' + Date.now(),
      userId: 'me',
      cityId: cityId,
      date: date,
      days: days,
      note: note,
      acceptCompanions: acceptCompanions,
      companions: 0
    });
    saveStore();
    $('#plan-modal').hidden = true;
    state.tripsTab = 'plans';
    toast('计划已保存 · 朋友可以看到你的同行意向');
    if (state.scene === 'trips') { renderTrips(); }
    refreshDrawer();
  }

  function openCheckinModal(cityId, editId) {
    var editing = editId ? store.trips.checkins.filter(function (c) { return c.id === editId; })[0] : null;
    state.editingCheckin = editing ? editing.id : '';
    fillCitySelect($('#checkin-city'), editing ? editing.cityId : (cityId || state.regionId));
    $('#checkin-date').value = editing ? editing.date : todayISO();
    $('#checkin-place').value = editing ? (editing.place || '') : '';
    $('#checkin-note').value = editing ? (editing.note || '') : '';
    $('#checkin-tags').value = editing ? (editing.tags || []).join(' ') : '';
    $('#checkin-privacy').value = editing ? (editing.privacy || 'private') : 'private';
    $('#checkin-share').checked = false;
    $('#checkin-title').textContent = editing ? '编辑这段旅行记录' : '记录一次真正的到达';
    $('#checkin-submit').textContent = editing ? '保存修改' : '保存旅行记录';
    updateCheckinPreview();
    updateCheckinShareState();
    $('#checkin-modal').hidden = false;
  }

  function updateCheckinPreview() {
    var box = $('#checkin-preview');
    var r = REGION_MAP[$('#checkin-city') ? $('#checkin-city').value : ''];
    if (!box || !r) { return; }
    box.innerHTML = '<span class="v12-cover-thumb">' + SOCIAL.postcardSVG(r, { variant: 1 }) + '</span>' +
      '<span><b>封面 · ' + r.name + '</b><small>无照片时使用城市手绘明信片；照片上传将在后续版本接入。</small></span>';
  }

  function updateCheckinShareState() {
    var priv = $('#checkin-privacy');
    var share = $('#checkin-share');
    if (!priv || !share) { return; }
    var friends = priv.value === 'friends';
    if (!friends) { share.checked = false; }
    share.disabled = !friends;
  }

  function submitCheckin() {
    if (!requireLogin('记录真实旅行')) { return; }
    var cityId = $('#checkin-city').value;
    var r = REGION_MAP[cityId];
    if (!r) { return; }
    var date = $('#checkin-date').value || todayISO();
    var tags = ($('#checkin-tags').value || '').trim().split(/\s+/).filter(Boolean).slice(0, 4);
    var record = {
      cityId: cityId,
      date: date,
      place: ($('#checkin-place').value || '').trim(),
      note: ($('#checkin-note').value || '').trim(),
      tags: tags,
      privacy: $('#checkin-privacy').value === 'friends' ? 'friends' : 'private',
      verified: false
    };
    var beforeStage = growthStage().key;
    var beforeDecor = DECOR.filter(decorUnlocked).map(function (d) { return d.id; });

    var isNew = false;
    if (state.editingCheckin) {
      var target = store.trips.checkins.filter(function (c) { return c.id === state.editingCheckin; })[0];
      if (target) {
        Object.keys(record).forEach(function (k) { target[k] = record[k]; });
      }
      toast('记录已更新');
    } else {
      record.id = 'ck' + Date.now();
      store.trips.checkins.push(record);
      isNew = awardBadge('visit', cityId);
      toast(isNew ? ('到达 ' + r.name + ' · 到访勋章已点亮') : ('已在 ' + r.name + ' 留下新的脚印'));
    }

    // 授权后同一条记录可进入旅行圈与城市照片墙
    if (record.privacy === 'friends' && $('#checkin-share').checked) {
      store.trips.posts.unshift({
        id: 'my' + Date.now(),
        cityId: cityId,
        date: displayDate(date),
        place: record.place || r.name,
        caption: record.note || ('在 ' + r.name + ' 记录了一次真实到达。'),
        tags: ['#' + r.name].concat(tags.map(function (t) { return '#' + t; })),
        likes: 0,
        type: 'travel',
        variant: 1
      });
    }

    bumpDaily('checkin');
    saveStore();
    state.editingCheckin = '';
    $('#checkin-modal').hidden = true;
    state.tripsTab = 'checkins';
    if (state.scene === 'trips') { renderTrips(); }
    if (state.scene === 'cabinet') { renderCabinet(); }
    if (state.scene === 'home') { renderHome(); }
    refreshDrawer();

    var after = growthStage();
    var afterDecor = DECOR.filter(decorUnlocked);
    var unlocked = afterDecor.filter(function (d) { return beforeDecor.indexOf(d.id) < 0; });
    if (after.key !== beforeStage) {
      setTimeout(function () {
        toast('成长反馈 · 已真实到访 ' + after.count + ' 座城市，小鸟长成了「' + after.label + '」');
      }, 900);
    } else if (unlocked.length) {
      setTimeout(function () {
        toast('解锁城市装扮 · ' + unlocked[0].name + '，可在鸟巢切换');
      }, 900);
    } else if (after.remain && after.count === after.next - 1) {
      setTimeout(function () { toast('再记录 1 座城市，小鸟就会长大一阶'); }, 900);
    }
  }

  function closeAllModals() {
    ['post-modal', 'plan-modal', 'checkin-modal', 'friend-modal', 'hunt-modal', 'invite-modal', 'friend-invite-modal', 'buddy-detail-modal', 'account-modal'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.hidden = true; }
    });
    state.editingCheckin = '';
  }

  /* ---------------- 提示 ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    if (!el) { return; }
    el.hidden = false;
    el.textContent = msg;
    requestAnimationFrame(function () { el.classList.add('is-show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-show');
      setTimeout(function () { el.hidden = true; }, 320);
    }, 2800);
  }

  /* ---------------- 所在地 ---------------- */
  var TZ_CITY = {
    'Asia/Shanghai': '上海',
    'Asia/Chongqing': '重庆',
    'Asia/Harbin': '哈尔滨',
    'Asia/Urumqi': '乌鲁木齐',
    'Asia/Hong_Kong': '香港',
    'Asia/Macau': '澳门',
    'Asia/Taipei': '台北',
    'Asia/Tokyo': '东京',
    'Asia/Seoul': '首尔',
    'Asia/Singapore': '新加坡',
    'Asia/Bangkok': '曼谷',
    'Asia/Dubai': '迪拜',
    'Europe/London': '伦敦',
    'Europe/Paris': '巴黎',
    'Europe/Berlin': '柏林',
    'Europe/Moscow': '莫斯科',
    'America/New_York': '纽约',
    'America/Chicago': '芝加哥',
    'America/Los_Angeles': '洛杉矶',
    'Australia/Sydney': '悉尼'
  };

  function updateLocation(city) {
    if (!city) { return; }
    state.location = city;
    var pl = $('#picker-location');
    if (pl) { pl.textContent = city; }
    var dep = $('#hub-depart');
    if (dep) { dep.textContent = city; }
  }

  var CITY_REGION = {
    '北京': 'beijing', '上海': 'shanghai', '天津': 'tianjin', '重庆': 'chongqing',
    '杭州': 'zhejiang', '南京': 'jiangsu', '武汉': 'hubei', '长沙': 'hunan',
    '成都': 'sichuan', '昆明': 'yunnan', '西安': 'shaanxi', '广州': 'guangdong',
    '深圳': 'guangdong', '厦门': 'fujian', '福州': 'fujian', '济南': 'shandong',
    '青岛': 'shandong', '郑州': 'henan', '沈阳': 'liaoning', '大连': 'liaoning',
    '长春': 'jilin', '哈尔滨': 'heilongjiang', '石家庄': 'hebei', '太原': 'shanxi',
    '呼和浩特': 'neimenggu', '乌鲁木齐': 'xinjiang', '南宁': 'guangxi',
    '桂林': 'guangxi', '台北': 'taiwan'
  };

  function detectLocation() {
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    var city = TZ_CITY[tz] || '上海';
    updateLocation(city);
    if (CITY_REGION[city]) { state.regionId = CITY_REGION[city]; }
  }

  /* ---------------- 首页视频素材位 ---------------- */
  function initHeroMedia() {
    var media = $('#hero-media');
    if (!media) { return; }
    var video = media.querySelector('video');
    var img = media.querySelector('img');
    if (video) {
      var ok = function () { media.classList.add('is-ready'); };
      video.addEventListener('loadeddata', ok);
      if (video.readyState >= 2) { ok(); }
      var p = video.play();
      if (p && p.catch) { p.catch(function () {}); }
    } else if (img) {
      if (img.complete) { media.classList.add('is-ready'); }
      else { img.addEventListener('load', function () { media.classList.add('is-ready'); }); }
    }
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindHub() {
    var recordBtn = $('#hub-record');
    if (recordBtn) {
      recordBtn.addEventListener('click', function () { openCheckinModal(state.regionId); });
    }
    var search = $('#hub-search-input');
    var clear = $('#hub-search-clear');
    if (search) {
      var mobileSearchQuery = window.matchMedia('(max-width: 980px)');
      var syncSearchPlaceholder = function () {
        search.placeholder = mobileSearchQuery.matches ? '搜索城市、地标' : '搜索城市、地标或名人足迹';
      };
      syncSearchPlaceholder();
      if (mobileSearchQuery.addEventListener) { mobileSearchQuery.addEventListener('change', syncSearchPlaceholder); }
      search.addEventListener('input', function () {
        state.hubSearch = search.value;
        if (clear) { clear.hidden = !search.value; }
        applyHubFilter();
      });
    }
    if (clear) {
      clear.addEventListener('click', function () {
        search.value = '';
        state.hubSearch = '';
        clear.hidden = true;
        applyHubFilter();
      });
    }

    var filters = $('#hub-filters');
    if (filters) {
      filters.addEventListener('click', function (e) {
        var btn = e.target.closest('.hub-filter');
        if (!btn) { return; }
        state.hubFilter = btn.dataset.filter;
        $$('.hub-filter', filters).forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        applyHubFilter();
      });
    }

    var mapWrap = $('#china-map-wrap');
    var mapPointers = {};
    var pinch = null;

    function pointerDistance() {
      var ids = Object.keys(mapPointers);
      if (ids.length < 2) { return 0; }
      var a = mapPointers[ids[0]], b = mapPointers[ids[1]];
      return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
    }

    function beginPinch() {
      if (!pinch && Object.keys(mapPointers).length === 2) {
        pinch = { dist: pointerDistance(), scale: mapView.scale };
      }
    }

    var flightBird = $('#flight-bird');
    if (flightBird) {
      flightBird.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (!state.birdName) {
          toast('先选一只飞鸟，再按住它起飞');
          setScene('bird');
          return;
        }
        try { flightBird.setPointerCapture(e.pointerId); } catch (err) {}
        flight.pointerId = e.pointerId;
        startCharging();
      });
      flightBird.addEventListener('keydown', function (e) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!state.birdName) { setScene('bird'); return; }
          startCharging();
          setTimeout(function () { if (flight.active) { finishCharging(); } }, 1500);
        }
      });
      flightBird.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }

    if (mapWrap) {
      mapWrap.addEventListener('pointerdown', function (e) {
        mapPointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        beginPinch();
      });
      window.addEventListener('pointermove', function (e) {
        if (!mapPointers[e.pointerId]) { return; }
        mapPointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (!pinch) { return; }
        var d = pointerDistance();
        if (d < 8 || pinch.dist < 8) { return; }
        var mid = clientToMap(e.clientX, e.clientY);
        if (mid) { setMapZoom(pinch.scale * d / pinch.dist, mid); }
        e.preventDefault();
      });
    }

    window.addEventListener('pointerup', function (e) {
      delete mapPointers[e.pointerId];
      pinch = null;
      if (flight.active && e.pointerId === flight.pointerId) { finishCharging(); }
    });
    window.addEventListener('pointercancel', function (e) {
      delete mapPointers[e.pointerId];
      pinch = null;
      if (flight.active) { finishCharging(); }
    });
    window.addEventListener('blur', function () {
      if (flight.active) { finishCharging(); }
    });

    if (mapWrap) {
      mapWrap.addEventListener('wheel', function (e) {
        e.preventDefault();
        var cursor = clientToMap(e.clientX, e.clientY);
        var focus = cursor || ((flight.active && flight.pos) ? flight.pos : birdPos);
        var next = mapView.scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2);
        setMapZoom(next, focus);
      }, { passive: false });
    }
    var zoomIn = $('#map-zoom-in');
    if (zoomIn) {
      zoomIn.addEventListener('click', function () {
        if (hubGlobe) { hubGlobe.zoom(1.35); return; }
        var focus = (flight.active && flight.pos) ? flight.pos : birdPos;
        setMapZoom(mapView.scale * 1.35, focus);
      });
    }
    var zoomOut = $('#map-zoom-out');
    if (zoomOut) {
      zoomOut.addEventListener('click', function () {
        if (hubGlobe) { hubGlobe.zoom(1 / 1.35); return; }
        var focus = (flight.active && flight.pos) ? flight.pos : birdPos;
        setMapZoom(mapView.scale / 1.35, focus);
      });
    }
    var zoomReset = $('#map-zoom-reset');
    if (zoomReset) {
      zoomReset.addEventListener('click', function () {
        if (hubGlobe) { hubGlobe.resetView(); return; }
        resetMapView();
      });
    }

    var panelToggle = $('#hub-panel-toggle');
    if (panelToggle) {
      panelToggle.addEventListener('click', function () {
        var scene = $('#scene-china');
        var open = scene.classList.toggle('is-panel-open');
        panelToggle.textContent = open ? '收起面板' : '面板';
      });
    }
    var stripToggle = $('#hub-strip-toggle');
    if (stripToggle) {
      stripToggle.addEventListener('click', function () {
        var scene = $('#scene-china');
        var strip = scene.querySelector('.hub-strip');
        var open = strip.classList.toggle('is-strip-open');
        scene.classList.toggle('is-strip-open', open);
        stripToggle.textContent = open ? '收起城市' : '展开城市';
      });
    }

    var goTravel = $('#hub-go-travel');
    if (goTravel) { goTravel.addEventListener('click', function () { setScene('travel'); }); }

    var feed = $('#hub-feed');
    var celebs = $('#hub-celeb-list');
    [feed, celebs].forEach(function (box) {
      if (!box) { return; }
      box.addEventListener('click', function (e) {
        if (e.target.closest('[data-friend]')) { return; }
        var btn = e.target.closest('[data-city]');
        if (btn) { openCityDrawer(btn.dataset.city); }
      });
    });
  }

  function bindDrawer() {
    var drawer = $('#city-drawer');
    if (!drawer) { return; }
    drawer.addEventListener('click', function (e) {
      if (e.target === drawer) { closeCityDrawer(); return; }
      var closeBtn = e.target.closest('#drawer-close');
      if (closeBtn) { closeCityDrawer(); return; }
      var joinBtn = e.target.closest('[data-join-plan]');
      if (joinBtn) {
        requestJoin(joinBtn.dataset.joinPlan);
        return;
      }
      var saveCulture = e.target.closest('[data-save-culture]');
      if (saveCulture) {
        var parts = String(saveCulture.dataset.saveCulture).split(':');
        var cityId = parts[0];
        var rr = REGION_MAP[cityId];
        var l = rr && rr.landmarks ? rr.landmarks[parseInt(parts[1], 10)] : null;
        if (l) {
          var key = cultureKey(cityId, l.name);
          var at = store.trips.cultureSaved.indexOf(key);
          if (at >= 0) { store.trips.cultureSaved.splice(at, 1); toast('已取消收藏「' + l.name + '」'); }
          else { store.trips.cultureSaved.push(key); toast('已收藏「' + l.name + '」· 可加入计划'); }
          saveStore();
          refreshDrawer();
        }
        return;
      }
      var followBtn = e.target.closest('[data-follow-person]');
      if (followBtn) {
        var fid = followBtn.dataset.followPerson;
        var fi = store.social.follows.indexOf(fid);
        if (fi >= 0) { store.social.follows.splice(fi, 1); toast('已取消关注人物'); }
        else { store.social.follows.push(fid); toast('已关注人物 · 主题路线已保存'); }
        saveStore();
        refreshDrawer();
        return;
      }
      var routeSave = e.target.closest('[data-route-save]');
      if (routeSave) {
        var rid = routeSave.dataset.routeSave;
        var person = SOCIAL.celebrities[rid];
        var route = person && person.route && person.route.length ? person.route : [rid];
        var added = 0;
        route.forEach(function (id) {
          if (REGION_MAP[id] && store.trips.wishlist.indexOf(id) < 0) { store.trips.wishlist.push(id); added++; }
        });
        saveStore();
        toast(added ? ('已把 ' + added + ' 座主题路线城市加入想去') : '主题路线城市已在想去清单里');
        refreshDrawer();
        return;
      }
      var planCity = e.target.closest('[data-plan-city]');
      if (planCity) {
        openPlanModal(planCity.dataset.planCity);
        return;
      }
      var routeCity = e.target.closest('[data-city]');
      if (routeCity) {
        openCityDrawer(routeCity.dataset.city);
        return;
      }
      var actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        var act = actBtn.dataset.act;
        var id = state.drawerRegionId;
        if (act === 'wish') {
          if (inWishlist(id)) {
            store.trips.wishlist = store.trips.wishlist.filter(function (x) { return x !== id; });
            toast('已从想去清单移除');
          } else {
            store.trips.wishlist.push(id);
            bumpDaily('wish');
            toast('已加入想去 · 可在「我的旅程」查看');
          }
          saveStore();
          refreshDrawer();
          if (state.scene === 'trips') { renderTrips(); }
        } else if (act === 'plan') {
          openPlanModal(id);
        } else if (act === 'post') {
          openPostModal(id);
        } else if (act === 'checkin') {
          openCheckinModal(id);
        } else if (act === 'roam') {
          startRoam(id);
        } else if (act === 'share') {
          closeCityDrawer();
          openInviteComposer({ mode: 'card', cityId: id });
        } else if (act === 'travel') {
          closeCityDrawer();
          setScene('travel');
        }
        return;
      }
    });

    var scrim = $('#drawer-scrim');
    if (scrim) { scrim.addEventListener('click', closeCityDrawer); }
  }

  function bindEncounter() {
    var stop = $('#encounter-stop');
    var save = $('#encounter-save');
    var cont = $('#encounter-continue');
    if (stop) {
      stop.addEventListener('click', function () {
        var id = state.encounterCity;
        closeEncounter();
        openCityDrawer(id);
      });
    }
    if (save) {
      save.addEventListener('click', function () {
        var id = state.encounterCity;
        if (!inWishlist(id)) { store.trips.wishlist.push(id); saveStore(); }
        toast('已收藏 ' + (REGION_MAP[id] || {}).name + ' · 可在「我的旅程」查看');
        closeEncounter();
        openCityDrawer(id);
      });
    }
    if (cont) {
      cont.addEventListener('click', function () {
        state.continuing = true;
        state.flightLeft -= 1;
        var from = state.encounterCity;
        closeEncounter();
        clearFlightTrail();
        placeBirdAt(from);
        updateFlightHint();
        if (state.flightLeft <= 0) {
          toast('这次先飞到这里');
          openCityDrawer(from);
          return;
        }
        toast('按住地图上的小飞鸟，再飞一段');
      });
    }
  }

  function bindTravel() {
    var fbWeek = $('#friend-birds-week');
    if (fbWeek) {
      fbWeek.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-greet-bird]');
        if (btn) { greetFriendBird(btn.dataset.greetBird); }
      });
    }
    var filters = $('#travel-filters');
    if (filters) {
      filters.addEventListener('click', function (e) {
        var btn = e.target.closest('.seg-btn');
        if (!btn) { return; }
        state.travelFilter = btn.dataset.filter;
        $$('.seg-btn', filters).forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        renderTravel();
      });
    }
    var compose = $('#travel-compose');
    if (compose) { compose.addEventListener('click', function () { openPostModal(state.regionId); }); }

    var feed = $('#travel-feed');
    if (feed) {
      feed.addEventListener('click', function (e) {
        if (e.target.closest('[data-friend]')) { return; }
        var like = e.target.closest('[data-like]');
        if (like) { toggleLike(like.dataset.like, like); return; }
        var cmt = e.target.closest('[data-comments]');
        if (cmt) {
          var pid = cmt.dataset.comments;
          var box = document.querySelector('[data-comment-box="' + pid + '"]');
          if (box) {
            box.hidden = !box.hidden;
            if (!box.hidden) { loadRemoteComments(pid); }
          }
          return;
        }
        var reply = e.target.closest('[data-comment-reply]');
        if (reply) {
          beginReply(reply.dataset.commentPost, reply.dataset.commentReply);
          return;
        }
        var cancel = e.target.closest('[data-reply-cancel]');
        if (cancel) {
          cancelReply(cancel.dataset.replyCancel);
          return;
        }
        var more = e.target.closest('[data-comments-more]');
        if (more) {
          var mpid = more.dataset.commentsMore;
          var mpost = findPost(mpid);
          commentVisible[mpid] = (commentVisible[mpid] || 5) + 10;
          if (mpost) { paintComments(mpid, mpost); }
          return;
        }
        var send = e.target.closest('[data-comment-send]');
        if (send) {
          var pid = send.dataset.commentSend;
          var input = document.querySelector('[data-comment-input="' + pid + '"]');
          if (input) { sendComment(pid, input); }
          return;
        }
        var city = e.target.closest('[data-city]');
        if (city) { openCityDrawer(city.dataset.city); }
      });
      feed.addEventListener('keydown', function (e) {
        var input = e.target.closest('[data-comment-input]');
        if (input && e.key === 'Enter') {
          e.preventDefault();
          sendComment(input.dataset.commentInput, input);
        }
      });
    }
  }

  function bindTrips() {
    var tabs = $('#trips-tabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var btn = e.target.closest('.seg-btn');
        if (!btn) { return; }
        state.tripsTab = btn.dataset.tab;
        renderTrips();
      });
    }
    var newPlan = $('#trips-new-plan');
    if (newPlan) { newPlan.addEventListener('click', function () { openPlanModal(state.regionId); }); }
    var checkin = $('#trips-checkin');
    if (checkin) { checkin.addEventListener('click', function () { openCheckinModal(state.regionId); }); }

    var play = $('#trip-play');
    if (play) { play.addEventListener('click', toggleReplay); }
    var reset = $('#trip-reset');
    if (reset) {
      reset.addEventListener('click', function () {
        stopReplay();
        state.replayIndex = 0;
        renderTripReplay();
      });
    }
    var slider = $('#trip-slider');
    if (slider) {
      slider.addEventListener('input', function () {
        stopReplay();
        state.replayIndex = parseInt(slider.value, 10) || 0;
        renderTripReplay();
      });
    }
    var year = $('#trip-year');
    if (year) {
      year.addEventListener('change', function () {
        stopReplay();
        state.replayYear = year.value;
        state.replayIndex = 0;
        renderTripReplay();
      });
    }

    var panel = $('#trips-panel');
    if (panel) {
      panel.addEventListener('click', function (e) {
        if (e.target.closest('[data-friend]')) { return; }
        var join = e.target.closest('[data-join-plan]');
        if (join) { requestJoin(join.dataset.joinPlan); return; }
        var edit = e.target.closest('[data-edit-checkin]');
        if (edit) {
          var ck = store.trips.checkins.filter(function (c) { return c.id === edit.dataset.editCheckin; })[0];
          if (ck) { openCheckinModal(ck.cityId, ck.id); }
          return;
        }
        var city = e.target.closest('[data-city]');
        if (city) { openCityDrawer(city.dataset.city); return; }
        var rw = e.target.closest('[data-remove-wish]');
        if (rw) {
          store.trips.wishlist = store.trips.wishlist.filter(function (x) { return x !== rw.dataset.removeWish; });
          saveStore(); renderTrips(); return;
        }
        var rp = e.target.closest('[data-remove-plan]');
        if (rp) {
          store.trips.plans = store.trips.plans.filter(function (x) { return x.id !== rp.dataset.removePlan; });
          saveStore(); renderTrips(); return;
        }
        var rc = e.target.closest('[data-remove-checkin]');
        if (rc) {
          store.trips.checkins = store.trips.checkins.filter(function (x) { return x.id !== rc.dataset.removeCheckin; });
          saveStore(); renderTrips(); return;
        }
        var gm = e.target.closest('[data-goto-map]');
        if (gm) { setScene('china'); return; }
        var gc = e.target.closest('[data-goto-checkin]');
        if (gc) { openCheckinModal(state.regionId); }
      });
      panel.addEventListener('change', function (e) {
        if (e.target.id === 'trip-budget-city') { state.budgetCity = e.target.value; renderTrips(); return; }
        if (e.target.id === 'trip-budget-days') {
          state.budgetDays = Math.max(1, Math.min(14, parseInt(e.target.value, 10) || 3));
          renderTrips();
          return;
        }
        var bcity = e.target.closest('#buddy-city-filter');
        if (bcity) { state.buddyCity = bcity.value; renderTrips(); return; }
        var bmonth = e.target.closest('#buddy-month-filter');
        if (bmonth) { state.buddyMonth = bmonth.value; renderTrips(); }
      });
    }
  }

  function openMedalDetail(cityId, kind) {
    var r = REGION_MAP[cityId];
    if (!r) { return; }
    var meta = BADGE_META[kind] || { label: '勋章', short: '章', empty: '未获得' };
    var earned = hasBadge(kind, cityId);
    var art = badgeArt(cityId);
    var figure = $('#medal-detail-figure');
    if (figure) {
      figure.innerHTML = art
        ? '<img src="' + art + '" alt="' + escapeHTML(r.name + ' ' + meta.label) + '">'
        : '<span class="cabinet-medal" style="--accent:' + r.theme.accent + ';--soft:' + r.theme.soft + '">' +
          '<span class="cabinet-flower">' + flowerMini(r) + '</span><b>' + r.short + '</b></span>';
    }
    var nameEl = $('#medal-detail-name');
    if (nameEl) { nameEl.textContent = r.name; }
    var kindEl = $('#medal-detail-kind');
    if (kindEl) { kindEl.textContent = meta.label + ' · ' + r.en; }
    var stateEl = $('#medal-detail-state');
    if (stateEl) { stateEl.textContent = earned ? '已获得' : '未获得'; }
    var detail = $('#medal-detail');
    if (detail) { detail.classList.toggle('is-locked', !earned); }
    var modal = $('#medal-modal');
    if (modal) { modal.hidden = false; }
  }

  function closeMedalDetail() {
    var modal = $('#medal-modal');
    if (modal) { modal.hidden = true; }
  }

  function bindCabinet() {
    var tabs = $('#cabinet-tabs');
    if (tabs) {
      tabs.addEventListener('click', function (e) {
        var btn = e.target.closest('.seg-btn');
        if (!btn) { return; }
        state.cabinetKind = btn.dataset.kind;
        renderCabinet();
      });
    }
    var grid = $('#cabinet-grid');
    if (grid) {
      grid.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-badge-city]');
        if (!btn) { return; }
        openMedalDetail(btn.dataset.badgeCity, btn.dataset.badgeKind);
      });
    }

    var medalModal = $('#medal-modal');
    if (medalModal) {
      medalModal.addEventListener('click', function (e) {
        if (e.target === medalModal || e.target.closest('#medal-detail-close')) {
          closeMedalDetail();
        }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeMedalDetail(); }
    });
  }

  function bindHome() {
    var sw = $('#home-switch-bird');
    if (sw) { sw.addEventListener('click', function () { setScene('bird'); }); }
    var cab = $('#home-to-cabinet');
    if (cab) { cab.addEventListener('click', function () { setScene('cabinet'); }); }
    var wallet = $('#tb-wallet');
    if (wallet) {
      wallet.addEventListener('click', function () {
        setScene('home');
        setTimeout(function () {
          var game = $('#nest-game');
          if (game) { game.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        }, 80);
      });
    }
    var game = $('#nest-game');
    if (game) {
      game.addEventListener('click', function (e) {
        var claim = e.target.closest('[data-claim-task]');
        if (claim) { claimDaily(claim.dataset.claimTask); return; }
        if (e.target.closest('#nest-hunt-btn')) { openHunt(); return; }
        if (e.target.closest('[data-goto-travel]')) { setScene('travel'); return; }
        var outfit = e.target.closest('[data-nest-outfit]');
        if (outfit) { toggleAccessory(outfit.dataset.nestOutfit); return; }
      });
    }

    var bird = $('#home-bird');
    if (bird) {
      bird.addEventListener('click', function (e) {
        if (e.target.closest('[data-act="switch"]')) { setScene('bird'); return; }
        var chip = e.target.closest('[data-decor]');
        if (chip) {
          var d = DECOR.filter(function (x) { return x.id === chip.dataset.decor; })[0];
          if (!d) { return; }
          if (!decorUnlocked(d)) {
            toast('记录 ' + ((REGION_MAP[d.cityId] || {}).name || '对应城市') + ' 后解锁「' + d.name + '」');
            return;
          }
          store.profile.decor = store.profile.decor === d.id ? '' : d.id;
          saveStore();
          renderHome();
          toast(store.profile.decor ? ('已换上 · ' + d.name) : '已收起当前装扮');
        }
      });
    }

    ['#home-recent', '#home-bottles'].forEach(function (sel) {
      var box = $(sel);
      if (!box) { return; }
      box.addEventListener('click', function (e) {
        var city = e.target.closest('[data-city]');
        if (city) { openCityDrawer(city.dataset.city); }
      });
    });
  }

  function bindModals() {
    $$('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeAllModals(); });
    });
    ['post-modal', 'plan-modal', 'checkin-modal', 'friend-modal', 'hunt-modal', 'invite-modal', 'friend-invite-modal', 'buddy-detail-modal', 'account-modal'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', function (e) {
          if (e.target === el) { closeAllModals(); }
        });
      }
    });
    var postBtn = $('#post-submit');
    if (postBtn) { postBtn.addEventListener('click', submitPost); }
    var planBtn = $('#plan-submit');
    if (planBtn) { planBtn.addEventListener('click', submitPlan); }
    var checkinBtn = $('#checkin-submit');
    if (checkinBtn) { checkinBtn.addEventListener('click', submitCheckin); }

    var priv = $('#checkin-privacy');
    if (priv) { priv.addEventListener('change', updateCheckinShareState); }
    var ccity = $('#checkin-city');
    if (ccity) { ccity.addEventListener('change', updateCheckinPreview); }

    var friendModal = $('#friend-modal');
    if (friendModal) {
      friendModal.addEventListener('click', function (e) {
        var close = e.target.closest('[data-close-friend]');
        if (close) { closeAllModals(); return; }
        var join = e.target.closest('[data-join-plan]');
        if (join) { requestJoin(join.dataset.joinPlan); return; }
        var city = e.target.closest('[data-city]');
        if (city) { closeAllModals(); openCityDrawer(city.dataset.city); return; }
        var fcity = e.target.closest('[data-friend-city]');
        if (fcity) { closeAllModals(); openCityDrawer(fcity.dataset.friendCity); }
      });
    }
  }

  function bindBottle() {
    var close = $('#bottle-close');
    var stay = $('#bottle-stay');
    if (close) { close.addEventListener('click', closeBottleModal); }
    if (stay) { stay.addEventListener('click', closeBottleModal); }
    var nest = $('#bottle-nest');
    if (nest) {
      nest.addEventListener('click', function () {
        closeBottleModal();
        state.regionId = state.bottleRegionId;
        setScene('nest');
      });
    }
    var map = $('#bottle-map');
    if (map) {
      map.addEventListener('click', function () {
        closeBottleModal();
        setScene('china');
      });
    }
    var replyBtn = $('#bottle-reply-btn');
    if (replyBtn) {
      replyBtn.addEventListener('click', function () {
        var input = $('#bottle-reply');
        var text = (input.value || '').trim();
        if (!text) { toast('写一句祝福再寄回吧'); input.focus(); return; }
        store.social.replies[state.bottleRegionId] = text;
        saveStore();
        input.value = '';
        toast('祝福已经寄回给 ' + ((REGION_MAP[state.bottleRegionId] || {}).friend || {}).name);
      });
    }
    var modal = $('#bottle-modal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) { closeBottleModal(); }
      });
    }
  }

  function bindNav() {
    $$('.nav-link').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.dataset.tab;
        if (tab) { setScene(tab); }
      });
    });
    var brand = $('#brand-home');
    if (brand) {
      brand.addEventListener('click', function (e) {
        e.preventDefault();
        setScene('hero');
      });
    }
    var start = $('#btn-start');
    if (start) { start.addEventListener('click', function () { setScene('bird'); }); }
    var heroMap = $('#btn-hero-map');
    if (heroMap) { heroMap.addEventListener('click', function () { setScene('china'); }); }
    var backMap = $('#bird-back-map');
    if (backMap) { backMap.addEventListener('click', function () { setScene('china'); }); }

    var next = $('#btn-world-next');
    if (next) { next.addEventListener('click', function () { if (window.Explore) { Explore.next(); } }); }
    var expMap = $('#btn-explore-map');
    if (expMap) { expMap.addEventListener('click', function () { setScene('china'); }); }
    var expTravel = $('#btn-explore-travel');
    if (expTravel) { expTravel.addEventListener('click', function () { setScene('china'); toast('在地图上挑一座新的城市'); }); }
    var nestGround = $('#btn-nest-ground');
    if (nestGround) { nestGround.addEventListener('click', function () { setScene('explore'); }); }
    var nestMap = $('#btn-nest-map');
    if (nestMap) { nestMap.addEventListener('click', function () { setScene('china'); }); }
  }

  function bindBirdChooser() {
    pickerNameInput = $('#bird-name-input');
    if (pickerNameInput) {
      pickerNameInput.addEventListener('input', function () { revealPickerEntry(); });
      pickerNameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { confirmBird(); }
      });
    }
    var confirm = $('#confirm-bird');
    if (confirm) { confirm.addEventListener('click', confirmBird); }
  }

  /* =========================================================
     邀请好友 · 城市徽章 / 旅行明信片（纯前端分享）
     链接格式：?share=<base64url(JSON)>
     ========================================================= */
  var SHARE_EXPR = {
    bluejay: [['idle', '安静'], ['blink', '眨眼'], ['happy', '开心'], ['kiss', '亲亲'], ['flap', '振翅']],
    macaw: [['cheer', '欢呼'], ['curious', '好奇'], ['surprise', '惊喜']],
    owl: [['doze', '打盹'], ['think', '思考'], ['shy', '害羞']],
    yellow_parrot: [['laugh', '大笑'], ['dance', '跳舞'], ['love', '比心']]
  };
  var SHARE_KIND_LABEL = { explore: '探索勋章', visit: '到访勋章', gift: '赠予勋章' };

  function b64uEncode(str) {
    var b = btoa(unescape(encodeURIComponent(str)));
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64uDecode(str) {
    var s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) { s += '='; }
    return decodeURIComponent(escape(atob(s)));
  }

  function shareId(prefix) {
    return (prefix || 's') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  }

  function shareNow() { return Math.floor(Date.now() / 1000); }

  function shareDate(ts) {
    var d = new Date((Number(ts) || shareNow()) * 1000);
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
  }

  function mySignName() {
    return String(state.birdName || '').trim() || '一只旅行飞鸟';
  }

  function myUid() {
    if (!store.profile.uid) {
      store.profile.uid = 'tb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      saveStore();
    }
    return store.profile.uid;
  }

  function makeShareUrl(payload) {
    return location.origin + location.pathname + '?share=' + b64uEncode(JSON.stringify(payload));
  }

  function readShareFromUrl() {
    try {
      var q = location.search || '';
      var m = /[?&](?:share|inv)=([^&]+)/.exec(q);
      if (!m) { return null; }
      var data = JSON.parse(b64uDecode(m[1]));
      if (!data || (data.t !== 'b' && data.t !== 'p' && data.t !== 'f')) { return null; }
      return data;
    } catch (e) { return null; }
  }

  function normalizeShare(data) {
    var cityId = REGION_MAP[data.c] ? data.c : (REGIONS[0] && REGIONS[0].id);
    return {
      id: String(data.i || ('in' + (data.ts || shareNow()))),
      kind: data.t === 'p' ? 'card' : 'badge',
      from: String(data.f || '一位朋友').slice(0, 20),
      cityId: cityId,
      badgeKind: SHARE_KIND_LABEL[data.k] ? data.k : 'gift',
      place: data.p ? String(data.p).slice(0, 30) : '',
      birdType: TYPES[data.b] ? data.b : 'bluejay',
      expr: data.e ? String(data.e).slice(0, 16) : '',
      ts: Number(data.ts) || shareNow(),
      replyTo: data.r ? String(data.r) : '',
      accepted: false
    };
  }

  function cityArt(cityId) {
    var a = window.TB_ASSETS || {};
    return (a.cities && a.cities[cityId]) || '';
  }

  function cardExprPath(type, key) {
    if (type === 'bluejay') { return 'hero/assets/bird-' + key + '.webp?v=9'; }
    var list = SHARE_EXPR[type];
    if (!list) { return 'hero/assets/bird-' + key + '.webp?v=9'; }
    var ok = list.some(function (f) { return f[0] === key; });
    if (!ok) { key = list[0][0]; }
    return 'assets/expressions/' + type + '-' + key + '.webp?v=4';
  }

  // 卡片平时显示静态首帧；点击时播放该鸟的主表情动画（动画 WebP）
  var CARD_ANIM = { bluejay: 'happy', macaw: 'cheer', owl: 'doze', yellow_parrot: 'laugh' };
  var CARD_ANIM_MS = { bluejay: 1920, macaw: 2950, owl: 3900, yellow_parrot: 3250 };
  // 各表情动画实际时长（毫秒），播完回静态首帧
  var CARD_EXPR_MS = {
    idle: 3700, blink: 2700, happy: 3330, kiss: 2910, flap: 2910,
    cheer: 2960, curious: 3680, surprise: 3200, angry: 3200,
    doze: 3920, think: 3760, shy: 3520, map: 4160,
    laugh: 3200, dance: 3920, love: 3200, sneeze: 2960
  };

  function cardStillPath(type, key) {
    if (type === 'bluejay' || !SHARE_EXPR[type]) { return 'hero/assets/bird-' + key + '-still.webp?v=2'; }
    return 'assets/expressions/' + type + '-' + key + '-still.webp?v=2';
  }

  function copyShareText(text, done) {
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else {
      fallback();
    }
  }

  /* ---------- 收到的邀请 → 好朋鸟圈子 ---------- */
  function rememberShare(rec, accepted) {
    if (!Array.isArray(store.social.invites)) { store.social.invites = []; }
    var hit = store.social.invites.filter(function (x) { return x.id === rec.id; })[0];
    if (hit) {
      if (accepted) { hit.accepted = true; }
      return hit;
    }
    rec.accepted = !!accepted;
    store.social.invites.unshift(rec);
    if (store.social.invites.length > 30) { store.social.invites.length = 30; }
    return rec;
  }

  function normalizeFriendShare(data) {
    data = data || {};
    var cityId = REGION_MAP[data.c] ? data.c : (REGIONS[0] && REGIONS[0].id);
    return {
      id: String(data.i || ('fr' + (data.ts || shareNow()))),
      from: String(data.f || '一位朋友').slice(0, 20),
      cityId: cityId,
      birdType: TYPES[data.b] ? data.b : 'bluejay',
      birdName: data.n ? String(data.n).slice(0, 16) : '',
      message: data.m ? String(data.m).slice(0, 60) : '',
      badgeCity: REGION_MAP[data.g] ? data.g : '',
      badgeKind: SHARE_KIND_LABEL[data.k] ? data.k : '',
      uid: data.u ? String(data.u) : '',
      ts: Number(data.ts) || shareNow()
    };
  }

  function grantShareBadge(rec) {
    if (rec.kind !== 'badge' || !REGION_MAP[rec.cityId]) { return false; }
    if (store.badges.gift.indexOf(rec.cityId) >= 0) { return false; }
    store.badges.gift.push(rec.cityId);
    return true;
  }

  /* =========================================================
     好朋鸟 · 邀请 / 申请 / 好友详情（真实云端数据）
     ========================================================= */
  function requestById(id) {
    var list = (store.social.friendRequests || []);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) { return list[i]; }
    }
    return null;
  }

  function friendPerson(req) {
    var f = SOCIAL.friendMap[req.fromId] || {};
    var b = f.bird || {};
    return {
      name: f.name || req.name || '朋友',
      cityId: f.cityId || req.cityId || (REGIONS[0] && REGIONS[0].id),
      birdType: b.type || req.birdType || 'bluejay',
      birdName: b.name || req.birdName || '小鸟',
      initial: f.initial || req.initial || (req.name || '友').slice(0, 1),
      color: f.color || req.color || '#5c6ac4',
      mood: b.mood || '正在路上',
      weekCities: (b.weekCities || []).slice(),
      bio: f.bio || ''
    };
  }

  function friendAnimHTML(person, alt) {
    var type = TYPES[person.birdType] ? person.birdType : 'bluejay';
    return '<img src="' + cardExprPath(type, 'idle') + '" alt="' + escapeHTML(alt || person.birdName || '小鸟') + '" loading="lazy" decoding="async">';
  }

  function approvedFriendIds() {
    var out = {};
    (store.social.friendRequests || []).forEach(function (r) {
      if (r.status === 'accepted') { out[r.fromId] = 1; }
    });
    return out;
  }

  function friendCityName(id) {
    return (REGION_MAP[id] || {}).name || '远方';
  }

  function friendReqCardHTML(req, accepted) {
    var person = friendPerson(req);
    var city = friendCityName(person.cityId);
    var when = shareDate(accepted ? (req.acceptedAt || req.ts) : req.ts);
    var msg = req.message ? '<p class="friend-req-msg">“' + escapeHTML(req.message) + '”</p>' : '';
    if (accepted) {
      return '<article class="friend-req-card is-approved">' +
        '<span class="friend-req-avatar">' + friendAnimHTML(person) + '<i class="fra-check">✓</i></span>' +
        '<div class="friend-req-copy">' +
        '<div class="friend-req-name"><b>' + escapeHTML(person.name) + '</b><em>好朋鸟</em></div>' +
        '<span class="friend-req-meta">来自 ' + escapeHTML(city) + ' · ' + when + ' 通过</span>' +
        '<p class="friend-req-note">已成为好朋鸟，可以互相看到动态</p></div>' +
        '<div class="friend-req-actions"><button class="is-approve" data-buddy-open="' + escapeHTML(req.id) + '" type="button">看看 TA 的小鸟</button>' +
        '<button class="fra-link" data-buddy-open="' + escapeHTML(req.id) + '" type="button">TA 的城市足迹 →</button></div>' +
        '</article>';
    }
    return '<article class="friend-req-card">' +
      '<span class="friend-req-avatar">' + friendAnimHTML(person) + '</span>' +
      '<div class="friend-req-copy">' +
      '<div class="friend-req-name"><b>' + escapeHTML(person.name) + '</b></div>' +
      '<span class="friend-req-meta">来自 ' + escapeHTML(city) + ' · ' + when + ' 申请</span>' +
      msg + '</div>' +
      '<div class="friend-req-actions">' +
      '<button class="is-approve" data-friend-approve="' + escapeHTML(req.id) + '" type="button">通过</button>' +
      '<button data-friend-ignore="' + escapeHTML(req.id) + '" type="button">忽略</button>' +
      '</div></article>';
  }

  function renderFriendHub() {
    var wrap = $('#friend-hub');
    if (!wrap) { return; }
    var list = (store.social.friendRequests || []).filter(function (r) { return r.status !== 'ignored'; });
    var pending = list.filter(function (r) { return r.status === 'pending'; }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    var accepted = list.filter(function (r) { return r.status === 'accepted'; }).sort(function (a, b) { return (b.acceptedAt || b.ts || 0) - (a.acceptedAt || a.ts || 0); });
    var tab = state.friendTab === 'accepted' ? 'accepted' : 'pending';
    state.friendTab = tab;
    var invite = store.social.friendInvite;
    var inviteState = pending.length ? pending.length + ' 条新申请' : (invite ? '已发链接' : '未邀请');
    var cards = '<button class="friend-invite-card" data-friend-invite type="button">' +
      '<span class="fic-state">' + escapeHTML(inviteState) + '</span>' +
      '<span class="fic-plus" aria-hidden="true">＋</span>' +
      '<b>邀请朋友成为好朋鸟</b>' +
      '<small>分享链接，对方点开就能看到你的小鸟</small>' +
      '</button>';
    var current = tab === 'accepted' ? accepted : pending;
    if (current.length) {
      cards += current.map(function (r) { return friendReqCardHTML(r, tab === 'accepted'); }).join('');
    } else {
      cards += '<div class="friend-hub-empty">' + (tab === 'accepted'
        ? '还没有通过的好朋鸟。通过一条申请后，就能在这里看到 TA 的小鸟和动态。'
        : '暂时没有待处理的申请。把邀请链接分享给朋友，等 TA 来申请吧。') + '</div>';
    }
    var outgoing = (store.social.outgoingFriendRequests || []).filter(function (r) { return r.status !== 'accepted'; }).slice(0, 2);
    var outgoingHTML = outgoing.length ? '<div class="friend-outgoing"><span class="fo-label">我发出的申请</span>' +
      outgoing.map(function (r) {
        var st = r.status === 'ignored' ? '对方暂未回应' : '等待对方确认';
        return '<span class="fo-item"><b>' + escapeHTML(r.toName || '朋友') + '</b> · ' + escapeHTML(st) + '</span>';
      }).join('') + '</div>' : '';
    wrap.innerHTML = '<div class="friend-hub-head"><div class="friend-hub-title">' +
      '<span class="eyebrow">GOOD FRIENDS · 好朋鸟</span><h2>好朋鸟</h2>' +
      '<p>通过申请后，你们可以互相看到对方的小鸟和旅行动态。</p></div>' +
      '<button class="friend-request-entry" data-friend-request-entry type="button">申请' +
      (pending.length ? '<em>' + pending.length + '</em>' : '') + '</button></div>' +
      '<div class="friend-hub-tabs" role="group" aria-label="好朋鸟筛选">' +
      '<button class="' + (tab === 'pending' ? 'is-active' : '') + '" data-friend-tab="pending" type="button">待处理<em>' + pending.length + '</em></button>' +
      '<button class="' + (tab === 'accepted' ? 'is-active' : '') + '" data-friend-tab="accepted" type="button">已通过<em>' + accepted.length + '</em></button>' +
      '</div><div class="friend-hub-grid">' + cards + '</div>' + outgoingHTML;
  }

  function respondFriendRequest(id, accept) {
    var req = requestById(id);
    if (!req) { return; }
    if (req.remote && window.TB_SYNC) {
      window.TB_SYNC.respondFriend(id, accept);
      return;
    }
    req.status = accept ? 'accepted' : 'ignored';
    if (accept) { req.acceptedAt = shareNow(); }
    saveStore();
    renderTravel();
    toast(accept ? '已通过，你们现在可以互相看到动态了' : '已忽略，对方侧会显示「对方暂未回应」');
  }

  /* ---------- 邀请好朋鸟弹窗 ---------- */
  function defaultFriendInviteMessage() {
    return '来我的好朋鸟圈子吧，想带你看看我的小鸟和旅行足迹。';
  }

  function friendInviteCityId() {
    if (store.profile.homeCity && REGION_MAP[store.profile.homeCity]) { return store.profile.homeCity; }
    return REGION_MAP[state.regionId] ? state.regionId : ((REGIONS[0] || {}).id || 'beijing');
  }

  function buildFriendInviteLink(message) {
    var badge = earnedBadgeOptions()[0] || null;
    var payload = {
      v: 1, t: 'f', f: mySignName(),
      b: state.birdType || 'bluejay',
      n: (state.birdName || '').slice(0, 16),
      c: friendInviteCityId(),
      m: String(message || defaultFriendInviteMessage()).slice(0, 28),
      ts: shareNow(), i: shareId('fr')
    };
    if (badge) { payload.g = badge.cityId; payload.k = badge.kind; }
    state.friendInviteLink = makeShareUrl(payload);
    store.social.friendInvite = {
      link: state.friendInviteLink,
      message: payload.m,
      ts: payload.ts
    };
    return state.friendInviteLink;
  }

  function friendInvitePreviewHTML() {
    var person = {
      name: mySignName(),
      cityId: friendInviteCityId(),
      birdType: state.birdType || 'bluejay',
      birdName: state.birdName || '我的小鸟'
    };
    return '<div class="friend-invite-preview"><span class="fip-bird">' + friendAnimHTML(person, '我的小鸟') + '</span>' +
      '<div class="fip-copy"><b>' + escapeHTML(person.name) + '</b>' +
      '<small>来自 ' + escapeHTML(friendCityName(person.cityId)) + ' · ' + escapeHTML((TYPES[person.birdType] || {}).name || '小鸟') + '「' + escapeHTML(person.birdName) + '」</small>' +
      '<span class="fip-live"><i></i>小鸟正在待机，朋友点开就能看到它</span></div></div>';
  }

  function renderFriendInviteModal() {
    var body = $('#friend-invite-body');
    if (!body) { return; }
    var msg = state.friendInviteMessage || defaultFriendInviteMessage();
    body.innerHTML = friendInvitePreviewHTML() +
      '<div class="friend-invite-form"><label for="friend-invite-message">邀请语</label>' +
      '<textarea id="friend-invite-message" rows="3" maxlength="28" placeholder="' + escapeHTML(defaultFriendInviteMessage()) + '">' + escapeHTML(msg) + '</textarea></div>' +
      '<div class="friend-invite-link"><div class="fil-label"><span>邀请链接已生成</span><em>微信内可直接打开 · 不需要登录</em></div>' +
      '<div class="fil-row"><input id="friend-invite-link-input" type="text" readonly value="' + escapeHTML(state.friendInviteLink || '') + '">' +
      '<button class="btn btn-primary" id="friend-invite-copy" type="button">复制链接</button></div></div>' +
      '<div class="friend-invite-actions">' +
      '<button class="btn btn-ghost" id="friend-invite-share" type="button">微信分享</button>' +
      '<span class="invite-tip">对方打开后会先看到你的小鸟和这句邀请语</span></div>';
    bindFriendInviteModalEvents();
  }

  function bindFriendInviteModalEvents() {
    var msgInput = $('#friend-invite-message');
    if (msgInput) {
      msgInput.addEventListener('input', function () {
        state.friendInviteMessage = msgInput.value.slice(0, 28);
        if (window.TB_SYNC && window.TB_SYNC.isRemoteUser && window.TB_SYNC.isRemoteUser()) {
          // 云端模式下每次改动重新生成一条邀请记录
          window.TB_SYNC.createFriendInvite(state.friendInviteMessage);
        } else {
          state.friendInviteLink = buildFriendInviteLink(state.friendInviteMessage);
          var linkInput = $('#friend-invite-link-input');
          if (linkInput) { linkInput.value = state.friendInviteLink; }
        }
        clearTimeout(state.friendInviteSaveTimer);
        state.friendInviteSaveTimer = setTimeout(function () { saveStore(); }, 350);
      });
    }
    var copy = $('#friend-invite-copy');
    if (copy) {
      copy.addEventListener('click', function () {
        var link = state.friendInviteLink || buildFriendInviteLink(state.friendInviteMessage);
        copyShareText(link, function (ok) {
          toast(ok ? '邀请链接已复制，去微信发给朋友吧' : '长按输入框复制链接');
        });
        var input = $('#friend-invite-link-input');
        if (input) { input.select(); }
      });
    }
    var share = $('#friend-invite-share');
    if (share) {
      share.addEventListener('click', function () {
        var link = state.friendInviteLink || buildFriendInviteLink(state.friendInviteMessage);
        var text = (state.friendInviteMessage || defaultFriendInviteMessage()) + ' ' + link;
        if (navigator.share) {
          navigator.share({ title: 'Travel Bird · 好朋鸟邀请', text: text, url: link }).catch(function () {});
        } else {
          copyShareText(text, function (ok) {
            toast(ok ? '已复制邀请语和链接，去微信粘贴吧' : '长按输入框复制链接');
          });
        }
      });
    }
  }

  function openFriendInviteModal() {
    if (!requireLogin('邀请朋友成为好朋鸟')) { return; }
    var modal = $('#friend-invite-modal');
    if (!modal) { return; }
    state.friendInviteMessage = (store.social.friendInvite && store.social.friendInvite.message) || defaultFriendInviteMessage();
    buildFriendInviteLink(state.friendInviteMessage);
    saveStore();
    renderFriendInviteModal();
    modal.hidden = false;
    // 登录后走真实库：生成一条 invites 记录，链接改为 ?inv=<token>
    if (window.TB_SYNC) { window.TB_SYNC.createFriendInvite(state.friendInviteMessage); }
  }

  /* ---------- 好友详情 ---------- */
  function buddyDetailHTML(req) {
    var person = friendPerson(req);
    var city = friendCityName(person.cityId);
    var posts = (SOCIAL.posts || []).filter(function (p) { return p.userId === req.fromId; }).slice(0, 2);
    var postHTML = posts.length ? posts.map(function (p) {
      var r = REGION_MAP[p.cityId] || {};
      return '<article class="buddy-post"><b>' + escapeHTML(r.name || city) + ' · ' + escapeHTML(p.date || '') + '</b>' +
        '<p>' + escapeHTML(p.caption || '') + '</p></article>';
    }).join('') : '<div class="buddy-empty">TA 还没有公开的旅行动态。</div>';
    var route = (person.weekCities && person.weekCities.length) ? person.weekCities : [city];
    var routeHTML = route.slice(0, 4).map(function (n) { return '<span>' + escapeHTML(n) + '</span>'; }).join('');
    var badgeHTML = '<div class="buddy-empty">TA 还没有展示徽章。</div>';
    return '<div class="buddy-hero"><span class="buddy-hero-bird">' + friendAnimHTML(person) + '</span>' +
      '<div class="buddy-hero-copy"><b id="buddy-detail-title">' + escapeHTML(person.name) + ' 的' + escapeHTML(person.birdName) + '</b>' +
      '<small>来自 ' + escapeHTML(city) + ' · ' + escapeHTML((TYPES[person.birdType] || {}).name || '小鸟') + '</small>' +
      '<p>' + escapeHTML(req.message || person.mood || '在 Travel Bird 里继续飞行。') + '</p></div></div>' +
      '<div class="buddy-section"><h3>城市足迹</h3><div class="buddy-route">' + routeHTML + '</div></div>' +
      '<div class="buddy-section"><h3>最近动态</h3><div class="buddy-posts">' + postHTML + '</div></div>' +
      '<div class="buddy-section"><h3>收到的徽章</h3><div class="buddy-badges">' + badgeHTML + '</div></div>' +
      '<div class="buddy-note">✓ 已成为好朋鸟，可以互相看到动态与小鸟</div>' +
      '<div class="buddy-actions"><button class="link-btn" data-close="buddy-detail-modal" type="button">关闭</button>' +
      '<button class="btn btn-primary" data-buddy-city="' + escapeHTML(person.cityId) + '" type="button">看看 TA 的城市</button></div>';
  }

  function openBuddyDetail(reqId) {
    var req = requestById(reqId);
    if (!req || req.status !== 'accepted') { return; }
    var inner = $('#buddy-detail-inner');
    if (!inner) { return; }
    inner.innerHTML = buddyDetailHTML(req);
    $('#buddy-detail-modal').hidden = false;
  }

  /* ---------- 好朋鸟邀请落地页 ---------- */
  function outgoingFriendRequest(rec) {
    var list = store.social.outgoingFriendRequests || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].inviteId === rec.id) { return list[i]; }
    }
    return null;
  }

  function friendLandingHTML(rec, outgoing) {
    var r = REGION_MAP[rec.cityId] || {};
    var person = { birdType: rec.birdType, birdName: rec.birdName || '小鸟' };
    var keepArt = rec.badgeCity ? badgeArt(rec.badgeCity) : cityArt(rec.cityId);
    var keepLabel = rec.badgeCity ? (friendCityName(rec.badgeCity) + ' 城市徽章') : (r.name || '城市') + ' 旅行明信片';
    var actions;
    if (outgoing && outgoing.status === 'ignored') {
      actions = '<div class="friend-applied is-ignored"><div><b>对方暂未回应</b><span>可以先在 Travel Bird 里逛逛，认识更多好朋鸟。</span></div></div>' +
        '<button class="btn btn-primary" data-friend-build type="button">去建自己的小鸟</button>';
    } else if (outgoing) {
      actions = '<div class="friend-applied"><div><b>✓ 申请已发出</b><span>等「' + escapeHTML(rec.from) + '」确认后，你们就能互相看到动态。</span></div></div>' +
        '<button class="btn btn-primary" data-friend-build type="button">去建自己的小鸟</button>' +
        '<button class="link-btn" data-friend-go type="button">先进站逛逛 →</button>';
    } else {
      actions = '<button class="btn btn-primary" data-friend-apply type="button">申请成为好朋鸟</button>' +
        '<button class="link-btn" data-friend-go type="button">我也去玩 →</button>';
    }
    return '<span class="share-landing-kicker">GOOD FRIEND · 好朋鸟邀请</span>' +
      '<div class="friend-landing-hero"><span class="friend-landing-halo"></span>' +
      '<span class="friend-landing-bird">' + friendAnimHTML(person, rec.from + '的小鸟') + '</span>' +
      '<div class="friend-landing-owner"><b>' + escapeHTML(rec.from) + '</b>' +
      '<small>来自 ' + escapeHTML(r.name || '远方') + (rec.birdName ? ' · ' + escapeHTML(rec.birdName) : '') + '</small></div></div>' +
      '<div class="friend-landing-keepsake"><span class="flk-art">' + (keepArt ? '<img src="' + keepArt + '" alt="">' : '<span>✦</span>') + '</span>' +
      '<div class="flk-copy"><b>' + escapeHTML(keepLabel) + '</b><small>通过后可以互相看到动态与小鸟</small></div></div>' +
      '<blockquote class="friend-landing-message">' + escapeHTML(rec.message || '想邀请你成为我的好朋鸟，一起看看彼此的小鸟和旅行足迹。') + '</blockquote>' +
      '<h2 class="friend-landing-ask">「' + escapeHTML(rec.from) + '」想和你成为好朋鸟</h2>' +
      '<p class="friend-landing-sub">通过申请后，你们可以互相看到对方的小鸟、城市足迹和最近动态。</p>' +
      '<div class="share-landing-actions">' + actions + '</div>';
  }

  function openFriendLanding(rec) {
    var layer = $('#share-landing');
    var card = $('#share-landing-card');
    if (!layer || !card) { return; }
    state.incomingFriend = rec;
    card.innerHTML = friendLandingHTML(rec, outgoingFriendRequest(rec));
    layer.hidden = false;
    document.body.classList.add('share-landing-open');
  }

  function applyFriendInvite() {
    var rec = state.incomingFriend;
    if (!rec) { return; }
    if (rec.inviteToken && window.TB_SYNC) {
      window.TB_SYNC.acceptInvite(rec.inviteToken);
      return;
    }
    if (!Array.isArray(store.social.outgoingFriendRequests)) { store.social.outgoingFriendRequests = []; }
    var hit = outgoingFriendRequest(rec);
    if (!hit) {
      store.social.outgoingFriendRequests.unshift({
        id: shareId('fo'),
        inviteId: rec.id,
        toId: rec.uid,
        toName: rec.from,
        cityId: rec.cityId,
        birdType: rec.birdType,
        message: rec.message,
        ts: shareNow(),
        status: 'pending'
      });
    }
    saveStore();
    openFriendLanding(rec);
    toast('申请已发出，等对方确认');
  }

  function finishFriendLanding(buildBird) {
    closeShareLanding();
    setScene(buildBird ? 'home' : 'travel');
    toast(buildBird ? '先给自己选一只小鸟，再回来邀请朋友' : '已进入 Travel Bird');
  }

  function renderInviteCircle() {
    var wrap = $('#travel-invites');
    if (!wrap) { return; }
    var list = store.social.invites || [];
    if (!list.length) { wrap.hidden = true; wrap.innerHTML = ''; return; }
    wrap.hidden = false;
    var done = list.filter(function (x) { return x.accepted; }).length;
    var cards = list.slice(0, 8).map(function (inv) {
      var r = REGION_MAP[inv.cityId] || {};
      var art = inv.kind === 'card' ? cityArt(inv.cityId) : badgeArt(inv.cityId);
      var thumb = art
        ? '<img src="' + art + '" alt="" loading="lazy">'
        : '<span>' + (inv.kind === 'card' ? '✉' : '✦') + '</span>';
      var title = inv.kind === 'card'
        ? escapeHTML(inv.from) + ' 从 ' + escapeHTML(r.name || '远方') + ' 寄来明信片'
        : escapeHTML(inv.from) + ' 送了你「' + escapeHTML(r.name || '城市') + '」徽章';
      var sub = inv.kind === 'card'
        ? escapeHTML(inv.place || r.name || '') + ' · ' + shareDate(inv.ts)
        : (SHARE_KIND_LABEL[inv.badgeKind] || '城市徽章') + ' · ' + shareDate(inv.ts);
      return '<article class="invite-circle-card">' +
        '<span class="invite-circle-thumb">' + thumb + '</span>' +
        '<div class="invite-circle-copy"><b>' + title + '</b><small>' + sub + '</small></div>' +
        '<em class="invite-circle-state ' + (inv.accepted ? '' : 'is-new') + '">' + (inv.accepted ? '已收下' : '待收下') + '</em>' +
        '<div class="invite-circle-actions">' +
        '<button class="is-primary" data-invite-reverse="' + escapeHTML(inv.id) + '" data-invite-city="' + escapeHTML(inv.cityId) + '" type="button">回传邀请</button>' +
        '<button data-invite-postcard="' + escapeHTML(inv.id) + '" data-invite-city="' + escapeHTML(inv.cityId) + '" type="button">回传明信片</button>' +
        '<button data-invite-record="' + escapeHTML(inv.cityId) + '" type="button">写我的记录</button>' +
        '<button data-invite-see="' + escapeHTML(inv.cityId) + '" type="button">去看看</button>' +
        '</div></article>';
    }).join('');
    wrap.innerHTML = '<div class="invite-circle-head"><div><span class="eyebrow">INVITES · 好朋鸟圈子</span><h2>收到的邀请</h2></div>' +
      '<span class="invite-circle-count">共 ' + list.length + ' 条 · ' + done + ' 条已收下</span></div>' +
      '<div class="invite-circle-track">' + cards + '</div>';
  }

  /* ---------- 获得徽章列表 ---------- */
  function earnedBadgeOptions() {
    var out = [], seen = {};
    ['gift', 'visit', 'explore'].forEach(function (kind) {
      (store.badges[kind] || []).forEach(function (id) {
        if (!REGION_MAP[id] || seen[id]) { return; }
        seen[id] = true;
        out.push({ cityId: id, kind: kind });
      });
    });
    return out;
  }

  function selectedBadgeOption() {
    var opts = earnedBadgeOptions();
    var hit = opts.filter(function (o) { return o.cityId === state.inviteSelected; })[0];
    return hit || opts[0] || null;
  }

  /* ---------- 邀请 / 明信片 弹窗 ---------- */
  function openInviteComposer(opts) {
    opts = opts || {};
    state.inviteMode = opts.mode === 'card' ? 'card' : 'badge';
    state.inviteCity = REGION_MAP[opts.cityId] ? opts.cityId : (state.regionId || (REGIONS[0] || {}).id);
    state.inviteReply = opts.replyTo || '';
    state.inviteSelected = REGION_MAP[opts.cityId] ? opts.cityId : '';
    state.inviteLink = '';
    state.inviteName = '';
    var modal = $('#invite-modal');
    if (!modal) { return; }
    modal.hidden = false;
    renderInviteComposer();
  }

  function inviteMiniHTML() {
    if (state.inviteMode === 'card') {
      var cid = REGION_MAP[state.inviteCity] ? state.inviteCity : (REGIONS[0] || {}).id;
      var cr = REGION_MAP[cid] || {};
      var exprSel = $('#invite-card-expr');
      var expr = exprSel ? exprSel.value : ((SHARE_EXPR[state.birdType] || SHARE_EXPR.bluejay)[0][0]);
      var place = $('#invite-card-place');
      var placeName = place ? place.value : (cr.landmarks && cr.landmarks[0] ? cr.landmarks[0].name : cr.name);
      var name = ($('#invite-name') && $('#invite-name').value.trim()) || mySignName();
      return '<div class="invite-mini-card"><span class="invite-mini-bird"><img src="' + cardExprPath(state.birdType || 'bluejay', expr) + '" alt="" loading="lazy" decoding="async"></span>' +
        '<div class="invite-mini-copy"><b>' + escapeHTML(name) + ' · ' + escapeHTML(cr.name || '远方') + '</b>' +
        '<small>' + escapeHTML(placeName || '') + ' · 明信片</small></div></div>';
    }
    var opt = selectedBadgeOption();
    if (!opt) { return ''; }
    var r = REGION_MAP[opt.cityId] || {};
    var art = badgeArt(opt.cityId);
    var name2 = ($('#invite-name') && $('#invite-name').value.trim()) || mySignName();
    return '<div class="invite-mini-card">' +
      (art ? '<img class="invite-mini-badge" src="' + art + '" alt="">' : '<span class="invite-mini-badge">✦</span>') +
      '<div class="invite-mini-copy"><b>' + escapeHTML(name2) + ' 送出一枚「' + escapeHTML(r.name || '城市') + '」徽章</b>' +
      '<small>' + (SHARE_KIND_LABEL[opt.kind] || '城市徽章') + ' · 朋友打开链接即可收下</small></div></div>';
  }

  function renderInviteComposer() {
    var body = $('#invite-body');
    if (!body) { return; }
    var isCard = state.inviteMode === 'card';
    var eyebrow = $('#invite-eyebrow');
    var title = $('#invite-title');
    var sub = $('#invite-sub');
    if (eyebrow) { eyebrow.textContent = isCard ? 'POSTCARD · 旅行明信片' : 'INVITE · 邀请你的朋友'; }
    if (title) { title.textContent = isCard ? '从这一站，寄一张明信片' : '挑一枚徽章，送给朋友'; }
    if (sub) {
      sub.textContent = isCard
        ? '把城市、地点、你的小鸟和一句署名一起装进链接，朋友在微信里打开就能看到这张明信片。'
        : '只从你已经获得的徽章里挑选。朋友打开链接会先看到「你送了他一枚城市徽章」，再进站收下。';
    }

    var tabs = '<div class="invite-tabs">' +
      '<button type="button" data-invite-mode="badge" class="' + (isCard ? '' : 'is-active') + '">城市徽章</button>' +
      '<button type="button" data-invite-mode="card" class="' + (isCard ? 'is-active' : '') + '">旅行明信片</button>' +
      '</div>';

    var inner = isCard ? cardFormHTML() : badgeFormHTML();
    body.innerHTML = tabs + inner + '<div id="invite-result">' + (state.inviteLink ? inviteResultHTML() : '') + '</div>';
    bindInviteComposerEvents();
  }

  function badgeFormHTML() {
    var opts = earnedBadgeOptions();
    if (!opts.length) {
      return '<div class="invite-empty"><b>还没有可以送出的徽章</b>' +
        '<p>先去探索地图或记录一次真实旅行，点亮一枚城市徽章，再回来送给朋友。</p>' +
        '<button class="btn btn-primary" data-invite-explore type="button">去点亮一枚</button></div>';
    }
    var selected = selectedBadgeOption();
    state.inviteSelected = selected ? selected.cityId : '';
    var grid = opts.map(function (o) {
      var r = REGION_MAP[o.cityId] || {};
      var art = badgeArt(o.cityId);
      var active = selected && selected.cityId === o.cityId;
      return '<button class="invite-badge ' + (active ? 'is-active' : '') + '" data-invite-badge="' + escapeHTML(o.cityId) + '" data-invite-kind="' + escapeHTML(o.kind) + '" type="button">' +
        (art ? '<img src="' + art + '" alt="" loading="lazy">' : '<i>' + escapeHTML(r.short || '✦') + '</i>') +
        '<b>' + escapeHTML(r.name || '城市') + '</b>' +
        '<small>' + (SHARE_KIND_LABEL[o.kind] || '徽章') + '</small>' +
        (active ? '<em>✓</em>' : '') +
        '</button>';
    }).join('');
    return '<span class="invite-section-label">从我已获得的徽章里挑一枚</span>' +
      '<div class="invite-badge-grid">' + grid + '</div>' +
      '<div class="invite-form"><label class="is-wide"><span>署名</span>' +
      '<input id="invite-name" type="text" maxlength="12" placeholder="' + escapeHTML(mySignName()) + '" value="' + escapeHTML(state.inviteName || '') + '"></label></div>' +
      '<div class="invite-actions"><button class="btn btn-primary" id="invite-generate" type="button">生成邀请链接</button>' +
      '<span class="invite-tip">微信内可直接打开 · 不需要登录</span></div>' +
      '<div id="invite-preview">' + inviteMiniHTML() + '</div>';
  }

  function cardFormHTML() {
    var cid = REGION_MAP[state.inviteCity] ? state.inviteCity : (REGIONS[0] || {}).id;
    state.inviteCity = cid;
    var r = REGION_MAP[cid] || {};
    var places = (r.landmarks || []).map(function (l) { return l.name; });
    if (!places.length) { places = [r.name || '城市']; }
    var placeOptions = places.map(function (p) {
      return '<option value="' + escapeHTML(p) + '">' + escapeHTML(p) + '</option>';
    }).join('');
    var cityOptions = REGIONS.map(function (x) {
      return '<option value="' + x.id + '"' + (x.id === cid ? ' selected' : '') + '>' + x.name + ' · ' + x.en + '</option>';
    }).join('');
    var exprs = SHARE_EXPR[state.birdType] || SHARE_EXPR.bluejay;
    var exprOptions = exprs.map(function (e) {
      return '<option value="' + e[0] + '">' + e[1] + '</option>';
    }).join('');
    return '<div class="invite-form">' +
      '<label class="is-wide"><span>城市</span><select id="invite-card-city">' + cityOptions + '</select></label>' +
      '<label><span>地点</span><select id="invite-card-place">' + placeOptions + '</select></label>' +
      '<label><span>小鸟表情</span><select id="invite-card-expr">' + exprOptions + '</select></label>' +
      '<label class="is-wide"><span>署名</span>' +
      '<input id="invite-name" type="text" maxlength="12" placeholder="' + escapeHTML(mySignName()) + '" value="' + escapeHTML(state.inviteName || '') + '"></label>' +
      '</div>' +
      '<div class="invite-actions"><button class="btn btn-primary" id="invite-generate" type="button">生成明信片链接</button>' +
      '<span class="invite-tip">微信内可直接打开 · 不需要登录</span></div>' +
      '<div id="invite-preview">' + inviteMiniHTML() + '</div>';
  }

  function inviteResultHTML() {
    var isCard = state.inviteMode === 'card';
    return '<div class="invite-result">' +
      '<span class="invite-section-label">' + (isCard ? '明信片链接已生成' : '邀请链接已生成') + '</span>' +
      '<div class="invite-link-row"><input id="invite-link-input" type="text" readonly value="' + escapeHTML(state.inviteLink) + '">' +
      '<button class="btn btn-primary" id="invite-copy" type="button">复制链接</button></div>' +
      '<div class="invite-actions">' +
      (navigator.share ? '<button class="btn btn-ghost" id="invite-native-share" type="button">分享到微信 / 其他</button>' : '') +
      '<span class="invite-tip">链接很短，不含登录信息</span></div>' +
      '</div>';
  }

  function updateInvitePreview() {
    var box = $('#invite-preview');
    if (box) { box.innerHTML = inviteMiniHTML(); }
  }

  function generateInviteLink() {
    if (!requireLogin('生成邀请链接')) { return; }
    var nameInput = $('#invite-name');
    var name = ((nameInput && nameInput.value) || '').trim().slice(0, 12) || mySignName();
    state.inviteName = name;
    var payload;
    if (state.inviteMode === 'card') {
      var citySel = $('#invite-card-city');
      var placeSel = $('#invite-card-place');
      var exprSel = $('#invite-card-expr');
      var cid = citySel ? citySel.value : state.inviteCity;
      var r = REGION_MAP[cid] || {};
      payload = {
        v: 1, t: 'p', f: name, c: cid,
        p: placeSel ? placeSel.value : ((r.landmarks && r.landmarks[0] ? r.landmarks[0].name : r.name) || ''),
        b: state.birdType || 'bluejay',
        e: exprSel ? exprSel.value : 'idle',
        ts: shareNow(), i: shareId('pc')
      };
    } else {
      var opt = selectedBadgeOption();
      if (!opt) { toast('先点亮一枚城市徽章'); return; }
      payload = { v: 1, t: 'b', f: name, c: opt.cityId, k: opt.kind, u: myUid(), ts: shareNow(), i: shareId('iv') };
    }
    if (state.inviteReply) { payload.r = state.inviteReply; }
    state.inviteLink = makeShareUrl(payload);
    // 明信片同时写入云端 postcards，好友登录后可读到
    if (state.inviteMode === 'card' && window.TB_SYNC) {
      window.TB_SYNC.pushPostcard({
        regionId: payload.c,
        place: payload.p || '',
        message: payload.p || ((REGION_MAP[payload.c] || {}).name || '')
      });
    }
    var result = $('#invite-result');
    if (result) { result.innerHTML = inviteResultHTML(); }
    bindInviteResultEvents();
    toast(state.inviteMode === 'card' ? '明信片链接已生成' : '邀请链接已生成');
  }

  function bindInviteResultEvents() {
    var copy = $('#invite-copy');
    if (copy) {
      copy.addEventListener('click', function () {
        var input = $('#invite-link-input');
        var url = state.inviteLink || (input && input.value);
        if (!url) { return; }
        copyShareText(url, function (ok) {
          toast(ok ? '链接已复制，去微信粘贴给朋友' : '长按输入框复制链接');
        });
        if (input) { input.select(); }
      });
    }
    var native = $('#invite-native-share');
    if (native) {
      native.addEventListener('click', function () {
        if (!state.inviteLink || !navigator.share) { return; }
        navigator.share({
          title: 'Travel Bird · 来自朋友的邀请',
          text: state.inviteMode === 'card' ? '给你寄了一张旅行明信片' : '送你一枚城市徽章',
          url: state.inviteLink
        }).catch(function () {});
      });
    }
  }

  function bindInviteComposerEvents() {
    var body = $('#invite-body');
    if (!body) { return; }
    body.querySelectorAll('[data-invite-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.inviteMode = btn.dataset.inviteMode === 'card' ? 'card' : 'badge';
        state.inviteLink = '';
        renderInviteComposer();
      });
    });
    body.querySelectorAll('[data-invite-badge]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.inviteSelected = btn.dataset.inviteBadge;
        state.inviteLink = '';
        renderInviteComposer();
      });
    });
    var explore = body.querySelector('[data-invite-explore]');
    if (explore) {
      explore.addEventListener('click', function () {
        closeAllModals();
        setScene('china');
      });
    }
    var citySel = $('#invite-card-city');
    if (citySel) {
      citySel.addEventListener('change', function () {
        state.inviteCity = citySel.value;
        state.inviteLink = '';
        renderInviteComposer();
      });
    }
    ['invite-card-place', 'invite-card-expr'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.addEventListener('change', updateInvitePreview); }
    });
    var nameInput = $('#invite-name');
    if (nameInput) {
      nameInput.addEventListener('input', function () {
        state.inviteName = nameInput.value.slice(0, 12);
        updateInvitePreview();
      });
    }
    var gen = $('#invite-generate');
    if (gen) { gen.addEventListener('click', generateInviteLink); }
    bindInviteResultEvents();
  }

  /* ---------- 分享落地页 ---------- */
  function badgeLandingHTML(rec) {
    var r = REGION_MAP[rec.cityId] || {};
    var art = badgeArt(rec.cityId);
    var kindLabel = SHARE_KIND_LABEL[rec.badgeKind] || '城市徽章';
    return '<span class="share-landing-kicker">A GIFT FROM A FRIEND</span>' +
      '<div class="share-badge-halo">' +
      (art ? '<img src="' + art + '" alt="' + escapeHTML(r.name || '城市') + '城市徽章">' : '<span>' + escapeHTML(r.short || '✦') + '</span>') +
      '</div>' +
      '<h1>「' + escapeHTML(rec.from) + '」送了你一枚<br><b>' + escapeHTML(r.name || '城市') + '</b> 城市徽章</h1>' +
      '<p class="share-landing-from">' + kindLabel + ' · ' + escapeHTML(r.tagline || '') + '</p>' +
      '<p class="share-landing-note">' + escapeHTML(rec.from) + ' 在 Travel Bird 里为你留了一枚 ' + escapeHTML(r.name || '城市') +
      ' 徽章。收下后它会出现在你的勋章柜与好朋鸟圈子里；你也可以写一条自己的记录，再把一枚徽章送给朋友。</p>' +
      '<div class="share-landing-actions">' +
      '<button class="btn btn-primary" data-share-accept="1" type="button">收下徽章，进站看看</button>' +
      '<button class="link-btn" data-share-go="1" type="button">先随便逛逛 →</button>' +
      '</div>';
  }

  function postcardLandingHTML(rec) {
    var r = REGION_MAP[rec.cityId] || {};
    var cityImg = cityArt(rec.cityId);
    var landmark = (r.landmarks || []).filter(function (l) { return l.name === rec.place; })[0] || (r.landmarks || [])[0];
    var placeName = rec.place || (landmark ? landmark.name : (r.name || '远方'));
    var intro = landmark && landmark.desc ? landmark.desc : (r.intro || r.tagline || '');
    var expr = rec.expr || ((SHARE_EXPR[rec.birdType] || SHARE_EXPR.bluejay)[0][0]);
    return '<span class="share-landing-kicker">POSTCARD · 来自 ' + escapeHTML(r.name || '远方') + '</span>' +
      '<figure class="postcard-visual">' +
      (cityImg ? '<img src="' + cityImg + '" alt="' + escapeHTML(r.name || '城市') + '">' : '') +
      '<span class="postcard-stamp">' + escapeHTML(r.short || '旅') + '<br>POST</span>' +
      '<figcaption>' + escapeHTML(r.name || '') + ' · ' + escapeHTML(placeName) + '</figcaption>' +
      '</figure>' +
      '<h1>' + escapeHTML(rec.from) + ' 从 ' + escapeHTML(r.name || '远方') + ' 寄来一张明信片</h1>' +
      '<p class="postcard-intro">' + escapeHTML(intro) + '</p>' +
      '<div class="postcard-sign">' +
      '<span class="postcard-bird"><img src="' + cardExprPath(rec.birdType, expr) + '" alt="' + escapeHTML(rec.from) + '的小鸟" loading="lazy" decoding="async"></span>' +
      '<span><b>' + escapeHTML(rec.from) + '</b><small>' + escapeHTML(placeName) + ' · ' + shareDate(rec.ts) + ' 寄出</small></span>' +
      '</div>' +
      '<div class="share-landing-actions">' +
      '<button class="btn btn-primary" data-share-go="1" type="button">我也去玩 →</button>' +
      '<button class="link-btn" data-share-accept="1" type="button">收进圈子，稍后出发</button>' +
      '</div>';
  }

  function openShareLanding(raw) {
    if (raw && raw.t === 'f') {
      openFriendLanding(normalizeFriendShare(raw));
      return;
    }
    var rec = normalizeShare(raw || {});
    var layer = $('#share-landing');
    var card = $('#share-landing-card');
    if (!layer || !card) { return; }
    state.incomingShare = rec;
    card.innerHTML = rec.kind === 'card' ? postcardLandingHTML(rec) : badgeLandingHTML(rec);
    layer.hidden = false;
    document.body.classList.add('share-landing-open');
  }

  function closeShareLanding() {
    var layer = $('#share-landing');
    if (layer) { layer.hidden = true; }
    document.body.classList.remove('share-landing-open');
    state.incomingFriend = null;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }

  function finishShareLanding(accepted) {
    var rec = state.incomingShare;
    if (!rec) { return; }
    rememberShare(rec, accepted);
    var gained = accepted ? grantShareBadge(rec) : false;
    saveStore();
    state.incomingShare = null;
    closeShareLanding();
    setScene('travel');
    renderTravel();
    var r = REGION_MAP[rec.cityId] || {};
    if (accepted) {
      toast(gained ? ('已收下「' + (r.name || '城市') + '」徽章 · 已放进好朋鸟圈子') : '邀请已收进好朋鸟圈子');
    } else {
      toast('已放进好朋鸟圈子 · 记得回传一枚徽章');
    }
  }

  function bindShare() {
    var travelInvite = $('#travel-invite');
    if (travelInvite) {
      travelInvite.addEventListener('click', function () { openInviteComposer({ mode: 'badge' }); });
    }
    var tripsInvite = $('#trips-invite');
    if (tripsInvite) {
      tripsInvite.addEventListener('click', function () { openInviteComposer({ mode: 'badge' }); });
    }

    var circle = $('#travel-invites');
    if (circle) {
      circle.addEventListener('click', function (e) {
        var reverse = e.target.closest('[data-invite-reverse]');
        if (reverse) {
          openInviteComposer({ mode: 'badge', cityId: reverse.dataset.inviteCity, replyTo: reverse.dataset.inviteReverse });
          return;
        }
        var postcard = e.target.closest('[data-invite-postcard]');
        if (postcard) {
          openInviteComposer({ mode: 'card', cityId: postcard.dataset.inviteCity, replyTo: postcard.dataset.invitePostcard });
          return;
        }
        var record = e.target.closest('[data-invite-record]');
        if (record) {
          openCheckinModal(record.dataset.inviteRecord);
          return;
        }
        var see = e.target.closest('[data-invite-see]');
        if (see) { openCityDrawer(see.dataset.inviteSee); }
      });
    }

    var landing = $('#share-landing');
    if (landing) {
      landing.addEventListener('click', function (e) {
        if (e.target.closest('[data-friend-apply]')) { applyFriendInvite(); return; }
        if (e.target.closest('[data-friend-build]')) { finishFriendLanding(true); return; }
        if (e.target.closest('[data-friend-go]')) { finishFriendLanding(false); return; }
        if (e.target.closest('[data-share-accept]')) { finishShareLanding(true); return; }
        if (e.target.closest('[data-share-go]')) { finishShareLanding(false); }
      });
    }
    bindFriendHub();
  }

  function bindFriendHub() {
    var hub = $('#friend-hub');
    if (hub) {
      hub.addEventListener('click', function (e) {
        var invite = e.target.closest('[data-friend-invite]');
        if (invite) { openFriendInviteModal(); return; }
        var tab = e.target.closest('[data-friend-tab]');
        if (tab) {
          state.friendTab = tab.dataset.friendTab === 'accepted' ? 'accepted' : 'pending';
          renderFriendHub();
          return;
        }
        if (e.target.closest('[data-friend-request-entry]')) {
          state.friendTab = 'pending';
          renderFriendHub();
          var box = $('#friend-hub');
          if (box && box.scrollIntoView) { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          return;
        }
        var approve = e.target.closest('[data-friend-approve]');
        if (approve) { respondFriendRequest(approve.dataset.friendApprove, true); return; }
        var ignore = e.target.closest('[data-friend-ignore]');
        if (ignore) { respondFriendRequest(ignore.dataset.friendIgnore, false); return; }
        var open = e.target.closest('[data-buddy-open]');
        if (open) { openBuddyDetail(open.dataset.buddyOpen); }
      });
    }
    document.addEventListener('click', function (e) {
      var city = e.target.closest('[data-buddy-city]');
      if (!city) { return; }
      var id = city.dataset.buddyCity;
      closeAllModals();
      if (REGION_MAP[id]) { openCityDrawer(id); }
    });
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    state.birdType = store.profile.birdType || state.birdType;
    state.birdName = store.profile.birdName || '';
    state.hubFilter = state.hubFilter || 'all';
    state.travelFilter = state.travelFilter || 'all';
    state.tripsTab = state.tripsTab || 'wishlist';
    state.cabinetKind = state.cabinetKind || 'explore';
    ensureDaily();
    syncAccessories();
    renderWallet();

    // 分享链接优先：先展示朋友的徽章 / 明信片落地页，不播放开场
    var incomingShare = readShareFromUrl();
    if (incomingShare) { openShareLanding(incomingShare); }

    // WebGL 初始化加保护：任一失败不阻塞后续 UI 绑定与加载屏隐藏
    try {
      ensureHeroGlobe();
    } catch (err) {
      console.error('Hero globe init failed:', err);
    }

    try {
      stageViewer = new BirdViewer($('#stage-mount'), {
        pedestal: false, autoAmp: 0.1, autoSpeed: 0.28,
        camY: 0.74, camZ: 2.6
      });
      stageViewer.setBird(state.birdType, false);
    } catch (err) {
      console.error('BirdViewer init failed:', err);
    }

    pickerNameInput = $('#bird-name-input');
    if (pickerNameInput) { pickerNameInput.value = state.birdName || ''; }

    buildChinaMap();
    buildBirdOptions();
    detectLocation();
    initHeroMedia();

    if (window.Explore) {
      Explore.init({
        getBirdName: function () { return state.birdName || '小旅'; },
        getBirdType: function () { return state.birdType; },
        onMarkerClick: function (region) { openCityDrawer(region.id); },
        onOpenBottle: openBottleModal,
        onOpenNest: function (id) {
          state.regionId = id;
          setScene('nest');
        },
        onToast: toast
      });
      Explore.decorateMap(ChinaMap.project);
    }

    bindNav();
    bindHub();
    bindDrawer();
    bindEncounter();
    bindTravel();
    bindTrips();
    bindCabinet();
    bindHome();
    bindModals();
    bindBottle();
    bindBirdChooser();
    bindShare();

    // 任意好友头像 / 姓名都可以进入好友主页（演示关系）
    document.addEventListener('click', function (e) {
      var f = e.target.closest('[data-friend]');
      if (!f || !f.dataset.friend) { return; }
      if (e.target.closest('[data-join-plan]')) { return; }
      e.preventDefault();
      e.stopPropagation();
      openFriendModal(f.dataset.friend);
    });

    updateHubDock();
    renderHubFeed();
    renderHubCelebs();

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeCityDrawer();
        closeEncounter();
        closeBottleModal();
        closeAllModals();
      }
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        GlobeView.resize();
        if (stageViewer) { stageViewer.resize(); }
        if (homeViewer) { homeViewer.resize(); }
        if (window.Explore) { Explore.resize(); }
        if (heroGlobe) { heroGlobe.resize(); }
        if (hubGlobe) { hubGlobe.resize(); }
        if (tripGlobe) { tripGlobe.resize(); }
      }, 120);
    });

    try {
      ensureHeroGlobe();
      if (heroGlobe) {
        heroGlobe.resize();
        heroGlobe.setActive(true);
      } else {
        GlobeView.start();
      }
    } catch (err) {
      console.error('Hero globe start failed:', err);
    }

    // 无论 3D 是否初始化成功，加载屏都必须退出
    appReady = true;
    var authUser = window.TB_SB && window.TB_SB.user;
    if (authUser && authUser.id) { ensureUserStore(authUser.id); }
    setTimeout(function () {
      var loader = $('#loader');
      if (loader) { loader.classList.add('is-done'); }
    }, 420);
  }

  /* ---------------- 对同步层暴露的最小接口 ---------------- */
  window.TB_DATA = {
    getStore: function () { return store; },
    getState: function () { return state; },
    ensureUser: ensureUserStore,
    applyRemote: applyRemoteSnapshot,
    applyRemoteSocial: applyRemoteSocialSnapshot,
    applyRemoteTravel: applyRemoteTravelSnapshot,
    clearRemote: clearRemoteData,
    refresh: refreshAfterRemote,
    applyProfileLocal: function (patch) {
      patch = patch || {};
      if (patch.home_city !== undefined) { store.profile.homeCity = patch.home_city || ''; }
      if (patch.avatar_url !== undefined) { store.profile.avatarUrl = patch.avatar_url || ''; }
      saveStore();
      refreshAfterRemote();
    },
    setFriendInviteLink: function (link, message) {
      state.friendInviteLink = link;
      store.social.friendInvite = { link: link, message: message || '', ts: shareNow() };
      saveStore();
      var input = document.getElementById('friend-invite-link-input');
      if (input) { input.value = link; }
    },
    openInviteLanding: function (rec) { openFriendLanding(rec); },
    finishRemoteInvite: function () {
      closeShareLanding();
      setScene('travel');
      renderTravel();
    },
    markResponded: function (id, accept) {
      var req = requestById(id);
      if (!req) { return; }
      req.status = accept ? 'accepted' : 'ignored';
      if (accept) { req.acceptedAt = shareNow(); }
      saveStore();
    }
  };

  // 登录 / 登出 / 切换账号时立即切换本地缓存，避免账号之间串数据
  function bindStoreToAuth() {
    var sb = window.TB_SB;
    if (!sb || typeof sb.onAuth !== 'function') { return; }
    sb.onAuth(function (event) {
      if (event === 'SIGNED_OUT') { clearRemoteData(); return; }
      var user = sb.user;
      if (user && user.id) { ensureUserStore(user.id); }
    });
  }
  bindStoreToAuth();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
