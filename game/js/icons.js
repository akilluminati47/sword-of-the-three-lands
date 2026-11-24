// Button pictures (Kenney's Input Prompts, CC0: assets/inputs, copied by build_inputs.py). A picture travels inside text
// as one private-use character, so prompts, Pip's lines and menus stay plain strings; whatever draws them turns those
// characters into <img> (iconHTML here, t3d in hud.js, the dialogue typer) and screen readers get the button's name.
const BASE = 'assets/inputs/';
const BY_SRC = new Map(), BY_CH = new Map();
let next = 0xe000;
export function icon(src, name) {
  let ch = BY_SRC.get(src);
  if (!ch) {
    ch = String.fromCharCode(next++);
    BY_SRC.set(src, ch);
    BY_CH.set(ch, { src: BASE + src, name });
    new Image().src = BASE + src;   // (warm: a prompt should never pop in without its picture)
  }
  return ch;
}
const RE = /[-]/g;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const isIcon = (ch) => BY_CH.has(ch);
export const iconImg = (ch) => { const i = BY_CH.get(ch); return `<img class="ki" src="${i.src}" alt="${esc(i.name)}" draggable="false">`; };
// the text with each picture as its button's name (aria labels, logs, tests)
export const iconText = (s) => String(s ?? '').replace(RE, (c) => BY_CH.get(c)?.name ?? c);
// the text as HTML, pictures in place
export const iconHTML = (s) => esc(s ?? '').replace(RE, (c) => (BY_CH.has(c) ? iconImg(c) : c));
