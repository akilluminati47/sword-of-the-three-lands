// The control layout: which keys, mouse buttons and pad buttons do each action. player.js reads actions through this,
// the prompts and the Controls page name the keys from it, and the remap menu (pause > Settings > REMAP CONTROLS)
// changes it. A layout is { v, keys, pad, touch } and is kept in Settings and in every save.
// Fixed, to keep it simple: mouse look, the sticks, the menu keys (arrows, Enter, Esc, Backspace, numpad), Start.

// id, menu name, keys (e.code; mouse buttons as Mouse0..4), pad buttons (standard mapping; null: not on the pad)
export const ACTIONS = [
  ['fwd', 'MOVE FORWARD', ['KeyW'], null], ['back', 'MOVE BACK', ['KeyS'], null],
  ['left', 'MOVE LEFT', ['KeyA'], null], ['right', 'MOVE RIGHT', ['KeyD'], null],
  ['jump', 'JUMP', ['Space'], [3]],
  ['roll', 'ROLL, SPRINT', ['ShiftLeft', 'ShiftRight'], [1]],
  ['sprint', 'SPRINT ON', [], [10]],   // (the pad's toggle: on until you slow down or stop)
  ['sneak', 'SNEAK', ['KeyC', 'IntlBackslash'], [11]],
  ['sword', 'SWORD', ['KeyJ', 'Mouse0'], [2]],
  ['tech', 'KICK, BOW, ITEM', ['KeyK', 'Mouse1'], [7]],
  ['lock', 'LOCK ON, SHIELD', ['KeyQ', 'Mouse2'], [6]],
  ['use', 'USE, TALK', ['KeyE', 'KeyF'], [0]],
  ['wheel', 'ITEM WHEEL', ['Tab'], [4, 5]],
  ['boots', 'FLOAT BOOTS', ['KeyB'], [13]],
  ['light', 'NIGHT LIGHT', ['KeyN'], [12]],
  ['ocarina', 'OCARINA', ['KeyO'], [14]],
  ['tip', 'ASK PIP', ['KeyT'], [15]],
  ['map', 'MAP', ['KeyM'], [8]],
  ['drink', 'DRINK', ['KeyR'], null],
  ['pause', 'PAUSE', ['KeyP'], null],   // (Esc and Start always pause too)
].map(([id, name, keys, pad]) => ({ id, name, keys, pad }));
const BY = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
const SAVE_KEY = 'sotl_settings';

// the player's own keyboard (Chromium): a key reads as what's printed on it here (AZERTY's Z for W...)
const LAYOUT = new Map();
navigator.keyboard?.getLayoutMap?.().then((m) => { for (const [code, ch] of m) LAYOUT.set(code, ch); }).catch(() => {});
export const keyCap = (letter) => (LAYOUT.get(`Key${letter}`) || letter).toUpperCase();

const NAMES = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'AltGr',
  Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', Backspace: 'Backspace', Escape: 'Esc', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End',
  PageUp: 'PgUp', PageDown: 'PgDn', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', NumpadEnter: 'Num Enter',
  Mouse0: 'Click', Mouse1: 'Middle', Mouse2: 'Right-click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
};
export function keyName(code) {
  if (NAMES[code]) return NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return keyCap(code[3]);
  if (/^Numpad/.test(code)) return 'Num ' + code.slice(6).replace('Decimal', '.').replace('Add', '+').replace('Subtract', '-').replace('Multiply', '*').replace('Divide', '/');
  const ch = LAYOUT.get(code);
  if (ch) return ch.toUpperCase();
  return code.replace(/^Digit/, '').replace('IntlBackslash', '\\').replace('Backquote', '`').replace('Minus', '-').replace('Equal', '=');
}
export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '▲', '▼', '◀', '▶', 'Home'];
const PAD_LONG = { 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right' };
export const padName = (i, long) => (long && PAD_LONG[i]) || PAD_NAMES[i] || `B${i}`;

// ---- the layout now
const L = { keys: {}, pad: {}, touch: {} };
const isMouse = (c) => c.startsWith('Mouse');
export function reset(keepTouch = false) {
  for (const a of ACTIONS) { L.keys[a.id] = a.keys.slice(); if (a.pad) L.pad[a.id] = a.pad.slice(); }
  if (!keepTouch) L.touch = {};
}
reset();
// a saved layout over the defaults (new actions keep theirs; anything odd is skipped)
export function load(lay) {
  reset();
  if (!lay || typeof lay !== 'object') return;
  for (const a of ACTIONS) {
    const k = lay.keys?.[a.id], p = lay.pad?.[a.id];
    if (a.keys.length && Array.isArray(k) && k.length && k.every((c) => typeof c === 'string')) L.keys[a.id] = k.slice();
    if (a.pad && Array.isArray(p) && p.length && p.every((i) => Number.isInteger(i) && i >= 0 && i < 17 && i !== 9)) L.pad[a.id] = p.slice();
  }
  if (lay.touch && typeof lay.touch === 'object') {
    for (const [id, t] of Object.entries(lay.touch)) {
      if (t && Number.isFinite(t.x) && Number.isFinite(t.y)) L.touch[id] = { x: Math.min(1, Math.max(0, t.x)), y: Math.min(1, Math.max(0, t.y)), s: ['d', 's', 'm', 'l'].includes(t.s) ? t.s : undefined };
      else if (t && ['d', 's', 'm', 'l'].includes(t.s)) L.touch[id] = { s: t.s };
    }
  }
}
export const current = () => JSON.parse(JSON.stringify({ v: 1, ...L }));
export const keysFor = (id) => L.keys[id] || [];
export const padFor = (id) => L.pad[id] || [];
export const touchFor = (id) => L.touch[id];
export function setTouch(id, t) { if (t) L.touch[id] = t; else delete L.touch[id]; changed(); }

// bind a key (or mouse button) or a pad button to an action. A key replaces that action's keys (a mouse button its
// mouse button); if another action had it, that one gives it up, and if that leaves it with none it takes this
// action's old ones (a swap), so nothing is ever left unbound.
export function bind(id, device, code) {
  const a = BY[id];
  if (!a) return false;
  if (device === 'pad') {
    if (!a.pad || !Number.isInteger(code) || code === 9) return false;
    const old = padFor(id);
    for (const o of ACTIONS) {
      if (o.id === id || !L.pad[o.id]?.includes(code)) continue;
      L.pad[o.id] = L.pad[o.id].filter((i) => i !== code);
      if (!L.pad[o.id].length) L.pad[o.id] = old.slice();
    }
    L.pad[id] = [code];
  } else {
    if (code === 'Escape' || !a.keys.length) return false;   // (Esc stays; pad-only actions)
    const m = isMouse(code), old = keysFor(id).filter((c) => isMouse(c) === m);
    for (const o of ACTIONS) {
      if (o.id === id || !L.keys[o.id]?.includes(code)) continue;
      L.keys[o.id] = L.keys[o.id].filter((c) => c !== code);
      if (!L.keys[o.id].some((c) => isMouse(c) === m)) L.keys[o.id].push(...old);
      L.keys[o.id].sort((x, y) => isMouse(x) - isMouse(y));
    }
    L.keys[id] = [...keysFor(id).filter((c) => isMouse(c) !== m), code].sort((x, y) => isMouse(x) - isMouse(y));
  }
  changed();
  return true;
}

// names: 'kb' every key and button ("J / Click"), 'key' the first key only, 'mouse' the first mouse button,
// 'pad' the pad buttons, 'padlong' the same with the d-pad spelt out
export function label(id, how = 'kb') {
  if (how === 'pad' || how === 'padlong') return BY[id]?.pad ? padFor(id).map((i) => padName(i, how === 'padlong')).join(' / ') : '';
  const ks = keysFor(id);
  if (how === 'key') return keyName(ks.find((c) => !isMouse(c)) || ks[0] || '');
  if (how === 'mouse') { const c = ks.find(isMouse); return c ? keyName(c) : ''; }
  return [...new Set(ks.map(keyName))].join(' / ');
}
// the four move keys in one ("WASD", "ZQSD"; "Up Left Down Right" when they're not letters)
export function moveLabel() {
  const ks = ['fwd', 'left', 'back', 'right'].map((id) => label(id, 'key'));
  return ks.every((k) => k.length === 1) ? ks.join('') : ks.join(' ');
}
export const isDefault = () => ACTIONS.every((a) => String(keysFor(a.id)) === String(a.keys) && (!a.pad || String(padFor(a.id)) === String(a.pad))) && !Object.keys(L.touch).length;

// told on every change (main.js keeps it in Settings; touch.js moves its buttons)
export const listeners = new Set();
function changed() { for (const f of listeners) f(); }
export function setAll(lay) { load(lay); changed(); }

// the layout from Settings, before anything reads it
try { load(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}').layout); } catch { /* private window: defaults */ }
