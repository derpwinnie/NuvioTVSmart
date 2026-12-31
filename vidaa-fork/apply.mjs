// Adds the fork's extras to a checkout of upstream, at build time only. Run it before
// `npm run package:vidaa`; the changed upstream files are never committed.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const UPSTREAM_REPO = "NuvioMedia/NuvioTVSmart";
const releaseRepo = process.env.NUVIO_RELEASE_REPO || "derpwinnie/NuvioTVSmart";

if (!/^[\w.-]+\/[\w.-]+$/.test(releaseRepo)) throw new Error("Invalid NUVIO_RELEASE_REPO");

function edit(file, change, { optional = false } = {}) {
  const path = root + file;
  if (optional && !existsSync(path)) return;
  const before = readFileSync(path, "utf8");
  const after = change(before);
  if (after !== before) writeFileSync(path, after);
  console.log(`${after === before ? "unchanged" : "updated  "} ${file}`);
}

const append = (code) => (source) =>
  source.includes(code) ? source : source.replace(/\n*$/, "\n") + code;

edit("js/app.js", append('import "./vidaa-extras/app.js";\n'));
edit("js/ui/screens/player/playerScreen.js", (source) => {
  if (!source.includes("export const PlayerScreen =")) throw new Error("PlayerScreen not found");
  return append(
    '\nimport { installPlayerExtras } from "../../../vidaa-extras/player.js";\n' +
      "installPlayerExtras(PlayerScreen);\n"
  )(source);
});

// Installed copies look for updates in this fork's releases, so they keep the extras.
const useForkReleases = (source) => {
  const next = source.replaceAll(`${UPSTREAM_REPO}/releases`, `${releaseRepo}/releases`);
  if (!next.includes(`${releaseRepo}/releases`)) throw new Error("Release URL not found");
  return next;
};
edit("js/core/update/appUpdateService.js", useForkReleases);
// The updater on the TV exists since the release after 1.10.1.
edit("services/vidaa/update-tool.cjs", useForkReleases, { optional: true });
