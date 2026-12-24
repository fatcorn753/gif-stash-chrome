# 開発ガイド

## セットアップ

ビルドは要りません(素の JavaScript、ES Modules)。Node 20 以降はテストとパッケージ化にだけ使います。

```bash
npm test                  # node:test。依存ライブラリなし
./scripts/package.sh      # テスト → manifest の参照確認 → dist/gif-stash-chrome-<version>.zip
```

動かして確かめるには、`chrome://extensions` でデベロッパー モードを ON にして、このフォルダを「パッケージ化されていない拡張機能を読み込む」で読み込みます。
コードを変えたら、拡張のカードの再読み込みボタンを押してください。

## 構成

| ファイル | 役割 |
| --- | --- |
| `manifest.json` | 権限・コマンド(Alt+Shift+G)・サイドパネルの設定 |
| `background.js` | サービスワーカー。右クリックメニューと保存処理、ショートカット |
| `panel.html` / `panel.js` / `panel.css` | サイドパネルの UI(一覧・検索・編集・メニュー・コピー・ドラッグ) |
| `db.js` | IndexedDB。実体 Blob・元 URL・テキスト・SHA-256。background と panel の両方から使う |
| `lib.js` | MIME 判定(先頭バイト)・取得・ハッシュ・PNG 変換。DOM に依存しない関数が中心 |
| `backup.js` | フォルダへの書き出し・読み込み(File System Access API) |
| `tests/` | `lib.js` のユニットテスト |

## はまりやすい点

- **service worker では動的 `import()` が使えない**: `background.js` が読む `db.js`・`lib.js` は静的 import だけで書いてください
- **Clipboard API は PNG しか書けない**: GIF・動画は URL コピーとドラッグで代替しています。ここは仕様の限界で、直せません
- **`blob:` URL と Referer 必須のサイト**: service worker からは取れないので、`scripting.executeScript` でページの中から取り直します(`background.js` の `fetchInTab`)
- **パネルから別ページへはファイルを渡せない**: `dataTransfer.items.add` した File は届かず、ファイル名の文字だけが入ります。`drop.js`(content script)がドロップを横取りし、background から中身を受け取ってドロップし直します
- **自分のパネルからのドラッグを取り込まない**: `dataTransfer` の独自型 `application/x-gif-stash` を目印にしています。フラグだと `dragend` が届かず残ることがあります
- **sidePanel.open はユーザー操作の中でしか呼べない**: ショートカット(`commands`)はこれに当たります
- **バックアップの形式は Mac アプリ版と共通**: `index.json` の UUID は大文字、`createdAt` は小数秒なしの ISO 8601 です。Swift 側の `.iso8601` が小数秒を読めないためです。変えるときは Mac アプリ版と合わせてください
- **永続データの形式を変えるとき**: IndexedDB のスキーマは version 1 のままで、項目は足すだけにしています(古いデータは `hash` を持たないので、`db.js` が必要になった時点で補います)

## 変更するとき

- 依存ライブラリは足さない方針です。必要になったら先に Issue で相談してください
- `lib.js` / `db.js` の挙動を変えたら、テストを足してください
- UI は自動テストがありません。実際の Chrome で、保存・コピー・ドラッグ・バックアップを一通り試してください
- バージョンは `manifest.json` の `version` を更新します(zip の名前に使われます)
