import type { TabooCardKind, TabooSceneKey } from '@xigames/games';
import type { AppDatabase } from './database.js';

export interface BuiltinTabooCardSeed {
  content: string;
  kind: TabooCardKind;
  scene: TabooSceneKey;
  hint: string;
}

export const BUILTIN_TABOO_CARDS: readonly BuiltinTabooCardSeed[] = [
  // dinner (饭局聚餐)
  {
    content: '说“好吃”或“不错”',
    kind: 'word',
    scene: 'dinner',
    hint: '夸一道菜然后问对方味道如何'
  },
  { content: '说“我”字', kind: 'word', scene: 'dinner', hint: '让对方自我介绍或表态选菜' },
  { content: '说“等一下”', kind: 'word', scene: 'dinner', hint: '假装要抢最后一块肉或收走盘子' },
  { content: '说“饱了”', kind: 'word', scene: 'dinner', hint: '聊饭量或者问要不要再加菜' },
  { content: '说“老板”或“服务员”', kind: 'word', scene: 'dinner', hint: '假装需要加纸巾或加茶水' },
  { content: '说“辣椒”或“太辣”', kind: 'word', scene: 'dinner', hint: '聊口味偏好或推荐重口菜' },
  { content: '说“多少钱”', kind: 'word', scene: 'dinner', hint: '聊某样东西很贵但故意不说价格' },
  { content: '说“随便”', kind: 'word', scene: 'dinner', hint: '让对方帮忙决定下一轮点什么' },
  { content: '说“真的假的”', kind: 'word', scene: 'dinner', hint: '一本正经讲个离谱美食传闻' },
  { content: '用筷子或勺子指人', kind: 'action', scene: 'dinner', hint: '聊座次或让对方选某个人' },
  { content: '低头夹菜', kind: 'action', scene: 'dinner', hint: '夸某道菜再不吃就没了' },
  {
    content: '拿纸巾擦嘴或擦手',
    kind: 'action',
    scene: 'dinner',
    hint: '递纸巾给对方或聊油腻话题'
  },
  {
    content: '托腮或撑下巴',
    kind: 'action',
    scene: 'dinner',
    hint: '聊发呆或让对方认真听你讲故事'
  },
  { content: '笑出声并拍手', kind: 'action', scene: 'dinner', hint: '讲冷笑话或突然起哄鼓掌' },
  { content: '伸懒腰或打哈欠', kind: 'action', scene: 'dinner', hint: '聊吃饱犯困或昨晚几点睡' },
  { content: '双手合十或抱拳', kind: 'action', scene: 'dinner', hint: '装作感谢对方或求对方帮忙' },
  { content: '转头看旁边的人', kind: 'action', scene: 'dinner', hint: '突然指着邻座说“你看他”' },
  { content: '摸肚子', kind: 'action', scene: 'dinner', hint: '聊减肥、腹肌或吃太撑' },

  // drinking (酒局微醺)
  { content: '说“喝”或“干杯”', kind: 'word', scene: 'drinking', hint: '主动举杯找借口祝酒' },
  { content: '说“醉了”或“上头”', kind: 'word', scene: 'drinking', hint: '夸对方酒量好或问晕不晕' },
  { content: '说“不是吧”', kind: 'word', scene: 'drinking', hint: '编一个反转很大的酒桌八卦' },
  { content: '说“少喝点”', kind: 'word', scene: 'drinking', hint: '故意给自己满上一大杯' },
  { content: '说“敬你”', kind: 'word', scene: 'drinking', hint: '先夸对方一句然后端起杯子' },
  { content: '说“我不能喝”', kind: 'word', scene: 'drinking', hint: '提议接下来每人一口闷' },
  { content: '说“再来一瓶”', kind: 'word', scene: 'drinking', hint: '聊桌上的酒水快见底了' },
  { content: '说“清醒”', kind: 'word', scene: 'drinking', hint: '出个简单算术题考对方' },
  { content: '喝水或端起杯子', kind: 'action', scene: 'drinking', hint: '全员起哄碰杯或聊口渴' },
  { content: '单手托脸或扶额', kind: 'action', scene: 'drinking', hint: '问对方是不是开始晕了' },
  { content: '竖起大拇指', kind: 'action', scene: 'drinking', hint: '让对方评价某个人的酒量' },
  { content: '捂嘴笑', kind: 'action', scene: 'drinking', hint: '讲一个有点社死的黑历史' },
  { content: '翘二郎腿', kind: 'action', scene: 'drinking', hint: '聊坐姿放松或模仿大佬姿势' },
  { content: '拍桌子或拍大腿', kind: 'action', scene: 'drinking', hint: '起哄拍节奏或讲激动的事' },
  {
    content: '伸手指着自己鼻子',
    kind: 'action',
    scene: 'drinking',
    hint: '故意说“刚才是不是你说的”'
  },
  {
    content: '把杯子放回桌面',
    kind: 'action',
    scene: 'drinking',
    hint: '先诱使对方拿杯子再聊别的话题'
  },

  // banter (熟人互损)
  { content: '说“神经病”或“有病”', kind: 'word', scene: 'banter', hint: '故意说一句离谱的挑衅话' },
  { content: '说“真的吗”', kind: 'word', scene: 'banter', hint: '编一个关于共同好友的假瓜' },
  { content: '说“哈哈”', kind: 'word', scene: 'banter', hint: '疯狂玩梗或自嘲一个糗事' },
  { content: '说“滚”或“闭嘴”', kind: 'word', scene: 'banter', hint: '故意阴阳怪气地捧杀对方' },
  { content: '说“你才…”', kind: 'word', scene: 'banter', hint: '甩锅给对方，说某件事都是他干的' },
  { content: '说“离谱”', kind: 'word', scene: 'banter', hint: '讲一个奇葩相亲或前任故事' },
  { content: '说“不会吧”', kind: 'word', scene: 'banter', hint: '怀疑对方某项技能其实很菜' },
  { content: '说“服了”', kind: 'word', scene: 'banter', hint: '连续强词夺理反驳对方' },
  { content: '说“切”或“哼”', kind: 'word', scene: 'banter', hint: '炫耀一个很小的成就' },
  { content: '翻白眼', kind: 'action', scene: 'banter', hint: '故意讲一个自恋到极点的话' },
  { content: '摸头发或挠头', kind: 'action', scene: 'banter', hint: '暗示对方发型乱了或问难题' },
  { content: '双手抱胸', kind: 'action', scene: 'banter', hint: '聊冷不冷或摆出对峙架势' },
  { content: '指着别人笑', kind: 'action', scene: 'banter', hint: '聊某个人的社死外号' },
  { content: '叹气或摇头', kind: 'action', scene: 'banter', hint: '聊消费降级或发际线' },
  { content: '推眼镜或摸鼻梁', kind: 'action', scene: 'banter', hint: '装作看不清远处或聊颜值' },
  { content: '耸肩摊手', kind: 'action', scene: 'banter', hint: '追问对方一个无解的选择题' },

  // workplace (职场团建)
  { content: '说“加班”', kind: 'word', scene: 'workplace', hint: '聊周末安排或周五下班点' },
  { content: '说“领导”或“老板”', kind: 'word', scene: 'workplace', hint: '聊谁最擅长向上管理' },
  { content: '说“其实”', kind: 'word', scene: 'workplace', hint: '故意误解对方工作内容让他解释' },
  { content: '说“太难了”', kind: 'word', scene: 'workplace', hint: '聊年底 KPI 或需求变更' },
  {
    content: '说“收到”或“好的”',
    kind: 'word',
    scene: 'workplace',
    hint: '发号施令或假装在群里派活'
  },
  { content: '说“下班”', kind: 'word', scene: 'workplace', hint: '聊每天最快乐的时刻' },
  { content: '说“卷”或“内卷”', kind: 'word', scene: 'workplace', hint: '夸某位同事昨晚走得最晚' },
  { content: '说“摸鱼”', kind: 'word', scene: 'workplace', hint: '问大家平时上班怎么放松' },
  {
    content: '低头看手机屏幕',
    kind: 'action',
    scene: 'workplace',
    hint: '说一句“刚刚大群发消息了”'
  },
  { content: '叹气或深呼吸', kind: 'action', scene: 'workplace', hint: '聊周一早会、周报或房租' },
  {
    content: '看手表或看时间',
    kind: 'action',
    scene: 'workplace',
    hint: '假装问“现在几点了快散场了吗”'
  },
  { content: '扶脖子或捏肩膀', kind: 'action', scene: 'workplace', hint: '聊久坐颈椎病或工位椅子' },
  { content: '点头附和', kind: 'action', scene: 'workplace', hint: '讲一个全员都认同的职场槽点' },
  {
    content: '交叉十指放在桌上',
    kind: 'action',
    scene: 'workplace',
    hint: '模仿面试官或做严肃汇报'
  },
  { content: '摸耳朵', kind: 'action', scene: 'workplace', hint: '故意小声说话让对方凑近听' },
  { content: '靠在椅背上仰头', kind: 'action', scene: 'workplace', hint: '聊终于放假后的状态' },

  // icebreaker (温和破冰)
  { content: '说“不知道”', kind: 'word', scene: 'icebreaker', hint: '问一个冷知识或小众明星' },
  { content: '说“为什么”', kind: 'word', scene: 'icebreaker', hint: '抛出一个没头没尾的奇怪结论' },
  {
    content: '说“好像”或“可能”',
    kind: 'word',
    scene: 'icebreaker',
    hint: '让对方猜测某个人的星座或年龄'
  },
  { content: '说“喜欢”', kind: 'word', scene: 'icebreaker', hint: '聊最爱的电影、宠物或旅行地' },
  {
    content: '说“对对对”',
    kind: 'word',
    scene: 'icebreaker',
    hint: '连续说出大家都经历过的童年回忆'
  },
  { content: '说“确实”', kind: 'word', scene: 'icebreaker', hint: '发表一个放之四海而皆准的观点' },
  {
    content: '说“我觉得”',
    kind: 'word',
    scene: 'icebreaker',
    hint: '抛出一个二选一辩论题让他站队'
  },
  {
    content: '说“天哪”或“哇”',
    kind: 'word',
    scene: 'icebreaker',
    hint: '分享一个意想不到的冷门巧合'
  },
  {
    content: '点头超过三次',
    kind: 'action',
    scene: 'icebreaker',
    hint: '连续输出一串大家都赞同的话'
  },
  {
    content: '比手势（比耶/比心/OK）',
    kind: 'action',
    scene: 'icebreaker',
    hint: '假装要拍照或让对方比个数字'
  },
  {
    content: '双手放到桌下或插兜',
    kind: 'action',
    scene: 'icebreaker',
    hint: '聊今天穿的衣服有没有口袋'
  },
  { content: '揉眼睛或眨眼', kind: 'action', scene: 'icebreaker', hint: '聊隐形眼镜或灯光太亮' },
  { content: '笑出声露牙齿', kind: 'action', scene: 'icebreaker', hint: '讲一个轻松搞笑的小段子' },
  {
    content: '挥手打招呼',
    kind: 'action',
    scene: 'icebreaker',
    hint: '假装刚看到对面有人在看这边'
  },
  {
    content: '身体前倾凑近',
    kind: 'action',
    scene: 'icebreaker',
    hint: '压低声音说“我跟你说个秘密”'
  },
  { content: '搓手', kind: 'action', scene: 'icebreaker', hint: '聊空调温度太低或准备抽大奖' },

  // adult (深夜熟人 / 夫妻酒局)
  { content: '说“老公”或“老婆”', kind: 'word', scene: 'adult', hint: '追问对方家里财政大权归谁管' },
  { content: '说“前任”', kind: 'word', scene: 'adult', hint: '起哄聊各自谈过最离谱的一段感情' },
  { content: '说“私房钱”', kind: 'word', scene: 'adult', hint: '聊买贵东西怎么瞒着另一半报低价' },
  { content: '说“查岗”', kind: 'word', scene: 'adult', hint: '故意问对方今晚几点必须回家报备' },
  { content: '说“不回家”', kind: 'word', scene: 'adult', hint: '起哄今晚通宵喝完再去下半场' },
  {
    content: '说“开车”或“污”',
    kind: 'word',
    scene: 'adult',
    hint: '一本正经抛一个带点擦边的双关梗'
  },
  {
    content: '说“结婚”或“离婚”',
    kind: 'word',
    scene: 'adult',
    hint: '聊婚前婚后反差或催婚催生八卦'
  },
  { content: '说“断片”', kind: 'word', scene: 'adult', hint: '盘点大家喝醉后最社死的黑历史' },
  {
    content: '说“买单”或“请客”',
    kind: 'word',
    scene: 'adult',
    hint: '假装叫服务员结账看对方怎么接话'
  },
  {
    content: '说“吹瓶”或“满上”',
    kind: 'word',
    scene: 'adult',
    hint: '故意给对方杯子只倒个底激将他'
  },
  {
    content: '低头回伴侣消息',
    kind: 'action',
    scene: 'adult',
    hint: '起哄“你家那位是不是来查岗了”'
  },
  {
    content: '脸红或用手扇风',
    kind: 'action',
    scene: 'adult',
    hint: '突然聊对方的私密糗事或荤段子'
  },
  { content: '碰杯后一口闷', kind: 'action', scene: 'adult', hint: '挑衅说对方酒量退步不敢干杯' },
  {
    content: '捂脸不敢看人',
    kind: 'action',
    scene: 'adult',
    hint: '当众复述对方喝醉后的肉麻名场面'
  },
  {
    content: '主动给邻座倒酒',
    kind: 'action',
    scene: 'adult',
    hint: '故意把空酒杯往对方手边推一推'
  },
  { content: '伸手拍别人肩膀', kind: 'action', scene: 'adult', hint: '讲完扎心吐槽等对方过来打你' },
  {
    content: '把手机屏幕反扣',
    kind: 'action',
    scene: 'adult',
    hint: '假装凑过去偷看对方微信聊天列表'
  },
  {
    content: '笑到趴在桌上',
    kind: 'action',
    scene: 'adult',
    hint: '猛抛一个只有熟人听得懂的社死旧瓜'
  }
];

export function seedTabooCards(database: AppDatabase): number {
  const db = database.db;
  const find = db.prepare('SELECT source, kind, scene, hint FROM taboo_cards WHERE content = ?');
  const promote = db.prepare(
    `UPDATE taboo_cards SET source = 'builtin', kind = ?, scene = ?, hint = ? WHERE content = ?`
  );
  const insert = db.prepare(
    `INSERT INTO taboo_cards (
      content,
      kind,
      scene,
      hint,
      source,
      used_count,
      created_at
    ) VALUES (?, ?, ?, ?, 'builtin', 0, ?)`
  );

  const now = Date.now();
  let inserted = 0;

  db.exec('BEGIN');
  try {
    for (const item of BUILTIN_TABOO_CARDS) {
      const row = find.get(item.content);
      if (!row) {
        insert.run(item.content, item.kind, item.scene, item.hint, now);
        inserted += 1;
      } else if (
        row.source !== 'builtin' ||
        row.kind !== item.kind ||
        row.scene !== item.scene ||
        row.hint !== item.hint
      ) {
        promote.run(item.kind, item.scene, item.hint, item.content);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return inserted;
}
