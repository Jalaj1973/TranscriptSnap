import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const dir = process.cwd() + "/dist";
const ctx = await chromium.launchPersistentContext(
  process.env.SNAP_TEST_PROFILE || "",
  {
    channel: "chromium",
    headless: true,
    ignoreDefaultArgs: ["--mute-audio"],
    args: [
      "--enable-unsafe-extension-debugging",
      "--autoplay-policy=no-user-gesture-required",
      "--disable-extensions-except=" + dir,
      "--load-extension=" + dir,
    ],
  },
);
try {
  const w =
    ctx.serviceWorkers()[0] ||
    (await ctx.waitForEvent("serviceworker", { timeout: 6000 }));
  const id = new URL(w.url()).hostname;
  const p = ctx.pages()[0];
  await ctx.route("https://fixture.test/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body:
        '<audio src="data:audio/wav;base64,' +
        readFileSync(process.argv[2] || "tests/voice.wav").toString("base64") +
        '"></audio>',
    }),
  );
  await p.goto("https://fixture.test/");
  await ctx.setOffline(true);

  const browserSession = await ctx.browser().newBrowserCDPSession();
  const targetId = (
    await browserSession.send("Target.getTargets", {
      filter: [{ type: "tab" }],
    })
  ).targetInfos[0].targetId;
  await browserSession.send("Extensions.triggerAction", { id, targetId });
  await p.waitForTimeout(500);
  assert.equal(
    await w.evaluate(
      async () =>
        (await chrome.runtime.getContexts({ contextTypes: ["POPUP"] })).length,
    ),
    1,
  );
  const popup = await ctx.newPage();
  await popup.goto("chrome-extension://" + id + "/popup.html");
  await p.bringToFront();
  await popup.reload();
  popup.setDefaultTimeout(5000);

  popup.on("dialog", (d) => d.accept());
  await popup.click("#toggle");
  await p.waitForTimeout(2200);
  console.log(await popup.innerText("#status"));
  assert.match(await popup.innerText("#toggle"), /Stop/);
  await popup.close();
  await p.evaluate(() => document.querySelector("audio").play());
  const start = Date.now();
  let first = 0;
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(100);
    const text = await w.evaluate(
      async () =>
        (await chrome.runtime.sendMessage({ target: "audio", action: "state" }))
          .draft,
    );
    if (text && !first) {
      first = Date.now() - start;
      console.log("First interim word after", first, "ms", text);
    }
  }
  assert.ok(first > 0 && first < 3000, "No live text within three seconds");
  const next = await ctx.newPage();
  await next.goto("chrome-extension://" + id + "/popup.html");
  await next.waitForTimeout(500);
  console.log(await next.innerText("#status"));
  await next.click("#toggle", { timeout: 3000 });
  await next.waitForFunction(
    () => document.querySelector("#status").textContent === "Finished",
    null,
    { timeout: 25000 },
  );
  assert.equal(
    await w.evaluate(
      async () =>
        (await chrome.tabCapture.getCapturedTabs()).filter(
          (t) => t.status === "active",
        ).length,
    ),
    0,
  );
  console.log(
    await next.innerText("#status"),
    await next.inputValue("#output"),
  );
  const summary = await w.evaluate(() =>
    chrome.runtime.sendMessage({ target: "audio", action: "state" }),
  );
  assert.ok(
    summary.checked > 0 && !summary.failed,
    "Whisper must finish an offline check",
  );
  const words = (await next.inputValue("#output"))
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .split(/ +/);
  const ref =
    "the weather is beautiful today lets go for a walk in the park".split(" ");
  let costs = ref.map((_, i) => i);
  costs.push(ref.length);
  for (const word of words) {
    const prev = costs;
    costs = [prev[0] + 1];
    ref.forEach((w, i) =>
      costs.push(
        Math.min(prev[i + 1] + 1, costs[i] + 1, prev[i] + Number(w !== word)),
      ),
    );
  }
  assert.ok(
    costs.at(-1) <= 2,
    "More than two word errors on the English fixture",
  );
} finally {
  await ctx.close();
}
