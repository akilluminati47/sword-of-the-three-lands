// Touch controls (phones and tablets), laid out the way BLINGO's are: a floating stick that wakes wherever the left thumb
// lands in the bottom-left and glides back to a faded home; drag anywhere else to turn the camera (two fingers pinch to
// zoom); round buttons in three sizes on the safe-area corners. Each button presses the key the keyboard would (Input
// .touchAction), so every action, prompt and hold works the same as on a keyboard or pad, whatever the layout. Shown only
// in play while touch is the device in use (body.touchmode.playing). The player can move and resize them (arrange(),
// from pause > Settings > REMAP CONTROLS); where they put them is kept in the layout (binds.js).
//   right corner: the four face buttons in a diamond, as on a pad (large): JUMP north, SWORD west, ROLL east, USE south;
//   LOCK (LT) and ITEM (RT) in the gaps up left and up right, ITEMS (the wheel) down left, pause down right (small). ROLL held runs, and the
//   camera eases round behind the run. A tap on the open screen rolls too, a touch held there sprints
//   left: the d-pad as a small cross (LIGHT, BOOTS, TIP, SONG) above the stick · top right: the corner map itself opens
//   the big map (a tap on it)
import { touchFor, setTouch, setAll, current, listeners } from './binds.js';
import { verbOf } from './hud.js';   // (what the prompt asks for: the USE button's word)

// the pause button's two bars, drawn (a text glyph came out thin and small next to the worded buttons)
const PAUSE_BARS = '<svg viewBox="0 0 20 20" aria-label="pause"><rect x="3.5" y="2.5" width="5" height="15" rx="1.2"/><rect x="11.5" y="2.5" width="5" height="15" rx="1.2"/></svg>';
const BTN = [
  // id, label, action (binds.js), size (css class)
  ['sword', 'SWORD', 'sword', 'l'], ['jump', 'JUMP', 'jump', 'l'], ['use', 'USE', 'use', 'l'], ['roll', 'ROLL', 'roll', 'l'],
  ['item', 'ITEM', 'tech', 's'], ['lock', 'LOCK', 'lock', 's'], ['wheel', 'ITEMS', 'wheel', 's'],
  ['pause', PAUSE_BARS, 'pause', 's'],
  ['light', 'LIGHT', 'light', 'd'], ['boots', 'BOOTS', 'boots', 'd'], ['tip', 'TIP', 'tip', 'd'], ['song', 'SONG', 'ocarina', 'd'],
];
const ALL = ['d', 's', 'm', 'l'];   // (size classes: .td .ts .tm .tl)
// a tap while arranging steps through three sizes, the three the layout's made of (the d-pad's squares: their own small)
const SQUARE = new Set(['light', 'boots', 'tip', 'song']);
const ring = (id) => (SQUARE.has(id) ? ['d', 'm', 'l'] : ['s', 'm', 'l']);
const SNAP = 14;   // (px: how near a slot or a line a dragged button jumps to it)
// what the prompt asks the B button (ROLL) for: TALK, KICK, DROP... ('SHIFT / B  TALK TO WREN' -> TALK)
const bVerb = (pr) => /(?:^|\u00b7\s+)SHIFT \/ B\s+([A-Z]+)/.exec(pr || '')?.[1] || null;
const HOLD_SPRINT = 0.25;   // a touch on the open screen held this long (s): sprint while it stays down (a quick tap rolls)
const JOY_R = 50;     // how far the knob travels (px)
const LOOK = 2.1;     // camera turn per pixel dragged (in mouse units)

export function setupTouch(input, { G, hud = null, target = () => null, gear = () => ({}) }) {
  const layer = document.createElement('div');
  layer.id = 'touchlayer';
  layer.innerHTML = '<div id="joyBase" class="home"><div id="joyKnob"></div></div>'
    + BTN.map(([id, label, , size]) => `<div class="tbtn t${size}" id="tb-${id}" data-k="${id}"><span>${label}</span></div>`).join('');
  document.body.appendChild(layer);
  const base = layer.querySelector('#joyBase'), knob = layer.querySelector('#joyKnob');
  const key = { ...Object.fromEntries(BTN.map(([id, , act]) => [id, act])), map: 'map' };
  const press = (id, down) => input.touchAction(key[id], down);
  const held = new Map();   // touch id -> button id
  const wheelAt = new Map();   // touch id -> where the finger holding ITEMS was last (its slide picks on the wheel)
  let lockOn = false, lockHad = false, lockLost = 0;
  const setLock = (on) => { lockOn = on; lockHad = false; lockLost = 0; press('lock', on); layer.querySelector('#tb-lock')?.classList.toggle('on', on); };

  // ---- buttons
  layer.addEventListener('touchstart', (e) => {
    if (arranging) { if (!e.target.closest?.('#tarrange')) e.preventDefault(); return; }   // (moving the buttons: pointer events below; DONE and RESET still click)
    for (const t of e.changedTouches) {
      const b = t.target.closest?.('.tbtn');
      if (b?.dataset.k === 'lock') { setLock(!lockOn); held.set(t.identifier, 'lock'); b.classList.add('pressed'); continue; }   // (a toggle on touch: tap on, tap off)
      if (b) { held.set(t.identifier, b.dataset.k); b.classList.add('pressed'); press(b.dataset.k, true); if (b.dataset.k === 'wheel') wheelAt.set(t.identifier, { x: t.clientX, y: t.clientY }); continue; }
      const mm = mapAt(t.clientX, t.clientY);
      if (mm) { held.set(t.identifier, 'map'); mm.classList.add('tap'); press('map', true); continue; }
      startPad(t);
    }
    e.preventDefault();
  }, { passive: false });
  const up = (e) => {
    for (const t of e.changedTouches) {
      const id = held.get(t.identifier);
      if (id) {
        held.delete(t.identifier); wheelAt.delete(t.identifier);
        if (![...held.values()].includes(id)) {
          if (id !== 'lock') press(id, false);   // (the toggle stays as it is)
          const el = layer.querySelector(`#tb-${id}`);
          if (el) { el.classList.remove('pressed'); letGo(el); }
          if (id === 'map') for (const m of maps) m.classList.remove('tap');
        }
        continue;
      }
      endPad(t);
    }
  };
  // the corner map (the island's, or the keep's) is its own button: a tap opens the big map. A little past its frame
  // counts, so a thumb near the corner finds it
  const maps = ['mmap', 'kmap'].map((id) => document.getElementById(id)).filter(Boolean);
  const mapAt = (x, y) => maps.find((m) => {
    if (m.classList.contains('hidden') || !G.hasMap && m.id === 'mmap') return false;
    const r = m.getBoundingClientRect();
    return r.width > 0 && x > r.left - 10 && x < r.right + 10 && y > r.top - 10 && y < r.bottom + 10;
  });
  // letting go: a ring goes out from the button (restarted for a quick second tap)
  const letGo = (el) => { el.classList.remove('let'); void el.offsetWidth; el.classList.add('let'); };
  layer.addEventListener('animationend', (e) => { if (e.animationName === 'tlet') e.target.classList?.remove('let'); });
  layer.addEventListener('touchend', up);
  layer.addEventListener('touchcancel', up);

  // ---- the volume buttons, where a browser passes them on (most phone browsers keep them for the volume): down
  // holds the item wheel open (slide a finger or the stick to pick), up pauses
  const vol = (e) => e.key === 'AudioVolumeDown' || e.code === 'AudioVolumeDown' ? 'down' : e.key === 'AudioVolumeUp' || e.code === 'AudioVolumeUp' ? 'up' : '';
  addEventListener('keydown', (e) => {
    const v = vol(e);
    if (!v) return;
    e.preventDefault();
    if (v === 'down') input.touchAction('wheel', true);
    else if (!e.repeat) { input.touchKey('Escape', true); input.touchKey('Escape', false); }
  }, true);
  addEventListener('keyup', (e) => { if (vol(e) === 'down') { e.preventDefault(); input.touchAction('wheel', false); } }, true);

  // ---- the stick (bottom-left quarter) and the camera (everywhere else)
  let joyId = null, joyO = { x: 0, y: 0 }, camId = null, camLast = null, camStart = null, pinchId = null, pinchD = 0, pinchAcc = 0;
  const fingers = {};
  const home = () => ({ x: Math.min(130, innerWidth * 0.2) + 10, y: innerHeight - (innerHeight <= 430 ? 96 : 150) });
  const goHome = () => {
    const h = home();
    base.classList.remove('live'); base.classList.add('home');
    base.style.left = h.x + 'px'; base.style.top = h.y + 'px';
    knob.style.left = '50%'; knob.style.top = '50%';
    input.stick.x = input.stick.y = 0;
  };
  goHome();
  addEventListener('viewsize', () => { if (joyId === null) goHome(); });

  function startPad(t) {
    fingers[t.identifier] = { x: t.clientX, y: t.clientY };
    if (joyId === null && t.clientX < innerWidth * 0.45 && t.clientY > innerHeight * 0.4) {
      joyId = t.identifier; joyO = { x: t.clientX, y: t.clientY };
      base.classList.remove('home'); base.classList.add('live');
      base.style.left = t.clientX + 'px'; base.style.top = t.clientY + 'px';
    } else if (camId === null) {
      camId = t.identifier; camLast = { x: t.clientX, y: t.clientY }; camStart = { x: t.clientX, y: t.clientY, t: performance.now() };
    } else if (pinchId === null) {
      pinchId = t.identifier;
      const a = fingers[camId], b = fingers[pinchId];
      pinchD = a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; pinchAcc = 0;
    }
  }
  layer.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (arranging) return;
    for (const t of e.changedTouches) {
      const w = wheelAt.get(t.identifier);
      if (w) { input.mdx += (t.clientX - w.x) * LOOK; input.mdy += (t.clientY - w.y) * LOOK; w.x = t.clientX; w.y = t.clientY; continue; }
      if (fingers[t.identifier]) { fingers[t.identifier].x = t.clientX; fingers[t.identifier].y = t.clientY; }
      if (t.identifier === joyId) {
        let dx = t.clientX - joyO.x, dy = t.clientY - joyO.y;
        const d = Math.hypot(dx, dy);
        if (d > JOY_R) { dx *= JOY_R / d; dy *= JOY_R / d; }
        knob.style.left = `calc(50% + ${dx}px)`; knob.style.top = `calc(50% + ${dy}px)`;
        input.stick.x = dx / JOY_R; input.stick.y = dy / JOY_R;
      } else if (t.identifier === camId && pinchId === null) {
        input.mdx += (t.clientX - camLast.x) * LOOK; input.mdy += (t.clientY - camLast.y) * LOOK;
        camLast = { x: t.clientX, y: t.clientY };
      }
    }
    if (pinchId !== null && fingers[camId] && fingers[pinchId]) {   // fingers apart: in, together: out (the mouse wheel's steps)
      const a = fingers[camId], b = fingers[pinchId], d = Math.hypot(a.x - b.x, a.y - b.y);
      pinchAcc += pinchD - d; pinchD = d;
      while (Math.abs(pinchAcc) > 28) { input.wheel += Math.sign(pinchAcc); pinchAcc -= Math.sign(pinchAcc) * 28; }
    }
  }, { passive: false });
  function endPad(t) {
    delete fingers[t.identifier];
    if (t.identifier === joyId) { joyId = null; goHome(); }
    else if (t.identifier === pinchId) pinchId = null;
    else if (t.identifier === camId) {
      // a quick tap (no drag): in play a roll (it talks, like ROLL, by someone with something to say); otherwise a confirm
      if (camStart && performance.now() - camStart.t < 280 && Math.hypot(t.clientX - camStart.x, t.clientY - camStart.y) < 12) {
        if (G.state === 'play') { input.touchAction('roll', true); input.touchAction('roll', false); }
        else { input.touchKey('Enter', true); input.touchKey('Enter', false); }
      }
      input.touchSprint = false;
      camId = pinchId; pinchId = null;
      if (camId !== null && fingers[camId]) camLast = { ...fingers[camId] };
    }
  }

  // ---- the player's own layout: where each button sits (a fraction of the screen, its centre) and its size
  const btnEl = (id) => layer.querySelector(`#tb-${id}`);
  function place() {
    for (const [id, , , size] of BTN) {
      const el = btnEl(id), t = touchFor(id);
      el.classList.remove(...ALL.map((z) => 't' + z));
      el.classList.add('t' + (t?.s || size));
      Object.assign(el.style, t?.s ? { width: `var(--t${t.s})`, height: `var(--t${t.s})` } : { width: '', height: '' });
      Object.assign(el.style, t && Number.isFinite(t.x)
        ? { left: `${t.x * 100}%`, top: `${t.y * 100}%`, right: 'auto', bottom: 'auto', transform: 'translate(-50%, -50%)' }
        : { left: '', top: '', right: '', bottom: '', transform: '' });
    }
  }
  place();
  listeners.add(place);

  // arranging: every button shows over the dimmed game; drag one to move it, tap it for the next size; DONE, RESET
  let arranging = false, drag = null, onDone = null;
  const bar = document.createElement('div');
  bar.id = 'tarrange';
  bar.innerHTML = '<p>DRAG TO MOVE \u00b7 TAP TO RESIZE</p><button data-a="done">DONE</button><button data-a="reset">RESET</button>';
  layer.appendChild(bar);
  bar.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'reset') setAll({ ...current(), touch: {} });
    else if (a === 'done') arrange(false);
  });
  function arrange(on, done) {
    arranging = on;
    layer.classList.toggle('arranging', on);
    if (on) { onDone = done; slotsAt(); } else { const f = onDone; onDone = null; f?.(); }
  }
  // snapping: where every button sits in the standard layout (its slot); a button dragged near any slot lands in it, and
  // near another button's row or column it lines up with it
  let slots = [];
  function slotsAt() {
    slots = [];
    for (const [id, , , size] of BTN) {
      const el = btnEl(id), css = el.style.cssText, cls = el.className;
      el.style.cssText = '';
      el.classList.remove(...ALL.map((z) => 't' + z)); el.classList.add('t' + size);
      const r = el.getBoundingClientRect();
      if (r.width) slots.push({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      el.style.cssText = css; el.className = cls;
    }
  }
  addEventListener('viewsize', () => { if (arranging) slotsAt(); });
  function snapTo(el, px, py) {
    const slot = slots.find((s) => Math.hypot(s.x - px, s.y - py) < SNAP * 1.5);
    if (slot) return [slot.x, slot.y, true];
    let bx = null, by = null;
    const pts = [...slots];
    for (const o of layer.querySelectorAll('.tbtn')) {
      if (o === el) continue;
      const r = o.getBoundingClientRect();
      pts.push({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
    for (const p of pts) {
      if (Math.abs(p.x - px) < SNAP && (bx === null || Math.abs(p.x - px) < Math.abs(bx - px))) bx = p.x;
      if (Math.abs(p.y - py) < SNAP && (by === null || Math.abs(p.y - py) < Math.abs(by - py))) by = p.y;
    }
    return [bx ?? px, by ?? py, bx !== null || by !== null];
  }
  layer.addEventListener('pointerdown', (e) => {
    const b = arranging && e.target.closest?.('.tbtn');
    if (!b) return;
    e.preventDefault();
    const r = b.getBoundingClientRect();
    drag = { id: b.dataset.k, el: b, pid: e.pointerId, sx: e.clientX, sy: e.clientY, cx: r.left + r.width / 2, cy: r.top + r.height / 2, moved: false };
    b.setPointerCapture?.(e.pointerId);
    b.classList.add('pressed');
  });
  layer.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    const [px, py, snapped] = snapTo(drag.el, drag.cx + dx, drag.cy + dy);
    drag.el.classList.toggle('snap', snapped);
    const x = Math.min(0.97, Math.max(0.03, px / innerWidth)), y = Math.min(0.97, Math.max(0.03, py / innerHeight));
    Object.assign(drag.el.style, { left: `${x * 100}%`, top: `${y * 100}%`, right: 'auto', bottom: 'auto', transform: 'translate(-50%, -50%)' });
    drag.x = x; drag.y = y;
  });
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const { id, el } = drag, t = { ...(touchFor(id) || {}) };
    el.classList.remove('pressed', 'snap');
    if (drag.moved) { t.x = drag.x; t.y = drag.y; }
    else { const now = ALL.find((z) => el.classList.contains('t' + z)) || 's', R = ring(id); t.s = R[(R.indexOf(now) + 1) % R.length]; }
    drag = null;
    setTouch(id, t);
  };
  layer.addEventListener('pointerup', drop);
  layer.addEventListener('pointercancel', drop);

  // each frame: shown in play only; the boots and song buttons once you have them
  let was = '', icon = null;
  const itemBox = document.getElementById('item'), itemBtn = layer.querySelector('#tb-item');
  const useBtn = layer.querySelector('#tb-use'), swordBtn = layer.querySelector('#tb-sword'), swordSpan = swordBtn.querySelector('span'), labels = { use: 'USE', sword: 'SWORD', roll: 'ROLL' };
  const rollBtn = layer.querySelector('#tb-roll'), rollSpan = rollBtn.querySelector('span');
  const lightBtn = layer.querySelector('#tb-light'), bootsBtn = layer.querySelector('#tb-boots');
  return {
    arrange,
    get arranging() { return arranging; },
    // running on ROLL with no finger turning the camera: it eases round behind the run (main.js, CameraRig.chase)
    get chase() { return [...held.values()].includes('roll') && camId === null; },
    update() {
      const gr = gear() || {};
      // the ITEM button wears what's in hand, as the game renders it (the shield with the sword put away: RT bashes)
      const src = gr.item === 'jar' ? hud?.jarIcons?.[gr.jar] : gr.item === 'sword' && !gr.armed && gr.shield ? 'assets/icons/shield.png'
        : gr.item === 'sword' && gr.legend ? 'assets/icons/legend.png' : ['sword', 'bow', 'chain', 'hammer'].includes(gr.item) ? `assets/icons/${gr.item}.png` : null;
      const ic = src ? `<img src="${src}" alt="">` : '';
      if (ic !== icon) { icon = ic; itemBtn.innerHTML = ic || '<span>ITEM</span>'; itemBtn.classList.toggle('pic', !!ic); }
      const sw = gr.item === 'jar' ? ({ potion: 'DRINK', pixie: 'FREE', empty: 'SWING' }[gr.jar] || 'SHOW') : ({ bow: 'PUNCH', chain: 'PUNCH', hammer: 'POUND' }[gr.item] || 'SWORD');
      if (sw !== labels.sword) { labels.sword = sw; swordSpan.textContent = sw; swordBtn.classList.toggle('ctx', sw !== 'SWORD'); }
      const on = G.state === 'play' && !G.mapOpen;   // (the big map takes the fingers: pinch, drag, hold)
      layer.classList.toggle('mapping', !!G.mapOpen);
      layer.classList.toggle('wheeling', on && !!G.wheel);   // (the item wheel's up: just it, and the finger on it)
      // USE names what it'd do right now (TAKE, OPEN...; a horse to ride: its picture); ROLL too (TALK, KICK), as B on a pad
      const v = on ? verbOf(hud?.promptRaw) : null;
      const useL = v?.key === 'E / A' ? v.verb : 'USE';
      const rollL = (on && bVerb(hud?.promptRaw)) || 'ROLL';
      if (rollL !== labels.roll) { labels.roll = rollL; rollSpan.textContent = rollL; rollBtn.classList.toggle('ctx', rollL !== 'ROLL'); }
      // toggles that are on breathe: the night light, the float boots (LOCK: setLock)
      lightBtn.classList.toggle('on', !!G.nightLight);
      bootsBtn.classList.toggle('on', !!G.hasBoots && G.bootsOn !== false);
      if (useL === 'RIDE' && gr.horse !== labels.horse) { labels.horse = gr.horse; labels.use = ''; }
      if (useL !== labels.use) {
        labels.use = useL;
        const hs = useL === 'RIDE' && hud?.icons?.[`${gr.horse || 'horse'}Side`];
        useBtn.innerHTML = hs ? `<img src="${hs}" alt="">` : `<span>${useL}</span>`;   // (a horse to ride: that horse, side on)
        useBtn.classList.toggle('pic', !!hs);
        useBtn.classList.toggle('ctx', useL !== 'USE');
      }
      // a touch held on the open screen: sprint (steer with the stick, look with that same finger)
      input.touchSprint = on && camId !== null && !!camStart && performance.now() - camStart.t > HOLD_SPRINT * 1000;
      // the lock toggle lets go by itself once its fight is over (nothing left to lock on to for a moment), and in scenes
      if (lockOn) {
        if (!on) setLock(false);
        else if (target()) { lockHad = true; lockLost = 0; }
        else if (lockHad && (lockLost += 1 / 60) > 1.2) setLock(false);
      }
      document.body.classList.toggle('playing', G.state === 'play');
      const st = `${!!G.hasBoots}${!!G.hasOcarina}`;
      if (st !== was) {
        was = st;
        layer.querySelector('#tb-boots').style.visibility = G.hasBoots ? '' : 'hidden';
        layer.querySelector('#tb-song').style.visibility = G.hasOcarina ? '' : 'hidden';
      }
      if (!on && (joyId !== null || held.size)) {   // (a menu or a scene took over mid-press: let go of everything)
        for (const id of held.values()) press(id, false);
        held.clear(); joyId = camId = pinchId = null; goHome();
        layer.querySelectorAll('.pressed').forEach((b) => b.classList.remove('pressed'));
        for (const m of maps) m.classList.remove('tap');
      }
    },
  };
}
