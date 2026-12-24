// Aufruf: node test.mjs
import assert from "node:assert/strict";
import { PRIZES, randomCells, validCells, validCard, randomCard, startRound, draw } from "./game.js";
import { SMORFIA } from "./smorfia.js";

assert.equal(SMORFIA.length, 90);
assert.ok(SMORFIA.every((s) => s.length === 3 && s.every(Boolean)));
assert.equal(SMORFIA[24][0], "Natale");
assert.equal(SMORFIA[47][0], "'O muorto che pparla");
assert.equal(SMORFIA[89][0], "'A paura");

for (let i = 0; i < 2000; i++) assert.ok(validCells(randomCells()));
const bad = randomCells();
bad[bad.findIndex(Boolean)] = 0;
assert.ok(!validCells(bad));
for (const k of [null, {}, { ...randomCard(), color: 99 }, { ...randomCard(), motif: "x" }, { ...randomCard(), cells: "x" }]) assert.ok(!validCard(k));

for (let i = 0; i < 500; i++) {
  const g = { players: ["A", "B", "C"].map((name) => ({ name, points: 0, card: null })) };
  startRound(g);
  g.players.push({ name: "Zu spät", points: 0, card: randomCard() });
  while (g.phase === "play") draw(g);
  assert.deepEqual(g.wins.map((w) => w.prize), PRIZES.map((p) => p[0]));
  assert.equal(new Set(g.drawn).size, g.drawn.length);
  assert.equal(g.players[3].points, 0);
  assert.equal(g.players.reduce((s, p) => s + p.points, 0), g.wins.reduce((s, w) => s + w.points * w.names.length, 0));
}

// Gleichstand: identische Karten punkten gleich.
const card = randomCard();
const g = { players: ["A", "B"].map((name) => ({ name, points: 0, card })) };
startRound(g);
while (g.phase === "play") draw(g);
assert.deepEqual(g.players.map((p) => p.points), [29, 29]);
console.log("ok");
