# GIF Stash for Chrome

[English](README.en.md)

気に入った GIF・画像・動画・テキスト(語録・名言)を、右クリックでためておき、サイドパネルから
**クリックでコピー**、または **ドラッグで貼り付け** できる Chrome 拡張(Manifest V3)です。
Mac アプリ版 [GIF Stash](https://github.com/fatcorn753/GIFStash) の姉妹で、バックアップを互いに読み込めます。

<p align="center">
  <img src="docs/panel.png" alt="サイドパネル" width="280">
  <img src="docs/menu.png" alt="メニュー" width="280">
</p>

- 保存はすべてブラウザの中(IndexedDB)。サーバーへ送るデータはありません([PRIVACY.md](PRIVACY.md))
- 依存ライブラリなし。素の JavaScript だけ

## インストール

Chrome ウェブストアには、まだ出していません。次のどちらかで入れます。

### リリースから入れる

1. [Releases](../../releases) から `gif-stash-chrome-<version>.zip` をダウンロードして、フォルダへ展開する
2. `chrome://extensions` を開き、右上の「デベロッパー モード」を ON
3. 「パッケージ化されていない拡張機能を読み込む」で、展開したフォルダを選ぶ
4. ツールバーのアイコンでサイドパネルが開く(開かないときはパズルのアイコンから固定)

> 読み込んだフォルダを消したり動かしたりすると、拡張が無効になります。置き場所を決めてから読み込んでください。

### ソースから入れる

```bash
git clone https://github.com/fatcorn753/gif-stash-chrome.git
```

あとは上の 2〜4 を、クローンしたフォルダに対して行います。Chrome 114 以降が必要です。

## 使い方

| やりたいこと | 操作 |
| --- | --- |
| パネルを開く | ツールバーのアイコン、または **Alt+Shift+G**(`chrome://extensions/shortcuts` で変更できます) |
| 画像・動画をためる | 右クリック →「GIF Stash に保存」(成功するとアイコンに OK と出ます) |
| テキストをためる | 文字列を選んで右クリック →「選択テキストを GIF Stash に保存」。パネルの「＋ テキスト」で手入力もできます。出典は「編集」で付けます |
| ほかの方法で足す | パネルへファイルをドロップ / ページの画像をパネルへドラッグ / ⌘V(Ctrl+V)で貼り付け |
| コピーする | カードをクリック。静止画は画像、GIF・動画は元の URL、テキストは本文(出典があれば `— 出典` 付き)。本文だけは、カーソルを合わせて出る「本文をコピー」 |
| 動いたまま貼る | カードを貼り付け先へ直接ドラッグ(X のように URL が展開されないサイト向け) |
| 編集・削除 | カードにカーソルを合わせると出るボタン |
| バックアップ | パネル右上の「⋯」 →「バックアップを書き出す…」「バックアップから読み込む…」 |

### バックアップ

拡張機能を削除すると、ためたデータも消えます。大事なものは「⋯」から書き出してください。

選んだフォルダの中に `GIFStash/`(`index.json` と `files/`)を作って書き出します。この形式は
[Mac アプリ版](https://github.com/fatcorn753/GIFStash)の保存先と同じなので、互いに読み込めます。
読み込みでは、同じ中身・同じ本文は追加しません。

## 制約

- クリップボードに入れられる画像形式は PNG だけ(ブラウザの Clipboard API の制約)。GIF を動いたままコピーする方法がないので、
  URL のコピーとドラッグで代わりにしています。動いたまま貼りたいときは Mac アプリ版が向いています
- `blob:` の動画(X・YouTube の通常動画など)は保存できないことがあります。X の GIF は mp4 の通常 URL なので保存できます
- 1 件 100MB まで(テキストは 2 万字まで)。音声は保存しません
- 同じ中身(SHA-256)・同じ元 URL・同じ本文は重複して保存しません

## 権限について

| 権限 | 理由 |
| --- | --- |
| `host_permissions: <all_urls>` | 右クリックした画像・動画を、どのサイトからでも取得するため。保存のときだけ使い、閲覧内容は読みません |
| `contextMenus` | 右クリックメニュー |
| `sidePanel` | サイドパネル |
| `scripting` | Referer や Cookie が要るサイトで、そのページの中から取得し直すため |
| `unlimitedStorage` | 動画を保存するため(IndexedDB の容量制限を外す) |
| `clipboardWrite` | カードのクリックでコピーするため |

## 開発

```bash
npm test                   # node:test(依存ライブラリなし。Node 20 以降)
./scripts/package.sh       # dist/gif-stash-chrome-<version>.zip
```

構成と注意点は [CONTRIBUTING.md](CONTRIBUTING.md) を見てください。

## ライセンス

[MIT](LICENSE)
