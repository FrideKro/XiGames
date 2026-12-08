<!--
发版说明：每次打 v* tag 前更新本文件并提交，CI 的 release job 会读取它作为 GitHub Release 正文。
格式参考：## ⚠️ 升级注意 / ## ✨ 新增 / ## 🛠 修复 / ## ♻️ 优化（中文，无需版本号标题）。
-->

## ⚠️ 升级注意

- 简化根目录 `docker-compose.yaml`（默认端口映射调整为 `3000:3000`，容器名调整为 `XiGames`，移除 `IMAGE_NAME`/`IMAGE_TAG` 变量），并移除独立部署脚本 `scripts/deploy-prod.sh` 与 `.github/workflows/deploy.yaml`

## ✨ 新增

- **无密码邀请入座**：新建用户支持不设置密码，仅通过游戏邀请链接与房间密码加入对局
- **游客安全门禁**：房间设置要求开启房间密码后才允许游客加入

## 🛠 修复

- **隐身模式 PWA 安装**：支持在浏览器隐身模式下通过短期签名令牌安装 PWA
- **PWA 屏幕方向**：移除 `manifest.webmanifest` 中的竖屏方向锁定

## ♻️ 优化

- **Docker 部署简化**：精简 `.env.example` 与 `docker-compose.yaml` 配置，更新部署文档说明
