#!/bin/bash
# 配布用の zip を dist/ に作る。Chrome ウェブストアへのアップロードにも、そのまま使える。
# 入れるのは拡張の実行に必要なファイルだけ(テスト・スクリプト・ドキュメントは入れない)。
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="$(node -e 'console.log(JSON.parse(require("fs").readFileSync("manifest.json","utf8")).version)')"
OUT="dist/gif-stash-chrome-${VERSION}.zip"

# テストに通らないものは配る意味がない
node --test >/dev/null

# manifest が参照するファイルが実在するか確認する
node -e '
const fs = require("fs");
const m = JSON.parse(fs.readFileSync("manifest.json", "utf8"));
const files = [m.background.service_worker, ...m.content_scripts.flatMap((c) => c.js), m.side_panel.default_path, ...Object.values(m.icons), ...Object.values(m.action.default_icon)];
const missing = files.filter((f) => !fs.existsSync(f));
if (missing.length) { console.error("manifest が参照するファイルがありません:", missing.join(", ")); process.exit(1); }
'

rm -rf dist && mkdir -p dist
zip -q -r "${OUT}" manifest.json background.js backup.js db.js drop.js lib.js panel.html panel.js panel.css icons -x "*.DS_Store"
echo "Packaged: ${OUT} ($(du -h "${OUT}" | cut -f1))"
unzip -Z1 "${OUT}" | sed 's/^/  /'
