import type { ScenarioSkeleton } from '../types.js';

export const SNOW_MANOR_SCENARIO: ScenarioSkeleton = {
  id: 'snow-manor',
  title: '暴风雪孤岛山庄',
  genre: '经典悬疑推理',
  openingLocation: '霜鸦山庄 · 一楼壁炉大厅',
  openingTitle: '断电后的密室失踪',
  openingHook:
    '百年一遇的暴风雪封死了通往山下的唯一悬索桥。受邀前来参加遗嘱宣读的你们刚用完晚餐，整栋山庄突然断电三分钟。应急灯亮起时，老庄主倒锁在二楼书房内凭空消失，壁炉灰烬里多出一把带血的铜钥匙，而管家正神色古怪地将大厅大门反锁。',
  openingVoice:
    '暴风雪封锁了霜鸦山庄，断电三分钟后老庄主在反锁的书房离奇失踪。请在真凶掩盖全部证据前查明真相。',
  openingSuggestedActions: [
    '检查二楼反锁书房的门锁与窗户积雪痕迹',
    '当面盘问老管家断电三分钟内的行踪与动机',
    '翻找壁炉灰烬与餐厅酒杯，排查下药或暗道线索'
  ],
  ironRules: [
    '暴风雪夜切勿独自进入无照明的地下酒窖或阁楼，落单极易遇袭',
    '山庄内每位 NPC 都在隐瞒一件事，质问前最好先掌握物证',
    '天亮前若未能指认幕后黑手并阻止灭口，山庄将发生雪崩式惨案'
  ],
  coreTruth:
    '老庄主并未被杀，而是被管家与家庭医生联手迷晕后通过书房壁炉后的旋转暗门藏入地下酒窖，意图在天亮前伪造其「雪夜失足坠崖」并私吞新遗嘱。带血铜钥匙其实沾的是红酒与鹿血，用来嫁祸给曾与庄主争吵的远房侄子；真正的新遗嘱藏在温室花盆夹层中，而医生口袋里的镇静剂安瓿瓶是铁证。',
  milestones: [
    { actHint: 2, event: '二楼走廊传来重物拖拽声，备用发电机遭到蓄意破坏' },
    { actHint: 4, event: '发现书房密道入口或温室遗嘱线索，嫌疑人开始互相甩锅' },
    { actHint: 6, event: '暴风雪加剧，酒窖传来微弱敲击声，真凶准备彻底灭口' },
    { actHint: 8, event: '在大厅公开对质，必须拿出核心物证指认真凶并救出老庄主' }
  ],
  cluePool: [
    {
      id: 'sm-fireplace-hinge',
      title: '壁炉内壁滑轨痕',
      content: '二楼书房壁炉砖缝有新鲜油渍与旋转滑轨，通往地下酒窖后墙。',
      keyClue: true
    },
    {
      id: 'sm-ampoule',
      title: '空镇静剂安瓿瓶',
      content: '在家庭医生医药箱暗格发现的强效麻醉剂空瓶，与庄主红酒残液气味一致。',
      keyClue: true
    },
    {
      id: 'sm-real-will',
      title: '温室里的真实遗嘱',
      content: '庄主已将全部财产捐给公益基金会，管家与医生的私吞计划彻底落空。',
      keyClue: true
    },
    {
      id: 'sm-blood-key',
      title: '带「血」铜钥匙化验',
      content: '铜钥匙上的暗红液体混有赤霞珠红酒与厨房鹿血，明显是刻意伪造的嫁祸道具。',
      keyClue: true
    },
    {
      id: 'sm-snow-prints',
      title: '窗台无痕积雪',
      content: '二楼书房外窗台积雪平整厚实，彻底排除了从窗外进出的可能。',
      keyClue: false
    },
    {
      id: 'sm-fuse-box',
      title: '被定时跳闸的电箱',
      content: '总闸旁缠着融化了一半的冰块铜丝，说明断电是提前布置好的延时诡计。',
      keyClue: false
    },
    {
      id: 'sm-butler-ledger',
      title: '管家私账本',
      content: '记录了近三年来管家联合医生虚报山庄修缮与药费的巨额亏空。',
      keyClue: false
    },
    {
      id: 'sm-cellar-knock',
      title: '酒窖管道摩斯敲击',
      content: '暖气管道传来规律的三短三长求救声，证明老庄主仍活着被困在地下。',
      keyClue: false
    }
  ],
  itemPool: [
    {
      id: 'sm-lantern',
      name: '防风煤油灯',
      desc: '照亮昏暗密道与酒窖，搜证观察更清晰',
      consumable: false
    },
    {
      id: 'sm-lockpick',
      name: '精密开锁工具',
      desc: '无声开启书房门锁或药箱暗格',
      consumable: false
    },
    {
      id: 'sm-firstaid',
      name: '山庄急救箱',
      desc: '处理外伤恢复 3 点 HP，可救醒昏迷者',
      consumable: true
    },
    {
      id: 'sm-brandy',
      name: '陈年白兰地',
      desc: '驱寒壮胆，恢复 2 点 SAN 或用于套话',
      consumable: true
    },
    {
      id: 'sm-magnifier',
      name: '法证放大镜',
      desc: '辨别血迹真伪与锁孔划痕（观察检定 +1）',
      consumable: false
    },
    { id: 'sm-rope', name: '登山防滑绳', desc: '应对风雪湿滑或制服嫌疑人', consumable: false }
  ],
  winCondition:
    '集齐密道、麻醉剂与遗嘱等关键证据，在大厅识破管家与家庭医生的合谋，并安全救出地下酒窖中的老庄主。',
  roleTemplates: [
    {
      id: 'role-manor-detective',
      name: '私家侦探',
      tagline: '敏锐如鹰，不放过任何一处物理痕迹',
      stats: { body: 2, observe: 4, social: 2, nerve: 2 },
      talentName: '现场还原',
      talentDesc: '勘查密室门窗、痕迹与机关时观察更具优势',
      startingItemIds: ['sm-magnifier', 'sm-lantern']
    },
    {
      id: 'role-manor-lawyer',
      name: '遗产律师',
      tagline: '逻辑缜密，擅长当庭质询拆穿伪证',
      stats: { body: 1, observe: 3, social: 4, nerve: 2 },
      talentName: '交叉盘问',
      talentDesc: '向 NPC 施压或对质口供矛盾时交涉极具杀伤力',
      startingItemIds: ['sm-brandy', 'sm-lantern']
    },
    {
      id: 'role-manor-forensic',
      name: '法医顾问',
      tagline: '习惯用检验结果说话，冷静面对血迹与毒物',
      stats: { body: 2, observe: 3, social: 1, nerve: 4 },
      talentName: '毒理鉴别',
      talentDesc: '检验血迹、药瓶与酒液异常时一眼识破伪造',
      startingItemIds: ['sm-firstaid', 'sm-magnifier']
    },
    {
      id: 'role-manor-hunter',
      name: '雪山向导',
      tagline: '体格强健，在极端暴风雪中行动自如',
      stats: { body: 4, observe: 2, social: 1, nerve: 3 },
      talentName: '雪地追踪',
      talentDesc: '破门、搏斗与室外风雪行动中优势显著',
      startingItemIds: ['sm-rope', 'sm-lantern']
    },
    {
      id: 'role-manor-locksmith',
      name: '古董修复师',
      tagline: '精通百年老宅暗格、机械锁与机关结构',
      stats: { body: 2, observe: 3, social: 2, nerve: 3 },
      talentName: '巧手解机',
      talentDesc: '撬锁、拆解机关与寻找夹层时得心应手',
      startingItemIds: ['sm-lockpick', 'sm-lantern']
    },
    {
      id: 'role-manor-journalist',
      name: '八卦专栏作家',
      tagline: '深谙豪门秘辛，最会挑拨嫌疑人互相揭短',
      stats: { body: 1, observe: 3, social: 3, nerve: 3 },
      talentName: '借刀套话',
      talentDesc: '利用社交话术诱导 NPC 吐露隐藏关系',
      startingItemIds: ['sm-brandy', 'sm-lockpick']
    },
    {
      id: 'role-manor-bodyguard',
      name: '退休贴身保镖',
      tagline: '警惕性拉满，总能提前察觉偷袭与陷阱',
      stats: { body: 3, observe: 2, social: 2, nerve: 3 },
      talentName: '贴身护卫',
      talentDesc: '面对突袭与保护队友时反应迅猛',
      startingItemIds: ['sm-firstaid', 'sm-rope']
    }
  ]
};
