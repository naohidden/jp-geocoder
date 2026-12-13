/**
 * 郵便番号の解決。日本郵便「住所の郵便番号」を ABR の町字に突き合わせた索引を引く。
 * 索引は scripts/build/build-postal.mjs が作る（postal/{上3桁}.json）。
 */

import type { CityIndex } from "./cities.js";
import type { PostalAddress } from "../types.js";

/** postal/{上3桁}.json の1行: [lg_code, 町域, 補足, lat, lng, 粒度(1=町字/0=市区町村)] */
export type PostalRow = [string, string, string, number, number, 0 | 1];

/** postal/{上3桁}.json */
export type PostalFile = Record<string, PostalRow[]>;

/**
 * 郵便番号を7桁の数字に揃える。
 * @param input 「154-0004」「〒１５４−０００４」「1540004」など
 * @returns 7桁の数字。郵便番号として読めなければ null
 */
export function normalizePostalCode(input: string): string | null {
  const digits = input
    .normalize("NFKC")
    .replace(/^\s*(?:〒|郵便番号)?\s*/u, "")
    .replace(/[\s\-ー―‐−–—]/gu, "");
  return /^[0-9]{7}$/u.test(digits) ? digits : null;
}

/** 住所の先頭に書かれた郵便番号（〒154-0004 東京都…）。数字だけの7桁は区切りがあるときに限る */
const LEADING_POSTAL =
  /^\s*(?:(?:〒|郵便番号)\s*[0-9]{3}[\-ー―‐−–—]?[0-9]{4}|[0-9]{3}[\-ー―‐−–—][0-9]{4})(?![0-9])\s*/u;

/**
 * 住所の先頭の郵便番号を取り除く。
 * @param address 住所
 * @returns 郵便番号を除いた住所と、取り除いた郵便番号（無ければ null）
 */
export function stripPostalCode(address: string): {
  address: string;
  postalCode: string | null;
} {
  const s = address.normalize("NFKC");
  const m = LEADING_POSTAL.exec(s);
  if (!m) return { address, postalCode: null };
  return { address: s.slice(m[0].length), postalCode: normalizePostalCode(m[0]) };
}

/**
 * 索引の1行を返却値に組み立てる。
 * @returns 市区町村が cities.json に無ければ null
 */
export function toPostalAddress(
  index: CityIndex,
  postalCode: string,
  row: PostalRow,
): PostalAddress | null {
  const [code, town, detail, lat, lng, level] = row;
  const city = index.byCode(code);
  if (!city) return null;
  const pref = index.pref(code.slice(0, 2))?.name ?? "";
  return {
    postalCode,
    lgCode: code,
    address: `${pref}${city.name}${town}`,
    pref,
    city: city.name,
    ...(city.county ? { county: city.county } : {}),
    town,
    ...(detail ? { detail } : {}),
    lat,
    lng,
    matchLevel: level ? "oaza" : "city",
    accuracy: "representative",
  };
}
