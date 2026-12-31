// Opens the hosted build in Chrome before it goes live: does it start, does the remote
// work, does a signed-in TV stay signed in? No request leaves this computer.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import http from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const dir = fileURLToPath(new URL("../dist/vidaa/", import.meta.url));
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm"
};
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*"
};
const USER = { id: "11111111-1111-1111-1111-111111111111", email: "tv@example.com" };

const server = http.createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  const file = normalize(path).replace(/^\/NuvioTVSmart\/?/, "") || "index.html";
  try {
    const body = await readFile(join(dir, file));
    response.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/NuvioTVSmart/vidaa.html`;

function fakeToken() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 86400;
  return `${encode({ alg: "HS256" })}.${encode({ sub: USER.id, role: "authenticated", exp })}.x`;
}

function answer(route) {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
  const { pathname } = new URL(route.request().url());
  let body = [];
  if (pathname.endsWith("/auth/v1/user")) body = USER;
  if (pathname.endsWith("/sync_pull_profiles")) {
    body = [{ id: "p1", user_id: USER.id, profile_index: 1, name: "Test" }];
  }
  return route.fulfill({
    headers: CORS,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}

const route = (page) => page.evaluate(() => history.state?.route || "");
const waitForRoute = (page, names) =>
  page.waitForFunction((list) => list.includes(history.state?.route), names, { timeout: 20000 });

const executablePath = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium"
].find((path) => path && existsSync(path));
assert.ok(executablePath, "Set CHROME_PATH to a Chrome or Chromium program");
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
try {
  await Promise.all(
    [
      { width: 1920, height: 1080 },
      { width: 1280, height: 720 }
    ].map(async (viewport) => {
      const size = `${viewport.width}x${viewport.height}`;
      const context = await browser.newContext({ viewport });
      await context.route((target) => target.hostname !== "127.0.0.1", answer);
      const page = await context.newPage();
      const problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
      });

      await page.goto(url);
      await waitForRoute(page, ["authQrSignIn"]);
      assert.equal(await page.evaluate(() => window.__NUVIO_PLATFORM__), "vidaa");
      // The sign-in screen ignores the remote while it asks for its QR code.
      await page.waitForFunction(() => document.querySelector(".focused"));
      const focused = () => page.evaluate(() => document.querySelector(".focused")?.innerText);
      const before = await focused();
      for (let press = 0; press < 20 && (await focused()) === before; press += 1) {
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(500);
      }
      assert.notEqual(await focused(), before, `${size}: the remote does not move the focus`);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      assert.ok(overflow <= 0, `${size}: page is ${overflow}px too wide`);
      await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active);

      const token = fakeToken();
      await page.evaluate((value) => {
        localStorage.setItem("access_token", value);
        localStorage.setItem("refresh_token", "refresh");
      }, token);
      await page.goto(url);
      await waitForRoute(page, ["experienceModeSelection", "profileSelection", "home"]);
      // First start: confirm the preselected experience and profile.
      for (let press = 0; press < 20 && (await route(page)) !== "home"; press += 1) {
        await page.keyboard.press("Enter");
        await page.waitForTimeout(1000);
      }
      await waitForRoute(page, ["home"]);
      assert.equal(await page.evaluate(() => localStorage.getItem("access_token")), token);

      // The player is a file of its own; it must load and run with the extras in it.
      await page.addScriptTag({ url: "chunks/player.js" });
      assert.deepEqual(problems, [], size);
      console.log(`${size}: start, remote, sign-in and player chunk ok`);
      await context.close();
    })
  );
} finally {
  await browser.close();
  server.close();
}
