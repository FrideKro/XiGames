import type { TruthOrDareChoice, TruthOrDareIntensity, TruthOrDareRelation } from '@xigames/games';
import type { AppDatabase } from './database.js';

export interface SeedTruthOrDarePrompt {
  choice: TruthOrDareChoice;
  relation: TruthOrDareRelation;
  intensity: TruthOrDareIntensity;
  content: string;
  /** 核对过全题（含附加条件）均可以仅靠连麦完成，未标记的题只在线下或不限场景使用 */
  online?: true;
}

function voiceDares(
  relation: TruthOrDareRelation,
  intensity: TruthOrDareIntensity,
  ...contents: string[]
): SeedTruthOrDarePrompt[] {
  return contents.map((content) => ({
    choice: 'dare',
    relation,
    intensity,
    content,
    online: true
  }));
}

export const BUILTIN_TRUTH_OR_DARE_PROMPTS: SeedTruthOrDarePrompt[] = [
  // ==================== friends（饭局熟人）====================
  // friends - mild - truth (4)
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    content: '在场所有人里，第一眼见面时你对谁的印象和现在反差最大，直接点名说原因'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    online: true,
    content: '最近一年你瞒着家里人或伴侣，偷偷花掉最肉疼的一笔钱买了什么'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    online: true,
    content: '你手机里最不想被同事或另一半顺手点开看的是哪个 App 或收藏夹'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'mild',
    online: true,
    content: '参加饭局或酒局时，你用过最离谱的「提前溜走」借口是什么'
  },
  // friends - mild - dare (4)
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '举杯向全场最让你佩服的一位敬酒，并当众说出对方一个真优点和一个小缺点'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '打开手机外卖或网购记录，大声念出最近买过最离谱的一单，拒念自罚半杯'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '给右手边的人倒满酒或饮料，并用极其诚恳的语气夸他三句不许笑场'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'mild',
    content: '在聚会群里发一个小额拼手气红包，金额由左手边的人说了算（上限 10 元）'
  },

  // friends - flirt - truth (4)
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'flirt',
    online: true,
    content: '老实交代，你谈过最短或最莫名其妙的一段感情持续了多久、怎么分的手'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'flirt',
    content: '如果时光倒流回单身时期，在场或共同朋友圈里有没有人曾让你偷偷心动过'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'flirt',
    online: true,
    content: '你平时看异性第一眼最先注意哪里（脸、身材、声音还是穿搭），不许打太极'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'flirt',
    online: true,
    content: '你这辈子收过或发过最肉麻、现在想起来脚趾抠地的一句表白或情话是什么'
  },
  // friends - flirt - dare (4)
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'flirt',
    content: '挑在场一位玩家深情对视 10 秒并说一句土味情话，谁先笑场谁喝半杯'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'flirt',
    content: '用最低沉撩人的气音对着对面的人念一句「今晚别回去了，留下来陪我」，破功自罚一口'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'flirt',
    content: '给微信列表里的另一半（或最近一位异性好友）发一条「刚突然很想你」，现场等 1 分钟看回复'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'flirt',
    content: '和右手边的朋友喝一杯交杯酒，喝完必须互相夸一句「你今天真好看」'
  },

  // friends - spicy - truth (4)
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'spicy',
    online: true,
    content: '婚后或恋爱中，你有没有偷偷联系过前任，或者深夜翻看过前任的朋友圈/抖音'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'spicy',
    content: '坦白你藏私房钱或偷偷给自己留后路最高明的一次操作，没藏过则说伴侣最让你崩溃的习惯'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'spicy',
    content: '在场所有人中，你觉得谁表面最正经、私下其实最闷骚或最会玩，直接点名'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'spicy',
    online: true,
    content: '说一件你做过最出格、至今连家里人或大部分朋友都蒙在鼓里的成年人秘密'
  },
  // friends - spicy - dare (4)
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'spicy',
    content: '解锁手机把微信最近一条发出去的语音公放出来，不方便放就直接自罚满满一杯'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'spicy',
    content: '让左手边的玩家翻看你手机浏览器或短视频的最近 3 条搜索记录，拒绝则自罚一杯'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'spicy',
    content: '用霸道总裁语气把对面的人拉近一点，说一句全场共同现编的虎狼台词'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'spicy',
    content: '现场自爆一个自己的真实黑历史，如果全场超过一半人投票觉得不够炸，加罚半杯'
  },

  // friends - intimate - truth (4)
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'intimate',
    online: true,
    content: '成年人直白聊：你觉得一段长久关系里，两性生活的契合度占多少比例，有没有踩过雷'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'intimate',
    content: '说一个你经历过最刺激或最差点被人撞破的亲密瞬间（地点或场景即可，不说自罚一杯）'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'intimate',
    online: true,
    content: '在亲密关系里，你最看重伴侣的哪一点：技巧、主动程度、体力还是氛围感'
  },
  {
    choice: 'truth',
    relation: 'friends',
    intensity: 'intimate',
    online: true,
    content: '坦白一次你在床上或亲密时刻最尴尬、最想立刻找地缝钻进去的翻车经历'
  },
  // friends - intimate - dare (4)
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'intimate',
    content: '用 10 秒模仿一段让你脸红的电影亲密喘息或暧昧台词，不敢演就满杯干掉'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'intimate',
    content: '对着右手边的人耳边小声说一个你自己的真实癖好或幻想，对方听完必须给辣度打分'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'intimate',
    content: '给伴侣（或指定好友）发一条「今晚回家穿你最喜欢的那套」，3 分钟内不许解释或撤回'
  },
  {
    choice: 'dare',
    relation: 'friends',
    intensity: 'intimate',
    content: '现场坦白你手机里是否收藏过成人向内容或情趣好物，如实回答并自选一人陪喝半杯'
  },

  // ==================== besties（老友死党）====================
  // besties - mild - truth (4)
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'mild',
    online: true,
    content: '如果大家背着你建了一个吐槽小群，你觉得他们平时聊你最多的是哪件黑历史'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'mild',
    online: true,
    content: '坦白一次你为了逃避陪伴侣或躲避聚会，编过最荒唐但居然蒙混过关的理由'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'mild',
    content: '在场老友里，谁喝多以后最难伺候、谁又最适合当出事时的「毁尸灭迹」搭档'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'mild',
    online: true,
    content: '说说你另一半（或最近一任对象）最让你无语、但又拿 TA 没办法的一个奇葩习惯'
  },
  // besties - mild - dare (4)
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'mild',
    content: '现场模仿在场某位死党被另一半查岗或喝上头时的经典表情与口头禅，让大家猜是谁'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'mild',
    content: '在老友群里发一句「我宣布以后每次聚会我都抢着买单」，坚持 5 分钟不许撤回'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'mild',
    content: '挑在场一位死党当面揭他一件陈年糗事，揭完两人碰杯一饮而尽'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'mild',
    content: '给一位今天放鸽子没来的共同好友发语音，只说「刚才大家都在聊你前任」，看对方几秒回'
  },

  // besties - flirt - truth (4)
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'flirt',
    content: '说实话，你的现任或伴侣身上，有没有哪一点其实不如你的某一位前任'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'flirt',
    online: true,
    content: '你曾经对哪位完全不该动心的人（比如前任的朋友、上司、相亲奇葩）产生过一瞬间冲动'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'flirt',
    online: true,
    content: '你在暧昧期或热恋期做过最恋爱脑、现在说出来会被全场群嘲的一件事是什么'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'flirt',
    online: true,
    content: '婚后或恋爱久了，如果突然遇到一个颜值身材全在审美点上的异性搭讪，你会怎么收场'
  },
  // besties - flirt - dare (4)
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'flirt',
    content: '当场用撒娇粘人的语气给另一半（或一位没在场的异性好友）发一条 5 秒肉麻语音'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'flirt',
    content: '让死党帮你编辑一条不超 15 字的暧昧文案，发给你的伴侣或指定联系人，不敢发喝满杯'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'flirt',
    content: '坐在右手边死党身旁，贴耳用气音夸他 3 个外貌或身材优点，全程不许笑场'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'flirt',
    content: '用极其深情的眼神盯着对面的人唱两句情歌，唱完一起干掉半杯'
  },

  // besties - spicy - truth (4)
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'spicy',
    content: '坦白一件你瞒着另一半至今没敢说出口的真相（私房钱、消费、行踪或前任相关均可）'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'spicy',
    online: true,
    content: '吵架冷战时，你脑子里有没有闪过「干脆分了/离了算了」的念头，当时到底因为什么'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'spicy',
    content: '在场所有人里，你觉得谁在感情里最双标、谁又是真正的隐藏老司机，必须各点一名'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'spicy',
    online: true,
    content: '你翻看过伴侣手机吗？如果翻过，看到过最让你心跳加速或火冒三丈的是什么'
  },
  // besties - spicy - dare (4)
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'spicy',
    content: '把手机相册里「最近删除」或「隐藏相册」之外最新一张自拍/合照晒给全场看，拒看罚两杯'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'spicy',
    content: '现场回答由左手边和右手边死党联合商量的一道绝密真心话，拒答直接满杯吹掉'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'spicy',
    content: '当众展示你和伴侣（或置顶好友）最近 3 条聊天记录的文字内容，不方便则自罚一杯'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'spicy',
    content: '挑一位死党完成 5 秒深情壁咚或捧脸对视，旁边的人负责拍照留黑历史'
  },

  // besties - intimate - truth (4)
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'intimate',
    online: true,
    content: '老友深夜卧谈：你人生中最难忘、体验打满分的一次亲密夜晚有什么特别之处'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'intimate',
    online: true,
    content: '直白回答：你最受不了伴侣在床上做什么行为或说什么瞬间下头的话'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'intimate',
    online: true,
    content: '你买过或偷偷种草过最羞耻的情趣用品/制服/助兴道具是什么，用过效果如何'
  },
  {
    choice: 'truth',
    relation: 'besties',
    intensity: 'intimate',
    content: '诚实交代：婚后或长期同居后，你们俩现在平均频率是变高了还是进入「搭伙养生模式」'
  },
  // besties - intimate - dare (4)
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'intimate',
    content: '给你的伴侣发一条极其直白的深夜邀约消息（内容由大家过目），拒发直接连罚两杯'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'intimate',
    content: '用 15 秒面不改色地讲一个你知道的最荤段子，如果全场没人笑就自罚一杯'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'intimate',
    content: '当众坦白一个自己从来没和这帮老友提过的真实性幻想或奇怪癖好，不说喝满杯'
  },
  {
    choice: 'dare',
    relation: 'besties',
    intensity: 'intimate',
    content: '让左手边死党指定一个部位（手背/脸颊/耳侧），由你闭眼接受对方 5 秒轻撩不许躲'
  },

  // ==================== couple（夫妻情侣）====================
  // couple - mild - truth (4)
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'mild',
    online: true,
    content: '老实招供：在一起这么久，你背着对方偷偷藏私房钱或虚报购物价格最高的一次是多少'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'mild',
    online: true,
    content: '回忆一个对方可能早就忘了、但当时让你觉得「这人真欠揍又真可爱」的瞬间'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'mild',
    online: true,
    content: '平时吵架你表面嘴硬不低头，其实心里最希望对方用什么方式立刻把你哄好'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'mild',
    online: true,
    content: '对方平时穿哪套衣服、或者做哪个无意识小动作时，最容易让你突然荷尔蒙飙升'
  },
  // couple - mild - dare (4)
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'mild',
    content: '与对方十指紧扣对视 15 秒，同时说出三个对方身上最让你欲罢不能的优点'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'mild',
    content: '当场把对方手机里自己的微信备注改成一个又肉麻又嚣张的昵称，保留一周'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'mild',
    content: '和伴侣喝一杯交杯酒，喝完在对方脸颊或嘴角用力亲一口打卡'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'mild',
    content: '凑近对方耳边小声坦白一件你最近一直想让 TA 替你做的小事'
  },

  // couple - flirt - truth (4)
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    online: true,
    content: '坦白一次你吃对方醋吃到后槽牙都要咬碎，但表面硬撑着装大度的真实经历'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    online: true,
    content: '当初我们俩还没彻底确定关系时，你脑子里第一次对我动「坏念头」是在什么场景下'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    online: true,
    content: '你觉得我们俩谁更闷骚？嘴上正经、私下花样其实最多的到底是谁'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'flirt',
    online: true,
    content: '如果今晚可以给对方定一条必须无条件服从的睡前小规矩，你最想提什么要求'
  },
  // couple - flirt - dare (4)
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '压低嗓音用气音对着对方耳侧说一句平时不好意思直白的撩人骚话，必须让对方脸红'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '轻轻挑起对方下巴直视 15 秒，用最认真的语气说出你今晚回家后最想对 TA 做的事'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content: '给对方发一条 15 字以内的深夜挑逗语音或文字消息，对方现场给心动值打分（满分 10 分）'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'flirt',
    content:
      '在接下来的两轮里，称呼对方必须叫「老公/老婆」或「主人/宝贝」，忘叫一次罚亲一下或喝一口'
  },

  // couple - spicy - truth (4)
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'spicy',
    online: true,
    content: '实话实说：除了家里卧室，你最想和对方在哪个有点刺激的新地方来一次亲密体验'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'spicy',
    online: true,
    content: '你最喜欢对方在亲密前用哪种方式撩拨你：嘴上说骚话、眼神勾人还是直接上手'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'spicy',
    online: true,
    content: '有没有哪一次对方其实完全没意识到，但 TA 的一个动作或声音让你当场就想要了'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'spicy',
    online: true,
    content: '如果今晚玩角色扮演或换装情趣，你最想让对方演什么身份、穿什么风格'
  },
  // couple - spicy - dare (4)
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'spicy',
    content:
      '让对方闭眼 15 秒，你只能用嘴唇轻触 TA 的耳垂、下巴或锁骨上方（线上则改为气音倒数撩拨）'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'spicy',
    content: '用极低的气音花 15 秒向对方描述你今晚最想对 TA 做的三件越界小事，不许含糊带过'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'spicy',
    content:
      '立刻给对方发一条 15 秒让人心跳加速的深夜挑逗语音，对方现场听完给辣度打分，低于 8 分自罚一杯'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'spicy',
    content: '现场让对方在你身上选一个隐蔽或显眼的位置留下一个吻痕/口红印（拒绝则自罚满杯）'
  },

  // couple - intimate - truth (4)
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    online: true,
    content: '直白聊偏好：在床上你更享受强势掌控对方、把节奏拿捏死，还是彻底放空被对方支配'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    online: true,
    content: '坦白你身上最敏感、只要对方一碰或一亲就会瞬间腿软失控的具体部位和力度'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    content: '说一个你藏在心里一直想和对方解锁的新姿势、新玩法或小道具，今晚直接列进清单'
  },
  {
    choice: 'truth',
    relation: 'couple',
    intensity: 'intimate',
    online: true,
    content: '亲密时你最希望对方多说哪类「脏话/骚话」或发出什么声音，现场先举一个例子'
  },
  // couple - intimate - dare (4)
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content:
      '闭眼把主动权交给对方 20 秒，由对方在双方舒适范围内任意轻吻或轻抚你（线上则由对方口述指令）'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '凑近对方耳边或麦克风，用慢速低喘的嗓音从 10 倒数到 1，最后说出今晚最露骨的一句请求'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '让对方亲手给你定一条今晚回家关上门后必须兑现的大尺度「情趣任务」，现场拉钩盖章'
  },
  {
    choice: 'dare',
    relation: 'couple',
    intensity: 'intimate',
    content: '用 30 秒低声细说一次你幻想中你们俩最火辣的深夜画面，细节必须具体到让对方心跳加速'
  },

  // ==================== drinking（微醺酒局）====================
  // drinking - mild - truth (4)
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'mild',
    content: '在场所有人里，你觉得谁最爱吹牛说自己能喝、其实最容易第一个上头倒下'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'mild',
    online: true,
    content: '分享一次你喝高以后最丢人现眼的名场面（发酒疯、哭诉、乱发消息或认错门均可）'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'mild',
    online: true,
    content: '你喝微醺以后最容易暴露什么本性：变话痨、乱转账、发疯表白还是直接秒睡'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'mild',
    content: '如果今晚全场只能逼问一个人交代一件绝密隐私，你最想冲着谁开炮、想问什么'
  },
  // drinking - mild - dare (4)
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'mild',
    content:
      '端起酒杯来一段 15 秒「醉汉式奥斯卡获奖感言」，感谢在场每一位陪你喝酒的酒肉朋友，说完干一口'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'mild',
    content: '和左右邻座各碰一次杯，并分别给他们起一个带点损意的今晚专属外号'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'mild',
    content: '接下来三分钟内说话必须带「本座」或「爷」自称，破功一次自罚喝一口'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'mild',
    content: '挑在场一位你觉得酒量不如你的人划拳或猜拳三局两胜，输的人直接干掉半杯'
  },

  // drinking - flirt - truth (4)
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'flirt',
    online: true,
    content: '老实交代：你有没有借着酒劲干过平时清醒时绝对不敢干的撩人或表白蠢事'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'flirt',
    content: '你喝醉后给谁发过最社死、第二天酒醒恨不得把手机砸了的微信消息，念或复述出来'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'flirt',
    online: true,
    content: '夜场、清吧或酒局上，你遇到过最离谱的一次搭讪或被人搭讪是什么经历'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'flirt',
    online: true,
    content: '实话实说：酒后微醺状态下，你是更容易变得粘人求抱抱，还是更容易和伴侣翻旧账'
  },
  // drinking - flirt - dare (4)
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'flirt',
    content: '挑在场任意一位玩家喝交杯酒，喝完用极度深情的语气对 TA 说一句「今晚别走了」'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'flirt',
    content: '给另一半（或微信里最近聊天的异性）发一条语音：「喝微醺了，现在满脑子都是你」'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'flirt',
    content: '现场和右手边玩家贴近对视 10 秒，期间必须用最撩人的眼神放电，先破功者喝半杯'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'flirt',
    content: '点名一位在场玩家陪你来 8 秒魔性贴身热舞或摇摆，谁扭捏放不开谁多喝半杯'
  },

  // drinking - spicy - truth (4)
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'spicy',
    online: true,
    content: '坦白你人生中最冲动、当时脑子一热觉得「管他呢爽了再说」的一件事，不许拿小事敷衍'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'spicy',
    online: true,
    content: '你这辈子撒过最大、至今没被戳穿的一个弥天大谎是什么（对伴侣、父母或老板均可）'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'spicy',
    content: '如果今天让你和在场某位交换手机 5 分钟随便看，你最怕被翻到哪一项内容'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'spicy',
    content: '直说你对在场某位玩家（或某对夫妻）藏在心里很久的一个真实八卦好奇心'
  },
  // drinking - spicy - dare (4)
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'spicy',
    content:
      '由全场每人往你杯里加一点桌上的饮品调成「酒局特调」，一口闷掉或者老实回答全场一道绝密提问'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'spicy',
    content: '当众给另一半或前任之外的某位联系人打电话，假装喝醉向对方借 500 块急用，听完反应再解释'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'spicy',
    content: '把微信最近一条转账或红包记录的金额与备注当众念出来，不方便念则自罚两杯'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'spicy',
    content: '由全场起哄指定一个虎狼词，接下来两轮你每说一句话结尾都必须带上它，忘一次罚一口'
  },

  // drinking - intimate - truth (4)
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'intimate',
    online: true,
    content: '酒后吐真言：你这辈子发生过最疯狂、最上头的一次酒后亲密经历是什么样的'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'intimate',
    online: true,
    content: '成年人深夜局直球：你人生中一共谈过几个对象、或者最让你念念不忘的身体记忆是哪种类型'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'intimate',
    online: true,
    content: '微醺助兴时，你最想尝试但平时清醒时一直不好意思开口提的床第花样是什么'
  },
  {
    choice: 'truth',
    relation: 'drinking',
    intensity: 'intimate',
    content: '坦白一次你在亲密关系中「假装很享受」或者中途出戏的真实经历，不说直接吹一瓶/干满杯'
  },
  // drinking - intimate - dare (4)
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'intimate',
    content: '现场选一位伴侣或全场指定对象，贴着对方耳侧说一句最露骨的深夜情话，不敢说直接满杯干掉'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'intimate',
    content: '用 10 秒声音表演「微醺撩人」状态，全场举手打分，没过半数满意就自罚满满一杯'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'intimate',
    content: '现场自爆一件你从来没对桌上任何人讲过的两性或私密糗事，大家不满意就加罚一杯'
  },
  {
    choice: 'dare',
    relation: 'drinking',
    intensity: 'intimate',
    content:
      '发一条「今晚酒喝到位了，回家等你收拾我」给伴侣（单身则发「今晚有点上头想谈恋爱了」到朋友圈 3 分钟）'
  },

  // 只靠连麦即可完成，按关系和档位单独配题，换题时不必借用其他组的题目
  ...voiceDares(
    'friends',
    'mild',
    '用颁奖嘉宾的口吻，给这局最会找借口逃单的人念一段获奖词',
    '用两种声线演一遍饭局上「我先走了」和「你上次也是这么说的」'
  ),
  ...voiceDares(
    'friends',
    'flirt',
    '把「散场了，顺路吗」说两遍，一遍真想拼车，一遍明显另有打算',
    '即兴编一句让人分不清是客套还是动心的饭后邀约，让大家猜你的潜台词'
  ),
  ...voiceDares(
    'friends',
    'spicy',
    '一人分饰两角，演一段相亲局上突然认出对方是前任的尴尬对白',
    '假装私房钱被查了出来，用十秒即兴编一段越解释越可疑的辩词'
  ),
  ...voiceDares(
    'friends',
    'intimate',
    '用深夜电台主持人的口吻，念一条关于床上默契的匿名求助，再给一句毒舌回复',
    '给一段虚构的成人约会配音，用两句对白把暧昧气氛从满分演到彻底冷场'
  ),
  ...voiceDares(
    'besties',
    'mild',
    '模仿一位老友临时放鸽子时的招牌语气，让大家猜是谁',
    '给你们最出名的一桩糗事编个夸张的新闻标题，再用主播腔念出来'
  ),
  ...voiceDares(
    'besties',
    'flirt',
    '用死党最爱调侃的语气，模仿你自己在心动对象面前装正经的样子',
    '假装死党终于要去约会了，送一句听起来很损其实很暖的祝福'
  ),
  ...voiceDares(
    'besties',
    'spicy',
    '假设死党半夜又想找前任，先用损友口吻劝退，再用八卦口吻怂恿一次',
    '用婚礼司仪的语气，替这群老友里最会画饼的人念一段离谱的征婚启事'
  ),
  ...voiceDares(
    'besties',
    'intimate',
    '假装老友求教如何开口聊性偏好，用一本正经的语气给两句够直白的示范',
    '用老友间互损的口吻，给一段虚构的床上翻车故事配一句扎心旁白'
  ),
  ...voiceDares(
    'couple',
    'mild',
    '模仿对方吵完架想和好又嘴硬的语气，再用自己的声线接一句台阶',
    '给你们最常拌嘴的一件小事起个剧名，再用预告片的腔调念出来'
  ),
  ...voiceDares(
    'couple',
    'flirt',
    '用刚认识时和现在的口吻各说一次「我想你了」，让对方选更心动的版本',
    '假设你们今晚第一次约会，用一句话暗示你还不想这么早说晚安'
  ),
  ...voiceDares(
    'couple',
    'spicy',
    '用十秒讲清楚对方哪句不经意的情话最让你想入非非，最后模仿一次原声',
    '把「今晚有安排吗」说成三种意思，从普通约饭一路升级到深夜邀约'
  ),
  ...voiceDares(
    'couple',
    'intimate',
    '用只有你们俩懂的暗号说一句亲密邀约，再直接说出暗号背后的真实偏好',
    '用一句坦率的请求告诉对方，亲密时你最希望增加哪种情趣、减少哪种套路'
  ),
  ...voiceDares(
    'drinking',
    'mild',
    '模仿一个嘴硬的酒友从「我没醉」到「我家在哪」的三句经典台词',
    '用拍卖师的口吻，给今晚最会吹牛的酒友拍卖一项虚构的超能力'
  ),
  ...voiceDares(
    'drinking',
    'flirt',
    '把「下次还来吗」分别用微醺搭讪和清醒装傻的口吻说一遍',
    '用三句话即兴演一段酒后壮胆表白、第二天又拼命找补的独白'
  ),
  ...voiceDares(
    'drinking',
    'spicy',
    '模仿刚吹完绝不回头的牛、下一秒却撞见前任的酒友，给这段翻车配两句音',
    '用醉后吐真言的语气编三句离谱八卦，最后说出哪一句最像你自己的黑历史'
  ),
  ...voiceDares(
    'drinking',
    'intimate',
    '用深夜酒吧主持人的腔调，给「酒后最扫兴的床上台词」颁奖并念出获奖台词',
    '用微醺和清醒两种语气说出同一句大胆的亲密邀约，让大家评哪版更有火花'
  )
];

export function seedTruthOrDarePrompts(database: AppDatabase): number {
  const db = database.db;
  const activeContents = new Set(BUILTIN_TRUTH_OR_DARE_PROMPTS.map((item) => item.content));
  const existingBuiltins = db
    .prepare(`SELECT id, content FROM truth_or_dare_prompts WHERE source = 'builtin'`)
    .all() as Array<{ id: number; content: string }>;
  const deleteStaleStmt = db.prepare(
    `DELETE FROM truth_or_dare_prompts WHERE id = ? AND source = 'builtin'`
  );
  const find = db.prepare(
    'SELECT source, choice, relation, intensity FROM truth_or_dare_prompts WHERE content = ?'
  );
  const promote = db.prepare(
    `UPDATE truth_or_dare_prompts SET source = 'builtin', choice = ?, relation = ?, intensity = ? WHERE content = ?`
  );
  const insertStmt = db.prepare(`
    INSERT INTO truth_or_dare_prompts (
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
  db.exec('BEGIN');
  try {
    for (const row of existingBuiltins) {
      if (!activeContents.has(row.content)) {
        deleteStaleStmt.run(row.id);
      }
    }
    for (const item of BUILTIN_TRUTH_OR_DARE_PROMPTS) {
      const row = find.get(item.content);
      if (!row) {
        insertStmt.run(item.choice, item.relation, item.intensity, item.content, now);
        inserted += 1;
      } else if (
        row.source !== 'builtin' ||
        row.choice !== item.choice ||
        row.relation !== item.relation ||
        row.intensity !== item.intensity
      ) {
        promote.run(item.choice, item.relation, item.intensity, item.content);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return inserted;
}
