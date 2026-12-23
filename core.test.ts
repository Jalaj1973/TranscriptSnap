import { it, expect } from "vitest";
import { format, time, parse, normalize } from "./src/core";
const a = { start: 3, end: 4, text: "Hello\nthere" };
it("removes exact duplicates but keeps repeated speech", () => {
  expect(
    normalize([{ ...a, start: 5, end: 6 }, a, a, { ...a, end: NaN }]),
  ).toHaveLength(2);
});
it("rounds across hours", () =>
  expect(time(3599.9999, true)).toBe("01:00:00,000"));
it("validates ranges", () => {
  expect(parse("1:02:03", 0)).toBe(3723);
  expect(parse("1:60", 0)).toBeNaN();
});
it("formats subtitles", () =>
  expect(format([a], false, false, true)).toBe(
    "1\n00:00:03,000 --> 00:00:04,000\nHello\nthere",
  ));
it("cleans whitespace", () =>
  expect(format([a], true, true)).toBe("[00:03] Hello there"));
import { audible, boundary, reliable } from "./src/speech";
it("rejects runaway speech and allows natural repetition", () => {
  expect(reliable("I can't say that. ".repeat(4), 6)).toBe(false);
  expect(reliable("No, no, I said St. Louis.", 3)).toBe(true);
  expect(reliable("word ".repeat(50), 3)).toBe(false);
});
it("ignores clicks and splits on a pause", () => {
  const signal = new Float32Array(64000);
  signal[9] = 1;
  expect(audible(signal)).toBe(false);
  signal.fill(0.05, 0, 50000);
  expect(audible(signal)).toBe(true);
  expect(boundary(signal)).toBeGreaterThan(50000);
});
import { acceptRevision } from "./src/speech";
it("preserves unrelated live text and rejects loops", () => {
  expect(acceptRevision("What city is this", "What city is this?", 3)).toBe(
    true,
  );
  expect(
    acceptRevision("What city is this", "Thank you for watching.", 3),
  ).toBe(false);
  expect(
    acceptRevision("I can't say that", "I can't say that. ".repeat(5), 8),
  ).toBe(false);
});
it("does not introduce duplicated phrases", () => {
  expect(
    acceptRevision("We went to the coast", "We went to the coast the coast", 4),
  ).toBe(false);
});
it("retains opening words and rejects new tripled words", () => {
  expect(
    acceptRevision(
      "How far is it from the station",
      "Is it from the station?",
      4,
    ),
  ).toBe(false);
  expect(
    acceptRevision(
      "We visited Boston last week",
      "We visited Boston Boston Boston last week",
      5,
    ),
  ).toBe(false);
});
