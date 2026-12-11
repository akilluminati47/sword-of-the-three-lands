// The Beasts' Cradle: what happens after THE END. One lap of the lands, a chapter each, then up, then home:
//   THE KNOCK          something's walking away from all three shrines
//   three chapters     (any order) a settler asks; their beast's tracks lead to a den; what moved in is moved out; a
//                      drawing on its wall; the settler's thanks, and a ring of stones that's started to hum: a Gale
//                      Feather, on an isle up the wind
//   THE ROOST          Wren's map: where the three den fires cross
//   THE VAULT          Elder Bram and the Windkeepers; Old Bluster; the Long Chain
//   THE EYRIE          the Drift, the Gale Mother, the nest
//   THE TELLING, THE HATCHING, HOME   (finale.js)
// Everything said and shown is here and in finale.js; main.js decides when (cradleNews, cradleTalk, cradleScene). A
// scene that shows something new is short: what it is, one line (maybe two), and back to playing.
import * as THREE from 'three';
import { PIP } from './scenes.js';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const sm = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the three lands' chapters
export const LANDS = [
  { id: 'moss', title: 'THE KNOCKING WOOD', land: 'MOSSGROVE', giver: 'fern', pal: 'bramble', boss: 'gloop' },
  { id: 'sand', title: 'THE HUNGRY DUNES', land: 'SUNSCAR', giver: 'saffron', pal: 'cobb', boss: 'digsby' },
  { id: 'snow', title: 'THE STOMP IN THE SNOW', land: 'FROSTREACH', giver: 'holly', pal: 'tor', boss: 'chill' },
];

// ---------------------------------------------------------------- what a giver says while their job's still to do
export const AGAIN = {
  fern: ['The prints start at Barkback\'s shrine. I\'ll be right here. Behind something.'],
  saffron: ['Dunemaw\'s furrows start at his shrine. Find my tents!', 'And the hat. Cobb says don\'t forget the hat.'],
  holly: ['The prints start at Frosthorn\'s shrine. Please hurry. We haven\'t slept in a wee-', '-k. Sorry. Habit.'],
  wren: ['The lines cross over the Roost. It\'s on your map. Bring me a sketch!'],
  tilda: ['Strike the peg and ride the gale... The stones are marked on your map, dear.'],
  bram: ['The Windkeepers\' vault, by the old Roost. All three winds will open it.'],
  'bram+': ['Four feathers, child. Take them up to the nest. Somebody has been waiting a very long time to be born.'],
};

// ---------------------------------------------------------------- everyone else: a word on the latest thing you found
// (once each, before their usual lines; the newest find only)
export const CHAT = {
  bram: {
    den: ['Dens? Beasts dig dens at home, child. Not in strange lands.'],
    roost: ['The Roost. My grandfather called it that. I thought it was a story.'],
    feather: ['A Gale Feather. Keep it close. The wind remembers who it carries.'],
    chain: ['The Long Chain, out of the Windkeepers\' vault. Use it well, child.'],
    hatched: ['Four chicks, and not a goblin in sight. I can retire. Again.'],
  },
  wren: {
    den: ['A den on my map! A gold mark. Looks lovely there.'],
    feather: ['Stone rings, sky isles... my map\'s getting crowded up top!'],
    charm: ['Your boots hum now! Is that the wind? Can I draw it?'],
    chain: ['A gatehouse by the Roost? I\'ve walked past that spot a hundred times!'],
    eyrie: ['A nest OVER the Roost? I\'m going to need a taller map.'],
    hatched: ['I drew the floating rock, hero. And the chicks. They would NOT hold still.'],
  },
  oska: {
    den: ['Something in the old dens? Bones sell well. Just saying.'],
    roost: ['Floating rocks. Bad for business. Can\'t park a cart on one.'],
    feather: ['A Gale Feather? Ollo would pay plenty. Don\'t sell it to him.'],
    charm: ['Windkeeper gear. My grandad swore they were real. Oi, he was right.'],
    chain: ['That chain\'s real gold. Keep it out of Ollo\'s sight.'],
    eyrie: ['Gharn stole chicks? Figures. Never paid for a horseshoe either.'],
    hatched: ['That bird sat on my cart. I\'m not moving it. YOU move it.'],
  },
  tilda: {
    den: ['The poor things dug themselves a home? Even brutes want a warm bed.'],
    roost: ['A roost in the sky! My gran would have loved to see that.'],
    feather: ['A feather off the gale! Tickle my nose with it, dear. Ah... AH-CHOO!'],
    chain: ['A golden chain! Don\'t you go dangling off clouds with it. Oh, you will, won\'t you.'],
    hatched: ['"And four flew home on the winds they\'d lost." There. Third verse. It doesn\'t need to rhyme.'],
  },
  kip: {
    den: ['You went in a BEAST HOUSE?! Was it stinky?'],
    roost: ['A ROCK that FLOATS?! Can I have it?'],
    feather: ['Can I have a feather? Just one! For my hat!'],
    charm: ['Your boots go WHOOSH now! Mine just go squeak.'],
    chain: ['A LONGER chain! Swing me with it! Please please please!'],
    eyrie: ['A NEST?! With a REAL mum bird? Did she bite you? Can she bite Ollo?'],
    hatched: ['I\'m the babysitter! She drops it off every morning. I get paid in feathers!'],
  },
  fern: { hatched: ['No knocking. I almost miss it. Almost.'] },
  bramble: { hatched: ['I named mine Barkback Junior. It\'s a rock. But still.'] },
  saffron: { hatched: ['Nothing\'s eaten a tent in days. I might have to start selling them again.'] },
  cobb: { hatched: ['She can keep the hat. ...Does she look after it?'] },
  holly: { hatched: ['We slept right through. All of us. Even Tor\'s snoring slept through.'] },
  tor: { hatched: ['Mm? Oh. Good morning, hero. Good night, hero.'] },
};
// the newest thing found, as a CHAT key
export function chatKey(G, x) {
  if (G.cr?.hatched) return 'hatched';
  if (x.drift === 2) return 'eyrie';
  if (G.longChain) return 'chain';
  if (G.galeCharm) return 'charm';
  if (x.roost === 2) return 'roost';
  if (G.gales.some((s) => s === 2)) return 'feather';
  if (G.dens.some((n) => n === 2)) return 'den';
  return '';
}

// ---------------------------------------------------------------- how a scene is put together
// Pip's line, somebody else's, and a shot held for so long
export const P = (c, text, tick, enter) => ({ say: 'PIP', text, ...PIP, tick, enter: () => { c.G.talking = null; enter?.(); } });
export const S = (c, n, text, tick, enter) => (n ? { say: n.f.name, text, color: n.f.color, pitch: n.f.voice, tick, enter: () => { c.G.talking = n; enter?.(); } } : null);
export const H = (secs, tick, enter) => ({ until: (t) => t > secs, tick, enter });
export const cutTo = (c, p, l) => { c.camera.position.copy(p); c.G.camLook = l.clone(); c.camera.lookAt(l); };
export const tidyUp = (c) => { for (const f of (c.tidying || []).splice(0)) { try { f(); } catch (e) { console.warn('[cradle] tidy', e); } } };

// the hero and somebody, from the side; and that somebody's face
// is a villager's head (or hat) in the way of a shot?
export const crowded = (c, e, l, skip = []) => c.npcs.list.some((n) => {
  if (!n.root.visible || skip.includes(n)) return false;
  const dx = l.x - e.x, dz = l.z - e.z, L2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(0.92, ((n.pos.x - e.x) * dx + (n.pos.z - e.z) * dz) / L2));
  return Math.hypot(e.x + dx * u - n.pos.x, e.z + dz * u - n.pos.z) < 0.42 + 0.25 * u && Math.abs(n.pos.y - l.y) < 4;
});
// a shot that eases there if it's near and turned about the same way, and cuts if it isn't
const look0 = new THREE.Vector3();
export const ease = (c, e, l, dt, k) => {
  c.camera.getWorldDirection(look0);
  const t = l.clone().sub(e).normalize();
  if (c.camera.position.distanceTo(l) > 14 || look0.dot(t) < 0.2) { c.G.eyeAt = null; cutTo(c, e, l); }
  c.shot(e, l, dt, k);
};
export const two = (c, n, { r = 3.6, h = 1.5, k = 4 } = {}) => {
  let ot = 0, at = 0;
  return (dt) => {
    ot += dt;
    const p = c.player.pos, m = n.pos.clone().lerp(p, 0.5), a = Math.atan2(n.pos.x - p.x, n.pos.z - p.z), l = m.clone().add(V(0, 1.05, 0));
    const eye = (o) => m.clone().add(V(Math.sin(a + o) * r, h, Math.cos(a + o) * r));
    const up = V(0, 1, 0), blocked = (o) => { const e = eye(o); return crowded(c, e, l, [n]) || crowded(c, e, p.clone().add(up), [n]) || crowded(c, e, n.pos.clone().add(up), [n]); };
    if (!at || blocked(at)) {   // (the side it's on already, if there's nobody stood in it)
      const sgn = Math.sin(a) * (c.camera.position.z - m.z) - Math.cos(a) * (c.camera.position.x - m.x) < 0 ? 1 : -1;
      at = [1.35, -1.35, 1.0, -1.0, 1.75, -1.75].map((o) => o * sgn).find((o) => !blocked(o)) || at || 1.35 * sgn;
    }
    ease(c, eye(at + Math.sin(ot * 0.3) * 0.06), l, dt, k);
    c.player.faceTo(n.pos.x, n.pos.z, 8, dt);
  };
};
export const face = (c, n, { r = 2.3, off = n.f.key === 'bram' ? -0.72 : 0.62, k = 4 } = {}) => {
  let ot = 0, at = 0;
  return (dt) => {
    ot += dt;
    const h = n.f.h || 1.5, a = Math.atan2(c.player.pos.x - n.pos.x, c.player.pos.z - n.pos.z), l = n.pos.clone().add(V(0, h * 0.8, 0));
    const eye = (o) => n.pos.clone().add(V(Math.sin(a + o) * r, h * 0.92, Math.cos(a + o) * r));
    if (!at || crowded(c, eye(at), l, [n])) at = [off, -off, off * 1.6, -off * 1.6, off * 0.4].find((o) => !crowded(c, eye(o), l, [n])) || at || off;
    ease(c, eye(at + ot * 0.02), l, dt, k);
    c.player.faceTo(n.pos.x, n.pos.z, 8, dt);
  };
};
// the hero's own face, Pip by it
export const onHero = (c, { r = 2.6, h = 1.5, off = 0.5, k = 4 } = {}) => {
  let ot = 0;
  return (dt) => { ot += dt; const p = c.player.pos, a = c.player.facing + off + ot * 0.03; c.shot(V(p.x + Math.sin(a) * r, p.y + h, p.z + Math.cos(a) * r), p.clone().add(V(0, 1.2, 0)), dt, k); };
};
// a wide shot on something. The camera stands where no hill is in the way (the hero's side first, then round it), cuts
// there on its first frame, then eases in a little. These subjects are big solid things the scene looks at from
// outside, so it uses shotFree (main.js: no pulling in for walls, which a look point inside a mound would trip)
const sightOk = (c, eye, at) => { for (let i = 1; i < 14; i++) { const u = i / 14, x = eye.x + (at.x - eye.x) * u, z = eye.z + (at.z - eye.z) * u; if (c.world.terrain(x, z) + 0.7 > eye.y + (at.y - eye.y) * u) return false; } return true; };
export function viewOf(c, at, look, dist, h, from) {
  const a0 = Math.atan2(from.x - at.x, from.z - at.z);
  const spot = (a, k, hh) => { const e = V(at.x + Math.sin(a) * dist * k, 0, at.z + Math.cos(a) * dist * k); e.y = Math.max(c.world.terrain(e.x, e.z) + 2, at.y) + hh; return e; };
  let any = null;
  for (const trees of [true, false]) for (const da of [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.3, -2.3, Math.PI]) for (const k of [1, 0.7, 1.35]) {
    const e = spot(a0 + da, k, h);
    if (!sightOk(c, e, look)) continue;
    any ||= e;
    if (!trees || c.world.rayBlock(look, e, 14) > 0.93) return e;   // (clear of trees and rocks too, if there's anywhere that is)
  }
  return any || spot(a0, 0.7, h * 2.2);   // (boxed in by hills: from high up)
}
export function wide(c, at, { dist = 18, h = 6, look = 2, k = 2.5, up = null, from = null } = {}) {
  const l0 = at.clone().add(V(0, look, 0));
  let eye = null, d = null, first = true, ot = 0;
  return (dt) => {
    if (!eye) { eye = viewOf(c, at, l0, dist, h, from || c.player.pos); d = eye.clone().sub(at).setY(0).normalize(); }
    ot += dt;
    const l = up ? l0.clone().lerp(up.to, sm(ot / up.secs)) : l0;
    c.shotFree(eye.clone().addScaledVector(d, -Math.min(ot, 8) * 0.2), l, first ? 1 : dt, first ? 60 : k);
    c.G.eyeAt = at;   // (the air over there, not over the hero: main.js)
    first = false;
  };
}
const tag = (c, title, sub, tick, secs = 2.4) => H(secs, tick, () => { c.G.talking = null; c.hud.card(title, sub); c.sfx('sigil', { rate: 0.75 }); });
// a knock: knock, knock-knock (under your feet)
const knocks = (c, tick, at = [0.1, 0.75, 1.0]) => {
  let n = 0;
  return { enter: () => { c.G.talking = null; n = 0; }, until: (t) => t > at[at.length - 1] + 0.7, tick: (dt, t) => {
    while (n < at.length && t > at[n]) { n++; c.sfx('pound', { rate: 0.6, vol: 1.1 }); c.sfx('thunk', { rate: 0.5, vol: 0.8 }); c.fx.shake = Math.max(c.fx.shake, 0.4); c.fx.dust(c.player.pos.clone(), 6, 0x8a7a5a); }
    tick?.(dt, t);
  } };
};
// a beast's tracks, lighting up one by one away from its shrine
const INK = [0x9cff5a, 0xffb050, 0x8fe0ff];
// the trees near some spots: is there one's leaves between here and there? (rayBlock only meets the trunks)
function leavesBy(c, pts, R = 20) {
  const W = c.world, trees = [], got = new Set();
  for (const q of pts) for (let gx = Math.floor((q.x - R) / 8); gx <= Math.floor((q.x + R) / 8); gx++) for (let gz = Math.floor((q.z - R) / 8); gz <= Math.floor((q.z + R) / 8); gz++) {
    const key = gx * 4096 + gz;
    if (got.has(key)) continue;
    got.add(key);
    for (const so of W.grid.get(key) || []) if ((so.kind === 'tree' || so.kind === 'pine') && !so.off) trees.push({ x: so.x, z: so.z, y: W.terrain(so.x, so.z) });
  }
  return (e, q) => trees.some((w) => {
    const x = q.x - e.x, z = q.z - e.z, u = ((w.x - e.x) * x + (w.z - e.z) * z) / (x * x + z * z);
    if (u < 0.04 || u > 1) return false;
    const y = e.y + (q.y - e.y) * u - w.y;
    return y > 0.8 && y < 8 && Math.hypot(e.x + x * u - w.x, e.z + z * u - w.z) < 1.7;
  });
}
export function printsView(c, k, { rate = 3.4, max = 9 } = {}) {
  const h = c.den(k), all = h?.prints || [];
  if (all.length < 4) return null;
  const W = c.world, pts = all.map((q) => q.position), leafy = leavesBy(c, pts), see = (e, q) => sightOk(c, e, q) && W.rayBlock(q, e, 10) > 0.9 && !leafy(e, q);
  // (and nothing big right in front of the lens)
  const open = (e, m) => [-0.42, -0.2, 0, 0.2, 0.42].every((q) => { const x = m.x - e.x, z = m.z - e.z; for (const u of [0.3, 0.55]) if (W.terrain(e.x + (x * Math.cos(q) + z * Math.sin(q)) * u, e.z + (z * Math.cos(q) - x * Math.sin(q)) * u) > e.y + (m.y - e.y) * u - 0.3) return false; return true; });
  // the stretch of the trail, and the spot by it, that shows the most of it
  let best = null;
  for (let o = 0; o <= Math.max(0, all.length - max); o += 3) {
    const seg = pts.slice(o, o + max), mid = seg[Math.floor(seg.length / 2)], d = seg[seg.length - 1].clone().sub(seg[0]).setY(0).normalize(), a0 = Math.atan2(-d.x, -d.z), ys = seg.map((q) => q.y), steep = Math.max(0, Math.max(...ys) - Math.min(...ys) - 3) * 0.6;
    for (const da of [0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) for (const [r, hh] of [[13, 3.2], [13, 6], [16, 9]]) {
      const e = V(mid.x + Math.sin(a0 + da) * r, 0, mid.z + Math.cos(a0 + da) * r); e.y = Math.max(W.terrain(e.x, e.z) + 1.6, mid.y + hh);
      const n = seg.filter((q) => see(e, q.clone().add(V(0, 0.4, 0)))).length, sc = n - Math.max(0, e.y - mid.y - 4) * 0.2 - o * 0.05 - (open(e, mid) ? 0 : 4) - steep;
      if (!best || sc > best.sc) best = { sc, e, mid, o };
    }
  }
  const pr = all.slice(best.o, best.o + max), d = best.e.clone().sub(best.mid).normalize(), l = best.mid.clone(), glows = [];
  let n = 0, t = 0, on = false;
  const tick = (dt) => {
    if (!on) { on = true; h.show = 1; all.forEach((q) => { q.visible = false; q.scale.set(2, 4, 2); q.position.y += 0.16; }); }
    t += dt;
    while (n < pr.length && t * rate > n + 0.6) {
      const q = pr[n++]; q.visible = true;
      c.sfx('pound', { rate: 1.1 + (n % 2) * 0.1, vol: 0.5 });
      const g = W.glow(INK[k], 3.0); g.position.copy(q.position).add(V(0, 0.45, 0)); c.scene.add(g); glows.push([g, t]);
      c.fx.sparks(q.position.clone().add(V(0, 0.1, 0)), INK[k], 9, 2.5); c.fx.ring(q.position.clone().add(V(0, 0.1, 0)), INK[k], 2.0, 0.5);
    }
    for (const [g, t0] of glows) g.material.opacity = 0.4 + 0.6 * Math.exp(-(t - t0) * 3) + Math.sin(t * 4 + t0 * 3) * 0.08;
    const e = best.e.clone().addScaledVector(d, -Math.min(t, 4) * 0.5), at = l.clone().lerp(pr[pr.length - 1].position, 0.35 * sm(t / 3)).add(V(0, 0.6, 0));
    if (t < dt * 1.5) cutTo(c, e, at); else c.shotFree(e, at, dt, 4);
    c.G.eyeAt = l;
  };
  c.tidy(() => { h.show = undefined; all.forEach((q) => { q.visible = true; q.scale.setScalar(1); if (on) q.position.y -= 0.16; }); for (const [g] of glows) c.scene.remove(g); });
  return tick;
}
// a land's ring of stones, humming
export function ringView(c, G) {
  const cam = wide(c, G.p, { dist: 10.5, h: 3.2, look: 1.0 });
  let t = 0;
  return (dt) => {
    t += dt;
    if (Math.random() < dt * 34) { const a = Math.random() * 6.28, r = 1.2 + Math.random() * 1.6; c.fx.sprite(G.p.clone().add(V(Math.cos(a) * r, 0.2, Math.sin(a) * r)), INK[G.k], { v: V(-Math.sin(a) * 1.4, 1.6 + Math.random() * 1.6, Math.cos(a) * 1.4), life: 1.1, size: 0.14 }); }
    if (Math.floor(t / 1.5) !== Math.floor((t - dt) / 1.5)) c.fx.ring(G.p.clone().add(V(0, 0.3, 0)), INK[G.k], 3.6, 0.9);
    cam(dt);
  };
}
const hum = (c) => { c.sfx('beam', { rate: 0.55, vol: 0.5 }); c.sfx('gust', { rate: 0.7, vol: 0.6 }); };

// ================================================================ THE KNOCK
export function knockBeats(c) {
  const me = onHero(c, { off: 0.55 }), low = onHero(c, { off: -0.6, r: 2.9, h: 1.2 });
  const cut = [0, 1, 2].map((k) => [k, printsView(c, k)]).filter((x) => x[1]);
  return [
    H(1.2, me, () => { c.player.clearLayers(0.1); }),
    knocks(c, me),
    P(c, '...Hero? Did you knock on something?', me, () => c.player.layer('LookAround', { fadeIn: 0.2, auto: true })),
    knocks(c, low, [0.1, 0.6, 0.85, 1.6]),
    P(c, 'That came from under the GROUND.', low),
    ...cut.flatMap(([k, v], i) => [H(i ? 2.5 : 3.3, v, () => { c.G.fairy = null; c.sfx('whoosh', { rate: 0.7, vol: 0.5 }); })]),
    P(c, 'Hoofprints! Walking away from all three shrines!', me, () => { c.G.eyeAt = null; const p = c.player.pos, a = c.player.facing + 0.55; cutTo(c, V(p.x + Math.sin(a) * 2.6, p.y + 1.5, p.z + Math.cos(a) * 2.6), p.clone().add(V(0, 1.2, 0))); }),
    P(c, 'But those are the beasts\' prints. And we BEAT the beasts. So who\'s doing the walking?', me),
    tag(c, 'THE BEASTS\' CRADLE', '', low, 3.0),
    P(c, 'Fern lives right by one of those shrines. Let\'s go and ask. She\'ll be under her bed.', me),
  ];
}

// ================================================================ the settlers ask
export function askBeats(c, k, n, pal) {
  const b = two(c, n), f = face(c, n), g = pal ? face(c, pal) : b, L = LANDS[k], pv = printsView(c, k);
  const once = (who, clip) => () => c.npcs.once(who, clip);
  const back = () => { c.G.eyeAt = null; const p = c.player.pos, m = n.pos.clone().lerp(p, 0.5); cutTo(c, m.clone().add(V((n.pos.z - p.z) * 1.2, 1.5, (p.x - n.pos.x) * 1.2)), m.add(V(0, 1.05, 0))); };
  const go = tag(c, L.title, L.land, b);
  if (k === 0) return [
    S(c, n, 'Shh! Listen. It\'s about to do it again.', f, once(n, 'Surprised')),
    knocks(c, (dt) => { if (n.cur !== n.acts.Cower) c.npcs.play(n, 'Cower', 0.15); b(dt); }),
    S(c, n, 'THERE! Every night since the boar fell. Knock. Knock-knock!', f),
    P(c, 'You\'re sure it isn\'t Bramble?', b),
    S(c, pal, 'I only knocked ONCE. And I said sorry.', g),
    pv && S(c, n, 'And his hoofprints don\'t stop at the shrine. They walk off into the trees. Glowing!', pv),
    S(c, n, 'I\'d come with you, hero, but I\'m building. Very busy. Terribly busy.', f, back),
    P(c, 'Fern. You haven\'t got a hammer.', b),
    S(c, n, 'TERRIBLY busy.', f, once(n, 'Nod')),
    go,
  ].filter(Boolean);
  if (k === 1) {
    const hole = n.pos.clone().lerp(c.player.pos, 0.5).add(V((n.pos.z - c.player.pos.z) * 1.6, 0, (c.player.pos.x - n.pos.x) * 1.6));
    hole.y = c.world.ground(hole.x, hole.z, n.pos.y + 3);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.5, 4), ps1Mat({ color: 0xc85838 })); tent.position.copy(hole).add(V(0, 0.75, 0)); tent.rotation.y = 0.5;
    c.scene.add(tent); c.tidy(() => c.scene.remove(tent));
    const onTent = wide(c, hole, { dist: 6, h: 1.0, look: 0.7, from: c.player.pos });
    return [
      S(c, n, 'Hero! Don\'t move. Don\'t even BREATHE.', f, once(n, 'Surprised')),
      { until: (t) => t > 2.6, enter: () => { c.sfx('quake', { vol: 0.9 }); c.sfx('scoop', { rate: 0.5 }); c.fx.shake = Math.max(c.fx.shake, 0.5); }, tick: (dt, t) => {
        tent.position.y = hole.y + 0.75 - sm((t - 0.5) / 1.6) * 2.4; tent.rotation.z = Math.sin(t * 22) * 0.07;
        if (Math.random() < dt * 30) c.fx.dust(hole.clone().add(V(Math.random() * 2 - 1, 0.1, Math.random() * 2 - 1)), 2, 0xe0c080);
        onTent(dt);
      } },
      S(c, n, 'And there goes another one. That\'s FOUR tents this week!', f, back),
      S(c, pal, 'It ate my hat.', g),
      S(c, n, 'It ate his hat. He won\'t stop going on about it.', f),
      S(c, pal, 'It was a GOOD hat.', g),
      pv && S(c, n, 'Dunemaw\'s furrows run from his shrine, right off into the dunes. Something\'s down there, using his tunnels!', pv),
      P(c, 'Four tents and one hat. Got it!', b, back),
      go,
    ].filter(Boolean);
  }
  const stomp = (tick, secs = 0.75) => ({ keepBox: true, until: (t) => t > secs, enter: () => { c.sfx('slam', { rate: 0.55, vol: 1.1 }); c.sfx('crystal', { rate: 0.7, vol: 0.5 }); c.fx.shake = Math.max(c.fx.shake, 0.8); c.npcs.play(n, 'Surprised', 0.08); c.fx.dust(c.player.pos.clone().add(V(0, 2.5, 0)), 10, 0xf4fbff); }, tick });
  return [
    S(c, n, 'Every night, hero. Just as we get off to sl-', f),
    stomp(b),
    S(c, n, '-eep. And then a great big ring of ice comes up through the fl-', f),
    stomp(b),
    S(c, pal, '-oor.', g),
    S(c, n, 'Thank you, Tor.', f),
    pv && S(c, n, 'Frosthorn\'s prints go up past his shrine. Still frosty, they are. Like he only just went by.', pv),
    P(c, 'So we find whoever it is. And we ask them to wear slippers.', b, back),
    go,
  ].filter(Boolean);
}

// ================================================================ a den: rising, the first look inside, its drawing
// rising out of the ground where the beast's tracks end
export function denRiseBeats(c, h, den) {
  const out = V(Math.sin(h.face), 0, Math.cos(h.face)), door = V(h.door.x, c.world.terrain(h.door.x, h.door.z), h.door.z);   // (the door looks back at the shrine)
  const cam = wide(c, door, { dist: 17, h: 4.5, look: 1.2, from: door.clone().addScaledVector(out, 10).add(V(out.z * 6, 0, -out.x * 6)) });
  const near = wide(c, door, { dist: 7.5, h: 1.6, look: 1.3, k: 3, from: door.clone().addScaledVector(out, 10).add(V(-out.z * 3, 0, out.x * 3)) });
  return [
    { enter: () => { c.sfx('quake', { vol: 1 }); c.sfx('slam', { rate: 0.5, vol: 1 }); c.fx.shake = Math.max(c.fx.shake, 0.6); }, until: (t) => t > 3.4, tick: cam },
    { enter: () => c.hud.banner(den.name, ''), until: (t) => t > 2.0, tick: near },
    P(c, ['The tracks stop here. And something\'s in there, KNOCKING.',
      'That\'s where the sand\'s all going! It\'s pouring in under the door.',
      'A door with icicles on it. Brrr! And it\'s stomping about in there.'][h.den], near),
  ];
}
// the first time through the door: the room from end to end, and what's the matter with it
export function denLookBeats(c, R) {
  const C = R.C, Y = R.Y, pan = (z0, z1, secs, hh = 3.6) => (dt, t) => { const u = sm(t / secs), z = C.z + z0 + (z1 - z0) * u; const p = V(C.x + 0.8 - u * 1.6, Y + hh, z), l = V(C.x, Y + 1.0, z + 7); if (t < dt * 1.5) cutTo(c, p, l); else c.shotFree(p, l, dt, 14); };
  const L = R.den === 0 ? 11 : R.den === 1 ? 15 : 16;
  const a = pan(-L + 3.4, [-5, 2, 2][R.den], 2.8, [2.8, 3.8, 3.2][R.den]);
  return [
    H(2.9, a, () => c.sfx('wind', { vol: 0.4 })),
    P(c, ['Vines! They\'re wired to that door like a trap.', 'Dark sand sinks. Pale sand sinks... slower. So don\'t stop and chat!', 'Walls of ice, up and down, up and down. Wait for your turn!'][R.den], R.den === 0 ? (dt, t) => { const n = Math.floor((t - 0.2) / 0.5), v = n >= 0 && n < 4 ? R.vines[R.seq[n]] : null; if (v && (t - 0.2) % 0.5 < 0.3) { if (v.lit < 0.5) c.sfx('pluck', { rate: 0.8 + n * 0.18, vol: 0.7 }); v.lit = 1; } a(dt, 9); } : (dt) => a(dt, 9)),
  ];
}
// what the beast left on the wall. n: how many of the three you've found now
const DRAWN = [
  ['Barkback drew this. With his tusk, look.', 'It\'s a nest, up over the clouds. With FOUR eggs in it.'],
  ['Dunemaw scratched something up here.', 'A bird. A really BIG bird. And three little round ones, all smiling.'],
  ['Frosthorn made this with his horn.', 'Goblins, climbing down with sacks. And somebody in a crown, waiting.'],
];
export function muralBeats(c, R, n) {
  const A = R.arena, M = R.mural, zw = A.c.z + A.hz;
  const eye = (z, y, x = 0) => V(A.c.x + x, A.y + y, zw - z);
  const look = M.at.clone().add(V(0, -0.35, 0));
  let ot = 0, first = true;
  const cam = (dt) => { ot += dt; const p = eye(9.2 - Math.min(2.2, ot * 0.3), 2.6 + Math.min(0.5, ot * 0.06), Math.sin(ot * 0.2) * 0.5); if (first) cutTo(c, p, look); else c.shotFree(p, look, dt, 3); first = false; };
  const dust = (dt) => { if (ot < 2.2 && Math.random() < dt * 26) c.fx.dust(M.at.clone().add(V(Math.random() * 9 - 4.5, Math.random() * 4 - 2, -0.3)), 1, 0xa89878); cam(dt); };
  return [
    H(0.9, dust, () => { c.sfx('crumble', { rate: 1.2, vol: 0.6 }); }),
    H(1.9, dust, () => { M.want = 1; c.sfx('sigil', { rate: 0.55, vol: 0.8 }); }),
    P(c, DRAWN[R.den][0], cam),
    P(c, DRAWN[R.den][1], cam),
    ...(n === 1 ? [P(c, 'I bet the other two left one as well.', cam)]
      : n === 3 ? [P(c, 'A nest. A bird. And goblins with sacks.', cam), P(c, 'Hero... I don\'t think I like this story.', cam)] : []),
  ];
}

// ================================================================ the settlers say thank you (and their stones are humming)
// ring: the land's gale site, if its feather's still to win
export function thanksBeats(c, k, n, pal, ring) {
  const b = two(c, n), f = face(c, n), g = pal ? face(c, pal) : b, rv = ring && ringView(c, ring);
  const once = (who, clip) => () => who && c.npcs.once(who, clip);
  const peg = ring ? [rv && P(c, c.G.hasHammer ? ['A ring of stones, and a peg in the middle. I DO like a peg.', 'Another peg! Best day ever.', 'Last peg. Make it a good one.'][Object.keys(c.G.cr.th).length] || 'A peg!' : 'A ring of stones, with a peg in the middle. We\'d need something heavy for that.', rv)] : [];
  const humming = (text) => (ring ? [S(c, n, text, f), H(1.4, rv, () => { c.G.talking = null; hum(c); }), ...peg] : []);
  const last = (text) => S(c, n, text, f, () => { c.G.eyeAt = null; });
  return (k === 0 ? [
    S(c, n, 'It stopped! I slept the whole night. I didn\'t even hide!', f, once(n, 'Cheer')),
    P(c, 'It was a mud king, Fern. He had Barkback\'s tusk on for a hat.', b),
    S(c, pal, 'He had the OTHER one? Mine\'s bigger.', g),
    ...humming('Oh! And the old stones started humming. The very second the knocking stopped!'),
    last('Here, from the village pot. You\'ve earned every gem.'),
  ] : k === 1 ? [
    S(c, n, 'Not one tent since Tuesday! You\'re a marvel, hero.', f, once(n, 'Cheer')),
    P(c, 'And we\'ve got something for you, Cobb.', b),
    S(c, pal, 'MY HAT!', g, once(pal, 'Cheer')),
    S(c, pal, '...It\'s got a lamp on it now.', g),
    P(c, 'It\'s an improvement.', b),
    ...humming('And my old stones out the back have started humming. I\'ve put a sign up. Two gems a listen!'),
    last('This is on the house. Don\'t tell Ollo I gave anything away.'),
  ] : [
    S(c, n, 'Not a single stomp. Listen to that!', f, once(n, 'Cheer')),
    H(1.6, b, () => { c.G.talking = null; }),
    S(c, pal, 'ZZZZZZZZZ.', g),
    S(c, n, 'That\'s Tor. He\'s been asleep since you left.', f),
    ...humming('The old stones are humming, too. It\'s rather nice. Sort of a lullaby.'),
    last('Here. And mind you get some sleep yourself.'),
  ]).filter(Boolean);
}

// ================================================================ Tilda's song
export function songBeats(c, n, isle) {
  const b = two(c, n), f = face(c, n, { r: 2.0 });
  let sky = null;
  const up = (dt) => { sky ||= wide(c, isle.isle, { dist: 24, h: -9, look: 0, k: 1.5, from: isle.p }); sky(dt); };
  const sing = { color: '#fff0c8' };
  return [
    S(c, n, 'Humming stones? With a peg in the middle? Oh, my. Come here, dear.', b, () => c.npcs.once(n, 'Surprised')),
    S(c, n, 'My gran had a song about those. She sang it to me every single night.', f),
    { ...S(c, n, '"Strike the peg and ride the gale..."', f), ...sing },
    isle && { ...S(c, n, '"...a feather waits where the four winds sail."', up, () => c.sfx('wind', { vol: 0.7 })), ...sing },
    P(c, 'That\'s lovely! How does the rest go?', b, () => { c.G.eyeAt = null; const p = c.player.pos, m = n.pos.clone().lerp(p, 0.5); cutTo(c, m.clone().add(V((n.pos.z - p.z) * 1.2, 1.5, (p.x - n.pos.x) * 1.2)), m.add(V(0, 1.05, 0))); }),
    S(c, n, 'I couldn\'t tell you. I was always asleep by then.', f),
    P(c, 'Feathers, islands in the sky, and a peg that wants a whack. Hero, this is the best song I\'ve EVER heard.', b),
  ].filter(Boolean);
}

// ================================================================ the Gale Spires
// the peg's struck: the spire comes up, and the wind with it, all the way to the isle
export function spireBeats(c, Z) {
  const cam = wide(c, Z.p, { dist: 23, h: 3, look: 1.5, k: 2.2, up: { to: Z.isle.clone().add(V(0, -1, 0)), secs: 5.2 } });
  return [
    H(5.4, cam, () => { c.sfx('quake', { vol: 1 }); c.fx.shake = Math.max(c.fx.shake, 1.4); c.hud.banner('A SPIRE IS RISING', ''); }),
    P(c, 'Feel that wind! It blows right up to that island. Step in!', cam),
  ];
}
// up there, the first time: what's in the cage
export function isleBeats(c, Z, text) {
  let ot = 0;
  const cam = (dt) => { ot += dt; const a = Z.dir + Math.PI + 0.7 + ot * 0.16, r = Z.k === 1 ? 10 : 8.5; const p = V(Z.isle.x + Math.sin(a) * r, Z.isle.y + 4.2, Z.isle.z + Math.cos(a) * r), l = Z.altarP.clone().add(V(0, 1.0, 0)); if (ot < dt * 1.5) cutTo(c, p, l); else c.shotFree(p, l, dt, 5); };
  return [H(1.8, cam), P(c, text, cam)];
}

// ================================================================ Wren's map
export function mapBeats(c, n, noChain) {
  const b = two(c, n), f = face(c, n);
  const M = parchment(c);
  c.tidy(() => c.scene.remove(M.m));
  const onMap = (dt) => { M.tick(dt); const u = sm(M.t / 5.5), x = M.X; cutTo(c, M.m.position.clone().add(V(x.x * u * 0.8, x.y * u * 0.8, 8.2 - 4.6 * u)), M.m.position.clone().add(V(x.x * u * 0.8, x.y * u * 0.8, 0))); c.G.eyeAt = null; };
  return [
    S(c, n, 'Hero! Quick! Hold this end.', f, () => c.npcs.once(n, 'Wave')),
    S(c, n, 'Every den you cleared has a fire burning over it. So I drew a line the way each one leans...', onMap, () => { c.scene.add(M.m); c.sfx('leaves', { rate: 1.4, vol: 0.7 }); }),
    { until: () => M.t > 5.2, tick: onMap },
    S(c, n, '...and all three cross at ONE spot!', onMap, () => { c.sfx('sigil', { rate: 1.1, vol: 0.6 }); }),
    S(c, n, 'And do you know what\'s there? NOTHING! Just sky!', f, () => { c.scene.remove(M.m); const p = c.player.pos; cutTo(c, n.pos.clone().lerp(p, 0.8).add(V(0, 1.5, 0)), n.pos.clone().add(V(0, 1.2, 0))); c.npcs.once(n, 'Surprised'); }),
    S(c, n, 'Well. There IS a rock. It\'s floating. I am NOT drawing a floating rock.', f),
    P(c, 'What if it\'s a really good one?', b),
    S(c, n, '...Bring me a sketch.', f),
    noChain && P(c, 'There were gold rings up there. We\'ll need something that can bite onto them.', b),
  ].filter(Boolean);
}
// the map itself, up close: what you've walked, and three gold lines creeping over it to a cross
function parchment(c) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const x = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 10, 4, 4), ps1Mat({ map: t, emissive: true, fog: false, affine: 0 }));
  m.position.set(0, 700, 0);
  const at = (p) => [c.wmap.ix(p.x) * 2, c.wmap.ix(p.z) * 2], end = at(c.roost.c), from = [0, 1, 2].map((k) => at(c.den(k).p));
  const M = { m, t: 0, X: { x: (end[0] / 256 - 0.5) * 10, y: -(end[1] / 256 - 0.5) * 10 }, ticks: 0,
    tick(dt) {
      M.t += dt;
      x.imageSmoothingEnabled = false;
      x.fillStyle = '#c8a878'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#e2c898'; x.fillRect(5, 5, 246, 246);
      x.imageSmoothingEnabled = false; x.globalAlpha = 0.85; x.drawImage(c.wmap.view, 0, 0, 128, 128, 8, 8, 240, 240); x.globalAlpha = 1;
      x.strokeStyle = '#5a3a1c'; x.lineWidth = 3; x.strokeRect(9.5, 9.5, 237, 237);
      from.forEach(([ax, ay], k) => {
        const u = sm((M.t - 0.8 - k * 1.1) / 1.2), col = ['#58d838', '#ff9a28', '#38b8ff'][k];
        x.fillStyle = col; x.beginPath(); x.arc(ax, ay, 6, 0, 7); x.fill(); x.strokeStyle = '#3a2410'; x.lineWidth = 2; x.stroke();
        if (u > 0 && Math.floor(M.t * 12) !== M.ticks && u < 1) { M.ticks = Math.floor(M.t * 12); c.sfx('tick', { rate: 1 + k * 0.2, vol: 0.4 }); }
        x.strokeStyle = col; x.lineWidth = 3; x.setLineDash([7, 4]); x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax + (end[0] - ax) * u, ay + (end[1] - ay) * u); x.stroke(); x.setLineDash([]);
      });
      if (M.t > 4.4) { const s = 8 + Math.max(0, 1 - (M.t - 4.4) * 3) * 14; x.strokeStyle = '#d81828'; x.lineWidth = 5; x.beginPath(); x.moveTo(end[0] - s, end[1] - s); x.lineTo(end[0] + s, end[1] + s); x.moveTo(end[0] + s, end[1] - s); x.lineTo(end[0] - s, end[1] + s); x.stroke(); if (!M.x) { M.x = true; c.sfx('lock', { rate: 0.8 }); } }
      t.needsUpdate = true;
    } };
  return M;
}

// ================================================================ the Roost
// the stair rising under it (all three dens cleared)
export function roostRiseBeats(c, roost) {
  // (from wherever the most of the stair shows, and the rock it climbs to: side on, if the trees allow)
  const S = roost.stair, W = c.world, tops = roost.steps.map((q) => V(q.x, q.top, q.z)), leafy = leavesBy(c, [S], 40), ring = roost.ring.p;
  let best = null;
  for (let n = 0; n < 24; n++) for (const r of [13, 17, 21]) for (const h of [3, 6, 9]) {
    const a = roost.dir + n * Math.PI / 12, e = V(S.x + Math.sin(a) * r, 0, S.z + Math.cos(a) * r);
    e.y = Math.max(W.terrain(e.x, e.z) + 1.6, S.y + h);
    const sc = tops.filter((q) => sightOk(c, e, q) && W.rayBlock(q, e, 12) > 0.9 && !leafy(e, q)).length + (leafy(e, ring) ? 0 : 2) + Math.abs(Math.sin(a - roost.dir)) * 2 - (r - 13) * 0.08 - h * 0.1;
    if (!best || sc > best.sc) best = { sc, e };
  }
  const l0 = S.clone().add(V(0, 2.5, 0)), l1 = tops[tops.length - 1].clone().lerp(ring, 0.4), out = best.e.clone().sub(S).setY(0).normalize();
  let ot = 0;
  const cam = (dt) => { const p = best.e.clone().addScaledVector(out, Math.min(ot, 8) * 0.45).add(V(0, Math.min(ot, 8) * 0.25, 0)), l = l0.clone().lerp(l1, sm((ot - 0.6) / 4.6)); if (!ot) cutTo(c, p, l); else c.shotFree(p, l, dt, 4); ot += dt; c.G.eyeAt = S; };
  return [
    { enter: () => { c.sfx('quake', { vol: 1 }); c.fx.shake = Math.max(c.fx.shake, 0.8); c.hud.banner('A STAIR IS RISING', ''); }, until: (t) => t > 5.4, tick: cam },
    P(c, 'A stair! Right up under that floating rock. Wren\'s going to be FURIOUS.', cam),
  ];
}
// the top, the first time: three perches, and somebody's waiting
export function roostTopBeats(c, roost, lit) {
  const C = roost.c;
  let ot = 0;
  const on = (q) => (dt) => { ot += dt; const d = V(q.x - C.x, 0, q.z - C.z).normalize(); c.shotFree(C.clone().addScaledVector(d, -1.4).add(V(d.z * 1.6, 2.4, -d.x * 1.6)), q.clone().add(V(0, -0.2, 0)), dt, 7); };
  const orb = (dt) => { ot += dt; const a = roost.dir + ot * 0.22; c.shotFree(V(C.x + Math.sin(a) * 9.5, C.y + 4.6, C.z + Math.cos(a) * 9.5), C.clone().add(V(0, 1.0, 0)), dt, 4); };
  if (!lit) return [H(1.6, orb), P(c, 'Three perches, one for each land. All of them cold.', orb)];
  return [
    H(1.8, orb, () => c.hud.card('THE BEASTS\' ROOST', '')),
    ...roost.perches.map((q, k) => H(0.95, on(q.p), () => { c.sfx('lighton', { rate: 0.8 + k * 0.15 }); c.fx.ring(q.p.clone(), q.col, 1.8, 0.5); c.fx.sparks(q.p.clone(), q.col, 12, 3); })),
    P(c, 'Three perches, one for each land. And they\'re lit! So somebody must know we\'re h-', orb),
    H(0.9, orb, () => { c.sfx('roar', { rate: 1.2, vol: 0.9 }); c.fx.shake = Math.max(c.fx.shake, 0.6); }),
    P(c, 'Yep.', orb),
  ];
}
// after: all the lands from up here, and a thought
export function roostViewBeats(c, roost) {
  const C = roost.c;
  let ot = 0;
  const far = (dt) => { ot += dt; const a = roost.dir + 2.2 + ot * 0.28, p = V(C.x + Math.sin(a) * 1.6, C.y + 3.0, C.z + Math.cos(a) * 1.6); c.G.farSee = 260; const l = p.clone().add(V(Math.sin(a) * 30, -6, Math.cos(a) * 30)); if (ot < dt * 1.5) cutTo(c, p, l); else c.shotFree(p, l, dt, 8); };
  const perch = (dt) => { ot += dt; const q = roost.perches[1].p, d = V(q.x - C.x, 0, q.z - C.z).normalize(); c.G.farSee = 0; c.shotFree(q.clone().addScaledVector(d, -2.6).add(V(d.z * 1.2, 0.5, -d.x * 1.2)), q, dt, 6); };
  c.tidy(() => { c.G.farSee = 0; });
  return [
    H(5.2, far),
    P(c, 'You can see ALL of it from up here.', far),
    P(c, 'Funny, though. Barkback could never have sat on one of these. They\'re tiny.', perch),
    P(c, 'You\'d have to be a baby.', perch),
  ];
}

// ================================================================ Elder Bram on the hum, and the Windworn Vault
export function humBeats(c, n) {
  const b = two(c, n), f = face(c, n);
  return [
    S(c, n, 'That hum. I know that hum.', f, () => c.npcs.once(n, 'Surprised')),
    S(c, n, 'The Windkeepers\' boots made it, when I was no bigger than Kip. They kept the winds over the three lands.', f),
    P(c, 'What happened to them?', b),
    S(c, n, 'One night, all at once, they went up into a storm after something. In a terrible hurry.', f),
    S(c, n, 'They locked the way behind them in their vault, so nobody would follow. And they never came home.', b),
    S(c, n, 'It stands by the old Roost, and it opens for all three winds. That would be you, child.', f, () => c.npcs.once(n, 'Point')),
    P(c, 'What\'s in it?', b),
    S(c, n, 'After sixty years? Dust. And somebody who is very, very bored.', f),
  ];
}
// the gatehouse rising (the Gale Charm's three winds meet by the Roost)
export function vaultRiseBeats(c, h) {
  const door = h.door ? V(h.door.x, c.world.terrain(h.door.x, h.door.z), h.door.z) : h.p;
  const cam = wide(c, door, { dist: 20, h: 5, look: 2.5 });
  return [
    { enter: () => { c.sfx('wind', { vol: 0.9 }); c.sfx('gust', { vol: 0.8 }); }, until: (t) => t > 1.2, tick: cam },
    { enter: () => { c.sfx('quake', { vol: 1 }); c.sfx('slam', { rate: 0.45, vol: 1 }); c.fx.shake = Math.max(c.fx.shake, 0.8); c.hud.banner('THE WINDWORN VAULT', ''); }, until: (t) => t > 3.6, tick: cam },
    P(c, 'It heard your boots! Three winds, one door. That\'s us!', cam),
  ];
}

// ================================================================ the Drift, and the Eyrie
// rocks down out of the clouds over the Roost (just got the Long Chain)
export function driftBeats(c, drift, roost) {
  const top = drift.eyrie.c, mid = drift.rocks[Math.floor(drift.rocks.length / 2)].home;
  const p = () => c.player.pos;
  let eye = null, ot = 0;
  const cam = (dt) => {   // (behind the hero, looking up the rocks as they come down: the middle one, then the top)
    ot += dt;
    if (!eye) { const d = V(p().x - roost.c.x, 0, p().z - roost.c.z); if (d.lengthSq() < 1) d.set(0, 0, 1); d.normalize(); eye = p().clone().addScaledVector(d, 6).add(V(0, 3, 0)); }
    c.shotFree(eye, mid.clone().lerp(top, sm((ot - 3) / 6)), dt, 2);
  };
  return [
    { enter: () => { c.sfx('beam', { rate: 0.5 }); c.sfx('wind', { vol: 0.9 }); c.hud.banner('THE DRIFT', ''); }, until: (t) => t > 4.8, tick: cam },
    P(c, 'Rocks, coming down out of the clouds! And gold rings, MILES apart.', cam),
    P(c, 'So that\'s what a long chain\'s for.', cam),
  ];
}
// the top of it, the first time
export function eyrieTopBeats(c, drift) {
  const E = drift.eyrie.c;
  let ot = 0;
  const orb = (dt) => { ot += dt; const a = drift.eyrie.a + 3.7 + ot * 0.2, r = 10.5 - Math.min(4, ot); const q = V(E.x + Math.sin(a) * r, E.y + 4.4 - Math.min(1.6, ot * 0.4), E.z + Math.cos(a) * r), l = E.clone().add(V(0, 0.6, 0)); if (ot < dt * 1.5) cutTo(c, q, l); else c.shotFree(q, l, dt, 5); };
  return [
    H(3.4, orb, () => { c.hud.card('THE EYRIE', ''); c.sfx('wind', { vol: 0.8 }); }),
    P(c, 'It\'s a nest. A really, REALLY big nest.', orb),
    P(c, 'So whose is it?', orb),
  ];
}
// the nest: three hatched shells, and a fourth that isn't hatched at all
export function eyrieBeats(c, drift, egg) {
  const E = drift.eyrie.c;
  let ot = 0;
  const orbit = (r = 4.4, h = 2.1) => (dt) => { ot += dt; const a = drift.eyrie.a + 0.4 + 1.15 + ot * 0.1; c.shotFree(V(E.x + Math.sin(a) * r, E.y + h, E.z + Math.cos(a) * r), E.clone().add(V(0, 0.4, 0)), dt, 3); };
  // (from outside the nest's rim, right behind the egg: nothing between, the hero across the nest beyond it)
  const onEgg = (dt) => { ot += dt; const a = (egg.userData.a ?? 0) + Math.sin(ot * 0.3) * 0.18; c.shotFree(V(E.x + Math.sin(a) * 2.5, E.y + 1.25, E.z + Math.cos(a) * 2.5), egg.position.clone().add(V(0, 0.35, 0)), dt, 3); };
  // the hero steps back to the nest's edge, across from where the fourth egg lies (it's under the heart he just took)
  const back = (egg.userData.a ?? 0) + Math.PI, stand = V(E.x + Math.sin(back) * 1.75, 0, E.z + Math.cos(back) * 1.75);
  const o1 = orbit(), o2 = orbit(3.6, 1.6);
  return [
    { enter: () => { stand.y = c.world.ground(stand.x, stand.z, E.y + 2); c.player.spawn(stand, back + Math.PI); }, wait: 1.2, tick: o1 },
    P(c, 'Three empty shells. Green, sand and ice.', o1),
    P(c, 'Barkback. Dunemaw. Frosthorn. They hatched right HERE.', o1),
    P(c, 'Goblins with sacks, and somebody in a crown. Gharn STOLE them, hero. They were only babies.', o2),
    { enter: () => { egg.visible = true; c.sfx('magic', { rate: 0.7, vol: 0.8 }); c.fx.sparks(egg.position.clone().add(V(0, 0.4, 0)), 0xffd060, 14, 2); }, until: (t) => t > 1.6, tick: onEgg },
    P(c, 'Wait. There, under the straw.', onEgg),
    P(c, 'There\'s a fourth one. It\'s warm. And it\'s NOT broken.', onEgg),
    P(c, 'Elder Bram has to hear this. Right now. Come ON!', o1),
  ];
}
