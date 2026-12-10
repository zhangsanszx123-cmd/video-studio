# 当前交接（2026-12-09）

## 当前目标与工作区

- **全自动生成**：首页和「我的项目」新增入口，独立页面只需口播文案，使用服务器的新项目默认配置。保留原四步工作台，可从自动页切换过去。自动链路依次执行分镜、画面、配音、成片、发布文案、3:4 与 4:3 封面；产物就绪后打开「封面与发布」，最终发布仍由用户确认。
- **自动生成续接**：浏览器编排流程，运行时保留页面。每阶段和每次图片提交都保存项目，重开后点击继续。已有生图回执只查询原任务，结果不明沿用回执保护。入口见 `src/app/projects/[projectId]/auto/page.tsx`、`src/lib/automatic-production.ts`。
- **空文案反馈**：开始按钮可点击，空文案会提示并聚焦输入框。Chrome 模拟验证确认点击不会提交生成请求，填入后可正常完成流程。
- **本地开发与抖音助手修复（2026-12-10）**：`package.json` 与 `scripts/dev-local.mjs` 改用 `next dev --webpack` 绕开 Windows 上 Next.js 16.4.6 Turbopack 的 `HMR hash mismatch` 无限刷新（已用无头 Chrome 实测确认单次加载无重刷）；`dev-local.mjs` 将开发启动令牌持久化到 `.local/dev-local-mode/dev-token` 方便重启复用；`src/lib/douyin-publish.ts` 改为动态原生导入 `node:module` 获取 `createRequire` 以兼容 Webpack 开发与生产打包；`src/lib/douyin-browser.ts` 补充勾选「内容由AI生成」自主声明；`src/lib/speech-provider-error.ts` 细化语音 403 权限提示。`node scripts/check-render-deps.mjs`、`npm run build`、`npm test`（117/117）、`npx eslint`、`git diff --check` 全部通过。
- **分步工作台滚动与一屏适配**：四步工作台（`setup` / `storyboard` / `export` / `publish`）已统一行为（`src/app/globals.css`）：大屏（`min-width: 960px` 且 `min-height: 800px`）一屏展示无滚动条；较小/较矮屏幕改用浏览器外层整页滚动，不再在卡片或侧栏内部出现竖向小滚动条。第 4 步「发布简介与话题」合并为撑满右侧的单个 `<textarea>`（`formatPublishBody` / `splitPublishBody` 兼容保存与抖音回填），底部按钮改为「复制简介」只复制简介与 `#话题`；AI 封面「副标题（可不填）」改绑独立字段 `meta.coverSubtitle` 默认为空（不影响 `meta.title`）。
- **自动生成验证**：TypeScript、115 项测试、ESLint、生产构建和差异检查通过。隔离账号的 Chrome 模拟验证覆盖默认参数、完整生成和保存、跳转发布页、切换分步、新建分步及手机宽度。回归测试覆盖第二张封面提交失败后续接，以及生图失败时停止。浏览器脚本和截图在 Git 忽略的 `.local/automatic-*`，仅本机可用。真实服务端到端生成待验收，本轮未产生付费请求，未提交或部署。

- **前序待验收**：Windows 本地抖音发布助手双封面。用户要求点击一次「发送到抖音」就自动处理成片、文案和已有封面，最后发布由用户亲自确认。
- **Git**：分支 `main`，HEAD `185d38d`，与本地 `origin/main` 跟踪引用一致。全自动生成和前序抖音助手均有未提交改动，暂存区为空。新会话保留当前差异。
- **本机**：`npm run dev:local` 已在 `localhost:3000` 启动。交接时监听 `127.0.0.1:3000`、PID `36952`，首页 HTTP 200，活动渲染 0。沿用既有项目数据；先检查实例，避免重复启动。普通 `npm run dev` 默认隐藏发布入口。
- **部署**：本轮未提交、推送、部署或生成新安装 EXE。上一阶段 GitHub Actions `48116757599` 成功，生产容器健康且加载了 `GRSAI_API_KEY`；本轮未复查生产。

## 当前任务：抖音双封面

- **已实现**：第 4 步「封面与发布」页脚右下角的紫色「发送到抖音」，与「保存并返回项目」同一行。单次点击使用项目当前导出的 MP4、选定标题、简介、`#话题` 文本及已保存的 3:4 竖封面、4:3 横封面。有活动任务时入口显示「切到抖音窗口」，重复点击复用原窗口。H5 投稿与公网助手未接入。
- **实机已观察**：扫码登录、打开上传编辑页、选入成片、回填标题和简介及普通 `#话题` 文本。旧任务的两张 PNG 本机均已缓存，但抖音草稿显示双封面缺失。话题文本还需用户核对是否已成为抖音话题项。没有核实视频上传已完成或作品已发布。
- **最近修复**：用户截图显示最后一个话题的联想下拉覆盖了封面入口。`dismissDouyinTopicSuggestions` 在封面步骤前按 Escape 并让文案框失焦，浮层仍在时点击「基础信息」标题并等待关闭。助手等待视频编辑页就绪，按比例匹配两个封面槽，核对手机预览变化、点击封面弹窗「完成」并复核缩略图。封面流程和文案填写共用一次任务，已移除独立补传接口及按钮。修复没有改动当时打开的真实草稿。
- **最新验证**：Chrome 拦截式模拟页复现了话题联想拦截封面点击，验证收起后横竖封面均保存、文案完整。也覆盖零宽占位字符、扫码回跳、槽位顺序相反、单张封面及人工最终发布。`.local/douyin-browser-smoke.mts` 被 Git 忽略，仅本机可运行。`npm test` 112/112、`npx eslint`、`npm run build`、`git diff --check` 已通过；最近一次独立 `npx tsc --noEmit` 在遮挡修复前，修复后的构建含类型检查。
- **下一步**：先确认用户是否已用新版重试。若还是旧窗口，让用户关闭旧助手窗口，再从映刻点击一次「发送到抖音」。用用户主动发起的任务核对话题浮层收起、两个封面槽由「选择封面」变为对应缩略图，以及抖音是否仍提示双封面缺失。保留现有草稿，避免为了排查擅自重传或发布；无须再付费生成封面。最终安装包待生成和干净 Windows 验收。
- **代码入口**：`scripts/dev-local.mjs`、`src/app/api/local/douyin/route.ts`、`src/lib/douyin-publish.ts`、`src/lib/douyin-browser.ts`、`src/lib/douyin-covers.ts`、`src/components/douyin-publish-action.tsx`、`src/app/projects/[projectId]/publish/page.tsx`。本地 API 复用启动令牌、Host、写请求 Origin、用户会话及工作区成片归属校验。每个工作区的独立 Chrome 登录配置留在本机，开发版在 Git 忽略的 `.local/dev-local-mode/`。
- **打包记录**：早期助手的 Windows 打包预检通过；运行时从包内 `node_modules` 加载 Playwright，避免 Turbopack 在 `.next` 生成指向开发机的 junction。预检目录 `dist/windows-1796779370283/payload` 被 Git 忽略，未包含后续封面改动。使用说明见 `docs/windows-local-package.md`。

## 最近完成

### Grsai 与 ToAPIs

- 生图下拉框为单层列表，顺序：Grsai GPT Image 2、2.5、2.6，最后 ToAPIs GPT Image 2；ToAPIs 只有这一个生图模型。
- 新项目默认 Grsai GPT Image 2.6 / 1K，分步和全自动共用。旧项目没有 `imageModel` 时继续使用 ToAPIs，已有明确选择保留。切换模型不会自动重新生图。
- 当前接入的 Grsai 三个普通版均仅支持 1K，界面与服务端均限制；ToAPIs 保留 1K / 2K / 4K。
- 分镜文本：Grsai Gemini 3.8 Flash、GPT 6.2 Sol、GPT 6.1 Sol 排在前；ToAPIs 保留 DeepSeek V4 Pro、Gemini 3.8 Flash、GPT 6.1 Sol。文本模型旧默认仍为 ToAPIs DeepSeek；发布文案跟随所选文本模型。
- 封面独立固定 Grsai GPT Image 2.6 / 1K，不跟随分镜生图选择，支持 3:4、4:3 和原分镜参考图。
- `GRSAI_API_KEY` 已确认能从本机环境加载，不能输出密钥。`GRSAI_BASE_URL` 默认国内 `https://grsai.dakka.com.cn`，可选全球 `https://grsaiapi.com`；Windows 配置页可分别保存两家密钥及 Grsai 节点。
- Grsai 使用 `/v1/api/generate` + `GET /v1/api/result?id=…`；任务 ID 包含服务商及提交节点，不会因切换配置把旧任务发往其他节点/服务商。完成结果原子保存到工作区任务标记，下载只接受对应素材域名，不携带 API Key。
- 沿用提交意图/回执及结果不明防重复计费。查询或下载失败只恢复原任务，不自动重新生图/跨商回退。Grsai 完成后的查询窗口为两小时，已下载文件长期使用。
- 网站 `/help` 已补充 Grsai 密钥获取链接、模型选择、节点、封面及计费说明，HTTP 200 验证通过；README、`.env.example`、AGENTS 同步。

### 其他设置与流式分镜

- 分镜密度默认改为“标准 · 约35字一镜”，同步新项目、接口缺省和美漫模板切换；已有明确设置保留。
- FlowPilot 本机生图已按用户要求移除。旧配置字段载入时丢弃，原素材保留，未缓存历史本机任务提示停用，不转发至付费服务商。
- SSE 修复：此前只识别 `[DONE]` / EOF，现也处理 `finish_reason:stop`，先保留末帧正文再结束读取，不等待连接关闭；length / content_filter 等非正常结束明确报错，不自动付费重写。
- 编写阶段进度最高95%，进入校验98%，不再因镜头数达到估算值就显示满格。模拟开放连接与末帧正文测试通过，真实长文改善仍待用户验收；未取得原请求末帧，不能断言先前582秒等待必由此问题引起。

### 成片渲染失败已修复并复验整片

- 原因证据：失败日志显示 Remotion 请求 `localhost:3000/index.html`，却收到 Next.js 404，而非 Remotion 页面。
- `src/lib/render-network.ts` 统一分配空闲 IPv4 端口，Chromium 禁用代理并将 localhost 解析到127.0.0.1；成片、旧封面及 smoke 脚本共用。没有停用主应用，没有修改用户浏览器。
- 原25镜失败任务已恢复为 completed / 100%。只复用原图、配音、字体和音效。成片、快照和原失败日志留在本机用户工作区的 `video-jobs/` 中。
- 用户在原任务失败后改变了项目设置，因此按原任务 signature / props 快照重建素材副本并重渲染同一任务；没有覆盖当前项目配置。若界面提示历史导出，是快照与当前设置不一致，不代表再次失败。
- ffprobe：1920×1080，H.264 + AAC，179.84秒，73,243,285字节。首张静帧与90秒抽帧已目视检查，画面、字幕正常，成片铺满。整条视频的主观审片/听音仍待用户验收。
- 临时恢复脚本 `.local/recover-render.cjs`、smoke/抽帧 `.local/render-network-check/` 被 Git 忽略，不跨机恢复。渲染已完成，新会话不要再次运行恢复脚本（它仅允许失败任务）。

## 上一阶段验证

- 保持主应用监听3000时，真实离线视频及静帧 smoke 通过；原25镜/约180秒完整视频恢复渲染成功，见上节。
- Grsai 接入模拟测试覆盖新旧默认、模型/清晰度、节点固定、归属与下载白名单、结果持久化、下载恢复、防重复提交、文本路由、两家密钥隔离、本地配置及错误脱敏。
- 用户明确授权过仅文本模型实测、排除图片/封面：3次最小请求全部 HTTP 200 / OK；3次程序实际分镜提示词测试中，Gemini 5.9秒、GPT 6.1 Sol 16.8秒均输出1镜并通过校验，GPT 6.2 Sol在120秒测试上限被客户端中止。不能推断服务端未计费；没有自动重试。单镜测试不代表24镜长文速度。
- Grsai 原 HTTP 400 在上述实测中未复现，不能写成已修复。错误分类改进已验证；没有实现持久化的上游 API 调用错误日志。

## 进行中与未解决事项

- 无正在执行的渲染任务需要继续等待，原25镜恢复渲染已完成，无需重复渲染。
- 用户验收：恢复后的全片、当前设置下的新导出、长分镜 SSE 结束行为、Grsai 生图与封面效果。不要仅为测试再次发起付费生图。
- GPT 6.2 Sol 原400根因未确认，长分镜慢的原因未确定；模型列表能读取、最小请求成功并不保证长文通道稳定。
- API 调用目前只有固定安全错误分类，没有完整持久化日志；用户问过日志情况。后续若补日志，记录时间、服务商、模型、状态、耗时、安全错误分类/请求ID，不能写密钥或私人文案。
- 分镜主图使用共用的 `.thumb-button img` 铺满规则（`object-fit: cover`）。宽矮预览框按比例居中裁边，原图可点开查看。浏览器用两种横框和一种竖框验证了铺满。
- 合成导出页横屏实时预览和上次成片均按 16:9 占满左栏，窗口较矮时页面可滚动。竖屏保留 9:16，去掉播放器外侧的深色底板。浏览器用桌面高矮窗口、手机及横竖成片切换场景核对了布局（模拟任务状态）。
- 新项目默认配音 1.10×、配音音量 140%、背景音乐「映刻默认配乐」音量 68%，关闭「画面切换 / 甩镜 / 缩放」。默认字幕得意黑、字号 81、高度 82%。旧项目的存量设置和缺省兼容值保留，可在声音面板手动使用内置音乐。MP3 随应用分发（`public/bgm/december-8.mp3`），预览和导出共用音乐解析，项目删除不会清理内置曲目。已验证原件哈希一致、音频可识别，以及新建、保存、移除和显式设置优先。
- 已实测原图尺寸：Grsai GPT Image 2.6 的1K横图1672×941，ToAPIs为1696×960；两者都接近16:9，不是预览宽黑边的主要原因。

## 相关路径与恢复入口

- Grsai：`src/lib/grsai.ts`、`image-models.ts`、`storyboard-models.ts`、`providers.ts`、`provider-error.ts`、`assets.ts` 及对应测试。
- 调用入口：`src/app/api/images/route.ts`、`covers/route.ts`、`publish-copy/route.ts`；分镜：`src/lib/storyboard-response.ts`、`storyboard-stream.test.ts`。
- 界面：`src/app/projects/[projectId]/setup/page.tsx`、`storyboard/page.tsx`、`src/components/local-api-settings.tsx`、`cover-panel.tsx`、`src/app/help/page.tsx`。
- 渲染：`src/lib/render-network.ts` / `.test.ts`、`scripts/render-final.mts`、`render-covers.mts`、`render-smoke.mts`；任务格式和路径：`src/lib/video-jobs.ts`。
- 长期规则见 `AGENTS.md`；启动见 `README.zh-CN.md`；生产见 `docs/production-deployment.md`；本地安装包见 `docs/windows-local-package.md`。

## 历史部署与下一步

- 生产 `deploy/runtime.env` 已写入并核对 `GRSAI_API_KEY`（权限 600），当前容器已加载。SSH 归档续传见 `deploy/send-image.mjs`、`receive-release.sh`、`.github/workflows/deploy.yml`。
- Windows历史安装包在 `.local/releases/`，程序已发生变化；未重新打包，不应把旧安装包当成本轮实现。
