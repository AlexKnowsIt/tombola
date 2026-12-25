// Verschneites Neapel bei Nacht, als SVG gezeichnet. Feste Zufallszahlen, damit das Bild immer gleich aussieht.
let seed = 7;
const r = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (seed / 2147483647) * (a - b); };
const range = (n) => [...Array(n).keys()];

const stars = range(70).map(() => `<circle cx="${r(1600).toFixed()}" cy="${r(330).toFixed()}" r="${r(2, 0.6).toFixed(1)}" opacity="${r(1, 0.35).toFixed(2)}"/>`).join("");
const WALLS = ["#b9524a", "#d08a5a", "#c9a36a", "#7f93b5", "#a9635f", "#8ba0a8"];
function houses(base, n, w0, w1, h0, h1, dark) {
  let x = -20, out = "";
  for (let i = 0; i < n && x < 1620; i++) {
    const w = r(w1, w0), h = r(h1, h0), y = base - h, wall = WALLS[Math.floor(r(6))];
    out += `<path fill="${wall}" d="M${x} ${y}h${w}v${h + 60}h${-w}z"/><path fill="#0d2747" opacity="${dark}" d="M${x} ${y}h${w}v${h + 60}h${-w}z"/><path fill="#081a33" opacity=".28" d="M${x + w * 0.72} ${y}h${w * 0.28}v${h + 60}h${-w * 0.28}z"/>`;
    const cols = Math.max(2, Math.floor(w / 26)), rows = Math.floor(h / 34);
    for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
      const lit = r() < 0.6;
      out += `<rect x="${(x + (w / cols) * (a + 0.5) - 5).toFixed(1)}" y="${(y + 14 + b * 34).toFixed(1)}" width="10" height="15" rx="${b % 2 ? 1 : 5}" fill="${lit ? "#ffd880" : "#1b3355"}"/>`;
    }
    out += `<path fill="#f4faff" d="M${x - 5} ${y + 4}q0-13 ${w * 0.3}-13q${w * 0.2}-6 ${w * 0.4} 0q${w * 0.3}-1 ${w * 0.3 + 10} 13q-6 7-12 1t-13 2t-16-1t-14 2t-${Math.max(w - 55, 4)}-3z"/>`;
    x += w + (r() < 0.2 ? r(16, 4) : -1);
  }
  return out;
}
const far = houses(610, 40, 40, 78, 50, 118, 0.52), near = houses(720, 30, 70, 124, 84, 176, 0.2);
const wire = (y, sag, c) => range(19).map((i) => {
  const t = (i + 0.5) / 19, x = t * 1600, py = y + sag * Math.sin(((t * 4) % 1) * Math.PI);
  return `<circle cx="${x}" cy="${py + 9}" r="7" fill="${["#ffd34d", "#ff6a55", "#8fd6ff", "#6fd08c"][(i + c) % 4]}"/><circle cx="${x}" cy="${py + 9}" r="17" fill="#ffd34d" opacity=".14"/>`;
}).join("");
const swags = (y, sag) => `<path fill="none" stroke="#071830" stroke-width="3" d="M0 ${y}${range(4).map(() => `q200 ${sag * 2} 400 0`).join("")}"/>`;

export const SCENE = `<svg class="scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs>
<linearGradient id="s-sky" x2="0" y2="1"><stop offset="0" stop-color="#0b2145"/><stop offset=".45" stop-color="#1f4f86"/><stop offset=".72" stop-color="#6d9fc4"/><stop offset="1" stop-color="#f3b9a0"/></linearGradient>
<linearGradient id="s-ves" x2="1" y2="1"><stop offset="0" stop-color="#4f7daa"/><stop offset="1" stop-color="#2b5380"/></linearGradient>
<linearGradient id="s-snow" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9d6ec"/></linearGradient>
<clipPath id="s-cone"><path id="s-m" d="M180 610C420 560 560 400 640 292q18-22 44-12q30 14 62-2q22-10 40 14c40 58 70 78 112 60q30-12 54 20c80 118 210 200 420 238z"/></clipPath>
</defs>
<rect width="1600" height="900" fill="url(#s-sky)"/><g fill="#fff">${stars}</g>
<circle cx="1240" cy="150" r="62" fill="#fff6d8"/><circle cx="1240" cy="150" r="104" fill="#fff6d8" opacity=".12"/><g fill="#efe0b4"><circle cx="1222" cy="134" r="12"/><circle cx="1258" cy="160" r="16"/><circle cx="1262" cy="122" r="7"/><circle cx="1222" cy="174" r="8"/></g>
<path fill="#e9f3fb" opacity=".5" d="M700 262q-34-40 8-66q-26-46 30-62q6-42 56-30q40-34 74 4q46 0 40 40q-10 34-52 28q-14 34-50 26q8 34-28 40q-6 20-78 20z"/>
<g clip-path="url(#s-cone)"><use href="#s-m" fill="url(#s-ves)"/><path fill="#1d426b" opacity=".45" d="M760 270q-30 200 90 360h700V500L900 330z"/>
<path fill="url(#s-snow)" d="M540 240h420v150q-16 34-30 4q-14-30-26 18q-12 56-26 6q-12-40-28 14q-14 62-32 0q-12-52-32 12q-16 66-34-4q-10-44-30 10q-18 44-30 0q-14-34-34 16q-22 30-50 16q-22 0-44-64z"/></g>
<path fill="#2a5d8c" d="M0 596h1600v120H0z"/><g stroke="#cfe6f7" stroke-width="3" opacity=".35" stroke-linecap="round">${range(26).map(() => { const x = r(1560); return `<path d="M${x.toFixed()} ${r(640, 604).toFixed()}h${r(60, 14).toFixed()}"/>`; }).join("")}</g>
${far}
<g><path fill="#c7a06d" d="M1010 470h110v170h-110z"/><path fill="#8a6a4d" d="M1086 470h34v170h-34z"/><path fill="#2f8f6b" d="M1002 472q4-74 63-82q59 8 63 82z"/><path fill="#f4faff" d="M1002 470q4-72 63-80q52 6 62 66q-14 14-24-4q-10 22-24 2q-14 16-26-2q-16 24-28 6q-10 18-23 12z"/><path fill="#ffd34d" d="M1062 356h6v36h-6zM1054 366h22v6h-22z"/><path fill="#ffd880" d="M1050 510q15-20 30 0v34h-30z"/></g>
${near}
<path fill="url(#s-snow)" d="M0 742q120-34 260-12t300-10t330 14t330-16t380 18v170H0z"/><path fill="#a9cbe5" opacity=".6" d="M0 800q300-40 640-6t960-22v128H0z"/>
${swags(26, 34)}${wire(26, 34, 0)}
</svg>`;

export const VOLCANO = `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path fill="#1d426b" d="M0 200Q120 170 172 40q28 14 56 0q52 130 172 160z"/><path fill="#fff" d="M172 40q28 14 56 0q10 26 22 48q-10 18-18-2q-8 24-18 2q-10 34-20 0q-10 26-20-2q-10 20-22 2q12-22 20-48z"/><path fill="#ff5a36" d="M176 40q24 12 48 0q-4 16-10 12q-2 40-8 40t-8-34q-6 14-10-4q-8 4-12-14z"/></svg>`;

const twig = (x, y, a, l) => {
  let s = `<g transform="translate(${x} ${y}) rotate(${a})"><path stroke="#4a2f1c" stroke-width="5" stroke-linecap="round" d="M0 0h${l}"/>`;
  for (let i = 8; i < l; i += 6) s += `<path stroke="${i % 4 ? "#1f6b4a" : "#2f8f5b"}" stroke-width="4" stroke-linecap="round" d="M${i} 0l${16 - i * 0.04} ${-20 + i * 0.09}M${i} 0l${16 - i * 0.04} ${20 - i * 0.09}"/>`;
  return s + "</g>";
};
const fruit = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cy="27" rx="27" ry="6" fill="#0b2145" opacity=".25"/><circle r="28" fill="#f58a1f"/><path fill="#d96b0c" d="M-24 14A28 28 0 0 0 28 2A31 31 0 0 1-24 14z"/><circle cx="-9" cy="-10" r="7" fill="#ffc06b"/><path fill="#2f8f5b" d="M0-26q14-18 30-8q-12 14-30 8z"/></g>`;
export const GARNISH = `<svg class="garnish" viewBox="0 0 600 130" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${twig(4, 96, -14, 150)}${twig(20, 116, 4, 130)}${twig(596, 96, 194, 150)}${twig(580, 116, 176, 130)}${fruit(118, 94, 1)}${fruit(168, 104, 0.72)}${fruit(486, 96, 0.94)}<g fill="#e23b2e"><circle cx="62" cy="92" r="9"/><circle cx="78" cy="102" r="8"/><circle cx="536" cy="94" r="9"/><circle cx="520" cy="106" r="8"/></g></svg>`;
