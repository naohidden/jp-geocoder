/**
 * 郵便番号の解決。fetcher を差し替えてデータ非依存でテストする（DOC.md §3.3）。
 */

import test from "node:test";
import assert from "node:assert/strict";

import { createGeocoder, normalizePostalCode } from "../dist/index.js";
import { toKey } from "../dist/core/normalize.js";
import { toKanaKey } from "../dist/core/kana.js";
import { splitTown } from "../scripts/lib/postal.mjs";

const CITIES = {
  generated: "2026-12-06",
  source: "test",
  cities: [
    { code: "13", pref: "13", name: "東京都", level: "pref", k: [toKey("東京都")], kk: [toKanaKey("トウキョウト")], lat: 35.68, lng: 139.75 },
    { code: "131121", pref: "13", name: "世田谷区", level: "special_ward", k: [toKey("世田谷区")], kk: [toKanaKey("セタガヤク")], lat: 35.64, lng: 139.65, towns: 277 },
    { code: "133621", pref: "13", name: "利島村", level: "city", k: [toKey("利島村")], kk: [toKanaKey("トシマムラ")], lat: 34.52, lng: 139.28, towns: 1 },
  ],
};

const POSTAL_154 = {
  1540004: [["131121", "太子堂", "", 35.6443, 139.6669, 1]],
  1540001: [
    ["131121", "池尻", "", 35.65, 139.68, 1],
    ["131121", "池尻", "1〜4丁目", 35.651, 139.681, 1],
  ],
};
const POSTAL_100 = { 1000301: [["133621", "", "", 34.52, 139.28, 0]] };

const fetcher = {
  async get(path) {
    if (path === "cities.json") return CITIES;
    if (path === "postal/154.json") return POSTAL_154;
    if (path === "postal/100.json") return POSTAL_100;
    throw new Error(`no ${path}`);
  },
};
const geo = createGeocoder({ baseUrl: "http://test/v1", fetcher });

test("郵便番号から住所と町字の代表点を返す", async () => {
  const r = await geo.lookupPostalCode("154-0004");
  assert.equal(r.postalCode, "1540004");
  assert.equal(r.addresses.length, 1);
  const a = r.addresses[0];
  assert.equal(a.address, "東京都世田谷区太子堂");
  assert.equal(a.pref, "東京都");
  assert.equal(a.city, "世田谷区");
  assert.equal(a.town, "太子堂");
  assert.equal(a.lgCode, "131121");
  assert.deepEqual([a.lat, a.lng], [35.6443, 139.6669]);
  assert.equal(a.matchLevel, "oaza");
  assert.equal(a.accuracy, "representative");
  assert.ok(r.attribution.includes("日本郵便 郵便番号データ"));
});

test("全角・〒・ハイフンの有無を問わない", async () => {
  for (const input of ["〒１５４−０００４", "1540004", "154 0004", "郵便番号154-0004"]) {
    const r = await geo.lookupPostalCode(input);
    assert.equal(r.postalCode, "1540004", input);
    assert.equal(r.addresses.length, 1, input);
  }
});

test("1つの番号が複数の町域を指せば全部返し、補足も返す", async () => {
  const r = await geo.lookupPostalCode("1540001");
  assert.equal(r.addresses.length, 2);
  assert.equal(r.addresses[1].detail, "1〜4丁目");
  assert.equal(r.addresses[0].detail, undefined);
});

test("市区町村全域の番号は町域を空にして市区町村の代表点を返す", async () => {
  const r = await geo.lookupPostalCode("100-0301");
  assert.equal(r.addresses[0].town, "");
  assert.equal(r.addresses[0].address, "東京都利島村");
  assert.equal(r.addresses[0].matchLevel, "city");
});

test("存在しない番号・郵便番号でない入力は空で返す（例外にしない）", async () => {
  const none = await geo.lookupPostalCode("154-9999");
  assert.equal(none.postalCode, "1549999");
  assert.deepEqual(none.addresses, []);
  const noFile = await geo.lookupPostalCode("999-0000");
  assert.deepEqual(noFile.addresses, []);
  const bad = await geo.lookupPostalCode("12-345");
  assert.equal(bad.postalCode, null);
  assert.deepEqual(bad.addresses, []);
});

test("normalizePostalCode は7桁の数字だけを返す", () => {
  assert.equal(normalizePostalCode("〒154-0004"), "1540004");
  assert.equal(normalizePostalCode("１５４ー０００４"), "1540004");
  assert.equal(normalizePostalCode("15400041"), null);
  assert.equal(normalizePostalCode("abc"), null);
});

test("geocode は住所の先頭の郵便番号を読み飛ばす", async () => {
  for (const input of ["〒154-0004 東京都世田谷区太子堂", "154-0004東京都世田谷区太子堂", "〒1540004　東京都世田谷区太子堂"]) {
    const r = await geo.geocode(input);
    assert.equal(r.candidates[0]?.components.city, "世田谷区", input);
  }
});

test("日本郵便の町域表記を名称と補足に分ける", () => {
  assert.deepEqual(splitTown("以下に掲載がない場合", "札幌市中央区"), { name: "", detail: "", probe: "" });
  assert.deepEqual(splitTown("利島村一円", "利島村"), { name: "", detail: "", probe: "" });
  assert.deepEqual(splitTown("粟島浦村一円", "岩船郡粟島浦村"), { name: "", detail: "", probe: "" });
  assert.deepEqual(splitTown("大通西（１〜１９丁目）", "札幌市中央区"), { name: "大通西", detail: "1〜19丁目", probe: "大通西" });
  assert.deepEqual(splitTown("穴明２２地割、穴明２３地割", "和賀郡西和賀町"), {
    name: "穴明22地割、穴明23地割",
    detail: "",
    probe: "穴明22地割",
  });
  // 「一円」で終わっても市区町村全域でなければ町域として扱う（多賀町一円）
  assert.equal(splitTown("一円", "犬上郡多賀町").name, "一円");
});
