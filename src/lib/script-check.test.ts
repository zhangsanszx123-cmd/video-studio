import { test } from "node:test";
import assert from "node:assert/strict";
import { charsPerSecond, checkScript, normalizeSpeed } from "./script-check";

test("strong script passes all checks", () => {
  const text = "道家识人术就一条：反过来看。" + "不看相，不问卦，就看一样，看他多什么。".repeat(5) + "你觉得呢？关注我，下期讲更多。";
  const r = checkScript(text);
  assert.equal(r.score, 4, JSON.stringify(r.checks));
});

test("weak script is flagged with actionable tips", () => {
  const r = checkScript("今天我想和大家聊一聊关于我们日常生活当中经常会遇到的一些人际交往方面的问题和一些看法以及思考");
  const labels = r.checks.filter(c => !c.ok).map(c => c.label);
  assert.equal(labels.length, 4);
  assert.match(labels.join(), /钩子/);
  assert.match(labels.join(), /过长/);
});

test("duration estimate uses spoken characters only", () => {
  assert.equal(checkScript("一二三四五，六七八九。").chars, 9);
  assert.equal(checkScript("一二三四五，六七八九。").seconds, 2);
});

test("speech speed is clamped and scales duration estimates", () => {
  assert.equal(normalizeSpeed(undefined), 1);
  assert.equal(normalizeSpeed("abc"), 1);
  assert.equal(normalizeSpeed(0), 1);
  assert.equal(normalizeSpeed(3), 1.5);
  assert.equal(normalizeSpeed(0.2), 0.8);
  assert.equal(normalizeSpeed(1.234), 1.23);
  assert.equal(charsPerSecond(1.2), 4.5 * 1.2);
  assert.equal(checkScript("一二三四五，六七八九。", "抖音", 1.5).seconds, 9 / (4.5 * 1.5));
});
