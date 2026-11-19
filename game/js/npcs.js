// Hollowmere's villagers: chunky low-poly folk with painted faces, procedural idles,
// talk gestures (mouth flaps, hands), and lore that changes as the story moves on.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

function faceTex(f, open) {
  return canvasTex(16, 16, (g) => {
    g.fillStyle = f.skin; g.fillRect(0, 0, 16, 16);
    g.fillStyle = f.hairCss || '#3a2a1a'; g.fillRect(0, 0, 16, f.fringe ?? 3);
    g.fillStyle = '#1a1010';
    g.fillRect(4, 6, 2, f.old ? 1 : 2); g.fillRect(10, 6, 2, f.old ? 1 : 2);   // eyes
    g.fillStyle = f.brow || '#2a1a10'; g.fillRect(3, 5, 4, 1); g.fillRect(9, 5, 4, 1);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(7, 8, 2, 2);                    // nose shade
    g.fillStyle = open ? '#4a1010' : '#8a3a2a';
    if (open) g.fillRect(6, 11, 4, 3); else g.fillRect(6, 12, 4, 1);
    if (f.blush) { g.fillStyle = 'rgba(255,90,90,.35)'; g.fillRect(2, 9, 2, 2); g.fillRect(12, 9, 2, 2); }
  });
}

const FOLK = [
  { key: 'bram', name: 'ELDER BRAM', h: 1.6, skin: '#e2b08a', shirt: 0x5a3a7a, pants: 0x3a2a4a, robe: true, hair: 0xdedede, hairCss: '#dedede',
    beard: 0xf0f0f0, staff: true, old: true, voice: 0.78, color: '#c9a8ff', brow: '#f0f0f0' },
  { key: 'wren', name: 'WREN', h: 1.52, skin: '#d49a6a', shirt: 0x3a7a34, pants: 0x5a4028, hair: 0x8a3a18, hairCss: '#8a3a18',
    hood: 0x2a5a2a, axe: true, voice: 1.12, color: '#9cff7a', blush: true },
  { key: 'oska', name: 'OSKA', h: 1.72, skin: '#9a6440', shirt: 0xd8902a, pants: 0x7a3a1a, hair: 0x1a1010, hairCss: '#1a1010',
    turban: 0xe8dcc0, pack: true, voice: 0.92, color: '#ffb84a' },
  { key: 'tilda', name: 'TILDA', h: 1.48, skin: '#f2caa8', shirt: 0x3a6aa8, pants: 0x2a3a5a, hair: 0xe8c040, hairCss: '#e8c040',
    furhat: 0x8a6a4a, scarf: 0xd83a3a, rod: true, voice: 1.2, color: '#9feaff', blush: true },
  { key: 'kip', name: 'KIP', h: 1.05, skin: '#eab890', shirt: 0xd84a3a, pants: 0x3a4a8a, hair: 0x5a3010, hairCss: '#5a3010',
    cap: 0x3a8ad8, voice: 1.5, color: '#ff8a7a', kid: true, blush: true },
];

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
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    this.place(world);
  }

  place(world) {
    const spots = [];
    // Bram and Kip by the road from the treehouse to the square; the rest outside their houses
    spots.push(V(-2.6, 0, 16.5), V(2.4, 0, 18.4));
    for (const h of world.houses) {
      const r = Math.hypot(h.x, h.z), dx = -h.x / r, dz = -h.z / r;
      spots.push(V(h.x + dx * 3.4 - dz * 1.2, 0, h.z + dz * 3.4 + dx * 1.2));
    }
    const order = ['bram', 'kip', 'wren', 'oska', 'tilda'];
    order.forEach((key, i) => {
      const p = spots[i] || V(Math.cos(i * 1.7) * 18, 0, Math.sin(i * 1.7) * 18);
      p.y = world.ground(p.x, p.z);
      const f = FOLK.find((x) => x.key === key);
      const n = this.build(f, p);
      n.yaw = n.homeYaw = Math.atan2(-p.x, -p.z);
      world.addCyl(p.x, p.z, 0.36, p.y - 1, p.y + f.h, { noCam: true });
      this.list.push(n);
    });
  }

  build(f, pos) {
    const root = new THREE.Group(), mats = [];
    const M = (o) => { const m = ps1Mat(o); mats.push(m); return m; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const add = (par, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); par.add(m); return m; };
    const h = f.h, hh = h * (f.kid ? 0.42 : 0.47), torso = h * (f.kid ? 0.27 : 0.3), sy = hh + torso, armL = h * 0.34;
    const skin = M({ color: new THREE.Color(f.skin) }), shirt = M({ color: f.shirt }), pants = M({ color: f.pants });
    const shoe = M({ color: 0x2a1a10 }), hair = M({ color: f.hair });
    const body = new THREE.Group();
    root.add(body);
    const legs = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 0.085 * (h / 1.6), hh, 0);
      add(p, box(0.12, hh, 0.13), pants, 0, -hh / 2, 0);
      add(p, box(0.13, 0.08, 0.2), shoe, 0, -hh + 0.04, 0.03);
      body.add(p);
      return p;
    });
    const chest = new THREE.Group();
    chest.position.y = hh;
    body.add(chest);
    const w = f.kid ? 0.9 : 1;
    add(chest, new THREE.CylinderGeometry(0.17 * w, 0.15 * w, torso, 6), shirt, 0, torso / 2, 0);
    if (f.robe) add(body, new THREE.CylinderGeometry(0.17, 0.3, hh + 0.05, 7), shirt, 0, hh / 2, 0);
    if (f.scarf) add(chest, new THREE.CylinderGeometry(0.15, 0.17, 0.09, 6), M({ color: f.scarf }), 0, torso - 0.02, 0);
    const arms = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 0.21 * w, torso - 0.04, 0);
      add(p, box(0.09, armL, 0.09), shirt, 0, -armL / 2, 0);
      add(p, box(0.08, 0.09, 0.08), skin, 0, -armL - 0.03, 0);
      chest.add(p);
      return p;
    });
    const head = new THREE.Group();
    head.position.y = torso + 0.02;
    chest.add(head);
    const hs = f.kid ? 1.15 : 1;
    const faceA = M({ map: faceTex(f, false) }), faceB = M({ map: faceTex(f, true) });
    const headGeo = box(0.25 * hs, 0.27 * hs, 0.24 * hs);
    const hm = new THREE.Mesh(headGeo, [skin, skin, hair, skin, faceA, hair]);
    hm.position.y = 0.15 * hs;
    head.add(hm);
    add(head, box(0.27 * hs, 0.08, 0.26 * hs), hair, 0, 0.29 * hs, -0.01);
    if (f.beard) { const b = add(head, new THREE.ConeGeometry(0.11, 0.3, 5), M({ color: f.beard }), 0, -0.02, 0.1); b.rotation.x = Math.PI; }
    if (f.hood) { add(head, box(0.3, 0.2, 0.3), M({ color: f.hood }), 0, 0.28, -0.03); add(head, box(0.3, 0.26, 0.08), M({ color: f.hood }), 0, 0.15, -0.14); }
    if (f.turban) { add(head, new THREE.CylinderGeometry(0.15, 0.16, 0.14, 7), M({ color: f.turban }), 0, 0.31, 0); add(head, new THREE.OctahedronGeometry(0.03), M({ color: 0xff3a3a, emissive: true }), 0, 0.33, 0.15); }
    if (f.furhat) { add(head, new THREE.CylinderGeometry(0.17, 0.17, 0.16, 7), M({ color: f.furhat }), 0, 0.34, 0); }
    if (f.cap) { add(head, new THREE.CylinderGeometry(0.15 * hs, 0.155 * hs, 0.1, 7), M({ color: f.cap }), 0, 0.33 * hs, 0); add(head, box(0.2, 0.025, 0.14), M({ color: f.cap }), 0, 0.29 * hs, 0.17); }
    if (f.staff) { const st = add(arms[1], new THREE.CylinderGeometry(0.025, 0.03, 1.7, 5), M({ color: 0x6a4a2a }), 0, -armL + 0.45, 0.06); add(st, new THREE.OctahedronGeometry(0.07), M({ color: 0x9fd8ff, emissive: true }), 0, 0.88, 0); }
    if (f.axe) { const ax = new THREE.Group(); ax.position.set(0, torso * 0.6, -0.2); ax.rotation.z = 0.6; chest.add(ax); add(ax, box(0.04, 0.7, 0.04), M({ color: 0x6a4a2a }), 0, 0, 0); add(ax, box(0.04, 0.16, 0.18), M({ color: 0xb8c0c8 }), 0, 0.3, 0.08); }
    if (f.pack) { add(chest, box(0.34, 0.42, 0.22), M({ color: 0x7a5a3a }), 0, torso * 0.5, -0.24); add(chest, new THREE.CylinderGeometry(0.08, 0.08, 0.4, 6), M({ color: 0xc8b090 }), 0, torso + 0.06, -0.24).rotation.z = Math.PI / 2; }
    if (f.rod) { const r = add(arms[1], new THREE.CylinderGeometry(0.012, 0.018, 1.6, 4), M({ color: 0x8a6a3a }), 0, -armL + 0.1, 0.25); r.rotation.x = 1.1; }
    root.position.copy(pos);
    this.scene.add(root);
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.32, 8).rotateX(-Math.PI / 2), ps1Mat({ color: 0x000000, transparent: true, opacity: 0.4 }));
    blob.position.set(pos.x, pos.y + 0.03, pos.z);
    this.scene.add(blob);
    return { f, root, body, chest, head, hm, arms, legs, faceA, faceB, pos: pos.clone(), yaw: 0, homeYaw: 0, look: 0, lookP: 0,
      talk: 0, wave: 0, hop: 0, t: Math.random() * 10, hailed: false, mats };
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

  // nearest villager the hero can talk to
  near(p) {
    let best = null, bd = 2.1;
    for (const n of this.list) {
      const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
      if (d < bd && Math.abs(n.pos.y - p.y) < 1.2) { bd = d; best = n; }
    }
    return best;
  }

  update(dt, t, player, G, talking, typing) {
    for (const n of this.list) {
      n.t += dt;
      const dx = player.pos.x - n.pos.x, dz = player.pos.z - n.pos.z, d = Math.hypot(dx, dz);
      // turn the whole body toward a hero who walks up (or the one they're talking to)
      const engaged = n === talking || d < 3.2;
      const wantYaw = engaged ? Math.atan2(dx, dz) : n.homeYaw;
      n.yaw += wrap(wantYaw - n.yaw) * (1 - Math.exp(-dt * (engaged ? 5 : 1.2)));
      n.root.rotation.y = n.yaw;
      // head follows the hero a little further out
      const hl = d < 9 ? clamp(wrap(Math.atan2(dx, dz) - n.yaw), -1.1, 1.1) : 0;
      n.look += (hl - n.look) * (1 - Math.exp(-dt * 4));
      const hy = (player.pos.y + 1) - (n.pos.y + n.f.h);
      n.lookP += ((d < 9 ? clamp(-Math.atan2(hy, Math.max(d, 0.5)) * 0.6, -0.4, 0.4) : 0) - n.lookP) * (1 - Math.exp(-dt * 4));
      // the hero is famous now: wave when he comes by
      if (G.swordDrawn && !n.hailed && d < 8) { n.hailed = true; n.wave = 2.2; this.onHail?.(n); }
      n.wave = Math.max(0, n.wave - dt);
      const tk = n === talking && typing ? 1 : 0;
      n.talk += (tk - n.talk) * (1 - Math.exp(-dt * 10));
      this.pose(n, dt);
    }
  }

  pose(n, dt) {
    const t = n.t, br = Math.sin(t * 1.8);
    n.chest.scale.y = 1 + br * 0.015;
    n.chest.rotation.x = 0.03 + n.talk * Math.sin(t * 5) * 0.05;
    n.head.rotation.y = n.look * 0.8;
    n.head.rotation.x = n.lookP + n.talk * Math.sin(t * 9) * 0.09 + (n.f.old ? 0.08 : 0);
    n.head.rotation.z = Math.sin(t * 0.7) * 0.04;
    const mouth = n.talk > 0.3 && Math.sin(t * 22) > 0;
    n.hm.material[4] = mouth ? n.faceB : n.faceA;
    const [L, R] = n.arms;
    // idle arms hang; talking hands gesture; a wave goes over the head
    let lx = Math.sin(t * 1.8) * 0.04, rx = -Math.sin(t * 1.8) * 0.04, lz = 0.08, rz = -0.08;
    if (n.talk > 0.01) {
      const g = n.talk;
      rx += (-0.9 + Math.sin(t * 4.2) * 0.35) * g; rz += (-0.2 + Math.sin(t * 3.1) * 0.15) * g;
      lx += (-0.4 + Math.sin(t * 3.3 + 1) * 0.25) * g; lz += 0.15 * g;
    }
    if (n.wave > 0) {
      const k = Math.min(1, n.wave * 2, (2.2 - n.wave) * 4);
      rx += -2.6 * k; rz += (-0.35 + Math.sin(t * 14) * 0.35) * k;
      if (n.f.kid) n.hop = Math.abs(Math.sin(t * 9)) * 0.18 * k;
    } else n.hop *= Math.exp(-dt * 8);
    if (n.f.staff) { lx = rx * 0.9; lz = -rz; rx = -0.25; rz = -0.12; }   // staff hand stays planted, the free hand talks
    L.rotation.set(lx, 0, lz);
    R.rotation.set(rx, 0, rz);
    n.body.position.y = n.hop;
    n.legs[0].rotation.x = n.hop ? -0.3 : 0;
    n.legs[1].rotation.x = n.hop ? 0.2 : 0;
  }
}
