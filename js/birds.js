/* =========================================================
   Travel Bird · 飞鸟模型工厂 V3
   使用原创小鸟IP PNG贴图 + Sprite 实现2.5D效果
   保留原 BirdFactory API：TYPES / ORDER / create(typeKey)
   ========================================================= */
(function (global) {
  'use strict';

  var ASSETS = global.TB_ASSETS || {};

  /* ---------- 四款小鸟IP配置 ---------- */
  var TYPES = {
    bluejay: {
      key: 'bluejay',
      name: '蓝鹊',
      en: 'BLUE MAGPIE',
      desc: '蓝紫色羽毛、奶白色腹部、黄色鸟喙',
      swatch: 'linear-gradient(135deg, #7b8ff0 0%, #5c6ac4 55%, #fff9ec 100%)',
      texture: (ASSETS.birds && ASSETS.birds.bluejay) || 'assets/images/birds/bluejay.webp',
      colors: {
        body: '#5c6ac4', head: '#4a57a8', belly: '#fff9ec',
        wing: '#4a57a8', wingTip: '#3a4590', tail: '#3a4590',
        beak: '#ffc84d', feet: '#f0a85d', crest: '#6c7ae6', face: '#fffdf7'
      },
      crest: 'single',
      tailLen: 0.52,
      beakScale: 0.95
    },
    macaw: {
      key: 'macaw',
      name: '金刚鹦鹉',
      en: 'MACAW',
      desc: '珊瑚红色身体、蓝黄渐变羽翼、深紫色鸟喙',
      swatch: 'linear-gradient(135deg, #ec6958 0%, #f5c842 45%, #3d8bfd 100%)',
      texture: (ASSETS.birds && ASSETS.birds.macaw) || 'assets/images/birds/macaw.webp',
      colors: {
        body: '#ec6958', head: '#d95a4a', belly: '#ffedc2',
        wing: '#f5c842', wingTip: '#3d8bfd', tail: '#3d8bfd',
        beak: '#5a3a2d', feet: '#e8a34d', crest: '#f5c842', face: '#fff5e5'
      },
      crest: 'spikes',
      tailLen: 0.62,
      beakScale: 1.15
    },
    yellow_parrot: {
      key: 'yellow_parrot',
      name: '黄鹦鹉',
      en: 'YELLOW PARROT',
      desc: '暖黄色身体、绿色羽翼、橙色鸟喙',
      swatch: 'linear-gradient(135deg, #ffd84d 0%, #ffb838 50%, #5ab262 100%)',
      texture: (ASSETS.birds && ASSETS.birds.yellow_parrot) || 'assets/images/birds/yellow_parrot.webp',
      colors: {
        body: '#ffd84d', head: '#ffc82d', belly: '#fff5d6',
        wing: '#5ab262', wingTip: '#3d8b4a', tail: '#3d8b4a',
        beak: '#ff9a3d', feet: '#e8a34d', crest: '#ffc82d', face: '#fffaf0'
      },
      crest: 'none',
      tailLen: 0.46,
      beakScale: 0.9
    },
    owl: {
      key: 'owl',
      name: '猫头鹰',
      en: 'OWL',
      desc: '灰粉棕色羽毛、奶白色面部及腹部',
      swatch: 'linear-gradient(135deg, #c9b3a0 0%, #a88d7a 55%, #fff9ec 100%)',
      texture: (ASSETS.birds && ASSETS.birds.owl) || 'assets/images/birds/owl.webp',
      colors: {
        body: '#b8a38e', head: '#9d8575', belly: '#fff9ec',
        wing: '#9d8575', wingTip: '#7d6555', tail: '#7d6555',
        beak: '#c49060', feet: '#b88a5d', crest: '#9d8575', face: '#fff9ec'
      },
      crest: 'single',
      tailLen: 0.35,
      beakScale: 0.85
    }
  };

  var ORDER = ['bluejay', 'macaw', 'yellow_parrot', 'owl'];

  /* ---------- 贴图缓存 ---------- */
  var textureCache = {};

  function loadTexture(url) {
    if (textureCache[url]) { return textureCache[url]; }
    if (!global.THREE) { return null; }
    var loader = new global.THREE.TextureLoader();
    loader.crossOrigin = 'anonymous';
    var tex = loader.load(url);
    tex.minFilter = global.THREE.LinearFilter;
    tex.magFilter = global.THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.flipY = true;
    tex.premultiplyAlpha = false;
    // 明确指定色彩空间，避免 Three.js 内部做颜色转换导致发灰
    if (global.THREE.SRGBColorSpace != null) {
      tex.colorSpace = global.THREE.SRGBColorSpace;
    }
    textureCache[url] = tex;
    return tex;
  }

  /* ---------- 方案A：Sprite 小鸟（主要用于3D地球场景） ---------- */
  function createSpriteBird(typeKey) {
    var type = TYPES[typeKey] || TYPES.bluejay;
    var root = new global.THREE.Group();
    root.name = 'bird-sprite-' + type.key;

    // 待机用正视图（front），飞行时切换 flight_01-03 帧动画
    var A = global.TB_ASSETS || {};
    var idleUrl = (A.birdsFront && A.birdsFront[type.key]) || type.texture;
    var tex = loadTexture(idleUrl);
    var flightTexs = [];
    if (A.birdFlight && A.birdFlight[type.key]) {
      A.birdFlight[type.key].forEach(function (u) {
        var ft = loadTexture(u);
        if (ft) { flightTexs.push(ft); }
      });
    }
    
    // 小鸟主Sprite：用 AdditiveBlending？不，用 NormalBlending + 关闭 premultipliedAlpha
    var spriteMat = new global.THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      depthTest: false,
      blending: global.THREE.NormalBlending,
      premultipliedAlpha: false
    });
    var birdSprite = new global.THREE.Sprite(spriteMat);
    // EARTH_R=100；Sprite 有效直径 9 世界单位（地图上约占地球直径 4.5%，清晰可见不夸张）
    birdSprite.scale.set(9, 9, 1);
    birdSprite.name = 'bird-sprite';
    root.add(birdSprite);

    // 翅膀提示（用简单几何体表示飞行状态）
    var wingHint = new global.THREE.Group();
    wingHint.name = 'wingGroup';
    wingHint.position.y = 0.05;
    
    var wingMat = new global.THREE.MeshBasicMaterial({ 
      color: 0xffffff, 
      transparent: true, 
      opacity: 0,
      side: global.THREE.DoubleSide 
    });
    var wingGeo = new global.THREE.PlaneGeometry(0.5, 0.12);
    
    var wingL = new global.THREE.Mesh(wingGeo, wingMat.clone());
    wingL.name = 'wingL';
    wingL.position.set(-0.45, 0.15, 0.3);
    wingL.rotation.z = 0.3;
    wingHint.add(wingL);
    
    var wingR = new global.THREE.Mesh(wingGeo, wingMat.clone());
    wingR.name = 'wingR';
    wingR.position.set(0.45, 0.15, 0.3);
    wingR.rotation.z = -0.3;
    wingHint.add(wingR);
    
    root.add(wingHint);

    // 动画状态
    var flying = false;
    var phase = Math.random() * Math.PI * 2;
    root.userData.type = type.key;
    root.userData.globeScale = 14.0;  // 地球场景下的缩放比例
    root.userData.baseY = 0;
    root.userData.setFly = function (on) { flying = !!on; };
    root.userData.update = function (t) {
      var bob = Math.sin(t * 2.2 + phase) * (flying ? 0.06 : 0.02);
      // bob 只作用于 Sprite 局部坐标；root.position 存的是地球世界坐标，
      // 之前每帧覆盖 y 会导致小鸟停机时掉进地球内部不可见
      birdSprite.position.y = bob;

      if (flying && flightTexs.length) {
        // 飞行帧动画：flight_01→02→03 连续循环（约9帧/秒）
        var idx = Math.floor(t * 9) % flightTexs.length;
        if (birdSprite.material.map !== flightTexs[idx]) {
          birdSprite.material.map = flightTexs[idx];
          birdSprite.material.needsUpdate = true;
        }
        birdSprite.material.rotation = Math.sin(t * 6 + phase) * 0.04;
      } else {
        // 待机恢复正视图
        if (birdSprite.material.map !== tex) {
          birdSprite.material.map = tex;
          birdSprite.material.needsUpdate = true;
        }
        birdSprite.material.rotation = 0;
      }

      // 整体轻微摆动（Sprite 永远面向相机，根节点旋转只影响阴影等子节点）
      root.rotation.y = Math.sin(t * 0.8 + phase) * 0.03;
    };

    return root;
  }

  /* ---------- 方案B：简化3D几何小鸟（备用/装饰） ---------- */
  function mat(color, name, extra) {
    var opt = { color: color };
    if (extra) { for (var k in extra) { opt[k] = extra[k]; } }
    var m = new global.THREE.MeshLambertMaterial(opt);
    if (name) { m.name = name; }
    return m;
  }

  function sphere(r, w, h) {
    return new global.THREE.SphereGeometry(r, w || 32, h || 22);
  }

  function add(parent, geo, material, pos, scale, rot) {
    var m = new global.THREE.Mesh(geo, material);
    if (pos) { m.position.set(pos[0], pos[1], pos[2]); }
    if (scale) { m.scale.set(scale[0], scale[1], scale[2]); }
    if (rot) { m.rotation.set(rot[0], rot[1], rot[2]); }
    parent.add(m);
    return m;
  }

  function create3DBird(typeKey) {
    var type = TYPES[typeKey] || TYPES.bluejay;
    var c = type.colors;
    var root = new global.THREE.Group();
    var bird = new global.THREE.Group();
    var baseScale = 0.34;
    bird.scale.setScalar(baseScale);
    root.add(bird);
    root.name = 'bird-3d-' + type.key;

    var faceColor = c.face || c.belly || '#fffdf7';
    var bodyMat = mat(c.body, 'body');
    var headMat = mat(c.head, 'head');
    var wingMat = mat(c.wing, 'wing');
    var wingTipMat = mat(c.wingTip, 'wingTip');
    var tailMat = mat(c.tail, 'tail');
    var beakMat = mat(c.beak, 'beak');
    var feetMat = mat(c.feet, 'feet');
    var faceMat = mat(faceColor, 'face');
    var cheekMat = mat('#f2a98d', 'cheek');
    var blackMat = mat('#222839', 'eye');
    var whiteMat = mat('#fffdf7', 'eye-white');

    // 身体（蛋形）
    var bodyGeo = sphere(0.9, 48, 36);
    add(bird, bodyGeo, bodyMat, [0, 0.98, 0], [1.08, 1.0, 0.94]);

    // 头部
    var head = new global.THREE.Group();
    head.name = 'head';
    head.position.set(0, 1.76, 0.07);
    bird.add(head);
    add(head, sphere(0.7, 44, 32), headMat, [0, 0, 0], [1.08, 1.0, 1.0]);

    // 眼睛
    [-1, 1].forEach(function (side) {
      var eg = new global.THREE.Group();
      eg.position.set(side * 0.255, 0.06, 0.62);
      head.add(eg);
      add(eg, sphere(0.235, 28, 20), faceMat, [0, 0, -0.035], [0.97, 1.05, 0.35]);
      add(eg, sphere(0.155, 24, 18), blackMat, [side * 0.008, 0, 0.135], [0.94, 1.03, 0.62]);
      add(eg, sphere(0.042, 14, 10), whiteMat, [side * 0.048, 0.065, 0.235]);
      add(eg, sphere(0.16, 18, 12), cheekMat, [side * 0.47, -0.16, 0.58], [1.25, 0.8, 0.18]);
    });

    // 鸟喙
    var beak = new global.THREE.Mesh(new global.THREE.ConeGeometry(0.15, 0.28, 4), beakMat);
    beak.position.set(0, -0.08, 0.82);
    beak.rotation.x = Math.PI / 2;
    beak.rotation.z = Math.PI / 4;
    beak.scale.setScalar(type.beakScale || 1);
    head.add(beak);

    // 冠羽
    if (type.crest !== 'none') {
      var crestMat = mat(c.crest || c.head, 'crest');
      if (type.crest === 'spikes') {
        [-0.19, 0.015, 0.21].forEach(function (x, i) {
          add(head, sphere(0.16, 18, 14), i === 1 ? crestMat : wingMat, 
            [x, 0.55 + (i === 1 ? 0.26 : 0.16), -0.02], 
            [0.64, i === 1 ? 2.2 : 1.85, 0.54]);
        });
      } else {
        add(head, sphere(0.17, 20, 16), crestMat, [0, 0.74, 0], [0.58, 1.55, 0.52]);
      }
    }

    // 翅膀
    var wings = [];
    [-1, 1].forEach(function (side) {
      var wg = new global.THREE.Group();
      wg.name = side < 0 ? 'wingL' : 'wingR';
      wg.position.set(side * 0.83, 1.02, -0.02);
      wg.rotation.z = side * -0.16;
      wg.rotation.y = side * 0.16;
      bird.add(wg);
      add(wg, sphere(0.5, 30, 22), wingMat, [side * 0.1, 0, 0], [0.46, 1.03, 0.64]);
      add(wg, sphere(0.32, 22, 16), wingTipMat, [side * 0.17, -0.29, 0.06], [0.4, 0.9, 0.48]);
      wg.userData.baseRotZ = wg.rotation.z;
      wings.push(wg);
    });

    // 尾巴
    var tail = new global.THREE.Group();
    tail.name = 'tail';
    tail.position.set(0, 0.53, -0.72);
    tail.rotation.x = -0.25;
    bird.add(tail);
    [-0.26, 0, 0.26].forEach(function (x, i) {
      var tailLen = type.tailLen || 0.5;
      add(tail, sphere(0.26, 20, 14), i === 1 ? tailMat : wingTipMat,
        [x, -0.08, -0.13], [0.52, 1.1 * tailLen / 0.5, 0.5]);
    });

    // 脚
    [-1, 1].forEach(function (side) {
      add(bird, new global.THREE.CylinderGeometry(0.035, 0.045, 0.18, 10), feetMat, [side * 0.29, 0.14, 0.2]);
      add(bird, sphere(0.06, 12, 8), feetMat, [side * 0.29, 0.05, 0.28], [1.0, 0.5, 1.5]);
    });

    // 动画状态
    var flying = false;
    var phase = Math.random() * Math.PI * 2;
    root.userData.type = type.key;
    root.userData.globeScale = 12.2;
    root.userData.baseY = 0;
    root.userData.setFly = function (on) { flying = !!on; };
    root.userData.update = function (t) {
      var bob = Math.sin(t * 1.9 + phase) * 0.012;
      root.position.y = (root.userData.baseY || 0) + bob;
      head.rotation.z = Math.sin(t * 1.15 + phase) * 0.04;
      var amp = flying ? 0.7 : 0.035;
      var speed = flying ? 14 : 2.3;
      wings.forEach(function (w, i) {
        w.rotation.z = w.userData.baseRotZ + (i ? -1 : 1) * Math.sin(t * speed + i * 0.7 + phase) * amp;
      });
    };

    return root;
  }

  /* ---------- 主入口：create(typeKey) ---------- */
  function create(typeKey) {
    // 优先使用 Sprite + PNG 贴图（真实IP效果）
    try {
      var sprite = createSpriteBird(typeKey);
      return sprite;
    } catch (e) {
      console.warn('[BirdFactory] Sprite方案失败，回退到3D几何体:', e);
      return create3DBird(typeKey);
    }
  }

  /* ---------- 清理贴图资源 ---------- */
  function disposeTextures() {
    Object.keys(textureCache).forEach(function (url) {
      if (textureCache[url]) {
        textureCache[url].dispose();
      }
    });
    textureCache = {};
  }

  global.BirdFactory = {
    TYPES: TYPES,
    ORDER: ORDER,
    create: create,
    disposeTextures: disposeTextures
  };
})(window);
