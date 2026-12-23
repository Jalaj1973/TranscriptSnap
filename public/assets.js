// Both inference libraries fetch their own binary assets in dedicated workers.
// Decode packaged files as a stream and keep the original WASM MIME type.
const localFetch = self.fetch.bind(self);
self.fetch = async (input, init) => {
  const url = new URL(
    input instanceof Request ? input.url : input,
    self.location.href,
  );
  if (
    url.protocol !== self.location.protocol ||
    url.host !== self.location.host
  )
    throw Error("Only packaged assets are allowed");
  if (!/\.(onnx|wasm)$/.test(url.pathname)) return localFetch(input, init);
  const binary = await localFetch(url.href + ".gz", init);
  if (!binary.ok || !binary.body)
    throw Error("Missing local model file: " + url.pathname);
  return new Response(
    binary.body.pipeThrough(new DecompressionStream("gzip")),
    {
      headers: {
        "Content-Type": url.pathname.endsWith(".wasm")
          ? "application/wasm"
          : "application/octet-stream",
      },
    },
  );
};
