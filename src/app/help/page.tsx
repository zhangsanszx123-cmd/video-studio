import Link from "next/link";
import SiteHeader from "@/components/site-header";
import { currentAccount } from "@/lib/session";
import { localMode } from "@/lib/local-settings";
import "../guide.css";
export const metadata = { title: "使用文档 · 映刻" };
export default async function HelpPage() {
  const user = await currentAccount();
  return <><SiteHeader signedIn={!!user} active="help" /><main className="guide-shell"><header className="guide-heading"><p>使用文档</p><h1>从一段文案，到一条成片</h1><p>四步创作流程、本地配置与常见问题。</p></header><div className="guide-layout"><nav className="guide-toc" aria-label="文档目录"><a href="#workflow">创作流程</a><a href="#local">本地安装与 API</a><a href="#data">项目与数据</a><a href="#questions">常见问题</a></nav><div className="guide-content">
    <section id="workflow"><h2>四步完成视频</h2><ol className="guide-steps"><li><h3>文案设定</h3><p>登录后点击“开始创作”，粘贴口播文案，选择画风、横竖屏比例、分镜密度和配音语速。设置自动保存，确认后进入分镜制作。</p></li><li><h3>分镜制作</h3><p>点击“拆分分镜”，生成镜头旁白和画面提示词。可以修改提示词、景别、运镜、转场，预览单镜，再生成画面。没有分镜时，“下一步”不可用。</p></li><li><h3>合成导出</h3><p>设置字幕、背景音乐、音量和画面包装。“一键生成成片”依次补齐画面、生成配音并渲染；已有素材可复用。调整字幕或音效后，点击“重新出片”更新 MP4。</p></li><li><h3>封面发布</h3><p>查看和制作封面、整理发布文案，再下载需要的文件。等待保存状态显示成功后再关闭页面。</p></li></ol><p className="guide-note">AI 拆分镜、生图、配音会调用外部服务。手动重新生图可能再次计费；查询或下载失败时先查询原任务，不要反复重新生成。</p></section>
    <section id="local"><h2>本地安装与 API 配置</h2><p>从<Link href="/downloads">下载菜单</Link>获取 Windows 安装包。安装后双击“映刻”，启动器会在后台运行服务、自动打开浏览器；端口占用时会选择其他可用端口。</p><p>首次打开进入“本地 API 配置”。填写自己的 <a href="https://toapis.com/" target="_blank" rel="noopener noreferrer">ToAPIs（https://toapis.com/）</a> 密钥用于拆分镜和生图，<a href="https://console.volcengine.com/speech/app" target="_blank" rel="noopener noreferrer">火山引擎语音技术控制台（https://console.volcengine.com/speech/app）</a> 密钥用于旁白配音。保存不会发起收费请求，也不代表服务商已验证密钥有效。</p><p>已保存的密钥不回显；输入框留空保留原值，勾选“清除此密钥”并保存才会删除。安装包不附带平台密钥。</p>{localMode() && <Link className="button secondary" href="/local/settings">打开本机 API 配置</Link>}<p>开始菜单提供“API 配置”“使用文档”和“退出映刻”。关闭浏览器不会退出后台服务；存在渲染任务时，请等待完成后再退出。</p></section>
    <section id="data"><h2>项目与数据保存在哪里</h2><p>网站版数据保存在网站服务器。本地版默认保存在 <code>%LOCALAPPDATA%\Yingke\data</code>，API 配置在 <code>%LOCALAPPDATA%\Yingke\settings.json</code>。当前使用 JSON 与素材文件，不需要安装数据库。</p><p>升级程序保留用户数据，卸载默认也保留。备份时在退出程序后复制整个用户数据目录；配置文件包含密钥，请妥善保管。其他电脑和网站上的账号、项目不会自动同步。</p><p>项目默认私有。“公开到广场”只会在当前这套部署中公开；本地广场与官网广场彼此独立，不会自动上传作品。取消公开后，已被他人下载的内容不会从对方设备消失。</p></section>
    <section id="questions"><h2>常见问题</h2><details><summary>为什么开启音效后听不到？</summary><p>音效只在对应画面事件发生时播放。例如没有金句大字，就没有大字出场声。检查总开关、对应开关与音量；修改后需重新出片，旧 MP4 不会自动更新。</p></details><details><summary>渲染慢怎么办？</summary><p>1080P 视频需要逐帧渲染，长视频和复杂效果增加耗时。本地版使用电脑 CPU 和内存，请连接电源、保留磁盘空间，减少同时运行的高负载程序；不要重复提交同一任务。</p></details><details><summary>为什么修改后成片没有变化？</summary><p>实时预览与上次导出的 MP4 不同。修改字幕、包装、音量后要重新出片；修改旁白需重新配音，修改提示词需重新生成对应图片。</p></details><details><summary>API 调用失败怎么办？</summary><p>检查密钥、服务权限、账户余额及网络。本地版使用“API 配置”，网站版联系网站管理员。不要把完整密钥发到截图、聊天或公开项目中。</p></details></section>
  </div></div></main></>;
}
