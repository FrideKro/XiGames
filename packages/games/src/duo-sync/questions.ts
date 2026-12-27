export type DuoSyncTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface DuoSyncQuestionItem {
  id: string;
  theme: Exclude<DuoSyncTheme, 'mixed'>;
  text: string;
  options: readonly string[];
  origin?: 'builtin' | 'ai' | 'custom';
}

export const DUO_SYNC_THEME_LABELS: Record<DuoSyncTheme, string> = {
  mixed: '全主题混搭',
  dinner: '饭局酒桌',
  friends: '熟人默契',
  couple: '婚恋日常',
  'late-night': '深夜直球'
};

export const DUO_SYNC_QUESTIONS: readonly DuoSyncQuestionItem[] = [
  // 饭局酒桌
  {
    id: 'ds-d1',
    theme: 'dinner',
    text: '聚会喝到半夜有人提议续摊，你们俩的第一反应更可能是？',
    options: [
      '立刻响应：走，不醉不归',
      '嘴上说走，其实打算半路溜回家',
      '直接摊牌：今天到这儿了，回家躺平'
    ]
  },
  {
    id: 'ds-d2',
    theme: 'dinner',
    text: '如果今晚这顿饭突然免单，省下来的钱你们会怎么花？',
    options: ['立刻加点最贵的酒和菜', '直接转场去下一摊继续嗨', '默默揣兜里，明天各自加餐']
  },
  {
    id: 'ds-d3',
    theme: 'dinner',
    text: '酒桌上被起哄喝一大杯，你们最常用的脱身方式是？',
    options: ['爽快干了再反手敬回去', '疯狂转移话题拉别人下水', '卖惨装晕说自己真的不行了']
  },
  {
    id: 'ds-d4',
    theme: 'dinner',
    text: '一桌人点菜意见不合，你们俩通常是哪种角色？',
    options: [
      '霸道拍板：听我的就点这几个',
      '佛系随大流：你们点啥我吃啥',
      '专挑硬菜和下酒菜疯狂加单'
    ]
  },
  {
    id: 'ds-d5',
    theme: 'dinner',
    text: '散场各自回家路上，你们俩最可能干的一件事是？',
    options: ['在群里复盘今晚谁出糗最多', '路边买份烤串或点份夜宵', '到家倒头就睡，手机静音到中午']
  },
  {
    id: 'ds-d6',
    theme: 'dinner',
    text: '如果今晚必须在「真心话」和「大冒险」里选一个保命，你们会选？',
    options: ['选真心话，嘴严也能圆回来', '选大冒险，宁愿社死也不交底']
  },
  {
    id: 'ds-d7',
    theme: 'dinner',
    text: '今晚这桌如果必须选一道酒局收尾神器，你们会选？',
    options: ['冰镇西瓜/解酒茶', '重辣烧烤/砂锅粥', '再来一轮烈酒不服再战']
  },
  {
    id: 'ds-d8',
    theme: 'dinner',
    text: '酒桌上遇到爱劝酒的长辈或朋友，你们的默认反应是？',
    options: ['笑脸接杯，偷偷倒茶或找掩护', '直接摆手说今晚开车/吃药了', '硬着头皮干了再拉别人陪酒']
  },
  {
    id: 'ds-d9',
    theme: 'dinner',
    text: '朋友聚餐迟到超过半小时，你们觉得最合理的罚法是？',
    options: ['先自罚一杯再坐下', '承包今晚第一轮饮料或果盘', '嘴上骂两句，算了放他一马']
  },
  {
    id: 'ds-d10',
    theme: 'dinner',
    text: '喝完酒第二天醒来发现头疼欲裂，你们第一件事会？',
    options: [
      '狂灌冰水/电解质再睡回笼觉',
      '火速翻手机检查昨晚没发错消息',
      '发誓「这辈子再也不喝了」'
    ]
  },
  {
    id: 'ds-d11',
    theme: 'dinner',
    text: '一桌人刚坐下点饮品，你们最常点的第一杯是？',
    options: ['冰啤酒/精酿先走一个', '鸡尾酒/果酒微醺开场', '无糖茶或气泡水先苟着']
  },
  {
    id: 'ds-d12',
    theme: 'dinner',
    text: '聚会吃到一半菜凉了，你们会？',
    options: ['喊服务员加个火锅/新上热菜', '专挑能下酒的凉菜花生米啃', '干脆别吃了，直接开玩桌游']
  },
  {
    id: 'ds-d13',
    theme: 'dinner',
    text: '如果今晚大家 AA 结账，发现少了两百块，你们会？',
    options: ['当场发群里核对账单', '猜是谁忘了转，私聊提醒一下', '大手一挥自己补上算了']
  },
  {
    id: 'ds-d14',
    theme: 'dinner',
    text: '在饭局上听到特别炸裂的熟人八卦，你们会？',
    options: ['表面冷静嗑瓜子，眼神狂飙', '立刻追问细节生怕漏了一帧', '散场后立刻拉小群复盘讨论']
  },
  {
    id: 'ds-d15',
    theme: 'dinner',
    text: '如果今晚包厢里要选一个音乐 DJ，你们会放？',
    options: ['千禧年华语金曲全场大合唱', '微醺爵士/R&B 氛围拉满', '蹦迪电音直接把桌子掀起来']
  },
  {
    id: 'ds-d16',
    theme: 'dinner',
    text: '遇到不太想去的饭局邀约，你们最常用的推辞借口是？',
    options: ['加班/临时开会实在抽不开身', '身体不舒服/肠胃炎吃不了', '早就约了别的朋友/陪家人']
  },
  {
    id: 'ds-d17',
    theme: 'dinner',
    text: '酒过三巡有人突然开始感性哭诉，你们第一反应是？',
    options: ['递纸巾拍背，温柔安慰到底', '顺势陪哭陪喝，气氛感拉满', '赶紧讲个段子转移注意力']
  },
  {
    id: 'ds-d18',
    theme: 'dinner',
    text: '如果能给今晚每个人贴个酒桌人设标签，你们俩更像？',
    options: ['精准带节奏的起哄王', '闷声干大事的隐藏酒神', '负责笑到拍桌的气氛组']
  },
  {
    id: 'ds-d19',
    theme: 'dinner',
    text: '聚餐拍照发朋友圈时，你们通常？',
    options: ['拍满九宫格精心修图才发', '随便抓拍一张配俩字完事', '从来不发，只存相册自己看']
  },
  {
    id: 'ds-d20',
    theme: 'dinner',
    text: '散场喊代驾/打车要等半小时，你们会？',
    options: ['路边站着吹风继续聊八卦', '找个便利店买根烤肠边吃边等', '直接进附近清吧再续半小时']
  },

  // 熟人默契
  {
    id: 'ds-f1',
    theme: 'friends',
    text: '突然天降 10 万块意外之财，但必须在 24 小时内花完，你们会？',
    options: ['拉上这群朋友包场狂欢', '买一直舍不得下手的大件', '直接订头等舱飞去海边躺几天']
  },
  {
    id: 'ds-f2',
    theme: 'friends',
    text: '如果手机不小心忘在熟人聚会桌子上没锁屏，你们最怕被翻到什么？',
    options: ['微信置顶和最近聊天记录', '手机相册和隐藏文件夹', '消费账单和购物车记录']
  },
  {
    id: 'ds-f3',
    theme: 'friends',
    text: '周末好不容易放假，你们最理想的安排是？',
    options: ['睡到自然醒，一整天不出门', '约上老友吃喝玩乐排满档期', '临时买张票去周边城市瞎逛']
  },
  {
    id: 'ds-f4',
    theme: 'friends',
    text: '遇到特别离谱的八卦但当事人发誓让你保密，你们会？',
    options: ['守口如瓶，谁问都不说', '只告诉最铁的那一两个人', '憋不过三天，微醺时顺嘴漏了']
  },
  {
    id: 'ds-f5',
    theme: 'friends',
    text: '如果能一键消除人生中一段社死记忆，你们会选？',
    options: ['喝醉酒后发错消息/说胡话', '恋爱或表白时的尴尬翻车', '工作或公开场合的大型出糗']
  },
  {
    id: 'ds-f6',
    theme: 'friends',
    text: '朋友突然找你借一笔不小的钱，没说明用途，你们第一反应是？',
    options: ['关系够铁二话不说先转', '先问清楚用途再决定借多少', '委婉哭穷说自己手头也紧']
  },
  {
    id: 'ds-f7',
    theme: 'friends',
    text: '如果突然被要求当众清空购物车，你们最怕别人看到什么？',
    options: ['买来凑数的奇葩小玩意', '贵到离谱但还没敢下单的大件', '带点私密属性不敢报名的好物']
  },
  {
    id: 'ds-f8',
    theme: 'friends',
    text: '在老友群里，你们最容易被哪条消息炸出来？',
    options: ['有人要爆重磅恋爱/分手大瓜', '有人发拼手气红包', '有人提议今晚约饭喝酒']
  },
  {
    id: 'ds-f9',
    theme: 'friends',
    text: '如果明天起不用上班且每月固定发 3 万，你们会？',
    options: ['环游世界吃喝玩乐', '开个小店/搞点爱好顺便摆烂', '彻底躺平昼夜颠倒爽半年']
  },
  {
    id: 'ds-f10',
    theme: 'friends',
    text: '买到明显踩雷的网红产品或难吃餐厅，你们会？',
    options: [
      '立刻发差评并疯狂提醒朋友避雷',
      '自认倒霉默默吃完下次不来',
      '笑着拉不知情的朋友再去试一次'
    ]
  },
  {
    id: 'ds-f11',
    theme: 'friends',
    text: '如果必须卸载手机里除了微信以外的几乎所有 App，只留一个，你们留？',
    options: ['短视频/追剧 App', '外卖/购物 App', '音乐/播客 App']
  },
  {
    id: 'ds-f12',
    theme: 'friends',
    text: '和朋友逛街时看到对方试了一件不好看的衣服，你们会？',
    options: ['委婉建议「再看看别的款式」', '直接毒舌吐槽「赶紧脱了吧」', '跟着夸好看不想扫兴']
  },
  {
    id: 'ds-f13',
    theme: 'friends',
    text: '突然发现自己把老板的坏话错发到了工作大群，你们会？',
    options: [
      '2 秒内光速撤回并假装无事发生',
      '撤回不及立刻装作手机被盗/发错梗',
      '连夜开始修改简历准备跑路'
    ]
  },
  {
    id: 'ds-f14',
    theme: 'friends',
    text: '遇到一个特别会吹牛但人还不坏的朋友，你们通常？',
    options: ['笑着捧场，图个聊天氛围', '忍不住偶尔抖机灵拆一次台', '左耳进右耳出，专心低头吃东西']
  },
  {
    id: 'ds-f15',
    theme: 'friends',
    text: '如果能穿越回 10 年前见年轻的自己，你们最想说？',
    options: ['赶紧买房/买对股票别犹豫', '离某段烂桃花远一点', '少熬点夜，多出去谈恋爱玩耍']
  },
  {
    id: 'ds-f16',
    theme: 'friends',
    text: '在陌生社交场合里，你们最依赖的「保命道具」是？',
    options: ['低头假装回重要微信的手机', '手里永远端着的那杯饮品', '死死黏着全场唯一熟的那个朋友']
  },
  {
    id: 'ds-f17',
    theme: 'friends',
    text: '朋友发了一张拍得特别丑但自己很满意的自拍，你们会？',
    options: ['闭眼夸美/帅，情绪价值拉满', '只点赞不评论，保住做人底线', '私信提醒 TA 换个角度重拍']
  },
  {
    id: 'ds-f18',
    theme: 'friends',
    text: '你们平时发语音消息超过 15 秒时，心里怎么想？',
    options: [
      '懒得打字，对方忍着听完吧',
      '觉得自己交代得很清楚很有诚意',
      '发完自己都心虚补一句「打字太累」'
    ]
  },
  {
    id: 'ds-f19',
    theme: 'friends',
    text: '如果突然收到高中同学十年后的突击婚礼请柬，你们会？',
    options: [
      '看交情决定只随礼不到场',
      '爽快去现场吃席顺便看昔日同学变化',
      '装作没看到微信消息直接略过'
    ]
  },
  {
    id: 'ds-f20',
    theme: 'friends',
    text: '遇到人生重大纠结做不了决定时，你们更相信？',
    options: ['自己反复权衡列利弊表', '拉着最铁的老友吐槽听直觉建议', '抛硬币看结果瞬间的真实心跳']
  },

  // 婚恋日常
  {
    id: 'ds-c1',
    theme: 'couple',
    text: '发现另一半藏了 2 万块私房钱，你们的第一反应是？',
    options: [
      '当场摊牌，要求上交或平分',
      '先装作不知道，暗中观察怎么花',
      '无所谓，只要不影响家用就行'
    ]
  },
  {
    id: 'ds-c2',
    theme: 'couple',
    text: '和伴侣吵架冷战，你们通常是哪一方？',
    options: [
      '嘴硬心软，过一会先找台阶下',
      '绝对不先低头，看谁更能熬',
      '当场把话说开，绝不隔夜冷战'
    ]
  },
  {
    id: 'ds-c3',
    theme: 'couple',
    text: '深夜突然收到前任发来的「最近还好吗」，你们会怎么处理？',
    options: ['直接忽略或拉黑，不给机会', '礼貌回一句客套话然后结束', '好奇点开看对方到底想干嘛']
  },
  {
    id: 'ds-c4',
    theme: 'couple',
    text: '另一半如果完全忘记了重要纪念日，你们会？',
    options: [
      '直接明说，顺便敲一顿大餐补偿',
      '阴阳怪气疯狂暗示直到对方想起来',
      '自己也不太在意，补过就行'
    ]
  },
  {
    id: 'ds-c5',
    theme: 'couple',
    text: '伴侣提出想互看手机解锁密码，你们的态度是？',
    options: [
      '大方给看，本来也没啥秘密',
      '可以给看，但对方也得同步交出来',
      '坚决保留各自一点隐私空间'
    ]
  },
  {
    id: 'ds-c6',
    theme: 'couple',
    text: '在亲密关系里，你们觉得哪件事更不能忍？',
    options: ['和异性边界感模糊、爱搞暧昧', '消费和财务完全不透明', '吵架就冷暴力、拒绝沟通']
  },
  {
    id: 'ds-c7',
    theme: 'couple',
    text: '如果伴侣突然把微信头像换回单人帅照/美照，你们的第一反应是？',
    options: ['没多想，觉得好看而已', '心里立刻拉响警报暗中试探', '直接问「你是不是有什么想法」']
  },
  {
    id: 'ds-c8',
    theme: 'couple',
    text: '和另一半出门旅游，最容易在哪个环节吵起来？',
    options: ['早起化妆收拾严重迟到', '行程太满还是躺酒店吵翻天', '迷路找餐厅互甩锅']
  },
  {
    id: 'ds-c9',
    theme: 'couple',
    text: '发现另一半手机里给某个异性备注很奇怪，你们会？',
    options: ['直接问清楚，拒绝自己内耗', '先记在心里观察聊天频率', '假装无意间借手机顺便瞄一眼']
  },
  {
    id: 'ds-c10',
    theme: 'couple',
    text: '在恋爱/婚姻里，收到对方送的一件完全不合心意的礼物，你们会？',
    options: [
      '嘴上夸喜欢，心里想着怎么闲置',
      '笑着委婉提醒「下次咱一起挑」',
      '直接坦白退换，别浪费钱'
    ]
  },
  {
    id: 'ds-c11',
    theme: 'couple',
    text: '伴侣在朋友聚会上不小心讲出你的黑历史，你们会？',
    options: ['当场反爆对方更狠的黑历史', '桌下轻踢一脚给个警告眼神', '跟着大笑算了，回家再算账']
  },
  {
    id: 'ds-c12',
    theme: 'couple',
    text: '你们觉得感情里「每天说晚安/报备行踪」更像是？',
    options: ['安心又甜蜜的小仪式感', '看心情就行，不用强行打卡', '有时觉得像查岗有点压抑']
  },
  {
    id: 'ds-c13',
    theme: 'couple',
    text: '如果伴侣突然认真问「咱俩要是重来一次你还会选我吗」，你们会？',
    options: [
      '毫不犹豫秒答「必须选你」',
      '先开玩笑逗一句「看你今晚表现」',
      '实话实说「选你但得先改几个毛病」'
    ]
  },
  {
    id: 'ds-c14',
    theme: 'couple',
    text: '周末两人好不容易都有空，结果一个想宅一个想出门，通常？',
    options: [
      '妥协迁就对方，一起出门或一起宅',
      '各玩各的，晚上再约一起吃饭',
      '猜拳/转盘决定谁听谁的'
    ]
  },
  {
    id: 'ds-c15',
    theme: 'couple',
    text: '另一半瞒着你请客或借钱给了亲友，金额不小，你们会？',
    options: [
      '生气的是没商量，不是花钱本身',
      '直接要求对方下次必须先报备',
      '只要别影响咱俩生活就睁一只眼'
    ]
  },
  {
    id: 'ds-c16',
    theme: 'couple',
    text: '婚后/同居后，最考验两人默契的日常小事是？',
    options: ['每天晚上谁做饭谁洗碗', '空调温度开几度、被子怎么抢', '周末赖床到几点、谁先起床']
  },
  {
    id: 'ds-c17',
    theme: 'couple',
    text: '听到伴侣在睡梦里含糊叫了一个陌生名字，你们会？',
    options: ['当场摇醒盘问到底是谁', '第二天吃早饭阴阳怪气试探', '大概率是做梦瞎喊，笑笑算了']
  },
  {
    id: 'ds-c18',
    theme: 'couple',
    text: '如果要用三个字形容你们对「结婚/长期相伴」的真实感受？',
    options: ['合伙人——相互兜底最踏实', '欢喜冤家——又吵又爱离不开', '修行场——全靠忍耐和爱撑着']
  },
  {
    id: 'ds-c19',
    theme: 'couple',
    text: '另一半在外面喝到断片回家，你们会？',
    options: ['边骂边端蜂蜜水照顾到底', '拍一段黑历史视频留作把柄', '直接丢沙发盖条毯子懒得管']
  },
  {
    id: 'ds-c20',
    theme: 'couple',
    text: '在两人的共同消费里，哪类支出最容易达成共识？',
    options: ['吃大餐和短途旅行', '升级家居/数码舒服度', '孝敬双方父母或存起来']
  },

  // 深夜直球
  {
    id: 'ds-l1',
    theme: 'late-night',
    text: '微醺之后遇到特别合眼缘的人，你们更偏爱哪种互动？',
    options: ['眼神拉扯、暗戳戳试探', '直接打直球，不浪费时间', '嘴上开玩笑，心里偷偷上头']
  },
  {
    id: 'ds-l2',
    theme: 'late-night',
    text: '在亲密氛围里，你们更吃哪一套？',
    options: ['直白炽热的语言挑逗', '不动声色的肢体靠近与细节', '微醺后的半推半就和反差感']
  },
  {
    id: 'ds-l3',
    theme: 'late-night',
    text: '如果和伴侣或心动对象独处一晚，你们更期待？',
    options: [
      '小酌聊天、把平时不敢说的话摊开聊',
      '关灯看片、顺其自然升温',
      '直接切入主题，省去客套'
    ]
  },
  {
    id: 'ds-l4',
    theme: 'late-night',
    text: '聊到成年人两性话题时，你们在熟人桌上的真实状态是？',
    options: [
      '带头开车，尺度越聊越放得开',
      '表面装淡定，其实听得最认真',
      '专挑别人弱点起哄，自己深藏不露'
    ]
  },
  {
    id: 'ds-l5',
    theme: 'late-night',
    text: '如果给自己在亲密关系里的「主动程度」贴个标签，你们会选？',
    options: ['掌控节奏的主动派', '遇强则强、看氛围切换', '表面被动、其实很会引导']
  },
  {
    id: 'ds-l6',
    theme: 'late-night',
    text: '深夜两点睡不着，脑子里突然冒出一个大胆念头，你们会？',
    options: [
      '立刻付诸行动，爽了再说',
      '纠结半小时，最后发条试探消息',
      '在脑子里演完一整部剧然后睡觉'
    ]
  },
  {
    id: 'ds-l7',
    theme: 'late-night',
    text: '如果今晚必须和另一半/心动对象玩一个小游戏助兴，你们选？',
    options: [
      '对视十秒谁先笑场谁罚吻/罚酒',
      '贴耳说一句平时不敢说的大实话',
      '高尺度真心话一问一答到底'
    ]
  },
  {
    id: 'ds-l8',
    theme: 'late-night',
    text: '在暧昧或热恋期，哪种小细节最容易让你们瞬间上头？',
    options: [
      '不经意凑近时的呼吸与香味',
      '微醺后突然软下来的反差依赖',
      '直勾勾看着你说话的专注眼神'
    ]
  },
  {
    id: 'ds-l9',
    theme: 'late-night',
    text: '如果深夜收到心动对象发的「今晚不想回家了」，你们会？',
    options: [
      '秒回「发定位，我来陪你」',
      '先开玩笑试探「那你打算去哪」',
      '冷静确认对方是不是喝多了'
    ]
  },
  {
    id: 'ds-l10',
    theme: 'late-night',
    text: '亲密关系里，你们觉得「嘴上说骚话」这件事重要吗？',
    options: ['非常重要，氛围感直接拉满', '偶尔来一句很加分，别太腻', '不用多说，动作真诚就够了']
  },
  {
    id: 'ds-l11',
    theme: 'late-night',
    text: '如果能给自己的「酒后胆量」和「清醒胆量」做对比，你们是？',
    options: [
      '酒后判若两人，直接变身直球王',
      '酒后反而变黏人、只想安静抱抱',
      '不管喝多少都一样稳得住'
    ]
  },
  {
    id: 'ds-l12',
    theme: 'late-night',
    text: '遇到一个特别吸引你但明显有点危险的人，你们会？',
    options: [
      '明知会踩坑还是忍不住靠近试试',
      '享受远程拉扯，绝不真交底',
      '理性踩刹车，直接保持距离'
    ]
  },
  {
    id: 'ds-l13',
    theme: 'late-night',
    text: '深夜里突然被对方夸「你今晚特别迷人」，你们会怎么接？',
    options: [
      '顺势反撩「那你打算怎么奖励我」',
      '脸热嘴硬「少灌我迷魂汤了」',
      '直接笑着凑近看对方反应'
    ]
  },
  {
    id: 'ds-l14',
    theme: 'late-night',
    text: '在一段关系里，你们更看重「情绪共鸣」还是「感官合拍」？',
    options: [
      '情绪共鸣优先，聊得来才有下文',
      '感官合拍优先，身体诚实骗不了人',
      '两个缺一不可，少一个都会腻'
    ]
  },
  {
    id: 'ds-l15',
    theme: 'late-night',
    text: '如果酒店/居家独处一晚，你们最期待哪种收尾方式？',
    options: [
      '喝完小酒一起窝着聊到天亮',
      '熄灯温存、互相把电量充到满格',
      '什么都不管直接放飞嗨到凌晨'
    ]
  },
  {
    id: 'ds-l16',
    theme: 'late-night',
    text: '发现自己在亲密关系里越来越「上头」时，你们会？',
    options: [
      '大方坦露心思，享受全情投入',
      '故意装酷克制，怕输得太彻底',
      '用开玩笑的方式一点点试探底线'
    ]
  },
  {
    id: 'ds-l17',
    theme: 'late-night',
    text: '聊起过往最心动或最刺激的一次经历，你们更愿意？',
    options: ['当场坦白分享细节，大家听爽', '只说个大概留点神秘感', '打死不说，留给最亲近的人']
  },
  {
    id: 'ds-l18',
    theme: 'late-night',
    text: '如果在安静微醺的夜晚对方主动牵住你的手，你们会？',
    options: ['立刻反扣十指紧握回去', '假装淡定顺势把头靠过去', '心里炸开烟花，嘴上还要调侃一句']
  },
  {
    id: 'ds-l19',
    theme: 'late-night',
    text: '你们觉得成年人最好的暧昧状态是什么？',
    options: [
      '双向奔赴又带点克制的极限拉扯',
      '彼此心里有数、窗户纸一捅就破',
      '干脆别暧昧，直接在一起更痛快'
    ]
  },
  {
    id: 'ds-l20',
    theme: 'late-night',
    text: '如果今晚必须给自己的深夜魅力选一个关键词，你们会选？',
    options: ['微醺反差感', '直球杀伤力', '神秘耐人寻味']
  }
];

export function pickDuoSyncQuestion(
  theme: DuoSyncTheme,
  usedIds: readonly string[],
  excludeId?: string,
  customPool?: readonly DuoSyncQuestionItem[]
): { question: DuoSyncQuestionItem; resetUsed: boolean } {
  const basePool = customPool && customPool.length > 0 ? customPool : DUO_SYNC_QUESTIONS;
  const themeFiltered =
    theme === 'mixed' ? basePool : basePool.filter((item) => item.theme === theme);
  const pool = themeFiltered.length > 0 ? themeFiltered : basePool;

  const usedSet = new Set(usedIds);
  let candidates = pool.filter((item) => !usedSet.has(item.id) && item.id !== excludeId);
  let resetUsed = false;

  if (candidates.length === 0) {
    resetUsed = true;
    candidates = pool.filter((item) => item.id !== excludeId);
    if (candidates.length === 0) {
      candidates = [...pool];
    }
  }

  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0]!;
  return { question: chosen, resetUsed };
}
