// IndexedDB: 実体(Blob)と元 URL を保存する。background と panel の両方から使う。
import { MAX_BYTES, kindOf, nameFromUrl, sha256Hex, sniffMime } from "./lib.js";

const DB_NAME = "gif-stash";
const STORE = "items";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("sourceUrl", "sourceUrl");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result.value);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const wrap = (req) => {
  const holder = { value: undefined };
  req.onsuccess = () => (holder.value = req.result);
  return holder;
};

export async function listItems() {
  const items = await run("readonly", (s) => wrap(s.getAll()));
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export const putItem = (item) => run("readwrite", (s) => wrap(s.put(item)));

export const deleteItem = (id) => run("readwrite", (s) => wrap(s.delete(id)));

const findBySource = (url) => run("readonly", (s) => wrap(s.index("sourceUrl").get(url)));

// 同じサイズの候補だけをハッシュ比べする。hash を持たない古いデータは、ここで計算して書き足す。
async function findByHash(hash, size) {
  const candidates = (await listItems()).filter((i) => i.kind !== "text" && i.size === size);
  for (const c of candidates) {
    if (!c.hash) {
      c.hash = await sha256Hex(c.blob);
      await putItem(c);
    }
    if (c.hash === hash) return c;
  }
  return null;
}

const clip = (t, n = 40) => (t.length > n ? t.slice(0, n) + "…" : t);

// 語録・名言などのテキスト。同じ本文(前後の空白を除く)は重複保存しない。
export async function addText(text, { source = "", pageUrl = "", createdAt = null } = {}) {
  text = text.trim();
  if (!text) throw new Error("テキストが空です");
  if (text.length > 20000) throw new Error("長すぎるため保存できません(2 万字まで)");
  const existing = (await listItems()).find((i) => i.kind === "text" && i.text === text);
  if (existing) return { item: existing, duplicate: true };
  const item = {
    id: crypto.randomUUID(),
    kind: "text",
    mime: "text/plain",
    text,
    source: source.trim(),
    name: clip(text.replace(/\s+/g, " ")),
    sourceUrl: "",
    pageUrl,
    size: text.length,
    createdAt: createdAt ?? Date.now(),
  };
  await putItem(item);
  return { item, duplicate: false };
}

// 保存に成功したら { item, duplicate } を返す。画像・動画以外や 100MB 超は例外。
export async function addItem(blob, { sourceUrl = "", pageUrl = "", name = "", createdAt = null } = {}) {
  if (blob.size > MAX_BYTES) throw new Error("100MB を超えるため保存できません");
  const mime = await sniffMime(blob, sourceUrl);
  const kind = kindOf(mime);
  if (!kind) throw new Error("画像・動画ではありません");

  if (sourceUrl) {
    const existing = await findBySource(sourceUrl);
    if (existing) return { item: existing, duplicate: true };
  }
  // 元 URL が無い(ファイルのドロップなど)ものも、中身が同じなら重複とみなす
  const hash = await sha256Hex(blob);
  const same = await findByHash(hash, blob.size);
  if (same) return { item: same, duplicate: true };
  const item = {
    id: crypto.randomUUID(),
    blob: new Blob([blob], { type: mime }),
    mime,
    kind,
    hash,
    name: name || nameFromUrl(sourceUrl),
    sourceUrl,
    pageUrl,
    size: blob.size,
    createdAt: createdAt ?? Date.now(),
  };
  await run("readwrite", (s) => wrap(s.add(item)));
  return { item, duplicate: false };
}
