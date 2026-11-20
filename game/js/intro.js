// The opening: brown specks swirl in out of the dark and settle into a swirly emblem (the island's
// least noble landmark), the title fades in, the sword from the stone drops and sticks in it with a
// splat and a flash, and the island fades in behind. Drawn 240 px tall (as wide as the window's shape
// needs), scaled up chunky.
const H = 240, CY = 104, SW = 0.72;
let W = 320, CX = 160;
const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

// the emblem: three stacked, rounded tiers with a curl on top, shaded like a little sculpture
function drawEmblem(c, x, y) {
  const tier = (dx, dy, rx, ry) => {
    c.fillStyle = '#2a1608';   // outline
    c.beginPath(); c.ellipse(x + dx, y + dy, rx + 2, ry + 2, 0, 0, Math.PI * 2); c.fill();
    const g = c.createLinearGradient(0, y + dy - ry, 0, y + dy + ry);
    g.addColorStop(0, '#a8703c'); g.addColorStop(0.45, '#7a4a22'); g.addColorStop(1, '#4a2a10');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x + dx, y + dy, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255, 226, 170, 0.45)';   // a glossy highlight up and left
    c.beginPath(); c.ellipse(x + dx - rx * 0.35, y + dy - ry * 0.45, rx * 0.32, ry * 0.22, -0.2, 0, Math.PI * 2); c.fill();
  };
  tier(0, 30, 46, 15);
  tier(2, 12, 35, 13);
  tier(-1, -4, 24, 11);
  // the curl
  c.fillStyle = '#2a1608';
  c.beginPath(); c.moveTo(x - 12, y - 10); c.quadraticCurveTo(x - 4, y - 34, x + 12, y - 30); c.quadraticCurveTo(x + 4, y - 22, x + 8, y - 10); c.closePath(); c.fill();
  c.fillStyle = '#8a5428';
  c.beginPath(); c.moveTo(x - 9, y - 11); c.quadraticCurveTo(x - 3, y - 31, x + 9, y - 28); c.quadraticCurveTo(x + 2, y - 21, x + 5, y - 11); c.closePath(); c.fill();
}

export class Intro {
  constructor(canvas, sfx, music) {
    Object.assign(this, { canvas, sfx, music });
    this.layout();
    addEventListener('resize', () => this.layout());
    this.sword = new Image();
    this.sword.src = 'assets/icons/legend.png';
    this.splats = [];
    this.t = -1;
    this.done = false;
  }

  // match the window's shape so nothing stretches; the emblem and its specks are drawn for that width
  layout() {
    W = Math.max(240, Math.round(H * innerWidth / Math.max(1, innerHeight)));
    CX = Math.round(W / 2);
    const canvas = this.canvas;
    canvas.width = W; canvas.height = H;
    this.c = canvas.getContext('2d');
    this.c.imageSmoothingEnabled = false;
    this.gc = null;
    // the finished emblem, drawn once; the specks take its colours
    this.em = document.createElement('canvas');
    this.em.width = W; this.em.height = H;
    const e = this.em.getContext('2d');
    drawEmblem(e, CX, CY);
    const px = e.getImageData(0, 0, W, H).data;
    this.specks = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4;
      if (px[i + 3] < 200) continue;
      const a = Math.random() * Math.PI * 2, r = 170 + Math.random() * 120;
      this.specks.push({ tx: x, ty: y, a, r, delay: Math.random() * 0.9 + (Math.hypot(x - CX, y - CY) / 60) * 0.25, col: `rgb(${px[i]},${px[i + 1]},${px[i + 2]})` });
    }
    if (this.t >= 0) this.draw();
  }

  start() { this.t = 0; this.beat = 0; this.done = false; this.sfx('wind', { rate: 1.7, vol: 0.5 }); }

  // straight to the end: emblem, sword in, island showing
  skip() {
    if (this.t < 0) this.t = 0;
    this.t = Math.max(this.t, 6.2);
    this.beat = 9;
    this.reveal?.();
    this.menu?.();
  }

  update(dt) {
    if (this.t < 0) { this.draw(); return; }
    const t0 = this.t;
    this.t += dt;
    const t = this.t, at = (s) => t0 < s && t >= s;
    if (at(1.2)) this.sfx('whoosh', { rate: 0.6, vol: 0.8 });
    if (at(2.15)) { this.sfx('splat', { rate: 0.55 }); this.sfx('bonk', { rate: 0.5, vol: 0.6 }); }
    if (at(2.5)) this.sfx('lting', { rate: 0.9, vol: 0.7 });
    if (at(2.7)) this.title?.();
    if (at(3.7)) this.sfx('whoosh', { rate: 1.2 });
    if (at(4.0)) {   // it sticks
      this.sfx('splat', { rate: 0.8 }); this.sfx('slam', { vol: 0.8 }); this.sfx('sword', { vol: 0.8 });
      for (let i = 0; i < 26; i++) { const a = -Math.PI * Math.random(); this.splats.push({ x: CX + 4, y: CY - 12, vx: Math.cos(a) * (30 + Math.random() * 60), vy: Math.sin(a) * (40 + Math.random() * 60), life: 0.8 }); }
    }
    if (at(4.25)) { this.reveal?.(); this.music?.(); }
    if (at(5.4)) this.menu?.();
    if (t > 5.4) this.done = true;
    for (const s of this.splats) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 220 * dt; s.life -= dt; }
    this.splats = this.splats.filter((s) => s.life > 0);
    this.draw();
  }

  draw() {
    const c = this.c, t = Math.max(0, this.t);
    c.clearRect(0, 0, W, H);
    // the dark, until the island fades in behind
    const dark = this.t < 0 ? 1 : 1 - ease((t - 4.25) / 1.1);
    if (dark > 0) { c.fillStyle = `rgba(0,0,0,${dark})`; c.fillRect(0, 0, W, H); }
    if (this.t < 0) return;
    const shake = t > 4 && t < 4.35 ? (Math.random() - 0.5) * 6 * (4.35 - t) / 0.35 : 0;
    c.save();
    c.translate(shake, shake * 0.6);
    // specks swirling in
    if (t < 2.4) {
      for (const s of this.specks) {
        const k = ease((t - s.delay) / 1.15);
        if (k <= 0) continue;
        const ang = s.a + (1 - k) * 2.6, rr = s.r * (1 - k);
        const x = s.tx + Math.cos(ang) * rr, y = s.ty + Math.sin(ang) * rr * 0.7;
        c.fillStyle = s.col;
        c.fillRect(x | 0, y | 0, 2, 2);
      }
    }
    // the finished emblem (with a soft shadow once the island shows)
    if (t >= 2.1) {
      c.globalAlpha = Math.min(1, (t - 2.1) / 0.3);
      if (dark < 1) { c.globalAlpha *= 0.35 * (1 - dark); c.filter = 'blur(2px)'; c.drawImage(this.em, 3, 4); c.filter = 'none'; c.globalAlpha = Math.min(1, (t - 2.1) / 0.3); }
      c.drawImage(this.em, 0, 0);
      c.globalAlpha = 1;
      // a glint across it
      if (t > 2.45 && t < 3.0) {   // only on the emblem itself
        const gx = CX - 60 + (t - 2.45) / 0.55 * 140;
        this.gc ||= Object.assign(document.createElement('canvas'), { width: W, height: H });
        const g = this.gc.getContext('2d');
        g.clearRect(0, 0, W, H);
        g.globalCompositeOperation = 'source-over';
        g.drawImage(this.em, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = 'rgba(255, 250, 220, 0.6)';
        g.beginPath(); g.moveTo(gx, CY - 40); g.lineTo(gx + 10, CY - 40); g.lineTo(gx - 20, CY + 50); g.lineTo(gx - 30, CY + 50); g.fill();
        c.drawImage(this.gc, 0, 0);
      }
    }
    // the sword from the stone drops and sticks in the top
    if (t >= 3.7 && this.sword.complete && this.sword.naturalWidth) {
      // the icon lies on the diagonal (tip up-right); turned 135 degrees the tip points down, 57 px
      // below the image's middle: put the middle so the tip sinks into the top tier
      const s = SW, stuckY = CY - 12 - 57 * s, f = Math.min(1, (t - 3.7) / 0.3);
      c.save();
      c.translate(CX + 4, -120 + (stuckY + 120) * f * f);
      c.rotate(Math.PI * 0.75);
      c.drawImage(this.sword, -48 * s, -48 * s, 96 * s, 96 * s);
      c.restore();
    }
    // stink lines, once it has settled in the light
    if (t > 4.6) {
      c.strokeStyle = `rgba(190, 210, 150, ${Math.min(0.7, (t - 4.6) * 0.8)})`;
      c.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        for (let y = 0; y < 26; y += 2) {
          const x = CX + i * 26 + Math.sin(y * 0.35 + t * 4 + i) * 3;
          if (y === 0) c.moveTo(x, CY - 34 - y); else c.lineTo(x, CY - 34 - y);
        }
        c.stroke();
      }
    }
    for (const s of this.splats) { c.fillStyle = '#6a3e1c'; c.fillRect(s.x | 0, s.y | 0, 3, 3); }
    c.restore();
    // the flash when it sticks
    if (t > 4.0 && t < 4.5) { c.fillStyle = `rgba(255,255,255,${1 - (t - 4.0) / 0.5})`; c.fillRect(0, 0, W, H); }
  }
}
