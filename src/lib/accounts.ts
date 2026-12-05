import "server-only";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { withLock } from "./lock";
import { replaceFile } from "./replace-file";
import { studioRoot } from "./studio-data";

export type Account = {
  id: string;
  email: string;
  name: string;
  disabled: boolean;
  legacyWorkspace: boolean;
  createdAt: number;
  bio?: string;
  avatarColor?: string;
  authProvider?: "password" | "douyin";
  douyinOpenId?: string;
  douyinUnionId?: string;
  douyinNickname?: string;
  douyinAvatar?: string;
};
type User = Account & { passwordHash?: string };
type Session = { userId: string; expiresAt: number };
type Accounts = { users: User[]; sessions: Record<string, Session> };
export type AccountRealm = "user" | "admin";
const accountFiles = { user: "accounts.json", admin: "admin-accounts.json" };
const accountFile = (realm: AccountRealm) => path.join(/*turbopackIgnore: true*/ studioRoot(), accountFiles[realm]);
export const sessionSeconds = 7 * 24 * 60 * 60;
export class AccountError extends Error {}

async function readAccounts(realm: AccountRealm = "user"): Promise<Accounts> {
  try {
    return JSON.parse(await readFile(/*turbopackIgnore: true*/ accountFile(realm), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { users: [], sessions: {} };
  }
}

function changeAccounts<T>(change: (data: Accounts) => T, realm: AccountRealm = "user") {
  return withLock(`accounts:${realm}`, async () => {
    const data = await readAccounts(realm);
    const result = change(data);
    for (const [digest, session] of Object.entries(data.sessions)) {
      if (session.expiresAt <= Date.now()) delete data.sessions[digest];
    }
    const root = studioRoot();
    await mkdir(root, { recursive: true });
    const pending = path.join(root, `accounts.${randomUUID()}.tmp`);
    try {
      await writeFile(pending, JSON.stringify(data), { mode: 0o600 });
      replaceFile(pending, accountFile(realm));
    } finally {
      await rm(pending, { force: true }).catch(() => {});
    }
    return result;
  });
}

function publicAccount(user: User): Account {
  const { id, email, name, disabled, legacyWorkspace, createdAt, bio, avatarColor, authProvider, douyinOpenId, douyinUnionId, douyinNickname, douyinAvatar } = user;
  return { id, email, name, disabled, legacyWorkspace, createdAt, bio, avatarColor, authProvider, douyinOpenId, douyinUnionId, douyinNickname, douyinAvatar };
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(password, salt)).toString("hex")}`;
}

async function passwordMatches(password: string, hash?: string) {
  const [salt, key] = (hash ?? `${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
  const match = timingSafeEqual(await derive(password, salt), Buffer.from(key, "hex"));
  return Boolean(hash) && match;
}

function validName(value: string) {
  const name = value.trim();
  if (!name || name.length > 40) throw new AccountError("请输入 1 到 40 个字符的昵称。");
  return name;
}

function validatePassword(password: string) {
  if (password.length < 12 || password.length > 128) throw new AccountError("密码须为 12 到 128 个字符。");
}

function addSession(data: Accounts, userId: string, previous?: string) {
  if (previous) delete data.sessions[digest(previous)];
  const token = randomBytes(32).toString("base64url");
  data.sessions[digest(token)] = { userId, expiresAt: Date.now() + sessionSeconds * 1000 };
  return token;
}

function invalidateSessions(data: Accounts, id: string) {
  for (const [key, session] of Object.entries(data.sessions)) {
    if (session.userId === id) delete data.sessions[key];
  }
}

type Credentials = { name: string; email: string; password: string };

async function newAccount(input: Credentials): Promise<User> {
  const email = input.email.trim().toLowerCase();
  const name = validName(input.name);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AccountError("请输入有效的邮箱地址。");
  validatePassword(input.password);
  const passwordHash = await hashPassword(input.password);
  return { id: randomUUID(), email, name, legacyWorkspace: false, disabled: false, createdAt: Date.now(), passwordHash, authProvider: "password" };
}

export type DouyinProfile = {
  openId: string;
  unionId?: string;
  nickname: string;
  avatar?: string;
};

export async function loginDouyinAccount(profile: DouyinProfile, previous?: string) {
  const openId = profile.openId.trim();
  if (!openId || openId.length > 128) throw new AccountError("抖音账号标识无效，请重新授权。");
  const nickname = validName(profile.nickname || "抖音用户");
  return changeAccounts(data => {
    let user = data.users.find(item => item.douyinOpenId === openId);
    if (user?.disabled) throw new AccountError("该账号已停用，请联系管理员。");
    if (!user) {
      user = {
        id: randomUUID(),
        email: "",
        name: nickname,
        disabled: false,
        legacyWorkspace: false,
        createdAt: Date.now(),
        authProvider: "douyin",
        douyinOpenId: openId,
      };
      data.users.push(user);
    }
    user.authProvider = "douyin";
    user.douyinOpenId = openId;
    user.douyinUnionId = profile.unionId?.slice(0, 128);
    user.douyinNickname = nickname;
    user.douyinAvatar = profile.avatar?.slice(0, 2048);
    return addSession(data, user.id, previous);
  });
}

export async function linkDouyinAccount(id: string, profile: DouyinProfile, previous?: string) {
  const openId = profile.openId.trim();
  if (!openId || openId.length > 128) throw new AccountError("抖音账号标识无效，请重新授权。");
  const nickname = validName(profile.nickname || "抖音用户");
  return changeAccounts(data => {
    if (data.users.some(item => item.id !== id && item.douyinOpenId === openId)) {
      throw new AccountError("该抖音账号已绑定其他映刻用户。");
    }
    const user = data.users.find(item => item.id === id && !item.disabled);
    if (!user) throw new AccountError("当前登录已失效，请重新登录。");
    user.authProvider = "douyin";
    user.douyinOpenId = openId;
    user.douyinUnionId = profile.unionId?.slice(0, 128);
    user.douyinNickname = nickname;
    user.douyinAvatar = profile.avatar?.slice(0, 2048);
    delete user.passwordHash;
    invalidateSessions(data, id);
    return addSession(data, id, previous);
  });
}

export async function registerAccount(input: Omit<Credentials, "name"> & { name?: string }, previous?: string) {
  const user = await newAccount({ ...input, name: input.name?.trim() || `创作者${randomBytes(3).toString("hex")}` });
  return changeAccounts(data => {
    if (data.users.some(account => account.email === user.email)) throw new AccountError("该邮箱已注册，请直接登录。");
    data.users.push(user);
    return addSession(data, user.id, previous);
  });
}

export async function createFirstAdmin(input: Credentials) {
  const user = await newAccount(input);
  const root = studioRoot();
  await mkdir(root, { recursive: true });
  const pending = path.join(root, `admin-accounts.${randomUUID()}.tmp`);
  try {
    await writeFile(pending, JSON.stringify({ users: [user], sessions: {} }), { mode: 0o600, flag: "wx" });
    // Publishing through a hard link fails atomically if an administrator store already exists.
    await link(pending, accountFile("admin"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new AccountError("管理员账号已存在。");
    throw error;
  } finally {
    await rm(pending, { force: true }).catch(() => {});
  }
}

export async function loginAccount(email: string, password: string, previous?: string, realm: AccountRealm = "user") {
  const user = (await readAccounts(realm)).users.find(user => user.email === email.trim().toLowerCase());
  const loginError = "邮箱或密码不正确，或账号已停用。";
  if (password.length > 128 || !(await passwordMatches(password, user?.passwordHash)) || !user || user.disabled) throw new AccountError(loginError);
  return changeAccounts(data => {
    const current = data.users.find(item => item.id === user.id);
    if (!current || current.disabled || current.passwordHash !== user.passwordHash) throw new AccountError(loginError);
    return addSession(data, user.id, previous);
  }, realm);
}

export async function accountForToken(token?: string, realm: AccountRealm = "user") {
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const data = await readAccounts(realm);
  const session = data.sessions[digest(token)];
  if (!session || session.expiresAt <= Date.now()) return null;
  const user = data.users.find(user => user.id === session.userId && !user.disabled);
  return user ? publicAccount(user) : null;
}

export async function logoutAccount(token?: string, realm: AccountRealm = "user") {
  if (token) await changeAccounts(data => { delete data.sessions[digest(token)]; }, realm);
}

export function renameAccount(id: string, name: string, profile?: { bio: string; avatarColor: string }) {
  const nickname = validName(name);
  if (profile && (profile.bio.length > 160 || !["violet", "rose", "blue", "green"].includes(profile.avatarColor))) {
    throw new AccountError("简介不能超过 160 个字符，请选择有效的头像配色。");
  }
  return changeAccounts(data => {
    const user = data.users.find(user => user.id === id && !user.disabled);
    if (!user) throw new AccountError("请重新登录。");
    user.name = nickname;
    if (profile) {
      user.bio = profile.bio.trim();
      user.avatarColor = profile.avatarColor;
    }
  });
}

export async function changePassword(id: string, current: string, password: string, realm: AccountRealm = "user") {
  validatePassword(password);
  const user = (await readAccounts(realm)).users.find(user => user.id === id && !user.disabled);
  if (!user || current.length > 128 || !(await passwordMatches(current, user.passwordHash))) throw new AccountError("当前密码不正确。");
  const passwordHash = await hashPassword(password);
  return changeAccounts(data => {
    const latest = data.users.find(user => user.id === id && !user.disabled);
    if (!latest || latest.passwordHash !== user.passwordHash) throw new AccountError("账号已更新，请重新登录。");
    latest.passwordHash = passwordHash;
    invalidateSessions(data, id);
    return addSession(data, id);
  }, realm);
}

async function checkAdmin(adminId: string) {
  if (!(await readAccounts("admin")).users.some(user => user.id === adminId && !user.disabled)) throw new AccountError("需要管理员权限。");
}

export async function listAccounts(adminId: string) {
  await checkAdmin(adminId);
  const { users } = await readAccounts();
  return users.map(publicAccount).sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateAccount(adminId: string, id: string, disabled: boolean) {
  await checkAdmin(adminId);
  return changeAccounts(data => {
    const user = data.users.find(user => user.id === id);
    if (!user) throw new AccountError("用户不存在。");
    if (user.disabled !== disabled) invalidateSessions(data, id);
    user.disabled = disabled;
  });
}
