import type { TruthOrDareChoice, TruthOrDareIntensity, TruthOrDareRelation } from '@xigames/games';
import type { AppDatabase } from './database.js';

export interface SeedTruthOrDarePrompt {
  choice: TruthOrDareChoice;
  relation: TruthOrDareRelation;
  intensity: TruthOrDareIntensity;
  content: string;
}

export const BUILTIN_TRUTH_OR_DARE_PROMPTS: SeedTruthOrDarePrompt[] = [
  // friends - truth (6)
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    content: '最近一次让你忍不住笑出声的事情是什么'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    content: '如果突然多出一周带薪假期，你最想一个人还是和谁去哪里'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    content: '手机里使用时长最长、但最不好意思被人看见的 App 是哪个'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    content: '你觉得自己身上最反差萌或者最容易被误解的特点是什么'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'spicy',
    content: '在场所有人中，第一眼见面时你对谁的印象和现在反差最大'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'spicy',
    content: '说出你买过最后悔但一直没舍得扔的一件东西'
  },

  // friends - dare (6)
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '用播音腔深情朗读桌上一件物品的使用说明或包装文字'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '站起来摆一个你自拍时最常用的招牌姿势定格 5 秒'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '给右手边的朋友起一个专属夸夸外号，并在接下来两轮这样称呼他'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '打开音乐软件随机播放你收藏歌单里的第一首歌并跟着哼两句'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'spicy',
    content: '把微信或常用聊天列表置顶的最后一条消息大声念出来（涉隐私可念上一条）'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'spicy',
    content: '挑一位在场玩家面对面夸他三个具体优点，全程不许笑场'
  },

  // besties - truth (6)
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'mild',
    content: '说一件你做过最中二、现在想起来脚趾抠地但很好笑的事'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'mild',
    content: '如果必须在在场朋友里选一个合租一年，你会选谁以及原因'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'mild',
    content: '你曾经为了偷懒或者逃避某件事编过最离谱的理由是什么'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'spicy',
    content: '如果大家建了一个没有你的小群，你猜他们平时最常吐槽你什么'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'spicy',
    content: '坦白一件在场某位死党至今不知道、但你知道的小秘密或糗事'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'spicy',
    content: '在场谁最容易被一眼看穿心思，谁又最像深藏不露的老狐狸'
  },

  // besties - dare (6)
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'mild',
    content: '模仿在场任意一位朋友的经典口头禅或习惯动作，让大家猜是谁'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'mild',
    content: '用 10 秒时间现场即兴推销一把你手边的杯子或手机，必须说得像神仙好物'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'mild',
    content: '在微信群里发一条「我宣布我是今天最乖的崽」并坚持 3 分钟不撤回'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'spicy',
    content: '让左手边的死党选一个表情包，你必须现场神还原它的表情并拍照留念'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'spicy',
    content: '打电话或发语音给一位没来的共同好友，只说「我想你了」然后听对方反应'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'spicy',
    content: '用霸道总裁语气对坐在对面的人说一句「今天全场的消费，算你头上」'
  },

  // couple - truth (6)
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'mild',
    content: '回忆第一次对身边的人心动或者觉得「就是他/她了」的瞬间'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'mild',
    content: '你最喜欢对方平时无意间流露出的哪一个小习惯或小动作'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'mild',
    content: '如果给接下来的双人周末设计一个完美行程，你最想安排哪一环'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'spicy',
    content: '有没有哪一次对方其实只是随便一说，但你偷偷记在心里很久的事'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'spicy',
    content: '说出对方一个让你又好气又好笑、但其实觉得很可爱的小毛病'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'spicy',
    content: '如果马上能实现一个只属于你们俩的小约定，你现在最想许什么愿'
  },

  // couple - dare (6)
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'mild',
    content: '与对面的伙伴十指紧扣对视 10 秒，先笑场的人算输'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'mild',
    content: '把对方手机里的某个备注当场改成一个你现编的甜宠昵称'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'mild',
    content: '靠近对方耳朵小声说一句平时不好意思直说的夸奖'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'spicy',
    content: '闭上眼睛靠嗅觉或手感摸手猜出眼前站着的是不是那位特别的人'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'spicy',
    content: '现场完成一个 15 秒的公主抱、背背或者双向拥抱打卡'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'spicy',
    content: '在接下来的两轮游戏里，称呼对方必须加上「亲爱的」或「宝贝」前缀'
  },

  // couple - flirt truth (6)
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    content: '老实说，你第一次对眼前这个人产生「想靠近一点」念头是在什么场景下'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    content: '对方身上哪一个细节（声音、眼神、气味或小动作）最容易让你瞬间心软'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    content: '有没有哪一刻你表面装得很淡定，心里其实已经开始吃醋或者心动到不行'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    content: '如果今晚可以给对方定一个专属称呼，你会选哪一个，现场先叫一声'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    content: '在你眼里，我们俩谁更擅长口是心非、明明很在意却嘴硬'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    content: '用三个词形容你此刻看着（或听着）对方时的真实感觉，不许用太敷衍的词'
  },

  // couple - flirt dare (6)
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '压低嗓音，用气音对对方说一句平时不好意思直白出口的心动评价'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '连续直视对方（或盯着镜头）15 秒，期间用三个完全不同的角度夸 TA 的魅力'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '用最认真的语气模仿一次电影里的暧昧表白台词，结尾必须带上对方名字'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '轻轻牵住对方手腕或指尖停留 15 秒，同时说出你现在最想和 TA 一起做的事'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '给对方发一条 10 字以内的撩人语音或文字消息，对方必须立刻打分'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '接下来一轮里，每次开口前都要先温柔叫一声对方的专属昵称'
  },

  // couple - intimate truth (6)
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    content: '在亲密互动里，你更偏爱被对方强势主导，还是喜欢自己慢慢掌控节奏'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    content: '坦白一个你最敏感、最容易让你瞬间失去抵抗力的小动作或声音'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    content: '如果今晚气氛刚好，你更期待对方主动靠近的哪一个瞬间'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    content: '说一个你藏在心里、一直想和对方尝试但还没开口提过的浪漫或亲密情境'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    content: '亲密接触时，你更喜欢完全关灯的神秘感，还是留一盏暖黄小夜灯看清彼此'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    content: '你最喜欢对方在亲近时对你说哪类话：直球夸奖、低声哄你还是带点挑逗的反问'
  },

  // couple - intimate dare (6)
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '闭上眼睛 15 秒，把节奏交给对方，由对方在安全边界内轻触你的手背、脸颊或耳畔'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '凑近对方耳侧用极轻的气音说出你此刻最想对 TA 做的一件事，不能敷衍带过'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '贴近麦克风或靠近对方，用慢速低沉的嗓音从 10 倒数到 1，并在最后说一句专属撩人话'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '让对方指定今晚接下来 5 分钟里你必须遵守的一条暧昧小规矩'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '额头轻抵对方停留 10 秒，只听彼此呼吸，倒计时结束时轻吻对方手背或脸颊'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '用 30 秒语音或当面低声描述一次你想象中属于你们俩最心动的深夜约会画面'
  },

  // drinking - truth (6)
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'mild',
    content: '你微醺或者彻底放松以后最常出现的状态是话痨、犯困还是笑个不停'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'mild',
    content: '分享一次你印象最深的夜宵摊或聚会名场面'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'mild',
    content: '如果今晚全场只能带走一个人的秘密，你最想听谁坦白'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'spicy',
    content: '在场谁最适合当酒局军师，谁又最容易成为今晚第一个上头的人'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'spicy',
    content: '坦白你做过最冲动、但当时觉得「管他呢爽了再说」的一件事'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'spicy',
    content: '说说你在感情或交友里最看重也最不能妥协的一条底线'
  },

  // drinking - dare (6)
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'mild',
    content: '举起手里的饮品发表一段不超过 15 秒的「奥斯卡获奖感言式」祝酒词'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'mild',
    content: '跟左边和右边的朋友各碰一次杯，并分别给他们送上一句今晚的好运祝福'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'mild',
    content: '接下来三分钟内说话必须带「本座」或「朕」自称，破功补喝一口'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'spicy',
    content: '选在场任意一位玩家划拳或石头剪刀布三局两胜，输的人喝掉杯中半杯饮料'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'spicy',
    content: '现场点名一位玩家陪你一起完成一段 8 秒的魔性双人热舞或摇摆'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'spicy',
    content: '由大家现场投票决定一个搞怪小词，接下来两轮你每句话末尾都要加上它'
  }
];

export function seedTruthOrDarePrompts(database: AppDatabase): number {
  const stmt = database.db.prepare(`
    INSERT OR IGNORE INTO truth_or_dare_prompts (
      choice,
      relation,
      intensity,
      content,
      source,
      used_count,
      created_at
    ) VALUES (?, ?, ?, ?, 'builtin', 0, ?)
  `);

  const now = Date.now();
  let inserted = 0;
  for (const item of BUILTIN_TRUTH_OR_DARE_PROMPTS) {
    const res = stmt.run(item.choice, item.relation, item.intensity, item.content, now);
    inserted += Number(res.changes ?? 0);
  }
  return inserted;
}
