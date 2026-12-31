// A source whose audio or video the TV cannot decode plays without any error: silent,
// or with sound over a black picture. Watch the browser's decoder counters and hand
// such a source to upstream's own error path, which tries the next source when that
// is turned on and shows the error card otherwise.
import { LocalStore } from "../core/storage/localStore.js";
import {
  advanceVidaaPlayedSeconds,
  areAllVidaaAudioCodecsUnsupported,
  createVidaaSilentAudioCheck,
  forgetVidaaUnsupportedAudioCodecs,
  formatVidaaAudioCodecNames,
  learnVidaaUnsupportedAudioCodecs,
  probeVidaaAudioCounter,
  readVidaaUnsupportedAudioCodecs,
  stepVidaaSilentAudioCheck,
  summarizeVidaaAudioProbe,
  syncVidaaAudioMemoryWithBrowser,
  VIDAA_REMEMBERED_CODEC_GRACE_SECONDS,
  VIDAA_SILENT_AUDIO_CHECK_INTERVAL_MS
} from "./audioSupport.js";
import {
  isVidaaMediaCounterVerified,
  markVidaaMediaCounterVerified,
  vidaaPlaybackPipeline
} from "./mediaCounters.js";
import { undecodableMediaMessage } from "./messages.js";
import { checkVidaaVideoPresence } from "./videoSupport.js";
import { wrapMethod } from "./wrapMethod.js";

function report(screen, controller, kind, codecIds, message) {
  // Codec ids only: stream URLs carry tokens.
  console.warn(`VIDAA: source ${kind} cannot be decoded on this device`, { codecIds });
  controller.pause?.();
  // Upstream only falls back for a source that has not started. This one has not
  // started in any useful way either.
  screen.hasPresentedPlaybackFrame = false;
  // The link works, so upstream must not fetch it again: that would play the same file.
  const refreshLink = screen.tryRefreshExpiredLinkAfterError;
  screen.tryRefreshExpiredLinkAfterError = () => false;
  try {
    screen.showStartupError(message, { reason: `vidaa-undecodable-${kind}` });
  } finally {
    screen.tryRefreshExpiredLinkAfterError = refreshLink;
  }
}

export function watchUndecodableMedia(
  screen,
  controller,
  { getTracks, storage = LocalStore, probeCounter = probeVidaaAudioCounter } = {}
) {
  let url = "";
  let probe = null;
  let audio = null;
  let video = null;
  let audioDone = false;
  let videoDone = false;
  let selfTest = null;

  const start = (nextUrl) => {
    url = nextUrl;
    probe = null;
    audio = createVidaaSilentAudioCheck();
    video = createVidaaSilentAudioCheck();
    audioDone = !url;
    videoDone = !url;
    if (!url) return;
    Promise.resolve(getTracks?.(url, { filename: screen.getCurrentStreamFilenameHint?.() || "" }))
      .then((tracks) => {
        if (url === nextUrl) probe = summarizeVidaaAudioProbe(tracks);
      })
      .catch(() => {});
    if (selfTest === null && !isVidaaMediaCounterVerified(storage, "audio", "native")) {
      selfTest = "running";
      void Promise.resolve(probeCounter()).then((counts) => {
        if (counts) markVidaaMediaCounterVerified(storage, "audio", "native");
        selfTest = "done";
      });
    }
  };

  const checkVideo = (element, playback, engine) => {
    video = advanceVidaaPlayedSeconds(video, playback);
    const presence = checkVidaaVideoPresence({
      videoWidth: element.videoWidth,
      videoHeight: element.videoHeight,
      decodedVideoBytes: element.webkitVideoDecodedByteCount,
      playedSeconds: video.playedSeconds
    });
    if (presence === "wait") return false;
    videoDone = true;
    if (presence === "ok") {
      markVidaaMediaCounterVerified(storage, "video", engine);
      return false;
    }
    // A pipeline that never reported a picture on this TV proves nothing with a 0.
    if (!isVidaaMediaCounterVerified(storage, "video", engine)) return false;
    audioDone = true;
    report(screen, controller, "video", [], undecodableMediaMessage("video"));
    return true;
  };

  const checkAudio = (element, playback, engine) => {
    const decodedBytes = element.webkitAudioDecodedByteCount;
    const { state, verdict } = stepVidaaSilentAudioCheck(audio, {
      ...playback,
      decodedBytes,
      probe
    });
    audio = state;
    if (verdict === "ok") {
      markVidaaMediaCounterVerified(storage, "audio", engine);
      if (probe?.playedCodecId) forgetVidaaUnsupportedAudioCodecs(storage, [probe.playedCodecId]);
      audioDone = true;
      return;
    }
    if (verdict === "skip") {
      audioDone = true;
      return;
    }
    const verified = isVidaaMediaCounterVerified(storage, "audio", engine);
    const remembered =
      verified &&
      probe &&
      areAllVidaaAudioCodecsUnsupported(probe.codecIds, readVidaaUnsupportedAudioCodecs(storage)) &&
      state.playedSeconds >= VIDAA_REMEMBERED_CODEC_GRACE_SECONDS;
    if (!remembered && verdict === "wait") return;
    if (!verified) {
      // The self-test only speaks for plain files; wait for its result there.
      if (vidaaPlaybackPipeline(engine) === "native" && selfTest === "running") return;
      audioDone = true;
      return;
    }
    audioDone = true;
    videoDone = true;
    if (!remembered && probe?.playedCodecId) {
      learnVidaaUnsupportedAudioCodecs(storage, [probe.playedCodecId]);
    }
    const codecIds = remembered ? probe.codecIds : [probe?.playedCodecId].filter(Boolean);
    report(
      screen,
      controller,
      "audio",
      codecIds,
      undecodableMediaMessage("audio", formatVidaaAudioCodecNames(codecIds))
    );
  };

  const tick = () => {
    const activeUrl = String(screen.activePlaybackUrl || "");
    if (activeUrl !== url) start(activeUrl);
    const element = controller.video;
    if (!element || (audioDone && videoDone)) return;
    if (!screen.hasPresentedPlaybackFrame || screen.isStartupErrorVisible?.()) return;
    if (screen.sourceFallbackInFlight || screen.isLivePlayback?.() === true) return;
    const playback = {
      currentTime: element.currentTime,
      paused: Boolean(screen.paused || element.paused),
      seeking: Boolean(element.seeking || screen.seekOverlayVisible || screen.bufferingActive)
    };
    const engine = controller.playbackEngine;
    if (!videoDone && checkVideo(element, playback, engine)) return;
    if (!audioDone) checkAudio(element, playback, engine);
  };

  syncVidaaAudioMemoryWithBrowser(storage, globalThis.navigator?.userAgent);
  const timer = setInterval(tick, VIDAA_SILENT_AUDIO_CHECK_INTERVAL_MS);
  return () => clearInterval(timer);
}

export function installUndecodableMediaCheck(screen, controller, options) {
  if (typeof screen.showStartupError !== "function") {
    throw new Error("VIDAA extras: showStartupError is missing");
  }
  wrapMethod(
    screen,
    "unbindVideoEvents",
    (original) =>
      function unbindVideoEvents(...args) {
        this.stopUndecodableMediaCheck?.();
        this.stopUndecodableMediaCheck = null;
        return original.apply(this, args);
      }
  );
  wrapMethod(
    screen,
    "bindVideoEvents",
    (original) =>
      function bindVideoEvents(...args) {
        const result = original.apply(this, args);
        this.stopUndecodableMediaCheck?.();
        this.stopUndecodableMediaCheck = watchUndecodableMedia(this, controller, options);
        return result;
      }
  );
}
