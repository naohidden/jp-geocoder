/**
 * 住所で省略されがちな表記の解決。
 *   - 「大字」「字」の省略（先頭・途中とも）。返却値からも「大字」を外す
 *   - 政令指定都市の行政区の省略（「名古屋市新栄」）
 *   - 丁目の省略（「土生町12」）が番地の数字の途中で当たらないこと
 *   - 甲・乙付きの地番（「阿保乙331」）
 *   - 区を省いて区が決まらないときは決め打ちしない
 *
 * fetcher を差し替えてデータ非依存でテストする（DOC.md §3.3）。
 */

import test from "node:test";
import assert from "node:assert/strict";

import { createGeocoder } from "../dist/index.js";
import { toKey } from "../dist/core/normalize.js";
import { toKanaKey } from "../dist/core/kana.js";
import { trimOazaMarker } from "../dist/core/towns.js";

/**
 * cities.json の1件を作る。
 * @param {object} c 都道府県・市区町村の属性
 * @returns {object} cities.json のレコード
 */
const city = (c) => ({ k: [toKey(c.name)], kk: [toKanaKey("テスト")], ...c });

const CITIES = {
  generated: "2026-12-06",
  source: "test",
  cities: [
    city({ code: "11", pref: "11", name: "埼玉県", level: "pref", lat: 35.85, lng: 139.64 }),
    city({ code: "13", pref: "13", name: "東京都", level: "pref", lat: 35.68, lng: 139.75 }),
    city({ code: "23", pref: "23", name: "愛知県", level: "pref", lat: 35.18, lng: 136.9 }),
    city({ code: "112259", pref: "11", name: "入間市", level: "city", lat: 35.83, lng: 139.39, towns: 565 }),
    city({ code: "131126", pref: "13", name: "世田谷区", level: "special_ward", lat: 35.64, lng: 139.65, towns: 277 }),
    city({ code: "234478", pref: "23", name: "武豊町", level: "city", county: "知多郡", lat: 34.85, lng: 136.91, towns: 316 }),
    city({ code: "41", pref: "41", name: "佐賀県", level: "pref", lat: 33.25, lng: 130.3 }),
    city({ code: "47", pref: "47", name: "沖縄県", level: "pref", lat: 26.21, lng: 127.68 }),
    city({ code: "412040", pref: "41", name: "多久市", level: "city", lat: 33.29, lng: 130.11, towns: 60 }),
    city({ code: "472140", pref: "47", name: "宮古島市", level: "city", lat: 24.8, lng: 125.28, towns: 400 }),
    city({ code: "28", pref: "28", name: "兵庫県", level: "pref", lat: 34.69, lng: 135.18 }),
    city({ code: "01", pref: "01", name: "北海道", level: "pref", lat: 43.06, lng: 141.35 }),
    city({ code: "234257", pref: "23", name: "蟹江町", level: "city", county: "海部郡", lat: 35.13, lng: 136.79, towns: 120 }),
    city({ code: "282014", pref: "28", name: "姫路市", level: "city", lat: 34.81, lng: 134.69, towns: 900 }),
    city({ code: "012076", pref: "01", name: "帯広市", level: "city", lat: 42.92, lng: 143.2, towns: 300 }),
    city({ code: "012025", pref: "01", name: "函館市", level: "city", lat: 41.77, lng: 140.73, towns: 300 }),
    city({ code: "111007", pref: "11", name: "さいたま市", level: "city", lat: 35.86, lng: 139.65, towns: 0 }),
    {
      code: "111074",
      pref: "11",
      name: "さいたま市浦和区",
      level: "ward",
      k: [toKey("浦和区"), toKey("さいたま市浦和区")],
      kk: [toKanaKey("ウラワク")],
      parent: "111007",
      lat: 35.86,
      lng: 139.65,
      towns: 60,
    },
    {
      code: "111091",
      pref: "11",
      name: "さいたま市岩槻区",
      level: "ward",
      k: [toKey("岩槻区"), toKey("さいたま市岩槻区")],
      kk: [toKanaKey("イワツキク")],
      parent: "111007",
      lat: 35.95,
      lng: 139.7,
      towns: 120,
    },
    {
      code: "111031",
      pref: "11",
      name: "さいたま市大宮区",
      level: "ward",
      k: [toKey("大宮区"), toKey("さいたま市大宮区")],
      kk: [toKanaKey("オオミヤク")],
      parent: "111007",
      lat: 35.91,
      lng: 139.63,
      towns: 200,
    },
    city({ code: "07", pref: "07", name: "福島県", level: "pref", lat: 37.75, lng: 140.47 }),
    city({ code: "072028", pref: "07", name: "会津若松市", level: "city", lat: 37.49, lng: 139.93, towns: 500 }),
    city({ code: "27", pref: "27", name: "大阪府", level: "pref", lat: 34.69, lng: 135.52 }),
    city({ code: "272027", pref: "27", name: "岸和田市", level: "city", lat: 34.46, lng: 135.37, towns: 300 }),
    city({ code: "231002", pref: "23", name: "名古屋市", level: "city", lat: 35.18, lng: 136.9, towns: 0 }),
    {
      code: "231061",
      pref: "23",
      name: "名古屋市中区",
      level: "ward",
      k: [toKey("中区"), toKey("名古屋市中区")],
      kk: [toKanaKey("ナカク")],
      parent: "231002",
      lat: 35.16,
      lng: 136.9,
      towns: 200,
    },
    {
      code: "231011",
      pref: "23",
      name: "名古屋市千種区",
      level: "ward",
      k: [toKey("千種区"), toKey("名古屋市千種区")],
      kk: [toKanaKey("チクサク")],
      parent: "231002",
      lat: 35.17,
      lng: 136.94,
      towns: 150,
    },
  ],
};

/** [lg_code, machiaza_id, 大字, 丁目, 小字, lat, lng, flags] */
const KAMIFUJISAWA = ["112259", "0001000", "大字上藤沢", 0, "", 35.82, 139.398, 0];
const SETAGAYA_KAMIFUJISAWA = ["131126", "0099000", "上藤沢", 0, "", 35.6, 139.6, 0];
const KAWAWAKI = ["234478", "0002000", "字川脇", 0, "", 34.8505, 136.9218, 0];
const SHINSAKAE = ["231061", "0003001", "新栄", 1, "", 35.1683, 136.9154, 1];
const HABU = ["272027", "0004000", "土生町", 0, "", 34.4521, 135.3812, 0];
const HABU_1 = ["272027", "0004001", "土生町", 1, "", 34.4602, 135.3771, 1];
const HABU_12 = ["272027", "0004012", "土生町", 12, "", 34.4489, 135.3856, 1];
const TAKUBARU = ["412040", "0006000", "北多久町大字多久原", 0, "", 33.2951, 130.1102, 0];
const HIGASHINAKASONE = ["472140", "0007000", "平良", 0, "字東仲宗根", 24.8051, 125.2853, 0];
const HIRARA = ["472140", "0007999", "平良", 0, "", 24.79, 125.28, 0];
const NISHINOMORI = ["234257", "0008000", "大字西之森", 0, "", 35.12, 136.77, 0];
const TAKAKASU = ["234257", "0008001", "大字西之森", 0, "字高粕", 35.131, 136.781, 0];
const ABO = ["282014", "0009000", "阿保", 0, "", 34.83, 134.71, 0];
const URAWA_NAKA2 = ["111074", "0010002", "仲町", 2, "", 35.861, 139.651, 1];
const IWATSUKI_NAKA2 = ["111091", "0011002", "仲町", 2, "", 35.946, 139.706, 1];
const OMIYA_NAKA2 = ["111031", "0014002", "仲町", 2, "", 35.905, 139.628, 1];
const OBIHIRO_ODORI = ["012076", "0012013", "大通南", 13, "", 42.918, 143.205, 0];
const HAKODATE_ODORI = ["012025", "0013000", "大通", 0, "", 41.78, 140.74, 0];
const HATTA = ["072028", "0015000", "河東町八田", 0, "", 37.55, 139.99, 0];
const SAKURAISHI = ["072028", "0015001", "河東町八田", 0, "字桜石", 37.561, 139.985, 0];
const TOYOJI = ["272027", "0005000", "十余二", 0, "", 35.8901, 139.9512, 0];

const OAZA = {
  [toKey("大字上藤沢")]: [KAMIFUJISAWA],
  [toKey("上藤沢")]: [SETAGAYA_KAMIFUJISAWA],
  [toKey("字川脇")]: [KAWAWAKI],
  [toKey("新栄1丁目")]: [SHINSAKAE],
  [toKey("新栄1")]: [SHINSAKAE],
  [toKey("土生町")]: [HABU],
  [toKey("土生町1丁目")]: [HABU_1],
  [toKey("土生町1")]: [HABU_1],
  [toKey("土生町12丁目")]: [HABU_12],
  [toKey("土生町12")]: [HABU_12],
  [toKey("十余二")]: [TOYOJI],
  [toKey("北多久町大字多久原")]: [TAKUBARU],
  [toKey("平良")]: [HIRARA],
  [toKey("平良字東仲宗根")]: [HIGASHINAKASONE],
  [toKey("大字西之森")]: [NISHINOMORI],
  [toKey("河東町八田")]: [HATTA],
  [toKey("河東町八田字桜石")]: [SAKURAISHI],
  [toKey("大字西之森字高粕")]: [TAKAKASU],
  [toKey("阿保")]: [ABO],
  [toKey("仲町2丁目")]: [URAWA_NAKA2, IWATSUKI_NAKA2, OMIYA_NAKA2],
  [toKey("仲町2")]: [URAWA_NAKA2, IWATSUKI_NAKA2, OMIYA_NAKA2],
  [toKey("大通南13丁目")]: [OBIHIRO_ODORI],
  [toKey("大通南13")]: [OBIHIRO_ODORI],
  [toKey("大通")]: [HAKODATE_ODORI],
};

const SHARDS = {
  oaza: { size: 1, bounds: [""] },
  kana: { size: 0, bounds: [] },
  rsdt: { "111074": [] },
};

/** 浦和区仲町二丁目だけ 9番5号 がある */
const RSDT_URAWA = {
  code: "111074",
  t: { "0010002": { 9: { p: [35.861, 139.6509], r: { 5: [0, 0] } } } },
};

/** テスト用の fetcher。配信物に無いパスは 404 として例外にする */
const fetcher = {
  async get(path) {
    if (path === "cities.json") return CITIES;
    if (path === "shards.json") return SHARDS;
    if (path === "oaza/0.json") return OAZA;
    if (path === "rsdt/111074.json") return RSDT_URAWA;
    throw new Error(`no ${path}`);
  },
};
const geo = createGeocoder({ baseUrl: "http://test/v1", fetcher });

test("「大字」を省いた住所でも町字まで解ける", async () => {
  const r = await geo.geocode("埼玉県入間市上藤沢402-40");
  assert.equal(r.candidates[0].matchLevel, "oaza");
  assert.equal(r.candidates[0].components.city, "入間市");
  assert.equal(r.candidates[0].lat, 35.82);
});

test("他の市区町村に同名の町字があっても、指定した市区町村の大字を選ぶ", async () => {
  // 世田谷区の「上藤沢」が前方一致するが、入間市には「大字上藤沢」しか無い
  const r = await geo.geocode("入間市上藤沢402-40");
  assert.equal(r.candidates[0].components.city, "入間市");
  assert.equal(r.candidates[0].machiazaId, "0001000");
});

test("返却値の大字名と住所表記から「大字」を外す", async () => {
  const r = await geo.geocode("埼玉県入間市大字上藤沢402-40");
  assert.equal(r.candidates[0].components.oaza, "上藤沢");
  assert.equal(r.candidates[0].address, "埼玉県入間市上藤沢");
});

test("「字」を省いた住所でも解け、返却値からも外す", async () => {
  const r = await geo.geocode("愛知県武豊町川脇3-1");
  assert.equal(r.candidates[0].matchLevel, "oaza");
  assert.equal(r.candidates[0].components.oaza, "川脇");
  assert.equal(r.candidates[0].address, "愛知県武豊町川脇");
});

test("市区町村を省いた住所は、これまでどおり大字を補わずに引く", async () => {
  const r = await geo.geocode("上藤沢1-1");
  assert.equal(r.candidates[0].components.city, "世田谷区");
});

test("政令指定都市で区を省いても、配下の区の町字を引ける", async () => {
  const r = await geo.geocode("愛知県名古屋市新栄1-1-19");
  assert.equal(r.candidates[0].matchLevel, "oaza");
  assert.equal(r.candidates[0].components.city, "名古屋市中区");
  assert.equal(r.candidates[0].components.oaza, "新栄");
  assert.equal(r.candidates[0].components.chome, 1);
  assert.equal(r.candidates[0].address, "愛知県名古屋市中区新栄一丁目");
});

test("政令指定都市で区を書いた住所も、これまでどおり解ける", async () => {
  const r = await geo.geocode("愛知県名古屋市中区新栄1-1-19");
  assert.equal(r.candidates[0].components.city, "名古屋市中区");
});

test("区を省いた政令指定都市で町字が見つからなければ市まで返す", async () => {
  const r = await geo.geocode("愛知県名古屋市存在しない町1-1");
  assert.equal(r.candidates[0].matchLevel, "city");
  assert.equal(r.candidates[0].components.city, "名古屋市");
});

test("丁目を省いた別名は、番地の数字の途中では当たらない", async () => {
  const r = await geo.geocode("大阪府岸和田市土生町1245-1");
  assert.equal(r.candidates[0].machiazaId, "0004000");
  assert.equal(r.candidates[0].components.chome, undefined);
});

test("丁目を省いた別名は、数字の区切りでは従来どおり当たる", async () => {
  const twelve = await geo.geocode("大阪府岸和田市土生町12-3-4");
  assert.equal(twelve.candidates[0].components.chome, 12);
  const one = await geo.geocode("大阪府岸和田市土生町1-2-3");
  assert.equal(one.candidates[0].components.chome, 1);
});

test("町字名そのものが漢数字で終わるなら、番地が続いても一致する", async () => {
  const r = await geo.geocode("大阪府岸和田市十余二248-70");
  assert.equal(r.candidates[0].machiazaId, "0005000");
});

test("町字名の途中の「大字」を省いても解け、返却値からも外す", async () => {
  const r = await geo.geocode("佐賀県多久市北多久町多久原4482-1");
  assert.equal(r.candidates[0].machiazaId, "0006000");
  assert.equal(r.candidates[0].components.oaza, "北多久町多久原");
  assert.equal(r.candidates[0].address, "佐賀県多久市北多久町多久原");
});

test("小字の「字」を省いても小字まで解ける", async () => {
  // 大字「平良」で止まらず、より長く一致する「平良字東仲宗根」を選ぶ
  const r = await geo.geocode("沖縄県宮古島市平良東仲宗根2939-6");
  assert.equal(r.candidates[0].machiazaId, "0007000");
  assert.equal(r.candidates[0].components.koaza, "字東仲宗根");
});

test("「大字」と小字の「字」を両方省いても小字まで解ける", async () => {
  const r = await geo.geocode("愛知県蟹江町西之森高粕104-56");
  assert.equal(r.candidates[0].machiazaId, "0008001");
  assert.equal(r.candidates[0].components.oaza, "西之森");
  assert.equal(r.candidates[0].components.koaza, "字高粕");
});

test("甲・乙付きの地番は町字まで解き、数字だけの地番とは扱わない", async () => {
  const r = await geo.geocode("兵庫県姫路市阿保乙331");
  assert.equal(r.candidates[0].machiazaId, "0009000");
  assert.equal(r.candidates[0].matchLevel, "oaza");
  assert.equal(r.candidates[0].components.parcel, undefined);
});

test("区を省いて同じ町字が複数の区にあり、区を決める手がかりが無ければ市を先頭にする", async () => {
  const r = await geo.geocode("埼玉県さいたま市仲町2-50-1");
  assert.equal(r.candidates[0].matchLevel, "city");
  assert.equal(r.candidates[0].components.city, "さいたま市");
  const wards = r.candidates.slice(1).map((c) => c.components.city);
  assert.ok(wards.includes("さいたま市浦和区"));
  assert.ok(wards.includes("さいたま市岩槻区"));
});

test("区を省いても、番・号まで解ける区が1つなら、その区に決める", async () => {
  // 浦和区は規模の順で3番目。上位2件だけ降りると番・号まで解けることに気づけない
  const r = await geo.geocode("埼玉県さいたま市仲町2-9-5");
  assert.equal(r.candidates[0].matchLevel, "rsdt");
  assert.equal(r.candidates[0].components.city, "さいたま市浦和区");
});

test("区を書いた住所は、同名の町字が他の区にあっても書いた区に決める", async () => {
  const r = await geo.geocode("埼玉県さいたま市岩槻区仲町2-50-1");
  assert.equal(r.candidates[0].components.city, "さいたま市岩槻区");
});

test("他の市区町村に漢字で一致する町字があれば、指定の市区町村で似た町字を推測しない", async () => {
  // 帯広市に「大通」は無い。「大通南」をタイポ扱いで返さず市で止める
  const r = await geo.geocode("北海道帯広市大通13丁目1");
  assert.equal(r.candidates[0].matchLevel, "city");
  assert.equal(r.candidates[0].components.city, "帯広市");
});

test("大字で一致して残りが文字なら、「字」を補って小字まで読む", async () => {
  // 「河東町八田」でも一致するが、残り「桜石82」は番地でない
  const r = await geo.geocode("福島県会津若松市河東町八田桜石82");
  assert.equal(r.candidates[0].machiazaId, "0015001");
  assert.equal(r.candidates[0].components.koaza, "字桜石");
});

test("trimOazaMarker は「大字」と先頭の「字」を外す", () => {
  assert.equal(trimOazaMarker("大字上藤沢"), "上藤沢");
  assert.equal(trimOazaMarker("字川脇"), "川脇");
  assert.equal(trimOazaMarker("太子堂"), "太子堂");
  assert.equal(trimOazaMarker("大字"), "大字");
  assert.equal(trimOazaMarker("大宮"), "大宮");
  assert.equal(trimOazaMarker("北多久町大字多久原"), "北多久町多久原");
  // 途中の「字」は地名の一部でもありうるので残す
  assert.equal(trimOazaMarker("八字町"), "八字町");
});
