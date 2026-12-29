import type { UiKey } from "./i18n";

/**
 * Whose sounds and fonts these are, as Settings → General names them, by names alone or in a sentence of the
 * interface's; the keyboard sounds' licence (CC BY 4.0) asks for it. Where each came from, and what was cut from
 * it, is in static/keys and static/ambience (CREDITS.txt), the fonts' licence in static/fonts (OFL.txt).
 */
export const CREDITS: { what: UiKey[]; whose?: string; told?: UiKey }[] = [
  { what: ["keySoundsTypewriter"], whose: "jpilar20, radio aporee (aporee.org)" },
  { what: ["keySoundsMechanical", "keySoundsSoft"], told: "creditKeys" },
  { what: ["soundRain"], whose: "alas23/sala, radio aporee (aporee.org)" },
  { what: ["soundFireplace"], whose: "Piotrek Zyla, radio aporee (aporee.org)" },
  { what: ["soundCafe"], whose: "Joseph Sardin, BigSoundBank.com" },
  { what: ["soundPiano"], told: "creditPiano" },
  { what: ["creditFonts"], whose: "Literata, EB Garamond, Hanken Grotesk, Young Serif (SIL Open Font License 1.1, openfontlicense.org)" },
];
