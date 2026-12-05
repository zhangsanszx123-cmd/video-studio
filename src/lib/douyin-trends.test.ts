import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDouyinTrends } from "./douyin-trends";

test("hot chart preserves provider ranks and excludes the unranked pinned headline", () => {
  const result = parseDouyinTrends({ code: 200, data: { data: {
    active_time: "2026-12-05 12:00:00",
    word_list: [
      { word: "置顶话题", hot_value: 0 },
      { position: 2, sentence_id: "b", word: "第二个话题", hot_value: 123456 },
      { position: 1, sentence_id: "a", word: "话题 / 中文?", hot_value: 987654 },
    ],
    trending_list: [{ word: "上升话题", sentence_id: "c", hot_value: 0 }],
  } } }, 1234);
  assert.deepEqual(result.topics.map(item => item.rank), [1, 2]);
  assert.equal(result.topics[0].url, `https://www.douyin.com/search/${encodeURIComponent("话题 / 中文?")}`);
  assert.equal(result.topics[1].heat, 123456);
  assert.equal(result.rising[0].heat, 0);
  assert.equal(result.fetchedAt, 1234);
  assert.equal(result.sourceUpdatedAt, "2026-12-05 12:00:00");
});

test("provider errors and malformed or empty charts never become a successful chart", () => {
  for (const body of [null, { code: 401 }, { code: 200, data: {} }, { code: 200, data: { data: { word_list: [] } } }]) {
    assert.throws(() => parseDouyinTrends(body));
  }
});
