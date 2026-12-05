/**
 * 町字索引のシャード境界をまたぐ前方一致。DOC.md §5.5
 */

import test from "node:test";
import assert from "node:assert/strict";

import { lookupTown } from "../dist/core/towns.js";
import { toKey } from "../dist/core/normalize.js";

const SHORT = ["282049", "0001000", "松風町", 0, "", 34.755, 135.328, 1];
const CHOME6 = ["282049", "0001006", "松風町", 6, "", 34.756, 135.329, 1];

/** 境界が「松風町6丁目」なので、短い「松風町」は前のシャードに入る */
const SHARDS = { oaza: { size: 2, bounds: ["", toKey("松風町6丁目")] }, kana: { size: 0, bounds: [] } };
const fetcher = {
  async get(p) {
    if (p === "oaza/0.json") return { [toKey("松風町")]: [SHORT] };
    if (p === "oaza/1.json") return { [toKey("松風町6丁目")]: [CHOME6] };
    throw new Error(`no ${p}`);
  },
};

test("シャード先頭キーより短い前方一致を前のシャードから拾う", async () => {
  const hits = await lookupTown(fetcher, SHARDS, "松風町7");
  assert.equal(hits[0]?.key, toKey("松風町"));
  assert.equal(hits[0]?.rest, "7");
});
