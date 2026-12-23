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
  await p.goto("https://www.youtube.com/watch?v=32fUH7QXULo", {
    waitUntil: "domcontentloaded",
  });
  await p.waitForTimeout(4000);
  console.log(await p.title());
  await p.waitForFunction(
    () =>
      document.querySelector("video")?.duration > 100 &&
      !document.querySelector(".ad-showing"),
    null,
    { timeout: 45000 },
  );
  await p.evaluate(() => {
    const v = document.querySelector("video");
    v.pause();
    v.currentTime = 0;
    v.muted = false;
    v.playbackRate = 1;
  });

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
  await p.waitForTimeout(1100);
  console.log(await popup.innerText("#status"));
  assert.match(await popup.innerText("#toggle"), /Stop/);
  await popup.close();
  await p.evaluate(() => document.querySelector("video").play());
  const started = Date.now();
  let first = 0,
    checked = 0,
    lastShot = -1;
  const live = [],
    edits = [];
  while (Date.now() - started < 43000) {
    const s = await w.evaluate(() =>
      chrome.runtime.sendMessage({ target: "audio", action: "state" }),
    );
    const t = Date.now() - started;
    if (!first && s.draft) {
      first = t;
      console.log("First words", t, s.draft);
    }
    while (s.rows.length > live.length) {
      const row = s.rows[live.length];
      live.push(row);
      console.log("live", t, row);
    }
    if (s.checked > checked) {
      checked = s.checked;
      console.log("checked", t, checked);
    }
    s.rows.forEach((r, i) => {
      if (r.text !== live[i].text && edits[i] !== r.text) {
        edits[i] = r.text;
        console.log("revised", t, i, r.text);
      }
    });
    const n = Math.floor(t / 2000);
    if (n !== lastShot) {
      lastShot = n;
      const v = p.locator("video").first();
      const box = await v.boundingBox();
      if (box && box.width > 300)
        await p.screenshot({
          clip: {
            x: box.x,
            y: box.y + box.height * 0.7,
            width: box.width,
            height: box.height * 0.3,
          },
          path: "/tmp/snapquiz-" + n + ".jpg",
        });
    }
    await p.waitForTimeout(100);
  }
  console.log(
    "elapsed video",
    await p.evaluate(() => document.querySelector("video").currentTime),
  );
  assert.ok(first && checked);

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
} finally {
  await ctx.close();
}
