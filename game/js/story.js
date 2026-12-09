// Text boxes and storyboards. A storyboard is a list of beats; a "say" beat types its
// line and waits for the player, so scenes advance at the player's pace, never dumped.
// Speakers act while their line types (talk) and hold a pose after (hold).
import { iconHTML } from './icons.js';
const $ = (id) => document.getElementById(id);
const untyped = (html) => `<span style="visibility:hidden">${html}</span>`;

export class TextBox {
  constructor(sfx) {
    this.sfx = sfx;
    this.el = $('dlg');
    this.nameEl = $('dlgname');
    this.textEl = $('dlgtext');
    this.nextEl = $('dlgnext');
    this.open = false;
  }

  show(name, text, { color = '#ffd060', pitch = 1, silent = false } = {}) {
    this.silent = silent;
    this.full = this.filter ? this.filter(text) : text;   // (buttons shown for the device in use)
    this.n = 0;
    this.typing = true;
    this.pitch = pitch;
    this.blipT = 0;
    this.nameEl.textContent = name || '';
    this.nameEl.style.display = name ? 'block' : 'none';
    this.nameEl.style.color = color;
    this.textEl.innerHTML = untyped(iconHTML(this.full));   // (the whole line laid out at once, unseen: the box takes its full size now, never grows as it types)
    this.shown = 0;
    this.nextEl.style.visibility = 'hidden';
    this.el.classList.add('on');
    this.open = true;
    if (!silent) this.sfx?.('blip', { rate: pitch, vol: 0.9 });
  }

  hide() { this.el.classList.remove('on'); this.open = false; this.typing = false; }

  // returns true once the player has read the line and pressed on.
  // adv (roll): finish the line, then next. fast (sheathe): straight to the next line; held: rush through
  update(dt, adv, fast = false, held = false) {
    if (!this.open) return true;
    if (fast) return true;
    if (this.typing) {
      if (adv) { this.n = this.full.length; adv = false; }
      else this.n = Math.min(this.full.length, this.n + dt * (held ? 240 : this.cps || 46));
      const k = Math.floor(this.n);
      if (k !== this.shown) { this.shown = k; this.textEl.innerHTML = iconHTML(this.full.slice(0, k)) + (k < this.full.length ? untyped(iconHTML(this.full.slice(k))) : ''); }   // (button pictures as they type; the rest already in place, unseen)
      this.blipT -= dt;
      if (!this.silent && this.blipT <= 0 && k < this.full.length && this.full[k] !== ' ') { this.blipT = 0.075; this.sfx?.('tick', { rate: this.pitch, vol: 0.5, vary: 0.05 }); }
      if (k >= this.full.length) { this.typing = false; this.nextEl.style.visibility = 'visible'; this.readT = 0; }
      return false;
    }
    this.readT += dt;
    if (held && this.readT > 0.35) return true;
    return adv;
  }
}

// beats: { say, text, who, color, pitch, enter(), tick(dt, t), talk, hold }
//        { wait: secs, enter(), tick(dt, t) }   { until: () => bool, enter(), tick(dt, t) }
export class Story {
  constructor(box, beats, onDone) {
    this.box = box;
    this.beats = beats;
    this.onDone = onDone;
    this.i = -1;
    this.done = false;
    this.next();
  }

  next() {
    this.i++;
    this.t = 0;
    const b = this.beats[this.i];
    if (!b) { this.box.hide(); this.done = true; this.onDone?.(); return; }
    if (b.skipIf?.()) { this.next(); return; }   // (a beat that isn't wanted this time: a co-op give with nobody there)
    b.enter?.();
    if (b.say !== undefined) this.box.show(b.say, b.text, b);
    else if (this.box.open && !b.keepBox) this.box.hide();
  }

  update(dt, adv, fast = false, held = false) {
    if (this.done) return;
    const b = this.beats[this.i];
    this.t += dt;
    b.tick?.(dt, this.t, this.box.typing);
    if (b.say !== undefined && b.auto !== undefined) { this.box.update(dt, true); if (this.t >= b.auto) this.next(); }   // (a shout: no button)
    else if (b.say !== undefined) { const ok = this.t > 0.15; if (this.box.update(dt, adv && ok, fast && ok, held && ok)) this.next(); }
    else if (b.wait !== undefined) { if (this.t >= b.wait) this.next(); }
    else if (b.until) { if (b.until(this.t)) this.next(); }
    else this.next();
  }

  get typing() { return this.box.typing; }
  get beat() { return this.beats[this.i]; }
}
