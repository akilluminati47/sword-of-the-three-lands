// CO-OP: up to three heroes through the lobby Worker (lobby-worker/, on Cloudflare). The treehouse lamp opens it: Pip has a
// word, then the lobby menu (host public or private, or join one). HERO 1 hosts in green, HERO 2 wears red, HERO 3 blue.
// The host's world is the party's: a guest reloads into the host's snapshot when joining, and again if the host's story moves
// on without them. Shared: the gem purse, items, keep chests and doors, hits on the island's foes. Progression: HOST (only
// HERO 1 takes sigils, heart containers and chests) or SHARED (anyone does, for everyone). A hero at 0 hearts with no fairy
// kneels until another holds E / A by them; all down is game over. Master quest: foes hit harder, take more and come back
// sooner, by party size. Heroes never hurt or block each other. Bosses: every game fights its own copy, but the health is
// the party's (a hit anywhere is a hit everywhere; one beaten is beaten for all). The keep's and the sky base's goblins and
// skeletons share hits too. A hero somewhere else (the keep, the sky base, a grotto) isn't drawn; the pause menu's CO-OP
// page goes to a hero in the same place. Hurt heroes flash red; name tags carry their hearts.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { U } from './ps1.js';

export const LOBBY = 'https://three-lands-lobby.akilluminati47.workers.dev';
const WSS = LOBBY.replace(/^http/, 'ws');
const PROTO = 1;
const BOOT = 'coopBoot';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COL = { 1: '#7ae05a', 2: '#ff6a58', 3: '#6aa8ff' };
const HUE = { 2: 2, 3: 218 };   // the tunic and cap, hue in degrees (HERO 1 keeps the green)
const ITEMS = { hasChain: 'CHAINSHOT', hasMagic: 'FIRE ARROWS', hasBoots: 'FLOAT BOOTS', hasHammer: 'QUAKE HAMMER', hasMap: 'MAP', hasOcarina: 'OCARINA', coopBow: 'BOW' };
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const PLACE = { k: 'THE KEEP', s: 'THE SKY BASE', g: 'A GROTTO' };
const placeName = (w) => PLACE[w?.[0]] || 'THE LANDS';
const OFF = /^(dormant|sleep|intro|cine|emerge|idle|dying|dead|die|gone)$/;   // a boss not in its fight
const FRESH = 120000;   // (a boss's party health this old is from a fight long over)
const HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
// the story so far, as flags: a guest behind the host on any of them reloads into the host's world
const story = (G) => [G.got[0], G.got[1], G.got[2], G.bossDone, G.swordDrawn, G.beasts[0], G.beasts[1], G.beasts[2], G.beastsDone,
  G.hasBow, G.throneDone, G.ghostsDone, G.skyOpen, G.wispDone, G.shellDone, G.won].map((b) => (b ? '1' : '0')).join('');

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
  }

  pose(m) {
    const was = this.goal ? this.goal.clone() : null;
    this.goal = V(m.x, m.y, m.z);
    if (!this.seen || !was || was.distanceTo(this.goal) > 9) { this.pos.copy(this.goal); this.f = m.f; }   // (first sight, or a jump across the map)
    if (was) this.proxy.hv.copy(this.goal).sub(was).multiplyScalar(10).setY(0);
    this.fGoal = m.f;
    for (let i = 0; i < this.q.length && i * 3 + 2 < m.q.length; i++) {
      const x = m.q[i * 3] / 1000, y = m.q[i * 3 + 1] / 1000, z = m.q[i * 3 + 2] / 1000;
      this.q[i].set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)));
    }
    if (m.hp) this.hipsGoal = V(m.hp[0] / 1000, m.hp[1] / 1000, m.hp[2] / 1000);
    if (m.rp) this.rootGoal = V(m.rp[0] / 1000, m.rp[1] / 1000, m.rp[2] / 1000);
    const wasDown = this.down, hh0 = this.hearts;
    this.down = !!m.dn;
    this.dead = m.st === 'd';
    this.hearts = (m.hh || 0) / 2;
    this.max = m.mh || 3;
    if (this.seen && this.hearts < hh0) this.hurtT = 0.9;   // (took a hit: flashes red)
    this.proxy.state = m.a ? 'attack' : 'free';
    const w = m.w || 'o';
    if (this.seen && w !== this.place && (w === 'k' || w === 's')) this.co.hud.toast(`HERO ${this.slot} WENT INTO ${placeName(w)}`);
    this.place = w;
    this.ex = { bw: m.bw, nk: m.nk, ch: m.ch };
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
    if (!this.here) {   // somewhere else (the keep, the sky base, a grotto): not drawn here
      this.root.visible = this.blob.visible = this.tag.visible = false;
      for (const o of Object.values(this.extra)) o.visible = false;
      return;
    }
    this.hurtT = Math.max(0, this.hurtT - dt);
    const red = this.hurtT > 0 ? (Math.floor(this.hurtT * 14) % 2 ? 0.75 : 0.2) : 0;
    if (red !== this.redF) { this.redF = red; for (const m of this.mats) m.uniforms.uFlash.value = red; }
    const k = 1 - Math.exp(-dt * 14), kb = 1 - Math.exp(-dt * 18);
    if (this.goal) this.pos.lerp(this.goal, k);
    this.f += wrap(this.fGoal - this.f) * k;
    for (let i = 0; i < this.bones.length; i++) this.bones[i]?.quaternion.slerp(this.q[i], kb);
    const hb = this.bones[this.co.hipsI], rb = this.bones[this.co.rootI];
    if (hb && this.hipsGoal) hb.position.lerp(this.hipsGoal, kb);
    if (rb && this.rootGoal) rb.position.lerp(this.rootGoal, kb);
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
    const far = cam ? cam.position.distanceTo(this.pos) : 0;
    this.tag.visible = far < 110;
    this.tag.position.set(this.pos.x, this.pos.y + (this.down ? 1.55 : 2.15), this.pos.z);
    const s = Math.max(1, far / 8);   // (stays readable far off)
    this.tag.scale.set(1.15 * s, 0.43 * s, 1);
    this.tag.userData.set(this.hearts, this.max, this.down);
  }

  dispose() {
    this.co.scene.remove(this.root, this.tag, this.blob);
    for (const o of Object.values(this.extra)) this.co.scene.remove(o);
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
    this.template();
    this.patch();
    this.fields();
  }

  get n() { return this.on ? 1 + this.peers.size : 1; }
  get live() { return this.on && this.peers.size > 0; }
  get guestGated() { return this.on && this.slot !== 1 && !this.settings.shared; }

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
    P.hurt = (dmg, from, heavy) => {
      if (this.on && this.settings.master && this.n > 1) {
        const x = dmg * (1 + 0.35 * (this.n - 1)) + this.carry;
        const d = Math.max(1, Math.floor(x));
        this.carry = x - d;
        dmg = d;
      }
      return hurt0(dmg, from, heavy);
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
          const e = b.e, hp0 = e?.hp;
          const out = f0(n, ...r);
          if (e && e.hp < hp0) this.bossHit(key, hp0 - e.hp, e.hp);
          return out;
        };
      }
      const sf0 = b.startFight.bind(b);
      b.startFight = (...a) => { const out = sf0(...a); this.bossStart(key); return out; };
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
    return G.inSky ? 's' : G.inKeep ? 'k' : G.inGrotto ? `g${this.grottos?.holes?.indexOf(G.grottoHole) ?? 0}` : 'o';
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
    if (now - this.gateT > 2500) { this.gateT = now; this.hud.toast(kind === 'chest' ? 'ONLY HERO 1 OPENS CHESTS' : 'ONLY HERO 1 CAN TAKE THAT'); this.sfx('deny'); }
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
    const P = this.player, L = this.lampPos;
    if (calm && Math.hypot(P.pos.x - L.x, P.pos.z - L.z) < 1.9 && Math.abs(P.pos.y - (L.y - 0.62)) < 1.2) {
      this.hud.prompt(this.on ? 'E / A  THE LAMP (CO-OP)' : 'E / A  LIGHT THE LAMP (CO-OP)');
      if (inp.use) { inp.use = false; this.lamp(); return 'stop'; }
    }
    // a fallen hero close by: hold E / A to pick them up
    if (this.live && !this.downed && P.state === 'free' && P.grounded) {
      let near = null, nd = 1.8;
      for (const h of this.peers.values()) { const d = h.pos.distanceTo(P.pos); if (h.down && d < nd) { near = h; nd = d; } }
      if (near) {
        this.revT = inp.useHeld ? this.revT + dt : 0;
        const k = Math.min(1, this.revT / 1.2);
        this.hud.prompt(k > 0 ? `PICKING UP HERO ${near.slot} ${'▮'.repeat(1 + Math.floor(k * 6))}` : `HOLD E / A  PICK UP HERO ${near.slot}`);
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
    if (G.won) return 'We saved everything. NOW you want friends?';
    if (G.skyOpen) return 'A castle in the sky, and you\'re playing with a lamp. Fine. Call help.';
    if (G.throneDone) return 'Gharn ran off up a mountain. Bring friends. More heroes to hide behind.';
    if (G.swordDrawn) return 'Big shiny sword, still wants backup. Light it.';
    if (G.bossDone) return 'You beat the thief and left the sword in a rock. Sure. Call friends.';
    if (n) return `${n} sigil${n > 1 ? 's' : ''}. Not bad. Light it if you want company.`;
    return 'Not one sigil, and you want help already? Fine. Light the lamp.';
  }

  lamp() {
    const th = this.world.treehouse, L = this.lampPos, P = this.player, G = this.G;
    // the hero turns to the lamp; the camera looks across the two from the middle of the hut
    P.facing = Math.atan2(L.x - P.pos.x, L.z - P.pos.z);
    const mid = P.pos.clone().lerp(L, 0.5).setY(th.top);
    const d = V(L.x - P.pos.x, 0, L.z - P.pos.z).normalize(), side = V(-d.z, 0, d.x);
    const [hx, hz] = th.W(-0.2, -0.3);
    if (side.dot(V(hx - mid.x, 0, hz - mid.z)) < 0) side.negate();
    const cam = mid.clone().addScaledVector(side, 1.9).addScaledVector(d, -0.5).setY(th.top + 1.45);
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
        this.send({ t: 'world', to: m.from, snap: this.worldFor(m.from), s: story(G) });
        break;
      case 'world':  // (guest) HERO 1's world: reload into it
        if (this.slot > 1 && m.from === 1 && m.snap) this.boot(m.snap, m.s);
        break;
      case 'sig':    // (guest) the host's story so far
        if (m.from === 1) this.hostSig = m.s;
        break;
      case 'purse':  // (guest) the shared purse, as the host has it
        if (m.from === 1 && Number.isFinite(m.n)) { this.setCoins(m.n); this.lastCoins = G.coins; }
        break;
      case 'gems':
        if (Number.isFinite(m.d)) { this.setCoins(G.coins + m.d); this.lastCoins = G.coins; }
        break;
      case 'items': this.grant(m.f, m.from); break;
      case 'eh': {
        const e = this.byCid[m.i];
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
      case 'bs': {   // another hero started a boss fight
        const B = this.bossAt?.[m.b];
        if (B && !B.active()) this.hud.toast(`HERO ${m.from} IS FIGHTING ${B.name()}`);
        break;
      }
      case 'gh': {   // a goblin or skeleton hit in another hero's game
        const R = this.grunts, c = R?.list.find((x) => x.cid === m.i);
        if (!c || ['dying', 'gone'].includes(c.state) || !Number.isFinite(m.d)) break;
        c.e.hp -= m.d;
        c.e.flash = 0.13;
        if (c.e.hp <= 0) { c.remoteKill = true; R.go(c, 'dying'); c.g.play(c.kind === 'skeleton' ? 'Knockdown' : 'Faint', 0.06); }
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

  // (guest) into the host's world: reload with it (the page boots from it once, then rejoins)
  boot(snap, sig) {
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
    if (this.lastCoins == null || !this.live) this.lastCoins = G.coins;
    if (!this.on) return;
    this.pingT += dt;
    if (this.pingT > 20) { this.pingT = 0; this.send({ t: 'ping' }); }
    for (const h of this.peers.values()) h.update(dt, camera);
    if (!this.peers.size) return;
    this.sendT += dt;
    if (this.sendT >= 0.1) { this.sendT = 0; this.send(this.pose()); }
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
      if (this.purseT > 4) { this.purseT = 0; this.send({ t: 'purse', n: G.coins }); }
      this.sigT += dt;
      const s = story(G);
      if (s !== this.lastSig || this.sigT > 3) { this.lastSig = s; this.sigT = 0; this.send({ t: 'sig', s }); }
    } else if (this.hostSig) {
      // behind the host's story for a few seconds (and free to go): reload into the host's world
      const mine = story(G), behind = this.hostSig !== this.bootSig && [...this.hostSig].some((c, i) => c === '1' && mine[i] !== '1');
      this.behindT = behind && G.state === 'play' && !this.downed ? this.behindT + dt : 0;
      if (this.behindT > 5) { this.behindT = -30; this.send({ t: 'want', to: 1, items: this.myItems() }); }
    }
  }

  // the others on Wren's map
  marks() {
    const out = [];
    for (const h of this.peers.values()) if (h.seen && h.here) out.push({ x: h.pos.x, z: h.pos.z, kind: 'hero', color: COL[h.slot] });
    return out;
  }
}
