# @xigames/web — 模块导航

> 按需读取，用于定位页面、路由、组件、视图与样式入口

## 架构与目录结构

入口 `src/main.tsx` 挂载 [src/App.tsx](src/App.tsx) 与 [src/styles/index.css](src/styles/index.css)，房间内经 Socket.IO 接收裁剪快照并渲染视图。`apps/web/src/`：`apps/web/src/pages/`（含 admin）、`apps/web/src/games/`（14 款 `*View.tsx` 与 `apps/web/src/games/screen/`）、`apps/web/src/components/`、`apps/web/src/lib/`、`apps/web/src/stores/`、`apps/web/src/styles/`。

## 路由映射（`src/App.tsx`）

| 路由 | 页面组件 | 职责 |
| ---- | -------- | ---- |
| `/` | [HomePage.tsx](src/pages/HomePage.tsx) | 欢迎引导与低调入口（无公开大厅；隐藏站点显示 `StealthLoginView`） |
| `/admin` | [AdminLayout.tsx](src/pages/admin/AdminLayout.tsx) | 工作台外壳、登录守卫、角色导航与 `AdminIndexRedirect` |
| `/admin/rooms` | [AdminRoomsPage.tsx](src/pages/admin/AdminRoomsPage.tsx) | 活跃房间（管理员可切全站）与解散/进入 |
| `/admin/create`、`/admin/create/:gameId` | [CreateGameSelectPage.tsx](src/pages/admin/CreateGameSelectPage.tsx)、[CreateRoomConfigPage.tsx](src/pages/admin/CreateRoomConfigPage.tsx) | 选游戏、标题/游客/密码/参数与创建 |
| `/admin/records` | [GameRecordsPage.tsx](src/pages/admin/GameRecordsPage.tsx) | 记录筛选、摘要与复盘弹窗 |
| `/admin/profile` | [ProfilePage.tsx](src/pages/admin/ProfilePage.tsx) | 个人资料与改密（管理员改资料，玩家仅改密） |
| `/admin/users` | [AdminUsersPage.tsx](src/pages/admin/AdminUsersPage.tsx) | 创建/搜索/维护头像/启停/重置/删除 |
| `/admin/settings` | [AdminSettingsPage.tsx](src/pages/admin/AdminSettingsPage.tsx) | 隐藏站点、AI 渠道/模型池与词库 |
| `/j/:code` | [JoinPage.tsx](src/pages/JoinPage.tsx) | 邀请码、昵称与密码预校验并入房 |
| `/s/:code` | [ShareLandingPage.tsx](src/pages/ShareLandingPage.tsx) | 免登录只读战报分享页 |
| `/room/:roomId` | [RoomPage.tsx](src/pages/RoomPage.tsx) | 大厅、房主控场、重连与 `RoomGameStage` 分发 |
| `/screen/:code`、`/room/:roomId/screen` | [PublicScreenPage.tsx](src/pages/PublicScreenPage.tsx) | 免入座只读公屏、全屏音频与 14 款分发 |

## 公共组件清单（`src/components/`）

| 组件 | 路径 | 用途 |
| ---- | ---- | ---- |
| `ui` / `game` | [ui/index.ts](src/components/ui/index.ts)、[game/index.ts](src/components/game/index.ts) | 原语与对局舞台（`PhaseHeader`/`WaitingPlayersBar`/`HostStageBar`/`PodiumLeaderboard`） |
| 防窥与门禁 | [SecretCard.tsx](src/components/SecretCard.tsx)、[ConsentUnlockGate.tsx](src/components/ConsentUnlockGate.tsx) | 长按底牌与共识/禁区门禁 |
| 配置与选择 | [DynamicConfigForm.tsx](src/components/DynamicConfigForm.tsx)、[GamePicker.tsx](src/components/GamePicker.tsx)、[GameCoverBanner.tsx](src/components/GameCoverBanner.tsx) | 配置表单、选择器与封面 |
| 弹窗与分享 | [ModalSheet.tsx](src/components/ModalSheet.tsx)、[CopyFallbackModal.tsx](src/components/CopyFallbackModal.tsx)、[QrInviteModal.tsx](src/components/QrInviteModal.tsx)、[PublicScreenModal.tsx](src/components/PublicScreenModal.tsx)、[ShareReportModal.tsx](src/components/ShareReportModal.tsx) | 弹窗、复制兜底、邀请码、公屏与分享 |
| 聚会与惩罚 | [PartyQueuePanel.tsx](src/components/PartyQueuePanel.tsx)、[PartyReportSection.tsx](src/components/PartyReportSection.tsx)、[PenaltyDrawCard.tsx](src/components/PenaltyDrawCard.tsx)、[StagePenaltySection.tsx](src/components/game/StagePenaltySection.tsx)、[CustomPromptSubmitSheet.tsx](src/components/game/CustomPromptSubmitSheet.tsx)、[StatsBoardSection.tsx](src/components/StatsBoardSection.tsx)、[RecordResultSnippet.tsx](src/components/RecordResultSnippet.tsx) | 队列/战报、统一惩罚池与全站 11 款玩法通用惩罚联动、匿名塞内梗题抽屉、总榜与摘要 |
| 音频与交互 | [AudioControlButton.tsx](src/components/AudioControlButton.tsx)、[FingerChooserPanel.tsx](src/components/FingerChooserPanel.tsx)、[LuckyWheel.tsx](src/components/LuckyWheel.tsx)、[CountdownBadge.tsx](src/components/CountdownBadge.tsx)、[UserAvatar.tsx](src/components/UserAvatar.tsx) | 语音、抽签、转盘、倒计时与头像 |
| 品牌与氛围 | [BrandLogo.tsx](src/components/BrandLogo.tsx)、[GameIcons.tsx](src/components/GameIcons.tsx)、[TabletopAvatarSvg.tsx](src/components/TabletopAvatarSvg.tsx)、[AmbientSceneBackdrop.tsx](src/components/AmbientSceneBackdrop.tsx)、[CelebrationBurst.tsx](src/components/CelebrationBurst.tsx)、[ErrorBoundary.tsx](src/components/ErrorBoundary.tsx)、[StealthLoginView.tsx](src/components/StealthLoginView.tsx)、[FakeArtistArtwork.tsx](src/components/FakeArtistArtwork.tsx) | Logo、游戏纹章/空状态插画、棋子徽章头像、氛围与礼花 |
| 后台 AI 配置 | [AdminAiConfigSection.tsx](src/components/AdminAiConfigSection.tsx) | 渠道/模型池、ENV 节点与探测 |

## 游戏视图映射（`src/games/`）

> 状态机在 `packages/games/src/<GameId>/index.ts`；主视图 `src/games/<Name>View.tsx`

| `GameId` | 前端视图 | 关键补充 |
| -------- | -------- | -------- |
| `undercover` | [UndercoverView.tsx](src/games/UndercoverView.tsx) | 发言挑战卡与延后 |
| `one-night-werewolf` | [OneNightWerewolfView.tsx](src/games/OneNightWerewolfView.tsx) | 夜晚编排与复盘 |
| `number-bomb` | [NumberBombView.tsx](src/games/NumberBombView.tsx) | 按轮报数 |
| `truth-or-dare` | [TruthOrDareView.tsx](src/games/TruthOrDareView.tsx) | 抽选/升温/竞猜/补刀/真假 |
| `party-toolbox` | [PartyToolboxView.tsx](src/games/PartyToolboxView.tsx) | [投票](src/games/party-toolbox/AnonymousVotePanel.tsx)、[惩罚池](src/games/party-toolbox/PenaltyPoolPanel.tsx)、[转盘](src/games/party-toolbox/DualWheelAndEventPanel.tsx)、[分组](src/games/party-toolbox/TeamGroupingPanel.tsx) |
| `taboo-head` | [TabooHeadView.tsx](src/games/TabooHeadView.tsx) | 经典/积分、狩猎、陷阱与反猜 |
| `fake-artist` | [FakeArtistView.tsx](src/games/FakeArtistView.tsx) | 画作回放与海报 |
| `wavelength` | [WavelengthView.tsx](src/games/WavelengthView.tsx) | [KnowMe](src/games/wavelength/KnowMeRound.tsx)、[Table](src/games/wavelength/TableView.tsx)、[Relations](src/games/wavelength/Relationships.tsx) |
| `most-likely` | [MostLikelyView.tsx](src/games/MostLikelyView.tsx) | 匿名投人与票王 |
| `tall-tales` | [TallTalesView.tsx](src/games/TallTalesView.tsx) | 防窥真假与追问 |
| `duo-sync` | [DuoSyncView.tsx](src/games/DuoSyncView.tsx) | 双人盲选与押注 |
| `secret-missions` | [SecretMissionsView.tsx](src/games/SecretMissionsView.tsx) | 防窥任务与过半裁定 |
| `minority-night` | [MinorityNightView.tsx](src/games/MinorityNightView.tsx) | 少数派预测与计分 |
| `who-said-it` | [WhoSaidItView.tsx](src/games/WhoSaidItView.tsx) | 匿名短答与猜作者 |

公屏大屏视图：[ScreenGameStage.tsx](src/games/screen/ScreenGameStage.tsx) 分发 14 款大屏视图（`*ScreenView.tsx` / `PrivacyShieldScreenViews.tsx`），复用 `ScreenPrimitives.tsx` 与 `usePublicScreenAudio.ts` 并执行隐私护盾裁剪

## 基础封装与样式入口

- 房间与网络：`src/pages/room/`（`useRoomCatalog.ts`、`useLobbyConfig.ts`、`useRoomCommands.ts`、`RoomGameStage.tsx`）、`src/lib/api.ts`、`socket.ts`、`stream.ts`
- 缓存与分享：`src/lib/storage.ts`、`shareReport.ts`、`partyPoster.ts`、`clipboard.ts`、`haptics.ts`、`pwa.ts`
- 音频与头像：`src/lib/audioEngine.ts`、`src/stores/audioStore.ts`、`src/lib/avatarImage.ts`、`avatarCache.ts`、`src/stores/avatarStore.ts`
- 站点与样式：`src/stores/siteStore.ts`、`sceneStore.ts`、`src/lib/gameVisuals.ts`、`gameGuides.ts`、`useBodyScrollLock.ts`、`useFocusTrap.ts`、`src/styles/themes.css`、`index.css`、`vite.config.ts`、`public/manifest.webmanifest`

## 常见开发任务

| 任务 | 涉及文件 |
| ---- | -------- |
| 新增游戏前端接入 | `packages/games` 构建 → 新增 `src/games/<Game>View.tsx` → 在 `src/pages/room/RoomGameStage.tsx` 与 `src/games/screen/` 分发 → 更新本文件 |
| 调整暖木视觉变量 | `src/styles/themes.css` → `src/styles/index.css` |
| 修改建房/控制台流程 | `src/pages/admin/` 下 `AdminLayout.tsx`、`AdminRoomsPage.tsx`、`CreateGameSelectPage.tsx`、`CreateRoomConfigPage.tsx` |
| 调整移动端适配 | `src/styles/index.css`、`index.html`、对应页面与组件 |
