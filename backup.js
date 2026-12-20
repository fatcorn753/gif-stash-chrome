// バックアップ: フォルダへ書き出す / フォルダから読み込む。
// 形式は Mac アプリ版の保存先(index.json と files/)と同じなので、両者の間で受け渡せる。
import { addItem, addText, listItems } from "./db.js";
import { extOf } from "./lib.js";

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z"); // Swift の .iso8601 は小数秒を読めない

/** dir 直下に GIFStash/ を作って書き出す。書き出した件数を返す。 */
export async function exportTo(dir) {
  const root = await dir.getDirectoryHandle("GIFStash", { create: true });
  const files = await root.getDirectoryHandle("files", { create: true });
  const index = [];
  for (const item of await listItems()) {
    const rec = {
      id: item.id.toUpperCase(),
      kind: item.kind,
      name: item.name,
      createdAt: iso(item.createdAt),
    };
    if (item.kind === "text") {
      rec.text = item.text;
      rec.source = item.source ?? "";
    } else {
      rec.filename = `${item.id.toUpperCase()}.${extOf(item.mime)}`;
      if (item.hash) rec.hash = item.hash;
      if (item.sourceUrl) rec.sourceURL = item.sourceUrl;
      await write(files, rec.filename, item.blob);
    }
    index.push(rec);
  }
  await write(root, "index.json", new Blob([JSON.stringify(index, null, 2)], { type: "application/json" }));
  return index.length;
}

async function write(dir, name, data) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(data);
  await w.close();
}

/**
 * dir(GIFStash フォルダ、またはその親)から読み込む。同じ中身・同じ本文は追加しない。
 * { added, duplicates, failures } を返す。
 */
export async function importFrom(dir) {
  const root = await findStashRoot(dir);
  const index = JSON.parse(await (await (await root.getFileHandle("index.json")).getFile()).text());
  if (!Array.isArray(index)) throw new Error("index.json の形式が違います");
  let filesDir = null;
  const result = { added: 0, duplicates: 0, failures: 0 };
  for (const rec of index) {
    try {
      const createdAt = Date.parse(rec.createdAt) || null;
      let r;
      if (rec.kind === "text") {
        r = await addText(rec.text ?? "", { source: rec.source ?? "", createdAt });
      } else {
        filesDir ??= await root.getDirectoryHandle("files");
        const file = await (await filesDir.getFileHandle(rec.filename)).getFile();
        r = await addItem(file, { sourceUrl: rec.sourceURL ?? "", name: rec.name ?? "", createdAt });
      }
      r.duplicate ? result.duplicates++ : result.added++;
    } catch (e) {
      console.warn("[GIF Stash] 読み込めない項目:", rec?.name, e);
      result.failures++;
    }
  }
  return result;
}

async function findStashRoot(dir) {
  for (const probe of [dir, await dir.getDirectoryHandle("GIFStash").catch(() => null)]) {
    if (!probe) continue;
    try {
      await probe.getFileHandle("index.json");
      return probe;
    } catch {}
  }
  throw new Error("index.json が見つかりません。GIFStash フォルダ(またはその親)を選んでください");
}
