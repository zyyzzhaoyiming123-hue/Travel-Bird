/* =========================================================
   Travel Bird · 美术资源配置
   集中管理所有图片路径，便于维护和更换
   ========================================================= */
(function (global) {
  'use strict';

  var ASSETS = {
    // 小鸟IP
    birds: {
      bluejay:       'assets/images/birds/bluejay.webp',
      macaw:         'assets/images/birds/macaw.webp',
      yellow_parrot: 'assets/images/birds/yellow_parrot.webp',
      owl:           'assets/images/birds/owl.webp'
    },

    // 小鸟正视图（选择页主视觉 / 地图按住图标）
    birdsFront: {
      bluejay:       'assets/images/birds/bluejay_front.webp',
      macaw:         'assets/images/birds/macaw_front.webp',
      yellow_parrot: 'assets/images/birds/yellow_parrot_front.webp',
      owl:           'assets/images/birds/owl_front.webp'
    },

    // 小鸟飞行帧（Sprite 动画）
    birdFlight: {
      bluejay:       ['assets/images/birds/bluejay_flight_01.png',
                      'assets/images/birds/bluejay_flight_02.png',
                      'assets/images/birds/bluejay_flight_03.png'],
      macaw:         ['assets/images/birds/macaw_flight_01.png',
                      'assets/images/birds/macaw_flight_02.png',
                      'assets/images/birds/macaw_flight_03.png'],
      yellow_parrot: ['assets/images/birds/yellow_parrot_flight_01.png',
                      'assets/images/birds/yellow_parrot_flight_02.png',
                      'assets/images/birds/yellow_parrot_flight_03.png'],
      owl:           ['assets/images/birds/owl_flight_01.png',
                      'assets/images/birds/owl_flight_02.png',
                      'assets/images/birds/owl_flight_03.png']
    },

    // 地球贴图
    globe: {
      earth:   'assets/images/globe/earth.jpg?v=7',
      clouds:  'assets/images/globe/clouds.png',
      relief:  'assets/images/globe/relief.png',
      design:  'assets/images/globe/earth.png'
    },

    // 城市专属场景（城市抽屉主图 / 旅行圈城市卡片）
    cities: {
      beijing:     'assets/images/cities/beijing.webp',
      tianjin:     'assets/images/cities/tianjin.webp',
      shanxi:      'assets/images/cities/shanxi.webp',
      neimenggu:   'assets/images/cities/neimenggu.webp',
      liaoning:    'assets/images/cities/liaoning.webp',
      jilin:       'assets/images/cities/jilin.webp',
      heilongjiang:'assets/images/cities/heilongjiang.webp',
      shanghai:    'assets/images/cities/shanghai.webp',
      jiangsu:     'assets/images/cities/jiangsu.webp',
      zhejiang:    'assets/images/cities/zhejiang.webp',
      fujian:      'assets/images/cities/fujian.webp',
      guangdong:   'assets/images/cities/guangdong.webp',
      sichuan:     'assets/images/cities/sichuan.webp',
      shaanxi:     'assets/images/cities/shaanxi.webp',
      hubei:       'assets/images/cities/hubei.webp',
      taiwan:      'assets/images/cities/taiwan.webp',
      hebei:       'assets/images/cities/hebei.webp',
      shandong:    'assets/images/cities/shandong.webp',
      henan:       'assets/images/cities/henan.webp',
      chongqing:   'assets/images/cities/chongqing.webp',
      yunnan:      'assets/images/cities/yunnan.webp',
      hunan:       'assets/images/cities/hunan.webp',
      guangxi:     'assets/images/cities/guangxi.webp',
      xinjiang:    'assets/images/cities/xinjiang.webp'
    },

    // 城市勋章（24 城）
    badges: {
      heilongjiang: 'assets/images/badges/heilongjiang.webp',
      shandong:     'assets/images/badges/shandong.webp',
      henan:        'assets/images/badges/henan.webp',
      jiangsu:      'assets/images/badges/jiangsu.webp',
      fujian:       'assets/images/badges/fujian.webp',
      guangdong:    'assets/images/badges/guangdong.webp',
      tianjin:      'assets/images/badges/tianjin.webp',
      hebei:        'assets/images/badges/hebei.webp',
      shanxi:       'assets/images/badges/shanxi.webp',
      neimenggu:    'assets/images/badges/neimenggu.webp',
      liaoning:     'assets/images/badges/liaoning.webp',
      jilin:        'assets/images/badges/jilin.webp',
      yunnan:       'assets/images/badges/yunnan.webp',
      hubei:        'assets/images/badges/hubei.webp',
      hunan:        'assets/images/badges/hunan.webp',
      guangxi:      'assets/images/badges/guangxi.webp',
      xinjiang:     'assets/images/badges/xinjiang.webp',
      taiwan:       'assets/images/badges/taiwan.webp',
      beijing:      'assets/images/badges/beijing.webp',
      shanghai:     'assets/images/badges/shanghai.webp',
      shaanxi:      'assets/images/badges/shaanxi.webp',
      zhejiang:     'assets/images/badges/zhejiang.webp',
      sichuan:      'assets/images/badges/sichuan.webp',
      chongqing:    'assets/images/badges/chongqing.webp'
    },

    // 漂流瓶 & 信件
    letters: {
      bottle_closed: 'assets/images/letters/bottle_closed.png',
      bottle_open:   'assets/images/letters/bottle_open.png',
      envelope:      'assets/images/letters/envelope.png',
      letter_open:   'assets/images/letters/letter_open.png'
    }
  };

  global.TB_ASSETS = ASSETS;
})(window);
