import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { GLYPH_FONTS, installGlyphFonts } from "../../js/vidaa-extras/glyphFonts.js";
import { installHostedTrackNames } from "../../js/vidaa-extras/hostedTrackNames.js";
import { undecodableMediaMessage } from "../../js/vidaa-extras/messages.js";

test("track names: header is read once per file, only without the TV service", async () => {
  let runtime = false;
  let time = 0;
  let reads = 0;
  let result = [{ language: "ger" }];
  const repository = { getTracks: async () => ["from-service"] };
  installHostedTrackNames(repository, {
    hasRuntime: () => runtime,
    now: () => time,
    readTracks: async () => {
      reads += 1;
      return result;
    }
  });
  const url = "https://example.com/a.mkv";
  const [first, second] = await Promise.all([repository.getTracks(url), repository.getTracks(url)]);
  assert.deepEqual([first, second, reads], [result, result, 1]);
  time += 11 * 60 * 1000;
  result = [];
  assert.deepEqual(await repository.getTracks(url), []);
  assert.equal(reads, 2, "read again after the cache expired");
  time += 16 * 1000;
  await repository.getTracks(url);
  assert.equal(reads, 3, "an empty result is only kept briefly");
  assert.deepEqual(await repository.getTracks("blob:abc"), []);
  runtime = true;
  assert.deepEqual(await repository.getTracks(url), ["from-service"]);
  assert.equal(reads, 3);
});

test("messages: German and English, other languages get English", () => {
  assert.match(undecodableMediaMessage("audio", "DTS", "de-DE"), /Ton dieser Quelle \(DTS\)/);
  assert.match(undecodableMediaMessage("audio", "", "fr"), /This source's audio isn't/);
  assert.match(undecodableMediaMessage("video", "", "en"), /video can't be shown/);
});

// A canvas where every character in `known` draws itself and all others draw a box.
function fakeDocument(known) {
  const styles = [];
  let pixels;
  const ctx = {
    clearRect: () => (pixels = new Uint8ClampedArray(48 * 48 * 4)),
    fillText: (text) => pixels.fill(known.includes(text) ? text.codePointAt(0) % 200 : 201, 0, 40),
    getImageData: () => ({ data: pixels })
  };
  return {
    styles,
    head: { appendChild: (style) => styles.push(style.textContent) },
    createElement: (tag) => (tag === "canvas" ? { getContext: () => ctx } : {})
  };
}

test("glyph fonts: only the missing ones are added", () => {
  const samples = GLYPH_FONTS.flatMap((font) => font.samples);
  const complete = fakeDocument(samples);
  assert.deepEqual(installGlyphFonts(complete), []);
  assert.deepEqual(complete.styles, []);
  const bare = fakeDocument([]);
  assert.equal(installGlyphFonts(bare).length, GLYPH_FONTS.length);
  assert.equal(bare.styles[0].match(/@font-face/g).length, GLYPH_FONTS.length);
  for (const { file } of GLYPH_FONTS) {
    assert.ok(existsSync(new URL(`../../assets/fonts/${file}`, import.meta.url)), file);
  }
});
