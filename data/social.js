/* =========================================================
   Travel Bird · 社交数据
   说明：好友、动态与同行计划均已移除演示数据，
   好友内容只来自 Supabase 云端读取；本文件仅保留
   城市人物足迹、资料来源与明信片绘制工具。
   ========================================================= */
(function (global) {
  'use strict';

  // 好友数据来自云端；此处不再内置任何演示好友
  var FRIENDS = [];

  // 好友动态不再内置演示内容
  var POSTS = [];

  // 同行计划不再内置演示内容
  var PLANS = [];

  // 人物足迹：按城市关联，route 为可核实的公开游历/创作地点（演示整理）
  var CELEBRITIES = {
    beijing: { name: '老舍', title: '作家', place: '北京 · 胡同与茶馆', quote: '“北平的秋天，便是天堂。”', route: ['beijing'], source: '老舍纪念馆 · 公开资料' },
    shanghai: { name: '张爱玲', title: '作家', place: '上海 · 常德公寓', quote: '“上海人是传统的中国人加上近代高压生活的磨练。”', route: ['shanghai', 'jiangsu'], source: '上海地方志 · 公开资料' },
    zhejiang: { name: '苏轼', title: '诗人', place: '杭州 · 苏堤', quote: '“欲把西湖比西子，淡妆浓抹总相宜。”', route: ['zhejiang'], source: '杭州西湖世界文化遗产 · 公开资料' },
    sichuan: { name: '杜甫', title: '诗人', place: '成都 · 杜甫草堂', quote: '“晓看红湿处，花重锦官城。”', route: ['sichuan', 'shaanxi', 'chongqing'], source: '成都杜甫草堂博物馆 · 公开资料' },
    shaanxi: { name: '李白', title: '诗人', place: '西安 · 长安', quote: '“长安一片月，万户捣衣声。”', route: ['shaanxi', 'hubei', 'chongqing'], source: '西安地方志 · 公开资料' },
    fujian: { name: '林语堂', title: '作家', place: '厦门 · 鼓浪屿', quote: '“生活的智慧，在于享受悠闲。”', route: ['fujian'], source: '鼓浪屿公开文化资料' },
    yunnan: { name: '汪曾祺', title: '作家', place: '昆明 · 翠湖', quote: '“翠湖是昆明的眼睛。”', route: ['yunnan'], source: '昆明地方志 · 公开资料' },
    guangxi: { name: '徐悲鸿', title: '画家', place: '桂林 · 漓江', quote: '“桂林山水甲天下。”', route: ['guangxi', 'jiangsu'], source: '徐悲鸿纪念馆 · 公开资料' },
    jiangsu: { name: '朱自清', title: '作家', place: '南京 · 秦淮河', quote: '“桨声灯影里的秦淮河。”', route: ['jiangsu'], source: '南京地方志 · 公开资料' },
    hubei: { name: '崔颢', title: '诗人', place: '武汉 · 黄鹤楼', quote: '“黄鹤一去不复返，白云千载空悠悠。”', route: ['hubei'], source: '黄鹤楼公园 · 公开资料' },
    hunan: { name: '毛泽东', title: '诗人', place: '长沙 · 橘子洲', quote: '“独立寒秋，湘江北去，橘子洲头。”', route: ['hunan'], source: '橘子洲景区 · 公开资料' },
    taiwan: { name: '白先勇', title: '作家', place: '台北 · 明星咖啡屋', quote: '“台北的雨，落在记忆里。”', route: ['taiwan'], source: '公开文学资料（演示）' }
  };

  // 古迹来源：仅对首批演示城市给出可核实来源，其余统一标注演示待核验
  var CULTURE_SOURCES = {
    'beijing:故宫': '故宫博物院官网',
    'beijing:天坛': '天坛公园管理处公开资料',
    'beijing:八达岭长城': '国家文物局公开资料',
    'zhejiang:西湖': '杭州西湖世界文化遗产监测管理中心',
    'zhejiang:灵隐寺': '灵隐寺公开资料',
    'zhejiang:中国茶叶博物馆': '中国茶叶博物馆公开资料',
    'sichuan:宽窄巷子': '成都宽窄巷子公开资料',
    'sichuan:杜甫草堂': '成都杜甫草堂博物馆',
    'sichuan:大熊猫基地': '成都大熊猫繁育研究基地',
    'shanghai:外滩': '上海市历史建筑公开资料',
    'shanghai:武康大楼': '上海市优秀历史建筑名录',
    'shanghai:豫园': '豫园管理处公开资料'
  };

  var friendMap = {};
  FRIENDS.forEach(function (f) { friendMap[f.id] = f; });

  /* ---------------- 手绘城市明信片 ----------------
     不依赖任何外部图片，用城市主题色、市花与地标轮廓生成
     一张 400 × 250 的扁平插画，用作照片位。
     ------------------------------------------------ */
  var pcSeq = 0;
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function landmarkShape(kind, x, y, color) {
    var s = '';
    if (kind === 'tower') {
      s += '<path d="M0 0h10v-70h-10zM3 -70h4l6 -12h-16z" fill="' + color + '"/>';
      s += '<path d="M-8 -36h26v5h-26zM-6 -52h22v4h-22z" fill="' + color + '"/>';
    } else if (kind === 'wall') {
      s += '<path d="M-60 0h120v-14h-120z" fill="' + color + '"/>';
      s += '<path d="M-60 -14h16v-8h-16zM-28 -14h16v-8h-16zM4 -14h16v-8h-16zM36 -14h16v-8h-16z" fill="' + color + '"/>';
      s += '<path d="M-46 0v-26h14v26zM18 0v-30h12v30z" fill="' + color + '" opacity="0.8"/>';
    } else if (kind === 'mountain' || kind === 'snow') {
      s += '<path d="M-70 0 -18 -58 14 -22 38 -44 76 0z" fill="' + color + '"/>';
      s += '<path d="M-18 -58 -2 -34 -28 -30z" fill="#ffffff" opacity="0.7"/>';
    } else if (kind === 'sea') {
      s += '<path d="M-70 0h140v-8c-20 6-34-6-52 0-18 6-32-6-52 0-12 4-24 1-36 0z" fill="' + color + '"/>';
    } else if (kind === 'forest') {
      s += '<path d="M-52 0 -34 -46 -16 0zM-12 0 6 -56 24 0zM28 0 44 -40 60 0z" fill="' + color + '"/>';
    } else if (kind === 'yurt') {
      s += '<path d="M-36 0c0-26 16-40 36-40s36 14 36 40z" fill="' + color + '"/>';
      s += '<path d="M-6 -40h12v-10h-12z" fill="' + color + '"/>';
    } else if (kind === 'cave') {
      s += '<path d="M-50 0c0-34 22-56 50-56S50-34 50 0z" fill="' + color + '"/>';
      s += '<path d="M-14 0c0-20 8-32 14-32s14 12 14 32z" fill="#fffdf7" opacity="0.85"/>';
    } else if (kind === 'temple') {
      s += '<path d="M-52 0h104v-10H-52z" fill="' + color + '"/>';
      s += '<path d="M-44 -10h88v-8h-88zM-32 -18h64v-8h-64z" fill="' + color + '"/>';
      s += '<path d="M-40 -26 0 -46 40 -26z" fill="' + color + '"/>';
      s += '<path d="M-16 -26h32v-16h-32z" fill="' + color + '" opacity="0.75"/>';
    } else {
      // palace 默认：层叠屋檐
      s += '<path d="M-58 0h116v-9H-58z" fill="' + color + '"/>';
      s += '<path d="M-48 -9h96v-9h-96z" fill="' + color + '"/>';
      s += '<path d="M-54 -18 0 -34 54 -18z" fill="' + color + '"/>';
      s += '<path d="M-38 -34h76v-7h-76z" fill="' + color + '"/>';
      s += '<path d="M-44 -41 0 -56 44 -41z" fill="' + color + '"/>';
      s += '<path d="M-20 -41h40v-14h-40z" fill="' + color + '" opacity="0.72"/>';
    }
    return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')">' + s + '</g>';
  }

  function postcardSVG(region, opts) {
    if (!region) { return ''; }
    opts = opts || {};

    // 优先使用真实城市 PNG 美术资产
    var cityImg = (window.TB_ASSETS && TB_ASSETS.cities && TB_ASSETS.cities[region.id]) || null;
    if (cityImg) {
      var altName = (region.name || '').replace(/"/g, '&quot;');
      return '<img class="postcard-svg postcard-img" src="' + cityImg + '" alt="' + altName + '" loading="lazy">';
    }

    var variant = opts.variant || 0;
    var h = hashStr(region.id + ':' + variant);
    var uid = 'pc' + (++pcSeq);
    var accent = region.theme.accent;
    var soft = region.theme.soft;
    var land = region.theme.land;
    var flower = region.flower || { color: accent, petals: 5 };
    var kind = 'palace';
    if (region.landmarks && region.landmarks.length) {
      kind = region.landmarks[variant % region.landmarks.length].kind || 'palace';
    }
    var sunX = 62 + (h % 250);
    var sunY = 48 + ((h >> 3) % 34);
    var sunR = 24 + ((h >> 5) % 15);

    var hills = '';
    var baseY = 176;
    for (var i = 0; i < 3; i++) {
      var off = (h >> (i * 4)) % 40;
      var hh = 44 + ((h >> (i * 3)) % 46);
      var x1 = -40 + i * 120 + off;
      hills += '<path d="M' + x1 + ' ' + baseY + ' q60 -' + hh + ' 130 0 z" fill="' +
        (i === 1 ? accent : land) + '" opacity="' + (0.16 + i * 0.08).toFixed(2) + '"/>';
    }

    var petals = '';
    var pcount = flower.petals || 5;
    for (var p = 0; p < pcount; p++) {
      var a = p * 360 / pcount;
      petals += '<ellipse cx="0" cy="-11" rx="6.5" ry="13" fill="' + flower.color +
        '" opacity="0.5" transform="rotate(' + a + ')"/>';
    }

    var birds = '<path d="M300 54c7-6 12-6 19 0M319 54c7-6 12-6 19 0" fill="none" stroke="' +
      accent + '" stroke-width="2" stroke-linecap="round" opacity="0.55"/>';

    var lines = '';
    if (kind === 'sea') {
      for (var w = 0; w < 4; w++) {
        lines += '<path d="M' + (30 + w * 95) + ' ' + (196 + (w % 2) * 14) +
          ' h70" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.5"/>';
      }
    }

    return '<svg class="postcard-svg" viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' +
      region.name + '手绘明信片">' +
      '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + soft + '"/>' +
      '<stop offset="0.62" stop-color="#fffdf7"/>' +
      '<stop offset="1" stop-color="#f4eee2"/>' +
      '</linearGradient></defs>' +
      '<rect width="400" height="250" fill="url(#' + uid + ')"/>' +
      '<circle cx="' + sunX + '" cy="' + sunY + '" r="' + sunR + '" fill="' + accent + '" opacity="0.2"/>' +
      '<circle cx="' + sunX + '" cy="' + sunY + '" r="' + (sunR * 0.45) + '" fill="' + accent + '" opacity="0.45"/>' +
      birds + hills +
      '<rect y="' + baseY + '" width="400" height="' + (250 - baseY) + '" fill="' + land + '" opacity="0.28"/>' +
      lines +
      landmarkShape(kind, 200 + ((h >> 7) % 60) - 30, baseY - 6, accent) +
      '<g transform="translate(48,206)" opacity="0.85">' + petals +
      '<circle r="5.5" fill="' + (flower.center || '#f2c14e') + '"/></g>' +
      '<text x="374" y="236" text-anchor="end" font-size="11" letter-spacing="2.4" fill="' + accent +
      '" opacity="0.7" font-family="Helvetica Neue, Arial, sans-serif">' + (region.en || '') + '</text>' +
      '</svg>';
  }

  global.TB_SOCIAL = {
    friends: FRIENDS,
    friendMap: friendMap,
    posts: POSTS,
    plans: PLANS,
    celebrities: CELEBRITIES,
    cultureSources: CULTURE_SOURCES,
    postcardSVG: postcardSVG,
    note: '好友内容只来自云端真实数据；城市文化与人物足迹为整理样例，标注来源，未核实内容不作事实发布。'
  };
})(window);
