#!/usr/bin/env node
/**
 * 郵便番号の索引を作る。
 *
 * 入力: data/postal/utf_ken_all.zip（日本郵便 住所の郵便番号・UTF-8版）
 *       dist-data/v1/cities.json, oaza/（build-cities / build-towns の出力）
 * 出力: dist-data/v1/postal/{郵便番号の上3桁}.json
 *   { "1540004": [[lg_code, 町域, 補足, lat, lng, 粒度]] }
 *   粒度は 1=町字の代表点 / 0=市区町村の代表点（町域が無い・引けない）
 *
 * 座標は町域名を ABR の町字に突き合わせて付ける。日本郵便の町域は「大字」「字」を
 * 書かず、丁目の範囲を括弧で添えるので、その形に合わせて照合する。
 */

import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { gzipSync } from "node:zlib";

import { parseLine } from "../lib/csv.mjs";
import { splitTown } from "../lib/postal.mjs";
import { createGeocoder } from "../../dist/index.js";
import { toKey } from "../../dist/core/normalize.js";
import { trimOazaMarker } from "../../dist/core/towns.js";

const SRC = "data/postal/utf_ken_all.zip";
const OUT = "dist-data/v1";

/**
 * zip 内の CSV を1行ずつ配列で返す。
 * @param {string} file zip のパス
 * @returns {Promise<string[][]>} 列の配列
 */
async function readZipCsv(file) {
  const buf = await new Promise((resolve, reject) => {
    const p = spawn("unzip", ["-p", file]);
    const chunks = [];
    p.stdout.on("data", (c) => chunks.push(c));
    p.on("close", (code) =>
      code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`unzip ${code}`)),
    );
    p.on("error", reject);
  });
  return buf
    .toString("utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map(parseLine);
}

const cities = JSON.parse(await readFile(`${OUT}/cities.json`, "utf8")).cities;
/** 全国地方公共団体コード上5桁 → 市区町村（政令市は区） */
const cityBy5 = new Map();
for (const c of cities) if (c.code.length === 6) cityBy5.set(c.code.slice(0, 5), c);

/**
 * 町字の代表点を市区町村・大字名で引けるようにする。
 * 大字そのものの点が無い町は、丁目の点の平均、次に小字の点の平均を使う
 * （旭ケ丘1〜6丁目だけの町、好間町下好間字〇〇だけの町）。
 */
const towns = new Map();
/** 市区町村（上5桁）→ その町字キー一覧。丁目まで名称に含む町（4区1条1丁目）を前方一致で探す */
const keysBy5 = new Map();
const seen = new Set();
const blank = () => ({ base: null, chome: [0, 0, 0], koaza: [0, 0, 0], byChome: new Map() });
for (const f of await readdir(`${OUT}/oaza`)) {
  const shard = JSON.parse(await readFile(`${OUT}/oaza/${f}`, "utf8"));
  for (const list of Object.values(shard)) {
    for (const e of list) {
      const id = `${e[0]}/${e[1]}`;
      if (seen.has(id) || e[5] == null || e[6] == null) continue;
      seen.add(id);
      const lg5 = e[0].slice(0, 5);
      const name = toKey(trimOazaMarker(e[2]));
      const key = `${lg5}/${name}`;
      let t = towns.get(key);
      if (!t) {
        t = blank();
        towns.set(key, t);
        const keys = keysBy5.get(lg5) ?? [];
        keys.push(name);
        keysBy5.set(lg5, keys);
      }
      if (e[3] && !e[4]) t.byChome.set(e[3], [e[5], e[6]]);
      const sum = e[4] ? t.koaza : e[3] ? t.chome : null;
      if (!sum) t.base = [e[5], e[6]];
      else {
        sum[0] += e[5];
        sum[1] += e[6];
        sum[2]++;
      }
    }
  }
}
seen.clear();

/** 座標の和 [lat, lng, n] から平均点を返す */
const mean = (s) =>
  s[2] ? [Number((s[0] / s[2]).toFixed(6)), Number((s[1] / s[2]).toFixed(6))] : null;

/**
 * 補足が丁目の範囲（「1〜19丁目」「3丁目」）なら、その丁目の点の平均を返す。
 * 大通西は1〜28丁目まであり、番号が「1〜19丁目」と「20〜28丁目」で分かれる。
 * @returns {[number, number] | null}
 */
function chomeRangePoint(t, detail) {
  const m = /^([0-9]+)(?:〜([0-9]+))?丁目$/u.exec(detail);
  if (!m || !t.byChome.size) return null;
  const from = Number(m[1]);
  const to = Number(m[2] ?? m[1]);
  const acc = [0, 0, 0];
  for (const [n, p] of t.byChome) {
    if (n < from || n > to) continue;
    acc[0] += p[0];
    acc[1] += p[1];
    acc[2]++;
  }
  return mean(acc);
}

/**
 * 町字名から代表点を返す。
 * 一致する大字が無ければ、町域名の直後に数字が続く町字（平岡 → 平岡1条）の点の平均を使う。
 * @returns {[number, number] | null}
 */
function townPoint(lg5, name, detail = "") {
  const key = toKey(trimOazaMarker(name));
  const t = towns.get(`${lg5}/${key}`);
  if (t) return chomeRangePoint(t, detail) ?? t.base ?? mean(t.chome) ?? mean(t.koaza);
  const acc = [0, 0, 0];
  for (const k of keysBy5.get(lg5) ?? []) {
    if (!k.startsWith(key) || !/^[0-9]/u.test(k.slice(key.length))) continue;
    const p = towns.get(`${lg5}/${k}`);
    const pt = p && (p.base ?? mean(p.chome) ?? mean(p.koaza));
    if (!pt) continue;
    acc[0] += pt[0];
    acc[1] += pt[1];
    acc[2]++;
  }
  return mean(acc);
}

/** 高層ビルの個別番号か。町域が「豊洲豊洲センタービル」、補足が「1階」「地階・階層不明」になる */
const isBuilding = (detail) => /階/u.test(detail);

/**
 * ビルの町域（大字名＋ビル名）から、先頭の大字で代表点を引く。長い方から試す。
 * @returns {[number, number] | null}
 */
function buildingPoint(lg5, name) {
  for (let i = name.length - 1; i >= 2; i--) {
    const p = townPoint(lg5, name.slice(0, i));
    if (p) return p;
  }
  return null;
}

const memo = new Map();
const geocoder = createGeocoder({
  baseUrl: "local",
  limit: 1,
  fetcher: {
    async get(p) {
      if (!memo.has(p)) {
        memo.set(p, readFile(`${OUT}/${p}`, "utf8").then(JSON.parse));
        if (memo.size > 400) memo.delete(memo.keys().next().value);
      }
      return memo.get(p);
    },
  },
});

const rows = await readZipCsv(SRC);
/** 郵便番号 → 行 */
const byCode = new Map();
const stat = { rows: rows.length, oaza: 0, geocoded: 0, city: 0, wholeCity: 0, noCity: 0 };
const fallbackExamples = [];

for (const r of rows) {
  const [lg5, , code, , , , pref, cityName, town] = r;
  const city = cityBy5.get(lg5);
  if (!city || !/^\d{7}$/.test(code)) {
    stat.noCity++;
    continue;
  }
  const { name, detail, probe } = splitTown(town, cityName);
  let point = null;
  if (probe) {
    point = townPoint(lg5, probe, detail) ?? (isBuilding(detail) ? buildingPoint(lg5, probe) : null);
    if (point) stat.oaza++;
    else {
      // 日本郵便と ABR で町字の切り方が違う（通称・小字を町域にしている）ものは解決器に任せる
      const c = (await geocoder.geocode(`${pref}${city.name}${probe}`)).candidates[0];
      if (c && c.matchLevel !== "city" && c.matchLevel !== "pref" && c.components.city === city.name) {
        point = [c.lat, c.lng];
        stat.geocoded++;
      } else {
        fallbackExamples.push(`${code} ${city.name} ${probe}`);
      }
    }
  } else stat.wholeCity++;

  const level = point ? 1 : 0;
  if (!point) {
    point = [city.lat, city.lng];
    if (probe) stat.city++;
  }
  const list = byCode.get(code) ?? [];
  const row = [city.code, name, detail, point[0], point[1], level];
  if (!list.some((x) => x[0] === row[0] && x[1] === row[1] && x[2] === row[2])) list.push(row);
  byCode.set(code, list);
}

await rm(`${OUT}/postal`, { recursive: true, force: true });
await mkdir(`${OUT}/postal`, { recursive: true });
const files = new Map();
for (const [code, list] of byCode) {
  const k = code.slice(0, 3);
  const f = files.get(k) ?? {};
  f[code] = list;
  files.set(k, f);
}
let gz = 0;
let max = 0;
for (const [k, f] of files) {
  const body = JSON.stringify(f);
  const size = gzipSync(Buffer.from(body)).length;
  gz += size;
  max = Math.max(max, size);
  await writeFile(`${OUT}/postal/${k}.json`, body);
}

const named = stat.rows - stat.wholeCity - stat.noCity;
console.log(`郵便番号 ${byCode.size.toLocaleString()} 件（${stat.rows.toLocaleString()} 行）`);
console.log(`  町域の座標: ABR 町字と一致 ${stat.oaza.toLocaleString()} / 解決器で補完 ${stat.geocoded.toLocaleString()} / 市区町村の点 ${stat.city.toLocaleString()}（町域あり ${named.toLocaleString()} 行中）`);
console.log(`  市区町村全域の番号 ${stat.wholeCity.toLocaleString()} 行 / 市区町村が引けず除外 ${stat.noCity} 行`);
console.log(`  postal/ ${files.size} ファイル / ${(gz / 1e6).toFixed(1)} MB (gzip) / 最大 ${(max / 1024).toFixed(0)} KB`);
if (fallbackExamples.length) console.log(`  市区町村の点に落ちた例: ${fallbackExamples.slice(0, 10).join(" / ")}`);
if (process.env.POSTAL_FALLBACK) await writeFile(process.env.POSTAL_FALLBACK, fallbackExamples.join("\n"));
