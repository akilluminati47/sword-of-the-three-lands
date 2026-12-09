// Storyboards. Each returns beats for Story (story.js); a ctx carries the game objects.
// Cameras are framed per beat; text boxes hold the scene until the player reads on.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
export const PIP = { color: '#9fd8ff', pitch: 1.35 };

// ---------------------------------------------------------------- intro: wake up in the treehouse
export function introBeats(c) {
  const { world, player, fx, sfx, G } = c;
  const th = world.treehouse, H = th.top;
  const L = (lx, y, lz) => { const [x, z] = th.W(lx, lz); return V(x, H + y, z); };
  const head = L(-0.95, 0.42, -1.3);
  const hover = L(-0.55, 0.95, -1.05), far = L(0.2, 1.5, 2.6);
  const camBed = L(0.75, 1.25, 0.55), lookBed = L(-0.95, 0.3, -0.9);
  const camWide = L(1.0, 1.7, 3.1), floor = L(-0.05, 0, -0.55);
  const fairy = (p) => { G.fairy = p.clone(); };
  const hoverAt = (t) => hover.clone().add(V(Math.sin(t * 2.2) * 0.12, Math.sin(t * 3.7) * 0.08, Math.cos(t * 1.8) * 0.1));
  const say = (text, tick) => ({ say: 'PIP', text, ...PIP, tick: tick || ((dt, t) => { fairy(hoverAt(t)); c.shot(camBed, lookBed, dt, 3); }) });
  const bonk = (power) => {
    let hit = false;
    const from = power > 1.5 ? far : hover;
    return {
      until: (t) => t > (power > 1.5 ? 0.9 : 0.6),
      tick: (dt, t) => {
        const tIn = power > 1.5 ? 0.38 : 0.13;
        if (t < tIn) fairy(from.clone().lerp(head, sm(t / tIn) ** 2));
        else {
          if (!hit) {
            hit = true;
            sfx('bonk', { rate: power > 1.5 ? 0.8 : 1.1 - power * 0.1, vol: 0.6 + power * 0.3 });
            fx.sparks(head.clone(), 0xfff2b0, Math.round(5 * power), 2.5 + power);
            fx.shake = Math.max(fx.shake, 0.12 * power);
            if (power <= 1.5) player.layer('Bonk', { mask: player.UPPER, fadeIn: 0.03, auto: true, keep: true });
          }
          fairy(head.clone().lerp(hover, sm((t - tIn) / 0.35)).add(V(0, Math.sin(t * 20) * 0.04, 0)));
        }
        c.shot(camBed, lookBed, dt, 3);
      },
    };
  };
  return [
    {
      enter: () => {
        player.setArmed(false);
        player.clearLayers(0.01);
        player.spawn(th.bed.clone(), th.yaw);
        player.layer('Sleep', { loop: true, fadeIn: 0.01 });
        c.camera.position.copy(camBed);
        G.camLook = lookBed.clone();
        fairy(far);
      },
      wait: 2.2,
      tick: (dt, t) => { fairy(far.clone().lerp(hover, sm((t - 0.6) / 1.4))); c.shot(camBed, lookBed, dt, 1.5); },
    },
    say('Hey...'),
    bonk(1),
    say('HEY! Wake up, sleepyhead!'),
    bonk(1.3),
    say('The whole village is buzzing and you\'re snoring!'),
    say('Fine. You asked for this.', (dt, t) => { fairy(hover.clone().lerp(far, sm(t / 1.2))); c.shot(camBed, lookBed, dt, 3); }),
    bonk(2),
    {
      enter: () => {
        player.clearLayers(0.08);
        player.layer('WakeUp', { fadeIn: 0.06 });
        sfx('surprise');
        fx.shake = 0.5;
      },
      until: (t) => t > 2.9,
      tick: (dt, t) => {
        // gets up off the mattress onto the floor as he rises
        const k = sm((t - 0.85) / 0.6);
        const p = th.bed.clone().lerp(floor, k);
        player.pos.set(p.x, Math.max(p.y, floor.y), p.z);
        player.vy = 0;
        fairy(hover.clone().lerp(L(0.4, 1.35, 0.6), sm(t / 1.5)).add(V(0, Math.sin(t * 3) * 0.08, 0)));
        const cp = camBed.clone().lerp(camWide, sm((t - 0.6) / 1.8));
        c.shot(cp, player.pos.clone().add(V(0, 0.8 - (1 - k) * 0.5, 0)), dt, 3);
      },
    },
    ...[
      'Finally! Morning, hero. Well... almost-hero.',
      'Bugs are swarming all three lands. Elder Bram says only the old sword can stop them.',
      'But it\'s sealed. Three sigils hold it shut, one in each land.',
      'I\'m Pip, your guide. Grab a pad, or keys and mouse. Anything works!',
      'Stuck? Press T / \u25B6 and I\'ll help. Lock on to a foe first for its weak spot.',
      'Talk to the villagers, then let\'s go get those sigils!',
    ].map((text, i, a) => ({
      say: 'PIP', text, ...PIP,
      enter: () => {
        if (i === 2) player.layer('Surprised', { fadeIn: 0.12, auto: true, keep: true });
        if (i === a.length - 1) player.layer('Resolve', { fadeIn: 0.12, auto: true, keep: true });
      },
      tick: (dt, t) => {
        fairy(player.pos.clone().addScaledVector(th.front, 0.75).add(V(0.45, 1.3 + Math.sin(t * 3) * 0.08, 0)));
        c.shot(camWide, player.pos.clone().add(V(0, 0.85, 0)), dt, 3);
      },
    })),
  ];
}

// ---------------------------------------------------------------- talking to a villager
export function talkBeats(c, npc, lines) {
  const { player, G } = c;
  const mid = () => player.pos.clone().lerp(npc.pos, 0.5);
  const side = () => { const d = npc.pos.clone().sub(player.pos).setY(0).normalize(); return V(-d.z, 0, d.x); };
  const s = side();
  // keep the camera on the side it already is
  if (c.camera.position.clone().sub(mid()).dot(s) < 0) s.multiplyScalar(-1);
  const cam = () => mid().addScaledVector(s, 3.0).add(V(0, 1.35, 0)).addScaledVector(player.pos.clone().sub(npc.pos).setY(0).normalize(), 0.8);
  return lines.map((text, i) => ({
    say: npc.f.name, text, color: npc.f.color, pitch: npc.f.voice,
    enter: () => {
      G.talking = npc;
      if (i === lines.length - 1) player.layer('Nod', { mask: player.UPPER, fadeIn: 0.1, auto: true, keep: true });
    },
    tick: (dt) => {
      player.faceTo(npc.pos.x, npc.pos.z, 8, dt);
      c.shot(cam(), mid().add(V(0, npc.f.h * 0.75, 0)), dt, 4);
    },
  }));
}

// ---------------------------------------------------------------- the thief takes the shield
export function stealBeats(c, at) {
  const { player, boss, fx, sfx, audio, hud } = c;
  const P = () => player.pos, B = () => boss.e.pos;
  let toB = V(0, 0, 1), side = V(1, 0, 0);
  const frame = () => { toB = B().clone().sub(P()).setY(0).normalize(); side = V(-toB.z, 0, toB.x); };
  const wide = (dt) => { frame(); const mid = P().clone().lerp(B(), 0.5); c.shot(mid.clone().addScaledVector(side, 6.5).add(V(0, 1.6, 0)), mid.add(V(0, 1, 0)), dt, 5); };
  const onBoss = (dt) => { frame(); c.shot(B().clone().addScaledVector(side, 5).add(V(0, 0.9, 0)), B().clone().add(V(0, 2, 0)), dt, 6); };
  const behind = (dt) => { frame(); c.shot(P().clone().addScaledVector(toB, -4.5).add(V(0, 2.2, 0)), B().clone().add(V(0, 1.5, 0)), dt, 4); };
  return [
    {
      enter: () => {
        if (player.hasShield) player.attach('Shield', 'shieldBack');
        player.setArmed(true);
        boss.emerge(V(at.x, 0, at.z), P());
        player.facing = Math.atan2(at.x - P().x, at.z - P().z);
        sfx('quake');
        audio.music(null, 1);
      },
      until: (t) => t > 1.5,
      tick: (dt) => { frame(); fx.shake = Math.max(fx.shake, 0.5); c.shot(P().clone().addScaledVector(toB, -4).add(V(0, 2.3, 0)), B().clone().add(V(0, 1.4, 0)), dt); },
    },
    { enter: () => { boss.state = 'cine'; sfx('roar'); fx.shake = 1; player.layer('Surprised', { fadeIn: 0.1, auto: true, keep: true }); }, until: (t) => t > 1.1, tick: onBoss },
    { say: 'PIP', text: 'Whoa! Something HUGE came out of the ground!', ...PIP, tick: onBoss },
    { enter: () => { frame(); boss.leapTo(P().clone().addScaledVector(toB, 2.9), 0.6); sfx('whoosh', { rate: 0.6 }); }, until: (t) => t > 0.8, tick: wide },
    { enter: () => { sfx('steal'); player.layer('Hurt', { ts: 1.2, fadeIn: 0.05, auto: true }); c.stealShield(); }, until: (t) => t > 1.3, tick: wide },
    { say: 'PIP', text: 'Hey! It took your shield!', ...PIP, tick: onBoss },
    { enter: () => { sfx('roar', { rate: 0.9 }); hud.card('CARAPACE THIEF', ''); audio.music('thief'); }, until: (t) => t > 1.8, tick: behind },
    { say: 'PIP', text: 'Your own shield blocks your sword! Hit it from behind, or hold attack and smash its guard with a charged attack!', ...PIP, tick: behind },
    { say: 'PIP', text: 'Pause and SAVE first. It\'s your quick resume, so use it wisely!', ...PIP, tick: behind },
  ];
}

// ---------------------------------------------------------------- shield back, storm, the keep rises
export function victoryBeats(c) {
  const { player, fx, sfx, audio, hud, castle, world, enemies, G } = c;
  const P = () => player.pos;
  let ot = 0, ct = 0;
  const orbit = (dt) => { ot += dt; const a = ot * 0.4; c.shot(P().clone().add(V(Math.sin(a) * 4, 1.8, Math.cos(a) * 4)), P().clone().add(V(0, 1, 0)), dt, 4); };
  const keep = (dt) => {
    ct += dt;
    const cc = castle.c.clone(), dir = cc.clone().setY(0).normalize();
    const eye = dir.clone().multiplyScalar(cc.length() - 70 - Math.min(ct, 10) * 1.5).add(V(0, world.terrain(0, 0) + 9, 0));
    c.shot(eye, V(cc.x, castle.base + 12 + Math.min(ct, 10) * 1.2, cc.z), dt, 2.5);
    if (Math.random() < dt * 14) {
      const live = enemies.list.filter((e) => !e.dead && !e.isBoss);
      const e = live[Math.floor(Math.random() * live.length)];
      if (e) fx.motes(e.center, () => castle.top, 2, 0x9a40ff);
    }
    if (ct > 2 && ct < 10 && Math.random() < dt * 0.6) sfx('quake', { vol: 0.6 });
  };
  return [
    { enter: () => c.returnShield(), until: (t) => t > 1.5, tick: orbit },
    { say: 'PIP', text: 'Your shield! Good as new.', ...PIP, tick: orbit },
    { enter: () => { G.stormWant = 1; G.lightT = 0.3; audio.music('storm', 4); }, until: (t) => t > 2.2, tick: orbit },
    { say: 'PIP', text: 'Wait... the sky... do you feel that?', ...PIP, tick: orbit },
    { enter: () => { castle.start(); sfx('castle'); sfx('quake'); }, until: (t) => t > 7.5, tick: keep },
    { say: 'PIP', text: 'A castle... tearing up out of the ground!', ...PIP, tick: keep },
    { say: 'PIP', text: 'The bugs are all flying into it. Something in there is calling them.', ...PIP, tick: keep },
    { enter: () => hud.card('THE HIVE KEEP', ''), until: (t) => t > 2.6, tick: keep },
    { say: 'PIP', text: 'The seal on the sword is gone. Grab it, quick!', ...PIP, tick: keep },
  ];
}

// ---------------------------------------------------------------- drawing the sword: the keep's gate grinds open
export function swordBeats(c, gate = true) {
  const { player, fx, sfx, castle } = c;
  const P = () => player.pos;
  let a0 = 0, ot = 0;
  const orbit = (dt, r = 3.4, h = 1.25) => { ot += dt; const a = a0 + ot * 0.4, p = P(); c.shot(V(p.x + Math.sin(a) * r, p.y + h + Math.min(ot, 4) * 0.2, p.z + Math.cos(a) * r), p.clone().add(V(0, 1.0, 0)), dt, 3); };
  // over the hero's shoulder, out toward the keep
  const toKeep = (dt) => { const p = P(), d = castle.c.clone().sub(p).setY(0).normalize(); c.shot(p.clone().addScaledVector(d, -6).add(V(0, 4, 0)), castle.c.clone().setY(castle.base + 12), dt, 1.5); };
  return [
    { enter: () => { c.drawSword(); a0 = Math.atan2(c.camera.position.x - P().x, c.camera.position.z - P().z); }, until: (t) => t > 3.4, tick: (dt) => orbit(dt) },
    { say: 'PIP', text: 'It came free! The sword chose YOU!', ...PIP, tick: (dt) => orbit(dt) },
    ...(c.giveBeats?.('sword') || []),   // (co-op: every other hero's, one by one)
    ...(gate ? [] : [
      { say: 'PIP', text: 'Feel that glow? The light went INTO the blade!', ...PIP, tick: (dt) => orbit(dt) },
      { say: 'PIP', text: 'Now Gharn\'s beasts. One in each land, and only this blade can cut them.', ...PIP, tick: (dt) => orbit(dt) },
    ]),
  ].concat(gate ? [
    { enter: () => { sfx('quake'); sfx('gate', { rate: 0.7 }); fx.shake = 1.2; }, until: (t) => t > 2.6, tick: (dt) => { toKeep(dt); fx.shake = Math.max(fx.shake, 0.3); } },
    { say: 'PIP', text: 'Listen... the keep\'s gate is grinding open!', ...PIP, tick: toKeep },
    { say: 'PIP', text: 'Something is riding out. Hurry!', ...PIP, tick: toKeep },
  ] : []);
}

// ---------------------------------------------------------------- the three beasts wake (after the keep rises): dread
export function beastDreadBeats(c, beasts) {
  const { sfx, fx, hud } = c;
  const shotOn = (b, push) => (dt, t) => {
    const e = b.e.pos, h = b.D.h || 2;
    const away = V(e.x, 0, e.z).normalize(), side = V(-away.z, 0, away.x);
    const d = 13 - Math.min(t, 3) * push;
    c.shot(e.clone().addScaledVector(away, -d).addScaledVector(side, 3).add(V(0, h * 0.35, 0)), e.clone().add(V(0, h * 0.7, 0)), dt, 6);
  };
  const look = (b, line, push = 1.4) => [
    { enter: () => { b.wake(); sfx('quake', { vol: 0.7 }); fx.shake = 0.5; c.G.lightT = 0.25; }, until: (t) => t > 1.0, tick: shotOn(b, push) },
    { enter: () => { sfx('roar', { rate: b.D.roar * 0.9, vol: 1.1 }); fx.shake = 1.0; fx.ring(b.e.pos.clone(), b.D.goo, 5, 0.6); }, until: (t) => t > 1.8, tick: shotOn(b, push) },
    { say: 'PIP', text: line, ...PIP, tick: shotOn(b, push) },
  ];
  const [boar, maw, yak] = ['boar', 'maw', 'yak'].map((k) => beasts.find((b) => b.kind === k));
  return [
    { say: 'PIP', text: 'Listen... out there. Every land just went quiet.', ...PIP, tick: shotOn(boar, 0.3) },
    ...look(boar, 'Mossgrove... something huge, with bark for skin.'),
    ...look(maw, 'The dunes are moving. Something swims under the sand!'),
    ...look(yak, 'And up in the snow... horns of ice.'),
    { enter: () => hud.card('THE THREE BEASTS', ''), until: (t) => t > 2.4, tick: shotOn(yak, 0.2) },
    { say: 'PIP', text: 'No plain blade can even scratch them. Only the sword in the stone.', ...PIP, tick: shotOn(yak, 0.2) },
    { say: 'PIP', text: 'See the light on the stone? Draw the sword, hero!', ...PIP, tick: (dt) => c.shot(V(0, c.world.terrain(0, 0) + 9, 16), V(0, c.world.terrain(0, 0) + 4, 0), dt, 3) },
  ];
}

// ---------------------------------------------------------------- a beast rises
const HINT = {
  boar: 'Its bark is too thick to cut! Make it charge into something hard.',
  maw: 'It swims under the sand! When it leaps out, hit the soft belly!',
  yak: 'Those ice horns guard it! Kicks and charged hits to the head crack them. Then strike! Jump the spikes!',
};
export function beastBeats(c, b) {
  const { player, fx, sfx, hud } = c;
  const E = () => b.e.pos;
  const cam = (dt, d = 7, h = 1.2) => {
    const to = player.pos.clone().sub(E()).setY(0).normalize(), side = V(-to.z, 0, to.x);
    c.shot(E().clone().addScaledVector(to, d).addScaledVector(side, 2.5).add(V(0, h, 0)), E().clone().add(V(0, b.D.h * 0.6, 0)), dt, 3);
  };
  return [
    { enter: () => { b.emerge(player.pos); sfx('quake'); fx.shake = 0.8; }, until: (t) => t > 1.2, tick: (dt) => cam(dt, 9, 1.5) },
    // Barkback shows off: it rams the old ruin pillar by its shrine to rubble
    ...(b.kind === 'boar' ? [{ enter: () => b.smashIntro(), until: (t) => (b.state === 'intro' && b.t > 0.8) || t > 5, tick: (dt) => cam(dt, 11, 2.6) }] : []),
    { enter: () => { sfx('roar', { rate: b.D.roar }); fx.shake = 1.2; fx.ring(E().clone(), b.D.goo, 6, 0.6); }, until: (t) => t > 1.6, tick: (dt) => cam(dt, 6, 0.8) },
    { enter: () => hud.card(b.D.name, b.D.sub), until: (t) => t > 1.8, tick: (dt) => cam(dt, 7, 1.0) },
    { say: 'PIP', text: HINT[b.kind], ...PIP, tick: (dt) => cam(dt, 8, 1.4) },
  ];
}

// ---------------------------------------------------------------- Gharn rides out of his gate
// (his lines are silent: the goblin only makes a sound when he attacks or gets hurt)
export const GHARN = { color: '#a8ff6a', silent: true };
export function gateBeats(c, rider) {
  const { player, castle, fx, sfx, audio, hud, G } = c;
  const F = castle.fwd, side = V(F.z, 0, -F.x), gate = castle.at(0, 20);
  const heroAt = rider.arena.clone().addScaledVector(F, 8);
  const camGate = () => [gate.clone().addScaledVector(F, 15).addScaledVector(side, 5).add(V(0, 2.5, 0)), gate.clone().add(V(0, 3.2, 0))];
  const onG = (dt, d = 6.2, h = 2.9) => { const r = rider.hpos; c.shot(r.clone().addScaledVector(F, d).addScaledVector(side, 2.8).add(V(0, h, 0)), r.clone().add(V(0, rider.chestY + 0.3, 0)), dt, 4); };
  const say = (text, anim) => ({ say: 'GHARN', text, ...GHARN, enter: () => rider.g.play(anim, 0.15), tick: (dt, t, typing) => { rider.g.talk(typing, t); onG(dt); } });
  return [
    {
      enter: () => {
        heroAt.y = c.world.ground(heroAt.x, heroAt.z);
        player.spawn(heroAt, Math.atan2(gate.x - heroAt.x, gate.z - heroAt.z));
        hud.flash('flash', 0.8);
        rider.readyAtGate();
        castle.openGate();
        sfx('quake'); sfx('gate');
        fx.shake = 0.8;
        audio.music(null, 1.5);
        const [p, l] = camGate();
        c.camera.position.copy(p);
        G.camLook = l;
      },
      until: (t) => t > 2.8,
      tick: (dt) => { const [p, l] = camGate(); c.shot(p, l, dt, 2); },
    },
    { enter: () => rider.rideOut(), until: (t) => t > 3.6, tick: (dt) => c.shot(rider.hpos.clone().addScaledVector(side, 9).add(V(0, 2.4, 0)), rider.hpos.clone().add(V(0, 2.0, 0)), dt, 3) },
    say('So. The little sword-thief of Hollowmere.', 'Point'),
    say('That blade was buried for a reason, runt.', 'Taunt'),
    say('Kneel, and I might let you muck out my stables!', 'Point'),
    { say: 'PIP', text: 'His arrows! Put your sword away and raise your shield to send them back!', ...PIP,
      tick: (dt) => c.shot(player.pos.clone().addScaledVector(F, -3.2).addScaledVector(side, 1.2).add(V(0, 1.7, 0)), player.pos.clone().add(V(0, 1, 0)).addScaledVector(F, 2), dt, 3) },
    { enter: () => { hud.card('LORD GHARN', 'The Goblin King'); audio.music('rider'); }, until: (t) => t > 1.8, tick: (dt) => onG(dt, 8, 2) },
  ];
}

// ---------------------------------------------------------------- beaten, he drops his bow and flees
export function fleeBeats(c, rider) {
  const { player, castle, sfx, audio, hud } = c;
  const F = castle.fwd, side = V(F.z, 0, -F.x);
  const onG = (dt) => { const r = rider.gpos; c.shot(r.clone().addScaledVector(F, 4.6).addScaledVector(side, 2.4).add(V(0, 2.0, 0)), r.clone().add(V(0, 1.7, 0)), dt, 4); };
  const say = (text, anim, extra) => ({ say: 'GHARN', text, ...GHARN, enter: () => { rider.g.play(anim, 0.15); extra?.(); }, tick: (dt, t, typing) => { rider.g.talk(typing, t); onG(dt); } });
  let bowAt = null, ot = 0;
  return [
    { enter: () => { audio.music(null, 2); rider.getUpBeaten(); }, until: (t) => t > 1.8, tick: onG },
    say('No... no! This is impossible!', 'Surprised'),
    say('The sword was never supposed to be freed!', 'Taunt'),
    { enter: () => { bowAt = rider.dropBow(); rider.flee(); }, until: (t) => t > 3.0, tick: (dt) => { const g = castle.at(0, 20); c.shot(g.clone().addScaledVector(F, 16).addScaledVector(side, -6).add(V(0, 4, 0)), rider.gpos.clone().add(V(0, 1.2, 0)), dt, 3); } },
    {
      enter: () => {
        const p = bowAt.clone().addScaledVector(F, 0.9);
        player.spawn(p, Math.atan2(-F.x, -F.z));
        c.giveBow();
        player.layer('Raise', { ts: 1, fadeIn: 0.15 });
        sfx('sigil');
        hud.banner('GOBLIN BOW', '');   // (Pip says how to switch to it, after)
        audio.music('storm', 3);
      },
      until: (t) => t > 2.6,
      tick: (dt) => { ot += dt; const a = ot * 0.5, p = player.pos; c.shot(V(p.x + Math.sin(a) * 3.2, p.y + 1.4, p.z + Math.cos(a) * 3.2), p.clone().add(V(0, 1.1, 0)), dt, 3); },
    },
    ...(c.giveBeats?.('bow') || []),   // (co-op: a bow for every other hero)
    { say: 'PIP', text: 'He dropped his bow! Hold RB, LB or Tab and pick it. Then hold RT or K to aim, and let go to shoot.', ...PIP },
    { say: 'PIP', text: 'The arrows never run out. Now... into his keep. Through the gate!', ...PIP },
  ];
}

// ---------------------------------------------------------------- the dining hall: the sisters
const SIS = [{ color: '#ff8a7a', pitch: 1.6 }, { color: '#8ab8ff', pitch: 1.75 }, { color: '#c890ff', pitch: 1.45 }];
export function ghostBeats(c, ghosts, room, y) {
  const { player, sfx, audio } = c;
  let ot = 0;
  const cam = (dt, h = 4.6) => { ot += dt; const a = ot * 0.25 + Math.atan2(player.pos.x - room.c.x, player.pos.z - room.c.z); c.shot(room.c.clone().add(V(Math.sin(a) * 6.5, h, Math.cos(a) * 6.5)).setY(y + h), room.c.clone().setY(y + 1.4), dt, 2.5); };
  const tick = (dt, t) => { ghosts.updatePreview(dt, t); cam(dt); };
  const line = (k, name, text) => ({ say: name, text, ...SIS[k], enter: () => { ghosts.talking = k; sfx('ghost_laugh' + (k + 1)); }, tick });
  return [
    { enter: () => { audio.music(null, 1.2); ghosts.preview(room, y); sfx('ghost_swoosh'); }, until: (t) => t > 2.2, tick },
    line(0, 'WICK', 'Hee hee! A guest for supper!'),
    line(1, 'TALLOW', 'He looks crunchy. Hee!'),
    line(2, 'EMBER', 'Lights out, little hero!'),
    { say: 'PIP', text: 'Ghosts! Shoot one when she shows herself, then cut her down while she reels!', ...PIP, enter: () => { ghosts.talking = -1; }, tick },
  ];
}

// ---------------------------------------------------------------- the throne room
export function throneBeats(c, throne, room, y) {
  const { player, audio, hud } = c;
  const onG = (dt, d = 4.2, h = 2.1) => {
    const g = throne.pos, f = V(Math.sin(throne.yaw), 0, Math.cos(throne.yaw)), s = V(f.z, 0, -f.x);
    c.shot(g.clone().addScaledVector(f, d).addScaledVector(s, 1.7).add(V(0, h, 0)), g.clone().add(V(0, 1.85, 0)), dt, 3);
  };
  const say = (text, anim) => ({ say: 'GHARN', text, ...GHARN, enter: () => throne.g.play(anim, 0.15), tick: (dt, t, typing) => { throne.g.talk(typing, t); throne.update(dt, player, t); onG(dt); } });
  return [
    { enter: () => { throne.setup(room, room.throne, y); audio.music(null, 1.5); player.faceTo(throne.pos.x, throne.pos.z, 99, 0); }, until: (t) => t > 1.8, tick: (dt, t) => { throne.update(dt, player, t); onG(dt, 6, 2.4); } },
    say('So. You got past my sisters. My wind. My pit.', 'Point'),
    say('The beasts were mine. The bugs are mine. These lands will be MINE.', 'Taunt'),
    say('Come, runt. Your shiny sword will hang on my wall!', 'Point'),
    { say: 'PIP', text: 'His dark ward stops your sword! Block his magic back at him, or shoot the gem on his crown while he casts!', ...PIP,
      tick: (dt, t) => { throne.update(dt, player, t); c.shot(player.pos.clone().add(V(0, 1.8, 0)).addScaledVector(V(Math.sin(player.facing), 0, Math.cos(player.facing)), -3.2), throne.pos.clone().add(V(0, 1.4, 0)), dt, 3); } },
    { enter: () => { hud.card('LORD GHARN', 'King of the Hive'); audio.music('throne'); }, until: (t) => t > 1.8, tick: (dt, t) => { throne.update(dt, player, t); onG(dt, 5, 1.2); } },
  ];
}

// ---------------------------------------------------------------- Gharn falls: out under a clearing sky; his beasts get loose
export function endingBeats(c, throne) {
  const { player, fx, sfx, audio, hud, castle } = c;
  const onG = (dt) => { const g = throne.pos, f = V(Math.sin(throne.yaw), 0, Math.cos(throne.yaw)); c.shot(g.clone().addScaledVector(f, 3.2).add(V(0.8, 1.3, 0)), g.clone().add(V(0, 0.8, 0)), dt, 3); };
  const say = (text) => ({ say: 'GHARN', text, ...GHARN, tick: (dt, t, typing) => { throne.g.talk(typing, t); throne.g.mixer.update(dt); onG(dt); } });
  let ot = 0;
  const dawn = (dt) => {
    ot += dt;
    const cc = castle.c, dir = cc.clone().setY(0).normalize();
    const eye = cc.clone().addScaledVector(dir, -45 - ot).add(V(0, 0, 0)).setY(castle.base + 10);
    c.shot(eye, V(cc.x, castle.base + 8, cc.z), dt, 2);
  };
  const near = (dt) => { ot += dt; const p = player.pos; c.shot(V(p.x + Math.sin(ot * 0.4) * 3.4, p.y + 1.4, p.z + Math.cos(ot * 0.4) * 3.4), p.clone().add(V(0, 1, 0)), dt, 3); };
  return [
    { until: (t) => t > 2.2, tick: (dt) => { throne.g.mixer.update(dt); onG(dt); } },
    say('No... my crown... my keep...'),
    say('This isn\'t over, runt. Gharn always has another fortress!'),
    { enter: () => { fx.shake = 1.6; sfx('quake'); hud.flash('flash', 2.6); }, until: (t) => t > 2.4, tick: (dt) => { fx.shake = Math.max(fx.shake, 1); onG(dt); } },
    { enter: () => { c.outside(); audio.music('overworld', 3); }, until: (t) => t > 4, tick: dawn },
    { say: 'PIP', text: 'We\'re out! And the storm is clearing!', ...PIP, tick: dawn,
      enter: () => player.layer('Resolve', { fadeIn: 0.15, auto: true, keep: true }) },
    { enter: () => { audio.music(null, 2); sfx('quake'); sfx('castle'); fx.shake = 1.2; castle.sink(); }, until: (t) => t > 6, tick: (dt) => { dawn(dt); fx.shake = Math.max(fx.shake, 0.4); } },
    { say: 'PIP', text: 'The keep is sinking! Gone for good!', ...PIP, tick: dawn },
    { say: 'PIP', text: 'But Gharn slipped away again. Let\'s tell Elder Bram!', ...PIP, enter: () => audio.music('overworld', 3), tick: near },
  ];
}

// ---------------------------------------------------------------- all three beasts down: the keep sinks, the sky base forms
export function skyBeats(c, isle) {
  const { player, castle, fx, sfx, audio } = c;
  let ot = 0;
  const near = (dt) => { ot += dt; const p = player.pos; c.shot(V(p.x + Math.sin(ot * 0.4) * 3.4, p.y + 1.5, p.z + Math.cos(ot * 0.4) * 3.4), p.clone().add(V(0, 1, 0)), dt, 3); };
  const view = (up) => (dt) => {
    const cc = castle.c, dir = cc.clone().setY(0).normalize();
    c.shot(cc.clone().addScaledVector(dir, -75).setY(castle.base + 14), V(cc.x, castle.base + 8 + up * (isle.y - castle.base - 8), cc.z), dt, 1.2);
  };
  let k = 0;
  return [
    { wait: 0.8, tick: near },
    { say: 'PIP', text: 'That\'s all three! The lands are free!', ...PIP, tick: near },
    { enter: () => { audio.music(null, 2); sfx('quake'); sfx('castle'); fx.shake = 1.2; castle.sink(); }, until: (t) => t > 6, tick: (dt) => { view(0)(dt); fx.shake = Math.max(fx.shake, 0.4); } },
    { say: 'PIP', text: 'The keep is sinking for good!', ...PIP, tick: view(0) },
    { enter: () => { isle.show(); sfx('beam'); }, until: (t) => t > 5, tick: (dt) => { k = Math.min(1, k + dt * 0.35); view(k)(dt); } },
    { say: 'PIP', text: 'But up there... a fortress in the sky!', ...PIP, tick: view(1) },
    { say: 'PIP', text: 'A beam of light stands where the keep was. Let\'s ride it up!', ...PIP, enter: () => audio.music('overworld', 3), tick: near },
  ];
}

// Bram, after the keep sinks: Gharn's stronghold hides in the storm over the old pits. His staff raised, his magic
// draws it down out of the clouds into view, then lays a beam of light where the keep stood: the way up
export function bramSkyBeats(c, isle, bram, npcs) {
  const { player, castle, fx, sfx, audio, hud } = c;
  const B = { say: 'ELDER BRAM', color: bram.f.color, pitch: bram.f.voice };
  let ot = 0;
  const two = (dt) => { ot += dt; const m = bram.pos.clone().lerp(player.pos, 0.5), a = Math.atan2(bram.pos.x - player.pos.x, bram.pos.z - player.pos.z) + 1.4; c.shot(m.clone().add(V(Math.sin(a) * 4.2, 1.6, Math.cos(a) * 4.2)), m.clone().add(V(0, 1.1, 0)), dt, 3); };
  const staff = () => bram.pos.clone().add(V(0, bram.f.h * 1.25, 0));
  const sky = (k) => (dt) => {   // from behind Bram, up past his staff to the clouds over the old keep
    const cc = castle.c, back = bram.pos.clone().sub(cc).setY(0).normalize();
    const eye = bram.pos.clone().addScaledVector(back, 3.5).add(V(0, 2.2, 0));
    c.shot(eye, V(cc.x, castle.base + 8 + k * (isle.y - castle.base - 8), cc.z), dt, 1.5);
  };
  let k = 0, glow = 0;
  const say = (text, tick = two, extra = {}) => ({ ...B, text, tick, ...extra });
  return [
    say('The keep, sunk into the pits. Good riddance.'),
    say('But Gharn still breathes, child. And I know where he hides.'),
    say('Up there, in the storm over the old pits. A fortress in the clouds.'),
    say('Stand back. Let me show you.', two, { enter: () => npcs.play(bram, 'Raise', 0.2) }),
    // the staff blazes; the magic climbs into the clouds
    { enter: () => { audio.music(null, 1.5); sfx('magic', { rate: 0.6, vol: 1 }); sfx('charge', { rate: 0.5 }); },
      until: (t) => t > 2.4,
      tick: (dt, t) => {
        sky(0)(dt);
        if ((glow += dt) > 0.05) { glow = 0; fx.sparks(staff(), 0xc9a8ff, 4, 2); const p = staff().lerp(V(castle.c.x, isle.y - 10, castle.c.z), Math.min(1, t / 2.2)); fx.sprite(p, 0xe8d8ff, { v: V(0, 1, 0), life: 0.6, size: 0.9 }); }
      } },
    // the clouds part: the sky base forms over the pits
    { enter: () => { isle.show(); isle.beam.visible = false; isle.pad.visible = false; hud.flash('flash', 1.4); sfx('beam', { rate: 0.7 }); fx.shake = 0.8; },
      until: (t) => t > 4.5, tick: (dt) => { k = Math.min(1, k + dt * 0.3); sky(k)(dt); } },
    say('There it is. Gharn\'s sky base.', sky(1)),
    // and a beam of light down to the ground where the keep stood: the way up
    { enter: () => { isle.beam.visible = isle.pad.visible = true; sfx('beam'); fx.ring(isle.pad.position.clone().add(V(0, 0.2, 0)), 0xbfe8ff, 5, 0.8); },
      until: (t) => t > 2.2, tick: sky(0.35) },
    say('My magic holds the way open. Ride the light, child, and finish this.', two, { enter: () => { npcs.play(bram, bram.f.idle, 0.4); audio.music('overworld', 3); } }),
    { say: 'PIP', text: 'A beam right where the keep stood! Let\'s go!', ...PIP, tick: two },
  ];
}

// ---------------------------------------------------------------- the sky base's sub-bosses and its master
const SHADE = { color: '#c890ff', silent: true };
function bossCam(c, at, h, d = 9) {
  return (dt) => {
    const p = c.player.pos, to = p.clone().sub(at()).setY(0).normalize();
    c.shot(at().clone().addScaledVector(to, d).add(V(0, h, 0)), at().clone().add(V(0, h * 0.5, 0)), dt, 3);
  };
}

export function wispBeats(c, wisp) {
  const { sfx, hud, audio } = c, cam = bossCam(c, () => wisp.pos, 2.5, 10);
  return [
    { enter: () => { audio.music(null, 1.2); sfx('ghost_laugh', { rate: 0.5 }); sfx('gust'); }, until: (t) => t > 2.2, tick: cam },
    { say: 'PIP', text: 'A storm spirit! Its gusts will blow you off the ring. Float back!', ...PIP, tick: cam },
    { say: 'PIP', text: 'That lantern... a fire arrow might snuff it!', ...PIP, tick: cam },
    { enter: () => { hud.card('STORM WISP', 'Lantern of the Gale'); audio.music('wisp'); }, until: (t) => t > 1.8, tick: cam },
  ];
}

export function shellBeats(c, shell) {
  const { sfx, hud, audio, fx } = c, cam = bossCam(c, () => shell.pos, 2.2, 8);
  return [
    { enter: () => { audio.music(null, 1.2); sfx('clank', { rate: 0.5 }); sfx('roar', { rate: 1.3, vol: 0.6 }); fx.shake = 0.6; }, until: (t) => t > 2, tick: cam },
    { say: 'PIP', text: 'Iron plates, head to tail! Your sword will just bounce.', ...PIP, tick: cam },
    { say: 'PIP', text: 'Pound the floor next to it with the hammer. Flip it over!', ...PIP, tick: cam },
    { enter: () => { hud.card('IRON SHELL', 'The Thunder Beetle'); audio.music('shell'); }, until: (t) => t > 1.8, tick: cam },
  ];
}

export function shadeBeats(c, shade) {
  const { sfx, hud, audio } = c, cam = bossCam(c, () => shade.pos, 1.6, 4.5);
  const say = (text) => ({ say: 'SHADE', text, ...SHADE, enter: () => sfx('shade_laugh', { rate: 1.1, vol: 0.6 }), tick: cam });
  return [
    { enter: () => { audio.music(null, 1.5); sfx('shade_laugh'); }, until: (t) => t > 2.2, tick: cam },
    { say: 'PIP', text: 'That\'s... YOU?!', ...PIP, tick: cam },
    say('Every sword casts a shadow, hero.'),
    say('I am the dark you cut away. Let\'s see who\'s sharper.'),
    { say: 'PIP', text: 'It copies everything! Your sword won\'t get through. Knock it down first!', ...PIP, tick: cam },
    { enter: () => { hud.card('SHADE', 'The Sword\'s Shadow'); audio.music('shade'); }, until: (t) => t > 1.8, tick: cam },
  ];
}

export function finalBeats(c, isle) {
  const { player, fx, sfx, hud, audio } = c;
  let ot = 0;
  const near = (dt) => { ot += dt; const p = player.pos; c.shot(V(p.x + Math.sin(ot * 0.35) * 3.6, p.y + 1.5, p.z + Math.cos(ot * 0.35) * 3.6), p.clone().add(V(0, 1, 0)), dt, 3); };
  const up = (dt) => { const p = player.pos; c.shot(p.clone().add(V(-10, 3, -10)), V(isle.c.x, isle.y, isle.c.z), dt, 1.5); };
  return [
    { wait: 1.6, tick: near },
    { say: 'PIP', text: 'It\'s gone... and the whole base is shaking!', ...PIP, enter: () => { sfx('quake'); fx.shake = 1.2; }, tick: (dt) => { near(dt); fx.shake = Math.max(fx.shake, 0.4); } },
    { enter: () => { hud.flash('flash', 2.2); sfx('beam'); c.skyFall(); }, until: (t) => t > 1.2, tick: near },
    { enter: () => { isle.crumble(); sfx('crumble'); audio.music('overworld', 3); }, until: (t) => t > 5, tick: up },
    { say: 'PIP', text: 'Down it comes! The lands are free. For real, this time.', ...PIP, enter: () => player.layer('Resolve', { fadeIn: 0.15, auto: true, keep: true }), tick: near },
    { say: 'PIP', text: 'Come on, hero. Everyone\'s waiting in the villages.', ...PIP, tick: near },
  ];
}

// ---------------------------------------------------------------- Pip's tips (T / d-pad right)
// locked on: how to beat that one; otherwise: what to do next
const TIPS = {
  beetle: 'Beetles charge straight in. Sidestep, then slash.',
  wasp: 'Wasps swoop. Wait for the dive, then swing!',
  spitter: 'Spitters lob goo from afar. Rush it, or shoot it.',
  crab: 'Crabs guard with their claws. Kick it (K / RT) open!',
  scarab: 'Tough shell. Hold attack (J / X) for a charged hit.',
  stinger: 'It shoots from range. Shield up (Q / LT), then rush it.',
  mite: 'Mites come in packs. Spin attack the lot!',
  icecrab: 'It hits hard. Kick its guard down, then strike.',
  wisp: 'Three shots at once. Shield up, then fight back.',
};
const BOSS_TIPS = {
  'CARAPACE THIEF': 'Hit its back, or charge (hold J / X) through its guard!',
  BARKBACK: 'Make it ram a tree or a rock. Its bark splits!',
  DUNEMAW: 'When it leaps out, its belly glows. Hit that!',
  FROSTHORN: 'Crack its horns with kicks or charged hits!',
  WICK: 'Shoot her while she shows, then cut her down!',
  TALLOW: 'Only the real one has a lit lantern. Find her!',
  EMBER: 'Blades bounce off. Send her fireball back (Q / LT)!',
  'STORM WISP': 'Plain arrows bounce off. Fire arrows (hold J / X)!',
  'IRON SHELL': 'Pound the floor in front of it, then the belly! Flying? Fire arrow the horn, then the Chainshot!',
  SHADE: 'It parries everything. Pound it down with the hammer!',
  GOBLIN: 'Goblins rush in swinging. Block, then strike right back!',
  SKELETON: 'Its buckler turns the sword. Kick it open (K / RT), or bring the hammer down!',
  'GOBLIN ARCHER': 'Shoot it down from here, or shield up and close in!',
};
export function tipFor(e) {
  if (e.isBoss) {
    if (e.kind === 'rider') return 'He\'s up too high. Block his arrows back (Q / LT)!';
    if (e.kind === 'gharn') return 'Block a bolt back, or shoot his crown gem as he casts!';
    if (e.kind === 'warlord') return 'His blade blocks the front. Charge it (hold J / X), or get behind him!';
    return BOSS_TIPS[e.T?.name] || 'Watch it closely. Every big foe has a weak spot!';
  }
  return (TIPS[e.kind] || 'Keep moving and strike when it opens up!') + (e.dark ? ' Dark ones hit harder.' : '');
}
export function hintFor(G, unlocked, quest = '') {   // (quest: the next step of a quest under way, when the story has none)
  const n = G.got.filter(Boolean).length;
  if (!G.bossDone && (!G.metBram || G.sigilHeld)) return n ? 'Take the sigils to Elder Bram in the village!' : 'Elder Bram in the village wants a word. Look for the "!".';
  if (n < 3) return `Find the three sigils (${n}/3). The compass marks them.`;
  if (!G.bossDone) return unlocked ? 'The seal is open! Head to the middle of the village.' : 'Bring the sigils home to the village.';
  if (!G.swordDrawn) return 'Draw the sword from the stone in the village!';
  if (!G.hasBow) return 'Gharn! Block his arrows back (Q / LT) to knock him down.';
  if (!G.throneDone) return 'Into the keep! Find Lord Gharn.';
  if (!G.huntOn) return 'Elder Bram wants a word. He\'s in the village.';
  if (!G.beastsDone) return 'Hunt the beasts. The compass shows where.';
  if (G.skyOpen && !G.won) return 'Ride the beam up to the sky base!';
  if (quest) return quest;
  return 'Lock on to a foe (Q / LT), then ask me (T / \u25B6)!';
}
