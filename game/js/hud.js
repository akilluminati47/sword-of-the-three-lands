// HUD: hearts, sigils, compass, banners, prompts, combo counter, boss bar, letterbox, title cards.
// (All sound lives in audio.js as rendered samples.)
const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// little pixel icons for the item slots
const ICON = {
  sword: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path d="M13 1h2v2l-7 7-2-2z" fill="#dfe6f0"/><path d="M13 1h2v2l-1 1-2-2z" fill="#fff"/><path d="M4 8l4 4-1 1-4-4z" fill="#e0a83a"/><path d="M4 11l1 1-3 3-1-1z" fill="#8c1d12"/><rect x="1" y="14" width="1" height="1" fill="#e0a83a"/></svg>`,
  chain: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path d="M2 10h7v3H2z" fill="#5a5a66"/><path d="M3 13h2v2H3z" fill="#8a4a20"/><path d="M9 10h2v3H9z" fill="#e0a83a"/><path d="M11 11l2-2 1 1-2 2zM11 12l2 2-1 1-2-2z" fill="#cfd6e0"/><path d="M12 3h1v1h-1zM10 5h1v1h-1zM8 7h1v1H8zM13 1h2v2h-1z" fill="#9a9aa8"/><path d="M4 8h3v2H4z" fill="#7a7a86"/></svg>`,
  bow: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path d="M3 1c7 2 10 5 12 12l-1 1C12 7 9 4 2 2z" fill="#8a4a20"/><path d="M3 1l11 12" stroke="#eee" stroke-width=".6"/><path d="M2 14L13 3" stroke="#c8b08a" stroke-width="1.2"/><path d="M13 3l1-2 1 1-2 1z" fill="#cfd6e0"/><path d="M2 14l1-3 1 1zM2 14l3-1-1-1z" fill="#d83a2a"/></svg>`,
};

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
    [...box.children].forEach((h, i) => {
      h.classList.toggle('empty', n < i + 0.5);
      h.classList.toggle('half', n >= i + 0.5 && n < i + 1);
    });
    box.classList.toggle('low', n <= 1);
  }

  bossBar(show, name, frac) {
    $('bossbar').classList.toggle('hidden', !show);
    if (name) $('bossname').textContent = name;
    if (frac !== undefined) $('bossfill').style.width = `${Math.max(0, frac) * 100}%`;
  }

  // hold-to-pick item wheel: square slots, the picked one glows
  wheel(on, items, sel, angs = []) {
    const w = $('wheel');
    w.classList.toggle('on', on);
    if (!on || !items) return;
    if (w.children.length !== items.length) {
      w.innerHTML = '';
      for (const it of items) {
        const d = document.createElement('div');
        d.className = 'slot';
        d.innerHTML = `${ICON[it.key]}<span>${it.locked ? '?' : it.name}</span>`;
        w.appendChild(d);
      }
    }
    [...w.children].forEach((d, i) => {
      const a = angs[i] ?? 0;
      d.style.setProperty('--x', `${Math.round(Math.cos(a) * 130)}px`);
      d.style.setProperty('--y', `${Math.round(-Math.sin(a) * 110)}px`);
      d.classList.toggle('sel', i === sel);
      d.classList.toggle('locked', !!items[i].locked);
      d.querySelector('span').textContent = items[i].locked ? '?' : items[i].name;
    });
  }

  keys(n) { $('keys').textContent = n ? `KEY x${n}` : ''; }

  item(key) { if (this.itemKey !== key) { this.itemKey = key; $('item').innerHTML = ICON[key] || ''; } }

  cross(on, hot, gold) {
    const c = $('cross');
    c.classList.toggle('on', on);
    c.classList.toggle('hot', !!hot);
    c.classList.toggle('gold', !!gold);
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
