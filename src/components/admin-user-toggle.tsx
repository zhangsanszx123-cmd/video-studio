"use client";
import { useActionState } from "react";
import { saveUser } from "@/app/account-actions";

export default function AdminUserToggle({ id, disabled }: { id: string; disabled: boolean }) {
  const [state, action, pending] = useActionState(saveUser.bind(null, id), {});
  return <form action={action} className="console-toggle">
    <input type="hidden" name="status" value={disabled ? "active" : "disabled"} />
    <button className={disabled ? "console-text-action" : "console-text-action danger"} disabled={pending}>{pending ? "处理中…" : disabled ? "启用" : "禁用"}</button>
    {state.error && <p className="console-inline-error" role="alert">{state.error}</p>}
    {state.success && <span className="console-sr-only" role="status">{state.success}</span>}
  </form>;
}
