import { html, render as draw, useState, useEffect, useRef } from "../vendor/preact-htm.js";
import qrcode from "../vendor/qrcode.js";
import * as G from "./game.js";
import { SMORFIA } from "./smorfia.js";
import { T, LANGS, lang, setLang, word, quip } from "./i18n.js";
import { sound, setPref, voiceOn, say, fx } from "./audio.js";
import { createBasket } from "./basket.js";
import { SCENE, VOLCANO, GARNISH } from "./scene.js";
import { WINDOW } from "./host.js";
import { S, A } from "./app.js";

const Icon = ({ n, c = "" }) => html`<svg class="ic ${c}" viewBox="0 0 32 32" aria-hidden="true"><use href=${"#i-" + n} /></svg>`;
const Raw = ({ svg, c }) => html`<div class=${c} dangerouslySetInnerHTML=${{ __html: svg }} />`;
const Disc = ({ n, c = "" }) => html`<span class="disc ${c}"><b>${n}</b></span>`;
const Coins = ({ n }) => html`<span class="coins"><${Icon} n="coin" />${n}<span class="sr"> ${T("Taler")}</span></span>`;
const PATHS = {
  menu: "M5 7h14M5 12h14M5 17h14", close: "M6 6l12 12M18 6L6 18", grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  edit: "M4 20l1-5L16 4l4 4L9 19z", swap: "M4 9h13l-4-4M20 15H7l4 4", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", plus: "M12 5v14M5 12h14", share: "M12 15V3M8 7l4-4 4 4M5 12v8h14v-8", back: "M14 5l-7 7 7 7",
};
const Line = ({ n }) => html`<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><path d=${PATHS[n]} /></svg>`;

const BASE = "#6b1f1a";
const MARKERS = {
  fagiolo: ["Bohne", html`<path fill="#7a2a22" d="M7 9c5-6 16-5 19 2s-1 15-8 15c-5 0-4-5-7-7s-8-4-4-10z"/><path fill="#a8483a" d="M9 10c4-4 11-4 14-1c-5-1-10 0-13 4z"/><path fill="none" stroke=${BASE} stroke-width="1.500" d="M10 18q4 1 5 6"/>`],
  mandarino: ["Mandarinenschale", html`<path fill="#f58a1f" d="M6 8q9-6 18 0q5 6 1 13q-6 7-13 4q-9-4-6-17z"/><path fill="#ffb765" d="M9 9q7-4 13 1q-6-1-10 5z"/><g fill="#d96b0c"><circle cx="17" cy="17" r="1"/><circle cx="21" cy="14" r="1"/><circle cx="14" cy="21" r="1"/><circle cx="20" cy="20" r="1"/></g>`],
  farfalla: ["Farfalla", html`<path fill="#f2c25b" d="M3 7l4 2 3-2 6 7 6-7 3 2 4-2-2 9 2 9-4-2-3 2-6-7-6 7-3-2-4 2 2-9z"/><path fill="#d79c31" d="M14 12h4l1 4-1 4h-4l-1-4z"/><path stroke="#d79c31" d="M7 12l6 3M7 20l6-3M25 12l-6 3M25 20l-6-3"/>`],
  tallero: ["Schokotaler", html`<circle cx="16" cy="16" r="12" fill="#c98512"/><circle cx="16" cy="15" r="11" fill="#ffd65c"/><circle cx="16" cy="15" r="7.500" fill="none" stroke="#c98512" stroke-width="1.500"/><path fill="#fff3c4" d="M8 11q3-5 8-5q-5 2-7 7z"/>`],
  neve: ["Schneeflocke", html`<circle cx="16" cy="16" r="12.500" fill="#2f77b8"/><g stroke="#fff" stroke-width="2" stroke-linecap="round"><path d="M16 7v18M8.200 11.500l15.600 9M23.800 11.500l-15.600 9M13.500 8.500L16 11l2.500-2.500M13.500 23.500L16 21l2.500 2.500"/></g>`],
};

// ---------- Karte ----------
function Card({ k, name = "", marks, onTap, onCell, nope = "", need }) {
  const cell = (n, i) => {
    const hit = n && marks?.includes(n), bad = n && nope === String(n), cls = `cell ${n ? "" : "void"} ${hit ? "hit" : ""} ${bad ? "nope" : ""}`;
    const inner = n
      ? html`<b>${n}</b>${hit && html`<svg class="bean" viewBox="0 0 32 32" style=${`rotate:${(n * 47) % 90 - 45}deg;translate:${(n * 13) % 5 - 2}px ${(n * 7) % 5 - 2}px`} aria-hidden="true">${MARKERS[S.marker][1]}</svg>`}`
      : onCell ? html`<${Line} n="plus" />` : html`<${Icon} n=${k.motif} />`;
    if (onTap && n) return html`<button key=${i} class=${cls} onClick=${() => onTap(n)} aria-pressed=${String(!!hit)}>${inner}</button>`;
    if (onCell) return html`<button key=${i} class=${cls} onClick=${() => onCell(i)} aria-label=${T("Reihe {0}, Spalte {1}: {2}", Math.floor(i / 9) + 1, (i % 9) + 1, n || T("leer"))}>${inner}</button>`;
    return html`<span key=${i} class=${cls}>${inner}</span>`;
  };
  const best = marks && need && (need === 15 ? 15 - marks.length : need - Math.max(...[0, 1, 2].map((r) => G.row(k.cells, r).filter((n) => n && marks.includes(n)).length)));
  return html`<div class="card ${k.stock}">
    <div class="head"><span>${k.title || name}</span>${best === 1 ? html`<em>${T("Es fehlt eine!")}</em>` : html`<${Icon} n=${k.motif} />`}</div>
    <div class="cells">${k.cells.map(cell)}</div>
  </div>`;
}

// ---------- Panariello ----------
function Basket({ left, onPull, pops }) {
  const ref = useRef(), api = useRef(), pull = useRef();
  pull.current = onPull;
  useEffect(() => {
    api.current = createBasket(ref.current, { onHit: fx.clack, onPull: onPull && (() => pull.current?.()) });
    return () => api.current.destroy();
  }, [!!onPull]);
  useEffect(() => api.current.setNumbers(left), [left.length, !!onPull]);
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else if (pops) api.current.pop(); }, [pops]);
  return html`<canvas ref=${ref} class="basket" tabindex=${onPull ? 0 : -1} role=${onPull ? "button" : "img"} aria-label=${onPull ? T("Panariello schütteln und eine Zahl ziehen") : T("Panariello mit Zahlen")} />`;
}
const rest = (drawn) => SMORFIA.slice(1).map((s) => s.n).filter((n) => !drawn.includes(n));

// ---------- Blätter ----------
function Sheet({ title, children, wide }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return html`<dialog ref=${ref} class="sheet ${wide ? "big" : ""}" aria-label=${title} onClose=${() => S.sheet && A.set({ sheet: null })} onClick=${(e) => e.target === ref.current && ref.current.close()}>
    <header><h2>${title}</h2><button class="round" aria-label=${T("Schließen")} onClick=${() => ref.current.close()}><${Line} n="close" /></button></header>
    <div class="body">${children}</div></dialog>`;
}

function Gallery({ picked, onPick, blocked = () => false }) {
  return html`<div class="gallery">${SMORFIA.slice(1).map((s) => html`<button key=${s.n} aria-pressed=${picked ? String(picked.includes(s.n)) : undefined} disabled=${blocked(s.n)} onClick=${() => onPick(s.n)}>
    <${Icon} n=${s.icon} /><b>${s.n}</b><span>${word(s.n)}</span></button>`)}</div>`;
}

function Book() {
  const [n, set] = useState(48), s = SMORFIA[n];
  return html`<${Sheet} title=${T("Das Buch der 90")} wide>
    <div class="bookhead"><${Disc} n=${n} /><div><strong lang="nap">${s.nap}</strong><p>${word(s.n)}</p><p class="quip">${quip(s.n)}</p></div><${Icon} n=${s.icon} /></div>
    <p>${T("In Neapel hat jede Zahl eine Bedeutung. Wer etwas träumt, schlägt in der Smorfia nach und spielt die passende Zahl. Tippe eine an, dann wird sie vorgelesen.")}</p>
    <${Gallery} picked=${[n]} onPick=${(n) => { set(n); say(n, { force: true }); }} /></${Sheet}>`;
}

function Board({ v, big }) {
  const last = S.reveal?.wait ? null : v.drawn.at(-1), seen = S.reveal?.wait ? v.drawn.slice(0, -1) : v.drawn;
  return html`<div class="board ${big ? "tv" : ""}">${SMORFIA.slice(1).map((s) => {
    const on = seen.includes(s.n);
    return html`<button key=${s.n} class="${on ? "on" : ""} ${s.n === last ? "last" : ""}" onClick=${() => A.sheet("number", s.n)} aria-label=${`${s.n}, ${s.nap}${on ? ", " + T("gezogen") : ""}`}>${on && big ? html`<${Icon} n=${s.icon} />` : ""}<b>${s.n}</b></button>`;
  })}</div>`;
}

const MODES = [["dream", "Traum"], ["numbers", "Zahlen"], ["look", "Aussehen"]];
function Editor({ index }) {
  const [k, set] = useState(() => structuredClone(S.v.cards[index] ?? G.newCard(undefined, S.v.cards.length)));
  const [mode, setMode] = useState("dream"), [dream, setDream] = useState([]), [at, setAt] = useState(null);
  const ok = G.validCells(k.cells), up = (x) => set({ ...k, ...x });
  const toggle = (n) => {
    const d = dream.includes(n) ? dream.filter((x) => x !== n) : [...dream, n];
    fx.tap();
    setDream(d);
    up({ cells: G.buildCells(d) });
  };
  const full = (n) => !dream.includes(n) && (dream.length >= 15 || dream.filter((x) => G.colOf(x) === G.colOf(n)).length >= 3);
  const place = (n) => { up({ cells: k.cells.map((x, i) => (i === at ? n : x)) }); setAt(null); };
  const done = () => {
    const cards = [...S.v.cards], c = { ...k, title: k.title.trim() };
    if (index < cards.length) cards[index] = c; else cards.push(c);
    A.remember(c); A.cards(cards); A.sheet(null);
  };
  return html`<${Sheet} title=${T("Deine Karte")} wide>
    <div class="stick"><${Card} k=${k} name=${S.me.name} onCell=${mode === "numbers" ? setAt : null} />
      <div class="tabs" role="tablist">${MODES.map(([id, t]) => html`<button role="tab" aria-selected=${String(mode === id)} onClick=${() => { setMode(id); setAt(null); }}>${T(t)}</button>`)}</div></div>
    ${mode === "dream" && html`<p>${T("Wovon hast du geträumt? Tippe Bilder an, ihre Zahlen kommen auf deine Karte. Der Rest ist Schicksal.")} ${dream.length > 0 && html`<b>${T("{0} gewählt.", dream.length)}</b>`}</p>
      <${Gallery} picked=${dream} onPick=${toggle} blocked=${full} />`}
    ${mode === "numbers" && (at === null
      ? html`<p>${T("Tippe oben auf ein Feld. Jede Reihe braucht genau 5 Zahlen, jetzt sind es {0}.", [0, 1, 2].map((r) => G.row(k.cells, r).filter(Boolean).length).join(", "))}</p>
        <div class="row"><button onClick=${() => up({ cells: G.buildCells() })}>${T("Alles neu mischen")}</button><button onClick=${() => up({ cells: Array(27).fill(0) })}>${T("Leeren")}</button></div>`
      : html`<p>${T("Zahl für Reihe {0}, Spalte {1}:", Math.floor(at / 9) + 1, (at % 9) + 1)}</p><div class="gallery">${G.column(at % 9).map((n) => html`<button disabled=${k.cells.includes(n)} onClick=${() => place(n)}><${Icon} n=${SMORFIA[n].icon} /><b>${n}</b><span>${word(n)}</span></button>`)}</div>
        <div class="row"><button onClick=${() => place(0)}>${T("Feld leeren")}</button></div>`)}
    ${mode === "look" && html`<label>${T("Name der Karte")}<input id="cardname" maxlength="18" placeholder=${T("Zum Beispiel: Nonnas Glück")} value=${k.title} onInput=${(e) => up({ title: e.target.value })} /></label>
      <h3>${T("Papier")}</h3><div class="swatches">${G.STOCKS.map((s) => html`<button class="sw ${s}" aria-pressed=${String(k.stock === s)} aria-label=${T("Papier") + " " + s} onClick=${() => up({ stock: s })} />`)}</div>
      <h3>${T("Motiv")}</h3><div class="swatches">${G.MOTIFS.map((m) => html`<button aria-pressed=${String(k.motif === m)} aria-label=${T("Motiv") + " " + m} onClick=${() => up({ motif: m })}><${Icon} n=${m} /></button>`)}</div>`}
    <footer><button class="go" disabled=${!ok} onClick=${done}>${ok ? T("Karte nehmen") : T("Noch nicht vollständig")}</button></footer></${Sheet}>`;
}

function Pile({ index }) {
  const [cards, set] = useState(() => G.series().map((c, i) => G.newCard(c, i)));
  const take = (k) => { const c = [...S.v.cards]; if (index < c.length) c[index] = k; else c.push(k); fx.pop(); A.cards(c); A.sheet(null); };
  return html`<${Sheet} title=${T("Such dir eine aus")} wide>
    <div class="row"><button class="go" onClick=${() => A.sheet("editor", index)}><${Line} n="edit" /> ${T("Selbst gestalten")}</button><button onClick=${() => { fx.rattle(); set(G.series().map((c, i) => G.newCard(c, i + Math.floor(Math.random() * 6)))); }}><${Line} n="swap" /> ${T("Neuer Stapel")}</button></div>
    ${S.saved.length > 0 && html`<h3>${T("Deine eigenen")}</h3><div class="pile">${S.saved.map((k, i) => html`<div><button class="pick" onClick=${() => take(k)} aria-label=${T("Diese Karte nehmen")}><${Card} k=${k} name=${S.me.name} /></button><button class="mini" aria-label=${T("Karte vergessen")} onClick=${() => A.forget(i)}><${Line} n="trash" /></button></div>`)}</div>`}
    <h3>${T("Aus dem Karton")}</h3><div class="pile">${cards.map((k) => html`<button class="pick" onClick=${() => take(k)} aria-label=${T("Diese Karte nehmen")}><${Card} k=${k} /></button>`)}</div></${Sheet}>`;
}

const Toggle = ({ on, set, children }) => html`<button class="toggle" role="switch" aria-checked=${String(!!on)} onClick=${() => { set(!on); fx.tap(); }}><span>${children}</span><i /></button>`;
const Choice = ({ value, set, options }) => html`<div class="choice">${options.map(([v, t, d]) => html`<button aria-pressed=${String(v === value)} onClick=${() => { set(v); fx.tap(); }}><b>${t}</b>${d && html`<span>${d}</span>`}</button>`)}</div>`;

const pickLang = (id) => { setLang(id); fx.tap(); A.set({}); };
const Language = () => html`<${Choice} value=${lang} set=${pickLang} options=${LANGS} />`;
const SoundSettings = () => html`<${Toggle} on=${voiceOn()} set=${(x) => { setPref("voice", x); A.set({}); }}>${T("Zahlen vorlesen")}</${Toggle}>
  <${Toggle} on=${sound.fx} set=${(x) => { setPref("fx", x); A.set({}); }}>${T("Klänge")}</${Toggle}>`;
const Markers = () => html`<h3>${T("Womit deckst du ab?")}</h3><div class="swatches">${Object.entries(MARKERS).map(([id, [t, svg]]) => html`<button aria-pressed=${String(S.marker === id)} aria-label=${T(t)} title=${T(t)} onClick=${() => { fx.bean(); A.marker(id); }}><svg class="ic" viewBox="0 0 32 32">${svg}</svg></button>`)}</div>`;

function Menu() {
  const v = S.v;
  return html`<${Sheet} title=${T("Einstellungen")}><${Language} /><${SoundSettings} />
    ${v?.settings.together && !v.solo && html`<p class="hint">${T("Am selben Tisch liest nur das Gerät des Gastgebers vor. Hier kannst du das für dich ändern.")}</p>`}
    ${v && !v.table && html`<${Markers} />`}
    ${v?.host && v.phase === "play" && html`<h3>${T("Runde")}</h3><${Toggle} on=${v.paused} set=${(on) => A.send({ t: "pause", on })}>${T("Pause")}</${Toggle}>
      ${v.settings.caller !== "turns" && html`<${Toggle} on=${v.settings.caller === "auto"} set=${(on) => A.settings({ caller: on ? "auto" : "host" })}>${T("Automatisch ziehen")}</${Toggle}>`}
      ${v.settings.caller === "auto" && html`<${Pace} v=${v} />`}`}
    <div class="row"><button onClick=${() => A.sheet("rules")}>${T("So geht's")}</button><button onClick=${() => A.sheet("book")}>${T("Buch der 90")}</button><button class="warn" onClick=${() => confirm(v.host ? T("Tisch wirklich auflösen?") : T("Tisch wirklich verlassen?")) && A.leave()}>${v.host ? T("Tisch auflösen") : T("Tisch verlassen")}</button></div></${Sheet}>`;
}
const Pace = ({ v }) => html`<${Choice} value=${v.settings.pace} set=${(pace) => A.settings({ pace })} options=${[[13, T("Langsam")], [9, T("Normal")], [6, T("Flott")]]} />`;

const Rules = () => html`<${Sheet} title=${T("So geht's")}><ol class="rules">
  <li><${Icon} n="four-leaf-clover" /><div><b>${T("Karten wählen.")}</b> ${T("Jede kostet 10 Schokotaler. Aus allen Talern wird der Topf mit den Preisen.")}</div></li>
  <li><${Icon} n="beans" /><div><b>${T("Hinhören und abdecken.")}</b> ${T("Wird deine Zahl gezogen, legst du selbst eine Bohne darauf. Niemand erinnert dich.")}</div></li>
  <li><${Icon} n="loudspeaker" /><div><b>${T("Laut rufen.")}</b> ${T("Zwei Zahlen in einer Reihe sind Ambo, dann folgen Terno (3), Quaterna (4), Cinquina (5) und die volle Karte: Tombola. Jeden Preis gibt es nur einmal.")}</div></li>
  <li><${Icon} n="hourglass-not-done" /><div><b>${T("Fünf Sekunden.")}</b> ${T("So lange dürfen andere mitrufen und den Preis teilen.")}</div></li>
  <li><${Icon} n="clown-face" /><div><b>${T("Falsch gerufen?")}</b> ${T("Dann gibt es eine Pernacchia und 5 Taler wandern in den Topf.")}</div></li>
</ol></${Sheet}>`;

function Print() {
  const [n, set] = useState(2);
  useEffect(() => {
    const pages = [...Array(n)].map((_, p) => G.series().map((c, i) => G.newCard(c, p * 6 + i)));
    S.pages = pages;
    A.set({});
    return () => { S.pages = null; };
  }, [n]);
  return html`<${Sheet} title=${T("Karten drucken")}><p>${T("Echte Karten für den Tisch, sechs pro A4-Blatt. Jedes Blatt ist eine komplette Serie: Alle 90 Zahlen kommen genau einmal vor. Danach zieht und liest die App im Modus „Echte Karten“.")}</p>
    <${Choice} value=${n} set=${set} options=${[1, 2, 3, 4].map((x) => [x, T("{0} Karten", x * 6), x === 1 ? T("1 Blatt") : T("{0} Blätter", x)])} />
    <footer><button class="go" onClick=${() => window.print()}><${Icon} n="printer" /> ${T("Drucken oder als PDF sichern")}</button></footer></${Sheet}>`;
}

const NumberSheet = ({ n }) => { const s = SMORFIA[n]; return html`<${Sheet} title=${T("Die {0}", n)}><div class="bookhead"><${Disc} n=${n} /><div><strong lang="nap">${s.nap}</strong><p>${word(s.n)}</p><p class="quip">${quip(s.n)}</p></div><${Icon} n=${s.icon} /></div>
  <div class="row"><button onClick=${() => say(n, { force: true })}><${Icon} n="speaker-high-volume" /> ${T("Vorlesen")}</button></div></${Sheet}>`; };
const BoardSheet = () => html`<${Sheet} title=${T("Il cartellone, {0} von 90", S.v.drawn.length)}><${Board} v=${S.v} /></${Sheet}>`;
function Social() {
  const go = (m) => { A.send(m); A.set({ sheet: null }); };
  return html`<${Sheet} title=${T("Über den Tisch rufen")}><div class="reacts">${G.REACTIONS.map((r, i) => html`<button aria-label=${r} onClick=${() => go({ t: "react", i })}><${Icon} n=${r} /></button>`)}</div>
    <div class="phrases">${G.PHRASES.map((p, i) => html`<button lang="nap" onClick=${() => go({ t: "say", i })}>${p}</button>`)}</div></${Sheet}>`;
}
const AvatarSheet = () => html`<${Sheet} title=${T("Wer bist du heute?")}><div class="reacts">${G.AVATARS.map((a) => html`<button aria-pressed=${String(S.me.avatar === a)} aria-label=${a} onClick=${() => { A.profile({ avatar: a }); A.sheet(null); }}><${Icon} n=${a} /></button>`)}</div></${Sheet}>`;

const SHEETS = { book: Book, editor: (p) => html`<${Editor} index=${p.arg} />`, pile: (p) => html`<${Pile} index=${p.arg} />`, menu: Menu, rules: Rules, print: Print, number: (p) => html`<${NumberSheet} n=${p.arg} />`, board: BoardSheet, social: Social, avatar: AvatarSheet };

// ---------- Startseite ----------
function Home() {
  const invited = S.code.length === 5 && !S.missing, busy = S.net === "connecting" || S.net === "lost";
  const [join, setJoin] = useState(false);
  const [pops, pop] = useState(0);
  const codeField = html`<form class="join" onSubmit=${(e) => { e.preventDefault(); A.join(); }}><input id="code" aria-label=${T("Raumcode")} placeholder=${T("Raumcode")} maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" value=${S.code} onInput=${(e) => { S.code = e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); }} /><button class="go" disabled=${busy}>${busy ? T("Suche …") : T("Hinsetzen")}</button></form>`;
  return html`<main class="home">
    <div class="langs" role="group" aria-label="Lingua, Sprache, Language">${LANGS.map(([id, name]) => html`<button lang=${id} aria-label=${name} aria-pressed=${String(id === lang)} onClick=${() => pickLang(id)}>${id.toUpperCase()}</button>`)}</div>
    <div class="hero"><h1>Tombola</h1><p class="sub" lang="it">Napoletana</p>
      <${Basket} left=${rest([])} pops=${pops} onPull=${() => { pop(pops + 1); const n = 1 + Math.floor(Math.random() * 90); A.set({ hello: n }); say(n, { force: sound.fx }); }} />
      <${Raw} svg=${GARNISH} c="" />
      ${S.hello ? html`<div class="hello" key=${S.hello + "." + pops}><${Disc} n=${S.hello} /><span><strong lang="nap">${SMORFIA[S.hello].nap}</strong> ${word(S.hello)}</span></div>` : html`<p class="hello shy">${T("Schüttel mich!")}</p>`}
    </div>
    <div class="door">
      <div class="me"><button class="face" aria-label=${T("Figur wählen")} onClick=${() => A.sheet("avatar")}><${Icon} n=${S.me.avatar} /></button>
        <input id="name" aria-label=${T("Dein Name")} placeholder=${T("Dein Name")} maxlength="16" autocomplete="given-name" value=${S.me.name} onInput=${(e) => A.profile({ name: e.target.value })} /></div>
      ${S.missing && html`<p class="alert">${T("Den Tisch {0} gibt es nicht (mehr). Prüf den Code oder öffne selbst einen.", S.missing)}</p>`}
      ${invited ? html`<button class="go huge" disabled=${busy} onClick=${() => A.join()}>${busy ? T("Verbinde …") : T("An Tisch {0} setzen", S.code)}</button>
        ${S.net === "lost" && html`<p class="alert">${T("Noch keine Verbindung. Ich versuche es weiter. Ist die Seite des Gastgebers offen?")}</p>`}`
      : html`<button class="go huge" onClick=${() => A.open()}>${T("Tisch eröffnen")}</button>
        ${join || S.missing ? codeField : html`<button class="wide" onClick=${() => setJoin(true)}>${T("Mit Code mitspielen")}</button>`}`}
      ${S.resume && html`<button class="wide" onClick=${A.resume}>${T("Letzten Tisch fortsetzen")}</button>`}
      <div class="ways">
        <button onClick=${() => A.open({ bots: 3 })}><${Icon} n="old-woman" /><b>${T("Gegen die Famiglia")}</b><span>${T("Allein gegen Nonna, Zio und Cugina")}</span></button>
        <button onClick=${() => A.open({ table: true })}><${Icon} n="loudspeaker" /><b>${T("Echte Karten")}</b><span>${T("Die App zieht und liest vor")}</span></button>
      </div>
      <nav><button onClick=${() => A.sheet("rules")}>${T("So geht's")}</button><button onClick=${() => A.sheet("book")}>${T("Buch der 90")}</button><button onClick=${() => A.sheet("print")}>${T("Karten drucken")}</button></nav>
    </div></main>`;
}

// ---------- Vor der Runde ----------
function qr(code) {
  const q = qrcode(0, "M");
  q.addData(location.origin + location.pathname + "#" + code);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}
const STAKES = ["Ambo", "Terno", "Quaterna", "Cinquina", "Tombola"];
const IDEAS = ["sucht die Musik aus", "bekommt den Eckplatz", "bekommt das letzte Plätzchen", "muss nicht abspülen", "darf den Film bestimmen"];

function Lobby() {
  const v = S.v, me = v.players.find((p) => p.k === v.me), cost = v.cards.length * G.CARD_PRICE, set = (x) => A.settings(x), s = v.settings;
  const alone = v.players.length === 1;
  return html`<main class="lobby">
    <${Bar} title=${v.table ? T("Echte Karten") : v.round ? T("Runde {0}", v.round + 1) : T("Am Tisch")} />
    <div class="cols">
      ${!v.table && html`<section class="panel room">
        ${S.net === "error" && html`<p class="alert">${T("Der Vermittlungsserver antwortet nicht. Neue Gäste kommen gerade nicht herein.")}</p>`}
        ${v.host && !v.solo && html`<div class="invite"><div class="qr" role="img" aria-label=${T("QR-Code zum Mitspielen")} dangerouslySetInnerHTML=${{ __html: qr(v.code) }} /><div><p>${T("Scannen oder Code eingeben")}</p><strong class="code">${v.code}</strong><button class="go" onClick=${A.share}><${Line} n="share" /> ${T("Einladen")}</button></div></div>`}
        <ul class="guests">${v.players.map((p) => html`<li key=${p.k} class=${p.online ? "" : "away"}><${Icon} n=${p.avatar} /><b>${p.name}</b><span>${p.watch ? T("schaut zu") : p.n === 1 ? T("1 Karte") : T("{0} Karten", p.n)}${!p.online ? ", " + T("weg") : ""}</span><${Coins} n=${p.coins} />
          ${v.host && p.k !== v.me && html`<button class="mini" aria-label=${T("{0} vom Tisch nehmen", p.name)} onClick=${() => A.send({ t: "kick", k: p.k })}><${Line} n="close" /></button>`}</li>`)}</ul>
        ${v.host && v.players.filter((p) => p.bot).length < G.BOTS.length && html`<button class="wide" onClick=${() => A.send({ t: "bot" })}><${Icon} n="old-woman" /> ${T("Famiglia dazusetzen")}</button>`}
      </section>`}
      ${!v.table && html`<section class="panel mine"><h2>${T("Deine Karten")}</h2>
        ${me.watch ? html`<p>${T("Dieses Gerät zeigt nur den Tisch: ideal für Fernseher oder Laptop in der Mitte.")}</p>` : html`
        <div class="hand">${v.cards.map((k, i) => html`<div key=${k.cells.join()}><${Card} k=${k} name=${me.name} /><div class="tools"><button onClick=${() => A.sheet("editor", i)}><${Line} n="edit" /> ${T("Gestalten")}</button><button onClick=${() => A.sheet("pile", i)}><${Line} n="swap" /> ${T("Tauschen")}</button>${v.cards.length > 1 && html`<button aria-label=${T("Karte zurücklegen")} onClick=${() => A.cards(v.cards.filter((_, x) => x !== i))}><${Line} n="trash" /></button>`}</div></div>`)}</div>
        ${v.cards.length < G.MAX_CARDS && me.coins >= cost + G.CARD_PRICE && html`<button class="wide" onClick=${() => A.sheet("pile", v.cards.length)}><${Line} n="plus" /> ${T("Noch eine Karte")} <${Coins} n=${G.CARD_PRICE} /></button>`}
        <${Markers} />`}
        <${Toggle} on=${me.watch} set=${(on) => A.send({ t: "watch", on })}>${T("Nur zuschauen (großer Bildschirm)")}</${Toggle}></section>`}
      ${v.host && html`<section class="panel rulesset"><h2>${v.table ? T("So wird gezogen") : T("Tischregeln")}</h2>
        ${!v.table && html`<${Choice} value=${s.mark} set=${(mark) => set({ mark })} options=${[["self", T("Klassisch"), T("Selbst abdecken, selbst rufen")], ["auto", T("Gemütlich"), T("Die App legt die Bohnen")]]} />
        <h3>${T("Wer schüttelt den Panariello?")}</h3>`}
        <${Choice} value=${s.caller} set=${(caller) => set({ caller })} options=${[...(v.table ? [] : [["turns", T("Reihum")]]), ["host", v.table ? T("Von Hand") : T("Nur ich")], ["auto", T("Automatisch")]]} />
        ${s.caller === "auto" && html`<${Pace} v=${v} />`}
        ${!v.solo && html`<h3>${T("Wo sitzt ihr?")}</h3><${Choice} value=${s.together} set=${(together) => set({ together })} options=${[[true, T("Am selben Tisch"), T("Nur dieses Gerät liest vor")], [false, T("Jeder woanders"), T("Alle Geräte lesen vor")]]} />`}
        <${Toggle} on=${s.tombolino} set=${(tombolino) => set({ tombolino })}>${T("Tombolino: Trostpreis für die zweite volle Karte")}</${Toggle}>
        <details><summary>${T("Echte Preise eintragen")}</summary>${STAKES.map((n, i) => html`<label>${n}<input id=${"stake" + i} maxlength="40" placeholder=${T(IDEAS[i])} value=${s.stakes[i]} onChange=${(e) => set({ stakes: s.stakes.map((x, j) => (j === i ? e.target.value.trim() : x)) })} /></label>`)}</details></section>`}
    </div>
    <div class="dock lobbydock">${v.host
      ? html`<button class="go huge" disabled=${!v.table && v.players.every((p) => p.watch)} onClick=${() => A.send({ t: "start" })}>${alone && !v.table ? T("Allein loslegen") : "Si comincia!"}</button>`
      : html`<p class="waiting"><${Icon} n="hourglass-not-done" /> ${T("{0} startet gleich die Runde.", v.players[0].name)}</p>`}</div></main>`;
}

const Bar = ({ title }) => html`<div class="bar"><h1>${title}</h1>${S.net && html`<span class="net" role="status">${S.net === "error" ? "Offline" : T("Verbinde …")}</span>`}<button class="round" aria-label=${T("Einstellungen")} onClick=${() => A.sheet("menu")}><${Line} n="menu" /></button></div>`;

// ---------- Runde ----------
function Ladder({ v }) {
  return html`<ol class="ladder">${v.prizes.map((p, i) => {
    const won = i < v.level || (i === v.level && v.open), names = p.winners.map((k) => v.players.find((x) => x.k === k)).filter(Boolean);
    return html`<li class="${won ? "won" : ""} ${i === v.level ? "now" : ""}" aria-current=${i === v.level ? "step" : undefined}><b>${p.name}</b>${v.table ? html`<span>${won ? T("vergeben") : p.need === 15 ? T("volle Karte") : T("{0} in Reihe", p.need)}</span>` : won ? html`<span class="who">${names.slice(0, 3).map((x) => html`<${Icon} n=${x.avatar} />`)}</span>` : html`<${Coins} n=${p.amount} />`}</li>`;
  })}</ol>`;
}

function Call({ v }) {
  const r = S.reveal;
  if (!r) return html`<div class="call empty"><p>${v.settings.caller === "auto" ? T("Gleich kommt die erste Zahl.") : v.turn === v.me ? T("Du ziehst zuerst.") : T("{0} greift in den Panariello.", v.players.find((p) => p.k === v.turn)?.name ?? "Tombolaro")}</p></div>`;
  if (r.wait) return html`<div class="call empty"><div class="dots"><i /><i /><i /></div></div>`;
  const s = SMORFIA[r.n];
  return html`<div class="call" key=${r.n}><${Disc} n=${r.n} c="in" /><div class="term ${r.term ? "show" : ""}"><strong lang="nap">${s.nap}</strong><p>${word(s.n)}</p><p class="quip">${quip(s.n)}</p></div><div class="pic ${r.term ? "show" : ""}"><${Icon} n=${s.icon} /></div></div>`;
}

function Stage({ v }) {
  const [hint, setHint] = useState(navigator.maxTouchPoints > 0 && typeof DeviceMotionEvent !== "undefined" && !!DeviceMotionEvent.requestPermission && !sessionStorage.motion);
  const mine = S.canPull && !v.open, basket = mine || S.wide;
  const who = v.players.find((p) => p.k === v.turn);
  const ask = () => { sessionStorage.motion = 1; setHint(false); DeviceMotionEvent.requestPermission().catch(() => {}); };
  return html`<div class="stage ${mine ? "mine" : ""}">
    ${(!mine || S.wide) && html`<${Call} v=${v} />`}
    ${basket && html`<div class="shake"><${Basket} left=${rest(v.drawn)} pops=${v.drawn.length} onPull=${mine ? A.pull : null} />
      <p>${mine ? html`<strong>${S.wide ? T("Schütteln und loslassen!") : T("Du bist dran!")}</strong>${!S.wide && html`<span>${T("Halten, schütteln, loslassen")}</span>`}` : v.paused ? T("Pause") : v.open ? "" : who && v.settings.caller === "turns" && v.turn !== v.me ? T("{0} ist dran", who.name) : ""}</p>
      ${mine && hint && html`<button class="mini txt" onClick=${ask}>${T("Handy schütteln erlauben")}</button>`}</div>`}
    ${v.open && html`<div class="window" key=${"w" + v.level}><b>${T("Noch jemand {0}?", v.prizes[v.level].name)}</b><i style=${`animation-duration:${WINDOW}ms`} /></div>`}
    <div class="recent" aria-label=${T("Zuletzt gezogen")}>${(S.reveal?.wait ? v.drawn.slice(0, -1) : v.drawn).slice(-10).reverse().map((n) => html`<${Disc} key=${n} n=${n} />`)}</div>
  </div>`;
}

const Players = ({ v }) => html`<ul class="players">${v.players.filter((p) => p.playing || !p.watch).map((p) => {
  const b = S.bubbles[p.k];
  return html`<li key=${p.k} class="${p.online ? "" : "away"} ${v.turn === p.k && !v.open ? "turn" : ""}"><span class="face"><${Icon} n=${p.avatar} /></span><b>${p.k === v.me ? T("Du") : p.name}</b><${Coins} n=${p.coins} />${b && html`<span class="bubble" key=${b.id}>${b.text ?? html`<${Icon} n=${b.icon} />`}</span>`}</li>`;
})}</ul>`;

function Play() {
  const v = S.v, me = v.players.find((p) => p.k === v.me), prize = v.prizes[v.level], tv = me.watch, self = v.settings.mark === "self";
  const [nc, nn] = S.nope.split(":");
  const seen = S.reveal?.wait ? v.drawn.slice(0, -1) : v.drawn;
  const marks = self ? S.marks : v.cards.map((k) => k.cells.filter((n) => n && seen.includes(n)));
  const ready = prize && me.playing && v.cards.some((k, i) => (prize.need === 15 ? marks[i]?.length === 15 && !v.used[i] : [0, 1, 2].some((r) => G.row(k.cells, r).filter((n) => n && marks[i]?.includes(n)).length >= prize.need)));
  const won = prize?.winners.includes(v.me);
  return html`<main class="play ${tv ? "tv" : ""}">
    <div class="top"><${Ladder} v=${v} /><button class="round" aria-label=${T("Einstellungen")} onClick=${() => A.sheet("menu")}><${Line} n="menu" /></button></div>
    <${Stage} v=${v} />
    ${!v.table && html`<${Players} v=${v} />`}
    ${tv ? html`<section class="tvboard"><${Board} v=${v} big /></section>`
      : html`<section class="mycards n${v.cards.length}">${me.playing ? v.cards.map((k, i) => html`<${Card} key=${i} k=${k} name=${me.name} marks=${marks[i] ?? []} need=${self ? 0 : prize?.need} onTap=${self ? (n) => A.tap(i, n) : null} nope=${+nc === i ? nn : ""} />`)
        : html`<div class="panel late"><${Icon} n="hourglass-not-done" /><p><b>${T("Diese Runde läuft schon.")}</b> ${T("Schau zu, in der nächsten bist du dabei.")}</p></div>`}</section>`}
    ${S.wide && !tv && html`<aside class="side"><${Board} v=${v} /></aside>`}
    <div class="dock">
      ${v.close > 0 && !v.open && prize?.need > 3 && html`<p class="hot" key=${v.close + "." + v.level}><${Icon} n="fire" />${v.close === 1 ? T("Einem Spieler fehlt nur noch eine Zahl") : T("{0} Spielern fehlt nur noch eine Zahl", v.close)}</p>`}
      <button class="round big" aria-label=${T("Über den Tisch rufen")} onClick=${() => A.sheet("social")} hidden=${v.table}><${Icon} n="pinched-fingers" /></button>
      ${v.table ? html`<button class="shout" onClick=${() => A.send({ t: "award" })}>${prize?.name}!<small>${T("Jemand hat gerufen")}</small></button>`
        : self && me.playing ? html`<button key=${"s" + (S.shake ?? "")} class="shout ${ready && !won ? "ready" : ""} ${S.shake ? "shaky" : ""}" disabled=${won} onClick=${A.claim}>${won ? T("Gerufen!") : prize?.name + "!"}<small>${prize?.need === 15 ? T("Volle Karte") : T("{0} in einer Reihe", prize?.need)}</small></button>`
        : html`<p class="next">${prize ? html`${T("Nächster Preis:")} <b>${prize.name}</b>` : ""}</p>`}
      ${!S.wide && html`<button class="round big" aria-label=${T("Gezogene Zahlen")} onClick=${() => A.sheet("board")}><${Line} n="grid" /></button>`}
    </div></main>`;
}

const Stamp = ({ s }) => html`<div class="stamp ${s.big ? "big" : ""}" key=${s.id} aria-hidden="true">${s.big && html`<${Raw} svg=${VOLCANO} c="vulkan" />`}
  <div><strong>${s.name}!</strong>${s.who && html`<p><${Icon} n=${s.avatar} /> ${s.who}</p>`}${s.stake && html`<p class="stake">${s.stake}</p>`}</div></div>`;

// ---------- Nach der Runde ----------
function Over() {
  const v = S.v, list = v.players.filter((p) => p.playing).sort((a, b) => b.delta - a.delta), get = (k) => v.players.find((p) => p.k === k);
  const queen = v.prizes[4].winners.map(get).filter(Boolean);
  return html`<main class="over"><${Bar} title=${v.table ? "Tombola!" : T("Runde {0}", v.round)} />
    <div class="finale"><${Raw} svg=${VOLCANO} c="vulkan" />${v.table ? html`<h2>${T("Das war's!")}</h2><p>${T("{0} Zahlen gezogen.", v.drawn.length)}</p>`
      : html`<div class="crown">${queen.map((p) => html`<${Icon} n=${p.avatar} />`)}</div><h2>${queen.some((p) => p.k === v.me) ? T("Tombola! Du hast es!") : T("Tombola für {0}!", queen.map((p) => p.name).join(" & "))}</h2><p>${T("Nach {0} Zahlen, zuletzt", v.drawn.length)} <b lang="nap">${SMORFIA[v.drawn.at(-1)].nap}</b>.</p>`}</div>
    ${!v.table && html`<div class="cols"><section class="panel"><h2>${T("Abrechnung")}</h2><ul class="guests">${list.map((p) => html`<li key=${p.k}><${Icon} n=${p.avatar} /><b>${p.k === v.me ? T("Du") : p.name}</b><span class=${p.delta >= 0 ? "plus" : "minus"}>${p.delta >= 0 ? "+" : "−"}${Math.abs(p.delta)}</span><${Coins} n=${p.coins} /></li>`)}</ul></section>
    <section class="panel"><h2>${T("Ehrungen")}</h2><ul class="awards">${v.awards.map((a) => html`<li><${Icon} n=${a.icon} /><div><b>${T(a.title)}: ${a.who.map((k) => (k === v.me ? T("du") : get(k)?.name)).join(" & ")}</b><span>${T(a.text, a.n)}</span></div></li>`)}</ul></section>
    <section class="panel"><h2>${T("Wer hat was geholt?")}</h2><ul class="awards">${v.prizes.filter((p) => p.winners.length).map((p, i) => html`<li><b class="pn">${p.name}</b><div><b>${p.winners.map((k) => (k === v.me ? T("Du") : get(k)?.name)).join(", ")}</b><span>${v.settings.stakes[i] || T("{0} Taler", p.each)}</span></div></li>`)}</ul></section></div>`}
    <div class="dock lobbydock">${v.host ? html`<button class="wide" onClick=${() => A.send({ t: "lobby" })}>${T("Karten wechseln")}</button><button class="go huge" onClick=${() => A.send({ t: "start" })}>${T("Noch eine Runde!")}</button>` : html`<p class="waiting"><${Icon} n="hourglass-not-done" /> ${T("{0} eröffnet gleich die nächste Runde.", v.players[0].name)}</p>`}</div></main>`;
}

function App() {
  const v = S.v, Page = !v ? Home : v.phase === "lobby" ? Lobby : v.phase === "play" ? Play : Over, Open = S.sheet && SHEETS[S.sheet.name];
  return html`<${Raw} svg=${SCENE} c=${"backdrop " + (v ? "far" : "")} /><${Page} />
    ${S.stamp && html`<${Stamp} s=${S.stamp} />`}
    ${S.note && html`<div class="note" role="status" key=${S.note.text}>${S.note.icon && html`<${Icon} n=${S.note.icon} />`}${S.note.text}</div>`}
    ${v && !v.host && S.net && html`<div class="note stay" role="status">${T("Verbindung wird wiederhergestellt …")}</div>`}
    ${Open && html`<${Open} key=${S.sheet.name + S.sheet.arg} arg=${S.sheet.arg} />`}
    ${S.pages && html`<div class="print">${S.pages.map((p) => html`<div class="sheet6">${p.map((k) => html`<${Card} k=${k} name="Tombola Napoletana" />`)}</div>`)}</div>`}`;
}
export function mount(root) {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; draw(html`<${App} />`, root); });
  };
}
