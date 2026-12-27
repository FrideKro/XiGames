export type MinorityNightTheme = 'mixed' | 'dinner' | 'friends' | 'couple' | 'late-night';

export interface MinorityDilemmaItem {
  id: string;
  theme: Exclude<MinorityNightTheme, 'mixed'>;
  prompt: string;
  optionA: string;
  optionB: string;
  origin?: 'builtin' | 'ai' | 'custom';
}

export const MINORITY_NIGHT_THEME_LABELS: Record<MinorityNightTheme, string> = {
  mixed: '全主题混搭',
  dinner: '饭局酒桌',
  friends: '熟人三观',
  couple: '婚恋夫妻',
  'late-night': '深夜直白'
};

export const MINORITY_DILEMMAS: readonly MinorityDilemmaItem[] = [
  // 饭局酒桌
  {
    id: 'mn-d1',
    theme: 'dinner',
    prompt: '朋友聚会散场后，你心里更真实的想法是？',
    optionA: '再续一摊，喝到尽兴',
    optionB: '赶紧回家，洗漱躺平'
  },
  {
    id: 'mn-d2',
    theme: 'dinner',
    prompt: '饭局上大家起哄玩惩罚，你更愿意接受？',
    optionA: '干一大杯酒，速战速决',
    optionB: '当众答一道犀利真心话'
  },
  {
    id: 'mn-d3',
    theme: 'dinner',
    prompt: '聚餐结账时，你更倾向哪种方式？',
    optionA: '明明白白 AA 制，谁也不欠谁',
    optionB: '轮流请客，今天我买下次你来'
  },
  {
    id: 'mn-d4',
    theme: 'dinner',
    prompt: '如果今晚必须喝到微醺，你更喜欢？',
    optionA: '冰啤酒/精酿，越喝越上头',
    optionB: '烈酒/鸡尾酒，一口到位'
  },
  {
    id: 'mn-d5',
    theme: 'dinner',
    prompt: '在饭局上遇到不太熟的新朋友，你会？',
    optionA: '主动破冰聊成一片',
    optionB: '只和熟人贴贴，保持礼貌微笑'
  },
  {
    id: 'mn-d6',
    theme: 'dinner',
    prompt: '喝完酒半夜饿了，你会选？',
    optionA: '路边重口味烧烤/小龙虾',
    optionB: '一碗热乎清淡的汤面或粥'
  },
  {
    id: 'mn-d7',
    theme: 'dinner',
    prompt: '如果今晚必须喝到微醺，你更怕哪种后遗症？',
    optionA: '第二天头疼断片社死',
    optionB: '当场忍不住哭诉或乱表白'
  },
  {
    id: 'mn-d8',
    theme: 'dinner',
    prompt: '饭局上遇到一个你完全不喜欢的人，你会？',
    optionA: '面子上客客气气，心里拉黑',
    optionB: '话不投机半句多，直接冷脸'
  },
  {
    id: 'mn-d9',
    theme: 'dinner',
    prompt: '朋友聚餐点单时，你更偏爱？',
    optionA: '必点老三样，稳妥不踩雷',
    optionB: '专门挑没吃过的新奇硬菜'
  },
  {
    id: 'mn-d10',
    theme: 'dinner',
    prompt: '在酒桌上玩游戏输了，你宁愿？',
    optionA: '干脆利落干杯，少受折磨',
    optionB: '咬牙做社死大冒险，省得伤胃'
  },
  {
    id: 'mn-d11',
    theme: 'dinner',
    prompt: '如果今晚包厢里有人喝吐了，你的第一反应是？',
    optionA: '冲上去拍背递水照顾到底',
    optionB: '默默站远一点顺手帮忙喊代驾'
  },
  {
    id: 'mn-d12',
    theme: 'dinner',
    prompt: '聚会迟到半小时的人进门，你觉得应该？',
    optionA: '先自罚三杯，规矩不能破',
    optionB: '算了人齐就行，赶紧吃菜'
  },
  {
    id: 'mn-d13',
    theme: 'dinner',
    prompt: '如果有人在饭桌上全程不停刷手机，你会？',
    optionA: '直接起哄喊TA交手机罚酒',
    optionB: '无所谓，各自舒服就好'
  },
  {
    id: 'mn-d14',
    theme: 'dinner',
    prompt: '聚会唱 KTV 时，你更接近哪种人？',
    optionA: '霸麦选手，从头嗨唱到尾',
    optionB: '气氛组担当，狂吃果盘摇骰子'
  },
  {
    id: 'mn-d15',
    theme: 'dinner',
    prompt: '吃火锅蘸料时，你是坚定的？',
    optionA: '香油蒜泥原汁党',
    optionB: '麻酱重口混搭党'
  },
  {
    id: 'mn-d16',
    theme: 'dinner',
    prompt: '喝多的时候发朋友圈，你会？',
    optionA: '趁上头疯狂发，醒来火速删',
    optionB: '再醉也克制，绝不留黑历史'
  },
  {
    id: 'mn-d17',
    theme: 'dinner',
    prompt: '朋友说「我真的只喝一口」，你信吗？',
    optionA: '信个鬼，直接给他倒满',
    optionB: '勉强给面子，只倒杯底'
  },
  {
    id: 'mn-d18',
    theme: 'dinner',
    prompt: '饭局上大家都在吹牛，你的习惯是？',
    optionA: '顺着往上吹，把气氛拉满',
    optionB: '默默拆台或一脸笑意看破不说破'
  },
  {
    id: 'mn-d19',
    theme: 'dinner',
    prompt: '第二天醒来发现昨晚把菜钱垫付了，你会？',
    optionA: '直接甩账单进群明算 AA',
    optionB: '憋着等大家主动问，问了再收'
  },
  {
    id: 'mn-d20',
    theme: 'dinner',
    prompt: '如果一桌人必须早点散场，你会？',
    optionA: '找个正经借口（比如明早开会）先撤',
    optionB: '直接坦白「困了想回家睡觉」'
  },

  // 熟人三观
  {
    id: 'mn-f1',
    theme: 'friends',
    prompt: '如果你突然中了 500 万税后大奖，你会告诉在座这群朋友吗？',
    optionA: '大方坦白，顺便请大家吃顿大的',
    optionB: '绝口不提，悄悄改善生活'
  },
  {
    id: 'mn-f2',
    theme: 'friends',
    prompt: '工作和生活彻底二选一，你更能接受？',
    optionA: '钱多事多常加班，但存款涨得快',
    optionB: '钱够花就行，准点下班自由支配'
  },
  {
    id: 'mn-f3',
    theme: 'friends',
    prompt: '手机里最不能让熟人看到的，你觉得是？',
    optionA: '微信聊天记录和搜索历史',
    optionB: '手机相册和备忘录'
  },
  {
    id: 'mn-f4',
    theme: 'friends',
    prompt: '好朋友新谈的对象明显不靠谱，你会？',
    optionA: '直接劝醒，哪怕对方一时不高兴',
    optionB: '点到为止，让TA自己撞南墙'
  },
  {
    id: 'mn-f5',
    theme: 'friends',
    prompt: '发朋友圈时，你更接近哪种人？',
    optionA: '分组屏蔽一大堆，只给特定人看',
    optionB: '懒得分组，要么公开要么不发'
  },
  {
    id: 'mn-f6',
    theme: 'friends',
    prompt: '如果能拥有一种超能力，你更想要？',
    optionA: '随时读懂身边人此刻的真实想法',
    optionB: '每天有一次撤回过去 5 分钟的机会'
  },
  {
    id: 'mn-f7',
    theme: 'friends',
    prompt: '老友之间发生误会时，你更倾向？',
    optionA: '当面把话说透，绝不隔夜憋屈',
    optionB: '先冷几天，等情绪过去自然翻篇'
  },
  {
    id: 'mn-f8',
    theme: 'friends',
    prompt: '你宁愿让在场朋友看你哪一样？',
    optionA: '去年的年度消费账单明细',
    optionB: '最近 30 天的浏览器搜索记录'
  },
  {
    id: 'mn-f9',
    theme: 'friends',
    prompt: '如果好朋友突然找你借一笔钱但不肯说原因，你会？',
    optionA: '只要数额能承受，直接先转',
    optionB: '问不清楚用途，宁愿被埋怨也不借'
  },
  {
    id: 'mn-f10',
    theme: 'friends',
    prompt: '和熟人一起长途旅行，你最不能忍受哪种队友？',
    optionA: '全程不查攻略还嫌东嫌西的',
    optionB: '把行程排得像军训一样死板的'
  },
  {
    id: 'mn-f11',
    theme: 'friends',
    prompt: '如果在路上偶遇高中暗恋过的人，对方发福变样了，你会？',
    optionA: '大大方方打招呼叙旧',
    optionB: '假装低头看手机迅速绕道走'
  },
  {
    id: 'mn-f12',
    theme: 'friends',
    prompt: '朋友圈里有人炫富但你知道对方其实欠债，你会？',
    optionA: '默默点个赞看戏不拆穿',
    optionB: '私下忍不住跟最铁的朋友吐槽'
  },
  {
    id: 'mn-f13',
    theme: 'friends',
    prompt: '你觉得「真朋友」的最高标准是？',
    optionA: '平时各忙各的，有事一呼百应',
    optionB: '经常腻在一起，什么屁事都能分享'
  },
  {
    id: 'mn-f14',
    theme: 'friends',
    prompt: '面对自己当年发过的尴尬动态，你会？',
    optionA: '狠心批量删除，眼不见为净',
    optionB: '留着当黑历史，偶尔翻出来乐一乐'
  },
  {
    id: 'mn-f15',
    theme: 'friends',
    prompt: '如果朋友不小心撞见你的大秘密，你更愿意？',
    optionA: '干脆坦白到底，省得对方瞎猜',
    optionB: '死鸭子嘴硬圆到底，打死不认'
  },
  {
    id: 'mn-f16',
    theme: 'friends',
    prompt: '突然多出 7 天带薪年假但没人陪你，你会？',
    optionA: '一个人背起包去陌生城市浪',
    optionB: '在家拉上窗帘爽睡加追剧打游戏'
  },
  {
    id: 'mn-f17',
    theme: 'friends',
    prompt: '收到不太想回的微信消息，你习惯？',
    optionA: '已读不回，过几天假装忘了',
    optionB: '敷衍回个表情包赶紧终结话题'
  },
  {
    id: 'mn-f18',
    theme: 'friends',
    prompt: '如果必须在以下两者里舍弃一个，你选？',
    optionA: '再也喝不到冰啤酒与咖啡奶茶',
    optionB: '再也不能吃烧烤火锅小龙虾'
  },
  {
    id: 'mn-f19',
    theme: 'friends',
    prompt: '你觉得在职场/社交里，哪招更好用？',
    optionA: '装傻示弱，少揽活少背锅',
    optionB: '锋芒外露，抢先表现拿话语权'
  },
  {
    id: 'mn-f20',
    theme: 'friends',
    prompt: '如果能重生回到 18 岁但不能带记忆，你愿意吗？',
    optionA: '愿意，重活一次体验新鲜人生',
    optionB: '不愿意，没记忆重来还是得踩同样的坑'
  },

  // 婚恋夫妻
  {
    id: 'mn-c1',
    theme: 'couple',
    prompt: '婚后或同居后，你支持夫妻/伴侣各自留一笔私房钱吗？',
    optionA: '完全支持，留点支配自由更舒服',
    optionB: '不太支持，财务透明才更有安全感'
  },
  {
    id: 'mn-c2',
    theme: 'couple',
    prompt: '伴侣和前任偶尔还有正常礼貌联系，你能接受吗？',
    optionA: '坦荡不越界就可以接受',
    optionB: '完全不能，前任就该彻底静音'
  },
  {
    id: 'mn-c3',
    theme: 'couple',
    prompt: '另一半提出随时互看手机密码，你内心真实想法是？',
    optionA: '没问题，坦坦荡荡随便看',
    optionB: '心里会膈应，需要个人边界'
  },
  {
    id: 'mn-c4',
    theme: 'couple',
    prompt: '吵架之后，你更需要对方怎么做？',
    optionA: '当场哄好说清，绝不过夜',
    optionB: '先各自冷静半天，消气再谈'
  },
  {
    id: 'mn-c5',
    theme: 'couple',
    prompt: '长期关系里，你觉得哪件事更致命？',
    optionA: '日常敷衍、毫无情绪价值',
    optionB: '生活习惯与消费观严重错位'
  },
  {
    id: 'mn-c6',
    theme: 'couple',
    prompt: '如果伴侣在聚会上拿你的糗事开玩笑，你会？',
    optionA: '顺势互损，大家图一乐',
    optionB: '表面笑嘻嘻，回家秋后算账'
  },
  {
    id: 'mn-c7',
    theme: 'couple',
    prompt: '伴侣的异性同事半夜总发工作外消息，你会？',
    optionA: '直接摊牌要求划清边界',
    optionB: '先忍着暗中观察几天再发难'
  },
  {
    id: 'mn-c8',
    theme: 'couple',
    prompt: '如果家里经济大权交给一方管，你更支持？',
    optionA: '交给我管，我更清醒靠谱',
    optionB: '各自管各自，定好公共家用即可'
  },
  {
    id: 'mn-c9',
    theme: 'couple',
    prompt: '你觉得恋爱/婚姻里，说「善意的谎言」可以接受吗？',
    optionA: '可以，有些事装糊涂更幸福',
    optionB: '不行，宁愿难听也别骗我'
  },
  {
    id: 'mn-c10',
    theme: 'couple',
    prompt: '如果另一半忘记了你的生日，但事后真诚补了个大礼物，你会？',
    optionA: '瞬间原谅，礼物到位啥都好说',
    optionB: '礼物收下，但记仇能念叨半年'
  },
  {
    id: 'mn-c11',
    theme: 'couple',
    prompt: '在亲密关系里，你更受不了？',
    optionA: '对方永远没主见、什么都问你',
    optionB: '对方太强势、从不肯听你意见'
  },
  {
    id: 'mn-c12',
    theme: 'couple',
    prompt: '伴侣瞒着你花大钱买了个心头好，你会？',
    optionA: '先骂两句败家，最后还是认了',
    optionB: '要求自己也必须等额补买一件'
  },
  {
    id: 'mn-c13',
    theme: 'couple',
    prompt: '如果必须二选一，你宁愿伴侣？',
    optionA: '嘴笨不浪漫，但把家里打理得井井有条',
    optionB: '超级会撩会哄，但生活上粗枝大叶'
  },
  {
    id: 'mn-c14',
    theme: 'couple',
    prompt: '夫妻/伴侣吵架时，你觉得最该先低头的是？',
    optionA: '谁明显没理谁就该先认错',
    optionB: '谁先忍不住受不了冷战谁先哄'
  },
  {
    id: 'mn-c15',
    theme: 'couple',
    prompt: '如果你翻到伴侣三年前和前任的合照还没删，你会？',
    optionA: '心里不爽，当场让对方删干净',
    optionB: '算了只是懒得翻，装作没看见'
  },
  {
    id: 'mn-c16',
    theme: 'couple',
    prompt: '过年过节去哪边父母家，你们更赞成？',
    optionA: '严格轮流，一年一家谁不偏心',
    optionB: '哪边舒服开心就去哪边，灵活处理'
  },
  {
    id: 'mn-c17',
    theme: 'couple',
    prompt: '你愿意在另一半面前彻底素颜、不顾形象放飞吗？',
    optionA: '早就放飞了，越熟越真实',
    optionB: '还是会稍微维持点体面和滤镜'
  },
  {
    id: 'mn-c18',
    theme: 'couple',
    prompt: '如果伴侣在外面总是爱夸别人家的另一半，你会？',
    optionA: '立刻回怼「那你跟TA过去呗」',
    optionB: '笑笑不搭茬，转身买点好吃的哄自己'
  },
  {
    id: 'mn-c19',
    theme: 'couple',
    prompt: '你觉得长期相处中，哪件事更能保鲜？',
    optionA: '定期过二人世界约会/短途逃离',
    optionB: '互相保留独立空间，各自有朋友局'
  },
  {
    id: 'mn-c20',
    theme: 'couple',
    prompt: '如果这桌人里有一半单身一半已婚，你觉得谁更羡慕谁？',
    optionA: '已婚的暗自羡慕单身自由',
    optionB: '单身的偷偷羡慕有人陪着吵架'
  },

  // 深夜直白
  {
    id: 'mn-l1',
    theme: 'late-night',
    prompt: '成年人亲密关系里，你更看重？',
    optionA: '先有灵魂吸引与情绪拉扯',
    optionB: '先有荷尔蒙与身体合拍'
  },
  {
    id: 'mn-l2',
    theme: 'late-night',
    prompt: '在亲密互动中，你更享受哪种角色？',
    optionA: '主动掌控节奏的一方',
    optionB: '被对方拿捏引导的一方'
  },
  {
    id: 'mn-l3',
    theme: 'late-night',
    prompt: '暧昧期遇到极度心动的人，你更倾向？',
    optionA: '打直球迅速升温，别拖泥带水',
    optionB: '享受拉扯试探，越慢越上头'
  },
  {
    id: 'mn-l4',
    theme: 'late-night',
    prompt: '深夜独处氛围刚好，你更偏爱？',
    optionA: '关灯留一点微弱氛围光',
    optionB: '全黑更有安全感和沉浸感'
  },
  {
    id: 'mn-l5',
    theme: 'late-night',
    prompt: '如果伴侣提出尝试从未试过的新鲜玩法，你会？',
    optionA: '乐意配合，新鲜感很重要',
    optionB: '比较保守，先观望再说'
  },
  {
    id: 'mn-l6',
    theme: 'late-night',
    prompt: '你更相信「日久生情」还是「一眼上头」？',
    optionA: '一眼上头，没感觉很难硬培养',
    optionB: '日久生情，相处舒服才会越陷越深'
  },
  {
    id: 'mn-l7',
    theme: 'late-night',
    prompt: '在亲密接触里，你更看重哪种瞬间？',
    optionA: '前戏的眼神拉扯与暧昧调情',
    optionB: '结束后的拥抱温存与悄悄话'
  },
  {
    id: 'mn-l8',
    theme: 'late-night',
    prompt: '微醺之后如果氛围特别对，你更愿意？',
    optionA: '主动凑近耳边说句直白撩人的话',
    optionB: '安静靠过去，等对方先迈出一步'
  },
  {
    id: 'mn-l9',
    theme: 'late-night',
    prompt: '成年人世界里，你更受不了？',
    optionA: '嘴上说喜欢你，行动却畏手畏脚',
    optionB: '身体很诚实，但绝口不谈真心'
  },
  {
    id: 'mn-l10',
    theme: 'late-night',
    prompt: '在亲密关系里，你更能接受的频率差异怎么解决？',
    optionA: '坦荡直说互相迁就，绝不硬演',
    optionB: '各自调频憋着不说，等氛围自己来'
  },
  {
    id: 'mn-l11',
    theme: 'late-night',
    prompt: '你觉得哪一点最能瞬间点燃成年人的荷尔蒙？',
    optionA: '若有若无的体香与低沉嗓音',
    optionB: '反差感——平时正经、私下失控'
  },
  {
    id: 'mn-l12',
    theme: 'late-night',
    prompt: '如果深夜收到前任发来的「我睡不着，想你了」，你会？',
    optionA: '直接截图当笑话或直接静音',
    optionB: '虽然理性不该回，但还是想看TA想干嘛'
  },
  {
    id: 'mn-l13',
    theme: 'late-night',
    prompt: '和伴侣或心动对象独处，你更偏爱哪种约会氛围？',
    optionA: '昏暗微醺清吧，借酒意越聊越近',
    optionB: '关灯窝在沙发/床上，谁也不打扰'
  },
  {
    id: 'mn-l14',
    theme: 'late-night',
    prompt: '在两性话题里，你对另一半过往情史的态度是？',
    optionA: '好奇但只敢听个大概，怕自己酸',
    optionB: '完全不想知道，珍惜眼前就够了'
  },
  {
    id: 'mn-l15',
    theme: 'late-night',
    prompt: '如果你心里偷偷做过一次很大胆的幻想，你会？',
    optionA: '微醺时试探性告诉另一半一起实现',
    optionB: '永远烂在肚子里，自己回味就行'
  },
  {
    id: 'mn-l16',
    theme: 'late-night',
    prompt: '在亲密互动中，你更喜欢对方？',
    optionA: '全程专注安静地眼神交流',
    optionB: '多一点直白夸张的夸奖和互动'
  },
  {
    id: 'mn-l17',
    theme: 'late-night',
    prompt: '你觉得精神出轨和肉体出轨，哪一个更难原谅？',
    optionA: '精神出轨，心都走了没意思',
    optionB: '肉体出轨，生理性膈应过不去'
  },
  {
    id: 'mn-l18',
    theme: 'late-night',
    prompt: '面对突如其来的直球表白，你更容易？',
    optionA: '心跳加速，当场直接接招',
    optionB: '嘴上装镇定打哈哈，心里早乱了'
  },
  {
    id: 'mn-l19',
    theme: 'late-night',
    prompt: '如果要给自己在夜深人静时的欲望打分，你觉得自己是？',
    optionA: '闷骚型，熟悉之后反差极大',
    optionB: '直球型，喜欢就明说绝不遮掩'
  },
  {
    id: 'mn-l20',
    theme: 'late-night',
    prompt: '如果今晚喝完还有一小时独处时间，你更想？',
    optionA: '关上手机，和最在意的人彻底坦白心事',
    optionB: '什么话也不说，静静拥抱充一会儿电'
  }
];

export function pickMinorityDilemma(
  theme: MinorityNightTheme,
  usedIds: readonly string[],
  excludeId?: string,
  customPool?: readonly MinorityDilemmaItem[]
): { dilemma: MinorityDilemmaItem; resetUsed: boolean } {
  const basePool = customPool && customPool.length > 0 ? customPool : MINORITY_DILEMMAS;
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
  return { dilemma: chosen, resetUsed };
}
