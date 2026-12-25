import * as G from "./game.js";
import { createHost, GAP } from "./host.js";
import { openRoom, joinRoom } from "./net.js";
import { sound, say, hush, fx, preload, termDelay, voiceOn } from "./audio.js";
import { confetti, erupt, snow } from "./party.js";
import { mount } from "./ui.js";
import { T } from "./i18n.js";

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const rand = (n) => Array.from({ length: n }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const SPEED = window.TOMBOLA_SPEED || 1;
let myId = (sessionStorage.id ||= rand(20));

// Alles, was die Oberfläche zeigt
export const S = {
  v: null, sheet: null, net: "", missing: "", marks: [], nope: "", reveal: null, canPull: false, stamp: null, bubbles: {}, note: null,
  code: location.hash.slice(1).toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5),
  me: load("me", { name: "", avatar: G.AVATARS[Math.floor(Math.random() * G.AVATARS.length)] }),
  marker: load("marker", "fagiolo"), saved: load("cards", []), wide: matchMedia("(min-width: 900px)").matches,
  resume: null,
};
let send = () => {}, render = () => {};
const wait = (ms, f) => setTimeout(f, ms * SPEED);
let pullTimer, revealTimer, noteTimer;

export const A = {
  set(x) { Object.assign(S, x); render(); },
  sheet(name, arg) { fx.tap(); A.set({ sheet: name && { name, arg } }); },
  profile(x) { S.me = { ...S.me, ...x }; save("me", S.me); render(); },
  marker(m) { save("marker", m); A.set({ marker: m }); },
  note(text, icon) { clearTimeout(noteTimer); A.set({ note: { text, icon } }); noteTimer = setTimeout(() => A.set({ note: null }), 3200); },
  send: (m) => send(m),
  cards(cards) { S.v.cards = cards; render(); send({ t: "cards", cards }); },
  remember(card) { S.saved = [card, ...S.saved.filter((c) => c.cells.join() !== card.cells.join())].slice(0, 8); save("cards", S.saved); },
  forget(i) { S.saved = S.saved.filter((_, x) => x !== i); save("cards", S.saved); render(); },

  tap(c, n) {
    if (S.v.phase !== "play" || S.v.settings.mark === "auto" || S.marks[c].includes(n)) return;
    if (S.v.drawn.includes(n) && S.reveal?.wait !== n) {
      S.marks = S.marks.map((m, i) => (i === c ? [...m, n] : m));
      fx.bean();
      send({ t: "mark", c, n });
    } else {
      S.nope = `${c}:${n}:${Date.now()}`;
      fx.nope();
      A.note(T("Die {0} wurde noch nicht gezogen.", n));
    }
    render();
  },
  claim() { send({ t: "claim" }); },
  pull() { if (!S.canPull) return; A.set({ canPull: false }); send({ t: "draw" }); },

  open({ bots = 0, table = false } = {}) {
    if (!S.me.name.trim() && !table) A.profile({ name: T("Gastgeber") });
    const g = G.newGame(rand(5), table ? { caller: "host" } : bots ? { together: false } : load("settings", {}));
    g.table = table;
    g.solo = bots > 0 || table;
    G.addPlayer(g, { id: myId, name: S.me.name || "Tombolaro", avatar: S.me.avatar, watch: table });
    for (const [name, avatar] of G.BOTS.slice(0, bots)) G.addPlayer(g, { id: "bot-" + name, name, avatar, bot: true });
    run(g);
  },
  resume() { const { g } = S.resume; myId = sessionStorage.id = g.players[0].id; run(g, true); },
  join(code = S.code) {
    if (code.length !== 5) return A.note(T("Der Raumcode hat 5 Buchstaben."));
    if (!S.me.name.trim()) return A.note(T("Sag uns kurz deinen Namen."));
    history.replaceState(null, "", "#" + code);
    sessionStorage.join = code;
    A.set({ code, net: "connecting", missing: "" });
    send = joinRoom(code, () => ({ t: "join", id: myId, ...S.me }), {
      onMessage: receive,
      onStatus: (net) => A.set({ net }),
      onMissing: () => { delete sessionStorage.join; A.set({ net: "", missing: code }); },
    });
  },
  leave() {
    delete sessionStorage.join;
    if (S.v?.host) localStorage.removeItem("host");
    history.replaceState(null, "", location.pathname);
    location.reload();
  },
  settings(settings) {
    if (!S.v.table) save("settings", { ...S.v.settings, ...settings, stakes: ["", "", "", "", "", ""] });
    send({ t: "set", settings });
  },
  async share() {
    const url = location.origin + location.pathname + "#" + S.v.code;
    try {
      if (navigator.share) return await navigator.share({ title: "Tombola Napoletana", text: T("Komm an den Tisch! Raum {0}", S.v.code), url });
      await navigator.clipboard.writeText(url);
      A.note(T("Link kopiert."));
    } catch (e) { if (e.name !== "AbortError") prompt(T("Link zum Mitspielen:"), url); }
  },
};

// ---------- Gastgeber ----------
function run(g, again) {
  const conns = new Map(); // geheime Spieler-ID -> Verbindung
  const host = createHost(g, (p, msg) => {
    if (p.id === myId) receive(JSON.parse(JSON.stringify(msg)));
    else conns.get(p.id)?.send(msg);
  });
  send = (m) => host.act(g.players[0], JSON.parse(JSON.stringify(m)));
  sound.main = true;
  if (!g.solo) {
    history.replaceState(null, "", "#" + g.code);
    openRoom(g.code, {
      onStatus: (net) => A.set({ net: net === "ok" ? "" : net }),
      onMessage(conn, m) {
        if (m.t !== "join") return conn.player && host.act(conn.player, m);
        if (m.id === myId) return;
        const r = host.join(m);
        if (!r) return conn.close();
        const old = conns.get(r.p.id);
        conn.player = r.p;
        conns.set(r.p.id, conn);
        if (old && old !== conn) { old.player = null; old.close(); }
        r.welcome();
      },
      onLeave(conn) { if (conn.player && conns.get(conn.player.id) === conn) host.leave(conn.player); },
    });
  }
  if (again) {
    for (const p of g.players) p.online = p.bot || p.id === myId;
    host.resume();
  } else host.emit();
}

// ---------- Neuer Stand vom Gastgeber ----------
function receive(m) {
  if (m.t === "kicked") { A.note(T("Der Gastgeber hat dich vom Tisch genommen.")); return setTimeout(A.leave, 1500); }
  if (m.t !== "state") return;
  const old = S.v, v = m.v;
  if (!old || old.round !== v.round) S.marks = v.marks.map((x) => [...x]);
  S.v = v;
  S.net = S.net === "ok" ? "" : S.net;
  sound.together = v.settings.together;
  if (!old) { preload(); S.reveal = v.drawn.length ? { n: v.drawn.at(-1), term: true } : null; }
  if (old?.phase !== v.phase) { snow(v.phase === "play" ? 0.3 : 0.7); if (v.phase !== "play") S.reveal = null; }
  if (!v.drawn.length) S.reveal = null;
  for (const ev of m.ev) (on[ev.e] ?? (() => {}))(ev, v);
  armPull(v, old);
  render();
}

// Der Korb erscheint erst, wenn alle Zeit zum Abdecken hatten.
let armed = "";
function armPull(v, old) {
  const mine = v.phase === "play" && !v.open && !v.paused && v.drawn.length < 90 &&
    (v.turn === v.me || (v.host && v.settings.caller === "host"));
  const key = `${v.round}:${v.drawn.length}:${v.level}:${mine}`;
  if (key === armed) return;
  armed = key;
  clearTimeout(pullTimer);
  S.canPull = false;
  if (!mine) return;
  pullTimer = setTimeout(() => {
    A.set({ canPull: true });
    if (v.settings.caller === "turns" && v.players.filter((p) => p.playing).length > 1) { fx.bell(); }
  }, v.drawn.length && old ? GAP[v.settings.caller] : 900 * SPEED);
}

const nameOf = (v, k) => v.players.find((p) => p.k === k)?.name ?? "";
function bubble(k, x) {
  const id = Math.random();
  S.bubbles = { ...S.bubbles, [k]: { ...x, id } };
  setTimeout(() => { if (S.bubbles[k]?.id === id) { const b = { ...S.bubbles }; delete b[k]; A.set({ bubbles: b }); } }, 2600);
}
const live = (t) => (document.getElementById("live").textContent = t);

const on = {
  start(_, v) {
    S.sheet = null; S.stamp = null;
    if (v.players.length > 1 || v.table) say("start");
    fx.bell();
  },
  loan(ev, v) { A.note(ev.k === v.me ? T("Pleite? Nonna steckt dir 50 Taler zu.") : T("Nonna steckt {0} 50 Taler zu.", nameOf(v, ev.k)), "old-woman"); },
  join(ev, v) { if (ev.k !== v.me) { A.note(T("{0} setzt sich an den Tisch.", nameOf(v, ev.k)), v.players.find((p) => p.k === ev.k)?.avatar); fx.pop(); } },
  draw({ n }) {
    clearTimeout(revealTimer);
    hush();
    fx.rattle();
    S.reveal = { n, wait: n, term: false };
    wait(520, () => {
      if (S.reveal?.n !== n) return;
      fx.pop();
      A.set({ reveal: { n, term: false } });
      const spoken = voiceOn();
      say(n);
      revealTimer = wait(spoken ? termDelay(n) : 900, () => {
        if (S.reveal?.n === n) A.set({ reveal: { n, term: true } });
      });
    });
  },
  claim(ev, v) {
    const who = ev.k === null ? "" : ev.k === v.me ? T("Du!") : nameOf(v, ev.k), mine = ev.k === v.me;
    if (ev.first) {
      const id = Math.random(), big = ev.name === "Tombola";
      S.stamp = { id, name: ev.name, who, avatar: v.players.find((p) => p.k === ev.k)?.avatar, big, stake: ev.stake ?? v.settings.stakes[v.level] };
      setTimeout(() => S.stamp?.id === id && A.set({ stamp: null }), big ? 4600 : 2600);
      hush();
      say(ev.name.toLowerCase(), { cut: true });
      wait(650, () => fx.win(ev.name));
      confetti(big ? 150 : mine ? 100 : 40, 0.5, 0.35, mine ? 14 : 0);
      if (big) erupt();
    } else { bubble(ev.k, { text: T("Auch {0}!", ev.name) }); fx.bell(); if (mine) confetti(60, 0.5, 0.6, 8); }
    if (mine && v.settings.mark === "self") { // Übersehenes auf der Gewinnerkarte nachlegen
      S.marks = S.marks.map((m, i) => (i === ev.card ? [...new Set([...m, ...v.cards[i].cells.filter((n) => n && v.drawn.includes(n))])] : m));
      S.marks[ev.card].forEach((n) => send({ t: "mark", c: ev.card, n }));
    }
    live(`${ev.name}: ${who}`);
  },
  wrong(ev, v) {
    fx.raspberry();
    bubble(ev.k, { icon: "loudspeaker" });
    const mine = ev.k === v.me;
    A.note(mine ? T("Prrrt! Falscher Alarm, {0} Taler in den Topf.", ev.fee) : T("Prrrt! {0} hat umsonst gerufen.", nameOf(v, ev.k)), "clown-face");
    if (mine) S.shake = Math.random();
    wait(1050, () => say("fail", { cut: false }));
  },
  settle(ev, v) { if (v.prizes[v.prizes.findIndex((p) => p.name === ev.name)].winners.includes(v.me)) { fx.coin(); A.note(T("+{0} Taler für dich!", ev.each), "coin"); } },
  over(_, v) { hush(); confetti(120, 0.5, 0.3, 20); if (v.players.find((p) => p.k === v.me)?.delta > 0) fx.coin(); },
  say(ev) { bubble(ev.k, { text: G.PHRASES[ev.i] }); if (sound.fx && voiceOn()) say("f" + ev.i, { cut: false, rate: 0.92 + (ev.k % 4) * 0.09 }); },
  react(ev) { bubble(ev.k, { icon: G.REACTIONS[ev.i] }); fx.whoosh(); },
};

// Bildschirm wach halten, solange ein Tisch offen ist.
const wake = () => S.v && document.visibilityState === "visible" && navigator.wakeLock?.request("screen").catch(() => {});
document.addEventListener("visibilitychange", wake);
document.addEventListener("click", wake);
matchMedia("(min-width: 900px)").addEventListener("change", (e) => A.set({ wide: e.matches }));
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");

const last = load("host", null);
if (last && Date.now() - last.at < 3 * 3600e3) S.resume = last;
fetch("assets/icons.svg").then((r) => r.text()).then((t) => (document.getElementById("icons").innerHTML = t));
render = mount(document.getElementById("app"));
render();
// Seite versehentlich neu geladen? Dann geht es dort weiter, wo man war.
if (S.resume && S.resume.g.players[0].id === myId && (S.resume.g.solo || S.resume.g.code === S.code)) A.resume();
else if (sessionStorage.join && sessionStorage.join === S.code) A.join();
