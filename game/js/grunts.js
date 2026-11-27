// Foot soldiers on the hero's own clips (puppet.js retargets them):
//   GOBLINS in the keep: Gharn's body, small, in three tints, with a club or a spear. Left alone, two of them now and
//     then squabble (shoves and swings, never a scratch on each other) until they see you.
//   SKELETONS in the sky base: bone-white with a rusty sword. They see you, taunt or point and rattle, then come;
//     they sometimes turn a light blow with the blade. Struck down, they drop a heart or magic, and stand again
//     later in rooms you come back to.
// Each hits for half a heart. They're boss-style records in the enemy list (isBoss: their own onHit), so the sword,
// arrows, kicks, lock-on and the sight all work on them.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { puppet } from './puppet.js';
import { ps1Mat } from './ps1.js';
const own = (o) => { o.traverse((m) => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); }); return o; };   // (a copied prop with its own materials)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const CLIPS = ['IdleRelaxed', 'Ride', 'LockIdle', 'Run', 'Walk', 'Slash', 'Overhead', 'Backhand', 'Hurt', 'Knockdown', 'Taunt', 'Point', 'Cheer', 'Faint',
  'ShieldHold', 'SideHopL', 'SideHopR', 'Backflip', 'Kneel', 'LookAround', 'ShiftWeight', 'Stretch', 'CheckSword', 'ArmsCrossed', 'Wave', 'Raise', 'WakeUp'];
const ONCE = ['Slash', 'Overhead', 'Backhand', 'Hurt', 'Knockdown', 'Taunt', 'Point', 'Cheer', 'Faint', 'SideHopL', 'SideHopR', 'Backflip', 'Kneel', 'LookAround', 'ShiftWeight', 'Stretch', 'CheckSword', 'ArmsCrossed', 'Wave', 'Raise', 'WakeUp'];
const KIND = {
  goblin: { name: 'GOBLIN', hp: 4, speed: 3.1, scale: 0.6, r: 0.42, h: 1.5, goo: 0x8ad050, reach: 1.9, hand: 'handL' },
  skeleton: { name: 'SKELETON', hp: 5, speed: 2.7, scale: 1.0, r: 0.4, h: 1.75, goo: 0xe8e0c8, reach: 2.0, hand: 'handL' },
  archer: { name: 'GOBLIN ARCHER', hp: 3, speed: 0, scale: 0.6, r: 0.42, h: 1.5, goo: 0x8ad050, reach: 0, hand: 'handR' },
  // his jailers: goblins from the dunes in turbans and sand-coloured rags, with swords, fighting the skeletons' way
  dunegob: { name: 'DUNE GOBLIN', hp: 5, speed: 3.2, scale: 0.6, r: 0.42, h: 1.5, goo: 0x8ad050, reach: 2.0, hand: 'handL' },
};
const GOB_TINT = [[0.85, 1.05, 0.8], [1.0, 0.95, 0.7], [1.1, 0.8, 0.7]];
const DUNE_TINT = [1.35, 1.12, 0.72];   // (sun-bleached rags of the dunes)

// drop the triangles skinned to the head bone (and its crown spikes) from a mesh: the archer's iron keeps its pauldrons only
function noCrown(m) {
  const bones = m.skeleton?.bones || [];
  const head = new Set(bones.map((b, i) => (/^(head|cap\d)$/.test(b.name) ? i : -1)).filter((i) => i >= 0));
  if (!head.size || !m.geometry.index) return;
  const g = m.geometry.clone(), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx = g.index.array;
  const onHead = (v) => { for (let k = 0; k < 4; k++) if (head.has(si.getComponent(v, k)) && sw.getComponent(v, k) > 0.5) return true; return false; };
  const keep = [];
  for (let i = 0; i < idx.length; i += 3) if (!(onHead(idx[i]) && onHead(idx[i + 1]) && onHead(idx[i + 2]))) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  g.setIndex(keep);
  m.geometry = g;
}

export class Grunts {
  constructor(scene, world, fx, enemies, sfx, rigs, clips, heroRest, xt) {
    Object.assign(this, { scene, world, fx, enemies, sfx, rigs, clips, heroRest, xt });
    if (rigs.goblin && !rigs.dunegob) this.rigs = { ...rigs, dunegob: rigs.goblin };   // (the jailers: the goblins' own body)
    this.list = [];
    this.hooks = {};
  }

  clear() {
    for (const c of this.list) { this.scene.remove(c.root); this.enemies.list = this.enemies.list.filter((e) => e !== c.e); }
    this.list = [];
  }

  // one gone for good (the fairy fountain's turned fairies, when you leave)
  remove(c) {
    this.scene.remove(c.root);
    this.enemies.list = this.enemies.list.filter((e) => e !== c.e);
    const i = this.list.indexOf(c);
    if (i >= 0) this.list.splice(i, 1);
  }

  // kind: 'goblin' | 'skeleton'; pos on a floor; o.respawn: stand again after a while (skeletons); o.room: tag
  // o.armor: a goblin in the archers' iron (the archer's body, minus Gharn's cape, gold, gem, blade and crown): out in
  // Frostreach's cold, no bare chests
  spawn(kind, pos, o = {}) {
    const armor = !!o.armor && !!this.rigs.archer && (kind === 'goblin' || kind === 'dunegob');
    const K = KIND[kind], src = armor ? this.rigs.archer : this.rigs[kind];
    if (!src) return null;
    const rig = SkeletonUtils.clone(src);
    rig.position.set(0, 0, 0);
    const g = puppet(rig, this.clips, this.heroRest, CLIPS, ONCE);
    const root = new THREE.Group();
    root.add(rig);
    root.scale.setScalar(K.scale);
    this.scene.add(root);
    const mats = [];
    const tint = kind === 'dunegob' ? DUNE_TINT : kind !== 'skeleton' ? GOB_TINT[this.list.length % 3] : null;
    const bone = kind === 'goblin' && (o.bone ?? Math.random() < 0.45);   // a goblin's club: a big bone (shoulder pads, backflips) or knotted wood
    let skinMat = null;   // (each material is its own mesh: find the skin first, for the bare chest)
    rig.traverse((m) => { if (m.isMesh && !skinMat) for (const x of (Array.isArray(m.material) ? m.material : [m.material])) if (/Gob Skin/.test(x.name)) { skinMat = x.clone(); skinMat.name = x.name; if (tint && skinMat.uniforms?.uColor) skinMat.uniforms.uColor.value.multiply(new THREE.Color(...tint)); mats.push(skinMat); } });
    rig.traverse((m) => {
      if (!m.isMesh) return;
      m.frustumCulled = false;
      const list = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => { const y = x.clone(); y.name = x.name; if (tint && y.uniforms?.uColor && !/Grunt (Pad|Spike)/.test(x.name)) y.uniforms.uColor.value.multiply(new THREE.Color(...tint)); mats.push(y); return y; });   // (the iron pads keep their own colour)
      if (kind === 'archer' || kind === 'dunegob' || armor) list.forEach((x) => { if (/Gob (Cape|Gold|Gem|Blade)/.test(x.name)) x.visible = false; });   // the minion armour: no cape, gold, gem or blade
      if ((kind === 'archer' || kind === 'dunegob' || armor) && list.some((x) => /Gob Iron/.test(x.name))) noCrown(m);   // nor Gharn's crown (iron like the pauldrons, so cut by bone)
      if (kind === 'dunegob') list.forEach((x) => { if (/Grunt (Pad|Spike)/.test(x.name)) x.visible = false; });
      if (kind === 'goblin' && !bone) list.forEach((x) => { if (/Grunt (Pad|Spike)/.test(x.name)) x.visible = false; });   // the pads are the bone-club goblins' alone
      m.material = list.length === 1 ? list[0] : list;
    });
    // the weapon in the striking hand
    root.updateMatrixWorld(true);   // (so the hand's world scale counts the body's size)
    const hand = g.bones[K.hand];
    let weapon = null;
    if (hand) {
      const ws = hand.getWorldScale(V(0, 0, 0)).x || 1;
      if (kind === 'archer' && this.bow) {
        weapon = own(this.bow.clone());
        weapon.scale.setScalar(1.1 / ws); weapon.rotation.set(0, 0, 0);
      } else if ((kind === 'skeleton' || kind === 'dunegob') && this.xt.Longsword) {
        // the skeletons' rusty sword, the jailers' too (the bright full-size blade is Oska's and the prisoner's alone)
        weapon = this.xt.Longsword.clone();
        weapon.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.uniforms?.uColor?.value.multiply(new THREE.Color(0.75, 0.6, 0.5)); } });
        weapon.scale.setScalar(0.72 / ws);
        if (kind === 'dunegob') o.sword = true;
        this.grip(weapon, ws);
      } else {
        // one club each: knotted wood, or a big bone (the bone-club ones are the nimble kind: they backflip away)
        const mat = ps1Mat({ color: bone ? 0xe6dcc0 : 0x6a4a2a });
        o.flip = bone;
        weapon = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(bone ? 0.045 : 0.035, bone ? 0.045 : 0.075, 0.9, 6), mat);
        shaft.position.y = 0.38; weapon.add(shaft);
        if (bone) for (const y of [-0.06, 0.84]) for (const sx of [-0.05, 0.05]) { const k = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), mat); k.position.set(sx, y, 0); weapon.add(k); }
        else { const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), mat); head.position.y = 0.86; weapon.add(head); }
        weapon.scale.setScalar(0.8 / ws);   // (shrinks with the goblin)
        this.grip(weapon, ws);
      }
      hand.add(weapon);
    }
    // a dune goblin's turban: wound cloth, a red stone at the front
    if (kind === 'dunegob' && g.bones.head) {
      const hb = g.bones.head, hs = hb.getWorldScale(V(0, 0, 0)).x || 1;
      const tur = new THREE.Group();
      const cloth = ps1Mat({ color: 0xe6d8b8 }), red = ps1Mat({ color: 0xc8302a, emissive: true });
      const pts = [[0.2, 0], [0.235, 0.05], [0.245, 0.12], [0.225, 0.19], [0.16, 0.245], [0.05, 0.27], [0.0, 0.272]].map(([r, y]) => new THREE.Vector2(r, y));
      const lt = new THREE.Mesh(new THREE.LatheGeometry(pts, 9), cloth); tur.add(lt);
      for (let k = 0; k < 3; k++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.228 - k * 0.012, 0.022, 4, 10), cloth); band.rotation.x = Math.PI / 2; band.position.y = 0.05 + k * 0.055; band.rotation.z = k * 0.4; tur.add(band); }
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), red); gem.position.set(0, 0.11, 0.235); tur.add(gem);
      tur.position.set(0, (armor ? 0.135 : 0.17) / hs, 0.01 / hs);   // (the archer body's head sits it lower) tur.scale.setScalar(1 / hs);
      hb.add(tur);
    }
    // half the skeletons carry a rusty buckler in the off hand: they bang it, block with it, hop aside
    let buckler = null;
    const off = g.bones.handR;
    if (kind === 'skeleton' && off && Math.random() < 0.5) {
      const ws = off.getWorldScale(V(0, 0, 0)).x || 1;
      buckler = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 10), ps1Mat({ color: 0x7a5a3a }));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 4, 12), ps1Mat({ color: 0x8a8a96 }));
      rim.rotation.x = Math.PI / 2;
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), ps1Mat({ color: 0x9a9aa8 }));
      boss.position.y = 0.03;
      buckler.add(disc, rim, boss);
      buckler.rotation.set(0, 0, Math.PI / 2);
      buckler.position.set(0.06 / ws, 0.05 / ws, 0);
      buckler.scale.setScalar(1 / ws);
      off.add(buckler);
    }
    const c = { kind, K, g, root, rig, mats, weapon, buckler, flip: !!o.flip, patrol: o.patrol || null, pi: 0, loopFrom: o.loopFrom ?? null, pace: o.pace || 0, state: 'idle', t: rnd(0, 2), cool: 1, stun: 0, yaw: o.yaw ?? rnd(0, 6.28), home: pos.clone(), room: o.room, respawn: !!o.respawn, mate: null, block: 0 };
    const e = {
      isBoss: true, boss: { onHit: (...a) => this.onHit(c, ...a) }, kind, T: { r: K.r, scale: 1, h: K.h, biome: 0, goo: K.goo, heavy: false, name: K.name },
      pos: pos.clone(), vel: V(0, 0, 0), vy: 0, yaw: c.yaw, hp: K.hp, state: 'idle', dead: false, flash: 0, guarding: false, mats, root,
    };
    Object.defineProperty(e, 'center', { get: () => e.pos.clone().add(V(0, K.h * 0.55, 0)) });
    c.e = e;
    if (o.sword) c.sword = true;   // (a sword: it fights the skeletons' way)
    this.enemies.list.push(e);
    this.list.push(c);
    g.play('IdleRelaxed', 0.01);
    return c;
  }

  // a weapon held the hero's way: his grip frame in the hand bone (handle along +Y), scaled for this body
  grip(weapon, ws) {
    if (!this.gripLocal) { weapon.rotation.set(Math.PI / 2, 0, 0); return; }
    const s = weapon.scale.x;
    weapon.matrixAutoUpdate = false;
    weapon.matrix.copy(this.gripLocal).multiply(new THREE.Matrix4().makeScale(s * ws, s * ws, s * ws)).premultiply(new THREE.Matrix4().makeScale(1 / ws, 1 / ws, 1 / ws));
  }

  go(c, s) { c.state = s; c.t = 0; c.done = false; c.e.state = s === 'dying' ? 'dying' : s; }

  // a taunt when it sees you (each kind its own few), in its own voice
  taunt(c) {
    const set = c.buckler ? ['Backhand'] : c.kind === 'skeleton' ? ['Taunt', 'Point', 'Wave', 'Raise'] : ['Taunt', 'Point', 'Cheer', 'Wave', 'Raise'];
    c.g.play(set[Math.floor(Math.random() * set.length)], 0.15);
    this.sfx(c.kind === 'skeleton' ? 'ghost_laugh' : 'gob_grunt', { at: c.e.pos, rate: c.kind === 'skeleton' ? 1.6 : 1.5, vol: 0.55 });
  }

  // one called up out of the ground (an archer's call, the Supper Sisters'): dust and a dark churned ring on the floor,
  // and it claws its way up, then looks for you. near: a few steps from `at`, on the same floor, inside `room`
  raise(kind, at, o = {}) {
    let p = null;
    for (let k = 0; k < 12 && !p; k++) {
      const a = Math.random() * Math.PI * 2, r = o.near === false ? 0 : rnd(2.4, 3.8), q = at.clone().add(V(Math.cos(a) * r, 0, Math.sin(a) * r));
      const gy = this.world.ground(q.x, q.z, at.y + 1);
      if (!(Math.abs(gy - at.y) < 0.6) || this.world.pointSolid(V(q.x, gy + 0.8, q.z)) || (o.room && this.inRoom && !this.inRoom({ room: o.room }, q))) continue;
      q.y = gy; p = q;
    }
    if (!p) return null;
    const c = this.spawn(kind, p, { room: o.room, yaw: Math.atan2(at.x - p.x, at.z - p.z) });
    if (!c) return null;
    c.summoned = true; c.respawn = false; c.ward = true;   // (warded till its taunt is done: see onHit)
    this.go(c, 'rise'); c.sink = 1.7; c.g.play('WakeUp', 0.05);
    this.fx.dust(p.clone(), 14, 0x6a5a40); this.fx.ring(p.clone().add(V(0, 0.05, 0)), 0x5a4a30, 2.2, 0.8);
    this.sfx('crumble', { at: c.e.pos, at: p, rate: 0.9, vol: 0.8 });
    this.scar(p);
    return c;
  }
  raised() { return this.list.filter((c) => c.summoned && c.state !== 'gone' && !c.e.dead); }
  // the nearest bug or beast of the land close to a search party's trooper (not one of Gharn's own)
  preyNear(c, r = 10) {
    let best = null, bd = r;
    for (const e of this.enemies.alive()) { if (e.isBoss) continue; const d = e.pos.distanceTo(c.e.pos); if (d < bd) { bd = d; best = e; } }
    return best;
  }

  // the ground where one climbs out: a dark ring of churned earth that swirls open and fades
  scar(p) {
    if (!this.scarMat) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 31);
      gr.addColorStop(0, 'rgba(20,14,8,0.95)'); gr.addColorStop(0.55, 'rgba(58,42,24,0.8)'); gr.addColorStop(1, 'rgba(90,70,40,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, r = Math.random() * 26; x.fillStyle = `rgba(${110 + Math.random() * 40},${84 + Math.random() * 30},${50 + Math.random() * 20},0.7)`; x.fillRect(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 2, 2); }
      const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
      this.scarTex = tex;
    }
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.5, 14), new THREE.MeshBasicMaterial({ map: this.scarTex, transparent: true, depthWrite: false, opacity: 0.9 }));
    m.rotation.x = -Math.PI / 2; m.position.copy(p).add(V(0, 0.04, 0)); m.scale.setScalar(0.1); m.renderOrder = 2;
    this.scene.add(m);
    (this.scars ||= []).push({ m, t: 0 });
  }


  own(e) { return this.list.find((c) => c.e === e) || null; }

  // the Chainshot's claw: a goblin or skeleton freezes where it stands (pulsing, a shiver now and then) for the
  // hero to beat on; an archer has its bow torn away instead (returned: the claw carries it home) and draws a sword
  chainHit(c, secs = 2.6) {
    if (['dying', 'gone'].includes(c.state)) return null;
    if (c.kind === 'archer' && !c.sword) return this.disarm(c);
    if (c.mate) this.endSquabble(c);
    this.go(c, 'stunned');
    c.stun = secs; c.shiver = Math.random() < 0.75;
    c.e.vel.set(0, 0, 0);
    c.g.play('Hurt', 0.05);
    this.sfx(c.kind === 'skeleton' ? 'clank' : 'gob_hurt', { at: c.e.pos, rate: c.kind === 'skeleton' ? 0.6 : 1.7, vol: 0.6 });
    return null;
  }

  // an archer without its bow: a rusty sword in the other hand, and it fights the skeletons' way (turns light blows,
  // hops aside)
  disarm(c) {
    const bow = c.weapon;
    bow?.parent?.remove(bow);
    c.weapon = this.armSword(c);
    c.sword = true;
    c.K = { ...c.K, speed: 2.9, reach: 1.9, hand: 'handL' };
    this.go(c, 'emote');
    c.g.play('Taunt', 0.1);
    this.sfx('gob_grunt', { at: c.e.pos, rate: 1.3, vol: 0.7 });
    return bow;
  }

  armSword(c) {
    const hand = c.g.bones.handL;
    if (!hand || !this.xt.Longsword) return null;
    c.root.updateMatrixWorld(true);
    const ws = hand.getWorldScale(V(0, 0, 0)).x || 1;
    const w = own(this.xt.Longsword.clone());
    w.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.uniforms?.uColor?.value.multiply(new THREE.Color(0.75, 0.6, 0.5)); } });
    w.scale.setScalar(0.72 * c.K.scale / ws);
    this.grip(w, ws);
    hand.add(w);
    return w;
  }

  onHit(c, move, front, breaker, at, nx, nz) {
    const e = c.e;
    if (['dying', 'gone'].includes(c.state)) return;
    if (c.ward) { this.fx.sparks(at, 0x5a2a8a, 6, 3); this.sfx('clank', { at: c.e.pos, rate: 0.7, vol: 0.5 }); return; }   // (rising and taunting: it glances off)
    const G = window.__game?.G;
    if (c.kind === 'skeleton' && G?.shadeDark && !G?.nightLight) { this.hooks.noLight?.(c); return; }
    // a skeleton sometimes turns a light blow with its blade
    if ((c.kind === 'skeleton' || c.sword) && front && !breaker && c.state !== 'hurt' && c.state !== 'stunned' && Math.random() < (c.buckler ? 0.6 : 0.3)) {
      this.fx.sparks(at, 0xffffff, 8, 4); this.sfx(c.buckler ? 'block' : 'clank', { at: c.e.pos, rate: c.buckler ? 1.1 : 1.3 }); e.vel.set(nx, 0, nz).multiplyScalar(1.5);
      if (c.buckler) { this.go(c, 'guard'); c.g.play('ShieldHold', 0.05); } else c.g.play('Backhand', 0.06);
      c.cool = Math.min(c.cool, 0.25);
      return;
    }
    e.hp -= move.dmg;
    e.flash = 0.13;
    this.fx.sparks(at, c.kind === 'skeleton' ? 0xe8e0c8 : 0x8ad050, 10, 5);
    this.sfx(c.kind === 'skeleton' ? 'clank' : 'gob_hurt', { at: c.e.pos, rate: c.kind === 'skeleton' ? 0.7 : 1.5, vol: 0.6 });
    e.vel.set(nx, 0, nz).multiplyScalar((move.kb || 4) * 0.7);
    if (move.up) e.vy = Math.min(6, move.up * 0.6);
    if (c.mate) this.endSquabble(c);
    if (e.hp <= 0) { this.go(c, 'dying'); c.g.play('Faint', 0.06); this.sfx(c.kind === 'skeleton' ? 'crumble' : 'gob_hurt', { at: c.e.pos, rate: c.kind === 'skeleton' ? 1.3 : 1.2 }); return; }
    if (c.state === 'stunned') { e.vel.multiplyScalar(0.15); e.vy = 0; return; }   // (frozen: it takes the blow where it stands)
    this.go(c, 'hurt');
    c.stun = move.bash ? 1.4 : 0.45;
    c.g.play('Hurt', 0.05);
  }

  alive(c) { return !!c && this.list.includes(c) && !c.e.dead && !['dying', 'gone'].includes(c.state); }
  // the nearest of the jail's guards still standing (for a prisoner let out of its cell)
  jailer(c) {
    let best = null, bd = 30;
    for (const x of this.list) if (x.jailGuard && this.alive(x)) { const d = x.e.pos.distanceTo(c.e.pos); if (d < bd) { bd = d; best = x; } }
    return best;
  }

  endSquabble(c) { const m = c.mate; c.mate = null; if (m) { m.mate = null; if (m.state === 'squabble') this.go(m, 'idle'); } if (c.state === 'squabble') this.go(c, 'idle'); }

  update(dt, hero, t, canSee = () => true) {
    for (const c of this.list) {
      const e = c.e, K = c.K;
      const player = c.state === 'gone' || !this.pick ? hero : this.pick(c, hero);   // (co-op: the nearest hero)
      c.t += dt; c.cool -= dt; c.dodgeT = (c.dodgeT || 0) - dt;
      e.flash = Math.max(0, e.flash - dt);
      if (c.state === 'gone') {   // a skeleton stands again a while later, when you're not right there
        c.back = (c.back || 0) - dt;
        if (c.respawn && c.back <= 0 && player.pos.distanceTo(c.home) > 10) this.revive(c);
        continue;
      }
      const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
      const here = canSee(c) && (this.inRoom?.(c, player.pos) ?? true);
      const clear = here && this.world.rayBlock(e.center, player.pos.clone().add(V(0, 1.0, 0)), 10) >= 1;
      const sees = here && clear && d < 11 && Math.abs(player.pos.y - e.pos.y) < 3 && !player.dead;
      // you've left its room (or it's been dragged out of it): back home, quietly
      if (!here && ['chase', 'wind', 'emote', 'guard', 'hop', 'flip'].includes(c.state)) { this.go(c, 'home'); c.g.play('Run', 0.2); }
      if (c.kind === 'archer' && !c.sword && ['home', 'chase', 'emote'].includes(c.state)) { this.go(c, 'idle'); c.g.play('IdleRelaxed', 0.3); }   // (no running on the spot)
      let want = 0, face = null;
      switch (c.state) {
        case 'idle':
          if (c.kind === 'archer' && !c.sword) {
            face = toP;
            if (sees || (canSee(c) && d < 26 && this.world.rayBlock(e.center, player.pos.clone().add(V(0, 1, 0)), 14) >= 1)) this.nextDraw(c, player);
            break;
          }
          if (c.patrol && !sees) { this.go(c, 'patrol'); c.g.play('Walk', 0.2); break; }
          c.fid = (c.fid ?? rnd(3, 8)) - dt;   // (left alone: now and then a look round, a stretch, a check of the blade)
          if (c.fid <= 0 && !sees) { c.fid = rnd(5, 10); const set = c.kind === 'skeleton' ? ['LookAround', 'CheckSword', 'ShiftWeight'] : ['LookAround', 'Stretch', 'ShiftWeight', 'ArmsCrossed']; c.g.play(set[Math.floor(Math.random() * set.length)], 0.3); c.fidEnd = t + 2.6; }
          else if (!(c.fidEnd > t) && c.g.cur !== c.g.acts.IdleRelaxed) c.g.play('IdleRelaxed', 0.3);
          if (sees) {
            this.go(c, 'emote');
            this.taunt(c);
            if (c.buckler) for (const ms of [250, 600, 950]) setTimeout(() => this.sfx('clank', { at: c.e.pos, rate: 1.1 + Math.random() * 0.2, vol: 0.6 }), ms);   // sword on buckler
          }
          else if (c.gang && Math.random() < dt * 2) { const b = this.preyNear(c); if (b) { c.prey = b; this.go(c, 'hunt'); } }
          else if (c.kind === 'goblin' && !c.mate && !c.gang && Math.random() < dt * 0.06) {   // a squabble with a neighbour (never in a search party)
            const m = this.list.find((o) => o !== c && o.kind === 'goblin' && o.state === 'idle' && !o.mate && o.e.pos.distanceTo(e.pos) < 4);
            if (m) { c.mate = m; m.mate = c; this.go(c, 'squabble'); this.go(m, 'squabble'); }
          }
          break;
        case 'draw': {   // the archer: a draw, a loose, a reload
          face = toP;
          if (!canSee(c) || player.dead) { this.go(c, 'idle'); c.g.play('IdleRelaxed', 0.3); break; }
          // now and then, instead of a shot: the call (one of its own up at a time, three in all)
          c.sumCD = (c.sumCD ?? rnd(6, 12)) - dt;
          if (c.sumCD <= 0 && !c.done && d < 24 && player.grounded !== false && !(c.mine && c.mine.state !== 'gone' && !c.mine.e.dead) && this.raised().length < 3) {
            c.sumCD = rnd(14, 20); this.go(c, 'summon'); c.g.play('Point', 0.12); this.sfx('gob_grunt', { at: c.e.pos, rate: 1.25, vol: 0.95 }); break;
          }
          if (c.t > 1.3 && !c.done) {
            c.done = true;
            const from = c.nock?.visible ? c.nock.getWorldPosition(V(0, 0, 0)) : e.pos.clone().add(V(0, K.h * 0.75, 0)), tgt = player.pos.clone().add(V(0, 1.0, 0)).addScaledVector(player.hv, 0.35);
            const v = tgt.sub(from).normalize().multiplyScalar(22);
            this.proj?.fire(from, v, { color: 0xc8b090, grav: 1.2, dmg: 1, owner: e, r: 0.3, life: 3, arrow: true });
            this.sfx('arrow', { at: c.e.pos, rate: 1.1, vol: 0.7 });
          }
          if (c.t > 2.9) { if (Math.random() < 0.3 && this.pocketStep(c, player)) break; this.nextDraw(c, player); }
          break;
        }
        case 'shift': {   // a step or two to the side, still watching you
          face = toP;
          const to = c.shiftTo.clone().sub(e.pos).setY(0), dd = to.length();
          if (dd < 0.15 || c.t > 1.4) { e.vel.set(0, 0, 0); this.nextDraw(c, player); break; }
          to.normalize().multiplyScalar(1.6); e.vel.x = to.x; e.vel.z = to.z;
          break;
        }
        case 'patrol': {   // its round: corner to corner (seeing you, it stops to taunt, then comes)
          const tgt = c.patrol[c.pi % c.patrol.length], tx = tgt.x - e.pos.x, tz = tgt.z - e.pos.z;
          face = Math.atan2(tx, tz); want = K.speed * (c.pace || 0.42);
          if (Math.hypot(tx, tz) < 0.7) { c.pi++; if (c.loopFrom != null && c.pi >= c.patrol.length) c.pi = c.loopFrom; c.home.copy(c.patrol[c.pi % c.patrol.length]); }   // (loopFrom: a march out, then round its own few points)
          if (c.walkClip !== 'go' && c.pace > 0.6) { c.walkClip = 'go'; c.g.play('Run', 0.2); }
          if (sees) { this.go(c, 'emote'); this.taunt(c); }
          else if (c.gang && Math.random() < dt * 2) { const b = this.preyNear(c); if (b) { c.prey = b; this.go(c, 'hunt'); } }
          break;
        }
        case 'caged':   // behind bars (the jail): it watches you go by, and rattles and jeers when you come close
          face = toP;
          if (d < 5 && c.cool <= 0) { c.cool = rnd(2.4, 4.2); this.taunt(c); this.sfx('clank', { at: c.e.pos, rate: rnd(1.0, 1.3), vol: 0.5 }); }
          if (c.cage?.open) { const j = this.jailer(c); if (j) { c.foe = j; this.go(c, 'feud'); this.taunt(c); } else { this.go(c, 'emote'); this.taunt(c); } }
          break;
        case 'feud': {   // a prisoner out of its cell goes for its jailers first, blow for blow (the guard gives as good back);
          // none left standing, then you
          const b = this.alive(c.foe) ? c.foe : (c.foe = c.cage ? this.jailer(c) : null);
          if (!b) { this.go(c, 'emote'); this.taunt(c); break; }
          const bx = b.e.pos.x - e.pos.x, bz = b.e.pos.z - e.pos.z, bd = Math.hypot(bx, bz);
          face = Math.atan2(bx, bz);
          if (bd > K.reach - 0.3) { want = K.speed; if (c.g.cur !== c.g.acts.Run) c.g.play('Run', 0.2); }
          else if (c.cool <= 0) {
            c.cool = rnd(0.9, 1.5); c.hitT = 0.32;
            c.g.play(Math.random() < 0.5 ? 'Slash' : 'Overhead', 0.08, 0.9);
            this.sfx('swing', { at: c.e.pos, rate: 1.05, vol: 0.5 });
          }
          if (c.hitT > 0 && (c.hitT -= dt) <= 0 && bd < K.reach + 0.5) {
            const nx = bx / (bd || 1), nz = bz / (bd || 1);
            this.onHit(b, { dmg: 1, kb: 3 }, true, false, b.e.pos.clone().add(V(0, 1.1, 0)), nx, nz);
            if (this.alive(b) && !['feud', 'hurt', 'stunned'].includes(b.state)) { b.foe = c; this.go(b, 'feud'); }
            else if (this.alive(b)) b.foe = c;   // (back at it once the hurt wears off)
          }
          break;
        }
        case 'hunt': {   // a search party's trooper after the wildlife: up to a bug and a swing at it
          const b = c.prey;
          if (!b || b.dead || b.state === 'dying' || sees) { c.prey = null; this.go(c, sees ? 'emote' : 'idle'); if (sees) this.taunt(c); break; }
          const bx = b.pos.x - e.pos.x, bz = b.pos.z - e.pos.z, bd = Math.hypot(bx, bz);
          face = Math.atan2(bx, bz);
          if (bd > K.reach - 0.4) { want = K.speed * 0.9; if (c.g.cur !== c.g.acts.Run) c.g.play('Run', 0.2); }
          else if (c.cool <= 0) {
            c.cool = rnd(0.8, 1.3); c.g.play(Math.random() < 0.6 ? 'Slash' : 'Overhead', 0.08, 0.9);
            this.sfx('swing', { at: c.e.pos, rate: 1.1, vol: 0.4 });
            this.hooks.hunt?.(c, b);
          }
          if (c.t > 12) { c.prey = null; this.go(c, 'idle'); }
          break;
        }
        case 'balk':   // at the edge of a drop it won't take: it stands its ground and jeers at you
          face = toP;
          if (c.t > 1.7) { this.go(c, 'chase'); c.g.play('Run', 0.2); }
          break;
        case 'rise': {   // clawing up out of the ground
          face = toP;
          c.sink = Math.max(0, 1.7 * (1 - c.t / 1.2));
          if (Math.random() < dt * 14) this.fx.dust(e.pos.clone(), 2, 0x6a5a40);
          if (c.t > 1.2) { c.sink = 0; this.go(c, 'emote'); this.taunt(c); }
          break;
        }
        case 'summon': {   // the archer's call: a point at you and a grunt, and a skeleton claws up out of the ground by you
          face = toP;
          if (!c.done && c.t > 0.45) { c.done = true; const s = this.raise('skeleton', player.pos, { room: c.room }); if (s) c.mine = s; }
          if (c.t > 1.3) this.nextDraw(c, player);
          break;
        }
        case 'emote':
          face = toP;
          if (c.t > 1.3) { this.go(c, 'chase'); c.g.play('Run', 0.2); }
          break;
        case 'squabble': {   // swings and shoves at each other, no harm done; seeing you ends it
          const m = c.mate;
          if (!m || sees) { this.endSquabble(c); if (sees) { this.go(c, 'emote'); c.g.play('Taunt', 0.15); } break; }
          face = Math.atan2(m.e.pos.x - e.pos.x, m.e.pos.z - e.pos.z);
          const md = m.e.pos.distanceTo(e.pos);
          if (md > 1.6) want = K.speed * 0.5;
          if (c.cool <= 0) { c.cool = rnd(0.6, 1.0); c.g.play(Math.random() < 0.5 ? 'Slash' : 'Backhand', 0.08); if (Math.random() < 0.5) this.sfx('gob_grunt', { at: c.e.pos, rate: rnd(1.4, 1.8), vol: 0.4 }); m.e.vel.add(V(Math.sin(face), 0, Math.cos(face)).multiplyScalar(2.2)); }
          if (c.t > 3.2) this.endSquabble(c);
          break;
        }
        case 'chase':
          face = toP;
          // your swing coming: skeletons hop aside, the bone-club goblins flip back
          const sk = c.kind === 'skeleton' || c.sword;
          if (player.state === 'attack' && d < 2.8 && (c.dodgeT || 0) <= 0 && (sk || c.flip)) {
            c.dodgeT = sk ? rnd(1.6, 3) : rnd(2.5, 4);
            const lands = (vx, vz) => this.world.ground(e.pos.x + vx * 0.5, e.pos.z + vz * 0.5, e.pos.y + 0.55) > e.pos.y - 1.3;   // (a dodge only onto floor)
            const sd0 = Math.random() < 0.5 ? 1 : -1;
            const safe = sk ? lands(Math.cos(c.yaw) * sd0 * 5, -Math.sin(c.yaw) * sd0 * 5) : lands(-Math.sin(c.yaw) * 5.5, -Math.cos(c.yaw) * 5.5);
            if (safe && Math.random() < (sk ? (c.buckler ? 0.5 : 0.35) : 0.45)) {
              if (sk) {
                const sd = sd0;
                this.go(c, 'hop'); c.g.play(sd > 0 ? 'SideHopR' : 'SideHopL', 0.06);
                e.vel.set(Math.cos(c.yaw) * sd * 5, 0, -Math.sin(c.yaw) * sd * 5); e.vy = 3.5;
              } else {
                this.go(c, 'flip'); c.g.play('Backflip', 0.05);
                e.vel.set(-Math.sin(c.yaw) * 5.5, 0, -Math.cos(c.yaw) * 5.5); e.vy = 6;
              }
              this.sfx('dodge', { at: c.e.pos, rate: 1.1 });
              break;
            }
          }
          if (!sees && d > 16) { this.go(c, 'idle'); break; }
          if (d > K.reach - 0.3) { want = K.speed; if (c.g.cur !== c.g.acts.Run) c.g.play('Run', 0.2); }
          else if (c.g.cur === c.g.acts.Run) c.g.play('LockIdle', 0.2);
          if (d < K.reach && c.cool <= 0) { this.go(c, 'wind'); c.g.play(Math.random() < 0.6 ? 'Slash' : 'Overhead', 0.08, 0.9); }
          break;
        case 'wind':
          if (c.t < 0.3) face = toP;
          if (!c.done && c.t > 0.42) {
            c.done = true;
            this.sfx('swing', { at: c.e.pos, rate: c.kind === 'goblin' ? 1.2 : 0.8, vol: 0.7 });
            const ang = Math.abs(wrap(toP - c.yaw));
            if (clear && d < K.reach + 0.2 && ang < 1.1 && player.pos.y - e.pos.y > -0.6 && player.pos.y - e.pos.y < 1.0) player.hurt(1, e.pos.clone(), false);   // (half a heart: only on its own level, with nothing between: never through a floor)
          }
          if (c.t > 0.95) { this.go(c, 'chase'); c.cool = rnd(0.9, 1.6); c.g.play('Run', 0.2); }
          break;
        case 'hurt':
          if (c.t > c.stun) { this.go(c, this.alive(c.foe) ? 'feud' : 'chase'); c.cool = Math.max(c.cool, 0.4); c.g.play('Run', 0.2); }
          break;
        case 'stunned':   // the Chainshot's freeze: the hurt flash pulses until it shakes it off
          if (c.t % 0.55 < 0.12) e.flash = Math.max(e.flash, 0.02);
          if (c.t > c.stun) { this.go(c, 'chase'); c.cool = Math.max(c.cool, 0.5); c.g.play('Run', 0.2); }
          break;
        case 'home': {   // walking back to its spot
          const hx = c.home.x - e.pos.x, hz = c.home.z - e.pos.z, hd = Math.hypot(hx, hz);
          face = Math.atan2(hx, hz);
          if (hd > 0.6) want = K.speed * 0.6; else { this.go(c, 'idle'); c.g.play('IdleRelaxed', 0.3); }
          if (sees) { this.go(c, 'chase'); c.g.play('Run', 0.2); }
          break;
        }
        case 'guard':   // behind the buckler a moment
          face = toP;
          if (c.t > 0.7) { this.go(c, 'chase'); c.g.play('Run', 0.2); }
          break;
        case 'hop':   // aside, out of the swing
          if (c.t > 0.45) { this.go(c, 'chase'); c.g.play('Run', 0.2); }
          break;
        case 'flip':   // a backflip out of reach
          if (c.t > 0.7 && e.vy === 0) { this.go(c, 'chase'); c.cool = Math.max(c.cool, 0.5); c.g.play('Run', 0.2); }
          break;
        case 'dying':
          if (c.t > 1.3) {   // down for good: it sinks into the floor, flashing, and is gone
            c.sink = (c.t - 1.3) * 0.85;
            e.flash = Math.floor(c.t * 14) % 2 ? 0.05 : 0;
            if (Math.random() < dt * 10) this.fx.dust(e.pos.clone(), 2, c.kind === 'skeleton' ? 0xc8c0a8 : 0x8a7a5a);
            if (c.sink >= 1.0) {
              c.state = 'gone'; e.dead = true; c.root.visible = false; c.sink = 0; e.flash = 0;
              this.enemies.list = this.enemies.list.filter((x) => x !== e);
              this.fx.dust(e.pos.clone(), 10, c.kind === 'skeleton' ? 0xc8c0a8 : 0x8a7a5a);
              this.hooks.dead?.(c);
              c.back = 22;
            }
          }
          break;
      }
      // moving: steer, slide, stand on whatever floor is under them, kept out of walls
      if (face !== null) c.yaw += wrap(face - c.yaw) * (1 - Math.exp(-dt * 9));
      const k = 1 - Math.exp(-dt * 7);
      if (want) { e.vel.x += (Math.sin(c.yaw) * want - e.vel.x) * k; e.vel.z += (Math.cos(c.yaw) * want - e.vel.z) * k; }
      else if (!['hop', 'flip'].includes(c.state) || e.vy === 0) e.vel.multiplyScalar(Math.exp(-dt * 6));
      // never off a ledge on its own feet: a drop just ahead stops it at the edge (chasing you there, it jeers instead).
      // A hit can still knock it over
      if (e.vy === 0 && !['hop', 'flip', 'hurt', 'stunned', 'dying', 'gone'].includes(c.state)) {
        const sp = Math.hypot(e.vel.x, e.vel.z);
        if (sp > 0.05) {
          const ga = this.world.ground(e.pos.x + e.vel.x / sp * 0.7, e.pos.z + e.vel.z / sp * 0.7, e.pos.y + 0.55);
          if (!(ga > e.pos.y - 1.3)) {
            e.vel.x = 0; e.vel.z = 0; c.edge = (c.edge || 0) + dt;
            if (c.state === 'chase' && c.edge > 0.35) { c.edge = 0; this.go(c, 'balk'); this.taunt(c); }
          } else c.edge = 0;
        }
      }
      e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
      this.world.resolve(e.pos, 0.36, e.pos.y, 1.5);
      const gnd = this.world.ground(e.pos.x, e.pos.z, e.pos.y + 0.55);
      e.vy -= 22 * dt;
      e.pos.y += e.vy * dt;
      if (e.pos.y <= gnd) { e.pos.y = gnd; e.vy = 0; }
      if (e.pos.y < c.home.y - (c.room ? 1.6 : 8) && c.state !== 'dying') { e.hp = 0; this.go(c, 'dying'); c.t = 1.3; }   // (off into a pit, or under a room's floor: it dies there, where the hero would be put back)
      e.yaw = c.yaw;
      c.root.position.copy(e.pos);
      if (c.sink) c.root.position.y -= c.sink;
      const frozen = c.state === 'stunned';
      if (frozen && c.shiver && c.t % 1.2 > 0.3 && c.t % 1.2 < 0.55) { c.root.position.x += rnd(-0.05, 0.05); c.root.position.z += rnd(-0.05, 0.05); }
      c.root.rotation.y = c.yaw;
      if (c.ward && c.state !== 'rise' && c.state !== 'emote') c.ward = false;   // (its taunt over: now it can be hit)
      for (const m of c.mats) if (m.uniforms?.uFlash) {
        if (c.ward) { m.uniforms.uFlashCol.value.setRGB(0.1, 0.03, 0.16); m.uniforms.uFlash.value = 0.3 + 0.3 * Math.sin(t * 16); }   // (a dark pulse while warded)
        else { if (c.wardCol) m.uniforms.uFlashCol.value.setRGB(1, 1, 1); m.uniforms.uFlash.value = e.flash > 0 ? 1 : 0; }
      }
      c.wardCol = c.ward;
      if (c.aimSave) { for (const [b, q] of c.aimSave) b?.quaternion.copy(q); c.aimSave = null; }   // (last frame's aimed arms: the clip's own pose first)
      c.g.retime?.(e.pos, dt, K.scale || 1);   // (legs at the pace it really moves: into a wall, no run on the spot)
      if (!frozen || c.t < 0.12) c.g.mixer.update(dt);   // (frozen: the pose holds)
      if (c.kind === 'archer' && !c.sword) this.poseArcher(c, player);
    }
    for (const s of this.scars || []) {
      s.t += dt; s.m.rotation.z += dt * 1.5;
      s.m.scale.setScalar(Math.min(1, 0.1 + s.t * 2.5));
      s.m.material.opacity = 0.9 * Math.min(1, Math.max(0, (2.6 - s.t) / 1.2));
      if (s.t > 2.6) { this.scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); }
    }
    if (this.scars) this.scars = this.scars.filter((s) => s.t <= 2.6);
    for (const c of this.list.filter((x) => x.summoned && x.state === 'gone')) this.remove(c);
  }

  // the next draw: standing, or on one knee (when it can still see you from down there)
  nextDraw(c, player) {
    const e = c.e, low = e.pos.clone().add(V(0, c.K.h * 0.42, 0));
    c.kneel = Math.random() < 0.35 && this.world.rayBlock(low, player.pos.clone().add(V(0, 1, 0)), 14) >= 1;
    this.go(c, 'draw');
    c.g.play(c.kneel ? 'Kneel' : 'Point', 0.2);
  }

  // a sidestep inside a small pocket round its spot: only onto floor at its own height, clear of walls, not near an edge
  pocketStep(c, player) {
    const e = c.e, toP = player.pos.clone().sub(e.pos).setY(0).normalize(), side = V(toP.z, 0, -toP.x);
    for (const sg of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
      const at = c.home.clone().addScaledVector(side, sg * (0.9 + Math.random() * 0.7));
      if (at.distanceTo(e.pos) < 0.5) continue;
      const ok = (q) => Math.abs(this.world.ground(q.x, q.z, c.home.y + 0.6) - c.home.y) < 0.25 && !this.world.pointSolid(q.clone().setY(c.home.y + 0.9));
      if (!ok(at) || !ok(at.clone().addScaledVector(side, sg * 0.7)) || !ok(at.clone().addScaledVector(toP, 0.7)) || !ok(at.clone().addScaledVector(toP, -0.7))) continue;
      c.shiftTo = at; this.go(c, 'shift'); c.g.play('Walk', 0.2);
      return true;
    }
    return false;
  }

  // an archer's draw: the bow arm out along the line to you, the string hand back to the cheek, an arrow on the string
  // (shown till it's loosed: then it's the one that flies); the arms ease back down after the shot
  poseArcher(c, player) {
    const B = c.g.bones, e = c.e, t = c.t, drawing = c.state === 'draw' && c.root.visible;
    const sm = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
    const pull = drawing ? (t < 1.3 ? sm((t - 0.15) / 0.7) : Math.max(0, 1 - (t - 1.3) / 0.4)) : 0;
    if (!c.nock && this.proj?.arrowModel) { c.nock = own(this.proj.arrowModel.clone()); c.nock.scale.setScalar(1.3 / (c.root.scale.x || 1)); c.nock.visible = false; c.root.add(c.nock); }   // (on the archer: it goes when the archer goes)
    if (c.nock) c.nock.visible = drawing && t > 0.3 && t < 1.3 && !e.dead;
    if (pull <= 0.01 || !B.upperarmR || !B.upperarmL) { if (c.weapon && c.aimBow) { c.weapon.quaternion.set(0, 0, 0, 1); c.aimBow = false; } return; }
    const from = e.pos.clone().add(V(0, c.K.h * 0.75, 0)), F = player.pos.clone().add(V(0, 1.0, 0)).sub(from).normalize();
    const up = V(0, 1, 0), R = V(0, 0, 0).crossVectors(F, up).normalize();
    c.aimSave = ['upperarmR', 'forearmR', 'handR', 'upperarmL', 'forearmL'].map((n) => [B[n], B[n]?.quaternion.clone()]);
    c.root.updateMatrixWorld(true);
    const point = (b, child, dir) => {
      if (!b || !child) return;
      const cur = child.getWorldPosition(V(0, 0, 0)).sub(b.getWorldPosition(V(0, 0, 0))).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize()).slerp(new THREE.Quaternion(), 1 - pull);
      const wq = b.getWorldQuaternion(new THREE.Quaternion()), pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
      b.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
      b.updateMatrixWorld(true);
    };
    point(B.upperarmR, B.forearmR, F.clone().addScaledVector(R, 0.08));
    point(B.forearmR, B.handR, F);
    point(B.upperarmL, B.forearmL, F.clone().multiplyScalar(-0.75 + 0.35 * (1 - pull)).addScaledVector(R, -0.55).addScaledVector(up, 0.12));
    point(B.forearmL, B.handL, F.clone().multiplyScalar(0.7).addScaledVector(R, 0.62).addScaledVector(up, 0.05));
    if (c.weapon && B.handR) {   // the bow upright across the line (as the hero holds his)
      const look = new THREE.Object3D(), hp = B.handR.getWorldPosition(V(0, 0, 0));
      look.position.copy(hp); look.lookAt(hp.clone().add(F)); look.updateMatrixWorld(true);
      const want = look.getWorldQuaternion(new THREE.Quaternion()), hq = B.handR.getWorldQuaternion(new THREE.Quaternion());
      c.weapon.quaternion.copy(hq.invert().multiply(want)).slerp(new THREE.Quaternion(), 1 - pull);
      c.aimBow = true;
    }
    if (c.nock?.visible && B.handL) { const hl = B.handL.getWorldPosition(V(0, 0, 0)); c.nock.position.copy(c.root.worldToLocal(hl.clone())); c.nock.lookAt(hl.clone().add(F)); }
  }

  revive(c) {
    const e = c.e, K = c.K;
    e.dead = false; e.hp = K.hp; e.pos.copy(c.home); e.vel.set(0, 0, 0); e.vy = 0;
    c.root.visible = true; c.root.scale.setScalar(K.scale); c.sink = 0; e.flash = 0;
    if (c.sword && c.kind === 'archer' && this.bow) {   // an archer stands again with a bow
      c.weapon?.parent?.remove(c.weapon);
      const hand = c.g.bones.handR, ws = hand.getWorldScale(V(0, 0, 0)).x || 1;
      c.weapon = own(this.bow.clone()); c.weapon.scale.setScalar(1.1 / ws); c.weapon.rotation.set(0, 0, 0);
      hand.add(c.weapon);
      c.sword = false; c.K = KIND.archer;
    }
    this.go(c, 'idle');
    c.g.play('IdleRelaxed', 0.01);
    if (!this.enemies.list.includes(e)) this.enemies.list.push(e);
    this.fx.dust(c.home.clone(), 8, 0xc8c0a8);
  }
}
