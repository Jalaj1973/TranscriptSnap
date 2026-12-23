// 20 ms frames at 16 kHz. Prefer a pause over cutting a word in two.
function energy(samples: Float32Array, i: number) {
  let sum = 0;
  for (let j = i; j < i + 320; j++) sum += samples[j] * samples[j];
  return sum / 320;
}
export function boundary(samples: Float32Array) {
  if (samples.length < 48000) return 0;
  let quiet = 0,
    minimum = Infinity,
    cut = 0;
  for (let i = 43200; i + 320 <= samples.length; i += 320) {
    const e = energy(samples, i);
    quiet = e < 0.000015 ? quiet + 1 : 0;
    if (quiet >= 12) return i + 320;
    if (i >= 72000 && e < minimum) {
      minimum = e;
      cut = i + 160;
    }
  }
  return samples.length >= 96000 ? cut : 0;
}
export function audible(samples: Float32Array) {
  let count = 0;
  for (let i = 0; i + 320 <= samples.length; i += 320)
    if (energy(samples, i) > 0.000004 && ++count >= 8) return true;
  return false;
}
export function reliable(text: string, seconds: number) {
  const tokens = text.toLowerCase().match(/[\p{L}\p{N}’']+/gu) || [];
  if (!tokens.length || tokens.length > Math.ceil(seconds * 6) + 4)
    return false;
  for (let n = 1; n <= Math.min(14, tokens.length / 3); n++) {
    const span = n === 1 ? 5 : 3;
    for (let i = 0; i + n * span <= tokens.length; i++) {
      let j = n;
      while (j < n * span && tokens[i + j] === tokens[i + (j % n)]) j++;
      if (j === n * span) return false;
    }
  }
  return true;
}

// Keep the streaming result when the two decoders disagree too much.
export function acceptRevision(
  original: string,
  candidate: string,
  duration: number,
) {
  if (!reliable(candidate, duration)) return false;
  const words = (s: string) => s.toLowerCase().match(/[a-z0-9']+/g) || [];
  const a = words(original),
    b = words(candidate);
  if (
    a.length < 3 ||
    b.length < a.length * 0.65 ||
    b.length > a.length * 1.5 + 1
  )
    return false;
  // Reject clipped revisions that begin several words into the live phrase.
  if (
    b.length >= 4 &&
    a.join(" ").indexOf(b.slice(0, 4).join(" ")) > 0 &&
    a.slice(2).join(" ").includes(b.slice(0, 4).join(" "))
  )
    return false;
  for (let i = 2; i < b.length; i++)
    if (
      b[i] === b[i - 1] &&
      b[i] === b[i - 2] &&
      !a.join(" ").includes(b.slice(i - 2, i + 1).join(" "))
    )
      return false;
  // Do not introduce consecutive duplicated phrases absent from the first pass.
  for (let n = 2; n <= 6; n++)
    for (let i = 0; i + 2 * n <= b.length; i++) {
      const phrase = b.slice(i, i + n).join(" ");
      if (
        phrase === b.slice(i + n, i + 2 * n).join(" ") &&
        !a.join(" ").includes(phrase + " " + phrase)
      )
        return false;
    }
  const cost = Array(b.length + 1).fill(0);
  for (const word of a) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const old = cost[j];
      cost[j] = word === b[j - 1] ? prev + 1 : Math.max(cost[j - 1], old);
      prev = old;
    }
  }
  return cost[b.length] >= Math.max(a.length, b.length) * 0.55;
}
