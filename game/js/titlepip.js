// Pip on the title screen. Left on the main menu for 45 s (no NEW GAME, LOAD GAME, SETTINGS or CONTROLS), Pip comes
// looking for the player: spirals out from behind the big stinker, a lap round it, a look about, then straight at the
// screen, BONK into the glass (squashed flat, a smudge left on it, the view jolts, dizzy stars), knocks, and asks if
// anyone's out there. After that Pip keeps the player company, dropping in now and then from somewhere off screen:
// laps of the stinker with a running commentary, searching, knocking, peeking, napping, pointing at the menu, and a gag
// on every pass close to it. A press while Pip's out: "Oh! You ARE there!" and off.
// The flying: every move swoops (a bent path, never dead straight), laps go round the stinker and behind it, Pip leans
// into turns and faces the way it's going, wings beat faster with speed, fairy dust trails behind. The camera leans
// in while Pip talks up close. All in camera space in front of the title camera, like the opening (intro.js); lines go
// through the dialogue box (typed, closing by themselves, button names as pictures). main.js runs it on the title menu.
import * as THREE from 'three';
import { makeFairy } from './grotto.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const EASE = {
  S: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  lin: (t) => t,
};
const FIRST = 45;   // seconds on the menu before Pip comes looking
const GLASS = 0.7;   // how close to the camera the glass is (what Pip bonks into)
const KNOCK = 1.05;   // where Pip hovers to knock on it
const SCALE = 1.0, HALO = 0.36;   // (the title camera is close: a smaller glow than in play, or it whites the screen out)
const LAP = 0.2;   // laps of the stinker a second
const BLUE = new THREE.Color(0x9fd8ff), GREEN = new THREE.Color(0xa8d060);
const DUST = [new THREE.Color(0xcfeeff), new THREE.Color(0xfff0b0), new THREE.Color(0xa8dcff)];

const STINK = [
  'Help! Something really stinks!',
  'HELP! Something stinks out here... It\'s the big brown thing, isn\'t it.',
  'Pee-yew! Help! It stinks so bad I can SEE it!',
  'Help! Somebody! The title screen STINKS!',
  'Help... the smell... it\'s in my wings...',
  'Something really, REALLY stinks! Help!',
  'Who left THAT in the middle of the menu?! Help!',
];
const ASK = [
  'Hello? Is anyone out there?',
  'Hero? Are you there? Blink twice! ...I can\'t see you blink.',
  'You\'ve been on this menu for ages. Are you okay out there?',
  'I can sort of see you. It\'s all blurry from in here.',
  'Is this thing on?',
  'If you can hear me, press something! Anything!',
];
// the running commentary on laps of the stinker
const TOUR = [
  'So! Welcome to the title screen. Mind the... centrepiece.',
  'Yes, that\'s a sword. Yes, it\'s stuck in THAT. No, I don\'t want to talk about it.',
  'Fun fact: fairies can\'t hold their noses. No hands. Just suffering.',
  'Somebody made this in Blender. On PURPOSE.',
  'It\'s a surprisingly good game, I promise! The smell is just... part of it.',
  'Every lap it gets worse. How does it get WORSE?',
  'Legend says whoever pulls the sword out has to wash their hands. Forever.',
  'I\'ve been circling this thing so long it has its own weather.',
  'Do you think it can hear us? ...Do you think it\'s LISTENING?',
  'Three lands. One smell. Zero explanations.',
  'I\'m not saying it\'s the final boss. I\'m saying nobody\'s ruled it out.',
  'The real treasure was fresh air all along.',
  'Press NEW GAME and we can leave! Together! Far away from it!',
  'Swords, horses, sky castles... and THIS is what they put on the cover.',
];
const SEARCH = ['Heroooo? Where did you go?', 'Hero? HERO! ...Hmm. Not here either.', 'Ready when you are! ...Hero?', 'Come out, come out, wherever you are!'];
const POINT = ['Psst! NEW GAME is right here!', 'This one! Press E / A!', 'The adventure starts down here! Just saying.'];
const NOTICE = ['Oh! You ARE there! Hi!', 'Ah! There you are!', 'You moved! I saw that!', 'You\'re awake! Okay, okay, I\'ll stop.'];

export class TitlePip {
  // camera: the title camera; T: textures (glow, wing); sfx(name, opts); o: { box, style, emblem (intro.emHolder),
  // menuRect(k), title (#title), canvas, fov() (the camera's resting field of view) }
  constructor(camera, T, sfx, o) {
    Object.assign(this, { camera, sfx }, o);
    this.g = new THREE.Group();
    this.g.visible = false;
    camera.add(this.g);
    const f = this.f = makeFairy(T, 0x9fd8ff);
    f.traverse((m) => { m.renderOrder = 66; m.frustumCulled = false; });
    this.g.add(f);
    this.halo = f.userData.halo;
    this.halo.material = this.halo.material.clone();
    // dizzy stars, puffs of the smell, and fairy dust behind
    const star = new THREE.SpriteMaterial({ map: T.glow, color: 0xffe070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    this.stars = [0, 1, 2].map(() => { const s = new THREE.Sprite(star); s.scale.setScalar(0.07); s.renderOrder = 67; s.visible = false; f.add(s); return s; });
    this.puffs = Array.from({ length: 8 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xb8d090, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
      s.renderOrder = 67;
      s.userData.life = 0;
      this.g.add(s);
      return s;
    });
    this.dust = Array.from({ length: 40 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: DUST[i % 3], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.renderOrder = 65;
      s.visible = false;
      s.userData = { life: 0, v: V(0, 0, 0), ph: Math.random() * 9 };
      this.g.add(s);
      return s;
    });
    this.dustI = 0;
    this.dustT = 0;
    // the glass: a smudge where Pip hit it, rings where Pip knocks (drawn over the title, under the dialogue box)
    this.glass = document.createElement('div');
    this.glass.id = 'tglass';
    document.body.appendChild(this.glass);
    this.pos = V(0, 0, -10);
    this.prev = this.pos.clone();
    this.vel = V(0, 0, 0);
    this.idle = 0;
    this.next = FIRST;
    this.visits = 0;
    this.wakes = 0;
    this.t = 0;
    this.zoom = 0;
    this.lookX = 0;
    this.tint = 0;
    this.steps = null;
    this.fresh = true;
    this.told = [];
  }

  // ---------------------------------------------------------------- where things are
  // a point on screen (-1..1 each way, up is +) at a depth in front of the camera
  at(sx, sy, d) {
    const c = this.camera, th = Math.tan(c.fov * Math.PI / 360);
    return V(sx * th * c.aspect * d, sy * th * d, -d);
  }
  toScreen(p) {
    const c = this.camera, th = Math.tan(c.fov * Math.PI / 360);
    return { x: (p.x / -p.z / (th * c.aspect) + 1) / 2 * innerWidth, y: (1 - p.y / -p.z / th) / 2 * innerHeight };
  }
  // just off one edge of the screen (mostly the sides)
  edge(side = Math.random() < 0.5 ? -1 : 1) {
    return Math.random() < 0.8 ? this.at(side * 1.35, rnd(-0.1, 0.6), rnd(1.8, 3.2)) : this.at(rnd(-0.6, 0.6), 1.4, rnd(1.8, 3));
  }
  // over a title button (k: 0 NEW GAME, 1 LOAD GAME...)
  overMenu(k) {
    const r = this.menuRect?.(k);
    if (!r) return this.at(0, -0.6, 1.6);
    const nx = (r.left + r.width / 2) / innerWidth * 2 - 1, ny = 1 - (r.top - innerHeight * 0.05) / innerHeight * 2;
    return this.at(nx, ny, 1.6);
  }
  // the stinker's middle, and a spot just in front of it
  em() { return this.emblem ? this.emblem.position.clone().add(V(0, 1.0, 0)) : V(0, 0.2, -5.6); }
  nearEm(side) { return this.em().add(V(side * 0.95, 0.15, 1.0)); }
  // straight toward the camera along the line of sight (the same spot on screen, nearer)
  toward(d) { return this.pos.clone().multiplyScalar(d / -this.pos.z); }
  // how long a line takes to type and read
  lineTime(text) { const n = String(text).length; return n / 46 + 1.3 + n * 0.035; }
  // commentary not heard yet (round again once all are told)
  tell() {
    let left = TOUR.filter((l) => !this.told.includes(l));
    if (!left.length) { this.told = []; left = TOUR; }
    const l = pick(left);
    this.told.push(l);
    return l;
  }

  // ---------------------------------------------------------------- the scenes (lists of steps)
  // { set }: jump there; { go, dur, ease, bend, arc }: swoop there; { orbit: { c, r, y, bob, dir, dur } }: laps of the
  // stinker; { pose, dur }; { say, hold }: a line (hold: wait for it); { fx }: a moment (a sound, a bonk); { wait }.
  // A dur can be a function (worked out when the step starts)
  enter(to, dur = 1.3) { return [{ set: () => this.edge(), pose: 'hover' }, { fx: () => this.sfx('fairy', { vol: 0.35, rate: 1.2 }) }, { go: to, dur, pose: 'hover', ease: 'out' }]; }
  exit(dur = 0.9, pose = 'zoom') { return [{ fx: () => this.sfx('whoosh', { rate: 1.6, vol: 0.45 }) }, { go: () => this.edge(), dur, ease: 'in', pose }]; }
  knocks(n) {
    const s = [];
    for (let i = 0; i < n; i++) {
      s.push({ go: () => this.toward(GLASS + 0.04), dur: 0.07, ease: 'in', pose: 'hover', bend: 0 },
        { fx: () => { this.sfx('thunk', { rate: 2.3 + i * 0.1, vol: 0.5 }); this.ripple(); } },
        { go: () => this.toward(KNOCK), dur: 0.13, ease: 'out', bend: 0 }, { wait: 0.1 });
    }
    return s;
  }
  // a lap of the stinker while a line is said (as long as the line takes)
  lapTalk(line, dir, o = {}) {
    return [{ say: line }, { orbit: { c: () => this.em(), r: o.r ?? 1.45, y: o.y ?? rnd(0.1, 0.45), bob: 0.16, dir, dur: () => this.lineTime(this.said) + 0.3 }, pose: o.pose || 'hover' }];
  }
  // past the stinker, a whiff, a gag and a cry for help
  stinkPass(side = Math.random() < 0.5 ? -1 : 1) {
    return [
      { go: () => this.nearEm(side), dur: 1.1, pose: 'hover' },
      { go: () => this.nearEm(side * 0.15), dur: 0.8, pose: 'look', ease: 'lin', bend: 0.1 },
      { fx: () => { this.sfx('surprise', { vol: 0.35, rate: 1.6 }); this.puff(5); } },
      { go: () => this.at(rnd(-0.35, 0.35), rnd(0.05, 0.3), 1.7), dur: 0.45, ease: 'out', pose: 'gag', bend: 0.1 },
      { say: () => pick(STINK) },
      { pose: 'gag', dur: 1.8 },
      ...this.exit(0.8),
    ];
  }
  scene(name) {
    const side = Math.random() < 0.5 ? -1 : 1;
    switch (name) {
      case 'wake': {
        const n = this.wakes++;
        return [
          { set: () => this.em().add(V(side * 0.4, 0.5, -3.6)), pose: 'hover' },   // a speck far behind the stinker
          { fx: () => this.sfx('fairy', { vol: 0.4, rate: 1.1 }) },
          { orbit: { c: () => this.em(), r: 1.5, y: 0.35, bob: 0.2, dir: side, dur: 5.2 }, pose: 'look' },   // spirals in, a lap round it
          { go: () => this.at(side * 0.3, 0.42, 3.0), dur: 0.9, pose: 'hover', ease: 'out' },
          { pose: 'look', dur: 1.3 },
          { say: n ? 'Hero...?' : 'Hero? Heroooo?' },
          { pose: 'look', dur: 1.5 },
          { fx: () => this.sfx('whoosh', { rate: 1.3, vol: 0.7 }) },
          { go: () => this.at(0.04, 0.38, GLASS), dur: 0.5, ease: 'in', pose: 'zoom', bend: 0.05 },   // (up in the sky, clear of the logo)
          { fx: () => this.bonk() },
          { pose: 'squash', dur: 1.1 },
          { go: () => this.at(0.04, 0.25, 1.3), dur: 0.4, ease: 'out', pose: 'dizzy', bend: 0 },
          { say: n ? pick(['OW! Again?!', 'Ow... I keep forgetting that\'s there.', 'Who keeps cleaning this glass?!']) : 'Ow! Who put GLASS here?!' },
          { pose: 'dizzy', dur: 1.7 },
          { pose: 'shake', dur: 0.6 },
          { go: () => this.at(0, 0.32, KNOCK), dur: 0.5, pose: 'hover' },
          ...this.knocks(3),
          { say: n ? pick(ASK) : 'Hello? Hero? Is anyone out there?', hold: true, pose: 'look' },
          { say: n ? pick(ASK) : 'You\'ve been on this menu for 45 seconds. I counted.', hold: true, pose: 'droop' },
          { go: () => this.overMenu(0), dur: 1.0, pose: 'hover' },
          { say: () => pick(POINT), hold: true, pose: 'bounce' },
          ...this.stinkPass(side),
        ];
      }
      case 'tour': return [   // laps of the stinker with a running commentary
        ...this.enter(() => this.em().add(V(side * 2.2, 0.5, 1.0)), 1.2),
        ...this.lapTalk(() => this.tell(), side),
        ...this.lapTalk(() => this.tell(), side, { r: 1.35 }),
        { go: () => this.at(side * 0.45, 0.4, 2.1), dur: 1.0, pose: 'hover', ease: 'out' },
        { say: () => this.tell(), hold: true, pose: 'nod' },
        ...this.stinkPass(-side),
      ];
      case 'search': return [
        ...this.enter(() => this.at(side * 0.55, rnd(0.1, 0.45), 2.6)),
        { pose: 'look', dur: 1.4 },
        { say: () => pick(SEARCH) },
        { go: () => this.at(-side * 0.1, rnd(0.05, 0.35), 3.2), dur: 1.0, arc: 0.2, pose: 'hover' },
        { pose: 'look', dur: 1.6 },
        { go: () => this.at(-side * 0.5, rnd(0.1, 0.45), 2.4), dur: 0.9, arc: 0.15, pose: 'hover' },
        { pose: 'look', dur: 1.2 },
        ...this.stinkPass(side),
      ];
      case 'knock': return [
        ...this.enter(() => this.at(rnd(-0.45, 0.45), rnd(0.2, 0.45), KNOCK), 1.4),
        ...this.knocks(3),
        { say: 'Knock knock! ...Anyone home?', hold: true, pose: 'look' },
        ...this.knocks(2),
        { say: () => pick(ASK), hold: true, pose: 'droop' },
        { say: '...No? Okay.' },
        { pose: 'droop', dur: 1.2 },
        ...this.exit(2.0, 'droop'),
      ];
      case 'peek': {
        const x = rnd(-0.6, 0.6);
        return [
          { set: () => this.at(x, -1.45, 0.95), pose: 'hover' },
          { go: () => this.at(x, -0.78, 0.95), dur: 1.6, pose: 'hover', bend: 0.05 },   // only the top of Pip shows
          { say: '...psst.', pose: 'look' },
          { pose: 'look', dur: 1.4 },
          { say: () => pick(ASK), hold: true, pose: 'nod' },
          { go: () => this.at(x, -1.5, 0.95), dur: 0.3, ease: 'in', pose: 'zoom', bend: 0 },
          { wait: 0.8 },
          { set: () => this.at(-x, -1.45, 1.1) },
          { go: () => this.at(-x, -0.7, 1.1), dur: 0.5, pose: 'perk', bend: 0.05 },
          { say: 'Boo! ...Hm. Nothing.' },
          { pose: 'droop', dur: 1.6 },
          ...this.stinkPass(x > 0 ? 1 : -1),
        ];
      }
      case 'point': return [
        ...this.enter(() => this.overMenu(0), 1.4),
        { say: () => pick(POINT), hold: true, pose: 'bounce' },
        { go: () => this.overMenu(2), dur: 0.7, arc: 0.12, pose: 'hover' },
        { say: 'Or SETTINGS! Or CONTROLS! I\'m not picky!', hold: true, pose: 'bounce' },
        { go: () => this.overMenu(3), dur: 0.5, arc: 0.1, pose: 'hover' },
        { pose: 'bounce', dur: 1.0 },
        ...this.stinkPass(side),
      ];
      case 'nap': return [
        ...this.enter(() => this.at(side * 0.72, 0.6, 2.2), 1.5),
        { say: 'Fine. I\'ll just wait here.', hold: true, pose: 'droop' },
        { pose: 'sleep', dur: 1.5 },
        { say: 'Zzz... mmh... five more minutes... zzz...' },
        { pose: 'sleep', dur: 4.0 },
        { fx: () => this.sfx('surprise', { vol: 0.3, rate: 1.8 }) },
        { pose: 'perk', dur: 0.4 },
        { say: 'Huh?! Did I miss it? ...No. Still nobody.', hold: true, pose: 'look' },
        ...this.stinkPass(-side),
      ];
      case 'orbit': return [   // round the back of it, looking for the hero
        ...this.enter(() => this.em().add(V(side * 2.0, 0.4, 0.8)), 1.3),
        { say: 'Hero? Are you hiding behind this... thing?' },
        { orbit: { c: () => this.em(), r: 1.4, y: 0.3, bob: 0.2, dir: side, dur: 4.6 }, pose: 'look' },
        { go: () => this.nearEm(-side * 0.6), dur: 0.7, pose: 'hover' },
        { fx: () => { this.sfx('surprise', { vol: 0.35, rate: 1.5 }); this.puff(6); } },
        { go: () => this.at(rnd(-0.3, 0.3), 0.2, 1.6), dur: 0.45, ease: 'out', pose: 'gag', bend: 0.1 },
        { say: 'HELP! It really stinks back there!' },
        { pose: 'gag', dur: 2.0 },
        ...this.exit(0.8),
      ];
      case 'wave': return [
        ...this.enter(() => this.at(rnd(-0.2, 0.2), 0.3, 1.0), 1.2),
        { say: 'HELLOOO! Over here! In the screen!', pose: 'wave' },
        { pose: 'wave', dur: 2.2 },
        { pose: 'look', dur: 0.8 },
        { say: () => pick(ASK), hold: true, pose: 'nod' },
        ...this.stinkPass(side),
      ];
      case 'noticed': return [
        { pose: 'perk', dur: 0.35 },
        { say: () => pick(NOTICE) },
        { pose: 'wave', dur: 1.3 },
        ...this.exit(0.7),
      ];
    }
    return [];
  }
  // the next drop-in: laps with a chat most often, never the same scene twice running
  pickScene() {
    const bag = ['tour', 'tour', 'tour', 'orbit', 'search', 'knock', 'peek', 'point', 'nap', 'wave'].filter((n) => n !== this.last);
    return pick(bag);
  }

  // ---------------------------------------------------------------- running it
  play(name) {
    this.hush();
    this.cur = this.last = name;
    this.visits++;
    this.steps = this.scene(name);
    this.si = -1;
    this.runT = 0;
    this.noticed = name === 'noticed';
    this.g.visible = true;
    this.lookX = 0;
    this.nextStep();
    this.prev.copy(this.pos);
    this.vel.set(0, 0, 0);
  }
  nextStep() {
    for (;;) {
      this.si++;
      const s = this.steps?.[this.si];
      if (!s) { this.end(); return; }
      this.st = 0;
      if (s.pose) this.setPose(s.pose);
      if (s.set) { this.pos.copy(s.set()); this.prev.copy(this.pos); if (!s.go && !s.dur && !s.wait && s.say === undefined) continue; }
      if (s.fx) { s.fx(); continue; }
      if (s.say !== undefined) { this.say(typeof s.say === 'function' ? s.say() : s.say); if (!s.hold) continue; }
      const dur = s.orbit ? s.orbit.dur : s.dur;
      this.dur = typeof dur === 'function' ? dur() : dur;
      if (s.go) { this.from = this.pos.clone(); this.to = s.go(); this.ctrl = this.bendCtrl(this.from, this.to, s); }
      if (s.orbit) {
        const c = (this.oc = s.orbit.c()), r = this.pos.clone().sub(c);
        this.oa = Math.atan2(r.z, r.x);
        this.or = Math.hypot(r.x, r.z);
        this.oy = r.y;
      }
      return;
    }
  }
  // a swoop: the path bends to one side (in the screen plane), and lifts by `arc`
  bendCtrl(a, b, s) {
    const d = b.clone().sub(a), len = d.length(), mid = a.clone().lerp(b, 0.5);
    if (len < 1e-4) return mid;
    const side = V(-d.y, d.x, 0);
    if (side.lengthSq() < 1e-8) side.set(0, 1, 0);
    side.normalize();
    const bend = s.bend ?? (Math.random() < 0.5 ? -1 : 1) * rnd(0.12, 0.28);
    return mid.addScaledVector(side, bend * len).add(V(0, (s.arc ?? 0) * 2, 0));
  }
  setPose(p) { if (p !== this.pose) { this.pose = p; this.poseT = 0; } }
  runStep(dt) {
    const s = this.steps?.[this.si];
    if (!s) return;
    this.st += dt;
    if (s.go) {
      const k = Math.min(1, this.st / this.dur), e = EASE[s.ease || 'S'](k), u = 1 - e;
      this.pos.set(0, 0, 0).addScaledVector(this.from, u * u).addScaledVector(this.ctrl, 2 * u * e).addScaledVector(this.to, e * e);
      if (k >= 1) this.nextStep();
    } else if (s.orbit) {
      const o = s.orbit, k = Math.min(1, this.st / this.dur), dir = o.dir ?? 1;
      const a = this.oa + dir * LAP * Math.PI * 2 * this.st;   // (a steady lap speed, whatever the length)
      const b = EASE.S(Math.min(1, k * 2.5));   // (eases onto the lap from wherever Pip was)
      const r = this.or + ((o.r ?? 1.4) - this.or) * b;
      const y = this.oy + ((o.y ?? 0.2) - this.oy) * b + Math.sin(this.st * 2.1) * (o.bob ?? 0.15) * b;
      this.pos.set(this.oc.x + Math.cos(a) * r, this.oc.y + y, this.oc.z + Math.sin(a) * r);
      if (k >= 1) this.nextStep();
    } else if (s.say !== undefined && s.hold) { if (!this.talking || this.talking.done) this.nextStep(); }
    else if (this.st >= (s.wait ?? this.dur ?? 0)) this.nextStep();
  }
  end() {
    this.steps = null;
    this.g.visible = false;
    this.idle = 0;
    this.next = this.noticed ? rnd(40, 60) : rnd(16, 30);
    for (const p of this.puffs) { p.userData.life = 0; p.material.opacity = 0; }
    for (const d of this.dust) { d.userData.life = 0; d.visible = false; }
  }
  notice() {
    if (this.noticed) return;
    this.play('noticed');
  }

  // every frame on the title menu
  update(dt, inp) {
    if (this.off) return;
    this.t += dt;
    if (!this.steps) {
      this.idle += dt;
      if (this.idle >= this.next) { this.play(this.fresh ? 'wake' : this.pickScene()); this.fresh = false; }   // (on the menu a while: the bonk first)
    } else {
      this.runT += dt;
      if (inp?.any && this.runT > 1.2 && !this.noticed) this.notice();   // (the player stirred: Pip saw)
      this.runStep(dt);
      this.animate(dt);
    }
    this.talk(dt);
    // a slow push-in while Pip talks up close: the camera leans in to listen
    const want = this.steps && this.talking && -this.pos.z < 2.4 ? 1 : 0;
    this.zoom += (want - this.zoom) * (1 - Math.exp(-dt * 1.6));
    const fov = this.fov() - this.zoom * 5;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }
  // off the title menu (a choice was made): gone at once, the clock starts over
  stop() {
    if (!this.steps && !this.talking && !this.idle && !this.zoom) return;
    this.hush();
    if (this.steps) { this.steps = null; this.g.visible = false; }
    this.idle = 0;
    this.next = FIRST;
    this.fresh = true;
    if (this.zoom) { this.zoom = 0; this.camera.fov = this.fov(); this.camera.updateProjectionMatrix(); }
    this.glass.replaceChildren();
    this.title?.classList.remove('jolt');
    this.canvas?.classList.remove('jolt');
  }

  // ---------------------------------------------------------------- lines
  say(text) {
    const b = this.box;
    this.said = text;
    b.el.classList.add('auto', 'titlesay');
    b.show('PIP', text, this.style);
    this.talking = { len: text.length, done: false };
    this.sfx('fairy', { vol: 0.45, rate: 1.3 });
  }
  talk(dt) {
    const k = this.talking;
    if (!k || k.done) return;
    this.box.update(dt, false);
    if (!this.box.typing && this.box.readT > 1.3 + k.len * 0.035) this.hush();
  }
  hush() {
    if (!this.talking) return;
    this.talking.done = true;
    this.talking = null;
    this.box.hide();
    this.box.el.classList.remove('auto', 'titlesay');
  }

  // ---------------------------------------------------------------- moments
  bonk() {
    this.sfx('bonk', { rate: 1.2, vol: 0.95 });
    this.sfx('thunk', { rate: 1.5, vol: 0.6 });
    const p = this.toScreen(this.pos);
    const s = document.createElement('div');
    s.className = 'smudge';
    s.style.left = `${p.x}px`;
    s.style.top = `${p.y}px`;
    this.glass.appendChild(s);
    setTimeout(() => s.remove(), 7000);
    for (const el of [this.title, this.canvas]) { if (!el) continue; el.classList.remove('jolt'); void el.offsetWidth; el.classList.add('jolt'); }
  }
  ripple() {
    const p = this.toScreen(this.pos.clone().multiplyScalar(GLASS / -this.pos.z));
    const r = document.createElement('div');
    r.className = 'ripple';
    r.style.left = `${p.x}px`;
    r.style.top = `${p.y}px`;
    this.glass.appendChild(r);
    setTimeout(() => r.remove(), 700);
  }
  puff(n) {
    let k = 0;
    for (const s of this.puffs) {
      if (s.userData.life > 0 || k >= n) continue;
      k++;
      s.userData.life = 1;
      s.userData.v = V(rnd(-0.25, 0.25), rnd(0.15, 0.4), rnd(-0.1, 0.1));
      s.position.copy(this.f.position).add(V(rnd(-0.12, 0.12), rnd(-0.05, 0.08), 0));
      s.scale.setScalar(rnd(0.06, 0.11) * Math.min(1, -this.pos.z / 2) * (this.k || 1));
    }
  }
  // a speck of fairy dust where Pip is now
  sprinkle() {
    const s = this.dust[this.dustI++ % this.dust.length], u = s.userData;
    u.life = 1;
    u.v.set(rnd(-0.06, 0.06), rnd(-0.16, -0.05), rnd(-0.06, 0.06));
    s.position.copy(this.f.position).add(V(rnd(-0.03, 0.03), rnd(-0.03, 0.01), rnd(-0.03, 0.03)));
    s.scale.setScalar(rnd(0.028, 0.05) * (this.k || 1));
    s.visible = true;
  }

  // ---------------------------------------------------------------- body language
  animate(dt) {
    const f = this.f, u = (this.poseT += dt), t = this.t;
    let ox = 0, oy = Math.sin(t * 2.3) * 0.03, ry = 0, rz = Math.sin(t * 1.7) * 0.12, sx = 1, sy = 1, glow = 1, flap = 26;
    let stars = false, green = 0, free = true;   // free: leans and turns with the flight
    switch (this.pose) {
      case 'look': {   // searching: a turn one way, a pause, a turn the other, up on tiptoe
        const side = Math.sin(u * 2.1 + 0.4) > 0 ? 1 : -1;
        this.lookX += (side * 0.16 - this.lookX) * (1 - Math.exp(-dt * 9));
        ox = this.lookX; ry = -this.lookX * 4; oy += Math.abs(Math.sin(u * 1.05)) * 0.05;
        break;
      }
      case 'gag':   // the smell: shudders, sinks, wings frantic, the glow goes green
        ox = (Math.random() - 0.5) * 0.04; oy = (Math.random() - 0.5) * 0.03 - Math.min(1, u) * 0.06;
        rz = Math.sin(u * 28) * 0.35; flap = 42; green = 1; glow = 0.75 + Math.random() * 0.3; free = false;
        if (Math.random() < dt * 3) this.puff(1);
        break;
      case 'dizzy':   // wobbling in a little circle, stars going round
        ox = Math.cos(u * 6) * 0.05; oy = Math.sin(u * 6) * 0.025; rz = Math.sin(u * 5) * 0.55; flap = 10; stars = true; free = false;
        break;
      case 'squash':   // flat on the glass, sliding down a little
        sx = 1.45; sy = 0.6; flap = 0; rz = 0; oy = -Math.min(1, u / 1.1) * 0.03; glow = 0.5; free = false;   // (a dim glow: the spread wings show)
        break;
      case 'droop': oy -= Math.min(1, u * 1.5) * 0.09; rz = 0.35; flap = 7; glow = 0.55; break;
      case 'sleep': oy = Math.sin(t * 0.9) * 0.04 - 0.08; rz = 0.45 + Math.sin(t * 0.9) * 0.1; flap = 2; glow = 0.4 + Math.sin(t * 0.9) * 0.1; free = false; break;
      case 'perk': { const k = Math.min(1, u / 0.3); oy += Math.sin(k * Math.PI) * 0.12; glow = 1.5; flap = 44; sx = sy = 1 + Math.sin(k * Math.PI) * 0.25; break; }
      case 'shake': ox = Math.sin(u * 42) * 0.04 * Math.max(0, 1 - u / 0.6); rz = 0; free = false; break;   // shakes it off
      case 'nod': oy += Math.sin(u * 13) * 0.03; break;
      case 'bounce': { const h = Math.abs(Math.sin(u * 7)); oy = h * 0.1; sy = 1 - Math.max(0, 0.2 - h) * 1.5; sx = 2 - sy; flap = 34; break; }   // hops on the button
      case 'wave': ox = Math.sin(u * 11) * 0.06; rz = Math.sin(u * 11) * 0.4; flap = 36; glow = 1.25; break;
      case 'zoom': flap = 50; rz = 0; break;
      default: break;
    }
    // the flight: lean into the turn, face the way it's going, nose up climbing; wings and dust with the speed
    if (dt > 0) {
      const k = 1 - Math.exp(-dt * 9);
      this.vel.x += ((this.pos.x - this.prev.x) / dt - this.vel.x) * k;
      this.vel.y += ((this.pos.y - this.prev.y) / dt - this.vel.y) * k;
      this.vel.z += ((this.pos.z - this.prev.z) / dt - this.vel.z) * k;
    }
    this.prev.copy(this.pos);
    const sp = this.vel.length(), d = -this.pos.z;
    let rx = 0;
    if (free) {
      const scr = 1 / Math.max(0.6, d);   // (sideways speed as seen on screen)
      rz += clamp(-this.vel.x * scr * 0.55, -0.65, 0.65);
      ry += clamp(this.vel.x * scr * 0.6, -0.9, 0.9);
      rx = clamp(-this.vel.y * scr * 0.3, -0.35, 0.35);
      flap += Math.min(26, sp * 7);
    }
    f.position.set(this.pos.x + ox, this.pos.y + oy, this.pos.z);
    f.rotation.set(rx, ry, rz);
    // (far off, round the back of the stinker, Pip is drawn bigger so the laps still read; up close, a touch smaller)
    const k = (this.k = clamp(d / 2.2, 1, 2.3) * (d < 1.2 ? 0.7 + 0.25 * d : 1));
    f.scale.set(SCALE * sx * k, SCALE * sy * k, SCALE * k);
    const [wl, wr] = f.userData.wings, a = flap ? Math.abs(Math.sin(t * flap)) : 0.15;
    const spread = this.pose === 'squash' ? 0.03 : 0.2 + a * 1.05;   // (splatted: wings flat against the glass)
    wl.rotation.y = -spread; wr.rotation.y = spread;
    // the glow: brighter or dimmer with the mood, green with the smell, never a white-out up close
    this.tint += (green - this.tint) * (1 - Math.exp(-dt * (green ? 8 : 1.5)));
    this.halo.material.color.copy(BLUE).lerp(GREEN, this.tint);
    this.halo.material.opacity = Math.min(1, glow) * Math.min(1, 0.25 + d / 1.6);
    this.halo.scale.setScalar(HALO * Math.max(0.6, glow) * Math.min(1, Math.max(0.35, d / 1.2)));
    this.stars.forEach((s, i) => {
      s.visible = stars;
      if (stars) { const ang = t * 5 + i * 2.1; s.position.set(Math.cos(ang) * 0.085, 0.075 + Math.sin(ang * 2) * 0.01, Math.sin(ang) * 0.04); }
    });
    for (const s of this.puffs) {
      const L = s.userData.life;
      if (L <= 0) continue;
      s.userData.life = L - dt / 1.3;
      s.position.addScaledVector(s.userData.v, dt);
      s.material.opacity = Math.sin(Math.max(0, s.userData.life) * Math.PI) * 0.55;
    }
    // fairy dust: a trail while flying, a few specks hovering
    this.dustT -= dt * (sp > 0.35 ? 1 : 0.25);
    if (this.dustT <= 0 && d > 0.7 && this.pose !== 'sleep') { this.dustT = 0.028; this.sprinkle(); }
    for (const s of this.dust) {
      const q = s.userData;
      if (q.life <= 0) { s.visible = false; continue; }
      q.life -= dt / 0.75;
      s.position.addScaledVector(q.v, dt);
      s.material.opacity = Math.max(0, q.life) * (0.55 + 0.45 * Math.sin(t * 31 + q.ph));
    }
  }
}
