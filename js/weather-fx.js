/* Travel Bird · 动态背景层
 * 从 fx/rain 演示抽取为可复用 canvas 背景：
 * 四种夜雨 + 晴天云海，透明底，叠在地球画面最底层。
 */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  var DEG = Math.PI / 180;

  var PALETTE = {
    white: [226, 244, 255],
    ice: [148, 208, 255],
    gold: [255, 210, 156],
    mint: [186, 240, 231]
  };

  var VARIANTS = {
    meteor: {
      angle: 21, angleJitter: 4,
      speed: [760, 1220], len: [200, 370], width: [1.5, 2.8],
      alpha: [0.64, 0.96], head: [1.3, 2.0], count: 20, minCount: 10,
      colors: ['white', 'white', 'white', 'ice', 'ice', 'gold'],
      gust: 0.012, glint: 0.13
    },
    drift: {
      angle: 8, angleJitter: 3,
      speed: [130, 250], len: [40, 100], width: [1.5, 2.9],
      alpha: [0.22, 0.5], head: [0.9, 1.6], count: 28, minCount: 14,
      colors: ['ice', 'ice', 'white', 'mint', 'gold'],
      gust: 0.02, glint: 0.17
    },
    wind: {
      angle: 33, angleJitter: 5,
      speed: [580, 1060], len: [115, 260], width: [0.95, 1.8],
      alpha: [0.32, 0.68], head: [0.7, 1.15], count: 30, minCount: 13,
      colors: ['white', 'white', 'ice', 'ice', 'mint'],
      gust: 0.075, glint: 0.09
    },
    sparse: {
      angle: 24, angleJitter: 5,
      speed: [340, 560], len: [250, 420], width: [3.0, 4.8],
      alpha: [0.5, 0.8], head: [1.8, 2.8], count: 9, minCount: 6,
      colors: ['white', 'white', 'ice', 'gold', 'gold'],
      gust: 0.012, glint: 0.34
    }
  };
  var ORDER = ['meteor', 'drift', 'wind', 'sparse'];

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function newCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function drawPuff(g, x, y, r, alpha, tint) {
    var col = tint || '255,255,255';
    var gr = g.createRadialGradient(x, y, r * 0.04, x, y, r);
    gr.addColorStop(0, 'rgba(' + col + ',' + alpha + ')');
    gr.addColorStop(0.66, 'rgba(' + col + ',' + (0.98 * alpha) + ')');
    gr.addColorStop(0.86, 'rgba(' + col + ',' + (0.56 * alpha) + ')');
    gr.addColorStop(0.96, 'rgba(' + col + ',' + (0.12 * alpha) + ')');
    gr.addColorStop(1, 'rgba(' + col + ',0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  function buildSprites() {
    var SPR = {};
    Object.keys(PALETTE).forEach(function (key) {
      var col = PALETTE[key];
      var sw = 256, sh = 24;
      var sc = newCanvas(sw, sh);
      var s = sc.getContext('2d');
      var lg = s.createLinearGradient(0, 0, sw - 8, 0);
      lg.addColorStop(0, rgba(col, 0));
      lg.addColorStop(0.32, rgba(col, 0.12));
      lg.addColorStop(0.66, rgba(col, 0.44));
      lg.addColorStop(0.9, rgba(col, 0.9));
      lg.addColorStop(1, 'rgba(255,255,255,1)');
      s.strokeStyle = lg;
      s.lineWidth = 2;
      s.lineCap = 'round';
      s.beginPath();
      s.moveTo(3, sh / 2);
      s.lineTo(sw - 12, sh / 2);
      s.stroke();
      var tip = s.createRadialGradient(sw - 12, sh / 2, 0, sw - 12, sh / 2, 10);
      tip.addColorStop(0, 'rgba(255,255,255,0.95)');
      tip.addColorStop(0.35, rgba(col, 0.48));
      tip.addColorStop(1, rgba(col, 0));
      s.fillStyle = tip;
      s.beginPath();
      s.arc(sw - 12, sh / 2, 10, 0, TAU);
      s.fill();
      SPR[key + 'Trail'] = sc;

      var hw = 128;
      var hc = newCanvas(hw, hw);
      var h = hc.getContext('2d');
      var hg = h.createRadialGradient(hw / 2, hw / 2, 0, hw / 2, hw / 2, hw / 2);
      hg.addColorStop(0, 'rgba(255,255,255,1)');
      hg.addColorStop(0.1, 'rgba(255,255,255,0.96)');
      hg.addColorStop(0.24, rgba(col, 0.66));
      hg.addColorStop(0.48, rgba(col, 0.18));
      hg.addColorStop(1, rgba(col, 0));
      h.fillStyle = hg;
      h.beginPath();
      h.arc(hw / 2, hw / 2, hw / 2, 0, TAU);
      h.fill();
      SPR[key + 'Head'] = hc;
    });

    var st = newCanvas(96, 96);
    var g = st.getContext('2d');
    var glow = g.createRadialGradient(48, 48, 0, 48, 48, 46);
    glow.addColorStop(0, 'rgba(232,250,255,.92)');
    glow.addColorStop(0.26, 'rgba(190,232,255,.26)');
    glow.addColorStop(1, 'rgba(186,228,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 96, 96);
    g.strokeStyle = 'rgba(232,248,255,.46)';
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(23, 23); g.lineTo(73, 73);
    g.moveTo(73, 23); g.lineTo(23, 73);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,1)';
    g.beginPath();
    g.moveTo(48, 4);
    g.quadraticCurveTo(51, 45, 92, 48);
    g.quadraticCurveTo(51, 51, 48, 92);
    g.quadraticCurveTo(45, 51, 4, 48);
    g.quadraticCurveTo(45, 45, 48, 4);
    g.fill();
    SPR.star = st;

    var bw = 192;
    var bc = newCanvas(bw, bw);
    var b = bc.getContext('2d');
    var bg = b.createRadialGradient(bw / 2, bw / 2, 0, bw / 2, bw / 2, bw / 2);
    bg.addColorStop(0, 'rgba(255,228,188,.62)');
    bg.addColorStop(0.18, 'rgba(255,214,160,.30)');
    bg.addColorStop(0.46, 'rgba(255,200,142,.10)');
    bg.addColorStop(1, 'rgba(255,196,134,0)');
    b.fillStyle = bg;
    b.beginPath();
    b.arc(bw / 2, bw / 2, bw / 2, 0, TAU);
    b.fill();
    SPR.bokeh = bc;

    SPR.clouds = [];
    /* 积云 */
    (function () {
      var w = 560, h = 280;
      var c = newCanvas(w, h), g = c.getContext('2d');
      var puffs = [
        [0.18, 0.67, 0.10], [0.25, 0.59, 0.13], [0.32, 0.53, 0.15], [0.40, 0.49, 0.16],
        [0.48, 0.46, 0.17], [0.56, 0.47, 0.16], [0.64, 0.51, 0.15], [0.72, 0.56, 0.13],
        [0.79, 0.63, 0.11], [0.30, 0.67, 0.12], [0.40, 0.70, 0.13], [0.52, 0.71, 0.14],
        [0.63, 0.69, 0.12], [0.72, 0.66, 0.10]
      ];
      puffs.forEach(function (p) { drawPuff(g, p[0] * w, p[1] * h + 12, p[2] * w, 0.38, '104,140,166'); });
      puffs.forEach(function (p) { drawPuff(g, p[0] * w, p[1] * h + 4, p[2] * w, 0.30, '255,231,198'); });
      puffs.forEach(function (p) { drawPuff(g, p[0] * w, p[1] * h, p[2] * w, 0.98); });
      [[0.31, 0.49, 0.085], [0.40, 0.44, 0.095], [0.49, 0.41, 0.10], [0.58, 0.43, 0.09], [0.67, 0.48, 0.08]]
        .forEach(function (p) { drawPuff(g, p[0] * w, p[1] * h - 10, p[2] * w, 1); });
      SPR.clouds.push(c);
    })();
    /* 层云 */
    (function () {
      var w = 560, h = 280;
      var c = newCanvas(w, h), g = c.getContext('2d');
      for (var i = 0; i < 9; i++) drawPuff(g, (0.14 + i * 0.09) * w, 0.61 * h + Math.sin(i) * 5, (0.105 + (i % 3) * 0.022) * w, 0.38, '104,140,166');
      for (var k = 0; k < 9; k++) drawPuff(g, (0.14 + k * 0.09) * w, 0.575 * h, (0.10 + (k % 3) * 0.022) * w, 0.34, '255,233,203');
      for (var j = 0; j < 11; j++) drawPuff(g, (0.11 + j * 0.078) * w, 0.545 * h, (0.085 + (j % 4) * 0.018) * w, 0.97);
      for (var q = 0; q < 6; q++) drawPuff(g, (0.22 + q * 0.11) * w, 0.49 * h, (0.062 + (q % 3) * 0.018) * w, 0.95);
      SPR.clouds.push(c);
    })();
    /* 薄云 */
    (function () {
      var w = 560, h = 280;
      var c = newCanvas(w, h), g = c.getContext('2d');
      for (var i = 0; i < 6; i++) drawPuff(g, (0.20 + i * 0.12) * w, 0.60 * h + Math.sin(i * 1.7) * 6, (0.10 + (i % 2) * 0.02) * w, 0.38, '104,140,166');
      for (var k = 0; k < 6; k++) drawPuff(g, (0.20 + k * 0.12) * w, 0.56 * h, (0.095 + (k % 2) * 0.02) * w, 0.94);
      for (var j = 0; j < 7; j++) drawPuff(g, (0.17 + j * 0.11) * w, 0.52 * h, (0.075 + (j % 3) * 0.02) * w, 0.92);
      SPR.clouds.push(c);
    })();
    return SPR;
  }

  var SPRITES = null;
  var CLOUD_LAYERS = [
    { speed: [6, 10], size: [0.18, 0.26], alpha: [0.34, 0.46], y: [0.06, 0.25] },
    { speed: [13, 21], size: [0.27, 0.40], alpha: [0.46, 0.6], y: [0.11, 0.34] },
    { speed: [26, 40], size: [0.38, 0.55], alpha: [0.58, 0.74], y: [0.18, 0.44] }
  ];

  function createWeatherFX(canvas, options) {
    if (!canvas) { return null; }
    if (!SPRITES) { SPRITES = buildSprites(); }
    var opts = options || {};
    var density = opts.density == null ? 1 : opts.density;
    var stage = canvas.parentElement || canvas;
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, DPR = 1;
    var weather = 'rain';
    var current = 'meteor';
    var modeFade = 0;
    var drops = [], stars = [], sparkles = [], bokehs = [], clouds = [];
    var time = 0, last = 0, rafId = 0;
    var running = false;
    var reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function areaScale() { return clamp(Math.sqrt((W * H) / (1440 * 900)), 0.5, 1.2); }
    function countFor(v) {
      var base = reduce ? v.count * 0.55 : v.count;
      return Math.max(v.minCount, Math.round(base * areaScale() * density));
    }

    function spawnDrop(v, initial) {
      var angle = (v.angle + rand(-v.angleJitter, v.angleJitter)) * DEG;
      var depth = rand(0.58, 1.08);
      var speed = rand(v.speed[0], v.speed[1]) * clamp(Math.sqrt(H / 900), 0.86, 1.16);
      var len = rand(v.len[0], v.len[1]) * clamp(Math.sqrt(H / 900), 0.82, 1.14) * (0.82 + depth * 0.2);
      return {
        a: angle,
        x: initial ? rand(-0.1, 1.2) * W : rand(0.05, 1.28) * W,
        y: initial ? rand(-0.15, 1.08) * H : -len - rand(0, H * 0.18),
        speed: speed,
        len: len,
        width: rand(v.width[0], v.width[1]) * (0.7 + depth * 0.4),
        alpha: rand(v.alpha[0], v.alpha[1]) * (0.72 + depth * 0.28),
        headVal: rand(v.head[0], v.head[1]) * (0.72 + depth * 0.28),
        color: v.colors[(Math.random() * v.colors.length) | 0],
        depth: depth,
        fade: initial ? rand(0.3, 1) : 0,
        ph: rand(0, TAU),
        tw: rand(1.4, 3.2),
        glint: Math.random() < v.glint,
        glintRot: rand(0, TAU)
      };
    }

    function rebuildDrops() {
      var v = VARIANTS[current];
      var n = countFor(v);
      drops = [];
      for (var i = 0; i < n; i++) drops.push(spawnDrop(v, true));
    }

    function rebuildStars() {
      var area = areaScale();
      stars = [];
      var starCount = Math.round(clamp(72 * area * density, 26, 96));
      for (var i = 0; i < starCount; i++) {
        stars.push({
          x: rand(0, W), y: rand(0, H * 0.88),
          r: Math.random() < 0.82 ? rand(0.7, 1.5) : rand(1.4, 2.6),
          base: rand(0.24, 0.86), ph: rand(0, TAU), sp: rand(0.5, 1.9)
        });
      }
      sparkles = [];
      var sparkCount = W < 700 ? 2 : 3;
      for (var s = 0; s < sparkCount; s++) {
        sparkles.push({
          x: rand(0.05, 0.95) * W, y: rand(0.08, 0.42) * H,
          scale: rand(8, 17), rot: rand(0, TAU), rotSp: rand(-0.1, 0.1),
          ph: rand(0, TAU), sp: rand(0.35, 0.8), alpha: rand(0.55, 0.9)
        });
      }
      bokehs = [];
      var bokehCount = W < 700 ? 4 : 6;
      for (var b = 0; b < bokehCount; b++) {
        bokehs.push({
          x: rand(0.03, 0.97) * W, y: rand(0.07, 0.46) * H,
          bx: 0, by: 0, r: rand(16, 52), ampX: rand(10, 34), ampY: rand(6, 22),
          ph: rand(0, TAU), sp: rand(0.05, 0.16), alpha: rand(0.12, 0.3)
        });
        var bo = bokehs[bokehs.length - 1];
        bo.bx = bo.x; bo.by = bo.y;
      }
    }

    function rebuildClouds() {
      clouds = [];
      var baseCounts = W < 620 ? [2, 2, 2] : [3, 3, 3];
      for (var l = 0; l < CLOUD_LAYERS.length; l++) {
        var lay = CLOUD_LAYERS[l];
        for (var i = 0; i < baseCounts[l]; i++) {
          var w = clamp(W * rand(lay.size[0], lay.size[1]), 170, 1180);
          var h = w * 0.5;
          clouds.push({
            sprite: (Math.random() * SPRITES.clouds.length) | 0,
            x: rand(-w * 0.6, W + w * 0.6), y: rand(lay.y[0], lay.y[1]) * H,
            w: w, h: h, speed: rand(lay.speed[0], lay.speed[1]),
            alpha: rand(lay.alpha[0], lay.alpha[1]) * density,
            bobPh: rand(0, TAU), bobSp: rand(0.15, 0.4), bobAmp: rand(2, 7)
          });
        }
      }
      clouds.sort(function (a, b) { return a.alpha - b.alpha; });
      if (reduce) clouds = clouds.slice(0, Math.ceil(clouds.length * 0.6));
    }

    function rebuildScene() {
      modeFade = 0;
      if (weather === 'rain') { rebuildDrops(); rebuildStars(); }
      else { rebuildClouds(); }
    }

    function resize() {
      if (!canvas || !stage) { return; }
      W = stage.clientWidth || global.innerWidth;
      H = stage.clientHeight || global.innerHeight;
      DPR = Math.min(global.devicePixelRatio || 1, W < 700 ? 1.6 : 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      rebuildScene();
    }

    function drawStars() {
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        var a = st.base * (0.68 + 0.32 * Math.sin(time * st.sp + st.ph)) * modeFade;
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        var warm = (i % 4 === 0);
        if (st.r < 1.35) {
          ctx.fillStyle = warm ? '#ffe7b8' : '#f2fbff';
          ctx.fillRect(st.x, st.y, st.r, st.r);
        } else {
          ctx.fillStyle = warm ? '#fff1cf' : '#ffffff';
          ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TAU); ctx.fill();
        }
      }
    }

    function drawBokeh() {
      for (var i = 0; i < bokehs.length; i++) {
        var b = bokehs[i];
        var x = b.bx + Math.sin(time * b.sp + b.ph) * b.ampX;
        var y = b.by + Math.cos(time * b.sp * 0.82 + b.ph) * b.ampY;
        var a = b.alpha * (0.7 + 0.3 * Math.sin(time * 0.42 + b.ph)) * modeFade;
        ctx.globalAlpha = a;
        ctx.drawImage(SPRITES.bokeh, x - b.r, y - b.r, b.r * 2, b.r * 2);
      }
    }

    function drawSparkles() {
      for (var i = 0; i < sparkles.length; i++) {
        var s = sparkles[i];
        var a = s.alpha * (0.55 + 0.45 * Math.sin(time * s.sp + s.ph)) * modeFade;
        var size = s.scale * 2;
        ctx.globalAlpha = a;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot + time * s.rotSp);
        ctx.drawImage(SPRITES.star, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }

    function drawDrops(dt) {
      for (var i = 0; i < drops.length; i++) {
        var p = drops[i];
        var gust = VARIANTS[current].gust;
        var a = p.a + (Math.sin(time * 1.35 + p.ph) * 0.6 + Math.sin(time * 0.57 + p.ph * 1.7) * 0.4) * gust * 4.6;
        p.x -= Math.sin(a) * p.speed * dt;
        p.y += Math.cos(a) * p.speed * dt;
        p.fade = Math.min(1, p.fade + dt * 2.4);
        if (p.y - p.len > H + 60 || p.x < -p.len - 80 || p.x > W + p.len + 80) {
          var np = spawnDrop(VARIANTS[current], false);
          drops[i] = np;
          p = np;
          a = p.a;
        }
        var fade = p.fade * modeFade;
        var alpha = p.alpha * fade * (0.88 + 0.12 * Math.sin(time * p.tw + p.ph));
        var h = p.width * 12;
        var headR = p.headVal * 8.5;
        ctx.globalAlpha = alpha;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 2 + a);
        ctx.globalAlpha = alpha * 0.3;
        ctx.drawImage(SPRITES[p.color + 'Head'], -headR * 2.1, -headR * 2.1, headR * 4.2, headR * 4.2);
        ctx.globalAlpha = alpha;
        ctx.drawImage(SPRITES[p.color + 'Trail'], -p.len, -h / 2, p.len, h);
        ctx.drawImage(SPRITES[p.color + 'Head'], -headR, -headR, headR * 2, headR * 2);
        if (p.glint) {
          var gs = headR * 2.1;
          ctx.globalAlpha = alpha * 0.72;
          ctx.rotate(-Math.PI / 2 - a + p.glintRot + time * 0.16);
          ctx.drawImage(SPRITES.star, -gs / 2, -gs / 2, gs, gs);
        }
        ctx.restore();
      }
    }

    function drawClouds(dt) {
      for (var i = 0; i < clouds.length; i++) {
        var c = clouds[i];
        c.x += c.speed * dt;
        if (c.x - c.w / 2 > W + 80) {
          c.x = -c.w / 2 - rand(0, W * 0.4);
          c.y = rand(0.06, 0.52) * H;
        }
        var bob = Math.sin(time * c.bobSp + c.bobPh) * c.bobAmp;
        ctx.globalAlpha = c.alpha * modeFade;
        ctx.drawImage(SPRITES.clouds[c.sprite], c.x - c.w / 2, c.y + bob - c.h / 2, c.w, c.h);
      }
    }

    function frame(now) {
      if (!running) { return; }
      rafId = requestAnimationFrame(frame);
      var dt = (now - last) / 1000;
      if (!isFinite(dt) || dt < 0) dt = 0.016;
      dt = Math.min(dt, 0.05);
      last = now;
      time += dt;
      modeFade = Math.min(1, modeFade + dt * 1.7);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (weather === 'rain') {
        ctx.globalCompositeOperation = 'lighter';
        drawStars();
        drawBokeh();
        drawSparkles();
        drawDrops(dt);
      } else {
        ctx.globalCompositeOperation = 'source-over';
        drawClouds(dt);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    function start() {
      if (running) { return; }
      running = true;
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }

    function setMode(key) {
      if (key === 'clear') {
        weather = 'clear';
      } else {
        if (!VARIANTS[key]) { key = 'meteor'; }
        weather = 'rain';
        current = key;
      }
      rebuildScene();
      if (!running && canvas.offsetParent !== null) { start(); }
    }

    global.addEventListener('resize', function () { resize(); });

    resize();
    rebuildScene();
    setMode(opts.mode || 'meteor');

    return {
      start: start,
      stop: stop,
      resize: resize,
      setMode: setMode,
      isNight: function () { return weather === 'rain'; },
      current: function () { return weather === 'rain' ? current : 'clear'; }
    };
  }

  global.WeatherFX = {
    create: createWeatherFX,
    variants: VARIANTS,
    order: ORDER
  };
})(window);
