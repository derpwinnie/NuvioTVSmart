// The hosted build has no service on the TV that could read the file, so the audio
// menu would only list "Audio 1". Read the names and languages from the MKV header.
import { fetchVidaaMkvAudioTracks } from "./mkvTracks.js";
import { wrapMethod } from "./wrapMethod.js";

const CACHE_MS = 10 * 60 * 1000;
const EMPTY_CACHE_MS = 15 * 1000;
const MAX_ENTRIES = 20;

export function installHostedTrackNames(
  repository,
  { hasRuntime, readTracks = fetchVidaaMkvAudioTracks, now = Date.now } = {}
) {
  const cache = new Map();
  wrapMethod(
    repository,
    "getTracks",
    (original) =>
      async function getTracks(mediaUrl, options) {
        if (hasRuntime()) return original.call(this, mediaUrl, options);
        const url = String(mediaUrl || "").trim();
        if (!/^https?:/i.test(url)) return [];
        const cached = cache.get(url);
        if (cached && cached.expiresAt > now()) return (await cached.tracks).slice();
        const entry = { expiresAt: Infinity };
        entry.tracks = Promise.resolve()
          .then(() => readTracks(url))
          .then((tracks) => (Array.isArray(tracks) ? tracks : []))
          .catch(() => []);
        if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
        cache.set(url, entry);
        const tracks = await entry.tracks;
        entry.expiresAt = now() + (tracks.length ? CACHE_MS : EMPTY_CACHE_MS);
        return tracks.slice();
      }
  );
}
