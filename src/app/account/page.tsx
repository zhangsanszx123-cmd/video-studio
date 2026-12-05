import Link from "next/link";
import { signOut } from "@/app/account-actions";
import { PasswordForm, ProfileForm } from "@/components/account-forms";
import MemberIcon from "@/components/member-icon";
import { requireAccount } from "@/lib/session";
import { listProjects } from "@/lib/project-store";
import { inWorkspace } from "@/lib/studio-data";
import { projectSteps } from "@/lib/projects";
import "./member.css";

export const metadata = { title: "个人中心 · 映刻" };
const dateFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium" });
const navigation = [["overview", "创作概览"], ["profile", "个人资料"], ["security", "账号安全"]] as const;

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const user = await requireAccount();
  const { tab: requested } = await searchParams;
  const tab = requested === "profile" || requested === "security" ? requested : "overview";
  const projects = await inWorkspace(user, () => listProjects({ purgeAbandoned: false }));
  const completed = projects.filter(project => project.finalVideoId).length;
  const recent = projects.slice(0, 4);
  const avatarColor = ["violet", "rose", "blue", "green"].includes(user.avatarColor ?? "") ? user.avatarColor : "violet";
  return <div className="app-shell member-center">
    <header className="app-header">
      <Link className="brand" href="/"><span className="brand-mark" aria-hidden>映</span><span className="brand-name">映刻</span></Link>
      <span className="header-divider" aria-hidden /><span className="header-project">个人中心</span>
      <nav className="account-nav" aria-label="账号与工作台"><Link href="/">创作工作台<MemberIcon name="arrow" /></Link></nav>
    </header>
    <div className="member-layout">
      <aside className="member-sidebar">
        <div className="member-sidebar-user"><span className={`member-avatar avatar-${avatarColor}`}>{user.name.slice(0, 1).toUpperCase()}</span><strong>{user.name}</strong><span>{user.authProvider === "douyin" ? "抖音账号" : user.email}</span></div>
        <nav aria-label="个人中心">
          {navigation.map(([key, label]) => <Link key={key} href={`/account?tab=${key}`} aria-current={tab === key ? "page" : undefined}><MemberIcon name={key} />{label}</Link>)}
          <Link href="/"><MemberIcon name="projects" />我的项目</Link>
        </nav>
        <form action={signOut} className="member-signout"><button><MemberIcon name="exit" />退出登录</button></form>
      </aside>
      <main className="member-main">
        {tab === "overview" && <>
          <section className="member-welcome">
            <div className="member-welcome-copy"><p>我的创作空间</p><h1>{user.name}，欢迎回来</h1><span>{user.bio || "把想法变成画面，让每一次创作都有迹可循。"}</span><Link className="button primary" href="/">前往工作台<MemberIcon name="arrow" /></Link></div>
            <div className="member-film-art" aria-hidden><span className="member-film-frame frame-one" /><span className="member-film-frame frame-two" /><span className="member-film-play">▶</span></div>
          </section>
          <dl className="member-stats">
            <div><span className="member-stat-icon"><MemberIcon name="projects" /></span><dt>全部项目</dt><dd>{projects.length}<small>个</small></dd></div>
            <div><span className="member-stat-icon"><MemberIcon name="film" /></span><dt>已成片</dt><dd>{completed}<small>个</small></dd></div>
            <div><span className="member-stat-icon"><MemberIcon name="overview" /></span><dt>创作中的项目</dt><dd>{projects.length - completed}<small>个</small></dd></div>
          </dl>
          <section className="member-panel member-recent">
            <div className="member-section-heading"><div><h2>最近的创作</h2><p>接着上次的灵感，继续往下做。</p></div><Link href="/">全部项目<MemberIcon name="arrow" /></Link></div>
            {recent.length ? <div className="member-project-list">{recent.map(project => {
              const href = `/projects/${project.id}/${projectSteps[(project.shots.length ? project.step : 1) - 1].slug}`;
              return <Link href={href} className="member-project-row" key={project.id}>
                <span className="member-project-thumb"><MemberIcon name="film" /></span>
                <span className="member-project-copy"><strong>{project.meta.title || project.name}</strong><small>{project.shots.length} 个分镜 · {project.config.ratio} · {dateFormat.format(project.updatedAt)}更新</small></span>
                <span className={`member-project-status ${project.finalVideoId ? "complete" : ""}`}>{project.finalVideoId ? "已成片" : project.shots.length ? "制作中" : "草稿"}</span>
                <span className="member-project-open">继续创作<MemberIcon name="arrow" /></span>
              </Link>;
            })}</div> : <div className="member-empty"><MemberIcon name="film" /><h3>你的第一部作品，从这里开始</h3><p>到工作台新建项目，写下你想讲的故事。</p><Link href="/" className="button secondary">开始创作</Link></div>}
          </section>
          <div className="member-bottom-grid">
            <section className="member-panel member-shortcut"><MemberIcon name="profile" /><div><h2>让创作空间更有你的样子</h2><p>更新昵称、简介和头像配色。</p></div><Link href="/account?tab=profile" className="button ghost">编辑资料</Link></section>
            <section className="member-panel member-shortcut"><MemberIcon name="security" /><div><h2>账号与安全</h2><p>{user.authProvider === "douyin" ? "查看抖音登录绑定与当前会话。" : "查看登录邮箱，管理账号密码。"}</p></div><Link href="/account?tab=security" className="button ghost">管理账号</Link></section>
          </div>
        </>}
        {tab === "profile" && <>
          <div className="member-page-heading"><h1>个人资料</h1><p>更新你在映刻里的创作者名片。</p></div>
          <section className="member-panel member-profile-editor">
            <div className="member-profile-banner"><span className={`member-avatar avatar-${avatarColor}`}>{user.name.slice(0, 1).toUpperCase()}</span><div><h2>{user.name}</h2><p>{user.authProvider === "douyin" ? `抖音昵称：${user.douyinNickname || user.name}` : user.email}</p></div></div>
            <ProfileForm key={user.id} name={user.name} bio={user.bio} avatarColor={avatarColor} />
          </section>
        </>}
        {tab === "security" && <>
          <div className="member-page-heading"><h1>账号安全</h1><p>管理登录方式与当前会话，保护你的创作资料。</p></div>
          <section className="member-panel member-account-info"><h2>登录信息</h2><dl><div><dt>登录方式</dt><dd>{user.authProvider === "douyin" ? "抖音授权登录" : "邮箱与密码"}</dd></div>{user.authProvider !== "douyin" && <div><dt>登录邮箱</dt><dd>{user.email}</dd></div>}<div><dt>注册时间</dt><dd>{dateFormat.format(user.createdAt)}</dd></div><div><dt>用户 ID</dt><dd>{user.id}</dd></div></dl></section>
          {user.authProvider !== "douyin" && <section className="member-panel member-password"><h2>修改密码</h2><p>更新成功后，其他设备需要重新登录。</p><PasswordForm key={user.id} /></section>}
          <section className="member-panel member-session"><div><h2>当前登录</h2><p>在这台设备上退出映刻账号。</p></div><form action={signOut}><button className="button ghost">退出登录</button></form></section>
        </>}
      </main>
    </div>
  </div>;
}
