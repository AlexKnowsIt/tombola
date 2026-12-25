// Ansage (vorproduzierte Aufnahmen) und Klänge (im Browser erzeugt).
import { SMORFIA } from "./smorfia.js";

const pref = (k, d) => JSON.parse(localStorage.getItem(k) ?? JSON.stringify(d));
export const sound = { fx: pref("fx", true), voice: pref("voice", null), together: true, main: false };
// Am selben Tisch spricht nur ein Gerät. Wer den Schalter selbst umlegt, hat das letzte Wort.
export const voiceOn = () => sound.voice ?? (sound.main || !sound.together);
export function setPref(k, v) {
  sound[k] = v;
  localStorage.setItem(k, JSON.stringify(v));
  if (k === "voice" && !v) hush();
}

let ctx, out, noise, offsets = [], speaking = [];
const clips = new Map();
fetch("assets/voice/offsets.json").then((r) => r.json()).then((o) => (offsets = o)).catch(() => {});

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (navigator.audioSession) navigator.audioSession.type = "playback"; // iPhone: auch bei Stummschalter hörbar
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== "running") ctx.resume();
  return ctx;
}
for (const e of ["pointerdown", "keydown"]) addEventListener(e, ac, { capture: true, passive: true });

function clip(name) {
  if (!clips.has(name)) {
    const p = fetch(`assets/voice/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => ac().decodeAudioData(b));
    p.catch(() => clips.delete(name));
    clips.set(name, p);
  }
  return clips.get(name);
}
export async function preload() {
  for (const n of ["ambo", "terno", "quaterna", "cinquina", "tombola", "fail", "turn", ...SMORFIA.keys()]) if (n) await clip(n).catch(() => {});
}

export function hush() {
  for (const s of speaking) try { s.stop(); } catch { /* lief schon aus */ }
  speaking = [];
}
export async function say(name, { rate = 1, force = false, cut = true } = {}) {
  if (!force && !voiceOn()) return;
  if (cut) hush();
  try {
    const buf = await clip(name);
    const s = ac().createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    s.connect(out);
    s.start();
    speaking.push(s);
  } catch {
    if (cut && SMORFIA[name] && window.speechSynthesis) { // offline ohne Aufnahme: Stimme des Geräts
      const u = new SpeechSynthesisUtterance(`Numero ${name}. ${SMORFIA[name].nap.replace(/’’/g, "’").replace(/(^|\s)’/g, "$1")}`);
      u.lang = "it-IT";
      speechSynthesis.speak(u);
    }
  }
}
export const termDelay = (n) => offsets[n] || 1300;

// ---------- Klänge ----------
function env(node, t, peak, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g).connect(out);
  node.start(t);
  node.stop(t + dur + 0.02);
}
function tone(f, t, peak, dur, type = "sine", to) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(o, t, peak, dur);
}
function hiss(f, t, peak, dur, q = 1) {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter();
  s.buffer = noise;
  b.type = "bandpass";
  b.frequency.value = f;
  b.Q.value = q;
  s.connect(b);
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  b.connect(g).connect(out);
  s.start(t, Math.random() * 0.8);
  s.stop(t + dur + 0.02);
}

// Mandoline: gezupfte Saite nach Karplus-Strong
const strings = new Map();
function pluck(midi, t, vol = 0.35) {
  if (!strings.has(midi)) {
    const sr = ctx.sampleRate, f = 440 * 2 ** ((midi - 69) / 12), N = Math.round(sr / f), len = Math.floor(sr * 0.9);
    const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1;
    for (let i = N; i < len; i++) d[i] = 0.4975 * (d[i - N] + d[Math.max(i - N - 1, 0)]);
    strings.set(midi, b);
  }
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = strings.get(midi);
  g.gain.value = vol;
  s.connect(g).connect(out);
  s.start(t);
}
// Noten als [Tonhöhe, Achtel], lange Töne im typischen Tremolo
function mandolin(notes, beat, vol) {
  let t = ctx.currentTime + 0.05;
  for (const [m, len] of notes) {
    const dur = len * beat;
    if (m) for (let x = 0; x < (len > 2 ? dur - 0.03 : 0.01); x += 0.075) { pluck(m, t + x, vol); pluck(m - (len > 2 ? 4 : 12), t + x + 0.02, vol * 0.45); }
    t += dur;
  }
}
const JINGLE = {
  Ambo: [[76, 1], [81, 2]],
  Terno: [[76, 1], [81, 1], [85, 3]],
  Quaterna: [[76, 1], [81, 1], [85, 1], [88, 3]],
  Cinquina: [[81, 1], [80, 1], [81, 1], [85, 1], [83, 1], [81, 1], [88, 4]],
  Tombola: [[76, 1], [77, 1], [76, 1], [81, 1], [80, 1], [81, 1], [84, 1], [83, 1], [81, 1], [80, 1], [76, 2], [77, 1], [79, 1], [77, 1], [83, 1], [81, 1], [80, 1],
    [81, 1], [84, 1], [83, 1], [81, 3], [85, 1], [83, 1], [81, 1], [88, 1], [86, 1], [85, 1], [83, 1], [85, 1], [83, 1], [81, 4]],
};
JINGLE.Tombolino = JINGLE.Cinquina;

let last = 0;
const play = (f) => (...a) => { if (sound.fx) { ac(); f(ctx.currentTime, ...a); } };
export const fx = {
  clack: play((t, v = 0.5) => { // Holz auf Holz
    if (t - last < 0.022) return;
    last = t;
    const f = 500 + Math.random() * 900;
    tone(f, t, 0.32 * v, 0.05, "triangle");
    hiss(f * 3, t, 0.4 * v, 0.03, 2);
  }),
  rattle: play((t) => { for (let i = 0; i < 16; i++) { const x = t + i * 0.04 + Math.random() * 0.03; tone(500 + Math.random() * 900, x, 0.16, 0.05, "triangle"); hiss(2600, x, 0.2, 0.03, 2); } }),
  pop: play((t) => { tone(300, t, 0.3, 0.12, "sine", 900); hiss(1800, t + 0.12, 0.2, 0.04); }),
  bean: play((t) => { tone(820 + Math.random() * 160, t, 0.25, 0.06, "sine", 420); hiss(3200, t, 0.18, 0.02); }),
  nope: play((t) => tone(190, t, 0.25, 0.16, "triangle", 130)),
  tap: play((t) => tone(640, t, 0.08, 0.04)),
  coin: play((t) => { for (let i = 0; i < 6; i++) { const x = t + i * 0.09; tone(1900 + (i % 3) * 240, x, 0.07, 0.18); tone(2850 + (i % 3) * 300, x + 0.02, 0.04, 0.2); } }),
  bell: play((t) => { [1318, 1976, 2637].forEach((f, i) => tone(f, t + i * 0.07, 0.09, 0.9)); }),
  whoosh: play((t) => hiss(900, t, 0.12, 0.3, 0.6)),
  win: play((_, name) => mandolin(JINGLE[name] ?? JINGLE.Ambo, name === "Tombola" ? 0.15 : 0.13, 0.32)),
  // Pernacchia: flatternde Lippen, die tiefer und unregelmäßiger werden
  raspberry: play((t) => {
    let x = t;
    while (x < t + 0.95) {
      const p = (x - t) / 0.95, f = 92 - 38 * p + Math.random() * 14;
      hiss(420 + Math.random() * 260 - 160 * p, x, 0.75 * (1 - p * 0.6), 0.016, 1.4);
      tone(f * 1.6, x, 0.32 * (1 - p * 0.5), 0.02, "sawtooth");
      x += 1 / f;
    }
  }),
};
