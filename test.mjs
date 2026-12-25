// Aufruf: node test.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as G from "./js/game.js";
import { SMORFIA } from "./js/smorfia.js";
import it from "./js/lang/it.js";
import en from "./js/lang/en.js";

// Inhalte: 90 Begriffe, jedes Bild und jede Ansage vorhanden
const icons = readFileSync("assets/icons.svg", "utf8");
const has = (i) => assert.ok(icons.includes(`id="i-${i}"`), `Bild fehlt: ${i}`);
assert.equal(SMORFIA.length, 91);
for (const s of SMORFIA.slice(1)) {
  assert.ok(s.nap && s.de && s.quip);
  has(s.icon);
  assert.ok(existsSync(`assets/voice/${s.n}.mp3`), `Ansage fehlt: ${s.n}`);
}
[...G.MOTIFS, ...G.AVATARS, ...G.REACTIONS, ...G.BOTS.map((b) => b[1])].forEach(has);
assert.equal(SMORFIA[25].nap, "Natale");
assert.equal(SMORFIA[90].nap, "’A paura");
assert.equal(JSON.parse(readFileSync("assets/voice/offsets.json")).length, 91);

// Übersetzungen: keine Lücken, keine Leichen, gleiche Platzhalter
const code = ["ui", "app", "game"].map((f) => readFileSync(`js/${f}.js`, "utf8"));
const keys = new Set(code.flatMap((c) => [...c.matchAll(/\bT\("([^"]+)"/g)].map((m) => m[1])));
const strings = (c) => [...c.matchAll(/"([^"]*)"/g)].map((m) => m[1]).filter((t) => /[A-ZÄÖÜ{ ]/.test(t));
const extra = [...strings(code[0].match(/^const (?:MODES|IDEAS) = .*/gm).join()), ...[...code[0].matchAll(/^  \w+: \["([^"]+)", html/gm)].map((m) => m[1])];
const awards = strings(code[2].slice(code[2].indexOf("const add =")));
for (const k of [...extra, ...awards]) keys.add(k);
const slots = (t) => (t.match(/\{\d\}/g) ?? []).sort().join();
for (const [name, d] of Object.entries({ it, en })) {
  for (const k of keys) assert.ok(d.text[k], `${name} fehlt: ${k}`);
  for (const [k, v] of Object.entries(d.text)) { assert.ok(keys.has(k), `${name} unbenutzt: ${k}`); assert.equal(slots(v), slots(k), k); }
  assert.ok(d.smorfia.length === 90 && d.smorfia.every((x) => x.length === 2 && x.every(Boolean)), name);
}

// Karten
for (let i = 0; i < 2000; i++) {
  const cells = G.buildCells();
  assert.ok(G.validCells(cells));
  for (let c = 0; c < 9; c++) assert.ok([0, 1, 2].some((r) => cells[r * 9 + c]));
}
for (let i = 0; i < 1000; i++) { // beliebige Wunschzahlen landen alle auf der Karte
  const want = [], size = Math.floor(Math.random() * 16);
  for (const n of G.shuffle(Array.from({ length: 90 }, (_, i) => i + 1))) if (want.length < size && want.filter((w) => G.colOf(w) === G.colOf(n)).length < 3) want.push(n);
  const cells = G.buildCells(want);
  assert.ok(G.validCells(cells) && want.every((n) => cells.includes(n)));
}
for (let i = 0; i < 200; i++) {
  const s = G.series();
  assert.ok(s.length === 6 && s.every(G.validCells));
  assert.equal(new Set(s.flat()).size, 91); // 1 bis 90 plus Leerfeld
}
for (const k of [null, {}, { ...G.newCard(), stock: "x" }, { ...G.newCard(), motif: 1 }, { ...G.newCard(), cells: "x" }]) assert.equal(G.cleanCard(k), null);
assert.equal(G.cleanCard({ ...G.newCard(), title: "x".repeat(99) }).title.length, 18);

// Ganze Runden: Taler bleiben erhalten, Preise fallen in Reihenfolge
const total = (g) => g.players.reduce((s, p) => s + p.coins, 0);
for (let i = 0; i < 400; i++) {
  const g = G.newGame("X", { tombolino: i % 2 === 0, caller: "turns" });
  for (let j = 0; j < 2 + (i % 5); j++) G.addPlayer(g, { id: j, name: "P" + j, avatar: "pizza", bot: j > 0 });
  const before = total(g);
  assert.deepEqual(G.startRound(g), []);
  const late = G.addPlayer(g, { id: "late", name: "Spät", avatar: "fish" });
  assert.equal(before, total(g) - G.START_COINS + g.prizes.reduce((s, p) => s + p.amount, 0));
  let wrong = 0;
  while (g.phase === "play") {
    const turn = g.turn;
    G.draw(g);
    assert.notEqual(g.turn, turn);
    if (g.drawn.length === 1) { const r = G.claim(g, g.players[0]); assert.ok(!r.ok); wrong += r.fee; }
    assert.equal(G.claim(g, late), null);
    for (const p of g.players) if (G.winningCard(g, p) >= 0) {
      assert.ok(G.missing(g, p) <= 0);
      assert.ok(G.claim(g, p).ok);
      assert.equal(G.claim(g, p), null);
      assert.equal(G.draw(g), 0); // solange andere noch rufen dürfen, wird nicht gezogen
    }
    G.settle(g);
  }
  assert.ok(wrong > 0 && g.prizes.slice(0, 5).every((p) => p.winners.length));
  const unpaid = g.prizes.filter((p) => !p.winners.length).reduce((s, p) => s + p.amount, 0);
  assert.equal(total(g) + unpaid, before + G.START_COINS);
  assert.ok(g.awards.length);
}

// Pleite: Nonna hilft aus. Gleichstand: beide teilen. Geheimnisse bleiben beim Gastgeber.
const g = G.newGame("X");
const [a, b] = ["a", "b"].map((id) => G.addPlayer(g, { id: "geheim-" + id, name: id, avatar: "pizza" }));
a.coins = 3;
a.cards = [G.newCard()];
b.cards = [G.cleanCard(a.cards[0])];
assert.deepEqual(G.startRound(g), [a.k]);
while (g.phase === "play") { G.draw(g); for (const p of [a, b]) if (G.winningCard(g, p) >= 0) G.claim(g, p); G.settle(g); }
assert.ok(g.prizes.every((p) => p.winners.length === 2));
assert.ok(!JSON.stringify(G.viewFor(g, a)).includes("geheim"));
console.log("ok");
