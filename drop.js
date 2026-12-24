// パネルのカードをページへドロップしたときに、画像・動画をファイルとして渡し直す。
// 拡張ページで dataTransfer.items.add した File は別のページへ届かず、ファイル名の文字だけが入るため。
// content script は ES modules を使えないので、ここは単独で完結させる。
(() => {
  const MEDIA = "application/x-gif-stash-media";

  // ページ側より先に受けて止める(document_start + capture)。合成したイベントは独自型を持たないので素通りする。
  const take = (e) => {
    if (!e.isTrusted || !e.dataTransfer?.types.includes(MEDIA)) return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  };

  for (const type of ["dragenter", "dragover"]) {
    window.addEventListener(type, (e) => take(e) && (e.dataTransfer.dropEffect = "copy"), true);
  }

  window.addEventListener(
    "drop",
    async (e) => {
      if (!take(e)) return;
      // dataTransfer と composedPath は await の後では読めないので、先に控える
      const id = e.dataTransfer.getData(MEDIA);
      const target = e.composedPath()[0];
      const at = { clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true, composed: true };
      try {
        const res = await chrome.runtime.sendMessage({ type: "get-file", id });
        if (!res?.data) throw new Error(res?.error ?? "応答がありません");
        const bytes = Uint8Array.from(atob(res.data), (c) => c.charCodeAt(0));
        const dt = new DataTransfer();
        dt.items.add(new File([bytes], res.name, { type: res.mime }));
        for (const type of ["dragenter", "dragover", "drop"]) {
          target.dispatchEvent(new DragEvent(type, { ...at, dataTransfer: dt }));
        }
      } catch (err) {
        console.error("[GIF Stash] 貼り付けに失敗:", err);
      }
    },
    true,
  );
})();
