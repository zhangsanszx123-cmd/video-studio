# 当前交接（2026-12-08）

## 当前目标

- **部署传输修复（2026-12-08）**：GHCR 重试版本 `bd8423d` 已推送，但用户日志确认连续响应头超时/连接重置。现已将 CI 切换为 SSH 归档断点续传，复用既有导入校验/健康检查/回滚；服务器不再拉取 GHCR。传输 ID 由归档校验值生成，接收端持锁保留 partial，重连查询真实大小后续传；完整文件校验失败才清除重传。接收限时 180 分钟、部署 job 240 分钟，5 秒一次传输量/速度/ETA（送入 SSH 的估算值，服务端校验才确认完成）。相同构建产物可跨 deploy job 重跑续传，重新构建不保证归档相同。未完成归档保留在服务器，需留意磁盘空间。相关实现：`deploy/send-image.mjs`、`deploy/receive-release.sh`、`deploy/send-image.test.mjs`、`.github/workflows/deploy.yml`，详见部署文档。以下其他功能验证为此前阶段记录。
- **生产环境 3Mbps 低带宽性能优化（已实现并本地全量验证，待提交与部署）**
- **Windows 本地安装包（已实现、已打包并复验绿灯，待提交与干净 Windows 机器验收）**

## 最近完成

### 1. 生产环境低带宽性能优化（本次完成）
- **线上排查结论**：SSH 实测 `43.143.85.207`（腾讯云轻量 4核4G / 3Mbps ≈ 375 KB/s）无渲染进程残留、本机 Next 响应 5~11ms；瓶颈是 24 镜项目直接拉取 ~24 MB 原始 PNG + `no-store` 重复下载 + 7.71 MB 字体。
- **线上 OpenResty 已生效**（`/www/sites/douyin.ai-video.site/proxy/root.conf`，备份在 `/www/sites/douyin.ai-video.site/root.conf.bak`）：精简 `8085 → 13005` 代理跳数，为 `/_next/static/`、`/fonts/` 开启 1 年强缓存，为 `/style-previews/`、`/style-reference.png` 开启 30 天缓存，动态路由与 `/api/public/*` 保持原有安全语义；已通过 `openresty -t`、热重载与实时 HTTPS 响应头校验。
- **图片多规格分档（`?variant=thumb|preview`）**：
  - 新增 `src/lib/image-variant.ts`（`parseImageVariant`、`withImageVariant`），在 `src/lib/assets.ts` 新增 `resolveImageVariant` / `resolveImageAsset`，复用 `ffmpeg` 按需生成并原子落盘 WebP（不可用时回退 JPEG，再回退原图）至工作区 `asset-variants/`：`thumb`（长边 640px）、`preview`（长边 1280px）；原图仍用于服务端高清渲染与原图下载。
  - `src/lib/project-media.ts` 在删除项目预检与清理中同步删除独占 `asset-variants/<taskId>.*`。
  - 首页预览、创作广场、我的项目、分镜时间轴改用 `thumb` + `loading="lazy" decoding="async"`；分镜主舞台、大图弹窗及浏览器 Player 预览（`src/lib/preview.ts`）改用 `preview`。
- **安全 HTTP 缓存与 ETag/304**：
  - `src/lib/session.ts` 保留路由显式设置的 `Cache-Control`（修复此前 `studioRoute` 覆盖 `/api/assets/[taskId]` 强缓存的问题）。
  - `src/lib/http-range.ts` 增加 `fileEtag`、`etagMatches` 与 `304 Not Modified` 支持。
  - `/api/assets/[taskId]` 改为流式 `fileRangeResponse`，返回 `private, max-age=31536000, immutable` + `ETag` + `?variant=`。
  - `/api/public/projects/[projectId]/media/[kind]` 每次仍先执行 `publicProjectMedia` 校验公开状态与归属，通过后返回 `Cache-Control: no-cache` + `ETag`（命中返回 `304`），取消公开或删除后即使带旧 `If-None-Match` 仍立刻返回 `404`（`Cache-Control: no-store`）。

### 2. 首页、导航、下载与本地配置交互调整（本次完成）
- 首页（`/`）登录前后完全一致：移除首页「我的项目」区块，新增 `src/components/signed-in-landing.tsx` 与独立页面 `src/app/projects/page.tsx`（「新建视频项目」紧跟标题右侧）；优化首屏左右间距与两行主标题（「让你的文案，有画面，有声音。」+ 粉紫渐变高亮）。
- 顶部导航 `src/components/site-header.tsx`：「我的项目」指向 `/projects`，「抖音热榜」移至导航末尾。
- `/downloads` 下载按钮指向百度网盘（含提取码 `2qku`）；`/help` 与 `/local/settings` 补充 ToAPIs（`https://toapis.com/`）和火山引擎语音技术控制台（`https://console.volcengine.com/speech/app`）直达链接，并移除 TikHub 密钥配置项与说明。

### 3. 封面升级为 AI 统一标题风格生图 & 扁平美漫开场字号放大（本次完成，待提交/部署）
- `src/remotion/parts/Intro.tsx` 与 `src/lib/render-signature.ts`：扁平美漫开场大字字号上限从 `100` 增至 `124`（`comicHookVersion=4`）。
- `src/remotion/FinalVideo.tsx`：`Cover` 组件移除原有 CSS 黄字/粉紫胶囊叠字，只保留干净底图。
- `src/lib/cover-prompt.ts`（及 `src/lib/cover-prompt.test.ts`）：默认标题改为粗笔手写海报字、少量飞白，奶白色叙述 + 浅黄色重点短语，末行可略向右错落；按动态标题长度与比例调整字号、语义换行（一至三行），不写死文案或分行；副标题仍为小号白色黑体。保留原图、不遮挡面部和关键道具、留足安全边距。
- `POST /api/covers`（`src/app/api/covers/route.ts`）改为通过 `submitImageOnce` + `rememberImageTask` 调用 ToAPIs（`gpt-image-2`）按 `3:4` 或 `4:3` 生成 AI 封面图；`Project.covers` 新增 `prompt` 与 `tasks["3:4"|"4:3"]`，`project-media.ts` 同步清理独占 AI 封面，`public-projects.ts` / `public-workbench.ts` 同步支持公开只读展示与 `?variant=preview`。
- `src/components/cover-panel.tsx`：支持查看/微调自动生成的统一风格提示词、单独或双比例一键生成 AI 封面（带明确计费确认）、下载原图 PNG，并兼容游客只读切换参考底图。
- 本次手写提示词验证：提示词测试 **2/2**、`npx tsc --noEmit`、修改文件 ESLint 通过；当前示例项目无自定义提示词覆盖。未发起收费生图，实际 AI 排版效果待用户点击生成验收，未重新执行全量测试与构建。
- 上阶段记录：`npx tsc --noEmit`、`npm test`（**102/102**）、`npx eslint`、`npm run build`、`git diff --check` 全量通过（本次未复跑该全量验证）。

### 4. Windows 本地安装包（上阶段实现，本次修复并重打）
- 完整实现见 `docs/windows-local-package.md`：`packaging/windows/`、`scripts/package-windows.mjs`、`/help`、`/downloads`、`/local/settings`、`/api/downloads/windows`、`/api/local/{bootstrap,settings,control}`。
- **生产部署与运维已完成**：
  - `.github/workflows/deploy.yml` 已升级为 **GHCR（`ghcr.io/zhangsanszx123-cmd/video-studio`）分层增量推送 + 服务器端短效令牌拉取 + 自动清理旧镜像**（保留 `current-image` / `previous-image`），已成功部署运行；
  - 生产机（`43.143.85.207`，40GB 盘 / 3Mbps 轻量）已清理历史无用 Docker 镜像与缓存释放 20.8 GB（剩余 ~20 GB），并将线上展示 MP4 压为 `1080P + faststart`（`13~19 MB`、`0.78~1.06 Mbps`），公开访客进 `/export` 默认直播成片 MP4；
  - 本地案例《真正的不在乎是拿回主动权》（`af987f0c-e4c7-44a2-803f-632335a4f57c`）已同步至生产展示。
  - `scripts/render-final.mts` 默认 `crf` 由 `18` 调为 `23`，`publish/page.tsx` 返回项目按钮指向 `/projects`。
- **最终版 Windows 安装包**：`.local/releases/Yingke-Setup-0.1.0-win-x64.exe`（615,439,061 字节，SHA-256 `a11351ea489bb95094aa7f9f0b5ef60bbecdd62434c917cf121c5600e4878d5f`，对应 `e13ec83`）。

### 3. 前期已提交基线（`f662979` / `2f7148c`）
- 创作广场、公开只读四步骤工作台、登录前后统一首页、7 项统一音效、温情/扁平美漫解说模板及 Docker 精简渲染镜像均已合入 `main`。

## 进行中任务

- 无（本地工作区含「Windows 本地安装包」与「生产低带宽性能优化」两批未提交改动，按规范未擅自提交/推送/部署）。

## 关键决策与约束

- `asset-variants/` 独立于 `assets/` 存放，避免干扰原图发现与渲染；派生图按需生成且对 `ffmpeg` 异常静默回退原图。
- 公开媒体绝不使用跨撤销缓存，必须保留 `no-cache` 每次回源校验可见性，仅在仍公开时返回 `304`。
- 公开访问、私有隔离、生图防重复计费及 Windows 本地包安全边界详见 `AGENTS.md` 与 `docs/windows-local-package.md`。

## 相关路径

- 低带宽优化：`src/lib/image-variant.ts`、`src/lib/image-variant.test.ts`、`src/lib/assets.ts`、`src/lib/http-range.ts`、`src/lib/http-range.test.ts`、`src/lib/session.ts`、`src/lib/project-media.ts`、`src/lib/public-projects.ts`、`src/lib/public-projects.test.ts`、`src/lib/preview.ts`、`src/app/api/assets/[taskId]/route.ts`、`src/app/api/public/projects/[projectId]/media/[kind]/route.ts`、`src/components/landing-page.tsx`、`src/components/creative-square-preview.tsx`、`src/components/projects-home.tsx`、`src/components/shot-card.tsx`、`src/app/public/projects/page.tsx`、`src/app/projects/[projectId]/storyboard/page.tsx`。
- Windows 本地包：`packaging/windows/`、`scripts/package-windows.mjs`、`docs/windows-local-package.md`、`src/lib/local-settings.ts`、`src/lib/local-release.ts`、`src/app/api/local/`、`src/app/api/downloads/`、`src/app/help/`、`src/app/downloads/`、`src/app/local/`。

## 验证结果

- **2026-12-08 SSH 续传修复验证**：`npx tsc --noEmit`、`npx eslint`、`npm test`（103/103）、`npm run build` 均通过；工作流 YAML 解析及全部内联 Bash 语法通过；新增传输测试 3/3（发送端偏移、重试错误码、接收端中断保留/续传/冲突/损坏重置）。Windows 无 WSL/flock，接收端本地测试仅对 flock 使用模拟，Linux CI 将使用真实 flock；真实 SSH 断线、文件锁并发、Docker 导入及线上健康验收尚未执行。未调用收费 API。
- **此前阶段全量验证（历史记录）**：
  - `npx tsc --noEmit`：通过
  - `npm test`：**101/101** 通过（新增覆盖：`parseImageVariant`/`withImageVariant`、WebP `thumb`/`preview` 生成与缓存/回退、删除项目清理 `asset-variants`、`fileRangeResponse` ETag/304、公开图 `ETag/304` 及取消公开后带旧 `If-None-Match` 立刻 `404`）
  - `npx eslint`：通过
  - `node scripts/check-render-deps.mjs`：通过
  - `npm run build`：通过（0 警告、0 错误）
  - `git diff --check`：通过
- **待验收 / 未执行项**：
  - 未提交、推送或触发生产部署；推送部署后需在 `https://douyin.ai-video.site/` 实测分镜页首屏体积与 `304` 命中情况。
  - Windows 安装包尚待干净 Windows 机器真机验收及正式代码签名；如需上线 `/downloads` 下载，需手动将 `.local/releases/Yingke-Setup-0.1.0-win-x64.exe` 与 `windows.json` 传至生产机并配置 `VIDEO_STUDIO_DOWNLOAD_DIR`。
  - 本地临时产物（`.local/`、`dist/`）均被 Git 忽略，不跨机恢复。

## 下一步计划

1. 沿用本轮用户提交/push 授权，提交并推送 SSH 续传修复，在新工作流验收传输与部署；失败时仅重跑该工作流的 deploy job，复用同一归档。不要重跑旧 GHCR/旧整包任务。
2. 部署完成后抽检线上分镜页 `?variant=thumb|preview` 实际体积（预期 24 镜总流量从 ~24 MB 降至 ~1.2 MB）与二次打开 `304` 命中。
3. 如导出页仍有首次字体加载压力，再按需推进 `SourceHanSansCN-VF.woff2` 浏览器预览子集化。
