# Windows 本地版

## 交付与使用

- 适用于 Windows 10/11 x64，使用浏览器访问本机回环地址。程序内置 Node.js、生产依赖、Chrome Headless Shell、FFmpeg 和项目字体；首次使用填写用户自己的 API Key，不携带开发者密钥。
- 安装后桌面「映刻」启动后台服务并打开浏览器。首次先配置 API；两项主要密钥都保存后，再次启动直接打开首页。开始菜单有「API 配置」「使用文档」「退出映刻」。关闭浏览器不会退出后台服务。
- 默认从 3100–3199 选择可用端口，仅监听 `127.0.0.1`。每个 Windows 用户只启动一个本地实例；重复启动打开已有实例。正在渲染时拒绝退出，避免中断成片。
- 程序默认安装到 `%LOCALAPPDATA%\Programs\Yingke`；项目与素材在 `%LOCALAPPDATA%\Yingke\data`，用户自己的密钥在 `%LOCALAPPDATA%\Yingke\settings.json`。升级和卸载保留用户数据。备份前先退出程序，再备份整个 `Yingke` 数据目录；配置文件含密钥，不要公开。
- 本机账号与网站账号、本机广场与官网广场互相独立。本地「公开」不会上传到官网，默认也不开放局域网访问。

发布页的「发送到抖音」需要用户电脑上已安装 Google Chrome。首次在助手打开的窗口扫码登录，浏览器配置按本机工作区保存在 `%LOCALAPPDATA%\Yingke\douyin-browser`，再次打开助手时可复用会话。助手上传项目当前导出的成片、带入发布文案，并按比例上传项目里已保存的 3:4 竖封面和 4:3 横封面。若无法确认封面保存结果，页面会提示手动核对。最终发布由用户在抖音页面确认。关闭该窗口后可处理下一条视频。浏览器配置包含登录状态，请作为本机私有数据保管。

Windows 源码开发可在项目根目录运行 `npm run dev:local`。先停止占用 3000 端口的普通开发实例。该命令仅监听本机回环地址，沿用当前项目数据并在默认浏览器打开已授权的项目列表。开发助手的浏览器配置放在 Git 忽略的 `.local/dev-local-mode/`。

## 构建

在 Windows x64 构建机准备 Node.js（当前构建使用 Node 24）、FFmpeg/ffprobe、Chrome Headless Shell，以及 NSIS 3.11 编译器。浏览器可用 `node --input-type=module -e "import {ensureBrowser} from '@remotion/renderer'; await ensureBrowser({chromeMode:'headless-shell'})"` 准备。

```powershell
npm ci
$env:NSIS_EXE = 'C:\tools\nsis\makensis.exe'
npm run package:windows
```

NSIS 未设置时默认查找 `.local/tools/nsis/nsis-3.11/makensis.exe`。使用 Windows 自带 .NET Framework C# 编译器生成轻量 WinExe 启动器，不要求用户另外安装 .NET SDK。

构建脚本生成全新的 `dist/windows-<timestamp>/payload`，安装运行依赖并复制生产构建与渲染源码，不使用 Windows standalone 的机器绝对 junction。包内有独立 `next.config.js`，避免配置向上查找。仅复制 Node 可执行文件，不复制开发 Node 环境。验证后的载荷打为 gzip 压缩 tar，再封装成单个安装 EXE，安装时使用现代 Windows 自带的 tar 工具隐藏解压，缺少该系统组件时明确提示更新系统。复制的依赖与字体保留原许可证，额外提供 Node 和 FFmpeg 声明；发布方需核对 Remotion 商业授权及第三方分发许可。

产物在 `.local/releases/Yingke-Setup-<version>-win-x64.exe`，`windows.json` 记录版本、字节数与 SHA-256，`dist/windows-latest.json` 记录本次 payload 与安装包路径。这些目录均被 Git 忽略，不应提交大体积安装包或用户数据。当前未做代码签名，正式对外分发前应安排签名与干净 Windows 机器验收。

可用 `node scripts/package-windows.mjs --payload=dist/windows-.../payload` 复用已经安装的生产依赖，仍会重新构建并更新程序文件；`--skip-build` 只供已确认构建是最新时使用。

## 网站下载入口

`/help` 是随程序提供的使用文档，`/downloads` 展示下载入口。安装包与 `windows.json` 必须一起放到部署机下载目录，并设置 `VIDEO_STUDIO_DOWNLOAD_DIR` 为该目录；未发布时页面明确显示暂无安装包，不生成空下载链接。下载路由校验固定文件名、版本、大小与哈希格式并支持 Range 流式下载，不读取任意用户路径。

代码部署不会自动上传本机 `.local/releases`。需要另行传输已验证安装包；Docker 可将只读下载目录挂载到容器，再设置环境变量，避免把大文件放进应用镜像。

## 本地配置接口

- 默认不开启本地管理接口。只有启动器设置 `YINGKE_LOCAL_MODE=1`、`YINGKE_LOCAL_TOKEN` 和 `YINGKE_LOCAL_HOME` 后可用，公网部署不要设置这些变量。
- 启动器生成每次启动随机令牌，通过 bootstrap 换取 HttpOnly、SameSite=Strict 本机 Cookie。配置与控制请求要求令牌，写请求还检查精确 Origin 和 Host。安装包与命令行不包含 API 密钥。
- 设置接口 GET 只返回「已配置」布尔值，POST 只允许指定字段，空密钥保留已有值，显式清除才删除。原子写入成功后更新当前 Node 进程环境，之后的渲染子进程继承；再次启动从本地配置重新读取。
- 保存不调用服务商，不验证额度或权限；AI 生图、拆分镜、配音仍联网并计费，成片渲染在本机完成。

## 验证入口

- `npm test` 包含本地令牌/Origin/Host 拒绝、配置持久化、留空保留、清除及不回显密钥测试。
- 安装验证应在独立目录和独立 `YINGKE_LOCAL_HOME` 中完成；`YINGKE_INSTALL_TEST=1` 安装跳过真实用户快捷方式与注册表集成，仅用于自动化测试。此模式写入测试标记，卸载也不修改真实快捷方式/注册表。
- 用包内 Node 启动，并将 PATH 限制到 Windows System32，验证首页、文档、密钥设置、重复启动、重启；用本地产生的 PNG/静音 MP3 和时间戳创建隔离项目，直接调用 final API 验证离线渲染，不得为了验证发起收费生图或配音。
- 检查安装和升级保留数据、卸载不删除用户数据、正在渲染不能退出。开发机验证不等于干净 Windows 机器验收。
