import type { Cue } from "./core";

import { acceptRevision, audible } from "./speech";
const state = {
  hybrid: true,
  pending: 0,
  checked: 0,
  failed: false,
  active: false,
  closing: false,
  title: "",
  language: "",
  tabId: 0,
  message: "",
  rows: [] as Cue[],
  draft: "",
  level: 0,
};
let playback: AudioContext | undefined;
let stream: MediaStream | undefined,
  ctx: AudioContext | undefined,
  analyser: AnalyserNode | undefined;
let node: AudioWorkletNode | undefined, worker: Worker | undefined;
let started = 0,
  last = 0,
  session = 0;
const samples = new Float32Array(512);
const now = () => (performance.now() - started) / 1000;
function badge(text: string) {
  void chrome.runtime.sendMessage({
    target: "background",
    action: "badge",
    text,
  });
}
function release() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = undefined;
  node?.disconnect();
  node = undefined;
  void playback?.close();
  playback = undefined;
  void ctx?.close();
  ctx = undefined;
  analyser = undefined;
}
let refiner: Worker | undefined,
  ended = false;
const jobs: { row: Cue; audio: Float32Array }[] = [];
function notify() {
  void chrome.runtime
    .sendMessage({ target: "popup", action: "change" })
    .catch(() => {});
}
function nextJob() {
  state.pending = jobs.length;
  if (!jobs.length) {
    if (ended) finish();
    notify();
    return;
  }
  const id = session;
  if (!refiner) {
    const r = (refiner = new Worker("refine.js", { type: "module" }));
    function failed() {
      if (session !== id) return;
      state.failed = true;
      r.terminate();
      refiner = undefined;
      jobs.length = 0;
      nextJob();
    }
    r.onerror = failed;
    r.onmessage = ({ data }) => {
      if (session !== id) return;
      if (data.error) {
        failed();
        return;
      }
      const { row } = jobs.shift()!;
      state.checked++;
      if (acceptRevision(row.text, data.text, row.end - row.start))
        row.text = data.text;
      nextJob();
      notify();
    };
  }
  const audio = jobs[0].audio;
  refiner.postMessage(audio, [audio.buffer]);
}
function refine(row: Cue, audio: Float32Array | null) {
  if (
    !state.hybrid ||
    state.failed ||
    jobs.length >= 2 ||
    !audio ||
    audio.length < 16000 ||
    !audible(audio) ||
    row.text.split(/\s+/).length < 3
  )
    return;
  jobs.push({ row, audio });
  state.pending = jobs.length;
  if (jobs.length === 1) nextJob();
}
function finish(message = "Finished") {
  session++;
  refiner?.terminate();
  refiner = undefined;
  jobs.length = state.pending = 0;
  ended = false;
  worker?.terminate();
  worker = undefined;
  release();
  if (state.draft)
    state.rows.push({
      start: last,
      end: Math.max(last + 0.1, now()),
      text: state.draft,
    });
  state.draft = "";
  state.message = message;
  state.active = state.closing = false;
  state.level = 0;
  badge("");
}
function stop() {
  if (!state.active || state.closing) return;
  state.closing = true;
  state.message = "Finishing…";
  const id = session;
  if (!node) {
    finish();
    return;
  }
  node.port.postMessage("flush");
  stream?.getTracks().forEach((t) => t.stop());
  setTimeout(() => {
    if (id === session)
      finish("Timed out finishing audio. Last words may be missing.");
  }, 15000);
}
async function start(m: any) {
  if (state.active) return;
  const id = ++session;
  Object.assign(state, {
    active: true,
    hybrid: m.hybrid,
    checked: 0,
    failed: false,
    title: m.title,
    language: m.language,
    tabId: m.tabId,
    message: "Starting…",
  });
  try {
    if (id !== session) return;
    const captured = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: {
        mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: m.id },
      } as MediaTrackConstraints,
    });
    if (id !== session) {
      captured.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = captured;
    ctx = new AudioContext({ sampleRate: 16000 });
    const source = ctx.createMediaStreamSource(stream);
    playback = new AudioContext();
    playback.createMediaStreamSource(stream).connect(playback.destination);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    await Promise.all([
      playback.resume(),
      ctx.resume(),
      ctx.audioWorklet.addModule("pcm.js"),
    ]);
    if (id !== session) return;
    stream.getAudioTracks()[0].onended = stop;
    started = performance.now();
    last = 0;
    state.rows = [];
    badge("REC");
    worker = new Worker("stream.js", { type: "module" });
    worker.onerror = (e) => {
      if (id === session) finish("Speech engine failed. " + e.message);
    };
    worker.onmessage = ({ data }) => {
      if (id !== session) return;
      if (data.error) {
        finish(data.error);
        return;
      }
      if (data.ready) {
        if (!state.closing) state.message = "Listening · On device";
        return;
      }
      state.draft = data.text;
      if (data.final) {
        if (data.text) {
          state.rows.push({
            start: last,
            end: Math.max(data.time, last + 0.01),
            text: data.text,
          });
          refine(state.rows.at(-1)!, data.audio);
        }
        last = data.time;
        state.draft = "";
      }
      if (data.end) {
        ended = true;
        if (!jobs.length) finish();
        else state.message = "Finishing refinements…";
      }
      void chrome.runtime
        .sendMessage({ target: "popup", action: "change" })
        .catch(() => {});
    };
    node = new AudioWorkletNode(ctx, "pcm", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    node.port.onmessage = ({ data }) => {
      if (id !== session) return;
      if (data === null) {
        worker?.postMessage(null);
        release();
      } else if (data.length) worker?.postMessage(data, [data.buffer]);
    };
    source.connect(node).connect(ctx.destination);
  } catch (e) {
    if (id === session) finish((e as Error).message);
  }
}
chrome.runtime.onMessage.addListener((m, _, reply) => {
  if (m.target !== "audio") return;
  if (m.action === "start") {
    start(m).then(() => reply(state));
    return true;
  }
  if (m.action === "stop" || (m.action === "gone" && m.tabId === state.tabId))
    stop();
  if (m.action === "clear" && !state.active) {
    state.rows = [];
    state.title = state.message = "";
  }
  if (analyser) {
    analyser.getFloatTimeDomainData(samples);
    state.level = Math.min(1, Math.max(...samples) * 3);
  }
  reply(state);
});
