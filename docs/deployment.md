# XiGames 生产部署指南

XiGames 生产环境采用 **单容器 + 宿主机反向代理（HTTPS）** 架构：Fastify 统一托管前端静态产物、REST API、Socket.IO 实时通信与本地 SQLite 题库。

---

## 1. 环境变量配置（`.env`）

在项目根目录复制并修改配置：

```bash
cp .env.example .env
```

必填及核心配置项说明：

| 变量名 | 示例值 | 说明 |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | 生产环境固定为 `production` |
| `PUBLIC_ORIGIN` | `https://games.example.com` | **建议填写**，用于准确生成邀请短链与二维码 |
| `ADMIN_USERNAME` | `admin` | 管理员账号，默认 `admin` |
| `ADMIN_PASSWORD` | `StrongPass!2026` | **生产环境必填**，未设置将拒绝启动 |
| `ADMIN_SESSION_SECRET` | 32 位以上随机字符串 | 用于签名管理员 Cookie（可用 `openssl rand -hex 32` 生成） |
| `DATABASE_PATH` | `/app/data/xigames.sqlite` | SQLite 持久化路径（Docker Compose 已自动配置） |
| `AI_BASE_URL` | `https://api.deepseek.com/v1` | OpenAI 兼容接口地址 |
| `AI_API_KEY` | `sk-xxxx` | 服务端统一 AI Key（留空则自动全部走本地精选词库/题库） |
| `AI_MODEL` | `deepseek-chat` | 使用的模型名称 |

---

## 2. Docker Compose 一键部署

### 启动服务

```bash
mkdir -p data
docker compose up -d --build
```

默认仅监听 `127.0.0.1:3000`（推荐由宿主机 Nginx / Caddy 终结 HTTPS 后转发）。

### 查看日志与健康状态

```bash
docker compose ps
docker compose logs -f xigames
curl -fsS http://127.0.0.1:3000/api/health
```

### 更新发版与数据备份

```bash
# 拉取新代码后重新构建重启（./data 题库数据卷会保留）
git pull && docker compose up -d --build

# 备份 SQLite（使用 sqlite3 在线安全备份或停服复制）
cp ./data/xigames.sqlite ./data/xigames.sqlite.bak.$(date +%F)
```

---

## 3. 反向代理配置（必须开启 HTTPS 与 WebSocket）

> 微信内置浏览器、一键复制链接、PWA 添加到主屏幕均强依赖 **HTTPS**。

### 方案 A：Nginx 配置模板

```nginx
server {
    listen 80;
    server_name games.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name games.example.com;

    ssl_certificate     /etc/letsencrypt/live/games.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/games.example.com/privkey.pem;

    # Socket.IO 长连接与 WebSocket 升级（关键）
    location /socket.io/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
    }

    # REST API 与前端静态页面
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 方案 B：Caddy 配置模板（自动申请 HTTPS 证书）

```caddyfile
games.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

---

## 4. 上线前自检清单

1. 访问 `https://你的域名/` 确认页面显示欢迎引导（不暴露任何房间列表）。
2. 访问 `https://你的域名/admin` 使用 `.env` 中的 `ADMIN_USERNAME` 与 `ADMIN_PASSWORD` 登录，确认顶部统计栏显示内置题库数与 AI 状态。
3. 创建一个《谁是卧底》房间，使用手机微信扫二维码进房：
   - 测试长按词卡防窥；
   - 切出微信聊天 10 秒后切回页面，确认自动重连且原座位保留；
   - 开启「人齐锁房」，确认新手机扫码被拒绝而原手机刷新仍可重连。
