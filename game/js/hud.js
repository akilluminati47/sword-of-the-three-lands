// HUD: hearts, sigils, compass, banners, prompts, combo counter, boss bar, letterbox, title cards.
// (All sound lives in audio.js as rendered samples.)
const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// little pixel icons for the item slots
// item icons: rendered from the game's own models (render_icons.py)
const img = (n) => `<img src="assets/icons/${n}.png" alt="">`;
const ICON = { sword: img('sword'), legend: img('legend'), bow: img('bow'), chain: img('chain') };

// buttons: text written "E / A" (keyboard / pad, either order, any number) shows only the ones for what the
// player is using right now
const KB = new Set(['E', 'F', 'SHIFT', 'Q', 'K', 'J', 'R', 'T', 'TAB', 'SPACE', 'ESC', 'ENTER', 'C', 'L', 'P', 'CLICK', 'WASD', 'MOUSE']);
const PAD = new Set(['A', 'B', 'X', 'Y', 'LT', 'RT', 'LB', 'RB', 'START', '▼', '◀', '▲', '▶', 'L3', 'R3']);
export const DEV = { mode: 'kb' };
export function devText(s) {
  if (!s) return s;
  return String(s).replace(/([A-Z▼◀▲▶][A-Z0-9▼◀▲▶]*)((?: \/ [A-Z▼◀▲▶][A-Z0-9▼◀▲▶]*)+)/g, (all) => {
    const toks = all.split(' / '), want = DEV.mode === 'pad' ? PAD : KB;
    if (!toks.some((t) => KB.has(t) || PAD.has(t))) return all;
    const keep = toks.filter((t) => want.has(t));
    return keep.length ? keep.join(' / ') : all;
  });
}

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

  banner(title, sub = '') { this.fade('banner', `${this.plate(title) || title}<small>${devText(sub)}</small>`, 2800); }
  toast(msg) { this.fade('toast', devText(msg), 1800); }
  letterbox(on) { $('lb').classList.toggle('on', on); }
  card(title, sub = '') { this.fade('card', `${this.plate(title) || title}<small>${devText(sub)}</small>`, 3200); }

  prompt(text) {
    const k = DEV.mode + text;
    if (this.p === k) return;
    this.p = k;
    $('prompt').textContent = devText(text);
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
    $('wheeljars').classList.toggle('on', on && !!this.jarList?.length);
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

  // small keys and the boss key, under the compass
  keys(n, boss = this.bossKey) {
    this.bossKey = boss;
    $('keys').innerHTML = (n ? `KEY x${n}` : '') + (boss ? '<i class="bk"></i>BOSS KEY' : '');
  }

  // the purse: gems; the count pops when it goes up
  coins(n) {
    const e = $('coins');
    if (+e.textContent < n) { e.parentElement.classList.remove('pop'); void e.offsetWidth; e.parentElement.classList.add('pop'); }
    e.textContent = n;
  }

  // the jars: empty, purple potion, a scooped stinker, a fish, a fairy. They show in the item wheel, as 3D jars
  jars(list) {
    this.jarList = list.slice();
    const NAME = { empty: 'EMPTY', potion: 'POTION', poop: 'STINKER', fish: 'FISH', pixie: 'FAIRY' };
    $('wheeljars').innerHTML = this.jarList.map((j) => `<div class="wj">${this.jarIcons?.[j] ? `<img src="${this.jarIcons[j]}" alt="">` : ''}<span>${NAME[j] || ''}</span></div>`).join('');
  }

  icon(key) { return (key === 'sword' && this.legend ? ICON.legend : ICON[key]) || ''; }
  item(key) { const k = key + this.legend; if (this.itemKey !== k) { this.itemKey = k; $('item').innerHTML = this.icon(key); } }

  cross(on, hot, gold) {
    const c = $('cross');
    c.classList.toggle('on', on);
    c.classList.toggle('hot', !!hot);
    c.classList.toggle('gold', !!gold);
  }

  // the hit counter: 3D digits (build_labels.py) over a 3D HITS
  combo(n) {
    const c = $('combo');
    if (n < 2) { c.style.opacity = 0; return; }
    const d = (ch) => `<img src="assets/labels/${ch}.png" alt="${ch}">`;
    c.innerHTML = `<span class="num">${[...String(n)].map(d).join('')}</span><img class="hits" src="assets/labels/hits.png" alt="HITS">`;
    c.style.opacity = 1;
    c.classList.remove('pop');
    void c.offsetWidth;
    c.classList.add('pop');
  }
}
