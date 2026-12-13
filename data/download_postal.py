#!/usr/bin/env python3
"""日本郵便の郵便番号データ（住所の郵便番号・UTF-8版）をダウンロードする。

郵便番号検索（build-postal.mjs）の入力。
  utf_ken_all.zip : 住所の郵便番号（1レコード1行、UTF-8）

日本郵便は郵便番号データの著作権を主張しておらず、自由に配布できる。
出典は DATA_LICENSE.md に記載する。

既に存在するファイルはスキップする（再実行可能）。最新にするときは消してから実行する。
"""

import os
import urllib.request

URL = "https://www.post.japanpost.jp/service/search/zipcode/download/utf/zip/utf_ken_all.zip"
DEST = "postal"
NAME = "utf_ken_all.zip"


def main() -> None:
    """utf_ken_all.zip を data/postal に保存する。"""
    os.makedirs(DEST, exist_ok=True)
    path = os.path.join(DEST, NAME)
    if os.path.exists(path) and os.path.getsize(path) > 0:
        print(f"skip {NAME} ({os.path.getsize(path):,}B)")
        return
    req = urllib.request.Request(URL, headers={"User-Agent": "jp-geocoder/0.1"})
    with urllib.request.urlopen(req, timeout=120) as r:
        body = r.read()
    # 取得失敗を空ファイルとして残さない
    if not body:
        raise SystemExit(f"{NAME}: 空のレスポンス")
    with open(path, "wb") as f:
        f.write(body)
    print(f"ok   {NAME} ({len(body):,}B)")


if __name__ == "__main__":
    main()
