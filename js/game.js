// Spielregeln ohne Browser-Abhängigkeit, geprüft durch test.mjs.
// Kartenfelder: 27 Zahlen (3 Reihen à 9 Spalten), 0 = leer.
export const CARD_PRICE = 10, START_COINS = 100, LOAN = 50, FALSE_FEE = 5, MAX_CARDS = 4, MAX_PLAYERS = 24;
export const STOCKS = ["rosso", "abete", "notte", "limone", "vino", "ghiaccio"];
export const MOTIFS = ["lemon", "hot-pepper", "volcano", "performing-arts", "fish", "christmas-tree", "star", "pizza", "four-leaf-clover", "cat-face"];
export const AVATARS = ["performing-arts", "volcano", "pizza", "cat-face", "rooster", "octopus", "lemon", "hot-pepper", "owl", "pig-face", "fish", "spaghetti"];
export const REACTIONS = ["pinched-fingers", "rolling-on-the-floor-laughing", "face-screaming-in-fear", "tomato", "folded-hands", "clapping-hands"];
export const PHRASES = ["Mannaggia!", "Me ne manca uno!", "Maronna mia!", "Imbroglione!", "Jamme jà!", "Statte zitto!"];
export const BOTS = [["Nonna Carmela", "old-woman"], ["Zio Gennaro", "man-beard"], ["Cugina Titina", "woman-curly-hair"], ["Don Ciro", "man-cook"]];
export const DEFAULTS = { mark: "self", caller: "turns", pace: 9, tombolino: false, together: true, stakes: ["", "", "", "", "", ""] };

const NAMES = ["Ambo", "Terno", "Quaterna", "Cinquina", "Tombola", "Tombolino"];
const NEED = [2, 3, 4, 5, 15, 15];

export const column = (c) => {
  const from = c ? c * 10 : 1, to = c === 8 ? 90 : c * 10 + 9;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
};
export const colOf = (n) => Math.min(8, Math.floor(n / 10));
export const row = (cells, r) => cells.slice(r * 9, r * 9 + 9);

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Verteilt die Zahlen je Spalte (höchstens 3) so, dass jede Reihe genau 5 bekommt:
// vollste Spalten zuerst, immer in die Reihen mit dem meisten Platz.
function layout(cols) {
  const cells = Array(27).fill(0), room = [5, 5, 5];
  for (const c of shuffle([...cols.keys()]).sort((a, b) => cols[b].length - cols[a].length)) {
    const nums = [...cols[c]].sort((a, b) => a - b);
    const rows = shuffle([0, 1, 2]).sort((a, b) => room[b] - room[a]).slice(0, nums.length).sort();
    rows.forEach((r, i) => { cells[r * 9 + c] = nums[i]; room[r]--; });
  }
  return cells;
}

// Karte mit Wunschzahlen, der Rest ist Zufall. Höchstens 3 Wunschzahlen je Spalte, 15 insgesamt.
export function buildCells(wanted = []) {
  const cols = Array.from({ length: 9 }, (_, c) => wanted.filter((n) => colOf(n) === c));
  for (let left = 15 - wanted.length; left > 0; left--) {
    const open = cols.filter((c) => !c.length);
    const c = cols.indexOf(shuffle(open.length ? open : cols.filter((c) => c.length < 3))[0]);
    cols[c].push(shuffle(column(c).filter((n) => !cols[c].includes(n)))[0]);
  }
  return layout(cols);
}

// Eine echte Tombola-Serie: 6 Karten, auf denen jede Zahl von 1 bis 90 genau einmal steht.
export function series() {
  for (;;) {
    const cards = Array.from({ length: 6 }, () => Array.from({ length: 9 }, () => []));
    const free = (k) => 15 - k.reduce((s, c) => s + c.length, 0);
    const pool = Array.from({ length: 9 }, (_, c) => shuffle(column(c)));
    for (const k of cards) for (let c = 0; c < 9; c++) k[c].push(pool[c].pop());
    let ok = true;
    for (const c of shuffle([...pool.keys()])) {
      while (ok && pool[c].length) {
        const k = shuffle(cards.filter((k) => k[c].length < 3 && free(k))).sort((a, b) => free(b) - free(a))[0];
        if (k) k[c].push(pool[c].pop());
        else ok = false;
      }
    }
    if (ok) return cards.map(layout);
  }
}

export function validCells(cells) {
  if (!Array.isArray(cells) || cells.length !== 27) return false;
  const nums = cells.filter((n) => n !== 0);
  return nums.length === 15 && new Set(nums).size === 15 &&
    cells.every((n, i) => n === 0 || column(i % 9).includes(n)) &&
    [0, 1, 2].every((r) => row(cells, r).filter(Boolean).length === 5);
}
export const newCard = (cells = buildCells(), i = 0) => ({ cells, stock: STOCKS[i % STOCKS.length], motif: MOTIFS[i % MOTIFS.length], title: "" });
export function cleanCard(k) {
  if (!k || !validCells(k.cells) || !STOCKS.includes(k.stock) || !MOTIFS.includes(k.motif)) return null;
  return { cells: [...k.cells], stock: k.stock, motif: k.motif, title: String(k.title ?? "").trim().slice(0, 18) };
}

// ---------- Runde ----------
export const newGame = (code, settings = {}) => ({
  code, phase: "lobby", round: 0, settings: { ...DEFAULTS, ...settings }, table: false, paused: false,
  drawn: [], bag: [], prizes: [], level: 0, open: false, wonCards: [], turn: null, seq: 0, players: [], awards: [],
});

export function addPlayer(g, { id, name, avatar, bot = false, watch = false }) {
  const p = { k: ++g.seq, id, name, avatar, bot, watch, online: true, playing: false, coins: START_COINS, cards: [newCard(undefined, g.seq), newCard(undefined, g.seq + 2)], marks: [], stats: {} };
  if (bot && g.seq % 2) p.cards.pop();
  g.players.push(p);
  return p;
}

export function startRound(g) {
  const loans = [];
  Object.assign(g, { phase: "play", round: g.round + 1, bag: shuffle(Array.from({ length: 90 }, (_, i) => i + 1)), drawn: [], level: 0, open: false, wonCards: [], awards: [], paused: false });
  let pot = 0;
  for (const p of g.players) {
    p.playing = !p.watch && p.online;
    p.stats = { wrong: 0, prizes: 0, before: p.coins };
    p.marks = p.cards.map(() => []);
    if (!p.playing) continue;
    if (p.coins < CARD_PRICE) { p.coins += LOAN; loans.push(p.k); } // Nonna lässt niemanden zuschauen
    while (p.cards.length * CARD_PRICE > p.coins) p.cards.pop();
    p.marks = p.cards.map(() => []);
    p.coins -= p.cards.length * CARD_PRICE;
    pot += p.cards.length * CARD_PRICE;
  }
  const share = g.settings.tombolino ? [10, 13, 17, 20, 28, 12] : [10, 15, 20, 25, 30];
  g.prizes = share.map((s, i) => ({ name: NAMES[i], need: NEED[i], amount: Math.floor((pot * s) / 100), winners: [] }));
  g.prizes[4].amount += pot - g.prizes.reduce((s, p) => s + p.amount, 0);
  g.turn = null;
  nextTurn(g);
  return loans;
}

const eligible = (g) => g.players.filter((p) => p.playing && p.online);
export function nextTurn(g) {
  if (g.settings.caller === "auto") g.turn = null;
  else if (g.settings.caller === "host") g.turn = g.players[0].k;
  else {
    const list = eligible(g);
    g.turn = (list.find((p) => p.k > (g.turn ?? 0)) ?? list[0])?.k ?? null;
  }
}

export function draw(g) {
  if (g.phase !== "play" || g.open || !g.bag.length) return 0;
  const n = g.bag.pop();
  g.drawn.push(n);
  nextTurn(g);
  return n;
}

const hits = (g, cells) => cells.filter((n) => n && g.drawn.includes(n)).length;
// Karte, mit der p den aktuellen Preis hat, sonst -1. Fürs Tombolino zählt keine Karte, die schon Tombola hatte.
export function winningCard(g, p) {
  const prize = g.prizes[g.level];
  if (g.phase !== "play" || !prize || !p.playing) return -1;
  return p.cards.findIndex((k, i) => (prize.need === 15
    ? hits(g, k.cells) === 15 && !(prize.name === "Tombolino" && g.wonCards.includes(`${p.k}:${i}`))
    : [0, 1, 2].some((r) => hits(g, row(k.cells, r)) >= prize.need)));
}
export function missing(g, p) {
  const prize = g.prizes[g.level];
  if (!prize || !p.playing) return 99;
  return Math.min(...p.cards.map((k) => (prize.need === 15 ? 15 - hits(g, k.cells) : Math.min(...[0, 1, 2].map((r) => prize.need - hits(g, row(k.cells, r)))))));
}

// "Ambo!" gerufen. Der erste richtige Ruf öffnet ein kurzes Zeitfenster, in dem andere mitgewinnen können.
export function claim(g, p) {
  if (g.phase !== "play" || !p.playing || !g.prizes[g.level]) return null;
  const prize = g.prizes[g.level];
  if (prize.winners.includes(p.k)) return null;
  const i = winningCard(g, p);
  if (i < 0) {
    const fee = Math.min(FALSE_FEE, p.coins);
    p.coins -= fee;
    p.stats.wrong++;
    g.prizes[4].amount += g.level <= 4 ? fee : 0;
    if (g.level > 4) prize.amount += fee;
    return { ok: false, fee };
  }
  prize.winners.push(p.k);
  p.stats.prizes++;
  if (prize.need === 15) g.wonCards.push(`${p.k}:${i}`);
  const first = !g.open;
  g.open = true;
  return { ok: true, first, card: i };
}

export function settle(g) {
  if (!g.open) return;
  const prize = g.prizes[g.level], each = Math.floor(prize.amount / prize.winners.length);
  let rest = prize.amount - each * prize.winners.length; // krumme Reste gehen an die Schnellsten
  for (const k of prize.winners) {
    const p = g.players.find((p) => p.k === k);
    p.coins += each + (rest-- > 0 ? 1 : 0);
  }
  prize.each = each;
  g.open = false;
  g.level++;
  // Ohne zweite volle Karte kann es kein Tombolino mehr geben.
  if (g.level === g.prizes.length || (g.level === 5 && !g.players.some((p) => p.playing && p.cards.some((_, i) => !g.wonCards.includes(`${p.k}:${i}`))))) finish(g);
}

export function finish(g) {
  g.phase = "over";
  const ps = g.players.filter((p) => p.playing);
  const best = (f, min) => {
    const top = Math.max(...ps.map(f));
    return top >= min ? ps.filter((p) => f(p) === top) : [];
  };
  // Nur Textbausteine und Zahl, denn jedes Gerät zeigt sie in seiner Sprache.
  const add = (title, icon, list, text, n) => list.length && list.length < 3 && g.awards.push({ title, icon, who: list.map((p) => p.k), text, n });
  const plus = (p) => p.coins - p.stats.before;
  add("Glückspilz", "four-leaf-clover", best(plus, 1), "{0} Taler Gewinn", Math.max(...ps.map(plus)));
  add("Preisjäger", "eagle", best((p) => p.stats.prizes, 2), "{0} Preise geholt", Math.max(...ps.map((p) => p.stats.prizes)));
  add("Falscher Alarm", "loudspeaker", best((p) => p.stats.wrong, 1), "{0}-mal umsonst gerufen", Math.max(...ps.map((p) => p.stats.wrong)));
  if (g.settings.mark === "self") {
    const slept = (p) => (p.bot ? 0 : p.cards.reduce((s, k, i) => s + k.cells.filter((n) => n && g.drawn.includes(n) && !p.marks[i].includes(n)).length, 0));
    const most = Math.max(...ps.map(slept));
    add("Schlafmütze", "sleeping-face", best(slept, 1), most === 1 ? "1 Zahl übersehen" : "{0} Zahlen übersehen", most);
  }
  const losers = ps.filter((p) => !g.wonCards.some((w) => w.startsWith(`${p.k}:`)));
  if (losers.length) {
    const miss = (p) => 15 - Math.max(...p.cards.map((k) => hits(g, k.cells))), low = Math.min(...losers.map(miss));
    if (low > 0) add("Pechvogel", "crying-face", losers.filter((p) => miss(p) === low), low === 1 ? "Nur 1 Zahl hat gefehlt" : "Nur {0} Zahlen haben gefehlt", low);
  }
}

// Was ein Gerät wissen darf: eigene Karten ja, fremde Karten und geheime Kennungen nein.
export const viewFor = (g, me) => ({
  code: g.code, phase: g.phase, round: g.round, table: g.table, solo: !!g.solo, paused: g.paused, settings: { ...g.settings, stakes: [...g.settings.stakes] },
  drawn: [...g.drawn], level: g.level, open: g.open, turn: g.turn, prizes: g.prizes.map((p) => ({ ...p, winners: [...p.winners] })),
  awards: g.awards, close: g.phase === "play" && !g.open ? g.players.filter((p) => p.playing && missing(g, p) === 1).length : 0,
  players: g.players.map((p) => ({ k: p.k, name: p.name, avatar: p.avatar, bot: p.bot, watch: p.watch, online: p.online, playing: p.playing, coins: p.coins, n: p.cards.length, delta: p.coins - (p.stats.before ?? p.coins) })),
  me: me.k, host: g.players[0] === me, cards: me.cards, marks: me.marks, used: me.cards.map((_, i) => g.wonCards.includes(`${me.k}:${i}`)),
});
