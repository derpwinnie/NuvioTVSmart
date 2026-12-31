import { I18n } from "../i18n/index.js";

const MESSAGES = {
  en: {
    audio: "This source's audio isn't supported on this device.",
    audioCodec: "This source's audio (%s) isn't supported on this device.",
    video: "This source's video can't be shown on this device."
  },
  de: {
    audio: "Der Ton dieser Quelle wird von diesem Gerät nicht unterstützt.",
    audioCodec: "Der Ton dieser Quelle (%s) wird von diesem Gerät nicht unterstützt.",
    video: "Das Bild dieser Quelle kann auf diesem Gerät nicht angezeigt werden."
  }
};

export function undecodableMediaMessage(kind, codec = "", locale = I18n.getLocale()) {
  const language = String(locale || "")
    .slice(0, 2)
    .toLowerCase();
  const texts = MESSAGES[language] || MESSAGES.en;
  if (kind === "video") return texts.video;
  return codec ? texts.audioCodec.replace("%s", () => codec) : texts.audio;
}
