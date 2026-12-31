// The VIDAA browser ships no emoji or symbol font, so add-on labels show boxes. When a
// canvas check confirms that, the bundled fonts fill in for exactly these characters.
//
// Every theme font stack of the app contains "Segoe UI", which no TV has installed.
// Declaring the glyph fonts under that name, limited by unicode-range, adds them to all
// stacks without touching upstream's CSS.
const STACK_FAMILY = "Segoe UI";
const MISSING = "\u{10FFFD}";
const SYMBOL_RANGE = "U+2190-21FF, U+2300-23FF, U+2460-24FF, U+25A0-25FF, U+2600-27BF, U+2B00-2BFF";

export const GLYPH_FONTS = Object.freeze([
  { file: "NotoSansSymbols-Subset.woff2", samples: ["\u266C"], range: SYMBOL_RANGE },
  { file: "NotoSansSymbols2-Subset.woff2", samples: ["\u25A3"], range: SYMBOL_RANGE },
  {
    file: "TwemojiMozilla-Emoji.woff2",
    samples: ["\u{1F600}"],
    // Leaves out characters every font has as text, such as © and the play triangle.
    range:
      "U+231A-231B, U+23E9-23F3, U+23F8-23FA, U+25FD-25FE, U+2600-27BF, U+2B1B-2B1C, " +
      "U+2B50, U+2B55, U+1F000-1F1E5, U+1F200-1FAFF"
  },
  {
    file: "TwemojiMozilla-Flags.woff2",
    samples: ["\u{1F1E9}\u{1F1EA}"],
    range: "U+1F1E6-1F1FF, U+1F3F4, U+E0020-E007F"
  }
]);

function drawPixels(ctx, text) {
  ctx.clearRect(0, 0, 48, 48);
  ctx.font = "32px sans-serif";
  ctx.fillText(text, 4, 38);
  return ctx.getImageData(0, 0, 48, 48).data;
}

// Drawn means: different from the box this TV shows for a code point no font has.
export function rendersGlyph(ctx, text) {
  const missing = drawPixels(ctx, MISSING.repeat([...text].length));
  const drawn = drawPixels(ctx, text);
  let inked = false;
  let differs = false;
  for (let index = 0; index < drawn.length; index += 1) {
    if (index % 4 === 3 && drawn[index] !== 0) inked = true;
    if (drawn[index] !== missing[index]) differs = true;
  }
  return inked && differs;
}

export function installGlyphFonts(doc = globalThis.document) {
  const canvas = doc?.createElement?.("canvas");
  if (!canvas) return [];
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const needed = GLYPH_FONTS.filter(({ samples }) =>
    samples.some((sample) => !rendersGlyph(ctx, sample))
  );
  if (!needed.length) return [];
  const style = doc.createElement("style");
  style.textContent = needed
    .map(
      ({ file, range }) =>
        `@font-face{font-family:"${STACK_FAMILY}";font-display:swap;` +
        `src:url("assets/fonts/${file}") format("woff2");unicode-range:${range}}`
    )
    .join("\n");
  doc.head.appendChild(style);
  return needed.map(({ file }) => file);
}
