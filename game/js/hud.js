// HUD: hearts, sigils, compass, banners, prompts, combo counter, boss bar, letterbox, title cards.
// (All sound lives in audio.js as rendered samples.)
const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export class Hud {
  constructor(biomes) {
    this.el = $('hud');
    this.sig = biomes.map((b) => {
      const d = document.createElement('div');
      d.className = 'sig';
      d.style.color = hex(b.color);
      $('sigils').appendChild(d);
      return d;
    });
    this.marks = [...biomes.map((b) => hex(b.color)), '#ffffff'].map((c) => {
      const m = document.createElement('div');
      m.className = 'm';
      m.style.background = c;
      $('compass').appendChild(m);
      return m;
    });
    this.timers = {};
  }

  show(on) { this.el.classList.toggle('hidden', !on); }
  setSigil(k, on) { this.sig[k].classList.toggle('on', on); }

  fade(id, html, ms) {
    const e = $(id);
    e.innerHTML = html;
    e.style.opacity = 1;
    clearTimeout(this.timers[id]);
    this.timers[id] = setTimeout(() => { e.style.opacity = 0; }, ms);
  }

  banner(title, sub = '') { this.fade('banner', `${title}<small>${sub}</small>`, 2800); }
  toast(msg) { this.fade('toast', msg, 1800); }
  letterbox(on) { $('lb').classList.toggle('on', on); }
  card(title, sub = '') { this.fade('card', `${title}<small>${sub}</small>`, 3200); }

  prompt(text) {
    if (this.p === text) return;
    this.p = text;
    $('prompt').textContent = text;
  }

  time(sec) {
    const s = Math.floor(sec);
    const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (t !== this.t) { this.t = t; $('time').textContent = t; }
  }

  // list: [{rel (radians, + = left), on}] in marker order
  compass(list) {
    list.forEach((it, i) => {
      const m = this.marks[i];
      if (!it.on) { m.style.display = 'none'; return; }
      const f = Math.max(-1, Math.min(1, -it.rel / (Math.PI / 2)));
      m.style.display = 'block';
      m.style.left = `${50 + f * 48}%`;
      m.style.opacity = Math.abs(it.rel) > Math.PI / 2 ? 0.35 : 1;
    });
  }

  flash(id = 'flash', dur = 1.6) {
    const f = $(id);
    f.style.transition = 'none';
    f.style.opacity = 1;
    requestAnimationFrame(() => { f.style.transition = `opacity ${dur}s`; f.style.opacity = 0; });
  }

  hearts(n, max) {
    const box = $('hearts');
    if (box.children.length !== max) {
      box.innerHTML = '';
      for (let i = 0; i < max; i++) { const h = document.createElement('div'); h.className = 'heart'; box.appendChild(h); }
    }
    [...box.children].forEach((h, i) => h.classList.toggle('empty', i >= n));
    box.classList.toggle('low', n <= 2);
  }

  bossBar(show, name, frac) {
    $('bossbar').classList.toggle('hidden', !show);
    if (name) $('bossname').textContent = name;
    if (frac !== undefined) $('bossfill').style.width = `${Math.max(0, frac) * 100}%`;
  }

  combo(n) {
    const c = $('combo');
    if (n < 2) { c.style.opacity = 0; return; }
    c.innerHTML = `${n}<small>HITS</small>`;
    c.style.opacity = 1;
    c.classList.remove('pop');
    void c.offsetWidth;
    c.classList.add('pop');
  }
}
