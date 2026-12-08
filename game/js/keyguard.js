// Keeps the game's keys to the game. While the page has the keyboard (not a text box), a key or button the game uses
// never does the browser's thing as well: no find bar, menu bar, caret-browsing box, Save or Print box, Shift+Esc Task
// Manager, right-click menu, or history back / forward on mouse 4 / 5. In fullscreen, Keyboard Lock (Chrome, Edge)
// also keeps the Windows key and the combos the browser keeps for itself (Ctrl+W, Ctrl+N) inside the game.
// Windows' own shortcuts sit below the browser: Shift tapped five times (Sticky Keys) or right Shift held 8 s (Filter
// Keys) pops a box no page can stop. When one takes the focus, start()'s onOsBox(kind) hears of it (Pip says how to
// switch it off).
import { ACTIONS, keysFor, listeners } from './binds.js';

// keys the game reads whatever the layout (menus, the camera, retry / load), keys a browser acts on by itself
// (scrolling, Firefox's quick find on / and ', the ISO board's extra key), and keys that only ever open a browser box
// (help, find, the address bar, caret browsing, the menu). F5, F11 and F12 stay the player's
const FIXED = ['Escape', 'Enter', 'NumpadEnter', 'Backspace', 'Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Numpad2', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad8', 'NumpadDecimal', 'KeyR', 'KeyL',
  'Slash', 'Quote', 'Backquote', 'IntlBackslash', 'PageUp', 'PageDown', 'Home', 'End', 'NumpadDivide', 'NumpadMultiply',
  'F1', 'F3', 'F6', 'F7', 'F10', 'ContextMenu', 'BrowserBack', 'BrowserForward'];
const MODS = { ctrlKey: ['ControlLeft', 'ControlRight'], altKey: ['AltLeft', 'AltRight'], metaKey: ['MetaLeft', 'MetaRight'], shiftKey: ['ShiftLeft', 'ShiftRight'] };
const WIN = /win/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent);

let ours = new Set(FIXED);
const bound = (flag) => MODS[flag].some((c) => ours.has(c));
const typing = (t) => !!t?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');

function build() {
  ours = new Set(FIXED);
  for (const a of ACTIONS) for (const c of keysFor(a.id)) ours.add(c);
}

// a key: the game's, unless Ctrl, Alt or the Windows key is held and the game doesn't use it (Ctrl+R, Ctrl+Shift+I:
// the player means the browser). A game modifier held (Shift to run) makes every key with it the game's
function guard(e) {
  if (typing(e.target)) return;
  for (const f of ['ctrlKey', 'altKey', 'metaKey']) if (e[f] && !bound(f)) return;
  if (ours.has(e.code) || (e.shiftKey && bound('shiftKey'))) e.preventDefault();
}

// fullscreen (started by the game): the keys it uses, and the Windows key, go to it first. Esc stays the way out (a
// tap leaves fullscreen); Tab only when the game holds Ctrl or Alt too, so Alt+Tab still leaves
export function lockList() {
  const out = [...ours].filter((c) => !c.startsWith('Mouse') && !c.startsWith('Browser') && c !== 'Escape' && (c !== 'Tab' || bound('ctrlKey') || bound('altKey')));
  return [...new Set([...out, 'MetaLeft', 'MetaRight'])];
}
function relock() {
  const kb = navigator.keyboard;
  if (!kb?.lock) return;
  if (document.fullscreenElement) kb.lock(lockList()).catch(() => {});
  else kb.unlock?.();
}

// Windows' Sticky Keys box comes on the fifth Shift tap in a row (the fifth may never reach the page), Filter Keys'
// after right Shift is held 8 s: either takes the focus off the browser
const SH = { run: 0, at: 0, right: 0 };
function count(e) {
  if (e.repeat) return;
  const now = performance.now();
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { SH.run++; SH.at = now; if (e.code === 'ShiftRight') SH.right = now; } else SH.run = 0;
}

export function start(onOsBox) {
  build();
  listeners.add(() => { build(); relock(); });
  addEventListener('keydown', (e) => { guard(e); count(e); }, true);
  addEventListener('keyup', (e) => { guard(e); if (e.code === 'ShiftRight') SH.right = 0; }, true);
  // the middle button's autoscroll, mouse 4 / 5's back and forward (browsers go on the button's release)
  for (const ev of ['mousedown', 'mouseup', 'auxclick']) addEventListener(ev, (e) => { if (e.button >= 1 && e.button <= 4 && e.button !== 2 && !typing(e.target)) e.preventDefault(); }, true);
  addEventListener('contextmenu', (e) => { if (!typing(e.target)) e.preventDefault(); }, true);   // (right-click, the menu key, Shift+F10)
  // no selecting text or dragging pictures by a long press or a slow click (the CSS says so too; this is for the browsers that don't listen)
  for (const ev of ['selectstart', 'dragstart']) addEventListener(ev, (e) => { if (!typing(e.target)) e.preventDefault(); }, true);
  document.addEventListener('fullscreenchange', relock);
  addEventListener('blur', () => {
    const now = performance.now(), kind = SH.run >= 4 && now - SH.at < 1500 ? 'sticky' : SH.right && now - SH.right > 7000 ? 'filter' : '';
    SH.run = 0; SH.right = 0;
    if (kind && WIN) onOsBox?.(kind);
  });
}
