# @xigames/web — 模块导航

> 按需读取，用于快速定位前端页面、路由、公共组件、游戏视图与样式入口

## 架构与目录结构

入口 `src/main.tsx` 挂载 [src/App.tsx](src/App.tsx) 与全局样式 [src/styles/index.css](src/styles/index.css)，房间内通过 Socket.IO 接收服务端裁剪后的 `RoomPublicSnapshot` 并渲染对应游戏视图：

```text
apps/web/src/
├── main.tsx          # React 19 挂载入口
├── App.tsx           # BrowserRouter 路由表（含 /admin 嵌套路由）
├── pages/            # 首页、邀请入房、对局房与 admin/ 控制台页面
├── games/            # 25 款内置游戏交互视图（*View.tsx）
├── components/       # 跨页面/跨游戏复用的 UI 与防窥组件
├── lib/              # HTTP 客户端、Socket.IO 封装、localStorage 读写
├── stores/           # Zustand 全局状态（siteStore.ts / audioStore.ts / sceneStore.ts）
└── styles/           # Tailwind v4 入口、响应式工具类与暖木桌游视觉 Token
```

## 路由映射（`src/App.tsx`）

| 路由 | 页面组件 | 职责 |
| ---- | -------- | ---- |
| / | [src/pages/HomePage.tsx](src/pages/HomePage.tsx) | 欢迎引导与低调进入入口（不展示公开大厅） |
| /admin | [src/pages/admin/AdminLayout.tsx](src/pages/admin/AdminLayout.tsx) | 工作台外壳、登录态守卫、按角色分层的导航栏与 `AdminIndexRedirect` |
| /admin/rooms | [src/pages/admin/AdminRoomsPage.tsx](src/pages/admin/AdminRoomsPage.tsx) | 我的活跃房间（管理员可切全站巡检）与房间解散/进入 |
| /admin/create | [src/pages/admin/CreateGameSelectPage.tsx](src/pages/admin/CreateGameSelectPage.tsx) | 建房第一步：选择游戏 |
| /admin/create/:gameId | [src/pages/admin/CreateRoomConfigPage.tsx](src/pages/admin/CreateRoomConfigPage.tsx) | 建房第二步：房间标题、允许游客开关、房间密码（可随机 6 位数字）、参数配置与创建 |
| /admin/records | [src/pages/admin/GameRecordsPage.tsx](src/pages/admin/GameRecordsPage.tsx) | 游戏对局记录筛选、结果摘要列表与详情复盘弹窗 |
| /admin/profile | [src/pages/admin/ProfilePage.tsx](src/pages/admin/ProfilePage.tsx) | 个人资料展示与自助修改密码（唯一管理员可改资料与密码，普通玩家仅支持修改密码） |
| /admin/users | [src/pages/admin/AdminUsersPage.tsx](src/pages/admin/AdminUsersPage.tsx) | 管理员统一创建、搜索、点击玩家进入编辑弹窗维护昵称与头像（支持中文与图片头像）、启用/禁用、重置密码与删除账号 |
| /admin/settings | [src/pages/admin/AdminSettingsPage.tsx](src/pages/admin/AdminSettingsPage.tsx) | 系统设置（隐藏站点开关、AI 多渠道/多模型池实时配置与沉淀词库统计，仅管理员可见） |
| /j/:code | [src/pages/JoinPage.tsx](src/pages/JoinPage.tsx) | 校验邀请码、输入玩家昵称（不允许游客时匹配已注册玩家）与房间密码、预校验并入房 |
| /s/:code | [src/pages/ShareLandingPage.tsx](src/pages/ShareLandingPage.tsx) | 免登录只读战报分享落地页（展示单局复盘或时段总榜、趣味成就与对局流水） |
| /room/:roomId | [src/pages/RoomPage.tsx](src/pages/RoomPage.tsx) | 大厅准备、房主控制面板（含允许游客与房间密码设置）、断线重连与游戏视图分发 |

## 公共组件清单（`src/components/`）

| 组件 | 路径 | 用途 |
| ---- | ---- | ---- |
| `SecretCard` | [src/components/SecretCard.tsx](src/components/SecretCard.tsx) | 加密遮罩底牌（移动端长按查看、松手隐藏） |
| `ConsentUnlockGate` | [src/components/ConsentUnlockGate.tsx](src/components/ConsentUnlockGate.tsx) | 双人高尺度共识长按解锁与私密禁区标签屏蔽门禁组件 |
| `DynamicConfigForm` | [src/components/DynamicConfigForm.tsx](src/components/DynamicConfigForm.tsx) | 按 `GameConfigField[]` 渲染游戏配置表单 |
| `GamePicker` | [src/components/GamePicker.tsx](src/components/GamePicker.tsx) | 分类/人数/AI 筛选、4 档排序、房内可玩优先与卡片/紧凑列表切换选择器 |
| `ModalSheet` | [src/components/ModalSheet.tsx](src/components/ModalSheet.tsx) | 响应式弹窗容器（竖屏底部抽屉、横屏与桌面端居中弹层，集成引用计数滚动锁与焦点陷阱） |
| `CopyFallbackModal` | [src/components/CopyFallbackModal.tsx](src/components/CopyFallbackModal.tsx) | 微信/HTTP 环境自动复制失败时的长按手动复制兜底弹层 |
| `UserAvatar` | [src/components/UserAvatar.tsx](src/components/UserAvatar.tsx) | 用户头像展示组件（支持自定义 JPEG 头像与表情兜底） |
| `QrInviteModal` | [src/components/QrInviteModal.tsx](src/components/QrInviteModal.tsx) | 邀请短链复制（带兜底弹窗）与二维码弹窗 |
| `ShareReportModal` | [src/components/ShareReportModal.tsx](src/components/ShareReportModal.tsx) | 生成与管理战报分享短链弹窗 |
| `StatsBoardSection` | [src/components/StatsBoardSection.tsx](src/components/StatsBoardSection.tsx) | 熟人圈战绩总榜与 4 项趣味成就展示组件 |
| `AudioControlButton` | [src/components/AudioControlButton.tsx](src/components/AudioControlButton.tsx) | 房内本机公放语音与音效开关及音量/试听抽屉（默认静音防重音） |
| `StealthLoginView` | [src/components/StealthLoginView.tsx](src/components/StealthLoginView.tsx) | 隐藏站点模式下的极简无信息登录界面 |
| `FingerChooserPanel` | [src/components/FingerChooserPanel.tsx](src/components/FingerChooserPanel.tsx) | 多指触摸抽签面板（聚会工具箱使用） |
| `LuckyWheel` | [src/components/LuckyWheel.tsx](src/components/LuckyWheel.tsx) | 幸运转盘组件（聚会工具箱使用） |
| `ErrorBoundary` | [src/components/ErrorBoundary.tsx](src/components/ErrorBoundary.tsx) | 全局与游戏级错误边界兜底组件 |
| `CountdownBadge` | [src/components/CountdownBadge.tsx](src/components/CountdownBadge.tsx) | 独立倒计时徽章组件（避免触发游戏大组件整页重渲染） |
| `RecordResultSnippet` | [src/components/RecordResultSnippet.tsx](src/components/RecordResultSnippet.tsx) | 对局结果摘要渲染组件（供后台记录与公开分享页复用） |
| `FakeArtistArtwork` | [src/components/FakeArtistArtwork.tsx](src/components/FakeArtistArtwork.tsx) | 《卧底画画》矢量画作渲染、单步/逐笔回放与暖木风 PNG 海报导出组件 |
| `AdminAiConfigSection` | [src/components/AdminAiConfigSection.tsx](src/components/AdminAiConfigSection.tsx) | 后台 AI 多渠道/多模型池配置面板（支持 ENV 只读启停/排序、自定义渠道与模型 CRUD、JSON 推理参数、手动/自动择优切换与连通性探测） |
| `AmbientSceneBackdrop` | [src/components/AmbientSceneBackdrop.tsx](src/components/AmbientSceneBackdrop.tsx) | 全局暖木桌游场景氛围层（动态光晕、纸纹肌理、暗角与漂浮光尘粒子，支持按游戏/阶段自动切换氛围，隐藏站点模式下自动静默） |
| `CelebrationBurst` | [src/components/CelebrationBurst.tsx](src/components/CelebrationBurst.tsx) | 轻量 Canvas 结算庆祝礼花与光屑特效（对局进入结算阶段时触发） |
| `GameCoverBanner` | [src/components/GameCoverBanner.tsx](src/components/GameCoverBanner.tsx) | 统一的游戏封面插画画幅组件（含暖光渐变叠层、场景标签、AI 徽章与加载兜底） |
| `BrandLogo` | [src/components/BrandLogo.tsx](src/components/BrandLogo.tsx) | 暖木桌游立体宝盒品牌 Logo 组件（支持 `badge` 深胡桃木圆角底板与 `mark` 透明底图形两种变体） |
| `SplitScreenLayout` | [src/components/SplitScreenLayout.tsx](src/components/SplitScreenLayout.tsx) | 双人线下单机 180° 上下对向分屏布局容器（含中央共享揭晓区与防误触安全间距） |
| `InfiniteScriptScenarioPicker` | [src/components/InfiniteScriptScenarioPicker.tsx](src/components/InfiniteScriptScenarioPicker.tsx) | 无限流剧本预置/自定义 AI 副本工坊选择、长局存档续关与跨局主神称号面板 |

## 游戏视图映射（`src/games/`）

| `GameId` | 前端视图 | 领域状态机（`packages/games`） |
| -------- | -------- | ------------------------------ |
| `undercover` | [src/games/UndercoverView.tsx](src/games/UndercoverView.tsx) | `packages/games/src/undercover/index.ts` |
| `one-night-werewolf` | [src/games/OneNightWerewolfView.tsx](src/games/OneNightWerewolfView.tsx) | `packages/games/src/one-night-werewolf/index.ts` |
| `turtle-soup` | [src/games/TurtleSoupView.tsx](src/games/TurtleSoupView.tsx) | `packages/games/src/turtle-soup/index.ts` |
| `bluff` | [src/games/BluffView.tsx](src/games/BluffView.tsx) | `packages/games/src/bluff/index.ts` |
| `number-bomb` | [src/games/NumberBombView.tsx](src/games/NumberBombView.tsx) | `packages/games/src/number-bomb/index.ts` |
| `truth-or-dare` | [src/games/TruthOrDareView.tsx](src/games/TruthOrDareView.tsx) | `packages/games/src/truth-or-dare/index.ts` |
| `party-toolbox` | [src/games/PartyToolboxView.tsx](src/games/PartyToolboxView.tsx) | `packages/games/src/party-toolbox/index.ts` |
| `taboo-head` | [src/games/TabooHeadView.tsx](src/games/TabooHeadView.tsx) | `packages/games/src/taboo-head/index.ts` |
| `codenames` | [src/games/CodenamesView.tsx](src/games/CodenamesView.tsx) | `packages/games/src/codenames/index.ts` |
| `fake-artist` | [src/games/FakeArtistView.tsx](src/games/FakeArtistView.tsx) | `packages/games/src/fake-artist/index.ts` |
| `draw-chain` | [src/games/DrawChainView.tsx](src/games/DrawChainView.tsx) | `packages/games/src/draw-chain/index.ts` |
| `wavelength` | [src/games/WavelengthView.tsx](src/games/WavelengthView.tsx) | `packages/games/src/wavelength/index.ts` |
| `infinite-script` | [src/games/InfiniteScriptView.tsx](src/games/InfiniteScriptView.tsx) | `packages/games/src/infinite-script/index.ts`（配套 `InfiniteScriptScenarioPicker.tsx` 自定义副本/存档续关/主神称号） |
| `sync-pick` | [src/games/SyncPickView.tsx](src/games/SyncPickView.tsx) | `packages/games/src/sync-pick/index.ts`（支持单机 180° 分屏与双端联机盲选、AI 默契小报告） |
| `duo-cipher` | [src/games/DuoCipherView.tsx](src/games/DuoCipherView.tsx) | `packages/games/src/duo-cipher/index.ts`（4 种木质拆弹机关、背靠背视角隔离与单机记忆接力） |
| `love-auction` | [src/games/LoveAuctionView.tsx](src/games/LoveAuctionView.tsx) | `packages/games/src/love-auction/index.ts`（单机 180° 分屏/双端暗拍、平局加注、自定义券与清单长图导出） |
| `deep-talk` | [src/games/DeepTalkView.tsx](src/games/DeepTalkView.tsx) | `packages/games/src/deep-talk/index.ts`（三层升温抽卡翻面、同屏共享/双端同步、跳过券/反问卡/AI 深挖一问、手写卡与心动收藏海报） |
| `guess-who-duo` | [src/games/GuessWhoDuoView.tsx](src/games/GuessWhoDuoView.tsx) | `packages/games/src/guess-who-duo/index.ts`（16 卡联机 / 12 卡 180° 分屏翻牌推理、长按防窥底牌与 AI 自定义主题牌组） |
| `micro-duels` | [src/games/MicroDuelsView.tsx](src/games/MicroDuelsView.tsx) | `packages/games/src/micro-duels/index.ts`（心跳 5.20s、木灯反应、领地抢点、双指实时/回合弹射冰球与输家夸夸/惩罚卡） |
| `desire-match` | [src/games/DesireMatchView.tsx](src/games/DesireMatchView.tsx) | `packages/games/src/desire-match/index.ts`（双盲三态表态、禁区静默屏蔽、好奇信号筹码、双向共振清单与今晚行动盲盒） |
| `sensory-dice` | [src/games/SensoryDiceView.tsx](src/games/SensoryDiceView.tsx) | `packages/games/src/sensory-dice/index.ts`（线下感官三面骰/线上声控指令骰、氛围温度计自动升温与重掷/反转/升级筹码反制） |
| `tease-hold` | [src/games/TeaseHoldView.tsx](src/games/TeaseHoldView.tsx) | `packages/games/src/tease-hold/index.ts`（限时推拉倒计时、克制守则/危险禁词、私密挑逗战术卡与稳住赌注翻倍） |
| `dare-ladder` | [src/games/DareLadderView.tsx](src/games/DareLadderView.tsx) | `packages/games/src/dare-ladder/index.ts`（5 阶渐进胆小鬼博弈、交替推进/暗标最高阶分屏盲选与第 5 阶双人高能兑现） |
| `flirt-bluff` | [src/games/FlirtBluffView.tsx](src/games/FlirtBluffView.tsx) | `packages/games/src/flirt-bluff/index.ts`（1v1 测谎调情、命运真假底牌隔离、20s 追问盘查与识破反杀补偿） |
| `intimate-board` | [src/games/IntimateBoardView.tsx](src/games/IntimateBoardView.tsx) | `packages/games/src/intimate-board/index.ts`（22 格三幕暖木亲密飞行棋、命运岔路捷径、同格贴贴重合与道具卡抢夺） |

## 基础封装与样式入口

- HTTP 请求：[src/lib/api.ts](src/lib/api.ts)（`api` 对象与 `requestJson`）
- 实时连接：[src/lib/socket.ts](src/lib/socket.ts)（`createRoomSocket`、`emitAck`）
- 本地缓存：[src/lib/storage.ts](src/lib/storage.ts)（昵称头像、按房间存储的 `reconnectToken`、最近游戏 ID、音频偏好、选游戏排序与视图偏好）
- 音频与语音引擎：[src/lib/audioEngine.ts](src/lib/audioEngine.ts)（Web Audio 合成音效 + 低音量环境白噪音与语音 Ducking + 预生成 MP3 / Web Speech 混合语音队列）、[src/stores/audioStore.ts](src/stores/audioStore.ts)（本机公放状态管理，会话默认静音）
- 头像与交互工具：[src/lib/avatarImage.ts](src/lib/avatarImage.ts)、[src/lib/avatarCache.ts](src/lib/avatarCache.ts)、[src/lib/clipboard.ts](src/lib/clipboard.ts)、[src/lib/shareReport.ts](src/lib/shareReport.ts)、[src/lib/gameGuides.ts](src/lib/gameGuides.ts)、[src/lib/pwa.ts](src/lib/pwa.ts)、[src/lib/useBodyScrollLock.ts](src/lib/useBodyScrollLock.ts)、[src/lib/useFocusTrap.ts](src/lib/useFocusTrap.ts)
- 站点与场景 Store：[src/stores/siteStore.ts](src/stores/siteStore.ts)（维护登录态与 `hideSite` 状态）、[src/stores/sceneStore.ts](src/stores/sceneStore.ts)（维护场景氛围模式与结算粒子触发）、[src/lib/gameVisuals.ts](src/lib/gameVisuals.ts)（25 款游戏封面与氛围映射）
- 样式与构建：[src/styles/themes.css](src/styles/themes.css)、[src/styles/index.css](src/styles/index.css)、[vite.config.ts](vite.config.ts)、[public/manifest.webmanifest](public/manifest.webmanifest)

## 常见开发任务

| 任务 | 涉及文件 |
| ---- | -------- |
| 新增游戏前端接入 | `packages/games` 导出与构建 → 新增 `src/games/<Game>View.tsx` → 在 [src/pages/RoomPage.tsx](src/pages/RoomPage.tsx) 分发渲染 → 更新本文件表 |
| 调整暖木桌游视觉变量 | [src/styles/themes.css](src/styles/themes.css) → [src/styles/index.css](src/styles/index.css) |
| 修改建房或控制台流程 | [src/pages/admin/AdminLayout.tsx](src/pages/admin/AdminLayout.tsx)、`AdminRoomsPage.tsx`、`CreateGameSelectPage.tsx`、`CreateRoomConfigPage.tsx` |
| 调整移动端适配与动效 | [src/styles/index.css](src/styles/index.css)、[index.html](index.html)、对应页面与组件 |
