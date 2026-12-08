// HUD: hearts, sigils, compass, banners, prompts, combo counter, boss bar, letterbox, title cards.
// (All sound lives in audio.js as rendered samples.)
const $ = (id) => document.getElementById(id);
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// little pixel icons for the item slots
// item icons: rendered from the game's own models (render_icons.py)
const img = (n) => `<img src="assets/icons/${n}.png" alt="">`;
const ICON = { sword: img('sword'), legend: img('legend'), bow: img('bow'), chain: img('chain'), hammer: img('hammer') };

// buttons: text written "E / A" (keyboard / pad, either order, any number) shows only the ones for what the
// player is using right now
const KB = new Set(['E', 'F', 'SHIFT', 'Q', 'K', 'J', 'R', 'T', 'TAB', 'SPACE', 'ESC', 'ENTER', 'C', 'L', 'P', 'CLICK', 'WASD', 'MOUSE']);
const PAD = new Set(['A', 'B', 'X', 'Y', 'LT', 'RT', 'LB', 'RB', 'START', 'SELECT', '▼', '◀', '▲', '▶', 'L3', 'R3']);
KB.add('M'); KB.add('N'); KB.add('O'); for (const k of ['UP', 'DOWN', 'LEFT', 'RIGHT']) KB.add(k);
// text is written with the default buttons; each names an action, which reads as the player's own key or button (binds.js)
const KB_ACT = { E: 'use', F: 'use', SHIFT: 'roll', Q: 'lock', K: 'tech', J: 'sword', T: 'tip', TAB: 'wheel', SPACE: 'jump', C: 'sneak', P: 'pause', M: 'map', N: 'light', O: 'ocarina', CLICK: 'sword' };
const PAD_ACT = { A: 'use', B: 'roll', X: 'sword', Y: 'jump', LT: 'lock', RT: 'tech', LB: 'wheel', RB: 'wheel', SELECT: 'map', '▼': 'boots', '◀': 'ocarina', '▲': 'light', '▶': 'tip', L3: 'sprint', R3: 'sneak' };
// the menu keys by name, for their pictures
const KB_CODE = { ESC: 'Escape', ENTER: 'Enter', UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight', SPACE: 'Space', TAB: 'Tab', SHIFT: 'ShiftLeft' };
// the pad's own d-pad and left stick (menus step with either, climbing takes the stick: never remapped)
// "UP / DOWN / DPUP / DPDOWN": arrow keys on a keyboard, the d-pad's pictures on a pad
const PAD_DIR = { DPUP: [12, '▲'], DPDOWN: [13, '▼'], DPLEFT: [14, '◀'], DPRIGHT: [15, '▶'] };
for (const k of [...Object.keys(PAD_DIR), 'LSTICK']) PAD.add(k);
// ic: the button's picture (icons.js) in place of its name
function bound(t, mode, ic = false) {
  if (mode === 'kb') {
    if (t === 'WASD') return moveLabel(ic).toUpperCase();
    if (KB_ACT[t]) return label(KB_ACT[t], t === 'CLICK' ? 'mouse' : 'key', ic).toUpperCase();
    if (ic && KB_CODE[t]) return keyIcon(KB_CODE[t]);
    if (ic && t === 'MOUSE') return mouseIcon('move');
    return t.length === 1 ? (ic ? keyIcon(`Key${t}`) : keyCaps(t)) : t;
  }
  if (PAD_ACT[t]) return label(PAD_ACT[t], 'pad', ic).toUpperCase();
  if (PAD_DIR[t]) return ic ? padIcon(PAD_DIR[t][0]) : PAD_DIR[t][1];
  if (t === 'LSTICK') return ic ? stickIcon('l') : 'L-STICK';
  return t === 'START' ? (ic ? padIcon(9) : padName(9).toUpperCase()) : t;
}
export const DEV = { mode: 'kb' };
// what a prompt asks the USE button for: the verb after the key ('E / A  TAKE IT' -> TAKE); touch.js labels the button with it
export const verbOf = (pr) => {
  const m = /^(E \/ A|SHIFT \/ B)\s+(.+)$/.exec(pr || '');
  if (!m) return null;
  const w = m[2].trim().split(/\s+/);
  return { key: m[1], verb: w[0] === 'GET' ? w.slice(0, 2).join(' ') : w[0] === 'THE' ? w[1] || 'USE' : w[0] };
};
// a prompt ('E / A  OPEN THE CHEST', parts joined by ' \u00b7 ', HOLD in front for a held button) read as Pip would put it:
// the line says what to do ("Open the chest."), the hint says what to press ("PRESS E", "TAP OPEN"); `say` sentence-cases
const KEYED = /^(HOLD\s+)?((?:[A-Z\u25bc\u25c0\u25b2\u25b6][A-Z0-9\u25bc\u25c0\u25b2\u25b6]*)(?: \/ [A-Z\u25bc\u25c0\u25b2\u25b6][A-Z0-9\u25bc\u25c0\u25b2\u25b6]*)+)\s{2,}(.+)$/;
export function promptParts(text, say = (s) => s, ic = false) {
  if (!text) return { line: '', hint: '' };
  const parts = String(text).split(/\s+\u00b7\s+/).map((p) => {
    const m = KEYED.exec(p.trim());
    return m ? { hold: !!m[1], key: m[2], act: m[3].trim() } : { act: p.trim() };
  });
  const acts = parts.map((p, i) => { const a = say(p.act); return i ? a.charAt(0).toLowerCase() + a.slice(1) : a; });
  let line = acts.length < 3 ? acts.join(' or ') : `${acts.slice(0, -1).join(', ')} or ${acts[acts.length - 1]}`;
  if (parts.every((p) => p.key) && !/[.!?]$/.test(line)) line += '.';
  const keyed = parts.filter((p) => p.key);
  if (!keyed.length) return { line, hint: '' };
  const lo = (s) => s.toLowerCase();
  if (DEV.mode !== 'touch') {
    const hint = keyed.length === 1 ? `${keyed[0].hold ? 'HOLD' : 'PRESS'} ${devText(keyed[0].key, ic)}`
      : keyed.map((p) => `${p.hold ? 'HOLD ' : ''}${devText(p.key, ic)} ${lo(p.act)}`).join(' \u00b7 ');
    return { line, hint };
  }
  // touch: the on-screen button by what it reads right now (USE wears the E / A verb, ROLL the B one)
  const v = verbOf(text);
  const btn = (p) => {
    const t = p.key.split(' / ');
    if (t.includes('A')) return p === parts[0] && v?.key === 'E / A' ? v.verb : 'USE';
    if (t.includes('B')) return p.act.split(/\s+/)[0];   // (the ROLL button wears its verb: TALK, KICK, DROP)
    return devText(p.key);
  };
  const tap = (hold) => (ic ? touchIcon(hold ? 'tap_hold' : 'tap') : hold ? 'HOLD' : 'TAP');   // (a finger, as a picture)
  if (keyed.length === 1) {
    const p = keyed[0], b = btn(p);
    return { line, hint: `${tap(p.hold)} ${b === 'RIDE' ? 'THE HORSE' : b}` };
  }
  const hint = keyed.map((p) => {
    const b = btn(p), a = lo(p.act), h = p.hold ? `${tap(true)} ` : '';
    return h + (a.startsWith(lo(b)) ? b : `${b} ${a}`);
  }).join(' \u00b7 ');
  return { line, hint };
}
// a key named in text by its QWERTY letter reads as what's printed on that key here (binds.js: AZERTY's Z for W...)
import { keyCap, label, moveLabel, padName, getPadKind, padIcon, stickIcon, keyIcon, mouseIcon, touchIcon } from './binds.js';
import { isIcon, iconImg, iconText, iconHTML } from './icons.js';
export { keyCap };
export const keyCaps = (s) => String(s).replace(/\bWASD\b/g, () => ['W', 'A', 'S', 'D'].map(keyCap).join('')).replace(/\b[A-Z]\b/g, (c) => keyCap(c));
// on touch, a pad button reads as the on-screen button that does the same (touch.js)
const TOUCH = { A: 'USE', B: 'ROLL', X: 'SWORD', Y: 'JUMP', LT: 'LOCK', RT: 'ITEM', LB: 'ITEMS', RB: 'ITEMS', START: 'PAUSE', SELECT: 'A TAP ON THE MAP','▼': 'BOOTS', '◀': 'SONG', '▲': 'LIGHT', '▶': 'TIP', L3: 'SPRINT', R3: 'SNEAK',
  DPUP: 'UP', DPDOWN: 'DOWN', DPLEFT: 'LEFT', DPRIGHT: 'RIGHT', LSTICK: 'UP / DOWN' };

// the 3D font (build_font3d.py): any text set in the logo's extruded gold, glyph by glyph. Size follows font-size.
let FONT = null;
fetch('assets/font3d/font3d.json').then((r) => r.json()).then((j) => { FONT = j; document.documentElement.style.setProperty('--atlasW', (j.w / j.h).toFixed(3)); }).catch(() => {});   // one atlas image for every glyph
const ENT = { '&middot;': '\u00b7', '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&#39;': "'" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function t3d(s) {
  if (s == null || s === '') return '';
  const str = String(s).replace(/&[a-z#0-9]+;/g, (e) => ENT[e] ?? e);
  if (!FONT) return iconHTML(str);
  let out = '';
  for (const ch of str) {
    if (ch === ' ') { out += '<i class="sp"></i>'; continue; }
    if (isIcon(ch)) { out += iconImg(ch); continue; }   // (a button picture)
    const g = FONT.g[ch.codePointAt(0)];   // [x, width] in the atlas
    out += g ? `<i class="g3" style="--w:${(g[1] / FONT.h).toFixed(3)};--x:${(g[0] / FONT.h).toFixed(3)}"></i>` : `<b class="g3t">${esc(ch)}</b>`;
  }
  return `<span class="t3d" aria-label="${esc(iconText(str))}">${out}</span>`;
}
export function devText(s, ic = false) {
  if (!s) return s;
  return String(s).replace(/([A-Z▼◀▲▶][A-Z0-9▼◀▲▶]*)((?: \/ [A-Z▼◀▲▶][A-Z0-9▼◀▲▶]*)+)/g, (all) => {
    const toks = all.split(' / '), want = DEV.mode === 'kb' ? KB : PAD;
    if (!toks.some((t) => KB.has(t) || PAD.has(t))) return all;
    const keep = toks.filter((t) => want.has(t)).map((t) => (DEV.mode === 'touch' ? TOUCH[t] || t : bound(t, DEV.mode, ic))).filter(Boolean);
    return keep.length ? [...new Set(keep.join(' / ').split(' / '))].join(' / ') : all;
  });
}

// the same with the buttons as pictures: what the HUD, menus and Pip's box draw (t3d, iconHTML)
export const devIcons = (s) => devText(s, true);
export { iconHTML, iconText };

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
    clearTimeout(this.timers[id]);
    if (id === 'banner' || id === 'card') {   // titles: in from dark, out by darkening and smearing (CSS)
      e.classList.remove('in', 'out');
      void e.offsetWidth;
      e.classList.add('in');
      this.timers[id] = setTimeout(() => e.classList.replace('in', 'out'), ms);
      return;
    }
    e.style.opacity = 1;
    this.timers[id] = setTimeout(() => { e.style.opacity = 0; }, ms);
  }

  // place and boss names come as 3D name plates (build_labels.py) when there is one
  plate(title) {
    const slug = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return this.plates?.has(slug) ? `<img class="plate" src="assets/labels/${slug}.png" alt="${title}">` : '';
  }

  banner(title, sub = '') { $('banner').classList.toggle('scene', document.body.classList.contains('cinema')); this.fade('banner', `${this.plate(title) || t3d(title)}<small>${t3d(devIcons(sub))}</small>`, 2800); }
  toast(msg) { this.fade('toast', t3d(devIcons(msg)), 1800); }
  letterbox(on) { $('lb').classList.toggle('on', on); document.body.classList.toggle('cinema', !!on); this.lbOn = !!on; }   // (cinema: the HUD steps out)
  card(title, sub = '') { this.fade('card', `${this.plate(title) || t3d(title)}<small>${t3d(devIcons(sub))}</small>`, 3200); }

  // the button prompt (and what it's about: `at`, a point Pip flies to); it reads in Pip's box at the bottom
  prompt(text, at = null) {
    this.promptRaw = text;   // (the touch buttons read what it asks for)
    this.promptAt = text ? at : null;
    const k = DEV.mode + getPadKind() + text;   // (another pad: its own button names)
    if (this.p === k) return;
    this.p = k;
    $('prompt').innerHTML = t3d(devIcons(text));
    // Pip's box: what to do as Pip would say it, and (small, in the corner, like TAP TO CONTINUE) what to press, as the
    // button's own picture
    const { line, hint } = promptParts(text, this.sayAction, true);
    $('ptext').textContent = line;
    $('phint').innerHTML = iconHTML(hint);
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

  // the race: the compass becomes the course, the start at the left, the line (a chequered flag) at the right; a gold
  // fill out to where you are, your marker, and one for each rider at theirs, a size up when they're close, so you see
  // them come up and drop behind as you pass. st: { me, riders: [{ f, c, near }] } (f: 0 start .. 1 the line); null: off
  raceTrack(st) {
    const c = $('compass');
    if (!st) { if (this.rt) { c.classList.remove('race'); this.rt.el.remove(); this.rt = null; } return; }
    if (!this.rt) {
      const el = document.createElement('div');
      el.className = 'rt';
      el.innerHTML = '<i class="rl"></i><i class="rf"></i><i class="rflag"></i><i class="rme"></i>';
      c.appendChild(el); c.classList.add('race');
      this.rt = { el, fill: el.querySelector('.rf'), me: el.querySelector('.rme'), bots: [] };
    }
    const R = this.rt, f01 = (f) => Math.max(0, Math.min(1, f)), at = (f) => `${4 + f01(f) * 89}%`;
    R.fill.style.width = `${f01(st.me) * 89}%`;
    R.me.style.left = at(st.me);
    st.riders.forEach((r, i) => {
      let b = R.bots[i];
      if (!b) { b = R.bots[i] = document.createElement('i'); b.className = 'rb'; R.el.insertBefore(b, R.me); }
      b.style.left = at(r.f); b.style.background = r.c;
      b.classList.toggle('near', !!r.near);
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
    if (name && name !== this.bossN) { this.bossN = name; $('bossname').innerHTML = this.plate(name) || t3d(name); }
    if (frac !== undefined) $('bossfill').style.width = `${Math.max(0, frac) * 100}%`;
  }

  // hold-to-pick item wheel: square slots, the picked one glows
  wheel(on, items, sel, angs = []) {
    const w = $('wheel');
    w.classList.toggle('on', on);
    if (!on || !items) return;
    const sig = items.map((it) => it.key + (it.jar || '') + (it.locked ? '?' : '') + (it.off ? '-' : '')).join() + this.legend;
    if (w.dataset.sig !== sig) {
      w.dataset.sig = sig;
      w.innerHTML = '';
      for (const it of items) {
        const d = document.createElement('div');
        d.className = 'slot';
        d.innerHTML = `${it.jar ? (this.jarIcons?.[it.jar] ? `<img src="${this.jarIcons[it.jar]}" alt="">` : '') : this.icon(it.key)}<span></span>`;
        w.appendChild(d);
      }
    }
    [...w.children].forEach((d, i) => {
      const a = angs[i] ?? 0;
      const rad = items.length > 4 ? 1.25 : 1;
      d.style.setProperty('--x', `${Math.round(Math.cos(a) * 130 * rad)}px`);
      d.style.setProperty('--y', `${Math.round(-Math.sin(a) * 110 * rad)}px`);
      d.classList.toggle('sel', i === sel);
      d.classList.toggle('locked', !!items[i].locked);
      d.classList.toggle('off', !items[i].locked && !!items[i].off);   // (not here: greyed out in a minigame)
      const nm = items[i].locked ? '?' : items[i].name, sp = d.querySelector('span');
      if (sp.dataset.t !== nm) { sp.dataset.t = nm; sp.innerHTML = t3d(nm); }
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
    const ic = (k, cls) => `<b class="ki ${cls}">${this.icons?.[k] ? `<img src="${this.icons[k]}" alt="">` : ''}</b>`;
    $('keys').innerHTML = (n ? `<span>${ic('key', 'small')}${t3d(`KEY x${n}`)}</span>` : '') + (boss ? `<span>${ic('bossKey', 'boss')}${t3d('BOSS KEY')}</span>` : '');
  }

  // the purse: gems; the count pops when it goes up
  coins(n) {
    const e = $('coins');
    if ((this.coinN ?? 0) < n) { e.parentElement.classList.remove('pop'); void e.offsetWidth; e.parentElement.classList.add('pop'); }
    this.coinN = n;
    // every place the purse holds, zeros and all, all solid: 000 to start, a fourth place only once a bigger bag holds
    // it (1999, 4999). Never a faded place it can't fill (the user, 2026-11-24: distracting)
    e.innerHTML = t3d(String(n).padStart(String(this.cap || 999).length, '0'));
    // the wallet's gem says how full it is: green to 99, blue to 499, red to 999, purple to 2999, yellow from 3000 (only
    // the giant gem bag holds that many: 4999)
    const tier = n < 100 ? 'green' : n < 500 ? 'blue' : n < 1000 ? 'red' : n < 3000 ? 'purple' : 'yellow';
    if (this.icons?.gems && this.gemTier !== tier) {
      this.gemTier = tier;
      const p = $('purse');
      p.querySelector('i.gem').innerHTML = `<img src="${this.icons.gems[tier]}" alt="">`;
      p.dataset.tier = tier;
    }
  }
  gemIcon() { return this.icons?.gems?.[this.gemTier] || this.icons?.gem; }   // (the wallet's gem now: the shop shows the same)

  // the jars: empty, purple potion, a scooped stinker, a fish, a fairy. They show in the item wheel, as 3D jars
  jars(list) {
    this.jarList = list.slice();
  }

  icon(key) { if (key?.startsWith?.('jar:')) return this.jarIcons?.[key.slice(4)] ? `<img src="${this.jarIcons[key.slice(4)]}" alt="">` : ''; return (key === 'bow' && this.icons?.bow ? `<img src="${this.icons.bow}" alt="">` : key === 'sword' && this.legend ? ICON.legend : ICON[key]) || (this.icons?.[key] ? `<img src="${this.icons[key]}" alt="">` : ''); }
  // the horse's stamina: n of max carrots lit (spent from the right)
  carrots(n, max, show, winded) {
    const el = document.getElementById('carrots');
    if (!el) return;
    el.classList.toggle('winded', !!(show && winded));   // (the last carrot spent: they flash and shiver until they come back)
    el.classList.toggle('hidden', !show || !this.icons?.carrot);
    if (!show || !this.icons?.carrot) return;
    if (el.children.length !== max) el.innerHTML = Array.from({ length: max }, () => `<img src="${this.icons.carrot}" alt="">`).join('');
    [...el.children].forEach((c, i) => { const f = n - i; c.classList.toggle('used', f <= 0.001); c.style.opacity = f > 0.001 && f < 0.999 ? (0.2 + 0.8 * f).toFixed(2) : ''; });   // (a carrot fading in the air)
    // their spot: snug under Pip's tip box (Pip's lines mid-ride open in the same place, so nothing covers them).
    // Measured from the box itself (every window size, touch layouts), a few times a second
    if ((this.carF = (this.carF || 0) + 1) % 8 !== 1) return;
    const pb = $('pbox'), r = pb.getBoundingClientRect(), H = innerHeight;
    let b = null;
    if (r.top > H / 2) b = Math.max(6, H - (r.bottom - (pb.classList.contains('on') ? 0 : 12)) - 8 - el.offsetHeight);   // (the hidden box sits 12 px low)
    const s = b == null ? '' : `${Math.round(b)}px`;
    if (el.style.bottom !== s) el.style.bottom = s;
  }
  item(key) { const k = key + this.legend; if (this.itemKey !== k) { this.itemKey = k; $('item').innerHTML = this.icon(key); } }

  // the bow's sight: hot (red) on a foe, gold on a puzzle mark, fire (flame orange) on what a fire arrow lights
  cross(on, hot, gold, fire = false) {
    const c = $('cross');
    c.classList.toggle('on', on);
    c.classList.toggle('hot', !!hot);
    c.classList.toggle('gold', !!gold && !fire);
    c.classList.toggle('fire', !!fire && !hot);
  }

  // the bow's drop marker: where an arrow at this draw comes down, px under the sight's middle
  drop(on, px = 0) {
    const d = $('drop');
    if (!d) return;
    d.classList.toggle('on', on);
    if (on) d.style.transform = `translateY(${Math.round(px)}px)`;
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
