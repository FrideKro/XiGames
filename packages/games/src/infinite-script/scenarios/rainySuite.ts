import type { ScenarioSkeleton } from '../types.js';

export const RAINY_SUITE_SCENARIO: ScenarioSkeleton = {
  id: 'rainy-suite',
  title: '雨夜顶层套房',
  genre: '双人暧昧微醺',
  openingLocation: '云端酒店 48 层 · 落地窗顶层套房',
  openingTitle: '暴雨停电后的暧昧困局',
  openingHook:
    '台风夜暴雨倾盆，整座城市的霓虹在落地窗外化作一片迷离光晕。原本只是来参加私人晚宴的你们，因电梯检修与临时断网被双双困在这间只剩暖黄壁灯与半瓶红酒的顶层套房里。门禁卡离奇失灵，茶几上多出一张未署名的手写邀请卡——「天亮前，谁先让对方说出藏了半年的真话，谁就能带走套房保险箱里的秘密」。',
  openingVoice:
    '暴雨封锁了顶层套房，壁灯微醺，红酒未尽。试探彼此的真心与秘密，看今晚谁先卸下防备。',
  openingSuggestedActions: [
    '倒两杯红酒坐到落地窗边，借着微醺试探对方的真实来意',
    '翻看茶几上的手写邀请卡与黑胶唱片机，寻找套房主人的暗藏线索',
    '故意凑近半步，用眼神和一句直球反问打乱对方的节奏'
  ],
  ironRules: [
    '套房内每回合都可以选择推进线索或制造一次心跳试探，越坦诚越容易撬开隐藏秘密',
    '窗外雷雨交加且门禁暂时锁死，离开套房前必须解开保险箱或达成彼此共识',
    '嘴硬回避关键问题会让气氛降温，适度直球与默契配合才能触发完美升温结局'
  ],
  coreTruth:
    '这场「意外被困」其实是两人共同好友（酒店顶层主理人）精心设计的促成局：失灵的门禁卡会在凌晨自动恢复，保险箱密码正是两人第一次心动日期的数字组合。房间里留下的旧电影票根、未寄出的明信片与录音黑胶，藏着彼此早已动心却一直口是心非的双向暗恋证据。',
  milestones: [
    { actHint: 2, event: '窗外一道闪电划过，套房主灯熄灭，只剩下壁炉与桌角暖黄香薰蜡烛' },
    { actHint: 4, event: '在黑胶唱片封套与酒柜暗格中发现彼此相关的私密线索，暧昧推拉升级' },
    { actHint: 6, event: '深夜雨势渐小，保险箱提示输入 4 位心动密码，双方迎来直球坦白时刻' },
    { actHint: 8, event: '黎明前门禁恢复，揭晓双向奔赴的秘密并决定今晚最后的心动约定' }
  ],
  cluePool: [
    {
      id: 'rs-invite-card',
      title: '烫金手写邀请卡',
      content: '卡片背面用隐形香薰墨水写着：「别再嘴硬了，今晚只准说真话或靠近一点」。',
      keyClue: true
    },
    {
      id: 'rs-vinyl-track',
      title: '私藏黑胶 B 面录音',
      content: '唱针滑到 B 面最后三十秒，传出一段低沉温柔的匿名留言，精准描述了初次见面的雨天。',
      keyClue: true
    },
    {
      id: 'rs-ticket-stub',
      title: '夹在书里的旧电影票根',
      content: '一场早已下映的午夜场双人连座票根，背面写着四个被折角藏起来的日期数字。',
      keyClue: true
    },
    {
      id: 'rs-safe-hint',
      title: '香薰蜡烛底座刻字',
      content: '蜡烛融化后露出铜底刻字：「密码是你们心里都记得、却假装忘掉的那一天」。',
      keyClue: true
    },
    {
      id: 'rs-wine-note',
      title: '酒瓶颈挂牌',
      content: '挂牌写着「微醺是最好的借口，碰杯时必须看着对方的眼睛三秒」。',
      keyClue: false
    },
    {
      id: 'rs-balcony-rain',
      title: '玻璃窗雾气指印',
      content: '落地窗水雾上留着半个没画完的爱心，像是有人刚才站在窗边犹豫了很久。',
      keyClue: false
    },
    {
      id: 'rs-polaroid',
      title: '未显影完的拍立得',
      content: '相纸角落隐约拍到晚宴露台上并肩站着的两个剪影，距离比平时近得多。',
      keyClue: false
    },
    {
      id: 'rs-keycard-log',
      title: '门禁定时恢复便签',
      content: '门后贴着主理人留下的调皮便签：「别找维修了，天亮前好好享受二人世界」。',
      keyClue: false
    }
  ],
  itemPool: [
    {
      id: 'rs-red-wine',
      name: '微醺赤霞珠',
      desc: '微甜果香红酒，共饮一口可缓解紧张（恢复 2 点 SAN）',
      consumable: true
    },
    {
      id: 'rs-candle',
      name: '雪松香薰蜡烛',
      desc: '点亮暖黄微光，让套房氛围瞬间升温并照亮暗格刻字',
      consumable: false
    },
    {
      id: 'rs-vinyl',
      name: '爵士黑胶唱片',
      desc: '放上唱机烘托暧昧背景音，让交涉与试探更容易卸下防备',
      consumable: false
    },
    {
      id: 'rs-scarf',
      name: '羊绒披肩',
      desc: '雨夜降温时披在对方肩上，自然拉近距离（恢复 2 点 HP）',
      consumable: false
    },
    {
      id: 'rs-chocolate',
      name: '海盐酒心巧克力',
      desc: '分享一颗甜中带苦的酒心糖，打破沉默的绝佳道具',
      consumable: true
    },
    {
      id: 'rs-camera',
      name: '复古拍立得',
      desc: '抓拍对方微醺或脸红的一瞬，留下今晚专属证据',
      consumable: false
    }
  ],
  winCondition:
    '集齐邀请卡、黑胶录音与旧票根线索，解开套房保险箱里的双向暗恋秘密，并在黎明前完成一次直球心动坦白。',
  roleTemplates: [
    {
      id: 'role-suite-poet',
      name: '口是心非的策展人',
      tagline: '表面克制优雅，眼神却总在不经意间暴露偏爱',
      stats: { body: 1, observe: 3, social: 4, nerve: 2 },
      talentName: '眼神试探',
      talentDesc: '通过细微表情和语气变化，一眼看穿对方是不是在嘴硬',
      startingItemIds: ['rs-red-wine', 'rs-candle']
    },
    {
      id: 'role-suite-composer',
      name: '微醺氛围调酒师',
      tagline: '擅长掌控节奏，总能用低沉嗓音把气氛推向临界点',
      stats: { body: 2, observe: 2, social: 4, nerve: 2 },
      talentName: '推拉高手',
      talentDesc: '在暧昧对话与情绪博弈中游刃有余，极易让对方心跳失守',
      startingItemIds: ['rs-vinyl', 'rs-chocolate']
    },
    {
      id: 'role-suite-photographer',
      name: '胶片摄影师',
      tagline: '习惯藏在镜头后观察，私下占有欲其实藏得很深',
      stats: { body: 2, observe: 4, social: 2, nerve: 2 },
      talentName: '细节捕手',
      talentDesc: '搜寻房间隐秘线索与捕捉对方微表情时观察极具优势',
      startingItemIds: ['rs-camera', 'rs-candle']
    },
    {
      id: 'role-suite-architect',
      name: '冷静派建筑师',
      tagline: '看似理智禁欲，一旦卸下防备却比谁都炽热直球',
      stats: { body: 3, observe: 2, social: 1, nerve: 4 },
      talentName: '反差直球',
      talentDesc: '在心跳高压时刻稳住气场，关键时刻一句直球直接破防',
      startingItemIds: ['rs-scarf', 'rs-red-wine']
    },
    {
      id: 'role-suite-perfumer',
      name: '深夜调香师',
      tagline: '对气味、温度与呼吸极其敏感，天生自带撩人松弛感',
      stats: { body: 2, observe: 3, social: 3, nerve: 2 },
      talentName: '感官共鸣',
      talentDesc: '借助香薰、声音与近距离互动迅速拉近彼此心理距离',
      startingItemIds: ['rs-candle', 'rs-chocolate']
    },
    {
      id: 'role-suite-musician',
      name: '午夜爵士乐手',
      tagline: '懒散迷人，总在最意想不到的瞬间说出一句真心话',
      stats: { body: 2, observe: 2, social: 3, nerve: 3 },
      talentName: '低音蛊惑',
      talentDesc: '声音与节奏感极强，在深夜独处对白中总能精准戳中软肋',
      startingItemIds: ['rs-vinyl', 'rs-scarf']
    }
  ]
};
