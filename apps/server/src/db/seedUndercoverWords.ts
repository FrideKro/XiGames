import type { AppDatabase } from './database.js';

export interface SeedWordPair {
  civilianWord: string;
  undercoverWord: string;
  category: string;
  theme: string;
}

export const BUILTIN_UNDERCOVER_PAIRS: SeedWordPair[] = [
  // 日常美食
  { civilianWord: '火锅', undercoverWord: '麻辣烫', category: '川渝美食', theme: '日常美食' },
  { civilianWord: '饺子', undercoverWord: '馄饨', category: '面点小吃', theme: '日常美食' },
  { civilianWord: '包子', undercoverWord: '馒头', category: '传统面点', theme: '日常美食' },
  { civilianWord: '汉堡', undercoverWord: '肉夹馍', category: '快餐主食', theme: '日常美食' },
  { civilianWord: '烤冷面', undercoverWord: '手抓饼', category: '街头小吃', theme: '日常美食' },
  { civilianWord: '蛋炒饭', undercoverWord: '盖浇饭', category: '家常主食', theme: '日常美食' },
  { civilianWord: '螺蛳粉', undercoverWord: '酸辣粉', category: '特色粉面', theme: '日常美食' },
  { civilianWord: '寿司', undercoverWord: '紫菜包饭', category: '亚洲料理', theme: '日常美食' },
  { civilianWord: '炸鸡', undercoverWord: '烤翅', category: '夜宵小吃', theme: '日常美食' },
  { civilianWord: '榴莲', undercoverWord: '菠萝蜜', category: '热带水果', theme: '日常美食' },

  // 休闲饮品
  { civilianWord: '珍珠奶茶', undercoverWord: '芝士奶盖', category: '茶饮甜品', theme: '休闲饮品' },
  { civilianWord: '美式咖啡', undercoverWord: '拿铁咖啡', category: '咖啡饮品', theme: '休闲饮品' },
  { civilianWord: '可乐', undercoverWord: '雪碧', category: '碳酸饮料', theme: '休闲饮品' },
  { civilianWord: '豆浆', undercoverWord: '牛奶', category: '早餐饮品', theme: '休闲饮品' },
  { civilianWord: '柠檬水', undercoverWord: '酸梅汤', category: '解腻冷饮', theme: '休闲饮品' },
  { civilianWord: '啤酒', undercoverWord: '鸡尾酒', category: '聚会酒水', theme: '休闲饮品' },

  // 生活日常
  { civilianWord: '蓝牙耳机', undercoverWord: '头戴耳机', category: '数码穿戴', theme: '生活日常' },
  { civilianWord: '电动牙刷', undercoverWord: '冲牙器', category: '洗漱个护', theme: '生活日常' },
  { civilianWord: '空调', undercoverWord: '电风扇', category: '居家电器', theme: '生活日常' },
  { civilianWord: '被子', undercoverWord: '睡袋', category: '床上用品', theme: '生活日常' },
  { civilianWord: '双肩包', undercoverWord: '行李箱', category: '随身收纳', theme: '生活日常' },
  { civilianWord: '近视眼镜', undercoverWord: '隐形眼镜', category: '视力矫正', theme: '生活日常' },
  { civilianWord: '雨伞', undercoverWord: '雨衣', category: '雨具装备', theme: '生活日常' },
  { civilianWord: '外卖员', undercoverWord: '快递员', category: '生活职业', theme: '生活日常' },
  { civilianWord: '微信', undercoverWord: 'QQ', category: '社交软件', theme: '生活日常' },
  { civilianWord: '指纹解锁', undercoverWord: '人脸识别', category: '手机安全', theme: '生活日常' },

  // 娱乐影音
  { civilianWord: '狼人杀', undercoverWord: '剧本杀', category: '聚会桌游', theme: '娱乐影音' },
  { civilianWord: '电影院', undercoverWord: 'KTV', category: '线下娱乐', theme: '娱乐影音' },
  { civilianWord: '吉他', undercoverWord: '尤克里里', category: '弦乐乐器', theme: '娱乐影音' },
  { civilianWord: '相声', undercoverWord: '脱口秀', category: '喜剧表演', theme: '娱乐影音' },
  { civilianWord: '电视剧', undercoverWord: '综艺节目', category: '影视娱乐', theme: '娱乐影音' },
  { civilianWord: '象棋', undercoverWord: '五子棋', category: '棋类对弈', theme: '娱乐影音' },
  { civilianWord: '密室逃脱', undercoverWord: '鬼屋', category: '沉浸体验', theme: '娱乐影音' },

  // 职场校园
  { civilianWord: '周报', undercoverWord: 'PPT', category: '职场日常', theme: '职场校园' },
  { civilianWord: '摸鱼', undercoverWord: '划水', category: '职场黑话', theme: '职场校园' },
  { civilianWord: '同桌', undercoverWord: '室友', category: '校园关系', theme: '职场校园' },
  { civilianWord: '期末考试', undercoverWord: '论文答辩', category: '校园考核', theme: '职场校园' },
  { civilianWord: '黑板', undercoverWord: '白板', category: '教学工具', theme: '职场校园' },
  { civilianWord: '年终奖', undercoverWord: '加班费', category: '打工人福利', theme: '职场校园' },

  // 二次元动漫
  { civilianWord: '奥特曼', undercoverWord: '假面骑士', category: '特摄英雄', theme: '二次元动漫' },
  { civilianWord: '火影忍者', undercoverWord: '海贼王', category: '热血民工漫', theme: '二次元动漫' },
  { civilianWord: '皮卡丘', undercoverWord: '可达鸭', category: '宝可梦', theme: '二次元动漫' },
  { civilianWord: 'cosplay', undercoverWord: '手办', category: '二次元周边', theme: '二次元动漫' },

  // 旅行出行
  { civilianWord: '高铁', undercoverWord: '飞机', category: '长途交通', theme: '旅行出行' },
  { civilianWord: '露营', undercoverWord: '野餐', category: '户外活动', theme: '旅行出行' },
  { civilianWord: '民宿', undercoverWord: '酒店', category: '旅行住宿', theme: '旅行出行' },
  { civilianWord: '跟团游', undercoverWord: '自由行', category: '出游方式', theme: '旅行出行' }
];

export function seedUndercoverWords(database: AppDatabase): number {
  const stmt = database.db.prepare(`
    INSERT OR IGNORE INTO word_pairs (
      civilian_word,
      undercover_word,
      category,
      theme,
      source,
      used_count,
      created_at
    ) VALUES (?, ?, ?, ?, 'builtin', 0, ?)
  `);

  const now = Date.now();
  let inserted = 0;
  for (const item of BUILTIN_UNDERCOVER_PAIRS) {
    const res = stmt.run(
      item.civilianWord,
      item.undercoverWord,
      item.category,
      item.theme,
      now
    );
    inserted += Number(res.changes ?? 0);
  }
  return inserted;
}
