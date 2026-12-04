"use client";

import { useActionState } from "react";
import { authenticate, saveAdminPassword, savePassword, saveProfile, saveUser } from "@/app/account-actions";
import type { Account } from "@/lib/accounts";

function Feedback({ error, success }: { error?: string; success?: string }) {
  if (error) return <p className="banner is-error" role="alert">{error}</p>;
  if (success) return <p className="account-success" role="status">{success}</p>;
  return null;
}

export function AuthForm({ mode }: { mode: "login" | "register" | "admin-login" }) {
  const [state, action, pending] = useActionState(authenticate.bind(null, mode), {});
  const register = mode === "register";
  return <form className="account-form" action={action}>
    {register && <label>昵称<input className="input" name="name" autoComplete="nickname" maxLength={40} required /></label>}
    <label>邮箱<input className="input" name="email" type="email" autoComplete="username" maxLength={254} required /></label>
    <label>密码<input className="input" name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : undefined} maxLength={128} required aria-describedby={register ? "password-hint" : undefined} /></label>
    {register && <p className="account-help" id="password-hint">使用 12 到 128 个字符。</p>}
    <Feedback {...state} />
    <button className="button primary large" disabled={pending}>{pending ? "正在提交…" : register ? "创建账号" : "登录"}</button>
  </form>;
}

export function ProfileForm({ name, bio = "", avatarColor = "violet" }: { name: string; bio?: string; avatarColor?: string }) {
  const [state, action, pending] = useActionState(saveProfile, {});
  return <form className="account-form" action={action}>
    <label>昵称<input className="input" name="name" autoComplete="nickname" defaultValue={name} maxLength={40} required /></label>
    <fieldset className="member-color-field"><legend>头像配色</legend><div>
      {[["violet", "紫罗兰"], ["rose", "玫瑰粉"], ["blue", "晴空蓝"], ["green", "松石绿"]].map(([value, label]) =>
        <label key={value} className={`member-color-option avatar-${value}`}><input type="radio" name="avatarColor" value={value} defaultChecked={avatarColor === value} /><span>{label}</span></label>)}
    </div></fieldset>
    <label>个人简介<textarea className="input" name="bio" defaultValue={bio} maxLength={160} rows={3} placeholder="介绍一下你喜欢创作的内容" aria-describedby="bio-help" /></label>
    <p id="bio-help" className="account-help">最多 160 个字符。</p>
    <Feedback {...state} />
    <button className="button primary" disabled={pending}>{pending ? "正在保存…" : "保存资料"}</button>
  </form>;
}

export function PasswordForm({ admin = false }: { admin?: boolean }) {
  const [state, action, pending] = useActionState(admin ? saveAdminPassword : savePassword, {});
  return <form className="account-form" action={action}>
    <label>当前密码<input className="input" name="current" type="password" autoComplete="current-password" maxLength={128} required /></label>
    <label>新密码<input className="input" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required aria-describedby="new-password-hint" /></label>
    <p className="account-help" id="new-password-hint">使用 12 到 128 个字符。</p>
    <label>确认新密码<input className="input" name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
    <Feedback {...state} />
    <button className="button secondary" disabled={pending}>{pending ? "正在更新…" : "更新密码"}</button>
  </form>;
}

export function AdminUserForm({ user }: { user: Pick<Account, "id" | "disabled" | "email"> }) {
  const [state, action, pending] = useActionState(saveUser.bind(null, user.id), {});
  return <form className="account-user-form" action={action} aria-label={`管理 ${user.email}`}>
    <label>状态<select className="input" name="status" defaultValue={user.disabled ? "disabled" : "active"}>
      <option value="active">启用</option><option value="disabled">停用</option>
    </select></label>
    <button className="button secondary" disabled={pending}>{pending ? "正在保存…" : "保存"}</button>
    <Feedback {...state} />
  </form>;
}
