import { SMORFIA } from "./smorfia.js";
import { PRIZES, COLORS, MOTIFS, column, row, randomCard, randomCells, validCells, validCard, startRound, draw } from "./game.js";

const $ = (id) => document.getElementById(id);
const PREFIX = "tombola-napoletana-";
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
const rand = (n, set) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join("");
const myId = (sessionStorage.id ||= rand(20, LETTERS));

let view = null;      // Spielstand aus Sicht dieses Geräts
let host = null;      // vollständiger Spielstand, nur beim Gastgeber
let editing = true;   // Karte noch in Arbeit?
let draft = randomCard();
let offers = [];
let sound = false;
let timer = null;
let pace = 8;
let send = () => {};
const conns = new Map(); // Spieler-ID -> Verbindung, nur beim Gastgeber

const status = (t) => ($("status").textContent = t);

// ---------- Vorlesen ----------
const voice = () => speechSynthesis.getVoices().filter((v) => /^it/i.test(v.lang))
  .sort((a, b) => /natural|premium|enhanced|google/i.test(b.name) - /natural|premium|enhanced|google/i.test(a.name))[0];

// Apostrophe am Wortanfang bringen Sprachausgaben ins Stolpern: 'O -> O, d''e -> d'e
const speakable = (t) => t.replace(/''/g, "'").replace(/(^|\s)'/g, "$1");

function say(text) {
  if (!sound || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(speakable(text));
  u.lang = "it-IT";
  u.rate = 0.85;
  const v = voice();
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
const call = (n) => `Numero ${n}. ${SMORFIA[n - 1][0]}.`;
window.speechSynthesis?.addEventListener?.("voiceschanged", () => view && render());

function toggleSound() {
  sound = !sound;
  if (sound) say(view?.drawn.length ? call(view.drawn.at(-1)) : "Tombola!");
  else window.speechSynthesis?.cancel();
  render();
}

// ---------- Gastgeber ----------
// Kopien, weil update() den alten mit dem neuen Stand vergleicht.
const viewFor = (p) => ({
  code: host.code, phase: host.phase, drawn: [...host.drawn], wins: [...host.wins], level: host.level,
  card: p.card, playing: p.playing, me: host.players.indexOf(p),
  players: host.players.map(({ name, points, online, card }) => ({ name, points, online, ready: !!card })),
});

function broadcast() {
  sessionStorage.host = JSON.stringify(host); // damit ein versehentliches Neuladen die Runde nicht beendet
  for (const p of host.players) {
    if (p.id === myId) continue;
    const c = conns.get(p.id);
    if (c?.open) c.send(viewFor(p));
  }
  update(viewFor(host.players.find((p) => p.id === myId)));
}

// Nachrichten kommen von fremden Geräten: alles prüfen, bevor es in den Spielstand geht.
function receive(conn, m) {
  if (!m || typeof m !== "object") return;
  if (m.t === "join" && typeof m.id === "string" && typeof m.name === "string" && m.id !== myId) {
    const name = m.name.trim().slice(0, 20) || "Gast";
    const p = host.players.find((p) => p.id === m.id) ||
      host.players.find((p) => !p.online && p.id !== myId && p.name === name) || // Tab geschlossen und neu geöffnet
      (host.players.length < 30 && addPlayer(m.id, name));
    if (!p) return conn.close();
    const old = conns.get(p.id);
    conns.delete(p.id);
    p.id = conn.playerId = m.id;
    p.online = true;
    conns.set(p.id, conn);
    if (old && old !== conn) old.close();
    broadcast();
  } else if (m.t === "card" && conn.playerId) setCard(conn.playerId, m.card);
}

function addPlayer(id, name) {
  const p = { id, name, points: 0, card: null, playing: false, online: true };
  host.players.push(p);
  return p;
}

function setCard(id, card) {
  const p = host.players.find((p) => p.id === id);
  if (!p || host.phase === "play" || !validCard(card)) return;
  p.card = { cells: card.cells, color: card.color, motif: card.motif };
  broadcast();
}

function openRoom(retry = 0) {
  status("Raum wird geöffnet …");
  const peer = new Peer(PREFIX + host.code, window.PEER_OPTIONS);
  peer.on("open", () => status(""));
  peer.on("connection", (conn) => {
    conn.on("data", (m) => receive(conn, m));
    conn.on("close", () => {
      const p = host.players.find((p) => p.id === conn.playerId);
      if (!p || conns.get(p.id) !== conn) return;
      p.online = false;
      broadcast();
    });
  });
  keepOnline(peer);
  peer.on("error", (e) => {
    if (e.type === "unavailable-id" && retry < 20) { // nach Neuladen ist die alte Kennung kurz belegt
      peer.destroy();
      setTimeout(openRoom, 3000, retry + 1);
    } else status("Verbindungsproblem, neue Mitspieler können gerade nicht beitreten.");
  });
}

function keepOnline(peer) {
  peer.on("disconnected", () => setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 3000));
}

function hostGame(name) {
  host = { code: rand(5, LETTERS), phase: "lobby", drawn: [], wins: [], level: 0, players: [] };
  addPlayer(myId, name);
  resumeHost();
}

function resumeHost() {
  sound = true;
  history.replaceState(null, "", "#" + host.code);
  send = (m) => setCard(myId, m.card);
  openRoom();
  broadcast();
}

function next() {
  draw(host);
  if (host.phase !== "play") auto(false);
  broadcast();
}

function auto(on) {
  clearInterval(timer);
  timer = on ? setInterval(next, pace * 1000) : null;
}

// ---------- Mitspieler ----------
function joinGame(name, code) {
  sessionStorage.join = JSON.stringify({ name, code });
  history.replaceState(null, "", "#" + code);
  let peer, giveUp;
  const again = (text) => {
    clearTimeout(giveUp);
    peer.destroy();
    status(text);
    setTimeout(connect, 3000);
  };
  function connect() {
    status("Verbinde …");
    const mine = (peer = new Peer(window.PEER_OPTIONS));
    const retry = (text) => mine === peer && !mine.destroyed && again(text);
    giveUp = setTimeout(retry, 15000, "Keine Verbindung. Sind alle im selben WLAN? Neuer Versuch …");
    mine.on("open", () => {
      if (mine.opened) return;
      mine.opened = true;
      const conn = mine.connect(PREFIX + code, { reliable: true });
      conn.on("open", () => {
        clearTimeout(giveUp);
        status("");
        send = (m) => conn.send(m);
        conn.send({ t: "join", id: myId, name });
      });
      conn.on("data", update);
      conn.on("close", () => retry("Verbindung zum Gastgeber verloren. Neuer Versuch …"));
    });
    keepOnline(mine);
    mine.on("error", (e) => {
      if (e.type === "peer-unavailable" && !view) {
        clearTimeout(giveUp);
        mine.destroy();
        delete sessionStorage.join;
        start();
        status(`Raum ${code} nicht gefunden.`);
      } else retry("Verbindungsproblem. Neuer Versuch …");
    });
  }
  $("app").replaceChildren(h("section", { className: "start" }, h("p", {}, `Raum ${code} wird gesucht …`)));
  connect();
}

// ---------- Spielstand übernehmen ----------
function update(v) {
  const old = view;
  view = v;
  if (v.phase === "lobby" && old?.phase !== "lobby") {
    editing = !v.card;
    if (v.card) draft = structuredClone(v.card);
    shuffleOffers();
  }
  if (old && v.drawn.length > old.drawn.length) {
    window.speechSynthesis?.cancel();
    const n = v.drawn.at(-1), win = v.wins.length > old.wins.length && v.wins.at(-1);
    say(call(n));
    if (win) say(`${win.prize}! ${win.names.join(" e ")}.`);
    $("live").textContent = `${n}, ${SMORFIA[n - 1].slice(0, 2).join(", ")}. ${win ? `${win.prize}: ${win.names.join(", ")}` : ""}`;
    render(true);
  } else render();
}

const shuffleOffers = () => (offers = Array.from({ length: 6 }, randomCells));

// ---------- Darstellung ----------
function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  for (const [k, v] of Object.entries(props)) if (k.includes("-")) el.setAttribute(k, v);
  el.append(...kids.flat().filter((k) => k || k === 0));
  return el;
}
const btn = (id, text, onclick, props = {}) => h("button", { id, type: "button", onclick, ...props }, text);

function cardEl(card, { hits = [], onCell, title = "" } = {}) {
  const el = h("div", { className: "card" },
    title && h("div", { className: "top" }, h("span", {}, title), h("span", {}, MOTIFS[card.motif])),
    h("div", { className: "grid" }, card.cells.map((n, i) => {
      const hit = hits.includes(n);
      return h(onCell ? "button" : "span", {
        className: `cell ${n ? "" : "empty"} ${hit ? "hit" : ""}`,
        ...(onCell && { id: "cell" + i, type: "button", onclick: () => onCell(i), "aria-label": `Reihe ${Math.floor(i / 9) + 1}, Spalte ${(i % 9) + 1}: ${n || "leer"}` }),
      }, n || (onCell ? "+" : title ? MOTIFS[card.motif] : ""), hit && h("span", { className: "sr" }, " getroffen"));
    })));
  el.style.setProperty("--c", COLORS[card.color]);
  return el;
}

function pick(i) {
  const c = i % 9, dlg = $("picker");
  const set = (n) => { draft.cells[i] = n; dlg.close(); render(); };
  dlg.replaceChildren(
    h("h2", {}, `Reihe ${Math.floor(i / 9) + 1}, Spalte ${c + 1}`),
    h("div", { className: "nums" }, column(c).map((n) =>
      btn("", String(n), () => set(n), { disabled: draft.cells.includes(n) }))),
    h("div", { className: "bar" }, btn("", "Feld leeren", () => set(0)), btn("", "Abbrechen", () => dlg.close())));
  dlg.showModal();
}

function editor() {
  const counts = [0, 1, 2].map((r) => row(draft.cells, r).filter(Boolean).length);
  const ok = validCells(draft.cells);
  const swatch = (key, i, props, text) => btn(key + i, text, () => { draft[key] = i; render(); }, { className: "swatch", "aria-pressed": String(draft[key] === i), ...props });
  const colors = COLORS.map((c, i) => {
    const b = swatch("color", i, { "aria-label": `Farbe ${i + 1}` }, "");
    b.style.background = c;
    return b;
  });
  return h("section", {},
    h("h2", {}, "Deine Karte gestalten"),
    h("p", { className: "muted" }, "Tippe auf ein Feld, um die Zahl zu ändern. Jede Reihe braucht genau 5 Zahlen."),
    cardEl(draft, { onCell: pick, title: view.players[view.me].name }),
    h("div", { className: "bar" }, colors),
    h("div", { className: "bar" }, MOTIFS.map((m, i) => swatch("motif", i, { "aria-label": `Motiv ${m}` }, m))),
    !ok && h("p", { className: "warn" }, `Zahlen je Reihe: ${counts.join(" / ")}, nötig sind 5 / 5 / 5.`),
    h("div", { className: "bar" },
      btn("take", "Diese Karte nehmen", () => { editing = false; send({ t: "card", card: draft }); render(); }, { className: "main", disabled: !ok }),
      btn("clear", "Alle Zahlen leeren", () => { draft.cells = Array(27).fill(0); render(); })),
    h("h2", {}, "Oder eine fertige aussuchen"),
    h("div", { className: "picks" }, offers.map((cells, i) =>
      btn("offer" + i, cardEl({ ...draft, cells }), () => { draft.cells = [...cells]; render(); }, { "aria-label": `Karte ${i + 1} übernehmen: ${cells.filter(Boolean).join(", ")}` }))),
    h("div", { className: "bar" }, btn("more", "Andere sechs zeigen", () => { shuffleOffers(); render(); })));
}

function players() {
  return h("section", {}, h("h2", {}, "Punkte"),
    h("ul", {}, view.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.points - a.points).map((p) =>
      h("li", { className: p.online ? "" : "off" },
        h("span", {}, p.name, p.i === view.me && " (du)", !p.online && " (offline)", view.phase === "lobby" && (p.ready ? " ✓ bereit" : " … wählt Karte")),
        h("strong", {}, String(p.points))))));
}

function soundBar() {
  return h("div", {},
    btn("sound", sound ? "🔊 Ansage an" : "🔇 Ansage aus", toggleSound, { "aria-pressed": String(sound) }),
    sound && !(window.speechSynthesis && voice()) &&
      h("p", { className: "warn" }, "Auf diesem Gerät fehlt eine italienische Stimme. Installiere sie in den Spracheinstellungen oder schalte die Ansage auf einem anderen Gerät ein."));
}

async function share() {
  const url = location.href;
  try {
    if (navigator.share) return await navigator.share({ title: "Tombola Napoletana", text: `Spiel mit! Raum ${view.code}`, url });
    await navigator.clipboard.writeText(url);
    status("Link kopiert.");
  } catch (e) {
    if (e.name !== "AbortError") prompt("Link zum Mitspielen:", url);
  }
}

function lobby() {
  const missing = view.players.filter((p) => !p.ready).map((p) => p.name);
  return [
    h("section", { className: "wide" },
      h("div", { className: "bar" }, h("span", {}, "Raum"), h("span", { className: "code" }, view.code), btn("share", "Link teilen", share), soundBar()),
      host ? [
        btn("start", "Runde starten", () => { startRound(host); broadcast(); }, { className: "main" }),
        missing.length > 0 && h("p", { className: "muted" }, `Noch ohne Karte: ${missing.join(", ")}. Wer keine wählt, bekommt eine zufällige.`),
      ] : h("p", {}, "Der Gastgeber startet die Runde.")),
    editing ? editor() : h("section", {}, h("h2", {}, "Deine Karte"), cardEl(draft, { title: view.players[view.me].name }),
      h("div", { className: "bar" }, btn("edit", "Karte ändern", () => { editing = true; render(); }))),
    players(),
  ];
}

function table(fresh) {
  const n = view.drawn.at(-1), s = n && SMORFIA[n - 1], win = view.wins.at(-1), over = view.phase === "over";
  const speed = h("select", { id: "pace", "aria-label": "Tempo", onchange: (e) => { pace = +e.target.value; if (timer) auto(true); } },
    [5, 8, 12].map((x) => h("option", { value: x, selected: x === pace }, `alle ${x} Sekunden`)));
  return [
    h("section", {},
      h("div", { className: "call" }, n
        ? [h("div", { className: "num" + (fresh ? " new" : "") }, String(n)),
          h("div", {}, h("div", { className: "term", lang: "nap" }, s[0]), h("div", { className: "muted" }, s[1])),
          h("div", { className: "pic", "aria-hidden": "true" }, s[2])]
        : h("p", {}, "Gleich kommt die erste Zahl.")),
      win && (over || win.at === view.drawn.length) && h("p", { className: "win" }, `${win.prize}! ${win.names.join(", ")} (+${win.points})`),
      h("div", { className: "bar" },
        host && !over && [btn("draw", "Zahl ziehen", next, { className: "main", disabled: !!timer }),
          btn("auto", timer ? "Pause" : "Automatisch ziehen", () => { auto(!timer); render(); }), speed],
        host && over && btn("again", "Neue Runde", () => { host.phase = "lobby"; broadcast(); }, { className: "main" }),
        !host && over && h("p", {}, "Runde vorbei. Der Gastgeber startet die nächste."),
        soundBar()),
      view.playing
        ? cardEl(view.card, { hits: view.drawn, title: view.players[view.me].name })
        : h("p", { className: "warn" }, "Diese Runde läuft schon. In der nächsten bist du dabei.")),
    h("div", { style: "display:grid;gap:1rem" },
      h("section", {}, h("h2", {}, "Preise"), h("ul", {}, PRIZES.map(([name, pts], i) =>
        h("li", {}, h("span", {}, `${name} (${i < 4 ? `${pts} in einer Reihe` : "ganze Karte"})`),
          h("strong", {}, view.wins[i] ? view.wins[i].names.join(", ") : `${pts} Punkte`))))),
      players()),
    h("section", { className: "wide" }, h("h2", {}, `Il cartellone: ${view.drawn.length} von 90 gezogen`),
      h("div", { className: "board" }, SMORFIA.map(([term], i) =>
        h("span", { className: view.drawn.includes(i + 1) ? "hit" : "", title: term }, String(i + 1))))),
  ];
}

function render(fresh = false) {
  const focus = document.activeElement?.id;
  $("app").className = "cols";
  $("app").replaceChildren(...(view.phase === "lobby" ? lobby() : table(fresh)));
  if (focus) $(focus)?.focus({ preventScroll: true });
}

function start() {
  const invited = location.hash.slice(1).toUpperCase();
  const name = h("input", { id: "name", required: true, maxLength: 20, autocomplete: "given-name" });
  const code = h("input", { id: "code", value: invited, maxLength: 5, autocapitalize: "characters", autocomplete: "off", spellcheck: false });
  $("app").className = "";
  $("app").replaceChildren(h("section", { className: "start" },
    h("form", {
      onsubmit: (e) => {
        e.preventDefault();
        const c = code.value.trim().toUpperCase();
        if (e.submitter?.id === "new") hostGame(name.value.trim() || "Gast");
        else if (c.length === 5) joinGame(name.value.trim() || "Gast", c);
        else { status("Der Raumcode hat 5 Buchstaben."); code.focus(); }
      },
    },
      h("label", {}, "Dein Name", name),
      h("label", {}, "Raumcode (zum Mitspielen)", code),
      h("div", { className: "bar" },
        h("button", { id: "join", className: invited ? "main" : "" }, "Mitspielen"),
        h("button", { id: "new", className: invited ? "" : "main" }, "Neuen Raum öffnen"))),
    h("p", { className: "muted" }, "Einer öffnet den Raum und zieht die Zahlen, die anderen treten mit dem Code bei. Seine Seite muss offen bleiben. Gespeichert wird nichts.")));
}

// Bildschirm wach halten, solange gespielt wird.
const wake = () => view && document.visibilityState === "visible" && navigator.wakeLock?.request("screen").catch(() => {});
document.addEventListener("visibilitychange", wake);
document.addEventListener("click", wake);

const hash = location.hash.slice(1).toUpperCase();
const savedHost = JSON.parse(sessionStorage.host || "null"), savedJoin = JSON.parse(sessionStorage.join || "null");
if (savedHost?.code === hash && hash) {
  host = savedHost;
  for (const p of host.players) p.online = p.id === myId;
  resumeHost();
} else if (savedJoin?.code === hash && hash) joinGame(savedJoin.name, hash);
else start();
