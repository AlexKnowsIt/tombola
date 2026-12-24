// Spielregeln ohne Browser-Abhängigkeit, geprüft durch test.mjs.
// Karte: 27 Felder (3 Reihen à 9 Spalten), 0 = leer.
export const PRIZES = [["Ambo", 2], ["Terno", 3], ["Quaterna", 4], ["Cinquina", 5], ["Tombola", 15]];
export const COLORS = ["#1f4fa3", "#a8322d", "#2c7a4b", "#8a4b9c", "#a85a12"];
export const MOTIFS = ["🍋", "🌶️", "🌋", "🎭", "🐟", "🎄", "⭐", "🍕"];

export const column = (c) => {
  const from = c ? c * 10 : 1, to = c === 8 ? 90 : c * 10 + 9;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
};
export const row = (cells, r) => cells.slice(r * 9, r * 9 + 9);

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randomCells() {
  let cols;
  do cols = [0, 1, 2].map(() => shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 5));
  while (new Set(cols.flat()).size < 9);
  const cells = Array(27).fill(0);
  for (let c = 0; c < 9; c++) {
    const rows = [0, 1, 2].filter((r) => cols[r].includes(c));
    const nums = shuffle(column(c)).slice(0, rows.length).sort((a, b) => a - b);
    rows.forEach((r, i) => (cells[r * 9 + c] = nums[i]));
  }
  return cells;
}

export function validCells(cells) {
  if (!Array.isArray(cells) || cells.length !== 27) return false;
  const nums = cells.filter((n) => n !== 0);
  return new Set(nums).size === 15 && nums.length === 15 &&
    cells.every((n, i) => n === 0 || column(i % 9).includes(n)) &&
    [0, 1, 2].every((r) => row(cells, r).filter(Boolean).length === 5);
}

export const randomCard = () => ({ cells: randomCells(), color: 0, motif: 0 });
export const validCard = (k) => !!k && validCells(k.cells) && k.color in COLORS && k.motif in MOTIFS;

export function startRound(g) {
  Object.assign(g, { phase: "play", bag: shuffle(Array.from({ length: 90 }, (_, i) => i + 1)), drawn: [], level: 0, wins: [] });
  for (const p of g.players) {
    p.card ||= randomCard();
    p.playing = true;
  }
}

// Zieht eine Zahl und vergibt höchstens einen Preis: Nach einem Ambo kann ein
// Terno frühestens mit der nächsten Zahl fallen. Bei Gleichstand punkten alle.
export function draw(g) {
  if (g.phase !== "play") return;
  g.drawn.push(g.bag.pop());
  const hit = (cells) => cells.filter((n) => g.drawn.includes(n)).length;
  const [prize, need] = PRIZES[g.level];
  const winners = g.players.filter((p) => p.playing &&
    (need === 15 ? hit(p.card.cells) === 15 : [0, 1, 2].some((r) => hit(row(p.card.cells, r)) >= need)));
  if (!winners.length) return;
  for (const p of winners) p.points += need;
  g.wins.push({ prize, points: need, names: winners.map((p) => p.name), at: g.drawn.length });
  if (++g.level === PRIZES.length) g.phase = "over";
}
