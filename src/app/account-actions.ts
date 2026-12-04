"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AccountError, changePassword, loginAccount, logoutAccount, registerAccount, renameAccount, updateAccount } from "@/lib/accounts";
import { requireAccount, requireAdmin, sessionToken, setSession } from "@/lib/session";

type FormState = { error?: string; success?: string };
const globals = globalThis as typeof globalThis & { studioAuthLimits?: Map<string, { count: number; until: number }> };
const attempts = globals.studioAuthLimits ??= new Map();

function allowAttempt(key: string, limit: number) {
  const now = Date.now();
  for (const [id, entry] of attempts) if (entry.until <= now) attempts.delete(id);
  const entry = attempts.get(key) ?? { count: 0, until: now + 60_000 };
  if (entry.count >= limit) throw new AccountError("提交过于频繁，请稍后再试。");
  entry.count++;
  attempts.set(key, entry);
}

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

function failure(error: unknown): FormState {
  if (error instanceof AccountError) return { error: error.message };
  console.error("Account operation failed", error);
  return { error: "暂时无法完成操作，请稍后再试。" };
}

export async function authenticate(mode: "login" | "register" | "admin-login", _state: FormState, form: FormData): Promise<FormState> {
  const realm = mode === "admin-login" ? "admin" : "user";
  const registering = mode === "register";
  try {
    if (!["login", "register", "admin-login"].includes(mode)) throw new AccountError("操作无效。");
    allowAttempt(mode, registering ? 20 : 100);
    const email = field(form, "email").trim().toLowerCase();
    const password = field(form, "password");
    if (!email || email.length > 254 || !password || password.length > 128) throw new AccountError("请输入有效的邮箱和密码。");
    allowAttempt(`email:${realm}:${email}`, 8);
    const previous = await sessionToken(realm);
    const token = registering
      ? await registerAccount({ email, password, name: field(form, "name") }, previous)
      : await loginAccount(email, password, previous, realm);
    await setSession(token, realm);
  } catch (error) {
    return failure(error);
  }
  redirect(realm === "admin" ? "/admin" : "/");
}

export async function signOut() {
  await logoutAccount(await sessionToken());
  await setSession("");
  redirect("/");
}

export async function signOutAdmin() {
  await requireAdmin();
  await logoutAccount(await sessionToken("admin"), "admin");
  await setSession("", "admin");
  redirect("/admin/login");
}

export async function saveProfile(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireAccount();
  try {
    const profile = form.has("bio") ? { bio: field(form, "bio"), avatarColor: field(form, "avatarColor") } : undefined;
    await renameAccount(user.id, field(form, "name"), profile);
    revalidatePath("/account");
    return { success: "个人资料已保存。" };
  } catch (error) {
    return failure(error);
  }
}

export async function savePassword(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireAccount();
  try {
    allowAttempt(`password:${user.id}`, 8);
    const password = field(form, "password");
    if (password !== field(form, "confirmation")) throw new AccountError("两次输入的新密码不一致。");
    await setSession(await changePassword(user.id, field(form, "current"), password));
    return { success: "密码已更新，其他设备已退出登录。" };
  } catch (error) {
    return failure(error);
  }
}

export async function saveAdminPassword(_state: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    allowAttempt(`admin-password:${admin.id}`, 8);
    const password = field(form, "password");
    if (password !== field(form, "confirmation")) throw new AccountError("两次输入的新密码不一致。");
    await setSession(await changePassword(admin.id, field(form, "current"), password, "admin"), "admin");
    return { success: "后台密码已更新，其他后台登录已失效。" };
  } catch (error) {
    return failure(error);
  }
}

export async function saveUser(id: string, _state: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    const status = field(form, "status");
    if (status !== "active" && status !== "disabled") {
      throw new AccountError("请选择有效的账号状态。");
    }
    await updateAccount(admin.id, id, status === "disabled");
    revalidatePath("/admin");
    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${id}`);
    return { success: "用户设置已保存。" };
  } catch (error) {
    return failure(error);
  }
}
