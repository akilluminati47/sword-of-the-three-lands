// HUD: hearts, sigils, compass, banners, prompts, combo counter, boss bar, letterbox, title cards.
// (All sound lives in audio.js as rendered samples.)
const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// little pixel icons for the item slots
// item icons: rendered from the game's own models (render_icons.py)
const img = (n) => `<img src="assets/icons/${n}.png" alt="">`;
const ICON = { sword: img('sword'), legend: img('legend'), bow: img('bow'), chain: img('chain') };

export class Hud {
  constructor(biomes) {
    this.el = $('hud');
    fetch('assets/labels/labels.json').then((r) => r.json()).then((j) => {
      this.plates = new Set(Object.keys(j));
      for (const k of this.plates) new Image().src = `assets/labels/${k}.png`;   // warm the cache
    }).catch(() => {});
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

  // place and boss names come as 3D name plates (build_labels.py) when there is one
  plate(title) {
    const slug = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return this.plates?.has(slug) ? `<img class="plate" src="assets/labels/${slug}.png" alt="${title}">` : '';
  }

  banner(title, sub = '') { this.fade('banner', `${this.plate(title) || title}<small>${sub}</small>`, 2800); }
  toast(msg) { this.fade('toast', msg, 1800); }
  letterbox(on) { $('lb').classList.toggle('on', on); }
  card(title, sub = '') { this.fade('card', `${this.plate(title) || title}<small>${sub}</small>`, 3200); }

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
    if (name && name !== this.bossN) { this.bossN = name; $('bossname').innerHTML = this.plate(name) || name; }
    if (frac !== undefined) $('bossfill').style.width = `${Math.max(0, frac) * 100}%`;
  }

  // hold-to-pick item wheel: square slots, the picked one glows
  wheel(on, items, sel, angs = []) {
    const w = $('wheel');
    w.classList.toggle('on', on);
    if (!on || !items) return;
    const sig = items.map((it) => it.key + (it.locked ? '?' : '')).join() + this.legend;
    if (w.dataset.sig !== sig) {
      w.dataset.sig = sig;
      w.innerHTML = '';
      for (const it of items) {
        const d = document.createElement('div');
        d.className = 'slot';
        d.innerHTML = `${this.icon(it.key)}<span>${it.locked ? '?' : it.name}</span>`;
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

  mp(v, max, on) {
    const e = $('mp');
    e.classList.toggle('hidden', !on);
    const w = `${Math.round((v / max) * 100)}%`;
    if (e.firstChild.style.width !== w) e.firstChild.style.width = w;
  }

  keys(n) { $('keys').textContent = n ? `KEY x${n}` : ''; }

  coins(n) { $('coins').textContent = n; }

  // the merchant's jars: empty, purple potion, or a scooped stinker
  jars(list) { $('jars').innerHTML = list.map((j) => `<div class="jar ${j}"></div>`).join(''); }

  icon(key) { return (key === 'sword' && this.legend ? ICON.legend : ICON[key]) || ''; }
  item(key) { const k = key + this.legend; if (this.itemKey !== k) { this.itemKey = k; $('item').innerHTML = this.icon(key); } }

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
