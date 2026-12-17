# @xigames/web — 模块导航

> 按需读取，用于快速定位前端页面、路由、公共组件、游戏视图与样式入口

## 架构与目录结构

入口 `src/main.tsx` 挂载 [src/App.tsx](src/App.tsx) 与全局样式 [src/styles/index.css](src/styles/index.css)，房间内通过 Socket.IO 接收服务端裁剪后的 `RoomPublicSnapshot` 并渲染对应游戏视图：

```text
apps/web/src/
├── main.tsx          # React 19 挂载入口
├── App.tsx           # BrowserRouter 路由表（含 /admin 嵌套路由）
├── pages/            # 首页、邀请入房、对局房与 admin/ 控制台页面
├── games/            # 14 款内置游戏交互视图（*View.tsx）
├── components/       # 跨页面/跨游戏复用的 UI 与防窥组件
├── lib/              # HTTP 客户端、Socket.IO 封装、localStorage 读写
├── stores/           # Zustand 全局状态（siteStore.ts / audioStore.ts / sceneStore.ts / avatarStore.ts）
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
| /room/:roomId | [src/pages/RoomPage.tsx](src/pages/RoomPage.tsx) | 大厅准备、房主控制面板（含允许游客、房间密码与公屏投屏入口）、断线重连与游戏视图分发 |
| /screen/:code、/room/:roomId/screen | [src/pages/PublicScreenPage.tsx](src/pages/PublicScreenPage.tsx) | 电视/平板聚会公屏（免入座只读大屏、大厅扫码舞台、全屏与音频公放接管、全 14 款游戏公屏视图分发） |

## 公共组件清单（`src/components/`）

| 组件 | 路径 | 用途 |
| ---- | ---- | ---- |
| `ui` 基础原语 | [src/components/ui/index.ts](src/components/ui/index.ts) | 暖木酒馆桌游基础原语（`Button`、`Badge`、`SectionHeader`、`SegmentedTabs`、`Switch`、`StickyActionDock`） |
| `game` 对局舞台套件 | [src/components/game/index.ts](src/components/game/index.ts) | 游戏公共对局舞台组件（`PhaseHeader` 阶段步骤条、`WaitingPlayersBar` 待操作点名条、`HostStageBar` 房主控场条、`PodiumLeaderboard` 终局领奖台） |
| `SecretCard` | [src/components/SecretCard.tsx](src/components/SecretCard.tsx) | 加密遮罩底牌（移动端长按查看、松手隐藏） |
| `ConsentUnlockGate` | [src/components/ConsentUnlockGate.tsx](src/components/ConsentUnlockGate.tsx) | 双人高尺度共识长按解锁与私密禁区标签屏蔽门禁组件 |
| `DynamicConfigForm` | [src/components/DynamicConfigForm.tsx](src/components/DynamicConfigForm.tsx) | 按 `GameConfigField[]` 渲染游戏配置表单 |
| `GamePicker` | [src/components/GamePicker.tsx](src/components/GamePicker.tsx) | 分类/人数/AI 筛选、4 档排序、房内可玩优先与卡片/紧凑列表切换选择器 |
| `ModalSheet` | [src/components/ModalSheet.tsx](src/components/ModalSheet.tsx) | 响应式弹窗容器（竖屏底部抽屉、横屏与桌面端居中弹层，集成引用计数滚动锁与焦点陷阱） |
| `CopyFallbackModal` | [src/components/CopyFallbackModal.tsx](src/components/CopyFallbackModal.tsx) | 微信/HTTP 环境自动复制失败时的长按手动复制兜底弹层 |
| `UserAvatar` | [src/components/UserAvatar.tsx](src/components/UserAvatar.tsx) | 用户头像展示组件（支持自定义 JPEG 头像与表情兜底） |
| `QrInviteModal` | [src/components/QrInviteModal.tsx](src/components/QrInviteModal.tsx) | 邀请短链复制（带兜底弹窗）与二维码弹窗 |
| `PublicScreenModal` | [src/components/PublicScreenModal.tsx](src/components/PublicScreenModal.tsx) | 房主端聚会公屏直连二维码/短链弹窗与公屏令牌重置 |
| `ShareReportModal` | [src/components/ShareReportModal.tsx](src/components/ShareReportModal.tsx) | 生成与管理战报分享短链弹窗（支持聚会场次细粒度公开范围预览） |
| `StatsBoardSection` | [src/components/StatsBoardSection.tsx](src/components/StatsBoardSection.tsx) | 熟人圈战绩总榜与 4 项趣味成就展示组件 |
| `PartyQueuePanel` | [src/components/PartyQueuePanel.tsx](src/components/PartyQueuePanel.tsx) | 聚会模式队列编排、六套可编辑预设、人数适配替代与结算页衔接条 |
| `PartyReportSection` | [src/components/PartyReportSection.tsx](src/components/PartyReportSection.tsx) | 今晚聚会战报场次列表、七大趣味称号、AI/模板总结与暖木风海报导出（`src/lib/partyPoster.ts`） |
| `AudioControlButton` | [src/components/AudioControlButton.tsx](src/components/AudioControlButton.tsx) | 房内本机公放语音与音效开关及音量/试听抽屉（默认静音防重音） |
| `StealthLoginView` | [src/components/StealthLoginView.tsx](src/components/StealthLoginView.tsx) | 隐藏站点模式下的极简无信息登录界面 |
| `FingerChooserPanel` | [src/components/FingerChooserPanel.tsx](src/components/FingerChooserPanel.tsx) | 多指触摸抽签面板（聚会工具箱使用） |
| `LuckyWheel` | [src/components/LuckyWheel.tsx](src/components/LuckyWheel.tsx) | 幸运转盘组件（聚会工具箱使用） |
| `ErrorBoundary` | [src/components/ErrorBoundary.tsx](src/components/ErrorBoundary.tsx) | 全局与游戏级错误边界兜底组件 |
| `CountdownBadge` | [src/components/CountdownBadge.tsx](src/components/CountdownBadge.tsx) | 独立倒计时徽章组件（避免触发游戏大组件整页重渲染） |
| `PenaltyDrawCard` | [src/components/PenaltyDrawCard.tsx](src/components/PenaltyDrawCard.tsx) | 统一惩罚池交互卡片（支持换题、非饮酒替代、改抽原位真心话、确认与跳过，供工具箱/数字炸弹/真心话复用） |
| `RecordResultSnippet` | [src/components/RecordResultSnippet.tsx](src/components/RecordResultSnippet.tsx) | 对局结果摘要渲染组件（供后台记录与公开分享页复用） |
| `FakeArtistArtwork` | [src/components/FakeArtistArtwork.tsx](src/components/FakeArtistArtwork.tsx) | 《卧底画画》矢量画作渲染、单步/逐笔回放与暖木风 PNG 海报导出组件 |
| `AdminAiConfigSection` | [src/components/AdminAiConfigSection.tsx](src/components/AdminAiConfigSection.tsx) | 后台 AI 多渠道/多模型池配置面板（支持 ENV 只读启停/排序、自定义渠道与模型 CRUD、JSON 推理参数、手动/自动择优切换与连通性探测） |
| `AmbientSceneBackdrop` | [src/components/AmbientSceneBackdrop.tsx](src/components/AmbientSceneBackdrop.tsx) | 全局暖木桌游场景氛围层（动态光晕、纸纹肌理、暗角与漂浮光尘粒子，支持按游戏/阶段自动切换氛围，隐藏站点模式下自动静默） |
| `CelebrationBurst` | [src/components/CelebrationBurst.tsx](src/components/CelebrationBurst.tsx) | 轻量 Canvas 结算庆祝礼花与光屑特效（对局进入结算阶段时触发） |
| `GameCoverBanner` | [src/components/GameCoverBanner.tsx](src/components/GameCoverBanner.tsx) | 统一的游戏封面插画画幅组件（含暖光渐变叠层、场景标签、AI 徽章与加载兜底） |
| `BrandLogo` | [src/components/BrandLogo.tsx](src/components/BrandLogo.tsx) | 暖木桌游立体宝盒品牌 Logo 组件（支持 `badge` 深胡桃木圆角底板与 `mark` 透明底图形两种变体） |

## 游戏视图映射（`src/games/`）

| `GameId` | 前端视图 | 领域状态机（`packages/games`） |
| -------- | -------- | ------------------------------ |
| `undercover` | [src/games/UndercoverView.tsx](src/games/UndercoverView.tsx)（发言挑战卡与首轮延后） | `packages/games/src/undercover/index.ts` |
| `one-night-werewolf` | [src/games/OneNightWerewolfView.tsx](src/games/OneNightWerewolfView.tsx) | `packages/games/src/one-night-werewolf/index.ts` |
| `number-bomb` | [src/games/NumberBombView.tsx](src/games/NumberBombView.tsx) | `packages/games/src/number-bomb/index.ts` |
| `truth-or-dare` | [src/games/TruthOrDareView.tsx](src/games/TruthOrDareView.tsx)（抽选模式、本圈进度、升温预览、暂离处理、全员竞猜、选择题与口头补刀、真假回答及积分结算） | `packages/games/src/truth-or-dare/index.ts` |
| `party-toolbox` | [src/games/PartyToolboxView.tsx](src/games/PartyToolboxView.tsx)、[匿名投票](src/games/party-toolbox/AnonymousVotePanel.tsx)、[统一惩罚池](src/games/party-toolbox/PenaltyPoolPanel.tsx)、[双重转盘与饭局事件](src/games/party-toolbox/DualWheelAndEventPanel.tsx)、[快速分组](src/games/party-toolbox/TeamGroupingPanel.tsx) | `packages/games/src/party-toolbox/index.ts` |
| `taboo-head` | [src/games/TabooHeadView.tsx](src/games/TabooHeadView.tsx)（经典生命值、积分畅玩、倒计时和长按查看秘密狩猎任务、陷阱条件与反猜裁定） | `packages/games/src/taboo-head/index.ts` |
| `fake-artist` | [src/games/FakeArtistView.tsx](src/games/FakeArtistView.tsx)（实际词牌与首位保护） | `packages/games/src/fake-artist/index.ts` |
| `wavelength` | [src/games/WavelengthView.tsx](src/games/WavelengthView.tsx)、[你真的了解我吗](src/games/wavelength/KnowMeRound.tsx)、[全桌三观](src/games/wavelength/TableView.tsx)、[默契关系榜](src/games/wavelength/Relationships.tsx)（大厅预览见 [WavelengthPreview](src/games/wavelength/WavelengthPreview.tsx)） | `packages/games/src/wavelength/index.ts` |
| `most-likely` | [src/games/MostLikelyView.tsx](src/games/MostLikelyView.tsx)（匿名投人、票王预测与终局称号榜） | `packages/games/src/most-likely/index.ts` |
| `tall-tales` | [src/games/TallTalesView.tsx](src/games/TallTalesView.tsx)（防窥锁定真假、轮流追问与识破复盘） | `packages/games/src/tall-tales/index.ts` |
| `duo-sync` | [src/games/DuoSyncView.tsx](src/games/DuoSyncView.tsx)（双人盲选、旁观押注与分步揭晓） | `packages/games/src/duo-sync/index.ts` |
| `secret-missions` | [src/games/SecretMissionsView.tsx](src/games/SecretMissionsView.tsx)（防窥秘密任务、过半裁定与定时结算） | `packages/games/src/secret-missions/index.ts` |
| `minority-night` | [src/games/MinorityNightView.tsx](src/games/MinorityNightView.tsx)（二选一表态、少数派预测与双倍计分） | `packages/games/src/minority-night/index.ts` |
| `who-said-it` | [src/games/WhoSaidItView.tsx](src/games/WhoSaidItView.tsx)（匿名短答、服务端打乱与逐条猜作者） | `packages/games/src/who-said-it/index.ts` |

## 基础封装与样式入口

- HTTP 请求：[src/lib/api.ts](src/lib/api.ts)（`api` 对象与 `requestJson`）
- 房间交互：[src/pages/room/useRoomCatalog.ts](src/pages/room/useRoomCatalog.ts)（目录失败重试）、[useLobbyConfig.ts](src/pages/room/useLobbyConfig.ts)（本地参数草稿与保存）、[useRoomCommands.ts](src/pages/room/useRoomCommands.ts)（开局互斥与动作回执）、[RoomGameStage.tsx](src/pages/room/RoomGameStage.tsx)（按玩法分发对局视图）
- 实时连接：[src/lib/socket.ts](src/lib/socket.ts)（`createRoomSocket`、`emitAck`，普通指令默认 20 秒，AI 指令 130 秒，断开连接时取消等待）
- 本地缓存：[src/lib/storage.ts](src/lib/storage.ts)（昵称头像、按房间存储的 `reconnectToken`、最近游戏 ID、音频偏好、选游戏排序与视图偏好）
- 音频与语音引擎：[src/lib/audioEngine.ts](src/lib/audioEngine.ts)（Web Audio 合成音效 + 低音量环境白噪音与语音 Ducking + 预生成 MP3 / Web Speech 混合语音队列）、[src/stores/audioStore.ts](src/stores/audioStore.ts)（本机公放状态管理，会话默认静音）
- 头像与交互工具：[src/lib/avatarImage.ts](src/lib/avatarImage.ts)、[src/lib/avatarCache.ts](src/lib/avatarCache.ts)、[src/lib/clipboard.ts](src/lib/clipboard.ts)、[src/lib/shareReport.ts](src/lib/shareReport.ts)、[src/lib/gameGuides.ts](src/lib/gameGuides.ts)、[src/lib/pwa.ts](src/lib/pwa.ts)、[src/lib/useBodyScrollLock.ts](src/lib/useBodyScrollLock.ts)、[src/lib/useFocusTrap.ts](src/lib/useFocusTrap.ts)
- 站点与场景 Store：[src/stores/siteStore.ts](src/stores/siteStore.ts)（维护登录态与 `hideSite` 状态）、[src/stores/sceneStore.ts](src/stores/sceneStore.ts)（维护场景氛围模式与结算粒子触发）、[src/stores/avatarStore.ts](src/stores/avatarStore.ts)（统一管理自定义头像增量缓存与按需拉取）、[src/lib/gameVisuals.ts](src/lib/gameVisuals.ts)（14 款游戏封面与氛围映射）
- 样式与构建：[src/styles/themes.css](src/styles/themes.css)、[src/styles/index.css](src/styles/index.css)、[vite.config.ts](vite.config.ts)、[public/manifest.webmanifest](public/manifest.webmanifest)

## 常见开发任务

| 任务 | 涉及文件 |
| ---- | -------- |
| 新增游戏前端接入 | `packages/games` 导出与构建 → 新增 `src/games/<Game>View.tsx` → 在 [src/pages/RoomPage.tsx](src/pages/RoomPage.tsx) 分发渲染 → 更新本文件表 |
| 调整暖木桌游视觉变量 | [src/styles/themes.css](src/styles/themes.css) → [src/styles/index.css](src/styles/index.css) |
| 修改建房或控制台流程 | [src/pages/admin/AdminLayout.tsx](src/pages/admin/AdminLayout.tsx)、`AdminRoomsPage.tsx`、`CreateGameSelectPage.tsx`、`CreateRoomConfigPage.tsx` |
| 调整移动端适配与动效 | [src/styles/index.css](src/styles/index.css)、[index.html](index.html)、对应页面与组件 |
