function DouyinMark() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 3.4c.4 2.4 1.8 3.9 4.4 4.3v3.1a9 9 0 0 1-4.2-1.3v6.2a5.9 5.9 0 1 1-5.9-5.9h.8v3.2a2.8 2.8 0 1 0 2 2.7V3.4h2.9Z" /></svg>;
}

export default function DouyinLogin({ error }: { error?: string }) {
  return <div className="douyin-login">
    {error && <p className="banner is-error" role="alert">{error}</p>}
    <a className="douyin-login-button" href="/api/auth/douyin/start"><DouyinMark /><span>使用抖音扫码登录</span></a>
    <p className="douyin-login-note">将打开抖音官方授权页。授权后会读取头像、昵称和账号标识，用于创建你的映刻工作区。</p>
    <div className="douyin-login-trust"><span>无需设置新密码</span><span>随时可在抖音取消授权</span></div>
  </div>;
}
