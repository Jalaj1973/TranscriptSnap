import "./assets.js";
import {
  createOnlineRecognizer,
  initASRModule,
  createOnlineRecognizerConfig,
} from "./asr/index.js";
async function setup() {
  const module = await initASRModule();
  await Promise.all(
    ["encoder", "decoder", "joiner", "tokens"].map(async (key) => {
      const file =
        key === "tokens" ? "tokens.txt" : key + "-epoch-99-avg-1.int8.onnx";
      const response = await fetch("./streaming/" + file);
      if (!response.ok) throw Error("Missing " + file);
      module.FS_createDataFile(
        "/",
        key === "tokens" ? file : key + ".onnx",
        new Uint8Array(await response.arrayBuffer()),
        true,
        false,
        true,
      );
    }),
  );
  const config = createOnlineRecognizerConfig();
  config.modelConfig.debug = 0;
  config.decodingMethod = "modified_beam_search";
  config.maxActivePaths = 4;
  config.rule2MinTrailingSilence = 0.65;
  config.rule3MinUtteranceLength = 14;
  const model = createOnlineRecognizer(module, config);
  const stream = model.createStream();
  const segment = new Float32Array(16000 * 16);
  let used = 0;
  let previous = "",
    frames = 0;
  return (data) => {
    const end = data === null;
    const samples = end ? new Float32Array(16000) : data;
    if (!end) {
      frames += samples.length;
      if (used + samples.length <= segment.length) segment.set(samples, used);
      used += samples.length;
    }
    stream.acceptWaveform(16000, samples);
    if (end) stream.inputFinished();
    while (model.isReady(stream)) model.decode(stream);
    const result = model.getResult(stream);
    const text = result.text
      .trim()
      .toLowerCase()
      .replace(/^./, (s) => s.toUpperCase())
      .replace(/\bi\b/g, "I");
    const final = end || model.isEndpoint(stream);
    if (final || previous !== text) {
      const audio =
        final && text && used <= segment.length ? segment.slice(0, used) : null;
      postMessage(
        { text, final, end, time: frames / 16000, audio },
        audio ? [audio.buffer] : [],
      );
    }
    if (final) used = 0;
    previous = final ? "" : text;
    if (final && !end) model.reset(stream);
  };
}
const ready = setup();
const fail = (e) => postMessage({ error: String(e) });
ready.then(() => postMessage({ ready: true })).catch(fail);
onmessage = ({ data }) => ready.then((process) => process(data)).catch(fail);
