import type { AppDatabase } from './database.js';

export type BluffQuestionCategory = 'rare-word' | 'trivia';

export interface SeedBluffQuestion {
  promptTitle: string;
  question: string;
  realAnswer: string;
  questionType: BluffQuestionCategory;
}

export const BUILTIN_BLUFF_QUESTIONS: SeedBluffQuestion[] = [
  // rare-word (12道)
  {
    promptTitle: '生僻古词释义',
    question: '古汉语中的「叆叇（ài dài）」是什么意思？',
    realAnswer: '形容云彩很厚、浓云蔽日昏暗的样子。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '成语或古文里的「耄耋（mào dié）」通常指代什么？',
    realAnswer: '指八九十岁的高龄老人。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '「獳（nòu）」或「獳獳」在古籍中最初用来形容什么？',
    realAnswer: '怒犬咆哮的样子，也指古代一种凶猛的犬类。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '「蹀躞（dié xiè）」一词在古诗词里多描述什么动作？',
    realAnswer: '小步来回走动、徘徊不定的样子。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '古代典籍里的「饫（yù）」是什么意思？',
    realAnswer: '吃得饱饱的，也可指尽情享受到满足。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '「沆瀣一气」最初提到的「沆瀣（hàng xiè）」指什么？',
    realAnswer: '夜间的水汽和露水。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '方言和古语里的「恓惶（xī huáng）」形容人处于什么状态？',
    realAnswer: '心神不安、窘迫发愁的可怜样子。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '「葳蕤（wēi ruí）」常出现在诗词中，它的本义是什么？',
    realAnswer: '草木茂盛枝叶下垂的样子，也指华美繁盛。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '「龃龉（jǔ yǔ）」最早源自人体哪个部位的毛病？',
    realAnswer: '上下牙齿咬合不齐，后比喻意见不合发生抵触。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '「饕餮」大家常听，那「饕（tāo）」单独作为字讲原意是什么？',
    realAnswer: '贪财贪食、极度贪婪。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '古人说的「盥（guàn）洗」里，「盥」最初特指什么动作？',
    realAnswer: '在盆上方浇水洗手。',
    questionType: 'rare-word'
  },
  {
    promptTitle: '生僻古词释义',
    question: '「羁縻（jī mí）」在古代政治词汇里代表什么意思？',
    realAnswer: '像牛笼头和缰绳一样牵制、笼络。',
    questionType: 'rare-word'
  },

  // trivia (12道)
  {
    promptTitle: '离谱冷知识',
    question: '章鱼一共有几颗心脏，它的血液是什么颜色的？',
    realAnswer: '有三颗心脏，血液因为含铜呈蓝色。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '在英国古代法律中，曾明文规定哪一种行为甚至可能涉及叛国罪？',
    realAnswer: '把印有英国君主头像的邮票倒着贴。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '草莓表面密密麻麻的小颗粒，在植物学上其实是什么？',
    realAnswer: '每一颗都是独立的真果实（瘦果），红肉只是花托。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '刚出生的袋熊（Wombat）拉出的粪便最显著的特点是什么？',
    realAnswer: '是极其规整的小正方体方块形状。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '在瑞士，曾有一条保护动物福利的规定禁止单养哪一种宠物？',
    realAnswer: '禁止只养一只豚鼠（荷兰猪），因为它们容易孤单抑郁。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '为什么火烈鸟刚出生时羽毛是灰白色的，长大后却变成粉红色？',
    realAnswer: '因为吃的虾蟹和藻类富含虾青素等类胡萝卜素。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '世界上第一个被写进代码并造成故障的“Computer Bug”最初是什么？',
    realAnswer: '一只钻进继电器卡死电脑的真实飞蛾。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '普通长颈鹿的舌头通常是什么颜色，大约有多长？',
    realAnswer: '紫黑色防晒，长度可达四十五厘米左右。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '天然蜂蜜如果在密封罐里保存数千年，为什么几乎不会变质？',
    realAnswer: '含水量极低、高糖高渗透压且偏酸性抑制细菌。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '香蕉树在植物分类上其实不属于木本植物，它和哪种日常植物更接近？',
    realAnswer: '它其实是巨大的草本植物，茎由叶鞘包裹而成。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '“高跟鞋”在十六世纪欧洲最初发明时主要是给什么人穿的？',
    realAnswer: '给骑马的男性骑士用来稳稳卡住马镫的。',
    questionType: 'trivia'
  },
  {
    promptTitle: '离谱冷知识',
    question: '海獭在海面上仰泳睡觉时，为了防止被海浪冲散彼此通常会怎么做？',
    realAnswer: '两只海獭会紧紧牵着手睡觉，有时还会用海带绑住自己。',
    questionType: 'trivia'
  }
];

export function seedBluffQuestions(database: AppDatabase): number {
  const stmt = database.db.prepare(`
    INSERT OR IGNORE INTO bluff_questions (
      prompt_title,
      question,
      real_answer,
      question_type,
      source,
      used_count,
      created_at
    ) VALUES (?, ?, ?, ?, 'builtin', 0, ?)
  `);

  const now = Date.now();
  let inserted = 0;
  for (const item of BUILTIN_BLUFF_QUESTIONS) {
    const res = stmt.run(
      item.promptTitle,
      item.question,
      item.realAnswer,
      item.questionType,
      now
    );
    inserted += Number(res.changes ?? 0);
  }
  return inserted;
}
