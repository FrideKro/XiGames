import type { AppDatabase } from './database.js';

interface BuiltinFakeArtistWord {
  word: string;
  category: string;
}

const BUILTIN_FAKE_ARTIST_WORDS: BuiltinFakeArtistWord[] = [
  // 动物 (10)
  { word: '长颈鹿', category: '动物' },
  { word: '大象', category: '动物' },
  { word: '企鹅', category: '动物' },
  { word: '螃蟹', category: '动物' },
  { word: '章鱼', category: '动物' },
  { word: '蜗牛', category: '动物' },
  { word: '孔雀', category: '动物' },
  { word: '袋鼠', category: '动物' },
  { word: '刺猬', category: '动物' },
  { word: '猫头鹰', category: '动物' },

  // 美食 (10)
  { word: '火锅', category: '美食' },
  { word: '冰糖葫芦', category: '美食' },
  { word: '汉堡包', category: '美食' },
  { word: '披萨', category: '美食' },
  { word: '拉面', category: '美食' },
  { word: '煎蛋', category: '美食' },
  { word: '西瓜', category: '美食' },
  { word: '甜筒冰淇淋', category: '美食' },
  { word: '珍珠奶茶', category: '美食' },
  { word: '生日蛋糕', category: '美食' },

  // 日常物品 (10)
  { word: '雨伞', category: '日常物品' },
  { word: '台灯', category: '日常物品' },
  { word: '牙刷', category: '日常物品' },
  { word: '剪刀', category: '日常物品' },
  { word: '眼镜', category: '日常物品' },
  { word: '闹钟', category: '日常物品' },
  { word: '照相机', category: '日常物品' },
  { word: '微波炉', category: '日常物品' },
  { word: '电风扇', category: '日常物品' },
  { word: '高跟鞋', category: '日常物品' },

  // 人物角色 (10)
  { word: '奥特曼', category: '人物角色' },
  { word: '宇航员', category: '人物角色' },
  { word: '海盗', category: '人物角色' },
  { word: '魔法师', category: '人物角色' },
  { word: '圣诞老人', category: '人物角色' },
  { word: '蜘蛛侠', category: '人物角色' },
  { word: '厨师', category: '人物角色' },
  { word: '小丑', category: '人物角色' },
  { word: '美人鱼', category: '人物角色' },
  { word: '机器人', category: '人物角色' },

  // 建筑地标 (10)
  { word: '金字塔', category: '建筑地标' },
  { word: '埃菲尔铁塔', category: '建筑地标' },
  { word: '万里长城', category: '建筑地标' },
  { word: '摩天轮', category: '建筑地标' },
  { word: '灯塔', category: '建筑地标' },
  { word: '风车', category: '建筑地标' },
  { word: '城堡', category: '建筑地标' },
  { word: '帐篷', category: '建筑地标' },
  { word: '过山车', category: '建筑地标' },
  { word: '雪屋', category: '建筑地标' },

  // 交通工具 (10)
  { word: '热气球', category: '交通工具' },
  { word: '直升机', category: '交通工具' },
  { word: '潜水艇', category: '交通工具' },
  { word: '火箭', category: '交通工具' },
  { word: '自行车', category: '交通工具' },
  { word: '帆船', category: '交通工具' },
  { word: '挖掘机', category: '交通工具' },
  { word: 'UFO飞碟', category: '交通工具' },
  { word: '滑板车', category: '交通工具' },
  { word: '消防车', category: '交通工具' },

  // 自然植物 (10)
  { word: '向日葵', category: '自然植物' },
  { word: '仙人掌', category: '自然植物' },
  { word: '蘑菇', category: '自然植物' },
  { word: '椰子树', category: '自然植物' },
  { word: '彩虹', category: '自然植物' },
  { word: '火山', category: '自然植物' },
  { word: '龙卷风', category: '自然植物' },
  { word: '雪人', category: '自然植物' },
  { word: '瀑布', category: '自然植物' },
  { word: '四叶草', category: '自然植物' },

  // 运动娱乐 (10)
  { word: '篮球架', category: '运动娱乐' },
  { word: '吉他', category: '运动娱乐' },
  { word: '麦克风', category: '运动娱乐' },
  { word: '保龄球', category: '运动娱乐' },
  { word: '射箭靶', category: '运动娱乐' },
  { word: '跳绳', category: '运动娱乐' },
  { word: '乒乓球拍', category: '运动娱乐' },
  { word: '拳击手套', category: '运动娱乐' },
  { word: '风筝', category: '运动娱乐' },
  { word: '钢琴', category: '运动娱乐' },

  // 酒局夜生活 (12)
  { word: '啤酒瓶', category: '酒局夜生活' },
  { word: '高脚杯', category: '酒局夜生活' },
  { word: '骰子', category: '酒局夜生活' },
  { word: '麻将', category: '酒局夜生活' },
  { word: '打火机', category: '酒局夜生活' },
  { word: '烟灰缸', category: '酒局夜生活' },
  { word: '烤串', category: '酒局夜生活' },
  { word: '小龙虾', category: '酒局夜生活' },
  { word: '鸡尾酒', category: '酒局夜生活' },
  { word: '开瓶器', category: '酒局夜生活' },
  { word: '足浴盆', category: '酒局夜生活' },
  { word: 'KTV话筒', category: '酒局夜生活' },

  // 成年人梗 (12)
  { word: '避孕套', category: '成年人梗' },
  { word: '验孕棒', category: '成年人梗' },
  { word: '搓衣板', category: '成年人梗' },
  { word: '比基尼', category: '成年人梗' },
  { word: '内衣', category: '成年人梗' },
  { word: '黑丝袜', category: '成年人梗' },
  { word: '结婚证', category: '成年人梗' },
  { word: '房产证', category: '成年人梗' },
  { word: '口红', category: '成年人梗' },
  { word: '唇印', category: '成年人梗' },
  { word: '手铐', category: '成年人梗' },
  { word: '私房钱', category: '成年人梗' }
];

export function seedFakeArtistWords(database: AppDatabase): number {
  const db = database.db;
  const find = db.prepare('SELECT source, category FROM fake_artist_words WHERE word = ?');
  const promote = db.prepare(
    `UPDATE fake_artist_words SET source = 'builtin', category = ? WHERE word = ?`
  );
  const insert = db.prepare(
    `INSERT INTO fake_artist_words (
      word,
      category,
      source,
      used_count,
      created_at
    ) VALUES (?, ?, 'builtin', 0, ?)`
  );

  const now = Date.now();
  let inserted = 0;

  db.exec('BEGIN');
  try {
    for (const item of BUILTIN_FAKE_ARTIST_WORDS) {
      const row = find.get(item.word);
      if (!row) {
        insert.run(item.word, item.category, now);
        inserted += 1;
      } else if (row.source !== 'builtin' || row.category !== item.category) {
        promote.run(item.category, item.word);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return inserted;
}
