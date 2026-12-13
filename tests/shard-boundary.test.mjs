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

test("「大字」を補った形は、補った文字を含む接頭辞が入るシャードだけを引く", async () => {
  const UEFUJI = ["112259", "0012000", "大字上藤沢", 0, "", 35.83, 139.4, 0];
  const bounds = ["", toKey("大字"), toKey("大字3"), toKey("大字上"), toKey("大字下"), toKey("字"), toKey("字上"), toKey("字下"), toKey("上")];
  const shards = { oaza: { size: bounds.length, bounds }, kana: { size: 0, bounds: [] } };
  const got = [];
  const f = {
    async get(p) {
      got.push(p);
      if (p === "oaza/3.json") return { [toKey("大字上藤沢")]: [UEFUJI] };
      return {};
    },
  };
  const hits = await lookupTown(f, shards, "上藤沢402-40");
  assert.equal(hits[0]?.key, toKey("大字上藤沢"));
  // 「大字」「大字3」のシャード（1, 2）は「大字上…」の接頭辞を含み得ないので引かない
  assert.ok(!got.includes("oaza/1.json") && !got.includes("oaza/2.json"), got.join(" "));
});
