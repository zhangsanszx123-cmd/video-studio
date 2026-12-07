import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { createProject, deleteProject, getProject, updateProject } from "./project-store";
import { inWorkspace, workspaceRoot } from "./studio-data";
import { cacheImageAsset, rememberImageTask } from "./assets";
import type { VideoJob } from "./video-jobs";

async function fixture(run: () => Promise<void>) {
  const root = await mkdtemp(path.join(tmpdir(), "studio-cleanup-"));
  const previous = process.env.VIDEO_STUDIO_DATA_DIR;
  process.env.VIDEO_STUDIO_DATA_DIR = root;
  try { await inWorkspace({ id: randomUUID(), legacyWorkspace: false }, run); }
  finally { if (previous === undefined) delete process.env.VIDEO_STUDIO_DATA_DIR; else process.env.VIDEO_STUDIO_DATA_DIR = previous; await rm(root, { recursive: true, force: true }); }
}
const file = (...parts: string[]) => path.join(workspaceRoot(), ...parts);
async function put(relative: string, value = "test") { const target = file(relative); await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, value); return target; }
function job(projectId: string, extra: Partial<VideoJob> = {}): VideoJob { return { id: randomUUID(), projectId, kind: "final", imageTaskId: "", shotId: 1, ratio: "16:9", seconds: 1, motion: "final", status: "completed", progress: 100, stage: "done", createdAt: Date.now(), updatedAt: Date.now(), ...extra }; }

test("deletion clears exclusive current and historical media, all render versions, and keeps billing receipts", () => fixture(async () => {
  const speech = randomUUID(), oldSpeech = randomUUID(), bgm = randomUUID(), sfx = randomUUID();
  const p = await createProject({ text: "a", tasks: { 1: "image-old" }, speechId: oldSpeech });
  await updateProject(p.id, { tasks: { 1: "image-current" }, speechId: speech, render: { bgmId: bgm, sfxCustom: { thud: sfx } } });
  const outputs: string[] = [];
  for (const name of ["assets/image-old.png", "assets/image-current.webp", "assets/image-receipt.jpg", ...[speech, oldSpeech].flatMap(id => [`speech/${id}.mp3`, `speech/${id}.json`, `speech/${id}.srt`]), `bgm/${bgm}.wav`, `bgm/${bgm}.json`, `sfx-custom/${sfx}.mp3`]) outputs.push(await put(name));
  const receipt = await put(`image-submissions/${p.id}/1/${"a".repeat(64)}.json`, JSON.stringify({ id: "image-receipt" }));
  const pending = await put(`image-submissions/${p.id}/2/pending.json`, "{}");
  for (const kind of ["final", "covers"] as const) {
    const j = job(p.id, { kind });
    for (const ext of ["json", "mp4", "png", "cover-3x4.png", "props.json", "srt", "log"]) outputs.push(await put(`video-jobs/${j.id}.${ext}`, ext === "json" ? JSON.stringify(j) : "test"));
    outputs.push(await put(`render/${j.id}/fonts/caption.otf`));
  }
  const unrelated = await put("assets/unrelated.png");
  await deleteProject(p.id);
  for (const name of outputs) assert.equal(existsSync(name), false, name);
  for (const name of [receipt, pending, unrelated]) assert.equal(existsSync(name), true, name);
  assert.equal(existsSync(file("projects", `${p.id}.json`)), false);
}));

test("shared assets survive until the last project is deleted; other users are isolated", () => fixture(async () => {
  const speech = randomUUID(), bgm = randomUUID();
  const input = { text: "shared", tasks: { 1: "shared" }, speechId: speech, render: { bgmId: bgm } };
  const a = await createProject(input), b = await createProject(input);
  const outputs = await Promise.all(["assets/shared.png", `speech/${speech}.mp3`, `bgm/${bgm}.mp3`].map(name => put(name)));
  const otherUser = await inWorkspace({ id: randomUUID(), legacyWorkspace: false }, () => put("assets/shared.png", "other user"));
  await deleteProject(a.id); outputs.forEach(name => assert.equal(existsSync(name), true));
  assert.equal((await getProject(b.id)).id, b.id);
  await deleteProject(b.id); outputs.forEach(name => assert.equal(existsSync(name), false));
  assert.equal(await readFile(otherUser, "utf8"), "other user");
}));

test("a retained render protects a shared old render and its transitive inputs", () => fixture(async () => {
  const a = await createProject({}), b = await createProject({});
  const source = job(a.id, { imageTaskId: "retained-image" });
  const consumer = job(b.id, { sourceJobIds: [source.id] });
  const sourceFile = await put(`video-jobs/${source.id}.json`, JSON.stringify(source));
  await put(`video-jobs/${consumer.id}.json`, JSON.stringify(consumer));
  const image = await put("assets/retained-image.png");
  await deleteProject(a.id);
  assert.equal(existsSync(sourceFile), true); assert.equal(existsSync(image), true);
  await getProject(b.id);
  await deleteProject(b.id);
  assert.equal(existsSync(sourceFile), false); assert.equal(existsSync(image), false);
}));

test("old render snapshots recover former speech, music and images without a media history", () => fixture(async () => {
  const p = await createProject({ text: "legacy" }), speech = randomUUID(), bgm = randomUUID();
  const j = job(p.id, { signature: JSON.stringify({ speech, tasks: { 1: "former" }, render: { bgmId: bgm } }) });
  await put(`video-jobs/${j.id}.json`, JSON.stringify(j));
  const outputs = await Promise.all([`speech/${speech}.mp3`, `bgm/${bgm}.wav`, "assets/former.png"].map(name => put(name)));
  await deleteProject(p.id); outputs.forEach(name => assert.equal(existsSync(name), false));
}));

test("a live render, including an old worker, blocks deletion without removing any project files", () => fixture(async () => {
  const p = await createProject({ tasks: { 1: "busy" } });
  const asset = await put("assets/busy.png");
  const j = job(p.id, { status: "rendering", updatedAt: 1, workerPid: process.pid });
  await put(`video-jobs/${j.id}.json`, JSON.stringify(j));
  await assert.rejects(deleteProject(p.id), /渲染任务/);
  assert.equal(existsSync(asset), true); await getProject(p.id);
}));

test("corrupt other-project metadata blocks deletion instead of hiding shared references", () => fixture(async () => {
  const p = await createProject({ tasks: { 1: "safe" } }), asset = await put("assets/safe.png");
  await put(`projects/${randomUUID()}.json`, "invalid json");
  await assert.rejects(deleteProject(p.id), /项目记录/);
  assert.equal(existsSync(asset), true); await getProject(p.id);
}));

test("junctions cannot redirect recursive render cleanup outside the workspace", () => fixture(async () => {
  const p = await createProject({}), j = job(p.id);
  await put(`video-jobs/${j.id}.json`, JSON.stringify(j));
  const outside = await put("keep/outside.txt");
  await mkdir(file("render"), { recursive: true });
  await symlink(file("keep"), file("render", j.id), process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(deleteProject(p.id), /链接/);
  assert.equal(await readFile(outside, "utf8"), "test"); await getProject(p.id);
}));

test("a download started before deletion cannot recreate the deleted image", t => fixture(async () => {
  const p = await createProject({ tasks: { 1: "race-image" } });
  await rememberImageTask("race-image");
  let finish!: (r: Response) => void;
  t.mock.method(globalThis, "fetch", () => new Promise<Response>(resolve => { finish = resolve; }));
  const downloading = cacheImageAsset("race-image", "https://files.toapis.xyz/a.png");
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  await deleteProject(p.id);
  finish(new Response(new Uint8Array([1, 2]), { headers: { "Content-Type": "image/png" } }));
  await assert.rejects(downloading, /已删除/);
  assert.equal(existsSync(file("assets", "race-image.png")), false);
}));
