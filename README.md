# 嘻游宝盒 · XiGames

面向多人线下聚会场景的移动端优先 Web 桌游宝盒：扫码开盒、零下载安装，由服务端充当发牌器、裁判/法官与 AI 主持人

## 核心特性

- **邀请入房**：零公开大厅，登录用户可以建房和管理自己的房间，支持 10 位邀请短链、二维码、人齐锁房与一键重置邀请码
- **断线重连**：原设备在锁房后仍可恢复座位。固定席位对局需要全员在线才能开局，开始后不能直接踢人。《波长》房主可跳过离线出题人，《行动代号》房主可跳过出线索回合。《聚会工具箱》支持中途加入和移出
- **房内无缝换游戏**：原班人马一局结束后直接切换游戏，无需重新扫码加房
- **暖木桌游视觉与防窥体验**：统一采用温暖胡桃木与羊皮纸色调的暖木桌游风格（含长按防窥词卡），基于语义 CSS Token 维护
- **插件化游戏底座**：内置 **《谁是卧底》**、**《一夜终极狼人杀》**、**《数字炸弹》**、**《真心话大冒险》**、**《聚会工具箱》**、**《害你在心口难开》**、**《行动代号》**、**《卧底画画》**、**《波长》** 以及 **《今晚谁最像》**、**《全桌撒谎局》**、**《默契拷问》**、**《秘密任务》**、**《少数派之夜》**、**《谁说的》** 等 15 款多人线下聚会游戏，支持 AI 实时出题/流式裁判/复盘战报与本地词库兜底
- **《真心话大冒险》** 新房默认公平轮转，每圈每人一次，跨圈避开上一位。也可选择经典随机或优先抽取参与次数少的玩家。自动升温默认关闭，开启后可按全员一圈或每两轮升一档，最高四档。真心话默认经典开放题，可选全员竞猜，主角秘密锁定后其他人有 30 秒预测，猜中加 1 分，完成挑战次数另计。熟人补刀可选秘密代答或现场口述，答案不一致时追加一次可跳过的追问。真假回答先锁定真假再口述，判断正确者加 1 分，骗过有效票半数以上的主角加 1 分
- **出题与发言**：《波长》默认经典光谱，3～12 人可选「你真的了解我吗」，轮流秘密选刻度，先看预测分布再揭晓谁最懂主角。也可玩「全桌三观」，全员同时拨盘，默认匿名，可选猜极端刻度的作者或实名揭晓。猜主角与实名全桌局结算时显示默契关系榜，伴侣标签需要双方本局互选。默认按人数定轮数，可选快速 4 轮、两倍人数或手动 1～24 轮。《谁是卧底》支持全桌发言挑战卡与首轮延后。《卧底画画》默认仅在实际采用经典白板时保护首位
- **长局与轮转**：《聚会工具箱》成员和自定义转盘可分别抽完再洗。《害你在心口难开》保留经典生命值，新增不淘汰积分畅玩，可手动结束或定时 15、30、60 分钟。两种模式均可开启秘密狩猎，亲自抓中指定目标额外 +2 分。还可独立开启连环陷阱和 30 秒口述反猜，猜中免罚换卡，抓人者只得基础分
- **聚会模式与今晚聚会战报**：支持不散房建立有序游戏队列（内置饭局热身、老友互损、夫妻同场、酒局尽兴、推理专场、深夜畅聊 6 套可编辑预设与人数超限一键替代），支持调序、跳过、插入、同款加赛与结算衔接；自动按场次汇总同场战报与 7 项趣味称号，支持细粒度脱敏公开分享、模板/AI 总结与暖木风 PNG 海报导出

## 界面预览

### 桌面端总览

| 欢迎首页 | 游戏库与建房 |
| :---: | :---: |
| ![欢迎首页](./docs/images/home.png) | ![游戏库与建房](./docs/images/game-library.png) |

### 移动端核心体验

| 扫码邀请 | 房间大厅 |
| :---: | :---: |
| ![扫码邀请](./docs/images/room-invite-mobile.png) | ![房间大厅](./docs/images/room-lobby-mobile.png) |

## 环境要求

- Node.js `>= 24.22.0`（项目 `.node-version` 指定 `24.22.2`）
- pnpm `12.x`
- 生产容器化部署可选 Docker + Docker Compose

## 快速开始（本地开发）

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量（按需修改 ADMIN_PASSWORD 与 AI_API_KEY）
cp .env.example .env

# 3. 启动本地开发（后端 :3000 + 前端 Vite :5173）
pnpm dev
```

访问 `http://localhost:5173/admin` 使用 `.env` 中配置的唯一管理员 `ADMIN_USERNAME`（默认 `admin`）与初始密码 `ADMIN_PASSWORD`（未配置时默认 `admin@Password`，登录后可在个人资料页修改）登录并创建房间

## 生产部署（Docker）

无需克隆源码或预先配置 `.env`，开箱即用（默认管理员 `admin` / `admin@Password`，AI 留空时自动使用本地词库）

### 方式一：Docker Compose 预构建镜像（推荐）

新建目录并保存以下 `docker-compose.yaml`（按需取消注释 `environment` 及其子项）：

```yaml
services:
  xigames:
    container_name: XiGames
    image: ghcr.io/fridekro/xigames:latest
    restart: unless-stopped
    ports:
      - '3000:3000' # 公网搭配宿主机反代时建议改为 '127.0.0.1:3000:3000'
    volumes:
      - ./data:/app/data
    # environment:
      # ADMIN_PASSWORD: change-to-strong-password
      # ADMIN_SESSION_SECRET: change-to-32-char-random-secret
      # PUBLIC_ORIGIN: https://games.example.com
      # AI_BASE_URL: https://api.deepseek.com/v1
      # AI_API_KEY: sk-xxxx
      # AI_MODEL: deepseek-flash
```

```bash
mkdir -p data
docker compose up -d

# 后续更新镜像
docker compose pull && docker compose up -d
```

### 方式二：本地源码构建部署

在仓库根目录执行（基于 `docker-compose.yaml` 中的 `build: .`）：

```bash
mkdir -p data
docker compose up -d --build
```

完整反代（Nginx / Caddy HTTPS + WebSocket）、安全加固参数与 `.env` 全量配置说明见 [生产部署指南](./docs/deployment.md)

## 常用命令

```bash
pnpm typecheck   # 全仓库类型检查
pnpm build       # 按依赖顺序构建所有子包与前后端产物
pnpm test        # 运行服务端全套端到端集成测试
```

## 文档

- [系统架构设计](./docs/architecture.md)
- [生产部署指南](./docs/deployment.md)
