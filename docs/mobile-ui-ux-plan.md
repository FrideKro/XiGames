# 移动端（竖屏 + 横屏）UI/UX 优化实施方案

本文档整合前期全站审查与静态规范核查结果，将 `@xigames/web` 面向手机竖屏单手操作与横屏矮视口（`short-landscape`，`max-height: 520px`）的 UI/UX 优化拆分为 7 个可独立验证、小步提交的阶段，避免单次大批量改动引发回归风险

---

## 一、全局规范红线与核查基线

### 1. 必须严守的前端约束
- **中文排版与字重**：禁止使用小于 `12px` 的字号（禁止 `text-[10px]` / `text-[11px]`、SVG `fontSize < 12`）与任何加粗字重（禁止 `font-medium` / `font-semibold` / `font-bold` / `font-extrabold` / `font-black` / `fontWeight`），全局字重锁定为 `400`，通过字号层级、语义色、表面层次与边框区分主次
- **双主题语义变量**：所有颜色必须在 [apps/web/src/styles/themes.css](../apps/web/src/styles/themes.css) 维护并通过 `var(--*)` 引用，禁止硬编码单主题死色（仅 `QrInviteModal` 二维码像素矩阵的黑白码色除外）
- **输入防缩放与安全边界**：保留 `<640px` 下 `.cyber-input { font-size: 16px }`；[HomePage.tsx](../apps/web/src/pages/HomePage.tsx) 严禁展示公开房间列表、邀请码或在线人数；面向玩家文案禁止出现「管理员」字样；短文案去除非必要末尾标点
- **改动边界**：本专项仅优化 `apps/web`，不改动 `packages/shared`、`packages/games`、`apps/server` 及包依赖

### 2. 全站静态核查结果（整合审查基线）
已完成全量前端源码静态扫描，结论如下：
- **字重与字号**：全站未检出违规加粗类与 `<12px` 字号
- **待清理硬编码色值（分布于未重构页面与游戏视图，将在阶段 5–6 一并替换）**：
  - `apps/web/src/pages/admin/GameRecordsPage.tsx`（L497 `#fff` → `var(--text-on-danger)`）
  - `apps/web/src/pages/admin/AdminUsersPage.tsx`（L499 `#fff` → `var(--text-on-danger)`）
  - `apps/web/src/games/UndercoverView.tsx`（L254、L297 `#fff` → `var(--text-on-danger)`；L350 `#111827` → `var(--text-on-gold)`）
  - `apps/web/src/games/TurtleSoupView.tsx`（L430 `#090d16` → `var(--text-inverse)` / `var(--text-on-gold)`）
  - `apps/web/src/games/BluffView.tsx`（L435 `#111827` → `var(--text-on-gold)`）
  - `apps/web/src/games/NumberBombView.tsx`（L283 `accent-cyan-400` → `.cyber-range`）

---

## 二、分阶段实施规划与当前进度

| 阶段 | 范围 | 核心目标 | 状态 |
| ---- | ---- | -------- | ---- |
| 阶段 1 | 双主题 Token、全局样式、`themeStore`、`ModalSheet` | 建立暗/浅双主题层次、防误下拉刷新、触控基础样式与竖屏底部抽屉弹窗容器 | 已完成并核实 |
| 阶段 2 | 7 个公共交互组件 | 修复长按防窥闪烁、升级语义开关与步进器、HTTP 复制兜底、转盘/抽签横屏适配 | 已完成并核实 |
| 阶段 3 | `HomePage`、`JoinPage`、`AdminLayout` | 竖屏单手底栏导航、横屏一屏适配、进房实时形象预览条 | 已完成并核实 |
| 阶段 4 | `RoomPage` | 吸顶顶栏、悬浮 Toast、横屏双栏独立滚动席位、踢人二次确认、切游戏抽屉弹窗 | 已完成并核实 |
| 阶段 5 | 控制台 7 个管理页面 | 防误触二次解散房间、横滑筛选芯片、详情/重置密码抽屉弹窗、横屏双列表单 | 已完成并核实 |
| 阶段 6A | `UndercoverView`、`TurtleSoupView`、`BluffView` | 横屏双栏布局、海龟汤吸底输入与自动滚底、瞎掰王字数计数与清理硬编码色 | 已完成并核实 |
| 阶段 6B | `NumberBombView`、`TruthOrDareView`、`PartyToolboxView` | 横屏双栏布局、数字炸弹 `±1` 步进与主题滑块、积分板双列与删成员二次确认 | 已完成并核实 |
| 阶段 7 | 全站验收与收尾 | 全仓类型检查、产物构建、集成测试、静态规范零违规扫描与视口自检 | 构建与扫描已通过（待真机视口走查） |

---

## 三、各阶段详细清单

### 阶段 1：样式底座与通用抽屉弹窗（已完成）
- [apps/web/src/styles/themes.css](../apps/web/src/styles/themes.css)：补充 `--bg-header`、`--bg-tabbar`、`--bg-ambient-a/b`、`--surface-highlight`、`--border-strong`、`--text-on-gold`、`--text-on-danger`，微调 `warm-tabletop` 对比度
- [apps/web/src/styles/index.css](../apps/web/src/styles/index.css)：新增 `overscroll-behavior-y: contain`、环境光网格背景、`touch-action: manipulation`、`cursor: pointer`、`:focus-visible`、`.cyber-bar-glass`、`.cyber-tabbar`、`.cyber-range`、`.no-scrollbar`、`.safe-pb-nav` 与 `prefers-reduced-motion`
- [apps/web/src/stores/themeStore.ts](../apps/web/src/stores/themeStore.ts)：切换主题同步更新 `<meta name="theme-color">`
- [apps/web/src/components/ModalSheet.tsx](../apps/web/src/components/ModalSheet.tsx)：新建响应式弹窗容器，竖屏为底部抽屉（带拖拽指示条与底部安全区），`sm:` 与 `short-landscape:` 为居中弹层，支持 `Escape` 关闭与滚动锁定
- [apps/web/CONTEXT.md](../apps/web/CONTEXT.md)：公共组件清单补充 `ModalSheet`

### 阶段 2：公共交互组件移动端精修（已完成）
- [apps/web/src/components/ThemeSwitcher.tsx](../apps/web/src/components/ThemeSwitcher.tsx)：升级 `min-h-10 short-landscape:min-h-9` 触控高度与过渡反馈
- [apps/web/src/components/SecretCard.tsx](../apps/web/src/components/SecretCard.tsx)：使用 `setPointerCapture` 替代 `onPointerLeave` 防滑动误隐藏、增加轻量震动与横屏紧凑高度
- [apps/web/src/components/DynamicConfigForm.tsx](../apps/web/src/components/DynamicConfigForm.tsx)：布尔项改用语义化 `role="switch"`、数字项升级 `h-10 w-10` 步进按钮、下拉框配合 `ChevronDown`、启用 `short-landscape:grid-cols-2`
- [apps/web/src/components/QrInviteModal.tsx](../apps/web/src/components/QrInviteModal.tsx)：改用 `ModalSheet` 承载、补充非 HTTPS 局域网 `execCommand('copy')` 兜底、`min-h-11` 按钮、`var(--text-on-danger)` 语义色
- [apps/web/src/components/GamePicker.tsx](../apps/web/src/components/GamePicker.tsx)：`.no-scrollbar` 横滑芯片（`min-h-9`）、`h-8 w-8` 清空按钮、`short-landscape:grid-cols-2` 双列网格
- [apps/web/src/components/LuckyWheel.tsx](../apps/web/src/components/LuckyWheel.tsx)：转盘直径按 `dvh` 约束防横屏溢出、中心钮增加可点击光晕
- [apps/web/src/components/FingerChooserPanel.tsx](../apps/web/src/components/FingerChooserPanel.tsx)：触控画板随横竖屏视口自适应高度、补充倒计时进度条与 `min-h-9` 工具按钮

### 阶段 3：公开入口页与工作台外壳重构（已完成）
1. [apps/web/src/pages/HomePage.tsx](../apps/web/src/pages/HomePage.tsx)
   - `short-landscape:` 同步启用双栏网格与紧凑内边距，确保手机横屏一屏完整展示
   - 竖屏补齐内置桌游紧凑标签展示，底部「工作台 / 登录开房」按钮升级为 `min-h-10`（严禁展示公开房间或邀请码）
2. [apps/web/src/pages/JoinPage.tsx](../apps/web/src/pages/JoinPage.tsx)
   - 竖屏在表单上方新增紧凑实时形象预览条（当前头像 + 实时昵称 + 入座身份）
   - `short-landscape:` 启用双栏一屏布局（左房间信息与预览卡、右 6 列头像与昵称提交区），提交按钮升级至 `min-h-12`
   - 就地登录按钮与输入框升级触控高度并收紧横屏边距
3. [apps/web/src/pages/admin/AdminLayout.tsx](../apps/web/src/pages/admin/AdminLayout.tsx)
   - 顶栏升级为 `sticky top-0 z-30 cyber-bar-glass` 紧凑吸顶条
   - **竖屏底部单手导航栏**（`fixed inset-x-0 bottom-0 z-40 cyber-tabbar fold:hidden short-landscape:hidden`）：普通用户 4 项等宽（房间/开房/记录/我的）；管理员 5 列（房间/开房/记录/用户/更多），点击「更多」上弹轻量菜单承载「个人资料」与「站点设置」，路由切换或按 `Escape` 自动收起
   - **横屏与大屏顶部导航**：保留顶部横向导航条并设为 `hidden fold:flex short-landscape:flex`，主容器使用 `safe-pb-nav fold:pb-12 short-landscape:pb-6`
4. **阶段验证**：执行 `pnpm --filter @xigames/web typecheck && pnpm --filter @xigames/web build`

### 阶段 4：对局房间主壳重构（已完成）
1. [apps/web/src/pages/RoomPage.tsx](../apps/web/src/pages/RoomPage.tsx)
   - 顶栏改为吸顶毛玻璃条（`.cyber-bar-glass`），按钮升级至 `h-10 w-10` / `min-h-10`（横屏 `min-h-9`）
   - Toast 改为顶部居中固定悬浮条，消除推挤布局跳动
   - 主区支持 `short-landscape:grid-cols-[216px_minmax(0,1fr)]` 双栏布局，侧栏在横屏下 `sticky` 且独立限高滚动，玩家列表在横屏侧栏改用紧凑单行条目防裁切
   - 竖屏对局态默认折叠为横向可滑胶囊条（`min-h-9` 展开按钮）
   - 房主踢人增加 3 秒自动复位的二次确认状态（`confirmKickId`），防止手指误点直接踢出玩家
   - 房内「切换游戏」弹窗改用 `ModalSheet` 承载；大厅按钮升级至 `min-h-10` / `min-h-12`
2. **阶段验证**：执行 `pnpm --filter @xigames/web typecheck && pnpm --filter @xigames/web build`

### 阶段 5：控制台管理页移动端优化（已完成）
> 建议按两组拆批提交：`AdminRoomsPage` + `CreateGameSelectPage` + `CreateRoomConfigPage` 为第一批，`GameRecordsPage` + `ProfilePage` + `AdminUsersPage` + `AdminSettingsPage` 为第二批

1. [apps/web/src/pages/admin/AdminRoomsPage.tsx](../apps/web/src/pages/admin/AdminRoomsPage.tsx)：解散房间新增 3 秒自动复位二次确认、`short-landscape:grid-cols-2`、按钮升级 `min-h-10`
2. [apps/web/src/pages/admin/CreateGameSelectPage.tsx](../apps/web/src/pages/admin/CreateGameSelectPage.tsx) 与 [apps/web/src/pages/admin/CreateRoomConfigPage.tsx](../apps/web/src/pages/admin/CreateRoomConfigPage.tsx)：步骤条 `min-h-9`、门槛卡片支持 `short-landscape:grid-cols-2`、创建按钮 `min-h-12`
3. [apps/web/src/pages/admin/GameRecordsPage.tsx](../apps/web/src/pages/admin/GameRecordsPage.tsx)：筛选芯片横滑（`.no-scrollbar`）、详情弹窗改用 `ModalSheet`、分页按钮 `min-h-10`、替换 `#fff` 为 `var(--text-on-danger)`
4. [apps/web/src/pages/admin/ProfilePage.tsx](../apps/web/src/pages/admin/ProfilePage.tsx)：头像网格改用 `grid-cols-4 xs:grid-cols-6 sm:grid-cols-12 short-landscape:grid-cols-6`、保存按钮 `w-full sm:w-auto min-h-12`
5. [apps/web/src/pages/admin/AdminUsersPage.tsx](../apps/web/src/pages/admin/AdminUsersPage.tsx) 与 [apps/web/src/pages/admin/AdminSettingsPage.tsx](../apps/web/src/pages/admin/AdminSettingsPage.tsx)：重置密码改用 `ModalSheet`、操作钮 `min-h-9`、替换 `#fff` 为 `var(--text-on-danger)`
6. **阶段验证**：执行 `pnpm --filter @xigames/web typecheck && pnpm --filter @xigames/web build`

### 阶段 6：六款游戏视图竖屏手感与横屏双栏重构（已完成）

#### 阶段 6A：语言与推理类（3 个视图）
1. [apps/web/src/games/UndercoverView.tsx](../apps/web/src/games/UndercoverView.tsx)：非结束态 `short-landscape:` 提前启用双栏（左防窥词卡、右发言/投票操作区），投票卡片 `min-h-24`，按钮 `min-h-11`，替换 `#fff` / `#111827`
2. [apps/web/src/games/TurtleSoupView.tsx](../apps/web/src/games/TurtleSoupView.tsx)：`short-landscape:` 双栏布局、问答列表自动滚底 + 横屏限高、竖屏提问框吸底（`sticky bottom-2 z-20 short-landscape:static lg:static`）、替换 `#090d16`
3. [apps/web/src/games/BluffView.tsx](../apps/web/src/games/BluffView.tsx)：`writing` 阶段 `short-landscape:` 左右双栏、增加 `{draft.length}/80` 字数提示、`voting` 阶段 `short-landscape:grid-cols-2`、替换 `#111827`

#### 阶段 6B：转盘、数字与工具类（3 个视图）
1. [apps/web/src/games/NumberBombView.tsx](../apps/web/src/games/NumberBombView.tsx)：`playing` 阶段 `short-landscape:` 左右双栏、输入框两侧增加 `-1` / `+1` 微调钮（`h-12 w-12`）、`accent-cyan-400` 改为 `.cyber-range`、报数按钮 `min-h-12`
2. [apps/web/src/games/TruthOrDareView.tsx](../apps/web/src/games/TruthOrDareView.tsx)：`idle`/`choosing` 阶段 `short-landscape:` 左右双栏（左转盘、右抽人与真心话/大冒险卡片）、挑战按钮 `min-h-24 short-landscape:min-h-20`、操作按钮 `min-h-11`
3. [apps/web/src/games/PartyToolboxView.tsx](../apps/web/src/games/PartyToolboxView.tsx)：页签 `min-h-11`、自定义转盘 `short-landscape:` 左右双栏、积分板 `short-landscape:grid-cols-2`、加减分钮 `min-h-10`、移除积分成员增加 2.5 秒自动复位二次确认
4. **阶段验证**：每批完成后执行 `pnpm --filter @xigames/web typecheck && pnpm --filter @xigames/web build`

### 阶段 7：全站回归测试与规范扫描闭环（待执行）
1. 静态规范正则扫描 `apps/web/src`：
   - 加粗字重类与 `fontWeight`：0 匹配
   - 小于 `12px` 字号：0 匹配
   - `accent-cyan-400` 与硬编码文字色（`#090d16`/`#111827`/`#fff`/`#ffffff`，除 `QrInviteModal` 与 `themes.css`/`themeStore.ts`）：0 匹配
2. 执行全量验证：`pnpm --filter @xigames/web build && pnpm typecheck && pnpm test`
3. 分视口走查验证：竖屏窄屏（375×667、390×844）、横屏矮屏（667×375、844×390）、折叠屏/平板（768×1024）下的双主题对比度与滚动表现
