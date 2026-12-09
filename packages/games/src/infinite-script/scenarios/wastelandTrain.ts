import type { ScenarioSkeleton } from '../types.js';

export const WASTELAND_TRAIN_SCENARIO: ScenarioSkeleton = {
  id: 'wasteland-train',
  title: '永夜废土列车',
  genre: '动作求生逃脱',
  openingLocation: '方舟 7 号装甲列车 · 动力中控舱',
  openingTitle: '辐射风暴中的失速狂飙',
  openingHook:
    '载着最后一批幸存者的「方舟 7 号」装甲列车正全速穿越永夜辐射荒原，前方 60 公里即是地堡安全门。刺耳警报突然炸响：主蒸汽反应炉压力骤降，车顶防辐射钢板被成群荒原掠食者撕开缺口，而随车 AI 主脑发来冷酷通告——「若 15 分钟内无法修复冷却阀，将强制甩脱后半截乘客车厢」。',
  openingVoice:
    '方舟 7 号装甲列车遭遇辐射风暴与掠食者袭击，主炉即将失控。请在列车被迫甩厢前抢修核心系统并冲入安全门。',
  openingSuggestedActions: [
    '穿戴防护冲向动力室检查主蒸汽冷却阀故障原因',
    '加固车厢顶部气密闸门，抵御荒原掠食者破窗',
    '骇入或质询随车 AI 主脑，查清为何安全门权限被锁死'
  ],
  ironRules: [
    '无防护暴露在破损车厢外会持续遭受辐射与精神双重侵蚀',
    '电力与冷却液总量有限，必须权衡保卫乘客车厢还是全力冲刺车头',
    '列车驶抵安全门前若未拿到手动覆写密钥，全员将被挡在铁门之外'
  ],
  coreTruth:
    '主炉故障并非意外，而是混在难民中的「铁锈教团」破坏者蓄意拔掉了 3 号冷却芯并藏进货舱暗箱，企图逼迫列车在荒原停下供教团掠夺。随车 AI 主脑的「甩厢协议」底层留有工程师手动覆写接口，只要找回 3 号冷却芯修复动力、并从列车长加密黑匣子取得 4 位覆写码，就能在不断开任何车厢的前提下全员冲入地堡安全门。',
  milestones: [
    { actHint: 2, event: '车顶装甲裂口扩大，荒原掠食者扑入 2 号货舱' },
    { actHint: 4, event: '发现主炉系人为破坏，车厢乘客爆发恐慌与互相指责' },
    { actHint: 6, event: '辐射风暴达到峰值，AI 启动甩厢倒计时，必须抢回冷却芯或硬核覆写' },
    { actHint: 8, event: '地堡安全门已在眼前，面临最终加速撞门与解锁覆写的生死抉择' }
  ],
  cluePool: [
    {
      id: 'wt-sabotage-marks',
      title: '冷却阀人为撬痕',
      content: '冷却芯卡槽边缘有崭新的液压剪痕迹，证明有人在发车后蓄意拔走了 3 号冷却芯。',
      keyClue: true
    },
    {
      id: 'wt-cooling-core',
      title: '货舱暗箱里的 3 号冷却芯',
      content: '被用铅布包裹藏在医疗补给箱底层，装回反应炉即可立刻稳住全车动力。',
      keyClue: true
    },
    {
      id: 'wt-override-code',
      title: '列车长黑匣子覆写码',
      content: '解锁后可强制中止 AI 甩厢协议，并远程开启前方地堡 7 号安全闸门。',
      keyClue: true
    },
    {
      id: 'wt-cult-radio',
      title: '加密荒原信号发报机',
      content: '持续向外发送列车坐标，正是它把荒原掠食者与教团车队引了过来。',
      keyClue: true
    },
    {
      id: 'wt-flare-weakness',
      title: '掠食者生态记录',
      content: '荒原夜行掠食者双目极度畏惧高温镁光与高压蒸汽喷射。',
      keyClue: false
    },
    {
      id: 'wt-vent-shortcut',
      title: '车底检修通道图',
      content: '标注了一条绕过失压 2 号车厢、直通货舱与车头的安全管道。',
      keyClue: false
    },
    {
      id: 'wt-ai-log',
      title: '主脑异常指令日志',
      content: '显示有人在十分钟前用维修员权限屏蔽了货舱监控摄像头。',
      keyClue: false
    },
    {
      id: 'wt-bunker-beacon',
      title: '地堡守军频道应答',
      content: '地堡已收到信号，但要求列车必须在两分钟窗口期内以最高速通过闸门。',
      keyClue: false
    }
  ],
  itemPool: [
    {
      id: 'wt-wrench',
      name: '液压多功能扳手',
      desc: '抢修反应炉阀门或近身击退掠食者（体魄/检修 +1）',
      consumable: false
    },
    {
      id: 'wt-flare',
      name: '镁光信号弹',
      desc: '瞬间致盲并驱退荒原掠食者，保命神器',
      consumable: true
    },
    {
      id: 'wt-medkit',
      name: '抗辐射急救针',
      desc: '清除辐射不适并恢复 3 点 HP，可拉起昏迷队友',
      consumable: true
    },
    {
      id: 'wt-stim',
      name: '神经稳定剂',
      desc: '高压下保持绝对冷静，恢复 2 点 SAN',
      consumable: true
    },
    {
      id: 'wt-decoder',
      name: '终端解码器',
      desc: '破解车厢电子门锁与列车长黑匣子',
      consumable: false
    },
    {
      id: 'wt-welder',
      name: '便携电弧焊枪',
      desc: '封死破损装甲缺口或切开密封货箱',
      consumable: false
    }
  ],
  winCondition:
    '找回 3 号冷却芯修复动力炉、关闭引怪信号机并输入覆写码中止甩厢，带领全车幸存者全速冲入地堡安全门。',
  roleTemplates: [
    {
      id: 'role-train-engineer',
      name: '首席轮机长',
      tagline: '闭着眼都能摸清方舟 7 号每一根蒸汽管',
      stats: { body: 3, observe: 3, social: 1, nerve: 3 },
      talentName: '紧急抢修',
      talentDesc: '维修主炉、电路与机械装置时效率倍增',
      startingItemIds: ['wt-wrench', 'wt-welder']
    },
    {
      id: 'role-train-hacker',
      name: '义体骇客',
      tagline: '能在断电警报中十秒攻破随车 AI 防火墙',
      stats: { body: 1, observe: 4, social: 2, nerve: 3 },
      talentName: '协议覆写',
      talentDesc: '破解终端、黑匣子与信号追踪时极具优势',
      startingItemIds: ['wt-decoder', 'wt-stim']
    },
    {
      id: 'role-train-mercenary',
      name: '荒原护卫队长',
      tagline: '身经百战，专治各种不服与变异掠食者',
      stats: { body: 4, observe: 2, social: 1, nerve: 3 },
      talentName: '火力压制',
      talentDesc: '正面迎击掠食者与阻挡破窗威胁时极具统治力',
      startingItemIds: ['wt-flare', 'wt-wrench']
    },
    {
      id: 'role-train-medic',
      name: '随车军医',
      tagline: '在剧烈颠簸的车厢里也能精准推注抗辐射针',
      stats: { body: 2, observe: 2, social: 3, nerve: 3 },
      talentName: '辐射清创',
      talentDesc: '救治伤员与稳住恐慌乘客时表现卓越',
      startingItemIds: ['wt-medkit', 'wt-stim']
    },
    {
      id: 'role-train-captain',
      name: '候补列车长',
      tagline: '威望极高，能迅速组织混乱人群协同作业',
      stats: { body: 2, observe: 2, social: 4, nerve: 2 },
      talentName: '铁腕调度',
      talentDesc: '安抚乘客、盘问破坏者与交涉地堡守军时极具说服力',
      startingItemIds: ['wt-decoder', 'wt-flare']
    },
    {
      id: 'role-train-scout',
      name: '废土拾荒猎人',
      tagline: '对辐射风向与掠食者习性了如指掌',
      stats: { body: 3, observe: 3, social: 2, nerve: 2 },
      talentName: '危境嗅觉',
      talentDesc: '在货舱搜寻暗格、追踪破坏者痕迹时敏锐异常',
      startingItemIds: ['wt-welder', 'wt-flare']
    },
    {
      id: 'role-train-veteran',
      name: '核爆老兵',
      tagline: '见过最黑的永夜，生死关头心跳永不超八十',
      stats: { body: 3, observe: 2, social: 1, nerve: 4 },
      talentName: '钢铁神经',
      talentDesc: '直面辐射风暴与极端恐慌环境时几乎不受动摇',
      startingItemIds: ['wt-medkit', 'wt-wrench']
    }
  ]
};
