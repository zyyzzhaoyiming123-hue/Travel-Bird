/* =========================================================
   旅行飞鸟 · 地域数据（北方五地先行版）
   keywords 权重为「演示权重」，用于驱动平台大小与占比展示，
   后续接入真实调研数据后可直接替换数值，不影响交互逻辑。
   landmarks 中的 keyword 对应到同关键词的平台。
   ========================================================= */
(function (global) {
  'use strict';

  var REGIONS = [
    {
      id: 'beijing',
      name: '北京',
      en: 'BEIJING',
      short: '京',
      tagline: '千年城脊，胡同烟火',
      intro: '一座把时间叠起来的城，宫墙、胡同与新城的光一起亮着。',
      theme: { accent: '#e0713f', soft: '#ffe9d6', land: '#e8c9a2' },
      marker: { lon: 116.41, lat: 39.9, dx: 0, dy: -18, anchor: 'middle' },
      keywords: [
        { word: '历史厚重', weight: 0.26, note: '故宫 · 长城 · 天坛' },
        { word: '胡同烟火', weight: 0.20, note: '四合院 · 南锣鼓巷' },
        { word: '京味饮食', weight: 0.17, note: '烤鸭 · 炸酱面 · 豆汁' },
        { word: '中轴秩序', weight: 0.14, note: '钟鼓楼到永定门' },
        { word: '现代脉搏', weight: 0.13, note: 'CBD · 中关村' },
        { word: '包容温和', weight: 0.10, note: '来自四面八方的人' }
      ],
      landmarks: [
        {
          name: '故宫',
          era: '明永乐十八年 · 1420',
          desc: '紫禁城落成，九千余间宫室顺着中轴线铺开，是北京最厚重的一页。',
          keyword: '历史厚重',
          kind: 'palace'
        },
        {
          name: '天坛',
          era: '明永乐十八年 · 1420',
          desc: '祈年殿的三重蓝瓦圆顶，把古人对天的敬意留在了城里。',
          keyword: '中轴秩序',
          kind: 'temple'
        },
        {
          name: '八达岭长城',
          era: '明弘治十八年 · 1505',
          desc: '沿山脊起伏的城墙，是许多人第一次读懂「历史」的地方。',
          keyword: '历史厚重',
          kind: 'wall'
        }
      ],
      friend: {
        name: '林向晚',
        from: '北京',
        blessing: 'Dear {bird}，欢迎你来到北京的飞鸟巢。这里是我长大的地方，胡同拐角有糖葫芦的甜。愿你在我的巢里，慢慢走，慢慢看。'
      }
    },
    {
      id: 'tianjin',
      name: '天津',
      en: 'TIANJIN',
      short: '津',
      tagline: '海河夜色，相声人间',
      intro: '海河把城轻轻抱住，洋楼、笑声与煎饼果子的香气一起飘。',
      theme: { accent: '#3d8fb3', soft: '#dff1f7', land: '#e6d2ad' },
      marker: { lon: 117.75, lat: 38.85, dx: 12, dy: 4, anchor: 'start' },
      keywords: [
        { word: '相声曲艺', weight: 0.22, note: '茶馆 · 名流茶馆' },
        { word: '海河夜色', weight: 0.20, note: '天津之眼 · 游船' },
        { word: '五大道洋楼', weight: 0.18, note: '万国建筑博览' },
        { word: '津味小吃', weight: 0.17, note: '煎饼果子 · 麻花' },
        { word: '开放港城', weight: 0.13, note: '码头 · 港口' },
        { word: '豁达松弛', weight: 0.10, note: '慢慢来，乐呵乐呵' }
      ],
      landmarks: [
        {
          name: '天津之眼',
          era: '2008 年落成',
          desc: '架在海河永乐桥上的摩天轮，转到最高处，整条海河都亮起来。',
          keyword: '海河夜色',
          kind: 'tower'
        },
        {
          name: '五大道',
          era: '20 世纪初',
          desc: '成片的洋楼与小院，散步时像走进一本旧相册。',
          keyword: '五大道洋楼',
          kind: 'palace'
        },
        {
          name: '独乐寺',
          era: '辽 · 984',
          desc: '蓟州古刹，观音阁的木构已经静静站了一千多年。',
          keyword: '相声曲艺',
          kind: 'temple'
        }
      ],
      friend: {
        name: '周听澜',
        from: '天津',
        blessing: 'Dear {bird}，欢迎来到天津的飞鸟巢。海河的风一吹，人就松快了。愿你在我的故乡，笑出声来。'
      }
    },
    {
      id: 'hebei',
      name: '河北',
      en: 'HEBEI',
      short: '冀',
      tagline: '燕赵厚土，山海相望',
      intro: '从太行山到渤海，平原、古城与山庄，把日子铺得很宽。',
      theme: { accent: '#7c9a5b', soft: '#eaf1dc', land: '#e3cfa4' },
      marker: { lon: 115.15, lat: 37.75, dx: 0, dy: 24, anchor: 'middle' },
      keywords: [
        { word: '燕赵厚土', weight: 0.22, note: '慷慨悲歌之地' },
        { word: '承德山庄', weight: 0.18, note: '避暑山庄 · 外八庙' },
        { word: '山海关', weight: 0.16, note: '天下第一关' },
        { word: '太行山水', weight: 0.15, note: '峡谷 · 瀑布 · 太行山' },
        { word: '驴肉火烧', weight: 0.12, note: '街边一口热乎' },
        { word: '质朴人情', weight: 0.10, note: '实在 · 热络' },
        { word: '磁山文脉', weight: 0.07, note: '约八千年前的粟' }
      ],
      landmarks: [
        {
          name: '承德避暑山庄',
          era: '清 · 1703',
          desc: '山中有园、园中有山，清代皇家夏天在这里避暑理政。',
          keyword: '承德山庄',
          kind: 'palace'
        },
        {
          name: '山海关',
          era: '明洪武十四年 · 1381',
          desc: '依山襟海，城楼写着「天下第一关」，是长城东端的重要关口。',
          keyword: '山海关',
          kind: 'wall'
        },
        {
          name: '磁山遗址',
          era: '约 8000 年前',
          desc: '这里出土了早期粟的遗存，燕赵的农耕故事从很久以前开始。',
          keyword: '磁山文脉',
          kind: 'grass'
        }
      ],
      friend: {
        name: '沈禾',
        from: '河北',
        blessing: 'Dear {bird}，欢迎你来到河北的飞鸟巢，这里是属于我的故乡，愿你在我的巢中玩得开心。'
      }
    },
    {
      id: 'shanxi',
      name: '山西',
      en: 'SHANXI',
      short: '晋',
      tagline: '古建宝库，表里山河',
      intro: '木塔、石窟与深宅大院，把几百年的手艺留在山间。',
      theme: { accent: '#b1773d', soft: '#f6e8d5', land: '#e6cfa9' },
      marker: { lon: 112.25, lat: 37.35, dx: -12, dy: 4, anchor: 'end' },
      keywords: [
        { word: '古建宝库', weight: 0.24, note: '木塔 · 石窟 · 古寺' },
        { word: '晋商大院', weight: 0.18, note: '乔家 · 王家 · 日昇昌' },
        { word: '平遥古城', weight: 0.16, note: '城墙 · 票号' },
        { word: '面食之香', weight: 0.14, note: '刀削面 · 莜面' },
        { word: '醋香绵长', weight: 0.11, note: '老陈醋' },
        { word: '表里山河', weight: 0.10, note: '太行 · 吕梁' },
        { word: '石窟造像', weight: 0.07, note: '云冈石窟' }
      ],
      landmarks: [
        {
          name: '应县木塔',
          era: '辽 · 1056',
          desc: '全木结构的高塔，没用一颗铁钉，站了近千年。',
          keyword: '古建宝库',
          kind: 'tower'
        },
        {
          name: '云冈石窟',
          era: '北魏 · 460 年起',
          desc: '山崖上凿出的佛像群，笑意与衣纹都被时间磨得温柔。',
          keyword: '石窟造像',
          kind: 'temple'
        },
        {
          name: '平遥古城',
          era: '明洪武三年 · 1370',
          desc: '完整的古城墙围住街巷，票号的门板至今还在。',
          keyword: '平遥古城',
          kind: 'wall'
        },
        {
          name: '乔家大院',
          era: '清 · 1756',
          desc: '一院套一院的晋商宅院，砖雕木雕把讲究刻进细节。',
          keyword: '晋商大院',
          kind: 'palace'
        }
      ],
      friend: {
        name: '陆青禾',
        from: '山西',
        blessing: 'Dear {bird}，欢迎来到山西的飞鸟巢。老屋的木头有太阳的味道，愿你在这里歇一歇脚。'
      }
    },
    {
      id: 'neimenggu',
      name: '内蒙古',
      en: 'INNER MONGOLIA',
      short: '蒙',
      tagline: '草原辽阔，星空低垂',
      intro: '风从草浪上跑过，马头琴一响，天就变得更远了。',
      theme: { accent: '#4e8f72', soft: '#e3f0e5', land: '#e0cfa6' },
      marker: { lon: 112.5, lat: 43.3, dx: 0, dy: -18, anchor: 'middle' },
      keywords: [
        { word: '草原辽阔', weight: 0.26, note: '呼伦贝尔 · 锡林郭勒' },
        { word: '那达慕', weight: 0.18, note: '赛马 · 摔跤 · 射箭' },
        { word: '马头琴声', weight: 0.14, note: '长调 · 呼麦' },
        { word: '奶食奶茶', weight: 0.13, note: '奶皮子 · 咸奶茶' },
        { word: '星空低垂', weight: 0.12, note: '草原的夜' },
        { word: '自由远行', weight: 0.10, note: '骑马去远方' },
        { word: '长调呼麦', weight: 0.07, note: '唱给草原的歌' }
      ],
      landmarks: [
        {
          name: '大召寺',
          era: '明 · 1580',
          desc: '呼和浩特的古老寺院，银佛与壁画安静地守着香火。',
          keyword: '马头琴声',
          kind: 'temple'
        },
        {
          name: '那达慕大会',
          era: '蒙古族传统',
          desc: '草原上的盛会，赛马、摔跤与射箭，热闹得像一阵风。',
          keyword: '那达慕',
          kind: 'yurt'
        },
        {
          name: '呼伦贝尔草原',
          era: '自然馈赠',
          desc: '草浪一直铺到天边，夜里星星低得像伸手就能碰到。',
          keyword: '草原辽阔',
          kind: 'grass'
        }
      ],
      friend: {
        name: '苏日娜',
        from: '内蒙古',
        blessing: 'Dear {bird}，欢迎来到内蒙古的飞鸟巢。夜里星星很低，奶茶很热。愿你在草原上，自由地飞。'
      }
    },
    {
      id: 'liaoning',
      name: '辽宁',
      en: 'LIAONING',
      short: '辽',
      tagline: '工业长子，山海辽阔',
      intro: '铁西的旧厂房、沈阳的宫墙与大连的海风，一起把日子过得敞亮。',
      theme: { accent: '#5b7fa8', soft: '#e3edf6', land: '#e4cfa6' },
      marker: { lon: 123.4, lat: 41.8, dx: 13, dy: 4, anchor: 'start' },
      keywords: [
        { word: '工业长子', weight: 0.20, note: '铁西 · 中国工业博物馆' },
        { word: '沈阳故宫', weight: 0.18, note: '清早期宫阙' },
        { word: '大连海滨', weight: 0.17, note: '星海湾 · 滨海路' },
        { word: '辽河红滩', weight: 0.14, note: '盘锦红海滩' },
        { word: '烧烤鸡架', weight: 0.14, note: '街边一口热乎' },
        { word: '二人转', weight: 0.10, note: '唱念做打' },
        { word: '山海豪爽', weight: 0.07, note: '直来直去' }
      ],
      landmarks: [
        {
          name: '沈阳故宫',
          era: '清 · 1625',
          desc: '清早期宫殿，大政殿与十王亭排开，是关外最完整的一页宫城记忆。',
          keyword: '沈阳故宫',
          kind: 'palace'
        },
        {
          name: '大连星海湾',
          era: '现代 · 1997',
          desc: '海风穿过广场与桥面，傍晚的浪声是这座城最日常的安慰。',
          keyword: '大连海滨',
          kind: 'sea'
        },
        {
          name: '红海滩',
          era: '自然奇观',
          desc: '碱蓬草把滩涂染成红色，秋天一眼望过去，像大地铺开的毯子。',
          keyword: '辽河红滩',
          kind: 'grass'
        }
      ],
      friend: {
        name: '顾长风',
        from: '辽宁',
        blessing: 'Dear {bird}，欢迎来到辽宁的飞鸟巢。海风里有铁锈和烧烤的香气，愿你在这里把肩上的事放一放。'
      }
    },
    {
      id: 'jilin',
      name: '吉林',
      en: 'JILIN',
      short: '吉',
      tagline: '长白积雪，雾凇满城',
      intro: '雪落得慢，江水走得慢，雾凇在清晨把整条街照得发亮。',
      theme: { accent: '#6f93b5', soft: '#e4eef7', land: '#e6d1a8' },
      marker: { lon: 126.2, lat: 43.8, dx: -12, dy: 5, anchor: 'end' },
      keywords: [
        { word: '长白天池', weight: 0.24, note: '长白山' },
        { word: '雾凇奇观', weight: 0.18, note: '吉林市雾凇' },
        { word: '查干湖冬捕', weight: 0.15, note: '冰湖上的老手艺' },
        { word: '朝鲜族风情', weight: 0.14, note: '歌舞 · 冷面 · 酱汤' },
        { word: '冰雪运动', weight: 0.12, note: '雪场 · 冰场' },
        { word: '人参米香', weight: 0.10, note: '白山黑土' },
        { word: '慢雪小城', weight: 0.07, note: '慢慢走' }
      ],
      landmarks: [
        {
          name: '长白山天池',
          era: '自然馈赠',
          desc: '火山口里的一汪蓝，云开的时候，像天空落在山顶。',
          keyword: '长白天池',
          kind: 'mountain'
        },
        {
          name: '查干湖',
          era: '辽金以来的冬捕传统',
          desc: '冬天凿冰下网，鱼跃出冰面的那一刻，整个湖都醒了。',
          keyword: '查干湖冬捕',
          kind: 'sea'
        },
        {
          name: '吉林雾凇',
          era: '自然奇观',
          desc: '一夜之间，树枝都挂上白霜，松花江边像走进一场安静的梦。',
          keyword: '雾凇奇观',
          kind: 'snow'
        }
      ],
      friend: {
        name: '曲冬宁',
        from: '吉林',
        blessing: 'Dear {bird}，欢迎来到吉林的飞鸟巢。窗外有雪，锅里有热汤。愿你在我的故乡，睡一个安稳的觉。'
      }
    },
    {
      id: 'heilongjiang',
      name: '黑龙江',
      en: 'HEILONGJIANG',
      short: '黑',
      tagline: '冰雪之城，林海雪原',
      intro: '冰灯亮起来的时候，中央大街的面包石被照得温热。',
      theme: { accent: '#4f6f9c', soft: '#e0e9f4', land: '#e2cfa6' },
      marker: { lon: 127.9, lat: 47.8, dx: -10, dy: -4, anchor: 'end' },
      keywords: [
        { word: '冰雪之城', weight: 0.22, note: '冰雪大世界' },
        { word: '中央大街', weight: 0.18, note: '1898 年起' },
        { word: '索菲亚教堂', weight: 0.16, note: '1907 年' },
        { word: '大兴安岭', weight: 0.15, note: '林海雪原' },
        { word: '铁锅炖', weight: 0.12, note: '一锅热气' },
        { word: '豪爽热乎', weight: 0.10, note: '说话带笑' },
        { word: '界江风光', weight: 0.07, note: '黑龙江畔' }
      ],
      landmarks: [
        {
          name: '圣索菲亚教堂',
          era: '清光绪三十三年 · 1907',
          desc: '绿色的洋葱顶立在街角，雪落在穹顶上，像一封旧信。',
          keyword: '索菲亚教堂',
          kind: 'temple'
        },
        {
          name: '中央大街',
          era: '1898 年起',
          desc: '面包石铺成的长街，两边是洋楼与暖黄的窗，冬天走起来咯吱响。',
          keyword: '中央大街',
          kind: 'palace'
        },
        {
          name: '大兴安岭',
          era: '自然馈赠',
          desc: '林子一直铺到天边，雪压着松枝，安静得能听见自己的呼吸。',
          keyword: '大兴安岭',
          kind: 'forest'
        }
      ],
      friend: {
        name: '孟雪川',
        from: '黑龙江',
        blessing: 'Dear {bird}，欢迎来到黑龙江的飞鸟巢。外面再冷，屋里有热茶。愿你在这里缓一缓，再出发。'
      }
    },
    {
      id: 'shandong',
      name: '山东',
      en: 'SHANDONG',
      short: '鲁',
      tagline: '泰山巍峨，海风好客',
      intro: '山在东边立着，海在北边吹着，人和菜都实在。',
      theme: { accent: '#b0803f', soft: '#f6e9d3', land: '#e7cfa4' },
      marker: { lon: 117.6, lat: 36.4, dx: 12, dy: 8, anchor: 'start' },
      keywords: [
        { word: '泰山巍峨', weight: 0.22, note: '1987 年列入世界遗产' },
        { word: '曲阜三孔', weight: 0.18, note: '孔庙 · 孔府 · 孔林' },
        { word: '蓬莱仙阁', weight: 0.14, note: '宋 · 1061' },
        { word: '青岛海风', weight: 0.15, note: '栈桥 · 八大关' },
        { word: '鲁菜飘香', weight: 0.13, note: '一桌实在' },
        { word: '好客山东', weight: 0.11, note: '来了就是客' },
        { word: '黄河入海', weight: 0.07, note: '河海交汇' }
      ],
      landmarks: [
        {
          name: '泰山',
          era: '1987 年列入世界遗产',
          desc: '石阶一层层往上，云在脚边散开，古人把这里当作离天最近的地方。',
          keyword: '泰山巍峨',
          kind: 'mountain'
        },
        {
          name: '曲阜孔庙',
          era: '始建于公元前 478 年',
          desc: '红墙黄瓦的院落一进接一进，柏树很老，风很轻。',
          keyword: '曲阜三孔',
          kind: 'temple'
        },
        {
          name: '蓬莱阁',
          era: '宋 · 1061',
          desc: '临海的阁楼常被雾绕住，偶尔能看见海市蜃楼的传说。',
          keyword: '蓬莱仙阁',
          kind: 'tower'
        },
        {
          name: '青岛栈桥',
          era: '清 · 1892',
          desc: '一条长堤伸进海里，海鸥落在栏杆上，冬天也不怕人。',
          keyword: '青岛海风',
          kind: 'sea'
        }
      ],
      friend: {
        name: '许海生',
        from: '山东',
        blessing: 'Dear {bird}，欢迎来到山东的飞鸟巢。桌上永远多一双筷子，愿你在我的故乡，吃得饱，睡得暖。'
      }
    },
    {
      id: 'henan',
      name: '河南',
      en: 'HENAN',
      short: '豫',
      tagline: '中原厚土，古今相逢',
      intro: '麦田、石窟与老城墙，把几千年的日子压得很实。',
      theme: { accent: '#a86b3c', soft: '#f5e7d4', land: '#e5cda2' },
      marker: { lon: 113.6, lat: 34.7, dx: -4, dy: 22, anchor: 'middle' },
      keywords: [
        { word: '中原厚土', weight: 0.20, note: '天地之中' },
        { word: '龙门石窟', weight: 0.18, note: '北魏 · 493' },
        { word: '少林功夫', weight: 0.16, note: '北魏 · 495' },
        { word: '开封宋韵', weight: 0.14, note: '铁塔 · 汴河' },
        { word: '殷墟甲骨', weight: 0.12, note: '商 · 约前 1300' },
        { word: '烩面胡辣汤', weight: 0.12, note: '一碗下肚' },
        { word: '麦田乡音', weight: 0.08, note: '麦浪与戏台' }
      ],
      landmarks: [
        {
          name: '龙门石窟',
          era: '北魏 · 493 年起',
          desc: '伊河两岸的崖壁上凿满佛像，卢舍那大佛的笑意被风霜磨得很柔。',
          keyword: '龙门石窟',
          kind: 'cave'
        },
        {
          name: '少林寺',
          era: '北魏 · 495',
          desc: '嵩山脚下的古寺，钟声、拳脚与松风一起，成了很多人的江湖。',
          keyword: '少林功夫',
          kind: 'temple'
        },
        {
          name: '殷墟',
          era: '商 · 约公元前 1300',
          desc: '甲骨上的刻痕，是汉字最早的呼吸，也是这座城厚重的根。',
          keyword: '殷墟甲骨',
          kind: 'wall'
        },
        {
          name: '开封铁塔',
          era: '北宋 · 1049',
          desc: '褐色的琉璃砖一层层叠上去，历经水患，还站在老城的天空下。',
          keyword: '开封宋韵',
          kind: 'tower'
        }
      ],
      friend: {
        name: '陈望津',
        from: '河南',
        blessing: 'Dear {bird}，欢迎来到河南的飞鸟巢。麦子熟的时候，风都是暖的。愿你在我的故乡，踏实又安心。'
      }
    }
  ];

  /* =========================================================
     2026 改版：市花 / 城市问候 / 地方味道
     —— 背景统一由各城市市花构成，全部为手写 SVG 图形，不使用 AI 图片
     ========================================================= */
  var CITY_EXTRA = {
    beijing: { flower: { name: '月季', color: '#e0713f', center: '#f2c14e', petals: 8, shape: 'round' }, greeting: '您好呐，北京。', foods: ['烤鸭', '炸酱面', '豆汁'] },
    tianjin: { flower: { name: '月季', color: '#d96a8a', center: '#f2c14e', petals: 6, shape: 'round' }, greeting: '来了嘛，天津。', foods: ['煎饼果子', '麻花', '锅巴菜'] },
    hebei: { flower: { name: '月季', color: '#d96a8a', center: '#f2c14e', petals: 7, shape: 'round' }, greeting: '慢点儿走，河北。', foods: ['驴肉火烧', '缸炉烧饼', '金凤扒鸡'] },
    shanxi: { flower: { name: '菊花', color: '#e0b23c', center: '#c96a3a', petals: 12, shape: 'point' }, greeting: '歇歇脚哇，山西。', foods: ['刀削面', '莜面栲栳栳', '老陈醋'] },
    neimenggu: { flower: { name: '丁香', color: '#b48ac9', center: '#f2c14e', petals: 4, shape: 'round' }, greeting: '草原的风，吹到内蒙古。', foods: ['手把肉', '咸奶茶', '奶皮子'] },
    liaoning: { flower: { name: '玫瑰', color: '#d94a5d', center: '#f2c14e', petals: 6, shape: 'round' }, greeting: '来啦，辽宁。', foods: ['鸡架', '锅包肉', '海鲜烧烤'] },
    jilin: { flower: { name: '君子兰', color: '#e07b3f', center: '#f2c14e', petals: 6, shape: 'point' }, greeting: '进屋暖和暖和，吉林。', foods: ['冷面', '锅包肉', '人参鸡汤'] },
    heilongjiang: { flower: { name: '丁香', color: '#b48ac9', center: '#f2c14e', petals: 4, shape: 'round' }, greeting: '外头冷，黑龙江屋里坐。', foods: ['锅包肉', '红肠', '铁锅炖'] },
    shandong: { flower: { name: '荷花', color: '#e08aa8', center: '#f2c14e', petals: 8, shape: 'point' }, greeting: '来了就是客，山东。', foods: ['煎饼卷大葱', '九转大肠', '青岛啤酒'] },
    henan: { flower: { name: '月季', color: '#d96a8a', center: '#f2c14e', petals: 7, shape: 'round' }, greeting: '中！河南。', foods: ['烩面', '胡辣汤', '灌汤包'] }
  };
  REGIONS.forEach(function (r) {
    var extra = CITY_EXTRA[r.id];
    if (extra) {
      for (var k in extra) { r[k] = extra[k]; }
    }
  });

  /* ---------------- 2026 新增目的地（14 座） ---------------- */
  var MORE_CITIES = [
    {
      id: 'shanghai',
      name: '上海', en: 'SHANGHAI', short: '沪',
      tagline: '梧桐弄堂，江海摩登',
      intro: '黄浦江把旧梦和新楼一起揽在怀里，梧桐树下有咖啡，也有小笼包的蒸汽。',
      theme: { accent: '#c85a7a', soft: '#fbe9f0', land: '#efe0cc' },
      marker: { lon: 121.47, lat: 31.23, dx: 13, dy: 2, anchor: 'start' },
      flower: { name: '白玉兰', color: '#f2e8d8', center: '#e0a33d', petals: 6, shape: 'round' },
      greeting: '侬好呀，上海。',
      foods: ['生煎', '小笼包', '葱油拌面'],
      keywords: [
        { word: '外滩万国建筑', weight: 0.22, note: '黄浦江畔的天际线' },
        { word: '梧桐街区', weight: 0.19, note: '武康路 · 安福路' },
        { word: '本帮味道', weight: 0.17, note: '生煎 · 小笼 · 红烧肉' },
        { word: '海派摩登', weight: 0.16, note: '咖啡 · 展览 · 夜生活' },
        { word: '江南水汽', weight: 0.14, note: '黄浦江 · 苏州河' },
        { word: '弄堂人情', weight: 0.12, note: '石库门 · 邻里' }
      ],
      landmarks: [
        { name: '外滩', era: '1844 年起', desc: '沿江的万国建筑排成一线，江风一吹，旧上海和新上海就叠在了一起。', keyword: '外滩万国建筑', kind: 'palace' },
        { name: '武康大楼', era: '1924 年', desc: '一艘停在街口的巨轮，梧桐叶落在红砖墙上，怎么拍都好看。', keyword: '梧桐街区', kind: 'tower' },
        { name: '豫园', era: '明嘉靖三十八年 · 1559', desc: '曲桥、假山与老字号挤在一起，是城里最热闹的一小块江南。', keyword: '江南水汽', kind: 'temple' }
      ],
      friend: { name: '程小满', from: '上海', blessing: 'Dear {bird}，欢迎来上海的飞鸟巢。窗下有梧桐，桌上有热咖啡。愿你在我的城市，走得慢一点，看得多一点。' }
    },
    {
      id: 'jiangsu',
      name: '南京', en: 'NANJING', short: '宁',
      tagline: '六朝烟水，梧桐城门',
      intro: '城墙把时间围在城里，梧桐把夏天铺在街上，秦淮河夜里还亮着旧时的灯。',
      theme: { accent: '#c05a6e', soft: '#f9e7ea', land: '#e8d3b0' },
      marker: { lon: 118.80, lat: 32.06, dx: -12, dy: 6, anchor: 'end' },
      flower: { name: '梅花', color: '#d95d7a', center: '#f2c14e', petals: 5, shape: 'round' },
      greeting: '慢慢逛，南京。',
      foods: ['鸭血粉丝', '盐水鸭', '梅花糕'],
      keywords: [
        { word: '六朝烟水', weight: 0.22, note: '秦淮河 · 明城墙' },
        { word: '梧桐大道', weight: 0.18, note: '中山陵 · 颐和路' },
        { word: '金陵小吃', weight: 0.17, note: '鸭血粉丝 · 盐水鸭' },
        { word: '文博书香', weight: 0.15, note: '南京博物院 · 先锋书店' },
        { word: '梅花山色', weight: 0.14, note: '早春的梅花山' },
        { word: '从容慢城', weight: 0.14, note: '玄武湖边走一走' }
      ],
      landmarks: [
        { name: '中山陵', era: '1929 年建成', desc: '长长的石阶伸进山里，两旁的梧桐把夏天遮得很凉。', keyword: '梧桐大道', kind: 'palace' },
        { name: '秦淮河', era: '六朝起', desc: '画舫从灯影里划过，桨声与评弹把夜色拉得很长。', keyword: '六朝烟水', kind: 'sea' },
        { name: '梅花山', era: '自然与人文', desc: '早春一到，整座山都开成粉白色，风里都是清甜的香。', keyword: '梅花山色', kind: 'grass' }
      ],
      friend: { name: '叶知秋', from: '南京', blessing: 'Dear {bird}，欢迎来南京的飞鸟巢。城墙根的晚风很好，梧桐叶落在肩上也不舍得拍掉。愿你在这里，遇见一段慢时光。' }
    },
    {
      id: 'zhejiang',
      name: '杭州', en: 'HANGZHOU', short: '杭',
      tagline: '一湖烟雨，半城桂香',
      intro: '西湖把日子放慢，龙井把春天泡开，秋天一到，满城的桂花都落在风里。',
      theme: { accent: '#c98a3a', soft: '#faf0dd', land: '#e6d3ad' },
      marker: { lon: 120.15, lat: 30.27, dx: 13, dy: 2, anchor: 'start' },
      flower: { name: '桂花', color: '#e8a33d', center: '#b8742a', petals: 4, shape: 'round' },
      greeting: '坐一歇，杭州。',
      foods: ['片儿川', '东坡肉', '定胜糕'],
      keywords: [
        { word: '西湖烟雨', weight: 0.24, note: '断桥 · 苏堤' },
        { word: '龙井茶香', weight: 0.18, note: '狮峰山 · 梅家坞' },
        { word: '桂雨满城', weight: 0.16, note: '满觉陇的秋天' },
        { word: '宋韵临安', weight: 0.15, note: '德寿宫 · 河坊街' },
        { word: '江南慢生活', weight: 0.14, note: '湖边散步 · 茶馆' },
        { word: '杭帮味道', weight: 0.13, note: '东坡肉 · 片儿川' }
      ],
      landmarks: [
        { name: '西湖', era: '自然与人文', desc: '一湖山水被桥与堤分得刚好，晴天好看，雨天也好看。', keyword: '西湖烟雨', kind: 'sea' },
        { name: '灵隐寺', era: '东晋 · 326', desc: '古寺藏在山与树里，钟声一响，城里的匆忙就退远了。', keyword: '宋韵临安', kind: 'temple' },
        { name: '中国茶叶博物馆', era: '1991 年', desc: '茶山围着小馆，坐下来喝一杯，才知道什么叫回甘。', keyword: '龙井茶香', kind: 'grass' }
      ],
      friend: { name: '苏晚桂', from: '杭州', blessing: 'Dear {bird}，欢迎来杭州的飞鸟巢。窗外的桂花落在青石板上，香气很轻。愿你在我的城市，把脚步放慢。' }
    },
    {
      id: 'fujian',
      name: '厦门', en: 'XIAMEN', short: '厦',
      tagline: '海风骑楼，三角梅开',
      intro: '海风穿过骑楼，三角梅从墙头探出来，巷子深处总有一壶刚泡好的茶。',
      theme: { accent: '#d15a6e', soft: '#fbe8ec', land: '#e6d2b0' },
      marker: { lon: 118.09, lat: 24.48, dx: 13, dy: 2, anchor: 'start' },
      flower: { name: '三角梅', color: '#d94f6a', center: '#e8a33d', petals: 3, shape: 'point' },
      greeting: '来泡茶，厦门。',
      foods: ['沙茶面', '海蛎煎', '土笋冻'],
      keywords: [
        { word: '海上花园', weight: 0.22, note: '鼓浪屿 · 环岛路' },
        { word: '骑楼老街', weight: 0.18, note: '中山路 · 八市' },
        { word: '闽南茶事', weight: 0.17, note: '功夫茶 · 铁观音' },
        { word: '沙茶味道', weight: 0.16, note: '沙茶面 · 海蛎煎' },
        { word: '三角梅开', weight: 0.14, note: '满城花色' },
        { word: '慢岛时光', weight: 0.13, note: '海风与琴声' }
      ],
      landmarks: [
        { name: '鼓浪屿', era: '1903 年起', desc: '小岛上的老别墅与琴声一起住着，拐个弯就能遇见海。', keyword: '海上花园', kind: 'sea' },
        { name: '中山路骑楼', era: '1920 年代', desc: '骑楼下躲太阳，也躲雨，街边小店一直亮到很晚。', keyword: '骑楼老街', kind: 'palace' },
        { name: '南普陀寺', era: '唐 · 686', desc: '寺后是山，寺前是海，香火与潮声一起起落。', keyword: '闽南茶事', kind: 'temple' }
      ],
      friend: { name: '林小屿', from: '厦门', blessing: 'Dear {bird}，欢迎来厦门的飞鸟巢。海风会替你翻书，茶会替你留客。愿你在岛上，什么都不用赶。' }
    },
    {
      id: 'guangdong',
      name: '广州', en: 'GUANGZHOU', short: '穗',
      tagline: '木棉如火，早茶一盅',
      intro: '一盅两件能坐一上午，木棉在春天烧成一片红，老城的新日子照样热气腾腾。',
      theme: { accent: '#d4563f', soft: '#fbe8e2', land: '#e9d3ae' },
      marker: { lon: 113.26, lat: 23.13, dx: 13, dy: 8, anchor: 'start' },
      flower: { name: '木棉', color: '#e0533f', center: '#f2c14e', petals: 5, shape: 'round' },
      greeting: '得闲饮茶，广州。',
      foods: ['虾饺', '烧卖', '肠粉'],
      keywords: [
        { word: '一盅两件', weight: 0.22, note: '早茶 · 点心' },
        { word: '木棉花开', weight: 0.17, note: '春天的英雄花' },
        { word: '骑楼西关', weight: 0.17, note: '永庆坊 · 恩宁路' },
        { word: '珠江夜色', weight: 0.15, note: '珠江新城 · 游船' },
        { word: '粤语烟火', weight: 0.15, note: '茶楼 · 街市' },
        { word: '花城四季', weight: 0.14, note: '花市 · 花街' }
      ],
      landmarks: [
        { name: '陈家祠', era: '清光绪二十年 · 1894', desc: '砖雕木雕把一整个岭南的手艺都收进院子里，抬头就看不完。', keyword: '骑楼西关', kind: 'palace' },
        { name: '广州塔', era: '2010 年', desc: '细长的塔身立在江边，夜里亮起来，像一支写给珠江的笔。', keyword: '珠江夜色', kind: 'tower' },
        { name: '沙面', era: '19 世纪末', desc: '老榕树遮着洋楼，走几步就能闻到咖啡和点心的香。', keyword: '花城四季', kind: 'palace' }
      ],
      friend: { name: '何一盅', from: '广州', blessing: 'Dear {bird}，欢迎来广州的飞鸟巢。先坐下喝杯茶，点心慢慢上。愿你在我的城市，把日子过得热气腾腾。' }
    },
    {
      id: 'sichuan',
      name: '成都', en: 'CHENGDU', short: '蓉',
      tagline: '盖碗茶香，芙蓉满城',
      intro: '茶馆里一坐就是一下午，火锅红得热闹，芙蓉花开的时候，整座城都软下来。',
      theme: { accent: '#c96a8a', soft: '#fbe9f0', land: '#e8d3ae' },
      marker: { lon: 104.07, lat: 30.57, dx: -10, dy: 18, anchor: 'end' },
      flower: { name: '芙蓉', color: '#e07b9a', center: '#f2c14e', petals: 5, shape: 'round' },
      greeting: '巴适得板，成都。',
      foods: ['火锅', '担担面', '龙抄手'],
      keywords: [
        { word: '巴适慢生活', weight: 0.22, note: '茶馆 · 麻将' },
        { word: '麻辣鲜香', weight: 0.20, note: '火锅 · 串串' },
        { word: '熊猫故乡', weight: 0.16, note: '大熊猫基地' },
        { word: '芙蓉花影', weight: 0.15, note: '蓉城街巷' },
        { word: '川剧变脸', weight: 0.14, note: '戏台 · 盖碗茶' },
        { word: '巷子烟火', weight: 0.13, note: '宽窄巷子' }
      ],
      landmarks: [
        { name: '宽窄巷子', era: '清康熙五十七年 · 1718', desc: '青砖灰瓦的老巷子，茶馆、小吃和手艺人挤在一起，慢慢逛正好。', keyword: '巷子烟火', kind: 'palace' },
        { name: '杜甫草堂', era: '唐 · 759', desc: '竹林深处的旧居，风一吹，诗里的雨声好像还在。', keyword: '巴适慢生活', kind: 'temple' },
        { name: '大熊猫基地', era: '1987 年', desc: '竹子在园子里长得很好，熊猫把日子过成了一种令人羡慕的慢。', keyword: '熊猫故乡', kind: 'grass' }
      ],
      friend: { name: '顾小满', from: '成都', blessing: 'Dear {bird}，欢迎来成都的飞鸟巢。茶已经泡好，椅子也摆舒服了。愿你在我的故乡，什么都不急着做。' }
    },
    {
      id: 'chongqing',
      name: '重庆', en: 'CHONGQING', short: '渝',
      tagline: '山城雾起，江火连天',
      intro: '楼从坡上长出来，轻轨从楼里穿过去，夜色一落，两江的灯就连成了河。',
      theme: { accent: '#c94b5f', soft: '#fbe7e9', land: '#e7d2ad' },
      marker: { lon: 106.55, lat: 29.56, dx: -13, dy: 12, anchor: 'end' },
      flower: { name: '山茶花', color: '#d94b66', center: '#f2c14e', petals: 6, shape: 'round' },
      greeting: '来耍嘛，重庆。',
      foods: ['九宫格火锅', '小面', '酸辣粉'],
      keywords: [
        { word: '立体山城', weight: 0.22, note: '轻轨穿楼 · 坡坎' },
        { word: '两江夜色', weight: 0.19, note: '洪崖洞 · 南滨路' },
        { word: '火锅江湖', weight: 0.18, note: '九宫格' },
        { word: '雾都烟火', weight: 0.15, note: '码头 · 老街' },
        { word: '山茶花开', weight: 0.13, note: '山城春日' },
        { word: '热辣直爽', weight: 0.13, note: '重庆人' }
      ],
      landmarks: [
        { name: '洪崖洞', era: '2006 年', desc: '吊脚楼一层层往上堆，夜里灯一亮，像把宫崎骏的动画搬进了江边。', keyword: '两江夜色', kind: 'palace' },
        { name: '李子坝轻轨站', era: '2004 年', desc: '列车从居民楼里穿过去，山城的日常本身就是奇观。', keyword: '立体山城', kind: 'tower' },
        { name: '磁器口', era: '宋 · 998', desc: '青石板路一直往上，麻花、茶馆和川剧把老街填得满满当当。', keyword: '雾都烟火', kind: 'palace' }
      ],
      friend: { name: '江小渝', from: '重庆', blessing: 'Dear {bird}，欢迎来重庆的飞鸟巢。锅已经烧上了，辣度可以商量。愿你在山城，热热闹闹地开心一场。' }
    },
    {
      id: 'yunnan',
      name: '昆明', en: 'KUNMING', short: '昆',
      tagline: '四季春城，茶花照眼',
      intro: '这里的春天不急着走，滇池的风、斗南的花和一碗热米线，把日子过得刚刚好。',
      theme: { accent: '#c9554b', soft: '#fbe6e2', land: '#e7d4ab' },
      marker: { lon: 102.71, lat: 25.04, dx: -12, dy: 14, anchor: 'end' },
      flower: { name: '云南山茶', color: '#d94b4b', center: '#f2c14e', petals: 6, shape: 'round' },
      greeting: '翠湖边走一走，昆明。',
      foods: ['过桥米线', '鲜花饼', '汽锅鸡'],
      keywords: [
        { word: '四季如春', weight: 0.22, note: '滇池 · 西山' },
        { word: '米线江湖', weight: 0.18, note: '过桥米线' },
        { word: '茶花照眼', weight: 0.17, note: '云南山茶' },
        { word: '鲜花满城', weight: 0.15, note: '斗南花市' },
        { word: '慢调春城', weight: 0.14, note: '翠湖 · 海鸥' },
        { word: '多民族风', weight: 0.14, note: '村寨 · 歌舞' }
      ],
      landmarks: [
        { name: '滇池', era: '自然馈赠', desc: '水面铺到山脚下，冬天有海鸥落满岸边，怎么走都不腻。', keyword: '四季如春', kind: 'sea' },
        { name: '云南大学', era: '1922 年', desc: '银杏和旧楼一起站在坡上，秋天一过，整条路都是金色的。', keyword: '慢调春城', kind: 'palace' },
        { name: '斗南花市', era: '亚洲最大花市', desc: '成捆的鲜花按斤卖，抱一满怀回去，像把春天带回家。', keyword: '鲜花满城', kind: 'grass' }
      ],
      friend: { name: '段春生', from: '昆明', blessing: 'Dear {bird}，欢迎来昆明的飞鸟巢。这里四季都不慌，花也开得随意。愿你在我的城市，晒到舒服的太阳。' }
    },
    {
      id: 'shaanxi',
      name: '西安', en: 'XIAN', short: '秦',
      tagline: '城墙根下，面香千年',
      intro: '城墙把老城围得方方正正，一碗面能从早吃到晚，抬头就是一千年的风。',
      theme: { accent: '#c96a3a', soft: '#fbeadf', land: '#e8d3ad' },
      marker: { lon: 108.94, lat: 34.34, dx: -12, dy: -4, anchor: 'end' },
      flower: { name: '石榴花', color: '#ef6a3a', center: '#d94b3a', petals: 6, shape: 'point' },
      greeting: '咥一碗面，西安。',
      foods: ['肉夹馍', '凉皮', 'biangbiang 面'],
      keywords: [
        { word: '城墙根下', weight: 0.20, note: '明城墙 · 环城公园' },
        { word: '盛唐气象', weight: 0.18, note: '大雁塔 · 大唐不夜城' },
        { word: '面食之都', weight: 0.17, note: '肉夹馍 · 油泼面' },
        { word: '博物之城', weight: 0.16, note: '陕西历史博物馆' },
        { word: '秦腔老调', weight: 0.15, note: '城墙下的戏' },
        { word: '石榴花红', weight: 0.14, note: '城墙花影' }
      ],
      landmarks: [
        { name: '西安城墙', era: '明洪武三年 · 1370', desc: '完整的城墙围住老城，骑一圈车，能从午后看到日落。', keyword: '城墙根下', kind: 'wall' },
        { name: '大雁塔', era: '唐 · 652', desc: '塔影落进广场，夜里灯亮起来，盛唐好像没有走远。', keyword: '盛唐气象', kind: 'temple' },
        { name: '陕西历史博物馆', era: '1991 年', desc: '从周秦汉唐一路看过去，一件件器物把时间摆得清清楚楚。', keyword: '博物之城', kind: 'palace' }
      ],
      friend: { name: '秦小安', from: '西安', blessing: 'Dear {bird}，欢迎来西安的飞鸟巢。面已经下锅，蒜也剥好了。愿你在城墙根下，吃得踏实，走得从容。' }
    },
    {
      id: 'hubei',
      name: '武汉', en: 'WUHAN', short: '汉',
      tagline: '两江交汇，樱花满城',
      intro: '长江和汉江把城分成三镇，轮渡一响，过早的热气就顺着街巷升起来。',
      theme: { accent: '#c95f7a', soft: '#fbe8ee', land: '#e8d3ad' },
      marker: { lon: 114.30, lat: 30.59, dx: 12, dy: -2, anchor: 'start' },
      flower: { name: '梅花', color: '#d95d7a', center: '#f2c14e', petals: 5, shape: 'round' },
      greeting: '过早冇，武汉。',
      foods: ['热干面', '豆皮', '糊汤粉'],
      keywords: [
        { word: '两江三镇', weight: 0.21, note: '长江 · 汉江 · 大桥' },
        { word: '樱花满城', weight: 0.18, note: '武汉大学' },
        { word: '过早文化', weight: 0.18, note: '热干面 · 豆皮' },
        { word: '江湖气性', weight: 0.15, note: '码头 · 轮渡' },
        { word: '黄鹤楼影', weight: 0.15, note: '蛇山之上' },
        { word: '梅花傲雪', weight: 0.13, note: '东湖梅园' }
      ],
      landmarks: [
        { name: '黄鹤楼', era: '三国 · 223 / 1985 重建', desc: '楼立在蛇山上，往江面一看，诗里写过的那条江还在。', keyword: '黄鹤楼影', kind: 'tower' },
        { name: '武汉长江大桥', era: '1957 年', desc: '一桥飞架南北，火车从桥下过，江风从桥面吹过来。', keyword: '两江三镇', kind: 'wall' },
        { name: '武汉大学', era: '1928 年', desc: '樱花一开，整条大道都成了粉白色，人从花下走过，声音都轻了。', keyword: '樱花满城', kind: 'palace' }
      ],
      friend: { name: '夏知江', from: '武汉', blessing: 'Dear {bird}，欢迎来武汉的飞鸟巢。先过早，再去看江。愿你在我的城市，把日子过得热热闹闹。' }
    },
    {
      id: 'hunan',
      name: '长沙', en: 'CHANGSHA', short: '湘',
      tagline: '湘江夜火，辣味人间',
      intro: '湘江把夜色照得很亮，辣味从街头一直飘到巷尾，年轻人的笑声比灯还热闹。',
      theme: { accent: '#d2554f', soft: '#fbe6e3', land: '#e7d3ac' },
      marker: { lon: 112.94, lat: 28.23, dx: 12, dy: 10, anchor: 'start' },
      flower: { name: '杜鹃', color: '#e0455c', center: '#f2c14e', petals: 5, shape: 'point' },
      greeting: '恰饭了冇，长沙。',
      foods: ['口味虾', '臭豆腐', '糖油粑粑'],
      keywords: [
        { word: '湘江夜火', weight: 0.20, note: '橘子洲 · 灯光' },
        { word: '辣味人间', weight: 0.19, note: '湘菜 · 口味虾' },
        { word: '岳麓书声', weight: 0.17, note: '岳麓书院 · 爱晚亭' },
        { word: '茶颜烟火', weight: 0.16, note: '街头小店' },
        { word: '星城活力', weight: 0.15, note: '夜生活' },
        { word: '杜鹃满山', weight: 0.13, note: '春日花影' }
      ],
      landmarks: [
        { name: '岳麓书院', era: '北宋 · 976', desc: '讲堂前的树很老，风穿过庭院，书声好像还没散。', keyword: '岳麓书声', kind: 'temple' },
        { name: '橘子洲', era: '自然与人文', desc: '一块长岛卧在江心，傍晚去走一走，江风把人都吹松了。', keyword: '湘江夜火', kind: 'sea' },
        { name: '湖南博物院', era: '1956 年', desc: '马王堆的帛画与器物安静地躺着，一眼就是两千年。', keyword: '星城活力', kind: 'palace' }
      ],
      friend: { name: '周湘湘', from: '长沙', blessing: 'Dear {bird}，欢迎来长沙的飞鸟巢。先喝杯茶，再吃点辣的。愿你在我的城市，笑得比灯还亮。' }
    },
    {
      id: 'guangxi',
      name: '桂林', en: 'GUILIN', short: '桂',
      tagline: '山水甲天下，桂花满城',
      intro: '山从水里长出来，竹筏慢慢漂，秋天桂花一开，整座城都像泡在甜香里。',
      theme: { accent: '#c9973a', soft: '#faf1dc', land: '#e6d4ad' },
      marker: { lon: 110.29, lat: 25.27, dx: -12, dy: 12, anchor: 'end' },
      flower: { name: '桂花', color: '#e8a33d', center: '#b8742a', petals: 4, shape: 'round' },
      greeting: '山水等你，桂林。',
      foods: ['桂林米粉', '啤酒鱼', '荔浦芋扣肉'],
      keywords: [
        { word: '山水甲天下', weight: 0.24, note: '漓江 · 象鼻山' },
        { word: '米粉之乡', weight: 0.18, note: '桂林米粉' },
        { word: '桂花满城', weight: 0.17, note: '满城桂香' },
        { word: '竹筏慢漂', weight: 0.15, note: '遇龙河' },
        { word: '喀斯特奇观', weight: 0.14, note: '溶洞 · 峰林' },
        { word: '阳朔田园', weight: 0.12, note: '田园牧歌' }
      ],
      landmarks: [
        { name: '象鼻山', era: '自然馈赠', desc: '山把鼻子伸进江里喝水，桂林人从小看到大，也还是觉得神奇。', keyword: '山水甲天下', kind: 'mountain' },
        { name: '遇龙河', era: '自然馈赠', desc: '竹筏从水面上滑过去，两岸的山一座接一座，安静得只剩水声。', keyword: '竹筏慢漂', kind: 'sea' },
        { name: '靖江王城', era: '明洪武五年 · 1372', desc: '城墙里的老院子还留着旧时的格局，独秀峰就在城后面。', keyword: '喀斯特奇观', kind: 'wall' }
      ],
      friend: { name: '莫小漓', from: '桂林', blessing: 'Dear {bird}，欢迎来桂林的飞鸟巢。窗一推开就是山，水声很轻。愿你在我的故乡，慢下来，什么都不想。' }
    },
    {
      id: 'xinjiang',
      name: '乌鲁木齐', en: 'URUMQI', short: '乌',
      tagline: '天山雪线，瓜果飘香',
      intro: '抬头是终年不化的雪线，低头是刚出炉的馕和甜得发亮的瓜果，风里都是远方的味道。',
      theme: { accent: '#b9565f', soft: '#f9e6e8', land: '#e7d3ad' },
      marker: { lon: 87.62, lat: 43.82, dx: 0, dy: -16, anchor: 'middle' },
      flower: { name: '玫瑰', color: '#c94a5d', center: '#f2c14e', petals: 6, shape: 'round' },
      greeting: '亚克西，乌鲁木齐。',
      foods: ['抓饭', '烤包子', '大盘鸡'],
      keywords: [
        { word: '天山雪线', weight: 0.22, note: '天山 · 博格达峰' },
        { word: '大巴扎', weight: 0.19, note: '国际大巴扎' },
        { word: '瓜果飘香', weight: 0.18, note: '葡萄 · 哈密瓜' },
        { word: '手抓饭香', weight: 0.16, note: '抓饭 · 烤包子' },
        { word: '玫瑰满城', weight: 0.13, note: '街角玫瑰' },
        { word: '丝路远风', weight: 0.12, note: '古道 · 驼铃' }
      ],
      landmarks: [
        { name: '国际大巴扎', era: '2003 年', desc: '彩色的穹顶和摊位挤在一起，干果、乐器与香料的味道混在风里。', keyword: '大巴扎', kind: 'palace' },
        { name: '天山天池', era: '自然馈赠', desc: '雪山把一汪碧水围在中间，云影从水面上慢慢走过去。', keyword: '天山雪线', kind: 'mountain' },
        { name: '红山', era: '自然与人文', desc: '城中的红色山丘，爬上去能看见整座城和远处的雪线。', keyword: '玫瑰满城', kind: 'mountain' }
      ],
      friend: { name: '阿依古丽', from: '乌鲁木齐', blessing: 'Dear {bird}，欢迎来乌鲁木齐的飞鸟巢。奶茶是咸的，瓜是甜的，风是从天山来的。愿你在这里，尝到远方的味道。' }
    },
    {
      id: 'taiwan',
      name: '台北', en: 'TAIPEI', short: '北',
      tagline: '雨落巷弄，杜鹃开在街角',
      intro: '雨把巷子洗得很亮，咖啡馆和小书店藏在拐角，山就在城边，海也不远。',
      theme: { accent: '#c05a86', soft: '#fbe7ef', land: '#e8d3b0' },
      marker: { lon: 121.56, lat: 25.03, dx: 13, dy: 4, anchor: 'start' },
      flower: { name: '杜鹃', color: '#e0455c', center: '#f2c14e', petals: 5, shape: 'point' },
      greeting: '有闲来坐，台北。',
      foods: ['牛肉面', '蚵仔煎', '珍珠奶茶'],
      keywords: [
        { word: '巷弄咖啡', weight: 0.20, note: '永康街 · 富锦街' },
        { word: '夜市烟火', weight: 0.19, note: '士林 · 饶河' },
        { word: '山城雨意', weight: 0.16, note: '九份 · 阳明山' },
        { word: '故宫珍藏', weight: 0.16, note: '台北故宫' },
        { word: '慢城捷运', weight: 0.15, note: '捷运 · 书店' },
        { word: '杜鹃开在街角', weight: 0.14, note: '春日花影' }
      ],
      landmarks: [
        { name: '台北故宫博物院', era: '1965 年', desc: '一件件旧物安静地摆着，隔着玻璃也能看见时间的光。', keyword: '故宫珍藏', kind: 'palace' },
        { name: '九份老街', era: '日治时期', desc: '山城的石阶一级级往上，红灯笼亮起来的时候，雨也变好看了。', keyword: '山城雨意', kind: 'palace' },
        { name: '饶河夜市', era: '1987 年', desc: '整条街都是香气，走一圈下来，手里一定不会空着。', keyword: '夜市烟火', kind: 'grass' }
      ],
      friend: { name: '林雨桐', from: '台北', blessing: 'Dear {bird}，欢迎来台北的飞鸟巢。雨刚停，巷口的咖啡还热着。愿你在我的城市，遇见一家喜欢的小店。' }
    }
  ];
  MORE_CITIES.forEach(function (c) { REGIONS.push(c); });

  global.REGIONS = REGIONS;
  global.REGION_MAP = REGIONS.reduce(function (map, r) {
    map[r.id] = r;
    return map;
  }, {});

  // 2026 改版：按地理区域分组，覆盖全部目的地
  global.REGION_GROUPS = [
    {
      title: '北方 · 燕赵京畿',
      ids: ['beijing', 'tianjin', 'hebei', 'shanxi', 'neimenggu']
    },
    {
      title: '东北 · 白山黑水',
      ids: ['liaoning', 'jilin', 'heilongjiang']
    },
    {
      title: '华东 · 江南海风',
      ids: ['shanghai', 'jiangsu', 'zhejiang', 'fujian', 'shandong']
    },
    {
      title: '华中 · 中原江湖',
      ids: ['henan', 'hubei', 'hunan']
    },
    {
      title: '华南 · 花城山水',
      ids: ['guangdong', 'guangxi', 'taiwan']
    },
    {
      title: '西南 · 山城春色',
      ids: ['chongqing', 'sichuan', 'yunnan']
    },
    {
      title: '西北 · 丝路天山',
      ids: ['shaanxi', 'xinjiang']
    }
  ];
})(window);
