import type { AppDatabase } from './database.js';
import { makeGroupKey, normalizeWordGroup } from './wordPairRepo.js';

export interface SeedWordPair {
  civilianWord: string;
  undercoverWord: string;
  words?: string[];
  category: string;
  theme: string;
}

export const BUILTIN_UNDERCOVER_PAIRS: SeedWordPair[] = [
  // 日常美食
  {
    civilianWord: '火锅',
    undercoverWord: '麻辣烫',
    words: ['火锅', '麻辣烫', '串串香', '冒菜'],
    category: '川渝美食',
    theme: '日常美食'
  },
  {
    civilianWord: '饺子',
    undercoverWord: '馄饨',
    words: ['饺子', '馄饨', '抄手', '云吞'],
    category: '面点小吃',
    theme: '日常美食'
  },
  {
    civilianWord: '包子',
    undercoverWord: '馒头',
    words: ['包子', '馒头', '花卷', '烧麦'],
    category: '传统面点',
    theme: '日常美食'
  },
  {
    civilianWord: '汉堡',
    undercoverWord: '肉夹馍',
    words: ['汉堡', '肉夹馍', '三明治'],
    category: '快餐主食',
    theme: '日常美食'
  },
  {
    civilianWord: '烤冷面',
    undercoverWord: '手抓饼',
    words: ['烤冷面', '手抓饼', '煎饼果子'],
    category: '街头小吃',
    theme: '日常美食'
  },
  {
    civilianWord: '蛋炒饭',
    undercoverWord: '盖浇饭',
    words: ['蛋炒饭', '盖浇饭', '煲仔饭'],
    category: '家常主食',
    theme: '日常美食'
  },
  {
    civilianWord: '螺蛳粉',
    undercoverWord: '酸辣粉',
    words: ['螺蛳粉', '酸辣粉', '米线', '凉皮'],
    category: '特色粉面',
    theme: '日常美食'
  },
  { civilianWord: '寿司', undercoverWord: '紫菜包饭', category: '亚洲料理', theme: '日常美食' },
  {
    civilianWord: '炸鸡',
    undercoverWord: '烤翅',
    words: ['炸鸡', '烤翅', '鸡米花'],
    category: '夜宵小吃',
    theme: '日常美食'
  },
  {
    civilianWord: '榴莲',
    undercoverWord: '菠萝蜜',
    words: ['榴莲', '菠萝蜜', '芒果'],
    category: '热带水果',
    theme: '日常美食'
  },

  // 休闲饮品
  {
    civilianWord: '珍珠奶茶',
    undercoverWord: '芝士奶盖',
    words: ['珍珠奶茶', '芝士奶盖', '杨枝甘露'],
    category: '茶饮甜品',
    theme: '休闲饮品'
  },
  {
    civilianWord: '美式咖啡',
    undercoverWord: '拿铁咖啡',
    words: ['美式咖啡', '拿铁咖啡', '卡布奇诺', '摩卡'],
    category: '咖啡饮品',
    theme: '休闲饮品'
  },
  {
    civilianWord: '可乐',
    undercoverWord: '雪碧',
    words: ['可乐', '雪碧', '芬达', '七喜'],
    category: '碳酸饮料',
    theme: '休闲饮品'
  },
  {
    civilianWord: '豆浆',
    undercoverWord: '牛奶',
    words: ['豆浆', '牛奶', '酸奶', '椰奶'],
    category: '早餐饮品',
    theme: '休闲饮品'
  },
  {
    civilianWord: '柠檬水',
    undercoverWord: '酸梅汤',
    words: ['柠檬水', '酸梅汤', '冰红茶'],
    category: '解腻冷饮',
    theme: '休闲饮品'
  },
  {
    civilianWord: '啤酒',
    undercoverWord: '鸡尾酒',
    words: ['啤酒', '鸡尾酒', '红酒', '气泡酒'],
    category: '聚会酒水',
    theme: '休闲饮品'
  },

  // 生活日常
  {
    civilianWord: '蓝牙耳机',
    undercoverWord: '头戴耳机',
    words: ['蓝牙耳机', '头戴耳机', '有线耳机'],
    category: '数码穿戴',
    theme: '生活日常'
  },
  { civilianWord: '电动牙刷', undercoverWord: '冲牙器', category: '洗漱个护', theme: '生活日常' },
  {
    civilianWord: '空调',
    undercoverWord: '电风扇',
    words: ['空调', '电风扇', '空气循环扇'],
    category: '居家电器',
    theme: '生活日常'
  },
  { civilianWord: '被子', undercoverWord: '睡袋', category: '床上用品', theme: '生活日常' },
  {
    civilianWord: '双肩包',
    undercoverWord: '行李箱',
    words: ['双肩包', '行李箱', '斜挎包'],
    category: '随身收纳',
    theme: '生活日常'
  },
  {
    civilianWord: '近视眼镜',
    undercoverWord: '隐形眼镜',
    words: ['近视眼镜', '隐形眼镜', '太阳镜'],
    category: '视力矫正',
    theme: '生活日常'
  },
  { civilianWord: '雨伞', undercoverWord: '雨衣', category: '雨具装备', theme: '生活日常' },
  {
    civilianWord: '外卖员',
    undercoverWord: '快递员',
    words: ['外卖员', '快递员', '跑腿小哥'],
    category: '生活职业',
    theme: '生活日常'
  },
  {
    civilianWord: '微信',
    undercoverWord: 'QQ',
    words: ['微信', 'QQ', '钉钉', '飞书'],
    category: '社交软件',
    theme: '生活日常'
  },
  {
    civilianWord: '指纹解锁',
    undercoverWord: '人脸识别',
    words: ['指纹解锁', '人脸识别', '数字密码'],
    category: '手机安全',
    theme: '生活日常'
  },

  // 娱乐影音
  {
    civilianWord: '狼人杀',
    undercoverWord: '剧本杀',
    words: ['狼人杀', '剧本杀', '阿瓦隆'],
    category: '聚会桌游',
    theme: '娱乐影音'
  },
  { civilianWord: '电影院', undercoverWord: 'KTV', category: '线下娱乐', theme: '娱乐影音' },
  {
    civilianWord: '吉他',
    undercoverWord: '尤克里里',
    words: ['吉他', '尤克里里', '贝斯'],
    category: '弦乐乐器',
    theme: '娱乐影音'
  },
  {
    civilianWord: '相声',
    undercoverWord: '脱口秀',
    words: ['相声', '脱口秀', '小品'],
    category: '喜剧表演',
    theme: '娱乐影音'
  },
  {
    civilianWord: '电视剧',
    undercoverWord: '综艺节目',
    words: ['电视剧', '综艺节目', '纪录片'],
    category: '影视娱乐',
    theme: '娱乐影音'
  },
  {
    civilianWord: '象棋',
    undercoverWord: '五子棋',
    words: ['象棋', '五子棋', '围棋', '跳棋'],
    category: '棋类对弈',
    theme: '娱乐影音'
  },
  { civilianWord: '密室逃脱', undercoverWord: '鬼屋', category: '沉浸体验', theme: '娱乐影音' },
  {
    civilianWord: '乒乓球',
    undercoverWord: '羽毛球',
    words: ['乒乓球', '羽毛球', '网球', '壁球'],
    category: '球拍运动',
    theme: '娱乐影音'
  },
  {
    civilianWord: '篮球',
    undercoverWord: '排球',
    words: ['篮球', '排球', '足球'],
    category: '三大球运动',
    theme: '娱乐影音'
  },

  // 职场校园
  {
    civilianWord: '周报',
    undercoverWord: 'PPT',
    words: ['周报', 'PPT', '复盘文档'],
    category: '职场日常',
    theme: '职场校园'
  },
  {
    civilianWord: '摸鱼',
    undercoverWord: '划水',
    words: ['摸鱼', '划水', '躺平'],
    category: '职场黑话',
    theme: '职场校园'
  },
  {
    civilianWord: '同桌',
    undercoverWord: '室友',
    words: ['同桌', '室友', '学长'],
    category: '校园关系',
    theme: '职场校园'
  },
  { civilianWord: '期末考试', undercoverWord: '论文答辩', category: '校园考核', theme: '职场校园' },
  { civilianWord: '黑板', undercoverWord: '白板', category: '教学工具', theme: '职场校园' },
  {
    civilianWord: '年终奖',
    undercoverWord: '加班费',
    words: ['年终奖', '加班费', '餐补'],
    category: '打工人福利',
    theme: '职场校园'
  },

  // 二次元动漫
  { civilianWord: '奥特曼', undercoverWord: '假面骑士', category: '特摄英雄', theme: '二次元动漫' },
  {
    civilianWord: '火影忍者',
    undercoverWord: '海贼王',
    words: ['火影忍者', '海贼王', '死神'],
    category: '热血民工漫',
    theme: '二次元动漫'
  },
  { civilianWord: '皮卡丘', undercoverWord: '可达鸭', category: '宝可梦', theme: '二次元动漫' },
  { civilianWord: 'cosplay', undercoverWord: '手办', category: '二次元周边', theme: '二次元动漫' },

  // 旅行出行
  {
    civilianWord: '高铁',
    undercoverWord: '飞机',
    words: ['高铁', '动车', '飞机'],
    category: '长途交通',
    theme: '旅行出行'
  },
  {
    civilianWord: '露营',
    undercoverWord: '野餐',
    words: ['露营', '野餐', '徒步'],
    category: '户外活动',
    theme: '旅行出行'
  },
  {
    civilianWord: '民宿',
    undercoverWord: '酒店',
    words: ['民宿', '酒店', '青旅'],
    category: '旅行住宿',
    theme: '旅行出行'
  },
  { civilianWord: '跟团游', undercoverWord: '自由行', category: '出游方式', theme: '旅行出行' }
];

export function seedUndercoverWords(database: AppDatabase): number {
  const insertStmt = database.db.prepare(`
    INSERT OR IGNORE INTO word_pairs (
      civilian_word,
      undercover_word,
      words_json,
      group_key,
      category,
      theme,
      source,
      used_count,
      created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'builtin', 0, ?)
  `);
  const upgradeBuiltinStmt = database.db.prepare(`
    UPDATE word_pairs
    SET words_json = ?, group_key = ?, category = ?, theme = ?
    WHERE civilian_word = ? AND undercover_word = ? AND source = 'builtin'
  `);

  const now = Date.now();
  let inserted = 0;
  for (const item of BUILTIN_UNDERCOVER_PAIRS) {
    const words = normalizeWordGroup(
      item.words && item.words.length >= 2
        ? item.words
        : [item.civilianWord, item.undercoverWord]
    );
    const wordsJson = JSON.stringify(words);
    const groupKey = makeGroupKey(words);
    const res = insertStmt.run(
      item.civilianWord,
      item.undercoverWord,
      wordsJson,
      groupKey,
      item.category,
      item.theme,
      now
    );
    const changes = Number(res.changes ?? 0);
    inserted += changes;
    if (changes === 0 && words.length > 2) {
      upgradeBuiltinStmt.run(
        wordsJson,
        groupKey,
        item.category,
        item.theme,
        item.civilianWord,
        item.undercoverWord
      );
    }
  }
  return inserted;
}
