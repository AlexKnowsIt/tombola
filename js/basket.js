// Der Panariello: Weidenkorb mit nummerierten Holzscheiben, kleine Physik auf Canvas.
const W = 300, H = 230, R = 13.5, MAX = 26;
// Innenraum als Trapez: unten bauchig, oben eng
const TOP = 58, BOTTOM = 208, X1 = 92, X2 = 208, B1 = 48, B2 = 252;
const len = Math.hypot(X1 - B1, BOTTOM - TOP);
const NX = (BOTTOM - TOP) / len, NY = (X1 - B1) / len;

function weave(g, inside) { // Flechtwerk
  g.save();
  g.beginPath();
  g.moveTo(X1 - 12, TOP - 12); g.lineTo(X2 + 12, TOP - 12); g.lineTo(B2 + 16, BOTTOM + 4);
  g.quadraticCurveTo(150, BOTTOM + 34, B1 - 16, BOTTOM + 4);
  g.closePath();
  g.clip();
  g.fillStyle = inside ? "#3a1f10" : "#8a5426";
  g.fillRect(0, 0, W, H);
  for (let y = TOP - 14, r = 0; y < H + 6; y += 9, r++) {
    for (let x = -4 + (r % 2) * 11; x < W; x += 22) {
      const l = g.createLinearGradient(0, y, 0, y + 10);
      l.addColorStop(0, inside ? "#5b3419" : "#e0a35c");
      l.addColorStop(1, inside ? "#2b160a" : "#a8682f");
      g.fillStyle = l;
      g.beginPath();
      g.ellipse(x, y + 5, 12.5, 5.2, 0, 0, 7);
      g.fill();
    }
  }
  g.restore();
}
function sheet(scale, paint) {
  const c = document.createElement("canvas");
  c.width = W * scale;
  c.height = H * scale;
  const g = c.getContext("2d");
  g.scale(scale, scale);
  paint(g);
  return c;
}

export function createBasket(canvas, { onHit = () => {}, onPull }) {
  const g = canvas.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let scale = 1, back, front, discs = [], fly = null, raf = 0, quiet = 0, tilt = 0, off = { x: 0, y: 0 }, grab = null, shaken = 0, dead = false, count = 0;

  function resize() {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3);
    if (!box.width) return;
    canvas.width = box.width * dpr;
    canvas.height = box.height * dpr;
    scale = Math.min(canvas.width / W, canvas.height / H);
    back = sheet(scale, (g) => weave(g, true));
    front = sheet(scale, (g) => {
      weave(g, false);
      g.globalCompositeOperation = "destination-out"; // Fenster, durch das man die Scheiben sieht
      g.beginPath();
      g.moveTo(X1 + 8, TOP + 14); g.lineTo(X2 - 8, TOP + 14); g.lineTo(B2 - 22, 168);
      g.quadraticCurveTo(150, 196, B1 + 22, 168);
      g.closePath();
      g.fill();
      g.globalCompositeOperation = "source-over";
      g.lineWidth = 5; g.strokeStyle = "#6b3d18"; g.stroke();
      g.lineWidth = 2; g.strokeStyle = "#efbd7c"; g.stroke();
      const rim = g.createLinearGradient(0, TOP - 22, 0, TOP);
      rim.addColorStop(0, "#f0bd7a"); rim.addColorStop(1, "#8f5626");
      g.fillStyle = rim;
      g.beginPath(); g.roundRect(X1 - 18, TOP - 20, X2 - X1 + 36, 17, 8); g.fill();
    });
    wake();
  }

  const spawn = (n) => ({ n, x: 110 + Math.random() * 80, y: 75 + Math.random() * 90, vx: 0, vy: 0, a: Math.random() * 6, va: 0 });
  function setNumbers(left) {
    count = left.length;
    discs = discs.filter((d) => left.includes(d.n));
    for (const n of left) {
      if (discs.length >= Math.min(MAX, left.length)) break;
      if (!discs.some((d) => d.n === n)) discs.push(spawn(n));
    }
    wake();
  }
  function wake() { quiet = 0; if (!raf && !dead) raf = requestAnimationFrame(frame); }
  function kick(p = 1) {
    for (const d of discs) { d.vx += (Math.random() - 0.5) * 9 * p; d.vy -= Math.random() * 9 * p; d.va += (Math.random() - 0.5) * 0.6; }
    wake();
  }

  function step() {
    let moving = 0;
    for (const d of discs) {
      d.vy += 0.42;
      d.vx *= 0.992; d.vy *= 0.992; d.va *= 0.96;
      d.x += d.vx; d.y += d.vy; d.a += d.va;
    }
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) {
        const a = discs[i], b = discs[j], dx = b.x - a.x, dy = b.y - a.y, dd = dx * dx + dy * dy;
        if (dd >= 4 * R * R || !dd) continue;
        const l = Math.sqrt(dd), nx = dx / l, ny = dy / l, push = (2 * R - l) / 2;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        const v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (v > 0) {
          a.vx -= nx * v * 0.62; a.vy -= ny * v * 0.62; b.vx += nx * v * 0.62; b.vy += ny * v * 0.62;
          if (v > 2.5) onHit(Math.min(v / 9, 1));
        }
      }
      for (const d of discs) {
        const wall = (nx, ny, gap) => { // gap: Abstand der Wand zum Mittelpunkt, negativ = drin
          if (gap >= R) return;
          d.x += nx * (R - gap); d.y += ny * (R - gap);
          const v = d.vx * nx + d.vy * ny;
          if (v < 0) {
            d.vx -= nx * v * 1.35; d.vy -= ny * v * 1.35;
            d.vx *= 0.97; d.va = d.vx * 0.05;
            if (v < -3) onHit(Math.min(-v / 9, 1));
          }
        };
        wall(0, -1, BOTTOM - d.y);
        wall(0, 1, d.y - TOP);
        wall(NX, NY, (d.x - B1) * NX + (d.y - BOTTOM) * NY);
        wall(-NX, NY, (B2 - d.x) * NX + (d.y - BOTTOM) * NY);
      }
    }
    for (const d of discs) moving = Math.max(moving, Math.abs(d.vx) + Math.abs(d.vy));
    return moving;
  }

  function disc(n, x, y, r, a) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const w = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
    w.addColorStop(0, "#fff0cf"); w.addColorStop(0.75, "#ecc68c"); w.addColorStop(1, "#b57f42");
    g.fillStyle = w;
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.strokeStyle = "#a92a22"; g.lineWidth = r * 0.07;
    g.beginPath(); g.arc(0, 0, r * 0.78, 0, 7); g.stroke();
    if (n) {
      g.fillStyle = "#7d1712";
      g.font = `${r * 0.92}px Alfa, serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(n, 0, r * 0.06);
    }
    g.restore();
  }

  function frame() {
    raf = 0;
    if (dead) return;
    if (!back) return resize();
    const moving = step();
    off.x += ((grab ? grab.dx : 0) - off.x) * 0.3;
    off.y += ((grab ? grab.dy : 0) - off.y) * 0.3;
    tilt = off.x * 0.004;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.translate(canvas.width / 2, canvas.height - H * scale / 2);
    g.scale(scale, scale);
    g.translate(off.x, off.y);
    g.rotate(tilt);
    g.translate(-W / 2, -H / 2);
    g.drawImage(back, 0, 0, W, H);
    for (const d of discs) disc(d.n, d.x, d.y, R, d.a);
    if (fly) {
      fly.t += 0.05;
      const e = fly.t;
      disc(0, 150 + Math.sin(e * 3) * 10, TOP - 10 - e * 90, R * (1 + e * 0.9), e * 9);
      if (e > 1) fly = null;
    }
    g.drawImage(front, 0, 0, W, H);
    quiet = moving < 0.9 && !grab && !fly && Math.abs(off.x) + Math.abs(off.y) < 0.5 ? quiet + 1 : 0;
    if (quiet < 40) raf = requestAnimationFrame(frame);
  }

  // Halten und schütteln, loslassen zieht. Ein kurzer Tipp schüttelt von allein.
  function pull() {
    shaken = 0;
    if (!onPull || !count) return;
    fly = { t: 0 };
    wake();
    setTimeout(() => !dead && onPull(), calm ? 0 : 280);
  }
  const down = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    grab = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, lx: e.clientX, ly: e.clientY };
    shaken = 0;
    kick(0.5);
  };
  const move = (e) => {
    if (!grab) return;
    const f = W / canvas.getBoundingClientRect().width, vx = (e.clientX - grab.lx) * f, vy = (e.clientY - grab.ly) * f;
    grab.lx = e.clientX; grab.ly = e.clientY;
    grab.dx = Math.max(-34, Math.min(34, (e.clientX - grab.x) * f * 0.5));
    grab.dy = Math.max(-20, Math.min(10, (e.clientY - grab.y) * f * 0.5));
    shaken += Math.abs(vx) + Math.abs(vy);
    for (const d of discs) { d.vx -= vx * (0.1 + Math.random() * 0.12); d.vy -= vy * (0.1 + Math.random() * 0.12) + Math.random() * Math.min(Math.abs(vx) * 0.12, 2); }
    wake();
  };
  const up = () => {
    if (!grab) return;
    grab = null;
    if (shaken > 60) pull();
    else auto();
  };
  function auto() {
    if (calm) return pull();
    [0, 130, 260, 390].forEach((t) => setTimeout(() => !dead && kick(1), t));
    setTimeout(() => !dead && pull(), 560);
  }
  const key = (e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); auto(); } };
  // Handy schütteln
  let still;
  const motion = (e) => {
    const a = e.acceleration;
    if (!a || Math.abs(a.x) + Math.abs(a.y) + Math.abs(a.z) < 14) return;
    kick(0.7);
    clearTimeout(still);
    still = setTimeout(() => onPull && !dead && pull(), 450);
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", () => (grab = null));
  canvas.addEventListener("keydown", key);
  if (onPull) addEventListener("devicemotion", motion);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  document.fonts.ready.then(wake);
  return {
    setNumbers, kick,
    pop() { kick(1); fly = { t: 0 }; wake(); },
    destroy() { dead = true; ro.disconnect(); cancelAnimationFrame(raf); clearTimeout(still); removeEventListener("devicemotion", motion); },
  };
}
