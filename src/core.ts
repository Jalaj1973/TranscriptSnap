export type Cue = { start: number; end: number; text: string };
export function time(s: number, precise = false) {
  const ms = Math.round(s * 1000);
  const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
  const h = pad(ms / 3600000);
  return (
    (precise || h != "00" ? h + ":" : "") +
    pad((ms / 60000) % 60) +
    ":" +
    pad((ms / 1000) % 60) +
    (precise ? "," + String(ms % 1000).padStart(3, "0") : "")
  );
}
export function parse(value: string, fallback: number) {
  if (!value.trim()) return fallback;
  const parts = value.trim().split(":");
  if (
    parts.length > 3 ||
    parts.some((p, i) => !/^\d+$/.test(p) || (i > 0 && +p >= 60))
  )
    return NaN;
  return parts.reduce((n, p) => n * 60 + Number(p), 0);
}
export function normalize(rows: Cue[]) {
  const seen = new Set<string>();
  return rows
    .filter(
      (c) =>
        Number.isFinite(c.start) &&
        Number.isFinite(c.end) &&
        c.start >= 0 &&
        c.end > c.start &&
        c.text.trim(),
    )
    .sort((a, b) => a.start - b.start)
    .filter((c) => {
      const k = c.start + "|" + c.text.trim();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}
export function format(
  rows: Cue[],
  stamp: boolean,
  clean: boolean,
  srt = false,
) {
  if (srt)
    return rows
      .map((c, i) =>
        [
          i + 1,
          time(c.start, true) + " --> " + time(c.end, true),
          c.text.trim(),
        ].join("\n"),
      )
      .join("\n\n");
  let out = "",
    last = 0,
    count = 0;
  for (const c of rows) {
    const t = clean ? c.text.replace(/\s+/g, " ").trim() : c.text.trim();
    const split = c.start - last > 3 || count > 480;
    if (out) out += stamp || !clean ? "\n" : split ? "\n\n" : " ";
    out += (stamp ? "[" + time(c.start) + "] " : "") + t;
    count = (split ? 0 : count) + t.length;
    last = c.end;
  }
  return out;
}
