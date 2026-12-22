// Input, the hero and the camera.
// Locomotion is one blend space on a shared foot phase (free: idles/sneak/walk/run/sprint,
// locked-on: guard/advance/backpedal/strafe), so nothing pops. Attacks, rolls, dodges and
// damage are full-body layers; sheathe/draw, shield and fidgets are upper-body overlays,
// so the legs keep walking underneath. Everything is weighted by hand each frame.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';
import { keysFor, padFor, padKindOf, setPadKind } from './binds.js';

const FPS = 24;
const SPD = { sneak: 1.15, walk: 1.9, run: 4.3, sprint: 6.6, lock: 2.8, block: 1.3 };
const STRIDE = { Walk: 0.62, Run: 1.15, Sprint: 1.65, Sneak: 0.42, LockFwd: 0.95, LockBack: 0.6, StrafeL: 0.58, StrafeR: 0.58,
  // the planted charge's waddles (attacks.py charge_walk): four times each foot's stroke, so a planted foot never slides
  ChargeFwd: 0.42, ChargeBack: 0.34, ChargeStrafeL: 0.32, ChargeStrafeR: 0.32 };
const CYC = Object.keys(STRIDE);
const IDLES = ['Idle', 'IdleRelaxed', 'SneakIdle', 'TiredIdle'];
const LOCO = [...IDLES, 'LockIdle', ...CYC];
const GRAV = 22, JUMP = 7.2, RADIUS = 0.28, STEP = 0.62;
// any standard 101-key (ANSI) or 102-key (ISO) board: keys are read by where they sit (e.code), not what's printed on
// them, so WASD is under the same fingers on QWERTY, AZERTY or QWERTZ; the ISO board's extra key (left of Z) sneaks
// like C; the numpad works the menus. What the browser would do with a key is keyguard.js's
export const UPPER = new Set(['chest', 'neck', 'head', 'upperarmL', 'forearmL', 'handL', 'upperarmR', 'forearmR', 'handR', 'cap1', 'cap2', 'cap3']);
// in the saddle: the right arm and the head only (the left hand keeps the reins)
export const RIDE_IDLE = new Set(['neck', 'head', 'upperarmR', 'forearmR', 'handR', 'cap1', 'cap2', 'cap3']);
// the head alone (the standing idle's look about, blended over the saddle); the whole upper body and the spine (holding on, urging)
export const HEAD_ONLY = new Set(['neck', 'head', 'cap1', 'cap2', 'cap3']);
export const RIDE_UPPER = new Set([...UPPER, 'spine']);
// poses a scene holds on him (a raise, a point, talking...): while a scene carries him along at a walk or more they keep
// to his upper body and his legs walk underneath (applyWeights), so he never slides in a held pose
const SPLIT = new Set(['Raise', 'Point', 'Talk', 'Talk2', 'TalkOpen', 'Wave', 'Cheer', 'Nod', 'ArmsCrossed', 'ArmsFolded', 'Drink', 'Toast', 'ToastLow',
  'Draw', 'Sheathe', 'LeverPull', 'CheckSword', 'LookAround', 'Surprised', 'Taunt', 'Resolve', 'Stretch', 'AdjustCap', 'ShiftWeight', 'Idle', 'IdleRelaxed', 'TiredIdle']);
const FIDGETS = ['LookAround', 'AdjustCap', 'Stretch', 'ShiftWeight', 'CheckSword'];

export const STRINGS = {
  ground: ['Slash', 'Backhand', 'Rising', 'Overhead', 'SpinSlash', 'SpinFinale'],   // (the leaping Finisher is the running kick hold's now)
  run: ['DashStab', 'TwinCut', 'SpinCut', 'LeapChop', 'LungeThrust'],
  air: ['AirSlash', 'AirFlip', 'JumpSpin'],
  tech: ['Kick', 'Pommel', 'Roundhouse', 'Crescent', 'ShoulderBash', 'Uppercut'],
  fist: ['Jab', 'Cross', 'Hook'],   // X with the bow or the Chainshot out
  jar: ['Hook', 'Cross'],           // an empty jar swung in the sword hand
};
const FIST = new Set(['Jab', 'Cross', 'Hook']);
const TECH = new Set([...STRINGS.tech, ...FIST, 'ShieldBash', 'Earthbreaker', 'FlipKick', 'SlideKick', 'PowerSlide', 'DiveKick', 'HurricaneKick', 'CannonRoll']);
const BLADE = new Set(['Crescent', 'Uppercut']);   // technique moves that still swing the blade (they cut like it)
// the hammer's X string: 1, the overhead smash (lands when the haft points straight out, 0.25 s in); 2, pressed again
// as it lands, the leaping slam (the Finisher's leap, landing on its frame ~10.4 of 22): further, wider, heavier
const POUND = {
  1: { clip: 'Overhead', ts: 0.78, hitAt: 0.25, reach: 1.0, k: 1 },
  2: { clip: 'Finisher', ts: 0.9, hitFrac: 9.4 / 21, reach: 1.25, k: 1.35, lunge: 3.2 },
};
// hold the button, release in context (the kick held at a run lets go into the leaping slam with its splash ring; the
// slide that was there is sneak pressed at a sprint now, the powerslide)
const CHARGED = {
  sword: { ground: 'Whirlwind', ground2: 'Tempest', run: 'DashCyclone', air: 'SkyCyclone', lock: 'PiercingStar', sneak: 'Ambush', roll: 'RollRiser' },
  tech: { ground: 'Earthbreaker', ground2: 'FlipKick', run: 'Finisher', air: 'DiveKick', lock: 'HurricaneKick', sneak: 'Earthbreaker', roll: 'CannonRoll' },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => (Number.isFinite(a) ? a - Math.PI * 2 * Math.round(a / (Math.PI * 2)) : 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const B2T = (v) => V(v.x, v.z, -v.y);   // Blender Z-up -> glTF Y-up
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
// the ocarina at the lips (head-bone space, metres): forward/up/side of the lips from the head bone, the body's axis
// (right, forward, up), the mouthpiece tip's distance from the model's centre (model units), the two grips in the
// model's own space (near the mouth, far end), and how far the wrists sit back from and below the grips
export const MOUTH = { fwd: 0.163, up: 0.008, side: 0.0, ax: [0.8, 0.5, -0.2], tip: 0.13,
  near: [-0.03, 0.0, 0.035], far: [0.07, 0.0, 0.035], back: 0.035, below: 0.022, tapUp: 0.016, tapIn: 0.008, tapTilt: 0.35 };

// ---------------------------------------------------------------- input
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0;
    this.padPrev = [];
    // what the player is using right now (keyboard and mouse, or a pad): prompts show only those buttons
    this.device = 'kb';
    this.onDevice = null;
    // touch (touch.js): the on-screen stick, and buttons that press the same keys a keyboard would
    this.stick = { x: 0, y: 0 };
    this.lastTouch = -1e9;
    const real = () => performance.now() - this.lastTouch > 1000;   // (phones send a pretend mouse after every tap)
    addEventListener('touchstart', () => { this.lastTouch = performance.now(); this.setDevice('touch'); }, { capture: true, passive: true });
    addEventListener('mousedown', () => { if (real()) this.setDevice('kb'); });
    addEventListener('mousemove', (e) => { if (real() && Math.abs(e.movementX) + Math.abs(e.movementY) > 8) this.setDevice('kb'); });
    // the remap menu waiting for a key: this.capture(device, code) gets the next key or mouse button (null: Esc, cancel)
    this.capture = null;
    addEventListener('keydown', (e) => {
      if (this.capture) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) { this.setDevice('kb'); this.capture('kb', e.code === 'Escape' ? null : e.code); }
        return;
      }
      this.setDevice('kb');
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.clear(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.keys.clear(); this.mouse.clear(); } });   // (no key stuck down after alt-tab)
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) { this.mdx += e.movementX; this.mdy += e.movementY; }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== canvas) return;
      e.preventDefault();
      this.mouse.add(e.button);
      this.pressed.add('Mouse' + e.button);
    });
    addEventListener('mouseup', (e) => this.mouse.delete(e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // a mouse button for the remap: taken before the menu sees it, and the click (or menu) it would make swallowed
    addEventListener('mousedown', (e) => {
      if (!this.capture || !real()) return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.eatUntil = performance.now() + 800;
      this.capture('kb', 'Mouse' + e.button);
    }, true);
    for (const ev of ['click', 'contextmenu', 'auxclick', 'mouseup']) {
      addEventListener(ev, (e) => { if (performance.now() < (this.eatUntil || 0)) { e.preventDefault(); e.stopImmediatePropagation(); if (ev !== 'mouseup') this.eatUntil = 0; } }, true);
    }
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
  }

  // an on-screen button: down presses the key (once) and holds it, up lets go
  touchKey(code, down) {
    if (down) { if (!this.keys.has(code)) this.pressed.add(code); this.keys.add(code); } else this.keys.delete(code);
  }

  setDevice(d) {
    if (this.device === d) return;
    this.device = d;
    if (d !== 'pad') this.stopRumble();   // keyboard and mouse now: the pad goes quiet
    this.onDevice?.(d);
  }

  // every connected pad (Windows can list a virtual one first); the one in use is the one that last moved
  pads() { return navigator.getGamepads ? [...navigator.getGamepads()].filter((g) => g && g.connected) : []; }

  // rumble on the pad in use, and only while the pad is what's being played with. Stronger effects win over weaker
  // ones still running. weak/strong 0..1 (the light and heavy motors), ms long.
  rumble(weak, strong = 0, ms = 100) {
    if (this.device !== 'pad' || this.rumbleOff) return;
    const gp = this.pads().find((g) => g.index === this.padIdx);
    if (!gp) return;
    const now = performance.now(), lv = weak + strong;
    if (now < (this.rumbleUntil || 0) && lv < (this.rumbleLv || 0)) return;
    this.rumbleUntil = now + ms; this.rumbleLv = lv;
    const w = clamp(weak, 0, 1), s = clamp(strong, 0, 1);
    const act = gp.vibrationActuator;
    if (act?.playEffect) act.playEffect(act.effects?.includes?.('dual-rumble') === false ? act.effects[0] : 'dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: w, strongMagnitude: s }).catch(() => {});
    else gp.hapticActuators?.[0]?.pulse?.(Math.max(w, s), ms);   // (older Firefox)
  }

  stopRumble() {
    this.rumbleUntil = 0; this.rumbleLv = 0;
    for (const g of this.pads()) { try { g.vibrationActuator?.reset?.(); } catch { /* not supported */ } }
  }

  // an on-screen button that does an action (touch.js): down presses it (once) and holds it, up lets go
  touchAction(id, down) {
    this.tHeld ||= new Set(); this.tPressed ||= new Set();
    if (down) { if (!this.tHeld.has(id)) this.tPressed.add(id); this.tHeld.add(id); } else this.tHeld.delete(id);
  }

  poll() {
    const k = this.keys, p = this.pressed, m = this.mouse, tH = (this.tHeld ||= new Set()), tP = (this.tPressed ||= new Set()), capturing = !!this.capture;
    // an action is down on any of its keys (or mouse buttons, or its touch button): the layout is binds.js
    const isDown = (c) => (c.startsWith('Mouse') ? m.has(+c.slice(5)) : k.has(c));
    const held = (id) => tH.has(id) || keysFor(id).some(isDown), hit = (id) => tP.has(id) || keysFor(id).some((c) => p.has(c));
    let ix = 0, iy = 0;
    if (held('fwd')) iy += 1;
    if (held('back')) iy -= 1;
    if (held('right')) ix += 1;
    if (held('left')) ix -= 1;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) { ix /= mag; iy /= mag; }
    const out = {
      ix, iy,
      jump: hit('jump'), jumpHeld: held('jump'),
      roll: hit('roll'), rollHeld: held('roll'),
      sneak: held('sneak'),
      sword: hit('sword'), swordHeld: held('sword'),
      tech: hit('tech'), techHeld: held('tech'),
      lockHeld: held('lock'), lockPressed: hit('lock'),
      use: hit('use'), useHeld: held('use'), pause: p.has('Escape') || hit('pause'), wheelHeld: held('wheel'),
      left: hit('left') || p.has('ArrowLeft') || p.has('Numpad4'), right: hit('right') || p.has('ArrowRight') || p.has('Numpad6'),
      confirm: p.has('Enter') || p.has('NumpadEnter') || p.has('Numpad5'), again: p.has('KeyR'), load: p.has('KeyL'), drink: hit('drink'), tip: hit('tip'),
      boots: hit('boots'), light: hit('light'), ocarina: hit('ocarina'), map: hit('map'),
      up: p.has('ArrowUp') || hit('fwd') || p.has('Numpad8'), down: p.has('ArrowDown') || hit('back') || p.has('Numpad2'), back: p.has('Escape') || p.has('Backspace') || p.has('NumpadDecimal'),
      camX: this.mdx * 0.0028, camY: this.mdy * 0.0022,
      camKeys: (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0),
      camKeysY: (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0),
      padCamX: 0, padCamY: 0, wheel: this.wheel,
    };
    out.any = mag > 0 || k.size > 0 || m.size > 0 || p.size > 0 || tH.size > 0 || tP.size > 0 || this.mdx !== 0 || this.mdy !== 0;
    if (this.stick.x || this.stick.y) { out.ix = this.stick.x; out.iy = -this.stick.y; out.any = true; }   // (the touch stick)
    if (this.touchSprint) out.rollHeld = true;   // (a touch held on the open screen: sprint, never a roll)
    // (a pad counts as touched on a fresh press or a stick that moved: some pads rest an axis at -1)
    this.padAx ||= [];
    const pads = this.pads(), live = (g) => {
      const pb = this.padPrev[g.index] || [], pa = this.padAx[g.index];
      return g.buttons.some((x, i) => x.pressed && !pb[i]) || (pa && g.axes.some((a, i) => Math.abs(a - (pa[i] ?? a)) > 0.3));
    };
    for (const g of pads) if (live(g)) this.padIdx = g.index;
    const gp = pads.find((g) => g.index === this.padIdx) || pads.find((g) => g.mapping === 'standard') || pads[0];
    if (gp) {
      this.padIdx = gp.index;
      if (setPadKind(padKindOf(gp.id)) && this.device === 'pad') this.onDevice?.('pad');   // (another kind of pad: its button names everywhere)
      const prev = (this.padPrev[gp.index] ||= []);
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0);
      if (lx || ly) { out.ix = lx; out.iy = -ly; }
      out.padCamX = dz(gp.axes[2] || 0);
      out.padCamY = dz(gp.axes[3] || 0);
      const b = (i) => !!gp.buttons[i]?.pressed, edge = (i) => b(i) && !prev[i];
      // the remap menu waiting for a button: the next fresh press is it (Start cancels)
      if (this.capture) for (let i = 0; i < gp.buttons.length; i++) if (edge(i)) { this.capture('pad', i === 9 ? null : i); break; }
      // the layout (binds.js), by default: A use · B roll/sprint · X sword (fists with the bow, the jar in hand) · Y jump ·
      // LB/RB items · R3 sneak · L3 sprint (on until you slow) · LT lock/shield · RT kicks (sword out), the bow, the shield bash (sword away) · d-pad: up light,
      // down boots, left ocarina, right tip · Back map. Menus keep A, B, Start and the d-pad whatever the layout.
      const ph = (id) => padFor(id).some(b), pe = (id) => padFor(id).some(edge);
      out.use ||= pe('use'); out.useHeld ||= ph('use'); out.roll ||= pe('roll'); out.rollHeld ||= ph('roll');
      out.sword ||= pe('sword'); out.swordHeld ||= ph('sword'); out.jump ||= pe('jump'); out.jumpHeld ||= ph('jump');
      if (pe('sprint')) this.sprintOn = !this.sprintOn;
      if (Math.hypot(lx, ly) < 0.55) this.sprintOn = false;   // (slowed down or stopped: off)
      out.rollHeld ||= !!this.sprintOn;
      out.sneak ||= ph('sneak'); out.wheelHeld ||= ph('wheel'); out.lockHeld ||= ph('lock'); out.lockPressed ||= pe('lock'); out.tech ||= pe('tech'); out.techHeld ||= ph('tech');
      out.pause ||= edge(9); out.start = edge(9); out.confirm ||= edge(0) || edge(9); out.again ||= pe('jump'); out.back ||= edge(1);
      out.boots ||= pe('boots'); out.tip ||= pe('tip'); out.light ||= pe('light'); out.ocarina ||= pe('ocarina'); out.map ||= pe('map');
      // d-pad or stick steps through menus: once on the push, then again and again while held
      const now = performance.now(), held = { up: b(12) || ly < -0.6, down: b(13) || ly > 0.6, left: b(14) || lx < -0.6, right: b(15) || lx > 0.6 };
      this.rep ||= {};
      for (const d in held) {
        if (!held[d]) { this.rep[d] = 0; continue; }
        if (!this.rep[d]) { this.rep[d] = now + 380; out[d] = true; } else if (now >= this.rep[d]) { this.rep[d] = now + 110; out[d] = true; }
      }
      out.any ||= !!(lx || ly || out.padCamX || out.padCamY || gp.buttons.some((x) => x.pressed));
      if (gp.buttons.some((x) => x.pressed) || Math.abs(lx) > 0.4 || Math.abs(ly) > 0.4 || Math.abs(out.padCamX) > 0.4 || Math.abs(out.padCamY) > 0.4) this.setDevice('pad');
    }
    for (const g of pads) { this.padPrev[g.index] = g.buttons.map((x) => x.pressed); this.padAx[g.index] = [...g.axes]; }
    p.clear(); tP.clear();
    if (capturing) for (const f in out) if (typeof out[f] === 'boolean') out[f] = false; else if (typeof out[f] === 'number') out[f] = 0;   // (the press went to the remap)
    this.mdx = this.mdy = this.wheel = 0;
    return out;
  }
}

// ---------------------------------------------------------------- hero
export class Player {
  constructor(gltf, sfx, moves) {
    this.sfx = sfx;
    this.moves = moves;
    this.root = new THREE.Group();
    this.model = gltf.scene;
    this.root.add(this.model);
    const ALPHA = ['PS1 Fringe', 'PS1 Mask'], TWO = ['PS1 Fringe', 'PS1 Mask', 'PS1 Cap'];
    const cache = new Map();
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const src = o.material;
      if (!cache.has(src)) {
        if (src.map) {
          src.map.colorSpace = THREE.NoColorSpace;
          src.map.magFilter = src.map.minFilter = THREE.NearestFilter;
          src.map.generateMipmaps = false;
          src.map.needsUpdate = true;
        }
        cache.set(src, ps1Mat({
          map: src.map, color: src.map ? 0xffffff : src.color.clone().convertLinearToSRGB(),
          alphaTest: ALPHA.includes(src.name) ? 0.5 : 0,
          side: TWO.includes(src.name) ? THREE.DoubleSide : THREE.FrontSide,
          emissive: src.name === 'PS1 Gem',
        }));
      }
      o.material = cache.get(src);
    });

    // every clip plays all the time at weight 0; time and weight are set by hand each frame
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    this.clips = {};
    for (const c of gltf.animations) {
      const a = this.mixer.clipAction(c);
      a.setEffectiveWeight(0);
      a.play();
      this.actions[c.name] = a;
      this.clips[c.name] = c;
    }
    this.overlayCache = {};
    this.w = Object.fromEntries(LOCO.map((n) => [n, n === 'Idle' ? 1 : 0]));
    this.phase = 0;
    this.idleT = 0;
    this.layers = [];

    this.setupSockets();

    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10).rotateX(-Math.PI / 2),
      ps1Mat({ color: 0x000000, transparent: true, opacity: 0.45, fog: false }));
    this.blob.material.polygonOffset = true;
    this.blob.material.polygonOffsetFactor = -3;
    this.blob.renderOrder = 3;
    this.hasShield = true;

    this.pos = V(0, 0, 0);
    this.hv = V(0, 0, 0);
    this.ice = 0;   // (0..1: on ice your speed only changes slowly, and every move carries you on)
    this.vy = 0;
    this.facing = 0;
    this.grounded = true;
    this.state = 'free';
    this.stateT = 0;
    this.hearts = this.maxHearts = 3;
    this.iframes = 0;
    this.dead = false;
    this.target = null;
    this.lockW = 0;
    this.combo = { step: -1, t: 0 };
    this.buf = null; this.bufT = 0; this.jbuf = 0; this.rbuf = 0; this.sbuf = 0;
    this.hold = { sword: 0, tech: 0 };
    this.chg = null;
    this.sneaking = false; this.airCount = 0; this.gravScale = 1;
    this.sprintT = 0; this.tiredT = 0; this.rollHeld = false;
    this.blocking = false;
    this.noInputT = 0; this.nextFidget = 6; this.fidget = null;
    this.look = { yaw: 0, pitch: 0, w: 0, glance: null, glanceT: 0 };
    this.inDir = { mx: 0, mz: 0, mag: 0 };
    this.hooks = {};
    this.t = 0;
    this.UPPER = UPPER;
    this.RIDE_IDLE = RIDE_IDLE; this.HEAD_ONLY = HEAD_ONLY; this.RIDE_UPPER = RIDE_UPPER;
    this.item = 'sword';
    this.aiming = false; this.aimT = 0; this.draw = 0; this.bowHeld = false;
    this.aimDir = V(0, 0, 1);
  }

  // ---------------------------------------------------------------- the goblin bow
  setupBow(scene, bow, arrow) {
    this.bowModel = bow;
    this.nock = arrow;
    bow.visible = arrow.visible = false;
    bow.scale.setScalar(1.15);
    scene.add(bow, arrow);
  }

  // the Chainshot (keep.glb): held in the right hand like the bow, aimed the same way
  setupChain(scene, gun) {
    this.chainModel = gun;
    gun.visible = false;
    scene.add(gun);
  }

  // the Quake Hammer (sky.glb): hung on the sword hand by the grip frame, handle along the blade line
  setupHammer(mesh) {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    const m = mesh.clone(true);
    m.scale.setScalar(0.68);   // (a heavier look in the hand; the chest's floating one is bigger still)
    m.rotation.y = Math.PI / 2 - 0.24;   // the mallet face (+X) comes down on the pound, square to the floor; the spike faces back
    g.add(m);
    g.visible = false;
    this.props.Hammer = g;
    this.sockets.hammerHand = { bone: this.handBone, M: this.gripM };
    this.attach('Hammer', 'hammerHand');
  }

  // hammer: X swings it overhead and the head lands in front with a quake; X again while it lands (press fast) leaps
  // into a second, heavier slam
  hammerInput(inp) {
    if (!inp.sword) return;
    if (this.state === 'pound') { if (this.poundStep === 1 && this.stateT > 0.06) this.poundNext = true; return; }
    if (!['free', 'land'].includes(this.state) || !this.grounded || this.live(this.sheathL)) return;
    this.startPound(1);
  }

  startPound(step) {
    this.state = 'pound';
    this.stateT = 0;
    this.pounded = false;
    this.poundStep = step;
    this.poundNext = false;
    this.endFidget();
    this.clearLayers(step === 1 ? 0.05 : 0.08);
    const P = POUND[step];
    this.poundL = this.layer(P.clip, { ts: P.ts, fadeIn: step === 1 ? 0.06 : 0.08 });
    // aim like a sword swing: the lock target, else the nearest foe roughly where you push
    const li = this.inDir, want = li.mag > 0.2 ? Math.atan2(li.mx, li.mz) : this.facing;
    const aim = this.target || this.enemies?.nearest(this.pos, 4.6, (e) => Math.abs(wrap(Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - want)) < 1.9);
    if (aim) this.faceTo(aim.pos.x, aim.pos.z, 99, 0);
    else if (li.mag > 0.2) this.facing = want;
    if (step === 1) this.hv.multiplyScalar(0.3);
    else this.hv.copy(this.F).multiplyScalar(P.lunge);   // (the leap carries you on into the second slam)
    this.sfx('whoosh', { rate: step === 1 ? 0.55 : 0.45, vol: step === 1 ? 1.1 : 1.25 });
  }

  updPound(dt) {
    const P = POUND[this.poundStep || 1], L = this.poundL;
    const hitAt = P.hitAt ?? ((L?.dur || 0.9) * P.hitFrac) / P.ts;
    this.decel(dt, this.poundStep === 2 && !this.pounded ? 2.5 : 10);
    if (!this.pounded && this.stateT >= hitAt) {
      this.pounded = true;
      this.hooks.pound?.(this.pos.clone().addScaledVector(this.F, P.reach), P.k);
    }
    if (this.poundNext && this.pounded && this.stateT > hitAt + 0.12) { this.startPound(2); return; }
    if (this.stateT >= (L?.dur || 1) / P.ts - 0.1 || (this.pounded && !this.poundNext && this.stateT > hitAt + 0.35 && (this.inDir.mag > 0.4 || this.jbuf > 0 || this.rbuf > 0))) this.toFree(0.15);
  }

  // hauled along the chain to `hang` (the Chainshot moves us; no gravity on the line)
  zip() {
    this.clearLayers(0.08);
    this.layer('Jump', { ts: 0.55, fadeIn: 0.08 });
    this.state = 'zip';
    this.stateT = 0;
    this.aiming = false;
    this.hv.set(0, 0, 0);
    this.vy = 0;
    this.grounded = false;
  }

  // off the line: a little hop onto the landing
  unzip(land) {
    this.toFree(0.1);
    this.hv.set((land.x - this.pos.x) * 2.4, 0, (land.z - this.pos.z) * 2.4);
    this.vy = 4.2;
    this.grounded = false;
  }

  setItem(it) {
    if (it !== 'sword') this.stowed = null;
    if (it === this.item) return;
    this.item = it;
    this.aiming = false;
    if (it === 'bow' || it === 'chain' || it === 'hammer' || it === 'jar') {
      if (this.sheathL) { this.endLayer(this.sheathL, 0.05); this.sheathL = null; }
      if (this.armed) this.setArmed(false);
      this.sfx('sheathe');
    }
    else { this.setArmed(true); this.hooks.draw?.(); }
  }

  // the bow: hold to draw, let go to loose. A weak pull just lets the string down (no spamming); a full
  // draw flies far and flat and hits hard. RT / K draws; with magic, X / J draws a fire arrow instead.
  // the Chainshot: hold to aim, let go to fire; a tap bites the ringed thing in front
  bowInput(inp, dt) {
    const chain = this.item === 'chain';
    const can = (this.state === 'free' || this.state === 'land') && !this.live(this.sheathL);
    this.bowCool = Math.max(0, (this.bowCool || 0) - dt);
    // the trigger (RT / K / right mouse) draws, the Chainshot too; X / J / left mouse is left for the fists.
    // Hold on past a full draw and, with the magic for it, the arrow catches fire: the bow's charge
    const held = inp.techHeld;
    if (!can) { this.aiming = false; this.bowHeld = false; this.aimT = 0; this.draw = 0; this.drawFire = false; return; }
    if (held && (this.bowHeld || this.bowCool <= 0)) {
      if (!this.bowHeld) { this.drawFire = false; this.aimT = 0; this.draw = 0; this.fullDrawn = false; this.fullT = 0; }
      this.bowHeld = true;
      this.aimT += dt;
      if (!this.aiming && this.aimT > (chain ? 0.14 : 0.05)) {
        this.aiming = true;
        this.sfx(chain ? 'lock' : 'bowdraw', { rate: chain ? 1.5 : 1 });
        this.endFidget();
      }
      if (this.aiming) this.draw = Math.min(1, this.draw + dt * (chain ? 4 : this.target ? 3.2 : 1.7));   // (locked on: a quicker draw)
      if (!chain && this.draw >= 1) {
        if (!this.fullDrawn) { this.fullDrawn = true; this.hooks.fullDraw?.(false); }
        this.fullT += dt;
        if (!this.drawFire && this.fullT > 0.55 && this.canFire?.()) { this.drawFire = true; this.hooks.ignite?.(); }
      }
    } else if (this.bowHeld) {
      this.bowHeld = false;
      if (chain) this.hooks.chain?.(1, !this.aiming);
      else if (this.draw >= 0.3) { this.hooks.shoot?.(this.draw, this.drawFire); this.bowCool = 0.3; }
      else if (this.target && this.aiming) { this.hooks.shoot?.(0.45, false); this.bowCool = 0.22; }   // (locked on, a tap: a snap shot at it)
      else if (this.aiming) this.sfx('bowdraw', { rate: 1.7, vol: 0.35 });   // let the string down
      this.aiming = false; this.aimT = 0; this.draw = 0;
    }
  }

  // point a bone so that its child sits along dir (world), blended by w
  pointBone(b, child, dir, w) {
    if (!b || !child) return;
    const bp = b.getWorldPosition(new THREE.Vector3()), cp = child.getWorldPosition(new THREE.Vector3());
    const cur = cp.sub(bp).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
    q.slerp(new THREE.Quaternion(), 1 - w);
    const wq = b.getWorldQuaternion(new THREE.Quaternion());
    const pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
    b.updateMatrixWorld(true);
  }

  poseBow() {
    if (this.props.Hammer) this.props.Hammer.visible = this.item === 'hammer' && !this.dead;
    if (this.chainModel) this.chainModel.visible = this.item === 'chain' && !this.dead;
    if (this.item === 'chain') { this.poseChain(); if (this.bowModel) this.bowModel.visible = this.nock.visible = false; return; }
    if (!this.bowModel) return;
    const on = this.item === 'bow' && !this.dead;
    this.bowModel.visible = on;
    this.nock.visible = on && this.aiming;
    if (!on) return;
    this.model.updateMatrixWorld(true);
    const B = (n) => this.bone(n);
    const F = this.aimDir.clone().normalize(), up = V(0, 1, 0), R = new THREE.Vector3().crossVectors(F, up).normalize();
    if (this.aiming) {
      const w = Math.min(1, this.draw * 4);
      // bow arm straight down the line; draw hand back to the cheek
      this.pointBone(B('upperarmR'), B('forearmR'), F.clone().addScaledVector(R, 0.08), w);
      this.pointBone(B('forearmR'), B('handR'), F, w);
      this.pointBone(B('upperarmL'), B('forearmL'), F.clone().multiplyScalar(-0.75 + 0.35 * (1 - this.draw)).addScaledVector(R, -0.55).addScaledVector(up, 0.12), w);
      this.pointBone(B('forearmL'), B('handL'), F.clone().multiplyScalar(0.7).addScaledVector(R, 0.62).addScaledVector(up, 0.05), w);
    }
    const hr = B('handR').getWorldPosition(new THREE.Vector3());
    this.bowModel.position.copy(hr);
    if (this.aiming) this.bowModel.lookAt(hr.clone().add(F));
    else { this.bowModel.rotation.set(0, this.facing, 0); this.bowModel.rotateZ(-0.35); this.bowModel.rotateX(0.5); }
    if (this.aiming) {
      const hl = B('handL').getWorldPosition(new THREE.Vector3());
      this.nock.position.copy(hl);
      this.nock.lookAt(hl.clone().add(F));
    }
  }

  // the Chainshot: right arm down the line, left hand under the barrel; held low when idle
  poseChain() {
    const g = this.chainModel;
    if (!g || !g.visible) return;
    this.model.updateMatrixWorld(true);
    const B = (n) => this.bone(n);
    const F = this.aimDir.clone().normalize(), up = V(0, 1, 0), R = new THREE.Vector3().crossVectors(F, up).normalize();
    const hold = this.aiming || this.chainHold;
    if (hold) {
      const w = this.chainHold ? 1 : Math.min(1, this.draw * 5);
      this.pointBone(B('upperarmR'), B('forearmR'), F.clone().addScaledVector(R, 0.06), w);
      this.pointBone(B('forearmR'), B('handR'), F, w);
      this.pointBone(B('upperarmL'), B('forearmL'), F.clone().multiplyScalar(0.5).addScaledVector(R, 0.5).addScaledVector(up, -0.3), w);
      this.pointBone(B('forearmL'), B('handL'), F.clone().addScaledVector(R, 0.45), w);
    }
    const hr = B('handR').getWorldPosition(new THREE.Vector3());
    g.position.copy(hr);
    if (hold) g.lookAt(hr.clone().add(F));
    else { g.rotation.set(0, this.facing, 0); g.rotateX(0.85); }
  }

  // ---------------------------------------------------------------- props on sockets
  setupSockets() {
    let skel = null;
    this.model.traverse((o) => { if (o.isSkinnedMesh && !skel) skel = o.skeleton; });
    const bone = (n) => skel.bones.find((b) => b.name.replace(/\W/g, '') === n);
    this.skel = skel;
    this.bone = bone;
    this.boneInv = (b) => skel.boneInverses[skel.bones.indexOf(b)];
    this.headBone = bone('head');
    this.handBone = bone('handL');
    const frame = (o, ex, ey, ez) => new THREE.Matrix4().makeBasis(B2T(ex), B2T(ey), B2T(ez)).setPosition(B2T(o));
    // where the sword sits in the hand (rest pose, Blender space)
    const d = V(-0.30, -0.62, -0.42).normalize(), hand = V(0.228, -0.048, 0.432);
    const sx = d.clone().cross(V(0, 0, 1)).normalize(), sz = sx.clone().cross(d);
    const Gs = frame(hand.clone().addScaledVector(d, 0.045), sx, d, sz);
    this.gripM = Gs;   // the hand's grip frame (rest pose): handle along +Y
    // scabbard on the back: hilt over the left shoulder, blade down to the right hip, behind the shield
    const by = V(-0.45, 0, -0.89).normalize(), bz = V(0, 1, 0), bx = by.clone().cross(bz);
    const backM = frame(V(0.12, 0.175, 0.84), bx, by, bz).multiply(Gs.clone().invert());
    // shield: on the back (rest) or raised in front of the chest
    const sy = V(0, 0.12, 1).normalize(), sxx = V(-1, 0, 0);
    const Gsh = frame(V(0, 0.228, 0.62), sxx, sy, sxx.clone().cross(sy));
    this.shieldRestInv = Gsh.clone().invert();
    const fy = V(0, -0.12, 1).normalize(), fx = V(1, 0, 0);
    const frontM = frame(V(0.0, -0.27, 0.64), fx, fy, fx.clone().cross(fy)).multiply(Gsh.clone().invert());
    const I = new THREE.Matrix4();
    this.sockets = {
      swordHand: { bone: this.handBone, M: I }, swordBack: { bone: bone('chest'), M: backM },
      shieldBack: { bone: bone('chest'), M: I }, shieldFront: { bone: bone('chest'), M: frontM },
      legendHand: { bone: this.handBone, M: I },
    };
    // skinned props become rigid meshes we can hang on any bone
    this.props = {};
    for (const name of ['Sword', 'Shield', 'LegendSword']) {
      const src = this.model.getObjectByName(name);
      if (!src) continue;
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      src.traverse((o) => { if (o.isSkinnedMesh) { const m = new THREE.Mesh(o.geometry, o.material); m.frustumCulled = false; g.add(m); } });
      src.removeFromParent();
      this.props[name] = g;
    }
    this.sword = this.props.Sword;
    this.legend = this.props.LegendSword;
    this.attach('Sword', 'swordHand');
    this.attach('Shield', 'shieldBack');
    if (this.legend) { this.attach('LegendSword', 'legendHand'); this.legend.visible = false; }
    this.armed = true;
    const inv = this.boneInv(this.handBone);
    this.bladeBase = B2T(hand.clone().addScaledVector(d, 0.07)).applyMatrix4(inv);
    this.bladeTip = B2T(hand.clone().addScaledVector(d, 0.39)).applyMatrix4(inv);
    this.legendTip = B2T(hand.clone().addScaledVector(d, 0.56)).applyMatrix4(inv);   // the sword from the stone is longer
  }

  attach(prop, socket) {
    const g = this.props[prop], s = this.sockets[socket];
    if (!g || !s?.bone) return;
    (this.hung ||= {})[prop] = socket;
    s.bone.add(g);
    g.matrix.copy(this.boneInv(s.bone)).multiply(s.M);
    g.matrixWorldNeedsUpdate = true;
  }

  // after any scene or talk: no guard or bash left hanging, the shield on his back, the sword away. A scene that hands
  // him something to hold says so (keepArmed: the sword from the stone; G.newItem: the pick-up rule), and that wins
  afterScene(keepArmed = false) {
    if (this.blockL) { this.endLayer(this.blockL, 0.1); this.blockL = null; }
    this.blocking = false; this.blockKind = null; this.shieldMode = null; this.shieldHeld = false; this.shieldOut = false;
    if (this.mv?.name === 'ShieldBash') this.mv = null;
    if (this.hasShield) this.attach('Shield', 'shieldBack');
    if (this.armed && !keepArmed) this.setArmed(false);
  }

  setArmed(a) {
    this.armed = a;
    this.attach(this.bladeName || 'Sword', a ? 'swordHand' : 'swordBack');
  }

  // the sword from the stone replaces the old blade for good
  equipLegend() {
    if (!this.legend) return;
    this.sword.visible = false;
    this.bladeName = 'LegendSword';
    this.legend.visible = true;
    this.setArmed(this.armed);
  }

  get F() { return V(Math.sin(this.facing), 0, Math.cos(this.facing)); }
  get R() { return V(-Math.cos(this.facing), 0, Math.sin(this.facing)); }
  get speed() { return Math.hypot(this.hv.x, this.hv.z); }
  get sprinting() { return this.state === 'free' && this.grounded && this.speed > SPD.run + 0.6; }

  spawn(p, facing) {
    this.pos.copy(p);
    // never put down inside something: a step or a ledge under a metre over the feet, stand on it; then out of any wall
    // (a door's spot that sat in a stair left the hero stuck in it, the camera with him, till a jump)
    const w = this.world;
    if (w) {
      const g = w.ground(this.pos.x, this.pos.z, this.pos.y + 1.0);
      if (g > this.pos.y + 0.02 && g - this.pos.y < 1.0) this.pos.y = g;
      w.resolve(this.pos, RADIUS, this.pos.y, 1.5);
    }
    this.facing = facing;
    this.hv.set(0, 0, 0);
    this.vy = 0;
    this.endPos?.copy(this.pos); this.scriptSp = 0; this.carryW = 0; this.carryD = 0;   // (put down, not walked there: no legs for it)
    this.sync();
  }

  // ---------------------------------------------------------------- layers and overlays
  overlay(name, mask) {
    const key = name + (mask ? ':u' : ':a');
    if (this.overlayCache[key]) return this.overlayCache[key];
    const clip = this.clips[name], items = [];
    for (const tr of clip.tracks) {
      const dot = tr.name.lastIndexOf('.'), node = tr.name.slice(0, dot), prop = tr.name.slice(dot + 1);
      if (mask && !mask.has(node)) continue;
      const obj = this.model.getObjectByName(node);
      if (obj && (prop === 'quaternion' || prop === 'position')) items.push({ obj, prop, interp: tr.createInterpolant() });
    }
    return (this.overlayCache[key] = items);
  }

  layer(name, { ts = 1, fadeIn = 0.06, t0 = 0, loop = false, auto = false, mask = null, keep = false } = {}) {
    const a = this.actions[name];
    if (!a) return null;
    const kind = mask ? 'ov' : 'full';
    this.layers = this.layers.filter((L) => !(L.name === name && L.kind === kind));
    if (!keep) for (const L of this.layers) if (L.kind === kind && L.state !== 'out') { L.state = 'out'; L.fadeOut = Math.max(0.04, fadeIn); }
    const L = { name, a, t: t0, ts, w: 0, fadeIn, state: 'in', loop, auto, kind, dur: a.getClip().duration, ov: mask ? this.overlay(name, mask) : null };
    this.layers.push(L);
    return L;
  }

  endLayer(L, fade = 0.15) { if (L && L.state !== 'out') { L.state = 'out'; L.fadeOut = fade; } }
  clearLayers(fade = 0.08) { for (const L of this.layers) this.endLayer(L, fade); this.fidget = null; this.sheathL = null; this.chg = null; }
  clearFull(fade = 0.08) { for (const L of this.layers) if (L.kind === 'full') this.endLayer(L, fade); }
  live(L) { return L && this.layers.includes(L) && L.state !== 'out'; }

  updateLayers(dt) {
    for (const L of this.layers) {
      L.t += dt * L.ts;
      if (L.loop) L.t %= L.dur; else if (L.t > L.dur) L.t = L.dur;
      if (L.auto && L.t >= L.dur && L.state !== 'out') this.endLayer(L, 0.2);
      if (L.state === 'in') { L.w += dt / L.fadeIn; if (L.w >= 1) { L.w = 1; L.state = 'hold'; } }
      else if (L.state === 'out') L.w -= dt / L.fadeOut;
    }
    for (const L of this.layers) if (L.w <= 0 && L.state === 'out' && L.kind === 'full') L.a.setEffectiveWeight(0);
    this.layers = this.layers.filter((L) => !(L.w <= 0 && L.state === 'out'));
  }

  // ---------------------------------------------------------------- locomotion blend space
  idleKind() {
    if (this.sneaking && !this.target) return 'SneakIdle';
    if (this.tiredT > 0 || this.hearts <= 1) return 'TiredIdle';
    return this.armed ? 'Idle' : 'IdleRelaxed';
  }

  // a scene that moves the hero itself (its tick sets pos; no input): how fast and which way he was carried since his
  // last update, so his legs keep that pace instead of gliding. More than 0.6 m in a frame is a cut, not a walk
  carried(dt, inp) { this.carryOn = !inp && dt > 0 && (this.state === 'free' || this.state === 'cine'); }
  // (measured after his physics, frame end to frame end: what he really moved. A scene's push that a wall or a body
  // undoes is no movement at all, so he never runs on the spot against someone)
  carriedPace(dt) {
    const e = this.endPos;
    let v = 0, dx = 0, dz = 0;
    if (this.carryOn && e) { dx = this.pos.x - e.x; dz = this.pos.z - e.z; v = Math.hypot(dx, dz) / dt; }
    if (v * dt > 0.6) { this.scriptSp = 0; this.carryW = 0; this.carryD = 0; return; }   // (in game time: slowed down, the stride still matches the ground)
    // a nudge is not a step: legs only once he's been carried ~10 cm lately (a leaky sum of the ground covered, so a walk
    // gets them in a few frames); a scene's small corrections slide him those centimetres instead of shuffling his feet
    this.carryD = (this.carryD || 0) * Math.exp(-dt * 2) + v * dt;
    const step = this.carryD > 0.1 ? v : 0;
    this.scriptSp = (this.scriptSp || 0) + (step - (this.scriptSp || 0)) * (1 - Math.exp(-dt * 12));
    this.carryW = (this.carryW || 0) + ((this.scriptSp > 0.6 ? 1 : 0) - (this.carryW || 0)) * (1 - Math.exp(-dt * 10));   // (how far held poses give his legs over)
    if (v > 0.05) (this.scriptDir ||= V(0, 0, 1)).set(dx, 0, dz).normalize();
  }

  updateLoco(dt) {
    if (dt > 0) this.carriedPace(dt);
    const scr = (this.scriptSp || 0) > 0.08 && this.speed < 0.3, sp = scr ? this.scriptSp : this.speed, T = Object.fromEntries(LOCO.map((n) => [n, 0]));
    const hv = scr ? this.scriptDir.clone().multiplyScalar(sp) : this.hv, sideways = scr && this.scriptDir.dot(this.F) < 0.6;   // (carried sideways or back: the strafes and the backstep)
    (this.endPos ||= this.pos.clone()).copy(this.pos);
    const lockLike = this.target || this.lockMode || sideways || (this.blocking && this.shieldMode !== 'run') ? 1 : 0;   // (running behind the shield: plain running)
    this.lockW += (lockLike - this.lockW) * (1 - Math.exp(-dt * 10));
    // the planted charge (held sword or kick, standing or locked on): his legs are the charge waddles, split by the way
    // he's going against the way he faces. Standing still the full-body ChargeStand pose covers them; it gives way to the
    // waddle as he gets moving (applyWeights: its layer's mul), so the feet step instead of gliding under the held pose
    const chg = this.state === 'charge' && this.grounded ? 1 : 0, ke = 1 - Math.exp(-dt * 12);
    this.chgW = (this.chgW || 0) + (chg - (this.chgW || 0)) * ke;
    this.chgMv = (this.chgMv || 0) + (sm(0.05, 0.45, sp) - (this.chgMv || 0)) * ke;
    if (this.chg?.L && this.chg.L.kind === 'full') this.chg.L.mul = 1 - this.chgMv;
    const cw = this.chgW, fw = (1 - this.lockW) * (1 - cw), lw = this.lockW * (1 - cw), idle = this.idleKind();
    if (cw > 0) {
      const f = hv.dot(this.F), s = hv.dot(this.R), a = Math.abs(f) + Math.abs(s);
      if (a > 1e-3) {
        T.ChargeFwd += cw * Math.max(0, f) / a; T.ChargeBack += cw * Math.max(0, -f) / a;
        T.ChargeStrafeR += cw * Math.max(0, s) / a; T.ChargeStrafeL += cw * Math.max(0, -s) / a;
      } else T.ChargeFwd += cw;
    }
    if (fw > 0) {
      if (this.sneaking && !this.target) { const s = sm(0.05, 0.7, sp); T.Sneak += s * fw; T.SneakIdle += (1 - s) * fw; }
      else {
        const pts = [0, SPD.walk, SPD.run, SPD.sprint], names = [idle, 'Walk', 'Run', 'Sprint'];
        if (sp <= 0.05) T[idle] += fw;
        else if (sp >= pts[3]) T.Sprint += fw;
        else for (let i = 0; i < 3; i++) if (sp <= pts[i + 1]) {
          const t = sm(0, 1, (sp - pts[i]) / (pts[i + 1] - pts[i]));
          T[names[i]] += (1 - t) * fw; T[names[i + 1]] += t * fw; break;
        }
      }
    }
    if (lw > 0) {
      const F = this.F, R = this.R, f = hv.dot(F), s = hv.dot(R), mv = sm(0.05, 1.0, sp);
      T.LockIdle += (1 - mv) * lw;
      const a = Math.abs(f) + Math.abs(s);
      if (a > 1e-3) {
        T.LockFwd += mv * lw * Math.max(0, f) / a; T.LockBack += mv * lw * Math.max(0, -f) / a;
        T.StrafeR += mv * lw * Math.max(0, s) / a; T.StrafeL += mv * lw * Math.max(0, -s) / a;
      } else T.LockIdle += mv * lw;
    }
    const k = 1 - Math.exp(-dt * 11);
    for (const n of LOCO) this.w[n] += (T[n] - this.w[n]) * k;
    let ws = 0, st = 0;
    for (const n of CYC) { ws += this.w[n]; st += this.w[n] * STRIDE[n]; }
    const stride = ws > 0.01 ? st / ws : 1;
    this.phase = (this.phase + dt * Math.min(sp / stride, 4.5)) % 1;
    this.idleT += dt;
  }

  applyWeights() {
    let ow = 0;
    const cw = this.carryW || 0, part = (L) => (cw > 0.001 && SPLIT.has(L.name) ? 1 - cw : 1) * (L.mul ?? 1);   // (carried: a held pose's legs give way; mul: the planted charge walking)
    for (const L of this.layers) if (L.kind === 'full') ow += Math.max(0, L.w) * part(L);
    const scale = ow > 1 ? 1 / ow : 1, lw = Math.max(0, 1 - ow);
    for (const n of LOCO) {
      const a = this.actions[n];
      if (!a) continue;
      const dur = a.getClip().duration;
      a.time = CYC.includes(n) ? this.phase * dur : this.idleT % dur;
      a.setEffectiveWeight(this.w[n] * lw);
    }
    for (const L of this.layers) if (L.kind === 'full') { L.a.time = Math.min(L.t, L.dur - 1e-4); L.a.setEffectiveWeight(Math.max(0, L.w) * part(L) * scale); }
    // three's mixer only writes a bone when its mixed value changes. On frames where a clip holds still it
    // leaves last frame's bone as is, head turn and overlays included, and the head look then went on twice
    // (the head twitch every second or so). Put back what the mixer last wrote first, so nothing piles up.
    if (this.mixSnap) for (const [b, q, p] of this.mixSnap) { b.quaternion.copy(q); b.position.copy(p); }
    this.mixer.update(0);
    if (!this.mixSnap) this.mixSnap = this.skel.bones.map((b) => [b, b.quaternion.clone(), b.position.clone()]);
    else for (const [b, q, p] of this.mixSnap) { q.copy(b.quaternion); p.copy(b.position); }
    // upper-body overlays on top of whatever the legs are doing (and a held pose, carried: its upper body only)
    for (const L of this.layers) {
      const split = L.kind === 'full' && cw > 0.001 && SPLIT.has(L.name);
      if ((L.kind !== 'ov' && !split) || L.w <= 0) continue;
      const t = Math.min(L.t, L.dur - 1e-4), w = Math.min(1, L.w) * (split ? cw : 1);
      for (const it of split ? this.overlay(L.name, UPPER) : L.ov) {
        const v = it.interp.evaluate(t);
        if (it.prop === 'quaternion') it.obj.quaternion.slerp(_q.fromArray(v), w);
        else it.obj.position.lerp(_v.fromArray(v), w);
      }
    }
  }

  // procedural head turn toward something interesting
  updateLook(dt) {
    const L = this.look, hb = this.headBone;
    if (!hb) return;
    let p = null;
    const fidgetLooking = this.fidget && this.live(this.fidget) && this.fidget.name === 'LookAround';
    // only look around when planted; never while airborne, charging, attacking, flipping or rolling
    const calm = this.state === 'free' && this.grounded && !fidgetLooking && !this.chg && !this.aiming;
    if (!calm) {   // let go fast: a leftover head turn on a spinning body is what twitched
      L.w *= Math.exp(-dt * 30);
      if (L.w < 0.01) { L.w = 0; L.yaw = L.pitch = 0; return; }
    }
    if (calm) {
      if (this.target) p = this.target.center;
      else {
        const e = this.enemies?.nearest(this.pos, 9, (o, d) => d > 1.6);
        if (e) p = e.center;
        else if (this.speed < 0.3 && this.noInputT > 2.5) {
          L.glanceT -= dt;
          if (L.glanceT <= 0) {
            L.glanceT = 1.8 + Math.random() * 2.5;
            const a = this.facing + (Math.random() - 0.5) * 2.2;
            L.glance = this.pos.clone().add(V(Math.sin(a) * 5, 0.8 + Math.random() * 1.4, Math.cos(a) * 5));
          }
          p = L.glance;
        }
      }
    }
    let yaw = 0, pitch = 0, wt = 0;
    if (p) {
      const dx = p.x - this.pos.x, dy = p.y - (this.pos.y + 1.0), dz = p.z - this.pos.z, hd = Math.hypot(dx, dz);
      if (hd > 1.2) {
        yaw = clamp(wrap(Math.atan2(dx, dz) - this.facing), -1.1, 1.1);
        pitch = clamp(Math.atan2(dy, hd), -0.45, 0.4);
        wt = 1;
      }
    }
    const k = 1 - Math.exp(-dt * 6), mx = dt * 3.5;   // eased and rate-limited
    L.yaw += clamp((yaw - L.yaw) * k, -mx, mx);
    L.pitch += clamp((pitch - L.pitch) * k, -mx, mx);
    L.w += (wt - L.w) * (1 - Math.exp(-dt * 4));
    if (L.w < 0.01) return;
    this.model.updateMatrixWorld(true);
    const parentQ = hb.parent.getWorldQuaternion(_q2);
    const up = V(0, 1, 0), right = this.R;
    const qw = new THREE.Quaternion().setFromAxisAngle(up, L.yaw * L.w).multiply(new THREE.Quaternion().setFromAxisAngle(right, L.pitch * L.w * 0.8));
    const local = parentQ.clone().invert().multiply(qw).multiply(parentQ);
    hb.quaternion.premultiply(local);
  }

  // ---------------------------------------------------------------- held to the lips (the ocarina)
  // The mouthpiece sits at the lips, the body runs out to the right and a touch forward, holes up; both hands cradle
  // it from below (two-bone IK per arm, elbows down and out) and the hands turn toward what they hold.
  holdAtMouth(obj) { this.mouthHold = obj; this.mouthTap = [0, 0]; }

  poseMouthHold() {
    const oc = this.mouthHold, hb = this.headBone;
    if (!oc || !hb) return;
    this.model.updateMatrixWorld(true);
    const F = this.F, Rt = this.R, up = V(0, 1, 0), h = hb.getWorldPosition(V(0, 0, 0)), M = MOUTH;
    const lips = h.clone().addScaledVector(F, M.fwd).addScaledVector(up, M.up).addScaledVector(Rt, M.side);
    const ax = Rt.clone().multiplyScalar(M.ax[0]).addScaledVector(F, M.ax[1]).addScaledVector(up, M.ax[2]).normalize();
    const yv = up.clone().addScaledVector(ax, -up.dot(ax)).normalize(), zv = new THREE.Vector3().crossVectors(ax, yv);
    oc.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, yv, zv));
    oc.position.copy(lips).addScaledVector(ax, M.tip * oc.scale.x);
    oc.updateMatrixWorld(true);
    for (const s of ['L', 'R']) {
      const ua = this.bone('upperarm' + s), fa = this.bone('forearm' + s), hd = this.bone('hand' + s);
      if (!ua || !fa || !hd) continue;
      const right = ua.getWorldPosition(V(0, 0, 0)).sub(this.pos).dot(Rt) > 0;   // the arm on the right holds the far end
      const grip = oc.localToWorld(V(...(right ? M.far : M.near))), tap = this.mouthTap?.[right ? 1 : 0] || 0;   // (a finger press: the hand rises onto the holes)
      const wrist = grip.clone().addScaledVector(zv, M.back - tap * M.tapIn).addScaledVector(up, -M.below + tap * M.tapUp);
      const pole = up.clone().multiplyScalar(-1).addScaledVector(Rt, right ? 0.8 : -0.8).addScaledVector(F, -0.3);
      this.reach(ua, fa, hd, wrist, pole);
      // turn the hand from the wrist toward the grip
      const wq = hd.getWorldQuaternion(new THREE.Quaternion()), dir = V(0, 1, 0).applyQuaternion(wq);
      const dq = new THREE.Quaternion().setFromUnitVectors(dir, grip.clone().sub(hd.getWorldPosition(V(0, 0, 0))).normalize());
      const pq = hd.parent.getWorldQuaternion(new THREE.Quaternion());
      hd.quaternion.copy(pq.invert().multiply(dq.multiply(wq)));
      if (tap) hd.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), tap * M.tapTilt));
      hd.updateMatrixWorld(true);
    }
  }

  // two-bone IK: the upper arm and forearm turn so the wrist reaches T, the elbow bending toward `pole`
  reach(ua, fa, hd, T, pole) {
    const rot = (b, from, to) => {
      const wq = b.getWorldQuaternion(new THREE.Quaternion());
      const dq = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
      const pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
      b.quaternion.copy(pq.invert().multiply(dq.multiply(wq)));
      b.updateMatrixWorld(true);
    };
    const S = ua.getWorldPosition(V(0, 0, 0)), E = fa.getWorldPosition(V(0, 0, 0)), W = hd.getWorldPosition(V(0, 0, 0));
    const a = S.distanceTo(E), b = E.distanceTo(W), toT = T.clone().sub(S), d = clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const dir = toT.normalize(), cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const u = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const E2 = S.clone().addScaledVector(dir, a * cosA).addScaledVector(u, a * sinA);
    rot(ua, E.clone().sub(S), E2.clone().sub(S));
    const E3 = fa.getWorldPosition(V(0, 0, 0)), W3 = hd.getWorldPosition(V(0, 0, 0));
    rot(fa, W3.sub(E3), S.clone().addScaledVector(dir, d).sub(E3));
  }

  // ---------------------------------------------------------------- per frame
  update(dt, inp, camYaw, world, enemies) {
    this.t += dt;
    this.carried(dt, inp);
    this.stateT += dt;
    this.iframes = Math.max(0, this.iframes - dt);
    this.launchT = this.grounded ? 0 : Math.max(0, (this.launchT || 0) - dt);
    this.tiredT = Math.max(0, this.tiredT - dt);
    this.combo.t = Math.max(0, this.combo.t - dt);
    if (this.combo.t <= 0 && this.state !== 'attack') this.combo.step = -1;
    this.bufT -= dt;
    if (this.bufT <= 0) this.buf = null;
    this.jbuf -= dt;
    this.rbuf -= dt;
    this.sbuf -= dt;
    this.world = world;
    this.enemies = enemies;
    let lockHeld = false;
    const busy = ['cine', 'dead', 'ride', 'hang'].includes(this.state);
    if (inp && (this.item === 'bow' || this.item === 'chain') && !busy) {
      this.bowInput(inp, dt);
      // RT draws; X throws punches with the bow in hand
      inp = { ...inp, punch: inp.sword && !this.aiming, sword: false, swordHeld: false, tech: false, techHeld: false };
    } else if (this.aiming) this.aiming = false;
    if (inp && this.item === 'jar' && !busy) {
      // a jar in hand: the attack buttons drink the potion or let the fairy out; an empty jar is swung like a fist
      const atk = inp.sword || inp.tech;
      const used = atk && this.state === 'free' && !!this.hooks.jarUse?.();
      inp = { ...inp, punch: atk && !used, jarSwing: true, sword: false, swordHeld: false, tech: false, techHeld: false };
    }
    // the shield on RT with the sword away: a bash on the move; held, you run behind it; standing still, duck under it
    if (inp && this.item === 'sword' && !this.armed && this.hasShield && !busy) {
      if (inp.tech && this.inDir.mag > 0.3 && this.grounded && this.state === 'free') { this.buf = 'bash'; this.bufT = 0.32; }
      this.shieldHeld = !!inp.techHeld;
      inp = { ...inp, tech: false, techHeld: false };
    } else this.shieldHeld = false;
    if (inp && this.item === 'hammer' && !['cine', 'dead', 'ride', 'hang'].includes(this.state)) {
      this.hammerInput(inp);
      inp = { ...inp, sword: false, swordHeld: false };
    }
    if (inp && !['cine', 'dead'].includes(this.state)) {
      this.jumpHeld = !!inp.jumpHeld;
      // a full turn of the left stick (within a second or so) readies the spin: either attack then does it, charged
      const sm2 = Math.hypot(inp.ix, inp.iy);
      const hist = (this.spinHist ||= []), now = (this.spinClock = (this.spinClock || 0) + dt);
      if (sm2 > 0.6) {
        const a = Math.atan2(inp.ix, inp.iy);
        if (this.spinA != null) hist.push([now, wrap(a - this.spinA)]);
        this.spinA = a;
      } else { this.spinA = null; hist.length = 0; }
      while (hist.length && now - hist[0][0] > 1.0) hist.shift();
      if (Math.abs(hist.reduce((t, h) => t + h[1], 0)) > Math.PI * 1.75) { hist.length = 0; this.spinReady = 0.7; }
      this.spinReady = Math.max(0, (this.spinReady || 0) - dt);
      if ((inp.sword || inp.tech) && this.spinReady > 0 && this.item === 'sword' && ['free', 'attack', 'charge'].includes(this.state) && !this.blocking) {
        this.spinReady = 0; this.buf = null;
        if (this.chg) { this.endLayer(this.chg.L, 0.08); this.chg = null; }
        this.nextStep = 0;
        this.startMove(this.grounded ? 'Whirlwind' : 'SkyCyclone');
        inp = { ...inp, sword: false, tech: false };
      }
      if (inp.sword) { this.buf = 'sword'; this.bufT = 0.32; }
      if (inp.tech) { this.buf = 'tech'; this.bufT = 0.32; }
      if (inp.punch) { this.buf = inp.jarSwing ? 'jar' : 'fist'; this.bufT = 0.32; }
      if (inp.jump) this.jbuf = 0.2;
      if (inp.roll) this.rbuf = 0.2;
      this.hold.sword = inp.swordHeld ? this.hold.sword + dt : 0;
      this.hold.tech = inp.techHeld ? this.hold.tech + dt : 0;
      if (inp.sneak && !this.sneaking) this.sbuf = 0.15;   // (sneak pressed just now: at a sprint, that's the powerslide)
      this.sneaking = inp.sneak;
      this.rollHeld = inp.rollHeld;
      lockHeld = inp.lockHeld;
      this.noInputT = inp.any ? 0 : this.noInputT + dt;
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      let mx = rx * inp.ix + fx * inp.iy, mz = rz * inp.ix + fz * inp.iy;
      const len = Math.hypot(mx, mz);
      if (len > 0) { mx /= len; mz /= len; }
      this.inDir = { mx, mz, mag: Math.min(1, len) };
      if (inp.use && this.state === 'free' && this.grounded && !this.blocking && !this.live(this.sheathL) && !this.itemLock) {   // (itemLock: a match that keeps it in your hands)
        // E / A: the sword in and out; the bow, the Chainshot or the hammer put away (hands free for the shield), and
        // brought back out with the same press
        if (['bow', 'chain', 'hammer'].includes(this.item)) {
          this.stowed = this.item;
          this.item = 'sword'; this.aiming = false;
          if (this.armed) this.setArmed(false);
          this.sfx('sheathe');
          this.hooks.item?.('sword');
        } else if (this.item === 'sword' && !this.armed && this.stowed) {
          const it = this.stowed; this.stowed = null;
          this.setItem(it); this.hooks.item?.(it);
        } else if (this.item === 'sword') this.toggleSheathe();
      }
    } else { this.inDir = { mx: 0, mz: 0, mag: 0 }; this.noInputT += dt; this.hold.sword = this.hold.tech = 0; this.jumpHeld = false; }
    if (this.target && (this.target.dead || this.target.state === 'dying')) this.target = null;
    this.lockMode = !!lockHeld && ['free', 'dodge', 'attack', 'pound'].includes(this.state);

    // shield: only with the sword put away (not with the bow, the chain, the hammer or a jar). LT holds it up and
    // strafes; RT held runs behind it, or ducks under it standing still. Stays up through hops and flips
    this.stillT = this.inDir.mag < 0.1 ? (this.stillT || 0) + dt : 0;
    const sm = this.shieldHeld && this.state === 'free' && this.grounded ? (this.inDir.mag > 0.25 ? 'run' : 'duck') : null;
    const wantBlock = this.hasShield && this.item === 'sword' && !this.armed && !!(lockHeld || sm) && ['free', 'dodge'].includes(this.state) && !this.live(this.sheathL);
    const kind = wantBlock ? (sm === 'duck' && !lockHeld ? 'duck' : 'hold') : null;
    this.shieldMode = wantBlock ? (lockHeld ? 'lock' : sm) : null;
    if (wantBlock !== this.blocking || (wantBlock && kind !== this.blockKind)) {
      const was = this.blocking;
      this.blocking = wantBlock;
      if (this.blockL) { this.endLayer(this.blockL, 0.1); this.blockL = null; }
      if (wantBlock) {
        this.attach('Shield', 'shieldFront'); this.shieldOut = false;
        this.blockKind = kind;
        this.blockL = kind === 'duck' ? this.layer('ShieldDuck', { loop: true, fadeIn: 0.1 }) : this.layer('ShieldHold', { mask: UPPER, loop: true, fadeIn: 0.08 });
        if (!was) this.sfx('shield');
      } else { this.blockKind = null; if (this.hasShield) this.attach('Shield', 'shieldBack'); }
    }
    if (!this.blocking && this.shieldOut && this.mv?.name !== 'ShieldBash') { this.shieldOut = false; if (this.hasShield) this.attach('Shield', 'shieldBack'); }
    else if (!this.blocking && !this.shieldOut && this.hasShield && this.hung?.Shield === 'shieldFront' && !(this.state === 'attack' && this.mv?.name === 'ShieldBash')) this.attach('Shield', 'shieldBack');   // (never left out in front)

    switch (this.state) {
      case 'free': this.updFree(dt); break;
      case 'attack': this.updAttack(dt); break;
      case 'charge': this.updCharge(dt); break;
      case 'dodge': this.updDodge(dt); break;
      case 'roll': this.updRoll(dt); break;
      case 'hurt': this.decel(dt, 6); if (this.stateT > 0.38) this.toFree(0.15); break;
      case 'down':
        this.decel(dt, this.grounded ? 5 : 0.5);
        if (this.stateT > 0.95 && (this.buf || this.jbuf > 0 || this.rbuf > 0)) { this.iframes = Math.max(this.iframes, 0.4); this.toFree(0.1); break; }
        if (this.layers.find((L) => L.name === 'Knockdown')?.t >= 1.45) this.toFree(0.2);
        break;
      case 'land': this.decel(dt, 12); if (this.stateT > 0.26) this.toFree(0.15); break;
      case 'pound': this.updPound(dt); break;
      case 'dead': this.decel(dt, 5); if (this.stateT > 2.6 && !this.reviving) { this.reviving = true; this.hooks.dead?.(); } break;
      default: this.decel(dt, 8);
    }
    if (this.chg) this.updCharging(dt);
    this.updateSheathe();
    this.updateFidget(dt);
    this.physics(dt, world);
    this.updateAir();
    this.updateLoco(dt);
    this.updateLayers(dt);
    this.applyWeights();
    this.sync(world);
    this.updateLook(dt);
    this.poseMouthHold();
    if (this.item !== 'sword' && this.armed) this.setArmed(false);   // never the sword and the bow at once
    this.poseBow();
    if (this.handBone && this.hooks.blade) {
      this.model.updateMatrixWorld(true);
      const b = this.bladeBase.clone().applyMatrix4(this.handBone.matrixWorld);
      const t = (this.bladeName === 'LegendSword' ? this.legendTip : this.bladeTip).clone().applyMatrix4(this.handBone.matrixWorld);
      this.hooks.blade(b, t, this.armed && (this.state === 'attack' || this.state === 'charge'));
    }
    // hurt: the hero flashes red (seen by everyone in co-op); other grace time blinks
    this.hurtT = Math.max(0, (this.hurtT || 0) - dt);
    this.redFlash(this.hurtT > 0 ? (Math.floor(this.hurtT * 14) % 2 ? 0.75 : 0.2) : 0);
    const blink = this.hurtT <= 0 && this.iframes > 0 && !['down', 'dodge', 'attack', 'roll'].includes(this.state);
    this.model.visible = !blink || Math.floor(this.t * 22) % 2 === 0;
  }

  redFlash(f) {
    if (f === this.redF) return;
    this.redF = f;
    if (!this.flashMats) {
      this.flashMats = new Set();
      this.model.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.uniforms?.uFlash) this.flashMats.add(m); });
      for (const m of this.flashMats) m.uniforms.uFlashCol.value.setRGB(1, 0.08, 0.06);
    }
    for (const m of this.flashMats) m.uniforms.uFlash.value = f;
  }

  decel(dt, k) { if (this.ice && this.grounded) k = Math.min(k, 0.4 + (1 - this.ice) * 5); this.hv.multiplyScalar(Math.exp(-dt * k)); }

  faceTo(x, z, rate, dt) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.facing += wrap(want - this.facing) * (rate >= 99 ? 1 : 1 - Math.exp(-dt * rate));
  }

  toFree(fade = 0.15) {
    if (this.state === 'attack') this.combo.t = 0.55;
    this.state = 'free';
    this.stateT = 0;
    this.mv = null;
    this.gravScale = 1;
    this.clearLayers(fade);
    if (this.blocking) this.blockL = this.blockKind === 'duck' ? this.layer('ShieldDuck', { loop: true, fadeIn: 0.1 }) : this.layer('ShieldHold', { mask: UPPER, loop: true, fadeIn: 0.1 });
  }

  // jump going up, fall loop coming down
  updateAir() {
    if (this.state !== 'free' || this.grounded) return;
    const want = this.vy > 0.5 ? 'Jump' : 'Fall';
    if (this.airL && this.live(this.airL) && (this.airL.name === want || (want === 'Jump' && this.airL.name === 'Fall'))) return;
    this.airL = want === 'Fall'
      ? this.layer('Fall', { loop: true, fadeIn: 0.22 })
      : this.layer('Jump', { ts: 1.3, fadeIn: 0.08 });
  }

  updateSheathe() {
    const L = this.sheathL;
    if (!L) return;
    if (!this.live(L)) { this.sheathL = null; return; }
    const f = L.t * FPS + 1;
    if (!L.swapped && f >= L.swapAt) {
      L.swapped = true;
      this.setArmed(L.name === 'Draw');
      this.hooks[L.name === 'Draw' ? 'draw' : 'sheathe']?.();
    }
  }

  toggleSheathe() {
    const draw = !this.armed;
    this.endFidget();
    this.sheathL = this.layer(draw ? 'Draw' : 'Sheathe', { mask: UPPER, ts: 1.4, fadeIn: 0.1, auto: true });
    this.sheathL.swapAt = draw ? 5 : 8;
    this.sheathL.swapped = false;
    this.sfx('whoosh');
  }

  endFidget() { if (this.fidget) { this.endLayer(this.fidget, 0.18); this.fidget = null; } }

  updateFidget(dt) {
    const calm = this.state === 'free' && this.grounded && this.speed < 0.1 && !this.target && !this.blocking && !this.sneaking && !this.live(this.sheathL);
    if (!calm || this.noInputT < 0.05) {
      if (this.fidget && (!calm || this.noInputT < 0.05)) this.endFidget();
      if (!calm || this.noInputT < 0.05) this.nextFidget = Math.max(this.nextFidget, 6);
      if (this.noInputT < 0.05) this.nextFidget = 6;
      return;
    }
    if (this.fidget && !this.live(this.fidget)) { this.fidget = null; this.nextFidget = this.noInputT + 4 + Math.random() * 5; }
    if (!this.fidget && this.noInputT > this.nextFidget) {
      const pool = FIDGETS.filter((n) => this.actions[n] && (n !== 'CheckSword' || this.armed) && n !== this.lastFidget);
      const n = pool[Math.floor(Math.random() * pool.length)];
      this.lastFidget = n;
      this.fidget = this.layer(n, { mask: n === 'ShiftWeight' ? null : UPPER, ts: 1, fadeIn: 0.35, auto: true, keep: true });
      this.nextFidget = Infinity;
    }
  }

  updFree(dt) {
    const { mx, mz, mag } = this.inDir;
    let target;
    if (this.aiming) target = SPD.walk * 0.75 * mag;
    else if (this.target || this.blocking || this.lockMode) target = (this.target ? SPD.lock : SPD.run) * mag;
    else if (this.sneaking) target = SPD.sneak * mag;
    else if (this.rollHeld && mag > 0.5) target = SPD.sprint;
    else if (mag < 0.6) target = SPD.walk * mag / 0.6;
    else target = SPD.run;
    // sprint stage tiredness feeds the tired idle
    if (this.speed > SPD.run + 0.6) this.sprintT += dt;
    else if (this.sprintT > 0) { if (this.sprintT > 1.5 && mag < 0.1) this.tiredT = 3.5; if (mag < 0.1 || target < SPD.run) this.sprintT = 0; }
    if (!this.grounded && this.launchT > 0) {   // flung off a swinging chain: keep the speed, steer a little
      const sp = Math.hypot(this.hv.x, this.hv.z), bend = Math.abs(wrap(Math.atan2(mx, mz) - Math.atan2(this.hv.x, this.hv.z)));
      const k = (1 - Math.exp(-dt * 1.4)) * THREE.MathUtils.smoothstep(bend, 0.25, 0.6);   // (a stick only a little off the way he's flying doesn't bend it)
      if (mag > 0.1) { this.hv.x += (mx * sp - this.hv.x) * k; this.hv.z += (mz * sp - this.hv.z) * k; }
    } else {
      const accel = this.grounded ? (this.ice ? 1.3 + (1 - this.ice) * 5 : target > this.speed ? 7 : 10) : 2.5;
      const k = 1 - Math.exp(-dt * accel);
      this.hv.x += (mx * target - this.hv.x) * k;
      this.hv.z += (mz * target - this.hv.z) * k;
    }
    if (this.aiming) this.facing += wrap(Math.atan2(this.aimDir.x, this.aimDir.z) - this.facing) * (1 - Math.exp(-dt * 18));
    else if (this.target) this.faceTo(this.target.pos.x, this.target.pos.z, 14, dt);
    else if (mag > 0.05 && !this.lockMode && !(this.blocking && this.shieldMode !== 'run')) this.facing += wrap(Math.atan2(mx, mz) - this.facing) * (1 - Math.exp(-dt * (this.speed > SPD.run + 0.5 ? 6 : 13)));

    if (!this.chg) {
      const hk = this.hold.sword > 0.45 ? 'sword' : this.hold.tech > 0.45 ? 'tech' : null;
      if (hk) { this.buf = null; this.startCharge(hk); return; }
    }
    if (!this.grounded) {
      if (this.buf && !this.chg) { const n = this.pickMove(this.buf); if (n) { this.buf = null; this.startMove(n); } }
      return;
    }
    // sneak pressed at a sprint: a powerslide. The speed bleeds off along the ground and he comes up out of it into the
    // sneak's crouch, instead of the run cutting dead into a creep
    if (this.sbuf > 0 && this.speed > SPD.run + 0.3 && !this.chg && !this.blocking && !this.aiming && !this.live(this.sheathL)) {
      this.sbuf = 0; this.powerSlide(); return;
    }
    if (this.rbuf > 0) { this.rbuf = 0; this.chg = null; this.startRoll(); return; }
    if (this.jbuf > 0) { this.jbuf = 0; this.jumpOrDodge(); return; }
    if (this.buf && !this.chg) { const n = this.pickMove(this.buf); if (n) { this.buf = null; this.startMove(n); return; } }
  }

  // ---------------------------------------------------------------- charge: hold, release in context
  chargeCtx() {
    if (!this.grounded) return 'air';
    if (this.target) return 'lock';
    if (this.sneaking) return 'sneak';
    return this.speed > 3.0 ? 'run' : 'ground';
  }

  startCharge(kind) {
    const ctx = this.chargeCtx();
    this.endFidget();
    if (this.state === 'attack') { this.state = 'free'; this.stateT = 0; this.mv = null; this.clearFull(0.12); }
    this.chg = { kind, ctx, t: 0 };
    this.chargeLayer();
    this.sfx('charge');
  }

  chargeLayer() {
    const c = this.chg;
    if (c.L) this.endLayer(c.L, 0.1);
    if (c.ctx === 'run' || c.ctx === 'air') {
      // keep moving: charge pose on the upper body only
      c.L = this.layer('ChargeStand', { mask: UPPER, loop: true, fadeIn: 0.1, keep: true });
    } else {
      // planted: the whole coiled stance (the waddles take his legs once he moves: updateLoco)
      this.state = 'charge';
      this.stateT = 0;
      c.L = this.layer('ChargeStand', { loop: true, fadeIn: 0.12 });
    }
  }

  updCharging(dt) {
    const c = this.chg;
    c.t += dt;
    if (c.ctx === 'run' && !this.grounded) c.ctx = 'air';
    else if ((c.ctx === 'air' && this.grounded) || (c.ctx === 'run' && this.speed < 1.8)) { c.ctx = 'ground'; this.chargeLayer(); }
    this.hooks.charging?.(c.t, c.kind);
    if (this.hold[c.kind] > 0) return;
    // released
    const map = CHARGED[c.kind];
    const name = c.ctx === 'ground' && c.t > 1.1 ? map.ground2 : map[c.ctx];
    this.endLayer(c.L, 0.08);
    this.chg = null;
    if (c.t < 0.2 && (c.ctx === 'ground' || c.ctx === 'lock')) { if (this.state === 'charge') this.toFree(0.15); return; }
    this.nextStep = 0;
    this.startMove(name);
  }

  // the powerslide: the slide kick, carried by the speed he had (a baseball slide: trips what it hits, never starts a
  // combo, and never draws the sword)
  powerSlide() {
    const v0 = Math.max(this.speed, SPD.sprint);
    this.nextStep = -1;
    this.startMove('PowerSlide');
    if (this.mv?.name === 'PowerSlide') this.mv.slide = v0;
  }

  localInput() {
    const d = V(this.inDir.mx, 0, this.inDir.mz);
    return { f: d.dot(this.F), s: d.dot(this.R), mag: this.inDir.mag };
  }

  // straight up and the way the stick points (out of a combo: never a flip or a side hop)
  plainJump() {
    const { mx, mz, mag } = this.inDir;
    if (mag > 0.3) { this.facing = Math.atan2(mx, mz); this.hv.set(mx, 0, mz).multiplyScalar(Math.max(SPD.run, Math.hypot(this.hv.x, this.hv.z)) * mag); }
    this.state = 'free'; this.stateT = 0; this.mv = null;
    this.vy = JUMP; this.grounded = false;
    this.clearFull(0.08);
    this.airL = this.layer('Jump', { ts: 1.3, fadeIn: 0.08 });
    this.sfx('jump');
  }

  jumpOrDodge() {
    const li = this.localInput();
    if ((this.target || this.lockMode || (this.blocking && this.shieldMode !== 'run')) && li.mag > 0.3) {
      if (li.f < -0.45) return this.startDodge('back');
      if (Math.abs(li.s) > 0.45) return this.startDodge(li.s > 0 ? 'right' : 'left');
      if (li.f > 0.45 && this.armed) return this.startMove('LeapChop');
    }
    this.state = 'free';
    this.stateT = 0;
    this.mv = null;
    this.vy = JUMP;
    this.grounded = false;
    this.clearFull(0.08);   // keeps a running charge alive into the air
    this.airL = this.layer('Jump', { ts: 1.3, fadeIn: 0.08 });
    this.sfx('jump');
  }

  startRoll() {
    const li = this.localInput();
    if ((this.target || this.blocking || this.lockMode) && li.mag > 0.3) {
      if (li.f < -0.45) return this.startDodge('back');
      if (Math.abs(li.s) > 0.45) return this.startDodge(li.s > 0 ? 'right' : 'left');
    }
    const dir = this.inDir.mag > 0.2 ? V(this.inDir.mx, 0, this.inDir.mz) : this.F;
    this.state = 'roll';
    this.stateT = 0;
    this.mv = null;
    this.clearLayers(0.05);
    this.facing = Math.atan2(dir.x, dir.z);
    this.layer('Roll', { ts: 1.55, fadeIn: 0.05 });
    this.hv.copy(dir.multiplyScalar(7.4));
    this.iframes = Math.max(this.iframes, 0.32);
    this.sfx('dodge');
    this.hooks.roll?.();
  }

  updRoll(dt) {
    this.hooks.rolling?.();   // (what's just ahead: a clay pot breaks)
    const sp = 7.4 - this.stateT * 6;
    const steer = this.inDir.mag > 0.2 ? Math.atan2(this.inDir.mx, this.inDir.mz) : this.facing;
    this.facing += wrap(steer - this.facing) * (1 - Math.exp(-dt * 3));
    this.hv.copy(this.F.multiplyScalar(Math.max(4.6, sp)));
    if (this.stateT > 0.2) {
      // held through the roll: charged roll attack; tapped: quick roll attack
      const held = this.hold.sword > 0 ? 'sword' : this.hold.tech > 0 ? 'tech' : null;
      if (held && this.hold[held] > 0.18) { this.buf = null; this.nextStep = 0; this.startMove(CHARGED[held].roll); return; }
      if (this.buf && !held) {
        this.nextStep = 0;
        const n = this.buf === 'tech' ? 'ShoulderBash' : 'DashStab';
        this.buf = null;
        this.startMove(n);
        return;
      }
    }
    if (this.stateT > 0.3 && this.jbuf > 0) { this.jbuf = 0; this.jumpOrDodge(); this.hv.copy(this.F.multiplyScalar(6.4)); return; }
    if (this.stateT > 0.44) {
      // hold B/Shift after the roll to keep running
      if (this.rollHeld && this.inDir.mag > 0.2) this.hv.copy(this.F.multiplyScalar(SPD.sprint));
      this.toFree(0.14);
    }
  }

  startDodge(kind) {
    this.state = 'dodge';
    this.stateT = 0;
    this.mv = null;
    this.clearFull(0.05);   // shield overlay stays up through the hop
    this.chg = null;
    const F = this.F, R = this.R;
    if (kind === 'back') { this.layer('Backflip', { ts: 1.7, fadeIn: 0.05 }); this.hv.copy(F.multiplyScalar(-6.8)); this.vy = 5.4; this.iframes = 0.5; }
    else {
      this.layer(kind === 'right' ? 'SideHopR' : 'SideHopL', { ts: 1.5, fadeIn: 0.05 });
      this.hv.copy(R.multiplyScalar(kind === 'right' ? 6.6 : -6.6));
      this.vy = 4.2;
      this.iframes = 0.38;
    }
    this.grounded = false;
    this.dodgeKind = kind;
    this.sfx('dodge');
    this.hooks.dodge?.();
  }

  updDodge(dt) {
    if (this.target) this.faceTo(this.target.pos.x, this.target.pos.z, 14, dt);
    if (this.grounded) this.decel(dt, 10);
    if (this.stateT > 0.18 && this.buf) {
      const n = this.buf === 'sword' && this.dodgeKind !== 'back' && this.grounded ? 'Cartwheel' : this.pickMove(this.buf);
      if (n) { this.buf = null; this.startMove(n); return; }
    }
    if (this.grounded && this.stateT > 0.22) this.toFree(0.18);
  }

  pickMove(kind) {
    const chaining = this.state === 'attack' || this.combo.t > 0;
    const step = chaining ? this.combo.step + 1 : 0;
    this.nextStep = step;
    if (kind === 'bash') return this.grounded ? 'ShieldBash' : null;
    if (kind === 'fist' || kind === 'jar') return this.grounded ? STRINGS[kind][step % STRINGS[kind].length] : null;
    if (kind === 'tech') return this.grounded ? STRINGS.tech[step % STRINGS.tech.length] : 'Plunge';
    if (!this.grounded) return this.airCount >= STRINGS.air.length ? 'Plunge' : STRINGS.air[this.airCount];
    if (this.target && this.localInput().f < -0.5 && this.localInput().mag > 0.3) return 'Backflip';
    const running = !this.target && this.speed > 3.4;
    const list = running ? STRINGS.run : STRINGS.ground;
    return list[step % list.length];
  }

  startMove(name) {
    const m = this.moves[name];
    if (!m) return;
    const bare = FIST.has(name) || name === 'ShieldBash' || name === 'PowerSlide';   // (no sword for these)
    if (!this.armed && !bare && this.item === 'sword') { this.setArmed(true); this.hooks.draw?.(); }   // quick draw
    if (this.blocking) { this.blocking = false; this.blockKind = null; if (this.blockL) { this.endLayer(this.blockL, 0.06); this.blockL = null; } if (this.hasShield) this.attach('Shield', 'shieldBack'); }
    if (name === 'ShieldBash') { this.attach('Shield', 'shieldFront'); this.shieldOut = true; }
    const chained = this.state === 'attack';
    this.state = 'attack';
    this.stateT = 0;
    this.combo.step = this.nextStep ?? 0;
    this.nextStep = undefined;
    this.endFidget();
    for (const L of this.layers) if (L.kind === 'ov') this.endLayer(L, 0.06);
    this.sheathL = null;
    const ts = name === 'Whirlwind' ? 1.25 : name === 'SpinFinale' ? 1.3 : name === 'PowerSlide' ? 1.15 : m.air ? 1.45 : ['Finisher', 'LungeThrust'].includes(name) ? 1.35 : 1.5;
    const t0 = chained ? 1 / FPS : 0;
    this.mv = { name, m: { ...m, tech: TECH.has(name), blade: BLADE.has(name), fist: FIST.has(name), bash: name === 'ShieldBash', jar: FIST.has(name) && this.item === 'jar' }, hitSets: m.hits.map(() => new Set()), ringDone: false };
    this.mv.layer = this.layer(name, { ts, fadeIn: chained ? 0.05 : 0.07, t0 });
    // snap aim: lock target, else the nearest bug roughly where you're pushing (a powerslide keeps to the way he was
    // running: it only bends onto a foe nearly dead ahead)
    const li = this.inDir, slide = name === 'PowerSlide';
    const want = slide && this.speed > 0.5 ? Math.atan2(this.hv.x, this.hv.z) : li.mag > 0.2 ? Math.atan2(li.mx, li.mz) : this.facing;
    const aim = this.target || this.enemies?.nearest(this.pos, 4.2, (e) =>
      Math.abs(wrap(Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - want)) < (slide ? 0.45 : 1.9));
    this.aim = aim;
    if (aim) this.faceTo(aim.pos.x, aim.pos.z, 99, 0);
    else if (li.mag > 0.2 || slide) this.facing = want;
    if (m.air) this.airCount++;
    if (m.plunge) { this.vy = Math.max(this.vy, (m.diveAt ?? 5) > 6 ? 3 : 4); this.plunging = 'rise'; this.plungeMove = this.mv.m; }
    if (m.dodge) { this.hv.copy(this.F.multiplyScalar(m.dodge)); this.vy = 5.4; this.grounded = false; this.iframes = 0.5; }
    if (m.side) {
      const d = li.mag > 0.2 ? V(li.mx, 0, li.mz) : this.R;
      this.hv.copy(d.multiplyScalar(m.side));
      this.vy = 4.4;
      this.grounded = false;
      this.iframes = 0.5;
    }
    this.sfx(TECH.has(name) ? 'whoosh' : 'swing', FIST.has(name) ? { rate: 1.35, vol: 0.7 } : undefined);   // (the sword from the stone swings plain too)
    this.hooks.move?.(name);
  }

  updAttack(dt) {
    const mv = this.mv, m = mv.m, f = mv.layer.t * FPS + 1;
    const F = this.F;
    if (mv.slide && this.inDir.mag > 0.2) this.facing += wrap(Math.atan2(this.inDir.mx, this.inDir.mz) - this.facing) * (1 - Math.exp(-dt * 2.5));   // (steers a little)
    if (m.lunge && f >= m.lunge[0] && f <= m.lunge[1]) {
      // a powerslide starts at the speed he had and bleeds it off along the ground (to under half by the get-up)
      let s = mv.slide ? mv.slide * (1 - 0.55 * (f - m.lunge[0]) / (m.lunge[1] - m.lunge[0])) : m.lunge[2];
      if (this.aim && !this.aim.dead) {
        const d = Math.hypot(this.aim.pos.x - this.pos.x, this.aim.pos.z - this.pos.z) - this.aim.T.r * this.aim.T.scale;
        s = Math.min(s, Math.max(0, (d - 0.7) * 9));
      }
      this.hv.set(F.x * s, 0, F.z * s);
    } else if (mv.slide && f < m.lunge[0]) this.hv.set(this.F.x * mv.slide, 0, this.F.z * mv.slide);   // (dropping into it: no hitch)
    else if (!m.dodge && !m.side) this.decel(dt, this.grounded ? 9 : 1.2);
    if (f < (m.hits[0]?.[0] ?? 0)) {
      if (this.aim && !this.aim.dead) this.faceTo(this.aim.pos.x, this.aim.pos.z, 14, dt);
      else if (this.inDir.mag > 0.2 && !mv.slide) this.facing += wrap(Math.atan2(this.inDir.mx, this.inDir.mz) - this.facing) * (1 - Math.exp(-dt * 10));
    }
    // jump attacks fall at full weight (no float)
    this.gravScale = 1;
    if (m.plunge && this.plunging === 'rise' && f >= (m.diveAt ?? 5)) {
      this.plunging = 'dive';
      this.vy = m.diveVy ?? -26;
      if (m.diveFwd) this.hv.copy(F.clone().multiplyScalar(m.diveFwd));
    }
    if (m.ring && !mv.ringDone && f >= m.hits[0][0] && !m.plunge) { mv.ringDone = true; this.hooks.ring?.(m); }
    m.hits.forEach(([a, b], i) => { if (f >= a && f < b + 1) this.hooks.hit?.(m, i, mv.hitSets[i]); });

    if (f >= m.cancel) {
      if (this.buf) { const n = this.pickMove(this.buf); if (n) { this.buf = null; this.startMove(n); return; } }
      if (this.rbuf > 0 && this.grounded) { this.rbuf = 0; this.combo.t = 0.55; this.startRoll(); return; }
      if (this.jbuf > 0 && this.grounded) {
        this.jbuf = 0;
        this.combo.t = 0.55; this.plainJump();
        return;
      }
      if (!m.charged && !m.plunge) {
        const hk = this.hold.sword > 0.3 ? 'sword' : this.hold.tech > 0.3 ? 'tech' : null;
        if (hk) { this.startCharge(hk); return; }
      }
      if (this.inDir.mag > 0.5 && f >= m.cancel + 2 && this.grounded && !m.plunge) { this.toFree(0.2); return; }
    }
    if (mv.layer.t >= mv.layer.dur - 1e-3 && !(m.plunge && !this.grounded)) this.toFree(0.16);
    if (m.air && this.grounded && f > 2 && !m.plunge) this.toFree(0.1);
  }

  updCharge(dt) {
    // planted charge: shuffle slowly, turn freely, rolls and jumps still work
    const { mx, mz, mag } = this.inDir;
    const k = 1 - Math.exp(-dt * 8);
    this.hv.x += (mx * 1.0 * mag - this.hv.x) * k;
    this.hv.z += (mz * 1.0 * mag - this.hv.z) * k;
    if (this.target) this.faceTo(this.target.pos.x, this.target.pos.z, 10, dt);
    else if (mag > 0.2) this.facing += wrap(Math.atan2(mx, mz) - this.facing) * (1 - Math.exp(-dt * 8));
    if (!this.chg) { this.toFree(0.15); return; }
    if (this.rbuf > 0 && this.grounded) { this.rbuf = 0; this.chg = null; this.startRoll(); return; }
    if (this.jbuf > 0 && this.grounded) { this.jbuf = 0; this.state = 'free'; this.jumpOrDodge(); if (this.chg) { this.chg.ctx = 'air'; this.chargeLayer(); } }
  }

  // returns false (ignored), 'blocked' or true (took damage)
  // ground: a shock along the floor (a quake ring, a leap's slam): no shield stops it, only being off the ground
  hurt(dmg, from, heavy, ground = false) {
    if (this.iframes > 0 || ['dead', 'down', 'cine'].includes(this.state)) return false;
    const away = this.pos.clone().sub(from).setY(0);
    if (away.lengthSq() < 1e-4) away.copy(this.F).multiplyScalar(-1);
    away.normalize();
    if (this.blocking && !ground && -away.dot(this.F) > 0.25) {
      this.layer('ShieldHit', { mask: UPPER, ts: 1.3, fadeIn: 0.03, auto: true, keep: true });
      this.hv.copy(away.multiplyScalar(heavy ? 5 : 3));
      this.iframes = 0.2;
      this.hooks.block?.(heavy);
      return 'blocked';
    }
    this.hearts = Math.max(0, this.hearts - dmg * 0.5);   // dmg 1 = half a heart
    this.hurtT = 0.9;   // (flashes red a moment)
    this.mv = null;
    this.plunging = null;
    this.gravScale = 1;
    if (this.blocking && this.hasShield) this.attach('Shield', 'shieldBack');
    this.blocking = false;
    this.clearLayers(0.04);
    this.stateT = 0;
    this.combo = { step: -1, t: 0 };
    if (this.hearts <= 0 && this.hooks.lastChance?.()) this.hearts = this.maxHearts;   // a purple potion in a jar
    if (this.hearts <= 0) {
      this.state = 'dead';
      this.dead = true;
      this.reviving = false;
      this.target = null;
      this.layer('Faint', { ts: 1, fadeIn: 0.06 });
      this.hv.copy(away.multiplyScalar(3));
    } else if (heavy || dmg >= 2) {
      this.state = 'down';
      this.layer('Knockdown', { ts: 1.25, fadeIn: 0.05 });
      this.hv.copy(away.multiplyScalar(6));
      this.vy = 5;
      this.grounded = false;
      this.iframes = 2.3;
    } else {
      this.state = 'hurt';
      this.layer('Hurt', { ts: 1.4, fadeIn: 0.04 });
      this.hv.copy(away.multiplyScalar(4.5));
      this.vy = 2;
      this.iframes = 1.0;
    }
    this.hooks.hurt?.(dmg, heavy, this.dead);
    return true;
  }

  revive(p, facing) {
    this.hearts = this.maxHearts;
    this.dead = false;
    this.state = 'free';
    this.iframes = 2;
    this.layers.forEach((L) => L.kind === 'full' && L.a.setEffectiveWeight(0));
    this.layers = [];
    this.spawn(p, facing);
  }

  canStep(x, z, world) {
    if (this.pos.y > 300) return world.ground(x, z, this.pos.y) - this.pos.y <= STEP;   // up in the keep: floors only
    const t = world.terrain(x, z);
    const g = world.ground(x, z, this.pos.y);
    if (g > t + 0.01) return g - this.pos.y <= STEP;               // stepping onto a solid (a deck over deep water too)
    if (t < -0.9) return false;
    const d = Math.hypot(x - this.pos.x, z - this.pos.z) || 1e-6;
    const t0 = world.terrain(this.pos.x, this.pos.z);
    if ((t - t0) / d > 1.25 && t > this.pos.y - 0.1) return false;  // terrain cliff
    return g - this.pos.y <= STEP;
  }

  physics(dt, world) {
    if (![this.pos.x, this.pos.y, this.pos.z, this.hv.x, this.hv.z, this.vy, this.facing].every(Number.isFinite)) {
      this.hv.set(0, 0, 0); this.vy = 0; this.facing = 0; this.pos.copy(world.start);
    }
    if (this.state === 'zip' || this.state === 'climb' || this.state === 'hang' || this.state === 'ride') { this.hv.set(0, 0, 0); this.vy = 0; this.grounded = this.state === 'climb'; return; }   // moved by the chain / the ladder / a lantern chain
    const nx = this.pos.x + this.hv.x * dt, nz = this.pos.z + this.hv.z * dt;
    if (this.canStep(nx, nz, world)) { this.pos.x = nx; this.pos.z = nz; }
    else if (this.canStep(nx, this.pos.z, world)) { this.pos.x = nx; this.hv.z *= 0.5; }
    else if (this.canStep(this.pos.x, nz, world)) { this.pos.z = nz; this.hv.x *= 0.5; }
    else { this.hv.x *= 0.2; this.hv.z *= 0.2; }
    world.resolve(this.pos, RADIUS, this.pos.y, 1.2);
    const y0 = this.pos.y;
    // Float Boots: walk off a real drop (never from a jump) and they hold you level, on the walk, while magic lasts.
    // A jump, ground underfoot again, or no magic left ends it.
    const under = world.groundSolid(this.pos.x, this.pos.z, this.pos.y + 0.1).g;
    if (this.hover && (!this.canFloat?.() || this.state !== 'free' || this.vy > 0.1 || under >= this.hover.y - 0.4 || (this.stillT || 0) > 0.6)) {
      this.hover = null;
      if (under < this.pos.y - 0.4) this.grounded = false;
    }
    if (!this.hover && this.grounded && this.vy <= 0 && this.state === 'free' && this.canFloat?.() && under < this.pos.y - 2.5 && (this.stillT || 0) < 0.3) this.hover = { y: this.pos.y };
    this.floating = !!this.hover;
    if (this.hover) { this.pos.y = this.hover.y; this.vy = 0; this.grounded = true; this.groundS = null; return; }
    this.vy -= GRAV * this.gravScale * dt;
    this.pos.y += this.vy * dt;
    if (this.vy > 0 && world.ceil < Infinity && this.pos.y + 1.7 > world.ceil) { this.pos.y = Math.max(y0, world.ceil - 1.7); this.vy = 0; }
    const gs = world.groundSolid(this.pos.x, this.pos.z, Math.max(y0, this.pos.y));
    const g = gs.g;
    if (this.pos.y <= g) {
      const impact = this.vy, was = this.grounded;
      this.pos.y = g; this.vy = 0; this.grounded = true;
      if (gs.s?.bounce && impact < -2 && !this.plunging && this.state !== 'dead') {   // mushroom cap
        this.vy = Math.max(10.5, -impact * 0.95);
        this.grounded = false;
        this.hooks.bounce?.();
        return;
      }
      if (!was) this.onLand(impact);
    } else if (this.grounded && this.vy <= 0 && this.pos.y - g < 0.35) {
      this.pos.y = g; this.vy = 0;
    } else this.grounded = false;
    this.groundS = gs.s;
  }

  onLand(v) {
    this.airCount = 0;
    if (this.plunging) {
      this.plunging = null;
      this.hooks.plunge?.(this.plungeMove);
      this.mv = null;
      this.state = 'land';
      this.stateT = 0;
      this.clearLayers(0.05);
      this.layer('Land', { ts: 1.4, fadeIn: 0.04, auto: true });
      return;
    }
    if (this.state === 'free') {
      if (this.airL) { this.endLayer(this.airL, 0.1); this.airL = null; }
      if (v < -13 && !this.floating && this.landRoll()) { this.hooks.land?.(v); return; }   // (a big drop, ~4 m and more: down into a roll)
      if (v < -9) this.layer('Land', { ts: 1.8, fadeIn: 0.04, auto: true });
    }
    this.hooks.land?.(v);
  }

  // there's no fall damage: from a big drop you come down into a roll, carrying on the way you were going (or the way you
  // face). Not when the roll would take you off another edge: then just the hard landing
  landRoll() {
    const hs = Math.hypot(this.hv.x, this.hv.z);
    const dir = hs > 1.2 ? V(this.hv.x / hs, 0, this.hv.z / hs) : this.F;
    const ahead = this.world?.ground(this.pos.x + dir.x * 2.2, this.pos.z + dir.z * 2.2, this.pos.y + 0.6);
    if (!(ahead > this.pos.y - 0.8)) return false;
    this.state = 'roll';
    this.stateT = 0;
    this.mv = null;
    this.clearLayers(0.05);
    this.facing = Math.atan2(dir.x, dir.z);
    this.layer('Roll', { ts: 1.55, fadeIn: 0.04 });
    this.hv.copy(dir.multiplyScalar(7.4));
    this.iframes = Math.max(this.iframes, 0.32);
    this.sfx('dodge');
    this.hooks.roll?.();
    return true;
  }

  sync(world) {
    this.root.position.copy(this.pos);
    if (this.hangTilt && this.state === 'hang') this.root.quaternion.copy(this.hangTilt);   // (hanging along a swinging chain)
    else if (this.root.quaternion.w < 0.99999) this.root.quaternion.identity();
    this.model.rotation.y = this.facing;
    // leaning out of the saddle for a low cut: a roll about the hips (they stay put), a little lower
    const lean = this.state === 'ride' ? this.rideLean || 0 : 0;
    if (lean || this.model.rotation.z) {
      const h = 0.45, sn = Math.sin(lean);   // (h: the hips' height over the model's origin, seated)
      this.model.rotation.z = lean;
      this.model.position.set(Math.cos(this.facing) * h * sn, h * (1 - Math.cos(lean)) - Math.abs(sn) * 0.1, -Math.sin(this.facing) * h * sn);
    }
    if (world) {
      // shadow lies on whatever is under the hero (terrain slope, box top or roof)
      const { g, s } = world.groundSolid(this.pos.x, this.pos.z, this.pos.y + 0.05);
      const n = world.normalAt(this.pos.x, this.pos.z, s);
      this.blob.position.set(this.pos.x, g, this.pos.z).addScaledVector(n, 0.025);
      this.blob.quaternion.setFromUnitVectors(V(0, 1, 0), n);
      this.blob.scale.setScalar(clamp(1 - (this.pos.y - g) * 0.25, 0.4, 1));
    }
  }
}

// ---------------------------------------------------------------- camera
export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.yaw = 0;
    this.pitch = 0.3;
    this.dist = 4.0;
    this.target = V(0, 0, 0);
    this.snap = true;
    this.recenter = 0;
  }

  input(inp, dt) {
    const dy = inp.camX + inp.camKeys * 1.9 * dt + inp.padCamX * 2.6 * dt, dp = inp.camY + inp.camKeysY * 1.2 * dt + inp.padCamY * 1.6 * dt;
    if (this.locked) {   // locked on: the stick sways the view round the target (it springs back when let go), never off it
      this.sway ||= { y: 0, p: 0 };
      this.sway.y = clamp(this.sway.y - dy, -0.45, 0.45); this.sway.p = clamp(this.sway.p + dp, -0.3, 0.35);
      if (Math.abs(dy) + Math.abs(dp) > 1e-4) this.swayIn = true;
    } else {
      this.yaw -= dy;
      this.pitch = clamp(this.pitch + dp, this.aimLo ?? -0.12, 1.1);
    }
    this.dist = clamp(this.dist + inp.wheel * 0.4, 2.4, 8);
  }

  update(dt, player, world) {
    const head = player.pos.clone().add(V(0, 0.9, 0));
    let look = head, dist = this.dist;
    // the bow and a lock: the sight stays over the shoulder on the target, drawn or not (spam the trigger; let go and
    // the aim stays where it was)
    const bowLock = !!player.target && player.item === 'bow' && !player.dead, aimView = player.aiming || bowLock;
    this.aimW = (this.aimW || 0) + ((aimView ? 1 : 0) - (this.aimW || 0)) * (1 - Math.exp(-dt * 10));
    this.aimLo = aimView ? -0.9 : -0.12;   // aiming: tilt well up for switches high on the walls
    if (!aimView && this.pitch < -0.12) this.pitch += (-0.12 - this.pitch) * (1 - Math.exp(-dt * 5));
    if (this.sway && !this.swayIn) { const k = 1 - Math.exp(-dt * 4); this.sway.y -= this.sway.y * k; this.sway.p -= this.sway.p * k; }
    this.swayIn = false;
    const swY = player.target ? this.sway?.y || 0 : 0, swP = player.target ? this.sway?.p || 0 : 0;
    if (this.aimW > 0.01) {   // over the right shoulder
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      look = head.clone().add(V(rx * 0.55 * this.aimW, 0.42 * this.aimW, rz * 0.55 * this.aimW));
      dist = this.dist + (1.7 - this.dist) * this.aimW;
    }
    if (player.target && aimView) {   // the sight on the target's middle: yaw and pitch from the shoulder to it
      const v = (player.target.aimAt?.() || player.target.center).sub(look).normalize(), k = 1 - Math.exp(-dt * 14);   // (aimAt: its weak spot, if it has one)
      this.yaw += wrap(Math.atan2(-v.x, -v.z) + swY - this.yaw) * k;
      this.pitch += (clamp(Math.asin(-v.y) + swP, -0.9, 1.1) - this.pitch) * k;
    } else if (player.target) {
      const tc = player.target.center;
      this.yaw += wrap(Math.atan2(player.pos.x - tc.x, player.pos.z - tc.z) + swY - this.yaw) * (1 - Math.exp(-dt * 6));
      this.pitch += (clamp(0.28 + swP, -0.12, 1.1) - this.pitch) * (1 - Math.exp(-dt * 4));
      look = head.clone().lerp(tc, 0.3);
      dist = Math.max(this.dist, 4.4);
    } else if (this.recenter > 0) {
      this.recenter -= dt;
      this.yaw += wrap(player.facing + Math.PI - this.yaw) * (1 - Math.exp(-dt * 12));
    } else if (this.chaseW > 0.01) {   // running on touch's ROLL: round behind the run, gently (it builds up, and lets go)
      const d = wrap(player.facing + Math.PI - this.yaw) * (1 - Math.exp(-dt * 1.6 * this.chaseW)), cap = 0.8 * dt * this.chaseW;
      this.yaw += Math.max(-cap, Math.min(cap, d));   // (at most ~0.8 rad/s: a stick held sideways curves the run round slowly)
    }
    this.chaseW = (this.chaseW || 0) + ((this.chase ? 1 : 0) - (this.chaseW || 0)) * (1 - Math.exp(-dt * (this.chase ? 2.2 : 6)));
    const snapped = this.snap;   // (a cut: no easing out of whatever wall the last view left the camera behind)
    if (this.snap) { this.target.copy(look); this.snap = false; this.curDist = dist; }
    else this.target.lerp(look, 1 - Math.exp(-dt * 10));
    this.curDist = this.curDist ?? dist;
    this.curDist += (dist - this.curDist) * (1 - Math.exp(-dt * 5));
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dir = V(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp);
    // pull in when a wall, rock or roof gets between camera and hero; ease back out
    const f = world.rayBlock(this.target, this.target.clone().addScaledVector(dir, this.curDist));
    const want = f < 1 ? Math.max(0.6, this.curDist * f - 0.25) : this.curDist;
    this.occ = snapped ? want : this.occ ?? want;
    this.occ += (want - this.occ) * (1 - Math.exp(-dt * (want < this.occ ? 22 : 3)));
    let d = Math.min(this.curDist, this.occ);
    const p = this.target.clone().addScaledVector(dir, d);
    // never inside a table, a chair, a wall: pull in until clear
    for (let k = 0; k < 8 && d > 0.5 && world.pointSolid(p); k++) { d -= 0.3; p.copy(this.target).addScaledVector(dir, d); }
    // never under the floor: whatever stands under the camera (the keep's floors, a table top, the terrain), plus a margin
    const g = Math.max(world.terrain(p.x, p.z), world.ground(p.x, p.z, Math.max(p.y, this.target.y) + 0.2)) + 0.4;
    if (p.y < g) p.y = Math.min(g, this.target.y + 2.5);
    this.cam.position.copy(p);
    this.cam.lookAt(this.target);
  }
}
