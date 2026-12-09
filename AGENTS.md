<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Verification

- `npx tsc --noEmit`, `npm test` (node:test via tsx, `src/**/*.test.ts`), `npx eslint`, `npm run build`.
- Whole-video render without paid APIs: put images in `.local/assets/<taskId>.png`, reuse an existing `.local/speech/<id>` asset, create a project via `POST /api/projects` with those task/speech ids, then `POST /api/videos/final {projectId}` and poll `/api/videos/<jobId>`. Inspect frames with `ffmpeg -ss <t> -i .local/video-jobs/<jobId>.mp4 -frames:v 1 out.png` (ffmpeg `drawtext` crashes here: no fontconfig).
- In Git Bash, prefix node scripts that take `/path` args with `MSYS_NO_PATHCONV=1`. Use `--no-proxy-server` for headless Chrome (a system proxy intercepts localhost).

## Architecture notes

- Grsai 与 ToAPIs 并行：`image-models.ts` 是生图白名单，新项目默认 Grsai GPT Image 2.6 / 1K，旧项目缺少 `imageModel` 时仍为 ToAPIs GPT Image 2。文本模型 ID 用 `grsai:` 前缀路由至 OpenAI 兼容接口，封面固定 Grsai GPT Image 2.6 / 1K。`grsai.ts` 只接受国内/全球官方节点，任务 ID 包含提交节点；`assets.ts` 在校验工作区归属后原子保存已完成结果，下载只接受 Grsai 的 `aitohumanize.com` 域名，不向素材站发送密钥。Grsai 任务完成后查询窗口为两小时。复用提交回执，不跨服务商自动付费回退；旧 ToAPIs 生图提交签名保持不变。
- Storyboard engine: `src/lib/storyboard.ts` (prompt + validation; narration must equal source text ignoring punctuation; one retry with feedback).
- Final video: `src/remotion/FinalVideo.tsx` + `parts/*`, props built by `src/lib/final-props.ts` (shared by the browser Player preview and `scripts/render-final.mts`). Assets are copied into `.local/render/<jobId>` (Remotion publicDir, referenced as `static:<file>`).
- Packaged styles: a visual style with `pack` (`src/lib/style-packs.ts`) also swaps the packaging — `buildFinalProps({style})` forces transitions/gentle camera and adds `pack`/`emphases`/`watermark`; `FinalVideo` renders `parts/Intro`, `Watermark`, `Emphasis` instead of the ordinary opening hook/grain. Regular styles must keep identical props (tested in `style-packs.test.ts`). Ordinary styles have no persistent top title strip; `render-signature.ts` marks that layout so older MP4s are treated as historical exports.
- Offline render scripts that import Remotion must run with `node --import tsx` (no `--conditions react-server`, which breaks Remotion's React import).
- 渲染网络设置统一复用 `src/lib/render-network.ts`：为每个 worker 分配空闲 IPv4 端口，并在 composition 查询、静帧和视频渲染中传同一端口；Chromium 使用 `no-proxy-server` 和 localhost→127.0.0.1 解析，避免 Windows 上 IPv6 / 代理把渲染页导向已有 Next.js 实例。不要停用主应用或硬编码使用 3000 端口来绕过冲突。
- Shot timing comes from TTS word timestamps (`src/lib/timeline.ts`); legacy speech assets without `words` fall back to caption-level timing.
- Sound effects: all styles share the library and event rules in `src/lib/sfx.ts` / `src/lib/final-props.ts`. `render.sfxEnabled` stores per-slot switches, migrated by `resolveSfxEnabled` from legacy category flags. Style changes must preserve sound settings. Schedule from actual rendered events (no event means no sound), respect master mute and each slot, keep caption keyword ticks disabled, and use the same asset for audition, Player and export. Bump `SFX_VERSION` when shared sounds or scheduling change so cached auditions and historical exports are distinguishable.
- Public projects: `Project.isPublic === true` is an explicit owner opt-in; missing/invalid values are private. Visitors use the same four-step workbench, with `ProjectProvider.readOnly` blocking update/save/draft writes while leaving navigation and previews available. `src/lib/public-workbench.ts` supplies whitelisted viewer snapshots with project-local resource aliases; `src/lib/public-projects.ts` rechecks visibility and media membership. Public data/media routes must never query providers or cache access across revocation. Keep original files in the owner workspace; authenticated mutation routes remain owner-isolated. Discovery uses `listProjects({purgeAbandoned:false})`. Do not substitute a separate simplified detail page for the workbench.
- Caption fonts: `src/lib/caption-fonts.ts` is the allowlist; original OFL fonts, licenses and source checksums live in `public/fonts/captions/`. `render.captionFont` flows through final props. The final-video API copies the selected file into the task publicDir; `parts/fonts.ts` waits for it before capturing frames and fails on load errors instead of silently exporting a fallback. Caption font selection does not change title/cover fonts.
- Docker 渲染运行依赖单独锁定在 `docker/render/package.json` / `package-lock.json`，与 Next.js standalone 合并后一次复制到最终镜像。升级共享依赖时同步两份清单/锁文件，执行 `node scripts/check-render-deps.mjs`；Docker 构建也强制检查。试渲染禁用打包缓存并使用 `/tmp` tmpfs，避免验证产物进入镜像层；正式渲染仍保留缓存。
- Windows 本地包：`packaging/windows/` 与 `scripts/package-windows.mjs` 仅打包程序及运行依赖，禁止复制开发者 `.env`、账号、项目、提交回执、浏览器登录配置或用户素材。程序与用户数据分开，本地 API Key 由用户填写，管理接口仅在本地模式开启且校验启动令牌、Host 与写请求 Origin；公网部署不得启用本地模式。抖音助手还校验用户会话、工作区及当前成片归属；自动化停在抖音发布页，最终发布由用户确认。始终保持一个实例，升级/卸载保留数据。详见 `docs/windows-local-package.md`。

## Context and handoff / 上下文与交接

本文件保存长期规则与稳定技术约束；[HANDOFF.md](HANDOFF.md) 保存当前进度与下一步。启动和 API 使用说明见 [README.zh-CN.md](README.zh-CN.md)，部署说明见 [docs/production-deployment.md](docs/production-deployment.md)，不要在交接文档中复制整份规范。

### 每次新会话开始

1. 读取本文件及 `HANDOFF.md`，不依赖上一会话、其他模型或工具的私有记忆。
2. 执行 `git status --short`，核对分支、HEAD 和相关差异。尊重已有未提交改动，不覆盖、撤销、暂存或提交不属于当前任务的内容。
3. 简短确认已读取的当前目标、未完成事项和工作区状态；结合本次用户指令确定继续范围。文档与实际不符时，以当前代码、Git 状态及验证结果为准，修正文档，不把旧交接当作新授权。
4. 从交接中的路径按需读取代码，用 `rg` 定位相关实现；只有证据不足或影响范围扩大时才扩展阅读。不要每次重新全项目扫描，也不要无差别读取 `node_modules`、`.next`、`.local`、媒体或日志；框架文档按上方 Next.js 规则定向读取。

### 开发中的主动维护

- 完成重要功能、Bug 修复或阶段性任务后，主动增量更新 `HANDOFF.md`，无需用户提醒；必要的交接维护是重要任务的完成条件。
- 长任务在方案确定、核心实现完成、验证完成，以及切换任务、交接或预计接近上下文/额度限制时保存进度。中断前尽量留下当前状态、未完成步骤和恢复入口，不等到整个任务结束。
- 交接区分“已实现 / 已验证 / 待验收 / 已部署”，写明验证范围、未执行项和失败项。没有实际执行的测试不能写成通过；旧验证须标记为上个阶段结果。
- 架构、技术栈约束、开发规范、测试方法或可复用经验变化时，同步维护本文件的相关段落；依赖版本以 `package.json` 与锁文件为准，避免重复抄写易变清单。
- 简单文字、样式微调等小修改不必更新这两份文档；若改变已约定的交互、引入限制或影响后续接手，则记录必要结论。

### 文档体积、内容与跨工具使用

- 两份文档均采用短标题、要点和仓库相对路径；替换过时状态，合并重复结论，不无限追加会话历史。完成事项只保留对下一步有帮助的摘要，长期说明放到对应文档并链接。
- `HANDOFF.md` 保持当前目标、最近完成、进行中任务、关键决策、相关路径、验证结果、未解决问题、下一步计划；无待办时明确写“无”。不记录完整代码、聊天记录、冗长日志或无关实现细节。
- 不记录密钥、密码、Cookie、会话令牌、私人文案等敏感信息；只写环境变量名称、脱敏结果和必要的故障定位信息。本地临时产物注明是否被 Git 忽略、能否跨机器恢复。
- Codex、Devin、Cursor、GitHub Copilot 等工具共用这两份仓库文件。若工具不自动发现 `AGENTS.md`，在启动提示或其项目规则入口指定先读 `AGENTS.md` 和 `HANDOFF.md`；专属入口只放引用，不另建一套进度或规范副本。未获用户要求时不额外创建工具配置文件。
- 不擅自提交、推送或部署。结束时简短说明本次变更、验证、待验收项及交接已更新情况。

## Workspace and image-generation safety / 工作区与生图约束

- 账号、项目和素材采用文件存储；路径经 `src/lib/studio-data.ts` 的用户工作区解析。保持单个常驻应用实例，不能把进程内锁当作跨实例锁；具体部署方式见部署文档。
- 生图查询/下载失败只查询原任务，不得触发新的付费生图；不得恢复自动付费重试。手动重新生成必须明确提示再次计费。
- `src/lib/image-submissions.ts` 在用户工作区 `image-submissions/` 持久化提交意图和回执。同次请求复用任务 ID；结果不明的 `pending.json` 阻止重提，必须先核查服务商记录，不能删除记录来绕过保护。备份需包含此目录。
- 删除项目由 `src/lib/project-media.ts` 清理可确认归属的独占素材及全部关联渲染版本，共用引用与生图计费回执保留。`project-media/<projectId>.json` 记录素材引用历史，需随工作区备份；旧数据仅按现有引用、渲染快照及生图回执回溯，不全盘清理未知归属文件。项目写入、生图提交和成片/封面任务注册共用 `withWorkspaceMutation`，新增引用变更入口时保持此互斥约束；仍只支持单个常驻应用实例。活动渲染或损坏关联记录会阻止删除，不能绕过检查直接删文件。
- 验证优先使用模拟请求、隔离数据和现有素材。不要仅为排查或测试而发起收费调用；区分应用防重复提交与服务商自身计费，不能承诺控制后者。
