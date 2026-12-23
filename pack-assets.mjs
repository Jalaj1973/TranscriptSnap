import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
// Compress only generated runtime and model copies inside the build folder.
for (const name of readdirSync("dist", { recursive: true })) {
  if (!/\.(onnx|wasm)$/.test(name)) continue;
  const path = join("dist", name);
  writeFileSync(path + ".gz", gzipSync(readFileSync(path), { level: 6 }));
  unlinkSync(path);
}
