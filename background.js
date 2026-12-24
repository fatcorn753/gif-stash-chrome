import { addItem, addText, listItems } from "./db.js";
import { extOf, fetchBlob } from "./lib.js";

const MENU_ID = "gif-stash-save";
const TEXT_MENU_ID = "gif-stash-save-text";

chrome.runtime.onInstalled.addListener(() => {
  // 更新時に同じ id を再作成すると重複エラーになるため、一度消してから作る
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "GIF Stash に保存",
      contexts: ["image", "video"],
    });
    chrome.contextMenus.create({
      id: TEXT_MENU_ID,
      title: "選択テキストを GIF Stash に保存",
      contexts: ["selection"],
    });
  });
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

// ショートカットでパネルを開く(sidePanel.open はユーザー操作の中でしか呼べない。コマンドはそれに当たる)
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "open-panel" && tab?.windowId != null) chrome.sidePanel.open({ windowId: tab.windowId });
});

// blob: URL や Referer・Cookie 必須のサイトは拡張から直接取れないため、ページ内の fetch で取り直す。
async function fetchInTab(tabId, frameId, url) {
  const [res] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId ?? 0] },
    args: [url],
    func: async (u) => {
      const blob = await (await fetch(u)).blob();
      return await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(fr.error);
        fr.readAsDataURL(blob);
      });
    },
  });
  if (!res?.result) throw new Error("ページ内からも取得できませんでした");
  return (await fetch(res.result)).blob();
}

// drop.js へ渡すファイル。メッセージは JSON になるため、中身は base64 にする。
async function fileForDrop(id) {
  const item = (await listItems()).find((i) => i.id === id);
  if (!item?.blob) throw new Error("保存データが見つかりません");
  const bytes = new Uint8Array(await item.blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { data: btoa(binary), name: `${item.name}.${extOf(item.mime)}`, mime: item.mime };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== "get-file") return;
  fileForDrop(msg.id).then(sendResponse, (e) => sendResponse({ error: e.message }));
  return true;
});

function flashBadge(text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 2000);
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === TEXT_MENU_ID && info.selectionText) {
    try {
      // 出典は編集で足せるよう、ページのタイトルではなく URL だけ控える
      const { duplicate } = await addText(info.selectionText, { pageUrl: info.pageUrl ?? "" });
      flashBadge(duplicate ? "済" : "OK", duplicate ? "#888888" : "#2e7d32");
      chrome.runtime.sendMessage({ type: "changed" }).catch(() => {});
    } catch (e) {
      console.error("[GIF Stash] テキスト保存に失敗:", e);
      flashBadge("NG", "#c62828");
    }
    return;
  }
  if (info.menuItemId !== MENU_ID || !info.srcUrl) return;
  try {
    let blob;
    try {
      blob = await fetchBlob(info.srcUrl);
    } catch (e) {
      if (!tab?.id) throw e;
      blob = await fetchInTab(tab.id, info.frameId, info.srcUrl);
    }
    const { duplicate } = await addItem(blob, {
      sourceUrl: info.srcUrl.startsWith("data:") ? "" : info.srcUrl,
      pageUrl: info.pageUrl ?? "",
    });
    flashBadge(duplicate ? "済" : "OK", duplicate ? "#888888" : "#2e7d32");
    chrome.runtime.sendMessage({ type: "changed" }).catch(() => {});
  } catch (e) {
    console.error("[GIF Stash] 保存に失敗:", e);
    flashBadge("NG", "#c62828");
  }
});
