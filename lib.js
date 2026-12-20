// background と panel で共有する純粋寄りの関数群。

export const MAX_BYTES = 100 * 1024 * 1024;

const EXT = {
  "image/gif": "gif",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

export function extOf(mime) {
  return EXT[mime] ?? mime.split("/")[1]?.split("+")[0] ?? "bin";
}

export function kindOf(mime) {
  if (mime === "image/gif") return "gif";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return null;
}

// サーバーが Content-Type を誤る(octet-stream など)ことがあるので、先頭バイトで判定する。
export async function sniffMime(blob, urlHint = "") {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const at = (s, o = 0) => [...s].every((c, i) => b[o + i] === c.charCodeAt(0));
  if (at("GIF8")) return "image/gif";
  if (b[0] === 0x89 && at("PNG", 1)) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (at("RIFF") && at("WEBP", 8)) return "image/webp";
  if (at("ftyp", 4)) {
    // 音声だけのコンテナ(M4A など)は動画として保存しない
    if (["M4A ", "M4B ", "M4P ", "F4A "].some((brand) => at(brand, 8))) return "";
    return at("avif", 8) || at("avis", 8) ? "image/avif" : "video/mp4";
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  if (blob.type && kindOf(blob.type)) return blob.type;
  const m = /\.(svg|gif|png|jpe?g|webp|avif|mp4|webm)(?:[?#]|$)/i.exec(urlHint);
  if (m) {
    const e = m[1].toLowerCase();
    return Object.keys(EXT).find((k) => EXT[k] === (e === "jpeg" ? "jpg" : e)) ?? "";
  }
  return blob.type || "";
}

export function nameFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "data:" || u.protocol === "blob:") return "untitled";
    const seg = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "");
    return seg.replace(/\.[A-Za-z0-9]{2,5}$/, "") || u.hostname;
  } catch {
    return "untitled";
  }
}

export async function fetchBlob(url) {
  if (url.startsWith("blob:")) throw new Error("blob: URL はこの方法では取得できません");
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error(`取得に失敗しました (HTTP ${res.status})`);
  // 本文を読む前に、ヘッダーだけでページへのリンクや巨大ファイルを断る
  const type = (res.headers.get("content-type") ?? "").toLowerCase();
  if (type.startsWith("text/") || type.includes("html") || type.includes("json")) {
    res.body?.cancel();
    throw new Error("画像・動画のリンクではありません");
  }
  if (Number(res.headers.get("content-length")) > MAX_BYTES) {
    res.body?.cancel();
    throw new Error("100MB を超えるため保存できません");
  }
  return res.blob();
}

// 同じ中身を二重に保存しないためのハッシュ(アプリ版と同じ SHA-256)
export async function sha256Hex(blob) {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// Clipboard API が書き込める画像形式は PNG だけなので、必ず PNG に変換する。
// GIF は静止画(描画時点のフレーム)になる。
export async function toPngBlob(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 512;
    const h = img.naturalHeight || 512;
    const canvas = new OffscreenCanvas(w, h);
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    return await canvas.convertToBlob({ type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
