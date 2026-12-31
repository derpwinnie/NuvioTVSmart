// VIDAA firmware can reorder its audio track list, so a stored position may point at
// another language. Remember the native track itself and select that one.
import {
  resolveVidaaAudioTrackIndex,
  selectVidaaAudioTrack,
  vidaaAudioSelectionMatches
} from "./audioTrackIdentity.js";
import { wrapMethod } from "./wrapMethod.js";

function isNativeEntry(entry) {
  return String(entry?.id || "").startsWith("audio-track-") && entry.nativeAudioTrack;
}

export function installAudioTrackSelection(screen) {
  wrapMethod(
    screen,
    "getMergedAudioTrackEntries",
    (original) =>
      function getMergedAudioTrackEntries(audioTracks = []) {
        const entries = original.call(this, audioTracks);
        entries.forEach((entry) => {
          if (String(entry?.id || "").startsWith("audio-track-")) {
            entry.nativeAudioTrack = audioTracks[entry.audioTrackIndex] || null;
          }
        });
        return entries;
      }
  );
  wrapMethod(
    screen,
    "applyAudioTrack",
    (original) =>
      function applyAudioTrack(index, options = {}) {
        const entry = this.getAudioEntries()[index];
        const usable = isNativeEntry(entry) && entry.supported !== false;
        if (!usable || this.isAudioEntryPending(entry)) {
          return original.call(this, index, options);
        }
        const { automaticFallback = false, rememberSelection = false } = options;
        if (!automaticFallback) this.failedAutomaticAudioFallbackEntryId = "";
        if (rememberSelection) {
          this.userAudioTrackSelected = true;
          this.startupAudioFallbackApplied = false;
        }
        const tracks = this.getAudioTracks();
        const target = resolveVidaaAudioTrackIndex(
          tracks,
          entry.nativeAudioTrack,
          entry.audioTrackIndex
        );
        if (target >= 0) {
          const rollback = selectVidaaAudioTrack(tracks, target);
          if (vidaaAudioSelectionMatches(this.getAudioTracks(), target)) {
            this.selectedAudioTrackIndex = target;
            this.selectedEmbeddedAudioTrackIndex = -1;
            if (rememberSelection) {
              this.rememberAudioTrackSelection(this.getAudioTrackPreference(entry));
            }
          } else {
            rollback(this.getAudioTracks());
            console.info("VIDAA audio selection rejected by the TV", { target });
          }
        }
        this.invalidateTrackDialogCaches();
        this.renderControlButtons();
        this.renderAudioDialog();
      }
  );
}
