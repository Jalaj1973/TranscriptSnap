class PCM extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(1024);
    this.n = 0;
    this.port.onmessage = () => {
      this.port.postMessage(this.buf.slice(0, this.n));
      this.port.postMessage(null);
      this.done = true;
    };
  }
  process(inputs) {
    if (this.done) return false;
    const input = inputs[0]?.[0];
    if (input) {
      this.buf.set(input, this.n);
      this.n += input.length;
      if (this.n === this.buf.length) {
        this.port.postMessage(this.buf);
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm", PCM);
