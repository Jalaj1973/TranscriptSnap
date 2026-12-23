let draft = "";
const hybrid = document.querySelector<HTMLInputElement>("#hybrid")!;
import { format, type Cue } from "./core";
const el = (id: string) => document.getElementById(id) as HTMLButtonElement;
const toggle = el("toggle"),
  out = document.querySelector("textarea")!,
  stamp = document.querySelector<HTMLInputElement>("#stamp")!,
  status = el("status");
let rows: Cue[] = [],
  active = false,
  busy = false,
  tab: chrome.tabs.Tab,
  error = "";
function render() {
  const text = [format(rows, stamp.checked, true), draft]
    .filter(Boolean)
    .join(" ");
  if (out.value !== text) {
    out.value = text;
    out.scrollTop = out.scrollHeight;
  }
  el("count").textContent = (text.match(/\S+/g) || []).length + " words";
  el("clear").disabled = active || !text;
  document
    .querySelectorAll<HTMLButtonElement>("footer button,#copy")
    .forEach(
      (b) => (b.disabled = !text || (active && b.textContent === "SRT")),
    );
}
async function sync(action = "state") {
  if (busy) {
    if (action !== "state") setTimeout(() => sync(action), 80);
    return;
  }
  busy = true;
  if (action !== "state") {
    toggle.disabled = true;
    error = "";
  }
  try {
    const s = await chrome.runtime.sendMessage({
      target: "background",
      action,
      tabId: tab.id,
      language: "en-US",
      hybrid: hybrid.checked,
    });
    if (s.error) {
      error = s.error;
      status.textContent = error;
      return;
    }
    active = !!s.active;
    hybrid.disabled = active;
    if (active) hybrid.checked = s.hybrid;
    el("quality").textContent = s.failed
      ? "Live only · Whisper unavailable"
      : s.pending
        ? "Refining…"
        : s.checked
          ? s.checked + " checked"
          : "";

    rows = s.rows || [];
    draft = s.draft || "";
    toggle.textContent = s.closing
      ? "Finishing…"
      : active
        ? "Stop listening"
        : rows.length
          ? "New transcript"
          : "Start listening";
    toggle.classList.toggle("live", active);

    el("title").textContent = s.title || tab.title || "Current tab";
    status.textContent = error || s.message || "Ready · On-device audio only";

    document.querySelector<HTMLElement>("#meter div")!.style.width =
      (s.level || 0) * 100 + "%";
    render();
  } catch {
    status.textContent = "Reopen the extension on a video tab.";
  } finally {
    toggle.disabled = false;
    busy = false;
  }
}
chrome.runtime.onMessage.addListener((m) => {
  if (m.target === "popup") void sync();
});
toggle.onclick = async () => {
  if (
    !active &&
    rows.length &&
    !confirm("Replace the current transcript? Save a copy first if needed.")
  )
    return;
  void sync(active ? "stop" : "start");
};
stamp.onchange = render;
el("clear").onclick = () => {
  void sync("clear");
};
el("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(out.value);
    el("note").textContent = "Copied to clipboard.";
  } catch {
    out.select();
    el("note").textContent = "Press ⌘C or Ctrl+C to copy.";
  }
};
for (const btn of document.querySelectorAll<HTMLButtonElement>("footer button"))
  btn.onclick = () => {
    const a = document.createElement("a"),
      ext = btn.textContent!.toLowerCase();
    a.download = "transcript." + ext;
    a.href = URL.createObjectURL(
      new Blob([ext === "srt" ? format(rows, false, false, true) : out.value], {
        type: "text/plain;charset=utf-8",
      }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => {
  tab = t;
  void sync();
  setInterval(() => sync(), 1200);
});
