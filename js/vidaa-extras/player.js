// Player extras of the VIDAA fork. vidaa-fork/apply.mjs adds the call to playerScreen.js at
// build time, so no upstream file has to be changed in the repository. PlayerScreen is
// passed in because the player is loaded on demand, as its own chunk.
import { Platform } from "../platform/index.js";
import { hasVidaaRuntime } from "../platform/vidaa/companion.js";
import { PlayerController } from "../core/player/playerController.js";
import { localMediaTracksRepository } from "../data/repository/localMediaTracksRepository.js";
import { installAudioTrackSelection } from "./audioTrackSelection.js";
import { installHostedTrackNames } from "./hostedTrackNames.js";
import { installUndecodableMediaCheck } from "./undecodableMediaCheck.js";

export function installPlayerExtras(PlayerScreen) {
  if (!Platform.isVidaa()) return;
  const steps = [
    () => installHostedTrackNames(localMediaTracksRepository, { hasRuntime: hasVidaaRuntime }),
    () => installAudioTrackSelection(PlayerScreen),
    () =>
      installUndecodableMediaCheck(PlayerScreen, PlayerController, {
        getTracks: (url, options) => localMediaTracksRepository.getTracks(url, options)
      })
  ];
  // An extra that no longer fits a new upstream version must not stop the app.
  steps.forEach((install) => {
    try {
      install();
    } catch (error) {
      console.warn("VIDAA extra not installed", error);
    }
  });
}
