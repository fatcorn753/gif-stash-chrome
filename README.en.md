# GIF Stash for Chrome

[日本語](README.md)

A Chrome extension (Manifest V3) that keeps your favorite GIFs, images, videos and text snippets. Save them from the
right-click menu, then **click to copy** or **drag** them into Discord, X, or anywhere else from the side panel.
Sister project of the macOS app [GIF Stash](https://github.com/fatcorn753/GIFStash); backups are interchangeable.

<p align="center">
  <img src="docs/panel.png" alt="Side panel" width="280">
  <img src="docs/menu.png" alt="Menu" width="280">
</p>

- Everything stays in your browser (IndexedDB). Nothing is sent to a server — see [PRIVACY.md](PRIVACY.md)
- No dependencies, plain JavaScript

## Install

It is not on the Chrome Web Store yet. Download `gif-stash-chrome-<version>.zip` from [Releases](../../releases)
and unzip it (or clone this repo), then open `chrome://extensions`, turn on **Developer mode**, click
**Load unpacked** and pick the folder. Requires Chrome 114+. Do not move or delete the folder afterwards.

## Usage

| Goal | How |
| --- | --- |
| Open the panel | Toolbar icon, or **Alt+Shift+G** (change it at `chrome://extensions/shortcuts`) |
| Save an image / video | Right-click → "GIF Stash に保存" |
| Save text | Select text, right-click → "選択テキストを GIF Stash に保存", or "＋ テキスト" in the panel |
| Add other ways | Drop files onto the panel, drag an image onto it, or paste |
| Copy | Click a card: still images as an image, GIFs/videos as their source URL, text as text |
| Paste animated | Drag the card straight into the target app |
| Backup | "⋯" menu in the panel → export / import a folder |

Removing the extension deletes your data, so export a backup first. The backup (`GIFStash/` with `index.json` and
`files/`) uses the same format as the Mac app's storage folder, so the two can import each other's.

Limits: the Clipboard API only accepts PNG for images, so GIFs/videos are copied as URLs or dragged; `blob:` videos
may not be savable; 100 MB per item; no audio.

## Development

```bash
npm test
./scripts/package.sh
```

See [CONTRIBUTING.md](CONTRIBUTING.md) (Japanese) for the layout and pitfalls.

## License

[MIT](LICENSE)
