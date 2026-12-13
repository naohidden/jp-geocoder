/** 日本郵便「住所の郵便番号」の町域表記を扱うヘルパー。build-postal.mjs とテストが使う */

/**
 * 日本郵便の町域を、照合に使う名称と補足に分ける。
 * @param {string} town 町域（全角のまま）
 * @param {string} city 市区町村（郡を含む）
 * @returns {{ name: string, detail: string, probe: string }}
 *   name は返却する町域、detail は括弧内の補足、probe は座標を引くための名称。
 *   市区町村全域を指す番号は name も probe も空
 */
export function splitTown(town, city) {
  const t = town.normalize("NFKC");
  if (t === "以下に掲載がない場合" || t.endsWith("の次に番地がくる場合")) {
    return { name: "", detail: "", probe: "" };
  }
  // 「利島村一円」は村全域
  if (t.length > 2 && t.endsWith("一円") && city.normalize("NFKC").endsWith(t.slice(0, -2))) {
    return { name: "", detail: "", probe: "" };
  }
  const m = /^([^(]*)\((.*)\)$/u.exec(t);
  const name = (m ? m[1] : t).trim();
  const detail = m ? (m[2] ?? "").trim() : "";
  // 「穴明22地割、穴明23地割」のような列挙は先頭で座標を引く
  const probe = name.split("、")[0] ?? "";
  return { name, detail, probe };
}
