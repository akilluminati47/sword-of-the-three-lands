// Hollowmere's villagers: Blender-built like the hero (build_folk.py -> folk.glb), on skeletons
// laid out like his, so they play his clips (rotations; hips height re-based per body).
// Procedural head look and turn-to-face on top; mouths flap while they talk.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { ps1ify, mouthTextures, retarget } from './puppet.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

const FOLK = [
  { key: 'bram', name: 'ELDER BRAM', h: 1.45, voice: 0.78, color: '#c9a8ff', idle: 'OldIdle' },
  { key: 'wren', name: 'WREN', h: 1.48, voice: 1.12, color: '#9cff7a', idle: 'IdleRelaxed' },
  { key: 'oska', name: 'OSKA', h: 1.68, voice: 0.86, color: '#ffb84a', idle: 'ArmsCrossed', talk: ['TalkOpen'] },
  { key: 'tilda', name: 'TILDA', h: 1.42, voice: 1.2, color: '#9feaff', idle: 'IdleRelaxed' },
  { key: 'kip', name: 'KIP', h: 1.02, voice: 1.5, color: '#ff8a7a', idle: 'IdleRelaxed', kid: true },
];
// the folk who move out to each freed land (bodies borrowed from the village's five)
const SETTLERS = [
  [{ key: 'fern', base: 'wren', name: 'FERN', voice: 1.05, color: '#9cff7a', lines: ['Mossgrove is ours again! We\'re building by the shrine.', 'The boar\'s old wallow makes a fine pond.'] },
    { key: 'bramble', base: 'kip', name: 'BRAMBLE', voice: 1.4, color: '#c8ff9a', kid: true, lines: ['I found a tusk! It\'s taller than me!', 'Will you visit lots?'] }],
  [{ key: 'saffron', base: 'oska', body: 'ollo', name: 'SAFFRON', voice: 0.95, color: '#ffc86a', lines: ['Sunscar has a village now. Shade, water, shops soon!', 'Mind the dunes. They still rumble a bit.'] },
    { key: 'cobb', base: 'tilda', name: 'COBB', voice: 1.1, color: '#ffe0a0', lines: ['We dug the well where the maw used to swim.', 'Thank you, hero.'] }],
  [{ key: 'holly', base: 'tilda', name: 'HOLLY', voice: 1.18, color: '#bfefff', lines: ['Frostreach is quiet without the brute. Cozy, even.', 'Our chimneys are the warmest in the lands!'] },
    { key: 'tor', base: 'oska', body: 'ollo', name: 'TOR', voice: 0.85, color: '#9fd0ff', lines: ['I carved a horn into a bench. Sit anytime.', 'Up there in the sky... is that a castle?'] }],
];
const CLIPS = ['IdleRelaxed', 'Ride', 'OldIdle', 'Talk', 'Talk2', 'Wave', 'Cheer', 'Nod', 'Surprised', 'ArmsCrossed', 'Cower', 'Kneel', 'Whirlwind',
  'Walk', 'Sprint', 'Run', 'Point', 'Hurt', 'Raise', 'ArmsFolded', 'TalkOpen', 'Toast', 'ToastLow', 'Drink', 'Overhead', 'Jump', 'Hang', 'Land', 'Stretch', 'Resolve', 'Fall', 'Roll', 'CheckSword', 'LookAround'];   // (the last two: Kip's idle with the old sword)
// legs: anyone moved (by a scene or the game) walks, runs or sprints at the pace they're moved, the hero's stride
// (player.js STRIDE: metres a loop) scaled to their height; the stances a pace may take over, and gives back
const PACE = { Walk: 0.62, Run: 1.15, Sprint: 1.65 }, HERO_H = 1.6;
const STANCES = new Set(['IdleRelaxed', 'OldIdle', 'Talk', 'Talk2', 'TalkOpen', 'ArmsCrossed', 'ArmsFolded', 'LookAround', 'CheckSword', 'Walk', 'Run', 'Sprint']);
// gestures (played once in a scene, then back to the stance), and the clips that are always once
const GESTURES = new Set(['Point', 'Raise', 'Cheer', 'Wave', 'Nod', 'Surprised', 'Cower', 'Overhead', 'Whirlwind', 'Hurt', 'Toast', 'ToastLow', 'Stretch']);
const ALWAYS_ONCE = new Set(['Wave', 'Cheer', 'Nod', 'Surprised', 'Toast', 'ToastLow', 'Drink', 'Jump', 'Land', 'Fall', 'Stretch', 'Resolve', 'Kneel', 'Roll']);
// Oska, asked again: his sword is not for sale
const OSKA_SWORD = ['This blade? Not for sale. Not to you, not to Ollo, not to anyone.', 'Eyeing the sword again? It stays on my back.',
  'Forged in the dunes, carried twenty years. Not for sale.', 'Every trader in three lands has asked. Same answer: no.'];
// after THE END: what each of them makes of it (Ollo and Oska count what you own; see lines())
const AFTER = {
  bram: ['Three lands free, the keep gone, the sky quiet. You did all of it.', 'The stone is empty now. The legend walks among us.'],
  wren: ['Mossgrove grows back greener every day. Thank you, hero.', 'The boar\'s wallow is a pond now. Kids swim in it!'],
  tilda: ['The storm left with the castle. My bones are warm for once.', 'I tell the fairies about you. They glow brighter.'],
  kip: ['You beat EVERYTHING! Even the castle in the sky!', 'When I grow up I\'m gonna have a sword AND a horse!'],
};

// short lines; the story stage picks the set
const LORE = {
  bram: {
    seal: ['Three sigils seal the sword, one in each land.', 'Find them all. My magic sets each one in its brazier. Bring me the last.'],
    open: ['The seal is broken! Something stirs at the stone...', 'Go, child. Take what is yours.'],
    castle: ['That keep rose from the old goblin pits! And the beasts woke with it.', 'The light on the stone calls you. Draw the sword, child!'],
    rider: ['The sword chose you! And now Lord Gharn rides against us.', 'His horse is black as pitch. Block his arrows and send them back!'],
    bow: ['His bow is yours now. The keep is full of old goblin locks.', 'Eye switches, levers, torches. Arrows open what swords cannot.', 'In his hall, three ghost sisters serve his supper. The last one throws fire. Your shield!'],
    hunt: ['The sword is yours! Now Gharn\'s beasts are loose.', 'Hunt them, hero. One in each land.', 'Free a land, and its folk will build a home there.'],
    hunting: ['Each land you free, our folk move in. Look at them go!'],
    sky: ['The keep is gone... and a fortress hangs in the sky!', 'Ride the beam where the keep stood.', 'Something up there wears your face, child. Be careful.'],
  },
  wren: {
    seal: ['Mossgrove is my forest. Watch the mushrooms, they bounce you sky-high!', 'Spitter plants lob seeds. Get close fast.'],
    open: ['The sigil braziers are all lit! I never thought I\'d see it.'],
    castle: ['The ground split and towers came up!', 'Bugs are crawling into it from everywhere...'],
    rider: ['Gharn on a horse! Be careful out there.'],
    hunt: ['A great beast stalks Mossgrove. Bark for armor, tusks like logs.', 'When it charges, sidestep so it rams a tree. Its back cracks open!'],
    sky: ['We\'re building in Mossgrove! Come see it.'],
    bow: ['Shoot an arrow through a lit brazier and it catches fire. Handy for torches!'],
  },
  oska: {
    seal: ['The Sunscar Dunes... scorpions with tails like crossbows.', 'Crabs block with their claws. Kick right through!'],
    open: ['Good trade, those sigils. The whole village owes you.'],
    castle: ['A castle? Overnight? Bad for business.'],
    rider: ['I sold Gharn horseshoes once. Never again.'],
    hunt: ['Something huge swims under the dunes.', 'When it bursts out, its belly glows. Hit that!'],
    sky: ['Boots that float? Up there? I want a pair.'],
    bow: ['Arrows are free, hero. The keep\'s quivers never run dry.'],
  },
  tilda: {
    seal: ['Frostreach bites. Ice crabs hit like falling rocks.', 'Wisps shoot three shards at once. Sidestep them.'],
    open: ['Did you hear that? Like a giant beetle under the square.'],
    castle: ['That storm came with the castle. My bones knew.'],
    rider: ['Gharn\'s horse breathes black smoke. Mind the hooves!'],
    hunt: ['A horned brute roams Frostreach.', 'Break its ice horns with heavy hits, then it can\'t guard.'],
    sky: ['Cold wind up high. Wrap up, hero.'],
    bow: ['Wind howls through goblin halls. Hide behind pillars and go between gusts.'],
  },
  kip: {
    seal: ['PIP says you snore!', 'Hold the sword button to charge, then let go. Whoosh!', 'Run and roll into a jump to go really far.'],
    open: ['Nice shield! But I bet a charged attack still messes you up!'],
    castle: ['Is it gonna eat us?'],
    rider: ['You\'re the HERO?! PIP said you\'d never wake up!', 'Gharn is scary. You\'re scarier!'],
    hunt: ['Go get those beasts!'],
    sky: ['A castle in the SKY?! Take me with you!'],
    bow: ['A BOW! Hold RB, pick it, then hold RT to aim!'],
  },
};

export class NPCs {
  // folk: the folk.glb gltf; clips: the hero's animations; heroRest: hero bone rest positions
  constructor(scene, world, folk, clips, heroRest) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    this.src = {};
    folk.scene.traverse((o) => { if (/^Rig_/.test(o.name)) this.src[o.name.slice(4).replace(/_\d+$/, '')] = o; });
    this.pristine = Object.fromEntries(Object.entries(this.src).map(([k, r]) => [k, SkeletonUtils.clone(r)]));
    this.villages = [];
    this.clips = Object.fromEntries(clips.filter((c) => CLIPS.includes(c.name)).map((c) => [c.name, c]));
    this.heroRest = heroRest;
    this.place(world);
  }

  place(world) {
    const spots = [new THREE.Vector3(-2.6, 0, 16.5), new THREE.Vector3(2.4, 0, 18.4)];
    for (const h of world.houses) {
      const r = Math.hypot(h.x, h.z), dx = -h.x / r, dz = -h.z / r;
      spots.push(new THREE.Vector3(h.x + dx * 3.4 - dz * 1.2, 0, h.z + dz * 3.4 + dx * 1.2));
    }
    ['bram', 'kip', 'wren', 'oska', 'tilda'].forEach((key, i) => {
      const p = spots[i] || new THREE.Vector3(Math.cos(i * 1.7) * 18, 0, Math.sin(i * 1.7) * 18);
      p.y = world.ground(p.x, p.z);
      const n = this.build(FOLK.find((x) => x.key === key), p);
      if (!n) return;
      n.yaw = n.homeYaw = Math.atan2(-p.x, -p.z);
      world.addCyl(p.x, p.z, 0.34, p.y - 1, p.y + n.f.h, { noCam: true });
      this.list.push(n);
    });
  }

  build(f, pos, body = null) {
    const rig = body || this.src[f.key];
    if (!rig) return null;
    const root = new THREE.Group();
    rig.removeFromParent();
    rig.position.set(0, 0, 0);
    root.add(rig);
    // GLTFLoader made bone names unique across the file (hips_1 ...): give them back
    rig.traverse((o) => { if (o.isBone) o.name = o.name.replace(/_\d+$/, ''); });
    ps1ify(rig);
    let face = null, mesh = null;
    rig.traverse((o) => {
      if (o.isSkinnedMesh) mesh = o;
      if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (/^Folk Face/.test(m.name)) face = m; });
    });
    const mouth = face && rig.userData.mouth ? mouthTextures(face.uniforms.tMap.value, rig.userData.mouth) : null;
    if (mouth) face.uniforms.tMap.value = mouth[0];
    const bones = {};
    rig.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    // hero clips -> this body: rotations as they are; hips height moved onto this skeleton
    const mixer = new THREE.AnimationMixer(rig);
    const acts = {};
    for (const [name, clip] of Object.entries(this.clips)) {
      const a = mixer.clipAction(retarget(clip, bones, this.heroRest));
      if (['Wave', 'Cheer', 'Nod', 'Surprised'].includes(name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = false; }
      if (['Toast', 'ToastLow', 'Drink'].includes(name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
      if (['Jump', 'Land', 'Fall', 'Stretch', 'Resolve', 'Kneel'].includes(name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
      if (name === 'Roll') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.timeScale = 1.55; }   // (the hero's roll pace)   // (the prisoner's escape; a knee held, down there)   // (a potion: raised and held, or drunk)
      acts[name] = a;
    }
    const idle = acts[f.idle] || acts.IdleRelaxed;
    idle?.play();
    root.position.copy(pos);
    this.scene.add(root);
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.32, 8).rotateX(-Math.PI / 2), ps1Mat({ color: 0x000000, transparent: true, opacity: 0.4 }));
    blob.position.set(pos.x, pos.y + 0.03, pos.z);
    this.scene.add(blob);
    return { f, root, rig, mixer, acts, cur: idle, idle, face, mouth, head: bones.head, bones, blob, pos: pos.clone(), home: pos.clone(), yaw: 0, homeYaw: 0,
      look: 0, lookP: 0, talk: 0, t: Math.random() * 10, hailed: false, mesh };
  }

  stage(G) {
    if (G.throneDone) return 'sky';
    if (G.hasBow) return 'bow';
    if (G.swordDrawn && G.beastsDone) return 'rider';
    if (G.swordDrawn) return 'hunt';
    if (G.bossDone) return 'castle';
    if (G.got.every(Boolean) && G.metBram && !G.sigilHeld) return 'open';
    return 'seal';
  }

  lines(n, G) {
    if (n.f.lines) return n.f.lines;
    if (G.won) return this.afterLines(n, G);
    if (n.f.key === 'oska') {   // asked again in the same chapter: the sword
      const st = this.stage(G) + (G.huntOn && !G.beastsDone ? '+' : '');
      n.heard ||= {};
      if (n.heard[st]) { n.swordN = ((n.swordN ?? -1) + 1) % OSKA_SWORD.length; return [OSKA_SWORD[n.swordN]]; }
      n.heard[st] = true;
    }
    if (n.f.key === 'bram' && G.huntOn && !G.beastsDone && G.throneDone) return LORE.bram.hunting;
    return LORE[n.f.key][this.stage(G)];
  }

  // after the end: the folk remark on what you did; the traders on what you own
  afterLines(n, G) {
    const k = n.f.key, jars = G.jars?.length || 0;
    const owns = [jars ? `${jars} jar${jars > 1 ? 's' : ''}` : '', G.hasHorse ? 'a fine horse' : '', G.hasPegasus ? 'a winged horse' : ''].filter(Boolean);
    const list = owns.length > 1 ? owns.slice(0, -1).join(', ') + ' and ' + owns.at(-1) : owns[0];
    if (k === 'oska') return [list ? `${list[0].toUpperCase() + list.slice(1)}. You travel well, hero.` : 'You saved three lands with an empty purse. Respect.', OSKA_SWORD[0]];
    if (k === 'ollo') return G.hasPegasus ? [`${list[0].toUpperCase() + list.slice(1)}! My best customer, the hero of the three lands.`] : ['Hero of the three lands! I have a fantastic new steed for you.', list ? `You already own ${list}. Room for one more?` : 'Have a look at the carpet!'];
    if (AFTER[k]) return AFTER[k];
    return n.f.lines || ['Thank you, hero.'];
  }

  // Ollo the trader, on his carpet in the square (his own body: the pack, the moustache; Oska shares his turban)
  addMerchant(pos, yaw) {
    const base = FOLK.find((x) => x.key === 'oska');
    const f = { ...base, key: 'ollo', name: 'OLLO', voice: 0.8, color: '#ffb0e0', shop: true, idle: 'OldIdle', talk: undefined, h: 1.62 };
    const n = this.build(f, pos.clone(), SkeletonUtils.clone(this.pristine.ollo || this.pristine.oska));
    if (!n) return null;
    n.yaw = n.homeYaw = yaw;
    n.hailed = true;
    this.world.addCyl(pos.x, pos.z, 0.34, pos.y - 1, pos.y + f.h, { noCam: true });
    this.list.push(n);
    this.merchant = n;
    return n;
  }

  // a freed land's two settlers, standing at the hamlet's folk spots
  addVillage(k, spots) {
    if (this.villages[k]) return;
    this.villages[k] = SETTLERS[k].map((d, i) => {
      const base = FOLK.find((x) => x.key === d.base), p = spots[i].clone();
      // (settlers borrow a village body; Oska's and Bram's builds are their own, so his are Ollo's traveller's body)
      const f = { ...base, ...d, idle: d.idle || (d.base === 'oska' ? 'IdleRelaxed' : base.idle), talk: d.talk, h: d.body === 'ollo' ? 1.62 : base.h };
      const n = this.build(f, p, SkeletonUtils.clone(this.pristine[d.body || d.base] || this.pristine[d.base]));
      if (!n) return null;
      n.yaw = n.homeYaw = Math.atan2(this.world.shrines[k].x - p.x, this.world.shrines[k].z - p.z);
      n.hailed = true;
      this.world.addCyl(p.x, p.z, 0.34, p.y - 1, p.y + f.h, { noCam: true });
      this.list.push(n);
      return n;
    }).filter(Boolean);
  }

  near(p) {
    let best = null, bd = 2.1;
    for (const n of this.list) {
      if (n.f.noTalk) continue;   // (the tournament's crowd and archers)
      const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
      if (d < bd && Math.abs(n.pos.y - p.y) < 1.2) { bd = d; best = n; }
    }
    return best;
  }

  play(n, name, fade = 0.25) {
    const a = n.acts[name];
    if (!a || n.cur === a) return;
    // in a scene a gesture (a point, a raise, a cheer, a cower...) plays once and settles back into the stance it came
    // from, instead of looping on while you read the line (outside scenes they're as they always were)
    const gesture = this.inCine && GESTURES.has(name);
    if (gesture) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    else if (GESTURES.has(name) && !ALWAYS_ONCE.has(name)) { a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; }
    const from = n.cur;
    a.reset().setEffectiveWeight(1).fadeIn(fade).play();
    n.cur?.fadeOut(fade);
    n.cur = a;
    if (gesture) { n.backTo = from && !GESTURES.has(from.getClip().name) ? from : n.acts[n.f.idle] || n.acts.IdleRelaxed; n.onceT = a.getClip().duration / (a.timeScale || 1) - 0.2; }
  }

  // one-shot gesture over whatever loop is playing
  once(n, name) {
    const a = n.acts[name];
    if (!a) return;
    const back = n.cur;
    this.play(n, name, 0.15);
    n.backTo = back;
    n.onceT = a.getClip().duration - 0.2;
  }

  // their legs at the pace they were moved since last frame (where they stand drawn: root.position). Moving, a stance
  // gives way to a walk, run or sprint, timed to the ground covered; a pace a scene chose itself is only retimed.
  // Stopped, a pace we started gives the stance back. More than 0.6 m in a frame is a cut
  legs(n, dt) {
    const at = n.root.position, last = n.legAt || (n.legAt = at.clone());
    const dx = at.x - last.x, dz = at.z - last.z, v = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    last.copy(at);
    if (v * dt > 0.6) { n.legSp = 0; return; }
    const sp = (n.legSp = (n.legSp || 0) + (v - (n.legSp || 0)) * (1 - Math.exp(-dt * 10)));
    if (v > 0.05) n.legDir = Math.atan2(dx, dz);
    const cur = n.cur?.getClip().name, pace = cur in PACE, s = (n.f.h || HERO_H) / HERO_H;
    n.moving = sp > 0.3;
    if (n.moving && (pace || STANCES.has(cur) || n.cur === n.idle)) {
      const k = pace ? { Walk: 1.08, Run: 0.92, Sprint: 0.92 }[cur] : 1;   // (a little stickiness: no flicker at the edges)
      const want = sp < 3.0 * s * k ? 'Walk' : sp < 5.5 * s * (cur === 'Sprint' ? 0.92 : cur === 'Run' ? 1.08 : 1) ? 'Run' : 'Sprint';
      if (want !== cur && n.acts[want]) { if (!pace) { n.legBack = cur; n.legOwn = true; } this.play(n, want, 0.2); }
      const a = n.cur;
      if (a && a.getClip().name in PACE) { const dur = a.getClip().duration; a.timeScale = Math.min(5.5 * dur, sp * dur / (PACE[a.getClip().name] * s)); }   // (at most 5.5 loops a second)
    } else if (!n.moving && pace) {
      if (n.legOwn && sp < 0.2) { const back = n.legBack; n.legOwn = false; n.legBack = null; this.play(n, back && n.acts[back] ? back : n.f.idle, 0.25); }
      for (const k in PACE) if (n.acts[k]) n.acts[k].timeScale = 1;
    }
  }

  // a villager's bones in a fixed order (the same in every game: the same model), and its pose to send
  boneList(n) { if (!n.bonesL) { n.bonesL = []; n.rig.traverse((o) => { if (o.isBone) n.bonesL.push(o); }); } return n.bonesL; }
  poseOf(n, talking) {
    const q = [];
    for (const b of this.boneList(n)) { const o = b.quaternion, s = o.w < 0 ? -1 : 1; q.push(Math.round(o.x * s * 1000), Math.round(o.y * s * 1000), Math.round(o.z * s * 1000)); }
    const r = n.root.position;
    return { k: n.f.key, p: [r.x, r.y, r.z].map((v) => Math.round(v * 100) / 100), y: Math.round(n.yaw * 1000) / 1000, q, m: talking ? 1 : 0 };
  }

  update(dt, t, player, G, talking, typing) {
    this.inCine = !!G.cine;
    for (const n of this.list) {
      n.t += dt;
      const dx = player.pos.x - n.pos.x, dz = player.pos.z - n.pos.z, d = Math.hypot(dx, dz);
      const far = d > 70;
      n.root.visible = !far;
      if (far) continue;
      if (n.puppet) {
        n.root.position.copy(n.pos); n.root.rotation.y = n.yaw;
        if (n.blob) n.blob.position.set(n.pos.x, n.pos.y + 0.03, n.pos.z);
        this.legs(n, dt);
        if (n.headMix) n.head.quaternion.copy(n.headMix);
        n.mixer.update(dt);
        if (n.head) (n.headMix ||= n.head.quaternion.clone()).copy(n.head.quaternion);
        continue;
      }
      this.legs(n, dt);
      const engaged = n === talking || d < 3.2;
      const want = n.moving && n.legSp > 0.6 ? n.legDir : n.faceTo ? Math.atan2(n.faceTo.x - n.pos.x, n.faceTo.z - n.pos.z) : engaged ? Math.atan2(dx, dz) : n.homeYaw;   // (on the move: the way they go)
      n.yaw += wrap(want - n.yaw) * (1 - Math.exp(-dt * (n.moving || engaged || n.faceTo ? 5 : 1.2)));
      n.root.rotation.y = n.yaw;
      if (G.swordDrawn && !n.hailed && !n.f.noHail && d < 8) { n.hailed = true; this.once(n, n.f.kid ? 'Cheer' : 'Wave'); this.onHail?.(n); }
      // talking loop while the line types; back to idle after
      const tk = n === talking && typing;
      // (some talk their own way: Oska folds his arms in tight while he speaks)
      const talks = (n.f.talk || ['Talk', 'Talk2']).map((k) => n.acts[k]).filter(Boolean), inTalk = talks.includes(n.cur);
      if (n.onceT > 0) { n.onceT -= dt; if (n.onceT <= 0) this.play(n, tk ? talks[0]?.getClip().name || 'Talk' : (talks.includes(n.backTo) ? n.f.idle : n.backTo?.getClip().name) || n.f.idle, 0.3); }
      else if (tk && !inTalk && talks.length && !n.moving) this.play(n, talks[Math.floor(Math.random() * talks.length)].getClip().name, 0.25);   // (walking and talking: the legs win)
      else if (!tk && inTalk) this.play(n, n.f.idle, 0.4);
      if (n.headMix) n.head.quaternion.copy(n.headMix);   // (see Player.applyWeights: the mixer skips unchanged bones)
      n.mixer.update(dt);
      if (n.head) (n.headMix ||= n.head.quaternion.clone()).copy(n.head.quaternion);
      // head looks at the hero
      const hl = d < 9 ? clamp(wrap(Math.atan2(dx, dz) - n.yaw), -1.0, 1.0) : 0;
      n.look += (hl - n.look) * (1 - Math.exp(-dt * 4));
      const hy = (player.pos.y + 1) - (n.pos.y + n.f.h);
      n.lookP += ((d < 9 ? clamp(Math.atan2(hy, Math.max(d, 0.5)) * 0.6, -0.4, 0.4) : 0) - n.lookP) * (1 - Math.exp(-dt * 4));
      if (n.head && (Math.abs(n.look) > 0.01 || Math.abs(n.lookP) > 0.01)) {
        n.rig.updateMatrixWorld(true);
        const pq = n.head.parent.getWorldQuaternion(_q2);
        const right = new THREE.Vector3(-Math.cos(n.yaw), 0, Math.sin(n.yaw));
        const qw = _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), n.look * 0.8).multiply(new THREE.Quaternion().setFromAxisAngle(right, -n.lookP));
        n.head.quaternion.premultiply(pq.clone().invert().multiply(qw).multiply(pq));
      }
      // mouth flaps while typing
      if (n.mouth) n.face.uniforms.tMap.value = tk && Math.sin(n.t * 22) > 0 ? n.mouth[1] : n.mouth[0];
      // watching another hero's scene: posed as they are there (where they stand, which way, every bone)
      const np = this.netPose?.(n);
      if (np) {
        n.root.position.set(np.p[0], np.p[1], np.p[2]); n.root.rotation.y = n.yaw = np.y;
        const bs = this.boneList(n);
        for (let i = 0; i < bs.length && i * 3 + 2 < np.q.length; i++) { const x = np.q[i * 3] / 1000, y = np.q[i * 3 + 1] / 1000, z = np.q[i * 3 + 2] / 1000; bs[i].quaternion.slerp(_q.set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))), 0.5); }
        if (n.mouth) n.face.uniforms.tMap.value = np.m && Math.sin(n.t * 22) > 0 ? n.mouth[1] : n.mouth[0];
      }
    }
  }
}
