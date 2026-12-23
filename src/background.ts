export {};
const send = (action: string, extra = {}) =>
  chrome.runtime.sendMessage({ target: "audio", action, ...extra });
const exists = async () =>
  (
    await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    })
  ).length > 0;
let starting = false;
async function handle(m: any) {
  if (m.action === "badge") {
    await chrome.action.setBadgeText({ text: m.text });
    return;
  }
  if (m.action !== "start") return (await exists()) ? send(m.action) : {};
  if (starting) return { error: "Already starting." };
  starting = true;
  try {
    if (!(await exists()))
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: [chrome.offscreen.Reason.USER_MEDIA],
        justification: "Process tab audio locally while the popup is closed.",
      });
    const state = await send("state");
    if (state.active) return state;
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    if (!tab?.id || tab.id !== m.tabId)
      throw Error("Reopen TranscriptSnap on the tab you want to hear.");
    const id = await chrome.tabCapture.getMediaStreamId({
      targetTabId: tab.id,
    });
    return await send("start", {
      id,
      tabId: tab.id,
      language: m.language,
      hybrid: m.hybrid,
      title: tab.title || "Selected tab",
    });
  } finally {
    starting = false;
  }
}
chrome.runtime.onMessage.addListener((m, _, reply) => {
  if (m.target !== "background") return;
  handle(m).then(reply, (e) => reply({ error: e.message }));
  return true;
});
function stopTab(tabId: number) {
  void send("gone", { tabId }).catch(() => {});
}
chrome.tabs.onRemoved.addListener(stopTab);
chrome.tabs.onUpdated.addListener((id, c) => {
  if (c.status === "loading") stopTab(id);
});
