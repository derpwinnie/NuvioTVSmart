// Turns the web files of upstream's VIDAA package into the hosted build (dist/vidaa):
// vidaa.html and index.html, file names that change with every build, a service worker.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRuntimeEnvScript, readEnvProperties } from "../scripts/envProperties.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const runtime = ["services/vidaa/runtime/web/", "vidaa/runtime/web/"]
  .map((path) => root + path)
  .find((path) => existsSync(path + "index.html"));
if (!runtime) throw new Error("Run `npm run package:vidaa` first.");
const out = root + "dist/vidaa/";
const web = root + "vidaa-fork/web/";

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(runtime, out, { recursive: true });
// update.html belongs to the updater on the TV.
await rm(out + "update.html", { force: true });

const { env } = await readEnvProperties({ rootDir: root });
// api.introdb.app only allows its own site in a browser; see tools/introdb-proxy.
if (process.env.INTRODB_PROXY_URL) env.INTRODB_API_URL = process.env.INTRODB_PROXY_URL;
await writeFile(out + "nuvio.env.js", buildRuntimeEnvScript(env));

const html = await readFile(out + "index.html", "utf8");
const worker = await readFile(web + "sw.js", "utf8");
const assets = new Set();
for (const [, asset] of html.matchAll(/(?:src|href)="([^"?#:]+\.(?:js|css))(?:[?#][^"]*)?"/g)) {
  if (existsSync(out + asset)) assets.add(asset);
}
if (![...assets].some((asset) => asset.endsWith(".js"))) throw new Error("No scripts found");

const hash = createHash("sha256").update(html).update(worker);
for (const asset of [...assets, "app.bundle.js", "css/bundle.css"]) {
  hash.update(asset).update(await readFile(out + asset));
}
const buildId = hash.digest("hex").slice(0, 16);

const head =
  `<head><meta name="nuvio-build" content="${buildId}" />` +
  `<link rel="manifest" href="manifest.json" />` +
  `<script>if("serviceWorker" in navigator)window.addEventListener("load",function(){` +
  `navigator.serviceWorker.register("sw.js").catch(function(){});});</script>`;
let page = html.replace("<head>", () => head);
const aliases = [];
for (const asset of assets) {
  const extension = posix.extname(asset);
  const alias = `${asset.slice(0, -extension.length)}.${buildId}${extension}`;
  await cp(out + asset, out + alias);
  aliases.push(alias);
  page = page.replaceAll(`"${asset}`, `"${alias}`);
}
await writeFile(out + "index.html", page);
await writeFile(out + "vidaa.html", page);
const shell = ["./", "./index.html", "./vidaa.html", "./manifest.json", "./app.bundle.js"];
shell.push("./core-js.bundle.js", ...aliases.map((alias) => `./${alias}`));
await writeFile(
  out + "sw.js",
  worker.replace("__BUILD_ID__", buildId).replace("__ASSETS__", JSON.stringify(shell))
);
// Older instructions link to the installer page of the hosted version.
await cp(root + "installer", out + "installer", { recursive: true });
await cp(web + "manifest.json", out + "manifest.json");
console.log(`Hosted VIDAA build ${buildId} in dist/vidaa`);
