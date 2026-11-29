// The control layout: which keys, mouse buttons and pad buttons do each action. player.js reads actions through this,
// the prompts and the Controls page name the keys from it, and the remap menu (pause > Settings > REMAP CONTROLS)
// changes it. A layout is { v, keys, pad, touch } and is kept in Settings and in every save.
// Fixed, to keep it simple: mouse look, the sticks, the menu keys (arrows, Enter, Esc, Backspace, numpad), Start.
import { icon } from './icons.js';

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
// Ctrl, Alt and the Windows key are never game keys: with them a game key becomes a browser or Windows shortcut no
// page can stop (Ctrl+W shuts the tab, Ctrl+N opens a window, Alt+Space the window menu, Win the Start menu)
export const RESERVED = /^(Control|Alt|Meta)(Left|Right)$/;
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
// the pad in hand names its own buttons: an Xbox pad's (XInput) by default, a PlayStation or a Nintendo pad's when one is
// in use. Buttons are read by where they sit (the browser's standard mapping), so the layout works on all three: only
// the names change (the bottom face button is A, \u2715 or B)
const PAD_KINDS = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '▲', '▼', '◀', '▶', 'Home'],
  ps: ['\u2715', '\u25cb', '\u25a1', '\u25b3', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', '▲', '▼', '◀', '▶', 'PS'],
  nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '\u2212', '+', 'LS', 'RS', '▲', '▼', '◀', '▶', 'Home'],
};
PAD_KINDS.ps5 = PAD_KINDS.ps.map((n, i) => (i === 8 ? 'Create' : n));   // (a DualSense's Share is Create)
export const PAD_NAMES = PAD_KINDS.xbox;
let padKind = 'xbox';
// which kind a pad is, from what the browser calls it (its name, its USB vendor: Microsoft 045e, Sony 054c, Nintendo
// 057e). Xbox first: an Xbox pad is a "Wireless Controller" too
export function padKindOf(id = '') {
  if (/045e|xbox|xinput/i.test(id)) return 'xbox';
  if (/dualsense|054c.{0,12}(0ce6|0df2)/i.test(id)) return 'ps5';
  if (/054c|playstation|sony|dualshock|wireless controller/i.test(id)) return 'ps';
  if (/057e|nintendo|switch|pro controller|joy-?con/i.test(id)) return 'nin';
  return 'xbox';
}
export const getPadKind = () => padKind;
export function setPadKind(k) { if (!PAD_KINDS[k] || k === padKind) return false; padKind = k; warmPad(); return true; }   // (true: it changed)
// every picture of the pad in hand loads at once, so no prompt waits on one
function warmPad() { for (let i = 0; i < 17; i++) padIcon(i); stickIcon('l'); stickIcon('r'); }
const PAD_LONG = { 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right' };
export const padName = (i, long) => (long && PAD_LONG[i]) || PAD_KINDS[padKind][i] || `B${i}`;

// ---- button pictures (icons.js): the pad in hand's own buttons, the keys as printed here
const PAD_ICONS = {
  xbox: 'xbox/xbox_button_color_a xbox/xbox_button_color_b xbox/xbox_button_color_x xbox/xbox_button_color_y xbox/xbox_lb xbox/xbox_rb xbox/xbox_lt xbox/xbox_rt xbox/xbox_button_view xbox/xbox_button_menu xbox/xbox_ls xbox/xbox_rs xbox/xbox_dpad_up xbox/xbox_dpad_down xbox/xbox_dpad_left xbox/xbox_dpad_right xbox/xbox_guide',
  ps: 'ps/playstation_button_color_cross ps/playstation_button_color_circle ps/playstation_button_color_square ps/playstation_button_color_triangle ps/playstation_trigger_l1 ps/playstation_trigger_r1 ps/playstation_trigger_l2 ps/playstation_trigger_r2 ps/playstation4_button_share ps/playstation4_button_options ps/playstation_button_l3 ps/playstation_button_r3 ps/playstation_dpad_up ps/playstation_dpad_down ps/playstation_dpad_left ps/playstation_dpad_right -',
  nin: 'nin/switch_button_b nin/switch_button_a nin/switch_button_y nin/switch_button_x nin/switch_button_l nin/switch_button_r nin/switch_button_zl nin/switch_button_zr nin/switch_button_minus nin/switch_button_plus nin/switch_stick_l_press nin/switch_stick_r_press nin/switch_dpad_up nin/switch_dpad_down nin/switch_dpad_left nin/switch_dpad_right nin/switch_button_home',
};
for (const k in PAD_ICONS) PAD_ICONS[k] = PAD_ICONS[k].split(' ');
PAD_ICONS.ps5 = PAD_ICONS.ps.map((f, i) => (i === 8 ? 'ps/playstation5_button_create' : i === 9 ? 'ps/playstation5_button_options' : f));
const SET = { xbox: 'xbox/xbox', ps: 'ps/playstation', ps5: 'ps/playstation', nin: 'nin/switch' };
export const padIcon = (i) => { const f = PAD_ICONS[padKind][i]; return f && f !== '-' ? icon(`${f}.png`, padName(i, true)) : padName(i); };
export const stickIcon = (side) => icon(`${SET[padKind]}_stick_${side}.png`, side === 'l' ? 'Left stick' : 'Right stick');
export const dpadIcon = () => icon(`${SET[padKind]}_dpad.png`, 'D-pad');
const KEY_ICON = {
  Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift', ControlLeft: 'ctrl', ControlRight: 'ctrl', AltLeft: 'alt', AltRight: 'alt',
  Tab: 'tab', CapsLock: 'capslock', Enter: 'enter', NumpadEnter: 'numpad_enter', Backspace: 'backspace', Escape: 'escape',
  Delete: 'delete', Insert: 'insert', Home: 'home', End: 'end', PageUp: 'page_up', PageDown: 'page_down', ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down', ArrowLeft: 'arrow_left', ArrowRight: 'arrow_right', Minus: 'minus', Equal: 'equals',
  BracketLeft: 'bracket_open', BracketRight: 'bracket_close', Backslash: 'slash_back', IntlBackslash: 'slash_back',
  Slash: 'slash_forward', Semicolon: 'semicolon', Quote: 'apostrophe', Comma: 'comma', Period: 'period', Backquote: 'tilde',
  MetaLeft: 'win', MetaRight: 'win', NumpadAdd: 'numpad_plus',
};
const MOUSE_ICON = { Mouse0: 'mouse_left', Mouse1: 'mouse_scroll', Mouse2: 'mouse_right', Mouse3: 'mouse_side_back', Mouse4: 'mouse_side_forward' };
export function keyIcon(code) {
  const nm = keyName(code);
  let f = MOUSE_ICON[code] || (KEY_ICON[code] && `keyboard_${KEY_ICON[code]}`);
  if (!f && /^[A-Z0-9]$/.test(nm) && !code.startsWith('Numpad')) f = `keyboard_${nm.toLowerCase()}`;   // (the letter printed on it)
  if (!f && /^F([1-9]|1[0-2])$/.test(code)) f = `keyboard_${code.toLowerCase()}`;
  return f ? icon(`kbm/${f}.png`, nm) : nm;
}
export const mouseIcon = (what = 'move') => icon(`kbm/mouse_${what}.png`, { move: 'Mouse', scroll: 'Wheel', left: 'Click' }[what] || 'Mouse');
export const touchIcon = (what) => icon(`touch/touch_${what}.png`, { tap: 'Tap', tap_hold: 'Hold', swipe_move: 'Drag', zoom_in: 'Pinch' }[what] || what);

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
    if (a.keys.length && Array.isArray(k) && k.length && k.every((c) => typeof c === 'string' && !RESERVED.test(c))) L.keys[a.id] = k.slice();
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
    if (code === 'Escape' || RESERVED.test(code) || !a.keys.length) return false;   // (Esc stays; Ctrl, Alt, Win; pad-only actions)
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
// 'pad' the pad buttons, 'padlong' the same with the d-pad spelt out. ic: as button pictures (icons.js)
export function label(id, how = 'kb', ic = false) {
  if (how === 'pad' || how === 'padlong') return BY[id]?.pad ? padFor(id).map((i) => (ic ? padIcon(i) : padName(i, how === 'padlong'))).join(' / ') : '';
  const ks = keysFor(id), nm = ic ? keyIcon : keyName;
  if (how === 'key') return nm(ks.find((c) => !isMouse(c)) || ks[0] || '');
  if (how === 'mouse') { const c = ks.find(isMouse); return c ? nm(c) : ''; }
  return [...new Set(ks.map(nm))].join(' / ');
}
// the four move keys in one ("WASD", "ZQSD"; "Up Left Down Right" when they're not letters)
export function moveLabel(ic = false) {
  const ks = ['fwd', 'left', 'back', 'right'].map((id) => label(id, 'key', ic));
  return ks.every((k) => k.length === 1) ? ks.join('') : ks.join(' ');
}
export const isDefault = () => ACTIONS.every((a) => String(keysFor(a.id)) === String(a.keys) && (!a.pad || String(padFor(a.id)) === String(a.pad))) && !Object.keys(L.touch).length;

// told on every change (main.js keeps it in Settings; touch.js moves its buttons)
export const listeners = new Set();
function changed() { for (const f of listeners) f(); }
export function setAll(lay) { load(lay); changed(); }

// the layout from Settings, before anything reads it
try { load(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}').layout); } catch { /* private window: defaults */ }
// the pictures the prompts use most, before anything asks (more as keys are bound or another pad turns up)
warmPad();
for (const a of ACTIONS) for (const k of keysFor(a.id)) keyIcon(k);
for (const k of ['Escape', 'Enter', 'ArrowUp', 'ArrowDown']) keyIcon(k);
