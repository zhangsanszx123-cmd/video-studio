# 映刻 · 文案成片工作台

本地开发用的 Next.js App Router + TypeScript 框架。文案 → 爆款分镜 → 统一画风生图 → 配音逐句卡点 → 整片 Remotion 渲染（动态关键词字幕、转场、开头钩子、BGM 闪避、片尾关注卡、封面）。

## 爆款成片流程（当前版本）

1. **文案与方向**（/setup）：选择发布平台（抖音/视频号/小红书/B站）与内容类型（知识/情感/故事/带货/观点），右侧“文案体检”提示开头钩子、长句、行动引导和时长。
2. **分镜**（/storyboard）：`POST /api/storyboard` 按平台与类型套用叙事弧（钩子→冲突→转折→金句→引导），输出标题、钩子大字、封面大字、统一视觉设定，以及每镜景别、运镜、进入转场、高亮关键词。服务端校验旁白与原文逐字一致（忽略标点），不一致自动带反馈重试一次。每镜可编辑旁白/提示词/景别/运镜/转场/关键词，可上移、下移、合并、按光标拆分、删除，▶ 按估算时长预览单镜。改旁白会标记需重新配音，改提示词会标记需重新生图。
3. **成片与导出**（/export）：左侧 Remotion Player 实时预览（有配音时用真实时间戳卡点，否则按 4.5 字/秒估算）；右侧设置字幕样式（抖音黄字高亮/综艺描边/极简白/电影字幕）、字号、高度、上传 BGM 与音量、钩子/进度条/片尾卡开关。

“一键生成成片”在分镜页和导出页都有：补齐缺失或已修改的画面（两路并发）→ 等待完成 → 生成配音和字词时间戳 → `POST /api/videos/final` 渲染整片。付费步骤开始前弹窗确认数量；任务 ID 都存在项目里，刷新后可继续。完成后可下载 MP4、封面 PNG、SRT。

### 渲染与素材

- 生图完成后，`GET /api/images/[taskId]` 会把图片下载到 `.local/assets/`，之后经 `/api/assets/[taskId]` 读取，服务商签名链接过期也不影响渲染。
- `/api/speech` 额外保存原始字词时间戳；`src/lib/timeline.ts` 按字符位置把每镜旁白映射到时间，切点落在句间停顿；旧配音只有整句字幕时间时按字均分。
- 整片合成 `src/remotion/FinalVideo.tsx`：Ken Burns + spring 运镜（景别决定力度，冲击推进带镜头抖动），闪白/甩镜/缩放冲击/故障/淡化转场，钩子大字收为顶部渐变标题条，逐字弹跳字幕与关键词高亮，顶部进度条、胶片颗粒、暗角，片尾关注卡；BGM 循环，说话时压到约 40%，首尾淡入淡出。
- `scripts/render-final.mts` 在独立进程中渲染（与逐镜渲染相同的隐藏窗口与 Headless Shell 设置），先 `renderStill` 出封面，再出 1080p/30fps H.264+AAC。
- BGM 通过 `POST /api/bgm` 上传（MP3/M4A/WAV/AAC/OGG，30MB 以内），保存在 `.local/bgm`。请只使用有权使用的音乐。
- 字体依赖系统中文字体（微软雅黑/苹方/思源黑体），换机器部署需安装。
- 浏览器预览使用 `@remotion/player`。Remotion 对部分公司有商业授权要求，请按 remotion.dev/license 自行确认。

旧的逐镜渲染（`/api/videos`）和 FFmpeg 拼接（`/api/videos/compose`）接口保留，兼容旧任务，但界面不再使用。

## 测试

```powershell
npm test   # 分镜校验、项目迁移、时间轴对齐、字幕分组、文案体检
```

## 启动

需要 Node.js 20.9+（当前使用 Node 24）。在项目目录运行：

```powershell
Copy-Item .env.example .env.local
# 用编辑器填写 .env.local，密钥不要加 NEXT_PUBLIC_ 前缀
npm install
npm run dev
```

打开终端输出的本地地址，通常为 http://localhost:3000。修改环境变量后重启服务。`.env.local` 已被 Git 忽略；仓库不包含实际密钥。

### 账号与管理后台

- 前台通过 `/register` 使用邮箱和密码注册，无需填写昵称，系统自动生成默认昵称；通过 `/login` 使用邮箱和密码登录。个人中心可以修改昵称、密码和退出登录，项目、素材及成片按账号存放。
- 抖音 OAuth 代码暂时保留，界面不提供入口，当前邮箱登录不依赖抖音配置。
- 后台使用独立账号，通过 `/admin/login` 登录。首次在项目目录的终端运行 `npm run admin:create`，按提示设置管理员邮箱、昵称和密码。命令只允许创建首个管理员，已有管理员可直接登录。
- 后台首页 `/admin` 提供用户和项目总览。管理员可搜索、停用或恢复前台用户，按所属用户筛选项目，查看文案和状态，重命名或删除项目。停用会使该用户的已有登录失效。
- 旧版项目仍保存在原工作区，后台可以查看。旧版未下载的生图任务需要重新生成。
- 账号和工作区数据保存在服务端数据目录（默认为 `.local`）。将整个目录纳入备份，并使用单个常驻 Next.js 实例。正式环境使用 HTTPS。

## 当前能力

- 中文响应式创作工作台；文案输入、浏览器本地草稿、比例/节奏/风格选择。
- `GET /api/status`：仅返回密钥配置状态，不发送密钥、不自动触发收费调用。
- `POST /api/storyboard`：接收 text、ratio、pace、style，调用 ToAPIs 的 deepseek-v4-pro，返回结构化分镜。当前按 OpenAI 兼容 `/chat/completions` 协议实现，尚待对照 ToAPIs 文本文档并实测。
- `POST /api/speech`：调用豆包语音咪仔 3.0，解析 JSONL，确认 final 后返回完整 MP3；前端可试听下载。
- `POST /api/images`：按已提供文档提交 gpt-image-2 异步任务，返回任务 ID。已接入 GET /api/images/[taskId] 任务查询，分镜右侧自动显示生成图，可打开原图。
- 分镜 JSON 导出。
- 每条分镜按文案、图片、视频三列显示，支持运镜选择和2–15秒时长，单独预览、下载 MP4。
- POST /api/videos 创建本地独立渲染进程，GET /api/videos/[jobId] 查询进度，GET /api/videos/[jobId]/file 播放和下载。视频任务及文件保存到 Git 忽略的 .local/video-jobs，单机最多两个活动任务。
- Remotion 4.0.548 场景位于 src/remotion，渲染脚本为 scripts/render-shot.mts；首次使用运行 npx remotion browser ensure 安装官方渲染浏览器。默认输出1080p、30fps、无声、无字幕。
- 本地Node服务器可运行独立渲染进程；此实现不适用于直接部署至无常驻进程的Serverless平台。

## 环境变量

### 抖音热榜

`/trends` 为公开的选题热榜页面，首页和项目工作台均有入口。服务端通过 `TIKHUB_API_KEY` 调用 TikHub 的 `GET /api/v1/douyin/web/fetch_hot_search_result`，密钥只放在 `.env.local` 或部署环境中。榜单共享缓存 5 分钟，缓存保存在数据目录的 `douyin-hot-search.json`；手动刷新不会绕过缓存。接口失败时展示上次成功获取的榜单并标注状态，无历史数据时显示错误和重试入口。只在访问时更新，不后台定时调用。

见 `.env.example`。ToAPIs 默认 Base URL 为 `https://toapis.cn/v1`，同一个 TOAPIS_API_KEY 供文本与图片适配器读取。豆包语音使用独立密钥。

## 待接入

1. 对照 ToAPIs 文本文档验证 DeepSeek 请求和响应。
2. 参考图上传和服务端素材持久化（当前分镜与任务 ID 保存在浏览器）。
3. 配音时间戳和旁白逐句对齐。
4. 后台队列与持久化任务状态（生产环境推荐独立 Worker）。
5. 整片镜头拼接、转场与旁白对齐。逐镜 MP4 渲染已由 Remotion 实现。
6. 开放给公众前添加生成配额和用量控制。注册用户共用当前配置的生成服务密钥。

## 验证与构建

```powershell
npx tsc --noEmit
npm run build
npm start
```

未配置密钥时界面禁用生成按钮，接口会明确返回配置缺失错误，不使用虚拟生成结果。草稿只保存在当前浏览器，配音和图片任务不会持久化。



## 分镜密度

默认使用「精简」：按完整观点合并相关句子，约每60个有效字符规划一镜；「标准」约35字一镜，「细致」约20字一镜。数量是模型编排目标，具体切点按语义确定。紧凑节奏仅控制运镜，不再作为增加分镜的理由。现有分镜不会自动改写，需要重新点击生成分镜才应用新规则。


## 完整视频合成

生成全部图片并渲染全部分镜视频后，点击分镜列表下方的「合成完整视频」。它读取当前运镜、时长所对应的已完成视频，按列表顺序拼接。若本页已生成咪仔配音，可勾选加入配音；画面按配音总时长整体调整速度，目前不是逐句时间戳对齐。没有配音时输出无声整片。输出无字幕、无背景音乐。

POST /api/videos/compose 接收 multipart jobIds（JSON数组）及可选 audio 文件，创建独立 FFmpeg 合成进程。复用 /api/videos/[jobId] 进度和 /file 播放下载。FFmpeg/ffprobe 需在 PATH 中，也可设置 FFMPEG_PATH 和 FFPROBE_PATH。任务、配音和成片都保存在本地 .local/video-jobs，刷新后可恢复合成任务。


## 配音与字幕（当前默认）

完整成片默认开启咪仔配音与同步字幕，不添加背景音乐。/api/speech 显式设置 language_code=zh 和 enable_subtitle=true，收集服务商字词时间戳并生成字幕。配音、时间戳与SRT保存到.local/speech；X-Speech-Id响应头用于复用匹配文案的记录。

合成时优先复用相同文案的带时间戳配音。没有对应记录则自动生成（调用配音服务计费）。原来的纯音频配音没有时间戳时也会重新生成。字幕以白字黑描边烧录在底部，随实际语音时间显示。单条Remotion分镜仍是无声无字幕素材，配音字幕在整片合成时加入。


## 画风选择

已提供参考图中的47种画风卡片和4种原有画风，支持分类与搜索。列表在当前页面展开，不新开窗口。预览缩略图通过CSS显示用户提供的参考图 public/style-reference.png，仅用于视觉方向参考。

画风预设集中在 src/lib/visual-styles.ts，每个预设有独立的材质、色彩与表现描述。分镜生成与图片生成都会使用所选画风，生图请求会明确覆盖旧提示词中冲突的画风描述。切换不自动重生成已有素材；要改变已有图片，手动点击重新生成图片，并重新渲染对应视频。


## 三步项目管理（当前入口）

首页 / 为项目列表，可创建、搜索和继续多个项目。每个项目独立保存名称、文案、画风、画面比例、分镜密度、1K/2K/4K设置、分镜及图片任务。

- /projects/[projectId]/setup：第一步，文案与视觉设定，不显示分镜和合成区域。
- /projects/[projectId]/storyboard：第二步，拆分分镜、生成全部图片、逐镜或批量Remotion渲染；保留文案/图片/视频三列排版。
- /projects/[projectId]/export：第三步，配音试听、同步字幕、字号与完整视频合成下载。

顶部三步导航支持返回修改。设置自动保存到 .local/projects，浏览器保留未完成保存的草稿缓存。旧版 yingke-board 与 yingke-draft 会自动迁入“原有创作项目”，原始浏览器数据不删除。跨浏览器各自的旧草稿可能分别迁入，以避免覆盖不同内容。

GET/POST /api/projects 用于列表和创建；GET/PATCH /api/projects/[projectId] 用于读取与保存。当前为单机项目管理，不含多用户登录与云端同步。


## Windows 后台渲染

逐镜渲染通过 scripts/hide-child-windows.mjs 在独立渲染进程内强制对子进程设置 windowsHide:true，包含 Remotion 内部启动的浏览器与FFmpeg；不修改node_modules或用户Chrome。显式使用Chrome Headless Shell、软件GL和单一浏览器实例，selectComposition与renderMedia复用该实例，并在finally关闭。进程启动标志（不含完整参数、请求内容或密钥）记录在对应任务的.processes.jsonl，便于核查窗口隐藏是否生效。重复提交相同的活动渲染任务会返回原任务，不启动额外进程。

