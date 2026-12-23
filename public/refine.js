import "./assets.js";
import { env, pipeline } from "./transformers.min.js";
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false;
env.localModelPath = new URL("models/", self.location.href).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = new URL(".", self.location.href).href;
let model;
onmessage = async ({ data }) => {
  try {
    model ??= await pipeline(
      "automatic-speech-recognition",
      "Xenova/whisper-tiny.en",
      { device: "wasm", dtype: "q8" },
    );
    const result = await model(data, {
      do_sample: false,
      no_repeat_ngram_size: 5,
      max_new_tokens: Math.ceil((data.length / 16000) * 8) + 10,
    });
    postMessage({ text: result.text.trim() });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
