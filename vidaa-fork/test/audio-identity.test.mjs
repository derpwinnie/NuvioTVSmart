import assert from "node:assert/strict";

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const {
  describeVidaaAudioTrack,
  resolveVidaaAudioTrackIndex,
  selectVidaaAudioTrack,
  vidaaAudioSelectionMatches
} = await import("../../js/vidaa-extras/audioTrackIdentity.js");

const track = (id, language, enabled = false) => ({ id, language, label: "", enabled });

// Identity follows the object, then a unique id/language match.
{
  const ita = track("1", "ita", true);
  const kor = track("2", "kor");
  const eng = track("3", "eng");
  assert.equal(resolveVidaaAudioTrackIndex([ita, kor, eng], kor, 1), 1);
  assert.equal(
    resolveVidaaAudioTrackIndex([eng, ita, kor], kor, 1),
    2,
    "a reordered list keeps the track"
  );
  const replaced = [track("1", "ita"), track("3", "eng"), track("2", "kor")];
  assert.equal(
    resolveVidaaAudioTrackIndex(replaced, kor, 1),
    2,
    "new objects with the same identity"
  );
  assert.equal(
    resolveVidaaAudioTrackIndex([ita, eng], kor, 1),
    -1,
    "a removed track is not replaced by its position"
  );
  const twins = [track("", "eng"), track("", "eng")];
  assert.equal(
    resolveVidaaAudioTrackIndex(twins, track("", "eng"), 0),
    -1,
    "an ambiguous identity is refused"
  );
  assert.equal(
    resolveVidaaAudioTrackIndex([ita, kor], null, 1),
    1,
    "no native track: the entry index"
  );
  assert.equal(resolveVidaaAudioTrackIndex([ita, kor], null, 5), -1);
  assert.deepEqual(describeVidaaAudioTrack({ id: " A ", language: "ITA", name: "Main" }), {
    id: "a",
    language: "ita",
    label: "main"
  });
}

// The target is enabled before the others are switched off; a rejection rolls back.
{
  const order = [];
  const make = (id, enabled) => {
    let value = enabled;
    return {
      id,
      language: id,
      get enabled() {
        return value;
      },
      set enabled(next) {
        order.push(`${id}:${next}`);
        value = next;
      }
    };
  };
  const tracks = [make("ita", true), make("kor", false), make("eng", false)];
  const rollback = selectVidaaAudioTrack(tracks, 1);
  assert.deepEqual(order, ["kor:true", "ita:false"], "enable first, then disable the old track");
  assert.equal(vidaaAudioSelectionMatches(tracks, 1), true);
  assert.equal(rollback(tracks), true);
  assert.deepEqual(
    tracks.map((t) => t.enabled),
    [true, false, false],
    "rollback restores the previous output"
  );
  assert.equal(rollback([tracks[0]]), false, "no rollback on a replaced list");
}
