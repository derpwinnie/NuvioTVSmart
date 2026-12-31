// App-wide extras of the VIDAA fork. vidaa-fork/apply.mjs adds the import to js/app.js.
import { Platform } from "../platform/index.js";
import { installGlyphFonts } from "./glyphFonts.js";

if (Platform.isVidaa()) {
  try {
    installGlyphFonts();
  } catch (error) {
    console.warn("VIDAA glyph fonts not installed", error);
  }
}
