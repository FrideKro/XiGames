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
  { civilianWord: '跟团游', undercoverWord: '自由行', category: '出游方式', theme: '旅行出行' },

  // 婚恋夫妻
  {
    civilianWord: '私房钱',
    undercoverWord: '零花钱',
    words: ['私房钱', '零花钱', '彩礼', '嫁妆'],
    category: '夫妻财务',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '前任',
    undercoverWord: '初恋',
    words: ['前任', '初恋', '白月光', '朱砂痣'],
    category: '情感过往',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '冷战',
    undercoverWord: '翻旧账',
    words: ['冷战', '翻旧账', '跪搓衣板', '睡沙发'],
    category: '夫妻斗法',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '查岗',
    undercoverWord: '报备',
    words: ['查岗', '报备', '查手机', '共享定位'],
    category: '伴侣日常',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '相亲',
    undercoverWord: '网恋',
    words: ['相亲', '网恋', '闪婚', '裸婚'],
    category: '婚恋方式',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '七年之痒',
    undercoverWord: '蜜月期',
    words: ['七年之痒', '蜜月期', '热恋期', '老夫老妻'],
    category: '感情阶段',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '婆媳关系',
    undercoverWord: '岳父岳母',
    words: ['婆媳关系', '岳父岳母', '催生', '催婚'],
    category: '家庭话题',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '结婚证',
    undercoverWord: '离婚证',
    words: ['结婚证', '离婚证', '房产证', '户口本'],
    category: '人生红本',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: 'AA制',
    undercoverWord: '上交工资',
    words: ['AA制', '上交工资', '共同账户', '记账'],
    category: '消费模式',
    theme: '婚恋夫妻'
  },
  {
    civilianWord: '结婚周年',
    undercoverWord: '情人节',
    words: ['结婚周年', '情人节', '七夕', '纪念日'],
    category: '送礼大考',
    theme: '婚恋夫妻'
  },

  // 酒局夜生活
  {
    civilianWord: '微醺',
    undercoverWord: '断片',
    words: ['微醺', '断片', '宿醉', '上头'],
    category: '饮酒状态',
    theme: '酒局夜生活'
  },
  {
    civilianWord: '吹瓶',
    undercoverWord: '干杯',
    words: ['吹瓶', '干杯', '交杯酒', '罚酒'],
    category: '酒桌礼仪',
    theme: '酒局夜生活'
  },
  {
    civilianWord: '清吧',
    undercoverWord: '夜店',
    words: ['清吧', '夜店', 'Livehouse', '大排档'],
    category: '夜间据点',
    theme: '酒局夜生活'
  },
  {
    civilianWord: '威士忌',
    undercoverWord: '伏特加',
    words: ['威士忌', '伏特加', '精酿啤酒', '二锅头'],
    category: '烈酒微醺',
    theme: '酒局夜生活'
  },
  {
    civilianWord: '代驾',
    undercoverWord: '网约车',
    words: ['代驾', '网约车', '拼车', '顺风车'],
    category: '散场回家',
    theme: '酒局夜生活'
  },
  {
    civilianWord: '摇骰子',
    undercoverWord: '划拳',
    words: ['摇骰子', '划拳', '行酒令', '真心话'],
    category: '酒桌玩法',
    theme: '酒局夜生活'
  },
  {
    civilianWord: '解酒药',
    undercoverWord: '蜂蜜水',
    words: ['解酒药', '蜂蜜水', '醒酒汤', '浓茶'],
    category: '醒酒续命',
    theme: '酒局夜生活'
  },
  {
    civilianWord: '足浴按摩',
    undercoverWord: '搓澡',
    words: ['足浴按摩', '搓澡', '采耳', '汗蒸'],
    category: '中年解压',
    theme: '酒局夜生活'
  },

  // 成年人话题
  {
    civilianWord: '安全套',
    undercoverWord: '避孕药',
    words: ['安全套', '避孕药', '验孕棒', '排卵试纸'],
    category: '成年必备',
    theme: '成年人话题'
  },
  {
    civilianWord: '情趣内衣',
    undercoverWord: '睡衣',
    words: ['情趣内衣', '睡衣', '比基尼', '黑丝'],
    category: '深夜穿搭',
    theme: '成年人话题'
  },
  {
    civilianWord: '海王',
    undercoverWord: '绿茶',
    words: ['海王', '绿茶', '渣男', '中央空调'],
    category: '情场人设',
    theme: '成年人话题'
  },
  {
    civilianWord: '备胎',
    undercoverWord: '舔狗',
    words: ['备胎', '舔狗', '蓝颜知己', '暧昧对象'],
    category: '情感角色',
    theme: '成年人话题'
  },
  {
    civilianWord: '种草莓',
    undercoverWord: '咬耳朵',
    words: ['种草莓', '咬耳朵', '法式热吻', '壁咚'],
    category: '亲密动作',
    theme: '成年人话题'
  },
  {
    civilianWord: '钟点房',
    undercoverWord: '情趣酒店',
    words: ['钟点房', '情趣酒店', '温泉民宿', '大床房'],
    category: '约会空间',
    theme: '成年人话题'
  },
  {
    civilianWord: '润滑剂',
    undercoverWord: '按摩精油',
    words: ['润滑剂', '按摩精油', '身体乳', '香薰蜡烛'],
    category: '助兴好物',
    theme: '成年人话题'
  },
  {
    civilianWord: '前戏',
    undercoverWord: '贤者时间',
    words: ['前戏', '贤者时间', '耳鬓厮磨', '缠绵'],
    category: '亲密节奏',
    theme: '成年人话题'
  },
  {
    civilianWord: '老司机',
    undercoverWord: '闷骚',
    words: ['老司机', '闷骚', '纯情小白', '钢铁直男'],
    category: '成人性格',
    theme: '成年人话题'
  },
  {
    civilianWord: '一夜情',
    undercoverWord: '网奔',
    words: ['一夜情', '网奔', '搭讪', '闪恋'],
    category: '成人奇遇',
    theme: '成年人话题'
  },
  {
    civilianWord: '红颜知己',
    undercoverWord: '情敌',
    words: ['红颜知己', '情敌', '小三', '前妻'],
    category: '危险关系',
    theme: '成年人话题'
  },
  {
    civilianWord: '开房',
    undercoverWord: '同居',
    words: ['开房', '同居', '留宿', '借宿'],
    category: '过夜安排',
    theme: '成年人话题'
  },

  // 熟人社交
  {
    civilianWord: '酒肉朋友',
    undercoverWord: '饭搭子',
    words: ['酒肉朋友', '饭搭子', '损友', '塑料姐妹'],
    category: '社交关系',
    theme: '熟人社交'
  },
  {
    civilianWord: '拼手气红包',
    undercoverWord: 'AA收款',
    words: ['拼手气红包', 'AA收款', '买单', '转账'],
    category: '聚会算账',
    theme: '熟人社交'
  },
  {
    civilianWord: '仅三天可见',
    undercoverWord: '分组可见',
    words: ['仅三天可见', '分组可见', '拉黑删除', '屏蔽朋友圈'],
    category: '微信攻防',
    theme: '熟人社交'
  },
  {
    civilianWord: '八卦小群',
    undercoverWord: '家族群',
    words: ['八卦小群', '家族群', '工作大群', '相亲群'],
    category: '微信群聊',
    theme: '熟人社交'
  },
  {
    civilianWord: '画大饼',
    undercoverWord: 'PUA',
    words: ['画大饼', 'PUA', '甩锅', '内卷'],
    category: '社会套路',
    theme: '熟人社交'
  }
];

export function seedUndercoverWords(database: AppDatabase): number {
  const db = database.db;
  // 兼容同组乱序、旧双词组升级，以及尚未由 WordPairRepo 回填 group_key 的历史行
  const find = db.prepare(`
    SELECT id, civilian_word, undercover_word, words_json, group_key, category, theme, source, used_count
    FROM word_pairs
    WHERE (civilian_word = $first AND undercover_word = $second)
       OR group_key IN ($groupKey, $pairKey)
       OR (group_key = '' AND (
         (lower(civilian_word) = lower($first) AND lower(undercover_word) = lower($second))
         OR (lower(civilian_word) = lower($second) AND lower(undercover_word) = lower($first))
       ))
    ORDER BY (civilian_word = $first AND undercover_word = $second) DESC, id ASC
  `);
  const insertStmt = db.prepare(`
    INSERT INTO word_pairs (
      civilian_word, undercover_word, words_json, group_key, category, theme, source, used_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'builtin', 0, ?)
  `);
  const promote = db.prepare(`
    UPDATE word_pairs
    SET civilian_word = ?, undercover_word = ?, words_json = ?, group_key = ?, category = ?, theme = ?,
        source = 'builtin', used_count = used_count + ?
    WHERE id = ?
  `);
  const removeDuplicate = db.prepare('DELETE FROM word_pairs WHERE id = ?');
  const now = Date.now();
  let inserted = 0;
  db.exec('BEGIN');
  try {
    for (const item of BUILTIN_UNDERCOVER_PAIRS) {
      const pair = [item.civilianWord, item.undercoverWord];
      const words = normalizeWordGroup(item.words && item.words.length >= 2 ? item.words : pair);
      const wordsJson = JSON.stringify(words);
      const groupKey = makeGroupKey(words);
      const [row, ...duplicates] = find.all({
        first: item.civilianWord,
        second: item.undercoverWord,
        groupKey,
        pairKey: makeGroupKey(pair)
      });
      const values = [...pair, wordsJson, groupKey, item.category, item.theme];
      if (!row) {
        insertStmt.run(...values, now);
        inserted += 1;
      } else if (
        duplicates.length ||
        row.source !== 'builtin' ||
        row.words_json !== wordsJson ||
        row.group_key !== groupKey ||
        row.category !== item.category ||
        row.theme !== item.theme ||
        row.civilian_word !== item.civilianWord ||
        row.undercover_word !== item.undercoverWord
      ) {
        let duplicateUses = 0;
        for (const duplicate of duplicates) {
          duplicateUses += Number(duplicate.used_count);
          removeDuplicate.run(duplicate.id!);
        }
        promote.run(...values, duplicateUses, row.id!);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return inserted;
}
