// The end of the Beasts' Cradle: Elder Bram's telling (with nestfilm.js's film of the night the nest was robbed), the
// hatching up at the Eyrie, the ride home on the Gale Mother, and the village. Lines and cameras; main.js starts them,
// and puts the game in order after (or if they're skipped): nothing here is the only place something happens.
import * as THREE from 'three';
import { P, S, H, two, face, wide, cutTo, sm, crowded, ease } from './cradle.js';
import { NEST } from './nestfilm.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PIP_C = { color: '#9fd8ff', pitch: 1.35 };
const LIGHT = [0x9cff5a, 0xffb050, 0x8fe0ff, 0xffe080];   // moss, sand, ice, and hers
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// somebody brought beside the talk for a scene (and back home after)
function bring(c, n, p, look) {
  if (!n) return;
  p.y = c.world.ground(p.x, p.z, p.y + 3);
  n.pos.copy(p); n.root.position.copy(p); n.legAt = p.clone(); n.yaw = Math.atan2(look.x - p.x, look.z - p.z); n.faceTo = look.clone(); n.root.visible = true;
  c.tidy(() => { n.faceTo = null; if (n.home) { n.pos.copy(n.home); n.root.position.copy(n.home); n.legAt = n.home.clone(); n.yaw = n.homeYaw ?? n.yaw; } });
}

// ================================================================ Elder Bram's telling
export function tellBeats(c, bram) {
  const b = two(c, bram, { r: 4.2, h: 1.6 }), f = face(c, bram), pl = c.player.pos, film = c.film;
  const dir = V(bram.pos.x - pl.x, 0, bram.pos.z - pl.z).normalize(), side = V(dir.z, 0, -dir.x), near = (s, d) => bram.pos.clone().addScaledVector(side, s).addScaledVector(dir, d);
  const tilda = c.folk('tilda'), kip = c.folk('kip'), ollo = c.folk('ollo');
  const vo = (text, secs, enter) => ({ ...S(c, bram, text, run, enter), auto: secs });
  const gob = (text, secs) => ({ say: 'GOBLIN', text, color: '#b8f060', pitch: 1.5, auto: secs, tick: run });
  let in0 = false;
  const run = (dt) => { if (!film.on) return; film.tick(dt); const [p, l, k] = film.cam(); if (!in0) { in0 = true; cutTo(c, p, l); } else c.shotFree(p, l, dt, k); c.G.eyeAt = film.C; };
  const storm = (v) => { c.G.storm = c.G.stormWant = v; };
  const stormWas = [c.G.storm, c.G.stormWant];
  let cleared = false;
  const back = () => { if (cleared) return; cleared = true; film.teardown(); [c.G.storm, c.G.stormWant] = stormWas; c.hideHero(false); c.G.eyeAt = null; };
  c.tidy(back);
  const group = (dt) => { const m = bram.pos.clone().lerp(pl, 0.5); const l = m.clone().add(V(0, 1.0, 0)).addScaledVector(dir, 0.6), e = [-2.6, 2.6, -1.4, 1.4].map((q) => m.clone().addScaledVector(dir, -3.4).addScaledVector(side, q).add(V(0, 1.9, 0))); ease(c, e.find((q) => !crowded(c, q, l, [bram])) || e[0], l, dt, 4); };
  return [
    P(c, 'Elder Bram! Elder Bram! We found a nest, and three shells, and their MUM, and she\'s ENORMOUS!', b),
    S(c, bram, 'Breathe, little one.', f),
    S(c, bram, 'So it was true. Sit down, child. I know this story. I only never knew how it ended.', f),
    // the night it happened
    { ...vo('The Gale Mother raised her young up there, above all the winds.', 4.4, () => {
        in0 = false; c.hud.flash('flash', 0.6); c.sfx('magic', { rate: 0.6, vol: 0.7 }); c.hideHero(true); storm(0); film.build(); c.audio.music('sky', 1.5); c.G.talking = null;
      }) },
    vo('Three had hatched that spring. Moss, and sand, and ice.', 3.4),
    vo('One night she flew out to find them supper.', 2.8, () => { c.audio.music('storm', 2); storm(0.6); }),
    vo('And somebody had been waiting for that.', 3.0, () => storm(0.8)),
    gob('Get it! Get it! OW! It\'s got TUSKS!', 3.2),
    gob('This one\'s got HORNS!', 2.4),
    { say: 'LORD GHARN', text: 'How many?', color: '#a8ff6a', silent: true, auto: 1.4, tick: run },
    gob('One. Two. Three. That\'s the lot, boss!', 3.2),
    { until: () => !film.on || film.T > NEST.gone + 0.2, tick: run },
    vo('A goblin, child, cannot count past three.', 3.6),
    vo('She came home to three empty shells. She has been looking for them ever since.', 5.2, () => c.audio.music(null, 2)),
    // back in the square
    S(c, bram, 'He raised them in the dark, on goblin swill and shouting. No wonder they grew up mean.', f, () => {
      back(); c.hud.flash('flash', 0.5); c.audio.music('overworld', 2); cutTo(c, bram.pos.clone().addScaledVector(dir, -2.4).addScaledVector(side, 0.9).add(V(0, 1.45, 0)), bram.pos.clone().add(V(0, 1.2, 0)));
      bring(c, tilda, near(1.9, -0.5), pl); bring(c, kip, near(-1.8, -0.9), pl);
    }),
    P(c, 'And then... we came along. And beat them up.', b),
    S(c, bram, 'You let them go. All those tracks, all those dens. Where do you think they were walking to?', f),
    P(c, 'Home.', b),
    S(c, bram, 'The Windkeepers flew into that storm to fetch them back. They never came home either.', f),
    tilda && { ...S(c, tilda, '"Three were taken, cold and poor. And one more sleeps..."', face(c, tilda)), color: '#fff0c8' },
    P(c, 'Tilda?', group),
    tilda && { ...S(c, tilda, '"...till the winds are FOUR!" The second verse! I was only ever pretending to be asleep!', face(c, tilda), () => c.npcs.once(tilda, 'Surprised')), color: '#fff0c8' },
    P(c, 'Four winds! We\'ve got three feathers. And hers makes... FOUR!', group),
    kip && S(c, kip, 'There\'s an EGG? Can I have it? Can I sit on it? I\'m REALLY good at sitting!', face(c, kip, { r: 1.9 }), () => c.npcs.once(kip, 'Cheer')),
    ollo && S(c, ollo, 'Did somebody say egg? I could go to two hundred g-', face(c, ollo), () => { bring(c, ollo, near(3.1, 1.4), pl); }),
    { say: 'EVERYBODY', text: 'NO!', color: '#ffffff', auto: 1.3, tick: group, enter: () => { c.G.talking = null; c.fx.shake = Math.max(c.fx.shake, 0.3); c.sfx('surprise', { rate: 0.8 }); } },
    S(c, bram, 'Take the four feathers up to the nest, hero. Somebody has been waiting a very long time to be born.', f, () => c.npcs.once(bram, 'Point')),
    S(c, bram, 'And take this. The last Windkeeper left it in my cellar. "For whoever comes next," she said.', b, () => c.npcs.play(bram, 'Raise', 0.2)),
  ].filter(Boolean);
}

// ================================================================ the hatching
// o: { light(k) a glow in the world, feather() a model, shrine(k), shells[k] where each lies, fairyAt(p) Pip's place }
export function hatchBeats(c) {
  const D = c.drift, E = D.eyrie.c, F = c.flock, egg = c.egg, M = c.mother, a0 = egg.userData.a ?? 5.64;
  const at = (a, r, y = 0) => V(E.x + Math.sin(a) * r, E.y + y, E.z + Math.cos(a) * r);
  const stand = at(a0 + Math.PI, 1.9), eggAt = egg.position.clone(), top = eggAt.clone().add(V(0, 0.45, 0));
  const ma = D.eyrie.a + 0.4, m0 = at(ma, 5.2), m1 = at(ma, 3.3);
  const lights = LIGHT.map((col) => { const g = c.world.glow(col, 1.5); g.visible = false; c.scene.add(g); return g; });
  const quills = [0, 1, 2, 3].map(() => { const q = c.feather(1.1); q.visible = false; c.scene.add(q); return q; });
  let hat = null;
  c.tidy(() => { for (const x of [...lights, ...quills]) c.scene.remove(x); hat?.removeFromParent(); c.G.fairy = null; c.G.eyeAt = null; c.hideHero(false); c.G.farSee = 0; egg.rotation.set(0, a0, 0); });
  let ot = 0;
  // (the way round an angle, to the nearest side where none of these is stood between the camera and what it's on)
  const open = (a, r, h, l, not, keep = 0.5) => {
    const gap = (q) => { const e = at(q, r, h); let m = 9; for (const o of not) { const dx = l.x - e.x, dz = l.z - e.z, u = Math.max(0, Math.min(0.85, ((o.x - e.x) * dx + (o.z - e.z) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(e.x + dx * u - o.x, e.z + dz * u - o.z)); } return m; };
    let best = a, g = -1;
    for (const d of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.6, -1.6]) { const q = gap(a + d); if (q > keep) return a + d; if (q > g) { g = q; best = a + d; } }
    return best;
  };
  const shellAt = D.eggs.map((q) => q.e.position);
  const orbit = (r, h, look = 0.5, off = 0, sp = 0.25) => (dt) => { ot += dt; const a = ma + off + ot * sp; c.shotFree(at(a, r, h), E.clone().add(V(0, look, 0)), dt, 3); };
  const onEgg = (r = 2.4, h = 1.15) => (dt) => { ot += dt; const a = a0 + Math.sin(ot * 0.3) * 0.2; c.shotFree(at(a, 0.62 + r, h), eggAt.clone().add(V(0, 0.38, 0)), dt, 4); };
  const mum = (st) => { M.state = st; M.A ||= { c: E.clone(), y: E.y, rad: 6 }; };
  const keep = (dt, tick) => { M.show(dt, c.G.time); F.show(dt, c.G.time); tick?.(dt); };
  const K = (tick) => (dt, t) => { tick?.(dt, t); keep(dt); };
  const wideNest = orbit(5.6, 2.6, 0.8, 0.95, 0.1), low = onEgg(), tight = onEgg(1.7, 0.85);
  // the four feathers, up out of the hero's hands and round over the egg
  const spin = (dt, t, u) => quills.forEach((q, k) => {
    const a = k * Math.PI / 2 + t * (1.2 + u * 3), r = 0.35 + u * 0.75, from = c.player.pos.clone().add(V(0, 1.3, 0)), over = top.clone().add(V(Math.cos(a) * r, 0.9 + Math.sin(t * 2 + k) * 0.1, Math.sin(a) * r));
    q.visible = true; q.position.lerpVectors(from, over, sm(u * 1.4 - k * 0.12)); q.rotation.set(0.5, -a, 0.3);
    if (Math.random() < dt * 16) c.fx.sprite(q.position.clone(), LIGHT[k], { v: V(0, -0.4, 0), life: 0.6, size: 0.2 });
  });
  // a land, looking up: its people, and a light off its shrine
  const land = (k, key, pal) => {
    const n = c.folk(key), s = c.world.shrines[k], g = lights[k], p2 = c.folk(pal);
    if (!n) return [];
    let cam = null, eye = null;
    const tick = (dt, t) => {
      const l = V(s.x, s.y + 2.4 + Math.max(0, t - 0.4) ** 2 * 1.5, s.z);
      if (!eye) { const d = V(n.pos.x - s.x, 0, n.pos.z - s.z).normalize(), sd = V(d.z, 0, -d.x); eye = n.pos.clone().addScaledVector(d, 4.6).addScaledVector(sd, 1.6); eye.y = c.world.ground(eye.x, eye.z, n.pos.y + 3) + 1.1; cutTo(c, eye, n.pos.clone().add(V(0, 2.2, 0))); }
      g.visible = true; g.position.copy(l); g.scale.setScalar(2.4 + Math.sin(t * 9) * 0.2);
      for (let i = 0; i < 3; i++) if (Math.random() < dt * 30) c.fx.sprite(n.pos.clone().add(V((Math.random() - 0.5) * 14, Math.random() * 5, (Math.random() - 0.5) * 14)), LIGHT[k], { v: V(3, 2.5 + Math.random() * 2, 1), life: 1.1, size: 0.16 });
      if (Math.random() < dt * 30) c.fx.sprite(l.clone(), LIGHT[k], { v: V(0, -1, 0), life: 0.8, size: 0.6 });
      for (const q of [n, p2]) if (q) { q.yaw += wrap(Math.atan2(s.x - q.pos.x, s.z - q.pos.z) - q.yaw) * Math.min(1, dt * 6); q.faceTo = V(s.x, 0, s.z); }
      c.shotFree(eye.clone().add(V(0, t * 0.1, 0)), n.pos.clone().lerp(l, 0.38).add(V(0, 1.3, 0)), dt, 4);
      c.G.eyeAt = n.pos;
    };
    c.tidy(() => { for (const q of [n, p2]) if (q) q.faceTo = null; });
    const start = { until: (t) => t > 2.5, tick, enter: () => { c.G.talking = null; quills.forEach((q) => { q.visible = false; }); c.sfx('gust', { vol: 0.9, rate: 0.9 }); c.sfx('magic', { rate: 0.8 + k * 0.15, vol: 0.7 }); for (const q of [n, p2]) if (q) c.npcs.once(q, q === n ? 'Surprised' : 'Point'); } };
    if (k !== 1 || !p2) return [start];
    // (and there goes Cobb's hat)
    return [start, { say: p2.f.name, text: 'MY HAT!', color: p2.f.color, pitch: p2.f.voice, auto: 2.0, enter: () => { c.G.talking = p2; hat = c.hat(); hat.position.copy(p2.pos).add(V(0, 1.7, 0)); c.scene.add(hat); c.sfx('whoosh', { rate: 1.2 }); },
      tick: (dt, t) => { hat.position.add(V(dt * 1.2, dt * (2.2 + t * 2), dt * 0.6)); hat.rotation.set(t * 5, t * 7, 0); const d = V(p2.pos.x - s.x, 0, p2.pos.z - s.z).normalize(), e = p2.pos.clone().addScaledVector(d, -3.4).add(V(0, 1.3, 0)); if (t < dt * 1.5) cutTo(c, e, hat.position); else c.shotFree(e, p2.pos.clone().add(V(0, 1.1, 0)).lerp(hat.position, 0.5), dt, 6); } }];
  };
  // the nest again: three lights down into three shells
  const shells = D.eggs.map((q) => q.e.position.clone().add(V(0, 0.45, 0)));
  const down = (dt, t) => {
    for (let k = 0; k < 3; k++) {
      const u = sm((t - k * 0.35) / 2.4), a = k * 2.1 + t * 2.2, r = (1 - u) * 5, p = shells[k].clone().add(V(Math.sin(a) * r, (1 - u) * 11, Math.cos(a) * r));
      lights[k].visible = u < 1; lights[k].position.copy(p); lights[k].scale.setScalar(2.2 - u);
      if (u < 1 && Math.random() < dt * 34) c.fx.sprite(p.clone(), LIGHT[k], { v: V(0, 0.2, 0), life: 0.8, size: 0.4 });
      if (u >= 1 && !down['d' + k]) { down['d' + k] = true; c.sfx('sigil', { rate: 0.8 + k * 0.15, vol: 0.7 }); c.fx.ring(shells[k].clone(), LIGHT[k], 1.8, 0.5); c.fx.sparks(shells[k].clone(), LIGHT[k], 14, 3); }
    }
    spin(dt, t + 6, 1);
    ot += dt; const a = a0 + Math.PI * 0.62 + ot * 0.1; c.shotFree(at(a, 5.4, 2.5), E.clone().add(V(0, 1.0, 0)), dt, 4);
    c.G.eyeAt = null;
  };
  // the egg: wobbling, cracking
  let wob = 0;
  const egged = (cam) => K((dt, t) => { wob = Math.max(0, wob - dt); egg.rotation.set(Math.sin(t * 40) * 0.12 * Math.min(1, wob * 2), a0, Math.cos(t * 34) * 0.14 * Math.min(1, wob * 2)); spin(dt, t + 10, 1); cam(dt); });
  const crack = (n, cam) => H([0.8, 0.8, 1.1, 1.2][n] ?? 1, egged(cam), () => { c.G.talking = null; wob = 0.6 + n * 0.1; c.sfx('rockhit', { rate: 1.5 - n * 0.15, vol: 0.6 + n * 0.15 }); c.sfx('crystal', { rate: 1.3 - n * 0.1, vol: 0.5 }); c.fx.sparks(top.clone(), 0xffd060, 6 + n * 6, 2 + n); c.fx.shake = Math.max(c.fx.shake, 0.15 + n * 0.12); });
  // it all began with a knock: three of them, in the same time. This one's from the inside
  const answer = (cam) => {
    const at = [0.5, 1.15, 1.4], wobble = egged(cam); let n = 0;
    return { enter: () => { c.G.talking = null; n = 0; wob = 0; }, until: (t) => t > 2.4, tick: (dt, t) => {
      while (n < at.length && t > at[n]) { n++; wob = 0.28; c.sfx('pound', { rate: 1.1, vol: 0.9 }); c.sfx('thunk', { rate: 1.0, vol: 0.8 }); c.fx.shake = Math.max(c.fx.shake, 0.22); c.fx.sparks(top.clone(), 0xffd060, 5, 1.6); }
      wobble(dt, t);
    } };
  };
  const G = F.by.gold, three = [F.by.moss, F.by.sand, F.by.ice];
  const nestFloor = (p) => { const y = c.world.ground(p.x, p.z, E.y + 1.2); return V(p.x, Math.abs(y - E.y) < 1 ? y : E.y + 0.15, p.z); };
  const gold0 = nestFloor(at(a0, 0.75)), face0 = a0 + Math.PI;
  let ca = null, ta = null;
  const onChick = (dt) => { ot += dt; ca ??= open(a0 + Math.PI - 0.35, 1.9, 0.9, gold0, shellAt, 0.62); c.shotFree(at(ca + Math.sin(ot * 0.25) * 0.06, 1.9, 0.95), G.pos.clone().add(V(0, 0.5, 0)), dt, ca && onChick.on ? 6 : 60); onChick.on = true; };
  const pipAt = () => { c.G.fairy = gold0.clone().add(V(Math.sin(face0) * 0.95, 1.0 + Math.sin(c.G.time * 2.4) * 0.07, Math.cos(face0) * 0.95)); };
  const twoShot = (dt) => {
    ot += dt;
    const m = gold0.clone().add(V(Math.sin(face0) * 0.4, 0.7, Math.cos(face0) * 0.4)), off = (a) => m.clone().add(V(Math.sin(a) * 2.5, 0.75, Math.cos(a) * 2.5));
    if (ta === null) { const gap = (a) => { const e = off(a); return Math.min(...shellAt.map((o) => { const dx = m.x - e.x, dz = m.z - e.z, u = Math.max(0, Math.min(0.9, ((o.x - e.x) * dx + (o.z - e.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(e.x + dx * u - o.x, e.z + dz * u - o.z); })); }; ta = [0.5, -0.5, 0.35, -0.35, 0.65, -0.65, 0.2, -0.2].map((q) => a0 + Math.PI * q).reduce((b, q) => (gap(b) > 0.75 || gap(b) >= gap(q) ? b : q)); cutTo(c, off(ta), m); }
    c.shotFree(off(ta + Math.sin(ot * 0.2) * 0.05), m, dt, 6);
  };
  const pop = (i) => H(0.85, K((dt, t) => {
    const ch = three[i], s = D.eggs[i].e.position, u = Math.min(1, t / 0.55), to = nestFloor(at([0.4, 2.5, 4.6][i], 0.45));
    ch.at(s.clone().lerp(to, u), Math.atan2(c.player.pos.x - s.x, c.player.pos.z - s.z)); ch.y = Math.sin(u * Math.PI) * 1.1; ch.sc = 0.5 + 0.5 * sm(u);
    if (u >= 1 && !ch.said) { ch.said = true; ch.y = 0; ch.peep(c.sfx); }
    ot += dt; c.shotFree(at(a0 + Math.PI * 0.8, 3.1, 1.6), E.clone().add(V(0, 0.45, 0)), dt, 5);
  }), () => { c.G.talking = null; three[i].said = false; c.sfx('cork', { rate: 0.9 + i * 0.15 }); c.sfx('pop', { rate: 1.5 + i * 0.2 }); c.fx.sparks(shells[i].clone(), LIGHT[i], 16, 4); c.fx.ring(shells[i].clone(), LIGHT[i], 1.4, 0.4); });
  // her, over to them; and them to her
  const gather = (dt, t) => {
    const u = sm(t / 1.8), mh = m0.clone().lerp(m1, u), lead = at(ma, 2.2);
    M.pos.copy(mh); M.yaw = ma + Math.PI;
    [...three, G].forEach((ch, i) => { const sp = nestFloor(lead.clone().add(V(Math.cos(ma) * (i - 1.5) * 0.55, 0, -Math.sin(ma) * (i - 1.5) * 0.55))); if (t > 0.6 + i * 0.15 && ch.to(sp, 3.2, dt)) ch.face(M.pos, dt); if (t > 0.6 && Math.random() < dt * 1.4) ch.peep(c.sfx); });
    M.lift = 0;
    ot += dt; c.shotFree(at(ma + Math.PI - 0.75, 3.6, 1.7), at(ma, 2.3, 1.25), dt, 4);
  };
  const herFace = (dt) => { ot += dt; c.shotFree(at(ma + Math.PI + 0.55, 1.6, 1.1), M.pos.clone().add(V(0, 1.7, 0)), dt, 4); };
  return [
    { enter: () => { ot = 0; stand.y = c.world.ground(stand.x, stand.z, E.y + 2); c.player.spawn(stand, a0); egg.visible = true; mum('calm'); M.pos.copy(m0); M.yaw = ma + Math.PI; M.root.visible = true; M.lift = 0; c.audio.music(null, 2); cutTo(c, at(ma + 0.95, 6.0, 2.8), E.clone().add(V(0, 0.8, 0))); }, until: (t) => t > 1.8, tick: K(wideNest) },
    P(c, 'Four feathers, one egg. So... now what?', K(wideNest)),
    H(3.4, K((dt, t) => { spin(dt, t, Math.min(1, t / 2.6)); wideNest(dt); }), () => { c.sfx('magic', { rate: 0.8 }); c.sfx('gust', { rate: 0.8 }); c.audio.music('sky', 2); }),
    P(c, 'They know what to do. Good. Because I don\'t.', K((dt, t) => { spin(dt, t + 3, 1); low(dt); })),
    ...land(0, 'fern', 'bramble'), ...land(1, 'saffron', 'cobb'), ...land(2, 'holly', 'tor'),
    { until: (t) => t > 3.8, tick: K(down), enter: () => { c.G.talking = null; c.G.eyeAt = null; if (hat) { hat.visible = false; } cutTo(c, at(a0 + Math.PI * 0.62, 5.4, 3.5), E.clone().add(V(0, 2, 0))); c.sfx('wind', { vol: 0.6 }); } },
    P(c, 'Barkback. Dunemaw. Frosthorn.', K((dt, t) => { spin(dt, t + 9, 1); wideNest(dt); })),
    P(c, 'They made it home.', K((dt, t) => { spin(dt, t + 11, 1); wideNest(dt); })),
    crack(0, low), crack(1, low),
    P(c, 'It\'s doing something. Hero, it\'s DOING something!', egged(low)),
    answer(tight),
    P(c, '...Hero. It KNOCKED.', egged(tight)),
    crack(2, tight), crack(3, tight),
    { until: (t) => t > 1.7, enter: () => {
        egg.visible = false; quills.forEach((q) => { q.visible = false; }); c.hud.flash('flash', 0.6); c.sfx('claybreak', { rate: 1.2 }); c.sfx('fanfare', { vol: 0.6 });
        c.fx.shatter(top.clone(), [0xffe060, 0xfff2c0, 0xffc030], 26, 5); c.fx.sparks(top.clone(), 0xffe080, 26, 5); c.fx.ring(top.clone(), 0xffe080, 3.4, 0.6); c.fx.shake = Math.max(c.fx.shake, 0.7);
        G.at(gold0, face0); G.hop = 0; G.sc = 0.2;
      }, tick: K((dt, t) => { const u = Math.min(1, t / 0.45); G.sc = u < 1 ? 0.2 + u * 1.0 : 1 + Math.max(0, 0.2 - (t - 0.45) * 0.8); onChick(dt); }) },
    { until: (t) => t > 1.5, enter: () => G.peep(c.sfx), tick: K((dt, t) => { G.lookX = Math.sin(t * 2) * 0.2; onChick(dt); }) },
    P(c, '...Hello.', K((dt) => { pipAt(); twoShot(dt); })),
    { until: (t) => t > 1.5, enter: () => { c.G.talking = null; G.peep(c.sfx); }, tick: K((dt, t) => { pipAt(); G.hop = t > 0.4 ? 0.9 : 0; if (t > 0.4 && Math.floor(t * 3) !== Math.floor((t - dt) * 3)) G.peep(c.sfx); twoShot(dt); }) },
    P(c, 'No. No no no. I\'m not your mum. HERO! Tell it I\'m not its mum!', K((dt) => { G.hop = 0.5; pipAt(); twoShot(dt); })),
    pop(0), pop(1), pop(2),
    P(c, 'One, two, three... and FOUR!', K((dt) => { c.G.fairy = null; ot += dt; c.shotFree(at(a0 + Math.PI * 0.8, 3.1, 1.6), E.clone().add(V(0, 0.45, 0)), dt, 5); })),
    { until: (t) => t > 3.4, enter: () => { c.sfx('pegasuscall', { rate: 0.8, vol: 0.5 }); }, tick: K(gather) },
    P(c, 'Goblins can\'t count past three.', K(gather2(gather))),
    P(c, 'But mums can.', K(herFace), () => { M.cry = 0.5; }),
    H(1.8, K(herFace), () => { c.sfx('snort', { rate: 0.7, vol: 0.5 }); c.fx.motes?.(M.pos.clone().add(V(0, 2, 0)), () => E.clone().add(V(0, 1, 0)), 10, 0xff9ab0); }),
    P(c, 'I\'m not crying. I\'ve got a feather in my eye.', K((dt) => { const p = c.player.pos, a = c.player.facing - 0.55; c.player.faceTo(M.pos.x, M.pos.z, 4, dt); c.shotFree(V(p.x + Math.sin(a) * 2.5, p.y + 1.5, p.z + Math.cos(a) * 2.5), p.clone().add(V(0, 1.2, 0)), dt, 5); })),
    { until: (t) => t > 2.0, enter: () => { M.yaw = Math.atan2(c.player.pos.x - M.pos.x, c.player.pos.z - M.pos.z); c.sfx('snort', { rate: 0.9, vol: 0.6 }); }, tick: K((dt) => { const p = c.player.pos, d = V(M.pos.x - p.x, 0, M.pos.z - p.z).normalize(); c.player.faceTo(M.pos.x, M.pos.z, 6, dt); c.shotFree(p.clone().addScaledVector(d, -2.6).add(V(d.z * 1.5, 1.9, -d.x * 1.5)), M.pos.clone().add(V(0, 1.4, 0)), dt, 4); }) },
    P(c, 'Is she... asking if we want a LIFT?', K((dt) => { const p = c.player.pos, d = V(M.pos.x - p.x, 0, M.pos.z - p.z).normalize(); c.shotFree(p.clone().addScaledVector(d, -2.6).add(V(d.z * 1.5, 1.9, -d.x * 1.5)), M.pos.clone().add(V(0, 1.4, 0)), dt, 4); })),
    ...rideBeats(c, hat),
  ];
}
const gather2 = (g) => { let t0 = 3.4; return (dt) => { t0 += dt; g(dt, t0); }; };

// home on her back: out over the three lands, and down to Hollowmere
function rideBeats(c) {
  const M = c.mother, F = c.flock, W = c.world, pts = [];
  const E = c.drift.eyrie.c, sh = W.shrines, over = (s, h) => V(s.x, Math.max(s.y, 0) + h, s.z);
  pts.push(E.clone().add(V(0, 4, 0)));
  // (round the lands by their angle from the Eyrie, so she never doubles back)
  const a0 = Math.atan2(E.x, E.z), ord = [...sh].sort((p, q) => ((Math.atan2(p.x, p.z) - a0 + 9.42) % 6.283) - ((Math.atan2(q.x, q.z) - a0 + 9.42) % 6.283));
  for (const s of ord) pts.push(over(s, 34).multiplyScalar(1).setX(s.x * 0.8).setZ(s.z * 0.8));
  pts.push(V(0, 44, 96), V(0, 26, 62), V(0, 20, 44));
  const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), LEN = path.getLength(), SP = LEN / 15;
  let d = 0, seated = false;
  const step = (dt) => {
    d = Math.min(LEN, d + SP * dt);
    const u = d / LEN, p = path.getPointAt(u), q = path.getPointAt(Math.min(1, u + 0.012)), yaw = Math.atan2(q.x - p.x, q.z - p.z);
    p.y += Math.sin(c.G.time * 1.4) * 0.5; p.y = Math.max(p.y, W.terrain(p.x, p.z) + 9);
    const turn = wrap(yaw - M.yaw); M.yaw += turn * Math.min(1, dt * 4);
    M.state = 'circle'; M.lift = 0; M.pos.copy(p); M.root.visible = true; M.show(dt, c.G.time);
    M.body.rotation.z = -Math.max(-0.5, Math.min(0.5, turn * 1.2)); M.body.rotation.x = 0.05;
    const Fw = V(Math.sin(M.yaw), 0, Math.cos(M.yaw)), R = V(Fw.z, 0, -Fw.x);
    if (!seated) { seated = true; c.player.clearLayers(0.01); c.player.layer('Ride', { loop: true, fadeIn: 0.01, keep: true }); }
    c.player.pos.copy(p).addScaledVector(Fw, 0.35).add(V(0, c.rideY ?? 1.75, 0)); c.player.vy = 0; c.player.hv.set(0, 0, 0); c.player.facing = M.yaw; c.player.grounded = true;
    F.list.forEach((ch, i) => { const s = i % 2 ? 1 : -1, o = i > 1 ? 2.2 : 3.4; ch.at(p.clone().addScaledVector(R, s * o).addScaledVector(Fw, -1 - (i > 1 ? 1.4 : 0)).add(V(0, 0.9 + Math.sin(c.G.time * 5 + i) * 0.3, 0)), M.yaw); ch.hop = 0.7; ch.show(dt, c.G.time); if (Math.random() < dt * 0.5) ch.peep(c.sfx, { vol: 0.35 }); });
    if (Math.floor(c.G.time * 1.2) !== Math.floor((c.G.time - dt) * 1.2)) c.sfx('wingbeat', { rate: 0.75, vol: 0.5 });
    c.G.fairy = p.clone().addScaledVector(R, -0.7).add(V(0, 3.1, 0));
    return { p, F: Fw, R };
  };
  let eye = null;
  c.tidy(() => { c.player.clearLayers(0.05); M.lift = 0; });
  const side = (dt) => { const { p, F: f, R } = step(dt); c.shotFree(p.clone().addScaledVector(R, 4.6).addScaledVector(f, 2.6).add(V(0, 2.6, 0)), p.clone().add(V(0, 1.9, 0)).addScaledVector(f, -0.3), dt, 14); };
  const behind = (dt) => { const { p, F: f, R } = step(dt); c.shotFree(p.clone().addScaledVector(f, -8.5).addScaledVector(R, 2).add(V(0, 4.2, 0)), p.clone().addScaledVector(f, 8), dt, 9); };
  const below = (dt, t) => { const { p } = step(dt); if (!eye) { const q = path.getPointAt(Math.min(1, (d + SP * 1.6) / LEN)); eye = V(q.x + 6, 0, q.z + 4); eye.y = Math.max(W.terrain(eye.x, eye.z) + 2, q.y - 9); cutTo(c, eye, p); } c.shotFree(eye, p, dt, 12); };
  const cut = (tick) => (dt, t) => { if (t < dt * 1.5) c.G.camLook = null; tick(dt, t); };
  return [
    { until: (t) => t > 3.6, enter: () => { c.G.talking = null; c.hud.flash('flash', 0.6); c.audio.music('overworld', 1); c.sfx('pegasuscall', { rate: 0.7, vol: 0.8 }); c.G.farSee = 280; d = 0; M.yaw = Math.atan2(pts[1].x - pts[0].x, pts[1].z - pts[0].z); const p = pts[0]; cutTo(c, p.clone().add(V(6, 3, 6)), p); }, tick: side },
    { say: 'PIP', text: 'WHEEEEEEEEE!', ...PIP_C, auto: 2.2, tick: side },
    { until: (t) => t > 3.6, enter: () => { c.G.camLook = null; const { p, F: f } = step(0); cutTo(c, p.clone().addScaledVector(f, -8.5).add(V(0, 4.2, 0)), p.clone().addScaledVector(f, 8)); }, tick: behind },
    { until: (t) => t > 2.6, enter: () => { eye = null; }, tick: below },
    { until: (t) => t > 4.0 || d >= LEN, enter: () => { c.G.camLook = null; const { p, F: f } = step(0); cutTo(c, p.clone().addScaledVector(f, -8.5).add(V(0, 4.2, 0)), p.clone().addScaledVector(f, 8)); }, tick: behind },
  ];
}

// ================================================================ home
const MEET = V(0, 0, 13.5);
// everyone out in the square: the village in an arc, the settlers behind, her behind the hero, the chicks all over
export function homeStage(c) {
  const gy = (x, z) => c.world.ground(x, z, c.hubH + 4), row = (keys, r, step) => keys.map(c.folk).filter(Boolean).map((n, i, all) => {
    const a = (i - (all.length - 1) / 2) * step, p = V(MEET.x + Math.sin(a) * r, 0, MEET.z - Math.cos(a) * r + 2.2); p.y = gy(p.x, p.z);
    n.pos.copy(p); n.root.position.copy(p); n.legAt = p.clone(); n.yaw = n.homeYaw0 = Math.atan2(-p.x, MEET.z + 4.2 - p.z); n.faceTo = V(0, 0, MEET.z + 4.2); n.root.visible = true; return n;
  });
  c.tidy(() => { for (const n of c.npcs.list) n.faceTo = null; });
  MEET.y = gy(0, MEET.z);
  const front = row(['wren', 'oska', 'kip', 'bram', 'tilda', 'ollo'], 4.6, 0.42), rear = row(['fern', 'bramble', 'saffron', 'cobb', 'holly', 'tor'], 7.0, 0.3);
  c.player.spawn(MEET.clone().add(V(0, 0, 4.2)), Math.PI); c.player.setArmed(false); c.player.clearLayers(0.1);
  const M = c.mother; M.A ||= {}; M.state = 'calm'; M.lift = 0; M.pos.set(0.6, gy(0.6, MEET.z + 9), MEET.z + 9); M.yaw = Math.PI; M.root.visible = true;
  const F = c.flock; F.list.forEach((ch, i) => { const x = [-1.7, 1.8, -0.9, 0.9][i], z = MEET.z + [3.2, 3.4, 4.9, 2.2][i]; ch.at(V(x, gy(x, z), z), Math.PI); ch.sc = 1; ch.y = 0; });
  return { front, rear, gy };
}
function homeTick(c, st) {
  const F = c.flock, M = c.mother, T = c.G.time;
  return (dt) => {
    M.show(dt, T);
    F.list.forEach((ch, i) => {   // about their business: a hop this way, a hop that
      ch.wt = (ch.wt ?? Math.random() * 2) - dt;
      if (ch.wt < 0) { ch.wt = 1 + Math.random() * 2; const b = [[-1.7, 3.2], [1.8, 3.4], [-0.9, 4.9], [0.9, 2.2]][i], x = b[0] + (Math.random() - 0.5) * 1.1, z = MEET.z + b[1] + (Math.random() - 0.5) * 0.9; ch.goal = V(x, st().gy(x, z), z); if (Math.random() < 0.5) ch.peep(c.sfx, { vol: 0.3 }); }
      if (ch.goal) ch.to(ch.goal, 1.6, dt);
      ch.show(dt, c.G.time);
    });
  };
}
export function homeBeats(c) {
  let st = null, pan = 0, hat = null;
  const life = homeTick(c, () => st);
  const N = (k) => c.folk(k);
  const who = (n) => {
    let ot = 0, side = 0;
    return (dt) => {
      life(dt); ot += dt;
      const sp = n.pos.clone().add(V(0, (n.f.h || 1.5) * 0.82, 0)), d = V(c.player.pos.x - sp.x, 0, c.player.pos.z - sp.z).normalize(), sd = V(d.z, 0, -d.x);
      const eye = (q) => sp.clone().addScaledVector(d, 2.3).addScaledVector(sd, q).add(V(0, 0.25, 0));
      if (!side) side = [0.9, -0.9, 0.4, -0.4, 1.5, -1.5].find((q) => !crowded(c, eye(q), sp, [n])) || 0.4;
      const e = eye(side + Math.sin(ot * 0.4) * 0.12);
      if (ot <= dt) cutTo(c, e, sp);
      c.shotFree(e, sp, dt, 4);
    };
  };
  const toward = (e, l, dt, k) => ease(c, e, l, dt, k);
  const all = (dt) => { life(dt); pan += dt; toward(MEET.clone().add(V(Math.sin(pan * 0.18) * 7 + 2, 3.2, 12.5)), MEET.clone().add(V(0, 1.2, 1)), dt, 3); };
  const front = (dt) => { life(dt); pan += dt; toward(MEET.clone().add(V(-0.9 + Math.sin(pan * 0.2) * 0.6, 1.7, 0.4)), MEET.clone().add(V(0.3, 1.7, 7)), dt, 3); };
  const say = (k, text, tick, enter) => { const n = N(k); return n ? S(c, n, text, tick || who(n), () => { c.G.fairy = null; enter?.(n); }) : null; };
  const pip = (text, tick = front, enter) => P(c, text, tick, () => { c.G.fairy = c.player.pos.clone().add(V(0.6, 1.6, -0.6)); enter?.(); });
  const kneel = (on) => { c.player.clearLayers(0.15); if (on && c.player.actions.Kneel) c.player.layer('Kneel', { fadeIn: 0.2, keep: true, hold: true }); };
  return [
    { enter: () => { c.fade(1); c.G.eyeAt = null; c.G.farSee = 0; c.G.storm = c.G.stormWant = 0; st = homeStage(c); hat = c.hat(); hat.scale.setScalar(0.85); hat.position.set(0, 0.46, -0.04); hat.rotation.set(-0.1, 0, 0.14); c.mother.head.add(hat); c.motherHat?.(hat);
        c.audio.music('overworld', 2); c.sfx('crowd', { vol: 0.8 }); cutTo(c, MEET.clone().add(V(5, 3.4, 12.5)), MEET.clone().add(V(0, 1.2, 1))); }, until: (t) => t > 4,
      tick: (dt, t) => { c.fade(Math.max(0, 1 - t / 0.8)); all(dt); for (const [i, n] of [...st.front, ...st.rear].entries()) if (Math.floor((t + i * 0.23) / 1.35) !== Math.floor((t + i * 0.23 - dt) / 1.35)) c.npcs.once(n, n.f.kid ? 'Cheer' : i % 3 ? 'Wave' : 'Cheer'); } },
    say('kip', 'IT HATCHED! It hatched it hatched it HATCHED!', null, (n) => c.npcs.once(n, 'Cheer')),
    say('tilda', 'Four of them! Oh, I\'ve been singing it wrong for sixty years.'),
    say('ollo', 'Very handsome. Two hundred for the yellow one. Three for the s-'),
    { until: (t) => t > 1.6, enter: () => { c.G.talking = null; c.mother.cry = 1.5; c.sfx('pegasuscall', { rate: 0.5, vol: 1.2 }); c.fx.shake = Math.max(c.fx.shake, 0.4); const o = N('ollo'); if (o) c.npcs.play(o, 'Cower', 0.1); }, tick: front },
    say('ollo', 'Lovely bird. Not for sale. I quite understand.'),
    say('cobb', 'Has anybody seen my hat?'),
    pip('Cobb. Don\'t look up.', front),
    say('cobb', '...It suits her.'),
    say('bram', 'Sixty years ago, the last Windkeeper walked out of this square and up into the storm. I was Kip\'s size. I waited up all night.'),
    say('bram', 'I think I have been waiting ever since. Kneel, child.', null, () => kneel(true)),
    say('bram', 'And get up again, Windkeeper.', null, (n) => c.npcs.play(n, 'Raise', 0.2)),
    { until: (t) => t > 3.2, enter: () => { c.G.talking = null; kneel(false); c.hud.card('WINDKEEPER', ''); c.sfx('fanfare'); c.sfx('crowd', { vol: 1 }); c.fx.sparks(c.player.pos.clone().add(V(0, 1.4, 0)), 0xbff4ff, 30, 5); c.fx.ring(c.player.pos.clone(), 0xffe080, 4, 0.8); c.player.layer('Cheer', { fadeIn: 0.15, auto: true }); for (const n of [...st.front, ...st.rear]) c.npcs.once(n, 'Cheer'); }, tick: all },
    pip('Windkeeper! So floating\'s free now. No more watching the green bar!', front),
    pip('Old Bluster couldn\'t make it. He sent a note. It says "there\'s a draught".', front),
    say('kip', 'But what\'s its NAME? It\'s got to have a NAME!'),
    pip('You pick, hero. It thinks I\'m its mum. I\'m not thinking straight.', front),
  ].filter(Boolean);
}
export const NAMES = [
  { name: 'STINKY JUNIOR', lines: (pip, kip) => [kip('STINKY JUNIOR! YES! YES!'), pip('It\'s a noble name. For a cheese.')] },
  { name: 'KIP JUNIOR', lines: (pip, kip) => [kip('After ME! It\'s even got my hair!'), pip('It has, actually. That\'s worrying.')] },
  { name: 'GERALD', lines: (pip, kip) => [kip('...Gerald?'), pip('Oh no. Look at it. It LIKES it.')] },
];
// named: one last look at everybody
export function namedBeats(c, name) {
  const gy = (x, z) => c.world.ground(x, z, c.hubH + 4), life = homeTick(c, () => ({ gy })), kipN = c.folk('kip'), G = c.flock.by.gold;
  let pan = 0;
  const at0 = G.pos.clone(), onG = (dt) => { life(dt); G.at(at0, Math.PI); ease(c, at0.clone().add(V(0.9, 0.8, -1.9)), at0.clone().add(V(0, 0.5, 0)), dt, 6); };
  const onKip = (dt) => { life(dt); if (kipN) ease(c, kipN.pos.clone().add(V(0.8, 1.2, 2.2)), kipN.pos.clone().add(V(0, 0.9, 0)), dt, 5); };
  const pip = (t) => P(c, t, onG, () => { c.G.fairy = G.pos.clone().add(V(0.5, 1.0, 0)); }), kip = (t) => (kipN ? S(c, kipN, t, onKip, () => { c.G.fairy = null; c.npcs.once(kipN, 'Cheer'); }) : pip(t));
  const N = NAMES.find((x) => x.name === name) || NAMES[0];
  return [
    { until: (t) => t > 1.6, enter: () => { const p = G.pos; cutTo(c, p.clone().add(V(0.9, 0.8, -1.7)), p.clone().add(V(0, 0.45, 0))); }, tick: (dt, t) => { if (t > 0.7 && t - dt <= 0.7) G.peep(c.sfx); onG(dt); } },
    ...N.lines(pip, kip),
    { until: (t) => t > 3.0, enter: () => { c.G.talking = null; c.G.fairy = null; c.sfx('crowd', { vol: 0.8 }); }, tick: (dt, t) => { life(dt); pan += dt; c.shot(MEET.clone().add(V(Math.sin(pan * 0.3) * 9, 4.2 + t, 13)), MEET.clone().add(V(0, 1.4, 3)), dt, 1.4); } },
  ];
}
