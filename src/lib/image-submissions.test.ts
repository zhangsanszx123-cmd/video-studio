import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { submitImageOnce } from "./image-submissions";
import { inWorkspace } from "./studio-data";

let root: string;
const previousRoot = process.env.VIDEO_STUDIO_DATA_DIR;
before(async () => { root = await mkdtemp(path.join(tmpdir(), "video-studio-image-submissions-")); process.env.VIDEO_STUDIO_DATA_DIR = root; });
after(async () => {
  if (previousRoot === undefined) delete process.env.VIDEO_STUDIO_DATA_DIR; else process.env.VIDEO_STUDIO_DATA_DIR = previousRoot;
  await rm(root, { recursive: true, force: true });
});
const input = (shotId: number) => ({ projectId: "123e4567-e89b-42d3-a456-426614174000", shotId, previousTaskId: "", payload: "image request" });

test("concurrent submissions and retries after a lost browser response call the provider once", async () => {
  let calls = 0;
  const submit = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 5)); return "paid-task"; };
  assert.deepEqual(await Promise.all([submitImageOnce(input(1), submit), submitImageOnce(input(1), submit)]), ["paid-task", "paid-task"]);
  // Read the on-disk receipt again, as a refreshed client or restarted process would.
  assert.equal(await submitImageOnce(input(1), submit), "paid-task");
  assert.equal(calls, 1);
});

test("ambiguous upstream outcomes stay blocked, including after prompt edits or a new retry", async () => {
  let calls = 0;
  const submit = async () => { calls++; throw new TypeError("response lost after provider accepted"); };
  await assert.rejects(submitImageOnce(input(2), submit), /阻止重复提交/);
  await assert.rejects(submitImageOnce(input(2), submit), /阻止重复提交/);
  await assert.rejects(submitImageOnce({ ...input(2), payload: "edited prompt" }, submit), /阻止重复提交/);
  await assert.rejects(submitImageOnce({ ...input(2), previousTaskId: "another-task" }, submit), /阻止重复提交/);
  assert.equal(calls, 1);
});

test("deliberate regeneration has a separate receipt, and workspaces remain isolated", async () => {
  let calls = 0;
  const submit = async () => `task-${++calls}`;
  assert.equal(await submitImageOnce(input(3), submit), "task-1");
  const regenerate = { ...input(3), previousTaskId: "task-1" };
  assert.equal(await submitImageOnce(regenerate, submit), "task-2");
  assert.equal(await submitImageOnce(regenerate, submit), "task-2");
  assert.equal(await inWorkspace({ id: "other-user", legacyWorkspace: false }, () => submitImageOnce(input(3), submit)), "task-3");
  assert.equal(calls, 3);
});
