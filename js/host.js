// Der Gastgeber führt das Spiel: nimmt Aktionen entgegen, prüft sie und verteilt den neuen Stand.
import * as G from "./game.js";

const SPEED = window.TOMBOLA_SPEED || 1; // nur für Tests
const after = (ms, f) => setTimeout(f, ms * SPEED);
const between = (a, b) => a + Math.random() * (b - a);
export const GAP = { turns: 4000 * SPEED, host: 3800 * SPEED };
export const WINDOW = 5000 * SPEED;

export function createHost(g, deliver) {
  const timers = new Set();
  const busy = new Map(); // Spieler -> frühester nächster Ruf, bremst Dauerklicker
  let lastDraw = 0;

  const emit = (...ev) => {
    localStorage.host = JSON.stringify({ g, at: Date.now() });
    for (const p of g.players) if (!p.bot && p.online) deliver(p, { t: "state", v: G.viewFor(g, p), ev });
  };
  const later = (ms, f) => { const t = after(ms, () => { timers.delete(t); f(); }); timers.add(t); };
  const by = (k) => g.players.find((p) => p.k === k);
  const bots = () => g.players.filter((p) => p.bot && p.playing);

  function plan(extra = 0) {
    timers.forEach(clearTimeout);
    timers.clear();
    if (g.phase !== "play") return;
    if (g.open) return later(WINDOW / SPEED, close);
    if (g.settings.mark === "auto") {
      later(2300, () => g.players.filter((p) => G.winningCard(g, p) >= 0).forEach(shout));
    } else {
      for (const b of bots()) if (G.winningCard(g, b) >= 0) later(between(2600, 7000), () => G.winningCard(g, b) >= 0 && shout(b));
    }
    if (g.paused || !g.bag.length) return;
    const t = by(g.turn);
    if (g.settings.caller === "auto") later(g.settings.pace * 1000 + extra, pull);
    else if (t?.bot) later(between(4600, 6200) + extra, pull);
    else if (g.settings.caller === "turns") later(25000 + extra, pull); // niemand soll auf einen Abwesenden warten
  }

  function pull() {
    const who = g.turn, n = G.draw(g);
    if (!n) return;
    lastDraw = Date.now();
    emit({ e: "draw", n, k: who });
    plan();
    const b = bots()[Math.floor(Math.random() * bots().length)];
    if (b && Math.random() < 0.16) later(between(2800, 4200), () => talk(b, G.missing(g, b) === 1 ? 1 : [0, 2, 4][Math.floor(Math.random() * 3)]));
  }

  function shout(p) {
    const prize = g.prizes[g.level], r = G.claim(g, p);
    if (!r) return;
    if (!r.ok) {
      emit({ e: "wrong", k: p.k, fee: r.fee });
      const b = bots()[0];
      if (b) after(1500, () => g.phase === "play" && (Math.random() < 0.5 ? talk(b, 3) : react(b, 1)));
      return;
    }
    emit({ e: "claim", k: p.k, name: prize.name, first: r.first, card: r.card });
    if (!r.first) return;
    plan();
    if (g.settings.mark === "self") for (const b of bots()) if (b !== p && G.winningCard(g, b) >= 0) later(between(900, 3500), () => shout(b));
  }

  function close() {
    const prize = g.prizes[g.level];
    G.settle(g);
    emit({ e: "settle", name: prize.name, each: prize.each }, ...(g.phase === "over" ? [{ e: "over" }] : []));
    plan(1200);
  }
  const talk = (p, i) => emit({ e: "say", k: p.k, i });
  const react = (p, i) => emit({ e: "react", k: p.k, i });

  function start() {
    if (g.phase === "play" || !g.players.some((p) => (p.watch ? g.table : p.online))) return;
    const loans = G.startRound(g);
    lastDraw = 0;
    emit({ e: "start" }, ...loans.map((k) => ({ e: "loan", k })));
    plan(2500);
  }

  // Aktionen aller Spieler. Alles hier kommt von fremden Geräten und wird geprüft.
  function act(p, m) {
    const boss = p === g.players[0], now = Date.now();
    if (m.t === "cards" && g.phase !== "play" && Array.isArray(m.cards)) {
      const cards = m.cards.slice(0, G.MAX_CARDS).map(G.cleanCard);
      if (!cards.length || cards.includes(null)) return;
      p.cards = cards;
      emit();
    } else if (m.t === "mark" && g.phase === "play" && p.playing) {
      const k = p.cards[m.c];
      if (k && m.n && k.cells.includes(m.n) && g.drawn.includes(m.n) && !p.marks[m.c].includes(m.n)) p.marks[m.c].push(m.n);
    } else if (m.t === "claim" && g.settings.mark === "self") {
      if ((busy.get(p.k) ?? 0) > now) return;
      busy.set(p.k, now + 2000 * SPEED);
      shout(p);
    } else if (m.t === "draw") {
      const mine = p.k === g.turn || (boss && g.settings.caller !== "turns");
      if (mine && now - lastDraw >= (GAP[g.settings.caller] ?? GAP.host) * 0.8) pull();
    } else if ((m.t === "say" && m.i in G.PHRASES) || (m.t === "react" && m.i in G.REACTIONS)) {
      if ((busy.get("s" + p.k) ?? 0) > now) return;
      busy.set("s" + p.k, now + 900 * SPEED);
      emit({ e: m.t, k: p.k, i: Number(m.i) });
    } else if (m.t === "watch" && g.phase !== "play") {
      p.watch = !!m.on;
      emit();
    } else if (boss) manage(m);
  }

  function manage(m) {
    if (m.t === "start") start();
    else if (m.t === "lobby" && g.phase === "over") {
      g.phase = "lobby";
      g.players = g.players.filter((p) => p.online);
      emit();
    } else if (m.t === "set") { Object.assign(g.settings, m.settings); emit(); plan(); }
    else if (m.t === "pause") { g.paused = m.on; emit(); plan(); }
    else if (m.t === "bot" && g.phase !== "play") {
      const b = G.BOTS.find(([name]) => !g.players.some((p) => p.bot && p.name === name));
      if (b) G.addPlayer(g, { id: "bot-" + b[0], name: b[0], avatar: b[1], bot: true });
      emit();
    } else if (m.t === "kick" && g.phase !== "play") {
      const p = by(m.k);
      if (!p || p === g.players[0]) return;
      if (!p.bot) deliver(p, { t: "kicked" });
      g.players = g.players.filter((x) => x !== p);
      emit();
    } else if (m.t === "award" && g.table && g.phase === "play") { // echte Karten: der Tisch entscheidet, wer gewonnen hat
      const prize = g.prizes[g.level++];
      prize.winners = [g.players[0].k];
      if (g.level === g.prizes.length) G.finish(g);
      emit({ e: "claim", k: null, name: prize.name, first: true, stake: g.settings.stakes[g.level - 1] }, ...(g.phase === "over" ? [{ e: "over" }] : []));
      plan(4000);
    }
  }

  function join({ id, name, avatar }) {
    if (typeof id !== "string" || id.length < 8 || typeof name !== "string") return null;
    name = name.trim().slice(0, 16) || "Ospite";
    avatar = G.AVATARS.includes(avatar) ? avatar : G.AVATARS[0];
    let p = g.players.find((p) => p.id === id) ?? g.players.find((p) => !p.online && p.name === name); // Tab zu, neu geöffnet
    const fresh = !p;
    if (fresh) {
      if (g.players.length >= G.MAX_PLAYERS) return null;
      const base = name.slice(0, 13);
      for (let i = 2; g.players.some((p) => p.name === name); i++) name = `${base} ${i}`;
      const free = G.AVATARS.filter((a) => !g.players.some((p) => p.avatar === a));
      if (free.length && !free.includes(avatar)) avatar = G.shuffle(free)[0];
      p = G.addPlayer(g, { id, name, avatar });
    }
    Object.assign(p, { id, online: true });
    return { p, welcome: () => emit(...(fresh ? [{ e: "join", k: p.k }] : [])) };
  }
  function leave(p) {
    p.online = false;
    if (g.turn === p.k && g.phase === "play") { G.nextTurn(g); plan(); }
    emit();
  }
  return { act, join, leave, emit, resume() { if (g.open) close(); else plan(2000); emit(); } };
}
