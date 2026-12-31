// Runs the extras against the real upstream player. Fails when upstream renames or
// changes a method the extras hook into, which stops the automatic release.
import assert from "node:assert/strict";
import { test, mock } from "node:test";

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key)
};
globalThis.location = { search: "", hostname: "example.github.io", protocol: "https:" };
globalThis.__NUVIO_PLATFORM__ = "vidaa";
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { userAgent: "Mozilla/5.0 VIDAA/7.0", onLine: true, language: "en" }
});

const { Platform } = await import("../../js/platform/index.js");
const { PlayerScreen } = await import("../../js/ui/screens/player/playerScreen.js");
const { PlayerController } = await import("../../js/core/player/playerController.js");
const { localMediaTracksRepository } =
  await import("../../js/data/repository/localMediaTracksRepository.js");
const { installPlayerExtras } = await import("../../js/vidaa-extras/player.js");
const { markVidaaMediaCounterVerified } = await import("../../js/vidaa-extras/mediaCounters.js");
const { VIDAA_UNSUPPORTED_AUDIO_CODECS_KEY } =
  await import("../../js/vidaa-extras/audioSupport.js");
const { LocalStore } = await import("../../js/core/storage/localStore.js");
const { syncVidaaAudioMemoryWithBrowser } = await import("../../js/vidaa-extras/audioSupport.js");

const upstream = { ...PlayerScreen };
const HOOKED = [
  "bindVideoEvents",
  "unbindVideoEvents",
  "getMergedAudioTrackEntries",
  "applyAudioTrack"
];

test("every hook finds its upstream method and installs without a warning", () => {
  assert.equal(Platform.isVidaa(), true);
  const getTracks = localMediaTracksRepository.getTracks;
  const warn = mock.method(console, "warn", () => {});
  installPlayerExtras(PlayerScreen);
  assert.deepEqual(
    warn.mock.calls.map((call) => call.arguments),
    []
  );
  warn.mock.restore();
  for (const name of HOOKED) assert.notEqual(PlayerScreen[name], upstream[name], name);
  assert.notEqual(localMediaTracksRepository.getTracks, getTracks);
});

test("upstream still has everything the extras rely on", () => {
  for (const name of [
    "showStartupError",
    "tryFallbackToNextSourceAfterError",
    "tryRefreshExpiredLinkAfterError",
    "getAudioTracks",
    "getAudioEntries",
    "isAudioEntryPending",
    "getAudioTrackPreference",
    "rememberAudioTrackSelection",
    "invalidateTrackDialogCaches",
    "renderControlButtons",
    "renderAudioDialog",
    "isLivePlayback",
    "isStartupErrorVisible",
    "getCurrentStreamFilenameHint"
  ]) {
    assert.equal(typeof PlayerScreen[name], "function", name);
  }
  assert.equal(typeof PlayerController.pause, "function");
  // State the extras read or write on the screen and the controller.
  const source = Object.values(upstream)
    .filter((v) => typeof v === "function")
    .join("\n");
  for (const name of [
    "hasPresentedPlaybackFrame",
    "activePlaybackUrl",
    "sourceFallbackInFlight",
    "seekOverlayVisible",
    "bufferingActive",
    "selectedAudioTrackIndex",
    "selectedEmbeddedAudioTrackIndex",
    "failedAutomaticAudioFallbackEntryId",
    "userAudioTrackSelected",
    "startupAudioFallbackApplied"
  ]) {
    assert.ok(source.includes(`this.${name}`), name);
  }
  assert.ok("playbackEngine" in PlayerController);
  assert.ok("video" in PlayerController);
});

const URL_A = "https://debrid.example/token123/a.mkv";

// The real screen with the real error path; only drawing and events are left out.
function createScreen() {
  const errors = [];
  const screen = Object.create(PlayerScreen);
  Object.assign(screen, {
    activePlaybackUrl: URL_A,
    hasPresentedPlaybackFrame: true,
    paused: false,
    seekOverlayVisible: false,
    bufferingActive: false,
    errors,
    isLivePlayback: () => false,
    isStartupErrorVisible: () => errors.length > 0,
    getCurrentStreamFilenameHint: () => "a.mkv",
    refreshed: 0,
    tryRefreshExpiredLinkAfterError() {
      this.refreshed += 1;
      return true;
    },
    showStartupError(message, options) {
      if (this.tryRefreshExpiredLinkAfterError(message, options)) return;
      errors.push({ message, options, presented: this.hasPresentedPlaybackFrame });
    }
  });
  return screen;
}

async function play(t, { video, tracks = [], seconds = 12 }) {
  const { watchUndecodableMedia } = await import("../../js/vidaa-extras/undecodableMediaCheck.js");
  const screen = createScreen();
  const controller = { video, playbackEngine: "native-file", pauses: 0 };
  controller.pause = () => (controller.pauses += 1);
  t.mock.timers.enable({ apis: ["setInterval"] });
  const warnings = [];
  t.mock.method(console, "warn", (...args) => warnings.push(args));
  const stop = watchUndecodableMedia(screen, controller, {
    getTracks: async () => tracks,
    probeCounter: async () => false
  });
  for (let second = 0; second < seconds; second += 1) {
    video.currentTime += 1;
    t.mock.timers.tick(1000);
    await new Promise((resolve) => setImmediate(resolve));
  }
  stop();
  assert.ok(!JSON.stringify(warnings).includes("token123"), "no stream URL in logs");
  return { screen, controller };
}

const picture = () => ({
  webkitAudioDecodedByteCount: 0,
  webkitVideoDecodedByteCount: 1,
  videoWidth: 1920,
  videoHeight: 1080,
  currentTime: 10,
  paused: false,
  seeking: false
});
const DTS = [{ type: "audio", codec_id: "A_DTS", isDefault: true }];

function verifiedCounters() {
  store.clear();
  syncVidaaAudioMemoryWithBrowser(LocalStore, navigator.userAgent);
  markVidaaMediaCounterVerified(LocalStore, "audio", "native");
  markVidaaMediaCounterVerified(LocalStore, "video", "native");
}

test("silence proves nothing until the counter has counted audio once", async (t) => {
  store.clear();
  const { screen, controller } = await play(t, { video: picture(), tracks: DTS });
  assert.deepEqual(screen.errors, []);
  assert.equal(controller.pauses, 0);
});

test("a silent source goes to upstream's error path with the codec name", async (t) => {
  verifiedCounters();
  const { screen, controller } = await play(t, { video: picture(), tracks: DTS });
  assert.equal(screen.errors.length, 1);
  assert.match(screen.errors[0].message, /audio \(DTS\) isn't supported/);
  assert.equal(screen.errors[0].presented, false, "counts as not started");
  assert.equal(screen.refreshed, 0, "the link is fine: it is not fetched again");
  assert.equal(controller.pauses, 1);
  assert.deepEqual(LocalStore.get(VIDAA_UNSUPPORTED_AUDIO_CODECS_KEY), ["A_DTS"]);
});

test("a remembered codec is reported sooner", async (t) => {
  verifiedCounters();
  LocalStore.set(VIDAA_UNSUPPORTED_AUDIO_CODECS_KEY, ["A_DTS"]);
  const { screen } = await play(t, { video: picture(), tracks: DTS, seconds: 4 });
  assert.equal(screen.errors.length, 1);
});

test("a source with sound and picture is left alone", async (t) => {
  verifiedCounters();
  const video = { ...picture(), webkitAudioDecodedByteCount: 4096 };
  const { screen } = await play(t, { video, tracks: DTS });
  assert.deepEqual(screen.errors, []);
});

test("sound over a black picture is reported", async (t) => {
  verifiedCounters();
  const video = {
    ...picture(),
    webkitAudioDecodedByteCount: 4096,
    webkitVideoDecodedByteCount: 0,
    videoWidth: 0,
    videoHeight: 0
  };
  const { screen } = await play(t, { video });
  assert.equal(screen.errors.length, 1);
  assert.match(screen.errors[0].message, /video can't be shown/);
});

test("a browser without decoder counters never reports anything", async (t) => {
  verifiedCounters();
  const video = picture();
  delete video.webkitAudioDecodedByteCount;
  const { screen } = await play(t, { video, tracks: DTS });
  assert.deepEqual(screen.errors, []);
});

function track(id, language, enabled = false) {
  return { id, language, label: "", enabled };
}

function audioScreen(tracks, entry) {
  const screen = Object.create(PlayerScreen);
  return Object.assign(screen, {
    tracks,
    remembered: null,
    selectedAudioTrackIndex: 0,
    getAudioEntries: () => [null, entry],
    isAudioEntryPending: () => false,
    getAudioTracks() {
      return this.tracks;
    },
    invalidateTrackDialogCaches() {},
    renderControlButtons() {},
    renderAudioDialog() {},
    rememberAudioTrackSelection(preference) {
      this.remembered = preference;
    },
    getAudioTrackPreference: (selected) => ({ language: selected.nativeAudioTrack.language })
  });
}

test("the chosen language plays after the TV reordered its track list", () => {
  const [ita, kor, eng] = [track("1", "ita", true), track("2", "kor"), track("3", "eng")];
  const entry = { id: "audio-track-1", audioTrackIndex: 1, nativeAudioTrack: kor };
  const screen = audioScreen([eng, ita, kor], entry);
  screen.applyAudioTrack(1, { rememberSelection: true });
  assert.deepEqual(
    screen.tracks.map(({ enabled }) => enabled),
    [false, false, true]
  );
  assert.equal(screen.selectedAudioTrackIndex, 2);
  assert.deepEqual(screen.remembered, { language: "kor" });
});

test("a refused switch keeps the previous track", () => {
  const ita = track("1", "ita", true);
  const stubborn = {
    id: "2",
    language: "kor",
    label: "",
    get enabled() {
      return false;
    },
    set enabled(_) {}
  };
  const entry = { id: "audio-track-1", audioTrackIndex: 1, nativeAudioTrack: stubborn };
  const screen = audioScreen([ita, stubborn], entry);
  screen.applyAudioTrack(1, { rememberSelection: true });
  assert.equal(ita.enabled, true);
  assert.equal(screen.selectedAudioTrackIndex, 0);
  assert.equal(screen.remembered, null);
});

test("upstream's track entries carry the native track", () => {
  const screen = Object.assign(Object.create(PlayerScreen), {
    embeddedAudioTracks: [],
    selectedEmbeddedAudioTrackIndex: -1
  });
  const native = [track("1", "ita", true), track("2", "kor")];
  const entries = screen.getMergedAudioTrackEntries(native);
  assert.equal(entries[1].id, "audio-track-1");
  assert.equal(entries[1].nativeAudioTrack, native[1]);
});
