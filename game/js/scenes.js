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
