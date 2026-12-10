// CO-OP: up to three heroes through the lobby Worker (lobby-worker/, on Cloudflare). The treehouse lamp opens it: Pip has a
// word, then the lobby menu (host public or private, or join one). HERO 1 hosts in green, HERO 2 wears red, HERO 3 blue.
// The host's world is the party's: a guest reloads into the host's snapshot when joining, and again if the host's story moves
// on without them. Shared: the gem purse, items, keep chests and doors, hits on the island's foes. Progression: HOST (only
// HERO 1 takes sigils, heart containers and chests) or SHARED (anyone does, for everyone). A hero at 0 hearts with no fairy
// kneels until another holds E / A by them; all down is game over. Master quest: foes hit harder, take more and come back
// sooner, by party size. Heroes never hurt or block each other. Bosses: one game runs each fight and the others copy it (the
// same boss, place and move for all), the health is the party's (one beaten is beaten for all). The keep's and the sky base's goblins and
// skeletons share hits too. A hero somewhere else (the keep, the sky base, a grotto) isn't drawn; the pause menu's CO-OP
// page goes to a hero in the same place. Hurt heroes flash red; name tags carry their hearts.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { U } from './ps1.js';
import { makeFairy } from './grotto.js';

export const LOBBY = 'https://three-lands-lobby.akilluminati47.workers.dev';
const WSS = LOBBY.replace(/^http/, 'ws');
const PROTO = 2;   // (2: HERO 1 leads the story: party scenes, speech bubbles, gifts, fights joined)
const BOOT = 'coopBoot';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COL = { 1: '#7ae05a', 2: '#ff6a58', 3: '#6aa8ff' };
const HUE = { 2: 2, 3: 218 };   // the tunic and cap, hue in degrees (HERO 1 keeps the green)
const ITEMS = { hasChain: 'CHAINSHOT', hasMagic: 'FIRE ARROWS', hasBoots: 'FLOAT BOOTS', hasHammer: 'QUAKE HAMMER', hasMap: 'MAP', hasOcarina: 'OCARINA', coopBow: 'BOW' };
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const PLACE = { k: 'THE KEEP', s: 'THE SKY BASE', g: 'A GROTTO', j: "GHARN'S JAIL", h: "GHARN'S HALL" };
const placeName = (w) => PLACE[w?.[0]] || 'THE LANDS';
const OFF = /^(dormant|sleep|intro|cine|emerge|idle|dying|dead|die|gone)$/;   // a boss not in its fight
const FRESH = 120000;   // (a boss's party health this old is from a fight long over)
// Boss fights, seen the same by everyone: in each boss's fight states one game runs it (its brain, its blows) and streams it;
// the others copy its model, its sounds and its effects, and send their hits there.
const BEAST = 'breach breath charge chase dive flipped gore rear rumble scrape stagger stomp stunned swipe under';
const POSE_EVERY = 0.05, SNAP_DELAY = 0.12;   // (a hero's pose twenty times a second; another hero's played back 120 ms behind, smooth between two)
const FIGHT = Object.fromEntries(Object.entries({
  thief: 'chase swipe slam charge stagger retreatLeap wave descend', boar: BEAST, maw: BEAST, yak: BEAST,
  rider: 'charge circle getup remount run thrown wait', throne: 'guard open reel stomp ward',
  warlord: 'combo leap recover stagger stalk thrust', wisp: 'down drift fall gust rise throw',
  shell: 'aim charge daze flip flipped right snap stalk', shade: 'break floored hop mirror perch stagger swing swing2',
  // the Cradle's (wardens.js)
  gloop: 'air gather hang slam spit splat squash wait', digsby: 'beached breach dive spit under warn', chill: 'crumble rebuild smash stomp throw walk',
  bluster: 'crescent dizzy leap open shut slash spinup stalk stuck whirl', mother: 'aim circle dive downed gust reel rise',
}).map(([k, v]) => [k, new Set(v.split(' '))]));
const H_STATE = new Set(['hp', 'dying', 'defeated', 'allDone', 'appear', 'hit', 'hurt', 'recover', 'phase2']);   // every game, from its own damage
const H_HIT = new Set(['clank', 'shieldClank', 'parry', 'block', 'needFire', 'crack', 'fake']);   // only the one who struck
const NO_SYNC = new Set(['hp', 'dead', 'hpMax', 'halved', 'phase2', 'mats', 'root', 'boss', 'T', 'isBoss', 'kind', 'coopTg', 'coopAt']);   // (health and its stops stay with the HP sync)
const NO_ROOT = new Set(['scene', 'world', 'fx', 'enemies', 'proj', 'castle', 'hooks', 'room', 'ghosts', 'e', 'sfx', 'A']);
// a boss's hook / sound / effect arguments over the wire: vectors as arrays, the boss and its record as markers
function ser(v, b, d = 0) {
  if (v == null || typeof v === 'string' || typeof v === 'boolean') return v ?? null;
  if (typeof v === 'number') return Number.isFinite(v) ? r3(v) : 0;
  if (typeof v !== 'object' || d > 3) return null;
  if (v === b) return { B: 1 };
  if (v === b.e) return { E: 1 };
  if (v.isVector3) return { V: [r3(v.x), r3(v.y), r3(v.z)] };
  if (Array.isArray(v)) return v.map((x) => ser(x, b, d + 1));
  if (Object.getPrototypeOf(v) !== Object.prototype) return null;
  const o = {};
  for (const [k, x] of Object.entries(v)) if (typeof x !== 'function') o[k] = ser(x, b, d + 1);
  return o;
}
function deser(v, b) {
  if (v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => deser(x, b));
  const ks = Object.keys(v);
  if (ks.length === 1 && v.B === 1) return b;
  if (ks.length === 1 && v.E === 1) return b.e;
  if (ks.length === 1 && Array.isArray(v.V)) return V(v.V[0], v.V[1], v.V[2]);
  const o = {};
  for (const k of ks) o[k] = deser(v[k], b);
  return o;
}
// a boss's own fields worth copying: numbers, flags, words, vectors, short number lists
function enc(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? r3(v) : undefined;
  if (typeof v === 'boolean' || typeof v === 'string') return v;
  if (v?.isVector3) return [r3(v.x), r3(v.y), r3(v.z)];
  if (Array.isArray(v) && v.length <= 8 && v.every((x) => typeof x === 'number')) return v.map(r3);
  return undefined;
}
const same = (a, b) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b);
const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
// the story so far, as flags: a guest behind the host on any of them reloads into the host's world (main.js gives the
// full list as coop.storyFlags: the side stories and the fortress too)
const story = (co) => (co.storyFlags?.() || [co.G.got[0], co.G.got[1], co.G.got[2], co.G.bossDone, co.G.swordDrawn, co.G.beasts[0], co.G.beasts[1], co.G.beasts[2], co.G.beastsDone,
  co.G.hasBow, co.G.throneDone, co.G.ghostsDone, co.G.skyOpen, co.G.wispDone, co.G.shellDone, co.G.won]).map((b) => (b ? '1' : '0')).join('');

// a green texture turned to another hue (lightness and texture kept)
function hueTex(tex, hue) {
  const im = tex.image, w = im.width, h = im.height;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const [hh, s, l] = rgb2hsl(a[i], a[i + 1], a[i + 2]);
    const red = hue < 30;
    const [r, gg, b] = hsl2rgb((((hue + (hh - 115)) % 360) + 360) % 360, Math.min(1, s * (red ? 1.15 : 1.05)), Math.min(0.9, l * (red ? 1.12 : 1.04)));
    a[i] = r; a[i + 1] = gg; a[i + 2] = b;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  Object.assign(t, { flipY: tex.flipY, wrapS: tex.wrapS, wrapT: tex.wrapT, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace });
  t.needsUpdate = true;
  return t;
}
function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

// a name over a hero's head: HERO n in its colour and their hearts under it (DOWN when they need a hand), seen through walls
function label(slot) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 96;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.NearestFilter;
  let st = [3, 3, false];
  const heart = (g, x, y, fill, px) => {
    for (const [ox, oy, col] of [[-1, 0, '#000'], [1, 0, '#000'], [0, -1, '#000'], [0, 1, '#000'], [0, 0, null]]) {
      HEART.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch !== 'X') return;
        g.fillStyle = col || (c < fill * 7 ? '#ff3048' : '#4a1018');
        g.fillRect(x + (c + ox) * px, y + (r + oy) * px, px, px);
      }));
    }
  };
  const draw = () => {
    const [h, max, down] = st, g = cv.getContext('2d');
    g.clearRect(0, 0, 256, 96);
    g.font = '22px "Press Start 2P", monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = '#000'; g.lineJoin = 'round';
    g.strokeText(`HERO ${slot}`, 128, 30);
    g.fillStyle = COL[slot]; g.fillText(`HERO ${slot}`, 128, 30);
    if (down) {
      g.font = '16px "Press Start 2P", monospace';
      g.strokeText('DOWN', 128, 70);
      g.fillStyle = '#ff5a5a'; g.fillText('DOWN', 128, 70);
    } else {
      const n = Math.max(1, Math.min(12, Math.ceil(max))), px = n > 8 ? 2 : 3, w = px * 7 + 3, x0 = Math.round(128 - (n * w) / 2 + 1.5);
      for (let i = 0; i < n; i++) heart(g, x0 + i * w, 58, Math.max(0, Math.min(1, h - i)), px);
    }
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.load('22px "Press Start 2P"').then(draw).catch(() => {});
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  s.scale.set(1.15, 0.43, 1);
  s.renderOrder = 20;
  s.userData.set = (h, max, down) => {
    if (st[0] === h && st[1] === max && st[2] === down) return;
    st = [h, max, down];
    draw();
  };
  return s;
}

// a speech bubble: another hero's talk (a villager, the shop, Pip), over whoever says the line, typed out as their box
// types it. Seen from wherever you are; nothing of yours is taken (no camera, no move). Gone a moment after the talk ends
const BW = 384;   // (a bubble's canvas: about its size on screen, so its letters stay crisp)
class Bubble {
  constructor(scene) {
    this.cv = document.createElement('canvas');
    this.cv.width = BW; this.cv.height = 160;
    this.tex = new THREE.CanvasTexture(this.cv);
    Object.assign(this.tex, { colorSpace: THREE.NoColorSpace, magFilter: THREE.NearestFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.s.renderOrder = 21;
    this.s.visible = false;
    this.s.center.set(0.5, 0);   // (its tail sits on the speaker's head)
    scene.add(this.s);
    this.name = ''; this.text = ''; this.n = 0; this.shown = -1; this.live = 0; this.at = null;
    this.lines = [];
  }
  say(name, text, color, at) {
    if (text !== this.text || name !== this.name) { this.text = text; this.name = name; this.color = color || '#ffd060'; this.n = 0; this.shown = -1; this.lines = null; }
    this.at = at;
    this.live = 1.4;   // (each message from them keeps it up; the stream stopping lets it go)
  }
  end() { this.live = Math.min(this.live, 0.45); }
  wrap(g) {
    const words = this.text.split(/\s+/), out = [];
    let cur = '';
    for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (g.measureText(t).width > BW - 34 && cur) { out.push(cur); cur = w; } else cur = t; }
    if (cur) out.push(cur);
    return out.slice(0, 8);
  }
  draw() {
    const g = this.cv.getContext('2d');
    g.font = '15px "Press Start 2P", monospace';
    this.lines ||= this.wrap(g);
    const H = 40 + this.lines.length * 22 + 26;
    if (this.cv.height !== H) { this.cv.height = H; g.font = '15px "Press Start 2P", monospace'; this.tex.dispose(); this.tex.image = this.cv; }
    g.clearRect(0, 0, BW, H);
    const r = 12, w = BW - 4, h = H - 20, x = 2, y = 2, m = BW / 2;
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(m + 18, y + h); g.lineTo(m, H - 2); g.lineTo(m - 18, y + h);   // (the tail, down to the speaker)
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
    g.fillStyle = 'rgba(12,12,22,0.88)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = '#f0e8d0'; g.stroke();
    g.textBaseline = 'top'; g.textAlign = 'left';
    g.fillStyle = this.color; g.fillText(this.name || '', 18, 14);
    let left = this.n;
    g.fillStyle = '#ffffff';
    this.lines.forEach((ln, i) => { if (left <= 0) return; g.fillText(ln.slice(0, left), 18, 40 + i * 22); left -= ln.length + 1; });
    this.tex.needsUpdate = true;
  }
  update(dt, cam) {
    this.live -= dt;
    const on = this.live > 0 && this.text && this.at;
    if (!on) { this.s.visible = false; return; }
    const p = this.at();
    if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) { this.s.visible = false; return; }
    const far = cam ? cam.position.distanceTo(p) : 0;
    if (far > 160) { this.s.visible = false; return; }
    this.n = Math.min(this.text.length, this.n + dt * 46);
    const k = Math.floor(this.n);
    if (k !== this.shown) { this.shown = k; this.draw(); }
    this.s.position.copy(p);
    const s = Math.max(1.4, far * 0.7);   // (the same size on screen near or far: about a third of its width, readable)
    this.s.scale.set(s, s * (this.cv.height / BW), 1);
    this.s.material.opacity = Math.min(1, this.live / 0.45);
    this.s.visible = true;
  }
  dispose() { this.s.removeFromParent(); this.tex.dispose(); this.s.material.dispose(); }
}

// another hero: the hero's model (a skeleton copy), posed bone by bone from what their game sends ~10 times a second
class Hero {
  constructor(co, slot) {
    this.co = co;
    this.slot = slot;
    this.model = SkeletonUtils.clone(co.tpl);
    this.model.rotation.set(0, 0, 0);
    this.root = new THREE.Group();
    this.root.add(this.model);
    this.root.visible = false;
    co.scene.add(this.root);
    const mats = new Map();
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const one = (m) => { if (!mats.has(m)) mats.set(m, co.matFor(m, slot)); return mats.get(m); };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
    this.mats = [...mats.values()].filter((m) => m.uniforms?.uFlash);
    for (const m of this.mats) m.uniforms.uFlashCol.value.setRGB(1, 0.08, 0.06);
    this.hurtT = 0; this.redF = -1;
    this.place = 'o';
    this.bones = co.boneNames.map((n) => this.model.getObjectByName(n));
    this.q = this.bones.map((b) => b?.quaternion.clone() || new THREE.Quaternion());
    this.props = {};
    for (const n of Object.keys(co.player.props)) this.props[n] = this.model.getObjectByName(`prop_${n}`);
    // the bow, its arrow and the Chainshot hang in the world, not on a bone: copies follow what the hero sends
    this.extra = {};
    for (const [k, src] of Object.entries(co.extraSrc)) {
      if (!src) continue;
      const c = src.clone(true);
      c.visible = false;
      co.scene.add(c);
      this.extra[k] = c;
    }
    this.tag = label(slot);
    this.tag.visible = false;
    co.scene.add(this.tag);
    // their own fairy: Pip's look, following them on its own bob (never in step with yours), its light as they have it
    const T = (typeof window !== 'undefined' && window.__game?.fairies?.T) || null;
    this.fairy = T ? makeFairy(T, 0x9fd8ff) : null;
    if (this.fairy) { this.fairy.visible = false; co.scene.add(this.fairy); }
    this.light = false;
    this.fph = slot * 1.9 + Math.random() * 3;
    this.blob = new THREE.Mesh(co.player.blob.geometry, co.player.blob.material);   // (the round shadow underfoot)
    this.blob.renderOrder = co.player.blob.renderOrder;
    this.blob.visible = false;
    co.scene.add(this.blob);
    this.pos = V(0, -999, 0);
    this.goal = null;
    this.f = 0; this.fGoal = 0;
    this.hips = V(0, 0, 0); this.hipsGoal = null; this.rootB = V(0, 0, 0); this.rootGoal = null;
    this.down = false; this.dead = false; this.hearts = 3; this.max = 3;
    this.seen = 0;
    this.ex = {};
    // what the island's foes chase when they pick this hero (blows land in that hero's own game, not here)
    const self = this;
    this.proxy = { pos: this.pos, hv: V(0, 0, 0), state: 'free', blocking: false, iframes: 0, coop: slot, hero: this,
      get dead() { return self.down || self.dead; }, get F() { return V(Math.sin(self.f), 0, Math.cos(self.f)); }, hurt: () => false };
    // what a boss run by this game chases when it picks this hero: its blows are sent to that hero's game
    this.bf = '';   // (the boss fight they're in)
    this.bproxy = { pos: V(0, 0, 0), hv: this.proxy.hv, state: 'free', grounded: true, blocking: false, iframes: 0, coop: slot, hero: this,
      get dead() { return self.down || self.dead; }, get F() { return V(Math.sin(self.f), 0, Math.cos(self.f)); },
      hurt: (d, from, heavy, ground) => { co.send({ t: 'hurt', to: slot, d, f: from ? [r2(from.x), r2(from.y), r2(from.z)] : null, h: heavy ? 1 : 0, u: ground ? 1 : 0 }); return false; } };
  }

  pose(m) {
    const was = this.goal ? this.goal.clone() : null;
    this.goal = V(m.x, m.y, m.z);
    const cut = !this.seen || !was || was.distanceTo(this.goal) > 9;
    if (cut) { this.pos.copy(this.goal); this.f = m.f; this.snaps = []; }   // (first sight, or a jump across the map)
    if (was) this.proxy.hv.copy(this.goal).sub(was).multiplyScalar(10).setY(0);
    this.fGoal = m.f;
    for (let i = 0; i < this.q.length && i * 3 + 2 < m.q.length; i++) {
      const x = m.q[i * 3] / 1000, y = m.q[i * 3 + 1] / 1000, z = m.q[i * 3 + 2] / 1000;
      this.q[i].set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)));
    }
    if (m.hp) this.hipsGoal = V(m.hp[0] / 1000, m.hp[1] / 1000, m.hp[2] / 1000);
    if (m.rp) this.rootGoal = V(m.rp[0] / 1000, m.rp[1] / 1000, m.rp[2] / 1000);
    // the snapshot (where, which way, every bone): update() plays them back SNAP_DELAY behind, between two at a time,
    // so the hero moves as smoothly as they were moved there, never in steps toward the newest
    (this.snaps ||= []).push({ t: this.clock || 0, p: this.goal.clone(), f: m.f, q: this.q.map((x) => x.clone()), hp: this.hipsGoal?.clone(), rp: this.rootGoal?.clone() });
    if (this.snaps.length > 8) this.snaps.shift();
    const wasDown = this.down, hh0 = this.hearts;
    this.down = !!m.dn;
    this.dead = m.st === 'd';
    this.hearts = (m.hh || 0) / 2;
    this.max = m.mh || 3;
    if (this.seen && this.hearts < hh0) this.hurtT = 0.9;   // (took a hit: flashes red)
    this.proxy.state = this.bproxy.state = m.a ? 'attack' : 'free';
    this.bproxy.grounded = !m.air;
    this.bf = m.bf || '';
    const w = m.w || 'o';
    if (this.seen && w !== this.place && 'ksjh'.includes(w[0]) && this.slot !== 1) this.co.hud.toast(`HERO ${this.slot} WENT INTO ${placeName(w)}`);
    this.place = w;
    this.ex = { bw: m.bw, nk: m.nk, ch: m.ch };
    this.hu = m.hu || null;
    this.atk = !!m.a;
    this.light = !!m.lt;
    if (!this.seen) for (let i = 0; i < this.bones.length; i++) this.bones[i]?.quaternion.copy(this.q[i]);
    this.seen = performance.now();
    if (this.down !== wasDown) this.co.downChanged(this);
  }

  gear(props) {
    for (const [n, v] of Object.entries(props || {})) {
      const g = this.props[n];
      if (!g || !Array.isArray(v)) continue;
      g.visible = !!v[0];
      const bone = v[1] ? this.model.getObjectByName(v[1]) : null;
      if (bone && g.parent !== bone) bone.add(g);
      if (Array.isArray(v[2]) && v[2].length === 16) { g.matrix.fromArray(v[2]); g.matrixWorldNeedsUpdate = true; }
    }
  }

  get here() { return this.place === this.co.place(); }

  update(dt, cam) {
    if (!this.seen) return;
    this.clock = (this.clock || 0) + dt;   // (this game's clock: the snapshots are stamped on it as they come in)
    if (!this.here || this.co.hideAll) {   // somewhere else (the keep, the sky base, a grotto), or a scene with no heroes in it (Bram's telling of the past): not drawn here
      this.root.visible = this.blob.visible = this.tag.visible = false;
      if (this.fairy) this.fairy.visible = false;
      for (const o of Object.values(this.extra)) o.visible = false;
      if (this.trail) this.trail.mesh.visible = false;
      if (this.held) this.held.visible = false;
      return;
    }
    this.hurtT = Math.max(0, this.hurtT - dt);
    const red = this.hurtT > 0 ? (Math.floor(this.hurtT * 14) % 2 ? 0.75 : 0.2) : 0;
    if (red !== this.redF) { this.redF = red; for (const m of this.mats) m.uniforms.uFlash.value = red; }
    const hb = this.bones[this.co.hipsI], rb = this.bones[this.co.rootI], S = this.snaps || [];
    if (S.length >= 2) {   // between the two snapshots either side of (now - SNAP_DELAY); past the newest, held there
      const t = this.clock - SNAP_DELAY;
      let i = S.length - 2;
      while (i > 0 && S[i].t > t) i--;
      const a = S[i], b = S[i + 1], u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1;
      this.pos.lerpVectors(a.p, b.p, u);
      this.f = a.f + wrap(b.f - a.f) * u;
      for (let j = 0; j < this.bones.length; j++) if (this.bones[j] && a.q[j] && b.q[j]) this.bones[j].quaternion.slerpQuaternions(a.q[j], b.q[j], u);
      if (hb && a.hp && b.hp) hb.position.lerpVectors(a.hp, b.hp, u);
      if (rb && a.rp && b.rp) rb.position.lerpVectors(a.rp, b.rp, u);
      while (S.length > 2 && S[1].t < t) S.shift();
    } else {
      const k = 1 - Math.exp(-dt * 14), kb = 1 - Math.exp(-dt * 18);
      if (this.goal) this.pos.lerp(this.goal, k);
      this.f += wrap(this.fGoal - this.f) * k;
      for (let i = 0; i < this.bones.length; i++) this.bones[i]?.quaternion.slerp(this.q[i], kb);
      if (hb && this.hipsGoal) hb.position.lerp(this.hipsGoal, kb);
      if (rb && this.rootGoal) rb.position.lerp(this.rootGoal, kb);
    }
    this.root.position.copy(this.pos);
    this.model.rotation.y = this.f;
    this.root.visible = true;
    const gy = this.co.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.05);
    this.blob.position.set(this.pos.x, gy + 0.025, this.pos.z);
    this.blob.scale.setScalar(Math.max(0.4, Math.min(1, 1 - (this.pos.y - gy) * 0.25)));
    this.blob.visible = true;
    for (const [key, o] of Object.entries(this.extra)) {
      const e = this.ex[key];
      o.visible = !!e;
      if (e) { o.position.set(this.pos.x + e[0], this.pos.y + e[1], this.pos.z + e[2]); o.quaternion.set(e[3], e[4], e[5], e[6]).normalize(); }
    }
    // their sword's trail as they swing it, from their own hand (the same blade points as yours)
    const P = this.co.player, hand = this.hand || (this.hand = P.handBone ? this.model.getObjectByName(P.handBone.name) : null);
    if (hand && this.co.fx?.makeTrail && P.bladeBase) {
      this.trail ||= this.co.fx.makeTrail();
      const L = this.props.LegendSword, S = this.props.Sword, blade = L?.visible ? L : S?.visible ? S : null, legend = blade === L;
      if (legend !== this.trailLegend) { this.trailLegend = legend; this.trail.color(legend); }
      this.trail.mesh.visible = true;
      this.model.updateMatrixWorld(true);
      this.trail.push(P.bladeBase.clone().applyMatrix4(hand.matrixWorld), (legend ? P.legendTip : P.bladeTip).clone().applyMatrix4(hand.matrixWorld), !!blade && blade.parent === hand && this.atk);
    }
    // what they hold up (a key, a jar, the map...): a copy of it where it is in their hands
    if (this.hu && this.co.heldModel) {
      const [kind, title] = this.hu;
      if (!this.held || this.heldKind !== kind + title) { if (this.held) this.co.scene.remove(this.held); this.held = this.co.heldModel(kind, title); this.heldKind = kind + title; if (this.held) this.co.scene.add(this.held); }
      if (this.held) { const e = this.hu; this.held.visible = true; this.held.position.set(this.pos.x + e[2], this.pos.y + e[3], this.pos.z + e[4]); this.held.quaternion.set(e[5], e[6], e[7], e[8]).normalize(); this.held.scale.setScalar(e[9]); }
    } else if (this.held) this.held.visible = false;
    const far = cam ? cam.position.distanceTo(this.pos) : 0;
    this.tag.visible = far < 110 && this.co.G.state !== 'cine';   // (no name and hearts over them in a cutscene's shots)
    this.tag.position.set(this.pos.x, this.pos.y + (this.down ? 1.55 : 2.15), this.pos.z);
    const s = Math.max(1, far / 8);   // (stays readable far off)
    this.tag.scale.set(1.15 * s, 0.43 * s, 1);
    this.tag.userData.set(this.hearts, this.max, this.down);
    this.fairyFollow(dt, cam);
  }

  // the fairy keeps to their shoulder (behind, a little to one side), bobbing on its own clock; brighter with the light on
  fairyFollow(dt, cam) {
    const fy = this.fairy;
    if (!fy) return;
    this.ft = (this.ft || 0) + dt;
    const t = this.ft + this.fph, f = this.f;
    const want = this.pos.clone().add(V(Math.cos(f) * -0.45 + Math.sin(t * 0.9) * 0.12, (this.down ? 0.9 : 1.25) + Math.sin(t * 2.3) * 0.08, -Math.sin(f) * -0.45 - Math.cos(f) * 0.1 + Math.cos(t * 0.7) * 0.12));
    if (!fy.visible) fy.position.copy(want);
    fy.position.lerp(want, 1 - Math.exp(-dt * 5));
    fy.visible = true;
    fy.userData.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
    if (cam) fy.lookAt(cam.position);
    const h = fy.userData.halo, want2 = this.light ? 1.5 : 0.55;
    h.scale.setScalar(h.scale.x + (want2 - h.scale.x) * (1 - Math.exp(-dt * 4)));
    h.material.opacity = this.light ? 1 : 0.85;
  }

  dispose() {
    this.co.scene.remove(this.root, this.tag, this.blob);
    if (this.fairy) this.co.scene.remove(this.fairy);
    for (const o of Object.values(this.extra)) this.co.scene.remove(o);
    this.trail?.dispose();
    if (this.held) this.co.scene.remove(this.held);
    this.bubble?.dispose();
  }
}

export class Coop {
  // c: everything from main.js the co-op needs (see the call there)
  constructor(c) {
    Object.assign(this, c);
    this.on = false;          // in a lobby (said hello)
    this.ws = null;
    this.slot = 0;
    this.peers = new Map();   // slot -> Hero
    this.settings = { shared: false, master: false };
    this.host = { name: '', pw: '', pub: true, shared: false, master: false };
    this.find = { name: '', pw: '', list: null };
    this.sendT = 0; this.pingT = 0; this.gearT = 9; this.itemT = 0; this.sigT = 0; this.purseT = 0; this.behindT = 0;
    this.lastCoins = null; this.lastGear = ''; this.lastItems = ''; this.lastSig = '';
    this.carry = 0;
    this.applying = false;
    this.downed = false;
    this.revT = 0;
    this.gateT = 0;
    this.party = {};          // boss key -> { hp, at }: the lowest another hero has it, this fight
    this.bm = {};             // boss key -> what its copying / streaming needs
    this.bauth = {};          // boss key -> { from, at }: the game running it, last heard
    this.bsent = {};          // boss key -> when this game last streamed it
    this.bctx = null;         // { key, k }: what's calling a boss right now ('ai', 'local', 'fwd', 'stream')
    this.spawned = new Map(); // id -> foe a boss called up (the same id in every game)
    this.template();
    this.patch();
    this.fields();
  }

  get n() { return this.on ? 1 + this.peers.size : 1; }
  get live() { return this.on && this.peers.size > 0; }
  get proto() { return PROTO; }   // (the lobby version this game speaks: the duo test harness says hello with it)
  get guestGated() { return this.on && this.slot !== 1 && !this.settings.shared; }
  // HERO 1 leads: with the host here, a guest's game never starts the story (a cutscene, a boss, a quest step). The
  // host's story scenes come to every guest (main.js partyStory); the host's fights take every guest in
  get guest() { return this.live && this.slot !== 1 && this.peers.has(1); }

  // (a guest) what's HERO 1's to start: Pip says so (now and then), and nothing starts here
  lead(line) {
    if (!this.guest) return false;
    const now = performance.now();
    if (now - (this.leadT || 0) > 3500) { this.leadT = now; this.pipSay?.(line || 'HERO 1 leads the story. Bring them here!', 'coopled:' + (line || ''), 6); this.sfx('deny', { vol: 0.45 }); }
    return true;
  }

  // (HERO 1) what a party scene leads on to, for every guest to run once their watch is over (the end)
  after(k) { if (this.live && this.slot === 1) this.send({ t: 'after', k }); }

  // another hero's talk, as a bubble over whoever's speaking (at: where, each frame)
  bubble(slot, name, text, color, at) {
    const h = this.peers.get(slot);
    if (!h) return;
    (h.bubble ||= new Bubble(this.scene)).say(name, text, color, at);
  }
  bubbleEnd(slot) { this.peers.get(slot)?.bubble?.end(); }

  // ---------------------------------------------------------------- the hero's model, for the others
  template() {
    const P = this.player;
    for (const [n, g] of Object.entries(P.props)) g.name = `prop_${n}`;   // (so a copy can find each prop)
    this.tpl = SkeletonUtils.clone(P.model);
    this.boneNames = P.skel.bones.map((b) => b.name);
    this.hipsI = this.boneNames.indexOf('hips');
    this.rootI = this.boneNames.indexOf('root');
    this.extraSrc = { bw: P.bowModel, nk: P.nock, ch: P.chainModel };
    // the tunic and cap materials (green): found by their textures in the hero's glTF
    this.tunic = new Map();   // ps1 material -> its original texture
    const json = this.gltf.parser?.json;
    const want = (json?.materials || []).map((m, i) => [m.name, i]).filter(([n]) => /PS1 (Tunic|Cap)$/.test(n));
    Promise.all(want.map(([, i]) => this.gltf.parser.getDependency('material', i))).then((mats) => {
      const texs = new Set(mats.map((m) => m.map).filter(Boolean));
      P.model.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          const t = m.uniforms?.tMap?.value;
          if (t && texs.has(t)) this.tunic.set(m, t);
        }
      });
      this.hueCache = {};
      if (this.slot > 1) this.tint(this.slot);
    }).catch(() => {});
  }

  hued(tex, slot) {
    const key = `${tex.uuid}:${slot}`;
    this.hueCache ||= {};
    return (this.hueCache[key] ||= hueTex(tex, HUE[slot]));
  }

  // a hero's own copy of a material: HERO 2 and 3 get their tunic colour
  matFor(m, slot) {
    const c = m.clone();
    if (c.uniforms) for (const k of Object.keys(U)) if (c.uniforms[k]) c.uniforms[k] = U[k];   // (fog, light and time stay the world's)
    const orig = this.tunic.get(m);
    if (orig && c.uniforms?.tMap) c.uniforms.tMap.value = slot > 1 ? this.hued(orig, slot) : orig;
    return c;
  }

  // the local hero in this game's colour (HERO 2 red, HERO 3 blue; back to green after)
  tint(slot) {
    for (const [m, orig] of this.tunic) if (m.uniforms?.tMap) m.uniforms.tMap.value = slot > 1 ? this.hued(orig, slot) : orig;
  }

  // ---------------------------------------------------------------- hooks into the game (no friendly fire: the others never enter the hit tests)
  patch() {
    const P = this.player, E = this.enemies, G = this.G;
    // master quest: blows land harder by party size (fractions carried over so the average is exact)
    const hurt0 = P.hurt.bind(P);
    P.hurt = (dmg, from, heavy, ...rest) => {   // (rest: whatever else the hit carries, a shock along the floor...)
      if (this.on && this.settings.master && this.n > 1) {
        const x = dmg * (1 + 0.35 * (this.n - 1)) + this.carry;
        const d = Math.max(1, Math.floor(x));
        this.carry = x - d;
        dmg = d;
      }
      return hurt0(dmg, from, heavy, ...rest);
    };
    // the island's foes: each has a number (same seed, same list), so a hit here is a hit in every game
    this.byCid = E.list.slice(0, E.count);
    this.byCid.forEach((e, i) => { e.cid = i; });
    const hit0 = E.hit.bind(E);
    E.hit = (e, pl, move, win) => {
      if (this.on && this.settings.master && this.n > 1) move = { ...move, dmg: move.dmg / (1 + 0.5 * (this.n - 1)) };   // tougher foes
      const hp0 = e.hp;
      hit0(e, pl, move, win);
      if (this.live && e.cid != null && !e.isBoss && e.hp < hp0) this.send({ t: 'eh', i: e.cid, d: r2(hp0 - e.hp) });
    };
    const explode0 = E.explode.bind(E);
    E.explode = (e, pl) => {
      explode0(e, pl);
      if (this.on && this.settings.master && this.n > 1 && e.respawn) e.respawn /= this.n;   // master quest: back sooner
    };
    const boom0 = E.onExplode;
    E.onExplode = (e, c) => {
      if (e.remoteKill) { e.remoteKill = false; this.sfx('pop'); return; }   // (the one who killed it gets the drops)
      boom0?.(e, c);
    };
    // whoever's nearest gets chased (and stays chased a moment, so they don't flip back and forth)
    const think0 = E.think.bind(E);
    E.think = (e, dt, pl, d, dx, dz, t) => {
      if (!this.live || e.isBoss) return think0(e, dt, pl, d, dx, dz, t);
      const tg = this.pick(e, pl);
      if (tg === pl) return think0(e, dt, pl, d, dx, dz, t);
      const tx = tg.pos.x - e.pos.x, tz = tg.pos.z - e.pos.z;
      return think0(e, dt, tg, Math.hypot(tx, tz), tx, tz, t);
    };
    // the keep and the sky base: chests and doors opened in one game open in all
    for (const [w, K] of [['k', this.keep], ['s', this.skyBase]]) {
      if (!K) continue;
      const chest0 = K.openChest.bind(K), door0 = K.openDoor.bind(K);
      K.openChest = (r, pl) => {
        if (!this.applying && this.gate('chest')) return;
        chest0(r, pl);
        if (this.live && !this.applying) this.send({ t: 'chest', w, i: K.rooms.indexOf(r) });
      };
      K.openDoor = (dr, quiet) => {
        const was = !!dr?.opened;
        door0(dr, quiet);
        if (this.live && !this.applying && dr && !was && dr.opened) this.send({ t: 'door', w, i: K.doors.indexOf(dr) });
      };
    }
    G.coopBow = false;
    this.patchBosses();
    this.patchGrunts();
  }

  // ---------------------------------------------------------------- bosses: each game fights its own copy, the health is the party's
  // A hit sends what it took and what's left; the others take the larger of that and the gap to it (two blows at once both count,
  // and a game whose boss couldn't take it, behind a guard or a floor, catches up). One beaten anywhere is beaten everywhere; a
  // fight started late starts where the party has it.
  patchBosses() {
    this.bossAt = {};
    const at = (e) => (e.center ? e.center.clone() : e.pos.clone().add(V(0, 1.4, 0)));
    for (const [key, b] of Object.entries(this.bosses || {})) {
      if (!b?.damage || !b.startFight) continue;
      this.bossAt[key] = {
        name: () => b.D?.name || b.e?.T?.name || key.toUpperCase(),
        active: () => !!b.e && !b.e.dead && b.e.hp > 0 && !OFF.test(b.state),
        hp: () => b.e?.hp ?? 0,
        harm: (n, kill) => {
          if (kill) { b.halved = true; if ('windows' in b) b.windows = Math.max(b.windows || 0, 3); }   // (no half-health stop, no floor)
          b.damage(n, at(b.e));
        },
      };
      for (const fn of ['damage', 'selfHurt']) {
        if (!b[fn]) continue;
        const f0 = b[fn].bind(b);
        b[fn] = (n, ...r) => {
          if (!this.applying && this.bossMode(key) === 'mirror') return undefined;   // (a copy: the game running it deals the damage, the health comes back as 'bh')
          const e = b.e, hp0 = e?.hp;
          const out = f0(n, ...r);
          if (e && e.hp < hp0) this.bossHit(key, hp0 - e.hp, e.hp);
          return out;
        };
      }
      const sf0 = b.startFight.bind(b);
      b.startFight = (...a) => { const out = sf0(...a); this.bossStart(key); return out; };
      if (FIGHT[key]) this.patchMirror(key, b);
    }
    // the ghost sisters, one after another: each her own health
    const gh = this.ghosts;
    if (gh?.damage) {
      for (const k of [0, 1, 2]) {
        const sis = () => gh.list.find((s) => s.k === k);
        this.bossAt[`g${k}`] = {
          name: () => sis()?.D.name || 'THE SISTERS',
          active: () => { const s = sis(); return !!(gh.active && s && s.state !== 'die' && s.hp > 0); },
          hp: () => sis()?.hp ?? 0,
          harm: (n, kill) => { const s = sis(); if (!s) return; if (kill) s.halved = true; gh.damage(s, n, s.pos.clone().add(V(0, 1.4, 0))); },
        };
      }
      const d0 = gh.damage.bind(gh), sp0 = gh.spawnSister.bind(gh);
      gh.damage = (s, n, ...r) => { const hp0 = s.hp; const out = d0(s, n, ...r); if (s.hp < hp0) this.bossHit(`g${s.k}`, hp0 - s.hp, s.hp); return out; };
      gh.spawnSister = (k) => { const out = sp0(k); this.bossStart(`g${k}`); return out; };
    }
  }
  bossHit(key, d, hp) {
    if (this.applying || !this.live) return;
    this.send({ t: 'bh', b: key, d: r2(d), hp: r2(Math.max(0, hp)) });
  }
  bossStart(key) {
    const B = this.bossAt[key], rec = this.party[key];
    if (!B || !this.on) return;
    if (this.live) this.send({ t: 'bs', b: key });
    // the others are already into it: start where they have it (a beaten one goes down at once)
    if (rec && (rec.hp <= 0 || performance.now() - rec.at < FRESH) && rec.hp < B.hp()) this.bossApply(key, B.hp() - rec.hp, rec.hp);
  }
  bossApply(key, n, hp) {
    const B = this.bossAt[key];
    if (!B || n <= 0) return;
    this.applying = true;
    try { B.harm(n, hp <= 0); } finally { this.applying = false; }
  }

  // ---------------------------------------------------------------- one boss for everyone
  // In a fight, the first game into it runs the boss: its brain picks the nearest hero who's in the fight, its blows on another
  // hero go to that hero's game ('hurt'), and ~12 times a second it streams the boss ('bst': its fields, every node of its
  // model, its flash). The others copy that ('mirror'), play its sounds, effects, shots and summons ('bev'), and send their
  // own hits there ('bhit'), keeping the clank or spark of their own blow. A copy that stops hearing it takes over; a boss
  // that goes down falls in every game through the HP sync, and each game runs its own death and story from there.
  bossFightOn(key) { const b = this.bosses?.[key], e = b?.e; return !!(e && !e.dead && e.hp > 0 && FIGHT[key]?.has(b.state)); }
  bossMode(key) {
    if (!this.live || !this.bm[key]) return 'solo';
    const r = this.bauth[key], theirs = r && r.from !== this.slot && this.peers.has(r.from) && performance.now() - r.at < 1200;
    if (this.bossFightOn(key)) return theirs ? 'mirror' : 'auth';
    // its intro, its fall: in HERO 1's story scene it's streamed from there, and a guest watching copies it as it plays
    if (theirs && r.from === 1 && this.watching?.()) return 'mirror';
    if (this.slot === 1 && this.staged(key)) return 'auth';
    return 'solo';
  }
  // (HERO 1) a boss on stage in a story scene here: up, shown, and near the camera
  staged(key) {
    if (!this.sceneParty?.()) return false;
    const b = this.bosses?.[key], st = this.bm[key];
    if (!b || !st || /^(dormant|gone|dead)$/.test(b.state || 'dormant')) return false;
    if (!(st.roots.length ? st.roots : this.broots(b)).some((r) => r.visible)) return false;
    const p = b.e?.pos || b.pos;
    return !p?.isVector3 || !this.cam || this.cam.position.distanceTo(p) < 90;
  }
  bossFight() { for (const k of Object.keys(this.bm)) if (this.bossFightOn(k)) return k; return ''; }

  // what a boss's hook, sound or effect does in this game: 1 run it, 2 send it to the copies
  // cls: 's' a state hook, 'h' a hitter's hook, 'b' any other hook, 'x' a sound or effect, 'p' a shot, a summons, a felled tree
  bgate(key, cls) {
    const mode = this.bossMode(key), ctx = this.bctx?.key === key ? this.bctx.k : '';
    if (mode === 'solo' || ctx === 'stream') return 1;
    if (mode === 'auth') {
      if (this.applying) return 1;
      if (ctx === 'fwd') return cls === 'h' ? 0 : cls === 'x' || cls === 's' ? 1 : 3;   // (someone else's blow: they had its clank and sparks)
      return cls === 's' || cls === 'h' ? 1 : 3;
    }
    if (this.applying) return cls === 's' ? 1 : 0;   // (another hero's hit coming in as health)
    return cls === 'b' ? 0 : 1;   // (the running game sends those)
  }
  bq(key, ev) { const st = this.bm[key]; if (st && st.q.length < 200) st.q.push(ev); }

  patchMirror(key, b) {
    const st = (this.bm[key] = { key, b, q: [], qAt: 0, sentAt: 0, fullAt: 0, lastS: {}, lastE: {}, lastN: [], lastM: [],
      nodes: null, roots: [], seen: new Set(), idx: new Map(), mats: [], goal: new Map(), gm: new Map(), fs: {}, fe: {}, snap: true, sn: 0,
      fx0: b.fx, sfx0: b.sfx, proj0: b.proj, en0: b.enemies, world0: b.world, orig: {} });
    // hooks, sounds, effects, shots, summons and felled trees: gated, and sent from the game running it
    const hooks0 = b.hooks;
    b.hooks = new Proxy(hooks0, { get: (t, n) => {
      const f = t[n];
      if (typeof f !== 'function' || typeof n !== 'string') return f;
      return (...a) => {
        const g = this.bgate(key, H_STATE.has(n) ? 's' : H_HIT.has(n) ? 'h' : 'b');
        if (g & 2) this.bq(key, { k: 'hk', n, a: ser(a, b) });
        return g & 1 ? f(...a) : undefined;
      };
    } });
    if (st.sfx0) b.sfx = (n, o) => {
      const g = this.bgate(key, 'x');
      if (g & 2) this.bq(key, { k: 'sx', n, o: ser(o, b) });
      return g & 1 ? st.sfx0(n, o) : undefined;
    };
    const wrapObj = (obj, special) => {
      if (!obj) return obj;
      const cache = new Map(), has = (n) => typeof n === 'string' && Object.hasOwn(special, n);
      return new Proxy(obj, {
        get: (t, n) => {
          const v = t[n];
          if (typeof v !== 'function') return v;
          if (!cache.has(n)) cache.set(n, has(n) ? (...a) => special[n](t, ...a) : v.bind(t));
          return cache.get(n);
        },
        set: (t, n, v) => { if (has('=' + String(n))) special['=' + String(n)](t, v); else t[n] = v; return true; },
      });
    };
    const fxSpecial = { '=shake': (t, v) => { const g = this.bgate(key, 'x'); if (g & 2) this.bq(key, { k: 'fx', m: '=shake', a: [r2(v)] }); if (g & 1) t.shake = v; } };
    for (const m of ['sparks', 'dust', 'ring', 'sprite', 'shatter', 'splat', 'motes']) {
      if (typeof st.fx0?.[m] !== 'function') continue;
      fxSpecial[m] = (t, ...a) => { const g = this.bgate(key, 'x'); if (g & 2) this.bq(key, { k: 'fx', m, a: ser(a, b) }); return g & 1 ? t[m](...a) : undefined; };
    }
    b.fx = wrapObj(st.fx0, fxSpecial);
    b.proj = wrapObj(st.proj0, { fire: (t, pos, vel, o = {}) => {
      const g = this.bgate(key, 'p');
      if (g & 2) this.bq(key, { k: 'pf', a: ser([pos, vel, { ...o, owner: null }], b), own: o.owner === b.e ? 1 : 0 });
      return g & 1 ? t.fire(pos, vel, o) : undefined;
    } });
    b.enemies = wrapObj(st.en0, { spawn: (t, ...a) => {
      const g = this.bgate(key, 'p');
      if (!(g & 1)) return null;
      const e = t.spawn(...a);
      if (e && (g & 2)) { const c = `${key}${st.sn++}`; e.cid = c; this.spawned.set(c, e); this.bq(key, { k: 'sp', a: ser(a, b), c }); }
      return e;
    } });
    b.world = wrapObj(st.world0, { fell: (t, s, dx, dz) => {
      const g = this.bgate(key, 'p');
      if ((g & 2) && s) this.bq(key, { k: 'fell', x: s.x, z: s.z, dx: r3(dx), dz: r3(dz) });
      return g & 1 ? t.fell(s, dx, dz) : undefined;
    } });
    // the brain: run here (on the nearest hero in the fight) and streamed, or copied
    b.heroes = (pl) => this.fightHeroes(key, pl);   // (a slam's shock, a ring on the floor: everyone in reach, not just its target)
    const up0 = b.update.bind(b);
    b.update = (dt, pl, t) => {
      const mode = this.bossMode(key);
      if (mode !== st.mode) {
        if (mode === 'mirror') st.snap = true;   // (copying from now: jump to the stream first)
        if (mode === 'auth') { st.fullAt = 0; st.lastN = []; st.lastS = {}; st.lastE = {}; st.lastM = []; b.minions ||= []; }   // (running it now: send everything; lists only a runner fills)
        st.mode = mode;
      }
      if (mode === 'mirror') return this.mirrorStep(st, dt);
      if (mode === 'solo') return up0(dt, pl, t);
      const c0 = this.bctx;
      this.bctx = { key, k: 'ai' };
      try { up0(dt, this.bossTarget(key, b, pl), t); }
      catch (err) { if (!st.warned) { st.warned = true; console.warn('boss', key, err); } }
      finally { this.bctx = c0; }
      this.bossStream(st);
      return undefined;
    };
    // a hit, an arrow, a pound on a copy: felt here at once (no damage), and sent to the game running it
    for (const n of ['onHit', 'onArrow', 'onPound', 'reflectedHit', 'allyStun']) {
      if (typeof b[n] !== 'function') continue;
      const f0 = b[n].bind(b);
      st.orig[n] = f0;
      b[n] = (...a) => {
        if (this.bossMode(key) !== 'mirror') return f0(...a);
        const c0 = this.bctx;
        this.bctx = { key, k: 'local' };
        let r;
        try { r = f0(...a); } finally { this.bctx = c0; }
        if (n === 'onHit' || r) {
          const args = n === 'onArrow' ? [{ pos: a[0]?.pos, fire: !!a[0]?.fire, dmg: a[0]?.dmg ?? 1 }] : a;
          this.send({ t: 'bhit', to: this.bauth[key].from, b: key, k: n, a: ser(args, b) });
        }
        return r;
      };
    }
    this.bnodes(st);   // (the model as built: the same order in every game)
  }

  // the hero a boss run here goes after: the nearest one in this fight, kept a moment so it doesn't flip mid-swing
  // everyone in a boss's fight, for a blow that lands on all in reach (a slam's shock, a ring running out across the
  // floor): this game's hero and, while the fight runs here, the other heroes' stand-ins (their hits are sent to their
  // own games, as its aimed blows are); alone, just the hero. Whoever it's chasing is always in it
  fightHeroes(key, pl) {
    const P = this.player, out = [];
    if (P && !P.dead) out.push(P);
    if (this.live && this.bossMode(key) === 'auth') {
      for (const h of this.peers.values()) if (h.seen && h.here && !h.down && !h.dead && h.bf === key) { h.bproxy.pos.copy(h.pos); out.push(h.bproxy); }
    }
    if (pl && !out.includes(pl)) out.push(pl);
    return out;
  }

  bossTarget(key, b, pl) {
    const now = performance.now(), e = b.e;
    const ok = (h) => h && h.seen && h.here && !h.down && !h.dead && h.bf === key;
    const tg = b.coopTg;
    if (tg && now - (b.coopAt || 0) < 2000 && (tg === pl ? !pl.dead : ok(tg.hero))) {
      if (tg !== pl) tg.pos.copy(tg.hero.pos);
      return tg;
    }
    let best = pl.dead ? null : pl, bd = best ? Math.hypot(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z) : 1e9;
    for (const h of this.peers.values()) {
      if (!ok(h)) continue;
      const d = Math.hypot(h.pos.x - e.pos.x, h.pos.z - e.pos.z);
      if (d < bd - 0.5) { best = h.bproxy; bd = d; }
    }
    b.coopTg = best || pl;
    b.coopAt = now;
    if (b.coopTg !== pl) b.coopTg.pos.copy(b.coopTg.hero.pos);
    return b.coopTg;
  }

  // every node of a boss's model (and its horse, its shield, its ward): kept in one list, added to when new parts appear
  broots(b) {
    const out = [];
    const add = (o) => { if (o?.isObject3D && !o.isScene && !out.includes(o)) out.push(o); };
    for (const [k, v] of Object.entries(b)) {
      if (NO_ROOT.has(k) || !v || typeof v !== 'object' || Array.isArray(v) || v.isVector3) continue;
      if (v.isObject3D) add(v);
      else { add(v.root); add(v.rig); }
    }
    return out;
  }
  bnodes(st) {
    for (const r of this.broots(st.b)) {
      if (st.roots.includes(r)) continue;
      st.roots.push(r);
      r.traverse((o) => { if (!st.seen.has(o)) { st.seen.add(o); st.idx.set(o, st.nodes?.length || 0); (st.nodes ||= []).push(o); } });
      st.mats = [];
      for (const o of st.nodes || []) for (const m of [].concat(o.material || [])) if (m && !st.mats.includes(m)) st.mats.push(m);
    }
    return st.nodes || [];
  }
  pcode(st, o) { const p = o.parent; return !p ? -2 : p === this.scene ? -1 : st.idx.has(p) ? st.idx.get(p) : -3; }

  // (the game running it) the boss, ~12 times a second: what changed, a rolling slice of the rest, all fields every 2 s;
  // split so no message passes the lobby's 16 KB
  bossStream(st) {
    const now = performance.now();
    if (now - st.sentAt < 80) return;
    st.sentAt = now;
    this.bsent[st.key] = now;
    const full = now - st.fullAt > 2000;
    if (full) st.fullAt = now;
    const fields = (o, last) => {
      const out = {};
      for (const [k, v] of Object.entries(o || {})) {
        if (NO_SYNC.has(k)) continue;
        const x = enc(v);
        if (x === undefined || (!full && same(x, last[k]))) continue;
        out[k] = x; last[k] = x;
      }
      return out;
    };
    const N = this.bnodes(st), L = st.lastN, q = [], p = [], v = [], s = [], par = [];
    const r0 = st.rr || 0;
    st.rr = N.length ? (r0 + 24) % N.length : 0;
    for (let i = 0; i < N.length; i++) {
      const o = N[i], l = (L[i] ||= {});
      const full = ((i - r0 + N.length) % N.length) < 24;   // (this tick's slice, sent whether it changed or not)
      const Q = o.quaternion, sg = Q.w < 0 ? -1 : 1;
      const qx = Math.round(Q.x * sg * 1000), qy = Math.round(Q.y * sg * 1000), qz = Math.round(Q.z * sg * 1000);
      if (full || qx !== l.qx || qy !== l.qy || qz !== l.qz) { q.push(i, qx, qy, qz); l.qx = qx; l.qy = qy; l.qz = qz; }
      const px = r3(o.position.x), py = r3(o.position.y), pz = r3(o.position.z);
      if (full || px !== l.px || py !== l.py || pz !== l.pz) { p.push(i, px, py, pz); l.px = px; l.py = py; l.pz = pz; }
      const sx = r3(o.scale.x), sy = r3(o.scale.y), sz = r3(o.scale.z);
      if (full || sx !== l.sx || sy !== l.sy || sz !== l.sz) { s.push(i, sx, sy, sz); l.sx = sx; l.sy = sy; l.sz = sz; }
      const vis = o.visible ? 1 : 0, pc = this.pcode(st, o);
      if (full || vis !== l.v) { v.push(i, vis); l.v = vis; }
      if (full || pc !== l.pc) { par.push(i, pc); l.pc = pc; }
    }
    const m = [];
    st.mats.forEach((mt, j) => {
      const f = r2(mt.uniforms?.uFlash?.value ?? 0), op = r2(mt.uniforms?.uOpacity?.value ?? mt.opacity ?? 1), l = (st.lastM[j] ||= {});
      if (full || f !== l.f || op !== l.op) { m.push(j, f, op); l.f = f; l.op = op; }
    });
    const head = { t: 'bst', b: st.key, s: fields(st.b, st.lastS), e: fields(st.b.e, st.lastE), m };
    const parts = [];
    for (const [k, arr, w] of [['q', q, 4], ['p', p, 4], ['sc', s, 4], ['v', v, 2], ['par', par, 2]])
      for (let i = 0; i < arr.length; i += w * 300) parts.push([k, arr.slice(i, i + w * 300)]);
    let msg = head;
    for (const [k, arr] of parts) {
      if (JSON.stringify(msg).length + arr.length * 6 > 14000) { this.send(msg); msg = { t: 'bst', b: st.key }; }
      msg[k] = msg[k] ? msg[k].concat(arr) : arr;
    }
    this.send(msg);
  }

  // (a copy) the stream from the game running it
  bstream(m) {
    const st = this.bm[m.b];
    if (!st) return;
    const now = performance.now(), key = m.b;
    if (now - (this.bsent[key] || 0) < 300 && this.slot < m.from) return;   // (both running it: the lower slot keeps it)
    this.bauth[key] = { from: m.from, at: now };
    Object.assign(st.fs, m.s); Object.assign(st.fe, m.e);
    const G = st.goal, put = (i) => { let g = G.get(i); if (!g) G.set(i, (g = {})); return g; };
    for (let j = 0; j + 3 < (m.q?.length || 0); j += 4) {
      const x = m.q[j + 1] / 1000, y = m.q[j + 2] / 1000, z = m.q[j + 3] / 1000;
      (put(m.q[j]).q ||= new THREE.Quaternion()).set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)));
    }
    for (let j = 0; j + 3 < (m.p?.length || 0); j += 4) (put(m.p[j]).p ||= V(0, 0, 0)).set(m.p[j + 1], m.p[j + 2], m.p[j + 3]);
    for (let j = 0; j + 3 < (m.sc?.length || 0); j += 4) (put(m.sc[j]).s ||= V(1, 1, 1)).set(m.sc[j + 1], m.sc[j + 2], m.sc[j + 3]);
    for (let j = 0; j + 1 < (m.v?.length || 0); j += 2) put(m.v[j]).v = m.v[j + 1];
    for (let j = 0; j + 1 < (m.par?.length || 0); j += 2) put(m.par[j]).pc = m.par[j + 1];
    for (let j = 0; j + 2 < (m.m?.length || 0); j += 3) st.gm.set(m.m[j], [m.m[j + 1], m.m[j + 2]]);
    if (this.bossMode(key) === 'mirror') { this.bapply(st.b, m.s); this.bapply(st.b.e, m.e); }
  }
  bapply(o, s) {
    if (!o) return;
    for (const [k, v] of Object.entries(s || {})) {
      if (NO_SYNC.has(k)) continue;
      const cur = o[k];
      if (cur?.isVector3) { if (Array.isArray(v)) cur.set(v[0], v[1], v[2]); }
      else if (Array.isArray(cur)) { if (Array.isArray(v)) for (let i = 0; i < v.length && i < cur.length; i++) cur[i] = v[i]; }
      else if (!Array.isArray(v) && (cur == null || typeof cur !== 'object')) o[k] = v;
    }
  }
  // (a copy) each frame: the model eased toward the stream
  mirrorStep(st, dt) {
    st.stepF = this.frame;
    const N = this.bnodes(st);
    if (st.snap) { this.bapply(st.b, st.fs); this.bapply(st.b.e, st.fe); }
    const k = st.snap ? 1 : 1 - Math.exp(-dt * 16);
    st.snap = false;
    for (const [i, g] of st.goal) {
      const o = N[i];
      if (!o) continue;
      if (g.v !== undefined) o.visible = !!g.v;
      if (g.pc !== undefined && g.pc !== -3 && this.pcode(st, o) !== g.pc) {
        const to = g.pc === -1 ? this.scene : g.pc >= 0 ? N[g.pc] : null;
        if (to && to !== o) to.add(o); else if (!to) o.removeFromParent();
      }
      if (g.q) o.quaternion.slerp(g.q, k);
      if (g.p) o.position.lerp(g.p, k);
      if (g.s) o.scale.lerp(g.s, k);
    }
    for (const [j, [f, op]] of st.gm) {
      const mt = st.mats[j];
      if (!mt) continue;
      if (mt.uniforms?.uFlash) mt.uniforms.uFlash.value = f;
      if (mt.uniforms?.uOpacity) mt.uniforms.uOpacity.value = op; else if (mt.opacity !== undefined && mt.transparent) mt.opacity = op;
    }
  }
  // (a copy) the boss's sounds, effects, shots, summons and felled trees, as the game running it had them
  bevents(m) {
    const st = this.bm[m.b];
    if (!st || !Array.isArray(m.ev) || this.bossMode(m.b) !== 'mirror' || this.bauth[m.b]?.from !== m.from) return;
    const b = st.b, D = (a) => deser(a, b), c0 = this.bctx;
    this.bctx = { key: m.b, k: 'stream' };
    try {
      for (const ev of m.ev) {
        try {
          if (ev.k === 'hk') b.hooks[ev.n]?.(...(D(ev.a) || []));
          else if (ev.k === 'sx') st.sfx0?.(ev.n, D(ev.o) ?? undefined);
          else if (ev.k === 'fx') { if (ev.m === '=shake') st.fx0.shake = Math.max(st.fx0.shake || 0, ev.a[0]); else st.fx0[ev.m]?.(...(D(ev.a) || [])); }
          else if (ev.k === 'pf') { const [p, v, o] = D(ev.a); st.proj0?.fire(p, v, { ...o, owner: ev.own ? b.e : null }); }
          else if (ev.k === 'sp') { const e = st.en0?.spawn(...(D(ev.a) || [])); if (e) { e.cid = ev.c; this.spawned.set(ev.c, e); } }
          else if (ev.k === 'fell') { const s = this.plantAt(ev.x, ev.z); if (s) st.world0.fell(s, ev.dx, ev.dz); }
        } catch (err) { console.warn('boss event', ev.k, err); }
      }
    } finally { this.bctx = c0; }
  }
  plantAt(x, z) {
    const k = Math.floor(x / 8) * 4096 + Math.floor(z / 8);
    return (this.world.grid?.get(k) || []).find((s) => s.plant && Math.abs(s.x - x) < 0.01 && Math.abs(s.z - z) < 0.01) || null;
  }
  // (the game running it) a hit, an arrow or a pound from a copy
  bhit(m) {
    const st = this.bm[m.b], f0 = st?.orig[m.k];
    if (!f0 || this.bossMode(m.b) !== 'auth') return;
    const c0 = this.bctx;
    this.bctx = { key: m.b, k: 'fwd' };
    try { f0(...(deser(m.a, st.b) || [])); } catch (err) { console.warn('boss hit', err); } finally { this.bctx = c0; }
  }
  bflush() {
    const now = performance.now();
    for (const st of Object.values(this.bm)) {
      if (!st.q.length || now - st.qAt < 50) continue;
      st.qAt = now;
      this.send({ t: 'bev', b: st.key, ev: st.q });
      st.q = [];
    }
  }

  // ---------------------------------------------------------------- the keep's goblins, the sky base's skeletons
  // each by its room and its turn in it (the same in every game), so hits and kills land everywhere; they chase the nearest hero
  patchGrunts() {
    const R = this.grunts;
    if (!R) return;
    this.gruntN = new Map();
    const spawn0 = R.spawn.bind(R), clear0 = R.clear.bind(R), hit0 = R.onHit.bind(R), dead0 = R.hooks.dead;
    R.spawn = (kind, pos, o = {}) => {
      const c = spawn0(kind, pos, o);
      if (c && o.room) {
        const w = this.keep?.rooms.includes(o.room) ? 'k' : 's', K = w === 'k' ? this.keep : this.skyBase;
        const n = this.gruntN.get(o.room) || 0;
        this.gruntN.set(o.room, n + 1);
        c.cid = `${w}${K?.rooms.indexOf(o.room)}.${n}`;
      }
      return c;
    };
    R.clear = (...a) => { this.gruntN.clear(); return clear0(...a); };
    R.onHit = (c, ...a) => {
      const hp0 = c.e.hp;
      const out = hit0(c, ...a);
      if (this.live && c.cid && c.e.hp < hp0) this.send({ t: 'gh', i: c.cid, d: r2(hp0 - c.e.hp) });
      return out;
    };
    R.hooks.dead = (c) => { if (c.remoteKill) { c.remoteKill = false; return; } dead0?.(c); };   // (the one who felled it gets the drop)
    R.pick = (c, P0) => (this.live ? this.pick(c.e, P0) : P0);
  }

  // where this hero is: the lands, the keep, the sky base, or which grotto
  place() {
    const G = this.G;
    return G.inJail ? 'j' : G.inGharn ? 'h' : G.inSky ? 's' : G.inKeep ? 'k' : G.inGrotto ? `g${this.grottos?.holes?.indexOf(G.grottoHole) ?? 0}` : 'o';
  }

  pick(e, pl) {
    const now = performance.now();
    if (e.coopTg && now - (e.coopAt || 0) < 1500 && !e.coopTg.dead) return e.coopTg;
    let best = pl.dead ? null : pl, bd = best ? Math.hypot(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z) : 1e9;
    for (const h of this.peers.values()) {
      if (!h.seen || h.down || h.dead || !h.here || Math.abs(h.pos.y - e.pos.y) > 30) continue;
      const d = Math.hypot(h.pos.x - e.pos.x, h.pos.z - e.pos.z);
      if (d < bd - 0.5) { best = h.proxy; bd = d; }
    }
    e.coopTg = best || pl;
    e.coopAt = now;
    return e.coopTg;
  }

  // progression a guest may not take in a HOST lobby (sigils, heart containers, chests)
  gate(kind) {
    if (this.applying || !this.guestGated) return false;
    const now = performance.now();
    if (now - this.gateT > 2500) { this.gateT = now; this.pipSay?.(kind === 'chest' ? 'Only Hero 1 can open chests.' : 'Only Hero 1 can take that.', 'coopgate', 3); this.sfx('deny'); }
    return true;
  }
  // progression taken here: tell the others
  did(kind, v) {
    if (!this.live || this.applying) return;
    if (kind === 'sigil') this.send({ t: 'sigil', k: v });
    else if (kind === 'heart') this.send({ t: 'mh', n: v });
  }

  // ---------------------------------------------------------------- the lamp
  get lampPos() {
    const th = this.world.treehouse, [x, z] = th.W(1.1, -1.3);
    return V(x, th.top + 0.62, z);
  }
  // each frame of play: the lamp's prompt, or picking a fallen hero up. 'stop' when the lamp's scene has started
  play(dt, inp, calm) {
    const P = this.player;
    // the treehouse's lamp, and any other lit for it (the crew's, by Kit: main.js extraLamps)
    [this.lampPos, ...(this.extraLamps || [])].some((L, i) => {
      if (!(calm && Math.hypot(P.pos.x - L.x, P.pos.z - L.z) < 1.9 && Math.abs(P.pos.y - (L.y - 0.62)) < 1.2)) return false;
      this.hud.prompt(this.on ? 'E / A  USE THE LAMP (CO-OP)' : 'E / A  LIGHT THE LAMP (CO-OP)', L);
      if (inp.use) { inp.use = false; this.lamp(L, i === 0); this.lampStop = true; }
      return true;
    });
    if (this.lampStop) { this.lampStop = false; return 'stop'; }
    // a fallen hero close by: hold E / A to pick them up
    if (this.live && !this.downed && P.state === 'free' && P.grounded) {
      let near = null, nd = 1.8;
      for (const h of this.peers.values()) { const d = h.pos.distanceTo(P.pos); if (h.down && d < nd) { near = h; nd = d; } }
      if (near) {
        this.revT = inp.useHeld ? this.revT + dt : 0;
        const k = Math.min(1, this.revT / 1.2);
        this.hud.prompt(k > 0 ? `PICKING UP HERO ${near.slot} ${'▮'.repeat(1 + Math.floor(k * 6))}` : `HOLD E / A  PICK UP HERO ${near.slot}`, near.pos.clone().setY(near.pos.y + 1));
        inp.use = false;
        if (k >= 1) {
          this.revT = 0;
          this.send({ t: 'up', to: near.slot });
          near.down = false;
          this.sfx('heal');
          this.fx.ring(near.pos.clone(), 0xff9ad8, 2.2, 0.5);
          this.fx.sparks(near.pos.clone().add(V(0, 1, 0)), 0xffc8ec, 14, 4);
        }
      } else this.revT = 0;
    }
    return '';
  }

  remark() {
    const G = this.G, n = G.got.filter(Boolean).length;
    if (this.live) return this.slot === 1 ? `${this.n} heroes now. I still do all the talking.` : 'Visiting? Wipe your boots. HERO 1 lives here.';
    if (this.on) return 'Lamp\'s lit. Nobody yet. Go on, they\'ll find you.';
    // one line for each stretch of the story, in its order (the TEST jumps' lineup), the latest first
    const b = (G.beasts || []).filter(Boolean).length;
    const LINES = [
      [G.gharnDone, 'Gharn\'s gone for good. Friends for the races, the fish and the gems? Light it.'],
      [G.prisonerFree && G.chainAt === 'ollo', 'Our Chainshot\'s on Ollo\'s carpet. Bring friends. And three thousand gems.'],
      [G.gkHordeDone, 'His hall\'s quiet, but Gharn\'s in there somewhere. Backup. Now.'],
      [G.prisonerFree, 'The gate\'s open and his army\'s off chasing that goblin. Good time for friends.'],
      [G.jailSeen, 'A jail full of skeletons and one sad goblin. Light it. Bring someone with potions.'],
      [G.fortKey, 'Gharn\'s own key! His roof, his door, whatever\'s under it. Bring everyone.'],
      [G.raceWon, 'Race champion! Ollo owes us a deal. Friends can watch you haggle.'],
      [G.archeryWon, 'Tournament champion. Now the island race. Friends ride too.'],
      [G.tourneyAsk, 'An archery tournament? Bring friends. Somebody has to miss.'],
      [G.keyQuest >= 1, 'A key Ollo wants a thousand gems for. Light the lamp, split the bill.'],
      [G.fortDoorSeen, 'A door on his roof with a skull for a lock. Friends? Yes.'],
      [G.fortRevealed, 'A whole fortress came up out of the sea. Call friends.'],
      [G.hasPegasus, 'A horse that FLIES, and you still want help. Fine.'],
      [G.won, 'We saved the lands. NOW you want friends?'],
      [G.shellDone, 'The Shade, then Gharn on the summit. Call help. Lots.'],
      [G.skyOpen, 'A castle in the sky, and you\'re playing with a lamp. Fine. Call help.'],
      [G.throneDone, 'Gharn ran off up to his sky base. Bring friends. More heroes to hide behind.'],
      [G.hasBow, 'The Hive Keep: goblins, ghosts, a throne. Light it. I\'m not going alone.'],
      [G.beastsDone, 'Three beasts down and Gharn\'s riding out. Backup? Light it.'],
      [b > 0, `${b} beast${b > 1 ? 's' : ''} down, ${3 - b} to go. Light it if you want company.`],
      [G.swordDrawn, 'Big shiny sword, still wants backup. Light it.'],
      [G.bossDone, 'You beat the thief and left the sword in a rock. Sure. Call friends.'],
      [(G.placed || []).filter(Boolean).length === 3, 'The sigils are in, and a giant bug wants that sword. Light it. Quickly.'],
      [n === 3, 'All three sigils! Bram\'s waiting. Light it if you like.'],
      [n > 0, `${n} sigil${n > 1 ? 's' : ''}. Not bad. Light it if you want company.`],
    ];
    for (const [on, line] of LINES) if (on) return line;
    return 'Not one sigil, and you want help already? Fine. Light the lamp.';
  }

  lamp(L = this.lampPos, home = true) {
    const th = this.world.treehouse, P = this.player, G = this.G, floor = home ? th.top : L.y - 0.62;
    // the hero turns to the lamp; the camera looks across the two (in the hut: from its middle)
    P.facing = Math.atan2(L.x - P.pos.x, L.z - P.pos.z);
    const mid = P.pos.clone().lerp(L, 0.5).setY(floor);
    const d = V(L.x - P.pos.x, 0, L.z - P.pos.z).normalize(), side = V(-d.z, 0, d.x);
    if (home) { const [hx, hz] = th.W(-0.2, -0.3); if (side.dot(V(hx - mid.x, 0, hz - mid.z)) < 0) side.negate(); }
    const cam = mid.clone().addScaledVector(side, home ? 1.9 : 2.6).addScaledVector(d, -0.5).setY(floor + 1.45);
    this.sfx('fairy', { vol: 0.5, rate: 1.2 });
    this.startStory([{ say: 'PIP', text: this.remark(), ...this.PIP,
      tick: (dt) => {
        G.fairy = L.clone().add(V(0, 0.42, 0)).lerp(P.pos.clone().add(V(0, 1.5, 0)), 0.35);
        this.shot(cam, L.clone().lerp(P.pos.clone().add(V(0, 1.1, 0)), 0.5), dt, 3);
      } }], () => this.openLobby());
  }

  // ---------------------------------------------------------------- the lobby menu (main.js MENU, from 'coop')
  openLobby() {
    this.G.state = 'lobby';
    document.getElementById('pause').classList.remove('hidden');
    document.exitPointerLock?.();
    this.openMenu('coop', 'coop');
  }
  close() {
    document.activeElement?.blur?.();
    document.getElementById('pause').classList.add('hidden');
    this.G.state = 'play';
    this.lockPointer();
  }
  back() {
    const M = this.MENU;
    if (M.from === 'pause' && M.page === 'coop') { this.openMenu('main'); return; }   // (the pause menu's CO-OP page)
    if (M.page === 'coop') { this.close(); return; }
    this.openMenu(M.page === 'cooppriv' ? 'coopjoin' : 'coop');
  }
  say(m) { this.MENU.msg = m; this.renderMenu(); }

  items(page) {
    const H = this.host, F = this.find, back = { t: 'BACK', a: () => this.back() };
    const field = (k, label, obj, key, pw = false) => ({ t: label, field: { k, v: obj[key], pw, set: (v) => { obj[key] = v; } }, a: () => this.focus(k) });
    if (page === 'coophost') return [
      field('hname', 'NAME', H, 'name'),
      { t: `ACCESS &nbsp;${H.pub ? 'PUBLIC' : 'PRIVATE'}`, adj: () => { H.pub = !H.pub; }, a: () => { H.pub = !H.pub; this.renderMenu(); } },
      ...(H.pub ? [] : [field('hpw', 'PASSWORD', H, 'pw', true)]),
      { t: `PROGRESSION &nbsp;${H.shared ? 'SHARED' : 'HOST'}`, adj: () => { H.shared = !H.shared; }, a: () => { H.shared = !H.shared; this.renderMenu(); } },
      { t: `MASTER QUEST &nbsp;${H.master ? 'ON' : 'OFF'}`, adj: () => { H.master = !H.master; }, a: () => { H.master = !H.master; this.renderMenu(); } },
      { t: 'OPEN LOBBY', a: () => this.create() },
      back,
    ];
    if (page === 'coopjoin') {
      const list = F.list;
      const rows = !list ? [{ t: 'LOOKING...', dim: true, a: () => {} }]
        : list.length ? list.map((l) => ({ t: `${l.name.toUpperCase()} &nbsp;${l.players}/${l.max || 3}${l.settings?.shared ? ' SHARED' : ''}${l.settings?.master ? ' MASTER' : ''}`, a: () => this.join(l.id, l.name) }))
          : [{ t: 'NO PUBLIC LOBBIES', dim: true, a: () => {} }];
      return [...rows, { t: 'PRIVATE LOBBY', a: () => this.openMenu('cooppriv') }, { t: 'REFRESH', a: () => this.refresh() }, back];
    }
    if (page === 'cooppriv') return [field('jname', 'NAME', F, 'name'), field('jpw', 'PASSWORD', F, 'pw', true), { t: 'JOIN', a: () => this.joinPrivate() }, back];
    // the lamp's first page
    if (!this.on) return [
      { t: 'HOST A LOBBY', a: () => this.openMenu('coophost') },
      { t: 'JOIN A LOBBY', a: () => { this.openMenu('coopjoin'); this.refresh(); } },
      back,
    ];
    const S = this.settings;
    return [
      { t: `LOBBY &nbsp;${(this.lobbyName || '').toUpperCase()}`, dim: true, a: () => {} },
      ...[1, 2, 3].map((s) => {
        const h = this.peers.get(s);
        if (s === this.slot || !h) return { t: `HERO ${s} &nbsp;${s === this.slot ? 'YOU' : 'OPEN'}`, dim: s !== this.slot, a: () => {} };
        if (!h.seen) return { t: `HERO ${s} &nbsp;HERE`, dim: true, a: () => {} };
        if (!h.here) return { t: `HERO ${s} &nbsp;IN ${placeName(h.place)}`, dim: true, a: () => {} };
        return { t: `HERO ${s} &nbsp;${h.down ? 'GO HELP' : 'GO TO'}`, a: () => this.warp(h) };   // (beside them)
      }),
      { t: `PROGRESSION &nbsp;${S.shared ? 'SHARED' : 'HOST'}`, dim: true, a: () => {} },
      { t: `MASTER QUEST &nbsp;${S.master ? 'ON' : 'OFF'}`, dim: true, a: () => {} },
      { t: this.slot === 1 ? 'CLOSE LOBBY' : 'LEAVE LOBBY', a: () => { this.leave(); this.say(this.slot === 1 ? 'LOBBY CLOSED' : 'LEFT THE LOBBY'); } },
      back,
    ];
  }

  // text boxes in the menu: typing goes to them, not the game
  fields() {
    const menu = document.getElementById('menu');
    if (!menu) return;
    menu.addEventListener('input', (e) => {
      const el = e.target.closest?.('.fld');
      if (!el) return;
      const it = this.items(this.MENU.page).find((x) => x.field?.k === el.dataset.fk);
      it?.field.set(el.value.slice(0, el.maxLength || 32));
    });
    menu.addEventListener('keydown', (e) => {
      const el = e.target.closest?.('.fld');
      if (!el) return;
      e.stopPropagation();   // (the game's keys stay out of it)
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        el.blur();
        if (e.key !== 'Escape') { this.MENU.sel = Math.min(this.items(this.MENU.page).length - 1, this.MENU.sel + 1); this.renderMenu(); }
      }
    });
    menu.addEventListener('keyup', (e) => { if (e.target.closest?.('.fld')) e.stopPropagation(); });
  }
  focus(k) {
    const el = document.querySelector(`#menu .fld[data-fk="${k}"]`);
    if (el) { el.focus(); el.select?.(); }
  }
  typing() { return !!document.activeElement?.classList?.contains('fld'); }

  async api(path, body) {
    const r = await fetch(LOBBY + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    return r.json().catch(() => ({ error: 'BAD REPLY' }));
  }

  async refresh() {
    this.find.list = null;
    if (this.MENU.page === 'coopjoin') this.renderMenu();
    try {
      const r = await this.api('/lobbies');
      this.find.list = (r.lobbies || []).filter((l) => (l.v | 0) === PROTO);
    } catch { this.find.list = []; this.MENU.msg = 'NO CONNECTION'; }
    if (this.MENU.page === 'coopjoin') this.renderMenu();
  }

  async create() {
    const H = this.host;
    if (this.busy) return;
    if (H.name.trim().length < 2) { this.sfx('deny'); this.say('NAME THE LOBBY'); return; }
    if (!H.pub && !H.pw) { this.sfx('deny'); this.say('A PRIVATE LOBBY NEEDS A PASSWORD'); return; }
    this.busy = true;
    this.say('OPENING...');
    try {
      const r = await this.api('/lobbies', { name: H.name.trim(), pw: H.pw, public: H.pub, seed: this.seed, settings: { shared: H.shared, master: H.master }, v: PROTO });
      if (r.error || !r.id) { this.sfx('deny'); this.say(String(r.error || 'COULD NOT OPEN').toUpperCase()); return; }
      this.settings = { shared: H.shared, master: H.master };
      this.connect(r.id, r.token, { name: r.name });
    } catch { this.sfx('deny'); this.say('NO CONNECTION'); }
    finally { this.busy = false; }
  }

  join(id, name) {
    if (this.on || this.ws) return;
    this.say('JOINING...');
    this.connect(id, null, { name, fresh: true });
  }
  async joinPrivate() {
    const F = this.find;
    if (this.busy) return;
    if (!F.name.trim() || !F.pw) { this.sfx('deny'); this.say('NAME AND PASSWORD'); return; }
    this.busy = true;
    this.say('LOOKING...');
    try {
      const r = await this.api('/join', { name: F.name.trim(), pw: F.pw });
      if (r.error || !r.id) { this.sfx('deny'); this.say(String(r.error || 'NOT FOUND').toUpperCase()); return; }
      if ((r.v | 0) !== PROTO) { this.sfx('deny'); this.say('THAT LOBBY RUNS ANOTHER VERSION'); return; }
      this.join(r.id, r.name);
    } catch { this.sfx('deny'); this.say('NO CONNECTION'); }
    finally { this.busy = false; }
  }

  // ---------------------------------------------------------------- the line to the lobby
  connect(id, token, o = {}) {
    this.drop();
    this.id = id; this.token = token; this.lobbyName = o.name || ''; this.fresh = !!o.fresh;
    this.leaving = false; this.helloed = false;
    const ws = new WebSocket(`${WSS}/lobby/${id}${token ? `?token=${token}` : ''}`);
    this.ws = ws;
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.recv(m); };
    ws.onclose = (e) => { if (this.ws === ws) this.closed(e); };
    ws.onerror = () => {};
  }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  drop() {
    if (!this.ws) return;
    const w = this.ws;
    this.ws = null;
    try { w.close(1000, 'bye'); } catch {}
  }
  leave() {
    this.leaving = true;
    this.drop();
    this.reset();
  }
  reset() {
    for (const h of this.peers.values()) h.dispose();
    this.peers.clear();
    if (this.slot > 1) this.tint(1);
    this.on = false; this.slot = 0; this.helloed = false;
    if (this.downed) this.wipeCheck();
  }
  closed(e) {
    this.ws = null;
    if (this.leaving) return;
    if (!this.helloed) {
      this.reset();
      this.sfx('deny');
      if (this.G.state === 'lobby') this.say('COULD NOT JOIN. FULL OR CLOSED');
      else this.hud.toast('COULD NOT REJOIN THE LOBBY');
      return;
    }
    const why = e.code === 4000 ? 'HERO 1 CLOSED THE LOBBY' : e.code === 4002 ? 'REMOVED FROM THE LOBBY' : this.slot === 1 ? 'LOBBY LOST' : 'LOST THE LOBBY';
    // a guest whose line dropped tries again (the host's room ends with the host)
    if (this.slot > 1 && e.code !== 4000 && e.code !== 4002 && (this.retries || 0) < 3) {
      this.retries = (this.retries || 0) + 1;
      const id = this.id, name = this.lobbyName;
      this.hud.toast('RECONNECTING...');
      this.reset();
      setTimeout(() => { if (!this.on && !this.ws) this.connect(id, null, { name }); }, 2000);
      return;
    }
    this.reset();
    this.hud.toast(why);
    if (this.G.state === 'lobby') this.renderMenu();
  }

  myItems() { return Object.keys(ITEMS).filter((f) => this.G[f] || (f === 'coopBow' && this.G.hasBow)); }

  // the CO-OP page's GO TO: just behind another hero in the same place
  warp(h) {
    const P = this.player, G = this.G;
    const busy = this.downed || P.dead || this.riding?.() || G.cine || !['free', 'hurt'].includes(P.state);
    if (busy || !h.here || !h.seen) { this.sfx('deny'); this.say(busy ? 'NOT RIGHT NOW' : 'CAN\'T REACH THEM'); return; }
    const F = V(Math.sin(h.f), 0, Math.cos(h.f)), R = V(-F.z, 0, F.x);
    let to = null;
    for (const [b, s] of [[-1.2, 0.8], [-1.2, -0.8], [0, 1.2], [0, -1.2], [1.2, 0], [0, 0]]) {
      const p = h.pos.clone().addScaledVector(F, b).addScaledVector(R, s);
      p.y = this.world.ground(p.x, p.z, h.pos.y + 1.2);
      if ([p.x, p.y, p.z].every(Number.isFinite) && Math.abs(p.y - h.pos.y) < 1.5 && !this.world.pointSolid?.(p.clone().add(V(0, 0.9, 0)))) { to = p; break; }
    }
    if (!to) { this.sfx('deny'); this.say('CAN\'T REACH THEM'); return; }
    if (G.state === 'pause') this.setPause(false); else if (G.state === 'lobby') this.close();
    P.spawn(to, h.f);
    this.snapCam?.();
    this.sfx('beam', { rate: 1.3, vol: 0.6 });
    this.fx.ring(to.clone(), parseInt(COL[this.slot].slice(1), 16), 2.2, 0.5);
  }

  // the minigames' little channel between the heroes here: archery hits, fish banked, a race entered or finished
  mg(ev) { if (this.live) this.send({ t: 'mg', ...ev }); }
  // a guest in a party: HERO 1 leads it in and out of places (onGo takes them along)
  follower() { return this.live && this.slot !== 1 && !this.going; }
  here() { return [...this.peers.entries()].filter(([, h]) => h.seen && h.here).map(([s]) => s); }
  colorOf(slot) { return parseInt((COL[slot] || '#ffffff').slice(1), 16); }

  recv(m) {
    const G = this.G;
    switch (m.t) {
      case 'hello':
        if ((m.v | 0) !== PROTO) { this.leave(); this.say('THAT LOBBY RUNS ANOTHER VERSION'); return; }
        this.helloed = true; this.on = true; this.retries = 0;
        this.slot = m.slot;
        this.lobbyName = m.name;
        this.settings = { shared: !!m.settings?.shared, master: !!m.settings?.master };
        for (const s of m.peers || []) this.hero(s);
        if (this.slot > 1) this.tint(this.slot);
        this.lastItems = ''; this.gearT = 9; this.lastSig = '';
        if (this.slot === 1) {
          this.say('LOBBY OPEN. WALK AWAY ANY TIME');
          this.hud.toast(`LOBBY ${m.name.toUpperCase()} IS OPEN`);
        } else if (this.fresh) {
          this.say('GETTING HERO 1\'S WORLD...');
          this.send({ t: 'want', to: 1, items: this.myItems() });
        } else {
          this.hud.banner(`HERO ${this.slot}`, `${m.name.toUpperCase()}`);
          this.send({ t: 'items', f: this.myItems() });
        }
        if (G.state === 'lobby' && this.MENU.page === 'coop') this.renderMenu();
        break;
      case 'mg': this.onMg?.(m); break;   // (the minigames' own events: see main.js)
      case 'give': if (m.from === 1 && this.slot !== 1) this.onGive?.(m); break;     // (HERO 1's scene hands this hero their share: the sword, the bow...)
      case 'after': if (m.from === 1 && this.slot !== 1) this.onAfter?.(m); break;   // (what HERO 1's scene leads on to here: the end)
      case 'go': if (m.from === 1 && this.slot !== 1) this.goWant = m; break;   // (HERO 1 went in or out: the party follows)
      case 'sc': this.onScene?.(m); break;  // (another hero's scene, for those near to watch along: see main.js)
      case 'sh': if (this.hero(m.from)?.here) this.onShot?.(m); break;   // (another hero's arrow: a ghost of it flies here)
      case 'join':
        this.hero(m.slot);
        this.hud.toast(`HERO ${m.slot} JOINED`);
        this.sfx('fairy', { vol: 0.5 });
        this.gearT = 9;
        if (G.state === 'lobby' && this.MENU.page === 'coop') this.renderMenu();
        break;
      case 'left': {
        const h = this.peers.get(m.slot);
        if (h) { h.dispose(); this.peers.delete(m.slot); }
        this.onLeft?.(m.slot);   // (their scene, if this hero was watching it, ends here)
        this.hud.toast(`HERO ${m.slot} LEFT`);
        if (G.state === 'lobby' && this.MENU.page === 'coop') this.renderMenu();
        this.wipeCheck();
        break;
      }
      case 'closed': this.leaving = true; this.drop(); this.reset(); this.hud.toast('HERO 1 CLOSED THE LOBBY'); break;
      case 'kicked': this.leaving = true; this.drop(); this.reset(); this.hud.toast('REMOVED FROM THE LOBBY'); break;
      case 'p': this.hero(m.from)?.pose(m); break;
      case 'g': this.hero(m.from)?.gear(m.props); break;
      case 'want':   // (host) a guest wants this world: send it, standing just behind HERO 1
        if (this.slot !== 1) break;
        this.grant(m.items, m.from);
        this.send({ t: 'world', to: m.from, snap: this.worldFor(m.from), s: story(this) });
        break;
      case 'world':  // (guest) HERO 1's world: reload into it
        if (this.slot > 1 && m.from === 1 && m.snap) this.boot(m.snap, m.s);
        break;
      case 'sig':    // (guest) the host's story so far
        if (m.from === 1) this.hostSig = m.s;
        break;
      case 'purse':  // (guest) the shared purse, as the host has it (and the host's gem bag: Kib's bags are the party's)
        if (m.from === 1 && Number.isFinite(m.cap) && m.cap > (G.purse || 999)) this.setPurse?.(m.cap);
        if (m.from === 1 && Number.isFinite(m.n)) { this.setCoins(m.n); this.lastCoins = G.coins; }
        break;
      case 'gems':
        if (Number.isFinite(m.d)) { this.setCoins(G.coins + m.d); this.lastCoins = G.coins; }
        break;
      case 'items': this.grant(m.f, m.from); break;
      case 'eh': {
        const e = typeof m.i === 'string' ? this.spawned.get(m.i) : this.byCid[m.i];   // (an island foe, or one a boss called up)
        if (!e || e.dead || e.state === 'dying' || !Number.isFinite(m.d)) break;
        e.hp -= m.d;
        e.flash = 0.13;
        if (e.hp <= 0) { e.remoteKill = true; e.state = 'dying'; e.t = 0; e.flash = 1; }
        break;
      }
      case 'chest': this.applyChest(m.w, m.i); break;
      case 'door': {
        const K = m.w === 's' ? this.skyBase : this.keep, dr = K?.doors[m.i];
        if (dr && !dr.opened) { this.applying = true; try { K.openDoor(dr, true); } finally { this.applying = false; } }
        break;
      }
      case 'sigil':
        if (Number.isInteger(m.k) && !G.got[m.k]) { this.applying = true; try { this.grab(m.k); } finally { this.applying = false; } this.hud.toast(`HERO ${m.from} TOOK A SIGIL`); }
        break;
      case 'mh': {
        const P = this.player;
        if (Number.isFinite(m.n) && m.n > P.maxHearts) { P.maxHearts = Math.min(12, m.n); P.hearts = P.maxHearts; this.hud.hearts(P.hearts, P.maxHearts); this.hud.toast(`HERO ${m.from} FOUND A HEART CONTAINER`); }
        break;
      }
      case 'up': if (this.downed) this.revived(m.from); break;
      case 'bh': {   // a boss hit in another hero's game
        const B = this.bossAt?.[m.b];
        if (!B || !Number.isFinite(m.hp)) break;
        const rec = this.party[m.b], now = performance.now();
        const lo = rec && (rec.hp <= 0 || now - rec.at < FRESH) ? Math.min(rec.hp, m.hp) : m.hp;
        this.party[m.b] = { hp: lo, at: now, told: rec?.told };
        if (B.active()) this.bossApply(m.b, Math.max(m.d || 0, B.hp() - m.hp), m.hp);
        else if (m.hp <= 0 && !rec?.told) { this.party[m.b].told = true; this.hud.toast(`HERO ${m.from} BEAT ${B.name()}`); }
        break;
      }
      case 'bs': {   // another hero started a boss fight (HERO 1's: the party's, so a guest who can goes in with them)
        const B = this.bossAt?.[m.b];
        if (m.from === 1 && this.slot !== 1 && B && !(this.inFight ? this.inFight(m.b) : B.active())) {
          if (this.tryJoin(m.b)) break;
          this.joinWant = { key: m.b, at: performance.now() };   // (busy: still watching the intro, say. In once free)
        }
        if (B && !B.active()) this.hud.toast(`HERO ${m.from} IS FIGHTING ${B.name()}`);
        break;
      }
      case 'bst': this.bstream(m); break;    // the boss, from the game running it
      case 'bev': this.bevents(m); break;    // its sounds, effects, shots, summons
      case 'bhit': this.bhit(m); break;      // (running it) a hero's hit on a copy
      case 'hurt': {                         // a boss run in another game struck this hero
        if (!Number.isFinite(m.d)) break;
        const P = this.player, f = Array.isArray(m.f) ? V(m.f[0], m.f[1], m.f[2]) : P.pos.clone().addScaledVector(P.F, 1);
        P.hurt(m.d, f, !!m.h, !!m.u);
        break;
      }
      case 'gh': {   // a goblin or skeleton hit in another hero's game
        const R = this.grunts, c = R?.list.find((x) => x.cid === m.i);
        if (!c || ['dying', 'gone'].includes(c.state) || !Number.isFinite(m.d)) break;
        c.e.hp -= m.d;
        c.e.flash = 0.13;
        if (c.e.hp <= 0) { c.remoteKill = true; R.go(c, 'dying'); c.g.play('Faint', 0.06); }
        break;
      }
      default: break;
    }
  }

  hero(slot) {
    if (!slot || slot === this.slot || slot > 3) return null;
    if (!this.peers.has(slot)) this.peers.set(slot, new Hero(this, slot));
    return this.peers.get(slot);
  }

  // items shared: anything another hero has, this one gets (the bow as an item only: the story's bow stays the story's)
  grant(list, from) {
    if (!Array.isArray(list)) return;
    const G = this.G, got = [];
    for (const f of list) {
      if (!ITEMS[f] || G[f] || (f === 'coopBow' && G.hasBow)) continue;
      G[f] = true;
      if (f === 'hasMagic') this.setMP(this.MP_MAX);
      if (f === 'hasMap') this.hud.minimap?.(true);
      got.push(ITEMS[f]);
    }
    if (got.length && from) { this.hud.toast(`HERO ${from} SHARED: ${got.join(', ')}`); this.sfx('chest'); }
  }

  // (host) this world for a guest, with them just behind HERO 1
  worldFor(slot) {
    const s = this.snapshot(), P = this.player;
    const side = slot === 2 ? 1 : -1, F = P.F, R = V(-F.z, 0, F.x);
    const at = P.pos.clone().addScaledVector(F, -1.1).addScaledVector(R, side * 0.9);
    const ok = [at.x, at.y, at.z].every(Number.isFinite) && !this.world.pointSolid?.(at.clone().add(V(0, 0.9, 0)));
    if (ok && P.grounded && !this.G.inGrotto) s.pos = [at.x, this.world.ground(at.x, at.z, at.y + 1.2), at.z];
    s.facing = P.facing;
    s.hearts = s.maxHearts;
    delete s.mapSeen;   // (the guest's map stays their own)
    return s;
  }

  // (guest) HERO 1's fight, in this game too: main.js sets it up here if this hero is free to go in (rate-limited)
  tryJoin(key) {
    const now = performance.now(), J = (this.joinAt ||= {});
    if (now - (J[key] || 0) < 400) return false;   // (a try that found them still busy, say the intro's last frame: again soon)
    J[key] = now;
    try { return !!this.joinFight?.(key); } catch (err) { console.warn('[coop] join', key, err); return false; }
  }

  // (guest) into the host's world: reload with it (the page boots from it once, then rejoins). What's this hero's own
  // stays theirs: their keys and buttons, their map (and the holes they found), a horse they paid for
  boot(snap, sig) {
    try {
      const mine = this.snapshot();
      snap = { ...snap, layout: mine.layout, mapSeen: mine.mapSeen ?? snap.mapSeen, holesFound: [...new Set([...(snap.holesFound || []), ...(mine.holesFound || [])])] };
      if (mine.hasHorse && !snap.hasHorse) Object.assign(snap, { hasHorse: true, horse: mine.horse });
      if (mine.hasPegasus && !snap.hasPegasus) Object.assign(snap, { hasPegasus: true, pegasus: mine.pegasus });
      if ((mine.post?.purse || 0) > (snap.post?.purse || 0)) snap.post = { ...(snap.post || {}), purse: mine.post.purse };
    } catch { /* (the host's world as it is) */ }
    try {
      sessionStorage.setItem(BOOT, JSON.stringify({ id: this.id, name: this.lobbyName, snap, sig, own: { jars: this.G.jars.slice(), items: this.myItems() } }));
    } catch { this.say('COULD NOT JOIN'); this.leave(); return; }
    this.leaving = true;
    this.drop();
    if (this.G.state === 'lobby') this.say('JOINING HERO 1...');
    else this.hud.toast('HERO 1 MOVED THE STORY ON');
    setTimeout(() => { location.search = `?seed=${snap.seed}&coop=1`; }, 250);
  }

  // main.js asks at boot: a guest on its way into a lobby? (a refresh drops it and lands on the title)
  static take(qs, seed) {
    if (!qs.has('coop')) return null;
    let b = null;
    try { b = JSON.parse(sessionStorage.getItem(BOOT) || 'null'); sessionStorage.removeItem(BOOT); } catch { b = null; }
    history.replaceState(null, '', `?seed=${seed}`);
    return b && b.snap && b.snap.seed === seed && b.id ? b : null;
  }
  resume(b) {
    const G = this.G;
    if (Array.isArray(b.own?.jars)) { G.jars = b.own.jars.slice(0, 3); this.hud.jars(G.jars); }
    this.grant(b.own?.items);
    this.bootSig = b.sig || '';   // (the host's story this boot came from: only a newer one reloads again)
    this.connect(b.id, null, { name: b.name });
  }

  applyChest(w, i) {
    const K = w === 's' ? this.skyBase : this.keep, r = K?.rooms[i], c = r?.chest;
    if (!c || c.open) return;
    // the lid opens and keys come along; items and gems arrive through the shared items and purse
    c.open = true;
    if (c.lid) c.lid.rotation.x = -1.6;
    if (c.kind === 'key') { K.keys++; K.hooks.key?.(K.keys); }
    else if (c.kind === 'map') { K.hasMap = K.hasCompass = true; }
    else if (c.kind === 'boss') { K.bossKey = true; if (c.glow) c.glow.visible = false; }
  }

  // ---------------------------------------------------------------- falling and getting up
  // main.js: the hero fainted for good (no fairy). True while others stand: kneel and wait for a hand
  onDead() {
    if (!this.live) return false;
    const P = this.player;
    this.downed = true;
    this.G.downed = true;
    P.reviving = true;
    P.layer('Kneel', { ts: 1, fadeIn: 0.4 });
    this.hud.toast('DOWN! ANOTHER HERO CAN PICK YOU UP');
    this.send(this.pose());
    this.wipeCheck();
    return true;
  }
  downChanged() { this.wipeCheck(); }
  wipeCheck() {
    if (!this.downed) return;
    if ([...this.peers.values()].some((h) => !h.down && !h.dead)) return;
    this.downed = false;
    this.G.downed = false;
    this.gameOver();   // all heroes down
  }
  revived(from) {
    const P = this.player;
    this.downed = false;
    this.G.downed = false;
    P.revive(P.pos.clone(), P.facing);
    P.hearts = Math.max(1, Math.ceil(P.maxHearts / 2));
    this.hud.hearts(P.hearts, P.maxHearts);
    this.sfx('heal');
    this.fx.ring(P.pos.clone(), 0xff9ad8, 2.6, 0.5);
    this.hud.toast(`HERO ${from} PICKED YOU UP`);
    this.music();
  }
  music() {
    const G = this.G;
    this.audio.music(G.inSky ? 'sky' : G.inKeep ? 'keep' : G.bossDone && !G.throneDone ? 'storm' : 'overworld');
  }
  // the game over menu in a lobby: try again where you are (the lobby stays), or leave it
  goItems() {
    if (!this.on) return null;
    return [
      { t: 'TRY AGAIN', a: () => this.retry() },
      { t: this.slot === 1 ? 'CLOSE LOBBY & QUIT' : 'LEAVE LOBBY & QUIT', a: () => { this.leave(); location.search = `?seed=${this.seed}&title=load`; } },
    ];
  }
  retry() {
    const P = this.player, G = this.G;
    const c = G.checkpoint;
    const at = c && [c.x, c.y, c.z].every(Number.isFinite) ? c.clone() : P.pos.clone();
    P.revive(at, P.facing);
    P.hearts = P.maxHearts;
    this.party = {};   // (everyone fell: the bosses start over)
    this.hud.hearts(P.hearts, P.maxHearts);
    document.getElementById('gameover')?.classList.add('hidden');
    G.state = 'play';
    this.music();
    this.lockPointer();
    this.sfx('enter');
  }

  // ---------------------------------------------------------------- what this hero sends
  pose() {
    const P = this.player, q = [];
    for (const b of P.skel.bones) {
      const o = b.quaternion, s = o.w < 0 ? -1 : 1;
      q.push(Math.round(o.x * s * 1000), Math.round(o.y * s * 1000), Math.round(o.z * s * 1000));
    }
    const hb = P.skel.bones[this.hipsI], rb = P.skel.bones[this.rootI];
    const m = { t: 'p', x: r2(P.pos.x), y: r2(P.pos.y), z: r2(P.pos.z), f: r3(P.model.rotation.y), q,
      hh: Math.round(P.hearts * 2), mh: P.maxHearts };
    if (hb) m.hp = hb.position.toArray().map((v) => Math.round(v * 1000));
    if (rb) m.rp = rb.position.toArray().map((v) => Math.round(v * 1000));
    if (this.downed) m.dn = 1;
    if (P.state === 'dead') m.st = 'd';
    if (P.state === 'attack') m.a = 1;
    if (this.G.nightLight) m.lt = 1;   // (your fairy's light, for the others to see and to show on their map)
    if (!P.grounded) m.air = 1;
    const hu = this.heldOut?.();   // (something held up over their head: its kind and where it is)
    if (hu) m.hu = hu;
    const bf = this.bossFight();
    if (bf) m.bf = bf;
    const w = this.place();
    if (w !== 'o') m.w = w;
    for (const [k, o] of Object.entries(this.extraSrc)) {
      if (!o?.visible) continue;
      m[k] = [r3(o.position.x - P.pos.x), r3(o.position.y - P.pos.y), r3(o.position.z - P.pos.z), r3(o.quaternion.x), r3(o.quaternion.y), r3(o.quaternion.z), r3(o.quaternion.w)];
    }
    return m;
  }
  gear() {
    const out = {};
    for (const [n, g] of Object.entries(this.player.props)) out[n] = [g.visible ? 1 : 0, g.parent?.name || '', g.matrix.elements.map((v) => Math.round(v * 10000) / 10000)];
    return out;
  }

  // every frame, whatever the game is doing (the others keep moving while you're in a menu)
  update(dt, camera) {
    const G = this.G;
    this.cam = camera;
    this.frame = (this.frame || 0) + 1;
    if (this.lastCoins == null || !this.live) this.lastCoins = G.coins;
    if (!this.on) return;
    this.pingT += dt;
    if (this.pingT > 20) { this.pingT = 0; this.send({ t: 'ping' }); }
    this.hideAll = !!this.heroesHidden?.();
    for (const h of this.peers.values()) { h.update(dt, camera); h.bubble?.update(dt, camera); }
    if (!this.peers.size) return;
    // bosses in HERO 1's story scenes: streamed from there even when no update runs them (a scene's own clock), copied
    // in a guest watching; and HERO 1's fight is the party's: a guest goes in as soon as they're free to
    for (const [key, st] of Object.entries(this.bm)) {
      if (this.slot === 1) { if (this.staged(key) && performance.now() - (this.bsent[key] || 0) > 150) this.bossStream(st); continue; }
      const mode = this.bossMode(key);
      if (mode === 'mirror' && !(this.bstaged ||= {})[key]) {   // (copying HERO 1's boss: its room, its stage made ready here first)
        this.bstaged[key] = true;
        try { this.stageBoss?.(key); } catch (err) { console.warn('[coop] stage', key, err); }
      }
      if (mode === 'mirror' && st.stepF !== this.frame) this.mirrorStep(st, dt);
      const r = this.bauth[key];
      const joined = this.inFight ? this.inFight(key) : this.bossFightOn(key);
      if (r?.from === 1 && performance.now() - r.at < 1200 && FIGHT[key]?.has(st.fs.state) && !joined) this.tryJoin(key);
    }
    const jw = this.joinWant;
    if (jw && this.slot !== 1) {
      if (performance.now() - jw.at > 30000 || this.inFight?.(jw.key)) this.joinWant = null;
      else if (this.tryJoin(jw.key)) this.joinWant = null;
    }
    this.bflush();
    // HERO 1 leads the party in and out of places: where HERO 1 goes, everyone's taken along (as soon as they're free)
    const w0 = this.place();
    if (this.slot === 1 && (w0 !== this.lastWent || (this.goT = (this.goT || 0) + dt) > 3)) { this.lastWent = w0; this.goT = 0; const P = this.player; this.send({ t: 'go', w: w0, at: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z), r3(P.facing)] }); }
    if (this.goWant) { const m = this.goWant; if (m.w === w0) this.goWant = null; else if (this.onGo?.(m)) this.goWant = null; }
    this.sendT += dt;
    if (this.sendT >= POSE_EVERY) { this.sendT = 0; this.send(this.pose()); }
    this.gearT += dt;
    const gs = JSON.stringify(this.gear());
    if (gs !== this.lastGear || this.gearT > 4) { this.lastGear = gs; this.gearT = 0; this.send({ t: 'g', props: JSON.parse(gs) }); }
    // the purse: gems found or spent here go to everyone; the host's count settles any drift
    if (G.coins !== this.lastCoins) { this.send({ t: 'gems', d: G.coins - this.lastCoins }); this.lastCoins = G.coins; }
    this.itemT += dt;
    if (this.itemT > 1) {
      this.itemT = 0;
      const it = this.myItems().join();
      if (it !== this.lastItems) { this.lastItems = it; this.send({ t: 'items', f: this.myItems() }); }
    }
    if (this.slot === 1) {
      this.purseT += dt;
      if (this.purseT > 4) { this.purseT = 0; this.send({ t: 'purse', n: G.coins, cap: G.purse || 999 }); }
      this.sigT += dt;
      const s = story(this);
      if (s !== this.lastSig || this.sigT > 3) { this.lastSig = s; this.sigT = 0; this.send({ t: 'sig', s }); }
    } else if (this.hostSig) {
      // behind the host's story for a few seconds (and free to go): reload into the host's world
      const mine = story(this), behind = this.hostSig !== this.bootSig && [...this.hostSig].some((c, i) => c === '1' && mine[i] !== '1');
      this.behindT = behind && G.state === 'play' && !this.downed ? this.behindT + dt : 0;
      // (right after HERO 1's story scene: at once, the scene's world is theirs. Otherwise a few seconds' grace)
      const quick = performance.now() - (this.partyEndAt || -1e9) < 6000;
      if (this.behindT > (quick ? 0.4 : 5)) { this.behindT = -30; this.partyEndAt = 0; this.send({ t: 'want', to: 1, items: this.myItems() }); }
    }
  }

  // the others on Wren's map
  marks() {
    const out = [];
    for (const h of this.peers.values()) if (h.seen && h.here) out.push({ x: h.pos.x, z: h.pos.z, kind: 'hero', color: COL[h.slot], light: h.light });
    return out;
  }
}
