// Schnee, Konfetti, Taler und fliegende Reaktionen auf einem gemeinsamen Canvas über der Seite.
const canvas = document.getElementById("sky"), g = canvas.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let bits = [], flakes = [], raf = 0, w = 0, h = 0, snowing = 1, before = 0;

function resize() {
  const d = Math.min(devicePixelRatio || 1, 2);
  w = innerWidth; h = innerHeight;
  canvas.width = w * d; canvas.height = h * d;
  g.setTransform(d, 0, 0, d, 0, 0);
  flakes = Array.from({ length: Math.min(90, Math.round((w * h) / 9000)) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.4, s: Math.random() * 6 }));
}
addEventListener("resize", resize);
resize();

export function snow(level) { snowing = calm.matches ? 0 : level; run(); }
function run() { if (!raf) { before = performance.now(); raf = requestAnimationFrame(frame); } }

const COLORS = ["#e23b2e", "#ffffff", "#2f8f5b", "#ffc83d", "#9fd4ff"];
export function confetti(n = 90, x = 0.5, y = 0.35, coins = 0) {
  if (calm.matches) return;
  for (let i = 0; i < n + coins; i++) {
    const a = Math.random() * 6.3, v = 3 + Math.random() * 9;
    bits.push({ x: x * w, y: y * h, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, r: 3 + Math.random() * 4, a, va: (Math.random() - 0.5) * 0.4, life: 1, c: COLORS[i % 5], coin: i >= n });
  }
  run();
}
let fountain = 0;
export function erupt() { // Vesuv: Fontäne aus dem Krater
  if (calm.matches) return;
  const end = performance.now() + 4200;
  clearInterval(fountain);
  fountain = setInterval(() => {
    if (performance.now() > end) return clearInterval(fountain);
    for (let i = 0; i < 7; i++) bits.push({ x: w / 2 + (Math.random() - 0.5) * 26, y: h - Math.min(w * 0.42, h * 0.42), vx: (Math.random() - 0.5) * 9, vy: -9 - Math.random() * h * 0.011, r: 3 + Math.random() * 5, a: 0, va: (Math.random() - 0.5) * 0.5, life: 1.5, c: COLORS[Math.floor(Math.random() * 5)], coin: Math.random() < 0.3 });
    run();
  }, 40);
}

function frame(now) {
  raf = 0;
  const dt = Math.min((now - before) / 16.7, 3);
  before = now;
  g.clearRect(0, 0, w, h);
  if (snowing) {
    g.fillStyle = "#fff";
    g.globalAlpha = 0.75;
    for (const f of flakes.slice(0, Math.ceil(flakes.length * snowing))) {
      f.y += (0.35 + f.r * 0.32) * dt;
      f.x += Math.sin(now / 1400 + f.s) * 0.35 * dt;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      g.beginPath(); g.arc(f.x, f.y, f.r, 0, 7); g.fill();
    }
  }
  for (const b of bits) {
    b.vy += 0.22 * dt; b.vx *= 0.99;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; b.life -= 0.009 * dt;
    g.globalAlpha = Math.max(0, Math.min(1, b.life * 3));
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.a);
    if (b.coin) {
      g.scale(Math.cos(b.a * 2), 1);
      g.fillStyle = "#d9971b"; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
      g.fillStyle = "#ffd65c"; g.beginPath(); g.arc(0, 0, 6.5, 0, 7); g.fill();
    } else { g.fillStyle = b.c; g.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); }
    g.restore();
  }
  g.globalAlpha = 1;
  bits = bits.filter((b) => b.life > 0 && b.y < h + 30);
  if ((snowing || bits.length) && document.visibilityState === "visible") raf = requestAnimationFrame(frame);
}
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && run());
