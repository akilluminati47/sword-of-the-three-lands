// Touch controls (phones and tablets), laid out the way BLINGO's are: a floating stick that wakes wherever the left thumb
// lands in the bottom-left and glides back to a faded home; drag anywhere else to turn the camera (two fingers pinch to
// zoom); round buttons in three sizes on the safe-area corners. Each button presses the key the keyboard would (Input
// .touchKey), so every action, prompt and hold works the same as on a keyboard. Shown only in play while touch is the
// device in use (body.touchmode.playing).
//   right corner: SWORD, JUMP (large) · USE, ROLL (medium) · ITEM (RT), LOCK (LT), ITEMS (the wheel) (small)
//   left: the d-pad as a small cross (LIGHT, BOOTS, TIP, SONG) above the stick · top right: pause, MAP
const BTN = [
  // id, label, key, size, where (css class)
  ['sword', 'SWORD', 'KeyJ', 'l'], ['jump', 'JUMP', 'Space', 'l'],
  ['use', 'USE', 'KeyE', 'm'], ['roll', 'ROLL', 'ShiftLeft', 'm'],
  ['item', 'ITEM', 'KeyK', 's'], ['lock', 'LOCK', 'KeyQ', 's'], ['wheel', 'ITEMS', 'Tab', 's'],
  ['pause', '❚❚', 'Escape', 's'], ['map', 'MAP', 'KeyM', 's'],
  ['light', 'LIGHT', 'KeyN', 'd'], ['boots', 'BOOTS', 'KeyB', 'd'], ['tip', 'TIP', 'KeyT', 'd'], ['song', 'SONG', 'KeyO', 'd'],
];
const JOY_R = 50;     // how far the knob travels (px)
const LOOK = 2.1;     // camera turn per pixel dragged (in mouse units)

export function setupTouch(input, { G }) {
  const layer = document.createElement('div');
  layer.id = 'touchlayer';
  layer.innerHTML = '<div id="joyBase" class="home"><div id="joyKnob"></div></div>'
    + BTN.map(([id, label, , size]) => `<div class="tbtn t${size}" id="tb-${id}" data-k="${id}"><span>${label}</span></div>`).join('');
  document.body.appendChild(layer);
  const base = layer.querySelector('#joyBase'), knob = layer.querySelector('#joyKnob');
  const key = Object.fromEntries(BTN.map(([id, , code]) => [id, code]));
  const held = new Map();   // touch id -> button id

  // ---- buttons
  layer.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      const b = t.target.closest?.('.tbtn');
      if (b) { held.set(t.identifier, b.dataset.k); b.classList.add('pressed'); input.touchKey(key[b.dataset.k], true); continue; }
      startPad(t);
    }
    e.preventDefault();
  }, { passive: false });
  const up = (e) => {
    for (const t of e.changedTouches) {
      const id = held.get(t.identifier);
      if (id) {
        held.delete(t.identifier);
        if (![...held.values()].includes(id)) { input.touchKey(key[id], false); layer.querySelector(`#tb-${id}`)?.classList.remove('pressed'); }
        continue;
      }
      endPad(t);
    }
  };
  layer.addEventListener('touchend', up);
  layer.addEventListener('touchcancel', up);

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
  addEventListener('resize', () => { if (joyId === null) goHome(); });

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
    for (const t of e.changedTouches) {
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
      // a quick tap (no drag) is a confirm: it moves dialogue along like Enter / A
      if (camStart && performance.now() - camStart.t < 280 && Math.hypot(t.clientX - camStart.x, t.clientY - camStart.y) < 12) input.touchKey('Enter', true), input.touchKey('Enter', false);
      camId = pinchId; pinchId = null;
      if (camId !== null && fingers[camId]) camLast = { ...fingers[camId] };
    }
  }

  // each frame: shown in play only; the map, boots and song buttons once you have them
  let was = '', icon = null;
  const itemBox = document.getElementById('item'), itemBtn = layer.querySelector('#tb-item');
  return {
    update() {
      const ic = itemBox?.innerHTML || '';   // the ITEM button shows the item in hand (the HUD's item box hides on touch)
      if (ic !== icon) { icon = ic; itemBtn.innerHTML = ic || '<span>ITEM</span>'; }
      const on = G.state === 'play';
      document.body.classList.toggle('playing', on);
      const st = `${!!G.hasMap}${!!G.hasBoots}${!!G.hasOcarina}`;
      if (st !== was) {
        was = st;
        layer.querySelector('#tb-map').style.display = G.hasMap ? '' : 'none';
        layer.querySelector('#tb-boots').style.visibility = G.hasBoots ? '' : 'hidden';
        layer.querySelector('#tb-song').style.visibility = G.hasOcarina ? '' : 'hidden';
      }
      if (!on && (joyId !== null || held.size)) {   // (a menu or a scene took over mid-press: let go of everything)
        for (const id of held.values()) input.touchKey(key[id], false);
        held.clear(); joyId = camId = pinchId = null; goHome();
        layer.querySelectorAll('.pressed').forEach((b) => b.classList.remove('pressed'));
      }
    },
  };
}
