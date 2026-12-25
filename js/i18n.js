// Sprache dieses Geräts. Die deutschen Texte im Code sind zugleich die Schlüssel, test.mjs prüft auf Lücken.
import { SMORFIA } from "./smorfia.js";
import it from "./lang/it.js";
import en from "./lang/en.js";

export const LANGS = [["it", "Italiano"], ["de", "Deutsch"], ["en", "English"]];
const DICT = { it, en };
const known = (l) => LANGS.some(([id]) => id === l);

// Gewählte Sprache, sonst die des Geräts, sonst Englisch
export let lang = [localStorage.lang, ...navigator.languages.map((l) => l.slice(0, 2).toLowerCase()), "en"].find(known);
document.documentElement.lang = lang;
export function setLang(l) {
  lang = localStorage.lang = document.documentElement.lang = l;
}

export const T = (text, ...args) => (DICT[lang]?.text[text] ?? text).replace(/\{(\d)\}/g, (_, i) => args[i]);
export const word = (n) => DICT[lang]?.smorfia[n - 1][0] ?? SMORFIA[n].de;
export const quip = (n) => DICT[lang]?.smorfia[n - 1][1] ?? SMORFIA[n].quip;
