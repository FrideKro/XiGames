import type { ScenarioSkeleton } from '../types.js';

export const SUBWAY_404_SCENARIO: ScenarioSkeleton = {
  id: 'subway-404',
  title: '末班 404 号地铁',
  genre: '中式规则怪谈',
  openingLocation: '404 号列车 · 3 号车厢',
  openingTitle: '零点停靠的幽灵列车',
  openingHook:
    '深夜 23:58，你们各自刷卡登上末班地铁，却在列车驶入隧道后发现所有站名灯牌同时熄灭，车厢电子屏跳出刺眼的红字：「404 号专列已发车，下一站：终点」。车门紧锁，头顶广播传来失真的女声，而座位扶手下压着一张泛黄的《乘客须知》，上面的条款竟与广播内容处处矛盾。',
  openingVoice:
    '末班地铁已驶入 404 号未知区间，广播与纸质乘客守则互相矛盾。请小心辨别真伪，在列车彻底失控前找到生路。',
  openingSuggestedActions: [
    '仔细核对座位下的纸质《乘客须知》与车厢广播差异',
    '透过连接门观察 2 号与 4 号车厢里的异常乘客',
    '检查车厢紧急制动阀与角落遗留的黑色公文包'
  ],
  ironRules: [
    '广播与纸质守则冲突时，红灯亮起期间切勿直视车窗倒影',
    '面对穿无工号制服的乘务员点名，无有效纸质车票绝不可应答',
    '在单节车厢停留过久将加速畸变，需在危机满格前抵达驾驶室或真出口'
  ],
  coreTruth:
    '404 号列车是十年前一次隧道塌方事故残留的执念回环。车厢广播已被事故中失职的调度员执念污染，专门诱导乘客拉下假紧急制动阀或走入无灯车厢；真正的出口藏在 1 号驾驶室的手动切换闸，但必须集齐「泛黄乘车票根」「旧线路图」并输入真实事故日期（0419）才能切回现世轨道。',
  milestones: [
    { actHint: 2, event: '车厢灯光首次转红，无工号乘务员开始巡检并向乘客索要车票' },
    { actHint: 4, event: '列车临时停靠一座无名废弃站台，站台广播诱骗众人下车' },
    { actHint: 6, event: '车尾 5 号车厢开始被黑雾吞噬，必须向 1 号驾驶室突围' },
    { actHint: 8, event: '抵达驾驶室门口，面临真假控制闸与事故密码的终局抉择' }
  ],
  cluePool: [
    {
      id: 'c-rule-note',
      title: '被划掉的纸质守则',
      content: '第 4 条被红笔反复涂改，背面写着：「广播是假的，只有蓝灯下穿有工号制服的人可信」。',
      keyClue: true
    },
    {
      id: 'c-old-ticket',
      title: '泛黄纸质车票',
      content: '印着十年前 4 月 19 日的旧版单程票，背面盖有「1 号驾驶室准入」钢印。',
      keyClue: true
    },
    {
      id: 'c-dispatch-log',
      title: '调度员值班残页',
      content: '记录着 04:19 隧道塌方时调度员误锁 1 号换轨闸，导致整列末班车滞留地下。',
      keyClue: true
    },
    {
      id: 'c-route-map',
      title: '旧版手绘线路图',
      content: '标出了 404 支线与现世主线的唯一岔道口，必须在驾驶室手动扳动绿色换轨杆。',
      keyClue: true
    },
    {
      id: 'c-window-shadow',
      title: '车窗反光异常',
      content: '红灯闪烁时，车窗里的倒影比真人慢半拍，且会模仿最近一名说话者的口型。',
      keyClue: false
    },
    {
      id: 'c-fake-brake',
      title: '生锈的紧急制动阀',
      content: '拉手内侧缠满黑发，一旦拉下不会停车，反而会直接将危机推向失控。',
      keyClue: false
    },
    {
      id: 'c-driver-badge',
      title: '裂开的司机工牌',
      content: '工号 0419，照片里的老司机在背面留言：「别下无名站台，那里没有出口」。',
      keyClue: false
    },
    {
      id: 'c-phone-draft',
      title: '未发出的求救草稿',
      content: '前一位轮回者留下的手机备忘录，提到乘务员极度畏惧强光直射双眼。',
      keyClue: false
    }
  ],
  itemPool: [
    {
      id: 'it-flashlight',
      name: '强光手电',
      desc: '可驱散黑雾并短暂震慑无工号乘务员',
      consumable: false
    },
    {
      id: 'it-firstaid',
      name: '便携急救包',
      desc: '为自己或队友恢复 3 点 HP，可拉起濒死队友',
      consumable: true
    },
    { id: 'it-sedative', name: '薄荷镇静喷雾', desc: '稳定心神，恢复 2 点 SAN', consumable: true },
    {
      id: 'it-crowbar',
      name: '检修撬棍',
      desc: '撬开卡死的车厢连接门或配电箱（体魄检定 +1）',
      consumable: false
    },
    {
      id: 'it-ticket-stub',
      name: '备用旧车票',
      desc: '应付一次乘务员查票，避免触发规则惩罚',
      consumable: true
    },
    {
      id: 'it-earplug',
      name: '降噪耳塞',
      desc: '隔绝污染广播干扰（胆识检定 +1）',
      consumable: false
    }
  ],
  winCondition:
    '小队抵达 1 号驾驶室，识破污染广播与假制动阀，利用旧车票或事故日期 0419 成功扳动绿色换轨杆驶回现世站点。',
  roleTemplates: [
    {
      id: 'role-subway-inspector',
      name: '夜班检修工',
      tagline: '熟悉老旧地铁电路与机械闸门',
      stats: { body: 3, observe: 3, social: 1, nerve: 3 },
      talentName: '机械直觉',
      talentDesc: '检查车厢机关、电路或撬门时检定更容易成功',
      startingItemIds: ['it-crowbar', 'it-flashlight']
    },
    {
      id: 'role-subway-doctor',
      name: '值班急诊医',
      tagline: '冷静克制，总能在慌乱中稳住伤员',
      stats: { body: 2, observe: 3, social: 2, nerve: 3 },
      talentName: '战地急救',
      talentDesc: '救治濒死或受伤队友时额外稳定对方情绪',
      startingItemIds: ['it-firstaid', 'it-sedative']
    },
    {
      id: 'role-subway-reporter',
      name: '都市调查记者',
      tagline: '擅长翻找旧档与套取异常者话术漏洞',
      stats: { body: 1, observe: 4, social: 3, nerve: 2 },
      talentName: '敏锐取证',
      talentDesc: '搜寻文档与文字守则矛盾时极易发现隐藏线索',
      startingItemIds: ['it-flashlight', 'it-earplug']
    },
    {
      id: 'role-subway-guard',
      name: '退伍地铁保安',
      tagline: '身手矫健，习惯替身旁人挡在最前面',
      stats: { body: 4, observe: 2, social: 1, nerve: 3 },
      talentName: '硬扛阻挡',
      talentDesc: '面对物理威胁与突围破门时具备极强压制力',
      startingItemIds: ['it-crowbar', 'it-firstaid']
    },
    {
      id: 'role-subway-counselor',
      name: '心理咨询师',
      tagline: '看穿谎言与执念，善于安抚崩溃边缘的人',
      stats: { body: 1, observe: 2, social: 4, nerve: 3 },
      talentName: '理性锚点',
      talentDesc: '与执念体周旋或安抚队友时交涉更具说服力',
      startingItemIds: ['it-sedative', 'it-earplug']
    },
    {
      id: 'role-subway-commuter',
      name: '老牌通勤客',
      tagline: '坐了十年末班车，对异常站台有微妙第六感',
      stats: { body: 2, observe: 3, social: 3, nerve: 2 },
      talentName: '熟门熟路',
      talentDesc: '辨认线路异常与应付查票时游刃有余',
      startingItemIds: ['it-ticket-stub', 'it-flashlight']
    },
    {
      id: 'role-subway-occultist',
      name: '民俗档案员',
      tagline: '研究都市怪谈多年，直面诡异从不眨眼',
      stats: { body: 1, observe: 3, social: 2, nerve: 4 },
      talentName: '怪谈免疫',
      talentDesc: '直面规则反噬与精神污染时具备极高胆识抗性',
      startingItemIds: ['it-ticket-stub', 'it-sedative']
    }
  ]
};
