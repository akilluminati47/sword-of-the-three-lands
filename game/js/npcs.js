// Hollowmere's villagers: Blender-built like the hero (build_folk.py -> folk.glb), on skeletons
// laid out like his, so they play his clips (rotations; hips height re-based per body).
// Procedural head look and turn-to-face on top; mouths flap while they talk.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

const FOLK = [
  { key: 'bram', name: 'ELDER BRAM', h: 1.45, voice: 0.78, color: '#c9a8ff', idle: 'OldIdle' },
  { key: 'wren', name: 'WREN', h: 1.48, voice: 1.12, color: '#9cff7a', idle: 'IdleRelaxed' },
  { key: 'oska', name: 'OSKA', h: 1.62, voice: 0.92, color: '#ffb84a', idle: 'IdleRelaxed' },
  { key: 'tilda', name: 'TILDA', h: 1.42, voice: 1.2, color: '#9feaff', idle: 'IdleRelaxed' },
  { key: 'kip', name: 'KIP', h: 1.02, voice: 1.5, color: '#ff8a7a', idle: 'IdleRelaxed', kid: true },
];
const CLIPS = ['IdleRelaxed', 'OldIdle', 'Talk', 'Talk2', 'Wave', 'Cheer', 'Nod', 'Surprised'];

function ps1ify(root) {
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const out = list.map((src) => {
      if (!cache.has(src)) {
        if (src.map) {
          src.map.colorSpace = THREE.NoColorSpace;
          src.map.magFilter = src.map.minFilter = THREE.NearestFilter;
          src.map.generateMipmaps = false;
          src.map.needsUpdate = true;
        }
        const m = ps1Mat({ map: src.map, color: src.map ? 0xffffff : src.color.clone().convertLinearToSRGB(), emissive: /Crystal|Jewel/.test(src.name) });
        m.name = src.name;
        cache.set(src, m);
      }
      return cache.get(src);
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}

// closed / open mouth versions of a painted face
function mouthTextures(map, rect) {
  const img = map.image, w = img.width, h = img.height;
  const make = (open) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    if (open) {
      const [x0, y0, x1] = rect;
      g.fillStyle = '#3a0c0c'; g.fillRect(x0, y0 - 1, x1 - x0, 3);
      g.fillStyle = '#b84a4a'; g.fillRect(x0 + 1, y0 + 1, x1 - x0 - 2, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  };
  return [make(false), make(true)];
}

// short lines; the story stage picks the set
const LORE = {
  bram: {
    seal: ['The sword in the stone has slept a hundred years.', 'Three sigils seal it, one in each land.', 'Bring them home and the seal will break.'],
    open: ['The seal is broken! Something stirs at the stone...', 'Go, child. Take what is yours.'],
    castle: ['That keep rose from the old goblin pits!', 'Draw the sword, child. Quickly!'],
    hero: ['The sword chose you. You are the hero of Hollowmere!', 'That keep belongs to Lord Gharn, the goblin king.', 'The sword\'s seal held him under. Drawing it woke him... and his three beasts.'],
    rider: ['Gharn rides a horse black as pitch.', 'Dodge the charge, then strike the rider when he wheels about.', 'Block his arrows and send them back!'],
    bow: ['His bow is yours now. The keep is full of old goblin locks.', 'Eye switches, levers, torches. Arrows open what swords cannot.', 'In his hall, three ghost sisters serve his supper. The last one throws fire. Your shield!'],
  },
  wren: {
    seal: ['Mossgrove is my forest. Watch the mushrooms, they bounce you sky-high!', 'Spitter plants lob seeds. Get close fast.'],
    open: ['The sigil braziers are all lit! I never thought I\'d see it.'],
    castle: ['The ground split and towers came up!', 'Bugs are crawling into it from everywhere...'],
    hero: ['Hero! A great beast stalks Mossgrove. Bark for armor, tusks like logs.', 'When it charges, sidestep so it rams a tree. Its back cracks open!'],
    rider: ['The beasts are down! You\'re a legend!'],
    bow: ['Shoot an arrow through a lit brazier and it catches fire. Handy for torches!'],
  },
  oska: {
    seal: ['The Sunscar Dunes... scorpions with tails like crossbows.', 'Crabs block with their claws. Kick right through!'],
    open: ['Good trade, those sigils. The whole village owes you.'],
    castle: ['A castle? Overnight? Bad for business.'],
    hero: ['Hail the hero! Something huge swims under the dunes.', 'When it bursts out, its belly glows. Hit that!'],
    rider: ['I sold Gharn horseshoes once. Never again.'],
    bow: ['Arrows are free, hero. The keep\'s quivers never run dry.'],
  },
  tilda: {
    seal: ['Frostreach bites. Ice crabs hit like falling rocks.', 'Wisps shoot three shards at once. Sidestep them.'],
    open: ['Did you hear that? Like a giant beetle under the square.'],
    castle: ['That storm came with the castle. My bones knew.'],
    hero: ['Hero! A horned brute roams Frostreach.', 'Break its ice horns with heavy hits, then it can\'t guard.'],
    rider: ['Gharn\'s horse breathes black smoke. Mind the hooves!'],
    bow: ['Wind howls through goblin halls. Hide behind pillars and go between gusts.'],
  },
  kip: {
    seal: ['PIP says you snore!', 'Hold the sword button to charge, then let go. Whoosh!', 'Run and roll into a jump to go really far.'],
    open: ['Did you see the bug?! It took your shield!'],
    castle: ['Is it gonna eat us?'],
    hero: ['You\'re the HERO?! PIP said you\'d never wake up!', 'Hold RB or Tab to pick your item. When you have more!'],
    rider: ['Gharn is scary. You\'re scarier!'],
    bow: ['A BOW! Hold RB, pick it, then hold the attack button to aim!'],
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

  build(f, pos) {
    const rig = this.src[f.key];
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
    const hipsD = bones.hips && this.heroRest.hips ? bones.hips.position.clone().sub(this.heroRest.hips) : new THREE.Vector3();
    for (const [name, clip] of Object.entries(this.clips)) {
      const tracks = [];
      for (const t of clip.tracks) {
        if (t.name.endsWith('.quaternion')) tracks.push(t);
        else if (t.name === 'root.position') tracks.push(t);
        else if (t.name === 'hips.position') {
          const c = t.clone();
          for (let i = 0; i < c.values.length; i += 3) { c.values[i] += hipsD.x; c.values[i + 1] += hipsD.y; c.values[i + 2] += hipsD.z; }
          tracks.push(c);
        }
      }
      const a = mixer.clipAction(new THREE.AnimationClip(name, clip.duration, tracks));
      if (['Wave', 'Cheer', 'Nod', 'Surprised'].includes(name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = false; }
      acts[name] = a;
    }
    const idle = acts[f.idle] || acts.IdleRelaxed;
    idle?.play();
    root.position.copy(pos);
    this.scene.add(root);
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.32, 8).rotateX(-Math.PI / 2), ps1Mat({ color: 0x000000, transparent: true, opacity: 0.4 }));
    blob.position.set(pos.x, pos.y + 0.03, pos.z);
    this.scene.add(blob);
    return { f, root, rig, mixer, acts, cur: idle, idle, face, mouth, head: bones.head, pos: pos.clone(), yaw: 0, homeYaw: 0,
      look: 0, lookP: 0, talk: 0, t: Math.random() * 10, hailed: false, mesh };
  }

  stage(G) {
    if (G.hasBow) return 'bow';
    if (G.beastsDone) return 'rider';
    if (G.swordDrawn) return 'hero';
    if (G.bossDone) return 'castle';
    if (G.got.every(Boolean)) return 'open';
    return 'seal';
  }

  lines(n, G) { return LORE[n.f.key][this.stage(G)]; }

  near(p) {
    let best = null, bd = 2.1;
    for (const n of this.list) {
      const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
      if (d < bd && Math.abs(n.pos.y - p.y) < 1.2) { bd = d; best = n; }
    }
    return best;
  }

  play(n, name, fade = 0.25) {
    const a = n.acts[name];
    if (!a || n.cur === a) return;
    a.reset().setEffectiveWeight(1).fadeIn(fade).play();
    n.cur?.fadeOut(fade);
    n.cur = a;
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

  update(dt, t, player, G, talking, typing) {
    for (const n of this.list) {
      n.t += dt;
      const dx = player.pos.x - n.pos.x, dz = player.pos.z - n.pos.z, d = Math.hypot(dx, dz);
      const far = d > 70;
      n.root.visible = !far;
      if (far) continue;
      const engaged = n === talking || d < 3.2;
      n.yaw += wrap((engaged ? Math.atan2(dx, dz) : n.homeYaw) - n.yaw) * (1 - Math.exp(-dt * (engaged ? 5 : 1.2)));
      n.root.rotation.y = n.yaw;
      if (G.swordDrawn && !n.hailed && d < 8) { n.hailed = true; this.once(n, n.f.kid ? 'Cheer' : 'Wave'); this.onHail?.(n); }
      // talking loop while the line types; back to idle after
      const tk = n === talking && typing;
      if (n.onceT > 0) { n.onceT -= dt; if (n.onceT <= 0) this.play(n, tk ? 'Talk' : (n.backTo === n.acts.Talk ? n.f.idle : n.backTo?.getClip().name) || n.f.idle, 0.3); }
      else if (tk && n.cur !== n.acts.Talk && n.cur !== n.acts.Talk2) this.play(n, Math.random() < 0.5 ? 'Talk' : 'Talk2', 0.2);
      else if (!tk && (n.cur === n.acts.Talk || n.cur === n.acts.Talk2)) this.play(n, n.f.idle, 0.35);
      n.mixer.update(dt);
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
    }
  }
}
