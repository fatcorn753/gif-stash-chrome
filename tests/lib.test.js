import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { fetchBlob, kindOf, MAX_BYTES, nameFromUrl, sha256Hex, sniffMime } from "../lib.js";

const bytes = (...parts) => new Blob(parts.map((p) => (typeof p === "string" ? new TextEncoder().encode(p) : Uint8Array.from(p))));
const pad = (n) => new Uint8Array(n);

describe("sniffMime: 先頭バイトで判定する", () => {
  it("GIF / PNG / JPEG / WebP / WebM", async () => {
    assert.equal(await sniffMime(bytes("GIF89a", pad(20))), "image/gif");
    assert.equal(await sniffMime(bytes([0x89], "PNG", pad(20))), "image/png");
    assert.equal(await sniffMime(bytes([0xff, 0xd8, 0xff], pad(20))), "image/jpeg");
    assert.equal(await sniffMime(bytes("RIFF", pad(4), "WEBP", pad(8))), "image/webp");
    assert.equal(await sniffMime(bytes([0x1a, 0x45, 0xdf, 0xa3], pad(20))), "video/webm");
  });

  it("ftyp は mp4 と avif を見分ける", async () => {
    assert.equal(await sniffMime(bytes(pad(4), "ftypisom", pad(8))), "video/mp4");
    assert.equal(await sniffMime(bytes(pad(4), "ftypavif", pad(8))), "image/avif");
  });

  it("音声だけの M4A は動画として扱わない", async () => {
    assert.equal(await sniffMime(bytes(pad(4), "ftypM4A ", pad(8)), "https://x.test/a.m4a"), "");
  });

  it("拡張子や Content-Type より中身を信じる", async () => {
    const gifNamedPng = new Blob([new TextEncoder().encode("GIF89a"), pad(20)], { type: "image/png" });
    assert.equal(await sniffMime(gifNamedPng, "https://x.test/a.png"), "image/gif");
  });

  it("判定できない中身は画像・動画にしない", async () => {
    assert.equal(kindOf(await sniffMime(bytes("<html>nope</html>"))), null);
  });
});

describe("kindOf / nameFromUrl", () => {
  it("種類を分ける", () => {
    assert.equal(kindOf("image/gif"), "gif");
    assert.equal(kindOf("image/png"), "image");
    assert.equal(kindOf("video/mp4"), "video");
    assert.equal(kindOf("text/plain"), null);
  });

  it("URL から名前を作る", () => {
    assert.equal(nameFromUrl("https://x.test/a/b/cat%20dance.gif?x=1"), "cat dance");
    assert.equal(nameFromUrl("https://x.test/"), "x.test");
    assert.equal(nameFromUrl("data:image/gif;base64,AAAA"), "untitled");
  });
});

describe("sha256Hex", () => {
  it("既知の値と一致する", async () => {
    assert.equal(await sha256Hex(bytes("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("fetchBlob: 本文を読む前に断る", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => (globalThis.fetch = realFetch));

  const respond = (headers, body = "x") => {
    globalThis.fetch = async () => new Response(body, { status: 200, headers });
  };

  it("HTML へのリンクは断る", async () => {
    respond({ "content-type": "text/html; charset=utf-8" });
    await assert.rejects(fetchBlob("https://x.test/page"), /リンクではありません/);
  });

  it("大きすぎるファイルは断る", async () => {
    respond({ "content-type": "image/gif", "content-length": String(MAX_BYTES + 1) });
    await assert.rejects(fetchBlob("https://x.test/big.gif"), /100MB/);
  });

  it("HTTP エラーは断る", async () => {
    globalThis.fetch = async () => new Response("", { status: 404 });
    await assert.rejects(fetchBlob("https://x.test/none.gif"), /404/);
  });

  it("blob: は拡張から直接は取れない", async () => {
    await assert.rejects(fetchBlob("blob:https://x.test/abc"), /blob:/);
  });

  it("画像は取得できる", async () => {
    respond({ "content-type": "image/gif" }, "GIF89a");
    assert.equal((await fetchBlob("https://x.test/a.gif")).size, 6);
  });
});
