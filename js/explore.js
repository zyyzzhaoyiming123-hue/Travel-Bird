/* =========================================================
   旅行飞鸟 · 地域探索 + 飞鸟巢
   - 中国地图上的地域光点
   - 3D 悬浮关键词平台：鸟一跳，平台亮起，其他暗淡
   - 地标小模型 + 介绍卡片
   - 好友漂流瓶 → 3D 木质温馨飞鸟巢
   ========================================================= */
(function (global) {
  'use strict';

  var REGIONS = global.REGIONS || [];
  var REGION_MAP = global.REGION_MAP || {};
  var SVG_NS = 'http://www.w3.org/2000/svg';

  var opts = {};
  var visitedMap = {};
  var explore = null;
  var nest = null;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function regionOf(id) { return REGION_MAP[id] || REGIONS[0]; }
  function deg(r) { return r * Math.PI / 180; }

  /* =========================================================
     通用工具
     ========================================================= */
  function lam(color, extra) {
    var o = { color: color, flatShading: true };
    if (extra) { for (var k in extra) { o[k] = extra[k]; } }
    return new THREE.MeshLambertMaterial(o);
  }

  function box(parent, w, h, d, color, x, y, z, rot) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color.isMaterial ? color : lam(color));
    m.position.set(x || 0, y || 0, z || 0);
    if (rot) { m.rotation.set(rot[0], rot[1], rot[2]); }
    parent.add(m);
    return m;
  }

  function cone(parent, r, h, seg, color, x, y, z, rot) {
    var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg || 8), color.isMaterial ? color : lam(color));
    m.position.set(x || 0, y || 0, z || 0);
    if (rot) { m.rotation.set(rot[0], rot[1], rot[2]); }
    parent.add(m);
    return m;
  }

  function cyl(parent, rt, rb, h, seg, color, x, y, z) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), color.isMaterial ? color : lam(color));
    m.position.set(x || 0, y || 0, z || 0);
    parent.add(m);
    return m;
  }

  function disposeObject(root) {
    if (!root) { return; }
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

  function radialTexture(inner, outer) {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(0.42, outer);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function glowSprite(inner, outer, size, opacity) {
    var tex = radialTexture(inner, outer);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: opacity == null ? 0.8 : opacity,
      depthWrite: false, blending: THREE.AdditiveBlending
    }));
    sp.scale.set(size, size, 1);
    return sp;
  }

  function cloudTexture() {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    var ctx = c.getContext('2d');
    function puff(x, y, r) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.62)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    puff(78, 78, 54);
    puff(128, 62, 62);
    puff(180, 80, 48);
    puff(110, 92, 44);
    return new THREE.CanvasTexture(c);
  }

  /* =========================================================
     中国地图地域光点
     ========================================================= */
  function decorateMap(project) {
    var svg = document.getElementById('china-map');
    if (!svg || typeof project !== 'function') { return; }
    var old = svg.querySelector('#region-markers');
    if (old) { old.parentNode.removeChild(old); }

    var g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('id', 'region-markers');

    REGIONS.forEach(function (r, i) {
      var q = project(r.marker.lon, r.marker.lat);
      if (!q) { return; }
      var m = document.createElementNS(SVG_NS, 'g');
      m.setAttribute('class', 'region-marker');
      m.setAttribute('data-region', r.id);
      m.setAttribute('transform', 'translate(' + q[0].toFixed(1) + ',' + q[1].toFixed(1) + ')');
      m.style.animationDelay = (i * 110) + 'ms';

      var halo = document.createElementNS(SVG_NS, 'circle');
      halo.setAttribute('class', 'rm-halo');
      halo.setAttribute('r', '12');
      halo.setAttribute('fill', 'none');
      halo.setAttribute('stroke', r.theme.accent);
      halo.setAttribute('stroke-width', '1.8');
      m.appendChild(halo);

      var core = document.createElementNS(SVG_NS, 'circle');
      core.setAttribute('class', 'rm-core');
      core.setAttribute('r', '6.5');
      core.setAttribute('fill', r.theme.accent);
      m.appendChild(core);

      var dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('r', '2.4');
      dot.setAttribute('fill', '#ffffff');
      m.appendChild(dot);

      var label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('class', 'rm-label');
      label.setAttribute('x', r.marker.dx || 0);
      label.setAttribute('y', r.marker.dy || -18);
      label.setAttribute('text-anchor', r.marker.anchor || 'middle');
      label.textContent = r.name;
      m.appendChild(label);

      m.addEventListener('click', function (e) {
        e.stopPropagation();
        if (opts.onMarkerClick) { opts.onMarkerClick(r); }
      });
      g.appendChild(m);
    });

    svg.appendChild(g);
  }

  /* =========================================================
     平台上的地标小模型
     ========================================================= */
  function landmarkProp(kind) {
    var g = new THREE.Group();
    var wood = lam(0x9c6a45);
    var woodDark = lam(0x7a4c31);
    var roof = lam(0x8a4b33);
    var gold = lam(0xd8a24d);
    var stone = lam(0xb7b0a0);
    var white = lam(0xf4efe2);
    var sage = lam(0x6f9a68);
    var sageDark = lam(0x587f55);
    var red = lam(0xb4533c);

    if (kind === 'palace') {
      box(g, 0.56, 0.3, 0.42, red, 0, 0.15, 0);
      box(g, 0.72, 0.06, 0.56, roof, 0, 0.32, 0);
      var r1 = cone(g, 0.5, 0.26, 4, gold, 0, 0.47, 0);
      r1.rotation.y = Math.PI / 4;
      box(g, 0.08, 0.12, 0.08, gold, 0, 0.63, 0);
    } else if (kind === 'temple') {
      cyl(g, 0.24, 0.3, 0.2, 12, stone, 0, 0.1, 0);
      cyl(g, 0.26, 0.28, 0.24, 12, red, 0, 0.32, 0);
      var t1 = cone(g, 0.34, 0.24, 12, gold, 0, 0.56, 0);
      t1.rotation.y = 0.2;
      cone(g, 0.08, 0.2, 8, gold, 0, 0.76, 0);
    } else if (kind === 'wall') {
      box(g, 0.9, 0.34, 0.3, stone, 0, 0.17, 0);
      box(g, 0.16, 0.16, 0.3, stone, -0.3, 0.42, 0);
      box(g, 0.16, 0.16, 0.3, stone, 0, 0.42, 0);
      box(g, 0.16, 0.16, 0.3, stone, 0.3, 0.42, 0);
      box(g, 0.26, 0.34, 0.34, stone, 0, 0.17, 0.32);
    } else if (kind === 'tower') {
      cyl(g, 0.24, 0.3, 0.16, 8, stone, 0, 0.08, 0);
      box(g, 0.4, 0.3, 0.4, wood, 0, 0.31, 0);
      box(g, 0.62, 0.05, 0.62, roof, 0, 0.48, 0);
      box(g, 0.3, 0.26, 0.3, wood, 0, 0.63, 0);
      box(g, 0.5, 0.05, 0.5, roof, 0, 0.78, 0);
      cone(g, 0.2, 0.18, 8, gold, 0, 0.9, 0);
    } else if (kind === 'mountain') {
      cone(g, 0.36, 0.62, 7, sage, -0.14, 0.31, 0.04);
      cone(g, 0.24, 0.44, 6, sageDark, 0.22, 0.22, -0.06);
      cone(g, 0.1, 0.16, 6, white, -0.14, 0.66, 0.04);
    } else if (kind === 'yurt') {
      cyl(g, 0.3, 0.32, 0.26, 14, white, 0, 0.15, 0);
      cone(g, 0.34, 0.24, 14, white, 0, 0.4, 0);
      box(g, 0.12, 0.16, 0.04, red, 0, 0.12, 0.3);
      box(g, 0.04, 0.1, 0.26, red, 0, 0.55, 0);
    } else if (kind === 'grass') {
      [-0.18, 0, 0.18].forEach(function (x, i) {
        cone(g, 0.09, 0.26 + i * 0.05, 5, i % 2 ? sageDark : sage, x, 0.15 + i * 0.02, (i - 1) * 0.06);
      });
      var flower = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), lam(0xe0713f));
      flower.position.set(0.16, 0.3, 0.12);
      g.add(flower);
    } else if (kind === 'sea') {
      box(g, 0.86, 0.08, 0.56, lam(0xe6d3a8), 0, 0.04, 0);
      var waveMat = lam(0x7fb4d6);
      [[-0.24, 0.12], [0.02, 0.18], [0.26, 0.12]].forEach(function (p, i) {
        var w = box(g, 0.34, 0.035, 0.12, waveMat, p[0], 0.1, p[1]);
        w.rotation.y = (i - 1) * 0.22;
        box(g, 0.34, 0.012, 0.03, white, p[0], 0.122, p[1] + 0.05);
      });
      cyl(g, 0.055, 0.075, 0.34, 8, white, 0.3, 0.24, -0.2);
      cyl(g, 0.06, 0.06, 0.06, 8, red, 0.3, 0.44, -0.2);
    } else if (kind === 'snow') {
      box(g, 0.5, 0.18, 0.4, white, 0, 0.09, 0);
      cone(g, 0.25, 0.42, 6, white, -0.12, 0.34, 0.02);
      cone(g, 0.16, 0.3, 6, white, 0.18, 0.27, 0.06);
      cone(g, 0.09, 0.18, 6, lam(0x9fd0e8), 0.2, 0.48, 0.05);
    } else if (kind === 'cave') {
      box(g, 0.84, 0.52, 0.34, lam(0xa89b86), 0, 0.26, 0);
      box(g, 0.3, 0.34, 0.04, lam(0x42362a), 0, 0.21, 0.18);
      cyl(g, 0.07, 0.09, 0.16, 8, gold, 0, 0.16, 0.21);
      box(g, 0.9, 0.05, 0.38, sageDark, 0, 0.5, 0);
    } else if (kind === 'forest') {
      [-0.24, 0, 0.24].forEach(function (x, i) {
        var th = 0.32 + (i % 2) * 0.1;
        cyl(g, 0.035, 0.045, 0.12, 6, wood, x, 0.06, (i - 1) * 0.05);
        cone(g, 0.14, th, 7, i % 2 ? sageDark : sage, x, 0.14 + th / 2, (i - 1) * 0.05);
      });
    } else {
      box(g, 0.4, 0.18, 0.4, stone, 0, 0.09, 0);
    }
    return g;
  }

  /* =========================================================
     漂流瓶
     ========================================================= */
  function makeBottle() {
    var g = new THREE.Group();
    var glass = new THREE.MeshPhongMaterial({
      color: 0xd6efff, transparent: true, opacity: 0.66,
      shininess: 120, specular: 0xffffff, depthWrite: false
    });
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.58, 20), glass);
    body.position.y = 0.33;
    g.add(body);

    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 0.18, 16), glass);
    neck.position.y = 0.69;
    g.add(neck);

    // 深色描边：让漂流瓶在浅色天空里也能被一眼看见
    var outlineMat = new THREE.MeshBasicMaterial({ color: 0x26303b, side: THREE.BackSide });
    var bodyEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.58, 20), outlineMat);
    bodyEdge.position.y = 0.33;
    bodyEdge.scale.set(1.1, 1.04, 1.1);
    g.add(bodyEdge);
    var neckEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 0.18, 16), outlineMat);
    neckEdge.position.y = 0.69;
    neckEdge.scale.set(1.16, 1.06, 1.16);
    g.add(neckEdge);

    var cork = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.13, 14), lam(0xba8a55));
    cork.position.y = 0.83;
    g.add(cork);

    var paper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.38, 10),
      lam(0xfff4d8)
    );
    paper.position.y = 0.31;
    g.add(paper);

    var labelBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.252, 0.258, 0.13, 20),
      lam(0xe0713f)
    );
    labelBand.position.y = 0.27;
    g.add(labelBand);

    var ribbon = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.022, 8, 20),
      lam(0xe0713f)
    );
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = 0.63;
    g.add(ribbon);

    var shine = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.34, 0.01),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
    );
    shine.position.set(-0.12, 0.34, 0.17);
    shine.rotation.z = 0.08;
    g.add(shine);

    return g;
  }

  function makeBirdRig(typeKey) {
    var rig = new THREE.Group();
    var bird = global.BirdFactory.create(typeKey || 'magpie');
    bird.scale.multiplyScalar(1.0);
    var bbox = new THREE.Box3().setFromObject(bird);
    bird.position.y = -bbox.min.y;
    bird.userData.baseY = bird.position.y;
    rig.add(bird);

    var shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.4, 24),
      new THREE.MeshBasicMaterial({ color: 0x6b4a2f, transparent: true, opacity: 0.18, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    rig.add(shadow);

    var proxy = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 10, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    proxy.position.y = 0.4;
    rig.add(proxy);

    return { rig: rig, bird: bird, proxy: proxy };
  }

  /* =========================================================
     统一漫游场景：同一屏里的天空 / 地面 / 漂流瓶
     - 3D 渲染 2D：平涂色块 + 手绘描边 + 目标框
     - 越肩视角：小鸟第一视角起跳，全程看得见目的地的漂流瓶
     ========================================================= */
  var WORLD_INK = '#26303b';

  function flowerOf(region) {
    return region.flower || {
      name: '城花', color: region.theme.accent, center: '#f2c14e', petals: 6, shape: 'round'
    };
  }

  function flowerSvgMarkup(region) {
    var f = flowerOf(region);
    var petals = f.petals || 5;
    var parts = '';
    for (var i = 0; i < petals; i++) {
      var a = i * 360 / petals;
      parts += f.shape === 'point'
        ? '<path d="M0 0 C42 -60 116 -58 128 0 C116 58 42 60 0 0 Z" fill="' + f.color + '" transform="rotate(' + a + ')"/>'
        : '<ellipse cx="74" cy="0" rx="68" ry="39" fill="' + f.color + '" transform="rotate(' + a + ')"/>';
    }
    return '<svg viewBox="-140 -140 280 280" aria-hidden="true">' +
      '<circle r="126" fill="' + region.theme.accent + '" opacity="0.07"/>' +
      '<g stroke="rgba(38,48,59,0.22)" stroke-width="3">' + parts +
      '<circle r="30" fill="' + (f.center || '#f2c14e') + '"/></g></svg>';
  }

  function drawFlowerShape(ctx, cx, cy, r, flower, rotation) {
    var f = flower || { color: '#e0713f', center: '#f2c14e', petals: 6, shape: 'round' };
    var petals = f.petals || 5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation || 0);
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(38,48,59,0.22)';
    ctx.lineWidth = Math.max(1, r * 0.04);
    for (var i = 0; i < petals; i++) {
      ctx.save();
      ctx.rotate((i / petals) * Math.PI * 2);
      ctx.beginPath();
      if (f.shape === 'point') {
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(r * 0.52, -r * 0.32, r * 0.98, 0);
        ctx.quadraticCurveTo(r * 0.52, r * 0.32, 0, 0);
      } else {
        ctx.ellipse(r * 0.52, 0, r * 0.54, r * 0.32, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = f.center || '#f2c14e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(38,48,59,0.3)';
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.stroke();
    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  var cityArtCache = {};

  // 读取城市插画；未就绪时先画占位，加载完成后回调重绘
  function cityArt(region, onReady) {
    var src = window.TB_ASSETS && window.TB_ASSETS.cities && window.TB_ASSETS.cities[region.id];
    if (!src) { return null; }
    var entry = cityArtCache[src];
    if (!entry) {
      entry = cityArtCache[src] = { img: new Image(), ready: false, waiters: [] };
      entry.img.decoding = 'async';
      entry.img.onload = function () {
        entry.ready = true;
        var list = entry.waiters;
        entry.waiters = [];
        list.forEach(function (fn) { fn(); });
      };
      entry.img.onerror = function () { entry.waiters = []; };
      entry.img.src = src;
    }
    if (entry.ready) { return entry.img; }
    if (onReady) { entry.waiters.push(onReady); }
    return null;
  }

  function drawTileStamp(ctx, cx, cy, r, region, index, img) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.055 + index * 0.028);
    var s = r * 1.14;
    var pad = 9;
    var inner = s - pad * 2;

    ctx.fillStyle = 'rgba(255,253,247,0.96)';
    ctx.fillRect(-s / 2, -s / 2, s, s);

    if (img) {
      // 城市插画裁进邮票画框，横向取景按格子错开
      var iw = img.naturalWidth;
      var ih = img.naturalHeight;
      var scale = Math.max(inner / iw, inner / ih);
      var dw = iw * scale;
      var dh = ih * scale;
      var focus = [0.5, 0.3, 0.7, 0.45][index % 4];
      var dx = -inner / 2 - (dw - inner) * focus;
      var dy = -inner / 2 - (dh - inner) * 0.42;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-inner / 2, -inner / 2, inner, inner);
      ctx.clip();
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 4;
      ctx.strokeRect(-inner / 2, -inner / 2, inner, inner);
      // 右下角城市简称小印
      ctx.beginPath();
      ctx.arc(s / 2 - 17, s / 2 - 17, 17, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,253,247,0.96)';
      ctx.fill();
      ctx.strokeStyle = region.theme.accent;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = region.theme.accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 19px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText(region.short || '城', s / 2 - 17, s / 2 - 16);
    } else {
      ctx.strokeStyle = 'rgba(38,48,59,0.20)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-s / 2 + pad, -s / 2 + pad, inner, inner);
      ctx.fillStyle = region.theme.accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(r * 0.78) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText(region.short || '城', 0, -6);
      ctx.strokeStyle = 'rgba(38,48,59,0.40)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 0.28, s * 0.27);
      ctx.quadraticCurveTo(0, s * 0.18, s * 0.28, s * 0.27);
      ctx.stroke();
    }

    ctx.strokeStyle = region.theme.accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.restore();
  }

  function tileTexture(region, index, keyword, open) {
    var c = document.createElement('canvas');
    c.width = c.height = 512;
    var ctx = c.getContext('2d');
    var tex = new THREE.CanvasTexture(c);
    if ('encoding' in tex) { tex.encoding = THREE.sRGBEncoding; }

    function paint() {
      var img = cityArt(region);
      var f = flowerOf(region);
      ctx.clearRect(0, 0, 512, 512);

      roundRectPath(ctx, 30, 30, 452, 452, 26);
      ctx.fillStyle = open ? 'rgba(255,250,240,0.98)' : 'rgba(255,253,247,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(38,48,59,0.32)';
      ctx.lineWidth = 4;
      ctx.stroke();

      roundRectPath(ctx, 52, 52, 408, 408, 14);
      ctx.strokeStyle = 'rgba(38,48,59,0.12)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 12]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(256, 188, 118, 0, Math.PI * 2);
      ctx.fillStyle = region.theme.accent;
      ctx.fill();
      ctx.restore();
      drawTileStamp(ctx, 256, 188, 92, region, index, img);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = open ? region.theme.accent : '#98a2ad';
      ctx.font = '800 46px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(('0' + (index + 1)).slice(-2), 74, 96);
      ctx.textAlign = 'center';

      if (open && keyword) {
        ctx.fillStyle = '#26303b';
        var fs = keyword.word.length > 5 ? 44 : 54;
        ctx.font = '800 ' + fs + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(keyword.word, 256, 366);
        ctx.fillStyle = '#8a95a1';
        ctx.font = '600 24px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText('已解锁 · 再跳一次也可以', 256, 426);
      } else {
        ctx.fillStyle = '#26303b';
        ctx.font = '700 32px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText('目标格 · TARGET', 256, 348);
        ctx.font = '800 88px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillStyle = region.theme.accent;
        ctx.fillText('?', 256, 430);
      }
    }

    cityArt(region, function () {
      paint();
      tex.needsUpdate = true;
    });
    paint();
    return tex;
  }

  function buildExplore(region) {
    var mount = document.getElementById('explore-mount');
    var labelHost = document.getElementById('explore-labels');
    var sceneEl = document.getElementById('scene-explore');
    if (!mount || !labelHost || !sceneEl) { return; }

    mount.innerHTML = '';
    labelHost.innerHTML = '';

    var f = flowerOf(region);
    sceneEl.style.setProperty('--region-accent', region.theme.accent);
    sceneEl.style.setProperty('--region-soft', region.theme.soft);
    sceneEl.style.setProperty('--region-land', region.theme.land);
    sceneEl.style.setProperty('--region-flower', f.color);
    sceneEl.classList.add('is-ready');

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    if ('outputEncoding' in renderer) { renderer.outputEncoding = THREE.sRGBEncoding; }
    mount.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(50, 1, 0.1, 160);

    scene.add(new THREE.HemisphereLight(0xfffaf0, 0x9b8a74, 0.95));
    var key = new THREE.DirectionalLight(0xfff0d8, 0.85);
    key.position.set(6, 12, 8);
    scene.add(key);
    var fill = new THREE.DirectionalLight(0xcfe1ff, 0.35);
    fill.position.set(-7, 5, -4);
    scene.add(fill);

    var world = new THREE.Group();
    scene.add(world);

    /* ---- 云海：把“地面”和“上空”放在同一屏 ---- */
    var cloudTex = cloudTexture();
    var clouds = [];
    for (var ci = 0; ci < 22; ci++) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, opacity: 0.28 + (ci % 4) * 0.06, depthWrite: false
      }));
      var cw = 5.5 + (ci % 5) * 2.2;
      sp.scale.set(cw, cw * 0.5, 1);
      sp.position.set(-16 + (ci * 7.3) % 32, -3.2 + (ci % 3) * 0.5, 10 - (ci * 3.7) % 34);
      world.add(sp);
      clouds.push({ sprite: sp, baseX: sp.position.x, speed: 0.06 + (ci % 5) * 0.02, phase: ci });
    }

    /* ---- 目标格 ---- */
    var keywords = region.keywords || [];
    var n = keywords.length;
    var SPACING = 3.5;
    var tiles = [];
    var pickables = [];
    var accentColor = new THREE.Color(region.theme.accent);
    var softColor = new THREE.Color(region.theme.soft);
    var litColor = new THREE.Color(region.theme.soft).lerp(new THREE.Color(0xfff3d8), 0.45);

    function buildTile(index, kw) {
      var px = Math.sin(index * 0.92) * 2.05;
      var py = 0.15 + Math.sin(index * 1.55) * 0.26;
      var pz = 5 - index * SPACING;

      var g = new THREE.Group();
      g.position.set(px, py, pz);
      world.add(g);

      var slabMat = lam(softColor.clone());
      var slab = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.36, 2.7), slabMat);
      slab.userData.index = index;
      g.add(slab);
      pickables.push(slab);

      var edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(slab.geometry),
        new THREE.LineBasicMaterial({ color: WORLD_INK, transparent: true, opacity: 0.85 })
      );
      g.add(edge);

      var texClosed = tileTexture(region, index, kw, false);
      var texOpen = tileTexture(region, index, kw, true);
      if (renderer.capabilities) {
        var maxAniso = renderer.capabilities.getMaxAnisotropy();
        texClosed.anisotropy = maxAniso;
        texOpen.anisotropy = maxAniso;
      }
      var topMat = new THREE.MeshBasicMaterial({ map: texClosed, transparent: true, depthWrite: true });
      var top = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 2.56), topMat);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.184;
      g.add(top);

      // 目标框：四条粗边框 + 四个角柱
      var barMat = lam(accentColor.clone());
      var bars = [
        [0, 0.25, -1.46, 3.06, 0.14, 0.14],
        [0, 0.25, 1.46, 3.06, 0.14, 0.14],
        [-1.46, 0.25, 0, 0.14, 0.14, 3.06],
        [1.46, 0.25, 0, 0.14, 0.14, 3.06]
      ];
      bars.forEach(function (b) {
        box(g, b[3], b[4], b[5], barMat, b[0], b[1], b[2]);
      });
      [[-1.46, -1.46], [1.46, -1.46], [-1.46, 1.46], [1.46, 1.46]].forEach(function (c) {
        cyl(g, 0.065, 0.085, 0.42, 8, barMat, c[0], 0.36, c[1]);
      });

      // 框内发光环（跳过来时闪一下）
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.62, 0.05, 8, 4),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.y = 0.27;
      g.add(ring);

      // 悬浮小岛：让每块格子都同时属于“地面”和“天空”
      var rock = new THREE.Mesh(
        new THREE.ConeGeometry(1.42, 1.75, 7),
        lam(new THREE.Color(region.theme.land))
      );
      rock.rotation.x = Math.PI;
      rock.position.y = -1.0;
      g.add(rock);
      cone(g, 0.13, 0.42, 5, lam(0x78936b), -0.9, -0.02, 0.95);
      cone(g, 0.1, 0.32, 5, lam(0x6b855e), 1.0, 0.02, -0.86);

      // 对应地标的小模型
      var landmark = null;
      if (region.landmarks) {
        for (var li = 0; li < region.landmarks.length; li++) {
          if (region.landmarks[li].keyword === kw.word) { landmark = region.landmarks[li]; break; }
        }
      }
      if (landmark) {
        var prop = landmarkProp(landmark.kind);
        prop.position.set(0.74, 0.2, -0.7);
        prop.scale.setScalar(0.56);
        g.add(prop);
      }

      var halo = glowSprite('rgba(255,246,222,0.9)', 'rgba(255,214,150,0.22)', 3.4, 0);
      halo.position.y = 0.4;
      g.add(halo);

      var labelEl = document.createElement('div');
      labelEl.className = 'plat-label';
      labelEl.innerHTML = '<b>目标格 ' + (index + 1) + '</b><span>跳过去解锁</span>';
      labelHost.appendChild(labelEl);

      var tile = {
        index: index,
        grp: g,
        slab: slab,
        slabMat: slabMat,
        topMat: topMat,
        texClosed: texClosed,
        texOpen: texOpen,
        barMat: barMat,
        ring: ring,
        halo: halo,
        keyword: kw,
        landmark: landmark,
        pos: new THREE.Vector3(px, py + 0.2, pz),
        baseY: py,
        lit: false,
        pulse: 0,
        hover: 0,
        labelEl: labelEl
      };
      tiles.push(tile);
      return tile;
    }

    var i;
    for (i = 0; i < n; i++) { buildTile(i, keywords[i]); }

    /* ---- 目的地：漂流瓶 ---- */
    var lastTile = tiles[n - 1];
    var bottleBasePos = new THREE.Vector3(
      Math.sin(n * 0.92) * 0.9,
      0.1,
      lastTile.pos.z - 4.6
    );
    var bottleBase = new THREE.Group();
    bottleBase.position.copy(bottleBasePos);
    world.add(bottleBase);

    var baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0, 1.82, 0.46, 40),
      lam(new THREE.Color(region.theme.land))
    );
    baseDisc.position.y = 0.23;
    bottleBase.add(baseDisc);
    var baseRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.98, 0.07, 8, 52),
      new THREE.MeshBasicMaterial({ color: region.theme.accent, transparent: true, opacity: 0.9 })
    );
    baseRim.rotation.x = Math.PI / 2;
    baseRim.position.y = 0.48;
    bottleBase.add(baseRim);
    var baseRock = new THREE.Mesh(
      new THREE.ConeGeometry(1.8, 2.4, 8),
      lam(new THREE.Color(region.theme.land))
    );
    baseRock.rotation.x = Math.PI;
    baseRock.position.y = -1.2;
    bottleBase.add(baseRock);

    var bottleGroup = new THREE.Group();
    bottleGroup.position.y = 0.5;
    bottleGroup.scale.setScalar(3.4);
    var bottle = makeBottle();
    bottleGroup.add(bottle);
    bottleBase.add(bottleGroup);

    var bottleGlow = glowSprite('rgba(255,222,160,0.95)', 'rgba(255,190,100,0.3)', 6.5, 0.5);
    bottleGlow.position.y = 1.7;
    bottleBase.add(bottleGlow);

    var beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.85, 8, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: region.theme.accent, transparent: true, opacity: 0.07,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
    beam.position.y = 4.2;
    bottleBase.add(beam);

    var orbit = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.035, 6, 60),
      new THREE.MeshBasicMaterial({ color: 0xfff4df, transparent: true, opacity: 0.5 })
    );
    orbit.rotation.x = Math.PI / 2;
    orbit.position.y = 0.55;
    bottleBase.add(orbit);

    var bottleHit = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 3.4, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    bottleHit.position.y = 1.5;
    bottleBase.add(bottleHit);
    bottleHit.userData.bottle = true;

    var bottleAnchor = new THREE.Vector3(0, 4.1, 0);

    /* ---- 小鸟 ---- */
    var rigData = makeBirdRig(opts.getBirdType && opts.getBirdType());
    var birdRig = rigData.rig;
    world.add(birdRig);
    // Sprite 原始宽度为 9，缩到 0.3 后约 2.7，与目标格同宽；
    // 旧版几何小鸟保留原有比例。
    var birdBaseScale = rigData.bird.getObjectByName('bird-sprite') ? 0.3 : 0.92;
    birdRig.scale.setScalar(birdBaseScale);

    // Sprite 的飞行帧与待机帧构图不同，切换会让小鸟看起来忽大忽小；
    // 城市漫游里只让几何体小鸟扇翅，Sprite 保持同一张待机图与同一尺寸。
    function setBirdFly(on) {
      var b = rigData.bird;
      if (!b || !b.userData.setFly) { return; }
      if (b.getObjectByName('bird-sprite')) { return; }
      b.userData.setFly(on);
    }

    var current = 0;
    birdRig.position.copy(tiles[0].pos);
    birdRig.rotation.y = Math.PI;

    var visited = visitedMap[region.id] || (visitedMap[region.id] = {});

    /* ---- 相机 ---- */
    var camYaw = 0, camPitch = 0;
    var camLook = new THREE.Vector3();
    var camReady = false;

    function bottleFocus() {
      return new THREE.Vector3(bottleBasePos.x, bottleBasePos.y + 2.0, bottleBasePos.z);
    }

    function updateCamera(dt, snap) {
      var bp = birdRig.position;
      // 竖屏时拉远镜头，保证整排格子与小鸟都在画面里，且落点不被底部信息条挡住
      var aspect = camera.aspect || 1;
      var narrow = Math.max(0, Math.min(1, (1.05 - aspect) / 0.6));
      var dist = 8.2 * (1 + narrow * 0.6);
      var desired = new THREE.Vector3(
        bp.x + Math.sin(camYaw) * dist,
        bp.y + 4.95 + narrow * 0.6 + camPitch,
        bp.z + Math.cos(camYaw) * dist
      );
      var focus = bp.clone().lerp(bottleFocus(), 0.46 - narrow * 0.09);
      focus.y += 0.55 - narrow * 1.05;
      if (snap || !camReady) {
        camera.position.copy(desired);
        camLook.copy(focus);
        camReady = true;
      } else {
        var k = 1 - Math.pow(0.0025, Math.min(dt, 0.05));
        camera.position.lerp(desired, k);
        camLook.lerp(focus, k);
      }
      camera.lookAt(camLook);
    }

    /* ---- 交互 ---- */
    var raycaster = new THREE.Raycaster();
    var ndc = new THREE.Vector2();
    var dragging = false;
    var moved = 0;
    var lastX = 0, lastY = 0;
    var pointerId = null;
    var hop = null;
    var bottleFly = null;
    var squash = 0;
    var hovered = null;

    function setNdc(clientX, clientY) {
      var rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    function pick(clientX, clientY) {
      setNdc(clientX, clientY);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.intersectObject(bottleHit, false).length) { return { bottle: true }; }
      if (raycaster.intersectObject(rigData.proxy, false).length) { return { bird: true }; }
      var hits = raycaster.intersectObjects(pickables, false);
      if (hits.length) {
        return { index: hits[0].object.userData.index };
      }
      return null;
    }

    function onDown(e) {
      dragging = true;
      moved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      pointerId = e.pointerId;
      try { renderer.domElement.setPointerCapture(e.pointerId); } catch (err) {}
      renderer.domElement.style.cursor = 'grabbing';
    }

    function onMove(e) {
      if (dragging) {
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        camYaw = clamp(camYaw - dx * 0.0042, -0.72, 0.72);
        camPitch = clamp(camPitch + dy * 0.005, -1.0, 1.3);
        return;
      }
      if (hop || bottleFly) { return; }
      var hit = pick(e.clientX, e.clientY);
      var nextHover = hit && typeof hit.index === 'number' ? hit.index : null;
      if (nextHover !== hovered) {
        hovered = nextHover;
        renderer.domElement.style.cursor = (hit ? 'pointer' : 'grab');
      }
    }

    function onUp(e) {
      if (!dragging) { return; }
      dragging = false;
      try { renderer.domElement.releasePointerCapture(pointerId); } catch (err) {}
      renderer.domElement.style.cursor = 'grab';
      if (moved > 9) { return; }
      var hit = pick(e.clientX, e.clientY);
      if (!hit) { return; }
      if (hit.bottle) { flyToBottle(); return; }
      if (hit.bird) { hopTo(nextIndex()); return; }
      if (typeof hit.index === 'number') { hopTo(hit.index); }
    }

    function onLeave() {
      dragging = false;
      hovered = null;
      renderer.domElement.style.cursor = 'grab';
    }

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointercancel', onUp);
    renderer.domElement.addEventListener('pointerleave', onLeave);

    /* ---- HUD ---- */
    var elTitle = document.getElementById('explore-title');
    var elEn = document.getElementById('explore-en');
    var elTagline = document.getElementById('explore-tagline');
    var elGreeting = document.getElementById('world-greeting');
    var elIntro = document.getElementById('explore-intro');
    var elFlower = document.getElementById('explore-flower-name');
    var elFlowerMark = document.getElementById('explore-flower-mark');
    var elFoods = document.getElementById('explore-foods');
    var elKeywords = document.getElementById('explore-keywords');
    var elCount = document.getElementById('explore-count');
    var elTotal = document.getElementById('explore-total');
    var elBar = document.getElementById('explore-bar-fill');
    var elHint = document.getElementById('explore-hint');
    var card = document.getElementById('landmark-card');

    if (elTitle) { elTitle.textContent = region.name; }
    if (elEn) { elEn.textContent = region.en; }
    if (elTagline) { elTagline.textContent = region.tagline; }
    if (elGreeting) { elGreeting.textContent = region.greeting || ('你好，' + region.name + '。'); }
    if (elIntro) { elIntro.textContent = region.intro || ''; }
    if (elFlower) {
      var lm0 = (region.landmarks && region.landmarks[0]) || null;
      elFlower.textContent = lm0 ? lm0.name : (region.tagline || region.name);
    }
    if (elFlowerMark) {
      elFlowerMark.innerHTML = '<span class="explore-stamp-char">' + (region.short || '城') + '</span>';
    }
    if (elFoods) { elFoods.textContent = (region.foods || []).join(' · '); }
    if (elHint) { elHint.textContent = '点一下发光的格子跳过去 · 拖动可以看看四周'; }
    if (elKeywords) {
      var chipHtml = '';
      for (i = 0; i < n; i++) {
        chipHtml += '<button class="kw-chip" type="button" data-i="' + i + '">' +
          '<i style="width:' + Math.round((keywords[i].weight || 0) * 100) + '%"></i>' +
          '<b>' + keywords[i].word + '</b><em>' + Math.round((keywords[i].weight || 0) * 100) + '%</em></button>';
      }
      elKeywords.innerHTML = chipHtml;
      elKeywords.addEventListener('click', onKeywordClick);
    }

    function updateProgress() {
      var lit = tiles.filter(function (p) { return p.lit; }).length;
      if (elCount) { elCount.textContent = String(lit); }
      if (elTotal) { elTotal.textContent = String(n); }
      if (elBar) { elBar.style.width = (lit / Math.max(n, 1) * 100).toFixed(1) + '%'; }
      if (elKeywords) {
        tiles.forEach(function (p) {
          var chip = elKeywords.querySelector('.kw-chip[data-i="' + p.index + '"]');
          if (chip) { chip.classList.toggle('is-lit', p.lit); }
        });
      }
    }

    function setTileOpen(p) {
      p.topMat.map = p.texOpen;
      p.topMat.needsUpdate = true;
      p.labelEl.classList.add('is-lit');
      p.labelEl.innerHTML = '<b>' + p.keyword.word + '</b><span>' + (p.keyword.note || '已解锁') + '</span>';
    }

    function showUnlock(p) {
      if (!card) { return; }
      var lm = p.landmark;
      document.getElementById('landmark-era').textContent = '已解锁 · 第 ' + (p.index + 1) + ' 片';
      document.getElementById('landmark-name').textContent = p.keyword.word;
      var desc = p.keyword.note || '';
      if (lm) {
        desc += '\n' + lm.name + ' · ' + lm.era + '\n' + lm.desc;
      }
      document.getElementById('landmark-desc').textContent = desc;
      card.hidden = false;
      requestAnimationFrame(function () { card.classList.add('is-show'); });
    }

    function hideUnlock() {
      if (!card) { return; }
      card.classList.remove('is-show');
      setTimeout(function () { if (!card.classList.contains('is-show')) { card.hidden = true; } }, 240);
    }

    function onKeywordClick(e) {
      var b = e.target && e.target.closest ? e.target.closest('.kw-chip') : null;
      if (!b) { return; }
      hopTo(parseInt(b.dataset.i, 10));
    }

    function litTile(p) {
      if (!p.lit) {
        p.lit = true;
        visited[p.index] = true;
        p.pulse = performance.now();
        setTileOpen(p);
      }
      updateProgress();
    }

    tiles.forEach(function (p) {
      if (visited[p.index]) {
        p.lit = true;
        p.slabMat.color.copy(litColor);
        p.topMat.map = p.texOpen;
        p.topMat.needsUpdate = true;
        p.labelEl.classList.add('is-lit');
        p.labelEl.innerHTML = '<b>' + p.keyword.word + '</b><span>' + (p.keyword.note || '已解锁') + '</span>';
      }
    });

    function nextIndex() {
      for (var k = 0; k < n; k++) {
        var idx = (current + 1 + k) % n;
        if (!tiles[idx].lit) { return idx; }
      }
      return (current + 1) % n;
    }

    function hopTo(index) {
      if (hop || bottleFly || !tiles[index]) { return; }
      if (index === current) { showUnlock(tiles[index]); return; }
      var target = tiles[index];
      var from = birdRig.position.clone();
      var to = target.pos.clone();
      var dist = from.distanceTo(to);
      hop = {
        start: performance.now(),
        dur: Math.min(1180, 760 + dist * 26),
        from: from,
        to: to,
        arc: 1.05 + dist * 0.17,
        index: index
      };
      birdRig.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
      setBirdFly(true);
      hideUnlock();
      if (elHint) { elHint.textContent = '飞过去啦，目的地一直在前面'; }
    }

    function flyToBottle() {
      if (hop || bottleFly) {
        if (!bottleFly && !hop && opts.onOpenBottle) { opts.onOpenBottle(region.id); }
        return;
      }
      var target = new THREE.Vector3(bottleBasePos.x, bottleBasePos.y + 0.35, bottleBasePos.z + 2.35);
      var from = birdRig.position.clone();
      bottleFly = {
        start: performance.now(),
        dur: 1000,
        from: from,
        to: target,
        arc: 2.2,
        focus: bottleBasePos
      };
      birdRig.rotation.y = Math.atan2(target.x - from.x, target.z - from.z);
      setBirdFly(true);
      hideUnlock();
      if (elHint) { elHint.textContent = '正在飞向漂流瓶…'; }
    }

    function onArriveBottle() {
      setBirdFly(false);
      if (opts.onOpenBottle) { opts.onOpenBottle(region.id); }
    }

    /* ---- 目的地标记 & 按钮 ---- */
    var destMarker = document.getElementById('dest-marker');
    function onDestClick(e) {
      e.preventDefault();
      flyToBottle();
    }
    if (destMarker) { destMarker.addEventListener('click', onDestClick); }

    function onKey(e) {
      if (!sceneEl.classList.contains('is-active')) { return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === ' ') {
        e.preventDefault();
        hopTo(nextIndex());
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        hopTo((current - 1 + n) % n);
      } else if (e.key === 'b' || e.key === 'B') {
        flyToBottle();
      }
    }
    document.addEventListener('keydown', onKey);

    /* ---- 尺寸 ---- */
    function resize() {
      var w = mount.clientWidth || 1;
      var h = mount.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    }

    /* ---- 动画 ---- */
    var clock = new THREE.Clock();
    var rafId = null;
    var running = false;
    var temp = new THREE.Vector3();

    function animate() {
      rafId = requestAnimationFrame(animate);
      var dt = Math.min(clock.getDelta(), 0.05);
      var t = clock.elapsedTime;
      var now = performance.now();
      var vw = mount.clientWidth || 1;
      var vh = mount.clientHeight || 1;

      if (!dragging) {
        camYaw *= 0.985;
        camPitch *= 0.985;
      }

      clouds.forEach(function (c) {
        c.sprite.position.x = c.baseX + Math.sin(t * c.speed + c.phase) * 2.2;
        c.sprite.position.y += Math.sin(t * 0.4 + c.phase) * 0.0015;
      });

      if (rigData.bird.userData.update) { rigData.bird.userData.update(t); }

      if (hop) {
        var pRaw = clamp((now - hop.start) / hop.dur, 0, 1);
        var p = clamp((pRaw - 0.16) / 0.84, 0, 1);
        var e = p * p * (3 - 2 * p);
        birdRig.position.lerpVectors(hop.from, hop.to, e);
        birdRig.position.y += Math.sin(Math.PI * e) * hop.arc;
        // 尺寸保持稳定：只做轻微倾斜，不再缩放
        birdRig.scale.setScalar(birdBaseScale);
        birdRig.rotation.z = Math.sin(p * Math.PI * 2) * 0.055;
        if (pRaw >= 1) {
          var idx = hop.index;
          hop = null;
          birdRig.rotation.z = 0;
          birdRig.position.copy(tiles[idx].pos);
          birdRig.scale.setScalar(birdBaseScale);
          setBirdFly(false);
          current = idx;
          squash = 0;
          litTile(tiles[idx]);
          showUnlock(tiles[idx]);
          if (tiles.every(function (q) { return q.lit; }) && opts.onToast) {
            opts.onToast('已点亮 ' + region.name + ' 的全部关键词，去取漂流瓶吧');
          }
        }
      } else if (bottleFly) {
        var bp2 = clamp((now - bottleFly.start) / bottleFly.dur, 0, 1);
        var be = bp2 < 0.5 ? 2 * bp2 * bp2 : 1 - Math.pow(-2 * bp2 + 2, 2) / 2;
        birdRig.position.lerpVectors(bottleFly.from, bottleFly.to, be);
        birdRig.position.y += Math.sin(Math.PI * be) * bottleFly.arc;
        birdRig.rotation.z = Math.sin(be * Math.PI * 2) * 0.08;
        if (bp2 >= 1) {
          bottleFly = null;
          birdRig.rotation.z = 0;
          birdRig.scale.setScalar(birdBaseScale);
          onArriveBottle();
        }
      } else {
        birdRig.position.x = tiles[current].pos.x;
        birdRig.position.y = tiles[current].pos.y + Math.sin(t * 2.0) * 0.02;
        birdRig.position.z = tiles[current].pos.z;
      }

      /* 目标格状态 */
      tiles.forEach(function (pl) {
        var targetColor = pl.lit ? litColor : softColor;
        pl.slabMat.color.lerp(targetColor, 0.08);
        var isCurrent = pl.index === current;
        var isHover = hovered === pl.index;
        var lift = (isHover ? 0.16 : 0) + (isCurrent ? 0.06 : 0);
        pl.grp.position.y = pl.baseY + lift + Math.sin(t * 1.4 + pl.index) * 0.045;
        var s = isHover ? 1.035 : 1;
        pl.grp.scale.x += (s - pl.grp.scale.x) * 0.14;
        pl.grp.scale.z = pl.grp.scale.x;
        var ringTarget = isCurrent ? 0.75 : (isHover ? 0.5 : 0);
        pl.ring.material.opacity += (ringTarget - pl.ring.material.opacity) * 0.12;
        var haloTarget = (isCurrent || isHover) ? 0.42 : 0;
        pl.halo.material.opacity += (haloTarget - pl.halo.material.opacity) * 0.1;
        if (pl.pulse) {
          var pp = clamp((now - pl.pulse) / 760, 0, 1);
          var pulseS = 1 + Math.sin(pp * Math.PI) * 0.09 * (1 - pp);
          pl.grp.scale.set(pulseS, 1 + Math.sin(pp * Math.PI) * 0.05, pulseS);
          if (pp >= 1) {
            pl.pulse = 0;
            pl.grp.scale.set(1, 1, 1);
          }
        }
      });

      /* 漂流瓶动态 */
      bottleGroup.position.y = 0.5 + Math.sin(t * 1.5) * 0.09;
      bottle.rotation.y = t * 0.5;
      bottleGlow.material.opacity = 0.52 + Math.sin(t * 1.9) * 0.14;
      beam.material.opacity = 0.05 + Math.sin(t * 1.3) * 0.02;
      orbit.rotation.z = t * 0.25;
      orbit.material.opacity = 0.35 + Math.sin(t * 1.2) * 0.12;

      updateCamera(dt, false);

      /* 目标格文字跟随（只显示当前 / 下一格 / 已点亮，避免远处标签堆叠） */
      var guideIdx = nextIndex();
      tiles.forEach(function (pl) {
        temp.set(0, 1.15, 0);
        pl.grp.localToWorld(temp);
        temp.project(camera);
        var x = (temp.x * 0.5 + 0.5) * vw;
        var y = (-temp.y * 0.5 + 0.5) * vh;
        pl.labelEl.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        var vis = temp.z < 1 && x > -80 && x < vw + 80;
        var show = pl.index === guideIdx || hovered === pl.index;
        pl.labelEl.style.opacity = (vis && show) ? '0.95' : '0';
      });

      /* 漂流瓶标记跟随 */
      if (destMarker) {
        temp.copy(bottleAnchor);
        bottleBase.localToWorld(temp);
        temp.project(camera);
        var dx2 = (temp.x * 0.5 + 0.5) * vw;
        var dy2 = (-temp.y * 0.5 + 0.5) * vh;
        // 小屏：固定在信息面板下方的右侧，避免遮挡地面信息
        if (vw <= 980) {
          // 小屏：收进信息面板右上角，始终可见又不挡路
          dx2 = vw - 80;
          dy2 = 132;
        }
        var onScreen = temp.z < 1;
        destMarker.style.transform = 'translate(-50%,-100%) translate(' + dx2.toFixed(1) + 'px,' + dy2.toFixed(1) + 'px)';
        destMarker.style.opacity = onScreen ? '1' : '0.2';
        destMarker.classList.toggle('is-near', bottleBasePos.distanceTo(birdRig.position) < 4.5);
      }

      renderer.render(scene, camera);
    }

    function start() {
      if (running) { return; }
      running = true;
      clock.start();
      rafId = requestAnimationFrame(animate);
      renderer.domElement.style.cursor = 'grab';
    }

    function stop() {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      clock.stop();
    }

    function destroy() {
      stop();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointercancel', onUp);
      renderer.domElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('keydown', onKey);
      if (elKeywords) { elKeywords.removeEventListener('click', onKeywordClick); }
      if (destMarker) { destMarker.removeEventListener('click', onDestClick); }
      disposeObject(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      labelHost.innerHTML = '';
    }

    resize();
    updateCamera(0.016, true);

    /* 起点：第一片关键词默认点亮 */
    litTile(tiles[0]);
    showUnlock(tiles[0]);

    explore = {
      region: region,
      renderer: renderer,
      resize: resize,
      start: start,
      stop: stop,
      destroy: destroy,
      next: function () { hopTo(nextIndex()); },
      openBottle: function () { flyToBottle(); },
      canvas: renderer.domElement
    };
    start();
  }

  /* =========================================================
     飞鸟巢：3D 木质温馨小屋
     ========================================================= */
  function buildNest(region) {
    var mount = document.getElementById('nest-mount');
    if (!mount) { return; }
    mount.innerHTML = '';

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    if ('outputEncoding' in renderer) { renderer.outputEncoding = THREE.sRGBEncoding; }
    mount.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x2d2438, 13, 30);

    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    camera.position.set(0, 2.7, 7.4);
    camera.lookAt(0, 1.45, 0);

    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x3a2a20, 0.55));
    var moonLight = new THREE.DirectionalLight(0xbfd4ff, 0.35);
    moonLight.position.set(-4, 6, 3);
    scene.add(moonLight);

    var doorLight = new THREE.PointLight(0xffb066, 1.5, 9, 2);
    doorLight.position.set(0, 1.55, 2.4);
    scene.add(doorLight);

    var roofLight = new THREE.PointLight(0xff9a4a, 0.55, 6, 2);
    roofLight.position.set(-1.3, 2.1, 1.3);
    scene.add(roofLight);

    var world = new THREE.Group();
    scene.add(world);

    /* ---- 地面 ---- */
    var ground = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 48),
      new THREE.MeshLambertMaterial({ color: 0x6e8a63 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    world.add(ground);

    var clearing = new THREE.Mesh(
      new THREE.CircleGeometry(3.6, 40),
      new THREE.MeshLambertMaterial({ color: 0x8aa273 })
    );
    clearing.rotation.x = -Math.PI / 2;
    clearing.position.y = 0.005;
    world.add(clearing);

    /* ---- 石阶 ---- */
    for (var s = 0; s < 4; s++) {
      var step = new THREE.Mesh(
        new THREE.BoxGeometry(0.9 - s * 0.08, 0.1, 0.42),
        lam(0xb9b2a2)
      );
      step.position.set(0.05, 0.04, 1.75 + s * 0.5);
      world.add(step);
    }

    /* ---- 小屋 ---- */
    var cabin = new THREE.Group();
    world.add(cabin);

    var stone = lam(0x8f8a7c);
    var wood = lam(0xb07a52);
    var woodDark = lam(0x7a4c31);
    var woodLight = lam(0xc08a60);
    var roofMat = lam(0x7d4630);
    var roofEdge = lam(0x8f5539);

    // 石基
    box(cabin, 3.7, 0.32, 3.0, stone, 0, 0.16, 0);
    // 墙体
    box(cabin, 3.3, 1.9, 2.55, wood, 0, 1.25, 0);
    // 木板横纹（正面）
    for (var i = 0; i < 6; i++) {
      box(cabin, 3.24, 0.035, 0.03, woodLight, 0, 0.52 + i * 0.29, 1.285);
    }
    // 四角立柱
    [[-1.62, 1.22], [1.62, 1.22], [-1.62, -1.22], [1.62, -1.22]].forEach(function (p) {
      box(cabin, 0.13, 1.98, 0.13, woodDark, p[0], 1.25, p[1]);
    });
    // 屋顶（四坡）
    var roof = new THREE.Mesh(new THREE.ConeGeometry(2.68, 1.5, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.9;
    cabin.add(roof);
    var roofRim = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.12, 3.1), roofEdge);
    roofRim.position.y = 2.2;
    cabin.add(roofRim);

    // 门
    box(cabin, 0.78, 1.2, 0.1, lam(0x5d3a24), 0, 0.86, 1.29);
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), lam(0xd9a24d));
    knob.position.set(0.25, 0.86, 1.36);
    cabin.add(knob);
    // 门框
    box(cabin, 0.94, 0.08, 0.14, woodDark, 0, 1.48, 1.3);
    box(cabin, 0.08, 1.26, 0.14, woodDark, -0.47, 0.86, 1.3);
    box(cabin, 0.08, 1.26, 0.14, woodDark, 0.47, 0.86, 1.3);

    // 窗
    var windowGlow = new THREE.MeshBasicMaterial({ color: 0xffc46b });
    var windowGlow2 = new THREE.MeshBasicMaterial({ color: 0xffd792 });
    [-1.02, 1.02].forEach(function (x, wi) {
      var pane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.46), wi ? windowGlow2 : windowGlow);
      pane.position.set(x, 1.42, 1.285);
      cabin.add(pane);
      box(cabin, 0.64, 0.06, 0.06, woodDark, x, 1.42, 1.3);
      box(cabin, 0.06, 0.54, 0.06, woodDark, x, 1.42, 1.3);
      box(cabin, 0.66, 0.06, 0.08, woodDark, x, 1.68, 1.3);
      box(cabin, 0.66, 0.06, 0.08, woodDark, x, 1.16, 1.3);
      var glow = glowSprite('rgba(255,210,140,0.85)', 'rgba(255,170,80,0.18)', 1.5, 0.6);
      glow.position.set(x, 1.42, 1.45);
      cabin.add(glow);
    });

    // 门头招牌
    var signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    var sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#f3dfba';
    sctx.fillRect(8, 8, 496, 112);
    sctx.strokeStyle = '#7a4c31';
    sctx.lineWidth = 8;
    sctx.strokeRect(12, 12, 488, 104);
    sctx.fillStyle = '#5b3a26';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.font = '600 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    sctx.fillText(region.name + ' · ' + region.friend.name + '的飞鸟巢', 256, 66);
    var signTex = new THREE.CanvasTexture(signCanvas);
    var sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 0.46),
      new THREE.MeshBasicMaterial({ map: signTex, transparent: true })
    );
    sign.position.set(0, 1.9, 1.32);
    cabin.add(sign);

    // 灯笼
    var lanternMat = new THREE.MeshBasicMaterial({ color: 0xffb066 });
    [-0.66, 0.66].forEach(function (x) {
      var lantern = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), lanternMat);
      lantern.position.set(x, 1.72, 1.42);
      cabin.add(lantern);
      var halo = glowSprite('rgba(255,200,120,0.95)', 'rgba(255,150,60,0.2)', 0.7, 0.75);
      halo.position.copy(lantern.position);
      cabin.add(halo);
      box(cabin, 0.015, 0.22, 0.015, woodDark, x, 1.9, 1.42);
    });

    // 烟囱
    box(cabin, 0.42, 0.9, 0.42, lam(0x9a6a4d), 1.02, 2.72, -0.52);
    box(cabin, 0.52, 0.1, 0.52, stone, 1.02, 3.2, -0.52);

    // 门口小漂流瓶
    var doorBottle = makeBottle();
    doorBottle.scale.setScalar(0.5);
    doorBottle.position.set(-0.72, 0.33, 1.5);
    cabin.add(doorBottle);

    /* ---- 树 ---- */
    [-2.9, 2.85].forEach(function (x, ti) {
      var tree = new THREE.Group();
      tree.position.set(x, 0, -1.2 - ti * 0.5);
      cyl(tree, 0.09, 0.13, 0.75, 8, lam(0x7a5236), 0, 0.38, 0);
      cone(tree, 0.62, 1.0, 8, lam(0x4f7a52), 0, 1.18, 0);
      cone(tree, 0.46, 0.8, 8, lam(0x5c8a5b), 0, 1.7, 0);
      world.add(tree);
    });

    /* ---- 烟雾 ---- */
    var smokeTex = radialTexture('rgba(240,236,230,0.75)', 'rgba(220,216,210,0.28)');
    var smokes = [];
    for (var si = 0; si < 5; si++) {
      var smoke = new THREE.Sprite(new THREE.SpriteMaterial({
        map: smokeTex, transparent: true, opacity: 0, depthWrite: false
      }));
      smoke.position.set(1.02, 3.3, -0.52);
      smoke.scale.set(0.5, 0.5, 1);
      world.add(smoke);
      smokes.push({ sprite: smoke, phase: si / 5, speed: 0.16 + si * 0.015 });
    }

    /* ---- 萤火虫 ---- */
    var flyGeo = new THREE.BufferGeometry();
    var flyCount = 38;
    var flyArr = new Float32Array(flyCount * 3);
    for (var fi = 0; fi < flyCount; fi++) {
      flyArr[fi * 3] = (Math.random() - 0.5) * 8;
      flyArr[fi * 3 + 1] = 0.3 + Math.random() * 2.4;
      flyArr[fi * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    flyGeo.setAttribute('position', new THREE.BufferAttribute(flyArr, 3));
    var flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({
      color: 0xffd08a, size: 0.055, transparent: true, opacity: 0.85,
      depthWrite: false, blending: THREE.AdditiveBlending
    }));
    world.add(flies);

    /* ---- 月亮 ---- */
    var moon = glowSprite('rgba(255,250,225,1)', 'rgba(255,244,200,0.25)', 2.6, 0.6);
    moon.position.set(-4.2, 5.2, -6);
    world.add(moon);

    /* ---- 场景文字 ---- */
    var birdName = (opts.getBirdName && opts.getBirdName()) || '小旅';
    var blessing = (region.friend.blessing || '').replace(/\{bird\}/g, birdName);
    document.getElementById('nest-region').textContent = region.name;
    document.getElementById('nest-friend').textContent = region.friend.name;
    document.getElementById('nest-blessing').textContent = blessing;

    var clock = new THREE.Clock();
    var rafId = null;
    var running = false;

    function resize() {
      var w = mount.clientWidth || 1;
      var h = mount.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    }

    function animate() {
      rafId = requestAnimationFrame(animate);
      var t = clock.getElapsedTime();

      camera.position.x = Math.sin(t * 0.16) * 0.32;
      camera.position.y = 2.7 + Math.sin(t * 0.22) * 0.08;
      camera.lookAt(0, 1.45, 0);

      doorLight.intensity = 1.42 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 12.7) * 0.04;
      roofLight.intensity = 0.52 + Math.sin(t * 5.1 + 1) * 0.05;

      smokes.forEach(function (sm) {
        var p = (t * sm.speed + sm.phase) % 1;
        sm.sprite.position.y = 3.32 + p * 1.7;
        sm.sprite.position.x = 1.02 + Math.sin(p * 5 + sm.phase * 8) * 0.16;
        sm.sprite.position.z = -0.52 + Math.cos(p * 3) * 0.1;
        var sc = 0.36 + p * 0.8;
        sm.sprite.scale.set(sc, sc, 1);
        sm.sprite.material.opacity = Math.sin(p * Math.PI) * 0.4;
      });

      flies.rotation.y = t * 0.08;
      flies.position.y = Math.sin(t * 0.7) * 0.08;

      doorBottle.rotation.y = Math.sin(t * 0.8) * 0.3;

      renderer.render(scene, camera);
    }

    function start() {
      if (running) { return; }
      running = true;
      clock.start();
      rafId = requestAnimationFrame(animate);
    }

    function stop() {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      clock.stop();
    }

    function destroy() {
      stop();
      disposeObject(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    }

    resize();
    nest = { region: region, renderer: renderer, resize: resize, start: start, stop: stop, destroy: destroy };
    start();
  }

  /* =========================================================
     对外接口
     ========================================================= */
  function destroyExplore() {
    if (!explore) { return; }
    explore.destroy();
    explore = null;
  }

  function destroyNest() {
    if (!nest) { return; }
    nest.destroy();
    nest = null;
  }

  function enterRegion(id) {
    var region = regionOf(id);
    if (explore && explore.region.id === region.id) {
      if (nest) { nest.stop(); }
      explore.resize();
      explore.start();
      return;
    }
    if (nest) { nest.stop(); }
    destroyExplore();
    buildExplore(region);
  }

  function enterNest(id) {
    var region = regionOf(id);
    if (explore) { explore.stop(); }
    if (nest && nest.region.id === region.id) {
      nest.resize();
      nest.start();
      return;
    }
    destroyNest();
    buildNest(region);
  }

  function stopAll() {
    if (explore) { explore.stop(); }
    if (nest) { nest.stop(); }
  }

  function resize() {
    if (explore) { explore.resize(); }
    if (nest) { nest.resize(); }
  }

  function init(o) {
    opts = o || {};
    var close = document.getElementById('landmark-close');
    if (close) {
      close.addEventListener('click', function () {
        var card = document.getElementById('landmark-card');
        if (card) {
          card.classList.remove('is-show');
          setTimeout(function () { card.hidden = true; }, 240);
        }
      });
    }
  }

  global.Explore = {
    init: init,
    decorateMap: decorateMap,
    enterRegion: enterRegion,
    enterNest: enterNest,
    stopAll: stopAll,
    resize: resize,
    next: function () { if (explore && explore.next) { explore.next(); } },
    openBottle: function () { if (explore && explore.openBottle) { explore.openBottle(); } }
  };
})(window);
