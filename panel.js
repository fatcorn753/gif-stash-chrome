import { exportTo, importFrom } from "./backup.js";
import { addItem, addText, deleteItem, listItems, putItem } from "./db.js";
import { extOf, fetchBlob, toPngBlob } from "./lib.js";

const $ = (id) => document.getElementById(id);
const grid = $("grid");
const editor = $("editor");
let items = [];
let objectUrls = [];
const INTERNAL = "application/x-gif-stash";

// ---------- 表示 ----------

function toast(msg, isError = false) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.toggle("error", isError);
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2200);
}

function matches(item, q) {
  return [item.name, item.sourceUrl, item.pageUrl, item.text ?? "", item.source ?? ""].some((s) => s.toLowerCase().includes(q));
}

function render() {
  objectUrls.forEach(URL.revokeObjectURL);
  objectUrls = [];
  const q = $("q").value.trim().toLowerCase();
  const kind = $("kind").value;
  const shown = items.filter(
    (i) => (!q || matches(i, q)) && (!kind || (kind === "text") === (i.kind === "text")),
  );
  $("count").textContent = `${shown.length} 件`;
  $("empty").hidden = items.length > 0;
  // アプリ版と同じく、画像・動画を先にまとめ、テキストは後ろに並べる(2 列分の幅を取るため、混ぜると隙間ができる)
  const media = shown.filter((i) => i.kind !== "text");
  const texts = shown.filter((i) => i.kind === "text");
  grid.replaceChildren(...[...media, ...texts].map(buildCard));
}

function button(label, act, cls = "") {
  const b = document.createElement("button");
  b.textContent = label;
  b.dataset.act = act;
  if (cls) b.className = cls;
  b.type = "button";
  return b;
}

function buildTextCard(item) {
  const card = document.createElement("div");
  card.className = "card text";
  card.dataset.id = item.id;
  card.tabIndex = 0;
  card.draggable = true;
  card.title = item.text;

  const quote = document.createElement("p");
  quote.className = "quote";
  quote.textContent = item.text;
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = "TEXT";
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(button("本文をコピー", "body"), button("編集", "edit"), button("削除", "del", "del"));
  card.append(quote, badge);
  if (item.source) {
    const src = document.createElement("span");
    src.className = "src";
    src.textContent = `— ${item.source}`;
    card.append(src);
  }
  card.append(actions);
  return card;
}

function buildCard(item) {
  if (item.kind === "text") return buildTextCard(item);
  const url = URL.createObjectURL(item.blob);
  objectUrls.push(url);

  const card = document.createElement("div");
  card.className = "card";
  card.dataset.id = item.id;
  card.tabIndex = 0;
  card.draggable = true;
  card.title = item.name;

  let media;
  if (item.kind === "video") {
    media = document.createElement("video");
    Object.assign(media, { muted: true, loop: true, preload: "metadata", src: url + "#t=0.1" });
    card.addEventListener("mouseenter", () => media.play().catch(() => {}));
    card.addEventListener("mouseleave", () => media.pause());
  } else {
    media = document.createElement("img");
    media.src = url;
    media.alt = item.name;
  }

  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = item.kind === "image" ? extOf(item.mime).toUpperCase() : item.kind === "gif" ? "GIF" : "VIDEO";

  const actions = document.createElement("div");
  actions.className = "actions";
  if (item.sourceUrl) actions.append(button("URL", "url"));
  if (item.kind !== "video") actions.append(button("画像", "png"));
  actions.append(button("削除", "del", "del"));

  card.append(media, badge, actions);
  return card;
}

async function refresh() {
  items = await listItems();
  render();
}

// ---------- コピー ----------

async function copyPng(item) {
  const png = await toPngBlob(item.blob);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}

// 既定の動作: 静止画は PNG、GIF・動画は元 URL(Discord などが貼り付け先で展開する)。
// アニメのまま貼りたいが URL が展開されないサイト(X など)ではカードをドラッグする。
// 語録は出典があれば「— 出典」を添える。本文だけ欲しいときは「本文をコピー」ボタン。
const quoteText = (item) => (item.source ? `${item.text}\n— ${item.source}` : item.text);

async function primaryCopy(item) {
  if (item.kind === "text") {
    await navigator.clipboard.writeText(quoteText(item));
    return toast(item.source ? "出典つきでコピーしました" : "コピーしました");
  }
  if (item.kind === "image") {
    await copyPng(item);
    return toast("画像をコピーしました");
  }
  if (item.sourceUrl) {
    await navigator.clipboard.writeText(item.sourceUrl);
    return toast("URL をコピーしました(貼り先で展開されます)");
  }
  if (item.kind === "gif") {
    await copyPng(item);
    return toast("元 URL がないため静止画でコピーしました。動かすにはドラッグしてください");
  }
  toast("元 URL がありません。カードをドラッグして貼ってください", true);
}

async function onAction(act, item) {
  if (act === "del") {
    await deleteItem(item.id);
    return refresh();
  }
  if (act === "body") {
    await navigator.clipboard.writeText(item.text);
    return toast("本文をコピーしました");
  }
  if (act === "edit") return openEditor(item);
  if (act === "url") {
    await navigator.clipboard.writeText(item.sourceUrl);
    return toast("URL をコピーしました");
  }
  if (act === "png") {
    await copyPng(item);
    return toast(item.kind === "gif" ? "静止画(PNG)をコピーしました" : "画像をコピーしました");
  }
}

grid.addEventListener("click", async (e) => {
  const card = e.target.closest(".card");
  if (!card) return;
  const item = items.find((i) => i.id === card.dataset.id);
  if (!item) return;
  const act = e.target.closest("button")?.dataset.act;
  try {
    await (act ? onAction(act, item) : primaryCopy(item));
  } catch (err) {
    console.error(err);
    toast(`失敗: ${err.message}`, true);
  }
});

grid.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.classList.contains("card")) e.target.click();
});

// ---------- ドラッグして貼る ----------

grid.addEventListener("dragstart", (e) => {
  const card = e.target.closest(".card");
  const item = card && items.find((i) => i.id === card.dataset.id);
  if (!item) return;
  if (item.kind === "text") {
    e.dataTransfer.effectAllowed = "copy";
    e.dataTransfer.setData("text/plain", quoteText(item));
    e.dataTransfer.setData(INTERNAL, item.id);
    return;
  }
  const file = new File([item.blob], `${item.name}.${extOf(item.mime)}`, { type: item.mime });
  e.dataTransfer.effectAllowed = "copy";
  e.dataTransfer.items.add(file);
  // 自分のパネルへのドロップで二重追加しないための目印。フラグだと dragend が届かない場合に残る。
  e.dataTransfer.setData(INTERNAL, item.id);
  // ページ側の drop.js がこの型を見て、ファイルを渡し直す
  e.dataTransfer.setData("application/x-gif-stash-media", item.id);
});

const isInternal = (dt) => dt.types.includes(INTERNAL);

// ---------- 追加(ドロップ・貼り付け) ----------

async function addMany(tasks) {
  let ok = 0;
  let dup = 0;
  let lastError = null;
  for (const task of tasks) {
    try {
      const { duplicate } = await task();
      duplicate ? dup++ : ok++;
    } catch (err) {
      lastError = err;
    }
  }
  await refresh();
  if (lastError && !ok && !dup) return toast(`追加できません: ${lastError.message}`, true);
  toast(`${ok} 件追加${dup ? `(${dup} 件は保存済み)` : ""}${lastError ? "、一部失敗" : ""}`, !!lastError);
}

// ブラウザ上の画像をドラッグしたとき、text/uri-list は「リンク先」になることがある(画像がリンクで包まれている場合。
// 検索結果・SNS・まとめサイトの多くがそう)。実際の画像の URL は text/html の <img> にあるので、そちらを先に試す。
export function mediaUrlsFromTransfer(dt) {
  const urls = [];
  const html = dt.getData("text/html");
  if (html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    for (const el of doc.querySelectorAll("img[src], video[src], source[src]")) {
      const src = el.getAttribute("src");
      if (/^(https?|data):/.test(src)) urls.push(src);
    }
  }
  const uri = dt.getData("text/uri-list").split(/\r?\n/).find((l) => /^(https?|data):/.test(l));
  if (uri) urls.push(uri);
  return [...new Set(urls)];
}

async function addFirstWorking(urls) {
  let lastError = null;
  for (const url of urls) {
    try {
      return await addItem(await fetchBlob(url), { sourceUrl: url.startsWith("data:") ? "" : url });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

function tasksFromTransfer(dt) {
  const files = [...dt.files];
  const urls = mediaUrlsFromTransfer(dt);
  if (files.length) {
    return files.map((f) => async () => {
      try {
        return await addItem(f, { name: f.name.replace(/\.[^.]+$/, "") });
      } catch (err) {
        // ファイルとして渡されたものが画像・動画でなかった(空のファイルなど)ときは、一緒に渡された URL を試す
        if (!urls.length) throw err;
        return addFirstWorking(urls);
      }
    });
  }
  if (!urls.length) {
    const text = dt.getData("text/plain").trim();
    return text ? [() => addText(text)] : [];
  }
  return [() => addFirstWorking(urls)];
}

const modalOpen = () => !!document.querySelector("dialog[open]");

window.addEventListener("dragover", (e) => {
  if (modalOpen()) return;
  if (isInternal(e.dataTransfer)) return;
  e.preventDefault();
  document.body.classList.add("dragover");
});
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("dragover");
});
window.addEventListener("drop", (e) => {
  if (modalOpen()) return;
  e.preventDefault();
  document.body.classList.remove("dragover");
  if (isInternal(e.dataTransfer)) return;
  const tasks = tasksFromTransfer(e.dataTransfer);
  if (tasks.length) addMany(tasks);
});
window.addEventListener("paste", (e) => {
  if (e.target.closest("input, textarea")) return;
  const tasks = tasksFromTransfer(e.clipboardData);
  if (tasks.length) addMany(tasks);
});

// ---------- テキストの追加・編集 ----------

let editing = null;

function openEditor(item = null) {
  editing = item;
  $("editor-title").textContent = item ? "テキストを編集" : "テキストを追加";
  $("editor-text").value = item?.text ?? "";
  $("editor-source").value = item?.source ?? "";
  editor.showModal();
  $("editor-text").focus();
}

$("add-text").addEventListener("click", () => openEditor());
$("editor-cancel").addEventListener("click", () => editor.close());
$("editor-form").addEventListener("submit", async () => {
  const text = $("editor-text").value.trim();
  const source = $("editor-source").value.trim();
  try {
    if (editing) {
      await putItem({ ...editing, text, source, name: text.replace(/\s+/g, " ").slice(0, 40), size: text.length });
      toast("更新しました");
    } else {
      const { duplicate } = await addText(text, { source });
      toast(duplicate ? "同じ本文が保存済みです" : "追加しました");
    }
    await refresh();
  } catch (err) {
    toast(`失敗: ${err.message}`, true);
  }
});

// ---------- メニュー(使い方・バックアップ) ----------

const menu = $("menu");

function fmtBytes(n) {
  return n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

async function refreshShortcut() {
  const cmd = (await chrome.commands.getAll()).find((c) => c.name === "open-panel");
  $("shortcut").textContent = cmd?.shortcut || "未設定";
}

$("menu-btn").addEventListener("click", async () => {
  const bytes = items.reduce((sum, i) => sum + (i.kind === "text" ? 0 : i.size), 0);
  $("usage").textContent = `保存数: ${items.length} 件 / 使用量: ${items.length ? fmtBytes(bytes) : "0 KB"}`;
  menu.showModal();
});
$("menu-close").addEventListener("click", () => menu.close());
$("shortcut-btn").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));

$("guide-btn").addEventListener("click", () => {
  const dlg = $("guide-dialog");
  const guide = $("empty").cloneNode(true);
  guide.removeAttribute("id");
  guide.hidden = false;
  const row = document.createElement("div");
  row.className = "row";
  const close = button("閉じる", "close", "primary");
  close.addEventListener("click", () => dlg.close());
  row.append(close);
  dlg.replaceChildren(guide, row);
  menu.close();
  dlg.showModal();
});

async function withFolder(picker, work, label) {
  try {
    const dir = await picker();
    toast(`${label}しています…`);
    await work(dir);
  } catch (err) {
    if (err.name === "AbortError") return; // ダイアログのキャンセル
    console.error(err);
    toast(`失敗: ${err.message}`, true);
  }
}

$("export-btn").addEventListener("click", () => {
  menu.close();
  withFolder(
    () => window.showDirectoryPicker({ mode: "readwrite", id: "gif-stash-backup" }),
    async (dir) => toast(`${await exportTo(dir)} 件を GIFStash フォルダへ書き出しました`),
    "書き出し",
  );
});
$("import-btn").addEventListener("click", () => {
  menu.close();
  withFolder(
    () => window.showDirectoryPicker({ mode: "read", id: "gif-stash-backup" }),
    async (dir) => {
      const r = await importFrom(dir);
      await refresh();
      toast(
        `${r.added} 件読み込み${r.duplicates ? `(${r.duplicates} 件は保存済み)` : ""}${r.failures ? `、${r.failures} 件は失敗` : ""}`,
        r.failures > 0,
      );
    },
    "読み込み",
  );
});

// ---------- 起動 ----------

refreshShortcut();
$("kind").addEventListener("change", render);
$("q").addEventListener("input", render);
chrome.runtime?.onMessage?.addListener((msg) => msg?.type === "changed" && refresh());
document.addEventListener("visibilitychange", () => !document.hidden && refresh());
refresh();
