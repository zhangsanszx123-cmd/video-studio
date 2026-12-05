import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { accountForToken, changePassword, createFirstAdmin, listAccounts, loginAccount, logoutAccount, registerAccount, renameAccount, updateAccount } from "./accounts";
import { queryImageTask, rememberImageTask } from "./assets";
import { createProject, getProject, listProjects } from "./project-store";
import { inWorkspace, workspaceFor } from "./studio-data";

test("accounts keep legacy data and private workspaces isolated, including provider tasks", async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), "yingke-accounts-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.mock.method(globalThis, "fetch", async () => Response.json({ status: "completed" }));
  process.env.VIDEO_STUDIO_DATA_DIR = root;
  process.env.TOAPIS_API_KEY = "offline-test";
  const password = "some long test password";
  const register = (email: string) => registerAccount({ email, password });
  const legacy = await createProject({ name: "Legacy project" });
  const memberToken = await register("Member@example.com");
  const adminPassword = "different admin password";
  const adminTokens = await Promise.allSettled(["member@example.com", "second@example.com"]
    .map(email => createFirstAdmin({ name: "Admin", email, password: adminPassword })));
  const [first, second] = adminTokens;
  assert.notEqual(first.status, second.status);
  const adminEmail = first.status === "fulfilled" ? "member@example.com" : "second@example.com";
  const adminToken = await loginAccount(adminEmail, adminPassword, undefined, "admin");
  const admin = await accountForToken(adminToken, "admin");
  const member = await accountForToken(memberToken);
  assert.ok(admin && member);
  assert.equal(await accountForToken(adminToken), null);
  assert.equal(await accountForToken(memberToken, "admin"), null);
  await assert.rejects(() => loginAccount(member.email, password, undefined, "admin"));
  assert.equal(member.email, "member@example.com");
  assert.match(member.name, /^创作者[0-9a-f]{6}$/);
  assert.equal(member.bio, undefined);
  await renameAccount(member.id, "Creator", { bio: "  My creative studio  ", avatarColor: "blue" });
  const profile = await accountForToken(memberToken);
  assert.equal(profile?.name, "Creator");
  assert.equal(profile?.bio, "My creative studio");
  assert.equal(profile?.avatarColor, "blue");
  assert.throws(() => renameAccount(member.id, "Creator", { bio: "x".repeat(161), avatarColor: "blue" }));
  assert.throws(() => renameAccount(member.id, "Creator", { bio: "", avatarColor: "invalid" }));
  await assert.rejects(() => register("MEMBER@example.com"), /已注册/);
  await assert.rejects(() => listAccounts(member.id), /管理员/);
  await assert.rejects(() => updateAccount(member.id, member.id, true), /管理员/);
  assert.equal((await listAccounts(admin.id)).length, 1);

  const legacyOwner = { id: "legacy", legacyWorkspace: true };
  await inWorkspace(legacyOwner, () => rememberImageTask("private-task"));
  await assert.rejects(inWorkspace(member, () => queryImageTask("private-task")), /不存在/);
  assert.equal((await inWorkspace(legacyOwner, () => queryImageTask("private-task"))).status, "completed");
  const memberProject = await inWorkspace(member, () => createProject({ name: "Member project" }));
  await Promise.all([
    inWorkspace(member, async () => {
      await assert.rejects(getProject(legacy.id));
      assert.deepEqual((await listProjects()).map(project => project.id), [memberProject.id]);
    }),
    inWorkspace(legacyOwner, async () => {
      await assert.rejects(getProject(memberProject.id));
      assert.deepEqual((await listProjects()).map(project => project.id), [legacy.id]);
    }),
  ]);
  const otherToken = await loginAccount(member.email, password);
  const newPassword = "updated test password";
  const newToken = await changePassword(member.id, password, newPassword);
  assert.equal(await accountForToken(memberToken), null);
  assert.equal(await accountForToken(otherToken), null);
  await assert.rejects(() => loginAccount(member.email, password));
  await updateAccount(admin.id, member.id, true);
  assert.equal(await accountForToken(newToken), null);
  await assert.rejects(() => loginAccount(member.email, newPassword));
  await updateAccount(admin.id, member.id, false);
  const restoredToken = await loginAccount(member.email, newPassword);
  const restored = await accountForToken(restoredToken);
  assert.ok(restored);
  assert.equal(workspaceFor(restored), workspaceFor(member));
  const replacementAdminPassword = "new independent admin password";
  const replacementAdminToken = await changePassword(admin.id, adminPassword, replacementAdminPassword, "admin");
  assert.equal(await accountForToken(adminToken, "admin"), null);
  assert.ok(await accountForToken(replacementAdminToken, "admin"));
  assert.equal(await accountForToken(replacementAdminToken), null);
  await assert.rejects(() => loginAccount(adminEmail, adminPassword, undefined, "admin"));
  assert.ok(await accountForToken(restoredToken));
  await logoutAccount(replacementAdminToken, "admin");
  assert.equal(await accountForToken(replacementAdminToken, "admin"), null);
});
