# 当前交接（2026-12-09）

## 当前目标与工作区

- Grsai 接入、流式结束处理、渲染网络、预览布局和新项目默认设置已完成本地验证。发布后待生产验收。
- 本轮基于 `main` 的 `33e2ed5` 开发。推送 `main` 会触发自动构建和生产发布，实际发布状态以该次工作流为准。
- 开发服务本轮已启动于 `http://localhost:3000`，交接前访问正常；新会话先检查实例，避免重复启动。

## 最近完成

### Grsai 与 ToAPIs

- 生图下拉框为单层列表，顺序：Grsai GPT Image 2、2.5、2.6，最后 ToAPIs GPT Image 2；ToAPIs 只有这一个生图模型。
- 新项目默认 Grsai GPT Image 2。旧项目没有 `imageModel` 时继续使用 ToAPIs，已有明确选择保留；切换模型不会自动重新生图。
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

## 验证结果

- 最新代码：`npx tsc --noEmit`、`npm test`（111/111）、全量 `npx eslint`、`npm run build`、`git diff --check` 均通过。
- 保持主应用监听3000时，真实离线视频及静帧 smoke 通过；原25镜/约180秒完整视频恢复渲染成功，见上节。
- Grsai 接入模拟测试覆盖新旧默认、模型/清晰度、节点固定、归属与下载白名单、结果持久化、下载恢复、防重复提交、文本路由、两家密钥隔离、本地配置及错误脱敏。
- 用户明确授权过仅文本模型实测、排除图片/封面：3次最小请求全部 HTTP 200 / OK；3次程序实际分镜提示词测试中，Gemini 5.9秒、GPT 6.1 Sol 16.8秒均输出1镜并通过校验，GPT 6.2 Sol在120秒测试上限被客户端中止。不能推断服务端未计费；没有自动重试。单镜测试不代表24镜长文速度。
- Grsai 原 HTTP 400 在上述实测中未复现，不能写成已修复。错误分类改进已验证；没有实现持久化的上游 API 调用错误日志。
- 未重打 Windows 安装包，未进行干净 Windows 机器验收。此前低带宽和安装包验证均为历史记录。

## 进行中与未解决事项

- 无正在执行的渲染任务需要继续等待；上述复验已完成。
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

- 生产 `deploy/runtime.env` 已写入并核对 `GRSAI_API_KEY`（权限 600）。容器在发布时读取该文件。SSH 归档续传见 `deploy/send-image.mjs`、`receive-release.sh`、`.github/workflows/deploy.yml`。
- Windows历史安装包在 `.local/releases/`，程序已发生变化；未重新打包，不应把旧安装包当成本轮实现。
- 下一会话优先确认用户是否能看到/播放恢复后的全片，再按用户指令处理验收或后续改动。先核对任务文件，别重复渲染已完成任务。
