import assert from "node:assert/strict";
import { test } from "node:test";
import { isVideoJobActive, type VideoJob } from "./video-jobs";

const now = Date.now();
const job: VideoJob = {
  id: "5bc30c7e-ec73-42db-a611-ead92c4b744b", imageTaskId: "", shotId: 0,
  ratio: "16:9", seconds: 130, motion: "final", kind: "final",
  status: "rendering", progress: 13, stage: "正在渲染成片画面", createdAt: now, updatedAt: now,
};

test("a render worker that has exited releases its slot before the 15 minute fallback", t => {
  t.mock.method(process, "kill", (pid: number, signal: number) => {
    assert.equal(signal, 0, "checking liveness must not send a signal");
    if (pid === 1_000_001) throw Object.assign(new Error("process gone"), { code: "ESRCH" });
    return true;
  });
  assert.equal(isVideoJobActive({ ...job, workerPid: 1_000_001 }, now), false);
  assert.equal(isVideoJobActive({ ...job, workerPid: 1_000_002 }, now), true);
  assert.equal(isVideoJobActive({ ...job, updatedAt: now - 15 * 60_000 }, now), false);
});
