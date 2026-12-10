// The Beasts' Cradle: the story that ties the expansion's places together (dens.js, roost.js, gales.js, vault.js,
// drift.js). The settlers send you after their beast's tracks; Wren sees where the den fires meet; Tilda knows the
// Windkeepers' rings; Elder Bram knows their vault, and at the end what the nest in the clouds means. Everyone else
// has a word on each thing you find. Scenes: a den, the Roost's stair and the vault's gatehouse rising, the Drift coming
// down, the nest, and Bram's telling. Lines only here; main.js decides who says what when (newsOf, the talk).
import * as THREE from 'three';
import { PIP } from './scenes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the quest givers
// each: what they say the first time (the "!"), and after, while it's still to do
export const GIVE = {
  // the settlers, once their land is free: the beast's tracks don't stop at its shrine
  fern: {
    ask: ['Hero! Since the boar fell, the ground knocks under the forest at night. Knock, knock-knock.',
      'And his hoofprints don\'t end at his shrine. They lead off into the trees. Glowing!',
      'I\'d follow them myself, but I\'m, um, building. Very busy building.'],
    again: ['The glowing hoofprints start at Barkback\'s shrine. Follow them!'],
    thanks: ['The knocking stopped! I slept a whole night through!', 'Here, from the village pot. You earned every gem.'],
  },
  saffron: {
    ask: ['Business is booming, hero. Except the dunes keep sinking. Whole tents, gone!',
      'Dunemaw dragged something off, before you finished him. The furrows start at his shrine.',
      'Find where they go. And if there\'s treasure, I get first look. Joking! Mostly.'],
    again: ['Dunemaw\'s furrows start at his shrine. Follow the sand!'],
    thanks: ['No more sinking tents! Take these, on the house.', 'And don\'t tell Ollo I gave anything away for free.'],
  },
  holly: {
    ask: ['Every night there\'s a stomp up in the snow. Then a ring of ice spikes pops up.',
      'Frosthorn\'s prints lead away from his shrine, still frosty. Like he was walking home.',
      'Home where, though? He was the only one of his kind up here.'],
    again: ['Frosthorn\'s prints start at his shrine, up in the snow.'],
    thanks: ['The stomping\'s stopped. Our chimneys thank you, and so do I.', 'Here. For the fire you\'ve earned.'],
  },
  // Wren, once all three dens are done: the den fires all point to one spot on her map
  wren: {
    ask: ['Hero, look at my map! I drew a line from every den you cleared, the way its fire points.',
      'All three lines cross at ONE spot. Over nothing! Just sky!',
      'There\'s a rock up there. Floating. I am NOT drawing a floating rock. You go and look.'],
    again: ['The den lines cross over the Roost. It\'s on your map!'],
  },
  // Tilda, once the Roost is cleared and the stone rings are on the map: her gran's song
  tilda: {
    ask: ['Stone rings with a peg in the middle? Oh my. My gran used to sing about those.',
      '"Strike the peg and ride the gale, a feather waits where the four winds sail."',
      'The Windkeepers built them. Folk who lived with the wind, long before Gharn. Wrap up, dear!'],
    again: ['Strike the peg and ride the gale... I never did learn the second verse.'],
  },
  // Elder Bram, with the Gale Charm: the Windkeepers and their vault
  bram: {
    ask: ['The Gale Charm. I have not seen one since I was a boy.',
      'The Windkeepers wore them. They kept the winds over the three lands, and a nest above the clouds.',
      'Their vault lies by the Roost. Its gate opens only for one who carries all three winds.',
      'Whatever they guarded up there, child, they locked the way to it in that vault. Go and see.'],
    again: ['The Windkeepers\' vault, by the Roost. All three winds will open it.'],
  },
};
// Pip's word after a giver's, if you're missing what it takes
export const PIP_NEEDS = {
  chain: 'Gold rings, way up there? We\'ll need something that can bite onto them.',
  hammer: 'Those pegs go in deep. We need something heavy to drive them!',
};

// ---------------------------------------------------------------- everyone else: a word on the latest thing you found
// (once each, before their usual lines; the newest find only)
export const CHAT = {
  bram: {
    den: ['Dens? Beasts dig dens at home, child. Not in strange lands.'],
    roost: ['The Roost. My grandfather called it that. I thought it was a story.'],
    feather: ['A Gale Feather. Keep it close. The wind remembers who it carries.'],
    chain: ['The Long Chain, out of the Windkeepers\' vault. Use it well, child.'],
    cradle: ['Let the egg sleep, child. When it wakes, we will be ready.'],
  },
  wren: {
    den: ['A den on my map! A gold mark. Looks lovely there.'],
    feather: ['Stone rings, sky isles... my map\'s getting crowded up top!'],
    charm: ['Your boots hum now! Is that the wind? Can I draw it?'],
    chain: ['A gatehouse by the Roost? I\'ve walked past that spot a hundred times!'],
    eyrie: ['A nest OVER the Roost? I\'m going to need a taller map.'],
    cradle: ['Windkeepers! I\'m putting them in the map\'s corner. In fancy letters.'],
  },
  oska: {
    den: ['Barrows full of beast bones? Bones sell well. Just saying.'],
    roost: ['Floating rocks. Bad for business. Can\'t park a cart on one.'],
    feather: ['A Gale Feather? Ollo would pay plenty. Don\'t sell it to him.'],
    charm: ['Windkeeper gear. My grandad swore they were real. Oi, he was right.'],
    chain: ['That chain\'s real gold. Keep it out of Ollo\'s sight.'],
    eyrie: ['Gharn stole eggs? Figures. Never paid for a horseshoe either.'],
    cradle: ['Windkeepers, nests, eggs. You\'ve had a busy month, hero.'],
  },
  tilda: {
    den: ['The beasts dug themselves homes? Poor things. Even brutes want a warm bed.'],
    roost: ['A roost in the sky! My gran would have loved to see that.'],
    feather: ['A feather off the gale! Tickle my nose with it, dear. Ah... AH-CHOO!'],
    chain: ['A golden chain! Don\'t you go dangling off clouds with it. Oh, you will, won\'t you.'],
    eyrie: ['An egg, warm in a nest in the sky? Oh, that\'s the second verse! I remember now!'],
    cradle: ['"...and one more sleeps till the winds are four." That\'s how it ends. Goodness.'],
  },
  kip: {
    den: ['You went in a BEAST HOUSE?! Was it stinky?'],
    roost: ['A ROCK that FLOATS?! Can I have it?'],
    feather: ['Can I have a feather? Just one! For my hat!'],
    charm: ['Your boots go WHOOSH now! Mine just go squeak.'],
    chain: ['A LONGER chain! Swing me with it! Please please please!'],
    eyrie: ['An EGG?! Is it gonna hatch? Can I keep it? I\'ll feed it!'],
    cradle: ['When it hatches I\'m calling it Kip Junior. Or Stinky. Stinky Junior.'],
  },
};
// the newest thing found, as a CHAT key
export function chatKey(G, x) {
  if (G.cradleDone) return 'cradle';
  if (x.drift === 2) return 'eyrie';
  if (G.longChain) return 'chain';
  if (G.galeCharm) return 'charm';
  if (G.gales.some((s) => s === 2)) return 'feather';
  if (x.roost === 2) return 'roost';
  if (G.dens.some((n) => n === 2)) return 'den';
  return '';
}

// ---------------------------------------------------------------- scenes
// a wide shot on something rising. The camera stands where no hill is in the way (the hero's side first, then round
// it), cuts there on its first frame, then eases in a little. These subjects are big solid things the scene looks at
// from outside, so it uses shotFree (main.js: no pulling in for walls, which a look point inside a mound would trip)
const sightOk = (c, eye, at) => { for (let i = 1; i < 14; i++) { const u = i / 14, x = eye.x + (at.x - eye.x) * u, z = eye.z + (at.z - eye.z) * u; if (c.world.terrain(x, z) + 0.7 > eye.y + (at.y - eye.y) * u) return false; } return true; };
function viewOf(c, at, look, dist, h, from) {
  const a0 = Math.atan2(from.x - at.x, from.z - at.z);
  const spot = (a, k, hh) => { const e = V(at.x + Math.sin(a) * dist * k, 0, at.z + Math.cos(a) * dist * k); e.y = Math.max(c.world.terrain(e.x, e.z) + 2, at.y) + hh; return e; };
  for (const da of [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.3, -2.3, Math.PI]) for (const k of [1, 0.7, 1.35]) { const e = spot(a0 + da, k, h); if (sightOk(c, e, look)) return e; }
  return spot(a0, 0.7, h * 2.2);   // (boxed in by hills: from high up)
}
function wide(c, at, { dist = 18, h = 6, look = 2, k = 2.5, up = null, from = null } = {}) {
  const l0 = at.clone().add(V(0, look, 0));
  const eye = viewOf(c, at, l0, dist, h, from || c.player.pos), d = eye.clone().sub(at).setY(0).normalize();
  let first = true, ot = 0;
  return (dt) => {
    ot += dt;
    const l = up ? l0.clone().lerp(up.to, sm(ot / up.secs)) : l0;
    c.shotFree(eye.clone().addScaledVector(d, -Math.min(ot, 8) * 0.2), l, first ? 1 : dt, first ? 60 : k);
    first = false;
  };
}

// a den rising out of the ground where the beast's tracks end
export function denRiseBeats(c, h, den) {
  const out = V(Math.sin(h.face), 0, Math.cos(h.face)), door = V(h.door.x, c.world.terrain(h.door.x, h.door.z), h.door.z);   // (the door looks back at the shrine)
  const cam = wide(c, door, { dist: 17, h: 4.5, look: 1.2, from: door.clone().addScaledVector(out, 10).add(V(out.z * 6, 0, -out.x * 6)) });
  const near = wide(c, door, { dist: 7.5, h: 1.6, look: 1.3, k: 3, from: door.clone().addScaledVector(out, 10).add(V(-out.z * 3, 0, out.x * 3)) });
  return [
    { enter: () => { c.sfx('quake', { vol: 1 }); c.sfx('slam', { rate: 0.5, vol: 1 }); c.fx.shake = Math.max(c.fx.shake, 0.6); }, until: (t) => t > 3.4, tick: cam },
    { say: 'PIP', text: den.hint, ...PIP, tick: cam },
    { enter: () => c.hud.banner(den.name, ''), until: (t) => t > 1.8, tick: near },
    { say: 'PIP', text: ['A barrow with a door! Barkback\'s den... and the knocking\'s coming from inside.',
      'Dunemaw\'s den. The sand around it is sliding IN. Careful where you step!',
      'Frosthorn\'s den. Even the door has frost on it. Brrr!'][h.den], ...PIP, tick: near },
  ];
}

// the stair rising under the Roost (all three dens cleared)
export function roostRiseBeats(c, roost) {
  // (side on to the stair and the rock it climbs to, far enough out that the rock is never overhead)
  const mid = roost.stair.clone().lerp(roost.c, 0.5).setY(roost.stair.y), P = c.player.pos;
  const ax = V(Math.sin(roost.dir), 0, Math.cos(roost.dir)), side = V(ax.z, 0, -ax.x);
  if (side.dot(V(P.x - mid.x, 0, P.z - mid.z)) < 0) side.negate();
  const cam = wide(c, mid, { dist: 36, h: 4, look: 2, k: 2, from: mid.clone().addScaledVector(side, 10), up: { to: roost.c.clone().add(V(0, 1, 0)), secs: 5 } });
  return [
    { enter: () => { c.sfx('quake', { vol: 1 }); c.fx.shake = Math.max(c.fx.shake, 0.8); c.hud.banner('A STAIR IS RISING', ''); }, until: (t) => t > 5.4, tick: cam },
    { say: 'PIP', text: 'The ground\'s shaking... A stair, rising right up under that floating rock!', ...PIP, tick: cam },
    { say: 'PIP', text: 'Three perches up there, one for each land. That\'s where the den fires were pointing!', ...PIP, tick: cam },
  ];
}

// the Windworn Vault's gatehouse rising (the Gale Charm's three winds meet by the Roost)
export function vaultRiseBeats(c, h) {
  const door = h.door ? V(h.door.x, c.world.terrain(h.door.x, h.door.z), h.door.z) : h.p;
  const cam = wide(c, door, { dist: 20, h: 5, look: 2.5 });
  return [
    { enter: () => { c.sfx('wind', { vol: 0.9 }); c.sfx('gust', { vol: 0.8 }); }, until: (t) => t > 1.2, tick: cam },
    { enter: () => { c.sfx('quake', { vol: 1 }); c.sfx('slam', { rate: 0.45, vol: 1 }); c.fx.shake = Math.max(c.fx.shake, 0.8); c.hud.banner('A GATEHOUSE IS RISING', 'BY THE ROOST'); }, until: (t) => t > 3.6, tick: cam },
    { say: 'PIP', text: 'The three winds are all blowing toward the Roost... and something\'s coming up to meet them!', ...PIP, tick: cam },
    { say: 'PIP', text: 'The Windkeepers\' vault. Elder Bram said it would open for all three winds. That\'s us!', ...PIP, tick: cam },
  ];
}

// the Drift: rocks down out of the clouds over the Roost (just got the Long Chain)
export function driftBeats(c, drift, roost) {
  const top = drift.eyrie.c, mid = drift.rocks[Math.floor(drift.rocks.length / 2)].home;
  const P = () => c.player.pos;
  let eye = null, ot = 0;
  const cam = (dt) => {   // (behind the hero, looking up the rocks as they come down: the middle one, then the top)
    ot += dt;
    if (!eye) { const d = V(P().x - roost.c.x, 0, P().z - roost.c.z); if (d.lengthSq() < 1) d.set(0, 0, 1); d.normalize(); eye = P().clone().addScaledVector(d, 6).add(V(0, 3, 0)); }
    c.shotFree(eye, mid.clone().lerp(top, sm((ot - 3) / 6)), dt, 2);
  };
  return [
    { enter: () => { c.sfx('beam', { rate: 0.5 }); c.sfx('wind', { vol: 0.9 }); c.hud.banner('THE DRIFT', 'ROCKS COME DOWN OVER THE ROOST'); }, until: (t) => t > 4.8, tick: cam },
    { say: 'PIP', text: 'Look up! Rocks, coming down out of the clouds. And gold rings on every one!', ...PIP, tick: cam },
    { say: 'PIP', text: 'They\'re too far apart for the old chain. Good thing ours got longer!', ...PIP, tick: cam },
    { say: 'PIP', text: 'Something\'s at the very top. A nest? Let\'s climb!', ...PIP, tick: cam },
  ];
}

// the nest: three hatched shells (lit for each den cleared), and a fourth that isn't hatched at all
export function eyrieBeats(c, drift, egg, freed) {
  const E = drift.eyrie.c;
  let ot = 0;
  const orbit = (r = 4.4, h = 2.1) => (dt) => { ot += dt; const a = ot * 0.3 + 0.6; c.shotFree(V(E.x + Math.sin(a) * r, E.y + h, E.z + Math.cos(a) * r), E.clone().add(V(0, 0.4, 0)), dt, 3); };
  // (from outside the nest's rim, right behind the egg: nothing between, the hero across the nest beyond it)
  const onEgg = (dt) => { ot += dt; const a = (egg.userData.a ?? 0) + Math.sin(ot * 0.3) * 0.18; c.shotFree(V(E.x + Math.sin(a) * 2.5, E.y + 1.25, E.z + Math.cos(a) * 2.5), egg.position.clone().add(V(0, 0.35, 0)), dt, 3); };
  // the hero steps back to the nest's edge, across from where the fourth egg lies (it's under the heart he just took)
  const back = (egg.userData.a ?? 0) + Math.PI, stand = V(E.x + Math.sin(back) * 1.75, 0, E.z + Math.cos(back) * 1.75);
  return [
    { enter: () => { stand.y = c.world.ground(stand.x, stand.z, E.y + 2); c.player.spawn(stand, back + Math.PI); }, wait: 1.2, tick: orbit() },
    { say: 'PIP', text: 'A nest. A really, REALLY big nest. And three broken shells...', ...PIP, tick: orbit() },
    { say: 'PIP', text: freed === 3 ? 'Green, sand and ice. Barkback, Dunemaw, Frosthorn... they hatched up HERE.'
      : 'Green, sand and ice... the ones that glow are the beasts whose dens you cleared. They hatched up HERE!', ...PIP, tick: orbit() },
    { say: 'PIP', text: 'Then they were never Gharn\'s beasts at all. He STOLE them!', ...PIP, tick: orbit(3.6, 1.6) },
    { enter: () => { egg.visible = true; c.sfx('magic', { rate: 0.7, vol: 0.8 }); c.fx.sparks(egg.position.clone().add(V(0, 0.4, 0)), 0xffd060, 14, 2); }, until: (t) => t > 1.6, tick: onEgg },
    { say: 'PIP', text: 'Wait... hero. There\'s a fourth one. Under the straw.', ...PIP, tick: onEgg },
    { say: 'PIP', text: 'It\'s warm. And it\'s NOT broken.', ...PIP, tick: onEgg },
    { say: 'PIP', text: 'That\'s why she fought us so hard. She\'s still got one left.', ...PIP, tick: onEgg },
    { say: 'PIP', text: 'We have to tell Elder Bram. Like, RIGHT now!', ...PIP, tick: orbit() },
  ];
}

// Bram's telling: the Windkeepers, the nest, Gharn's theft, and the egg
export function bramCradleBeats(c, bram) {
  const B = { say: 'ELDER BRAM', color: bram.f.color, pitch: bram.f.voice };
  const P = () => c.player.pos;
  let ot = 0;
  const two = (dt) => { ot += dt; const m = bram.pos.clone().lerp(P(), 0.5), a = Math.atan2(bram.pos.x - P().x, bram.pos.z - P().z) + 1.4 + Math.sin(ot * 0.1) * 0.1; c.shot(m.clone().add(V(Math.sin(a) * 4.2, 1.6, Math.cos(a) * 4.2)), m.clone().add(V(0, 1.1, 0)), dt, 3); c.player.faceTo(bram.pos.x, bram.pos.z, 8, dt); };
  const close = (dt) => { ot += dt; const d = V(P().x - bram.pos.x, 0, P().z - bram.pos.z).normalize(), s = V(-d.z, 0, d.x); c.shot(bram.pos.clone().addScaledVector(d, 2.4).addScaledVector(s, 0.9).add(V(0, bram.f.h * 0.95, 0)), bram.pos.clone().add(V(0, bram.f.h * 0.85, 0)), dt, 3); };
  const say = (text, tick = two, extra = {}) => ({ ...B, text, tick, ...extra, enter: () => { c.G.talking = bram; extra.enter?.(); } });
  const pip = (text, tick = two) => ({ say: 'PIP', text, ...PIP, tick, enter: () => { c.G.talking = null; } });
  return [
    pip('Elder Bram! The beasts... we found where they came from!'),
    say('A nest above the winds, and three broken shells. So the old songs were true.', close),
    say('When I was a boy, the Windkeepers left the three lands in a single night. Nobody knew why.', close),
    say('Now I know. Gharn\'s goblins climbed the gales and robbed their nest. Three eggs.', two, { enter: () => c.npcs.once(bram, 'Point') }),
    say('He hatched them in his pits and raised them on hate and goblin swill. No wonder they were mean.', close),
    say('The Windkeepers went after them, into the storm. They never came home.', close),
    pip('So the dens... the beasts were trying to get home. All that time.'),
    say('And you walked every step of the way back for them, child.', two),
    pip('There\'s a fourth egg up there, Bram. Warm. Not hatched.'),
    say('Warm, you say?', close, { enter: () => c.npcs.once(bram, 'Surprised') }),
    pip('And their mum came home. She nearly blew us off the sky!'),
    say('The Gale Mother herself? Then that egg has the best guard in the three lands.', close),
    say('Let it sleep. Whatever is in it, the wind will tell us when it is time.', close),
    say('Take this. The Windkeepers left a tithe in my family\'s keeping, sixty years ago.', two, { enter: () => c.npcs.play(bram, 'Raise', 0.2) }),
    say('I always knew whose it was meant to be. It is yours.', two, { enter: () => c.npcs.play(bram, bram.f.idle, 0.4) }),
  ];
}
