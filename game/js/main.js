// SWORD OF THE THREE LANDS: find the sigil in each land, beat the Carapace Thief, draw the sword.
import * as THREE from 'three';
import './perf.js';   // (matrices only when something moved: see perf.js)
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { U, ps1Mat, PS1Pipeline, makeSky, makeTextures, tiledDisk, tiledCyl } from './ps1.js';
import { World, BIOMES, HUB, HUB_H, ISLAND_R } from './world.js';
import { WorldMap } from './map.js';
import { Input, Player, CameraRig } from './player.js';
import { Enemies } from './enemies.js';
import { Projectiles } from './projectiles.js';
import { Boss } from './boss.js';
import { Castle } from './castle.js';
import { Fx } from './fx.js';
import { Hud, DEV, devText, devIcons, iconHTML, t3d, keyCaps } from './hud.js';
import { TitlePip } from './titlepip.js';
import { audio, sfx } from './audio.js';
import { TextBox, Story } from './story.js';
import { NPCs } from './npcs.js';
import { introBeats, talkBeats, stealBeats, victoryBeats, beastDreadBeats, swordBeats, beastBeats, gateBeats, fleeBeats, ghostBeats, throneBeats, endingBeats, skyBeats, bramSkyBeats, wispBeats, shellBeats, shadeBeats, finalBeats, PIP, GHARN, tipFor, hintFor } from './scenes.js';
import { Grottos, Fairies, GROTTO_Y, FAIRY_TINTS, makeFairy } from './grotto.js';
import { updateDens, denAt, DENS, solidify as solidifyDen } from './dens.js';
import { Roost } from './roost.js';
import { Gales, GALE_NAMES } from './gales.js';
import { Motes } from './motes.js';
import { Warlord } from './warlord.js';
import { Steed } from './ride.js';
import { Grunts } from './grunts.js';
import { recolor } from './horse.js';
import { Ghosts } from './ghosts.js';
import { Throne } from './throne.js';
import { Rider } from './goblin.js';
import { Keep, KEEP_Y } from './dungeon.js';
import { BIOME_MIX } from './enemies.js';
import { heartShape, heartModel } from './hearts.js';
import { makeWardens, WARDEN_KEYS, WARDEN_SCENES } from './wardens.js';
import { Beast } from './beasts.js';
import { Chainshot, segDist, CHAIN_RANGE, setChainRange } from './chainshot.js';
import { Drift, DRIFT_N, eggModel } from './drift.js';
import { KIND, allStates, trackedPoint, questHint, QuestWatch } from './quests.js';
import { LANDS, AGAIN, CHAT, chatKey, tidyUp, knockBeats, askBeats, denRiseBeats, denLookBeats, muralBeats, thanksBeats, songBeats, spireBeats, isleBeats, mapBeats, roostRiseBeats, roostTopBeats, roostViewBeats, humBeats, vaultRiseBeats, driftBeats, eyrieTopBeats, eyrieBeats } from './cradle.js';
import { tellBeats, hatchBeats, homeBeats, NAMES, namedBeats } from './finale.js';
import { NestFilm } from './nestfilm.js';
import { Flock } from './chick.js';
import { denMural } from './murals.js';
import { placeVault, dressVault, buildVault, updateVault, raiseVaultNow, vaultDoorAt, VAULT_Y } from './vault.js';
import { Shadows } from './shadows.js';
import { Intro } from './intro.js';
import { SkyBase, Wisp, IronShell, Shade, SKY_Y } from './sky.js';
import { ps1ify } from './puppet.js';
import { GharnHall } from './hall.js';
import { SquarePast, PAST } from './past.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Coop } from './coop.js';
import { setupTouch } from './touch.js';
import * as binds from './binds.js';
import * as keyguard from './keyguard.js';
import { Fortress, FORT } from './fortress.js';
import { IceFish, FEE as ICE_FEE, PRIZE as ICE_PRIZE, GOAL as ICE_GOAL, CARRY as ICE_CARRY, RIVALS as ICE_RIVALS, POND as ICE_POND } from './icefish.js';
import { GharnKeep, GK, LightRing } from './gharnkeep.js';
import { Jail, JAIL } from './jail.js';
import { Gangs } from './gangs.js';
import { Archery, ARROWS, ROUND_T, potion } from './archery.js';
import { Race, RACE, RIDERS, makeCarpet } from './race.js';
const own = (o) => { o.traverse((m) => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); }); return o; };   // (a copied prop with its own materials)

const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const qs = new URLSearchParams(location.search);
const seed = (parseInt(qs.get('seed'), 10) || 1 + Math.floor(Math.random() * 99998)) >>> 0;
$('seed').textContent = `WORLD ${seed}`;

// ---------------------------------------------------------------- renderer
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipe = new PS1Pipeline(renderer);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 420);
let baseFov = 55;   // 55 degrees up and down on a wide screen; a tall one opens it up so the sides aren't lost
// the screen's real size is the canvas's own box (pinned to the window in CSS): phone browsers slide their bars in and out,
// turn, go fullscreen, and don't always say so with a resize, so it's checked on every hint and twice a second as well
let viewW = 0, viewH = 0;
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  if (!w || !h || (w === viewW && h === viewH)) return;
  viewW = w; viewH = h;
  const root = document.documentElement.style;
  root.setProperty('--W', w + 'px'); root.setProperty('--H', h + 'px'); root.setProperty('--vh', h / 100 + 'px');
  renderer.setSize(w, h, false);
  pipe.setSize(w, h);
  camera.aspect = w / h;
  baseFov = camera.aspect >= 1.3 ? 55 : 55 + (1.3 - Math.max(0.45, camera.aspect)) / 0.85 * 30;
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  dispatchEvent(new Event('viewsize'));   // (the touch stick's home and the like follow it)
}
addEventListener('resize', resize);
visualViewport?.addEventListener('resize', resize);
addEventListener('orientationchange', () => { resize(); setTimeout(resize, 250); setTimeout(resize, 700); });
document.addEventListener('fullscreenchange', resize);
document.addEventListener('visibilitychange', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
setInterval(resize, 500);
resize();

// ---------------------------------------------------------------- world, hero, critters
const T = makeTextures();
const world = new World(seed, T);
scene.add(world.group);
const sky = makeSky();
scene.add(sky);
const hud = new Hud(BIOMES);
const input = new Input(canvas);
// the game's keys and buttons open nothing of the browser's or Windows' (keyguard.js); a Windows box that came anyway
// (Sticky Keys, Filter Keys) is Pip's to explain once play is back
keyguard.start((kind) => { G.osTip = kind; });
// rumble for what you hear: hits, kills, blocks, quakes, chests, item gets... [light motor, heavy motor, ms]. It only
// reaches the pad being played with (player.js Input.rumble); hooves only while you ride
const RUMBLE = {
  hit: [0.35, 0.12, 60], kill: [0.45, 0.35, 110], hurt: [0.5, 0.85, 230], faint: [0.6, 1, 600], block: [0.3, 0.3, 70],
  deflect: [0.45, 0.2, 90], clank: [0.25, 0.2, 60], shield: [0.18, 0.08, 45], slam: [0.6, 0.9, 260], quake: [0.45, 0.8, 450],
  thunder: [0.3, 0.55, 350], roar: [0.35, 0.5, 450], castle: [0.5, 0.8, 600], pound: [0.7, 1, 240], crumble: [0.3, 0.5, 220],
  chip: [0.2, 0.1, 50], thunk: [0.35, 0.3, 80], crystal: [0.3, 0.1, 90], chest: [0.35, 0.15, 160], sigil: [0.4, 0.2, 320],
  key: [0.3, 0, 140], unlock: [0.3, 0.15, 120], lever: [0.35, 0.25, 120], gate: [0.3, 0.5, 500], door: [0.25, 0.35, 220],
  arrow: [0.22, 0, 45], arrowhit: [0.25, 0.05, 50], charged: [0.3, 0, 90], land: [0.15, 0.12, 50], roll: [0.12, 0.05, 50],
  heart: [0.15, 0, 70], gem: [0.08, 0, 35], gembig: [0.18, 0, 70], magic: [0.1, 0, 40], fairy: [0.15, 0, 120], heal: [0.2, 0, 250],
  splash: [0.25, 0.15, 120], fish: [0.3, 0.1, 200], gameover: [0.6, 1, 700], steal: [0.4, 0.3, 200], bounce: [0.25, 0.15, 70],
  chain_pull: [0.25, 0.1, 80], chain_yank: [0.4, 0.3, 120], chain_bite: [0.3, 0.2, 80], plate: [0.2, 0.15, 80], switch: [0.2, 0.1, 70],
  sword: [0.5, 0.4, 400], snort: [0.12, 0.08, 120], hoof: [0.1, 0.05, 35],
  wingbeat: [0.4, 0.65, 260], boothum: [0.08, 0, 40], magicfill: [0.2, 0.1, 300],
};
const fx = new Fx(scene, world, T);

const [gltf, moveData, folkGltf, beastGltf, gharnGltf, keepGltf, ghostGltf, titleGltf, skyGltf, extrasGltf] = await Promise.all([
  new GLTFLoader().loadAsync('assets/hero.glb'),
  fetch('assets/moves.json').then((r) => r.json()),
  new GLTFLoader().loadAsync('assets/folk.glb'),
  new GLTFLoader().loadAsync('assets/beasts.glb'),
  new GLTFLoader().loadAsync('assets/gharn.glb'),
  new GLTFLoader().loadAsync('assets/keep.glb'),
  new GLTFLoader().loadAsync('assets/ghost.glb'),
  new GLTFLoader().loadAsync('assets/title.glb'),
  new GLTFLoader().loadAsync('assets/sky.glb'),
  new GLTFLoader().loadAsync('assets/extras.glb'),
]);
const shipGltf = await new GLTFLoader().loadAsync('assets/ship.glb');
// the Gale Spires' stones, spire, vane, isle, pegs, altar, cage and feather (blender/build_gales.py)
const galesGltf = await new GLTFLoader().loadAsync('assets/gales.glb');
const GT = {};
for (const c of [...galesGltf.scene.children]) if (c.name.startsWith('Gale_')) { c.removeFromParent(); c.position.set(0, 0, 0); ps1ify(c); GT[c.name.slice(5)] = c; }
const vaultGltf = await new GLTFLoader().loadAsync('assets/vault.glb');
const VT = {};
const driftGltf = await new GLTFLoader().loadAsync('assets/drift.glb');
const DT = {};
for (const c of [...driftGltf.scene.children]) if (c.name.startsWith('Drift_')) { c.removeFromParent(); c.position.set(0, 0, 0); ps1ify(c); DT[c.name.slice(6)] = c; }
for (const c of [...vaultGltf.scene.children]) if (c.name.startsWith('Vault_')) { c.removeFromParent(); c.position.set(0, 0, 0); ps1ify(c); VT[c.name.slice(6)] = c; }
// the trireme's deck: one texture ran 39 m along the ship but 5.4 m across (planks stretched seven times), in long thin
// triangles the PS1 warp smeared further. Cut into pieces about a metre across, the UVs laid by position at one scale
function deckPlanks(mesh, root, perM = 0.1855, maxE = 1.1) {
  root.updateMatrixWorld(true);
  const toShip = root.matrixWorld.clone().invert().multiply(mesh.matrixWorld), fromShip = toShip.clone().invert();
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, P = src.attributes.position, tris = [];
  for (let i = 0; i < P.count; i += 3) tris.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(P, i + k).applyMatrix4(toShip)));
  const out = [];
  while (tris.length) {
    const t = tris.pop(), e = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => t[a].distanceTo(t[b])), k = e.indexOf(Math.max(...e));
    if (e[k] <= maxE || out.length > 6000) { out.push(t); continue; }
    const a = k, b = (k + 1) % 3, c = (k + 2) % 3, mid = t[a].clone().lerp(t[b], 0.5);
    tris.push([t[a], mid, t[c]], [mid, t[b], t[c]]);
  }
  const pos = [], uv = [];
  for (const t of out) for (const p of t) { uv.push(p.x * perM + 0.5, p.z * perM + 0.54); const q = p.clone().applyMatrix4(fromShip); pos.push(q.x, q.y, q.z); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  mesh.geometry = g;
}   // (the race's trireme, build_ship.py)
// grotto, fountain and Ollo props, the gem and the magic flask (build_extras.py)
const XT = {};
for (const c of [...extrasGltf.scene.children]) if (c.name.startsWith('Extra_')) { c.removeFromParent(); c.position.set(0, 0, 0); ps1ify(c); XT[c.name.slice(6)] = c; }
const shadeRig = SkeletonUtils.clone(gltf.scene);   // Shade's body: the hero's, before his props come off
const heroRest = {};
gltf.scene.traverse((o) => { if (o.isBone && (o.name === 'hips' || o.name === 'root')) heroRest[o.name] = o.position.clone(); });
const player = new Player(gltf, sfx, moveData.moves);
scene.add(player.root, player.blob);
player.spawn(world.start, Math.PI);
const rig = new CameraRig(camera);
const enemies = new Enemies(scene, world, fx, seed);
const proj = new Projectiles(scene, world, fx, T);
enemies.proj = proj;
const boss = new Boss(scene, world, fx, enemies, proj, sfx);
const castle = new Castle(scene, world, fx, T);
const npcs = new NPCs(scene, world, folkGltf, gltf.animations, heroRest);
const beasts = [0, 1, 2].map((k) => new Beast(k, scene, world, fx, enemies, proj, sfx, beastGltf));
const gharnSrc2 = SkeletonUtils.clone(gharnGltf.scene);   // (a second Gharn and horse for the summit, before the first takes his)
const gharnSrc3 = SkeletonUtils.clone(gharnGltf.scene);
const gharnSrcBlack = SkeletonUtils.clone(gharnGltf.scene);   // (the black horse at Kip's green bale, after everything)
const gharnSrcHall = SkeletonUtils.clone(gharnGltf.scene);
const gharnSrcPast = SkeletonUtils.clone(gharnGltf.scene);
const gharnSrcRace = RIDERS.map(() => SkeletonUtils.clone(gharnGltf.scene));   // (the race's rival horses)
const gharnSrcBoss = SkeletonUtils.clone(gharnGltf.scene);   // (Gharn himself, in his true hall)
const gharnSrcDecor = [0, 1, 2].map(() => SkeletonUtils.clone(gharnGltf.scene));   // (a horse at each shrine, at the very end)   // (Gharn and his winged horse in the square, long ago)   // (Gharn in his hall, in Bram's telling)   // (and a horse for the hero, from Ollo)
const gobScene = SkeletonUtils.clone(gharnGltf.scene);
const gobSrc = gobScene.getObjectByName('Rig_grunt') || gobScene.getObjectByName('Rig_gharn');   // the club goblins: bare-chested grunts
const archSrc = SkeletonUtils.clone(gharnGltf.scene).getObjectByName('Rig_gharn');                // the archers: the minion armour (his body)
const rider = new Rider(scene, world, fx, enemies, proj, sfx, gharnGltf, gltf.animations, heroRest, castle);
proj.arrowModel = rider.arrowModel;
player.setupBow(scene, own(rider.bow.clone()), own(rider.arrowModel.clone()));
const keep = new Keep(scene, world, fx, enemies, proj, sfx, keepGltf, T, seed, { extra: { Lantern: XT.Lantern, ChainLink: XT.ChainLink, BossChest: XT.BossChest, BossKey: XT.BossKey } });
const ghosts = new Ghosts(scene, fx, enemies, proj, sfx, ghostGltf);
const throne = new Throne(scene, world, fx, enemies, proj, sfx, rider);
// the Chainshot, waiting in the keep's vault
const chain = new Chainshot(scene, fx, sfx, keep.tpl.Chainshot.clone(), keep.tpl.ChainHook.clone());
player.setupChain(scene, chain.gun);
throne.setShield(keep.tpl.GoblinShield.clone());
// Act 2: the sky base (sky.js), its props (sky.glb) and the three that wait in it
const skyTpl = {};
for (const c of [...skyGltf.scene.children]) if (c.name.startsWith('Sky_')) {
  c.removeFromParent(); c.position.set(0, 0, 0); ps1ify(c); skyTpl[c.name.slice(4)] = c;
  c.traverse((o) => { if (o.isMesh && /Glow/.test(o.material.name)) o.material = ps1Mat({ color: o.material.uniforms.uColor.value.clone(), emissive: true }); });
}
const skyBase = new SkyBase(scene, world, fx, enemies, proj, sfx, null, T, seed, { Y: SKY_Y, tpl: keep.tpl, skyTpl, pits: ['floatgap', 'wisp', 'combo', 'shade', 'chains', 'window'],
  colors: { wall: 0xc8d0e8, floor: 0x9aa8c8, trim: 0x8090b8, dark: 0x6a7898 } });
const wisp = new Wisp(scene, fx, enemies, proj, sfx, ghosts);
wisp.world = world;   // (its gusts check the floor: they push you to the edge, never off it)
const shell = new IronShell(scene, fx, enemies, proj, sfx, skyTpl.Shell, world);
ps1ify(shadeRig);
shadeRig.traverse((o) => { if (o.isMesh && /PS1 (Mask|Fringe)/.test(o.material.name)) { o.material.uniforms.uAlphaTest.value = 0.5; o.material.side = THREE.DoubleSide; } });
const shade = new Shade(scene, fx, enemies, proj, sfx, shadeRig, gltf.animations);
const warlord = new Warlord(scene, fx, enemies, sfx, gharnSrc2, gltf.animations, heroRest, XT);
const steed = new Steed(scene, world, fx, sfx, gharnSrc3);
const pegasus = new Steed(scene, world, fx, sfx, gharnSrc3, { prefix: 'Pegasus', wings: XT.Wing, trot: 8.6, gallop: 17.5, fly: true, scale: 0.68, stamina: 12, wide: true });
for (const w of pegasus.m.wings) recolor(w.pivot, (r, g, b) => { const l = (r + g + b) / 3; return b > g * 1.5 && r > g * 1.3 ? [186, 188, 198] : l < 18 ? [246, 246, 250] : l < 24.5 ? [212, 214, 222] : [236, 237, 242]; });
// the black horse: the brown one's build, black all over, twelve carrots; she lives at her own green bale by Kip's
const blackHorse = new Steed(scene, world, fx, sfx, gharnSrcBlack, { stamina: 12, trot: 8.2, gallop: 16.8 });   // (as quick as the winged one on the ground: she can win)
recolor(blackHorse.root, (r, g, b) => { const l = (r + g + b) / 3; return l > 170 ? [46, 46, 52] : [16 + l * 0.17, 16 + l * 0.16, 20 + l * 0.18]; });
const MOUNTS = [steed, pegasus, blackHorse], riding = () => MOUNTS.find((m) => m.riding) || null;
audio.onSfx = (name, vol = 1, d = 0) => {
  if (d > 10) return;   // (something across the field doesn't shake your hands)
  const r = RUMBLE[name.startsWith('hoof') ? (riding() ? 'hoof' : '') : name.replace(/\d+$/, '')];
  if (r) { const k = Math.max(0.4, Math.min(1.2, vol)); input.rumble(r[0] * k, r[1] * k, r[2]); }
};
{ player.model.updateMatrixWorld(true); const h = player.bone('hips')?.getWorldPosition(V(0, 0, 0)); for (const m of [steed, pegasus, blackHorse]) m.setHips(h ? h.y - player.pos.y : 0.95); }
player.setupHammer(skyTpl.Hammer);
let dun = keep;
let shadeRing = null;   // (the Mirror Hall's lanterns)
chain.points = () => (G.inGharn ? gk.grapples : G.inKeep ? (G.inSky ? [...skyBase.grapples, ...shell.hornGrapple()] : [...keep.grapples, throne.grapple])
  : G.inGrotto?.grapples?.length ? G.inGrotto.grapples : G.inGrotto?.spear ? [{ p: G.inGrotto.spear.p, r: 0.4, yank: () => zapSpear(player.pos.clone().add(V(0, 1.2, 0)), true) }] : G.inJail ? [] : [...(fortress.on && fortress.grapples ? fortress.grapples.filter((g) => !g.on || g.on(player.pos)) : []), ...(G.inGrotto || G.inIce ? [] : [...roost.grapples.filter((g) => g.on()), ...gales.grapples(), ...drift.grapples(), ...(G.warden === 'mother' ? WARDENS.mother.grapples() : [])])]);   // (the claw on the fountain's spire: zap)
const CHAIN_HIT = { dmg: 1, kb: -5, up: 1, arc: 360, range: 1, tech: true };
// magic: the last supper sister's lantern lights your arrows; fire arrows burn it, green jars refill it
const MP_MAX = 32, MP_COST = 4;
player.canFire = () => !!G.hasMagic && G.mp >= MP_COST;   // (at the tournament Oska takes it off you: see oskaOi)
function setMP(v) { G.mp = Math.max(0, Math.min(MP_MAX, v)); hud.mp(G.mp, MP_MAX, !!G.hasMagic); }
// a small foe on the line takes a knock and freezes where it stands, pulsing, for the hero to beat on; an archer
// loses its bow to the claw (no harm done) and draws a sword. Bosses shrug it off.
chain.hooks.foe = (a, b) => {
  for (const e of enemies.alive()) {
    if (segDist(a, b, e.center) > e.T.r * e.T.scale + 0.3) continue;
    const g = e.isBoss ? grunts.own(e) : null;
    if (e.isBoss && !g) continue;
    if (g?.kind === 'archer' && !g.sword) { chain.carry(grunts.chainHit(g)); fx.sparks(e.center, 0xffd870, 10, 5); return true; }
    if (g) grunts.chainHit(g); else enemies.freeze(e);
    enemies.hit(e, { pos: player.pos.clone(), facing: 0 }, CHAIN_HIT, 0);
    onPlayerHit(e, CHAIN_HIT);
    return true;
  }
  return false;
};
chain.hooks.arrive = () => sfx('land', { rate: 0.8 });
proj.onArrow = (p) => {
  if (G.inGharn) return gk.onArrow(p);
  if (archery.on && archery.onArrow(p)) return true;
  if (G.inGrotto) { const h = grottos.arrowAt(p.pos); if (h) { grottoHit(h); return true; } return false; }
  return G.inSky ? skyBase.onArrow(p) || wisp.onArrow(p) : keep.onArrow(p) || ghosts.onArrow(p) || throne.onArrow(p);
};
const box = new TextBox(sfx);
box.filter = devIcons;   // (Pip's lines show the buttons as pictures)
function refreshHints() {
  for (const el of document.querySelectorAll('[data-dev]')) {
    if (DEV.mode === 'touch' && el.dataset.touch) el.textContent = el.dataset.touch;
    else el.innerHTML = iconHTML(devIcons(el.dataset.dev));
  }
  $('ctl').classList.toggle('pad', DEV.mode === 'pad');
  if (['pause', 'titlemenu', 'shop'].includes(G?.state)) renderMenu();
  if (G?.state === 'gameover' && G.goStage === 'menu') renderGO();
}
input.onDevice = (d) => {
  DEV.mode = d;
  document.body.classList.toggle('touchmode', d === 'touch');
  $('tapkey').textContent = d === 'touch' ? 'TAP TO START' : 'PRESS ANY KEY OR BUTTON';
  refreshHints();
};
hud.hearts(player.hearts, player.maxHearts);

// fairy companion
const fairy = new THREE.Group();
fairy.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), ps1Mat({ color: 0xeaf6ff, emissive: true, fog: false })));
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x9fd8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
halo.scale.setScalar(0.5);
fairy.add(halo);
const wingMat = ps1Mat({ map: T.wing, color: 0xd8f0ff, emissive: true, alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
const wings = [-1, 1].map((s) => {
  const w = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.07).translate(s * 0.05, 0.02, 0), wingMat);
  fairy.add(w);
  return w;
});
fairy.position.copy(player.pos).add(V(0.5, 1.3, 0));
scene.add(fairy);

const marker = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 4).rotateX(Math.PI), ps1Mat({ color: 0xff5040, emissive: true, fog: false }));
marker.visible = false;
scene.add(marker);

// grass cuttings
const bits = Array.from({ length: 48 }, () => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), ps1Mat({ color: 0x5aa83a, side: THREE.DoubleSide }));
  m.visible = false;
  m.userData = { v: V(0, 0, 0), life: 0 };
  scene.add(m);
  return m;
});
let bitI = 0;
function burst(p) {
  for (let i = 0; i < 6; i++) {
    const b = bits[bitI++ % bits.length];
    b.position.copy(p);
    b.userData.v.set(rnd(-1.5, 1.5), rnd(2, 4.5), rnd(-1.5, 1.5));
    b.userData.life = 0.9;
    b.visible = true;
  }
}

// hearts: drops fall and fade; platform rewards float and stay
const heartGeo = new THREE.ShapeGeometry(heartShape, 3);
const heartMat = ps1Mat({ color: 0xff3048, emissive: true, side: THREE.DoubleSide });
const pickups = [];
function spawnHeart(p, still = false) {
  const m = new THREE.Mesh(heartGeo, heartMat);
  m.position.copy(p);
  m.userData = { vy: still ? 0 : 4, life: still ? Infinity : 18, still, base: p.y };
  if (still) m.scale.setScalar(1.8);
  scene.add(m);
  pickups.push(m);
}
world.rewards.forEach((p, i) => { spawnHeart(p, true); if (world.platforms?.[i]) world.platforms[i].heart = pickups.at(-1); });
// the tournament's course clear: the stepping stones up to hearts near it are put away while it runs (and back after)
function platformsAway(on) {
  if (!!G.platAway === on) return;
  G.platAway = on;
  for (const pl of world.platforms || []) {
    const hide = on && Math.hypot(pl.x - player.pos.x, pl.z - player.pos.z) < 130;
    if (!hide && !pl.away) continue;
    pl.away = hide;
    for (const m of pl.meshes) m.visible = !hide;
    for (const so of pl.solids) if (so) so.off = hide;
    if (pl.heart) pl.heart.visible = !hide;
  }
}
const jarGeo = new THREE.LatheGeometry([[0, 0], [0.09, 0.01], [0.115, 0.07], [0.1, 0.14], [0.05, 0.17], [0.045, 0.21], [0.065, 0.225], [0, 0.235]].map(([r, y]) => new THREE.Vector2(r, y)), 7);
const glowSprite = (color, size, opacity = 1) => {
  const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.scale.setScalar(size);
  return g;
};
// magic: a glowing green orb (what foes leave behind), a flask with the same orb in it (grass, bushes,
// mushrooms), or the big flask from a keep chest (all of it)
const orbGeo = new THREE.IcosahedronGeometry(0.075, 1), orbMat = ps1Mat({ color: 0xc8ffd0, emissive: true });
const flaskGlass = ps1Mat({ color: 0xd8f4ff, transparent: true, opacity: 0.38, emissive: true });
function makeOrb(sc = 1) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(orbGeo, orbMat));
  g.userData.glow = glowSprite(0x3aff70, 0.6);
  g.add(g.userData.glow);
  g.scale.setScalar(sc);
  return g;
}
function makeFlask() {
  const g = new THREE.Group(), f = XT.Flask.clone();
  f.traverse((o) => { if (o.isMesh && /Glass/.test(o.material.name)) { o.material = flaskGlass; o.renderOrder = 4; } });
  g.add(f);
  const orb = makeOrb(1.05);
  orb.position.y = 0.09;
  orb.userData.glow.scale.setScalar(0.3);
  g.add(orb);
  g.userData.glow = orb.userData.glow;
  return g;
}
function spawnMagic(p, kind = 'orb') {
  const g = kind === 'orb' ? makeOrb(1.25) : makeFlask();
  if (kind !== 'orb') g.scale.setScalar(kind === 'big' ? 2.6 : 1.7);
  g.position.copy(p);
  const a = Math.random() * Math.PI * 2, sp = kind === 'orb' ? 1 + Math.random() * 1.2 : 0.5;
  g.userData = { ...g.userData, vy: 4, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, life: 22, still: false, base: p.y, mp: kind === 'big' ? MP_MAX : kind === 'flask' ? 12 : 5, orb: kind === 'orb', spin: 1.5 };
  scene.add(g);
  pickups.push(g);
}
const spawnJar = (p, big = false) => spawnMagic(p, big ? 'big' : 'flask');

// money: long six-sided crystal spikes (extras.glb Extra_Gem): flat facets that flash as they turn, a soft glow, a twinkle.
// Green 1, blue 5, red 20 out in the world; purple 50 (the Carapace Thief drops one) and yellow 100 (only the Iron Shell
// drops one) are held up when picked up, and quest pay and prizes come as a bundle of them, held up
const GEM = { 1: [0x2aff5a, 0x50ff88], 5: [0x3a9cff, 0x70c0ff], 20: [0xff2a3a, 0xff7080], 50: [0xa040ff, 0xd090ff], 100: [0xffd21a, 0xfff07a] };
const GEM_WORD = { 100: 'yellow', 50: 'purple', 20: 'red', 5: 'blue', 1: 'green' };
const DENOMS = [100, 50, 20, 5, 1];
const gemMat = Object.fromEntries(Object.entries(GEM).map(([v, c]) => [v, ps1Mat({ color: new THREE.Color(c[0]).multiplyScalar(1.5) })]));
// n gems as the fewest gems: the biggest first (250: yellow, yellow, purple)
function gemSplit(n) { const out = []; for (const d of DENOMS) while (n >= d) { out.push(d); n -= d; } return out; }
// what a bundle is, in Pip's words: "Two yellows and a purple!"
function gemWords(n) {
  const c = {}; for (const d of gemSplit(n)) c[d] = (c[d] || 0) + 1;
  const NUM = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const parts = DENOMS.filter((d) => c[d]).map((d) => (c[d] === 1 ? `a ${GEM_WORD[d]}` : `${NUM[c[d]] || c[d]} ${GEM_WORD[d]}s`));
  const t = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || '';
  return t.charAt(0).toUpperCase() + t.slice(1) + '!';
}
// a bundle of gems: fanned out from one point like a spread of notes, the biggest in the middle (one gem: just that
// gem). userData.fan(k): 0 closed (one stack), 1 spread
function makeGemBundle(n, max = 7) {
  const list = gemSplit(n).slice(0, max), order = [];
  list.forEach((v, i) => (i % 2 ? order.push(v) : order.unshift(v)));
  const b = new THREE.Group(), k = order.length;
  order.forEach((v, i) => {
    const m = XT.Gem.clone();
    m.traverse((o) => { if (o.isMesh) o.material = gemMat[v]; });
    m.scale.setScalar(v >= 50 ? 1.15 : 1);
    m.userData.off = i - (k - 1) / 2; m.userData.z = -i * 0.004;
    b.add(m);
  });
  b.userData.fan = (f) => {
    for (const m of b.children) {
      const o = m.userData.off;
      if (o === undefined) continue;
      m.position.set(o * 0.115 * f, 0.21 - Math.abs(o) * 0.03 * f, m.userData.z - Math.abs(o) * 0.012 * f);
      m.rotation.z = -o * 0.27 * f;
    }
  };
  b.userData.fan(1);
  const glow = glowSprite(GEM[list[0] || 1][1], 0.55, 0.6); glow.position.y = 0.22; b.add(glow);
  b.userData.holdScale = 1.8;
  return b;
}
// paid: the gems go in the purse, and the hero raises them closed, fans them out like a spread of notes to the camera
// while Pip says what they are (by itself, no button), then closes the fan and tucks it away at the hip
function payBundle(n, title, line, after) {
  setCoins(G.coins + n);
  readyHands();
  const b = makeGemBundle(n), hand = player.bone('handL'), hips = player.bone('hips'), at = V(), hp = V();
  b.userData.fan(0);
  scene.add(b);
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  let open = 0, tuck = 0, rang = false, cut = true;
  const near = (dt) => {
    player.model.updateMatrixWorld(true);
    hand.getWorldPosition(at); at.y += 0.08;
    if (tuck > 0) { hips.getWorldPosition(hp); hp.x += (at.x - hp.x) * 0.5; hp.z += (at.z - hp.z) * 0.5; at.lerp(hp, ease(tuck)); }   // (to the hip on that side)
    b.position.copy(at);
    b.rotation.y = Math.atan2(camera.position.x - at.x, camera.position.z - at.z);   // (the spread faces us)
    b.scale.setScalar(1.7 * (1 - 0.9 * ease(tuck)));
    b.userData.fan(ease(open));
    const p = player.pos, a = player.facing + 0.5;
    shot(V(p.x + Math.sin(a) * 2.6, p.y + 1.5, p.z + Math.cos(a) * 2.6), p.clone().add(V(0, 1.4, 0)), cut ? 1 : dt, cut ? 60 : 4);   // (a cut to it first: no swing past the hand)
    cut = false;
  };
  const text = `${line ? line + ' ' : ''}${gemWords(n)}`;
  startStory([
    { enter: () => { player.clearLayers(0.05); player.layer('Raise', { ts: 1, fadeIn: 0.12, keep: true }); hud.banner(title, ''); sfx('gembig', { vol: 0.8 }); },
      until: (t) => t > 1.2, tick: (dt, t) => { open = (t - 0.45) / 0.45; if (t > 0.45 && !rang) { rang = true; sfx('gem', { rate: 1.25, vol: 0.7 }); } near(dt); } },
    { say: 'PIP', text, ...PIP, auto: 1.4 + text.length * 0.045, tick: near },
    { until: (t) => t > 0.95, enter: () => { player.clearLayers(0.3); rang = false; },
      tick: (dt, t) => { open = 1 - t / 0.3; tuck = (t - 0.25) / 0.55; if (tuck >= 1 && !rang) { rang = true; b.visible = false; sfx('gem', { rate: 0.85, vol: 0.7 }); } near(dt); } },
  ], () => { scene.remove(b); player.toFree(0.2); after?.(); });
}
function spawnGem(p, v = 1) {
  const g = new THREE.Group(), m = XT.Gem.clone();
  m.traverse((o) => { if (o.isMesh) o.material = gemMat[v]; });
  g.add(m);
  const glow = glowSprite(GEM[v][1], v >= 20 ? 0.7 : 0.55, 0.5);
  g.add(glow);
  g.position.copy(p);
  g.scale.setScalar(v >= 50 ? 2.1 : v >= 20 ? 1.9 : v >= 5 ? 1.6 : 1.35);
  const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 1.8;
  g.userData = { vy: 4.5 + Math.random() * 2, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, life: 30, still: false, base: p.y, coin: v, glow, gem: true, spin: 2.4 + Math.random() };
  scene.add(g);
  pickups.push(g);
}
function dropGems(p, total) {
  while (total > 0) { const v = total >= 20 ? 20 : total >= 5 ? 5 : 1; total -= v; spawnGem(p.clone().add(V(rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3))), v); }
}

// weather: snow (cold biome) and rain (storm)
const snowN = 700;
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(snowN * 3).map(() => (Math.random() - 0.5) * 40), 3));
const snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0, depthWrite: false });
const snow = new THREE.Points(snowGeo, snowMat);
snow.frustumCulled = false;
scene.add(snow);
const rainN = 1400;
const rainPos = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) { const x = rnd(-22, 22), y = rnd(-6, 16), z = rnd(-22, 22); rainPos.set([x, y, z, x - 0.12, y - 0.7, z], i * 6); }
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({ color: 0xa8b8d8, transparent: true, opacity: 0, depthWrite: false });
const rain = new THREE.LineSegments(rainGeo, rainMat);
rain.frustumCulled = false;
scene.add(rain);

// props flying between sockets (shield steal / return)
const flights = [];
function flyProp(g, toFn, dur, onDone) {
  g.updateWorldMatrix(true, false);
  const from = g.matrixWorld.clone();
  g.removeFromParent();
  scene.add(g);
  g.matrix.copy(from);
  g.matrixWorldNeedsUpdate = true;
  flights.push({ g, from, toFn, t: 0, dur, onDone });
}
function updateFlights(dt) {
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.dur), e = k * k * (3 - 2 * k);
    const p0 = V(0, 0, 0), q0 = new THREE.Quaternion(), s0 = V(0, 0, 0), p1 = V(0, 0, 0), q1 = new THREE.Quaternion(), s1 = V(0, 0, 0);
    f.from.decompose(p0, q0, s0);
    f.toFn().decompose(p1, q1, s1);
    const p = p0.lerp(p1, e).add(V(0, Math.sin(Math.PI * k) * 1.6, 0));
    const q = q0.slerp(q1, e).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (1 - e) * Math.PI * 6));
    f.g.matrix.compose(p, q, s0.lerp(s1, e));
    f.g.matrixWorldNeedsUpdate = true;
    if (Math.random() < 0.6) fx.sprite(p, 0xfff2b0, { life: 0.3, size: 0.3 });
    if (k >= 1) { flights.splice(i, 1); f.onDone?.(); }
  }
}
// locks sprung by their keys: off the door with a little toss, a bounce on the floor, a while lying there, then gone
const looseLocks = [];
function updateLooseLocks(dt) {
  for (let i = looseLocks.length - 1; i >= 0; i--) {
    const L = looseLocks[i]; L.t += dt;
    if (!L.rest) {
      L.v.y -= 14 * dt; L.o.position.addScaledVector(L.v, dt);
      L.o.rotation.x += L.spin.x * dt; L.o.rotation.z += L.spin.z * dt;
      const gy = world.ground(L.o.position.x, L.o.position.z, L.o.position.y + 0.6) + 0.1;
      if (L.o.position.y <= gy && L.v.y < 0) {
        L.o.position.y = gy;
        if (Math.abs(L.v.y) > 2.5) { L.v.y *= -0.3; L.v.x *= 0.45; L.v.z *= 0.45; sfx('clank', { at: L.o.position.clone(), rate: 1.6, vol: 0.45 }); } else L.rest = true;
      }
    }
    if (L.glow) L.glow.material.opacity = L.glowA * Math.max(0, 1 - L.t / 1.6);   // (the light goes out of it as it falls)
    if (L.t > 7) { L.o.removeFromParent(); looseLocks.splice(i, 1); }
  }
}
// a lock opened with its key, the same for every one (the dungeons' doors and boss doors, Gharn's roof door): up to it,
// the key out and into the lock, a turn and a click, the lock springs off and drops to the floor (the key still in it),
// and what it held opens. pop: at the spring (the bars lift, the door swings: swing(u) runs on for `hold` s); done: after
// Gharn's own key: the boss key's shape in his dark iron
function gharnKey() {
  const key = XT.BossKey.clone();
  key.traverse((m) => { if (m.isMesh) { m.material = [].concat(m.material).map((x) => { const y = x.clone(); y.uniforms?.uColor?.value.multiply(new THREE.Color(0.55, 0.5, 0.62)); return y; }); if (m.material.length === 1) m.material = m.material[0]; } });
  return key;
}
function unlockScene({ lock, key, keyScale = 1, pop, done, swing, hold = 0.5 }) {
  lock.updateMatrixWorld(true);
  const at = lock.getWorldPosition(V(0, 0, 0)), n = player.pos.clone().sub(at).setY(0);
  if (n.lengthSq() < 1e-4) n.set(-Math.sin(player.facing), 0, -Math.cos(player.facing));
  n.normalize();
  const side = V(n.z, 0, -n.x), stand = at.clone().addScaledVector(n, 0.85);
  stand.y = world.ground(stand.x, stand.z, player.pos.y + 1.2);
  const k = key.clone(); k.scale.multiplyScalar(keyScale); k.visible = false; scene.add(k);
  const len = new THREE.Box3().setFromObject(k).getSize(V(0, 0, 0)).y;   // (the keys stand along their own Y: the bow up, the bit down)
  const hit = new THREE.Raycaster(at.clone().addScaledVector(n, 3).add(V(0, 0.05, 0)), n.clone().negate(), 0, 4).intersectObject(lock, true)[0];
  const front = hit ? hit.point.setY(at.y) : at.clone().addScaledVector(n, 0.12);   // (the lock's face, however big the lock)
  const hole = front.addScaledVector(n, len * 0.3);   // (the bit in, the bow out)
  const hand = () => player.bone?.('handR')?.getWorldPosition(V(0, 0, 0)) || player.pos.clone().add(V(0, 1.2, 0));
  const cam = (dt) => shot(stand.clone().addScaledVector(n, 1.9).addScaledVector(side, 1.4).add(V(0, 1.1 + Math.max(0, at.y - stand.y - 1.5), 0)), hole.clone().lerp(stand.clone().add(V(0, 1.1, 0)), 0.3), dt, 5);
  const face = () => { player.facing = Math.atan2(at.x - player.pos.x, at.z - player.pos.z); };
  const aim = (twist) => { k.lookAt(at); k.rotateX(-Math.PI / 2); k.rotateY(twist); };   // (its bit into the lock, then turned on its shaft)
  let L = null, clicked = false, flew = false;
  const spring = () => {   // the lock off its door: a copy flies, the key still in it
    flew = true;
    const fl = lock.clone(); fl.position.copy(at); fl.quaternion.copy(lock.getWorldQuaternion(new THREE.Quaternion())); fl.scale.copy(lock.getWorldScale(V(0, 0, 0)));
    scene.add(fl); fl.attach(k);
    lock.visible = false;
    const gl0 = lock.userData.glow;   // (a boss lock's glow: it goes with the skull, fading as it falls)
    let gl = null;
    if (gl0) { gl0.updateMatrixWorld(true); gl = gl0.clone(); gl.material = gl0.material.clone(); gl0.getWorldPosition(gl.position); gl0.visible = false; gl0.userData.gone = true; scene.add(gl); fl.attach(gl); }
    looseLocks.push({ o: fl, glow: gl, glowA: gl?.material.opacity ?? 1, v: n.clone().multiplyScalar(1.6).addScaledVector(side, (Math.random() - 0.5) * 1.2).add(V(0, 3.0, 0)), spin: V(7 + Math.random() * 4, 0, (Math.random() - 0.5) * 6), t: 0 });
    sfx('clank', { at, rate: 1.2 }); fx.sparks(at.clone(), 0xffd060, 14, 4);
    pop?.();
  };
  startStory([
    { until: (t) => t > 0.6 || Math.hypot(stand.x - player.pos.x, stand.z - player.pos.z) < 0.05,   // (a step or two up to it: legs at the pace)
      tick: (dt) => { const d = stand.clone().sub(player.pos).setY(0), l = d.length(); if (l > 0.02) player.pos.addScaledVector(d.normalize(), Math.min(l, 2.4 * dt)); face(); cam(dt); } },
    { until: (t) => t > 1.1,
      enter: () => { face(); player.clearLayers(0.1); if (player.armed) player.setArmed(false); L = player.layer('Point', { mask: player.UPPER, fadeIn: 0.15, keep: true }); k.visible = true; },
      tick: (dt, t) => {
        face(); cam(dt);
        if (t < 0.3) { k.position.copy(hand()); aim(0); }
        else if (t < 0.62) { const u = (t - 0.3) / 0.32, e = u * u * (3 - 2 * u); k.position.copy(hand().lerp(hole, e)); aim(0); }
        else { const u = Math.min(1, Math.max(0, (t - 0.7) / 0.22)); k.position.copy(hole); aim(u * Math.PI / 2); if (t > 0.9 && !clicked) { clicked = true; sfx('unlock', { at }); fx.sparks(hole.clone(), 0xffe9a0, 8, 2.5); } }
      } },
    { until: (t) => t > hold, enter: () => { spring(); if (L) { player.endLayer(L, 0.25); L = null; } }, tick: (dt, t) => { cam(dt); swing?.(Math.min(1, t / Math.max(0.01, hold))); } },
  ], () => { if (L) player.endLayer(L, 0.2); if (!flew) { scene.remove(k); lock.visible = false; pop?.(); } swing?.(1); done?.(); });
}
const shieldOnBoss = () => boss.shieldSocket.matrixWorld.clone().multiply(new THREE.Matrix4().makeScale(2.2, 2.2, 2.2)).multiply(player.shieldRestInv);
const shieldOnHero = () => { const s = player.sockets.shieldBack; return s.bone.matrixWorld.clone().multiply(player.boneInv(s.bone)).multiply(s.M); };

// ---------------------------------------------------------------- state
const G = { state: 'title', time: 0, visited: [false, false, false], got: [false, false, false],
  region: null, cand: null, candT: 0, endT: 0, denyT: 0, hitstop: 0, slow: 0, combo: 0, comboT: 0, kills: 0, tip: null,
  bossStarted: false, bossDone: false, storm: 0, stormWant: 0, lightT: 5, flashT: 0, thunderT: -1, cine: null, lastPhase: 0,
  fairy: null, talking: null, swordDrawn: false, beastsDone: false, hasBow: false, hasChain: false, hasMagic: false, mp: 0, adv: false, beasts: [false, false, false],
  throneDone: false, huntOn: false, skyOpen: false, inSky: false, hasBoots: false, hasHammer: false, wispDone: false, shellDone: false };
const atm = { fog: new THREE.Color(...HUB.fog), zen: new THREE.Color(...HUB.zen), near: HUB.near, far: HUB.far,
  sun: new THREE.Color(...HUB.sun), amb: new THREE.Color(...HUB.amb), snow: 0 };
const NIGHT = { fog: [0.07, 0.08, 0.13], zen: [0.02, 0.02, 0.05], near: 10, far: 70, sun: [0.28, 0.3, 0.45], amb: [0.17, 0.18, 0.28] };
window.__game = { G, world, player, rig, input, chain, enemies, boss, castle, proj, fx, seed, npcs, box, beasts, rider, keep, camera, ghosts, throne, skyBase, wisp, shell, shade,
  tp: (x, z) => player.spawn(V(x, world.ground(x, z, world.terrain(x, z) + 3), z), player.facing), grab: (k, held) => { if (!held) G.metBram = true; grab(k, true); if (!held) for (const j of heldSigils()) world.place(j); syncHeld(); }, hud, input, begin: () => start(),
  story: (n) => ({ onBeastsDone, afterSword, giveBow, enterKeep, leaveKeep, afterThrone, startHunt, enterSky, leaveSky })[n]?.(),
  // jump to Act 2 with everything Act 1 gives (debug)
  act2: (opts = {}) => {
    Object.assign(G, { metBram: true, bossStarted: true, bossDone: true, swordDrawn: true, hasBow: true, gateOpen: true, hasChain: true, hasMagic: true, throneDone: true, huntOn: true, ghostsDone: true });
    world.takeSword(); player.equipLegend(); fx.setTrail(true); hud.legend = true; setMP(MP_MAX);
    rider.state = 'gone'; rider.root.visible = rider.rig.visible = false;
    G.beasts = [true, true, true]; [0, 1, 2].forEach((k) => buildVillage(k, true));
    G.beastsDone = G.skyOpen = true; castle.start(); castle.progress = 1; castle.sink(); castle.sinkT = 99; isle.show(true);
    if (opts.boots) G.hasBoots = true;
    if (opts.hammer) G.hasHammer = true;
    if (opts.sky) enterSky();
  } };
$('loading').classList.add('hidden');
refreshHints();

// ---------------------------------------------------------------- combat wiring
function onPlayerHit(e, m) {
  if (m.legend) {   // gold bursts and a bright glint for the sword from the stone
    const c = e.center;
    fx.sparks(c, 0xffd870, 12, 7);
    fx.sparks(c, 0xffffff, 6, 5);
    fx.ring(c, 0xffe8a0, 1.6 + m.dmg * 0.4, 0.3);
    sfx('lting', { vol: 0.7 });
  }
  G.hitstop = Math.max(G.hitstop, m.dmg >= 2 ? 0.09 : 0.055);
  G.combo++;
  G.comboT = 1.8;
  hud.combo(G.combo);
  fx.shake = Math.max(fx.shake, 0.2 + 0.12 * m.dmg);
  sfx('hit');
}
// mostly green gems; now and then magic or a heart; a stinker only rarely. Mushrooms and crystals can hold a fairy.
const DROPS = { grass: [0, 0.004, 0.02, 0.015, 0.1], bush: [0, 0.04, 0.12, 0.14, 0.55], shroom: [0.18, 0.01, 0.08, 0.15, 0.3], crystal: [0.4, 0, 0.08, 0.12, 0.3] };
function plantDrop(p, kind) {
  const [pFairy, pPoop, pHeart, pMagic, pGem] = DROPS[kind];
  const r = Math.random(), up = (y) => p.clone().add(V(0, y, 0));
  let a = 0;
  if (r < (a += pFairy)) return spawnWildFairy(up(0.3));
  if (r < (a += pPoop)) return !G.inKeep && !under() ? spawnPoop(p) : spawnGem(up(0.3), 1);
  if (r < (a += pHeart)) return player.hearts < player.maxHearts ? spawnHeart(up(0.4)) : spawnGem(up(0.3), 1);
  if (r < (a += pMagic)) return G.hasMagic && G.mp < MP_MAX ? spawnMagic(up(0.4), 'flask') : spawnGem(up(0.3), 1);
  if (r < (a += pGem)) {
    const q = Math.random();
    if (kind !== 'grass' && q < 0.12) return spawnGem(up(0.3), 5);
    spawnGem(up(0.3), 1);
    if (kind !== 'grass' && q > 0.75) spawnGem(up(0.3), 1);
  }
}
function shroomPop(p) {
  fx.shatter(p, [0xece4d4, 0xd02818, 0xffffff], 10, 3);
  for (let k = 0; k < 6; k++) fx.sprite(p.clone().add(V(rnd(-0.2, 0.2), 0.2, rnd(-0.2, 0.2))), 0xfff0d8, { v: V(rnd(-0.4, 0.4), rnd(0.4, 1.0), rnd(-0.4, 0.4)), life: 1, size: 0.14 });
  sfx('pluck', { rate: 0.9 + Math.random() * 0.25 });
}
// a chunk on the ground takes a blow: it splits, or pops
const DEB = { cactus: [0x4a8a3a, 0x6aa84a], rockD: [0xc8a070, 0xe0c090], spire: [0xc8a070, 0xe0c090], rockS: [0x9a9aa8, 0xc8c8d0], ice: [0xbfefff, 0xffffff], log: [0x6a4a2a, 0x8a6a40] };
function debrisHit(c) {
  const col = DEB[c.kind] || [0xffffff, 0xffffff];
  fx.sparks(c.p, col[0], c.split ? 6 : 10, 3);
  if (!c.split) fx.shatter(c.p, col, 6, 2.5);
  if (c.kind === 'ice') sfx('crystal', { at: c.p, rate: 1.4, vol: 0.4 });
  else if (c.kind.startsWith('rock') || c.kind === 'spire') sfx('chip', { at: c.p, rate: 1.2, vol: 0.6 });
  else sfx('thunk', { at: c.p, rate: c.kind === 'cactus' ? 1.5 : 1.1, vol: 0.55 });
}
player.hooks.hit = (m, i, set) => {
  if (m.jar && !set.jarCatch) { set.jarCatch = true; if (jarSwingCatch()) return; }
  if (!set.surf && player.grounded) {
    set.surf = true;
    const u = underfoot();
    if (u) {
      const f = player.facing;
      if (u.k === 'water') { for (const a of [-0.7, 0, 0.7]) { const d = V(Math.sin(f + a), 0, Math.cos(f + a)), q = player.pos.clone().addScaledVector(d, (m.range || 1.6) * 0.7); if (inWater(q)) fx.splash(V(q.x, u.y, q.z), u.y, 0.9, d); } sfx('splash', { rate: 1.25, vol: 0.5 }); }
      else surfFx(0.6, V(Math.sin(f), 0, Math.cos(f)));
    }
  }
  if (m.jar && !set.jarHard && player.item === 'jar') { const q = jarHard(); if (q) { set.jarHard = true; fx.sparks(q, 0xdfe8ff, 8, 3); sfx('clank', { rate: 1.5, vol: 0.4 }); breakJar(); } }
  if (!set.cut) {
    set.cut = true;
    const cut = world.cutTufts(player.pos, player.facing);
    cut.forEach(burst);
    if (cut.some((p) => p.kind !== 'shroom')) sfx('cut');
    for (const p of cut) { if (p.kind === 'shroom') { shroomPop(p); plantDrop(p, 'shroom'); } else plantDrop(p, 'grass'); }
    if (!G.inKeep && !under()) for (const c of world.hitDebris(player.pos, player.facing, (m.range || 1.9) + 0.3)) debrisHit(c);
  }
  if (G.inKeep && !set.sw) { set.sw = dun.swordHit?.(player.pos, player.facing, m.range || 1.9); if (set.sw && m.jar) breakJar(); }
  if (G.inKeep || G.inGharn) for (const h of world.strike(player.pos, player.facing, m.range || 1.9, false, set.pots ||= new Set())) if (h.kind === 'pot') sceneryHit(h);   // (the halls' pots)
  if (G.inGrotto) for (const h of grottos.strike(player.pos, player.facing, m.range || 1.9)) grottoHit(h, m);
  if (!G.inKeep && !under()) {
    const legend = player.bladeName === 'LegendSword' && (!m.tech || m.blade);
    const hits = world.strike(player.pos, player.facing, (m.range || 1.9) + (legend ? 0.55 : 0), legend, set.scen ||= new Set(), !!m.bash);
    if (!set.fish) { set.fish = true; for (const p of riverFishStruck(player.pos, player.facing, m.range || 1.9)) grottoHit({ kind: 'fish', p }); }
    for (const h of hits) { if (h.kind === 'ice' && h.res === 'gone') poundHit(h); else sceneryHit(h); }   // (a bashed crystal shatters: a fairy inside, often)
    if (m.jar && hits.some((h) => ROCK[h.kind])) breakJar();
  }
  if (m.fist && !set.thud && enemies.alive().some((e) => e.center.distanceTo(player.pos) < (m.range || 1.4) + 0.9)) { set.thud = true; sfx('punch', { rate: 0.9 + Math.random() * 0.25 }); }
  const mm = player.bladeName === 'LegendSword' && !m.tech ? { ...m, dmg: m.dmg + 1, range: m.range + 0.55, legend: true } : m;
  enemies.hitTest(player, mm, i, set, (e) => onPlayerHit(e, mm));
  if (proj.swordDeflect(player, m, enemies)) { G.hitstop = Math.max(G.hitstop, 0.06); }
};
function grottoHit(h, m) {
  if (h.kind === 'spear') { zapSpear(null, true); return; }
  if (h.kind === 'ping') { fx.sparks(h.p, 0xffe070, 12, 4); sfx('lting', { rate: 1.7, vol: 0.6 }); return; }   // (an arrow: the spire just rings)
  if (h.kind === 'fish') { fx.sparks(h.p, 0xbfe8ff, 10, 3); sfx('splash', { rate: 1.3 }); spawnHeart(h.p.clone()); return; }   // a fish: always a heart
  if (h.kind === 'crystal') { fx.shatter(h.p, [0x8ae8ff, 0xffffff], 12, 3.5); sfx('chip'); sfx('clank', { rate: 1.25, vol: 0.4 }); if (m?.jar) breakJar(); }
  else { fx.shatter(h.p, [0x5affd8, 0xd8e8e0, 0xffffff], 10, 3); sfx('pluck', { rate: 0.9 + Math.random() * 0.25 }); }
  spawnGem(h.p.clone().add(V(0, 0.2, 0)), 1);   // always a green coin
}
// the fairy fountain's golden spire: only an arrow may touch it. A blade, a fist, a kick, the hammer, the Chainshot's
// claw (the zap runs back up the chain) or the hero's own hands: ZAP, knocked flat like a horse's buck, half a heart
function zapSpear(chainFrom = null, strike = false) {
  const r = G.inGrotto;
  if (!r?.spear || G.time - (G.zapT ?? -9) < 1.2) return;
  G.zapT = G.time;
  const sp = r.spear.p;
  fx.sparks(sp.clone(), 0xfff0a0, 22, 6);
  fx.ring(sp.clone(), 0xffe070, 1.4, 0.3);
  if (chainFrom) for (let k = 1; k < 7; k++) fx.sparks(sp.clone().lerp(chainFrom, k / 7), 0xfff6c0, 4, 2);
  fx.sparks(player.pos.clone().add(V(0, 1, 0)), 0xfff6c0, 14, 4);
  sfx('lting', { rate: 1.8, vol: 0.9 }); sfx('magic', { rate: 0.6, vol: 0.7 });
  fx.shake = Math.max(fx.shake, 0.5); G.hitstop = Math.max(G.hitstop, 0.1);
  if (player.hurt(1, sp.clone().setY(player.pos.y), true)) { sfx('land', { rate: 0.6, vol: 1.2 }); pipToast('Zap! Only an arrow may touch that.', 15); }
  if (strike) spearStruck();
}
// an easter egg: strike the spire three times and the fountain's fairies that are left turn into goblins and skeletons.
// The next visit only one fairy waits there, until you come and go without starting it again. Pip keeps it light:
// every skeleton felled in there is chop suey
const CHOP = ['Chop suey!', 'Chop suey, extra crunchy!', 'One order of chop suey, coming right up!', 'Chop suey! ...Now I\'m hungry.',
  'Chop chop! Suey!', 'That\'s what I call chop suey!', 'Chop suey to go!'];
function spearStruck() {
  G.spearHits = (G.spearHits || 0) + 1;
  if (G.eggAll) return;
  if (G.spearHits === 2) { pipSay('Stop that! The fairies are watching... and they look upset.', 'spear2'); return; }
  if (G.spearHits < 3) return;
  if (G.grottoHole) G.grottoHole.lean = true;
  const left = fairies.list.filter((f) => f.fountain);
  G.eggAll = []; G.eggFoes = [];
  pipSay(left.length ? 'Uh oh. You made the fairies ANGRY!' : 'Huh. Nobody left to get angry. Lucky!', 'eggturn');
  G.eggQ = left.map((f, i) => ({ at: G.time + 0.3 + i * 0.38, f, i }));   // (one by one, on the game's clock)
}
function turnFairy({ f, i }) {
  const r = G.inGrotto;
  if (!r || !fairies.list.includes(f)) return;
  const at = f.g.position.clone(), p = at.clone();
  p.y = world.ground(p.x, p.z, r.C.y + 1.2);
  fx.sparks(at, 0xb060ff, 16, 4); fx.ring(p.clone().add(V(0, 0.1, 0)), 0x8040c0, 1.6, 0.4); fx.dust(p.clone(), 10, 0x6a4a80);
  sfx('ghost_laugh' + (1 + (i % 3)), { rate: 1.3, vol: 0.6 });
  fairies.remove(f);
  const c = grunts.spawn(i % 2 ? 'skeleton' : 'goblin', p, { yaw: Math.atan2(player.pos.x - p.x, player.pos.z - p.z) });
  if (c) { c.egg = true; c.state = 'chase'; c.g.play('Run', 0.2); G.eggAll.push(c); G.eggFoes.push(c); }
}
player.hooks.ring = (m) => {
  const p = player.pos.clone().addScaledVector(player.F, 0.7);
  fx.ring(p, 0xfff0c0, m.range, 0.45);
  fx.dust(p, 8);
  fx.shake = Math.max(fx.shake, m.shake || 0.6);
  sfx('slam', { vol: 0.7 });
  if (player.item === 'hammer') { fx.ring(p.clone().add(V(0, 0.1, 0)), 0xffa040, 3.4, 0.5); sfx('pound', { vol: 0.7 }); quake(p, 1, false); }   // the hammer's weight in the stomp too
};
player.hooks.plunge = (pm) => {
  const r = pm?.slam ?? 3.4;
  const m = { range: r, arc: 360, dmg: 3, kb: 9, up: 6, tech: true };
  enemies.hitTest(player, m, 0, new Set(), (e) => onPlayerHit(e, m));
  for (const p of world.cutTufts(player.pos, player.facing)) { burst(p); if (p.kind === 'shroom') { shroomPop(p); plantDrop(p, 'shroom'); } else plantDrop(p, 'grass'); }
  fx.ring(player.pos.clone(), pm?.tech ? 0xffb060 : 0xfff0c0, r + 0.8, 0.5);
  fx.dust(player.pos.clone(), 12);
  fx.shake = 1.1;
  G.hitstop = Math.max(G.hitstop, 0.07);
  sfx('slam');
  if (player.item === 'hammer') { fx.ring(player.pos.clone().add(V(0, 0.1, 0)), 0xffa040, 3.4, 0.5); sfx('pound', { vol: 0.7 }); quake(player.pos.clone(), 1, false); }   // a plunge with the hammer out lands like a pound
};
// a swing meets the scenery: bushes burst (mostly gems), a cactus loses a piece at a time (the pieces lie about
// and can be cut smaller); trees shed leaves and bark with a dull thunk; rocks and ice ring and shed chips; the
// sword from the stone fells trees
const ROCK = { rockD: 0xc8a070, spire: 0xc8a070, rockS: 0x9a9aa8, ice: 0xbfefff };
function sceneryHit(h) {
  const up = (k) => h.p.clone().add(V(rnd(-0.4, 0.4), rnd(0, k), rnd(-0.4, 0.4)));
  if (h.kind === 'bush') {
    burst(h.p); burst(h.p.clone().add(V(0, 0.3, 0)));
    fx.sparks(h.p, 0x4a8a2a, 14, 4);
    sfx('leaves');
    plantDrop(h.p, 'bush');
  } else if (h.kind === 'cactus') {
    fx.shatter(h.p, [0x4a8a3a, 0x6aa84a, 0x3a6a2a], h.cut ? 16 : 8, 4);
    sfx('thunk', { rate: 1.3, vol: 0.8 }); sfx('cut', { rate: 0.75, vol: 0.7 });
    if (h.cut && Math.random() < 0.4) dropGems(h.p.clone().add(V(0, 0.3, 0)), 1);
  } else if (h.kind === 'tree' || h.kind === 'pine') {
    const leaf = h.kind === 'pine' ? 0x2a5a3a : 0x4a8a2a;
    for (let k = 0; k < (h.fell ? 18 : 9); k++) fx.sprite(up(h.fell ? 3 : 2.2).add(V(0, 1.2, 0)), Math.random() < 0.7 ? leaf : 0x6a4a2a, { v: V(rnd(-0.6, 0.6), -rnd(0.4, 1.0), rnd(-0.6, 0.6)), life: 1.2, size: 0.16 });
    fx.sparks(h.p, 0x6a4a2a, 6, 3);
    sfx('thunk', { rate: 0.85 + Math.random() * 0.15 }); sfx('leaves', { rate: 0.9, vol: 0.6 });
    if (h.fell) { fx.shake = Math.max(fx.shake, 0.6); pipSay('Timber!', 'timber', 6); }
    else { G.hitstop = Math.max(G.hitstop, 0.04); player.hv.addScaledVector(player.F, -1.5); }
  } else if (h.kind === 'pot') {   // a clay pot in the treehouse: smash, a gem or two, sometimes a heart
    fx.shatter(h.p, [0xc0784a, 0x8a5030, 0xe0a070], 12, 3);
    sfx('crumble', { rate: 1.6, vol: 0.7 }); sfx('thunk', { rate: 1.5, vol: 0.5 });
    const loot = h.s?.loot, at = h.p.clone().add(V(0, 0.3, 0));
    if (loot === 'heart') spawnHeart(at);
    else if (loot === 'magic') { if (G.hasMagic) spawnMagic(at, 'flask'); else spawnHeart(at); }
    else if (loot === 'blue') { spawnGem(at, 5); if (Math.random() < 0.4) spawnGem(at.clone().add(V(0.2, 0, 0.1)), 5); }
    else if (Math.random() < 0.35) spawnHeart(at); else dropGems(h.p.clone().add(V(0, 0.2, 0)), 1 + Math.floor(Math.random() * 3));
  } else if (ROCK[h.kind]) {
    fx.sparks(h.p, ROCK[h.kind], 10, 4);
    fx.sparks(h.p, 0xffffff, 3, 3);
    fx.dust(h.p.clone().setY(h.p.y - 0.6), 4, ROCK[h.kind]);
    if (h.kind === 'ice') { sfx('chip'); sfx('clank', { rate: 1.25, vol: 0.4 }); } else sfx('rockhit', { rate: 0.9 + Math.random() * 0.2 });
    G.hitstop = Math.max(G.hitstop, 0.05);
    player.hv.addScaledVector(player.F, -2);
  }
}

// the Quake Hammer: a pound in front shakes the floor (k: how heavy; the X string's second, leaping slam is 1.35)
player.hooks.pound = (p, k = 1) => {
  p.y = player.pos.y;
  if (G.inIce) icefish.pound(p.clone(), 1.3 * k, icefish.hero);   // (crystals, rivals, loose fish)
  sfx('pound', k > 1 ? { rate: 0.85, vol: 1.2 } : undefined);
  if (surfFx(2.2 * k, null, p) === 'water') { sfx('splash', { rate: 0.75, vol: 1 }); const y = waterY(p); fx.ripple(p.x, y, p.z, 4.2 * k, 1.6, 0.45, 0.3); }   // (a hammer in the water)
  fx.ring(p.clone().add(V(0, 0.1, 0)), 0xffa040, 3.4 * k, 0.5);
  fx.ring(p.clone().add(V(0, 0.1, 0)), 0xfff0c0, 2.2 * k, 0.35);
  fx.dust(p.clone(), Math.round(16 * k), 0x8a7a6a);
  fx.shake = Math.max(fx.shake, 1.2 * k);
  G.hitstop = Math.max(G.hitstop, 0.08 * k);
  quake(p, k, true);
};
// the hammer's weight where it lands: the X pound, and RT's ground blows with the hammer out (the charged stomp, the
// plunge, the dive kick) the same way. Plants burst, the scenery breaks, pegs drive in, heavy switches press, the Iron
// Shell flips, Shade falls; small foes are stunned and guarded ones flipped; goblins and skeletons are knocked about
// (a skeleton's buckler can't turn it). hurt: the pound's own blow (RT's moves deal theirs)
function quake(p, k = 1, hurt = true) {
  if (G.inGharn) gk.onPound(p, k);
  if (G.inJail) jail.pound(p);
  for (const t of world.cutTufts(p, player.facing)) { burst(t); if (t.kind === 'shroom') { shroomPop(t); plantDrop(t, 'shroom'); } }
  if (!G.inKeep && !under()) {
    for (const h of world.pound(p, 2.6 * k)) poundHit(h);
    for (const c of world.hitDebris(p, null, 3.2 * k, 2)) debrisHit(c);
  }
  for (const so of world.potsNear(p, 2.4 * k)) smashPot(so);   // (pots anywhere: the keep's halls, the sky base's, Gharn's)
  if (G.inSky) {
    skyBase.pound(p);
    if (shell.onPound(p, k) || shade.onPound(p)) return;
  }
  if (G.inGrotto?.boss) G.inGrotto.boss.onPound(p, k);
  else if (G.warden === 'mother') WARDENS.mother.onPound(p, k);
  const r = 3.4 * k, m = { range: 3.2 * k, arc: 360, dmg: k > 1 ? 3 : 2, kb: 7 * k, up: 6, tech: true };
  for (const e of enemies.alive()) {
    if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > r || Math.abs(e.pos.y - p.y) > 2) continue;
    if (e.isBoss) {   // of the boss-style records only the grunts feel it: a long stagger (the bosses have their own answers)
      if (!grunts.list.some((c) => c.e === e)) continue;
      enemies.hit(e, { pos: p.clone(), facing: 0 }, hurt ? { ...m, bash: true } : { ...m, dmg: 0, bash: true }, 0);
      if (hurt) onPlayerHit(e, m);
      continue;
    }
    const flip = e.guarding || e.T.guard;
    e.guarding = false;
    if (hurt) enemies.hit(e, { pos: p.clone(), facing: 0 }, m, 0);
    e.stun = Math.max(e.stun || 0, flip ? 3.5 : 2);
    if (flip) fx.sparks(e.center, 0xffffff, 10, 5);
    if (hurt) onPlayerHit(e, m);
  }
}
// the hammer meets the scenery: trees go over, crystals shatter (a fairy inside, often), rocks crack smaller
// with each pound, bushes and cacti come apart
window.__game.sceneryHit = sceneryHit;
function poundHit(h) {
  if (h.res === 'fell') {
    for (let k = 0; k < 14; k++) fx.sprite(h.p.clone().add(V(rnd(-1, 1), rnd(1.5, 3.5), rnd(-1, 1))), Math.random() < 0.7 ? (h.kind === 'pine' ? 0x2a5a3a : 0x4a8a2a) : 0x6a4a2a, { v: V(rnd(-0.6, 0.6), -rnd(0.4, 1.0), rnd(-0.6, 0.6)), life: 1.3, size: 0.18 });
    sfx('thunk', { rate: 0.6, vol: 1.2 }); sfx('leaves', { rate: 0.7 });
    pipSay('Timber!', 'timber', 6);
  } else if (h.kind === 'ice') {
    fx.shatter(h.p, [0xbfefff, 0xffffff, 0x8ad8ff], 22, 6);
    fx.sparks(h.p, 0xffffff, 10, 5);
    sfx('crystal');
    plantDrop(h.p, 'crystal');
  } else if (h.kind === 'bush') {
    burst(h.p); burst(h.p.clone().add(V(0, 0.3, 0)));
    sfx('leaves');
    plantDrop(h.p, 'bush');
  } else if (h.kind === 'cactus') {
    fx.shatter(h.p, [0x4a8a3a, 0x6aa84a, 0x3a6a2a], 18, 5);
    sfx('thunk', { rate: 1.1 });
  } else if (h.kind === 'pot') {
    sceneryHit(h);
  } else {
    fx.dust(h.p.clone().setY(h.p.y - 0.5), 10, ROCK[h.kind] || 0x9a9aa8);
    fx.sparks(h.p, ROCK[h.kind] || 0xffffff, 10, 5);
    sfx('crumble', { vol: h.res === 'gone' ? 0.9 : 0.6, rate: h.res === 'gone' ? 0.9 : 1.2 });
    if (h.res === 'gone') spawnGem(h.p.clone().add(V(0, 0.3, 0)), Math.random() < 0.75 ? 5 : 1);   // a broken rock always holds a gem: blue 5 (3 in 4) or green 1
  }
}

// the Float Boots: walk off an edge and they hold you level on a gold path; they drink magic
player.canFloat = () => !!G.hasBoots && G.bootsOn !== false && (G.mp > 0.05 || G.cr?.hatched) && !(G.inKeep && !G.inSky) && !G.inGrotto?.noFloat?.(player.pos);   // (not in the keep: its halls are for swinging and hopping)
// the boots' path: a gold tile under each step while they hold you up, fading behind you
const goldMat = ps1Mat({ color: 0xffd060, emissive: true, transparent: true, additive: true, opacity: 0.9, side: THREE.DoubleSide, fog: false });
const goldGeo = new THREE.CircleGeometry(0.34, 6).rotateX(-Math.PI / 2), goldSteps = [];
function goldStep(p) {
  const m = new THREE.Mesh(goldGeo, goldMat.clone());
  m.position.copy(p).add(V(0, 0.02, 0));
  m.rotation.y = Math.random() * Math.PI;
  scene.add(m);
  goldSteps.push({ m, t: 0 });
  for (let i = 0; i < 3; i++) fx.sprite(p.clone().add(V(rnd(-0.2, 0.2), 0.06, rnd(-0.2, 0.2))), i ? 0xfff0b0 : 0xffc040, { v: V(rnd(-0.3, 0.3), rnd(0.4, 1.0), rnd(-0.3, 0.3)), life: 0.6, size: 0.12 });
}
function updateGold(dt) {
  for (let i = goldSteps.length - 1; i >= 0; i--) {
    const s = goldSteps[i];
    s.t += dt;
    const k = s.t / 1.6;
    s.m.material.uniforms.uOpacity && (s.m.material.uniforms.uOpacity.value = 0.9 * (1 - k));
    s.m.material.opacity = 0.9 * (1 - k);
    s.m.scale.setScalar(1 + k * 0.35);
    if (k >= 1) { scene.remove(s.m); s.m.material.dispose(); goldSteps.splice(i, 1); }
  }
}
const legendGlow = world.glow(0xffd870, 0.9);
legendGlow.visible = false;
scene.add(legendGlow);
player.hooks.blade = (b, t, on) => {
  fx.trailPush(b, t, on);
  G.tip = t;
  const legend = player.bladeName === 'LegendSword';
  // the sword from the stone glows in the hand and sheds gold while it swings
  legendGlow.visible = legend && player.armed && !player.dead;
  if (legendGlow.visible) {
    legendGlow.position.copy(b).lerp(t, 0.6);
    legendGlow.material.opacity = 0.35 + Math.sin(G.time * 5) * 0.12 + (on ? 0.35 : 0);
    legendGlow.scale.setScalar(on ? 1.4 : 0.9);
  }
  if (legend && on) for (let i = 0; i < 2; i++) {
    const p = b.clone().lerp(t, 0.35 + Math.random() * 0.65);
    fx.sprite(p, Math.random() < 0.6 ? 0xffd870 : 0xffffff, { v: V(rnd(-0.4, 0.4), rnd(0.4, 1.4), rnd(-0.4, 0.4)), life: 0.4, size: 0.16 + Math.random() * 0.12 });
  }
};
player.hooks.charging = (t, kind) => {
  const full = t > (player.chg?.ctx === 'ground' ? 1.1 : 0.45);
  const at = kind === 'tech' ? player.pos.clone().add(V(0, 0.25, 0)) : G.tip;
  if (at && Math.random() < 0.7) {
    const c = kind === 'tech' ? (full ? 0xff6a20 : 0xffb060) : (full ? 0xfff2a0 : 0x9fd8ff);
    fx.sprite(at.clone().add(V(rnd(-0.15, 0.15), rnd(0, 0.2), rnd(-0.15, 0.15))), c, { life: 0.25, size: 0.2 + Math.min(t, 1.2) * 0.3, v: V(0, 1.2, 0) });
  }
  if (full && player.chg && !player.chg.pinged) { player.chg.pinged = true; sfx('charged'); }
};
player.hooks.move = (name) => { if (moveData.moves[name]?.charged) sfx('whoosh', { vol: 1.2, rate: 0.8 }); };
player.hooks.land = (v) => {
  const k = v < -2.5 ? surfFx(Math.min(2.5, 0.6 - v / 7)) : null;
  if (k === 'water' && v < -4) sfx('splash', { rate: 0.9, vol: Math.min(1, -v / 12) });
  if (v < -6) { if (!k) fx.dust(player.pos.clone(), 5); sfx('land'); }
};
player.hooks.dodge = () => fx.dust(player.pos.clone(), 4);
player.hooks.roll = () => { const f = V(Math.sin(player.facing), 0, Math.cos(player.facing)), k = surfFx(1.2, f); if (k === 'water') sfx('splash', { rate: 1.1, vol: 0.6 }); else if (!k) fx.dust(player.pos.clone(), 5); sfx('roll'); for (const so of world.potsNear(player.pos, 1.2)) smashPot(so); };
player.hooks.rolling = () => {
  const f = V(Math.sin(player.facing), 0, Math.cos(player.facing));
  for (const so of world.potsNear(player.pos.clone().addScaledVector(f, 0.5), 0.45)) smashPot(so);   // (rolled into)
  if ((G.rollFxT = (G.rollFxT || 0) - (G.dtLast || 0.016)) <= 0) { G.rollFxT = 0.11; surfFx(0.8, f); }   // (a spray all the way through the roll)
};
player.hooks.bounce = () => { fx.dust(player.pos.clone(), 6, 0xffd0d8); sfx('bounce'); };
player.hooks.draw = () => sfx('draw');
player.hooks.item = (k) => hud.item(k);
player.hooks.sheathe = () => sfx('sheathe');
player.hooks.block = (heavy) => {
  const p = player.pos.clone().addScaledVector(player.F, 0.4).add(V(0, 0.65, 0));
  fx.sparks(p, 0xffffff, heavy ? 14 : 9, 6);
  fx.shake = Math.max(fx.shake, heavy ? 0.6 : 0.3);
  G.hitstop = Math.max(G.hitstop, 0.06);
  sfx('block');
};
player.hooks.hurt = (dmg, heavy, dead) => {
  hud.hearts(player.hearts, player.maxHearts);
  hud.flash('hurt', 0.7);
  fx.shake = Math.max(fx.shake, heavy ? 1 : 0.5);
  G.hitstop = Math.max(G.hitstop, 0.06);
  G.combo = 0;
  hud.combo(0);
  sfx(dead ? 'faint' : 'hurt');
  if (dead) { hud.bossBar(false); audio.music(null, 1.2); }
};
player.hooks.dead = () => { if (!coop.onDead()) gameOver(); };   // (in a lobby with others standing: kneel for a hand up)
enemies.onKill = (e) => { G.slow = Math.max(G.slow, 0.22); G.kills++; sfx('kill', { at: e?.pos }); };
enemies.onExplode = (e, c) => {
  sfx('pop');
  if (Math.random() < 0.55) dropGems(c.clone(), Math.random() < 0.2 ? 5 : 1 + Math.floor(Math.random() * 2));
  if (player.hearts < player.maxHearts ? Math.random() < 0.35 : Math.random() < 0.1) spawnHeart(c.clone());
  // magic: green orbs (once the hero has magic)
  if (G.hasMagic && Math.random() < (G.mp < MP_MAX ? 0.55 : 0.15)) for (let k = Math.random() < 0.35 ? 2 : 1; k > 0; k--) spawnMagic(c.clone(), 'orb');
};
enemies.onClank = (foe) => {
  sfx('clank');
  G.hitstop = Math.max(G.hitstop, 0.05);
  player.hv.addScaledVector(player.F, -2.5);
  if (foe?.T?.hard) { pipSay('It\'s a rock with legs! Kick it (K / RT), or hit it with something heavy.', 'rockling', 30); return; }
  pipToast('GUARDED. KICK IT (K / RT)', 30);
};
enemies.onFire = () => sfx('fire', { vol: 0.8 });
enemies.onTaunt = (e) => sfx('roar', { at: e.pos, rate: 1.9 + Math.random() * 0.4, vol: 0.35 });   // (a summoned critter rears up at you)
enemies.onFuse = (e) => { sfx('firearrow', { at: e.pos, rate: 1.5, vol: 0.8 }); pipSay('It lit its own fuse! Knock it away, or run!', 'fusebug', 120); };
enemies.onBang = (e) => { sfx('slam', { at: e.pos, rate: 1.3 }); sfx('thunder', { at: e.pos, rate: 2.2, vol: 0.5 }); };
enemies.onGust = (e) => sfx('gust', { at: e.pos, rate: 1.5, vol: 0.8 });
enemies.onBlown = () => { sfx('whoosh', { rate: 0.9 }); pipSay('Gustlings! They can\'t hurt you, but mind the edge! Your shield will hold you down.', 'gustling', 240); };
proj.onDeflect = () => { sfx('deflect'); G.hitstop = Math.max(G.hitstop, 0.04); };
proj.onReflectHit = (e) => { e.boss?.reflectedHit?.(); onPlayerHit(e, { dmg: 2 }); };

// boss wiring
boss.hooks.hp = (hp, max) => hud.bossBar(true, 'CARAPACE THIEF', hp / max);
boss.hooks.clank = () => { sfx('clank', { at: boss.e.pos, ref: 9 }); G.hitstop = Math.max(G.hitstop, 0.05); player.hv.addScaledVector(player.F, -3); if (G.time - (G.bclankT || -9) > 5) { G.bclankT = G.time; pipToast('IT HAS YOUR SHIELD. HIT ITS BACK, OR HOLD ATTACK AND CHARGE THROUGH!', 40); } };
boss.hooks.swing = () => sfx('swing', { at: boss.e.pos, ref: 9, rate: 0.6, vol: 1.3 });
boss.hooks.leap = () => sfx('whoosh', { at: boss.e.pos, ref: 9, rate: 0.6, vol: 1.2 });
boss.hooks.slam = (p) => { fx.ring(p, 0xc070ff, 4, 0.5); fx.dust(p, 14, 0x6a5a48); fx.shake = Math.max(fx.shake, 1); sfx('slam', { at: boss.e.pos, ref: 9 }); };
boss.hooks.fire = () => sfx('fire', { at: boss.e.pos, ref: 9, rate: 0.7, vol: 1.2 });
boss.hooks.wave = () => { sfx('roar', { at: boss.e.pos, ref: 9, rate: 1.1 }); pipToast('It\'s calling its swarm!', 40); };
boss.hooks.stagger = () => { sfx('clank', { at: boss.e.pos, ref: 9, rate: 0.7 }); pipSay('It\'s reeling! Hit it now!', 'thiefstag', 30); };
boss.hooks.recover = () => pipSay('It leapt away! Break its guard again.', 'thiefrec', 40);
boss.hooks.phase2 = () => { sfx('roar', { at: boss.e.pos, ref: 9, rate: 0.85 }); fx.shake = 1.2; pipToast('It\'s furious now! Careful!', 60); };
boss.hooks.dying = () => { G.slow = 2.2; sfx('roar', { at: boss.e.pos, ref: 9, rate: 0.7 }); audio.music(null, 2); };
boss.hooks.defeated = (c) => {
  sfx('kill', { rate: 0.6, vol: 1.4 });
  G.bossDone = true;
  spawnContainer(boss.e.pos.clone().add(V(0, 1.2, 0)));   // the first heart container
  spawnGem(boss.e.pos.clone().add(V(0, 0.8, 0)), 50);   // (its purple: the only one out there)
  hud.bossBar(false);
  world.swordBeam.visible = true;   // a beam of light on the stone: the sword waits
  partyStory([...victoryBeats(ctx), ...beastDreadBeats(ctx, beasts)], () => { G.huntOn = true; faceToward(V(0, 0, 0)); hud.banner('NIGHT FALLS', ''); pipSay('The sword! Let\'s draw it from the stone!', 'drawit'); });
};

// ---------------------------------------------------------------- friends in the thief fight
// Ollo cowers on his carpet. Oska runs in from his spot, spins his big sword into the thief (a stun, never damage) and
// runs back to guard Ollo; caught by an attack on the way in, he drops to a knee a while. While it reels, Elder Bram
// throws three bolts from his staff. They show the way (a stun, then hit it), they don't win it for you.
const oska = npcs.list.find((n) => n.f.key === 'oska'), bram = npcs.list.find((n) => n.f.key === 'bram');
{   // Oska's big sword: strapped across his back; in his hand for a charge
  const sw = own(XT.Longsword.clone());
  oska.sword = sw;
  const strap = () => {
    const ch = oska.bones.chest; if (!ch) return;
    sw.matrixAutoUpdate = true; ch.add(sw);
    const ws = ch.getWorldScale(V(0, 0, 0)).x || 1;
    sw.scale.setScalar(0.78 / ws); sw.position.set(0.0, 0.3 / ws, -0.2 / ws); sw.rotation.set(Math.PI, 0, 0.62);   // (bone +Z is his front: -Z is the back)
  };
  const grip = () => npcGrip(oska.bones.handL, sw);
  oska.strap = strap; oska.grip = grip;
  strap();
}
// ---------------------------------------------------------------- goblins in the keep, skeletons in the sky base (grunts.js)
const grunts = new Grunts(scene, world, fx, enemies, sfx, { goblin: gobSrc, archer: archSrc, skeleton: npcs.pristine.skel }, gltf.animations, heroRest, XT);
const foeShadows = new Shadows(scene, world);
const hall = new GharnHall(scene, fx, grunts, gharnSrcHall, gltf.animations, heroRest, glowSprite);   // (Bram's telling: Gharn in his hall)
// Gharn's true fortress past Mossgrove (fortress.js): Elder Bram's last "!" raises it; its roof door needs his key
const fortress = new Fortress({ world, scene, fx, sfx, grunts, glow: glowSprite });
fortress.lockTpl = keep.tpl.LockSkull || null;   // (his door's lock: the gold skull)
fortress.postTpl = keep.tpl.GrapplePost || null;   // (the gold rings: a way out from inside)
fortress.hooks.doorPrompt = () => (G.fortKey ? 'E / A  UNLOCK THE DOOR' : 'E / A  INSPECT THE DOOR');
fortress.hooks.shut = () => pipSay('They dropped the gate! No way in down here. Over the walls, then!', 'fortgate', 90);
window.__game.fortress = fortress;
fortress.hooks.enterPrompt = () => (G.gharnDone ? '' : 'E / A  DOWN TO THE CELLS');
fortress.hooks.done = () => !!G.gharnDone;
// Gharn's true hall and the last fight (gharnkeep.js)
const gk = new GharnKeep({ world, scene, fx, sfx, grunts, proj, enemies, glow: glowSprite, src: gharnSrcBoss, clips: gltf.animations, heroRest, T, XT });
gk.hooks.pip = (text) => pipSay(text);   // (his coaching: the hall rate-limits it per kind)
gk.hooks.hp = (f) => hud.bossBar(true, null, f);
gk.hooks.fell = () => { player.spawn(gk.entry.clone(), Math.PI); rig.snap = true; };
gk.hooks.event = (kind, n) => gkEvent(kind, n);
// the other heroes in his hall (co-op): his quake rings knock them too (their stand-ins: a hit goes to their own game)
gk.others = () => (coop.live ? [...coop.peers.values()].filter((h) => h.seen && h.here && !h.down && !h.dead && h.place === 'h').map((h) => { h.bproxy.pos.copy(h.pos); return h.bproxy; }) : []);
window.__game.gk = gk;
const jail = new Jail({ world, scene, fx, sfx, grunts, glow: glowSprite, T, keepTpl: keep.tpl });
jail.hooks.opened = () => { G.hitstop = Math.max(G.hitstop, 0.05); pipSay('The bars dropped! Here it comes!', 'jailpeg', 30); };
jail.hooks.guardsGone = () => !!G.prisonerFree;
// Gharn's search parties out in the lands after the prisoner (gangs.js); a trooper's swing at a bug or beast lands
const gangs = new Gangs({ world, grunts });
grunts.hooks.hunt = (c, b) => { if (!b.dead && b.pos.distanceTo(c.e.pos) < c.K.reach + 0.6) enemies.hit(b, { pos: c.e.pos.clone(), facing: c.yaw }, { dmg: 2, kb: 4, arc: 360, range: 1.2 }, 0); };
window.__game.gangs = gangs;
window.__game.enterJail = () => enterJail(); window.__game.prisoner = () => prisoner; window.__game.freePrisoner = () => freePrisoner(); window.__game.escape = () => prisonerEscape(prisoner); window.__game.kipBlade = (k, w) => kipBlade(k, w);   // (debug)
window.__game.jail = jail;
// the Sunscar archery tournament (archery.js)
const archery = new Archery({ world, scene, fx, sfx, npcs, XT, glow: glowSprite, bow: rider.bow, grunts });
archery.hooks.hit = (pts, t) => {
  if (pts) hud.toast(pts === 10 ? 'BULLSEYE! +10' : `+${pts}`); if (pts === 10) sfx('fanfare', { vol: 0.5, rate: 1.2 });
  if (pts) coop.mg({ k: 'arch', pts, p: t?.m ? t.m.getWorldPosition(V(0, 0, 0)).toArray().map((v) => +v.toFixed(2)) : null });
};
// ---------------------------------------------------------------- the minigames with the other heroes here (co-op)
// Archery: each hero shoots their own targets; another hero's hit shows as a ghost burst of their colour where that
// target hangs, their running score called. Ice fishing: each hero's pen in their own corner, another hero standing in
// for the rival in theirs, their catch on the board as it's banked (the first to the goal wins it, everywhere). The race:
// the horse one hero enters on is the one all ride (if it's yours), and every hero's time counts for the places
const RACE_KIND = { horse: 'BROWN HORSE', pegasus: 'WINGED HORSE', black: 'BLACK HORSE' };
G.mgPeer = {};
function onCoopMg(m) {
  const who = `HERO ${m.from}`, col = coop.colorOf(m.from);
  if (m.k === 'arch' && archery.on) {
    G.mgPeer[m.from] = (G.mgPeer[m.from] || 0) + (m.pts || 0);
    if (Array.isArray(m.p)) { const p = V(...m.p); fx.ring(p, col, 1.6, 0.4); fx.sparks(p, col, 14, 5); fx.shatter?.(p, [col, 0xffffff], 10, 4); sfx('target', { rate: 1.3, vol: 0.35 }); }
    hud.toast(`${who} +${m.pts}  (${G.mgPeer[m.from]})`);
  } else if (m.k === 'fish' && G.inIce) {
    const r = icefish.rivals.find((x) => x.peer === m.from);
    if (r) { const was = icefish.score[r.i]; icefish.score[r.i] = m.s; if (m.s > was) hud.toast(`${who} BANKS ONE! (${m.s})`); }
  } else if (m.k === 'race') {
    if (m.ev === 'enter') { G.coopRace = { kind: m.kind, at: G.time }; hud.toast(`${who} ENTERED THE RACE ON THE ${RACE_KIND[m.kind] || 'HORSE'}`); }
    else if (m.ev === 'stink' && G.racing && race.on && Array.isArray(m.p)) race.addStink(V(...m.p), 'peer');   // (another hero's horse left one: it's on your course too)
    else if (m.ev === 'finish' && G.racing) { (G.peerRace ||= []).push({ slot: m.from, t: m.t, dq: !!m.dq }); hud.toast(m.dq ? `${who} IS OUT!` : `${who} CROSSES THE LINE!`); }
  }
}
window.__game.archery = archery;
// Tilda's Fish Grotto (icefish.js): ice, crystals, fish, three villagers with hammers
const icefish = new IceFish({ world, scene, fx, sfx, npcs, XT, T, hammer: skyTpl.Hammer, gripRel: player.boneInv(player.handBone).clone().multiply(player.gripM) });
icefish.hooks.knock = (p, away) => {
  player.hurt(0, p); player.hv.addScaledVector(away, 3.5);
  sfx('punch', { rate: 0.85 }); fx.shake = Math.max(fx.shake, 0.5);
  pipSay('Ow! They knocked our fish loose!', 'iceKnock', 40);
};
// Tilda watches from the bank and calls it: twelve, fourteen, a new leader, a pinched fish, a big swing
const TILDA = { color: '#9feaff', pitch: 1.2 };
const tildaSay = (text, key, every = 0) => autoSay('TILDA', text, TILDA, key, every);
const iceNm = (i) => (icefish.rivals || []).find((x) => x.i === i)?.peer ? `Hero ${icefish.rivals.find((x) => x.i === i).peer}` : ICE_RIVALS[i - 1].name.replace('BIG ', '').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
icefish.hooks.call = (what, i) => {
  if (what === 12) tildaSay(i === 0 ? 'Twelve for you, love! Three to go!' : `${iceNm(i)} has twelve! Three to go!`, 'ice12:' + i);
  else if (what === 14) tildaSay(i === 0 ? 'Fourteen! One more fish, love!' : `${iceNm(i)} needs just one more!`, 'ice14:' + i);
  else if (what === 'lead') tildaSay(i === 0 ? 'You\'re in the lead, love!' : `${iceNm(i)} takes the lead!`, 'iceLead', 6);
};
icefish.hooks.stolen = (owner, by) => {
  if (owner === 0 && by > 0) tildaSay(`Oi! ${iceNm(by)}'s raiding your corner, love!`, 'iceSt0', 10);
  else if (by === 0 && owner > 0) tildaSay(`Cheeky! You pinched one of ${iceNm(owner)}'s!`, 'iceStH', 12);
  else if (by > 0 && owner > 0) tildaSay(`${iceNm(by)}'s pinching from ${iceNm(owner)}!`, 'iceSt' + by + owner, 14);
};
// Tilda's club rule: one knock a match. Try a second and Oska shouts down the hole: he minds more than Ollo's carpet
const OSKA_OI = [
  "OI! I don't just mind Ollo's carpet, you know. Tilda's club is mine to keep clean too. One knock a match!",
  "OI! Down there! Tilda's club, Tilda's rules. One knock. That's your lot.",
  "OI! I see everything from up here. Keep it clean in Tilda's club!",
  "OI! Ollo pays me for the carpet, Tilda pays me for the ice. One knock, hero. Clean!",
];
icefish.hooks.foul = () => {
  if (G.time - (G.oiT ?? -99) < 5) return;
  G.oiT = G.time;
  G.oiN = (G.oiN || 0) + 1;
  sfx('oi', { vol: 1.1 });
  autoSay('OSKA', OSKA_OI[(G.oiN - 1) % OSKA_OI.length], { color: '#ffb84a', pitch: 0.86 }, 'oi' + G.oiN);
};
icefish.hooks.bash = (by, c) => { if (by?.hero) tildaSay(`What a swing! ${iceNm(c.i)}'s flat on the ice!`, 'iceBash', 10); };
icefish.hooks.banked = () => { const left = ICE_GOAL - icefish.score[0]; if (left > 0 && left <= 3) pipSay(left === 1 ? 'One more fish!' : `${left} more fish!`, 'iceNear' + left); };
window.__game.icefish = icefish;
// the horse race off Frostreach (race.js)
const race = new Race({ world, scene, fx, sfx, npcs, srcs: gharnSrcRace, glow: glowSprite, grunts, hayMats: [ps1Mat({ map: T.hay }), ps1Mat({ map: T.hayFresh })] });
{ const sh = shipGltf.scene.getObjectByName('Ship_Trireme'); sh.removeFromParent(); sh.position.set(0, 0, 0); ps1ify(sh);
  sh.traverse((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) if (m.name === 'Ship Marks') m.uniforms.uAlphaTest.value = 0.5; });   // (the shield's red marks alone, on the hull)
  { const deck = sh.getObjectByName('Ship_Hull_4'); if (deck) deckPlanks(deck, sh); }
  race.setShip(sh); }
window.__game.race = race; window.__game.steed = steed; window.__game.pegasus = pegasus; window.__game.enterRace = (...a) => enterRace(...a);
const past = new SquarePast({ scene, world, fx, sfx, npcs, gharnScene: gharnSrcPast, clips: gltf.animations, heroRest, xt: XT, colors: BIOMES.map((b) => b.color), ground: (x, z) => world.ground(x, z, HUB_H + 4) });
fortress.who = () => player.pos;   // (whose reach its gold ring is judged by)
window.__game.grunts = grunts; window.__game.hall = hall; window.__game.past = past; window.__game.chain = chain; window.__game.shadows = foeShadows; window.__game.XT = XT;
grunts.hooks.dead = (c) => {
  const p = c.e.pos.clone().add(V(0, 0.4, 0));
  if (c.kind === 'skeleton') {   // a heart, or magic when the bar is low (the sky base runs on magic)
    if (G.hasMagic && G.mp < MP_MAX * 0.6 && (Math.random() < 0.6 || player.hearts >= player.maxHearts)) spawnMagic(p, 'flask');
    else spawnHeart(p);
  } else if (Math.random() < 0.35) spawnHeart(p); else dropGems(p, 1 + Math.floor(Math.random() * 3));
  G.kills = (G.kills || 0) + 1;
  if (c.egg && G.eggFoes) {
    if (c.kind === 'skeleton') { G.chop = (G.chop || 0) + 1; pipSay(CHOP[(G.chop - 1) % CHOP.length], 'chop' + G.chop); }
    G.eggFoes = G.eggFoes.filter((x) => x !== c);
    if (!G.eggFoes.length) {   // (the lone fairy of a visit after the egg, turned and felled: Pip points you at Tilda's paid fishing hole)
      pipSay(G.fountainLean ? `That was the very last fairy... Go find Tilda's secret ice-fishing hole instead! ${ICE_FEE} gems and she lets you in.`
        : 'Phew! Maybe leave the shiny spire alone next time?', 'eggdone');
    }
  }
};
grunts.hooks.noLight = () => pipSay('Make me glow (N / \u25b2) to hurt them in the dark!', 'nolight', 6);
// a clay pot smashed by anything (its loot as a sword stroke would give)
function smashPot(so) { if (!so || so.off) return; so.off = true; so.m.visible = false; so.offT = 0; sceneryHit({ kind: 'pot', p: V(so.x, so.y0 + 0.2, so.z), s: so }); }
chain.hooks.grab = (a, b) => {
  const ab = b.clone().sub(a), L2 = ab.lengthSq() || 1e-6;
  for (const m of pickups) {
    const u = m.userData;
    if (u.chained || !m.parent || (u.container && coop.gate('heart'))) continue;
    const t = Math.max(0, Math.min(1, m.position.clone().sub(a).dot(ab) / L2));
    if (a.clone().addScaledVector(ab, t).distanceTo(m.position) < 0.9) { u.chained = true; return m; }
  }
  return null;
};
chain.hooks.home = (h) => {
  if (!pickups.includes(h)) return;
  h.userData.chained = false;
  if (h.userData.chainSc) h.scale.setScalar(h.userData.chainSc);
  scene.add(h);
  h.position.copy(player.pos).add(V(0, 0.6, 0));
  h.userData.rest = true; h.userData.vy = 0;
};
chain.hooks.pot = (b) => { const so = world.potAt(b); if (!so) return false; smashPot(so); return true; };
// rooms that get grunts on the first visit: goblins in the keep's halls; skeletons in the sky base's (they come back)
const GOB_ROOMS = new Set(['eye', 'torch', 'crystal', 'key', 'lever', 'twist', 'wind', 'chasm']);
const SKEL_ROOMS = new Set(['bootvault', 'floatgap', 'pegs', 'heavy', 'chains', 'combo', 'maproom', 'eye', 'crystal', 'twist', 'lever', 'chasm', 'wind']);
function gruntsFor(d, r, kind) {
  if (r.grunts) return;
  r.grunts = true;
  const spots = kind === 'skeleton' ? [[-3, 2], [3, 3.5]] : [[-3.5, 1], [3, 2.5], [0, 5]].slice(0, 2 + Math.floor(Math.random() * 2));
  for (const [u, w] of spots) {
    const p = d.L(r, u, w);
    p.y = world.ground(p.x, p.z, d.Y + 1);
    if (Math.abs(p.y - d.Y) > 0.3 || world.pointSolid(p.clone().setY(p.y + 0.9)) || world.pointSolid(p.clone().setY(p.y + 0.3))) continue;   // (only on the room's own floor, clear of walls and props: never in a pit, never inside anything)
    grunts.spawn(kind, p, { room: r, respawn: kind === 'skeleton', yaw: Math.atan2(r.c.x - p.x, r.c.z - p.z) });
  }
}
const gruntSees = (c) => (c.gk && G.gkStage === 'hall' ? false : !c.room || dun.cur === c.room);   // (his army waits in the room till the gate shuts)
grunts.inRoom = (c, p) => !c.room || dun.roomAt(p) === c.room;
grunts.proj = proj;
grunts.bow = rider.bow;
grunts.gripLocal = player.boneInv(player.handBone).clone().multiply(player.gripM);
// a guard hall's gang (the bars hold till they're all down); archers on the balconies of the pit, the rising halls
// and the guard halls
keep.hooks.gang = (r) => r.gang.map(([u, w]) => { const p = keep.L(r, u, w); p.y = world.ground(p.x, p.z, keep.Y + 1); return grunts.spawn('goblin', p, { room: r, yaw: Math.atan2(r.c.x - p.x, r.c.z - p.z) })?.e; }).filter(Boolean);
keep.hooks.archers = (r) => { for (const p of r.archers) grunts.spawn('archer', p.clone(), { room: r, yaw: Math.atan2(r.c.x - p.x, r.c.z - p.z) }); };
skyBase.hooks.archers = keep.hooks.archers;   // and among the sky base's skeletons (sky.js: balconies, the boot ledge, floors)
const ALLY = { on: false };
window.__game.ALLY = ALLY;   // (debug)
const FIGHTING = ['chase', 'swipe', 'slam', 'charge', 'stagger', 'wave', 'descend', 'retreatLeap'];
function allyFight(dt) {
  const fight = FIGHTING.includes(boss.state) && !boss.e.dead, ollo = npcs.merchant;
  if (!fight) {
    if (ALLY.on) {   // over: everyone home
      ALLY.on = false;
      ALLY.oska?.sip?.done();   // (a potion half drunk: put away)
      if (oska) { oska.puppet = false; oska.pos.copy(oska.home); oska.root.position.copy(oska.home); oska.blob?.position.set(oska.home.x, oska.home.y + 0.03, oska.home.z); oska.yaw = oska.homeYaw; oska.strap(); npcs.play(oska, oska.f.idle, 0.3); }
      if (ollo) npcs.play(ollo, ollo.f.idle, 0.4);
      if (bram) npcs.play(bram, bram.f.idle, 0.4);
    }
    return;
  }
  if (!ALLY.on) {
    ALLY.on = true;
    ALLY.oska = { st: 'wait', t: 3.5 };
    ALLY.bram = { cool: 0, bolts: 0, t: 0 };
    if (ollo) npcs.play(ollo, 'Cower', 0.3);
    if (oska) { oska.puppet = true; oska.pos.copy(oska.home); }
  }
  const e = boss.e;
  // Oska
  if (oska) {
    const O = ALLY.oska;
    O.t -= dt;
    const to = e.pos.clone().sub(oska.pos).setY(0), d = to.length();
    const run = (target, sp) => {
      const v = target.clone().sub(oska.pos).setY(0), dd = v.length();
      if (dd > 0.05) { oska.yaw += wrapA(Math.atan2(v.x, v.z) - oska.yaw) * (1 - Math.exp(-dt * 10)); oska.pos.addScaledVector(v.normalize(), Math.min(dd, sp * dt)); }
      oska.pos.y = world.ground(oska.pos.x, oska.pos.z, oska.pos.y + 1.5);
      return dd;
    };
    if (O.st === 'wait') {
      oska.yaw += wrapA(Math.atan2(to.x, to.z) - oska.yaw) * (1 - Math.exp(-dt * 4));
      if (O.t <= 0 && !boss.reeling && boss.state !== 'wave' && !boss.airborne) { O.st = 'run'; O.t = 6; oska.grip(); npcs.play(oska, 'Sprint', 0.15); pipSay('Here comes Oska!', 'oskain', 45); sfx('gob_grunt', { rate: 1.35, vol: 0.6 }); }
    } else if (O.st === 'run') {
      run(e.pos, 7.5);
      // the thief swings at him on the way in: down on a knee
      if (d < 3.6 && ['swipe', 'slam', 'charge'].includes(boss.state) && boss.t > 0.35 && Math.random() < dt * 3) {
        O.st = 'knee'; O.t = 3.2; npcs.play(oska, 'Kneel', 0.1); sfx('hurt', { rate: 0.8 }); fx.sparks(oska.pos.clone().add(V(0, 1.2, 0)), 0xffffff, 8, 4);
        pipSay('Oska\'s down!', 'oskadown', 45);
      } else if (d < 2.8) { O.st = 'spin'; O.t = 1.0; O.hit = false; npcs.play(oska, 'Whirlwind', 0.08); sfx('swing', { rate: 0.7, vol: 1.1 }); }
      else if (O.t <= 0) { O.st = 'back'; npcs.play(oska, 'Run', 0.2); }
    } else if (O.st === 'spin') {
      if (!O.hit && O.t < 0.6) {
        O.hit = true;
        if (e.pos.distanceTo(oska.pos) < 3.6 && boss.allyStun(3.0)) { fx.ring(e.pos.clone().add(V(0, 0.4, 0)), 0xffd060, 3, 0.4); sfx('clank', { rate: 0.8 }); pipSay('Oska stunned it! Hit it now!', 'oskastun', 25); }
        else sfx('clank', { rate: 1.2, vol: 0.6 });
      }
      if (O.t <= 0) { O.st = 'back'; npcs.play(oska, 'Run', 0.2); }
    } else if (O.st === 'knee') {
      // up off his knee: a purple potion (the cork pops, down it goes), then back to his post
      if (O.t <= 0) { O.st = 'drink'; O.t = 9; O.sip?.done(); O.sip = sipper(oska); if (O.sip) O.sip.drink(() => { O.t = 0.35; }); else O.t = 0; }
    } else if (O.st === 'drink') {
      if (O.t <= 0) { O.sip?.done(); O.sip = null; O.st = 'back'; npcs.play(oska, 'Run', 0.2); fx.sparks(oska.pos.clone().add(V(0, 1.3, 0)), 0xd080ff, 10, 2.5); }
    } else if (O.st === 'back') {
      // back to stand guard by Ollo's carpet
      const post = ollo ? ollo.pos.clone().add(oska.home.clone().sub(ollo.pos).setY(0).normalize().multiplyScalar(1.6)) : oska.home;
      if (run(post, 6.5) < 0.3) { O.st = 'wait'; O.t = 9 + Math.random() * 5; oska.strap(); npcs.play(oska, 'ArmsCrossed', 0.3); }
    }
  }
  // Elder Bram: three staff bolts while it reels
  if (bram) {
    const B = ALLY.bram;
    B.cool -= dt;
    if (boss.reeling && B.cool <= 0 && B.bolts === 0) { B.bolts = 3; B.t = 0.2; npcs.play(bram, 'Point', 0.15); }
    if (B.bolts > 0) {
      B.t -= dt;
      if (B.t <= 0) {
        B.bolts--; B.t = 0.45;
        const from = bram.pos.clone().add(V(0, 2.0, 0)), tgt = e.center, v = tgt.sub(from).normalize().multiplyScalar(16);
        proj.fire(from, v, { color: 0x9fd8ff, dmg: 1, friendly: true, r: 0.35, life: 4 });
        sfx('magic', { rate: 1.3, vol: 0.6 });
        fx.sparks(from, 0x9fd8ff, 6, 2);
        if (B.bolts === 0) { B.cool = 8; setTimeout(() => npcs.play(bram, bram.f.idle, 0.4), 700); }
      }
    }
  }
}

// beasts
world.onFall = (p) => { sfx('land', { rate: 0.5, vol: 1.4 }); fx.dust(p, 14, 0x5a4a30); fx.shake = Math.max(fx.shake, 0.5); };
function beastToast(msg) { pipToast(msg, 30); }
for (const b of beasts) {
  const bsfx = (n, o = {}) => sfx(n, { at: b.e.pos, ref: 9, ...o });   // (its sounds from it)
  b.hooks.hp = (hp, max, bb) => hud.bossBar(true, bb.D.name, hp / max);
  b.hooks.clank = (bb) => { bsfx('clank'); G.hitstop = Math.max(G.hitstop, 0.05); player.hv.addScaledVector(player.F, -2.5);
    beastToast({ boar: 'TOO TOUGH! MAKE IT RAM SOMETHING', maw: 'ARMOURED! WAIT FOR THE BELLY', yak: 'ITS HORNS GUARD! KICK OR CHARGE' }[bb.kind], bb); };
  b.hooks.slam = (p) => { fx.ring(p, 0xfff0c0, 4, 0.5); fx.dust(p, 14, 0x6a5a48); fx.shake = Math.max(fx.shake, 1); bsfx('slam'); };
  b.hooks.swing = () => bsfx('swing', { rate: 0.55, vol: 1.3 });
  b.hooks.snort = (bb) => bsfx('roar', { rate: bb.D.roar * 1.6, vol: 0.6 });
  b.hooks.charge = () => bsfx('whoosh', { rate: 0.5, vol: 1.3 });
  b.hooks.leap = () => bsfx('whoosh', { rate: 0.6, vol: 1.2 });
  b.hooks.stunned = (bb) => { bsfx('roar', { rate: bb.D.roar * 1.3 }); G.slow = Math.max(G.slow, 0.4); pipSay('Its bark split! Go!', 'bark', 30); };
  b.hooks.exposed = (bb) => { bsfx('roar', { rate: bb.D.roar * 1.4 }); pipSay('The belly! Hit it!', 'belly', 30); };
  b.hooks.rumble = () => bsfx('quake', { vol: 0.7 });
  b.hooks.breach = () => { bsfx('slam'); bsfx('roar', { rate: 0.6, vol: 0.8 }); fx.shake = Math.max(fx.shake, 0.9); };
  b.hooks.dive = () => bsfx('whoosh', { rate: 0.5 });
  b.hooks.fire = () => bsfx('fire', { rate: 0.6 });
  b.hooks.breath = () => bsfx('wind', { vol: 0.9, rate: 1.4 });
  b.hooks.crack = () => { bsfx('clank', { rate: 1.3 }); G.hitstop = Math.max(G.hitstop, 0.05); };
  b.hooks.horn = (bb) => { bsfx('kill', { rate: 1.2 }); G.slow = Math.max(G.slow, 0.5); pipToast(bb.horns.every((h) => h <= 0) ? "HORNS GONE! IT'S OPEN!" : 'A HORN BROKE!'); };
  b.hooks.hit = () => {};
  b.hooks.smash = (p) => { bsfx('slam'); bsfx('kill', { rate: 0.5, vol: 1.2 }); fx.shake = Math.max(fx.shake, 1.5); fx.dust(p, 18, 0x8a8a7a); };
  b.hooks.fell = (p, bb, plant) => { if (plant === 'bush') bsfx('cut', { rate: 0.8 }); else { bsfx('slam', { rate: 0.7 }); fx.shake = Math.max(fx.shake, 1); } };
  b.hooks.treeStun = (bb) => { bsfx('roar', { rate: bb.D.roar * 1.3 }); G.slow = Math.max(G.slow, 0.4); pipSay('It rammed the tree! Go!', 'tree', 30); };
  b.hooks.recover = (bb) => { bsfx('roar', { rate: bb.D.roar * 1.2 }); fx.shake = Math.max(fx.shake, 0.8);
    pipToast({ boar: 'IT SHOOK IT OFF! RAM IT AGAIN', maw: 'IT ROLLED BACK OVER! MAKE IT LEAP AGAIN', yak: 'ITS HORNS GREW BACK! CRACK THEM AGAIN' }[bb.kind]); };
  b.hooks.phase2 = (bb) => { bsfx('roar', { rate: bb.D.roar * 0.9 }); fx.shake = 1.2; pipToast('It\'s furious now! Careful!', 60); };
  b.hooks.dying = (bb) => { G.slow = 2.2; bsfx('roar', { rate: bb.D.roar * 0.8 }); audio.music(null, 2); };
  b.hooks.defeated = (bb, at) => {
    bsfx('kill', { rate: 0.6, vol: 1.4 });
    G.beasts[bb.k] = true;
    hud.bossBar(false);
    spawnContainer(at.clone().add(V(0, 1.2, 0)));
    dropGems(at.clone().add(V(0, 0.8, 0)), 40);
    audio.music('overworld', 3);
    hud.banner(bb.D.name, 'Defeated');
    buildVillage(bb.k);
  };
}

// a villager as a lock-on target: where to look, how big; never a foe
const NPC_T = new WeakMap();
function npcTarget(n) {
  if (!NPC_T.has(n)) NPC_T.set(n, { isNpc: true, npc: n, pos: n.pos, dead: false, state: 'npc', isBoss: false, T: { r: 0.4, scale: 1, h: n.f.h || 1.4, name: n.f.name }, get center() { return n.pos.clone().add(V(0, (n.f.h || 1.4) * 0.8, 0)); } });
  return NPC_T.get(n);
}
// on the screen as the camera sees it right now (the narrow view of a phone held upright too): lock-on only ever
// picks what you can see
const _ndc = new THREE.Vector3();
function onScreen(p, m = 0.94) { _ndc.copy(p).project(camera); return _ndc.z > -1 && _ndc.z < 1 && Math.abs(_ndc.x) < m && Math.abs(_ndc.y) < m; }
// the foe to lock on to: on screen, near, nearest the middle of the view (bosses from further off); never through a
// floor. Held lock-on uses it to move on to the next one as each goes down
function pickFoe() {
  const fx_ = -Math.sin(rig.yaw), fz_ = -Math.cos(rig.yaw);
  let best = null, bs = 1e9;
  for (const e of enemies.alive()) {
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz), front = (dx * fx_ + dz * fz_) / (d || 1);
    if (d > (e.isBoss ? 30 : 16) || Math.abs(e.pos.y - player.pos.y) > 6 || !onScreen(e.center || e.pos)) continue;
    const sc = d * (1.7 - front) * (e.isBoss ? 0.5 : 1);
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
function updateLock(inp) {
  if (inp.lockPressed) {
    const fx_ = -Math.sin(rig.yaw), fz_ = -Math.cos(rig.yaw);
    let best = pickFoe();
    if (!best) {   // no foe near: a villager in front of you (on screen)
      let bn = null, bd = 1e9;
      for (const n of [...npcs.list, npcs.merchant].filter((x) => x && x.root.visible && !x.f.noTalk && !x.puppet)) {
        const dx = n.pos.x - player.pos.x, dz = n.pos.z - player.pos.z, d = Math.hypot(dx, dz);
        if (d > 9 || Math.abs(n.pos.y - player.pos.y) > 3 || !onScreen(n.pos.clone().add(V(0, (n.f.h || 1.4) * 0.7, 0)))) continue;
        const sc = d * (1.7 - (dx * fx_ + dz * fz_) / (d || 1));
        if (sc < bd) { bd = sc; bn = n; }
      }
      if (bn) best = npcTarget(bn);
    }
    if (best) { player.target = best; sfx('lock'); } else rig.recenter = 0.35;
    G.lockHold = true;
  }
  if (!inp.lockHeld) { player.target = null; G.lockHold = false; }
  else if (player.target?.isNpc && (!player.target.npc.root.visible || player.target.npc.pos.distanceTo(player.pos) > 12)) player.target = null;   // (walked off from them)
  else if (G.lockHold && !player.target?.isNpc) {   // held (or toggled on touch): its foe down, on to the next one on screen
    const t = player.target;
    if (!t || t.dead || !enemies.alive().includes(t)) {
      const n = pickFoe();
      if (n !== t) { player.target = n; if (n) sfx('lock', { vol: 0.6 }); }
    }
  }
  marker.visible = !!player.target && !hud.lbOn;   // (not over a scene)
  if (player.target) {
    const c = player.target.center;
    marker.position.set(c.x, c.y + 0.75 * player.target.T.scale * (player.target.isBoss ? 1.6 : 1) + Math.sin(G.time * 6) * 0.06, c.z);
    marker.rotation.y += 0.08;
  }
}

// ---------------------------------------------------------------- flow
// the mouse is only captured when you click into the game (never on its own after a scene, a menu or the map)
function lockPointer(click = false) { if (click && input.device !== 'touch') canvas.requestPointerLock?.()?.catch?.(() => {}); }   // (touch has no pointer to lock)
canvas.addEventListener('click', () => { audio.init(); if (G.state === 'play') lockPointer(true); else if (G.state === 'pause') setPause(false); else if (G.state === 'cine') G.click = true; else if (G.state === 'title') G.click = true; });
npcs.onHail = (n) => { autoSay(n.f.name, 'It\'s the hero!', { color: n.f.color, pitch: n.f.voice }, 'hail:' + n.f.key); };   // (in the box, like Pip's lines)
document.addEventListener('pointerlockchange', () => {
  if (G.state === 'play' && document.pointerLockElement !== canvas && G.hadLock && !G.mapOpen) setPause(true);   // (the map frees the mouse itself)
  G.hadLock = document.pointerLockElement === canvas;
});

function start() {
  audio.init();
  intro.hide();
  $('title').classList.add('hidden');
  hud.show(true);
  sfx('enter');
  audio.music('overworld');
  if (input.device !== 'pad') lockPointer();   // (on a pad the mouse stays free: one click turns the sound on)
  if (audio.locked && input.device === 'pad') setTimeout(() => { if (audio.locked) hud.toast('CLICK OR PRESS A KEY FOR SOUND'); }, 1500);
  if (qs.has('skip')) { G.state = 'play'; afterIntro(); return; }
  startStory(introBeats(ctx), afterIntro);
  G.cine.skip = () => {   // Esc / Start: wake up already
    const th = world.treehouse, [x, z] = th.W(-0.05, -0.55);
    player.clearLayers(0.01);
    player.spawn(V(x, th.top, z), th.yaw);
  };
}

function afterIntro() {
  const th = world.treehouse;
  rig.yaw = th.yaw + Math.PI; rig.pitch = 0.3; rig.snap = true;
  hud.banner(HUB.name, '');
  hud.item(player.item);
}

// everything a storyboard needs
const ctx = { G, world, player, fx, sfx, hud, audio, camera, npcs, boss, castle, enemies, shot: (p, l, dt, k) => shot(p, l, dt, k),
  shotFree: (p, l, dt, k = 6) => { camera.position.lerp(p, 1 - Math.exp(-dt * k)); G.camLook = (G.camLook || l.clone()).lerp(l, 1 - Math.exp(-dt * k)); camera.lookAt(G.camLook); } };   // (shotFree: no pulling in for walls; the Cradle's wide shots)

// A story scene (a cutscene that moves the story on: the sword, Bram, a boss rising or falling, the keep, the end) is
// HERO 1's in a lobby. Played there, it's played for everyone: every guest is brought to watch it (main.js partyWatch),
// beside HERO 1, with its sounds, music, cards and the bosses and stages in it. A guest's own game never plays one:
// false, and nothing starts (its world catches up from HERO 1's after). Solo, it's just the scene
const PARTY = { next: false };
function partyStory(beats, onDone, kind) {
  if (coop.guest) return false;
  PARTY.next = coop.live;
  startStory(beats, onDone, kind);
  PARTY.next = false;
  return true;
}
function startStory(beats, onDone, kind = 'story') {
  if (G.acam) { G.acam.p.ts = 1; G.acam = null; rig.snap = true; }   // (a scene cuts in: the arrow's camera lets go)
  startCine(kind);
  try { for (const b of bangs.values()) b.visible = false; } catch { /* (before the marks exist) */ }   // (no "!" hanging over a cutscene)
  G.cine.story = new Story(box, beats, () => {
    G.talking = null;
    G.fairy = null;
    endCine();
    onDone?.();
  });
}

function setPause(on) {
  G.state = on ? 'pause' : 'play';
  input.stopRumble();
  $('pause').classList.toggle('hidden', !on);
  if (on) { openMenu('main', 'pause'); document.exitPointerLock?.(); }
  else lockPointer();
}

// ---------------------------------------------------------------- saves: three slots in this browser
const SAVE_KEY = (i) => `sotl_save_${i}`;
// load a save: the page reloads into it. A pass is left for that one reload only, so a refresh (or a shared link)
// later lands on the title, where you pick the file again
function bootSlot(sd, i) {
  try { sessionStorage.setItem('bootSlot', String(i)); } catch { /* no session storage: it just boots */ }
  location.search = `?seed=${sd}&slot=${i}`;
}
function readSave(i) { try { return JSON.parse(localStorage.getItem(SAVE_KEY(i)) || 'null'); } catch { return null; } }
function writeSave(i, d) { try { localStorage.setItem(SAVE_KEY(i), JSON.stringify(d)); return true; } catch { return false; } }
const anySave = () => [0, 1, 2].some((i) => readSave(i));

function stageLabel() {
  if (G.won) return 'THE END';
  if (G.inSky) return (G.shadeDark ? 'THE SHADE' : 'THE SKY BASE');
  if (G.inKeep) return 'THE KEEP';
  if (G.inGharn) return 'GHARN\'S HALL';
  if (G.inJail) return 'GHARN\'S JAIL';
  if (G.racing) return 'THE RACE';
  if (archery.on) return 'ARCHERY';
  if (G.skyOpen && !G.skyDone) return 'THE BEAM';
  if (G.skyDone) return G.fortRevealed ? 'GHARN\'S FORTRESS' : 'THE SUMMIT';
  if (G.huntOn) return `BEASTS ${G.beasts.filter(Boolean).length}/3`;
  if (G.throneDone) return 'ELDER BRAM';
  if (G.hasBow) return 'THE KEEP GATE';
  if (G.swordDrawn) return 'LORD GHARN';
  if (G.bossDone) return 'THE SWORD';
  return `SIGILS ${G.got.filter(Boolean).length}/3`;
}

// where a save may put you: here, if it's a real place on solid ground; else the last checkpoint; else the start
function safePos() {
  if (G.inGharn || G.inJail) return fortress.door.clone().addScaledVector(fortress.d, -3);
  if (G.racing && G.raceFrom) return G.raceFrom.p.clone();
  if (archery.on && G.archFrom) return G.archFrom.p.clone();
  if (G.inIce && G.iceFrom) return G.iceFrom.clone();
  const p = player.pos, floorY = G.inKeep ? dun.Y : 0;
  const ok = [p.x, p.y, p.z].every(Number.isFinite) && p.y > floorY - 6 && p.y < floorY + 400 && player.state !== 'dead';
  if (ok && (player.grounded || player.state === 'ride')) return p.clone();
  const c = G.checkpoint;
  if (c && [c.x, c.y, c.z].every(Number.isFinite)) return c.clone();
  return world.start.clone();
}
function snapshot() {
  return {
    v: 2, seed, stage: stageLabel(), time: G.time, kills: G.kills, got: G.got.slice(), metBram: !!G.metBram, placed: world.shrines.map((s) => !!s.placed), bossDone: G.bossDone, swordDrawn: G.swordDrawn,
    beasts: G.beasts.slice(), beastsDone: G.beastsDone, hasBow: G.hasBow, hasChain: !!G.hasChain, hasMagic: !!G.hasMagic, mp: G.mp || 0, ghostsDone: !!G.ghostsDone, won: !!G.won,
    hearts: player.hearts, maxHearts: player.maxHearts, item: player.item, inKeep: !!G.inKeep,
    pos: safePos().toArray(), facing: Number.isFinite(player.facing) ? player.facing : 0, checkpoint: G.checkpoint && G.checkpoint.toArray().every(Number.isFinite) ? G.checkpoint.toArray() : null, keep: keep.snapshot(),
    throneDone: !!G.throneDone, huntOn: !!G.huntOn, skyOpen: !!G.skyOpen, inSky: !!G.inSky, hasBoots: !!G.hasBoots, hasHammer: !!G.hasHammer,
    wispDone: !!G.wispDone, shellDone: !!G.shellDone, sky: skyBase.snapshot(),
    coins: G.coins, jars: G.jars.slice(), jarsBought: G.jarsBought, oskaIntro: !!G.oskaIntro, freeJar: !!G.freeJar, freeJarGot: !!G.freeJarGot, hasMap: !!G.hasMap, mapPaid: !!G.mapPaid, heard: G.heard, toBram: !!G.toBram, bramHunt: !!G.bramHunt, post: { jb: G.jarsBroken || 0, jl: G.jarsLost || 0, jr: G.jarsReplaced || 0, kit: G.kitAsk || 0, kitDone: !!G.kitDone, kb: G.kitBase || 0, kn: G.kitNeed || 0, bag1: !!G.bag1, bag2: !!G.bag2, purse: G.purse || 999, brw: !!G.blackRaceWon, brr: G.blackRaceRuns || 0, cs: !!G.crewSetup }, tildaFish: G.tildaFish || 0, tildaFishN: G.tildaFishN || 0, stinkersSold: G.stinkersSold || 0, potionJar: !!G.potionJar, mapSeen: wmap.save(), holesFound: grottos.holes.map((h, i) => (h.found ? i : -1)).filter((i) => i >= 0), tildaAsk: !!G.tildaAsk, tildaGiven: G.tildaGiven || 0, stinkers: G.stinkers || 0, metOllo: !!G.metOllo, bootsOn: G.bootsOn !== false, cradleDone: !!G.cradleDone, trackQ: G.trackQ || null, dens: G.dens.slice(), roost: [roost.state, roost.won ? 1 : 0], gales: gales.snapshot(), galeCharm: !!G.galeCharm, vault: [vaultHole.state, +!!vaultHole.prog.a, +!!vaultHole.prog.b, +!!vaultHole.prog.won, +!!vaultHole.prog.done], longChain: !!G.longChain, drift: drift.snapshot(), wardens: WARDEN_KEYS.filter((k) => G.wardens[k]), cr: { ...G.cr },
    olloSpent: G.olloSpent || 0, fish: G.fishCaught || 0, fairies: G.fairiesJarred || 0, at: Date.now(), layout: binds.current(),
    hasHorse: !!G.hasHorse, hasOcarina: !!G.hasOcarina, horse: G.hasHorse ? [steed.pos.x, steed.pos.y, steed.pos.z, steed.yaw] : null,
    kipHay: !!G.kipHay, oldSword: G.oldSword || null, darkCleared: !!G.darkCleared, gharnDone: !!G.gharnDone, fort: { revealed: !!G.fortRevealed, door: !!G.fortDoorSeen, quest: G.keyQuest || 0, key: !!G.fortKey, open: !!G.fortOpen, deal: !!G.keyDealHeard, pris: G.prisonerPotions || 0, free: !!G.prisonerFree, chainAt: G.chainAt || null, chainPrice: !!G.chainPrice, jail: !!G.jailSeen, horde: !!G.gkHordeDone, gangs: gangs?.save?.() || null }, events: { tAsk: !!G.tourneyAsk, aWon: !!G.archeryWon, aRuns: G.archeryRuns || 0, rAsk: !!G.raceAsk, rWon: !!G.raceWon, rRuns: G.raceRuns || 0, rWins: G.raceWins || 0, fAsk: !!G.fishAsk, fRuns: G.fishRuns || 0, fWins: G.fishWins || 0, fWon: !!G.fishWon }, hasPegasus: !!G.hasPegasus, pegasus: G.hasPegasus ? [pegasus.pos.x, pegasus.pos.y, pegasus.pos.z, pegasus.yaw] : null,
    // (saved inside a grotto: you'll be standing beside its hole)
    ...(G.inGrotto ? { pos: grottos.exitOf(G.grottoHole).toArray() } : {}),
    ...(G.summit ? { checkpoint: null } : {}),   // (saved on the summit: back at the sky landing)
  };
}
// where a save goes when no slot is picked: the slot this game came from, else the first empty, else the oldest
function pickSlot() {
  if (G.slot != null) return G.slot;
  if (G.debug) return 9;   // (a TEST jump: its own hidden slot, never one of yours)
  const d = [0, 1, 2].map(readSave), e = d.findIndex((x) => !x);
  if (e >= 0) return e;
  return d.map((x, i) => [x.at || 0, i]).sort((a, b) => a[0] - b[0])[0][1];
}

function slotLabel(i) {
  const d = readSave(i);
  if (!d) return `SLOT ${i + 1} &middot; EMPTY`;
  const t = Math.floor(d.time || 0);
  return `SLOT ${i + 1} &middot; ${d.stage} &middot; ${d.maxHearts} HEARTS &middot; ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} &middot; WORLD ${d.seed}`;
}

// ---------------------------------------------------------------- settings (kept in this browser)
const SET_KEY = 'sotl_settings';
const SET_DEF = { master: 8, music: 7, sfx: 8, cam: 5, invert: false, shake: true, rumble: true, text: 1, pixels: 0, dither: true };
const SET = { ...SET_DEF };
try { Object.assign(SET, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch { /* private window: defaults */ }
const TEXT_SPEEDS = [['SLOW', 26], ['NORMAL', 46], ['FAST', 90]], PIXELS = [['CHUNKY', 240], ['SHARP', 360], ['FINE', 480]];
function applySettings(save = true) {
  audio.setVolumes({ master: SET.master / 10, music: SET.music / 10, sfx: SET.sfx / 10 });
  box.cps = TEXT_SPEEDS[SET.text][1];
  if (pipe.lines !== PIXELS[SET.pixels][1]) { pipe.lines = PIXELS[SET.pixels][1]; viewW = 0; resize(); }
  if (pipe.post?.material.uniforms.uDither) pipe.post.material.uniforms.uDither.value = SET.dither ? 1 : 0;
  input.rumbleOff = !SET.rumble;
  if (!SET.rumble) input.stopRumble();
  if (save) try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch { /* not kept */ }
}
const onOff = (v) => (v ? 'ON' : 'OFF'), bar = (v) => `${'|'.repeat(v)}${'.'.repeat(10 - v)}`;
function settingItems() {
  const num = (k, lo = 0) => (d) => { SET[k] = Math.max(lo, Math.min(10, SET[k] + d)); applySettings(); sfx('tick', { rate: 1 + SET[k] * 0.05 }); };
  const sl = (t, k, lo = 0) => ({ t, slider: { k, lo }, adj: num(k, lo), a: () => {} });
  const flip = (k) => () => { SET[k] = !SET[k]; applySettings(); sfx('tick', { rate: 1.3 }); };
  const cyc = (k, n) => (d) => { SET[k] = (SET[k] + (d || 1) + n) % n; applySettings(); sfx('tick', { rate: 1.3 }); };
  const it = (t, adj) => ({ t, adj, a: () => adj(1) });
  return [
    sl('MASTER VOLUME', 'master'),
    sl('MUSIC', 'music'),
    sl('EFFECTS', 'sfx'),
    sl('CAMERA SPEED', 'cam', 1),
    it(`INVERT CAMERA &nbsp;${onOff(SET.invert)}`, flip('invert')),
    it(`SCREEN SHAKE &nbsp;${onOff(SET.shake)}`, flip('shake')),
    it(`VIBRATION &nbsp;${onOff(SET.rumble)}`, (d) => { flip('rumble')(d); if (SET.rumble) input.rumble(0.5, 0.6, 220); }),
    it(`TEXT SPEED &nbsp;${TEXT_SPEEDS[SET.text][0]}`, cyc('text', 3)),
    it(`PIXELS &nbsp;${PIXELS[SET.pixels][0]}`, cyc('pixels', 3)),
    it(`DITHER &nbsp;${onOff(SET.dither)}`, flip('dither')),
    { t: `FULLSCREEN &nbsp;${onOff(!!document.fullscreenElement)}`, a: () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.then?.(() => renderMenu()).catch?.(() => {}); } },
    { t: 'REMAP CONTROLS', a: () => openMenu('remap') },
    { t: 'DEFAULTS', a: () => { Object.assign(SET, SET_DEF); applySettings(); sfx('enter'); renderMenu(); } },
  ];
}
// REMAP CONTROLS: one row per action (its keys, then its pad button). Pick one, then press the new key, mouse button or
// pad button; a key another action had swaps over (binds.js). Esc or Start cancels.
const hasTouch = () => input.device === 'touch' || navigator.maxTouchPoints > 0;
const PAD_FIXED = { get fwd() { return binds.stickIcon('l'); }, get back() { return binds.stickIcon('l'); }, get left() { return binds.stickIcon('l'); }, get right() { return binds.stickIcon('l'); }, drink: '-', get pause() { return binds.padIcon(9); } };   // (Start, Options, +: the pad in hand)
function remapItems() {
  const rows = binds.ACTIONS.map((a) => ({
    t: `${a.name} &nbsp;${a.id === 'pause' ? `${binds.keyIcon('Escape')} / ` : ''}${binds.label(a.id, 'kb', true) || '-'} &middot; ${PAD_FIXED[a.id] || binds.label(a.id, 'pad', true)}`,
    raw: true, cap: a.id === MENU.capture, a: () => startCapture(a),
  }));
  return [
    ...rows,
    ...(hasTouch() ? [{ t: 'MOVE TOUCH BUTTONS', a: () => arrangeTouch() }] : []),
    { t: 'RESET TO DEFAULTS', a: () => { binds.setAll(null); MENU.msg = 'CONTROLS RESET'; sfx('enter'); renderMenu(); } },
    { t: 'BACK', a: () => menuBack() },
  ];
}
function startCapture(a) {
  if (MENU.capture) return;
  MENU.capture = a.id;
  MENU.msg = `${a.name}: PRESS A KEY OR BUTTON &middot; ESC / START CANCELS`;
  sfx('tick', { rate: 1.5 });
  input.capture = (dev, code) => {
    input.capture = null;
    MENU.capture = null;
    if (code == null) { MENU.msg = 'NOTHING CHANGED'; sfx('tick', { rate: 0.9 }); }
    else if (dev === 'pad' && !a.pad) { MENU.msg = `${a.name} IS ${PAD_FIXED[a.id]} ON THE PAD`; sfx('deny'); }
    else if (dev === 'kb' && binds.RESERVED.test(code)) { MENU.msg = 'CTRL, ALT AND WIN STAY WITH THE BROWSER'; sfx('deny'); }
    else if (binds.bind(a.id, dev, code)) { MENU.msg = `${a.name}: ${dev === 'pad' ? binds.padIcon(code) : binds.keyIcon(code)}`; sfx('enter'); }
    else { MENU.msg = 'THAT ONE STAYS'; sfx('deny'); }
    renderMenu();
  };
  renderMenu();
}
function arrangeTouch() {
  $('pause').classList.add('hidden');
  touch.arrange(true, () => { $('pause').classList.remove('hidden'); MENU.msg = 'TOUCH BUTTONS KEPT'; renderMenu(); });
}
// the camera answers the settings: speed, and up/down the other way if inverted
function camInput(inp) {
  const k = 0.4 + SET.cam * 0.12, y = SET.invert ? -1 : 1;
  return { ...inp, camX: inp.camX * k, camY: inp.camY * k * y, padCamX: inp.padCamX * k, padCamY: inp.padCamY * k * y, camKeys: inp.camKeys * k, camKeysY: inp.camKeysY * k * y };
}

applySettings(false);
binds.listeners.add(() => { SET.layout = binds.current(); applySettings(); });

// menu navigation that follows the layout on screen (pad, arrows, WASD): left / right move along a row, up / down
// move to the next row (the nearest item in it); every edge wraps round. One row: up / down step along it too.
// One column: left / right stay put (they adjust sliders). Returns the new index.
function navMenu(els, sel, dir) {
  const n = els.length;
  if (!n) return sel;
  const R = els.map((e) => e.getBoundingClientRect());
  const step = (d) => (sel + d + n) % n;
  if (R.every((r) => !r.width)) return dir === 'up' || dir === 'left' ? step(-1) : step(1);   // (not laid out yet)
  const cx = (i) => R[i].left + R[i].width / 2, cy = (i) => R[i].top + R[i].height / 2, rows = [];
  [...R.keys()].sort((a, b) => cy(a) - cy(b) || cx(a) - cx(b)).forEach((i) => {
    const row = rows.find((rw) => Math.abs(cy(rw[0]) - cy(i)) < R[i].height * 0.5);
    if (row) row.push(i); else rows.push([i]);
  });
  rows.forEach((rw) => rw.sort((a, b) => cx(a) - cx(b)));
  const ri = Math.max(0, rows.findIndex((rw) => rw.includes(sel))), row = rows[ri], ci = Math.max(0, row.indexOf(sel));
  if (dir === 'left' || dir === 'right') return row.length < 2 ? sel : row[(ci + (dir === 'right' ? 1 : -1) + row.length) % row.length];
  if (rows.length < 2) return row[(ci + (dir === 'down' ? 1 : -1) + row.length) % row.length];
  const to = rows[(ri + (dir === 'down' ? 1 : -1) + rows.length) % rows.length];
  return to.reduce((b, i) => (Math.abs(cx(i) - cx(sel)) < Math.abs(cx(b) - cx(sel)) ? i : b), to[0]);
}
const NAV = ['up', 'down', 'left', 'right'];
// the pad's directions on a menu: returns true if the selection moved (dirs: which directions may move it)
function menuNav(inp, list, get, set, render, dirs = NAV) {
  for (const d of dirs) {
    if (!inp[d]) continue;
    const els = [...list.querySelectorAll(':scope > .mi')], k = navMenu(els, get(), d);
    if (k !== get()) { set(k); sfx('tick', { rate: 1.3 }); render(); return true; }
  }
  return false;
}

// the pause / load menu
const MENU = { page: 'main', sel: 0, from: 'pause', msg: '' };
function menuItems() {
  if (MENU.page.startsWith('coop')) return coop.items(MENU.page);   // the lamp's lobby menu (coop.js)
  if (MENU.page === 'main') return [
    { t: 'RESUME', a: () => setPause(false) },
    { t: 'QUESTS', a: () => openMenu('quests') },
    ...(coop.on ? [{ t: 'CO-OP', a: () => openMenu('coop') }] : []),
    { t: 'SAVE GAME', a: () => openMenu('save') },
    { t: 'LOAD GAME', a: () => openMenu('load') },
    { t: 'SETTINGS', a: () => openMenu('settings') },
    { t: 'CONTROLS', a: () => openControls() },
    { t: 'QUIT TO TITLE', a: () => { location.search = `?seed=${seed}`; } },
  ];
  if (MENU.page === 'quests') return questItems();
  if (MENU.page.startsWith('quest:')) return questPage(MENU.page.slice(6));
  if (MENU.page === 'settings') return [...settingItems(), { t: 'BACK', a: () => menuBack() }];
  if (MENU.page === 'remap') return remapItems();
  if (MENU.page === 'choice') return MENU.choices || [];
  if (MENU.page === 'shop') return shopItems();
  const slots = [0, 1, 2].map((i) => (MENU.page === 'save'
    ? { t: slotLabel(i), a: () => { if (writeSave(i, snapshot())) { G.slot = i; MENU.msg = `SAVED TO SLOT ${i + 1}`; sfx('sigil', { vol: 0.6 }); } else MENU.msg = 'COULD NOT SAVE'; renderMenu(); } }
    : { t: slotLabel(i), dim: !readSave(i), a: () => { const d = readSave(i); if (!d) { sfx('deny'); return; } sfx('enter'); bootSlot(d.seed, i); } }));
  return [...slots, { t: 'BACK', a: () => menuBack() }];
}
function openMenu(page, from) {
  MENU.page = page; MENU.sel = 0; MENU.msg = '';
  if (from) MENU.from = from;
  MENU.title = page === 'quests' ? 'QUESTS' : page.startsWith('quest:') ? (allStates(questCtx()).find((x) => x.q.id === page.slice(6))?.q.title || 'QUEST') : page.startsWith('coop') ? 'CO-OP' : page === 'save' ? 'SAVE GAME' : page === 'load' ? 'LOAD GAME' : page === 'settings' ? 'SETTINGS' : page === 'remap' ? 'CONTROLS' : page === 'shop' ? 'OLLO\'S CARPET' : 'PAUSED';
  renderMenu();
}
function renderMenu() {
  const items = menuItems();
  $('menutitle').innerHTML = (hud.plate(MENU.title) || t3d(MENU.title)) + (MENU.page === 'shop' ? `<small class="gemcount">${t3d(`${G.coins}`)}${hud.gemIcon() ? `<img class="gemimg" src="${hud.gemIcon()}" alt="">` : ''}</small>` : '');
  $('menu').classList.toggle('striped', MENU.page === 'settings' || MENU.page === 'remap' || MENU.page.startsWith('quest'));
  $('menu').classList.toggle('qlog', MENU.page.startsWith('quest'));
  $('menutitle').classList.toggle('qt', MENU.page.startsWith('quest:'));   // (a quest's long name, smaller)
  $('menu').classList.toggle('cols', MENU.page === 'main');
  $('menu').innerHTML = items.map((it, k) => (it.field ? fieldRow(it, k) : it.slider
    ? `<div class="mi slider${k === MENU.sel ? ' sel' : ''}" data-k="${k}"><span class="lbl">${t3d(it.t)}</span><span class="bar" data-key="${it.slider.k}" data-lo="${it.slider.lo}"><i style="width:${SET[it.slider.k] * 10}%"></i></span><b class="val">${SET[it.slider.k]}</b></div>`
    : it.t.includes(' &nbsp;') ? `<div class="mi pair${k === MENU.sel ? ' sel' : ''}${it.dim ? ' dim' : ''}${it.cap ? ' cap' : ''}" data-k="${k}"><span class="lbl">${t3d((it.raw ? String : devIcons)(it.t.split(' &nbsp;')[0]))}</span><b class="val">${it.cap ? t3d(DEV.mode === 'pad' ? 'PRESS A BUTTON' : 'PRESS A KEY OR BUTTON') : t3d((it.raw ? String : devIcons)(it.t.split(' &nbsp;')[1]))}</b></div>`
      : `<div class="mi${k === MENU.sel ? ' sel' : ''}${it.dim ? ' dim' : ''}" data-k="${k}">${t3d(devIcons(it.t))}</div>`)).join('')
    + (MENU.msg ? `<p class="msg">${t3d(devIcons(MENU.msg))}</p>` : '');
  $('menu').querySelector('.mi.sel')?.scrollIntoView?.({ block: 'nearest' });   // (a long list on a short screen: the chosen line shows)
}
// a text box row (the lobby's name and password): typing goes to the box, not the game (coop.js)
function fieldRow(it, k) {
  const f = it.field, v = String(f.v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<div class="mi pair field${k === MENU.sel ? ' sel' : ''}" data-k="${k}"><span class="lbl">${t3d(it.t)}</span><input class="fld" data-fk="${f.k}" type="${f.pw ? 'password' : 'text'}" maxlength="${f.pw ? 32 : 20}" value="${v}" spellcheck="false" autocomplete="off"></div>`;
}
// a slider follows the pointer: click anywhere on the bar, or drag it, and it changes live
function slideTo(bar, ev) {
  const r = bar.getBoundingClientRect(), k = bar.dataset.key, lo = +bar.dataset.lo;
  const v = Math.max(lo, Math.min(10, Math.round(((ev.clientX - r.left) / r.width) * 10)));
  if (v === SET[k]) return;
  SET[k] = v;
  applySettings();
  sfx('tick', { rate: 1 + v * 0.05 });
  bar.firstChild.style.width = `${v * 10}%`;
  bar.parentElement.querySelector('.val').textContent = v;
}
$('menu').addEventListener('pointerdown', (ev) => {
  const bar = ev.target.closest('.bar');
  if (!bar) return;
  ev.preventDefault();
  const row = bar.closest('.mi');
  MENU.sel = +row.dataset.k;
  for (const el of $('menu').children) el.classList.toggle('sel', el === row);
  bar.setPointerCapture(ev.pointerId);
  MENU.drag = bar;
  slideTo(bar, ev);
});
$('menu').addEventListener('pointermove', (ev) => { if (MENU.drag) slideTo(MENU.drag, ev); });
const endDrag = () => { MENU.drag = null; };
$('menu').addEventListener('pointerup', endDrag);
$('menu').addEventListener('pointercancel', endDrag);
function menuBack() {
  if (MENU.page.startsWith('quest:')) { const k = MENU.qsel || 0; openMenu('quests'); MENU.sel = Math.min(k, menuItems().length - 1); renderMenu(); return; }
  if (MENU.page === 'remap') { openMenu('settings'); return; }
  if (MENU.from === 'coop') { coop.back(); return; }
  if (MENU.from === 'shop') { closeShop(); return; }
  if (MENU.page !== 'main' && MENU.from === 'pause') { openMenu('main'); return; }
  if (MENU.from === 'title') { G.state = 'title'; $('pause').classList.add('hidden'); $('title').classList.remove('hidden'); return; }
  setPause(false);
}
function menuInput(inp) {
  if (coop.typing()) return;   // (a lobby name or password box has the keys)
  if (MENU.capture) return;
  if (touch.arranging) { if (inp.back || inp.pause) touch.arrange(false); return; }
  if (inp.start && G.state === 'pause' && MENU.from === 'pause') { setPause(false); return; }
  const s0 = MENU.sel, adj0 = !!menuItems()[s0]?.adj;
  // up / down (and left / right where the items sit side by side) move; on a slider or a setting, left / right change it
  menuNav(inp, $('menu'), () => MENU.sel, (k) => { MENU.sel = k; }, renderMenu, adj0 ? ['up', 'down'] : NAV);
  const cur = menuItems()[MENU.sel];
  if ((inp.left || inp.right) && cur?.adj && MENU.sel === s0) { cur.adj(inp.right ? 1 : -1); renderMenu(); }
  else if (inp.confirm || inp.use) { cur?.a(); if (MENU.page === 'settings' || MENU.page === 'remap') renderMenu(); }
  else if (inp.back || inp.pause) menuBack();
}
$('menu').addEventListener('click', (ev) => {
  if (MENU.capture) { input.capture?.('kb', null); return; }
  const el = ev.target.closest('.mi');
  if (SHOPTALK.on) { G.click = true; return; }   // (a click while Ollo talks reads on, never buys)
  if (!el || el.classList.contains('slider')) return;   // (sliders answer the pointer themselves)
  MENU.sel = +el.dataset.k;
  menuItems()[MENU.sel]?.a();
  if (MENU.page === 'settings' || MENU.page === 'remap') renderMenu();
});
$('menu').addEventListener('mouseover', (ev) => {
  const el = ev.target.closest('.mi');
  if (!el || (G.state !== 'pause' && G.state !== 'titlemenu' && G.state !== 'lobby')) return;
  const k = +el.dataset.k;
  if (k === MENU.sel) return;
  MENU.sel = k;
  document.querySelectorAll('#menu .mi').forEach((m, i) => m.classList.toggle('sel', i === k));
});
function openTitleLoad() {
  if (!anySave()) return;
  titlePip.stop();   // (Pip's off the moment a choice is made)
  G.state = 'titlemenu';
  $('title').classList.add('hidden');
  $('pause').classList.remove('hidden');
  openMenu('load', 'title');
}
// ---------------------------------------------------------------- the title: the opening, then a menu
const intro = new Intro(scene, camera, titleGltf.scene, player.props.LegendSword, fx, (n, o) => sfx(n, o));
intro.title = () => $('logo').classList.add('on');
intro.music = () => audio.music('overworld');
intro.menu = () => showTitleMenu();
intro.flash = () => hud.flash('flash', 0.5);
window.__game.intro = intro;
// Pip, if the player sits on the title menu (titlepip.js): bonks the glass at 45 s, then drops by now and then
const titlePip = new TitlePip(camera, T, (n, o) => sfx(n, o), { box, style: PIP, emblem: intro.emHolder, title: $('title'), canvas,
  menuRect: (k) => document.querySelectorAll('#tmenu .mi')[k]?.getBoundingClientRect(), fov: () => baseFov });
titlePip.off = qs.has('nopip');   // (for filming the title)
// the world's number, on the title and on every pause page: click it and this world's link is copied (to share it)
for (const el of [$('seed'), $('mseed')]) {
  el.textContent = `WORLD ${seed}`;
  el.classList.add('copy');
  el.title = 'Copy this world\'s link';
  el.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (window.getSelection?.().toString()) return;   // (selecting the text by hand: leave it be)
    const url = `${location.origin}${location.pathname}?seed=${seed}`;
    navigator.clipboard?.writeText(url).then(() => {
      el.textContent = 'LINK COPIED'; sfx('enter');
      clearTimeout(el.back); el.back = setTimeout(() => { el.textContent = `WORLD ${seed}`; }, 1400);
    }).catch(() => {});
  });
}
window.__game.titlePip = titlePip;
const TMENU = { sel: 0 };
const titleItems = () => [
  { t: 'NEW GAME', a: () => { titlePip.stop(); start(); } },
  { t: 'LOAD GAME', dim: !anySave(), a: () => { if (anySave()) openTitleLoad(); else sfx('deny'); } },
  { t: 'SETTINGS', a: () => { titlePip.stop(); G.state = 'titlemenu'; $('title').classList.add('hidden'); $('pause').classList.remove('hidden'); openMenu('settings', 'title'); } },
  { t: 'CONTROLS', a: () => { titlePip.stop(); openControls(); } },
];
function renderTitleMenu() {
  $('tmenu').innerHTML = titleItems().map((it, k) => `<div class="mi${k === TMENU.sel ? ' sel' : ''}${it.dim ? ' dim' : ''}" data-k="${k}">${t3d(it.t)}</div>`).join('');
}
function showTitleMenu() {
  G.tStage = 'menu';
  G.askSound = false;
  $('tapkey').classList.add('hidden');
  $('logo').classList.add('on');
  renderTitleMenu();
  $('tmenu').classList.add('on');
}
$('tmenu').addEventListener('click', (ev) => {
  const el = ev.target.closest('.mi');
  if (!el || G.state !== 'title' || G.tStage !== 'menu') return;
  TMENU.sel = +el.dataset.k;
  audio.init();
  titleItems()[TMENU.sel]?.a();
});
$('tmenu').addEventListener('mouseover', (ev) => {
  const el = ev.target.closest('.mi');
  if (!el || G.state !== 'title' || G.tStage !== 'menu') return;
  const k = +el.dataset.k;
  if (k === TMENU.sel) return;
  TMENU.sel = k;
  document.querySelectorAll('#tmenu .mi').forEach((m, i) => m.classList.toggle('sel', i === k));
});
G.tStage = qs.has('skip') || qs.has('slot') || qs.has('title') || qs.has('debug') ? 'menu' : 'tap';
if (G.tStage === 'menu') { intro.t = 99; intro.done = true; intro.pose(0); showTitleMenu(); }
if (qs.get('debug') === 'start') setTimeout(() => { if (G.state === 'title' && G.tStage === 'menu') { TMENU.sel = 0; titleItems()[0]?.a(); } }, 120);   // (TEST: a new game from the very start)
if (qs.get('title') === 'load' && anySave()) openTitleLoad();
function titleInput(dt, inp) {
  // playing on a pad from the start: sound waits for one key or click, so say so (until it's on)
  if (G.tStage !== 'tap') {
    const ask = input.device === 'pad' && audio.locked && (G.tT = (G.tT || 0) + dt) > 1.2;
    if (ask !== !!G.askSound) { G.askSound = ask; $('tapkey').textContent = ask ? 'CLICK OR PRESS A KEY FOR SOUND' : 'PRESS ANY KEY OR BUTTON'; $('tapkey').classList.toggle('hidden', !ask); }
  }
  if (G.tStage === 'tap') {   // the first key or click (browsers want one before any sound)
    if ((inp.any || G.click) && (inp.confirm || inp.use || inp.jump || inp.pause || inp.sword || inp.roll || inp.back || G.click || inp.up || inp.down)) { audio.init(); G.tStage = 'intro'; $('tapkey').classList.add('hidden'); G.introLock = performance.now() + 700; intro.start(); }
    G.click = false;
    intro.update(dt);
    return;
  }
  intro.update(dt);
  if (G.tStage === 'intro') {
    if (inp.confirm || inp.use || inp.pause || inp.back || inp.sword || G.click) intro.skip();
    G.click = false;
    return;
  }
  // the title's buttons sit in a row (two rows on a narrow screen): left / right along it, up / down too
  menuNav(inp, $('tmenu'), () => TMENU.sel, (k) => { TMENU.sel = k; }, renderTitleMenu);
  if (inp.load) openTitleLoad();
  else if (inp.confirm || inp.use) titleItems()[TMENU.sel]?.a();
}

// controls: one organized page, from the title or the pause menu
function openControls() {
  $('ctltitle').innerHTML = hud.plate('CONTROLS') || 'CONTROLS';
  // (the player's own layout, the keys as printed on this keyboard: binds.js)
  const FIXED = { move: () => binds.moveLabel(true), start: () => binds.padIcon(9), esc: () => binds.keyIcon('Escape'), mouse: () => binds.mouseIcon('move'),
    lstick: () => binds.stickIcon('l'), rstick: () => binds.stickIcon('r'), mwheel: () => binds.mouseIcon('scroll'),
    arrows: () => ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].map((k) => binds.keyIcon(k)).join('') };
  const fill = (tpl, pad) => tpl.replace(/\{(\w+)(?:\.(\w+))?\}/g, (_, id, how) => (FIXED[id] ? FIXED[id]() : binds.label(id, pad ? (how === 'long' ? 'padlong' : 'pad') : how || 'kb', true)));
  for (const td of document.querySelectorAll('#ctlgrid td[data-t]')) td.innerHTML = iconHTML(fill(td.dataset.t, !!td.dataset.pad));
  G.ctlPrev = G.state;
  G.state = 'controls';
  $('ctl').classList.remove('hidden'); $('ctlback').classList.remove('hidden');
  $('ctl').scrollTop = 0;
  ctlBar();
  sfx('enter');
}
// the page runs longer than most screens: a bar down the side shows how far down you are; while there's more below, a
// hint at the foot says so, with what scrolls it here (the wheel, the right stick, a swipe)
function ctlBar() {
  const el = $('ctl'), bar = $('ctlbar'), more = $('ctlmore'), open = !el.classList.contains('hidden');
  const max = el.scrollHeight - el.clientHeight, over = open && max > 4;
  bar.classList.toggle('hidden', !over);
  more.classList.toggle('hidden', !over || el.scrollTop >= max - 4);
  if (!over) return;
  const track = bar.clientHeight - 4, th = Math.max(30, track * el.clientHeight / el.scrollHeight);
  $('ctlthumb').style.height = `${th}px`; $('ctlthumb').style.top = `${2 + (track - th) * Math.min(1, el.scrollTop / max)}px`;
  const how = DEV.mode === 'pad' ? `${binds.stickIcon('r')} ` : DEV.mode === 'touch' ? 'SWIPE FOR ' : `${binds.mouseIcon('scroll')} `;
  if (more.dataset.how !== how) { more.dataset.how = how; more.innerHTML = iconHTML(`${how}MORE`); }
}
$('ctl').addEventListener('scroll', ctlBar);
addEventListener('resize', ctlBar);
function closeControls() {
  $('ctl').classList.add('hidden'); $('ctlback').classList.add('hidden');
  ctlBar();
  G.state = G.ctlPrev || 'title';
  sfx('tick', { rate: 0.9 });
}
$('ctlback').innerHTML = t3d('BACK'); $('bmback').innerHTML = t3d('BACK');
$('ctlback').addEventListener('click', () => { if (G.state === 'controls') closeControls(); });
$('bmback').addEventListener('click', () => { if (G.mapOpen) closeMap(); });
// the page out of sight (another tab, the phone's home screen): the game pauses there too (audio.js stops the sound)
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play' && !window.__game?.coop?.live) setPause(true); });   // (in a lobby the others play on: no pause)
// a tap or click on the open text box advances it, as a tap anywhere on the scene does
$('dlg').addEventListener('click', (ev) => { ev.stopPropagation(); audio.init(); if (G.state === 'cine' || G.state === 'title' || SHOPTALK.on) G.click = true; });
$('title').addEventListener('click', () => { audio.init(); if (G.state === 'title' && G.tStage !== 'menu' && performance.now() > (G.introLock || 0)) G.click = true; });
window.addEventListener('mousedown', (e) => {
  if (G.state !== 'title') return;
  audio.init();
  if (G.tStage !== 'menu' && performance.now() > (G.introLock || 0)) G.click = true;
  if (e.button !== 0) e.preventDefault();
}, true);

// start straight into a saved game (?seed=..&slot=..)
// a save from an older build or a bad moment: every number checked, a place that's off in the void replaced
function sanitizeSave(d) {
  const num = (v, f) => (Number.isFinite(v) ? v : f);
  const pt = (a) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? a : null);
  d.got = Array.isArray(d.got) ? d.got : [false, false, false];
  d.hearts = num(d.hearts, 3); d.maxHearts = num(d.maxHearts, 3); d.mp = num(d.mp, 0); d.time = num(d.time, 0); d.facing = num(d.facing, 0);
  d.pos = pt(d.pos); d.checkpoint = pt(d.checkpoint);
  const floor = d.inSky ? 800 : d.inKeep ? 400 : 0;
  if (d.pos && (d.pos[1] < floor - 6 || d.pos[1] > floor + 400)) d.pos = null;
  if (!d.pos) { d.inKeep = false; d.inSky = false; }   // (no good place inside: start outside by the sword)
  return d;
}
function bootFromSave(d) {
  if (d.layout) binds.setAll(d.layout);   // (older saves: the layout in Settings stays)
  // a load reloads the page: start sound now (browsers that carry the click over let it play at once;
  // otherwise the first key, click or pad press below wakes it)
  audio.init();
  intro.hide();
  $('title').classList.add('hidden');
  hud.show(true);
  G.state = 'play';
  G.time = d.time || 0;
  G.kills = d.kills || 0;
  G.metBram = d.metBram ?? (d.got.some(Boolean) || !!d.bossDone);   // (older saves: sigils found were already set)
  d.got.forEach((on, k) => { if (on) { G.got[k] = true; world.take(k); if (d.placed ? d.placed[k] : G.metBram) world.place(k); hud.setSigil(k, true); } });
  syncHeld();
  if (d.bossDone) {
    G.bossStarted = G.bossDone = true;
    castle.start();
    castle.rising = false;
    castle.progress = 1;
    castle.group.position.y = castle.base;
    castle.addSolids();
    G.storm = G.stormWant = 1;
  }
  if (d.swordDrawn) {
    G.swordDrawn = true;
    world.takeSword();
    player.equipLegend();
    fx.setTrail(true);
    hud.legend = true;
    for (const n of npcs.list) n.hailed = true;
  }
  player.maxHearts = d.maxHearts || 3;
  player.hearts = Math.max(0.5, d.hearts || player.maxHearts);
  hud.hearts(player.hearts, player.maxHearts);
  if (d.hasBow) {
    G.hasBow = G.gateOpen = true;
    rider.state = 'gone';
    rider.root.visible = rider.rig.visible = false;
    castle.openGate();
    castle.portcullis.position.y = 5.6;
    if (d.hasChain) G.hasChain = true;
    if (d.hasMagic) { G.hasMagic = true; setMP(d.mp ?? MP_MAX); }
    player.setItem(d.item === 'bow' || (d.item === 'chain' && G.hasChain) || (d.item === 'hammer' && d.hasHammer) ? d.item : 'sword');
  }
  // Act 2. (A save from before the story moved: its beasts fell before Gharn; the hunt counts as done.)
  const old = (d.v || 1) < 2;
  G.beasts = (d.beasts || [false, false, false]).map(Boolean);
  if (d.throneDone) {
    G.throneDone = G.ghostsOn = G.ghostsDone = G.throneOn = true;
    G.storm = G.stormWant = 0;
  }
  const beastsDone = G.beasts.every(Boolean) || (old && !!d.beastsDone);
  if (!beastsDone && (d.huntOn || d.swordDrawn || d.bossDone)) {
    G.huntOn = true;
    beasts.forEach((b, k) => { if (!G.beasts[k]) b.wake(); else buildVillage(k, true); });
  } else if (beastsDone) { G.huntOn = !!d.huntOn || !!d.swordDrawn; beasts.forEach((b, k) => { if (G.beasts[k]) buildVillage(k, true); }); }
  G.beastsDone = beastsDone;
  if (d.bossDone && !d.swordDrawn) world.swordBeam.visible = true;
  if (d.swordDrawn) G.bladeGlow = true;
  if (G.throneDone) { castle.sink(); castle.sinkT = 99; }
  if (G.throneDone && (d.skyOpen || d.won) && !G.debugHoldSky) { G.skyOpen = true; isle.show(true); }
  G.hasBoots = !!d.hasBoots;
  G.hasHammer = !!d.hasHammer;
  G.wispDone = !!d.wispDone;
  G.shellDone = !!d.shellDone;
  if (G.hasHammer && d.item === 'hammer') player.setItem('hammer');
  { const q = d.post || {};   // (the post-game: Kit's jars, Kib's bags, the dune race)
    Object.assign(G, { jarsBroken: q.jb || 0, jarsLost: q.jl || 0, jarsReplaced: q.jr || 0, kitAsk: q.kit || 0, kitDone: !!q.kitDone, kitBase: q.kb || 0, kitNeed: q.kn || 0, bag1: !!q.bag1, bag2: !!q.bag2, purse: q.purse || 999, blackRaceWon: !!q.brw, blackRaceRuns: q.brr || 0, crewSetup: !!q.cs || !!q.kit }); }
  setCoins(d.coins || 0);
  G.jars = (d.jars || []).slice(0, 3);
  G.jarsBought = d.jarsBought || G.jars.length;
  G.stinkers = d.stinkers || 0;
  G.bootsOn = d.bootsOn !== false;
  G.oskaIntro = !!d.oskaIntro; G.freeJar = !!d.freeJar; G.freeJarGot = !!d.freeJarGot;
  G.hasMap = !!d.hasMap; G.mapPaid = !!d.mapPaid; G.heard = d.heard || {}; G.toBram = !!d.toBram; G.bramHunt = !!d.bramHunt;
  G.tildaFish = d.tildaFish || 0; G.tildaFishN = d.tildaFishN || 0; G.stinkersSold = d.stinkersSold || 0; G.potionJar = d.potionJar ?? (d.jarsBought > 0); wmap.load(d.mapSeen); G.mapPct = wmap.pct; for (const i of d.holesFound || []) if (grottos.holes[i]) grottos.holes[i].found = true; G.tildaAsk = !!d.tildaAsk; G.tildaGiven = d.tildaGiven || 0; villageFairies();
  G.metOllo = !!d.metOllo;
  G.dens = [0, 1, 2].map((k) => (Array.isArray(d.dens) && d.dens[k] > 0 && G.beasts[k] ? Math.min(2, d.dens[k] | 0) : 0));
  roost.load(G.dens.every((n) => n === 2) ? d.roost?.[0] : 0, d.roost?.[1]); G.roost = roost.state;
  G.wardens = {}; for (const k of WARDEN_KEYS) if (Array.isArray(d.wardens) && d.wardens.includes(k)) G.wardens[k] = true;
  G.warden = null; MOTHER.due = false; for (const k of WARDEN_KEYS) WARDENS[k].sleep();
  gales.load(d.gales); G.gales = gales.sites.map((S) => S.state); G.galeCharm = !!d.galeCharm && G.gales.every((n) => n === 2);
  loadVault(G.galeCharm ? d.vault : null); G.longChain = !!d.longChain && vaultHole.prog.done; setChainRange(G.longChain ? 30 : 20); drift.load(d.drift, G.longChain);
  G.cradleDone = !!d.cradleDone && drift.state === 2; G.trackQ = typeof d.trackQ === 'string' ? d.trackQ : null; loadCradle(d); G.eggShown = drift.state === 2 && !G.cr.hatched; questsQuiet();
  for (const h of grottos.holes) if (h.den != null) { const up = G.dens[h.den] >= 1; h.state = up ? 1 : 0; h.rise = up ? 1 : 0; h.mesh.visible = up; if (up) { h.mesh.position.y = h.top; solidifyDen(grottos, h); h.found ||= G.dens[h.den] === 2; } }
  const fo = d.fort || {}, ev = d.events || {};
  Object.assign(G, { fortRevealed: !!fo.revealed, fortDoorSeen: !!fo.door, keyQuest: fo.quest || 0, fortKey: !!fo.key, fortOpen: !!fo.open, keyDealHeard: !!fo.deal,
    prisonerPotions: fo.pris || 0, prisonerFree: !!fo.free, chainAt: fo.chainAt || null, chainPrice: !!fo.chainPrice, jailSeen: !!fo.jail, gkHordeDone: !!fo.horde,
    tourneyAsk: !!ev.tAsk, archeryWon: !!ev.aWon, archeryRuns: ev.aRuns || 0, raceAsk: !!ev.rAsk, raceWon: !!ev.rWon, raceRuns: ev.rRuns || 0, raceWins: ev.rWins || 0, fishAsk: !!ev.fAsk, fishRuns: ev.fRuns || 0, fishWins: ev.fWins || 0, fishWon: !!ev.fWon });
  if (G.fortRevealed) { fortress.build(false); if (G.fortOpen) fortress.open(true); if (G.prisonerFree && !d.gharnDone) fortress.free(); }
  if (G.prisonerFree && !d.gharnDone) { if (fo.gangs) gangs?.load?.(fo.gangs); else gangs?.spread?.(); }   // (an older save: the search parties sent out now)
  if (d.gharnDone) { G.gharnDone = true; if (G.fortRevealed) fortress.ending(true); populateTowns(); }
  purseWide();
  G.olloSpent = d.olloSpent || 0;
  G.fishCaught = d.fish || 0;
  G.fairiesJarred = d.fairies || 0;
  updateRiches(true);
  G.hasOcarina = !!(d.hasOcarina ?? d.hasHorse);
  if (d.hasPegasus) { goldBand(); G.hasPegasus = pegasus.owned = true; const h = d.pegasus || [olloAt.x - 3, HUB_H, olloAt.z, 0]; pegasus.place(V(h[0], Math.min(h[1], HUB_H + 60), h[2]), h[3]); }
  G.kipHay = !!d.kipHay; G.oldSword = d.oldSword || null;
  { const kid = npcs.list.find((n) => n.f.key === 'kip'); if (G.oldSword) kipBlade(kid, 'back'); else if (kid?.oldBlade) kid.oldBlade.visible = false; } G.darkCleared = !!d.darkCleared || G.kipHay; if (G.kipHay) buildHay();
  if (d.hasHorse) { G.hasHorse = steed.owned = true; const h = d.horse || [olloAt.x + 3, HUB_H, olloAt.z, 0]; steed.place(V(h[0], Math.min(h[1], HUB_H + 60), h[2]), h[3]); }
  hud.jars(G.jars);
  hud.item(player.item);
  if (d.ghostsDone) G.ghostsOn = G.ghostsDone = true;
  if (d.won) { G.won = true; G.skyDone = true; G.stormWant = G.storm = 0; castle.group.visible = false; isle.gone = true; isle.place(false); }
  if (d.inSky) {
    enterSky();
    const kept = skyBase.restore(d.sky);
    const cp = kept && d.checkpoint ? V(...d.checkpoint) : skyBase.entry;
    player.spawn(cp, 0);
    G.checkpoint = cp.clone();
  } else if (d.inKeep) {
    enterKeep();
    const kept = keep.restore(d.keep);
    if (!kept) { G.hasChain = G.hasMagic = false; setMP(0); if (player.item === 'chain') player.setItem('bow'); hud.keys(0, false); }
    hud.keys(keep.keys, keep.bossKey);
    const cp = kept && d.checkpoint ? V(...d.checkpoint) : keep.entry;
    player.spawn(cp, 0);
    G.checkpoint = cp.clone();
  } else {
    // dungeon progress stays even when the hero is outdoors (a continue puts you back in Hollowmere)
    keep.restore(d.keep);
    hud.keys(0, false);
    skyBase.restore(d.sky);
    const p = V(...d.pos);
    if (p.y > 300 || !Number.isFinite(p.y)) p.copy(world.start);
    p.y = world.ground(p.x, p.z, p.y + 1);
    player.spawn(p, d.facing || 0);
    G.checkpoint = p.clone();
  }
  rig.yaw = player.facing + Math.PI; rig.snap = true;
  audio.music(G.inSky ? 'sky' : G.inKeep ? 'keep' : d.won || G.throneDone ? 'overworld' : d.bossDone ? 'storm' : 'overworld');
  hud.banner('WELCOME BACK', d.stage);
  hud.item(player.item);
  if (d.swordDrawn && !d.hasBow && G.beastsDone && !G.debug && !G.coopBoot) startStory(gateBeats(ctx, rider), startGharn);   // (a guest booting into a lobby: HERO 1's fight takes them in)   // Gharn rides out again
}
// sound starts on the first key or click (browsers need a gesture)
addEventListener('keydown', () => audio.init());
addEventListener('pointerdown', () => audio.init());
addEventListener('pointerdown', () => audio.init());

function grab(k, quick = false) {   // (quick: no pickup scene, as a debug jump or a test sets them)
  if (G.got[k] || coop.gate('sigil')) return;   // (a guest in a HOST lobby leaves sigils to HERO 1)
  coop.did('sigil', k);
  G.got[k] = true;
  world.take(k);
  const n = G.got.filter(Boolean).length;
  syncHeld();   // (every sigil is carried home: Elder Bram sets them at the stone, never on pickup)
  hud.setSigil(k, true);
  const done = () => {
    hud.banner(BIOMES[k].sigil, '');   // (Pip has words on it just after)
    if (!coop.applying && !quick) setTimeout(n === 3 && !G.metBram ? pipThreeSigils : () => pipSigil(n), 1600);   // (Pip has words on each; not on a debug jump's)
    player.hearts = player.maxHearts;
    hud.hearts(player.hearts, player.maxHearts);
  };
  if (quick || coop.applying || G.state !== 'play' || G.cine) { hud.flash(); sfx('sigil'); done(); return; }
  sigilGet(k, done);
}
// powerful magic, picked up: the sigil lifts off its pedestal spinning faster and faster, flares, flies over the hero's
// head as he raises his hands to it, and locks in with a ring of its colour
function sigilGet(k, done) {
  const s = world.shrines[k], col = BIOMES[k].color, top = V(s.x, s.y + 2.3, s.z);
  const m = s.sigil.clone(), halo = glowSprite(col, 2.6);
  m.position.copy(top); halo.position.copy(top); scene.add(m, halo);
  const base = s.sigil.scale.clone(), lift = top.clone().add(V(0, 0.9, 0));
  const head = () => { player.model.updateMatrixWorld(true); const l = player.bone('handL').getWorldPosition(V(0, 0, 0)), r = player.bone('handR')?.getWorldPosition(V(0, 0, 0)) || l; return l.lerp(r, 0.5).add(V(0, 0.3, 0)); };   // (just over his raised hands)
  // one place for the camera, picked up front: in front of the hero and off to a side, clear of the shrine's pillars
  let from = null;
  const cam = (dt) => {
    const look = player.pos.clone().add(V(0, 1.7, 0)).lerp(m.position, 0.35);
    if (!from) {
      const f = Math.atan2(s.x - player.pos.x, s.z - player.pos.z), base = Number.isFinite(f) && Math.hypot(s.x - player.pos.x, s.z - player.pos.z) > 0.2 ? f : player.facing;
      from = [0.55, -0.55, 0.95, -0.95, 0.25, -0.25, 1.35, -1.35].map((a) => player.pos.clone().add(V(Math.sin(base + a) * 4.6, 1.5, Math.cos(base + a) * 4.6))).find((q) => world.rayBlock(look, q, 16) >= 1) || player.pos.clone().add(V(Math.sin(base + 0.6) * 4.6, 1.5, Math.cos(base + 0.6) * 4.6));
    }
    shot(from, look, dt, 4);
  };
  const glowAt = (p, sz) => { halo.position.copy(p); halo.scale.setScalar(sz); };
  readyHands();
  (coop.guest ? startStory : partyStory)([   // (HERO 1's find is everyone's to see; a guest's own, in a SHARED lobby, is theirs)
    { until: (t) => t > 0.75,   // up off the pedestal, spinning up
      enter: () => { G.cine.freeze = true; G.cine.keepArmed = false; player.faceTo?.(s.x, s.z, 20, 1); sfx('fairy', { rate: 0.7, vol: 0.8 }); },
      tick: (dt, t) => { const r = Math.min(1, t / 0.75), e = r * r * (3 - 2 * r); m.position.lerpVectors(top, lift, e); m.rotation.y += dt * (3 + e * 14); glowAt(m.position, 2.6 + e * 2); player.faceTo(s.x, s.z, 6, dt); cam(dt); } },
    { until: (t) => t > 0.6,   // the flare
      enter: () => { hud.flash('flash', 0.22); sfx('sigil'); sfx('magic', { rate: 0.8, vol: 0.8 }); fx.ring(lift.clone(), col, 3.4, 0.5); fx.ring(lift.clone(), 0xffffff, 2.2, 0.35); fx.sparks(lift.clone(), col, 20, 6); fx.sprite(lift.clone(), 0xffffff, { life: 0.3, size: 3 }); fx.shake = Math.max(fx.shake, 0.15); },
      tick: (dt, t) => { m.rotation.y += dt * 18; m.scale.copy(base).multiplyScalar(1 + 0.45 * Math.exp(-t * 5)); glowAt(m.position, 4.6 + 3 * Math.exp(-t * 4)); cam(dt); } },
    { until: (t) => t > 0.6,   // over the hero's head as he raises his hands
      enter: () => { player.clearLayers(0.05); player.layer('Raise', { ts: 1, fadeIn: 0.12, keep: true }); sfx('whoosh', { rate: 1.3, vol: 0.6 }); },
      tick: (dt, t) => { const r = Math.min(1, t / 0.55), e = r * r * (3 - 2 * r); m.position.lerpVectors(lift, head(), e).add(V(0, Math.sin(r * Math.PI) * 0.8, 0)); m.rotation.y += dt * 12; m.scale.copy(base).multiplyScalar(1 - 0.25 * e); glowAt(m.position, 4 - e * 1.2); if (Math.random() < dt * 40) fx.sprite(m.position.clone(), col, { life: 0.4, size: 0.7 }); cam(dt); } },
    { until: (t) => t > 1.0,   // locked in, held up
      enter: () => { const h = head(); fx.ring(h, col, 2.6, 0.45); fx.sparks(h, col, 14, 4); fx.sprite(h, 0xffffff, { life: 0.25, size: 2.4 }); sfx('clank', { rate: 1.4, vol: 0.5 }); },
      tick: (dt) => { m.position.copy(head()); m.rotation.y += dt * 5; glowAt(m.position, 2.8 + Math.sin(G.time * 8) * 0.25); cam(dt); } },
  ], () => { scene.remove(m, halo); halo.material?.dispose?.(); player.clearLayers(0.25); done(); });
}

// sigils found but not yet set: before you meet Bram, and the last one (it completes the seal: he sets that himself)
const heldSigils = () => [0, 1, 2].filter((k) => G.got[k] && !world.shrines[k].placed);
const syncHeld = () => { G.sigilHeld = heldSigils().length; };
// Elder Bram's spell: he lifts his staff, a bolt for each sigil arcs to its brazier at the stone while the hero and
// Pip watch; with all three set the seal breaks
// Elder Bram, the first time: the whole story in one telling. The sword asleep in its stone behind the seal; the bugs
// in every land (the hero looks round at the folk); Lord Gharn in his hall, rousing his goblins and skeletons, laying
// his dark spell on the sword; Bram's staff raised, the sigil spell, three sigils flung out to the three lands so no
// hand but the hero's can ever draw it. Then the task.
// (the flashback's storm goes when it ends, or is skipped)
function pastStorm() { if (past.stormWas) { [G.storm, G.stormWant] = past.stormWas; past.stormWas = null; } }
function bramLoreBeats(bram) {
  const say = (text, tick, enter) => ({ say: 'ELDER BRAM', text, color: bram.f.color, pitch: bram.f.voice, tick, enter });
  const vo = (text, secs, tick, enter) => ({ say: 'ELDER BRAM', text, color: bram.f.color, pitch: bram.f.voice, auto: secs, tick, enter });
  const gy = world.ground(0, 0, HUB_H + 4), stone = V(0, gy, 0);
  const onStone = (k0) => (dt, t) => { const u = Math.min(1, t / 7); shot(V(1.5 - u * 0.35, gy + 1.45 - u * 0.1, 1.8 - u * 0.4), stone.clone().add(V(0, 1.05, 0)), dt, k0 || 3); };
  const folk = npcs.list.filter((n) => ['wren', 'oska', 'tilda', 'kip', 'ollo'].includes(n.f.key) && n.root.visible);
  // four spots round the square, in turn round the hero: each line looks at two. The hero turns to the first, then the
  // second; the camera, set once behind him for the pair, eases across from one to the other and holds (no swinging)
  const ang = (n) => Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z);
  const spots = folk.slice().sort((a, b) => ang(a) - ang(b)).slice(0, 4);
  const villagers = (i0) => {
    let cam = null;
    return (dt, t) => {
      const a = spots[i0] || spots[0], b = spots[i0 + 1] || a;
      if (!a) return;
      const on = t < 1.9 ? a : b;
      player.faceTo(on.pos.x, on.pos.z, 3, dt);
      if (!cam) {   // behind the hero, facing between the two
        const mid = a.pos.clone().lerp(b.pos, 0.5), F = mid.clone().sub(player.pos).setY(0).normalize(), R = V(F.z, 0, -F.x);
        cam = player.pos.clone().addScaledVector(F, -2.2).addScaledVector(R, -1.5).add(V(0, 1.55, 0));
      }
      const u = Math.min(1, Math.max(0, (t - 1.2) / 1.6)), k = u * u * (3 - 2 * u);
      shot(cam, a.pos.clone().lerp(b.pos, k).add(V(0, 0.4, 0)), dt, 3);   // (the hero on the left, the folk beyond)
    };
  };
  const inHall = (cam, lookAt) => (dt, t) => { hall.update(dt, G.time + t); shot(hall.at(...cam), hall.at(...lookAt), dt, 3); };
  // the square long ago: the film runs on its own clock while the lines go by
  const hidden = [];
  const intoPast = () => {
    hall.teardown(); hud.flash('flash', 0.5);
    hidden.length = 0;
    for (const n of npcs.list) if (n.root.visible) { hidden.push(n); n.root.visible = false; if (n.blob) n.blob.visible = false; }
    player.root.visible = false; fairy.visible = false; G.fairy = null;
    past.build();
    past.stormWas = [G.storm, G.stormWant]; G.storm = G.stormWant = 1; G.lightT = 0.6;   // (that day was a storm: his magic)
    const [cp, cl] = horseCam(); camera.position.copy(cp); G.camLook = cl.clone(); camera.lookAt(cl);
  };
  const outOfPast = () => {
    past.teardown(); hud.flash('flash', 0.5);
    pastStorm();
    for (const n of hidden) { n.root.visible = true; }
    player.root.visible = true; fairy.visible = true;
  };
  const film = (cam) => (dt) => { past.tick(dt); const [p, l, k] = cam(); shot(p, l, dt, k || 3); };
  const horseCam = () => { const h = past.horse.root.position; return [h.clone().add(V(-9, 4, 12)), h.clone().add(V(0, 1.5, 0)), 6]; };
  const walkCam = () => { const g = past.gharnAt(), d = g.clone().sub(stone).setY(0).normalize(); return [stone.clone().addScaledVector(d, -2.8).add(V(-d.z * 1.6, 1.7, d.x * 1.6)), g.clone().add(V(0, -0.2, 0)), 3]; };
  const burnCam = () => { const g = past.gharnAt(), d = g.clone().sub(stone).setY(0).normalize(), side = V(-d.z, 0, d.x); const mid = stone.clone().add(V(0, 1.4, 0)).lerp(g, 0.45); return [mid.clone().addScaledVector(side, 3.2).add(V(0, 0.4, 0)), mid, 3]; };
  const bramCam = () => { const b = past.bram?.pos || stone; return past.T < PAST.sigils + 0.3 ? [b.clone().add(V(2.4, 1.3, 2.8)), b.clone().add(V(0, 1.8, 0)), 3] : past.T < PAST.fly + 0.2 ? [stone.clone().add(V(10, 3.4, 12.5)), stone.clone().add(V(0, 3.4, 0)), 2] : [stone.clone().add(V(7, 2.5, 9)), stone.clone().add(V(0, 11, 0)), 2]; };
  let shrineFrom = null;   // (between the shrine's corner pillars, from a side the trees leave clear)
  const shrineCam = () => {
    const sh = world.shrines[0], look = V(sh.x, sh.y + 2.6, sh.z);
    if (!shrineFrom) shrineFrom = [[10, 1.5], [-10, 1.5], [1.5, 10], [1.5, -10], [10, -1.5]].map(([x, z]) => V(sh.x + x, sh.y + 4.2, sh.z + z)).find((q) => world.rayBlock(look, q, 14) >= 1) || V(sh.x + 10, sh.y + 4.2, sh.z + 1.5);
    return [shrineFrom, look, 3];
  };
  const sealCam = () => [stone.clone().add(V(12, 5, 14)), stone.clone().add(V(0, 3.5, 0)).lerp(past.horse.root.position, past.T > PAST.mount + 1 ? 0.25 : 0), 2];
  return [
    ...talkBeats(ctx, bram, ["Ah, you're awake! Come, child. There's something you must see."]),
    say('The Sword of the Three Lands. A hundred years it has slept in that stone.', onStone(), () => { G.talking = null; }),
    say("No ordinary blade. It's the one thing in all the lands a goblin king fears.", onStone()),
    say('And now the bugs. They pour out of the earth in every land, chewing fields and roofs.', villagers(0)),
    say('Our folk hardly dare leave the square.', villagers(2)),
    // Gharn in his hall
    say("That's Lord Gharn's doing. The goblin king, in his hall past the mountains.",
      (dt, t) => { hall.update(dt, G.time + t); const [p, l] = hall.walkIn(Math.min(1, t / 6.5)); camera.position.copy(p); G.camLook = l.clone(); camera.lookAt(l); },
      () => { hall.build(); hud.flash('flash', 0.6); sfx('magic', { rate: 0.6, vol: 0.7 }); const [p, l] = hall.walkIn(0); camera.position.copy(p); G.camLook = l.clone(); camera.lookAt(l); }),
    { say: 'LORD GHARN', text: 'Bugs! Into every land! Chew it all to dust!', ...GHARN,
      enter: () => { hall.gh.play('Point', 0.1); hall.cheer(); sfx('gob_grunt', { rate: 1.3, vol: 0.9 }); setTimeout(() => sfx('ghost_laugh', { rate: 1.5, vol: 0.5 }), 400); },
      tick: inHall([1.6, 2.4, -2.2], [0, 2.5, -6]) },
    { say: 'LORD GHARN', text: "And the old man's sword? It was always going to be mine.", ...GHARN,
      enter: () => { hall.gh.play('Taunt', 0.1); sfx('gob_grunt', { rate: 0.9 }); },
      tick: inHall([-1.2, 2.2, -3], [0, 2.6, -6]) },
    // the square, long ago
    vo('Once, he came for it himself. The three sigils burned right here then, round the stone.', PAST.off, film(horseCam), intoPast),
    { say: 'LORD GHARN', text: 'Out of my way, you sheep!', ...GHARN, auto: PAST.grab - PAST.off, tick: film(walkCam) },
    { say: 'LORD GHARN', text: 'Rrgh! It BURNS!', ...GHARN, auto: PAST.cast - PAST.grab, tick: film(burnCam), enter: () => { fx.shake = Math.max(fx.shake, 0.3); } },
    vo('The sword would not have him. His own darkness poured out over it, and stayed. So I sent the sigils away.', PAST.shrine - PAST.cast, film(bramCam)),
    vo('One to each land, where shrines rose out of the earth to keep them.', PAST.seal - PAST.shrine, film(shrineCam)),
    vo('And the seal went up round the sword. Gharn fled. No hand has drawn it since.', PAST.gone - PAST.seal, film(sealCam), () => sfx('gate', { vol: 0.6 })),
    { until: (t) => t > 0.05, enter: outOfPast },
    ...talkBeats(ctx, bram, ['The seal lets no hand through but the true hero\'s. Only you can carry the sigils home.']),
  ];
}

// ---------------------------------------------------------------- the horse race (race.js)
function enterRace(mount, fee, rush = false) {
  // (co-op: the horse another hero just entered on is the one we all ride, if it's ours)
  if (G.coopRace && G.time - G.coopRace.at < 120) { const want = { horse: steed, pegasus, black: blackHorse }[G.coopRace.kind]; if (want?.owned && want !== mount) { mount = want; pipToast(`RACING ON THE ${RACE_KIND[G.coopRace.kind]}, LIKE THE OTHERS`, 0); } }
  if (G.coins < fee) { sfx('deny'); pipSay('We haven\'t got enough gems for that.', 'nogems', 4); return; }
  setCoins(G.coins - fee); sfx('gem');
  const on = riding(); if (on && on !== mount) on.dismount(player);
  G.raceFrom = { p: player.pos.clone(), f: player.facing };
  race.theme = mount === blackHorse ? 'dunes' : 'snow';   // (the black horse races the dunes: the same course, in sand)
  race.build((seed * 7919 + (G.raceRuns || 0) * 104729 + 11) >>> 0);
  if (race.theme === 'dunes') race.pick(G.blackRaceWon ? 1 + (Math.random() < 0.5 ? 1 : 0) : 0, ['skeleton']);   // (villagers; skeleton guests once she's won it, never goblins)
  else race.pick(G.raceRuns ? 2 : 0);   // (after the first: one or two of Gharn's riders, waiting on the island)
  G.raceMount = mount; G.voyage = true; G.peerRace = [];
  coop.mg({ k: 'race', ev: 'enter', kind: mount === pegasus ? 'pegasus' : mount === blackHorse ? 'black' : 'horse' });
  mount.owned = true; mount.leaveHay?.(); mount.homeTo = null; mount.atHay = false;
  const P = race.port(), sailors = race.sailors(), outYaw = Math.atan2(P.out.x, P.out.z);
  for (const b of race.bots) if (!b.sails) { b.s.root.visible = b.s.blob.visible = false; race.hide(b.n); }
  // the island end: in from the sea to its dock
  const dock = race.dockAt, toDock = race.side(2, 0).sub(dock).setY(0).normalize(), sea0 = dock.clone().addScaledVector(toDock, -110);
  const inYaw = Math.atan2(toDock.x, toDock.z);
  // everyone in the saddle, in their stalls, as the ship moves
  const deck = (dt, t, skipHero) => {
    const yaw = race.ship.rotation.y;
    sailors.forEach((b, k) => { race.aboard(b.s, race.stallAt(k + 1), yaw, dt, t); race.seat(b); });
    if (!skipHero) { race.aboard(mount, race.stallAt(0), yaw, dt, t); seatHero(mount); }
  };
  const sayB = (text, secs, tick, enter) => ({ say: 'BRAMBLE', text, color: '#c8ff9a', pitch: 1.4, auto: secs, tick, enter });
  const side = V(P.out.z, 0, -P.out.x);
  // a horse up the jetty, the gangway, into stall k, starting t0 s into the scene (waiting at the bank till then)
  const board = (m, k, t, t0, dt) => {
    const g = race.gangAt(), st = race.stallAt(k), u = t - t0, back = P.S.clone().addScaledVector(P.out, -2 - k * 2.2);
    let p, sp = 4;
    if (u < 0) { p = back; sp = 0; }
    else if (u < 3) p = P.S.clone().lerp(P.E, u / 3);
    else if (u < 4.3) p = P.E.clone().lerp(g, (u - 3) / 1.3);
    else if (u < 5.4) p = g.clone().lerp(st, (u - 4.3) / 1.1);
    else { p = st; sp = 0; }
    if (u < 3) p.y = u < 0 ? world.ground(p.x, p.z, P.jy + 3) : P.jy;
    const to = (u < 0 ? P.S : u < 3 ? P.E : u < 4.3 ? g : st).clone().sub(p);
    race.aboard(m, p, sp && to.lengthSq() > 0.01 ? Math.atan2(to.x, to.z) : u < 0 ? Math.atan2(P.out.x, P.out.z) : race.ship.rotation.y, dt, t, sp);
  };
  const gap = 1.25, heroT0 = sailors.length * gap, inYaw0 = Math.atan2(-P.out.x, -P.out.z);
  startStory([
    // the trireme rows in off the sea and drops anchor off the river's mouth
    sayB(rush ? 'Saddled up already? Here she comes: straight aboard!' : 'Here she comes! She rows in for every race.', 5.5, (dt, t) => {
      const u = Math.min(1, t / 5), e = 1 - (1 - u) ** 2, at = P.A.clone().addScaledVector(P.out, (1 - e) * 90);
      const turn = Math.max(0, (u - 0.55) / 0.45), yaw = inYaw0 + wrapA(P.yaw - inYaw0) * turn * turn * (3 - 2 * turn);
      race.shipAt(at, yaw, t, 1 - u); race.plank(false);
      sailors.forEach((b, k) => { board(b.s, k + 1, 0, 1, dt); race.seat(b); });
      board(mount, 0, 0, 1, dt); seatHero(mount);
      shot(P.E.clone().addScaledVector(side, 22).addScaledVector(P.out, -16).add(V(0, 9, 0)), at.clone().add(V(0, 5, 0)), dt, 2.5);
    }),
    // up the jetty and the gangway to the trireme riding at anchor: the riders first, the hero last
    sayB('All aboard! She can\'t come in to the bank, it\'s too shallow. Up the plank!', 6.5 + heroT0, (dt, t) => {
      race.shipAt(P.A, P.yaw, t, 0); race.plank(true);
      sailors.forEach((b, k) => { board(b.s, k + 1, t, k * gap, dt); race.seat(b); });
      board(mount, 0, t, heroT0, dt);
      seatHero(mount);
      shot(P.E.clone().addScaledVector(side, 16).addScaledVector(P.out, -6).add(V(0, 7, 0)), P.E.clone().addScaledVector(P.out, 4).add(V(0, 2.5, 0)), dt, 2.5);
    }, () => {
      hud.flash('flash', 0.6);
      if (!mount.riding) { player.toFree(0.05); mount.root.visible = true; mount.mount(player); mount.mountT = 1; }
      camera.position.copy(P.E.clone().addScaledVector(side, 16).add(V(0, 7, 0))); G.camLook = P.E.clone();
    }),
    // out to sea, the oars pulling
    { say: 'PIP', text: 'Look at those oars go! Hold on to your saddle, hero.', ...PIP, auto: 7.5, tick: (dt, t) => {
      const u = Math.min(1, t / 7.5), turn = Math.min(1, t / 3), yaw = P.yaw + wrapA(outYaw - P.yaw) * turn * turn * (3 - 2 * turn);
      const at = P.A.clone().addScaledVector(P.out, u * u * 120);
      race.shipAt(at, yaw, t, 1); race.plank(false);
      deck(dt, t);
      const F = V(Math.sin(yaw), 0, Math.cos(yaw));
      shot(at.clone().addScaledVector(F, -34).add(V(F.z * 14, 14, -F.x * 14)), at.clone().add(V(0, 4, 0)), dt, 2.5);
    } },
    // in to the island's dock
    sayB('Land ho! The other riders are waiting at the line.', 7, (dt, t) => {
      const u = Math.min(1, t / 6.5), at = sea0.clone().lerp(dock, u * (2 - u));
      race.shipAt(at, inYaw, t, 1 - u * 0.8);
      deck(dt, t);
      shot(at.clone().addScaledVector(toDock, 30).add(V(-toDock.z * 18, 10, toDock.x * 18)), at.clone().add(V(0, 4, 0)), dt, 3);
    }, () => { hud.flash('flash', 0.7); const at = sea0.clone(); camera.position.copy(at.clone().addScaledVector(toDock, 30).add(V(0, 10, 0))); G.camLook = at.clone(); }),
  ], () => {   // (after the scene: the scene's end would have knocked the hero out of the saddle)
    race.ship.visible = false; race.plank(false); hud.flash('flash', 0.6);
    G.voyage = false;
    race.start(mount, player);
    if (player.item !== 'sword') { player.setItem('sword'); hud.item('sword'); }   // (unarmed the whole race: blade sheathed, items away)
    if (player.armed) player.setArmed(false);
    remount(mount);
    G.racing = true; G.raceGo = false; G.raceCount = 3.99; G.raceT = 0; G.offT = 0; G.offLeft = 0;
    $('archhud').classList.remove('hidden');
    rig.yaw = mount.yaw + Math.PI; rig.snap = true;
    audio.music(race.theme === 'dunes' ? 'ollo' : 'race_snow', 1); G.raceGrove = race.theme === 'dunes';   // (Ollo's song, all the way, on the dunes)
    hud.banner(race.theme === 'dunes' ? 'THE DUNE RACE' : 'THE ISLAND RACE', ''); pipSay('No flying, remember! Kick every second and a half.', 'raceno', 30);
  });
}
// the hero in the saddle of m, wherever m is
function seatHero(m) {
  player.pos.copy(m.pos).add(V(0, m.seatY - (m.hipsH || 0.95) + 0.06, 0)).addScaledVector(V(Math.sin(m.yaw), 0, Math.cos(m.yaw)), 0.05);
  player.facing = m.yaw;
}
// back in the saddle, straight away (no climb)
function remount(m) {
  m.riding = false;
  player.toFree(0.05);
  m.mount(player);
  m.mountT = 1;
  player.pos.copy(m.pos).add(V(0, m.seatY - (m.hipsH || 0.95) + 0.06, 0));
}
race.hooks.botIn = (b) => { if (!race.heroIn) hud.toast(`${b.r.name} CROSSES THE LINE!`); };
// the course's stinkers (race.js): the model down, picked up again; yours sent to the other heroes in the race; one
// under your horse throws you (scramble back on: the race's clock to get back in the saddle runs)
race.hooks.stink = (p, by) => { const pp = spawnPoop(p, 'horse'); pp.race = true; return pp; };   // (the course's own rule: race.js)
race.hooks.squish = (k) => { const pp = k.pp; if (!pp) return; scene.remove(pp.g); const i = poops.indexOf(pp); if (i >= 0) poops.splice(i, 1); sfx('splat', { rate: 0.9, vol: 0.6 }); };
race.hooks.heroDrop = (k) => { coop.mg({ k: 'race', ev: 'stink', p: k.p.toArray().map((v) => +v.toFixed(2)) }); };
race.hooks.botThrown = (b) => { if (b.s.pos.distanceTo(player.pos) < 40) hud.toast(`${b.r.name} HIT A STINKER!`); };
race.hooks.heroStink = () => {
  const m = riding(); if (!m) return;
  m.speed = (m.speed || 0) * 0.15; m.buckT = 0; m.bucked = false; m.forceToss = true; m.tossWhy = 'stink';
  sfx('snort', { rate: 0.75, vol: 1.2 });
};
const RACE_OFF = 10;   // (seconds off your horse mid-race before you're out)
// each rider's marker on the race compass, the colour of their horse's coat (by name; the grunt riders by place)
const RIDER_C = { ROWAN: '#34343e', BIRCH: '#c4c6cc', HAZEL: '#c0602a', ASH: '#c8a468', WILLOW: '#f4efe4', 0: '#8a5a3a', 1: '#6a7a4a', 2: '#9a8a7a', 3: '#5a4a6a', 4: '#a05040' };
// what the race pays the winner: 500 the first time it's won, 250 the next, then 125 (second and third: a half, a quarter)
const racePrize = () => [500, 250, 125][Math.min(2, G.raceWins || 0)];
function raceEnd(kind) {
  G.racing = false; G.raceGo = false; G.raceGetOff = false;
  hud.raceTrack(null);
  $('archhud').classList.add('hidden');
  const mount = G.raceMount, dq = kind === 'dq' || kind === 'dqfoot', place = dq ? race.bots.length + 1 : race.place + (G.peerRace || []).filter((x) => !x.dq && x.t < (G.raceT || 0)).length;   // (heroes in before you count too)
  coop.mg({ k: 'race', ev: 'finish', t: +(G.raceT || 0).toFixed(2), dq });
  const top = racePrize(), prize = dq ? 0 : [0, top, Math.round(top / 2), Math.round(top / 4)][place] || 0, first = !dq && place === 1 && !G.raceWon;
  const say = (text, tick, extra = {}) => ({ say: 'FERN', text, color: '#9cff7a', pitch: 1.05, tick, ...extra });
  if (dq) {
    const near = (dt) => { const p = player.pos; shot(p.clone().add(V(4, 3, 4)), p.clone().add(V(0, 1.5, 0)), dt, 3); };
    const why = kind === 'dqfoot' ? ['DISQUALIFIED! Off your horse in a horse race? Out you go.', 'Stay in the saddle next time!']
      : ['DISQUALIFIED! Wings off the ground on this course? Out you go.', 'No prize for flyers. Come back and race it properly!'];
    // then the finish you didn't reach, and the prizes going to the first three, before the ride home
    const P = race.podium(), fi = race.finishI, fp = race.side(fi, 0), Tf = race.T[fi];
    const lineCam = fp.clone().addScaledVector(Tf, -16).addScaledVector(P.A, 5).add(V(0, 4.5, 0)), lineLook = fp.clone().add(V(0, 3.2, 0));
    const three = [...race.order, ...race.bots.filter((b) => !b.done).sort((a, b) => b.sAlong - a.sAlong)].slice(0, 3);
    const nm = (b) => b.name.toLowerCase().replace(/^\w/, (x) => x.toUpperCase());
    let gems = [];
    const atCarpet = (dt) => { race.tick(dt); for (const g of gems) g.rotation.y += dt * 3; shot(P.camC, P.lookC, dt, 2.5); };
    const stand = (n, p) => { n.pos.copy(p); n.root.position.copy(p); n.yaw = P.face; n.root.rotation.y = P.face; if (n.home) n.home.copy(p); if (n.blob) { n.blob.visible = true; n.blob.position.set(p.x, p.y + 0.03, p.z); } };
    startStory([say(why[0], near, { enter: () => { sfx('deny'); if (mount.flying) mount.flying = false; } }),
      say(why[1], near),
      say('There\'s the line you were after. Next time!', (dt) => { race.tick(dt); shot(lineCam, lineLook, dt, 2.5); }, { enter: () => {
        // (the hero watches from beside the carpet: folk further than 70 m off aren't drawn, the crowd and winners included)
        const w = P.carpetAt.clone().addScaledVector(P.A, 7).addScaledVector(P.T, -2); w.y = world.ground(w.x, w.z, P.carpetAt.y + 3);
        player.toFree(0.05); player.spawn(w, Math.atan2(P.carpetAt.x - w.x, P.carpetAt.z - w.z)); player.clearLayers(0.1);
        race.cheer(); sfx('crowd', { vol: 0.6 });
      } }),
      say(three.length === 3 ? `Gems for ${nm(three[0])}, ${nm(three[1])} and ${nm(three[2])}!` : 'Gems for the first three!', atCarpet, { enter: () => {
        three.forEach((b, k) => {
          if (b.n) { stand(b.n, P.spots[k]); race.play(b.n, b.n.grunt ? 'Cheer' : 'IdleRelaxed'); }
          if (b.s) { b.s.place(P.rows[k].clone(), P.face); b.s.speed = 0; }
          const g = makeGemBundle([top, Math.round(top / 2), Math.round(top / 4)][k]); g.scale.setScalar(2.6); g.position.copy(P.spots[k]).add(V(0, 2.1, 0)); scene.add(g); gems.push(g);
        });
        race.cheer(); sfx('gembig'); setTimeout(() => sfx('crowd', { vol: 0.8 }), 300);
      } }),
    ], () => { for (const g of gems) g.removeFromParent(); raceHome(mount, 0, false, { dq: true }); });
    return;
  }
  // the finishing order: who crossed first, the hero, then the rest as they were
  const done = race.order.slice(), rest = race.bots.filter((b) => !b.done).sort((a, b) => b.sAlong - a.sAlong);
  const order = [...done.slice(0, place - 1).map((b) => ({ b })), { hero: true }, ...done.slice(place - 1).map((b) => ({ b })), ...rest.map((b) => ({ b }))];
  const nameOf = (o) => (o.hero ? 'the hero' : o.b.name.toLowerCase().replace(/^\w/, (x) => x.toUpperCase()));
  const P = race.podium();
  const fed = new Set(), horseOf = (o) => (o.hero ? mount : o.b.s);
  let kipT = 0, pots = [], gems = [], sips = [];
  // every frame of the finale: the horses stand at their places, those with hay graze; the grunt riders' poses
  const horses = (dt, t) => {
    race.tick(dt);
    order.forEach((o) => { const m = horseOf(o); m.sync(); m.m.animate(dt, 0, t, fed.has(o) ? { low: 0.85 + 0.15 * Math.sin(t * 2.6 + order.indexOf(o)), chew: 1 } : {}); });
    for (const g of gems) { g.rotation.y += dt * 3; g.position.y += Math.sin(t * 3) * 0.002; }
  };
  const atRows = (dt, t) => { horses(dt, t); shot(P.cam, P.look, dt, 2.5); };
  const atCarpet = (dt, t) => { horses(dt, t); shot(P.camC, P.lookC, dt, 2.5); };
  const standBy = (n, p, yaw) => { n.pos.copy(p); n.root.position.copy(p); n.yaw = yaw; n.root.rotation.y = yaw; if (n.home) n.home.copy(p); if (n.blob) { n.blob.visible = true; n.blob.position.set(p.x, p.y + 0.03, p.z); } };
  const podium = order.slice(0, 3);
  startStory([
    // down off the horses, which line up past the line
    say(place === 1 ? (race.theme === 'dunes' ? 'The winner! The hero and the black horse take the dune race!' : 'The winner! The hero takes the island race!') : race.theme === 'dunes' ? `The black horse comes in ${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'][place]}! The sand slows everyone.` : `The hero finishes ${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'][place]}!`, atRows, { enter: () => {
      race.cheer(); sfx(place === 1 ? 'fanfare' : 'crowd', { vol: 0.9 });
      order.forEach((o, k) => {
        const m = horseOf(o), p = P.rows[k];
        m.place(p.clone(), P.face); m.speed = 0;
        const side = p.clone().addScaledVector(P.A, 1.3); side.y = world.ground(side.x, side.z, p.y + 2);
        if (o.hero) { m.riding = false; player.toFree(0.05); player.spawn(side, P.face); player.clearLayers(0.1); }
        else if (o.b.n) { standBy(o.b.n, side, P.face); race.play(o.b.n, o.b.n.grunt ? 'Cheer' : 'IdleRelaxed'); }
      });
    } }),
    // Kip comes down the row with hay for every horse
    { say: 'KIP', text: 'Hay for everybody! Good horses, good horses!', color: '#ff8a7a', pitch: 1.5, auto: 1.1 * order.length + 1.4, tick: (dt, t) => {
      atRows(dt, t);
      kipT += dt;
      const k = Math.min(order.length - 1, Math.floor(kipT / 1.1)), p = P.rows[k].clone().addScaledVector(V(Math.sin(P.face), 0, Math.cos(P.face)), 2.6).addScaledVector(P.A, -0.9);
      const kip = race.kipNow(race.kip ? race.kip.pos.clone().lerp(p, 1 - Math.exp(-dt * 6)) : p);
      if (kip) { kip.yaw = P.face + Math.PI; kip.root.rotation.y = kip.yaw; }
      if (kipT > k * 1.1 + 0.5 && !fed.has(order[k])) { fed.add(order[k]); race.bale(P.rows[k], P.face); sfx('scoop', { rate: 0.8, vol: 0.5 }); if (kip) npcs.play(kip, 'Kneel', 0.15); setTimeout(() => kip && npcs.play(kip, 'IdleRelaxed', 0.3), 600); }
    }, enter: () => { race.kipNow(P.rows[0].clone().addScaledVector(P.A, -4)); } },
    // the first three on the carpet: the gems first...
    say(`First, ${nameOf(podium[0])}! Second, ${nameOf(podium[1])}! Third, ${nameOf(podium[2])}!`, atCarpet, { enter: () => {
      podium.forEach((o, k) => { if (o.hero) player.spawn(P.spots[k].clone(), P.face); else if (o.b.n) standBy(o.b.n, P.spots[k], P.face); });
      race.cheer(); sfx('crowd', { vol: 0.8 });
    } }),
    say(place <= 3 ? `${prize} gems for the hero!` : 'Gems for the first three!', atCarpet, { enter: () => {
      podium.forEach((o, k) => { const g = makeGemBundle([top, Math.round(top / 2), Math.round(top / 4)][k] || 1); g.scale.setScalar(2.6); g.position.copy(P.spots[k]).add(V(0, 2.1, 0)); scene.add(g); gems.push(g); });   // (each place's prize, as gems)
      sfx('gembig'); setTimeout(() => sfx('gem', { rate: 1.2 }), 250); setTimeout(() => sfx('gem', { rate: 1.4 }), 500);
    } }),
    // ...then the potions, raised and drunk
    say('Potions all round! To the riders!', atCarpet, { auto: 4.4, enter: () => {
      for (const g of gems) g.removeFromParent(); gems = [];
      podium.forEach((o) => {
        if (o.hero) { player.clearLayers(0.1); const s = sipper(player); if (s) sips.push(s.toast()); return; }
        const n = o.b.n; if (!n) return;
        const s = n.grunt ? null : sipper(n, (c) => race.play(n, c));
        if (s) sips.push(s.toast()); else race.play(n, 'Cheer');
      });
      race.cheer();
      setTimeout(() => { sfx('crowd', { vol: 0.8 }); for (const s of sips) s.drink((x) => { x.toast(); if (x.hero) { player.hearts = player.maxHearts; hud.hearts(player.hearts, player.maxHearts); if (G.hasMagic) setMP(MP_MAX); sfx('heal'); } }); }, 1000);
    } }),
  ], () => {
    for (const p of pots) p.removeFromParent();
    for (const s of sips) s.done(); sips = [];
    for (const g of gems) g.removeFromParent();
    if (place === 1) G.raceWins = (G.raceWins || 0) + 1;
    const home = () => raceHome(mount, prize, first, { place, dunes: race.theme === 'dunes' });
    if (prize) payBundle(prize, 'RACE PRIZE', `${['', 'First', 'Second', 'Third'][place]} place! ${prize} gems.`, home); else home();
  });
}
// home again on the trireme: everyone down off their horses on deck, the horses at their hay, the riders standing
// about together getting their breath back; the ship rows home and rides at anchor off the river's mouth, and the
// hero rides down the gangway and the jetty to the bank, Pip saying what Pip makes of the day
function raceHome(mount, prize, first, how = {}) {
  if (first) G.raceWon = true;
  const dunesFirst = how.dunes && how.place === 1 && !G.blackRaceWon;
  if (how.dunes) { G.blackRaceRuns = (G.blackRaceRuns || 0) + 1; if (how.place === 1) G.blackRaceWon = true; }
  G.raceRuns = (G.raceRuns || 0) + 1;
  for (const b of race.bots) race.play(b.n, 'Ride', 0.2);
  race.stop();
  G.voyage = true;
  const P = race.port(), sailors = race.sailors(), outYaw = Math.atan2(P.out.x, P.out.z);
  const dock = race.dockAt, toDock = race.side(2, 0).sub(dock).setY(0).normalize(), awayYaw = Math.atan2(-toDock.x, -toDock.z);
  const home0 = P.A.clone().addScaledVector(P.out, 120);
  // on deck: each horse at its hay (bales laid in front of the stalls), its rider standing beside it
  const bales = [];
  for (let k = 0; k <= sailors.length; k++) {
    const g = new THREE.Group(), [hay, fresh] = race.hayMats;
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.6), hay); b.position.y = 0.27; g.add(b);
    const tp = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.48), fresh); tp.position.y = 0.56; g.add(tp);
    g.position.copy(race.stalls[k]).add(V(0, 0, 1.75)); g.rotation.y = Math.PI / 2;
    race.ship.add(g); bales.push(g);
  }
  const graze = (m, k, dt, t) => { m.sync(); m.m.animate(dt, 0, t, { low: 0.85 + 0.15 * Math.sin(t * 2.6 + k), chew: 1 }); };
  const ashore = () => {
    const yaw = race.ship.rotation.y, R = V(Math.cos(yaw), 0, -Math.sin(yaw));
    return { yaw, R };
  };
  const restDeck = (dt, t, heroToo = true) => {
    const { yaw, R } = ashore();
    sailors.forEach((b, k) => {
      const st = race.stallAt(k + 1);
      b.s.pos.copy(st); b.s.yaw = yaw; b.s.root.visible = true; graze(b.s, k + 1, dt, t);
      const p = st.clone().addScaledVector(R, (k % 2 ? 1 : -1) * 1.25);
      if (b.n) { b.n.pos.copy(p); b.n.root.position.copy(p); b.n.yaw = yaw + (k % 2 ? -1.4 : 1.4); b.n.root.rotation.y = b.n.yaw; if (b.n.blob) b.n.blob.visible = false; }
    });
    if (heroToo) {
      const st = race.stallAt(0);
      mount.pos.copy(st); mount.yaw = yaw; mount.root.visible = true; graze(mount, 0, dt, t);
      player.pos.copy(st).addScaledVector(R, -1.3); player.facing = yaw + 1.4;
    }
  };
  // what Pip makes of it
  const pip = how.dq ? ['Disqualified...', 'I told you! Keep those wings folded on the course.']
    : dunesFirst ? [`${prize} gems! The black horse won the dune race!`, 'Kib will want to hear about this. Let\'s go see him!']
      : how.dunes && how.place === 1 ? [`${prize} gems! She loves the sand.`, 'Ollo\'s song all the way. I could hum it in my sleep.']
        : how.dunes ? ['The dunes are hard going. Kick every second and a half.', 'She\'ll win it next time. She\'s a sand horse!']
    : first ? [`${prize} gems! We won the island race!`, G.keyQuest >= 2 && !G.fortKey ? 'Ollo\'s key is getting closer and closer!' : 'We\'re rich! Well... richer.']
      : how.place === 1 ? [`${prize} gems, and another win!`, 'They\'ll start hiding when they see us coming.']
        : how.place <= 3 ? ['On the carpet! Not bad at all.', 'A steadier kick, every second and a half, and we\'ll win it.']
          : mount === steed ? ['The brown horse just can\'t keep up with them.', 'Try the winged one. No flapping, though!']
            : ['Kick every second and a half, and go round the logs.', 'We\'ll get them next time!'];
  const sayB = (text, secs, tick, enter) => ({ say: 'BRAMBLE', text, color: '#c8ff9a', pitch: 1.4, auto: secs, tick, enter });
  const side = V(P.out.z, 0, -P.out.x);
  // now and then on the way home a horse on deck (yours too) leaves a stinker behind its stall: the poop deck
  // (G.deckPoopOdds: tests only, never saved)
  const deckPoop = Math.random() < (G.deckPoopOdds ?? 0.4), dk = Math.floor(Math.random() * (sailors.length + 1));
  let dp = null;
  const DECK_LINES = ['Ha! Now it really is a poop deck!', 'Somebody fetch a jar! Ollo would pay for that one.', 'Every trip! Hold your nose, hero.'];
  startStory([
    // away from the island, everyone at rest
    sayB('Hay for the horses, a sit-down for the riders. Home we go!', 7, (dt, t) => {
      const u = Math.min(1, t / 7), at = dock.clone().addScaledVector(toDock, -(8 + u * u * 110));
      race.shipAt(at, awayYaw, t, u > 0.1 ? 1 : 0);
      restDeck(dt, t);
      const F = V(Math.sin(awayYaw), 0, Math.cos(awayYaw));
      shot(at.clone().addScaledVector(F, 10).add(V(F.z * 9, 6, -F.x * 9)), at.clone().add(V(0, 2.5, 0)), dt, 2.5);
    }, () => {
      hud.flash('flash', 0.7); mount.riding = false; player.toFree(0.05); player.clearLayers(0.1);
      for (const b of sailors) race.play(b.n, Math.random() < 0.5 ? 'IdleRelaxed' : 'Talk');
    }),
    ...(deckPoop ? [{ say: 'PIP', text: DECK_LINES[(G.deckPoops || 0) % DECK_LINES.length], ...PIP, auto: 4.4, tick: (dt, t) => {
      const at = dock.clone().addScaledVector(toDock, -(118 + t * 6));   // (still rowing away)
      race.shipAt(at, awayYaw, t + 7, 1);
      restDeck(dt, t);
      const { R } = ashore(), st = race.stallAt(dk), w = dp ? dp.getWorldPosition(V(0, 0, 0)) : st;
      if (dp && Math.random() < dt * 3) fx.sprite(w.clone().add(V(rnd(-0.1, 0.1), 0.35 + Math.random() * 0.2, rnd(-0.1, 0.1))), 0xb8d090, { v: V(0, 0.5, 0), life: 1.2, size: 0.22 });
      shot(w.clone().addScaledVector(R, 4.2).add(V(0, 2.4, 0)), w.clone().add(V(0, 0.7, 0)), dt, 3);
    }, enter: () => {
      dp = poopTpl.clone(true);
      dp.position.copy(race.stalls[dk]).add(V(0, 0, -1.6)); dp.rotation.y = Math.random() * Math.PI * 2;
      race.ship.add(dp); bales.push(dp);   // (cleared with the bales when the ship's done)
      stinkSound('horse');
      G.deckPoops = (G.deckPoops || 0) + 1;
    } }] : []),
    // home to the river's mouth, the ship rowing in to its anchorage
    { say: 'PIP', text: pip[0], ...PIP, auto: 6.5, tick: (dt, t) => {
      const u = Math.min(1, t / 6.5), at = home0.clone().lerp(P.A, u * (2 - u)), yaw = outYaw + Math.PI + wrapA(P.yaw - outYaw - Math.PI) * Math.max(0, (u - 0.6) / 0.4);
      race.shipAt(at, yaw, t, 1 - u);
      restDeck(dt, t);
      shot(P.E.clone().addScaledVector(side, 22).addScaledVector(P.out, 10).add(V(0, 9, 0)), at.clone().add(V(0, 3, 0)), dt, 2.5);
    }, enter: () => { hud.flash('flash', 0.6); } },
    // back in the saddle, down the gangway and the jetty to the bank
    { say: 'PIP', text: pip[1], ...PIP, auto: 6, tick: (dt, t) => {
      race.shipAt(P.A, P.yaw, t + 20, 0); race.plank(true);
      restDeck(dt, t, false);
      const g = race.gangAt(), st = race.stallAt(0);
      let p, sp = 4;
      if (t < 1.1) p = st.clone().lerp(g, t / 1.1);
      else if (t < 2.4) p = g.clone().lerp(P.E, (t - 1.1) / 1.3);
      else if (t < 5.2) { p = P.E.clone().lerp(P.S, (t - 2.4) / 2.8); p.y = P.jy; }
      else { p = P.S.clone(); sp = 0; }
      const to = (t < 1.1 ? g : t < 2.4 ? P.E : P.S).clone().sub(p);
      race.aboard(mount, p, sp && to.lengthSq() > 0.01 ? Math.atan2(to.x, to.z) : Math.atan2(-P.out.x, -P.out.z), dt, t, sp);
      seatHero(mount);
      { const cam = P.S.clone().addScaledVector(P.out, -9).addScaledVector(side, 9); cam.y = Math.max(world.ground(cam.x, cam.z, 30), P.jy) + 7; shot(cam, P.E.clone().lerp(P.S, 0.55).add(V(0, 1.5, 0)), dt, 2.5); }
    }, enter: () => { mount.riding = false; player.toFree(0.05); mount.mount(player); mount.mountT = 1; } },
  ], () => {
    for (const g of bales) g.removeFromParent();
    for (const b of sailors) { b.s.root.visible = b.s.blob.visible = false; race.hide(b.n); }
    race.plank(false);
    G.voyage = false;
    mount.place(P.S.clone(), Math.atan2(-P.out.x, -P.out.z));
    player.clearLayers(0.1);
    remount(mount);
    rig.yaw = mount.yaw + Math.PI; rig.snap = true;
    audio.music('overworld', 1);
    if (first) hud.banner('ISLAND RACE CHAMPION', `+${prize} gems`);
  });
}

// ---------------------------------------------------------------- the Sunscar tournament (archery.js)
const ORD = ['', 'FIRST', 'SECOND', 'THIRD', 'FOURTH'];
const SAFF = { color: '#ffc86a', pitch: 0.95 };
function archHud() {
  const left = archery.targets.filter((t) => t.alive).length, sec = Math.ceil(archery.clock ?? ROUND_T);
  if (sec !== G.archSec) { if (G.archSec != null && sec <= 5 && sec > 0 && archery.clocking) sfx('tick', { rate: 1.35, vol: 0.8 }); G.archSec = sec; }   // (the last five seconds tick)
  $('archhud').innerHTML = t3d(`ROUND ${archery.i + 1} \u00b7 TARGETS ${5 - left}/5 \u00b7 ARROWS ${Math.max(0, ARROWS - archery.shots)} \u00b7 TIME ${sec} \u00b7 SCORE ${archery.score}`);
}
archery.hooks.timeUp = () => { hud.toast('TIME!'); sfx('deny', { rate: 0.7, vol: 0.9 }); sfx('crowd', { vol: 0.4 }); };
// a bullseye on its way: the camera rides your arrow in (that arrow alone slowed; the rivals, the crowd and the other
// heroes run on, and your round's clock waits), sees the clay burst, then cuts back to you
const ACAM = { slow: 0.38, hold: 0.8 };
function startArrowCam(p, h) {
  p.ts = ACAM.slow;
  G.acam = { p, h, t: 0, end: null, set: false };
  sfx('whoosh', { rate: 0.6, vol: 0.7 });
}
function arrowCam(dt) {
  const A = G.acam, p = A.p;
  A.t += dt;
  if (A.end == null && (!p.alive || A.t > 4)) { A.end = A.t; A.at = A.set ? A.h.at.clone() : null; if (!A.at) { G.acam = null; rig.snap = true; return; } }
  if (A.end == null) {
    const dir = p.vel.clone().normalize(), side = V(dir.z, 0, -dir.x).normalize();
    const want = p.pos.clone().addScaledVector(dir, -1.4).addScaledVector(side, 0.32).add(V(0, 0.28, 0));
    if (A.set) camera.position.lerp(want, 1 - Math.exp(-dt * 16)); else camera.position.copy(want);
    A.set = true;
    camera.lookAt(p.pos.clone().addScaledVector(dir, 3));
  } else {   // the burst: held, a slow push in on where it broke
    camera.position.lerp(A.at, 1 - Math.exp(-dt * 0.5));
    camera.lookAt(A.at);
    if (A.t - A.end > ACAM.hold) { G.acam = null; rig.snap = true; }
  }
}
function archeryPlace(i) {
  const R = archery.plan()[i];
  player.toFree(0.1);
  player.spawn(R.S.clone(), Math.atan2(R.dir.x, R.dir.z));
  rig.yaw = Math.atan2(-R.dir.x, -R.dir.z); rig.snap = true;
  hud.flash('flash', 0.8);
}
// ---------------------------------------------------------------- Tilda's Fish Grotto
// Nobody finds it on their own: Tilda takes you. A blink, and the four of you stand round her ice lid on a snowfield
// somewhere far off (never the same look twice); she breaks it open, the three with hammers hop down, you go after.
// Out the same way afterwards, and she walks you home.
const tildaHome = () => {
  const t = npcs.list.find((n) => n.f.key === 'tilda'), f = V(Math.sin(t.homeYaw), 0, Math.cos(t.homeYaw)), p = t.home.clone().addScaledVector(f, 1.8);
  p.y = world.ground(p.x, p.z, t.home.y + 3);
  return { p, f: Math.atan2(-f.x, -f.z) };
};
const patchSpots = () => {   // round the hole: you on the near side, the three across it, Tilda off to the left
  const at = (x, z) => icefish.patchAt(x, z);
  return { at, H: at(0, 0), hero: at(0, 3.2), rivals: [-0.8, 0, 0.8].map((a) => at(Math.sin(Math.PI + a) * 2.7, Math.cos(Math.PI + a) * 2.7)), tilda: at(-2.6, 1.4) };
};
function fishEnter(tilda) {
  if (G.coins < ICE_FEE) { startStory(talkBeats(ctx, tilda, [`${ICE_FEE} gems to play, love. Come back when you've got them.`])); return; }
  const on = riding(); if (on) on.dismount(player);
  setCoins(G.coins - ICE_FEE); sfx('gem');
  G.iceFrom = tildaHome().p;
  icefish.buildPatch(); icefish.makeFolk();
  const S = patchSpots(), H = S.H, look = H.clone().add(V(0, 0.6, 0)), rv = icefish.rivals, tl = icefish.tilda;
  const cam = S.at(5.8, 7.8).add(V(0, 3.4, 0)), camLow = S.at(2.6, 4.4).add(V(0, 1.5, 0));
  const face = (n, q) => { n.yaw = Math.atan2(q.x - n.pos.x, q.z - n.pos.z); };
  const hop = (t) => rv.forEach((r, k) => {   // one by one: a hop up, and down the hole
    const u = (t - 0.5 - k * 0.75) / 0.6;
    if (u <= 0) return;
    if (u >= 1) { r.n.pos.y = -100; return; }
    if (!r.hopped) { r.hopped = true; icefish.play(r.n, 'Cheer', 0.1); sfx('jump', { rate: 0.9 + k * 0.1 }); }
    r.n.pos.copy(S.rivals[k]).lerp(H, Math.min(1, u * 1.6)); r.n.pos.y = H.y + Math.sin(Math.min(1, u * 1.6) * Math.PI) * 0.9 - Math.max(0, u - 0.62) * 6;
  });
  rv.forEach((r) => { r.hopped = false; });
  const T_ = (text, extra = {}) => ({ say: 'TILDA', text, ...TILDA, ...extra });
  let cracked = 0;
  startStory([
    T_('Hold on to your hat, love. I know a spot nobody else does!', { enter: () => { npcs.once(tilda, 'Wave'); } }),
    { until: (t) => t > 0.55, enter: () => sfx('whoosh', { rate: 0.7 }), tick: (dt, t) => fade(t / 0.45) },
    // somewhere far off: a snowfield, the four of you round her ice lid
    T_('My secret fishing hole. Stand back!', { enter: () => {
      G.inIce = true; showOutdoors(false); sky.visible = true; icefish.showPatch(true);
      for (const id of ['banner', 'card']) { const e = $(id); if (e) { e.classList.remove('in', 'out'); e.innerHTML = ''; } }
      player.spawn(S.hero.clone(), Math.PI); player.clearLayers(0.05);
      rv.forEach((r, k) => { r.n.pos.copy(S.rivals[k]); face(r.n, H); r.n.root.visible = true; icefish.play(r.n, 'IdleRelaxed'); });
      if (tl) { tl.pos.copy(S.tilda); face(tl, H); tl.root.visible = true; icefish.play(tl, 'IdleRelaxed'); }
      camera.position.copy(cam); G.camLook = look.clone(); camera.lookAt(look);
      fade(0); hud.flash('flash', 0.5); audio.music(null, 1);
    }, tick: (dt, t) => { shot(cam, look, dt, 3); icefish.updPatch(dt, G.time + t); } }),
    // she stamps on the lid: it cracks, then bursts
    { until: (t) => t > 1.9, enter: () => { if (tl) icefish.play(tl, 'Point', 0.15); }, tick: (dt, t) => {
      shot(camLow, look, dt, 4); icefish.updPatch(dt, G.time + t);
      if (t > 0.45 && !cracked) { cracked = 1; sfx('crystal', { rate: 0.7, vol: 1 }); fx.shake = 0.35; }
      if (t > 0.9) {
        icefish.openHole(Math.min(1, (t - 0.9) / 0.6));
        if (cracked === 1) { cracked = 2; sfx('pound', { rate: 1.3 }); sfx('splash', { vol: 0.7 }); fx.sparks(look.clone(), 0xdff6ff, 26, 5); fx.dust(H.clone(), 14, 0xffffff); fx.shake = 0.6; }
      }
    } },
    T_('In you go! Hugo, Nell and Pike are playing today.', { auto: 3.4, enter: () => { if (tl) icefish.play(tl, 'Wave', 0.2); }, tick: (dt, t) => { shot(cam, look, dt, 3); hop(t); icefish.updPatch(dt, G.time + t); } }),
    { until: (t) => t > 4 || Math.hypot(player.pos.x - H.x, player.pos.z - H.z) < 0.35, tick: (dt, t) => {   // you go in after them
      hop(t + 3.4); icefish.updPatch(dt, G.time + t);
      const d = V(H.x - player.pos.x, 0, H.z - player.pos.z), m = d.length();
      if (m > 0.3) { player.hv.copy(d.normalize().multiplyScalar(Math.min(3.4, m * 3))); player.facing = Math.atan2(d.x, d.z); }
      shot(cam, player.pos.clone().lerp(look, 0.5).add(V(0, 0.6, 0)), dt, 3);
    } },
    { enter: () => { player.hv.set(0, 0, 0); sfx('whoosh', { rate: 0.6 }); player.layer('Surprised', { fadeIn: 0.08 }); }, until: (t) => t > 0.7,
      tick: (dt, t) => { player.pos.set(H.x, H.y - t * t * 5, H.z); player.vy = 0; shot(cam, look, dt, 3); fade(t / 0.55); } },
  ], () => { player.clearLayers(0.1); icefish.showPatch(false); if (tl) tl.pos.set(0, -100, 0); enterIce(); });
  G.cine.freeze = true;
}
function enterIce() {
  G.inIce = true; G.mgOnly = ['hammer'];   // (the hammer only, held out till it's over: no jars, no sword or shield)
  showOutdoors(false); sky.visible = false;
  // (co-op: my pen in my own corner; the heroes here take the rivals' places in theirs)
  icefish.penOff = coop.live ? (coop.slot - 1) % 4 : 0;
  G.iceSent = -1;
  icefish.start(player);
  for (const r of icefish.rivals || []) r.peer = 0;
  if (coop.live) for (const s of coop.here()) { const i = ((((s - 1) % 4) - icefish.penOff) + 4) % 4, r = icefish.rivals.find((x) => x.i === i); if (r) r.peer = s; }
  player.spawn(icefish.entry.clone(), Math.PI); rig.yaw = 0; rig.pitch = 0.3; rig.snap = true;
  player.ice = 1;
  if (G.hasHammer) { player.setItem('hammer'); hud.item('hammer'); player.itemLock = 'hammer'; }
  audio.music('race_snow', 1.5);
  fade(0);
  hud.banner("TILDA'S FISH GROTTO", '');   // (Tilda gives the rules inside)
  const C = icefish.C, tl = icefish.tilda;
  const T_ = (text, cam, look, extra = {}) => ({ say: 'TILDA', text, ...TILDA, tick: (dt) => { shot(cam, look, dt, 2.2); icefish.update(dt, G.time, player, false); }, ...extra });
  const P_ = (text, cam, look) => ({ say: 'PIP', text, ...PIP, tick: (dt) => { shot(cam, look, dt, 2.2); icefish.update(dt, G.time, player, false); } });
  const pen = (i) => icefish.pen(i).add(V(0, 0.8, 0));
  const first = !G.fishRuns;
  let last = 3;
  startStory([
    T_('Welcome to my Fish Grotto! I\'ll be watching from up here.', C.clone().add(V(0, 9.5, 19)), C.clone().add(V(0, 0, -4)), { enter: () => { if (tl) icefish.play(tl, 'Wave', 0.2); camera.position.copy(C).add(V(0, 9.5, 19)); G.camLook = C.clone().add(V(0, 0, -4)); camera.lookAt(G.camLook); } }),
    ...(first ? [
      P_('The rules! Smash a crystal with the hammer: three fish flop out.', C.clone().add(V(7, 5, 12)), C.clone().add(V(0, 0.6, 0))),
      P_('Carry them to our green corner, three at a time. First to 15 wins!', pen(0).add(V(-7, 4, -7)), pen(0)),
      P_('Hugo\'s red, Nell\'s blue, Pike\'s yellow. And they steal, so guard our corner!', C.clone().add(V(0, 18, 12)), C.clone().add(V(0, 0, -10))),
    ] : [P_(`First to ${ICE_GOAL} fish. Guard our corner!`, C.clone().add(V(0, 18, 12)), C.clone().add(V(0, 0, -10)))]),
    { enter: () => { const q = icefish.pen(0).lerp(C, 0.2); player.spawn(q, Math.atan2(C.x - q.x, C.z - q.z)); rig.yaw = player.facing + Math.PI; rig.snap = true; last = 4; }, until: (t) => t > 3.1,
      tick: (dt, t) => {
        const n = Math.ceil(3 - t);
        if (n !== last && n > 0) { last = n; hud.toast(String(n)); sfx('tick', { rate: 1.2 }); }
        shot(player.pos.clone().add(V(Math.sin(player.facing + Math.PI) * 4.5, 2.6, Math.cos(player.facing + Math.PI) * 4.5)), player.pos.clone().add(V(0, 1, 0)).addScaledVector(V(Math.sin(player.facing), 0, Math.cos(player.facing)), 3), dt, 4);
        icefish.update(dt, G.time, player, false);
      } },
  ], () => {
    icefish.go = true; hud.toast('GO!'); sfx('horn');
    if (first) pipSay('Smash a crystal (X)! Then run the fish to our green corner.', 'iceGo');
  });
}
// each frame down there: ice underfoot, the match, the board
function iceTick(dt) {
  if (coop.live && icefish.score && icefish.score[0] !== G.iceSent) { G.iceSent = icefish.score[0]; coop.mg({ k: 'fish', s: G.iceSent }); }   // (my board, to the heroes here)
  const L = icefish.local(player.pos);
  player.ice = Math.hypot(L.x, L.z) < ICE_POND ? 1 : 0.65;   // (the pond's glassy; the snow grips a little)
  if (player.pos.y < icefish.C.y - 6) { player.spawn(icefish.entry.clone(), Math.PI); rig.snap = true; }
  const res = icefish.update(dt, G.time, player, !['cine', 'dead', 'down', 'hurt'].includes(player.state));
  const H = icefish.hero, sc = icefish.score;
  $('archhud').classList.remove('hidden');
  const txt = `YOU ${sc[0]} \u00b7 HUGO ${sc[1]} \u00b7 NELL ${sc[2]} \u00b7 PIKE ${sc[3]} \u00b7 CARRYING ${H.carry.length}/${ICE_CARRY}`;
  if ($('archhud').dataset.t !== txt) { $('archhud').dataset.t = txt; $('archhud').innerHTML = t3d(txt); }
  if (H.carry.length === ICE_CARRY) pipSay('That\'s all we can carry! Back to our corner!', 'iceFull', 45);
  if (res) fishEnd(res.winner);
}
const ICE_LOSE = [
  'Big Hugo takes it! Never stand between that man and a fish.',
  'Nell wins! Quick hands, that one.',
  'Pike wins! Kip\'s been teaching him, I bet.',
];
// the whistle: who won, the prize, everyone into the middle, a drink, and back up the hole
function fishEnd(winner) {
  const won = winner === 0, first = won && !G.fishWon;
  G.fishRuns = (G.fishRuns || 0) + 1;
  if (won) { G.fishWon = true; G.fishWins = (G.fishWins || 0) + 1; }
  sfx('horn'); audio.music(null, 1);
  player.hv.set(0, 0, 0);
  const C = icefish.C, pen = icefish.pen(winner), tl = icefish.tilda;
  const penCam = pen.clone().lerp(C, 0.3).add(V(0, 4.5, 0)), penLook = pen.clone().add(V(0, 0.5, 0));
  let L = null, sips = [];
  const unsip = () => { for (const s of sips) s.done(); sips = []; };
  const wide = (dt) => { if (L) shot(L.cam, L.look, dt, 3); };
  const T_ = (text, extra = {}) => ({ say: 'TILDA', text, color: '#9feaff', pitch: 1.2, tick: wide, ...extra });
  startStory([
    T_(won ? `${ICE_GOAL} fish! That's the lot!` : `${icefish.nameOf(winner).replace('BIG ', '')} has ${ICE_GOAL}!`, { auto: 2.6, enter: () => {
      for (const r of icefish.rivals) icefish.play(r.n, r.i === winner ? 'Cheer' : 'Surprised', 0.15);
      fx.sparks(pen.clone().add(V(0, 1, 0)), won ? 0x7aff70 : 0xffe080, 26, 4); sfx('fanfare', { vol: won ? 0.9 : 0.4 });
    }, tick: (dt) => { shot(penCam, penLook, dt, 3); icefish.update(dt, G.time, player, false); } }),
    T_(won ? (first ? `You win! ${ICE_PRIZE} gems: the Fish Grotto's champion!` : `You win again! ${ICE_PRIZE} gems, champ.`) : ICE_LOSE[winner - 1], { enter: () => {
      L = icefish.podium(winner); player.spawn(L.hero.clone(), L.face); hud.flash('flash', 0.5); player.clearLayers(0.1);
      for (const r of icefish.rivals) icefish.play(r.n, r.i === winner ? 'Cheer' : won ? 'ArmsCrossed' : 'Nod', 0.2);
      if (tl) icefish.play(tl, 'Wave', 0.2);
    } }),
    T_('Now then: a drink for everyone!', { enter: () => {
      for (const r of icefish.rivals) { const s = sipper(r.n, (c) => icefish.play(r.n, c, 0.2)); if (s) sips.push(s); }
      if (tl) { const s = sipper(tl, (c) => icefish.play(tl, c, 0.2)); if (s) sips.push(s); }
      const s = sipper(player); if (s) sips.push(s);
    } }),
    T_('To the Fish Grotto!', { auto: 4.4, enter: () => {
      for (const s of sips) s.toast();
      setTimeout(() => { for (const s of sips) s.drink((x) => x.toast()); }, 900);
      setTimeout(() => {
        player.hearts = player.maxHearts; hud.hearts(player.hearts, player.maxHearts);
        if (G.hasMagic) setMP(MP_MAX);
        sfx('heal'); fx.sparks(player.pos.clone().add(V(0, 1.2, 0)), 0xff9ae0, 18, 3);
        pipSay('Hearts and magic, all full!', 'fullup', 4);
      }, 1700);
    } }),
    T_(won ? 'Come back any time, champ.' : 'Practise that swing, love. The fish will be here.', { enter: () => { unsip(); player.clearLayers(0.2); } }),
    { until: (t) => t > 0.6, tick: (dt, t) => { fade(t / 0.5); } },
  ], () => { unsip(); if (won) payBundle(ICE_PRIZE, "TILDA'S PRIZE", `The Fish Grotto's prize! ${ICE_PRIZE} gems.`, fishLeave); else fishLeave(); });
}
function fishLeave() {
  const won = icefish.score?.[0] >= ICE_GOAL;
  icefish.stop();
  G.mgOnly = null; player.ice = 0; player.itemLock = null;
  $('archhud').classList.add('hidden'); $('archhud').dataset.t = '';
  const S = patchSpots(), H = S.H, rv = icefish.rivals, tl = icefish.tilda;
  const cam = S.at(5.8, 7.8).add(V(0, 3.4, 0)), look = H.clone().add(V(0, 0.8, 0));
  const pop = (t, from, to) => { const u = Math.min(1, Math.max(0, t / 0.7)), q = from.clone().lerp(to, Math.max(0, (u - 0.35) / 0.65)); q.y = H.y - 1.4 * (1 - u) + Math.sin(u * Math.PI) * 1.1; return q; };
  const T_ = (text, extra = {}) => ({ say: 'TILDA', text, ...TILDA, tick: (dt, t) => { shot(cam, look, dt, 3); icefish.updPatch(dt, G.time + t); }, ...extra });
  startStory([
    { until: (t) => t > 2.9, enter: () => {   // up through the hole onto the snowfield: you, then the three
      icefish.showPatch(true); icefish.openHole(1); sky.visible = true;
      player.spawn(S.hero.clone(), Math.PI); player.clearLayers(0.05);
      rv.forEach((r) => { r.n.pos.copy(H).add(V(0, -3, 0)); r.n.root.visible = true; r.popped = false; });
      if (tl) { tl.pos.copy(S.tilda); tl.yaw = Math.atan2(H.x - tl.pos.x, H.z - tl.pos.z); tl.root.visible = true; icefish.play(tl, 'IdleRelaxed'); }
      camera.position.copy(cam); G.camLook = look.clone(); camera.lookAt(look);
      audio.music(null, 1);
    }, tick: (dt, t) => {
      fade(1 - t / 0.4);
      player.pos.copy(pop(t, H, S.hero)); player.vy = 0;
      if (t > 0.05 && !G.iceOut) { G.iceOut = true; sfx('splash', { vol: 0.8 }); sfx('jump'); }
      rv.forEach((r, k) => {
        const u = t - 0.9 - k * 0.55;
        if (u < 0) return;
        if (!r.popped) { r.popped = true; sfx('splash', { vol: 0.5, rate: 1.1 + k * 0.1 }); icefish.play(r.n, 'Cheer', 0.1); }
        r.n.pos.copy(pop(u, H, S.rivals[k])); r.n.yaw = Math.atan2(r.n.pos.x - H.x, r.n.pos.z - H.z) + Math.PI;
      });
      shot(cam, look, dt, 3); icefish.updPatch(dt, G.time + t);
    } },
    T_(won ? 'There\'s my champion. Same time tomorrow?' : 'Good fishing, all of you. Same time tomorrow?', { enter: () => { G.iceOut = false; for (const r of rv) icefish.play(r.n, 'Wave', 0.2); } }),
    { until: (t) => t > 1.6, enter: () => { sfx('crystal', { rate: 0.6, vol: 0.8 }); }, tick: (dt, t) => {   // the lid ices back over
      icefish.openHole(1 - Math.min(1, t / 1.2)); shot(cam, look, dt, 3); icefish.updPatch(dt, G.time + t);
    } },
    T_('Mind, it\'s a secret. Come on, I\'ll walk you home.'),
    { until: (t) => t > 0.55, tick: (dt, t) => fade(t / 0.45) },
  ], () => {
    icefish.showPatch(false);
    for (const r of rv) r.n.pos.set(0, -100, 0);
    if (tl) tl.pos.set(0, -100, 0);
    G.inIce = false;
    showOutdoors(true);
    const home = tildaHome();
    player.spawn(home.p, home.f); rig.yaw = home.f + Math.PI; rig.pitch = 0.3; rig.snap = true;
    audio.music('overworld', 2);
    fade(0); hud.flash('flash', 0.4);
  });
  G.cine.freeze = true;
}

// a fire arrow at the tournament: OI! Oska takes every drop of your magic (the boots can charge it back up, and if
// you try again, he takes it again); he hands it all back before the prizes
function oskaOi() {
  const osk = archery.oska;
  if (!osk || G.state !== 'play') return;
  const took = G.mp || 0;
  G.mpTaken = (G.mpTaken || 0) + took; setMP(0);
  G.oiN = (G.oiN || 0) + 1;
  const first = G.oiN === 1;
  // the second time he takes the float boots too (they charged it back up): plain boots, locked, till the prizes
  const boots = !first && G.hasBoots && G.bootsOn !== false;
  if (!first) G.bootsLock = true;
  const cam = (dt) => { const a = Math.atan2(player.pos.x - osk.pos.x, player.pos.z - osk.pos.z), m = osk.pos.clone().lerp(player.pos, 0.35); shot(m.clone().add(V(Math.sin(a + 1.2) * 5, 2.2, Math.cos(a + 1.2) * 5)), m.clone().add(V(0, 1.3, 0)), dt, 4); };
  const O = (text, extra = {}) => ({ say: 'OSKA', text, color: '#ffb84a', pitch: 0.86, tick: cam, ...extra });
  startStory([
    O(first ? 'OI!' : 'OI! AGAIN?!', { enter: () => { sfx('oi', { at: osk.pos, ref: 8, vol: 1 }); npcs.play(osk, 'Point', 0.1); fx.shake = 0.3; } }),
    O(first ? 'No fire arrows at my tournament! I\'ll mind that magic for you.' : 'Hand it over. All of it. You get it back at the end.',
      { enter: () => { npcs.play(osk, 'ArmsCrossed', 0.3); if (took > 0) { fx.motes(player.pos.clone().add(V(0, 1.2, 0)), () => osk.pos.clone().add(V(0, 1.2, 0)), 10, 0x6aff90); sfx('magic', { rate: 0.7 }); } } }),
    ...(boots ? [O('And those fancy boots charged it back up. Plain boots till the end!', { enter: () => {
      G.bootsKept = true; G.bootsOn = false; player.hover = null; sfx('bootsoff'); npcs.play(osk, 'Point', 0.2);
      fx.motes(player.pos.clone().add(V(0, 0.2, 0)), () => osk.pos.clone().add(V(0, 1.2, 0)), 8, 0xffd060);
    } })] : []),
  ]);
}
// the tournament: the bugs out on the dunes (and any near the mesa) go, and none roam in while it's on, so nothing
// pulls your aim off the clays. The land's own come back the usual way once you've gone (enemies.update respawn)
function clearForTourney() {
  const S = archery.R?.S || player.pos, reg = world.region(S.x, S.z).idx;
  for (const e of enemies.list) {
    if (e.dead || e.isBoss) continue;
    if (world.region(e.pos.x, e.pos.z).idx !== reg && Math.hypot(e.pos.x - S.x, e.pos.z - S.z) > 90) continue;
    e.dead = true; e.root.visible = false;
    if (!e.summoned) e.respawn = Math.max(e.respawn || 0, 20);
  }
}
function startArchery() {
  const on = riding(); if (on) on.dismount(player);
  G.archFrom = { p: player.pos.clone(), f: player.facing, item: player.item };
  G.mpKept = null; G.mpTaken = 0; G.oiN = 0; G.oiWant = false; G.mgOnly = ['bow'];   // (the bow only, held till it's over)
  G.bootsLock = false; G.bootsKept = false;
  const replay = (G.archeryRuns || 0) > 0;
  G.mgPeer = {};
  archery.start(replay);
  clearForTourney();
  archeryPlace(0);
  if (G.hasBow) { player.setItem('bow'); hud.item('bow'); player.itemLock = 'bow'; }
  $('archhud').classList.remove('hidden'); archHud();
  audio.music('ollo', 1);
  hud.banner('THE SUNSCAR TOURNAMENT', `Round 1 \u00b7 ${ARROWS} arrows`); if (replay) pipSay('Griska the goblin archer is shooting with us this time!', 'griska');
}
function archeryRound() {
  const c = archery.card(), i = archery.i, last = i === 2;
  const near = (dt) => { const p = player.pos, a = player.facing + 2.6; shot(V(p.x + Math.sin(a) * 4, p.y + 2.2, p.z + Math.cos(a) * 4), p.clone().add(V(0, 1.2, 0)), dt, 3); };
  const say = (text) => ({ say: 'SAFFRON', text, ...SAFF, tick: near });
  const them = archery.defs.map((r, k) => `${r.name.replace(/\b(\w)(\w*)/g, (m, a, b) => a + b.toLowerCase())} ${c.them[k]}`).join(', ');
  const lines = [say(`Round ${i + 1}! ${c.hits} of 5 broken, ${c.shots} arrow${c.shots === 1 ? '' : 's'}: ${c.you} points${c.spare ? ` (${c.spare} spare, +${c.spare * 3})` : ''}.`), say(`${them}.`)];
  if (!last) lines.push(say(`After ${i + 1}: you ${archery.total}, ${archery.defs.map((r, k) => `${r.name.split(' ').pop().toLowerCase().replace(/^\w/, (x) => x.toUpperCase())} ${archery.cards[k]}`).join(', ')}. On to the next mesa!`));
  startStory(lines, () => {
    if (!last) { archery.round(i + 1); archeryPlace(i + 1); archHud(); hud.banner(`ROUND ${i + 2}`, `${ARROWS} arrows`); if (i + 1 === 2) pipSay('Two of them move this round!', 'arch2'); return; }
    archeryFinale();
  });
}
function archeryFinale() {
  const place = archery.place(), first = place === 1 && !G.archeryWon, prize = [0, 100, 50, 20, 0][place];
  $('archhud').classList.add('hidden');
  // the board, best first
  const board = [{ hero: true, s: archery.total }, ...archery.defs.map((r, k) => ({ k, s: archery.cards[k], name: r.name }))].sort((a, b) => b.s - a.s);
  const nameOf = (o) => (o.hero ? 'the hero' : o.name.toLowerCase().replace(/\b\w/g, (x) => x.toUpperCase()));
  const L = archery.podium(board, archCarpet ||= makeCarpet());
  player.spawn(L.hero.clone(), L.face);
  hud.flash('flash', 0.8);
  const wide = (dt) => { archery.tick(dt); shot(L.cam, L.look, dt, 3); };
  const osk = archery.oska;
  const say = (text, extra = {}) => ({ say: 'SAFFRON', text, ...SAFF, tick: wide, ...extra });
  const oska = (text, extra = {}) => ({ say: 'OSKA', text, color: '#ffb84a', pitch: 0.86, tick: wide, ...extra });
  let gems = [], pot = null, hand = 0, sips = [];
  const unsip = () => { pot?.removeFromParent(); pot = null; for (const s of sips) s.done(); sips = []; };
  const top3 = board.slice(0, 3);
  startStory([
    say('The scores are in!', { enter: () => { archery.cheer(); sfx('crowd', { vol: 0.9 }); player.clearLayers(0.1); for (const n of archery.rivals) { const s = n.grunt ? null : sipper(n, (c) => archery.play(n, c, 0.2)); if (s) sips.push(s); } } }),
    say(`${board.map((o, i) => `${ORD[i + 1].toLowerCase().replace(/^\w/, (x) => x.toUpperCase())}: ${nameOf(o)}, ${o.s}`).join('. ')}.`),
    // Oska pays the first three, one after another
    ...(G.mpTaken || G.bootsKept ? [oska(`First: your ${G.mpTaken ? 'magic' : ''}${G.mpTaken && G.bootsKept ? ' and your ' : ''}${G.bootsKept ? 'boots' : ''}, hero. Rules are rules, but ${G.mpTaken && G.bootsKept ? 'they\'re' : 'it\'s'} still yours.`, { enter: () => {
      if (osk) { npcs.play(osk, 'Raise', 0.15); fx.motes(osk.pos.clone().add(V(0, 1.4, 0)), () => player.pos.clone().add(V(0, 1.1, 0)), 12, 0x6aff90); }
      if (G.mpTaken) { setMP(Math.min(MP_MAX, (G.mp || 0) + G.mpTaken)); G.mpTaken = 0; sfx('magicfill', { vol: 0.9 }); }
      giveBootsBack();
    } })] : []),
    oska(place <= 3 ? `${place === 1 ? 'The champion' : ORD[place].toLowerCase().replace(/^\w/, (x) => x.toUpperCase()) + ' place'}! ${prize} gems for you, hero. And the same for the other two, by their places.` : 'Gems for the first three. Not you this time, hero.', { enter: () => {
      if (osk) npcs.play(osk, 'Point', 0.15);
      top3.forEach((o, k) => setTimeout(() => {
        const g = makeGemBundle([100, 50, 20][k]);   // (each place's prize, as gems)
        g.scale.setScalar(2.6); g.position.copy(L.spots[k]).add(V(0, 2.1, 0)); scene.add(g); gems.push(g); sfx('gem', { rate: 1 + k * 0.15 });
      }, 300 + k * 450));
    }, tick: (dt, t) => { wide(dt); for (const g of gems) g.rotation.y += dt * 3; } }),
    // the others already hold theirs: Oska brings the hero a potion
    oska('And a drink for you. The others have theirs already.', { enter: () => {
      for (const g of gems) g.removeFromParent(); gems = [];
      if (osk) { npcs.play(osk, 'Raise', 0.15); pot = makeJar('potion'); pot.scale.setScalar(JAR_SIZE); scene.add(pot); }
      hand = 0;
    }, tick: (dt) => {
      wide(dt);
      if (!pot) return;
      hand = Math.min(1, hand + dt * 0.7);
      const from = osk.bones.handR.getWorldPosition(V()), to = player.bone('handR').getWorldPosition(V());
      pot.position.copy(from).lerp(to, hand * hand * (3 - 2 * hand)).add(V(0, Math.sin(hand * Math.PI) * 0.4, 0));
      if (hand >= 1) { pot.removeFromParent(); pot = null; const s = sipper(player); if (s) sips.push(s); }   // (in his hand)
    } }),
    // all together: raised, drunk, and every heart and drop of magic back
    oska('To the archers!', { auto: 4.4, enter: () => {
      if (pot) { pot.removeFromParent(); pot = null; const s = sipper(player); if (s) sips.push(s); }
      player.clearLayers(0.1);
      if (osk) { const s = sipper(osk); if (s) sips.push(s); }
      for (const s of sips) s.toast();
      for (const n of archery.rivals) if (n.grunt) archery.play(n, 'Raise', 0.15);
      archery.cheer();
      setTimeout(() => { for (const s of sips) s.drink((x) => x.toast()); }, 900);
      setTimeout(() => {
        sfx('crowd', { vol: 0.8 });
        G.mpLock = false; G.mpKept = null;
        player.hearts = player.maxHearts; hud.hearts(player.hearts, player.maxHearts);
        if (G.hasMagic) setMP(MP_MAX);
        sfx('heal'); fx.sparks(player.pos.clone().add(V(0, 1.2, 0)), 0xff9ae0, 18, 3);
        pipSay('Hearts and magic, all full!', 'fullup', 4);
      }, 1700);
    } }),
    oska(first ? 'Ha! Champion of the Sunscar! I\'ll have a word with Ollo about that key. One gem off, eh?' : place === 1 ? 'Champion again! Come back any time.' : 'Practise, hero. Saffron\'s lot will be here.', { enter: () => { unsip(); archery.potions(false); player.clearLayers(0.2); } }),
  ], () => { unsip(); if (prize) payBundle(prize, 'TOURNAMENT PRIZE', `${['', 'First', 'Second', 'Third'][place]} place! ${prize} gems.`, () => endArchery(place, first)); else endArchery(place, first); });
}
// the float boots Oska held: back on, the lock off
function giveBootsBack() {
  G.bootsLock = false;
  if (!G.bootsKept) return;
  G.bootsKept = false; G.bootsOn = true; sfx('bootson');
}
let archCarpet = null;
function endArchery(place, first) {
  if (first) G.archeryWon = true;
  G.archeryRuns = (G.archeryRuns || 0) + 1;
  archery.stop(); G.mgOnly = null; player.itemLock = null;
  $('archhud').classList.add('hidden');
  G.mpLock = false; if (G.mpKept != null) { setMP(G.mpKept); G.mpKept = null; }
  if (G.mpTaken) { setMP(Math.min(MP_MAX, (G.mp || 0) + G.mpTaken)); G.mpTaken = 0; }   // (a skipped finale: it's still yours)
  giveBootsBack();
  const back = G.archFrom;
  player.toFree(0.1);
  if (back) { player.spawn(back.p.clone(), back.f); rig.yaw = back.f + Math.PI; rig.pitch = 0.3; if (back.item && back.item !== player.item) { player.setItem(back.item); hud.item(back.item); } }
  rig.snap = true; hud.flash('flash', 0.8);   // (behind you, the way you faced: not wherever the range left it)
  audio.music('overworld', 1);
  if (first) { hud.banner('TOURNAMENT CHAMPION', ''); pipSay('Ollo owes Oska a favour now. Let\'s go and see him!', 'archfavour'); }
}

// Elder Bram's last "!": everything done, he raises Gharn's true fortress out of the sea past Mossgrove
function fortressRevealBeats(bram) {
  const say = (text, tick, enter, auto) => ({ say: 'ELDER BRAM', text, color: bram.f.color, pitch: bram.f.voice, tick, enter, auto });
  const cam = fortress.L(318, -46, 24), look = fortress.L(450, 4, 22);
  let shook = 0;
  return [
    ...talkBeats(ctx, bram, ['Three lands free. The keep gone, the sky quiet. You did all of it, child.', 'But Gharn is not finished. That keep was never his true home.', 'Look past Mossgrove, out to sea. Watch.']),
    say('His fortress. It has slept under the waves all these years.', (dt, t) => {
      fortress.reveal(Math.min(1, t / FORT.rise));
      camera.position.copy(cam); G.camLook = look.clone(); camera.lookAt(look);
      if (t < FORT.rise) { fx.shake = Math.max(fx.shake, 0.25); if ((shook += dt) > 0.25) { shook = 0; fx.dust(fortress.L(330 + Math.random() * 180, (Math.random() - 0.5) * 160, 2), 10, 0x8a8a8a); } }
    }, () => { G.fortRevealed = true; G.farSee = 340; fortress.build(true); G.talking = null; sfx('quake', { vol: 1 }); sfx('roar', { rate: 0.5, vol: 0.6 }); camera.position.copy(cam); G.camLook = look.clone(); camera.lookAt(look); }, FORT.rise + 2.5),
    say('His army pours out of that gate. Don\'t try the front, child: his guards will shut it in your face.', (dt) => { fortress.reveal(1); shot(fortress.L(372, 30, 18), fortress.L(428, 0, 12), dt, 2); }),
    say('But the walls are only stone. Your winged horse could carry you over them, to the roof.', (dt) => { shot(fortress.L(400, 50, 46), fortress.L(462, 0, FORT.B + FORT.ROOF), dt, 2); }),
    { until: (t) => t > 0.05, enter: () => { fortress.reveal(1); G.farSee = 0; } },
    ...talkBeats(ctx, bram, ['Go carefully. Whatever he keeps up there, he guards it well.']),
  ];
}
// the door on the fortress roof: locked (to Bram with it), or Gharn's key turns it
function fortDoor() {
  const near = (dt) => { const p = player.pos, a = player.facing + 0.7; shot(V(p.x + Math.sin(a) * 3, p.y + 1.8, p.z + Math.cos(a) * 3), p.clone().add(V(0, 1.4, 0)), dt, 4); };
  const pip = (text) => ({ say: 'PIP', text, ...PIP, tick: near });
  if (coop.lead("HERO 1 opens Gharn's door. Bring them here!")) return;
  player.faceTo(fortress.door.x, fortress.door.z, 99, 1);
  if (!G.fortKey) {
    sfx('lock');
    partyStory([pip('Locked! That lock is as big as a shield.'), pip('Only Gharn\'s own key could open this. Elder Bram might know where it went.')], () => { G.fortDoorSeen = true; });
    return;
  }
  unlockScene({ lock: fortress.lockMesh, key: gharnKey(), keyScale: 1.25, hold: 0.9, pop: () => sfx('door', { at: fortress.door, rate: 0.8 }), swing: (u) => fortress.swingTo(u * u * (3 - 2 * u)),
    done: () => { fortress.open(true); G.fortOpen = true; partyStory([pip('It turned! The door\'s open...'), pip('Stairs, going down into the dark. And something is breathing.'), pip('Cells, by the smell of it. Careful, hero.')], () => enterJail()); } });
}


// ---------------------------------------------------------------- Gharn's jail (jail.js): behind his roof door
// The stair down from his door: cells of skeletons (their pegs drop their bars), dune goblin guards, and in the last
// cell a goblin in rags, the MYSTERIOUS PRISONER: too weak to come to the bars. Lock on and send Pip over (the tip);
// he can't speak, only breathe, and purple potions are what he needs: three in all, as many at a time as you like.
// Back on his feet he asks for one thing: your Chainshot (no peg on his door, but he can see the gold rings). Hand it
// over and he's gone: up through the hatch, out of a window on the keep, across the moat on the Chainshot, off the
// wall in a cloud of dust, a spin through the skeletons at the gate, and a sprint for Hollowmere with Gharn's whole
// army after him. The gate's left open. (The Chainshot turns up on Ollo's carpet: Oska sorts that out.)
const PRISONER = { color: '#b6e870', pitch: 0.82 };
let prisoner = null;
// a blade in someone's sword hand (handL: the hero's, the clips' sword hand) held the way the hero holds his: on his
// grip frame (grunts.grip, as every goblin and skeleton holds theirs), the blade along the arm's swing, not a guess
function npcGrip(hand, sw, size = 1.05) {
  if (!hand) return;
  hand.add(sw); hand.updateMatrixWorld(true);
  const ws = hand.getWorldScale(V(0, 0, 0)).x || 1;
  sw.matrixAutoUpdate = true; sw.position.set(0, 0, 0); sw.rotation.set(0, 0, 0); sw.scale.setScalar(size / ws);
  grunts.grip(sw, ws);
}
function makePrisoner() {
  if (prisoner || !npcs.pristine.prisoner) return prisoner;
  prisoner = npcs.build({ key: 'prisoner', name: 'MYSTERIOUS PRISONER', h: 1.5, voice: 0.82, color: PRISONER.color, idle: 'Kneel', talk: ['Kneel'], noHail: true }, jail.prisonerAt.clone(), SkeletonUtils.clone(npcs.pristine.prisoner));
  if (!prisoner) return null;
  npcs.list.push(prisoner);
  // his sword, Oska's kind, strapped on his back; in his hand for the spin
  const sw = own(XT.Longsword.clone());
  prisoner.sword = sw;
  prisoner.strap = () => { const ch = prisoner.bones.chest; if (!ch) return; sw.matrixAutoUpdate = true; ch.add(sw); const ws = ch.getWorldScale(V(0, 0, 0)).x || 1; sw.scale.setScalar(0.78 / ws); sw.position.set(0.0, 0.3 / ws, -0.2 / ws); sw.rotation.set(Math.PI, 0, 0.62); };
  prisoner.grip = () => npcGrip(prisoner.bones.handL, sw);
  prisoner.strap();
  return prisoner;
}
function placePrisoner() {
  if (G.prisonerFree) { if (prisoner) { prisoner.pos.set(0, -200, 0); prisoner.root.position.copy(prisoner.pos); prisoner.root.visible = false; } return; }
  const n = makePrisoner(); if (!n) return;
  const up = (G.prisonerPotions || 0) >= 3;
  n.puppet = false; n.pos.copy(up ? jail.prisonerUp : jail.prisonerAt); n.yaw = 0; n.homeYaw = 0; n.root.position.copy(n.pos); n.root.rotation.y = 0; n.root.visible = true;
  n.f.idle = up ? 'IdleRelaxed' : 'Kneel'; n.f.talk = up ? ['Talk', 'Talk2'] : ['Kneel'];
  npcs.play(n, n.f.idle, 0.01);
}
function enterJail() {
  if (led()) return;
  const on = riding(); if (on) on.dismount(player);
  jail.enter();
  G.inJail = true;
  showOutdoors(false);
  if (race.ship) race.ship.visible = false;
  hud.compass([{ on: false }, { on: false }, { on: false }, { on: false }]);
  hud.flash('flash', 0.8);
  player.toFree(0.1);
  player.spawn(jail.entry.clone(), Math.PI);
  rig.yaw = 0; rig.snap = true;
  G.checkpoint = jail.entry.clone();
  sfx('door');
  audio.music('jail', 2);
  placePrisoner();
  hud.banner("GHARN'S JAIL", ''); if (!G.prisonerFree) pipSay('Something\'s stirring in that last cell...', 'jailstir');
  if (!G.jailSeen) { G.jailSeen = true; G.jailPipT = 1.5; }
}
function leaveJail() {
  jail.leave();
  G.inJail = false;
  showOutdoors(true);
  if (prisoner) { prisoner.root.visible = false; prisoner.pos.set(0, -200, 0); }
  player.toFree(0.1);
  const at = fortress.door.clone().addScaledVector(fortress.d, -2.4); at.y = fortress.roofY + 0.1;
  player.spawn(at, Math.atan2(-fortress.d.x, -fortress.d.z)); rig.yaw = player.facing + Math.PI; rig.snap = true;
  hud.flash('flash', 0.6); sfx('door', { rate: 0.9 });
}
// each frame down there: the cells, the stair out, a word from Pip at the far end
function jailTick(dt, gdt, inp) {
  const kp = jail.update(gdt, G.time, player);
  grunts.update(gdt, player, G.time, () => true);
  if (player.pos.y < JAIL.y - 6) { player.spawn(jail.entry.clone(), Math.PI); rig.snap = true; }
  if (G.jailPipT > 0 && (G.jailPipT -= dt) <= 0) pipSay('Cells... full of skeletons. And someone in the last one? Careful, hero.', 'jailin');
  if (prisoner && !G.prisonerFree && G.state === 'play' && prisoner.pos.distanceTo(player.pos) < 9 && G.heard.prisoner !== newsOf(prisoner))
    pipSay((G.prisonerPotions || 0) >= 3 ? 'He\'s up at the bars, itching to go. Go and talk to him!' : 'He\'s too weak to come to the bars. Lock on to him and send me over!', 'jailtip', 30);
  if (kp && G.state === 'play') { hud.prompt(kp, jail.stairs.clone().add(V(0, 2.6, 0))); if (inp.use && !led()) { leaveJail(); return true; } }
  return false;
}
function jailTip() { return G.prisonerFree ? 'He\'s gone, with the Chainshot. The gate\'s open now: Gharn\'s hall is through it.' : (G.prisonerPotions || 0) >= 3 ? 'He\'s at the bars, wanting the Chainshot. Talk to him!' : 'He needs purple potions. Lock on to him, then T to call him over.'; }
// Pip at his shoulder, over in the cell (sent over from the bars: lock on, then the tip)
function pipBy(n, dt) { const want = n.pos.clone().add(V(0.55, 1.45 + Math.sin(G.time * 3) * 0.06, 0.5)); G.fairy = (G.fairy || want.clone()).clone().lerp(want, 1 - Math.exp(-dt * 5)); }
// talking to him: kneeling at the back, Pip goes over (lock on, then the tip); up at the bars, as anyone
function prisonerTalk(n) {
  const near = (dt) => { const a = n.pos.clone().add(V(1.6, 1.4, 4.2)); shot(a, n.pos.clone().add(V(0, 0.9, 0)), dt, 4); pipBy(n, dt); };
  const he = (text, extra = {}) => ({ say: 'MYSTERIOUS PRISONER', text, ...PRISONER, tick: near, ...extra });
  const pip = (text, extra = {}) => ({ say: 'PIP', text, ...PIP, tick: near, ...extra });
  G.heard.prisoner = newsOf(n);
  const back = () => { audio.music('jail', 1); };
  if ((G.prisonerPotions || 0) < 3) {
    const have = G.jars.filter((j) => j === 'potion').length, need = 3 - (G.prisonerPotions || 0);
    startStory([he('...'), he('... ...'), pip((G.prisonerPotions || 0) ? 'He\'s stirring! A little more and he might come round.' : 'He\'s barely breathing! A purple potion might help... maybe a few.')], () => {
      if (!have) { startStory([pip('We haven\'t got a purple potion. Ollo sells them, in jars.')], back); return; }
      askChoice('GIVE HIM POTIONS', [1, 2, 3].filter((k) => k <= need).map((k) => ({ t: `GIVE ${k}`, dim: k > have, why: 'We don\'t have that many purple potions.', a: () => givePotions(n, k) }))
        .concat([{ t: 'NO', a: back }]));
    });
    return;
  }
  // on his feet: will you lend him the Chainshot?
  startStory([he('Back again! Lend me that Chainshot, friend?'), he('No peg on my door. But those gold rings up there... I can see them from here.')], () => {
    askChoice('LEND HIM THE CHAINSHOT?', [{ t: 'YES', dim: !G.hasChain, why: 'We don\'t have the Chainshot yet.', a: () => prisonerEscape(n) }, { t: 'NO', a: () => { startStory([he('I\'ll be here. Not going anywhere. Hah.')], back); } }]);
  });
}
// potions through the bars: he drinks them down one after another; three in all and he's up
function givePotions(n, k) {
  for (let i = 0; i < k; i++) G.jars[G.jars.indexOf('potion')] = 'empty';
  hud.jars(G.jars);
  G.prisonerPotions = Math.min(3, (G.prisonerPotions || 0) + k);
  const up = G.prisonerPotions >= 3;
  const near = (dt) => { const a = n.pos.clone().add(V(1.4, 1.3, 3.6)); shot(a, n.pos.clone().add(V(0, 0.9, 0)), dt, 4); pipBy(n, dt); };
  const UP = jail.prisonerUp;
  let left = k, cur = null, rest = 0;
  const sipNext = () => { cur?.done(); cur = left-- > 0 ? sipper(n) : null; if (cur) cur.drink(() => { rest = 0.3; }); else rest = -1; };
  const beats = [
    { say: 'PIP', text: k === 1 ? 'One purple potion, through the bars.' : `${k} purple potions, through the bars.`, ...PIP, tick: near, auto: 2.2, enter: () => { sfx('cork'); } },
    { until: () => rest < 0, tick: (dt) => { near(dt); if (rest > 0 && (rest -= dt) <= 0) { fx.sparks(n.pos.clone().add(V(0, 1.2, 0)), 0xd080ff, 10, 2.5); sipNext(); } }, enter: () => { sipNext(); } },
  ];
  if (!up) beats.push({ say: 'MYSTERIOUS PRISONER', text: '... more ...', ...PRISONER, tick: near }, { say: 'PIP', text: `He needs more. ${3 - G.prisonerPotions} more, I think.`, ...PIP, tick: near });
  else beats.push(
    { until: (t) => t > 1.6, tick: near, enter: () => { cur?.done(); cur = null; fx.sparks(n.pos.clone().add(V(0, 1.2, 0)), 0xd080ff, 30, 4); sfx('heal'); n.f.idle = 'IdleRelaxed'; n.f.talk = ['Talk', 'Talk2']; npcs.play(n, 'Stretch', 0.3); } },
    // up, and straight to the bars (a walk: npcs.js legs)
    { until: (t) => t > 4.5 || Math.hypot(UP.x - n.pos.x, UP.z - n.pos.z) < 0.05, enter: () => npcs.play(n, 'IdleRelaxed', 0.3),
      tick: (dt) => { const d = UP.clone().sub(n.pos).setY(0), L = d.length(); if (L > 0.02) n.pos.addScaledVector(d.normalize(), Math.min(L, 1.7 * dt)); n.root.position.copy(n.pos); near(dt); } },
    { say: 'MYSTERIOUS PRISONER', text: 'Hahh... The fog\'s gone. I couldn\'t lift my head for weeks.', ...PRISONER, tick: near, enter: () => { n.pos.copy(UP); n.root.position.copy(UP); n.homeYaw = 0; } },
    { say: 'MYSTERIOUS PRISONER', text: 'You healed me, friend. Thank you.', ...PRISONER, tick: near },
    { say: 'MYSTERIOUS PRISONER', text: 'Now... lend me your Chainshot? There\'s no peg on my door, but I can see gold rings up there.', ...PRISONER, tick: near },
  );
  partyStory(beats, () => {
    cur?.done(); cur = null;
    if (up) npcs.play(n, n.f.idle, 0.3);   // (up at his bars as himself: not held in the last sip)
    audio.music('jail', 1);
    if (up) askChoice('LEND HIM THE CHAINSHOT?', [{ t: 'YES', dim: !G.hasChain, why: 'We don\'t have the Chainshot yet.', a: () => prisonerEscape(n) }, { t: 'NO', a: () => audio.music('jail', 1) }]);
  });
}
// a chain an NPC shoots: the line out to its claw on a ring
function npcChain(from) {
  const g = new THREE.Group();
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from.clone(), from.clone()]), new THREE.LineBasicMaterial({ color: 0x9a9aa6 }));
  line.frustumCulled = false; g.add(line);
  const hook = keep.tpl.ChainHook ? keep.tpl.ChainHook.clone() : null;
  if (hook) { hook.scale.setScalar(1.3); g.add(hook); }
  scene.add(g);
  return { set(a, b) { line.geometry.setFromPoints([a, b]); if (hook) { hook.position.copy(b); hook.lookAt(a); } }, done() { scene.remove(g); } };
}
// the escape: the Chainshot through the bars, up through the hatch, out of the keep, over the moat, off the wall, a
// spin through the skeletons at the gate, and the sprint for Hollowmere with his army after him
function prisonerEscape(n) {
  const B = FORT.B, L = (u, v, y) => fortress.L(u, v, y);
  const hand = () => (n.bones.handR ? n.bones.handR.getWorldPosition(V(0, 0, 0)) : n.pos.clone().add(V(0, 1.3, 0)));
  const put = (p, yaw) => { n.pos.copy(p); if (yaw != null) n.yaw = yaw; n.root.position.copy(n.pos); n.root.rotation.y = n.yaw; };
  const mix = (dt) => { npcs.legs(n, dt); n.mixer.update(dt); };   // (his legs at the pace he's moved: npcs.js legs)
  const ease = (u) => u * u * (3 - 2 * u);
  let ch = null, dummies = [], chasers = [], held = null;
  const ring = jail.rings[0].position.clone(), hatch = jail.hatch, FROM = n.pos.clone();   // (from where he stands: up at his bars)
  // the way out, a hero's way: through the keep's wall on the gate side (W0), the Chainshot to the gold ring on the wall
  // over the gate (fortress.grapples[0]: its ring, and where it sets you down on the wall walk), along the walk to its
  // outer lip, off it with a roll at the bottom, into the skeletons at the gate, and away down the road. All at a hero's
  // sprint (RUN): no gliding about
  const flat = (a, b) => { const d = b.clone().sub(a); d.y = 0; return d.normalize(); }, yawOf = (d) => Math.atan2(d.x, d.z);
  const G1 = fortress.grapples?.[0], RUN = 8.5, CHASE = 6.4;   // (the army after him: a little slower than he is)
  const W0 = L(458, -13.6, B + 21.5), RING = G1 ? G1.p.clone() : L(431.6, -14, B + 21.15), TOP = G1 ? G1.land.clone() : L(433.0, -12.6, B + 18.05);
  const EDGE = L(426.9, -13.5, B + 18.05), LAND = L(420.5, -12.6, B), PACK = L(415, -1.5), AWAY = flat(L(415, -1.5), L(300, 0));   // (EDGE: the crenel between the merlons at -15 and -12)
  LAND.y = world.ground(LAND.x, LAND.z, B + 6); PACK.y = world.ground(PACK.x, PACK.z, B + 6);
  const ROLLTO = LAND.clone().addScaledVector(flat(LAND, PACK), 3.2); ROLLTO.y = world.ground(ROLLTO.x, ROLLTO.z, B + 6);
  const toRing = flat(W0, RING), shoulder = (p) => p.clone().addScaledVector(toRing, -2.6).addScaledVector(V(-toRing.z, 0, toRing.x), 0.9).add(V(0, 1.9, 0));
  const CAMJ = L(414.5, -5.5, B); CAMJ.y = world.ground(CAMJ.x, CAMJ.z, B + 6) + 2.4;   // (on the road before the gate: up at him on the wall, down with him, and he rolls toward us)
  const POST2 = L(413, -9, B + 3);   // (the run's camera keeps to the open side, away from the wall's foot)
  const T_EDGE = TOP.distanceTo(EDGE) / RUN, T_AIR = 1.15, T_ROLL = 0.7, T_PACK = ROLLTO.distanceTo(PACK) / RUN;
  const outdoors = (on) => { showOutdoors(on); if (jail.g) jail.g.visible = !on; };
  const beats = [
    // in the jail: the Chainshot handed through the bars
    { say: 'PIP', text: 'You pass the Chainshot through the bars...', ...PIP, auto: 2.4, tick: (dt) => { shot(n.pos.clone().add(V(-1.6, 1.4, 4.0)), n.pos.clone().add(V(0, 1.1, 0)), dt, 4); },
      enter: () => {
        n.puppet = true; npcs.list = npcs.list.filter((x) => x !== n);   // (his own scene now: out of the village's hands)
        G.hasChain = false; if (player.item === 'chain') { player.setItem('sword'); hud.item('sword'); }
        held = keep.tpl.Chainshot.clone(); held.scale.setScalar(0.9); scene.add(held);
        npcs.play(n, 'Raise', 0.2);
      } },
    { say: 'MYSTERIOUS PRISONER', text: 'Hah! Now THAT\'S a key.', ...PRISONER, tick: (dt) => { mix(dt); if (held) held.position.copy(hand()); shot(n.pos.clone().add(V(-1.6, 1.4, 4.0)), n.pos.clone().add(V(0, 1.1, 0)), dt, 4); } },
    { until: (t) => t > 2.0, tick: (dt, t) => {   // up to the ring, and through the hatch
        mix(dt); if (held) held.position.copy(hand());
        const a = hand();
        if (t < 0.3) ch.set(a, a.clone().lerp(ring, t / 0.3));
        else { const u = ease(Math.min(1, (t - 0.3) / 0.9)); put(FROM.clone().lerp(ring.clone().add(V(0, -1.4, 0)), u)); ch.set(hand(), ring); if (t > 1.25) { put(n.pos.clone().lerp(hatch.clone().add(V(0, 1.2, 0)), Math.min(1, (t - 1.25) / 0.5))); } }
        shot(jail.at(0, 1.4, -JAIL.L + 13), ring.clone().add(V(0, -1.2, 0)), dt, 3);
      },
      enter: () => { npcs.play(n, 'Point', 0.1); sfx('chain_fire'); jail.freeCell(); ch = npcChain(hand()); setTimeout(() => { sfx('chain_bite'); sfx('chain_pull'); npcs.play(n, 'Hang', 0.1); }, 300); } },
    // outside: out through the keep's wall on the gate side, OI!, then the Chainshot to the gold ring on the wall over
    // the gate (the way a hero goes), over his shoulder
    { say: 'MYSTERIOUS PRISONER', text: 'OI! You lot! Over HERE!', ...PRISONER, auto: 1.8, tick: (dt) => { mix(dt); if (held) held.position.copy(hand()); shot(L(449, -18.5, B + 23.0), W0.clone().add(V(0, 0.4, 0)), dt, 6); },
      enter: () => { ch.done(); ch = null; outdoors(true); put(W0, yawOf(toRing)); npcs.play(n, 'Point', 0.1); sfx('oi'); fx.dust(W0.clone(), 16, 0x8a7a6a); sfx('crumble'); camera.position.copy(L(449, -18.5, B + 23.0)); G.camLook = W0.clone(); camera.lookAt(W0); } },
    { until: (t) => t > 1.6, tick: (dt, t) => {
        mix(dt); if (held) held.position.copy(hand());
        if (t < 0.35) { ch?.set(hand(), hand().lerp(RING, t / 0.35)); shot(shoulder(W0), RING, dt, 8); }
        else {
          const u = ease(Math.min(1, (t - 0.35) / 1.2)), p = W0.clone().lerp(TOP, u); p.y += Math.sin(u * Math.PI) * 1.2; put(p);
          ch?.set(hand(), RING);
          shot(shoulder(n.pos), RING, dt, 7);
          if (u >= 1 && !held.topped) { held.topped = true; ch.done(); ch = null; npcs.play(n, 'Land', 0.05); fx.dust(TOP.clone(), 10, 0x8a7a6a); sfx('land', { vol: 0.8 }); }
        }
      },
      enter: () => { sfx('chain_fire'); ch = npcChain(hand()); npcs.play(n, 'Point', 0.05); setTimeout(() => { sfx('chain_bite'); sfx('chain_pull'); npcs.play(n, 'Hang', 0.1); }, 350); camera.position.copy(shoulder(W0)); G.camLook = RING.clone(); camera.lookAt(RING); } },
    // along the wall walk to its outer lip and off it: a big cloud of dust where he lands, and he comes up out of a roll
    { until: (t) => t > T_EDGE + T_AIR + T_ROLL, tick: (dt, t) => {
        mix(dt);
        if (t < T_EDGE) put(TOP.clone().lerp(EDGE, t / T_EDGE), yawOf(flat(TOP, EDGE)));
        else if (t < T_EDGE + T_AIR) {
          if (!held.jumped) { held.jumped = true; npcs.play(n, 'Jump', 0.05); sfx('jump'); }
          const u = (t - T_EDGE) / T_AIR, p = EDGE.clone().lerp(LAND, u); p.y = EDGE.y + (LAND.y - EDGE.y) * u * u + Math.sin(u * Math.PI) * 1.6; put(p, yawOf(flat(EDGE, LAND)));
        } else {
          if (!held.landed) { held.landed = true; fx.dust(LAND.clone(), 44, 0xb8a888); fx.ring(LAND.clone().add(V(0, 0.1, 0)), 0xd8c8a8, 5, 0.6); fx.shake = Math.max(fx.shake, 1.0); sfx('slam', { rate: 0.7 }); sfx('dodge'); npcs.play(n, 'Roll', 0.04); }
          const u = Math.min(1, (t - T_EDGE - T_AIR) / T_ROLL), p = LAND.clone().lerp(ROLLTO, 1 - (1 - u) * (1 - u)); p.y = world.ground(p.x, p.z, p.y + 3); put(p, yawOf(flat(LAND, PACK)));
        }
        if (t < T_EDGE) { const f = flat(TOP, EDGE); shot(n.pos.clone().addScaledVector(f, -3.4).add(V(0, 2.1, 0)), n.pos.clone().addScaledVector(f, 4).add(V(0, 0.5, 0)), dt, 6); }   // (behind him along the walk)
        else {   // (the road's camera from the leap: the gate tower hid him till his edge)
          if (!held.camj) { held.camj = true; camera.position.copy(CAMJ); G.camLook = n.pos.clone().add(V(0, 1.0, 0)); camera.lookAt(G.camLook); }
          shot(CAMJ, n.pos.clone().add(V(0, 1.0, 0)), dt, 6);
        }
      },
      enter: () => { const f = flat(TOP, EDGE); camera.position.copy(TOP.clone().addScaledVector(f, -3.4).add(V(0, 2.1, 0))); G.camLook = TOP.clone().addScaledVector(f, 4).add(V(0, 0.5, 0)); camera.lookAt(G.camLook); npcs.play(n, 'Sprint', 0.1); held.visible = false; } },
    // to the gate at a run: a pack of skeletons in his way, and his spin through them
    { until: (t) => t > T_PACK + 1.3, tick: (dt, t) => {
        mix(dt); for (const d of dummies) d.g.mixer.update(dt);
        if (t < T_PACK) { const p = ROLLTO.clone().lerp(PACK, t / T_PACK); p.y = world.ground(p.x, p.z, p.y + 3); put(p, yawOf(flat(ROLLTO, PACK))); }
        else if (!held.spun) { held.spun = true; npcs.play(n, 'Whirlwind', 0.05); n.grip(); sfx('swing', { rate: 0.7, vol: 1.1 }); fx.ring(PACK.clone().add(V(0, 0.4, 0)), 0xffd060, 4, 0.4);
          setTimeout(() => { for (const d of dummies) { fx.shatter?.(d.e.pos.clone().add(V(0, 1, 0)), [0xe8e0c8, 0xc8c0a8], 14, 6); sfx('kill', { rate: 1.1 }); grunts.remove(d); } dummies = []; }, 380); }
        { const f = flat(ROLLTO, PACK), s = V(-f.z, 0, f.x), cam = (k) => n.pos.clone().addScaledVector(s, 5.0 * k).addScaledVector(f, -2.0).add(V(0, 2.2, 0)), a = cam(1), b = cam(-1);
          shot(a.distanceTo(POST2) > b.distanceTo(POST2) ? a : b, n.pos.clone().add(V(0, 1.1, 0)), dt, 5); }
      },
      enter: () => {
        npcs.play(n, 'Sprint', 0.1);
        for (let i = 0; i < 5; i++) { const a = i * 1.26, p = PACK.clone().add(V(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4)); p.y = world.ground(p.x, p.z, p.y + 3); const d = grunts.spawn('skeleton', p, { yaw: Math.atan2(PACK.x - p.x, PACK.z - p.z) }); if (d) { grunts.go(d, 'emote'); d.g.play('Taunt', 0.1); d.root.position.copy(p); dummies.push(d); } }
      } },
    // and away down the road for Hollowmere at a run, the army pouring out of the gate after him
    { say: 'PIP', text: 'He\'s dragging Gharn\'s whole army after him!', ...PIP, auto: 3.6, tick: (dt, t) => {
        mix(dt);
        const p = PACK.clone().addScaledVector(AWAY, RUN * t); p.y = world.ground(p.x, p.z, p.y + 4); put(p, yawOf(AWAY));
        if (Math.random() < dt * 30) fx.dust(n.pos.clone(), 2, 0xb8a888);
        for (const c of chasers) {   // (each off on its turn, its run timed to the ground it covers: no skating)
          if (t > c.d && !c.going) { c.going = true; c.g.play('Run', 0.12); if (c.g.acts.Run) c.g.acts.Run.timeScale = CHASE / (c.K.speed || 3); }
          c.g.mixer.update(dt); const q = c.from.clone().addScaledVector(AWAY, Math.max(0, t - c.d) * CHASE); q.y = world.ground(q.x, q.z, q.y + 4); c.root.position.copy(q); c.root.rotation.y = yawOf(AWAY); }
        { const back = fortress.d.clone(), side = fortress.t.clone(); shot(n.pos.clone().addScaledVector(back, 5.5).addScaledVector(side, 2.6).add(V(0, 2.6, 0)), n.pos.clone().addScaledVector(back, -5).add(V(0, 1.2, 0)), dt, 6); }
      },
      enter: () => {
        n.strap(); npcs.play(n, 'Sprint', 0.1); sfx('roar', { rate: 1.4, vol: 0.5 });
        fortress.setGate(true, true);
        for (let i = 0; i < 9; i++) { const from = L(424 + (i % 3), (i % 3 - 1) * 2.2); from.y = world.ground(from.x, from.z, B + 6); const c = grunts.spawn(i % 4 === 3 ? 'skeleton' : 'goblin', from, {}); if (c) { c.d = 0.4 + i * 0.22; c.from = from; grunts.go(c, 'emote'); chasers.push(c); } }
        setTimeout(() => sfx('gob_grunt', { rate: 1.3, vol: 0.9 }), 500);
      } },
    // back in the jail
    { say: 'PIP', text: 'He\'s gone... with our Chainshot! He ran for Hollowmere!', ...PIP, tick: (dt) => { shot(jail.at(0, 1.6, -JAIL.L + 10), jail.hatch.clone().add(V(0, -1.5, 0)), dt, 3); },
      enter: () => { for (const c of chasers) grunts.remove(c); chasers = []; for (const d of dummies) grunts.remove(d); dummies = []; outdoors(false); put(V(0, -200, 0)); n.root.visible = false; camera.position.copy(jail.at(0, 1.6, -JAIL.L + 10)); G.camLook = jail.hatch.clone().add(V(0, -1.5, 0)); } },
    { say: 'PIP', text: 'But the fortress gate\'s wide open now. That way leads to Gharn!', ...PIP, tick: (dt) => { shot(jail.at(0, 1.6, -JAIL.L + 10), jail.hatch.clone().add(V(0, -1.5, 0)), dt, 3); } },
  ];
  partyStory(beats, () => { ch?.done(); if (held) scene.remove(held); freePrisoner(); audio.music('jail', 1.5); });
}
// what changes once he's out: his army chasing him into the lands, the fortress empty and its gate open
function freePrisoner() {
  G.prisonerFree = true; G.chainAt = 'ollo';
  G.heard.prisoner = '';
  fortress.free();
  for (const c of jail.guards()) grunts.remove(c);
  gangsOut?.();
  hud.banner('THE GATE IS OPEN', ''); pipSay('Gharn\'s hall lies through it!', 'gkgate');
}

// ---------------------------------------------------------------- Gharn's true hall (gharnkeep.js)
// in through the roof door: the hallway, his room full of his horde, and no Gharn
function enterGharn(inside = false) {
  if (led()) return;
  if (G.gharnDone) return;
  if (G.gkHordeDone) { enterGharnFight(); return; }
  const on = riding(); if (on) on.dismount(player);
  gk.enter();
  G.inGharn = true; G.gkStage = 'horde';
  showOutdoors(false);
  if (race.ship) race.ship.visible = false;
  hud.compass([{ on: false }, { on: false }, { on: false }, { on: false }]);
  hud.flash('flash', 0.8);
  player.toFree(0.1);
  player.spawn(gk.entry.clone(), Math.PI);
  rig.yaw = 0; rig.snap = true;
  G.checkpoint = gk.entry.clone();
  sfx('door');
  audio.music('keep', 2);
  gharnHorde();
  G.gkStage = 'hall';   // (down the hallway on foot: the room's mouth shuts behind you)
  pipSay('Gharn\'s hall... Stay sharp, hero.', 'gkhall');
  hud.banner("GHARN'S HALL", '');
  if (inside) { player.spawn(gk.at(0, 0, 14), Math.PI); rig.yaw = 0; rig.snap = true; }
}
// his horde, waiting in the room: goblins in front, skeletons and archers behind (the same again if it ever went missing)
function gharnHorde() {
  for (const c of G.gkFoes || []) if (grunts.list.includes(c)) { scene.remove(c.root); grunts.list = grunts.list.filter((x) => x !== c); enemies.list = enemies.list.filter((e) => e !== c.e); }
  G.gkFoes = []; G.gkHordeN = 0;
  const spots = [[-3, 6, 'goblin'], [3, 6.5, 'goblin'], [0, 4, 'goblin'], [-6, 2, 'goblin'], [6, 1.5, 'goblin'], [-4, -3, 'skeleton'], [4, -3.5, 'skeleton'], [0, -6, 'skeleton'], [-9, -8, 'archer'], [9, -8, 'archer']];
  for (const [x, z, kind] of spots) {
    const p = gk.at(x, 0, z), c = grunts.spawn(kind, p, { yaw: 0 });
    if (c) { c.gk = true; G.gkFoes.push(c); }
  }
  G.gkHordeN = G.gkFoes.length;
}
// in through his gate: it slams down behind you; his army fills the room, and Gharn's nowhere to be seen
function gharnShut() {
  G.gkStage = 'horde';
  const look = gk.at(0, 1.6, -4), gateCam = gk.at(4.5, 3.2, 4.5);
  startStory([
    { enter: () => { gk.shut(true); fx.shake = 0.6; }, until: (t) => t > 1.6, tick: (dt) => { shot(gateCam, gk.at(0, 2.5, GK.R + 1.2), dt, 4); gk.update(dt, G.time, player); grunts.update(dt, player, G.time, () => false); } },
    { say: 'PIP', text: 'The gate! It slammed shut behind us!', ...PIP, tick: (dt) => { shot(gateCam, gk.at(0, 2.5, GK.R + 1.2), dt, 4); gk.update(dt, G.time, player); grunts.update(dt, player, G.time, () => false); } },
    { say: 'PIP', text: 'His whole army... waiting for us.', ...PIP, tick: (dt) => { shot(gk.at(0, 3.4, 15), look, dt, 2.5); gk.update(dt, G.time, player); grunts.update(dt, player, G.time, () => false); } },
    { say: 'PIP', text: 'But where is Gharn? He\'s hiding in here somewhere. I can feel it.', ...PIP, tick: (dt) => { shot(gk.at(0, 3.4, 15), look, dt, 2.5); gk.update(dt, G.time, player); grunts.update(dt, player, G.time, () => false); } },
  ], () => { rig.yaw = Math.atan2(player.pos.x - look.x, player.pos.z - look.z); rig.snap = true; hud.banner("GHARN'S HALL", ''); });
}

function leaveGharn() {
  gk.leave();
  for (const c of G.gkFoes || []) if (grunts.list.includes(c)) { scene.remove(c.root); grunts.list = grunts.list.filter((x) => x !== c); enemies.list = enemies.list.filter((e) => e !== c.e); }
  G.gkFoes = [];
  G.inGharn = false;
  showOutdoors(true);
  hud.bossBar(false);
}

// each frame in the hall
function gharnTick(dt, gdt, inp) {
  gk.update(gdt, G.time, player, { light: !!G.nightLight });
  grunts.update(gdt, player, G.time, gruntSees);
  if (G.debugClearHorde && G.gkStage === 'horde' && G.state === 'play') { G.debugClearHorde = false; for (const c of G.gkFoes || []) { c.e.dead = true; c.state = 'gone'; c.root.visible = false; } }
  if (G.gkStage === 'hall' && G.state === 'play' && Math.hypot(player.pos.x - gk.at(0, 0, 0).x, player.pos.z - gk.at(0, 0, 0).z) < GK.R - 0.5) { gharnShut(); return; }
  // (his horde not there, or not in the fight any more, when it should be: it's put back. He comes down only for a
  // horde that stood here and fell, every one of them)
  if (['hall', 'horde'].includes(G.gkStage) && (!G.gkFoes?.length || G.gkFoes.some((c) => !grunts.list.includes(c) && c.state !== 'gone' && !c.e.dead))) gharnHorde();
  const alive = (G.gkFoes || []).filter((c) => !c.e.dead && c.state !== 'gone');
  if (G.gkStage === 'horde' && G.state === 'play' && G.gkHordeN > 0 && G.gkFoes.length === G.gkHordeN && !alive.length) { G.gkStage = 'doom'; gharnDoom(); return; }
  if (G.gkStage === 'fight' || G.gkStage === 'bones') hud.bossBar(true, null, Math.max(0, gk.e.hp) / (gk.bones ? GK.bones : GK.hp));
  // he fell off? (never down out of the hall for good)
  if (player.pos.y < GK.y - 8) { player.spawn(gk.entry.clone(), Math.PI); rig.snap = true; }
  // up on his chandelier with no Chainshot to bring him down (the prisoner has it): Pip calls it, and out you go
  if (gk.st === 'hang' && !G.hasChain && G.state === 'play') {
    G.hangNoChain = (G.hangNoChain || 0) + dt;
    if (G.hangNoChain > 5) {
      G.hangNoChain = 0;
      const pip = (text) => ({ say: 'PIP', text, ...PIP, tick: (d) => shot(gk.at(0, 3, 12), gk.at(0, 8, 0), d, 3) });
      startStory([pip('He\'s up on the chandelier for good... only the Chainshot could pull him down!'), pip('And that prisoner has it! He ran for Hollowmere. Let\'s go get it back.')], leaveGharnToGate);
      return;
    }
  } else G.hangNoChain = 0;
}

// the room cleared: the dark gathers over the dais and Gharn comes down out of it
function gharnDoom() {
  G.gkHordeDone = true;
  const low = gk.at(5.5, 0.9, -1), up = gk.at(0, 3.2, -9);
  const doom = (dt, t) => { camera.position.copy(low); G.camLook = up.clone(); camera.lookAt(up); };
  startStory([
    { say: 'PIP', text: 'The torches are going out... Something\'s coming! From above!', ...PIP, auto: 3, tick: (dt, t) => { shot(gk.at(0, 4, 8), gk.at(0, 6, -9), dt, 2); fx.shake = Math.max(fx.shake, 0.15); },
      enter: () => { sfx('roar', { rate: 0.45, vol: 0.9 }); audio.music(null, 1.5); } },
    { until: (t) => t > 2.6, tick: (dt, t) => { gk.descend(Math.min(1, t / 2.2)); gk.gh.mixer.update(dt); doom(dt, t); if (t > 2.2 && !G.gkLand) { G.gkLand = true; fx.shake = 1.2; fx.dust(gk.at(0, 0, -9), 30, 0x5a4a6a); sfx('slam', { rate: 0.55 }); gk.gh.play('Land', 0.05); } },
      enter: () => { G.gkLand = false; gk.gh.play('Fall', 0.1); } },
    { say: 'LORD GHARN', text: 'So. The village brat, in MY hall.', ...GHARN, tick: (dt, t) => { gk.gh.mixer.update(dt); doom(dt, t); }, enter: () => { gk.gh.play('Taunt', 0.15); sfx('gob_grunt', { rate: 0.7, vol: 1 }); } },
    { say: 'LORD GHARN', text: 'You took my keep. My sky. My sword. Tonight, you give it ALL back!', ...GHARN, tick: (dt, t) => { gk.gh.mixer.update(dt); shot(gk.at(2.5, 1.4, -4.5), gk.at(0, 2.8, -9), dt, 3); }, enter: () => { gk.gh.play('Point', 0.15); sfx('ghost_laugh', { rate: 0.7, vol: 0.7 }); } },
    { say: 'PIP', text: 'He guards everything! Watch what he does: every trick of his has an answer in your bag.', ...PIP, tick: (dt) => { gk.gh.mixer.update(dt); shot(gk.at(0, 3, 10), gk.at(0, 2, -6), dt, 3); } },
  ], () => {
    gk.fight(); G.gkStage = 'fight';
    hud.bossBar(true, 'LORD GHARN', 1);
    audio.music('boss', 1);
    player.spawn(gk.at(0, 0, 9), Math.PI); rig.yaw = 0; rig.snap = true;
  });
}

// the fight's turns: his guard rushing in, his fall into bones, the end
function gkEvent(kind, n) {
  if (kind === 'wave') {
    const list = n === 1 ? ['goblin', 'goblin', 'goblin', 'skeleton'] : ['goblin', 'goblin', 'skeleton', 'skeleton', 'archer'];
    list.forEach((k, i) => setTimeout(() => { const c = grunts.spawn(k, gk.at((i - 2) * 1.6, 0, 19 - (i % 2)), { yaw: Math.PI }); if (c) { c.gk = true; G.gkFoes.push(c); c.state = 'chase'; c.g.play('Run', 0.2); } }, i * 450));
    pipSay('His guard\'s rushing in!', 'gkguard', 60); sfx('gob_grunt', { rate: 1.1, vol: 1 });
    return;
  }
  if (kind === 'fell') {
    const close = (dt) => shot(gk.e.pos.clone().add(V(3.2, 2.2, 3.2)), gk.e.center, dt, 3);
    startStory([
      { say: 'LORD GHARN', text: 'No... NO! The curse... it won\'t let me die!', ...GHARN, auto: 3.2, tick: (dt) => { gk.gh.mixer.update(dt); close(dt); fx.sprite(gk.e.center.clone().add(V((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2)), 0x3a1858, { v: V(0, 1.2, 0), life: 1, size: 0.6, add: false }); },
        enter: () => { hud.bossBar(false); fx.shake = 0.6; sfx('gob_hurt', { rate: 0.6, vol: 1 }); } },
      { say: 'PIP', text: 'His bones are getting up on their own! The curse is holding them together!', ...PIP, tick: (dt) => { gk.gh.mixer.update(dt); close(dt); },
        enter: () => { hud.flash('flash', 0.6); gk.skeleton(); sfx('ghost_laugh', { rate: 0.5, vol: 1 }); sfx('crumble', { rate: 0.8 }); } },
      { say: 'PIP', text: 'The roof\'s gone dark! But the chandelier\'s lanterns are still burning down here. They\'ll light the room.', ...PIP, tick: (dt) => { gk.gh.mixer.update(dt); shot(gk.chand.position.clone().add(V(4, 3, 4)), gk.chand.position.clone(), dt, 3); } },
      { say: 'PIP', text: 'Blades won\'t bite that bone. Block his charge with your shield to stun him, then the hammer!', ...PIP, tick: (dt) => { gk.gh.mixer.update(dt); close(dt); } },
    ], () => {
      G.gkStage = 'bones';
      hud.bossBar(true, "GHARN'S BONES", 1);
      if (G.hasHammer) { player.setItem('hammer'); hud.item('hammer'); }
    });
    return;
  }
  if (kind === 'dead') gharnEnd();
}

// the end of him: his bones flat on the floor in agony, going to the dust he meant the bugs to make of Mossgrove; the
// sword on his skull ends the curse; then the world without him, and the ride home
function gharnEnd() {
  G.gkStage = 'end';
  hud.bossBar(false);
  for (const c of G.gkFoes || []) if (!c.e.dead) { c.e.hp = 0; c.g.play('Faint', 0.1); c.state = 'gone'; c.root.visible = false; }
  const e = gk.e;
  const bHead = () => gk.gh.bones.head.getWorldPosition(V(0, 0, 0)), bHand = () => (gk.gh.bones.handR || gk.gh.bones['hand.R'] || gk.gh.bones.head).getWorldPosition(V(0, 0, 0));
  const bFwd = () => V(Math.sin(e.yaw), 0, Math.cos(e.yaw)), bSide = () => V(Math.cos(e.yaw), 0, -Math.sin(e.yaw));
  const camAt = (p, l) => { camera.position.copy(p); G.camLook = l.clone(); camera.lookAt(l); };
  const skullAt = () => gk.skull.position.clone();
  const stand = () => { const s = skullAt(), d = player.pos.clone().sub(s).setY(0); if (d.lengthSq() < 0.01) d.set(0, 0, 1); return s.clone().addScaledVector(d.normalize(), 1.25).setY(GK.y); };
  const heroAngle = (dt) => { const s = skullAt(), h = player.pos, d = h.clone().sub(s).setY(0).normalize(); camera.position.copy(h.clone().addScaledVector(d, 1.9).add(V(d.z * 1.4, 0.35, -d.x * 1.4))); G.camLook = h.clone().add(V(0, 2.2, 0)).lerp(s, 0.25); camera.lookAt(G.camLook); };
  startStory([
    // 1. low on the floor, pushing in on his face: on his knees, the heart guttering
    { say: 'LORD GHARN', text: 'The grove... was to be... dust...', ...GHARN, auto: 4.4,
      enter: () => { gk.gh.play('Kneel', 0.25); sfx('crumble', { rate: 0.7, vol: 0.9 }); const h = bHead(), f = bFwd(); camAt(V(h.x + f.x * 3.4, GK.y + 0.35, h.z + f.z * 3.4), h); },
      tick: (dt, t) => { gk.cine(dt, G.time + t); const h = bHead(), f = bFwd(), u = Math.min(1, t / 4.4), k = u * u * (3 - 2 * u), dd = 3.4 - 1.7 * k; camAt(V(h.x + f.x * dd, GK.y + 0.35 + k * 0.45, h.z + f.z * dd), h); } },
    // 2. the hand goes first: close on it as the burning edge starts at the fingers
    { until: (t) => t > 2.8, enter: () => { gk.dissolveBegin(); sfx('magic', { rate: 0.4, vol: 1 }); sfx('firehum', { rate: 0.7, vol: 0.8 }); },
      tick: (dt, t) => { gk.cine(dt, G.time + t); gk.dissolve(Math.min(1, t / 2.8) * 0.22 * gk.headFrac(), dt); const hd = bHand(); camAt(hd.clone().addScaledVector(bSide(), 0.95).addScaledVector(bFwd(), 0.55).add(V(0, 0.3, 0)), hd); } },
    // 3. wide, circling: the sweep runs across him and the flakes swirl up into the dark
    { say: 'PIP', text: 'He\'s turning to dust... the dust he wanted his bugs to make of Mossgrove.', ...PIP, auto: 5.4,
      tick: (dt, t) => { gk.cine(dt, G.time + t); const hf = gk.headFrac(); gk.dissolve(hf * (0.22 + Math.min(1, t / 5.4) * 0.66), dt); const a = e.yaw + 0.9 + t * 0.3, c = e.pos.clone(); camAt(V(c.x + Math.sin(a) * 7.5, GK.y + 3.2, c.z + Math.cos(a) * 7.5), c.clone().add(V(0, 1.2, 0))); } },
    // 4. the skull, close: the last of him burning away round it
    { until: (t) => t > 2.1, enter: () => sfx('ghost_laugh', { rate: 0.45, vol: 0.7 }),
      tick: (dt, t) => { gk.cine(dt, G.time + t); const hf = gk.headFrac(); gk.dissolve(hf * 0.88 + Math.min(1, t / 2.1) * (1 - hf * 0.88) * 0.55, dt); const h = bHead(); camAt(h.clone().addScaledVector(bFwd(), 0.9).add(V(0, 0.06, 0)), h); } },
    // 5. down at the floor: the skull drops and rolls to a stop
    { until: (t) => t > 2.8, enter: () => { gk.dissolve(1, 0); const d = V(GK.x - e.pos.x, 0, GK.z - e.pos.z); if (d.lengthSq() < 1) d.copy(player.pos).sub(e.pos).setY(0); d.normalize(); gk.skullDrop(d); gk.rig.visible = false; sfx('crumble', { rate: 1.1, vol: 0.8 }); const sd = V(-d.z, 0, d.x), p = gk.skull.position.clone().addScaledVector(d, 1.7); camAt(V(p.x + sd.x * 2.2 + d.x * 0.9, GK.y + 0.28, p.z + sd.z * 2.2 + d.z * 0.9), p.clone().setY(GK.y + 0.3)); },
      tick: (dt, t) => { gk.cine(dt, G.time + t); const p = gk.skull.position; G.camLook = p.clone(); camera.lookAt(p); } },
    { say: 'PIP', text: 'The curse is still in that skull. End it, hero!', ...PIP, auto: 3.4, tick: (dt, t) => {
      gk.stepFlakes(dt, G.time + t); gk.stepSkull(dt);
      const to = stand(), d = to.clone().sub(player.pos).setY(0), L = d.length(); if (L > 0.05) player.pos.addScaledVector(d.normalize(), Math.min(L, Math.min(4.2, 0.8 + t * 5) * dt)); player.pos.y += (to.y - player.pos.y) * Math.min(1, dt * 8); const s = skullAt();   // (up to the skull at a jog, his legs keeping the pace) player.facing = Math.atan2(s.x - player.pos.x, s.z - player.pos.z);
      heroAngle(dt);
      if (Math.random() < dt * 20) fx.sprite(s.clone().add(V((Math.random() - 0.5) * 0.8, Math.random() * 0.8, (Math.random() - 0.5) * 0.8)), 0x7030b0, { v: V(0, 0.6, 0), life: 0.8, size: 0.35 });
    }, enter: () => { gk.root.visible = false; if (player.item !== 'sword') { player.setItem('sword'); hud.item('sword'); } if (!player.armed) player.setArmed(true); player.clearLayers(0.1); player.layer('Raise', { ts: 0.8, fadeIn: 0.2, keep: true }); sfx('lting', { vol: 0.8 }); } },
    { until: (t) => t > 2.6, tick: (dt, t) => { heroAngle(dt); if (t > 0.45 && !G.gkSmote) { G.gkSmote = true; gk.smite(); hud.flash('flash', 1.2); sfx('slam', { rate: 0.8, vol: 1.2 }); sfx('magic', { rate: 0.6, vol: 1 }); sfx('lting', { vol: 1 }); G.hitstop = 0.25; } },
      enter: () => { G.gkSmote = false; player.clearLayers(0.05); player.layer('Overhead', { ts: 1.1, fadeIn: 0.05, keep: true }); } },
    { say: 'PIP', text: 'It\'s over. It\'s really, truly over!', ...PIP, tick: (dt) => shot(player.pos.clone().add(V(3, 2, 3)), player.pos.clone().add(V(0, 1.3, 0)), dt, 3), enter: () => { player.clearLayers(0.3); audio.music(null, 2); gk.shut(false); } },
    // outside: his skeletons fall, his goblins turn on each other
    { say: 'PIP', text: 'Look! His skeletons are falling to pieces... and his goblins are fighting each other!', ...PIP, auto: 6, tick: (dt) => { fortress.update(dt, G.time, player); const [p, l] = brawlShot(); shot(p, l, dt, 2.5); },
      enter: () => {
        leaveGharn(); G.fortSee = 240;
        player.spawn(fortress.door.clone().addScaledVector(fortress.d, -3), Math.atan2(-fortress.d.x, -fortress.d.z));
        fortress.ending(); audio.music('overworld', 2);
        const [p, l] = brawlShot(); camera.position.copy(p); G.camLook = l.clone(); camera.lookAt(l);
      } },
    // the three lands at peace: each shrine, where its sigil slept, and what it's like there now
    ...[0, 1, 2].map((k) => {
      const s = world.shrines[k], lines = [
        'The Leaf Sigil\'s shrine. Gharn wanted Mossgrove turned to dust. Now it\'s green to the treetops.',
        'The Sun Shrine. No more bones walking the dunes at night. Sunscar can sleep again.',
        'Frostreach kept its sigil through the longest winters. Now every chimney\'s lit.'];
      const at = shrineView(s);
      return { say: 'PIP', text: lines[k], ...PIP, auto: 5.5, tick: (dt, t) => shot(at(t), V(s.x, s.y + 2, s.z), dt, 3),
        enter: () => { if (k === 0) { populateTowns(); hud.flash('flash', 0.4); } camera.position.copy(at(0)); G.camLook = V(s.x, s.y + 2, s.z); camera.lookAt(G.camLook); } };
    }),
    // home on the winged horse, and the fairies come out to meet us
    { say: 'PIP', text: 'The fairies! The whole village sent them out to meet us!', ...PIP, auto: 11, tick: (dt, t) => flyHome(dt, t),
      enter: () => flyHome(0, 0, true) },
  ], () => {
    for (const f of G.homeFairies || []) scene.remove(f.s);
    G.homeFairies = [];
    G.gharnDone = true; G.farSee = 0; gangs.clear();
    const m = G.hasPegasus ? pegasus : steed;
    m.riding = false; m.place(V(5, 0, 21), Math.PI);
    showEnd();   // THE END: the square in sepia, everyone's toast, save & continue
  });
}

// the gate's brawl, from down the road (low, over the ground there: the neck outside his gate climbs into hills)
function brawlShot() {
  const p = fortress.L(373, 1.5, 0), l = fortress.L(398, 3, 0);
  p.y = world.ground(p.x, p.z, 80) + 3.4; l.y = world.ground(l.x, l.z, 80) + 1.1;
  return [p, l];
}
// a shrine from between two of its four corner pillars, drifting a little: the gap with the most room round the
// camera (trees and rocks furthest off; the village's side wins a tie). Returns where the camera is at time t
function shrineView(s) {
  const room = (a) => { const x = s.x + Math.cos(a) * 14, z = s.z + Math.sin(a) * 14; let m = 9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of world.grid.get(world.cellKey(x + i * 8, z + j * 8)) || []) if (!q.off && q.r && q.y1 - q.y0 > 1.5) m = Math.min(m, Math.hypot(q.x - x, q.z - z) - q.r); return m; };
  const aHub = Math.round(Math.atan2(-s.z, -s.x) / (Math.PI / 2)) * (Math.PI / 2);
  const a0 = [0, 1, 2, 3].map((i) => aHub + i * Math.PI / 2).reduce((b, a) => (room(a) > room(b) + 1.5 ? a : b), aHub);
  return (t) => { const a = a0 - 0.22 + Math.min(1, t / 4.5) * 0.44, p = V(s.x + Math.cos(a) * 14, 0, s.z + Math.sin(a) * 14); p.y = Math.max(s.y + 4.5, world.ground(p.x, p.z, s.y + 30) + 3); return p; };
}
window.__game.shrineView = (k, t) => shrineView(world.shrines[k])(t);   // (debug)
// the flight home: up off his roof, over Mossgrove to Hollowmere; the village's fairies streaming out to us
function flyHome(dt, t, init = false) {
  const m = G.hasPegasus ? pegasus : steed;
  const from = fortress.door.clone().addScaledVector(fortress.d, -4), to = V(4, HUB_H + 1, 18), mid = from.clone().lerp(to, 0.5).add(V(0, 60, 0));
  if (init) {
    m.owned = true; m.root.visible = true; m.riding = false; player.toFree(0.05); m.mount(player); m.mountT = 1;
    G.farSee = 300;
    G.homeFairies = [];
    for (let k = 0; k < 26; k++) { const s = glowSprite([0x9fd8ff, 0xffd0f0, 0xc8ffb0][k % 3], 0.6); scene.add(s); G.homeFairies.push({ s, ph: Math.random() * 6, from: V((Math.random() - 0.5) * 30, HUB_H + 2 + Math.random() * 6, (Math.random() - 0.5) * 30) }); }
    return;
  }
  const u = Math.min(1, t / 11), k = u * u * (3 - 2 * u);
  const a = from.clone().lerp(mid, k), b = mid.clone().lerp(to, k), p = a.lerp(b, k);
  const ahead = (() => { const u2 = Math.min(1, u + 0.02), k2 = u2 * u2 * (3 - 2 * u2); return from.clone().lerp(mid, k2).lerp(mid.clone().lerp(to, k2), k2); })();
  const yaw = Math.atan2(ahead.x - p.x, ahead.z - p.z);
  m.pos.copy(p); m.yaw = yaw; m.sync();
  m.m.animate(dt, 0, G.time + t, { fly: u < 0.97 ? 1 : 0, flap: 1.2, air: 14 });
  seatHero(m);
  const F = V(Math.sin(yaw), 0, Math.cos(yaw));
  shot(p.clone().addScaledVector(F, -9).add(V(F.z * 4, 4, -F.x * 4)), p.clone().add(V(0, 1.5, 0)), dt, 3);
  // the fairies: out from the village in the last stretch, swirling round the hero and Pip
  const f = Math.max(0, (u - 0.45) / 0.55);
  for (const q of G.homeFairies || []) {
    const ring = p.clone().add(V(Math.sin(G.time * 2 + q.ph) * 2.2, 1.6 + Math.sin(G.time * 3 + q.ph) * 0.8, Math.cos(G.time * 2 + q.ph) * 2.2));
    q.s.position.copy(q.from).lerp(ring, f * f * (3 - 2 * f));
  }
}

// at the very end: two more folk in every hamlet, and a horse at every shrine for its newest people
const EXTRA_FOLK = [
  [{ key: 'alder', name: 'ALDER', body: 'tilda', voice: 1.15, color: '#b8f0a0', lines: ['We came home the day the goblins started brawling!', 'Mossgrove smells of bread again.'] },
    { key: 'briar', name: 'BRIAR', body: 'kip', voice: 1.45, kid: true, color: '#d8ffb0', lines: ['I\'m going to ride the shrine horse when I\'m bigger!'] }],
  [{ key: 'sahel', name: 'SAHEL', body: 'ollo', voice: 0.9, color: '#ffd890', lines: ['No more bones walking the dunes at night. I can sleep!'] },
    { key: 'tamsin', name: 'TAMSIN', body: 'wren', voice: 1.1, color: '#ffe8b0', lines: ['Saffron says you can hit a target from the next mesa.'] }],
  [{ key: 'birk', name: 'BIRK', body: 'ollo', voice: 0.82, color: '#bfe0ff', lines: ['A horse at the shrine! The children named it Snowcap.'] },
    { key: 'nell', name: 'NELL', body: 'tilda', voice: 1.2, color: '#d8f0ff', lines: ['Our chimneys burn all night now. Come in from the cold any time.'] }],
];
const decorHorses = [];
function populateTowns() {
  if (G.townsGrown) return;
  G.townsGrown = true;
  EXTRA_FOLK.forEach((list, k) => {
    const s = world.shrines[k];
    list.forEach((d, i) => {
      const a = Math.atan2(-s.z, -s.x) + (i ? 1.6 : -1.6), p = V(s.x + Math.cos(a) * 10, 0, s.z + Math.sin(a) * 10);
      p.y = world.ground(p.x, p.z, s.y + 4);
      const n = npcs.build({ h: d.kid ? 1.02 : 1.45, idle: 'IdleRelaxed', ...d }, p, SkeletonUtils.clone(npcs.pristine[d.body]));
      if (!n) return;
      n.yaw = n.homeYaw = Math.atan2(s.x - p.x, s.z - p.z); n.hailed = true;
      world.addCyl(p.x, p.z, 0.34, p.y - 1, p.y + 1.5, { noCam: true });
      npcs.list.push(n);
    });
    // the shrine's horse, grazing beside it
    const h = new Steed(scene, world, fx, sfx, gharnSrcDecor[k]);
    recolor(h.root, [(r, g, b) => [r * 0.95, g * 0.8, b * 0.6], (r, g, b) => { const l = (r + g + b) / 3; return [l * 0.9 + 40, l * 0.8 + 30, l * 0.6 + 20]; }, (r, g, b) => { const l = (r + g + b) / 3; return [l * 1.2 + 30, l * 1.2 + 32, l * 1.25 + 36]; }][k]);
    const a = Math.atan2(-s.z, -s.x) + 0.6, hp = V(s.x + Math.cos(a) * 7, 0, s.z + Math.sin(a) * 7);
    h.place(hp, a + Math.PI / 2);
    h.hooks.hoof = (kind, sp) => { const k = Math.max(0, 1 - h.pos.distanceTo(player.pos) / 32); if (h.root.visible && k > 0.03) sfx('hoof_' + kind, { at: h.pos, ref: 5, vol: Math.min(1, 0.3 + sp / 14) * k }); };
    decorHorses.push(h);
  });
}
function decorTick(dt) {
  for (const [k, h] of decorHorses.entries()) {
    if (Math.hypot(h.pos.x - player.pos.x, h.pos.z - player.pos.z) > 90 || !h.root.visible) continue;
    h.m.animate(dt, 0, G.time, { low: 0.85 + 0.15 * Math.sin(G.time * 2.6 + k), chew: 1 });
  }
}

function sigilSpellBeats(bram, held) {
  const at = (k) => world.braziers[k].flame.getWorldPosition(V(0, 0, 0));
  const stone = at(0).setX(0).setZ(0).add(V(0, -1.2, 0));
  const toStone = () => stone.clone().sub(player.pos).setY(0).normalize();
  const fairyAt = () => player.pos.clone().add(V(Math.sin(player.facing + 0.7) * 0.7, 1.6, Math.cos(player.facing + 0.7) * 0.7));
  const watch = (dt) => {   // over the hero's shoulder, Pip beside him, Bram and the stone ahead
    const d = toStone(), sd = V(-d.z, 0, d.x);
    player.faceTo(stone.x, stone.z, 6, dt);
    G.fairy = fairyAt();
    shot(player.pos.clone().addScaledVector(d, -3.6).addScaledVector(sd, 1.5).add(V(0, 2.3, 0)), stone.clone().add(V(0, 1.6, 0)), dt, 4);
  };
  const bolts = [], all = G.got.every(Boolean), left = 3 - G.got.filter(Boolean).length;
  return [
    { until: (t) => t > 0.9 + held.length * 0.9 + 0.8,
      enter: () => { G.talking = null; bram.faceTo = stone.clone(); npcs.once(bram, 'Raise'); sfx('fairy', { rate: 0.7, vol: 0.8 }); },
      tick: (dt, t) => {
        watch(dt);
        const hand = bram.pos.clone().add(V(0, 2.0, 0));
        if (Math.random() < dt * 30) fx.sprite(hand.clone().add(V((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4)), 0xc9a8ff, { v: V(0, 1.2, 0), life: 0.4, size: 0.14 });
        held.forEach((k, i) => {   // each bolt: off his staff, an arc over the square, into its brazier
          const t0 = 0.6 + i * 0.9;
          if (t < t0) return;
          if (!bolts[i]) { bolts[i] = true; sfx('whoosh', { rate: 1.3, vol: 0.6 }); }
          const u = Math.min(1, (t - t0) / 0.7), to = at(k);
          const p = hand.clone().lerp(to, u).add(V(0, Math.sin(u * Math.PI) * 2.2, 0));
          if (u < 1) { fx.sprite(p, BIOMES[k].color, { v: V(0, 0.3, 0), life: 0.35, size: 0.22 }); fx.sprite(p, 0xffffff, { v: V(0, 0, 0), life: 0.15, size: 0.12 }); }
          else placeSigil(k);
        });
      } },
    { say: 'PIP', text: all ? 'All three burning! Look at the seal!' : held.length > 1 ? 'Whoa! They\'re burning!' : 'Whoa! It\'s burning!', ...PIP,
      enter: () => { bram.faceTo = null; }, tick: (dt) => watch(dt) },
    ...(all ? [
      { until: (t) => t > 1.8, enter: () => { fx.shake = Math.max(fx.shake, 0.4); sfx('gate', { vol: 0.8 }); hud.banner('THE SEAL IS BROKEN', ''); pipSay('The seal\'s broken! Draw the sword!', 'drawit'); },
        tick: (dt) => { G.fairy = fairyAt(); shot(stone.clone().add(V(9, 4.5, 9)), stone.clone().add(V(0, 1.5, 0)), dt, 3); } },
      ...talkBeats(ctx, bram, ['The seal is broken. The Sword of the Three Lands waits for you, child.', 'Go. Draw it.']),
    ] : talkBeats(ctx, bram, [`${left === 1 ? 'One more' : 'Two more'} to find. Bring me the last one.`])),
  ];
}
// all three sigils in hand, and Elder Bram never spoken to: Pip, at the hero's shoulder
// Pip on each sigil found: how many, and that they go to Elder Bram (a few lines, close on the hero)
function pipSigil(n) {
  if (G.state !== 'play' || player.state !== 'free') { setTimeout(() => pipSigil(n), 800); return; }
  const near = (dt) => {
    G.fairy = player.pos.clone().add(V(Math.sin(player.facing + 0.6) * 0.7, 1.55, Math.cos(player.facing + 0.6) * 0.7));
    const a = player.facing + 0.9;
    shot(player.pos.clone().add(V(Math.sin(a) * 2.4, 1.4, Math.cos(a) * 2.4)), player.pos.clone().add(V(0, 1.2, 0)), dt, 4);
  };
  const held = heldSigils().length;
  const lines = !G.metBram
    ? ['A sigil! Ooh, it\'s warm.', `That's ${n} of 3. Elder Bram in the village knows about these. Let's show him!`]
    : n === 3
      ? ['That\'s all three sigils!', 'Back to Elder Bram! He sets them at the stone, and the seal on the sword comes down.']
      : [`That's ${n} of 3!`, held > 1 ? `We're carrying ${held} now. Only Elder Bram can set them, so take them home.` : 'Hold on to it. Only Elder Bram can set it, at the stone.', n === 1 ? 'Two lands to go!' : 'One land left!'];
  startStory(lines.map((text, i) => ({ say: 'PIP', text, ...PIP, tick: near, enter: i ? undefined : () => sfx('fairy', { vol: 0.6, rate: 1.2 }) })));
  G.cine.freeze = true;
}
function pipThreeSigils() {
  if (G.state !== 'play' || player.state !== 'free') { setTimeout(pipThreeSigils, 800); return; }
  const near = (dt) => {
    G.fairy = player.pos.clone().add(V(Math.sin(player.facing + 0.6) * 0.7, 1.55, Math.cos(player.facing + 0.6) * 0.7));
    const a = player.facing + 0.9;
    shot(player.pos.clone().add(V(Math.sin(a) * 2.4, 1.4, Math.cos(a) * 2.4)), player.pos.clone().add(V(0, 1.2, 0)), dt, 4);
  };
  startStory([
    { say: 'PIP', text: 'Hang on. That glow... that\'s every sigil there is. One from each land!', ...PIP, tick: near, enter: () => sfx('fairy', { vol: 0.6, rate: 1.2 }) },
    { say: 'PIP', text: 'Elder Bram keeps the old sword locked up with those. He\'ll want them back, and fast.', ...PIP, tick: near },
    { say: 'PIP', text: 'Come on, to the village! I\'m not getting blamed for this.', ...PIP, tick: near },
  ]);
  G.cine.freeze = true;
}
// a sigil set in its brazier by Elder Bram's magic: a flare at the stone
function placeSigil(k, quiet) {
  if (world.shrines[k].placed) return;
  world.place(k);
  syncHeld();
  const b = world.braziers[k], p = (b.flame || b.glow).getWorldPosition(V(0, 0, 0));
  fx.ring(p.clone(), 0xc9a8ff, 1.8, 0.4);
  fx.sparks(p, 0xe0c8ff, 18, 5);
  if (!quiet) sfx('sigil', { vol: 0.7, rate: 1.2 });
}

// ---------------------------------------------------------------- cutscenes
function startCine(kind) {
  G.state = 'cine';
  G.cine = { kind, t: 0, f: {}, party: PARTY.next };   // (party: HERO 1's story scene, played for every hero in the lobby)
  PARTY.next = false;
  G.camLook = null;
  hud.letterbox(true);
  hud.prompt('');
  player.target = null;
  player.state = 'cine';
  player.hv.set(0, 0, 0);
  player.blocking = false;
  player.clearLayers(0.15);
}

function endCine() {
  const tm = G.talkMount; G.talkMount = null;
  G.state = 'play';
  const keepArmed = !!G.cine?.keepArmed;
  G.cine = null; G.eyeAt = null;
  hud.letterbox(false);
  player.state = 'attack';   // so toFree doesn't think a combo is pending
  player.toFree(0.25);
  player.afterScene(!!G.keepArmed || keepArmed); G.keepArmed = false;   // (unarmed after, the shield on his back: unless the scene handed him the sword)
  player.combo.t = 0;
  rig.yaw = Math.atan2(camera.position.x - player.pos.x, camera.position.z - player.pos.z);
  rig.snap = true;
  if (tm && tm.root.visible && tm.pos.distanceTo(player.pos) < 6) remount(tm);   // (a talk from the saddle: still in it)
  if (document.pointerLockElement !== canvas) lockPointer();
}

function shot(pos, look, dt, k = 6) {
  // (a hillside or a wall between the subject and where the camera wants to be: it comes in to the clear side)
  const clear = world.rayBlock(look, pos, 14);
  if (clear < 1) pos = look.clone().lerp(pos, Math.max(0.18, clear - 0.08));
  camera.position.lerp(pos, 1 - Math.exp(-dt * k));
  G.camLook = (G.camLook || look.clone()).lerp(look, 1 - Math.exp(-dt * k));
  camera.lookAt(G.camLook);
}

function updateCine(dt, gdt, adv, fast, held) {
  const c = G.cine, f = c.f, P = player.pos, B = boss.e.pos;
  c.t += dt;
  const t = c.t;
  player.update(gdt, null, 0, world, enemies);
  if (!c.freeze) {   // (a frozen scene, like the fairy's, holds the bosses still too)
    boss.update(gdt, player, U.uTime.value);
    for (const b of beasts) b.update(gdt, player, U.uTime.value);
    rider.update(gdt, player, U.uTime.value);
  }
  if (G.inKeep && !G.cine?.story?.beat?.tick) throne.update(gdt, player, U.uTime.value);
  if (G.summit && warlord.state === 'intro') { warlord.g.mixer.update(gdt); warlord.sync(); }
  if (G.summit && warlord.state === 'beaten' && !warlord.landed) warlord.update(gdt, player, U.uTime.value);
  if (c.story) c.story.update(dt, adv, fast, held);
}

// ---------------------------------------------------------------- story helpers
function stealShield() {
  flyProp(player.props.Shield, shieldOnBoss, 0.6, () => {
    boss.shieldSocket.add(player.props.Shield);
    player.props.Shield.matrix.copy(new THREE.Matrix4().makeScale(2.2, 2.2, 2.2).multiply(player.shieldRestInv));
    player.hasShield = false;
    fx.sparks(boss.shieldSocket.getWorldPosition(V(0, 0, 0)), 0xffffff, 10, 4);
    sfx('clank');
  });
}

function returnShield() {
  flyProp(player.props.Shield, shieldOnHero, 1.1, () => {
    player.attach('Shield', 'shieldBack');
    player.hasShield = true;
    hud.banner('SHIELD RECOVERED', '');
    sfx('heart');
  });
}

// pull the sword: hero on the top step, the legend blade raised
function drawSword() {
  G.swordDrawn = true;
  fx.setTrail(true);
  hud.legend = true;
  hud.item(player.item);
  player.target = null;
  player.spawn(V(0, world.ground(0, 1.7, 10), 1.7), Math.PI);
  player.clearLayers(0.1);
  player.blocking = false;
  if (player.hasShield) player.attach('Shield', 'shieldBack');
  world.takeSword();
  player.equipLegend();
  player.setArmed(true); G.keepArmed = true;   // (the sword from the stone: it stays in his hand after the scene)
  player.layer('Raise', { ts: 1, fadeIn: 0.2 });
  hud.flash();
  sfx('sword');
  G.flashT = 0.3;
  G.beamSuck = 1.4;   // the beacon pours into the blade (see updateBeam)
}
// the stone's beacon: lit while the sword waits; drawn, it narrows and runs down into the blade, motes and all
function updateBeam(dt) {
  const b = world.swordBeam;
  if (!b) return;
  if (G.beamSuck > 0) {
    G.beamSuck -= dt;
    const k = Math.max(0, G.beamSuck / 1.4);
    b.visible = k > 0.02;
    b.scale.set(k, 0.4 + 0.6 * k, k);
    b.position.y = world.terrain(0, 0) + 1.2 + 15 * (0.4 + 0.6 * k);
    if (G.tip && Math.random() < dt * 40) fx.motes(G.tip.clone().add(V(rnd(-0.4, 0.4), 4 + Math.random() * 6, rnd(-0.4, 0.4))), () => G.tip, 1, 0xffe9a8);
    if (G.beamSuck <= 0) { b.visible = false; b.scale.set(1, 1, 1); G.bladeGlow = true; }
  } else if (G.swordDrawn) b.visible = false;
}

// the hero turns smoothly to face a point (after a boss or a beast shows itself, the camera swings behind him)
function faceToward(p) { G.faceTo = Math.atan2(p.x - player.pos.x, p.z - player.pos.z); G.faceT = 0.6; }
function updateFace(dt) {
  if (!(G.faceT > 0)) return;
  G.faceT -= dt;
  if (player.state !== 'free') return;
  player.facing += wrapA(G.faceTo - player.facing) * (1 - Math.exp(-dt * 9));
  rig.yaw += wrapA(player.facing + Math.PI - rig.yaw) * (1 - Math.exp(-dt * 5));
}
function startGharn() {
  G.swordDrawn = true;
  faceToward(rider.hpos);
  G.checkpoint = rider.arena.clone().addScaledVector(castle.fwd, 10);
  rider.startFight();
  hud.bossBar(true, 'LORD GHARN', 1);
  pipToast('PUT THE SWORD AWAY (E). HOLD THE SHIELD (Q / LT) AND SEND HIS ARROWS BACK!', 60);
}

// all three beasts down: the keep sinks, the sky base forms over it, a beam stands where it was
function onBeastsDone() {
  if (G.throneDone) return;   // (after the keep: Bram raises the sky base when you talk to him)
  if (G.hasBow || G.gateOpen || !G.swordDrawn) return;   // (an old save past Gharn: the keep is next)
  G.toBram = true;   // Elder Bram needs to hear it (the compass and the ! point at him); then Gharn rides out
  partyStory([
    { say: 'PIP', text: 'All three beasts down! The lands can breathe again.', ...PIP },
    { say: 'PIP', text: 'Let\'s tell Elder Bram!', ...PIP },
  ], () => { hud.banner('THE BEASTS ARE DOWN', ''); pipSay('All three beasts! Let\'s tell Elder Bram.', 'tellbram'); });
}

// Elder Bram sends the hero after Gharn's beasts; they wake
function startHunt() {
  if (G.huntOn && beasts.every((b, k) => G.beasts[k] || b.state !== 'dormant')) return;
  G.huntOn = true;
  beasts.forEach((b, k) => { if (!G.beasts[k] && b.state !== 'sleep') b.wake(); });
  sfx('roar', { rate: 0.6, vol: 0.8 });
  fx.shake = Math.max(fx.shake, 0.6);
  hud.banner('THE HUNT', '');
}

// a freed land's folk build by its shrine
function buildVillage(k, instant = false) {
  enemies.freeLand(k);
  const hm = world.buildHamlet(k, instant);
  npcs.addVillage(k, hm.folk);
  if (!instant) pipSay(`Look! The ${BIOMES[k].name} folk are building a village!`, 'build' + k);
}
world.onRise = (p) => { fx.dust(p, 2, 0x8a7a60); if (G.time - (G.buildT || -9) > 0.9) { G.buildT = G.time; sfx('build', { vol: 0.45 }); } };

function giveBow() {
  G.hasBow = true;
  rider.bow.removeFromParent();
  rider.quiver.removeFromParent();
  player.setItem('bow');
  hud.item('bow');
}
ctx.giveBow = giveBow;
// (a guest) a talk that would move the story or a quest on: HERO 1's, so it waits for them
function storyTalk(folk) {
  const k = folk.f.key, rd = !!riding();
  if (k === 'prisoner') return true;
  if (cradleFresh(folk)) return true;   // (the Cradle: a giver's news, HERO 1's to hear)
  if (k === 'oska') return (G.chainAt === 'ollo' && G.chainPrice) || (G.keyQuest >= 2 && !G.tourneyAsk);
  if (k === 'kit') return !rd && !G.kitDone;
  if (k === 'kib') return !rd && (!G.bag1 || (G.blackRaceWon && !G.bag2));   // (the purse is HERO 1's: its bag comes to all)
  if (k === 'bram') return ((!G.metBram || heldSigils().length) && !G.bossDone) || (G.won && !G.fortRevealed) || (G.fortDoorSeen && !G.keyQuest) || G.toBram || (G.throneDone && !G.skyOpen && !G.won);
  if (k === 'kip') return !rd && ((G.swordDrawn && !G.oldSword) || (G.oldSword && G.hasHorse && G.hasPegasus && !G.kipHay) || (G.oldSword && G.keyQuest >= 2 && G.kipHay && !G.raceAsk));
  return false;
}
// HERO 1's scene hands every guest their share, one by one (after HERO 1's own): the camera on them, HERO 1 turned
// to them, the thing in their hands (coop 'give'), a word from Pip. A guest not stood there (busy far off) still gets it,
// without the moment. Solo: nothing
const GIVE_LINE = {
  sword: (s) => `HERO ${s}! The stone's light went into your blade too!`,
  bow: (s) => `HERO ${s}, catch! He dropped a spare quiver!`,
  fire: (s) => `The flame jumped to HERO ${s}'s arrows too!`,
};
function giveBeats(kind) {
  if (!coop.live || coop.slot !== 1) return [];
  const out = [];
  for (const s of [...coop.peers.keys()].filter((x) => x !== 1).sort((a, b) => a - b)) {
    const h = () => coop.peers.get(s), near = () => { const g = h(); return !!g?.seen && g.here && g.pos.distanceTo(player.pos) < 14; };
    let ot = 0, a0 = 0;
    const cam = (dt) => { const g = h(); if (!g?.seen) return; ot += dt; const a = a0 + ot * 0.35, p = g.pos; shot(V(p.x + Math.sin(a) * 3.0, p.y + 1.35, p.z + Math.cos(a) * 3.0), p.clone().add(V(0, 1.05, 0)), dt, 3); player.faceTo(p.x, p.z, 6, dt); };
    let here = false;
    out.push({
      enter: () => {
        coop.send({ t: 'give', to: s, k: kind });
        here = near();
        if (!here) return;
        const p = h().pos;
        a0 = Math.atan2(player.pos.x - p.x, player.pos.z - p.z) + 0.6;
        fx.ring(p.clone().add(V(0, 1, 0)), coop.colorOf(s), 3, 0.6);
        fx.sparks(p.clone().add(V(0, 1.3, 0)), kind === 'fire' ? 0xff9030 : 0xfff2b0, 18, 4);
        sfx(kind === 'fire' ? 'fire' : kind === 'sword' ? 'sword' : 'sigil', { rate: kind === 'fire' ? 0.8 : 1 });
      },
      until: (t) => !here || t > 2.0 || !h(), tick: cam,
    });
    out.push({ say: 'PIP', text: GIVE_LINE[kind](s), ...PIP, skipIf: () => !here, tick: cam });
  }
  return out;
}
ctx.giveBeats = giveBeats;

// Gharn
function riderToast(m) { pipToast(m, 30); }
rider.hooks.hp = (hp, max) => hud.bossBar(true, 'LORD GHARN', hp / max);
rider.hooks.clank = () => { sfx('clank', { at: rider.e.pos, ref: 9 }); G.hitstop = Math.max(G.hitstop, 0.05); riderToast('HE\'S TOO HIGH UP! BLOCK HIS ARROWS BACK'); };
rider.hooks.hurt = () => { sfx('gob_hurt', { at: rider.e.pos, ref: 9 }); G.hitstop = Math.max(G.hitstop, 0.06); };
rider.hooks.swing = () => { sfx('gob_grunt', { at: rider.e.pos, ref: 9 }); sfx('swing', { at: rider.e.pos, ref: 9, rate: 0.55, vol: 1.3 }); };
rider.hooks.shoot = () => { sfx('gob_grunt', { at: rider.e.pos, ref: 9, vol: 0.8 }); sfx('arrow', { at: rider.e.pos, ref: 9, rate: 0.85 }); };
rider.hooks.hoof = (kind, sp) => sfx('hoof_' + kind, { at: rider.e.pos, ref: 9, vol: Math.min(1, 0.35 + sp / 14) });
rider.hooks.charge = () => { sfx('snort', { at: rider.e.pos, ref: 9 }); riderToast('HE\'S CHARGING! SIDESTEP!'); };
rider.hooks.rear = () => { sfx('snort', { at: rider.e.pos, ref: 9, rate: 0.8 }); fx.shake = Math.max(fx.shake, 0.5); };
rider.hooks.rearUp = () => { sfx('snort', { at: rider.e.pos, ref: 9, rate: 1.25, vol: 1.3 }); sfx('hoof_stone', { at: rider.e.pos, ref: 9, rate: 0.8 }); fx.shake = Math.max(fx.shake, 0.6); };
rider.hooks.bolt = () => { sfx('snort', { at: rider.e.pos, ref: 9, rate: 0.9 }); sfx('whoosh', { at: rider.e.pos, ref: 9, rate: 0.5 }); };
rider.hooks.thrown = () => { sfx('slam', { at: rider.e.pos, ref: 9 }); fx.shake = Math.max(fx.shake, 0.8); G.slow = Math.max(G.slow, 0.5); pipToast('He\'s down! Get him!', 25); };
rider.hooks.land = () => sfx('land', { at: rider.e.pos, ref: 9, rate: 0.7 });
rider.hooks.remount = () => sfx('whoosh', { at: rider.e.pos, ref: 9, rate: 0.7 });
rider.hooks.recover = () => pipSay('He\'s back on his horse! Knock him off again!', 'riderback', 40);
rider.hooks.phase2 = () => { sfx('gob_grunt', { at: rider.e.pos, ref: 9, rate: 0.85 }); pipToast('He\'s angry now!', 60); };
rider.hooks.dying = () => { G.slow = 1.6; sfx('gob_hurt', { at: rider.e.pos, ref: 9, rate: 0.85 }); audio.music(null, 2); };
rider.hooks.defeated = () => { hud.bossBar(false); partyStory(fleeBeats(ctx, rider), () => { G.gateOpen = true; hud.banner('THE HIVE KEEP', ''); pipSay('The gate\'s open! Into the keep!', 'keepgate'); pipSay('Hold TAB / LB / RB to switch to the bow any time.', 'swbow'); }); };

// the hero's arrows
// the bow: one faux gravity, and the bow's tension in the arrow's speed (16 m/s slack, 52 at a full draw). The sight is
// zeroed for a full draw: a full draw lands on it out past the tournament's farthest target (48 m); a part draw comes
// down short of it, the more the farther you aim (16 m: a hand under; 30 m at 60%: well under). The drop marker under
// the sight shows where, rising to it as the bow bends
const ARROW = { g: 9, slow: 16, full: 52 };
const arrowSpeed = (draw) => ARROW.slow + (ARROW.full - ARROW.slow) * Math.min(1, Math.max(0, draw));
const arrowLift = (dist, sp = ARROW.full) => 0.5 * ARROW.g * (dist / sp) ** 2;   // (an arrow's drop over that distance at that speed)
const arrowDrop = (dist, draw) => Math.max(0, arrowLift(dist, arrowSpeed(draw)) - arrowLift(dist));   // (how far under the sight it comes down)
// a drawn arrow: the fuller the draw, the faster, flatter and harder; fire costs magic
player.hooks.shoot = (draw, fire) => {
  if (archery.on && !archery.finale) {
    archery.shot(fire);
    if (fire) { G.oiWant = true; fire = false; }   // (it flies a plain arrow; Oska takes your magic next frame)
  }
  if (fire) {
    if (G.mp < MP_COST) { sfx('deny'); pipSay('Not enough magic for a fire arrow!', 'nomagic', 8); return; }
    setMP(G.mp - MP_COST);
  }
  const hand = player.bone('handR').getWorldPosition(V(0, 0, 0));
  const sp = arrowSpeed(draw), grav = ARROW.g;
  // fly at the point under the sight, lifted for a full draw's drop over that distance (a part draw comes in under it)
  const tgt = (G.aimPoint || hand.clone().addScaledVector(player.aimDir, 30)).clone();
  tgt.y += arrowLift(tgt.distanceTo(hand));
  const dir = tgt.sub(hand).normalize();
  const dmg = (draw >= 1 ? 3 : draw >= 0.6 ? 2 : 1) + (fire ? 1 : 0);
  const shotP = proj.fire(hand, dir.clone().multiplyScalar(sp), { color: fire ? 0xff7020 : 0xffe8b0, grav, dmg, friendly: true, arrow: true, r: 0.25, life: 3, fire });
  shotOut(hand, dir.clone().multiplyScalar(sp), grav, fire);
  if (archery.on && !archery.finale && !archery.doneT && !G.acam && !G.oiWant && shotP) { const h = archery.predict(shotP, archery.t || G.time); if (h && h.pts === 10) startArrowCam(shotP, h); }   // (a bullseye on its way: ride it in)
  if (fire) sfx('firearrow', { rate: 0.95 + Math.random() * 0.1 });
  else sfx('arrow', { rate: 0.8 + draw * 0.4 });
};
player.hooks.fullDraw = () => { sfx('bowdraw', { rate: 2.2, vol: 0.25 }); if (player.nock) fx.sparks(player.nock.position.clone(), 0xffffff, 4, 1.5); };
player.hooks.ignite = () => { sfx('firehum', { vol: 0.75 }); sfx('fire', { rate: 1.4, vol: 0.5 }); if (player.nock) { fx.sparks(player.nock.position.clone(), 0xff9030, 10, 2.5); fx.sparks(player.nock.position.clone(), 0xffd040, 5, 1.5); } };
// how loud a thing is from where the camera hears it (falls off with the distance)
const earVol = (p, near = 4, far = 34) => Math.max(0, Math.min(1, 1 - (p.distanceTo(camera.position) - near) / (far - near)));
// a fire arrow into a snow crystal: it bursts (a fairy inside, often), like the hammer's shock or a shield bash
proj.onSolid = (p) => {
  smashPot(world.potAt(p.pos));   // (an arrow into a pot)
  if (!p.fire || G.inKeep || G.inGrotto) return;
  const ice = world.iceAt(p.pos);
  if (!ice) return;
  const at = V(ice.x, p.pos.y, ice.z);
  world.shatterIce(ice, at);
  fx.sparks(at, 0xff7020, 12, 4);
  poundHit({ kind: 'ice', p: at, res: 'gone' });
};
proj.onArrowHit = (e, p) => {
  onPlayerHit(e, { dmg: p?.dmg || 2 });
  sfx('arrowhit', { at: e.center });
  if (p?.fire) { fx.sparks(e.center, 0xff7020, 14, 5); fx.sparks(e.center, 0xffd040, 6, 3); sfx('fire', { rate: 1.5, vol: 0.3 + 0.7 * earVol(e.center) }); }
};
// the Chainshot: a held shot flies down the aim; a tap bites the ringed thing in front, if there is one
// locked on: straight at the target; from the saddle: at whatever sits under the middle of the screen
function chainCenter(hand) {
  const cf = V(0, 0, -1).applyQuaternion(camera.quaternion), from = camera.position.clone();
  const pt = chain.best(from, cf, 0.11);
  if (pt && pt.p.distanceTo(hand) < CHAIN_RANGE) return pt.p.clone().sub(hand).normalize();
  let tHit = from.distanceTo(hand) + CHAIN_RANGE, best = null;
  for (const e of enemies.alive()) {
    const to = e.center.sub(from), t = to.dot(cf);
    if (t < 0.5 || t > tHit) continue;
    if (to.addScaledVector(cf, -t).length() < e.T.r * e.T.scale + 0.6) { tHit = t; best = e; }
  }
  return (best ? best.center : from.addScaledVector(cf, tHit)).sub(hand).normalize();
}
const lockedOn = () => { const t = player.target; return t && !t.dead && t.state !== 'dying' ? t : null; };
player.hooks.chain = (power, quick) => {
  const hand = chain.muzzle();
  let dir = player.aimDir.clone();
  const t = lockedOn();
  if (t) dir = t.center.sub(hand).normalize();
  else if (riding()) dir = chainCenter(hand);
  else if (quick) {
    const F = V(Math.sin(player.facing), 0.25, Math.cos(player.facing)).normalize();
    const pt = chain.best(hand, F, 0.6);
    dir = pt ? pt.p.clone().sub(hand).normalize() : V(Math.sin(player.facing), 0.05, Math.cos(player.facing));
  }
  chain.fire(dir);
};
const wrapA = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

// where the hero aims: down the camera line, snapped onto anything close to it
function updateAim() {
  const cf = V(0, 0, -1).applyQuaternion(camera.quaternion);
  const from = camera.position.clone();
  if (player.item === 'chain') {
    const hand = player.bone('handR').getWorldPosition(V(0, 0, 0));
    const pt = chain.best(from, cf, 0.11);
    const inReach = pt && pt.p.distanceTo(hand) < CHAIN_RANGE;
    const point = inReach ? pt.p.clone() : from.clone().addScaledVector(cf, CHAIN_RANGE);
    player.aimDir.copy(point.sub(hand).normalize());
    hud.cross(player.aiming || (!!riding() && !lockedOn()), false, inReach);   // (from the saddle the shot goes under the sight)
    return;
  }
  // the line under the crosshair: a body on it (the nearest), else a wall, else 45 m out. The arrow flies at that
  // point on the line, so it goes where the sight is, never pulled onto a body's middle
  const hand = player.bone('handR').getWorldPosition(V(0, 0, 0));
  const far = from.clone().addScaledVector(cf, 45);
  let tHit = 45 * world.rayBlock(from, far, 90), best = null, snap = false;
  for (const e of enemies.alive()) {
    const to = e.center.sub(from), t = to.dot(cf);
    if (t < 0.5 || t > tHit) continue;
    const r = e.T.r * e.T.scale * 1.05 + 0.15;
    if (to.addScaledVector(cf, -t).length() < r) { tHit = t; best = e; }
  }
  for (const p of [...dun.aimTargets(), ...(wisp.aimTarget?.() ? [wisp.aimTarget()] : [])]) {   // (the dungeon you're in: the keep or the sky base; the Wisp's lantern too)
    const to = p.clone().sub(from), t = to.dot(cf);
    if (t > 0.5 && t < 45 && to.addScaledVector(cf, -t).length() < 0.6) { snap = true; if (!best) tHit = Math.min(tHit, t); }
  }
  // what a fire arrow lights: a cold brazier (a dungeon room's, Gharn's hall's) and, with a fire arrow drawn, a snow
  // crystal. The sight turns to flame and settles there, as on a foe (not through a wall)
  let fire = false;
  for (const p of [...dun.fireTargets(), ...(G.inGharn ? gk.fireTargets() : [])]) {
    const to = p.clone().sub(from), t = to.dot(cf);
    if (t > 0.5 && t < tHit + 0.8 && to.addScaledVector(cf, -t).length() < 0.75) { fire = true; if (!best) tHit = Math.min(tHit, t); }
  }
  if (player.drawFire && !best && !fire) for (let t = 1; t < Math.min(tHit, 30); t += 1) {
    if (world.iceAt(from.clone().addScaledVector(cf, t))) { fire = true; tHit = t; break; }
  }
  const point = from.clone().addScaledVector(cf, tHit);
  G.aimPoint = point.clone();
  player.aimDir.copy(point.sub(hand).normalize());
  hud.cross(player.aiming, !!best, snap, fire);
  { // the drop marker: where an arrow at this draw comes down, under the sight (gone at a full draw)
    const d = arrowDrop(G.aimPoint.distanceTo(hand), player.draw);
    let px = 0;
    if (player.aiming && d > 0.02) { const v = G.aimPoint.clone().add(V(0, -d, 0)).project(camera); px = -v.y * 0.5 * innerHeight; }
    hud.drop(player.aiming && px > 3, px);
  }
  if (player.aiming && player.drawFire && player.nock?.visible && Math.random() < 0.5) fx.sprite(player.nock.position.clone().addScaledVector(player.aimDir, 0.45), Math.random() < 0.5 ? 0xff7020 : 0xffc040, { v: V(0, 1, 0), life: 0.25, size: 0.18 });
}

// hold RB / LB / Tab: the game freezes, pick the sword or the bow, let go to switch
const JAR_NAME = { empty: 'EMPTY JAR', potion: 'POTION', poop: 'STINKER', fish: 'FISH', pixie: 'FAIRY' };
// the gear, then the jars (square slots round the same circle; pick one to drink it)
// (in a minigame, G.mgOnly lists what you may use there: the rest is greyed out)
const ITEMS = () => { const off = (k) => !!G.mgOnly && !G.mgOnly.includes(k);
  // (only what you have: no greyed-out slots for the bow, the Chainshot or the hammer before they're found)
  return [{ key: 'sword', name: 'SWORD', off: off('sword') },
    ...(G.hasBow || G.coopBow ? [{ key: 'bow', name: 'BOW', off: off('bow') }] : []),
    ...(G.hasChain ? [{ key: 'chain', name: 'CHAINSHOT', off: off('chain') }] : []),
    ...(G.hasHammer ? [{ key: 'hammer', name: 'HAMMER', off: off('hammer') }] : []),
    ...G.jars.map((j, i) => ({ key: `jar${i}`, name: JAR_NAME[j], jar: j, idx: i, off: off('jar') }))]; };
// a radial wheel: point the stick, WASD or the mouse at any slot, change your mind as often as you
// like; whatever is lit when you let go is what you hold
const wheelAngs = (n) => (n > 4 ? Array.from({ length: n }, (_, i) => Math.PI - (i * Math.PI * 2) / n) : n >= 4 ? [Math.PI, Math.PI / 2, 0, -Math.PI / 2] : n >= 3 ? [Math.PI, Math.PI / 2, 0] : [Math.PI, 0]);
function updateWheel(inp) {
  const items = ITEMS(), angs = wheelAngs(items.length);
  if (!G.wheel) { G.wheel = { sel: items.findIndex((x) => x.key === player.item), cx: 0, cy: 0 }; sfx('wheel'); }
  const W = G.wheel;
  const pick = (a) => {   // the unlocked slot nearest that direction
    let best = -1, bd = 9;
    items.forEach((it, i) => { if (it.locked || it.off) return; const d = Math.abs(wrapA(a - angs[i])); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  let want = -1;
  if (Math.hypot(inp.ix, inp.iy) > 0.5) want = pick(Math.atan2(inp.iy, inp.ix));
  W.cx += inp.camX * 1.6; W.cy -= inp.camY * 1.6;
  const m = Math.hypot(W.cx, W.cy);
  if (m > 1) { W.cx /= m; W.cy /= m; }
  if (want < 0 && m > 0.35) want = pick(Math.atan2(W.cy, W.cx));
  if (want < 0 && (inp.up || inp.down)) want = pick(inp.up ? Math.PI / 2 : -Math.PI / 2);   // d-pad up / down: the slot that way
  if (want < 0 && (inp.left || inp.right)) {   // arrow keys / d-pad still step along
    const dx = inp.right ? 1 : -1;
    let i = W.sel;
    for (let k = 0; k < items.length; k++) { i = (i + dx + items.length) % items.length; if (!items[i].locked && !items[i].off) break; }
    want = i;
  }
  if (want >= 0 && want !== W.sel) { W.sel = want; sfx('tick', { rate: 1.3 }); }
  hud.wheel(true, items, W.sel, angs);
}
// a cut from the saddle to one side (-1 left, 1 right): the hammer pounds there instead, its weight turning the horse
function rideSwing(steed, sideSign, low = false, heavy = false) {
  const item = player.item, F = V(Math.sin(steed.yaw), 0, Math.cos(steed.yaw)), side = V(Math.cos(steed.yaw), 0, -Math.sin(steed.yaw)).multiplyScalar(-sideSign);
  if (low) {   // the second cut: over the side, low and long (the lean is drawn in rideAttack)
    player.layer(sideSign > 0 ? 'RideSwing' : 'Backhand', { mask: sideSign > 0 ? null : player.UPPER, fadeIn: 0.05, auto: true, keep: true, ts: 1.15 });   // (the same sweep, slower, leaning down that side)
    G.leanT0 = G.time; G.leanDir = sideSign;
    sfx('swing', { rate: 0.75, vol: 1.2 });
    setTimeout(() => {
      if (!steed.riding) return;
      const face = player.facing, at = player.pos.clone(), m = { range: 3.4, arc: 150, dmg: (player.bladeName === 'LegendSword' ? 3 : 2) + 1, kb: 7, up: 3 };
      player.facing = Math.atan2(side.x, side.z); player.pos.addScaledVector(side, 0.9).y -= 0.6;
      enemies.hitTest(player, m, 0, new Set(), (e) => onPlayerHit(e, m));
      for (const h of world.strike(player.pos, player.facing, 2.6, player.bladeName === 'LegendSword', new Set())) sceneryHit(h);
      for (const p of world.cutTufts(player.pos, player.facing)) { burst(p); plantDrop(p, p.kind === 'shroom' ? 'shroom' : 'grass'); }
      player.pos.copy(at); player.facing = face;
      fx.sparks(steed.pos.clone().addScaledVector(side, 2).add(V(0, 0.6, 0)), 0xffffff, 6, 3);
    }, 230);
    return;
  }
  const ham = item === 'hammer';   // (the hammer swings slower and lands later; the second blow of its string, heavier)
  player.layer(sideSign > 0 ? 'RideSwing' : 'Backhand', { mask: sideSign > 0 ? null : player.UPPER, fadeIn: 0.05, auto: true, keep: true, ts: ham ? (heavy ? 0.85 : 1.0) : 1.4 });
  sfx('swing', { rate: ham ? (heavy ? 0.5 : 0.6) : 0.9, vol: ham && heavy ? 1.3 : 1.1 });
  setTimeout(() => {
    if (!steed.riding) return;
    if (ham) { player.hooks.pound(steed.pos.clone().addScaledVector(side, heavy ? 2.0 : 1.8).addScaledVector(F, 0.6), heavy ? 1.35 : 1); steed.nudge((heavy ? -0.34 : -0.22) * sideSign); steed.lean = heavy ? 0.4 : 0.25; return; }
    const face = player.facing, m = { range: 2.8, arc: 170, dmg: player.bladeName === 'LegendSword' ? 3 : 2, kb: 6, up: 2 };
    player.facing = Math.atan2(side.x, side.z);
    enemies.hitTest(player, m, 0, new Set(), (e) => onPlayerHit(e, m));
    for (const h of world.strike(player.pos, player.facing, 2.6, player.bladeName === 'LegendSword', new Set())) sceneryHit(h);
    for (const p of world.cutTufts(player.pos, player.facing)) { burst(p); plantDrop(p, p.kind === 'shroom' ? 'shroom' : 'grass'); }
    player.facing = face;
  }, ham ? (heavy ? 380 : 300) : 160);
}
// fighting from the saddle: the sword cuts to the side, the bow shoots ahead (aim helps), the hammer pounds beside
// you and its weight turns the horse
function rideAttack(inp, dt) {
  G.rideCd = Math.max(0, (G.rideCd || 0) - dt);
  { const lt = G.time - (G.leanT0 ?? -9); player.rideLean = lt < 0.62 ? Math.sin((Math.PI * lt) / 0.62) * 0.8 * G.leanDir : 0; }   // (the low cut's lean, out and back)
  let fire = false;
  if (player.item === 'chain') { if ((inp.sword || inp.tech) && G.rideCd <= 0) { G.rideCd = 0.6; player.hooks.chain?.(1, true); } return; }
  if (player.item === 'sword' || player.item === 'hammer') {   // X: a cut to the left; RT: a cut to the right
    if (G.rideCd > 0 || !(inp.sword || inp.tech)) return;
    if (player.item === 'hammer') {   // the hammer: two heavy blows, slower than the sword, then a rest before the next pair
      const second = G.rideCombo === 1 && G.time - (G.rideComboT || -9) < 1.5;
      G.rideCombo = second ? 0 : 1; G.rideComboT = G.time;
      G.rideCd = second ? 1.3 : 0.75;
      rideSwing(riding() || MOUNTS[0], inp.sword ? -1 : 1, false, second);
      return;
    }
    if (player.item === 'sword' && !player.armed) player.setArmed(true);   // (the blade out, so you see it swing)
    // the sword cuts in twos: a second press soon after the first leans out over that side and cuts low
    const low = player.item === 'sword' && G.rideCombo === 1 && G.time - (G.rideComboT || -9) < 0.8;
    G.rideCombo = low ? 0 : 1; G.rideComboT = G.time;
    G.rideCd = low ? 0.6 : 0.3;
    rideSwing(riding() || MOUNTS[0], inp.sword ? -1 : 1, low);
    return;
  }
  if (player.item === 'bow') {   // the bow from the saddle: X for an arrow; hold RT a beat and the arrow lights (magic)
    if (inp.techHeld) {
      const was = G.rideDraw || 0;
      G.rideDraw = was + dt;
      if (was < 0.6 && G.rideDraw >= 0.6 && player.canFire()) { G.rideFire = true; player.hooks.ignite(); }
      return;
    }
    const letGo = (G.rideDraw || 0) > 0;
    fire = letGo && !!G.rideFire && player.canFire();
    G.rideDraw = 0; G.rideFire = false;
    if ((!letGo && !inp.sword) || G.rideCd > 0) return;
    if (fire) setMP(G.mp - MP_COST);
  } else if (G.rideCd > 0 || !(inp.sword || inp.tech)) return;
  G.rideCd = 0.5;
  const steed = riding() || MOUNTS[0];   // (the mount you're on)
  const F = V(Math.sin(steed.yaw), 0, Math.cos(steed.yaw)), item = player.item;
  if (item === 'bow') {   // (arrows only with the bow out: no phantom shots)
    player.layer('RideShoot', { fadeIn: 0.05, auto: true, keep: true, ts: 1.6 });
    const hand = player.pos.clone().add(V(0, 1.5, 0));
    const cf = V(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
    let best = null, ba = 0.6;
    for (const e of enemies.alive()) { const to = e.center.sub(hand), d = to.length(); if (d > 34) continue; const a = to.normalize().angleTo(cf); if (a < ba) { ba = a; best = e; } }
    const aim = best ? best.center : hand.clone().addScaledVector(cf, 30);
    aim.y += arrowLift(aim.distanceTo(hand), 36);   // (a snap shot from the saddle: lifted for its own speed's drop)
    const dir = aim.sub(hand).normalize();
    proj.fire(hand, dir.clone().multiplyScalar(36), { color: fire ? 0xff7020 : 0xffe8b0, grav: ARROW.g, dmg: fire ? 3 : 2, friendly: true, arrow: true, r: 0.3, life: 2.5, fire });
    shotOut(hand, dir.clone().multiplyScalar(36), ARROW.g, fire);
    sfx(fire ? 'firearrow' : 'arrow');
    return;
  }
  player.layer('RideSwing', { fadeIn: 0.05, auto: true, keep: true, ts: 1.4 });
  sfx('swing', { rate: item === 'hammer' ? 0.6 : 0.9, vol: 1.1 });
  setTimeout(() => {
    if (!steed.riding) return;
    const side = V(Math.cos(steed.yaw), 0, -Math.sin(steed.yaw));
    if (item === 'hammer') {   // pound beside you; the weight swings the horse a touch
      const p = steed.pos.clone().addScaledVector(side, 1.8).addScaledVector(F, 0.6);
      player.hooks.pound(p);
      steed.nudge(-0.22); steed.lean = 0.25;
      return;
    }
    const m = { range: 2.8, arc: 260, dmg: player.bladeName === 'LegendSword' ? 3 : 2, kb: 6, up: 2 };
    enemies.hitTest(player, m, 0, new Set(), (e) => onPlayerHit(e, m));
    for (const h of world.strike(player.pos, player.facing, 2.6, player.bladeName === 'LegendSword', new Set())) sceneryHit(h);
    for (const p of world.cutTufts(player.pos, player.facing)) { burst(p); plantDrop(p, p.kind === 'shroom' ? 'shroom' : 'grass'); }
  }, 160);
}
// a jar from the wheel goes in the sword hand: J / X (or K / RT) drinks the potion or lets the fairy out; an empty jar
// is swung like a fist, and breaks on rock or crystal. Stinkers and fish just say what they are
function holdJar(i) {
  if (G.jars[i] == null) return;
  G.jarIdx = i;
  player.setItem('jar');
  hud.item('jar:' + G.jars[i]);
  sfx('wheel', { rate: 1.25 });
}
// whatever you just got that goes in the hand (the bow, the Chainshot, back again too, the hammer, a jar with a fairy,
// a fish, a stinker or a potion in it) is what you hold once you're free to move: after its hold-up, the shop, a talk.
// Not in a minigame or a race, on horseback (jars), or while something holds your item
const NEW_GEAR = ['bow', 'chain', 'hammer'], NEW_JAR = ['empty', 'potion', 'poop', 'fish', 'pixie'];
function takeNew(kind) { if (NEW_GEAR.includes(kind) || NEW_JAR.includes(kind)) G.newItem = kind; }
function applyNewItem() {
  const k = G.newItem;
  if (!k || G.state !== 'play' || G.cine || G.talking || G.wheel || player.state !== 'free') return;
  G.newItem = null;
  if (G.mgOnly || G.racing || player.itemLock || player.dead) return;
  if (NEW_GEAR.includes(k)) {
    const have = k === 'bow' ? G.hasBow : k === 'chain' ? G.hasChain : G.hasHammer;
    if (have && player.item !== k) { player.setItem(k); hud.item(k); sfx('wheel', { rate: 1.25 }); }
    return;
  }
  if (riding()) return;
  const i = player.item === 'jar' && G.jars[G.jarIdx] === k ? G.jarIdx : G.jars.indexOf(k);
  if (i >= 0 && !(player.item === 'jar' && G.jarIdx === i)) holdJar(i);
}
player.hooks.jarUse = () => {
  const i = G.jarIdx, k = G.jars[i];
  const fullH = player.hearts >= player.maxHearts, fullM = !G.hasMagic || G.mp >= MP_MAX;
  if (k === 'potion') { if (fullH && fullM) pipSay('We\'re all full! Save the potion.', 'jarfull', 6); else drinkPotion(i); return true; }
  if (k === 'pixie') { if (fullH) pipSay('Your hearts are full. Keep it for later!', 'pixiefull', 6); else freeFairy(i); return true; }
  if (k === 'poop' || k === 'fish') { pipSay(k === 'poop' ? 'A stinker! Ollo pays gems for those.' : `A fish! Ollo pays ${PRICE.fish} gems for it.`, 'jarsell' + k, 8); return true; }
  return k !== 'empty';   // an empty jar: swing it
};
// the empty jar a catch goes into: the one in your hand, if it's empty, else the first empty one
function emptyJar() { return player.item === 'jar' && G.jars[G.jarIdx] === 'empty' ? G.jarIdx : G.jars.indexOf('empty'); }
// an empty jar swung at a fairy, a fish or a stinker catches it (the buttons still do too). In front, in reach
function jarSwingCatch() {
  if (player.item !== 'jar' || G.jars[G.jarIdx] !== 'empty') return false;
  const P = player.pos, F = V(Math.sin(player.facing), 0, Math.cos(player.facing));
  const reach = (q, r, dy = 1.6) => { const dx = q.x - P.x, dz = q.z - P.z, L = Math.hypot(dx, dz); return Math.abs(q.y - P.y) < dy && (L < 0.8 || (L < r && (dx * F.x + dz * F.z) / L > 0.35)); };
  const fy = !G.swarm ? fairies.nearest(P.clone().addScaledVector(F, 0.9).add(V(0, 0.9, 0)), 1.5) : null;
  if (fy) { jarFairy(fy); return true; }
  const r = G.inGrotto;
  const pf = r?.fish?.find((f) => !f.caught && reach(f.m.position, 2.1, 2));
  if (pf) { catchPondFish(r, pf); return true; }
  const rf = !G.inKeep && !under() ? riverFish.find((f) => !f.caught && f.m.visible && reach(f.m.position, 2.1, 2.2)) : null;
  if (rf) { catchRiverFish(rf); return true; }
  const pp = poops.find((q) => reach(q.g.position, 1.7, 1));
  if (pp) { scoop(pp); return true; }
  return false;
}
// a jar swung into something hard (stone, rock, masonry, metal, ice): it breaks. Where the jar is and just past it
function jarHard() {
  const F = V(Math.sin(player.facing), 0, Math.cos(player.facing)), hand = player.bone('handL').getWorldPosition(V(0, 0, 0));
  for (const q of [hand, hand.clone().addScaledVector(F, 0.3), player.pos.clone().addScaledVector(F, 0.95).add(V(0, 1.0, 0))]) { const s = world.hardAt(q); if (s) return q; }
  return null;
}
function breakJar() {
  const i = G.jarIdx;
  if (player.item !== 'jar' || G.jars[i] !== 'empty') return;
  G.jars.splice(i, 1);
  hud.jars(G.jars);
  const at = player.bone('handL').getWorldPosition(V(0, 0, 0));
  fx.shatter(at, [0xcfe4ff, 0xffffff, 0x9fc8ff], 14, 3.5);
  sfx('jarbreak');
  player.setItem('sword'); hud.item('sword');
  G.jarsBroken = (G.jarsBroken || 0) + 1; G.jarsLost = (G.jarsLost || 0) + 1;
  const kitGot = G.kitAsk && !G.kitDone ? G.jarsBroken - (G.kitBase || 0) : -1, kitNeed = G.kitNeed || 3;
  if (kitGot === kitNeed) pipSay('That\'s all the glass for Kit\'s lamp! Let\'s tell Kit.', 'kitglass');
  else if (kitGot > 0 && kitGot < kitNeed) pipSay(`Glass for Kit's lamp: ${kitGot} of ${kitNeed}!`, 'kitglass' + kitGot, 30);
  else pipSay('The jar shattered! Ollo sells another.', 'jarbroke', 20);
}
// the jar in the hand, kept on the sword hand's grip
let handJar = null;
// a jar's life: the fairy goes round in an ellipse inside the glass, wings going; the fish turns slow circles
function jarLife(jar, t) {
  const u = jar.userData;
  if (u.fairy) {
    u.fairy.position.set(Math.cos(t * 2.6) * 0.034, 0.088 + Math.sin(t * 5.2) * 0.016, Math.sin(t * 2.6) * 0.022);
    u.fairy.userData.wings?.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
  }
  if (u.swim) { u.swim.rotation.y = -t * 0.8; if (u.tail) u.tail.rotation.y = Math.sin(t * 9) * 0.45; }
}
// Mossgrove's motes (motes.js): out in the wood only. Pip's light draws a few, Pip lit up bright draws many, and a fairy
// in a jar in your hand draws its own: both together, more again
const motes = new Motes(scene);
window.__game.motes = motes;
function moteTick(dt) {
  const on = G.region === 0 && G.state !== 'title' && G.state !== 'titlemenu' && !G.inKeep && !G.inGrotto && !G.inSky && !G.inGharn && !G.inJail && !G.summit && !G.racing && !G.voyage && !past.on;
  const a = U.uAmb.value, dark = Math.max(0, Math.min(1, 1.2 - (a.r + a.g + a.b) / 1.25));
  motes.update(dt, G.time, camera, world.ground(player.pos.x, player.pos.z, player.pos.y + 1), { on, dark, pip: fairy.visible, bright: !!G.nightLight, jar: JARLIGHT.on });
}
// a fairy in a jar in your hand is a light of its own, as Pip is (the two add up; brighter with Pip's light up)
const JARLIGHT = { p: V(0, -999, 0), on: false };
function jarLight(dt) {
  const jars = [handJar, G.held?.obj].filter((j) => j?.parent && j.visible);
  for (const j of jars) jarLife(j, G.time);
  const lit = jars.find((j) => j.userData.fairy);
  JARLIGHT.on = !!lit;
  if (lit) { lit.userData.fairy.getWorldPosition(JARLIGHT.p); U.uPt2Pos.value.copy(JARLIGHT.p); }
  else U.uPt2Pos.value.set(0, -999, 0);
  U.uPt2Range.value += ((G.nightLight ? 6.5 : 3.6) - U.uPt2Range.value) * (1 - Math.exp(-dt * 4));
}
function updateHandJar() {
  const k = player.item === 'jar' ? G.jars[G.jarIdx] : null;
  if (player.item === 'jar' && k == null) { player.setItem('sword'); hud.item('sword'); }
  if (!k || player.dead) { if (handJar) { scene.remove(handJar); handJar = null; } return; }
  if (!handJar || handJar.userData.kind !== k) {
    if (handJar) scene.remove(handJar);
    handJar = makeJar(k); handJar.userData.kind = k; handJar.scale.setScalar(JAR_SIZE); scene.add(handJar);
    hud.item('jar:' + k);
  }
  const h = player.bone('handL');
  handJar.visible = true;
  player.model.updateMatrixWorld(true);
  h.getWorldPosition(handJar.position);
  h.getWorldQuaternion(handJar.quaternion);
  handJar.translateY(0.02);
}
// the ocarina: its tune calls the horse. Outside, it comes at a gallop into view, rears up beside you, and you're in
// the saddle; in a dungeon or a grotto nothing can hear it
window.__game.ocarina = (w) => playOcarina(w);   // (debug)
// where the ocarina can't be played (the dungeons, the games, a race: the horse you raced on is the one you have till
// you're home): Pip's line for it, or null
function ocarinaBlocked() {
  if (G.racing || G.voyage) return ['No swapping horses mid-race! This one\'s ours till we\'re home.', 'ocarace', 6];
  if (archery.on) return ['Not in the middle of the tournament!', 'ocaarch', 6];
  if (G.inIce) return ['Not in Tilda\'s grotto! The fish would scatter.', 'ocaice', 6];
  if (G.inKeep || G.inGrotto || G.summit || G.inSky || G.inJail || G.inGharn) return ['No horse can hear it in here.', 'nohear', 6];
  return null;
}
function playOcarina(which = 'horse') {
  if (G.state !== 'play' || riding() || player.state !== 'free' || ocarinaBlocked()) return;
  if (player.armed) player.setArmed(false);   // (hands free for the ocarina, and for the reins after)
  if (['bow', 'chain', 'hammer', 'jar'].includes(player.item)) { player.stowed = player.item === 'jar' ? null : player.item; player.item = 'sword'; player.aiming = false; hud.item('sword'); }
  const wing = which === 'pegasus', steed = wing ? pegasus : MOUNTS[0], owned = wing ? G.hasPegasus : G.hasHorse, tuneT = wing ? 4.6 : 3.45;
  const inside = G.inKeep || G.inGrotto || G.summit;
  const oc = XT.Ocarina.clone();
  oc.scale.setScalar(1.0);
  scene.add(oc);
  let note = -1;
  const F0 = V(Math.sin(player.facing), 0, Math.cos(player.facing)), side = V(F0.z, 0, -F0.x);
  const putAway = () => { player.holdAtMouth(null); scene.remove(oc); };
  const near = (dt) => { const p = player.pos, a = player.facing + 0.75; shot(V(p.x + Math.sin(a) * 2.3, p.y + 1.35, p.z + Math.cos(a) * 2.3), p.clone().add(V(0, 1.05, 0)), dt, 4); };
  const beats = [{
    enter: () => { player.clearLayers(0.1); if (player.armed) player.setArmed(false); player.layer('Talk', { loop: true, fadeIn: 0.15 }); player.holdAtMouth(oc); sfx(wing ? 'pegasuscall' : 'horsecall', { vol: 1 }); },
    until: (t) => t > tuneT,
    tick: (dt, t) => {
      near(dt);
      // the fingers work the holes: each hand presses in turn, on the tune's notes
      const ph = t * 3.1 * Math.PI * 2;
      player.mouthTap = [Math.max(0, Math.sin(ph)) ** 2, Math.max(0, Math.sin(ph + 2.4)) ** 2];
      if (Math.floor(t * 6.2) !== note) { note = Math.floor(t * 6.2); fx.sprite(oc.position.clone().add(V(rnd(-0.08, 0.08), 0.12, rnd(-0.08, 0.08))), note % 2 ? 0x8a94ff : 0xffffff, { v: V(rnd(-0.35, 0.35), 0.9, rnd(-0.35, 0.35)), life: 1.2, size: 0.2 }); }
    },
  }];
  if (inside || !owned) {
    startStory(beats, () => { putAway(); player.toFree(0.2); pipSay(inside ? 'No horse can hear us in here.' : 'What a lovely tune!', 'tune', 6); });
    G.cine.freeze = true;
    return;
  }
  // it comes from open ground out in front, gallops in, and pulls up beside you
  let from = null;
  for (const [a, d] of [[0.55, 26], [-0.55, 26], [1.3, 22], [-1.3, 22], [0, 18], [Math.PI * 0.8, 20], [-Math.PI * 0.8, 20]]) {
    const dir = F0.clone().applyAxisAngle(V(0, 1, 0), a), p = player.pos.clone().addScaledVector(dir, d);
    if (world.terrain(p.x, p.z) > 0.4 && Math.abs(world.terrain(p.x, p.z) - player.pos.y) < 6) { from = p; break; }
  }
  if (!from) from = player.pos.clone().addScaledVector(F0, 10);
  const stop = player.pos.clone().addScaledVector(side, 2.5).addScaledVector(F0, 0.8);
  if (wing) from.addScaledVector(F0, 6).y = player.pos.y + 13;   // (the winged horse comes down out of the sky)
  const yaw = Math.atan2(stop.x - from.x, stop.z - from.z), dist = from.distanceTo(stop), dur = wing ? 3.2 : Math.max(1.8, dist / 9);
  beats.push({
    enter: () => { putAway(); player.clearLayers(0.2); steed.landedFx = false; steed.place(wing ? from.clone() : from.clone().setY(player.pos.y + 2), yaw); if (wing) steed.pos.copy(from); sfx(wing ? 'wingbeat' : 'snort', { rate: 0.9 }); },
    until: (t) => t > dur,
    tick: (dt, t) => {
      const k = Math.min(1, t / dur), e = 1 - (1 - k) ** 2, p = from.clone().lerp(stop, e);
      const gy = world.ground(p.x, p.z, Math.max(steed.pos.y, p.y) + 1.5);
      if (wing) {   // a long glide down, a flare of the wings, the legs come down for the landing
        p.y = gy + (1 - e) * (from.y - stop.y) * (1 - k * 0.3);
        steed.pos.copy(p); steed.yaw = yaw; steed.sync();
        const fl = k < 0.82 ? 1 : 1 - (k - 0.82) / 0.18, beat = k > 0.7 && k < 0.88 ? ((k - 0.7) / 0.18) * 0.58 : null;
        steed.m.animate(dt, 0, G.time, { fly: fl, beat });
        if (k > 0.86 && !steed.landedFx) { steed.landedFx = true; sfx('wingbeat', { vol: 1.1 }); sfx('land', { rate: 0.7 }); fx.dust(stop.clone(), 16, 0xd8d8e8); fx.ring(stop.clone().add(V(0, 0.1, 0)), 0xe8ecff, 3.4, 0.5); }
      } else {
        p.y = gy;
        steed.pos.copy(p); steed.yaw = yaw; steed.sync();
        steed.m.animate(dt, (2 * dist * (1 - k)) / dur, G.time, {});
        if (Math.random() < dt * 10) fx.dust(steed.pos.clone(), 1);
      }
      player.faceTo(steed.pos.x, steed.pos.z, 5, dt);
      const toH = steed.pos.clone().sub(player.pos).setY(0).normalize();
      shot(player.pos.clone().addScaledVector(toH, -2.6).addScaledVector(V(toH.z, 0, -toH.x), 1.2).add(V(0, 1.6, 0)), steed.pos.clone().lerp(player.pos, 0.25).add(V(0, 0.9, 0)), dt, 3);
    },
  }, {
    enter: () => { sfx('snort', { rate: 1.25, vol: 1.2 }); fx.dust(steed.pos.clone(), 12); fx.shake = Math.max(fx.shake, 0.3); },
    until: (t) => t > 1.35,
    tick: (dt, t) => {
      steed.m.animate(dt, 0, G.time, { rear: Math.sin(Math.min(1, t / 1.15) * Math.PI) });
      steed.sync();
      const mid = steed.pos.clone().lerp(player.pos, 0.5), sd = V(Math.cos(steed.yaw), 0, -Math.sin(steed.yaw));
      shot(mid.clone().addScaledVector(sd, 4.2).add(V(0, 1.3, 0)), mid.clone().add(V(0, 0.9, 0)), dt, 3);
    },
  });
  startStory(beats, () => {
    putAway(); steed.mount(player);
    if (G.sendAway && G.sendAway !== steed) { G.sendAway.awayT = 3.5; G.sendAway.awayDir = G.sendAway.pos.clone().sub(player.pos).setY(0).normalize(); }   // the other one off it goes
    G.sendAway = null;
  });
  G.cine.freeze = true;
}
function closeWheel() {
  const it = ITEMS()[G.wheel.sel];
  if (it?.off) { /* (greyed out here) */ }
  else if (it?.jar) holdJar(it.idx);
  else if (it?.call && ocarinaBlocked()) { sfx('deny', { vol: 0.5 }); pipSay(...ocarinaBlocked()); }
  else if (it?.call) setTimeout(() => playOcarina(it.call), 0);
  else if (it && !it.locked && it.key !== player.item) { player.setItem(it.key); hud.item(it.key); sfx('wheel', { rate: 1.25 }); }
  G.wheel = null;
  hud.wheel(false);
}

function afterSword() { startGharn(); }

ctx.stealShield = stealShield;
ctx.returnShield = returnShield;
ctx.drawSword = drawSword;

// ---------------------------------------------------------------- the keep (dungeon.js)
// underground: a grotto, or Tilda's Fish Grotto
function under() { return !!G.inGrotto || !!G.inIce; }
function showOutdoors(on) {
  world.group.visible = on;
  castle.group.visible = on && castle.progress > 0;
  castle.rift.visible = on && castle.progress > 0;
  sky.visible = on || G.inSky || !!G.summit;
  for (const n of npcs.list) n.root.visible = on;
  keep.group.visible = !on && !G.inSky && !under();
  for (const m of MOUNTS) m.root.visible = m.blob.visible = on && m.owned;
  skyBase.group.visible = !on && !!G.inSky;
  isle.place(on);
}

// HERO 1 leads the party in and out of places: a guest's own way in or out says so, and they go when HERO 1 does
function led() { if (!coop.follower()) return false; sfx('deny', { vol: 0.5 }); pipSay('HERO 1 leads the way in and out. We go when they do!', 'coopled', 4); return true; }
function enterKeep() {
  if (led()) return;
  dun = keep;
  dungeonPots(keep, false);
  hud.keys(keep.keys, keep.bossKey);
  G.inKeep = true;
  keep.active = true;
  showOutdoors(false);
  hud.flash('flash', 0.8);
  player.spawn(keep.entry, 0);
  player.toFree(0.1);
  rig.yaw = Math.PI; rig.snap = true;
  G.checkpoint = keep.entry.clone();
  hud.banner('THE HIVE KEEP', ''); pipSay('Gharn\'s in here somewhere. Let\'s find him!', 'findgharn');
  hud.prompt('');
  sfx('door');
  audio.music('keep', 2);
}

// clay pots in the halls (like the treehouse's): two in the far corners of each room. What's in them answers the room:
// magic where fire arrows or the sky base's magic are wanted, hearts where the fighting is
function dungeonPots(d, sky) {
  if (d.potsDone) return;
  d.potsDone = true;
  for (const r of d.rooms) {
    const magic = sky ? r.i % 2 === 0 : /torch|crystal|eye|ghost|throne/.test(r.type);
    const far = (r.hl ?? r.h) - 1.2;
    for (const u of [-(r.h - 1.2), r.h - 1.2]) {
      const p = d.L(r, u, far), g = world.ground(p.x, p.z, d.Y + 1.5);
      if (Math.abs(g - d.Y) > 0.6) continue;   // (a pit or a ledge there)
      world.addPot(p.x, g, p.z, 1.1, magic && u > 0 ? 'magic' : 'heart', d.group || scene);
    }
  }
}
// a few gnarled stumps about Mossgrove (the kind the boar rams), and blue-gem pots round the Sunscar shrine
{
  let r = (seed * 2654435761) >>> 0;
  const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
  const geo = new THREE.LatheGeometry([[1.45, 0], [1.15, 0.25], [0.95, 0.7], [0.88, 1.4], [0.92, 2.1], [0.82, 2.45], [0.5, 2.55], [0.0, 2.5]].map(([a, b]) => new THREE.Vector2(a * 0.8, b * 0.8)), 8);
  const mat = ps1Mat({ map: T.bark, color: 0xc8b8a8 }), c0 = world.centers[0], s0 = world.shrines[0];
  for (let k = 0, n = 0; k < 200 && n < 8; k++) {
    const a = c0 + (rnd() - 0.5) * 1.6, rr = 70 + rnd() * 160, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (world.region(x, z).idx !== 0 || world.pathDist(x, z) < 6 || world.riverAt(x, z).d < 12 || Math.hypot(x - s0.x, z - s0.z) < 24) continue;
    const g = world.terrain(x, z);
    if (g < 1.5 || Math.abs(world.terrain(x + 2, z) - g) + Math.abs(world.terrain(x, z + 2) - g) > 1.2) continue;
    const m = new THREE.Mesh(geo, mat); m.position.set(x, g - 0.1, z); m.rotation.y = rnd() * 6; world.group.add(m);
    world.addMesh(m, { mat: 'wood' });
    n++;
  }
  const s1 = world.shrines[1];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.4, x = s1.x + Math.cos(a) * 7.2, z = s1.z + Math.sin(a) * 7.2;
    world.addPot(x, world.ground(x, z, s1.y + 3), z, 1.15, 'blue');
  }
}
function leaveKeep() {
  grunts.clear(); for (const r of keep.rooms) r.grunts = false;
  hud.keys(0, false);
  G.inKeep = false;
  keep.active = false;
  keep.climb = null;
  showOutdoors(true);
  drawKeepMap();
  hud.compass([{ on: false }, { on: false }, { on: false }, { on: false }]);
  audio.music(G.bossDone && !G.won ? 'storm' : 'overworld', 2);
  hud.flash('flash', 0.8);
  const p = castle.at(0, 24);
  player.spawn(p, castle.yaw);
  rig.yaw = castle.yaw + Math.PI; rig.snap = true;
  G.checkpoint = p.clone();
  camera.up.set(0, 1, 0);
  sfx('door');
}

// ---------------------------------------------------------------- money, jars, stinkers and Ollo's carpet
const purseCap = () => G.purse || 999;   // (999; Kib's big gem bag 1999; the giant one 4999)
function setCoins(n) { G.coins = Math.max(0, Math.min(purseCap(), n)); hud.coins(G.coins); }
function purseWide() { hud.cap = purseCap(); hud.coinN = null; hud.coins(G.coins); }   // (the wallet's places follow the bag)
G.coins = 0; G.jars = []; G.jarsBought = 0;
hud.coins(0); hud.jars([]);
// a stinker: the title's swirl, small, steaming; scoop it into an empty jar, sell it to Ollo
const poopTpl = titleGltf.scene.getObjectByName('Title_Swirl').clone(true);
ps1ify(poopTpl);
{ const bb = new THREE.Box3().setFromObject(poopTpl), h = bb.max.y - bb.min.y || 1; poopTpl.scale.multiplyScalar(0.34 / h); poopTpl.position.y = -bb.min.y * 0.34 / h; }
const poops = [];
// how: 'found' (out of the grass: the splat) or 'horse' (a horse made it: its own sound). Either way one of the two
// stinker stings (stinkfind1 / 2, an even chance)
function spawnPoop(p, how = 'found') {
  const g = new THREE.Group();
  g.add(poopTpl.clone(true));
  g.position.set(p.x, world.ground(p.x, p.z, p.y + 1), p.z);
  g.rotation.y = Math.random() * Math.PI * 2;
  scene.add(g);
  const pp = { g, t: Math.random() * 5, armed: how !== 'horse' };   // (a horse's own: live once you've gone a way off; one your sword turns up: live at once)
  poops.push(pp);
  stinkSound(how, g.position);
  return pp;
}
function stinkSound(how, at = null) {   // (from the stinker: a race horse's, way off, is a faint plop)
  if (how === 'horse') { sfx('horsepoop', { at, vary: 0.03 }); setTimeout(() => sfx('stinkfind', { at }), 260); }
  else { sfx('splat', { at, rate: 1.3, vol: 0.5 }); sfx('stinkfind', { at }); }
}
// fed three mouthfuls of hay from the saddle, a horse may leave a stinker behind it (an even chance, you still on its
// back); no roll again till you've scooped that one up. Pip has a word about it
const HORSE_POOP = ['Clean that up, hero! Ollo will want it.', 'I don\'t know what Ollo does with them all, but he loves stinkers.',
  'Another one! Scoop it before somebody steps in it.'];
function horseFed(h) {
  h.fed = (h.fed || 0) + 1;
  if (h.fed < 3 || (h.poop && poops.includes(h.poop))) return;   // (its last one still lies there: no roll)
  h.fed = 0;
  if (Math.random() >= (G.poopOdds ?? 0.5)) return;   // (G.poopOdds: tests only, never saved)
  setTimeout(() => {
    if (!h.riding) return;
    h.poop = spawnPoop(h.pos.clone().addScaledVector(V(Math.sin(h.yaw), 0, Math.cos(h.yaw)), -1.5), 'horse');
    G.horsePoops = (G.horsePoops || 0) + 1;
    pipSay(G.horsePoops === 1 ? 'Ew! Your horse left a stinker. Scoop it up for Ollo!' : HORSE_POOP[Math.floor(Math.random() * HORSE_POOP.length)], 'horsepoop', 20);
  }, 1300);
}
window.__game.enterGharn = (inside) => enterGharn(inside); window.__game.bangs = () => [...npcs.list].filter((n) => !n.puppet && !n.f.noTalk).map((n) => [n.f.name, newsOf(n), n.f.key]).filter(([, b, k]) => b && G.heard[k] !== b).map(([a, b]) => [a, b]); window.__game.shopList = () => shopItems().map((i) => i.t.replace(/&middot;/g, '·')).filter((t) => t !== 'LEAVE'); window.__game.blackHorse = blackHorse; window.__game.postGame = () => postGame(); window.__game.setCoins = (n) => setCoins(n); window.__game.openShop = () => openShop(); window.__game.makeJar = (k) => makeJar(k); window.__game.olloF = () => OLLO_JARS.f; window.__game.crewSlots = () => CREW.slots; window.__game.olloKey = () => OLLO_KEY; window.__game.spawnPoop = spawnPoop; window.__game.dropGems = (p, n) => dropGems(p, n); window.__game.pickups = pickups;   // (debug)
// a glass jar with something in it, for holding up and for the carpet
const glassMat = ps1Mat({ color: 0xcfe4ff, transparent: true, opacity: 0.45, emissive: true, fog: true }), corkMat = ps1Mat({ color: 0xc89a5a });
const fillMat = { potion: ps1Mat({ color: 0xb040ff, emissive: true }), poop: ps1Mat({ color: 0x6a3c18 }), fish: ps1Mat({ map: T.water, color: 0x8ad0ff, transparent: true, opacity: 0.7, emissive: true }) };
const JAR_SIZE = 1.7;   // every jar in the game, in a hand or on Ollo's carpet: one size
// what's in a jar fills the inside of the glass and stays in it: the water or the potion a flat-topped body inside the
// walls (same seven sides, lined up, so no corner pokes through), the fish and the stinker sized to the belly and on the axis
const jarFillGeo = new THREE.LatheGeometry([[0, 0.012], [0.075, 0.014], [0.096, 0.07], [0.088, 0.118], [0, 0.118]].map(([r, y]) => new THREE.Vector2(r, y)), 7);
function inJar(o, y) {   // (on the jar's axis, its bottom at y: a model's own pivot may be off to one side)
  o.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(o, true), c = bb.getCenter(V(0, 0, 0));
  o.position.x -= c.x; o.position.z -= c.z; o.position.y += y - bb.min.y;
  return o;
}
// burlap: a little woven weave, PS1-sized
const burlapTex = (() => {
  const w = 16, d = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, over = ((x >> 1) + (y >> 1)) % 2 === 0, f = (over ? 1 : 0.78) * (0.9 + 0.1 * Math.sin(x * 7.1 + y * 3.3)) * (x % 2 && y % 2 ? 0.9 : 1);
    d[i] = 172 * f; d[i + 1] = 126 * f; d[i + 2] = 74 * f; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, w, w, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
})();
// a gem sack: burlap gathered at a rope-tied neck, gems at its mouth, a green gem sewn on the front
function makeGemSack(big = false) {
  const g = new THREE.Group(), cloth = ps1Mat({ map: burlapTex, color: big ? 0xe0bc90 : 0xc8a078 }), rope = ps1Mat({ color: 0x7a5a34 });
  const prof = [[0.001, 0], [0.12, 0.006], [0.175, 0.04], [0.195, 0.1], [0.185, 0.17], [0.135, 0.23], [0.065, 0.27], [0.052, 0.29], [0.08, 0.33], [0.1, 0.36], [0.06, 0.372]].map(([r, h]) => new THREE.Vector2(r * (big ? 1.18 : 1), h * (big ? 1.12 : 1)));
  const lg = new THREE.LatheGeometry(prof, 9), uv = lg.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 3, uv.getY(k) * 2);
  g.add(new THREE.Mesh(lg, cloth));
  const ny = 0.285 * (big ? 1.12 : 1);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 4, 9), rope); tie.rotation.x = Math.PI / 2; tie.position.y = ny; g.add(tie);
  for (const sd of [-1, 1]) { const end = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.09, 4), rope); end.position.set(sd * 0.03, ny - 0.04, 0.065); end.rotation.z = sd * 0.5; g.add(end); }
  for (const [x, z, v] of [[0.03, 0.012, 20], [-0.035, 0.02, 5], [0.0, -0.035, 1], ...(big ? [[0.045, -0.03, 20], [-0.02, -0.01, 5]] : [])]) {
    const gm = XT.Gem.clone(); gm.traverse((o) => { if (o.isMesh) o.material = gemMat[v]; }); gm.scale.setScalar(0.32); gm.position.set(x, 0.36 * (big ? 1.12 : 1), z); g.add(gm);
  }
  const badge = XT.Gem.clone(); badge.traverse((o) => { if (o.isMesh) o.material = gemMat[1]; }); badge.scale.setScalar(0.5); badge.position.set(0, 0.14, 0.19 * (big ? 1.18 : 1)); badge.rotation.x = Math.PI / 2; g.add(badge);
  g.userData.holdScale = 1.45;
  return g;
}
const propOf = (src, sc) => { const m = src.clone(true); m.userData.holdScale = sc; m.visible = true; m.traverse((o) => { o.visible = true; }); return m; };
function makeJar(kind) {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(jarGeo, glassMat);
  glass.renderOrder = 4;
  g.add(glass);
  if (kind === 'poop') { const sw = poopTpl.clone(true); sw.scale.multiplyScalar(0.33); g.add(inJar(sw, 0.016)); }   // a little swirl on the bottom of the glass
  else if (kind === 'pixie') { const f = makeFairy(T, FAIRY_TINTS[0]); f.scale.setScalar(0.5); f.position.y = 0.088; g.add(f); g.userData.fairy = f; }   // (round and round in the glass: jarLife)
  else if (fillMat[kind]) { const f = new THREE.Mesh(jarFillGeo, fillMat[kind]); g.add(f); g.userData.fill = f; }
  if (kind === 'fish') {   // a fish in its water, turning slow circles on the axis
    const swim = new THREE.Group(), f = XT.Fish.clone();
    f.scale.setScalar(0.36); f.rotation.y = Math.PI / 2;
    swim.add(inJar(f, 0.036)); g.add(swim);
    g.userData.swim = swim;
    f.traverse((o) => { if (o.name === 'Extra_FishTail') g.userData.tail = o; });
  }
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.05, 6), corkMat);
  cork.position.y = 0.245;
  g.add(cork);
  g.userData.cork = cork;
  return g;
}
// the jars as pictures for the item wheel: each kind rendered once, in 3D, with what's inside
{
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(72, 72); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(0x000000, 0);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.05, 10);
  cam.position.set(0, 0.24, 0.7); cam.lookAt(0, 0.13, 0);
  const snap = U.uSnap.value, sun = U.uSunCol.value.clone(), amb = U.uAmb.value.clone();
  U.uSnap.value = 0; U.uSunCol.value.setRGB(1, 0.97, 0.9); U.uAmb.value.setRGB(0.55, 0.58, 0.65);
  hud.jarIcons = {};
  for (const k of ['empty', 'potion', 'poop', 'fish', 'pixie']) {
    const j = makeJar(k);
    j.rotation.y = 0.6;
    sc.add(j);
    r.render(sc, cam);
    hud.jarIcons[k] = r.domElement.toDataURL();
    sc.remove(j);
  }
  // the gem and the keys, fitted to the frame at a good angle (the purse and the key row use them)
  const fit = (obj, rx, ry, rz, size = 72) => {
    r.setSize(size, size);
    const g = new THREE.Group(), o = obj.clone();
    g.add(o);
    o.rotation.set(rx, ry, rz);
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(g, true), c = bb.getCenter(V(0, 0, 0)), sz = bb.getSize(V(0, 0, 0));
    o.position.sub(c);
    sc.add(g);
    const fcam = new THREE.PerspectiveCamera(24, 1, 0.01, 50), d = Math.max(sz.x, sz.y) / (2 * Math.tan(THREE.MathUtils.degToRad(12))) * 1.04;
    fcam.position.set(0, 0, d + sz.z * 0.5); fcam.lookAt(0, 0, 0);
    r.render(sc, fcam);
    const url = r.domElement.toDataURL();
    sc.remove(g);
    return url;
  };
  // the wallet's gem in each colour (hud.coins picks one by how full it is)
  const gemIcon = (v) => { const gm = XT.Gem.clone(); gm.traverse((o) => { if (o.isMesh) o.material = gemMat[v]; }); return fit(gm, 0.28, 0.35, 0, 64); };
  const gems = { green: gemIcon(1), blue: gemIcon(5), red: gemIcon(20), purple: gemIcon(50), yellow: gemIcon(100) };
  hud.icons = { gem: gems.green, gems, key: fit(keep.tpl.Key, 0, 0.5, 0.75), bossKey: fit(XT.BossKey, 0.15, 0.45, 0.6) };
  { const hv = steed.root.visible; steed.root.visible = true; hud.icons.horse = fit(steed.root, 0.1, -0.9, 0, 72); steed.root.visible = hv; }
  hud.icons.ocarina = fit(XT.Ocarina, 0.55, 0.5, 0.25, 72);
  if (XT.OcarinaGold) hud.icons.ocarinaGold = fit(XT.OcarinaGold, 0.55, 0.5, 0.25, 72);
  hud.icons.carrot = fit(XT.Carrot, 0, 0, -Math.PI / 4, 48);
  hud.icons.bow = fit(rider.bow, 0.2, 1.2, 0.5, 72);   // (the item slot's bow: drawn from the model in your hands)
  { const hv = pegasus.root.visible; pegasus.root.visible = true; hud.icons.pegasus = fit(pegasus.root, 0.1, -0.9, 0, 72); pegasus.root.visible = hv; }
  for (const [k, m] of [['horse', steed], ['pegasus', pegasus], ['black', blackHorse]]) {   // (side on, big: the touch USE button by a horse)
    const hv = m.root.visible; m.root.visible = true; hud.icons[k + 'Side'] = fit(m.root, 0.04, -Math.PI / 2 + 0.18, 0, 128); m.root.visible = hv;
  }
  U.uSnap.value = snap; U.uSunCol.value.copy(sun); U.uAmb.value.copy(amb);
  r.dispose(); r.forceContextLoss?.();
}
// the float boots: the hero's own boots made magic. Worn, they are the plain boots' own shape (toe box, sole, cuff), in
// the shield's blue, the cuffs gold, the soles the shield's silver, with the old chest pair's little wings at the heels and
// its gem on the toe. The chest's pair and the held-up pair are the same boots (cut out of the hero's mesh): one model
const bootParts = [], plainBoots = [];
{
  let sk = null;
  player.model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; });
  const src = skyTpl.Boots;
  // a copy of a mesh's triangles that pass `want(centroid)`, every attribute carried over (the skin weights too)
  const keepTris = (geo, want) => {
    const g = geo.index ? geo.toNonIndexed() : geo, pos = g.attributes.position, keep = [], c = V(0, 0, 0);
    for (let t = 0; t < pos.count / 3; t++) {
      c.set(0, 0, 0);
      for (let v = 0; v < 3; v++) c.add(V(pos.getX(3 * t + v), pos.getY(3 * t + v), pos.getZ(3 * t + v)));
      if (want(c.multiplyScalar(1 / 3))) keep.push(t);
    }
    const out = new THREE.BufferGeometry(), get = ['getX', 'getY', 'getZ', 'getW'];
    for (const [k, at] of Object.entries(g.attributes)) {
      const n = at.itemSize, arr = new (at.array.constructor === Float32Array ? Float32Array : at.array.constructor)(keep.length * 3 * n);
      keep.forEach((t, q) => { for (let v = 0; v < 3; v++) for (let i = 0; i < n; i++) arr[(q * 3 + v) * n + i] = at[get[i]](t * 3 + v); });
      out.setAttribute(k, new THREE.BufferAttribute(arr, n, at.normalized));
    }
    return out;
  };
  // recoloured: the texture made grey (its scuffs softened, so a strong tint can't blow them out to white) and tinted to
  // `hex` on average where the mesh's UVs fall (the PS1 shader is gamma space: a tint is a straight ratio)
  const greys = new Map();
  const greyOf = (tex) => {
    if (greys.has(tex)) return greys.get(tex);
    const im = tex.image, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0);
    const id = cx.getImageData(0, 0, im.width, im.height), d = id.data;
    let mean = 0;
    for (let k = 0; k < d.length; k += 4) mean += (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11) / (d.length / 4);
    for (let k = 0; k < d.length; k += 4) { const l = d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11, v = mean + (l - mean) * 0.45; d[k] = d[k + 1] = d[k + 2] = v; }
    cx.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    Object.assign(t, { flipY: tex.flipY, wrapS: tex.wrapS, wrapT: tex.wrapT, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace });
    const out = { t, d, w: im.width, h: im.height };
    greys.set(tex, out);
    return out;
  };
  const tinted = (m, geo, hex) => {
    const y = m.clone(); y.name = m.name + ' Float';
    const want = new THREE.Color(hex), tex = m.uniforms?.tMap?.value, uv = geo.attributes.uv;
    if (!tex?.image?.width || !uv?.count) { y.uniforms.uColor.value.copy(want); return y; }
    const gr = greyOf(tex), w1 = (v) => ((v % 1) + 1) % 1;
    let l = 0;
    for (let i = 0; i < uv.count; i++) {
      const x = Math.min(gr.w - 1, Math.floor(w1(uv.getX(i)) * gr.w)), yy = Math.min(gr.h - 1, Math.floor(w1(tex.flipY ? 1 - uv.getY(i) : uv.getY(i)) * gr.h));
      l += gr.d[(yy * gr.w + x) * 4] / 255;
    }
    l = Math.max(0.05, l / uv.count);
    y.uniforms.tMap.value = gr.t;
    y.uniforms.uColor.value.setRGB(want.r / l, want.g / l, want.b / l);
    return y;
  };
  // the left boot mirrored into the right one (the same wear on both, like a pair): x flipped, the winding turned back,
  // the skin weights moved to the right side's bones
  const swapLR = sk ? sk.skeleton.bones.map((b, i) => { const n = b.name.replace(/L$/, '#').replace(/R$/, 'L').replace(/#$/, 'R'); const j = sk.skeleton.bones.findIndex((x) => x.name === n); return j < 0 ? i : j; }) : [];
  const mirrorGeo = (geo) => {
    const out = geo.clone(), pos = out.attributes.position, nor = out.attributes.normal, si = out.attributes.skinIndex;
    for (let i = 0; i < pos.count; i++) {
      pos.array[i * 3] *= -1;
      if (nor) nor.array[i * 3] *= -1;
      if (si) for (let c = 0; c < 4; c++) si.array[i * 4 + c] = swapLR[si.array[i * 4 + c]] ?? si.array[i * 4 + c];
    }
    for (const at of Object.values(out.attributes)) {
      const n = at.itemSize, ar = at.array;
      for (let t = 0; t < at.count / 3; t++) { const i1 = (3 * t + 1) * n, i2 = (3 * t + 2) * n; for (let c = 0; c < n; c++) { const tmp = ar[i1 + c]; ar[i1 + c] = ar[i2 + c]; ar[i2 + c] = tmp; } }
    }
    return out;
  };
  // a triangle's highest point (for the sole: whole triangles of the bottom band, never a sawtooth across it)
  const topY = (geo, t) => { const p = geo.attributes.position; return Math.max(p.getY(3 * t), p.getY(3 * t + 1), p.getY(3 * t + 2)); };
  if (sk && src) {
    let floor = 0;
    player.model.traverse((o) => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); floor = Math.min(floor, o.geometry.boundingBox.min.y); } });
    // the plain boots: the fur cuffs (a mesh of their own) and the leather below the cuff (cut out of its mesh)
    const parts = [], plainBox = { 1: new THREE.Box3(), [-1]: new THREE.Box3() };
    const boxIn = (geo) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); plainBox[x >= 0 ? 1 : -1].expandByPoint(V(x, p.getY(i), p.getZ(i))); } };
    const twoOf = (geo) => { const l = keepTris(geo, (c) => c.x >= 0); return [l, mirrorGeo(l)]; };   // (the +x boot, and its mirror)
    player.model.traverse((o) => {
      if (!o.isSkinnedMesh || o.name === 'FloatBoots') return;
      const bb = o.geometry.boundingBox, whole = bb.max.y < floor + 0.32, ground = bb.min.y < floor + 0.05;
      if (!whole && !ground) return;
      const low = (c) => whole || c.y <= floor + 0.27, m0 = [].concat(o.material)[0];
      plainBoots.push({ m: o, full: o.geometry, cut: whole ? null : keepTris(o.geometry, (c) => !low(c)) });
      const add = (geo, hex) => { const mat = tinted(m0, geo, hex); for (const g of twoOf(geo)) { parts.push({ geo: g, mat }); boxIn(g); } };
      if (whole) { add(o.geometry, 0xe6ad2e); return; }   // (the fur cuffs: gold)
      // the sole: the bottom band of the boot, whole triangles up to the first ring above the ground
      const lowGeo = keepTris(o.geometry, (c) => low(c)), p = lowGeo.attributes.position, ys = [];
      for (let i = 0; i < p.count; i++) if (p.getY(i) > floor + 0.004) ys.push(p.getY(i));
      const ring = Math.min(floor + 0.08, ...ys) + 0.003;
      let t = -1;
      const sole = keepTris(lowGeo, () => (t++, topY(lowGeo, t) <= ring));
      t = -1;
      const upper = keepTris(lowGeo, () => (t++, topY(lowGeo, t) > ring));
      add(upper, 0x2b3c9b);
      if (sole.attributes.position.count) add(sole, 0xbdc2cc);
    });
    // worn: those same triangles, on the same skeleton, in the new colours (shown while the plain ones are cut away)
    for (const p of parts) {
      const m = new THREE.SkinnedMesh(p.geo, p.mat);
      m.frustumCulled = false; m.name = 'FloatBoots';
      m.position.copy(sk.position); m.quaternion.copy(sk.quaternion); m.scale.copy(sk.scale);
      sk.parent.add(m);
      m.bind(sk.skeleton, sk.bindMatrix);
      m.visible = false;
      bootParts.push(m);
    }
    // the old pair's wings and gem, each side fitted from its boot's box to the plain boot's (the wings a little smaller)
    const deco = [], oldBox = { 1: new THREE.Box3(), [-1]: new THREE.Box3() };
    src.traverse((o) => {
      if (!o.isMesh) return;
      const n = [].concat(o.material)[0]?.name || '';
      for (const sg of [1, -1]) {
        const hg = keepTris(o.geometry, (c) => Math.sign(c.x) === sg);
        if (/Feather/.test(n)) { hg.translate(-sg * 0.19, -0.22, 0.05).scale(0.62, 0.62, 0.62).translate(sg * 0.19, 0.22, -0.05); deco.push({ sg, geo: hg, mat: o.material }); }
        else { hg.computeBoundingBox(); oldBox[sg].union(hg.boundingBox); if (/Gem/.test(n)) deco.push({ sg, geo: hg, mat: o.material }); }
      }
    });
    const fitM = (from, to) => { const a = from.getSize(V(0, 0, 0)), b = to.getSize(V(0, 0, 0)); return new THREE.Matrix4().makeTranslation(to.min.x, to.min.y, to.min.z).multiply(new THREE.Matrix4().makeScale(b.x / a.x, b.y / a.y, b.z / a.z)).multiply(new THREE.Matrix4().makeTranslation(-from.min.x, -from.min.y, -from.min.z)); };
    for (const sd of ['L', 'R']) {
      const foot = player.bone('foot' + sd), bi = sk.skeleton.bones.indexOf(foot);
      if (bi < 0) continue;
      const toBone = sk.skeleton.boneInverses[bi].clone().multiply(sk.bindMatrix);   // mesh space -> the foot's own
      const sg = Math.sign(V(0, 0, 0).applyMatrix4(toBone.clone().invert()).x) || 1, g = new THREE.Group();
      for (const d of deco) if (d.sg === sg) g.add(new THREE.Mesh(d.geo, d.mat));
      g.matrixAutoUpdate = false;
      g.matrix.copy(toBone).multiply(fitM(oldBox[sg], plainBox[sg]));
      foot.add(g);
      g.visible = false;
      bootParts.push(g);
    }
    // the chest's pair and the held-up pair: the same boots standing side by side, sized to the old pair's box. Each
    // side's wings and gem go where that side's boot went
    const pair = new THREE.Group(), all = plainBox[1].clone().union(plainBox[-1]), oldAll = oldBox[1].clone().union(oldBox[-1]);
    const toOld = fitM(all, oldAll);
    pair.name = src.name;
    for (const p of parts) { const m = new THREE.Mesh(p.geo, p.mat); m.matrixAutoUpdate = false; m.matrix.copy(toOld); pair.add(m); }
    for (const d of deco) { const m = new THREE.Mesh(d.geo, d.mat); m.matrixAutoUpdate = false; m.matrix.copy(toOld).multiply(fitM(oldBox[d.sg], plainBox[d.sg])); pair.add(m); }
    skyTpl.Boots = pair;
  }
}
function updateBootsLook() {
  const on = !!G.hasBoots && G.bootsOn !== false && !player.dead;
  for (const g of bootParts) g.visible = on;
  if (G.bootsLook === on) return;
  G.bootsLook = on;
  for (const b of plainBoots) { if (b.cut) b.m.geometry = on ? b.cut : b.full; else b.m.visible = !on; }
}
// in water underfoot? (the grotto ponds, the fountain's pool and basin, the river, the lake, the shallows)
function inWater(p = player.pos) {
  const r = G.inGrotto;
  if (r) {
    if (r.puddle) return Math.hypot(p.x - r.puddle.x, p.z - r.puddle.z) < r.pondR - 0.2;
    if (r.fountain) { const d = Math.hypot(p.x - r.C.x, p.z - r.C.z); return d < (r.poolR || 0) - 0.1 || (d < 1.85 && p.y < r.C.y + 0.4) || (d < 0.85 && p.y > r.C.y + 1.3); }
    return false;
  }
  return !G.inKeep && !G.inSky && !G.inGharn && !G.inJail && !G.summit && p.y < 300 && world.terrain(p.x, p.z) < -0.05 && p.y < 0.6;
}
// the water's surface where p wades (the sea and the river at 0; a grotto's pond; the fountain's pool, basin, bowl)
function waterY(p = player.pos) {
  const r = G.inGrotto;
  if (r?.puddle) return r.C.y + 0.2;
  if (r?.fountain) { const d = Math.hypot(p.x - r.C.x, p.z - r.C.z); return d < 0.85 && p.y > r.C.y + 1.3 ? r.C.y + 1.63 : d < 1.85 ? r.C.y + 0.48 : r.C.y + 0.15; }
  return 0;
}
// what's underfoot that shows: water (splashes, rings), snow, sand (a puff); nothing on grass, stone or a floor
function underfoot(p = player.pos) {
  if (inWater(p)) return { k: 'water', y: waterY(p) };
  if (G.inKeep || G.inGrotto || G.inSky || G.inGharn || G.inJail || G.summit || G.inIce || G.voyage || p.y > 300) return null;
  const k = world.groundKind(p.x, p.z), y = world.terrain(p.x, p.z);
  return (k === 'snow' || k === 'sand') && Math.abs(p.y - y) < 0.6 ? { k, y } : null;
}
const PUFF = { snow: 0xf2f6ff, sand: 0xe6cf98 };
function surfFx(power = 1, dir = null, at = player.pos) {
  const u = underfoot(at);
  if (!u) return null;
  if (u.k === 'water') fx.splash(V(at.x, u.y, at.z), u.y, power, dir);
  else fx.puff(V(at.x, u.y, at.z), PUFF[u.k], power * 0.8, dir);
  return u.k;
}
// wading: rings round the legs standing still, a wake moving; a jump's take-off throws some up too
const WADE = { t: 0, up: true };
function wadeTick(dt) {
  const rm = riding();
  if (rm && !rm.flying && (rm.speed || 0) > 1.5 && (WADE.h = (WADE.h || 0) - dt) <= 0) {   // (hooves: splashes through a river, puffs over snow and sand)
    WADE.h = Math.max(0.09, 0.34 - rm.speed * 0.02);
    const F = V(Math.sin(rm.yaw), 0, Math.cos(rm.yaw)), hoof = rm.pos.clone().addScaledVector(F, rnd(-0.8, 0.8)).addScaledVector(V(F.z, 0, -F.x), rnd(-0.25, 0.25));
    surfFx(0.45 + Math.min(1, rm.speed / 14), null, hoof);
  }
  const grounded = player.grounded && !rm;
  if (WADE.up && !grounded && player.vy > 2 && !player.floating) surfFx(0.75);   // (a jump out of it)
  WADE.up = grounded;
  if (!grounded || !inWater()) return;
  if ((WADE.t -= dt) > 0) return;
  const y = waterY(), sp = player.speed || 0, F = V(Math.sin(player.facing), 0, Math.cos(player.facing));
  if (sp < 0.3) { WADE.t = rnd(0.7, 1.1); fx.ripple(player.pos.x + rnd(-0.1, 0.1), y, player.pos.z + rnd(-0.1, 0.1), rnd(0.8, 1.1), 1.3, 0.3); }
  else { WADE.t = 0.22; const b = player.pos.clone().addScaledVector(F, -0.25); fx.ripple(b.x, y, b.z, 0.6 + sp * 0.06, 0.9, 0.28); }
}
// ---------------------------------------------------------------- fish in Mossgrove's river: they mill about the
// current; a blade or an arrow takes one (a heart), an empty jar catches one
const riverFish = [];
if (world.river) {
  for (let k = 0; k < 9; k++) {
    const i = 8 + Math.floor((k / 9) * 30), [x, z] = world.river[i], [x2, z2] = world.river[i + 1];
    const f = XT.Fish.clone(); f.scale.setScalar(1.8); f.visible = false; scene.add(f);
    let tail = null; f.traverse((o) => { if (o.name === 'Extra_FishTail') tail = o; });
    riverFish.push({ m: f, tail, home: V(x, 0, z), dir: V(x2 - x, 0, z2 - z).normalize(), ph: k * 1.7, caught: false });
  }
}
function updateRiverFish(dt, t) {
  for (const f of riverFish) {
    const near = !G.inKeep && !under() && f.home.distanceTo(player.pos) < 70 && !f.caught;
    f.m.visible = near;
    if (!near) continue;
    const s = Math.sin(t * 0.5 + f.ph), side = V(-f.dir.z, 0, f.dir.x);
    f.m.position.copy(f.home).addScaledVector(f.dir, s * 3).addScaledVector(side, Math.sin(t * 0.9 + f.ph) * 0.8);
    f.m.position.y = Math.min(-0.25, world.terrain(f.m.position.x, f.m.position.z) + 0.25);
    const v = f.dir.clone().multiplyScalar(Math.cos(t * 0.5 + f.ph)).addScaledVector(side, Math.cos(t * 0.9 + f.ph) * 0.4);
    f.m.rotation.y = Math.atan2(v.x, v.z) - Math.PI / 2;
    if (f.tail) f.tail.rotation.y = Math.sin(t * 9 + f.ph) * 0.55;
  }
}
function riverFishStruck(pos, facing, reach) {
  const out = [];
  for (const f of riverFish) {
    if (f.caught || !f.m.visible) continue;
    const dx = f.m.position.x - pos.x, dz = f.m.position.z - pos.z, d = Math.hypot(dx, dz);
    if (d < reach + 0.6 && (d < 0.4 || (dx * Math.sin(facing) + dz * Math.cos(facing)) / d > 0.1)) { f.caught = true; f.m.visible = false; f.back = 60; out.push(f.m.position.clone().add(V(0, 0.6, 0))); }
  }
  return out;
}
// ---------------------------------------------------------------- the "!": a gold mark over whoever has news for you.
// Gone once you've heard it; back when there's more (a new chapter, a quest step, what they asked for in your jars)
G.heard = {};
function newsOf(n) {
  const k = n.f.key, st = npcs.stage(G), cf = cradleFresh(n);
  if (cf) return cf;   // (the Beasts' Cradle, while it's on: the story first)
  // Ollo: the free first jar Oska sends you for, the champion's deal, and after the end the horses the story needs from
  // him (the brown one first, then the winged one in stock): each "!" stays till it's bought
  if (k === 'ollo' && G.chainAt === 'ollo' && !G.chainPrice) return 'chainprice';   // (the square's little drama: Ollo's price first)
  if (k === 'ollo') return G.freeJar && !G.freeJarGot && !olloParasol() ? 'freejar' : G.archeryWon && !G.fortKey && !G.keyDealHeard ? 'deal'
    : G.won && !G.hasHorse ? 'horse' : pegasusForSale() ? 'pegasus' : '';
  // Oska: only his "oi" at Ollo, and only if you haven't met Ollo yet (meet Ollo first and he's named his prices: no free jar)
  if (k === 'prisoner') return G.prisonerFree ? '' : (G.prisonerPotions || 0) >= 3 ? 'chain' : 'weak';
  if (k === 'oska' && G.chainAt === 'ollo' && G.chainPrice) return 'chain';   // (then Oska: OI!)
  if (k === 'oska') return !G.oskaIntro && !G.metOllo ? 'owes' : G.keyQuest >= 2 && !G.tourneyAsk ? 'tourney' : '';
  if (k === 'saffron') return G.tourneyAsk && !G.archeryWon ? 'tourney' : '';
  if (k === 'fern' || k === 'holly') return '';
  if (k === 'bramble') return G.raceAsk && !G.raceWon ? 'race' : '';
  // Tilda and Wren mark only their jobs: Tilda's fish and Wren's fairies once you own a jar, Wren's map
  if (k === 'kit') return !G.kitAsk ? 'crew' : !G.kitDone && (G.jarsBroken || 0) - (G.kitBase || 0) >= (G.kitNeed || 3) ? 'jars' : '';
  if (k === 'kib') return !G.bag1 ? 'bag' : G.blackRaceWon && !G.bag2 ? 'bag2' : '';
  if (k === 'tilda') {
    if (G.jars.length && !G.tildaFish) return 'fish?';
    if (G.tildaFish === 1 && G.jars.includes('fish')) return 'fish!';
    if (G.hasHammer && !G.fishAsk) return 'icefish';   // (her Fish Grotto)
    return '';
  }
  if (k === 'wren') {   // the map and the fairies run side by side: either can be turned in first
    if (!G.hasMap) return 'map';
    if (!G.mapPaid && (G.mapPct || 0) >= 0.97) return 'mapped';
    if (G.jars.length && !G.tildaAsk) return 'fairies?';
    if (G.tildaAsk && G.jars.includes('pixie') && (G.tildaGiven || 0) < FAIRY_ROUND.length) return 'pixie';
    return '';
  }
  if (k === 'kip' && G.swordDrawn && !G.oldSword) return 'oldsword';   // (the old blade: he wants it)
  if (k === 'kip') return !G.oldSword ? '' : G.hasHorse && G.hasPegasus && !G.kipHay ? 'hay' : G.keyQuest >= 2 && G.kipHay && !G.raceAsk ? 'race' : '';   // (all after the old sword's his)   // (just tips; then his ask to mind the brown horse)
  if (k === 'bram' && !G.bossDone) return !G.metBram ? 'sigils' : G.sigilHeld ? 'handin' : '';   // (the sword's tale; sigils to hand in)
  if (k === 'bram') { if (G.toBram) return 'gharn'; if (G.throneDone && !G.skyOpen && !G.won) return 'sky'; if (G.won && !G.fortRevealed) return 'fortress'; if (G.fortDoorSeen && !G.keyQuest) return 'door'; if (G.swordDrawn && G.huntOn && !G.beastsDone && !G.bramHunt) return 'hunt'; }
  if (n.f.lines || k === 'ollo' || G.won) return '';
  return 'st:' + st + (st === 'hunt' && G.beastsDone ? '+' : '');   // (their chapter's lines)
}
const bangs = new Map();
function updateBangs(dt) {
  if (!CREW.built && postGame() && G.oldSword) buildCrew();   // (Kip's crew: once the old sword is his)
  updateOlloKey();
  for (const n of [...npcs.list]) {
    let b = bangs.get(n);
    const news = G.state === 'play' ? newsOf(n) : '', show = !!news && (news.startsWith('cr:') || G.heard[n.f.key] !== news) && n.root.visible && n.pos.distanceTo(player.pos) < 70 && !G.inKeep && !under();
    if (!b && show) { b = XT.Bang.clone(); b.scale.setScalar(1.1); scene.add(b); bangs.set(n, b); }
    if (!b) continue;
    b.visible = show;
    if (show) { b.position.set(n.pos.x, n.pos.y + n.f.h + 0.45 + Math.sin(G.time * 3 + n.pos.x) * 0.06, n.pos.z); b.rotation.y += dt * 2; }
  }
}
// Wren's fairies: one floats round each villager she has given one to (Kip first, round to her)
const FAIRY_ROUND = ['kip', 'bram', 'tilda', 'oska', 'ollo', 'wren'];   // (Wren's fairy quest; saved under the old tildaAsk / tildaGiven keys)
const villFairies = [];
function villageFairies() {
  for (let i = villFairies.length; i < Math.min(G.tildaGiven || 0, FAIRY_ROUND.length); i++) {
    const key = FAIRY_ROUND[i], n = key === 'ollo' ? npcs.merchant : npcs.list.find((x) => x.f.key === key);
    if (!n) continue;
    const f = makeFairy(T, FAIRY_TINTS[i % FAIRY_TINTS.length]);
    f.scale.setScalar(0.55);
    scene.add(f);
    villFairies.push({ n, f, ph: i * 1.3 });
  }
}
function updateVillFairies(t) {
  for (const v of villFairies) {
    const a = t * 1.6 + v.ph;
    v.f.position.set(v.n.pos.x + Math.cos(a) * 0.55, v.n.pos.y + v.n.f.h + 0.35 + Math.sin(t * 3 + v.ph) * 0.1, v.n.pos.z + Math.sin(a) * 0.55);
    v.f.userData.wings?.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
    v.f.lookAt(camera.position);
  }
}
// Wren's map as a thing to hold up: a sheet of parchment on two rods, the island inked on it
function makeMapProp() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#e8d6a6'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = '#6a4a2a'; x.lineWidth = 2; x.beginPath(); x.arc(32, 32, 24, 0, Math.PI * 2); x.stroke();
  ['#5aa04a', '#e0b060', '#bfe8ff'].forEach((col, k) => { x.fillStyle = col; x.beginPath(); x.moveTo(32, 32); x.arc(32, 32, 22, k * 2.09 - 1.6, (k + 1) * 2.09 - 1.6); x.fill(); });
  x.fillStyle = '#c03020'; x.fillRect(30, 30, 4, 4);
  const tex = new THREE.CanvasTexture(c); tex.magFilter = tex.minFilter = THREE.NearestFilter;
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.26), ps1Mat({ map: tex, side: THREE.DoubleSide }));
  sheet.position.y = 0.15;
  g.add(sheet);
  for (const y of [0.02, 0.28]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), ps1Mat({ color: 0x8a5a30 })); r.rotation.z = Math.PI / 2; r.position.y = y; g.add(r); }
  return g;
}
// the hero holds a thing up over his head and the text says what it is
// empty hands for something held up: the sword away, a held item stowed
function readyHands() {
  if (player.armed) player.setArmed(false);
  if (['bow', 'chain', 'hammer', 'jar'].includes(player.item)) { player.stowed = player.item === 'jar' ? null : player.item; player.item = 'sword'; player.aiming = false; hud.item('sword'); }
  if (handJar) handJar.visible = false;
}
function holdUp(kind, title, lines, after, model = null, sub = '') {
  readyHands();
  const jar = model || makeJar(kind);
  G.held = { kind, title, obj: jar };   // (the other heroes see it in your hands: coop.heldOut)
  jar.scale.setScalar(model ? (model.userData.holdScale ?? 2.2) : JAR_SIZE);
  scene.add(jar);
  const hand = player.bone('handL');
  const place = () => { player.model.updateMatrixWorld(true); hand.getWorldPosition(jar.position); jar.position.y += 0.08; jar.rotation.y += 0.03; jar.userData.fairy?.userData.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(G.time * 40) * 0.6); }); };
  let ot = 0;
  // (the side of the hero with nobody standing in the way of the camera)
  const clearOf = (off) => {
    const p = player.pos, a = player.facing + off, c = V(p.x + Math.sin(a) * 2.6, p.y + 1.5, p.z + Math.cos(a) * 2.6), h = p.clone().add(V(0, 1.4, 0)), seg = new THREE.Line3(c, h), q = V(0, 0, 0);
    let m = 9;
    for (const n of npcs.list) if (n.root.visible && n.pos.distanceTo(p) < 6) { seg.closestPointToPoint(n.pos.clone().add(V(0, 1.1, 0)), true, q); m = Math.min(m, q.distanceTo(n.pos.clone().add(V(0, 1.1, 0)))); }
    return m;
  };
  const side = [0.5, -0.5, 1.1, -1.1].reduce((b, o) => (clearOf(b) >= 1.5 ? b : clearOf(o) > clearOf(b) ? o : b), 0.5);
  const near = (dt) => { ot += dt; place(); const p = player.pos, a = player.facing + side; shot(V(p.x + Math.sin(a) * 2.6, p.y + 1.5, p.z + Math.cos(a) * 2.6), p.clone().add(V(0, 1.4, 0)), dt, 4); };
  startStory([
    { enter: () => { player.clearLayers(0.05); player.layer('Raise', { ts: 1, fadeIn: 0.12, keep: true }); hud.banner(title, sub); sfx(kind === 'poop' ? 'scoop' : kind === 'fish' ? 'fish' : kind === 'pixie' ? 'fairy' : kind === 'gems' ? 'gembig' : 'sigil', { vol: 0.8 }); if (kind === 'ocarina') setTimeout(() => sfx('horsecall', { vol: 0.5 }), 300); }, until: (t) => t > 1.5, tick: near },
    ...lines.map((text) => ({ say: 'PIP', text, ...PIP, tick: near })),
  ], () => { scene.remove(jar); if (G.held?.obj === jar) G.held = null; player.toFree(0.2); takeNew(kind); after?.(); });
}
const STINK_LINES = [
  ['A stinker! Ollo pays gems for these. Somehow.'],
  ['Scooped! Hold it away from me, please.'],
  ['Another one! Don\'t ask me what Ollo does with them.'],
  ['It\'s still warm... Off to Ollo with it!'],
  ['Into the jar it goes. Peee-yew!'],
];
function scoop(pp) {
  const i = emptyJar();
  G.jars[i] = 'poop';
  hud.jars(G.jars);
  scene.remove(pp.g);
  poops.splice(poops.indexOf(pp), 1);
  G.stinkers = (G.stinkers || 0) + 1;
  holdUp('poop', 'STINKER', G.stinkers === 1 ? ['A stinker! Ollo, the trader in the square, pays gems for these.'] : STINK_LINES[Math.floor(Math.random() * STINK_LINES.length)]);
}
function updatePoops(dt) {
  for (const pp of poops) {
    pp.t += dt;
    if (Math.random() < dt * 3) fx.sprite(pp.g.position.clone().add(V(rnd(-0.1, 0.1), 0.35 + Math.random() * 0.2, rnd(-0.1, 0.1))), 0xb8d090, { v: V(0, 0.5, 0), life: 1.2, size: 0.22 });
  }
}
// the purple potion: hearts and magic, all of it (drunk by hand)
function drinkPotion(i = G.jars.indexOf('potion')) {
  if (i < 0 || G.jars[i] !== 'potion') return false;
  G.jars[i] = 'empty';
  hud.jars(G.jars);
  sfx('drink');
  fx.ring(player.pos.clone().add(V(0, 0.8, 0)), 0xb040ff, 2.6, 0.5);
  fx.sparks(player.pos.clone().add(V(0, 1.1, 0)), 0xd080ff, 20, 4);
  player.hearts = player.maxHearts; hud.hearts(player.hearts, player.maxHearts);
  if (G.hasMagic) { setMP(MP_MAX); setTimeout(() => sfx('magicfill', { vol: 0.9 }), 250); }
  pipSay(G.hasMagic ? 'Purple potion! Hearts and magic, all full.' : 'Purple potion! Hearts all full.', 'potionfull', 4);
  return true;
}
// a fairy in a jar: let it out for full hearts; faint with it and it brings you back
function freeFairy(i = G.jars.indexOf('pixie')) {
  if (i < 0 || G.jars[i] !== 'pixie') return false;
  G.jars[i] = 'empty';
  hud.jars(G.jars);
  setTimeout(() => fairyScene(false), 0);   // (after this frame's input is done with)
  return true;
}
function healAll() {
  player.hearts = player.maxHearts;
  hud.hearts(player.hearts, player.maxHearts);
  fx.ring(player.pos.clone(), 0xff9ad8, 2.6, 0.5);
  fx.sparks(player.pos.clone().add(V(0, 1.1, 0)), 0xffc8ec, 18, 4);
  sfx('heal');
}
player.hooks.lastChance = () => {
  const i = G.jars.indexOf('pixie');
  if (i < 0) return false;
  G.jars[i] = 'empty';
  hud.jars(G.jars);
  G.revive = true;   // the little scene plays next frame
  return true;
};
// a fairy brings you back: it flies out of the jar, circles you, the hearts fill
function startRevive() { fairyScene(true); }
// a fairy from a jar: the world stops; everything round the hero blurs and sinks to black while the camera circles
// him; he kneels, pops the cork, and she spirals up round him and heals him; then the world comes back
function fairyScene(revive) {
  const jar = makeJar('pixie');
  jar.scale.setScalar(JAR_SIZE);
  scene.add(jar);
  if (handJar) handJar.visible = false;
  const inner = jar.userData.fairy, cork = jar.children[jar.children.length - 1];   // (makeJar adds the cork last)
  const f = makeFairy(T, FAIRY_TINTS[0]);
  f.visible = false;
  scene.add(f);
  const hand = player.bone('handL');
  const a0 = player.facing + 0.8;   // (from in front, a little to his right: the pop is seen face on, then round he goes)
  let popped = false, healed = false, corkV = null;
  const from = player.hearts <= 0 || revive ? 0.5 : player.hearts;
  const orbit = (dt, t) => {
    const a = a0 + t * 0.6, r = 2.9 - Math.min(t, 3.5) * 0.18, p = player.pos;
    shot(V(p.x + Math.sin(a) * r, p.y + 1.15, p.z + Math.cos(a) * r), p.clone().add(V(0, 0.7, 0)), dt, 4);
  };
  const flap = (o, t) => o.userData.wings?.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
  startStory([
    {
      enter: () => {
        player.state = 'cine'; player.hv.set(0, 0, 0); player.vy = 0;
        player.iframes = 0; player.model.visible = true;   // (no hurt flicker in the shot)
        player.clearLayers(0.2);
        player.layer('Kneel', { ts: 1.5, fadeIn: 0.25, keep: true });
        $('focus').classList.add('on');
        sfx('fairy', { rate: 0.75, vol: 0.45 });
      },
      until: (t) => t > 4.0,
      tick: (dt, t) => {
        orbit(dt, t);
        if (!popped) {   // the jar in his hand, the fairy glowing in it
          player.model.updateMatrixWorld(true);
          hand.getWorldPosition(jar.position); jar.position.y += 0.06;
          jar.rotation.y += dt * 0.6;
          if (inner) flap(inner, t);
        }
        if (t > 1.2 && !popped) {   // pop!
          popped = true;
          corkV = V(rnd(-0.6, 0.6), 3.4, rnd(-0.6, 0.6));
          if (inner) inner.visible = false;
          f.visible = true; f.position.copy(jar.position).add(V(0, 0.45, 0));
          sfx('cork', { vol: 0.95 }); sfx('fairy');
          fx.sparks(jar.position.clone().add(V(0, 0.45, 0)), 0xff9ad8, 18, 3);
          fx.sparks(jar.position.clone().add(V(0, 0.45, 0)), 0xffffff, 8, 2);
        }
        if (popped) {
          const u = t - 1.2;
          if (cork && corkV) { cork.position.addScaledVector(corkV, dt / 1.7); corkV.y -= 9 * dt; cork.rotation.x += dt * 12; }
          if (u > 0.9) jar.scale.setScalar(Math.max(0.01, 1.7 * (1 - (u - 0.9) * 2)));
          // she spirals up round him, tighter and higher, leaving a trail of light
          const A = u * 7.5, R = Math.max(0.4, 1.05 - u * 0.15), P = player.pos;
          f.position.set(P.x + Math.cos(A) * R, P.y + 0.35 + Math.min(u, 2.5) * 0.62, P.z + Math.sin(A) * R);
          flap(f, t);
          f.lookAt(camera.position);
          if (Math.random() < 0.9) fx.sprite(f.position.clone(), Math.random() < 0.5 ? 0xff9ad8 : 0xffffff, { v: V(0, -0.35, 0), life: 0.7, size: 0.14 });
          hud.hearts(Math.max(from, Math.round(player.maxHearts * Math.min(1, u / 2.3) * 2) / 2), player.maxHearts);
          if (u > 2.3 && !healed) { healed = true; healAll(); }
        }
      },
    },
    {   // the world comes back; he stands; she flies off
      enter: () => {
        $('focus').classList.remove('on');
        hud.banner('FAIRY', ''); pipSay(revive ? 'Our fairy brought us back!' : 'Hearts full!', 'fairyjar' + (revive ? 'r' : 'h'), 4);
        player.clearLayers(0.3);
      },
      until: (t) => t > 1.0,
      tick: (dt, t) => {
        orbit(dt, 4.0 + t);
        f.position.y += dt * 2.2; f.position.x += dt * 0.8;
        flap(f, t);
        for (const m of f.children) if (m.material?.uniforms?.uOpacity) m.material.uniforms.uOpacity.value = Math.max(0, 1 - t);
      },
    },
  ], () => {
    scene.remove(f); scene.remove(jar);
    if (handJar) handJar.visible = true;
    $('focus').classList.remove('on');
    hud.hearts(player.hearts, player.maxHearts);
    player.iframes = 2.5; player.dead = false;
    player.toFree(0.2);
  });
  G.cine.freeze = true;
}
// Ollo's carpet: a spot on the edge of the square, clear of paths, houses, the treehouse and folk
const olloAt = (() => {
  const paths = world.shrines.map((s) => Math.atan2(s.z, s.x)), th = world.treehouse;
  let best = null, bs = -1;
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2, r = 15.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const clear = Math.min(Math.min(...paths.map((p) => Math.abs(Math.atan2(Math.sin(a - p), Math.cos(a - p))))) * r,
      ...world.houses.map((h) => Math.hypot(h.x - x, h.z - z) - 4), Math.hypot(th.x - x, th.z - z) - 5, ...npcs.list.map((n) => Math.hypot(n.pos.x - x, n.pos.z - z) - 1.5));
    if (clear > bs) { bs = clear; best = V(x, world.ground(x, z, HUB_H + 4), z); }
  }
  return best;
})();
const ollo = npcs.addMerchant(olloAt, Math.atan2(-olloAt.x, -olloAt.z));
const OLLO_JARS = [];   // (his jars on the carpet; three more once you've bought three replacements)
{
  // the carpet: red, a gold border, a woven diamond in the middle; his wares at the front edge
  const W = 32, d = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const e = Math.min(x, y, W - 1 - x, W - 1 - y), dm = Math.abs(x - 15.5) + Math.abs(y - 15.5);
    const c = e < 2 ? [224, 168, 58] : e < 3 ? [90, 20, 30] : dm < 6 ? [224, 168, 58] : dm < 8 ? [40, 60, 140] : (x + y) % 6 < 1 ? [150, 40, 50] : [170, 34, 48];
    d.set([...c, 255], (y * W + x) * 4);
  }
  const t = new THREE.DataTexture(d, W, W, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
  const yaw = Math.atan2(-olloAt.x, -olloAt.z), f = V(Math.sin(yaw), 0, Math.cos(yaw)), sd = V(f.z, 0, -f.x);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.0).rotateX(-Math.PI / 2), ps1Mat({ map: t, side: THREE.DoubleSide }));
  rug.position.copy(olloAt).addScaledVector(f, 0.7); rug.position.y = world.ground(rug.position.x, rug.position.z, HUB_H + 4) + 0.04;
  rug.rotation.y = yaw;
  rug.material.polygonOffset = true; rug.material.polygonOffsetFactor = -2;
  scene.add(rug);
  OLLO_JARS.f = f; OLLO_JARS.sd = sd;
  [['empty', -0.6], ['potion', 0], ['empty', 0.6]].forEach(([k, u]) => {
    const j = makeJar(k); j.userData.kind = k; OLLO_JARS.push(j);
    j.scale.setScalar(JAR_SIZE);
    j.position.copy(olloAt).addScaledVector(f, 1.7).addScaledVector(sd, u);
    j.position.y = world.ground(j.position.x, j.position.z, HUB_H + 4) + 0.05;
    scene.add(j);
  });
}
// a jar bought: a new one held up; one bought to replace a broken (or given away) jar has its own lines, and the
// third such replacement fills Ollo's carpet: three more jars, the front three full
const REPLACE_LINES = [
  ['A new jar to replace the broken one. Try not to swing it at a rock!'],
  ['Another replacement? Ollo looks thrilled.'],
  ['A third new jar! Ollo says breakers are his best customers.'],
];
const REPLACE_MORE = [['Jar number {n}! Ollo has started a tally.'], ['Another new jar. Handle with care... or don\'t.'], ['A fresh jar! Ollo waves it off like an old friend.']];
function jarBought() {
  const rep = (G.jarsLost || 0) > (G.jarsReplaced || 0);
  if (!rep) { holdUp('empty', 'EMPTY JAR', ['An empty jar! Scoop a stinker, catch a fish or a fairy, or buy a potion.']); return; }
  const n = G.jarsReplaced = (G.jarsReplaced || 0) + 1;
  const lines = n <= 3 ? REPLACE_LINES[n - 1] : REPLACE_MORE[n % 3].map((x) => x.replace('{n}', n));
  holdUp('empty', n === 1 ? 'REPLACEMENT JAR' : `REPLACEMENT JAR #${n}`, lines, n === 3 ? () => olloMoreScene() : null);
}
function olloMoreJars(anim) {
  if (OLLO_JARS.more || !OLLO_JARS.f) return;
  OLLO_JARS.more = true;
  const { f, sd } = OLLO_JARS;
  OLLO_JARS.slice(0, 3).forEach((j, k) => {   // the front row: filled
    if (j.userData.kind === 'potion') return;
    const n = makeJar('potion'); n.userData.kind = 'potion'; n.scale.setScalar(JAR_SIZE); n.position.copy(j.position); n.rotation.copy(j.rotation); scene.add(n); scene.remove(j); OLLO_JARS[k] = n;
    if (anim) fx.sparks(n.position.clone().add(V(0, 0.3, 0)), 0xd080ff, 10, 2);
  });
  [-0.6, 0, 0.6].forEach((u) => {   // three more behind them
    const j = makeJar('empty'); j.userData.kind = 'empty'; j.scale.setScalar(JAR_SIZE);
    j.position.copy(olloAt).addScaledVector(f, 1.2).addScaledVector(sd, u); j.position.y = world.ground(j.position.x, j.position.z, HUB_H + 4) + 0.05;
    scene.add(j); OLLO_JARS.push(j);
    if (anim) fx.sparks(j.position.clone().add(V(0, 0.3, 0)), 0xffffff, 8, 2);
  });
}
function olloMoreScene() {
  const c = OLLO_JARS[1]?.position.clone() || olloAt.clone(), f = OLLO_JARS.f || V(0, 0, 1);
  const cam = c.clone().addScaledVector(f, 3.4).add(V(1.4, 1.6, 0)), look = c.clone().add(V(0, 0.2, 0)).addScaledVector(f, -0.3);
  startStory([
    { until: (t) => t > 1.4, enter: () => { olloMoreJars(true); sfx('gembig', { vol: 0.6 }); }, tick: (dt) => shot(cam, look, dt, 4) },
    { say: 'OLLO', text: 'Three replacements! Business is booming. Three more jars on the rug, and the front ones full!', color: ollo.f.color, pitch: ollo.f.voice, tick: (dt) => shot(cam, look, dt, 4) },
  ]);
}
// the shop: on the pause screen's menu
const PRICE = { jar: 30, potion: 69, first: 99, stinker: 10, fish: 25, horse: 300, pegasus: 600 };
// one jar for sale from the start, a second after the thief, a third after Gharn's horse fight
const jarCap = () => 1 + (G.bossDone ? 1 : 0) + (G.hasBow ? 1 : 0);
// Ollo gets richer with every sale: coins, a vase, more coins, a parasol, a crown (extras.glb)
const RICHES = (() => {
  const yaw = Math.atan2(-olloAt.x, -olloAt.z), f = V(Math.sin(yaw), 0, Math.cos(yaw)), sd = V(f.z, 0, -f.x);
  const at = (u, w) => { const p = olloAt.clone().addScaledVector(sd, u).addScaledVector(f, w); p.y = world.ground(p.x, p.z, HUB_H + 4) + 0.04; return p; };
  const list = [[30, 'CoinPile', at(0.95, 0.3)], [99, 'Vase', at(-0.95, 0.2)], [150, 'CoinPile', at(1.05, 1.15)], [150, 'CoinPile', at(-1.05, 1.2)], [250, 'Parasol', at(0.35, -0.45)]];
  XT.Parasol?.traverse((o) => { if (o.isMesh) for (const mt of [].concat(o.material)) mt.side = THREE.DoubleSide; });   // (the canopy seen from under it: its inside, not the sky)
  return list.map(([need, k, p]) => {
    const m = XT[k].clone(); m.position.copy(p); m.rotation.y = yaw + need; m.visible = false;
    if (k === 'Parasol') m.scale.set(1.35, 1.65, 1.35);   // (a big one: tall enough for his "!" under it, its pole thick enough to lean a key on)
    scene.add(m); return { need, m, k };
  });
})();
// Gharn's key, leaning on Ollo's parasol pole: on his carpet from the moment you've seen the door it opens, till
// it's yours (its teeth side-on, so its shape reads from the square)
const OLLO_KEY = (() => {
  const par = RICHES.find((r) => r.k === 'Parasol');
  const k = XT.BossKey.clone();
  // (one material, not a list of one: a list on a mesh with no groups draws nothing)
  k.traverse((m) => { if (m.isMesh) { const ms = [].concat(m.material).map((x) => { const y = x.clone(); y.uniforms?.uColor?.value.multiply(new THREE.Color(0.55, 0.5, 0.62)); return y; }); m.material = ms.length === 1 ? ms[0] : ms; } });
  // stood on its tip, about a metre tall, its flat side across the pivot's Z
  k.position.set(0, 0, 0); k.rotation.set(0, 0, 0); k.scale.setScalar(1); k.updateMatrixWorld(true);
  const sz = new THREE.Box3().setFromObject(k).getSize(V(0, 0, 0));
  k.scale.setScalar(1.05 / sz.y); if (sz.x < sz.z) k.rotation.y = Math.PI / 2;
  const piv = new THREE.Group(); piv.add(k); piv.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(k), c = bb.getCenter(V(0, 0, 0));
  k.position.set(-c.x, -bb.min.y, -c.z);
  // beside the pole, on the side away from Ollo, its face to the square; its head leaned back on the pole
  const yaw = Math.atan2(-olloAt.x, -olloAt.z), f = V(Math.sin(yaw), 0, Math.cos(yaw)), sd = V(f.z, 0, -f.x);
  const ollo = olloAt.clone(), side = Math.sign(ollo.clone().sub(par.m.position).dot(sd)) || 1;
  const away = sd.clone().multiplyScalar(-side);   // (out from the pole)
  piv.position.copy(par.m.position).addScaledVector(away, 0.3); piv.position.y = par.m.position.y + 0.02;
  piv.rotation.y = Math.atan2(away.z, -away.x);   // (its local X points back at the pole)
  piv.rotateZ(-0.24);   // (the head tips over onto it)
  piv.visible = false; scene.add(piv);
  return { k: piv, par };
})();

// ---------------------------------------------------------------- the Chainshot, after the prisoner
// he ran for Hollowmere with it, and it turns up on Ollo's carpet, leant on his parasol: 3000 gems (more than any
// purse holds). Oska won't stand for it: one OI at Ollo, his sword up, and it's yours again, free. Without it Gharn
// hangs on his chandelier for good: Pip sends you back out for it
const OLLO_CHAIN = (() => {
  const par = RICHES.find((r) => r.k === 'Parasol');
  const k = keep.tpl.Chainshot ? keep.tpl.Chainshot.clone() : null;
  const piv = new THREE.Group();
  if (k && par) {
    k.position.set(0, 0, 0); k.rotation.set(0, 0, 0); k.scale.setScalar(1); k.updateMatrixWorld(true);
    const sz = new THREE.Box3().setFromObject(k).getSize(V(0, 0, 0));
    k.scale.setScalar(0.85 / Math.max(sz.x, sz.y, sz.z));
    if (sz.z >= sz.x && sz.z >= sz.y) k.rotation.x = -Math.PI / 2; else if (sz.x >= sz.y) k.rotation.z = Math.PI / 2;   // (stood on its butt, the long way up)
    piv.add(k); piv.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(k), c = bb.getCenter(V(0, 0, 0));
    k.position.set(-c.x, -bb.min.y, -c.z);
    const yaw = Math.atan2(-olloAt.x, -olloAt.z), f = V(Math.sin(yaw), 0, Math.cos(yaw)), sd = V(f.z, 0, -f.x);
    const side = Math.sign(olloAt.clone().sub(par.m.position).dot(sd)) || 1;
    const away = sd.clone().multiplyScalar(side).addScaledVector(f, 0.4).normalize();   // (the other side of the pole from the key)
    piv.position.copy(par.m.position).addScaledVector(away, 0.32); piv.position.y = par.m.position.y + 0.02;
    piv.rotation.y = Math.atan2(away.z, -away.x); piv.rotateZ(-0.22);
  }
  piv.visible = false; scene.add(piv);
  return { k: piv, par };
})();
window.__game.ui = { items: () => menuItems(), setPause: (on) => setPause(on), openControls: () => openControls(), openMap: () => openMap(), gameOver: () => gameOver(), menu: () => MENU, openMenu: (pg, from) => openMenu(pg, from) };   // (debug: the screens, for layout tests)
window.__game.audio = audio; window.__game.olloChain = () => OLLO_CHAIN; window.__game.snap = () => snapshot();   // (debug)
function updateOlloChain() {
  const on = G.chainAt === 'ollo';
  OLLO_CHAIN.k.visible = on && !G.inKeep && !under() && !G.inSky && !G.inGharn && !G.inJail;
  if (on && OLLO_CHAIN.par && !OLLO_CHAIN.par.m.visible) OLLO_CHAIN.par.m.visible = true;
}
function chainBack() {
  G.hasChain = true; G.chainAt = null;
  OLLO_CHAIN.k.visible = false;   // (off his carpet as you lift it: never two on screen)
  const m = keep.tpl.Chainshot ? keep.tpl.Chainshot.clone() : null;
  holdUp('chain', 'THE CHAINSHOT', ['The Chainshot! Back where it belongs.', 'Now Gharn can\'t hide up on that chandelier.'], null, m);
}
// Oska sorts it out: OI, his sword up, and Ollo hands it over. They stand apart (his post, Ollo's carpet), so the
// shots go back and forth: the Chainshot on the carpet, Oska yelling across, Ollo cowering, Oska's sword up
function oskaChain(osk) {
  const ollo = npcs.list.find((n) => n.f.key === 'ollo') || npcs.merchant;
  const dir = () => (ollo ? ollo.pos.clone().sub(osk.pos).setY(0).normalize() : V(1, 0, 0));
  const on = (who, sign) => () => { const a = dir().multiplyScalar(sign), sd = V(a.z, 0, -a.x); return [who.pos.clone().addScaledVector(a, 3.1).addScaledVector(sd, 1.4).add(V(0, 1.65, 0)), who.pos.clone().add(V(0, 1.3, 0))]; };
  const onOska = on(osk, 1), onOllo = ollo ? on(ollo, -1) : onOska;
  const onChain = () => { const p = OLLO_CHAIN.k.getWorldPosition(V(0, 0, 0)), a = dir(); return [p.clone().addScaledVector(a, -2.4).add(V(1.0, 1.2, 0.6)), p.clone().add(V(0, 0.45, 0))]; };
  const cam = (f, k = 4) => ({ tick: (dt) => { const [p, l] = f(); shot(p, l, dt, k); }, cut: () => { const [p, l] = f(); camera.position.copy(p); G.camLook = l.clone(); camera.lookAt(l); } });
  const beat = (who, text, f, extra = {}) => {
    const c = cam(f), en = extra.enter;
    return { say: who === 'OSKA' ? 'OSKA' : 'OLLO', text, color: who === 'OSKA' ? '#ffb84a' : ollo?.f.color || '#ffd070', pitch: who === 'OSKA' ? 0.86 : ollo?.f.voice || 1, ...extra, tick: c.tick, enter: () => { c.cut(); en?.(); } };
  };
  G.heard.oska = newsOf(osk);
  if (ollo) { osk.faceTo = ollo.pos; ollo.faceTo = osk.pos; }
  partyStory([
    beat('OSKA', 'Three thousand gems for your own Chainshot? A goblin sold it to him this morning!', onChain),
    beat('OSKA', 'OI! OLLO!', onOska, { auto: 1.6, enter: () => { npcs.play(osk, 'Point', 0.1); sfx('oi'); fx.shake = Math.max(fx.shake, 0.3); } }),
    beat('OLLO', 'What?! I paid good gems for that! Three thousand, it\'s worth!', onOllo, { enter: () => { if (ollo) npcs.play(ollo, 'Cower', 0.15); } }),
    beat('OSKA', 'I TOLD you that was not for sale!', onOska, { enter: () => { osk.grip?.(); npcs.play(osk, 'Raise', 0.15); sfx('sword', { rate: 0.9 }); fx.sparks(osk.pos.clone().add(V(0, 2.3, 0)), 0xffffff, 10, 3); } }),
    beat('OLLO', 'Fine! FINE! Take it, take it!', onOllo, { enter: () => { if (ollo) npcs.play(ollo, 'Raise', 0.15); } }),
    beat('OSKA', 'Rich old crook. Go on, hero. Gharn won\'t come down off that chandelier by himself.', onOska, { enter: () => { osk.strap?.(); npcs.play(osk, osk.f.idle || 'ArmsCrossed', 0.3); if (ollo) npcs.play(ollo, ollo.f.idle || 'OldIdle', 0.3); } }),
  ], () => {
    osk.faceTo = null; if (ollo) ollo.faceTo = null;
    if (ollo) player.facing = Math.atan2(ollo.pos.x - player.pos.x, ollo.pos.z - player.pos.z);   // (turned to Ollo for the hold-up, Oska not in the way)
    chainBack();
  });
}
// out of his hall to the open gate (a fall, a softlock fixed, a continue)
function gateOut() { const p = fortress.L(408, 0); p.y = world.ground(p.x, p.z, FORT.B + 6); return { p, f: Math.atan2(fortress.d.x, fortress.d.z) }; }
function leaveGharnToGate() {
  leaveGharn();
  const o = gateOut();
  player.toFree(0.1); player.spawn(o.p, o.f); rig.yaw = o.f + Math.PI; rig.snap = true;
  hud.flash('flash', 0.8);
}
// back into his hall once his horde's beaten: straight to him (he's waiting in the dark)
function enterGharnFight() {
  const on = riding(); if (on) on.dismount(player);
  gk.enter(); G.inGharn = true; showOutdoors(false); if (race.ship) race.ship.visible = false;
  G.gkFoes = []; gk.shut(true);
  player.spawn(gk.at(0, 0, 9), Math.PI); rig.yaw = 0; rig.snap = true; G.checkpoint = gk.entry.clone();
  gk.descend(1); gk.fight(); G.gkStage = 'fight';
  hud.bossBar(true, 'LORD GHARN', 1); audio.music('boss', 1); hud.banner("GHARN'S HALL", '');
}
function gangsOut() { gangs?.spread?.(); }
function updateOlloKey() {
  updateOlloChain();
  const on = !!G.fortDoorSeen && !G.fortKey;
  OLLO_KEY.k.visible = on && !G.inKeep && !under() && !G.inSky;
  if (on && !OLLO_KEY.par.m.visible) OLLO_KEY.par.m.visible = true;   // (the key needs its pole)
}
// everything that casts a ground shadow besides the hero and the horses: the foes and bosses, the villagers (their
// old flat blobs retire), Ollo's parasol
const folkCast = new Map();
const parasolCast = (() => { const r = RICHES.find((x) => x.m.name?.includes('Parasol')) || RICHES[RICHES.length - 1]; return { root: r.m, pos: r.m.position, isBoss: true, kind: 'parasol', T: {} }; })();
function shadowCasters() {
  const out = enemies.list.slice();
  for (const n of npcs.list) {
    let c = folkCast.get(n);
    if (!c) { c = { root: n.root, isBoss: true, kind: n.f.kid ? 'kid' : n.f.key === 'ollo' || n.f.body === 'ollo' ? 'ollo' : 'folk', T: {} }; folkCast.set(n, c); if (n.blob) n.blob.visible = false; }
    c.pos = n.pos;
    out.push(c);
  }
  out.push(parasolCast);
  return out;
}
const crown = XT.Crown.clone();
crown.visible = false;
if (ollo?.head) {
  ollo.head.add(crown);
  const ws = ollo.head.getWorldScale(V(0, 0, 0)).x || 1;
  crown.scale.setScalar(1.25 / ws);
  crown.position.set(0, 0.17 / ws, 0);
}
function updateRiches(quiet = false) {
  updateOlloKey();
  for (const r of RICHES) if (!r.m.visible && (G.olloSpent || 0) >= r.need) {
    r.m.visible = true;
    if (!quiet) { fx.sparks(r.m.position.clone().add(V(0, 0.3, 0)), 0xffd060, 14, 3); sfx('gembig', { vol: 0.5 }); }
  }
  if (!crown.visible && (G.olloSpent || 0) >= 400) { crown.visible = true; if (!quiet) sfx('sigil', { vol: 0.5 }); }
}
function openShop() {
  G.state = 'shop';
  $('pause').classList.remove('hidden');
  openMenu('shop', 'shop');
  document.exitPointerLock?.();
}
// a line over the counter: Ollo's own box laid over the open carpet (Pip's after, for a hint). The carpet stays put
// under it and waits; A / click reads on, and when the last line's read the rows answer again
const SHOPTALK = { q: [], on: false };
function shopSay(lines) {
  if (typeof lines === 'string') lines = [['OLLO', lines]];
  SHOPTALK.q.push(...lines.filter(([, t]) => t));
  if (!SHOPTALK.on) shopTalkNext();
}
function shopTalkNext() {
  const n = SHOPTALK.q.shift();
  if (!n || G.state !== 'shop') { SHOPTALK.q.length = 0; SHOPTALK.on = false; G.talking = null; box.hide(); document.body.classList.remove('shoptalk'); renderMenu(); return; }
  SHOPTALK.on = true; document.body.classList.add('shoptalk');
  pipDrop(true); box.el.classList.remove('auto');
  const [who, text] = n, ollo = npcs.list.find((x) => x.f.shop);
  if (who === 'PIP') { G.talking = null; box.show('PIP', text, PIP); sfx('fairy', { vol: 0.5, rate: 1.3 }); }
  else { G.talking = ollo || null; box.show(ollo?.f.name || 'OLLO', text, { color: ollo?.f.color || '#ffb0e0', pitch: ollo?.f.voice || 0.8 }); }   // (his mouth goes as it types)
}
function shopTalkTick(dt, inp) {
  const adv = !!(inp.confirm || inp.use || inp.roll || inp.sword || inp.jump || inp.back || G.click);
  G.click = false;
  if (box.update(dt, adv)) shopTalkNext();
}
function shopItems() {
  const say = shopSay;
  const pay = (n) => {
    if (G.coins < n) { sfx('deny'); say([['OLLO', 'Not enough gems, hero. Come back with more!'], ['PIP', 'Ollo buys fish and stinkers. Gems add up!']]); return false; }
    setCoins(G.coins - n); sfx('gem'); G.olloSpent = (G.olloSpent || 0) + n; updateRiches();
    return true;
  };
  const sell = (kind, price, none, thanks) => () => {
    const i = G.jars.indexOf(kind);
    if (i < 0) { sfx('deny'); say(none); return; }
    G.jars[i] = 'empty'; hud.jars(G.jars); setCoins(G.coins + price); sfx('gem'); sfx('gembig', { rate: 1.2, vol: 0.6 }); say(thanks);
  };
  // only what you can buy or sell right now, so the list stays short. Ollo's first jar comes full: a purple potion
  const cap = jarCap(), list = [];
  if (G.freeJar && !G.freeJarGot) list.push({ t: 'FREE EMPTY JAR &middot; 0 GEMS', a: () => { G.freeJarGot = true; G.jarsBought = (G.jarsBought || 0) + 1; G.jars.push('empty'); hud.jars(G.jars); sfx('gem'); closeShop(); holdUp('empty', 'EMPTY JAR', ['Gee thanks guys, where did they say they were from again? Oistralia?']); } });
  if (!G.potionJar && G.jars.length < cap) list.push({ t: `POTION IN A JAR &middot; ${PRICE.first} GEMS`, a: () => {
    if (!pay(PRICE.first)) return;
    // (the first jar you ever hold says so; one after the free jar, or in place of a broken one, comes full all the same)
    const had = (G.jarsBought || 0) > 0 || G.freeJarGot, rep = (G.jarsLost || 0) > (G.jarsReplaced || 0);
    G.potionJar = true; G.jarsBought = (G.jarsBought || 0) + 1; G.jars.push('potion'); hud.jars(G.jars); closeShop();
    const n = rep ? (G.jarsReplaced = (G.jarsReplaced || 0) + 1) : 0;
    const first = rep ? 'A new jar to replace the broken one, and this one comes full: a purple potion!'
      : had ? `${['', '', 'A second', 'A third'][G.jars.length] || 'Another'} jar, and this one comes full: a purple potion!`
      : 'Ollo\'s first jar comes full: a purple potion!';
    holdUp('potion', 'POTION IN A JAR', [first, 'Hearts AND magic, all of it. Pick it on the wheel (Tab / LB), then J / X to drink it.', 'Empty, it\'s a club too! Scoop a stinker, catch a fish or a fairy.'], n === 3 ? () => olloMoreScene() : null);
  } });
  else if (G.potionJar && G.jars.length < cap) list.push({ t: `EMPTY JAR &middot; ${PRICE.jar} GEMS`, a: () => { if (!pay(PRICE.jar)) return; G.jarsBought = Math.max(G.jarsBought + 1, G.jars.length + 1); G.jars.push('empty'); hud.jars(G.jars); closeShop(); jarBought(); } });
  if (G.jars.includes('empty')) list.push({ t: `PURPLE POTION &middot; ${PRICE.potion} GEMS`, a: () => { if (!pay(PRICE.potion)) return; G.jars[G.jars.indexOf('empty')] = 'potion'; hud.jars(G.jars); closeShop(); holdUp('potion', 'PURPLE POTION', ['Purple potion! Hearts AND magic, all of it. Pick it on the wheel (Tab / LB), then J / X to drink it.']); } });
  const horsePrice = (G.stinkersSold || 0) >= 5 ? Math.round(PRICE.horse / 2) : PRICE.horse;
  if (!G.hasHorse) list.push({ t: `HORSE &middot; ${horsePrice} GEMS`, a: () => { if (!pay(horsePrice)) return; closeShop(); buyHorse(); } });
  if (pegasusForSale()) list.push({ t: `WINGED HORSE &middot; ${PRICE.pegasus} GEMS`, a: () => { if (!pay(PRICE.pegasus)) return; closeShop(); buyPegasus(); } });
  if (G.chainAt === 'ollo') list.push({ t: 'A CHAINSHOT &middot; 3000 GEMS', a: () => {
    if (3000 > purseCap()) { sfx('deny'); say([['OLLO', '3000 gems. Your purse can\'t even hold that, hero.'], ['PIP', 'Oska knows this market. Ask Oska about it!']]); return; }
    if (!pay(3000)) return;
    closeShop(); chainBack();
  } });
  if (G.keyQuest >= 2 && !G.fortKey) {
    const price = G.keyDealHeard ? 999 : 1000;
    list.push({ t: `GHARN'S KEY &middot; ${price} GEMS`, a: () => {
      if (price > purseCap()) { sfx('deny'); say([['OLLO', '1000. Your purse only holds 999, hero. Find a deal.'], ['PIP', 'Win the Sunscar tournament. Ollo might knock one off!']]); return; }
      if (!pay(price)) return;
      G.fortKey = true; purseWide(); closeShop();
      OLLO_KEY.k.visible = false;   // (the one leaning on his pole goes as you lift yours: never two on screen)
      const key = gharnKey();
      holdUp('key', "GHARN'S KEY", ['Gharn\'s own key! It\'s heavy... and cold.', 'The door on his fortress roof. Fly up there and open it!'], null, key);
    } });
  }
  if (G.jars.includes('fish')) list.push({ t: `SELL A FISH &middot; +${PRICE.fish} GEMS`, a: sell('fish', PRICE.fish, '', 'A fine fish! Supper is sorted.') });
  if (G.jars.includes('poop')) list.push({ t: `SELL A STINKER &middot; +${PRICE.stinker} GEMS`, a: () => {
    const n = (G.stinkersSold || 0) + 1, deal = n === 5 && !G.hasHorse;
    G.stinkersSold = n;
    if (deal) sfx('gembig');
    sell('poop', PRICE.stinker, '', deal ? [['OLLO', 'Ooh, a ripe one!'], ['OLLO', 'Five stinkers! You know what... the horse, half price. Don\'t ask.']] : 'Ooh, a ripe one! Pleasure doing business.')();
  } });
  list.push({ t: 'LEAVE', a: () => closeShop() });
  return list;
}
// Ollo's last and best: the winged horse, once the three lands are free
// once the winged horse is yours, the ocarina is the one it came with: a gold ring round the soundhole end
// (extras.glb Extra_OcarinaGold; every copy after this is cloned from it)
function goldBand() {
  if (!XT.OcarinaGold || XT.Ocarina === XT.OcarinaGold) return;
  XT.Ocarina = XT.OcarinaGold;
  if (hud.icons?.ocarinaGold) hud.icons.ocarina = hud.icons.ocarinaGold;
}
function olloParasol() { return RICHES.some((r) => r.m.visible && r.m.name?.includes('Parasol')); }
function pegasusForSale() { return !!G.won && !G.hasPegasus && !!G.hasHorse; }   // (the first horse first)
function buyPegasus() {
  G.hasPegasus = true;
  G.hasOcarina = true;
  pegasus.owned = true;
  const yaw = Math.atan2(-olloAt.x, -olloAt.z), sd = V(Math.cos(yaw), 0, -Math.sin(yaw));
  const at = olloAt.clone().addScaledVector(sd, 3.4);
  pegasus.place(at.clone().setY(HUB_H + 4), yaw - Math.PI / 2);
  const look = (dt) => shot(pegasus.pos.clone().add(V(Math.sin(pegasus.yaw + 1.1) * 6.2, 2.6, Math.cos(pegasus.yaw + 1.1) * 6.2)), pegasus.pos.clone().add(V(0, 1.5, 0)), dt, 3);
  startStory([
    { enter: () => { sfx('wingbeat'); sfx('sigil', { vol: 0.7 }); hud.banner('A WINGED HORSE', ''); fx.ring(pegasus.pos.clone().add(V(0, 0.1, 0)), 0xffffff, 3.6, 0.6); },
      until: (t) => t > 2.2, tick: (dt, t) => { look(dt); pegasus.m.animate(dt, 0, G.time, { fly: t < 1.6 ? 1 : Math.max(0, 1 - (t - 1.6) / 0.6) }); pegasus.sync(); } },
    { say: 'OLLO', text: 'My best. Saved for the one who freed the three lands.', color: '#ffb0e0', pitch: 0.8, tick: look },
    { say: 'PIP', text: 'SPACE / Y in the saddle and it flies! Hold it to climb.', ...PIP, tick: look },
    { say: 'OLLO', text: 'It has its own song. Play it and it comes down from the sky.', color: '#ffb0e0', pitch: 0.8, tick: look },
  ], () => {
    sfx('pegasuscall', { vol: 0.6 });
    goldBand();
    const o = XT.Ocarina.clone();
    o.scale.setScalar(0.75);
    holdUp('ocarina', 'GOLD-BANDED OCARINA', ['Ollo set a gold band on your ocarina!', 'Its new song calls the winged horse. D-pad right / O plays it.'], undefined, o);
  });
}
// a horse of your own: Ollo whistles, it trots up beside the carpet
function buyHorse() {
  G.hasHorse = true;
  G.hasOcarina = true;
  steed.owned = true;
  const yaw = Math.atan2(-olloAt.x, -olloAt.z), sd = V(Math.cos(yaw), 0, -Math.sin(yaw));
  const at = olloAt.clone().addScaledVector(sd, -3.2);
  steed.place(at.clone().setY(HUB_H + 4), yaw + Math.PI / 2);
  const look = (dt) => shot(steed.pos.clone().add(V(Math.sin(steed.yaw + 1.1) * 5.5, 2.4, Math.cos(steed.yaw + 1.1) * 5.5)), steed.pos.clone().add(V(0, 1.4, 0)), dt, 3);
  startStory([
    { enter: () => { sfx('snort'); sfx('sigil', { vol: 0.7 }); hud.banner('YOUR HORSE', ''); }, until: (t) => t > 2.0, tick: look },
    { say: 'OLLO', text: 'Best horse in the three lands. Mostly.', color: '#ffb0e0', pitch: 0.8, tick: look },
    { say: 'PIP', text: 'A horse! E / A to get on. SHIFT / B kicks it into a gallop!', ...PIP, tick: look },
    { say: 'PIP', text: 'Swing, shoot and pound from the saddle.', ...PIP, tick: look },
    { say: 'OLLO', text: 'And take this. Play it anywhere outside, and she comes running.', color: '#ffb0e0', pitch: 0.8, tick: look },
  ], () => {
    const o = XT.Ocarina.clone();
    o.scale.setScalar(0.75);
    holdUp('ocarina', 'OCARINA', ['An ocarina! Pick it in the item wheel to play its tune.', 'Your horse hears it from anywhere outside the dungeons.'], undefined, o);
  });
}
// a question with a few answers, in the menu (closes before the answer runs)
// a hand-in or a sign-up asks first: what you give or pay (and what it's for) in the title, then YES or NO, nothing else
function confirm(title, yes, no) { askChoice(title, [{ t: 'YES', a: yes }, { t: 'NO', a: no }]); }
function askChoice(title, opts) {
  G.state = 'shop';
  $('pause').classList.remove('hidden');
  openMenu('choice', 'shop');
  MENU.title = title;
  MENU.choices = opts.map((o) => ({ t: o.t, dim: o.dim, a: () => {
    if (o.dim) { sfx('deny'); if (o.why) shopSay([['PIP', o.why]]); return; }   // (Pip says why, over the choice)
    closeShop(); o.a?.();
  } }));
  renderMenu();
  document.exitPointerLock?.();
}
function closeShop() { $('pause').classList.add('hidden'); G.state = 'play'; lockPointer(); if (G.state === 'play') audio.music(G.won || G.throneDone ? 'overworld' : G.bossDone ? 'storm' : 'overworld', 1.8); }

// ---------------------------------------------------------------- holes, grottos and the fairy fountain (grotto.js)
const grottos = new Grottos(scene, world, fx, T, XT, seed, [{ x: castle.c.x, z: castle.c.z, r: 50 }, { x: world.treehouse.x, z: world.treehouse.z, r: 14 }, { x: olloAt.x, z: olloAt.z, r: 8 }]);
// the beasts' dens (dens.js): 0 not risen, 1 risen, 2 its prize taken
G.dens = [0, 0, 0];
G.wardens = {};   // the Cradle's bosses beaten, by key (wardens.js)
grottos.api = {
  sfx: (n, o) => sfx(n, o), fx, say: (t, key, every = 0) => pipSay(t, key, every), hurt: (from) => player.hurt(1, from, false),
  solved: (k) => G.dens[k] === 2,
  spawn: (kind, x, z, y) => enemies.spawn(kind, x, z, { y }), kill: (e) => enemies.kill(e, player), freeze: (e, secs) => enemies.freeze(e, secs),
  busy: () => G.state !== 'play' || !!G.cine,   // (a den waits to rise till you're there to see it)
  rising: (h) => {
    G.dens[h.den] = Math.max(G.dens[h.den], 1);
    cradleScene(() => denRiseBeats(ctx, h, DENS[h.den]), () => { sfx('quake', { vol: 1 }); sfx('slam', { rate: 0.5, vol: 1 }); hud.banner(DENS[h.den].name, ''); });
  },
  opened: (room) => { if (!room.taken && !coop.guest) miniShot(room.arena.door.clone().add(V(0, 1.8, 0)), 1.9, 2.0); },   // (the way on, opening)
  risen: (h) => { sfx('sigil', { vol: 0.5, rate: 0.7 }); },
  reward: (k, room) => denReward(k),
  boss: (k, room) => wardenIntro(WARDEN_KEYS[k], room), beaten: (k) => !!G.wardens[WARDEN_KEYS[k]],
};
function denReward(k) {
  if (k !== 1) {   // (the wallow's and the cairn's prize: a heart container, handed over, not dropped: nothing to lose)
    if (coop.gate('heart')) return false;
    player.maxHearts = Math.min(12, player.maxHearts + 1);
    player.hearts = player.maxHearts;
    coop.did('heart', player.maxHearts);
    hud.hearts(player.hearts, player.maxHearts);
    hud.banner('HEART CONTAINER', DENS[k].name);
    fx.sparks(player.pos.clone().add(V(0, 1, 0)), 0xffd060, 20, 5); fx.ring(player.pos.clone(), 0xff6070, 3, 0.5); sfx('sigil');
  } else {   // Dunemaw's chart: every hole and fountain in the lands, marked on Wren's map
    for (const h of grottos.holes) if (h.den == null && !h.doorRoom) h.found = true;
    sfx('sigil'); fx.sparks(player.pos.clone().add(V(0, 1, 0)), 0xffc070, 18, 5);
    hud.banner("DUNEMAW'S CHART", "Every hole in the lands is on your map");
    pipSay("A map of every burrow Dunemaw dug! Look at Wren's map: holes and fountains, all marked.", "denchart");
  }
  G.dens[k] = 2;
  return true;
}
// the Beasts' Roost (roost.js): 0 asleep, 1 the stair up, 2 its heart taken
const roost = new Roost({ scene, world, fx, T, post: keep.tpl.GrapplePost, dens: grottos.holes.filter((h) => h.den != null), holes: grottos.holes });
window.__game.roost = roost;
roost.api = {
  sfx: (n, o) => sfx(n, o), fx, solved: (k) => G.dens[k] === 2,
  hasChain: () => !!G.hasChain,
  noChain: () => pipSay("Gold rings on that post... like the ones in the old dungeons. We need something that can bite onto them and pull us up!", 'roostchain'),
  spawn: (kind, x, z, y) => enemies.spawn(kind, x, z, { y, dark: 'always' }),
  rising: () => cradleScene(() => roostRiseBeats(ctx, roost), () => { sfx('quake', { vol: 1 }); hud.banner('A STAIR IS RISING', ''); }),
  arrive: (lit) => whenFree(() => { if (seenOnce(lit ? 'roost' : 'roost0')) cradleScene(() => roostTopBeats(ctx, roost, lit)); }),
  wave: () => {},
  cleared: () => { sfx('sigil', { vol: 0.7 }); pipSay("That's all of them. Look, on the pedestal!", 'roostclear'); },
  reward: () => {
    if (coop.gate('heart')) return false;
    player.maxHearts = Math.min(12, player.maxHearts + 1); player.hearts = player.maxHearts; coop.did('heart', player.maxHearts);
    hud.hearts(player.hearts, player.maxHearts); hud.banner('HEART CONTAINER', "THE BEASTS' ROOST");
    fx.sparks(player.pos.clone().add(V(0, 1, 0)), 0xffd060, 20, 5); fx.ring(player.pos.clone(), 0xff6070, 3, 0.5); sfx('sigil');
    dropGems(player.pos.clone().add(V(0, 0.8, 0)), 60);
    G.roost = 2;
    gales.sites.forEach((S) => { S.found = true; });   // (seen from up here: on the map at once)
    later(2.0, () => cradleScene(() => roostViewBeats(ctx, roost)));
    return true;
  },
};
// the Gale Spires (gales.js): a stone ring per land; the Quake Hammer raises a spire, its gust lifts you to a sky isle
const gales = new Gales({ world, fx, T, tpl: { ...GT, post: keep.tpl.GrapplePost },
  avoid: [...world.shrines.map((s) => [s.x, s.z, 35]), ...grottos.holes.map((h) => [h.p.x, h.p.z, h.den != null ? 30 : 16]),
    [roost.stair.x, roost.stair.z, 35], [roost.c.x, roost.c.z, 35], [world.treehouse.x, world.treehouse.z, 40]] });
window.__game.gales = gales;
G.gales = [0, 0, 0];
gales.api = {
  sfx: (n, o) => sfx(n, o), riding: () => !!riding(),
  spawn: (kind, x, z, y) => enemies.spawn(kind, x, z, { y, dark: 'always' }),
  // (a ring sleeps until its land's den is quiet: then its stones hum, and its peg will go down)
  awake: (S) => S.state > 0 || (G.cr.open && G.dens[S.k] === 2),
  asleep: () => { sfx('thunk', { rate: 0.6 }); pipSay('It won\'t budge. It\'s like something\'s fast asleep down there.', 'galeasleep', 6); },
  near: (S) => { if (!gales.api.awake(S)) { pipSay('A ring of old stones, with a peg in the middle. Something\'s asleep down there.', 'galeasleep', 60); return; } pipSay(G.hasHammer ? 'There\'s the peg! Give it a whack with the Quake Hammer!' : "A peg with a wind mark on it. We'd need something heavy to drive it down.", G.hasHammer ? 'galepeg' : 'galepeg0'); },
  found: () => {},
  rising: (S) => {
    sfx('quake', { vol: 1 }); fx.shake = Math.max(fx.shake, 1.6);
    const first = seenOnce('spire');
    if (first) later(0.8, () => { if (!cradleScene(() => spireBeats(ctx, S), () => hud.banner('A SPIRE IS RISING', GALE_NAMES[S.k]))) S.mute = false; });
    else hud.banner('A SPIRE IS RISING', GALE_NAMES[S.k]);
    S.mute = first;
  },
  heave: (S) => {
    const d = V(player.pos.x - S.p.x, 0, player.pos.z - S.p.z), r = d.length();
    if (r > 3.6 || Math.abs(player.pos.y - S.p.y) > 2 || riding()) return;
    if (r < 0.1) d.set(Math.sin(S.dir + Math.PI), 0, Math.cos(S.dir + Math.PI)); d.normalize();
    player.toFree?.(0.1); player.hv.set(d.x * 6.5, 0, d.z * 6.5); player.vy = 7.5; player.grounded = false;
  },
  risen: (S) => { G.gales[S.k] = Math.max(G.gales[S.k], 1); if (!S.mute) pipSay('There\'s the wind. Step in!', 'galerisen', 30); },
  arrive: (S) => whenFree(() => { if (S.state < 2 && seenOnce('isle' + S.k)) cradleScene(() => isleBeats(ctx, S, ['A feather, in a cage! And pegs all round it. I bet they\'re on a clock.', 'The feather\'s way out on that little rock. And look, gold rings!', 'Bugs! They rode the wind up here. Off! Off our island!'][S.k])); }),
  say: (k) => { if (k === 'pegclock') pipSay('The clock is running! Pound the rest, quick!', 'pegclock', 20); },
  failed: () => { sfx('deny'); pipSay('Too slow, they sprang back up! Try again.', 'pegfail', 15); },
  wave: (S, n) => { if (n === 2) pipSay('Another gust of them!', 'galewave', 30); },
  opened: (S) => { sfx('sigil', { vol: 0.7 }); hud.banner('THE CAGE OPENS', ''); },
  feather: (S) => galeFeather(S.k),
};
function galeFeather(k) {
  G.gales[k] = 2;
  sfx('sigil'); fx.sparks(player.pos.clone().add(V(0, 1.2, 0)), 0xbff4ff, 24, 5); fx.ring(player.pos.clone(), 0xbff4ff, 3, 0.5);
  const n = G.gales.filter((s) => s === 2).length, show = (title, sub, lines, model, after) => whenFree(() => holdUp('feather', title, lines, after, model, sub));
  if (n < 3) { show('GALE FEATHER', `${n} OF 3`, n === 1 ? ['A Gale Feather! It won\'t keep still. It keeps tugging, like it wants the others.'] : ['Two! They\'re tugging at each other like puppies.'], featherModel(1.3)); return; }
  G.galeCharm = true;
  show('GALE FEATHER', '3 OF 3', ['That\'s all three! Wait... what are they doing? They\'re going for your FEET!'], featherModel(1.3),
    () => { sfx('magic'); fx.ring(player.pos.clone(), 0xbff4ff, 4, 0.7); fx.sparks(player.pos.clone(), 0xbff4ff, 30, 5); holdUp('boots', 'GALE CHARM', ['They wove themselves right into your boots! Floating costs half the magic now.', 'And they\'re humming. Is it meant to hum?'], null, propOf(skyTpl.Boots, 0.72)); });
}
const featherModel = (sc) => { const f = propOf(GT.Feather, sc); f.userData.holdScale = sc * 0.85; return f; };
const pound0 = player.hooks.pound;
player.hooks.pound = (p, k) => { pound0(p, k); if (G.inGrotto?.pound) G.inGrotto.pound(V(p.x, player.pos.y, p.z)); if (!G.inKeep && !G.inGrotto && !G.inGharn && !G.inJail && !G.inIce) gales.pound(V(p.x, player.pos.y, p.z), gales.api); };
// ---------------------------------------------------------------- the Windworn Vault (vault.js): the Gale route's end.
// With the Gale Charm the three winds meet at the foot of the Roost's stair and a gatehouse rises; five rooms inside,
// each asking for something earned (a fight, the hammer, the Chainshot, the Float Boots, a last fight); the Long Chain
const vaultHole = (() => {
  const h = placeVault(grottos, roost);
  grottos.addDoorHole(h, dressVault(VT), buildVault({ ...VT, Peg: GT.Peg, Altar: GT.Altar, post: keep.tpl.GrapplePost }));
  return h;
})();
window.__game.vault = vaultHole; window.__game.grottos = grottos; window.__game.vaultRoom = () => grottos.rooms[grottos.holes.indexOf(vaultHole)];
const VAULT_LINES = {
  hall: ['Bugs from every land... the vault was waiting for us!', 'vhall'],
  gate: ['The bars sank! On we go.', 'vgate'],
  pit: ["The gale pours straight down that pit... no floating over it. Those three pegs, though! Like Mossgrove's ring.", 'vpit'],
  pegs: ['The clock is running! The other two, quick!', 'vpegs', 8],
  pegfail: ['Too slow, they popped back up. All three, one after another!', 'vpegfail', 8],
  chasm: ['That ledge is too high to jump... see the gold rings on that post?', 'vchasm'],
  gap: ["Nothing to stand on all the way across... but you've got boots for that! The wind from that vent fills your magic.", 'vgap'],
  warden: ['The bars came down behind us! Here they come!', 'vwarden'],
  won: ['The last of them! Something gold on the pedestal...', 'vwon'],
};
grottos.api.vault = {
  sfx: (n, o) => sfx(n, o), fx,
  spawn: (kind, x, z, y) => enemies.spawn(kind, x, z, { y, dark: 'always' }),
  inside: () => !!G.inGrotto,
  say: (k) => { const l = VAULT_LINES[k]; if (l) pipSay(l[0], l[1], l[2] || 0); },
  rising: () => cradleScene(() => vaultRiseBeats(ctx, vaultHole), () => { sfx('quake', { vol: 1 }); sfx('slam', { rate: 0.45, vol: 1 }); hud.banner('THE WINDWORN VAULT', 'BY THE ROOST'); }),
  risen: () => sfx('sigil', { vol: 0.5, rate: 0.7 }),
  bridge: () => { sfx('door', { rate: 0.7 }); hud.banner('THE BRIDGE RISES', ''); },
  refill: (dt) => { if (G.mp < MP_MAX) { setMP(G.mp + 14 * dt); if (Math.random() < dt * 8) fx.sprite(player.pos.clone().add(V(rnd(-0.4, 0.4), rnd(0.2, 2), rnd(-0.4, 0.4))), 0xbff4ff, { v: V(0, 2, 0), life: 0.6, size: 0.1 }); } },
  wave: (n) => { if (n > 1) { sfx('roar', { rate: 1.2, vol: 0.6 }); hud.banner('WAVE ' + n + ' OF 3', ''); } },
  boss: (room) => (G.wardens.bluster ? false : wardenIntro('bluster', room) || 'wait'), bossLeft: () => !G.wardens.bluster,
  prize: () => {
    if (coop.gate('longchain')) return false;
    G.longChain = true; setChainRange(30);
    coop.did('longchain', 1);
    holdUp('chain', 'THE LONG CHAIN', ['A chain of gold links! It hooked itself onto the Chainshot.', 'It reaches half again as far now. Gold rings way off are in reach!'], null, propOf(VT.Coil, 1.3));
    sfx('sigil'); fx.sparks(player.pos.clone().add(V(0, 1.2, 0)), 0xffd060, 24, 5);
    return true;
  },
};
// ---------------------------------------------------------------- the Drift (drift.js): rocks down out of the clouds over
// the Roost once you hold the Long Chain, 27 m apart; the Eyrie at the top, where the beasts hatched
const drift = new Drift({ world, fx, T, roost, tpl: { ...DT, post: keep.tpl.GrapplePost, heartMat: ps1Mat({ color: 0xff3048, emissive: true }) },
  avoid: [[castle.c.x, castle.c.z, 60], ...world.shrines.map((s) => [s.x, s.z, 20]), ...gales.sites.map((S) => [S.p.x, S.p.z, 35]), [vaultHole.p.x, vaultHole.p.z, 14], [world.treehouse.x, world.treehouse.z, 30]] });
window.__game.drift = drift;
drift.api = {
  sfx: (n, o) => sfx(n, o), fx,
  solved: (k) => G.dens[k] === 2,
  spawn: (kind, x, z, y) => enemies.spawn(kind, x, z, { y, dark: 'always' }),
  come: () => { sfx('quake', { vol: 0.8 }); cradleScene(() => driftBeats(ctx, drift, roost), () => { sfx('beam', { rate: 0.5 }); hud.banner('THE DRIFT', 'OVER THE ROOST'); pipSay('Look up, over the Roost! Rocks, with gold rings on. Miles apart!', 'driftcome'); }); },
  reached: (n) => {
    if (n === 1) pipSay("That's a long way down. Keep going, the rings go up and up!", 'drift1');
    if (n === DRIFT_N) whenFree(() => { if (seenOnce('eyrie') && !G.wardens.mother) cradleScene(() => eyrieTopBeats(ctx, drift)); else hud.banner('THE EYRIE', ''); });
  },
  fight: () => sfx('roar', { rate: 1.3, vol: 0.5 }),
  cleared: () => { sfx('sigil', { vol: 0.7 }); pipSay(G.wardens.mother ? 'A heart! She left it for us, floating over the nest.' : 'Gone! Something red is floating over the nest...', 'driftclear'); },
  // the nest's bugs are gone: here comes whose nest it is (home: an older save, where the heart was taken before she was there)
  mother: () => { if (G.wardens.mother) return false; if (G.warden === 'mother') return true; if (!wardenIntro('mother')) MOTHER.due = true; return true; },
  home: () => { if (!G.wardens.mother && G.warden !== 'mother') MOTHER.due = true; },
  reward: () => {
    if (coop.gate('heart')) return false;
    player.maxHearts = Math.min(12, player.maxHearts + 1); player.hearts = player.maxHearts; coop.did('heart', player.maxHearts);
    hud.hearts(player.hearts, player.maxHearts); hud.banner('HEART CONTAINER', 'THE EYRIE');
    fx.sparks(player.pos.clone().add(V(0, 1, 0)), 0xffd060, 24, 5); fx.ring(player.pos.clone(), 0xff6070, 3, 0.5); sfx('sigil');
    dropGems(player.pos.clone().add(V(0, 0.8, 0)), 100);
    later(1.2, () => cradleScene(() => eyrieBeats(ctx, drift, goldEgg), null, () => { G.eggShown = true; }));
    return true;
  },
};
function loadVault(v) {
  const h = vaultHole, P = h.prog, room = grottos.rooms[grottos.holes.indexOf(h)];
  const st = v?.[0] | 0;
  P.a = !!v?.[1]; P.b = !!v?.[2]; P.won = !!v?.[3]; P.done = !!v?.[4];
  if (st >= 1) raiseVaultNow(grottos, h);
  else { h.state = 0; h.rise = 0; h.found = false; h.mesh.visible = false; if (h.solids) { for (const so of h.solids) world.removeSolid(so); h.solids = null; } }
  if (grottos.cur === room) room.reset();
}
// ---------------------------------------------------------------- the Beasts' Cradle (cradle.js): the expansion's story
// The settlers send you after their beast's tracks, Wren to the Roost, Tilda to the Windkeepers' rings, Elder Bram to
// their vault and, after the nest, to the truth. Scenes for each thing that rises or comes down (cradleScene: a plain
// banner and a word from Pip when the hero isn't free to watch). The fourth egg: gold, unhatched, in the nest
const goldEgg = (() => {
  // (in the gap the three shells leave: drift.js sets them at 0.4, 2.5 and 4.6 radians round the middle)
  const e = eggModel(0xfff070), E = drift.eyrie.c, a = 5.64;
  e.position.set(E.x + Math.sin(a) * 0.62, E.y + 0.12, E.z + Math.cos(a) * 0.62); e.rotation.set(0, a, 0); e.scale.multiplyScalar(1.3);
  e.userData.a = a;
  e.userData.cols = []; e.traverse((o) => { const u = o.material?.uniforms?.uColor; if (u) e.userData.cols.push(u.value); });   // (it shimmers: whole and bright, not a sand shell)
  e.visible = false;
  drift.group.add(e);
  const halo = world.glow(0xffd040, 2.0); halo.position.set(0, 0.45, 0); halo.material.opacity = 0.45; e.add(halo);
  e.userData.halo = halo;
  return e;
})();
window.__game.goldEgg = goldEgg;
// ---------------------------------------------------------------- the Cradle's bosses (wardens.js): what's moved into each
// den, the vault's last guard, and whose nest the Eyrie is. Each wakes in a scene (HERO 1's), fights, and is beaten for
// good (G.wardens, saved). A save that had its prize already still has its boss to fight: gems, then
const WARDENS = makeWardens({ scene, fx, enemies, proj, sfx: (n, o) => sfx(n, o), world, T });
window.__game.wardens = WARDENS;
const MOTHER = { due: false };   // (she's coming, as soon as HERO 1 is free to see it)
const WARDEN_MUSIC = { gloop: 'boar', digsby: 'maw', chill: 'yak', bluster: 'shell', mother: 'summit' };
const denRoom = (k) => grottos.rooms[grottos.holes.findIndex((h) => h.den === k)];
const vaultRoomOf = () => grottos.rooms[grottos.holes.indexOf(vaultHole)];
for (const k of [0, 1, 2]) { const r = denRoom(k); if (r) r.boss = WARDENS[WARDEN_KEYS[k]]; }
if (vaultRoomOf()) vaultRoomOf().boss = WARDENS.bluster;
const wardenRoom = (key) => ({ gloop: denRoom(0), digsby: denRoom(1), chill: denRoom(2), bluster: vaultRoomOf() }[key] || null);
// in its place, waiting
function wardenPlace(key) {
  const b = WARDENS[key], r = wardenRoom(key);
  if (r) { const A = r.arena; b.place({ ...A, c: A.c.clone().setY(A.y) }, A.c.clone().setY(A.y).add(V(0, 0, key === 'bluster' ? 1 : 2)), Math.PI); }
  else { const E = drift.eyrie; b.place({ c: E.c.clone(), y: E.c.y, rad: E.r - 1 }, E.c.clone().add(V(0, 5, 0)), 0); }
  return b;
}
// the wake-up, then the fight. False (and a word) for a guest: it's HERO 1's to start
function wardenIntro(key) {
  if (coop.lead('Something big is in here. Bring HERO 1!')) return false;
  if (G.warden || G.state !== 'play' || G.cine || G.talking || player.dead || player.state === 'dead') return false;
  if (key === 'mother' && riding()) { const on = riding(); on.dismount(player); }
  const b = wardenPlace(key);
  audio.music(null, 1.2);
  player.target = null;
  if (!partyStory(WARDEN_SCENES[key](ctx, b), () => wardenFight(key), 'cradle')) return false;
  G.cine.freeze = true;
  return true;
}
function wardenFight(key) {
  const b = WARDENS[key], r = wardenRoom(key);
  if (b.state === 'dormant') wardenPlace(key);
  G.warden = key;
  if (r) { if (r.vault) r.shutIn(); else { r.fight = true; r.bars.close(); } }
  else MOTHER.due = false;
  b.startFight();
  audio.music(WARDEN_MUSIC[key], 1);
  hud.bossBar(true, b.name, 1);
  faceToward(b.pos);
}
// out of it (left, fallen a long way): it goes back to sleep, as it was
function wardenQuit() {
  const key = G.warden;
  if (!key) return;
  G.warden = null;
  WARDENS[key].sleep();
  if (JOINED[key]) JOINED[key] = false;
  hud.bossBar(false);
  if (key === 'mother') { (drift.done ||= {})[DRIFT_N] = false; drift.fightAt = 0; audio.music('overworld', 2); }
}
// what Pip says: [line, key, not again for]
const WARDEN_SAY = {
  gloop: {
    clank: ['Hitting him just makes him wobble! Wait for the big jump, then hit what he swallowed.', 'kgclank', 18], big: ['He\'s gone up! Get out from under his shadow!', 'kgbig', 25],
    baked: ['The fire dried him right out! Now, hit what\'s shining!', 'kgbake', 20], open: ['Splat! Hit the shiny thing, quick!', 'kgopen', 25], shut: ['He\'s pulling himself together. Literally. Ew.', 'kgshut', 45],
  },
  digsby: {
    clank: ['That shell\'s too hard. Get him on his back!', 'dgclank', 18], warn: ['The sand\'s shaking! MOVE!', 'dgwarn', 25], popped: ['Ha! The hammer popped him right up!', 'dgpop', 30], reflect: ['Right back down his throat!', 'dgref', 30],
    open: ['He\'s on his back! Get him in the belly!', 'dgopen', 25], shut: ['He\'s digging back in!', 'dgshut', 45],
  },
  chill: {
    clank: ['He\'s solid rock! Hit him with something heavy: a kick, a charged blow, the hammer.', 'bcclank', 18], crack: ['He\'s cracking! Keep at it!', 'bccrack', 20], ring: ['Jump the ring! Just like Frosthorn\'s.', 'bcring', 20], boulder: ['He\'s throwing things! Shield up, or swat it back at him!', 'bcboul', 40], reflect: ['Right in the rocks! He\'s coming apart!', 'bcref', 30],
    open: ['He\'s in bits! Hit the glowing bit!', 'bcopen', 25], shut: ['He\'s building himself again!', 'bcshut', 45],
  },
  bluster: {
    clank: ['It\'s just armour! Wait till he\'s dizzy, or stuck, then hit him.', 'obclank', 18], whirl: ['Keep away till he runs out of puff!', 'obwhirl', 30], dizzy: ['He\'s dizzy! Pound him with the hammer!', 'obdizzy', 20], stuck: ['His swords are stuck! Pound him, quick!', 'obstuck', 20], hitit: ['Keep hitting! That helmet\'s coming loose!', 'obhit', 25], reflect: ['Ha! Right back at him. He\'s seeing stars!', 'obref', 30], call: ['He\'s called his breezes in! Mind the little ones!', 'obcall', 60],
    open: ['His head\'s off! That\'s him in there, the windy bit. Hit it!', 'obopen', 25], shut: ['He\'s got his head back on.', 'obshut', 45],
  },
  mother: {
    gust: ['She\'s going to blow! Run at her, or get behind your shield!', 'gmgust', 25], dive: ['Here she comes! Roll out of the way, or take it on your shield!', 'gmdive', 25], reel: ['She\'s tired! That gold ring on her leg: the Chainshot!', 'gmreel', 12], blocked: ['She flew right into your shield! Now, the ring on her leg!', 'gmblock', 20],
    open: ['You pulled her down! Now, hero!', 'gmopen', 25], shut: ['Up she goes again!', 'gmshut', 45],
  },
};
for (const key of WARDEN_KEYS) {
  const b = WARDENS[key], say = (k) => { const l = WARDEN_SAY[key][k]; if (l && G.warden === key) pipSay(l[0], l[1], l[2]); };
  Object.assign(b.hooks, {
    hp: (hp, max) => { if (G.warden === key) hud.bossBar(true, b.name, hp / max); },
    clank: () => { G.hitstop = Math.max(G.hitstop, 0.04); player.hv.addScaledVector(player.F, -2.5); say('clank'); },
    hurt: () => { sfx('hit'); G.hitstop = Math.max(G.hitstop, 0.05); },
    open: () => { G.slow = Math.max(G.slow, 0.45); say('open'); },
    shut: () => say('shut'),
    hint: (k) => say(k),
    dying: () => { G.slow = 2; audio.music(null, 1.5); sfx('roar', { at: b.pos, ref: 10, rate: 0.6 }); for (const e of enemies.list) if (e.summoned && !e.dead && !e.isBoss && e.pos.distanceTo(b.pos) < 30) { e.split = true; e.lit = undefined; enemies.kill(e, player); } },
    defeated: (at) => wardenDown(key, at),
  });
}
const WARDEN_END = { gloop: ['KING GLOOP', 'Dethroned'], digsby: ['DIGSBY', 'Dug his last hole'], chill: ['BIG CHILL', 'Chilled out'], bluster: ['OLD BLUSTER', 'Out of puff'], mother: ['THE GALE MOTHER', 'Home at last'] };
function wardenDown(key, at) {
  const b = WARDENS[key], r = wardenRoom(key), k = WARDEN_KEYS.indexOf(key);
  G.wardens[key] = true; G.warden = null;
  JOINED[key] = false;
  hud.bossBar(false);
  hud.banner(...WARDEN_END[key]);
  sfx('kill', { rate: 0.6, vol: 1.2 }); sfx('fanfare', { vol: 0.8 });
  const paid = k < 3 ? G.dens[k] === 2 : key === 'bluster' ? !!vaultHole.prog.done : drift.state === 2;   // (its prize had already: gems for the fight)
  dropGems(at.clone(), paid ? 60 : 25); spawnHeart(at.clone()); if (G.hasMagic) spawnMagic(at.clone(), 'orb');
  const M = k < 3 ? r.mural : null;
  if (M) M.hold = true;
  const scene = (beats, then) => {   // (the last word, HERO 1's, if they're up to see it)
    const go = () => { if (coop.guest) { later(3, then); return; }   // (HERO 1's scene: this waits it out)
      if (!player.dead && player.state !== 'dead' && G.state === 'play' && !G.cine) {
        const loot = pickups.filter((m) => m.visible && m.position.distanceTo(at) < 16);   // (its gems wait till it's had its say)
        if (runScene(() => { for (const m of loot) m.visible = false; ctx.tidy(() => { for (const m of loot) { m.visible = true; m.userData.life = Math.max(m.userData.life || 0, 18); } }); return beats(); }, then)) return;
      }
      then(); };
    later(1.6, go);
  };
  if (k < 3) {   // (how it leaves; then what's on the wall behind where it sat)
    const found = [0, 1, 2].filter((i) => G.wardens[WARDEN_KEYS[i]]).length;
    audio.music('keep', 2);
    scene(() => [...WARDEN_SCENES[key + 'End'](ctx, b), ...muralBeats(ctx, r, found)], () => { M.hold = false; M.want = 1; b.sleep(); r.won(); });
    return;
  }
  if (key === 'bluster') { audio.music('keep', 2); scene(() => WARDEN_SCENES.blusterEnd(ctx, b), () => { r.won(); wardenRest(); }); }
  else { audio.music('overworld', 2); scene(() => WARDEN_SCENES.motherEnd(ctx, b), () => { if (!coop.guest) { const E = drift.eyrie, a = E.a + 0.4 + Math.PI; player.spawn(V(E.c.x + Math.sin(a) * 4.6, E.c.y + 0.3, E.c.z + Math.cos(a) * 4.6), a + Math.PI); rig.yaw = player.facing + Math.PI; rig.snap = true; } drift.won(drift.api); wardenRest(); if (paid) pipSay('She\'s settling in. I don\'t think she\'s leaving that nest again.', 'motherhome'); }); }
}
// off duty: Old Bluster sat against the vault's wall, the Gale Mother on her nest's rim (after a fight, or a load)
function wardenRest() {
  if (G.wardens.bluster && vaultRoomOf()) { const A = vaultRoomOf().arena; WARDENS.bluster.rest(V(A.c.x - 4.4, A.y, A.c.z + A.hz - 3.2), 2.2); }
  if (G.wardens.mother) { const E = drift.eyrie, a = E.a + 0.4; WARDENS.mother.rest(V(E.c.x + Math.sin(a) * 5.2, E.c.y, E.c.z + Math.cos(a) * 5.2), a + Math.PI); }
}
function wardenTick(gdt) {
  for (const key of WARDEN_KEYS) WARDENS[key].update(gdt, player, G.time);
  const m = WARDENS.mother, E = drift.eyrie, p = player.pos;
  if (G.wardens.mother) { if (m.state === 'dormant' && drift.state >= 1) wardenRest(); if (m.state === 'dead') m.root.visible = drift.state >= 1; }
  if (G.wardens.bluster && G.inGrotto?.vault) {
    if (WARDENS.bluster.state === 'dormant') wardenRest();
    const o = WARDENS.bluster;
    if (o.state === 'dead' && p.distanceTo(o.pos) < 2.6) autoSay('OLD BLUSTER', OB_LINES[Math.floor(G.time / 20) % OB_LINES.length], { color: '#bff4ff', pitch: 0.62 }, 'obrest', 20);
  }
  if (MOTHER.due && !coop.guest && !G.wardens.mother && !G.warden && !G.inGrotto && drift.onRock(p) === DRIFT_N && player.grounded) wardenIntro('mother');
  if (G.warden === 'mother' && m.fighting && !player.dead) {
    const d = Math.hypot(p.x - E.c.x, p.z - E.c.z);
    if (d > 75 || riding()) wardenQuit();   // (off and away: she waits)
    else if (p.y < E.c.y - 7) {   // blown off: she's fought for her nest, not to see anybody hurt. Half a heart, and back up
      const a = Math.atan2(p.x - E.c.x, p.z - E.c.z);
      player.toFree?.(0.1); player.spawn(V(E.c.x + Math.sin(a) * 3.6, E.c.y + 0.2, E.c.z + Math.cos(a) * 3.6), a + Math.PI); rig.snap = true;
      player.iframes = 0; player.hurt(1, V(E.c.x + Math.sin(a) * 9, E.c.y, E.c.z + Math.cos(a) * 9), false);
      sfx('wingbeat', { rate: 0.7 }); fx.ring(player.pos.clone(), 0xbff4ff, 3, 0.5);
      pipSay('She caught you and dropped you back up here! I don\'t think she wants you dead. Just... gone.', 'gmcatch', 60);
    }
  }
}
const OB_LINES = ['Sixty years, and they never even left me a chair.', 'If you see a Windkeeper, tell them I was on my feet the whole time.', 'There IS a draught. I knew it.', 'Somebody left a feather on my helmet. I\'m keeping it.', 'Lovely fight, that. Best I\'ve had. Only one I\'ve had.'];
// a few lines on a game clock: they wait out a pause, a menu or a scene, and a load drops them
const LATER = [];
function later(secs, fn) { LATER.push({ t: secs, fn }); }
function laterTick(dt) {
  if (G.state !== 'play') return;
  for (let i = LATER.length - 1; i >= 0; i--) if ((LATER[i].t -= dt) <= 0) { const f = LATER.splice(i, 1)[0].fn; try { f(); } catch (e) { console.warn(e); } }
}
// is the hero free to watch a scene: on foot, or on a horse on the ground (off it, and back on after)
function sceneFree() {
  if (G.state !== 'play' || G.cine || G.talking || G.mapOpen || G.wheel || player.dead || player.state === 'dead' || coop.guest
    || G.racing || G.voyage || archery.on || G.inIce || G.inKeep || G.inGharn || G.inJail || G.summit) return false;
  const on = riding();
  return !(on && player.pos.y - world.ground(player.pos.x, player.pos.z, player.pos.y + 1) > 1.5);
}
// a Cradle scene: HERO 1's in a lobby (the party watches). Pause skips it; whatever it moved is put back after, seen or
// skipped (c.tidy). cradleScene: only if the hero's free to watch; else the fallback (a banner), and on with it
function runScene(beats, onDone) {
  ctx.tidying = [];
  const on = riding();
  if (on) { on.dismount(player); G.talkMount = on; }
  let list;
  try { list = beats().filter(Boolean); } catch (e) { console.warn('[cradle] scene', e); tidyUp(ctx); return false; }
  if (!partyStory(list, () => { tidyUp(ctx); G.eyeAt = null; rig.yaw = player.facing + Math.PI; rig.snap = true; onDone?.(); }, 'cradle')) { tidyUp(ctx); return false; }
  G.cine.freeze = true;   // (the bugs hold still while you watch)
  G.cine.skip = () => {};
  return true;
}
function cradleScene(beats, fallback, onDone) {
  if (sceneFree() && runScene(beats, onDone)) return true;
  fallback?.(); onDone?.();
  return false;
}
// something to show once you've landed (off a chain, off the wind): within a few seconds, or not at all
const FREE = [];
function whenFree(fn, secs = 6) { FREE.push({ fn, t: secs }); }
function freeTick(dt) {
  const ok = G.state === 'play' && !G.cine && !G.talking && !player.dead && player.grounded && player.state === 'free';
  for (let i = 0; i < FREE.length; i++) {
    const f = FREE[i];
    if (ok) { FREE.splice(i, 1); try { f.fn(); } catch (e) { console.warn(e); } return; }
    if (G.state === 'play' && (f.t -= dt) <= 0) FREE.splice(i--, 1);
  }
}
function seenOnce(k) { if (G.cr.seen[k]) return false; G.cr.seen[k] = 1; return true; }
// the services the scenes ask for (cradle.js, finale.js, wardens.js)
const flock = new Flock(scene);
for (const k of [0, 1, 2]) if (denRoom(k)) denMural(denRoom(k));
const npcBy = (k) => (k === 'ollo' ? npcs.merchant : npcs.list.find((x) => x.f.key === k)) || null;
const film = new NestFilm({ scene, world, fx, sfx: (n, o) => sfx(n, o), drift, flock, egg: goldEgg, grunts, gharnScene: gharnSrcPast, clips: gltf.animations, heroRest, xt: XT, mother: WARDENS.mother,
  after: () => { if (G.wardens.mother) wardenRest(); else if (G.warden !== 'mother') WARDENS.mother.sleep(); } });
Object.assign(ctx, {
  scene, flock, film, egg: goldEgg, drift, roost, gales, mother: WARDENS.mother, hubH: HUB_H, wmap: null, rideY: 1.75, tidying: [],
  tidy: (fn) => ctx.tidying.push(fn), folk: npcBy, den: (k) => grottos.holes.find((h) => h.den === k), asked: (k) => !!G.cr.ask[k],
  feather: (sc) => { const f = featherModel(sc); f.scale.setScalar(sc); return f; },
  hat: () => { const h = WARDENS.digsby.hat.clone(); h.visible = true; h.scale.setScalar(0.75); return h; },
  motherHat: (h) => { G.motherHat?.removeFromParent(); G.motherHat = h; },
  hideHero: (on) => { player.root.visible = !on; fairy.visible = !on; if (!on) G.fairy = null; }, fade: (k) => fade(k),
});
window.__game.flock = flock; window.__game.film = film; window.__game.ctx = ctx; window.__game.runScene = runScene; window.__game.cradleScene = cradleScene;
// what the quest journal reads (quests.js)
const xz = (p) => (p ? [p.x, p.z] : null);
const folkAt = (k) => { const n = k === 'ollo' ? npcs.merchant : npcs.list.find((x) => x.f.key === k); return n ? [n.pos.x, n.pos.z] : null; };
function questCtx() {
  return {
    G, unlocked: !!world.unlocked, at: folkAt,
    castle: () => xz(castle.c), beam: () => (isle.pad?.visible ? xz(isle.pad.position) : null), fortDoor: () => xz(fortress.door),
    dens: G.dens, denAt: (k) => { const h = grottos.holes.find((x) => x.den === k); return h ? xz(h.rise >= 1 ? h.door : h.shrine) : null; },
    roost: { state: roost.state, seen: !!roost.seen }, roostAt: () => xz(roost.stair),
    gales: gales.sites.map((S) => ({ state: S.state, found: !!S.found, at: xz(S.p) })), galeNames: GALE_NAMES, cr: G.cr,
    vault: { risen: vaultHole.state >= 1, won: !!vaultHole.prog?.won, at: () => xz(vaultHole.door || vaultHole.p) },
    drift: { state: drift.state, reached: drift.reached || 0, n: DRIFT_N, at: () => xz(drift.eyrie.c) },
    fairyN: FAIRY_ROUND.length,
  };
}
// who has Cradle news ('cr:...'), fresh until they've been asked (G.cr.h): it comes before anything else they've got
const CRADLE_LAND = { fern: 0, saffron: 1, holly: 2 };
function cradleNews(n) {
  const k = n.f.key, C = G.cr;
  if (!C.open) return '';
  if (k in CRADLE_LAND) return G.dens[CRADLE_LAND[k]] === 2 ? 'cr:thanks' : 'cr:ask';
  if (k === 'wren') return G.dens.every((v) => v === 2) && roost.state < 2 ? 'cr:roost' : '';
  if (k === 'tilda') return !G.galeCharm && gales.sites.some((S) => S.found && G.dens[S.k] === 2) ? 'cr:winds' : '';
  if (k === 'bram') return drift.state === 2 ? (!G.cradleDone ? 'cr:cradle' : C.hatched ? '' : 'cr:hatch') : G.galeCharm && roost.state === 2 && !G.longChain ? 'cr:vault' : '';
  return '';
}
function cradleFresh(n) { const c = n.f ? cradleNews(n) : ''; return c && c !== 'cr:hatch' && !G.cr.h[n.f.key + ':' + c] ? c : ''; }
// a giver's news, the first time it's asked for: their scene (the settlers' thanks with gems from the village pot)
function cradleTalk(folk) {
  const k = folk.f.key, news = cradleFresh(folk), C = G.cr;
  if (!news || !sceneFree()) return false;
  const L = CRADLE_LAND[k], land = LANDS[L], heard = () => { C.h[k + ':' + news] = 1; };
  if (news === 'cr:ask') return runScene(() => askBeats(ctx, L, folk, npcBy(land.pal)), () => { heard(); C.ask[k] = 1; G.trackQ = land.id; });
  if (news === 'cr:thanks') {
    const S = gales.sites[L], ring = S.state < 2 ? S : null;
    return runScene(() => thanksBeats(ctx, L, folk, npcBy(land.pal), ring), () => {
      heard(); C.ask[k] = C.th[k] = 1; S.found = true; if (ring) G.trackQ = land.id;
      payBundle(50, 'FROM THE VILLAGE POT', `${folk.f.name[0]}${folk.f.name.slice(1).toLowerCase()}'s thanks!`);
    });
  }
  if (news === 'cr:winds') return runScene(() => songBeats(ctx, folk, gales.sites.find((S) => S.found && S.state < 2 && G.dens[S.k] === 2)), heard);
  if (news === 'cr:roost') return runScene(() => mapBeats(ctx, folk, !G.hasChain), () => { heard(); G.trackQ = 'roost'; });
  if (news === 'cr:vault') return runScene(() => humBeats(ctx, folk), () => { heard(); G.trackQ = 'vault'; });
  if (news === 'cr:cradle') return runScene(() => tellBeats(ctx, folk), () => {
    heard(); G.cradleDone = true; G.trackQ = 'cradle';
    for (const n of npcs.list) n.root.visible = true;
    payBundle(300, "THE WINDKEEPERS' TITHE", 'Sixty years in Bram\'s cellar!');
  });
  return false;
}
// a word on the newest find from anyone with one (once each), or a giver's reminder while their job's still open
function cradleLines(folk) {
  const k = folk.f.key, news = cradleNews(folk), again = news === 'cr:hatch' ? AGAIN['bram+'] : AGAIN[k];
  if (news && news !== 'cr:thanks' && !cradleFresh(folk) && again) return again;
  const ck = chatKey(G, { roost: roost.state, drift: drift.state }), lines = ck && CHAT[k]?.[ck];
  if (!lines || G.heard['cc:' + k] === ck) return null;
  G.heard['cc:' + k] = ck;
  return [...lines, ...npcs.lines(folk, G)];
}
// where the Cradle's story stands: open once the knock's been heard (a save from before it: once anything's been found)
G.cr = cradleStart();
function cradleStart(c = null) {
  const o = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? { ...x } : {});
  return { open: !!c?.open, h: o(c?.h), ask: o(c?.ask), th: o(c?.th), seen: o(c?.seen), hatched: !!c?.hatched, name: typeof c?.name === 'string' ? c.name.slice(0, 24) : '' };
}
function loadCradle(d) {
  const C = G.cr = cradleStart(d.cr && typeof d.cr === 'object' ? d.cr : null);
  C.open ||= G.dens.some((n) => n > 0) || roost.state > 0 || gales.sites.some((S) => S.state > 0);
  C.hatched &&= !!G.cradleDone;
  if (!d.cr) {   // (an older save: what it's been told)
    for (const [k, v] of Object.entries(G.heard)) if (typeof v === 'string' && v.startsWith('cr:')) C.h[k + ':' + v] = 1;
    for (const [k, L] of Object.entries(CRADLE_LAND)) if (G.dens[L] > 0) { C.ask[k] = 1; C.h[k + ':cr:ask'] = 1; }
    for (const [k, v] of Object.entries(C.h)) if (v && k.endsWith(':cr:thanks')) C.th[k.split(':')[0]] = 1;
    if (roost.state === 2) C.seen.roost = 1;
    if (gales.sites.some((S) => S.state > 0)) C.seen.spire = 1;
    if (G.cradleDone) { G.cradleDone = false; delete C.h['bram:cr:cradle']; }   // (Elder Bram has a good deal more to say about it now)
  }
  Object.assign(KNOCK, { t: 0 }); FREE.length = 0; G.flockBusy = false; NAMING.on = false; flock.hide();
  if (C.hatched && !G.motherHat) { const h = ctx.hat(); wearHat(h); }
}
function wearHat(h) { h.scale.setScalar(0.85); h.position.set(0, 0.46, -0.04); h.rotation.set(-0.1, 0, 0.14); WARDENS.mother.head.add(h); ctx.motherHat(h); }
// THE KNOCK: a little while after the end, out in the open with nothing going on
const KNOCK = { t: 0 }, NAMING = { on: false }, NO_BEASTS = [false, false, false];
function knockTick(dt) {
  if (G.cr.open || !G.gharnDone || !sceneFree() || G.inGrotto || player.target || !player.grounded || player.state !== 'free') return;
  if ((KNOCK.t += dt) < 8) return;
  KNOCK.t = 4;   // (not a good moment after all: again in a bit)
  cradleScene(() => knockBeats(ctx), null, () => { if (!G.trackQ) G.trackQ = 'knock'; });
  G.cr.open = true;   // (scene or no scene: the quest's on)
}
// THE HATCHING: the four feathers back at the nest. Then the ride home, the village, a name, and THE END (AGAIN)
function hatchTick() {
  if (NAMING.on && G.state === 'play') namedScene(NAMES[0].name);   // (backed out of the naming: Kip names it)
  if (G.cr.hatched || !G.cradleDone || !G.wardens.mother || drift.state !== 2 || coop.guest) return;
  const p = player.pos, E = drift.eyrie.c;
  if (Math.hypot(p.x - E.x, p.z - E.z) > 3.6 || Math.abs(p.y - E.y) > 2 || !sceneFree() || !player.grounded) return;
  hatchScene();
}
function hatchScene() {
  G.flockBusy = true;
  runScene(() => hatchBeats(ctx), () => {
    G.cr.hatched = true; G.eggShown = false; goldEgg.visible = false;
    homeScene();
  });
}
function homeScene() {
  G.flockBusy = true; G.talkMount = null;
  fade(1);
  runScene(() => homeBeats(ctx), () => {
    fade(0);
    NAMING.on = true;
    askChoice('WHAT\'S ITS NAME?', NAMES.map((N) => ({ t: N.name, a: () => namedScene(N.name) })));
  });
}
function namedScene(name) {
  NAMING.on = false;
  G.cr.name = name;
  runScene(() => namedBeats(ctx, name), () => { showEnd('cradle'); try { const i = pickSlot(); if (writeSave(i, snapshot())) G.slot = i; } catch { /* not kept */ } });
}
// after it all: the three and their mother up at the nest; the gold one down in Hollowmere, minding Kip
function flockTick(dt, t) {
  if (G.flockBusy || film.on) return;
  const C = G.cr, out = C.hatched && !G.inKeep && !G.inGrotto && !G.inSky && !G.inGharn && !G.inJail && !G.summit && !G.inIce;
  if (!out) { if (flock.list.some((c) => c.root.visible)) flock.hide(); return; }
  const p = player.pos, E = drift.eyrie.c, kip = npcBy('kip');
  flock.list.forEach((c, i) => {
    const gold = i === 3, home = gold ? kip?.home : E;
    if (!home || Math.hypot(p.x - home.x, p.z - home.z) > 110) { c.hide(); return; }
    const floor = (x, z) => world.ground(x, z, home.y + 2.5);
    if (!c.root.visible) { const a = i * 2.1, q = V(home.x + Math.sin(a) * 1.2, 0, home.z + Math.cos(a) * 1.2); q.y = floor(q.x, q.z); c.at(q, a); c.sc = 1; c.y = 0; c.sleep = 0; c.wt = rnd(0, 2); c.goal = null; }
    const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z), near = d < 9 && Math.abs(p.y - c.pos.y) < 3 && Math.hypot(p.x - home.x, p.z - home.z) < (gold ? 16 : 5);
    if (near && d > 1.5) { c.goal = p; c.wt = 0.6; if (c.to(p, 3.6, dt, 1.4)) c.face(p, dt); }   // (there you are!)
    else if (near) {
      c.hop *= Math.max(0, 1 - dt * 6); c.face(p, dt, 5);
      if ((c.lv = (c.lv ?? 1) - dt) < 0) { c.lv = rnd(3, 6); c.peep((n, o) => sfx(n, o)); fx.sprite(c.pos.clone().add(V(0, 1.1, 0)), 0xff7a9a, { v: V(0, 0.8, 0), life: 1, size: 0.28 }); }
    } else {
      if ((c.wt -= dt) < 0) { c.wt = rnd(1.2, 3.6); const a = rnd(0, 6.28), r = rnd(0.3, gold ? 2.4 : 1.3); c.goal = V(home.x + Math.sin(a) * r, 0, home.z + Math.cos(a) * r); if (Math.random() < 0.3) c.peep((n, o) => sfx(n, o)); }
      if (c.goal && c.goal !== p) c.to(c.goal, 1.5, dt); else c.goal = null;
    }
    const y = floor(c.pos.x, c.pos.z); c.pos.y = Math.abs(y - c.pos.y) > 1.5 ? c.pos.y : y;
    c.show(dt, t);
  });
}
// ---------------------------------------------------------------- the quest journal (quests.js): pause > QUESTS
// NEW QUEST / QUEST COMPLETE, as they happen (a boot or a load starts quiet); one at a time, once you're free to read
const qwatch = new QuestWatch(), QPOP = { q: [], t: 0, look: 0 };
function questTick(dt) {
  if ((QPOP.look -= dt) <= 0 && (G.state === 'play' || G.state === 'cine')) {
    QPOP.look = 0.5;
    for (const ch of qwatch.diff(questCtx())) {
      if (ch.kind === 'done' || !ch.q.quiet) QPOP.q.push(ch);   // (quiet: its scene has said so)
      if (ch.kind === 'done' && ch.q.id === G.trackQ) G.trackQ = nextCradle(ch.q.id);   // (the Cradle's next chapter takes over the compass)
    }
  }
  if (QPOP.t > 0) { if ((QPOP.t -= dt) <= 0) $('qpop').classList.remove('on'); return; }
  if (!QPOP.q.length || G.state !== 'play' || G.mapOpen || G.talking) return;   // (Pip's passing line is at the bottom: no need to wait for it)
  const ch = QPOP.q.shift(), st = allStates(questCtx()).find((s) => s.q.id === ch.q.id);
  $('qpop').innerHTML = `<small>${t3d(ch.kind === 'done' ? 'QUEST COMPLETE' : 'NEW QUEST')}</small><b>${t3d(ch.q.title)}</b>${ch.kind === 'new' && st?.cur ? `<span>${t3d(st.cur.t)}</span>` : ''}`;
  $('qpop').classList.toggle('done', ch.kind === 'done');
  $('qpop').classList.add('on');
  QPOP.t = 4.2;
  sfx(ch.kind === 'done' ? 'fanfare' : 'puzzle', { vol: 0.55 });
}
function questsQuiet() {
  FREE.length = 0; qwatch.reset(); QPOP.q.length = 0; QPOP.t = 0; $('qpop')?.classList.remove('on'); LATER.length = 0; }
const CRADLE_ORDER = ['moss', 'sand', 'snow', 'knock', 'roost', 'vault', 'drift', 'cradle'];
const nextCradle = (id) => { if (!CRADLE_ORDER.includes(id)) return null; const st = allStates(questCtx()); return CRADLE_ORDER.find((k) => { const s = st.find((x) => x.q.id === k); return s?.started && !s.done; }) || null; };
// the journal's pages: the quests under way (the tracked one first), then the finished ones; a quest's own page
const KIND_ORDER = { story: 0, cradle: 1, side: 2 };
function questItems() {
  const sts = allStates(questCtx()).filter((s) => s.started);
  const on = sts.filter((s) => !s.done).sort((a, b) => (b.q.id === G.trackQ) - (a.q.id === G.trackQ) || KIND_ORDER[a.q.kind] - KIND_ORDER[b.q.kind]);
  const row = (s) => ({ t: `${s.q.title} &nbsp;${s.q.id === G.trackQ ? 'TRACKED' : s.done ? 'DONE' : KIND[s.q.kind]}`, raw: true, dim: s.done,
    a: () => { MENU.qsel = MENU.sel; openMenu('quest:' + s.q.id); } });
  return [...on.map(row), ...sts.filter((s) => s.done).map(row), { t: 'BACK', a: () => menuBack() }];
}
function questPage(id) {
  const s = allStates(questCtx()).find((x) => x.q.id === id);
  if (!s) return [{ t: 'BACK', a: () => menuBack() }];
  const rows = [{ t: `${KIND[s.q.kind]} &nbsp;${s.q.giver}`, raw: true, dim: true, a: () => {} },
    ...s.steps.map((st) => ({ t: `${st.t} &nbsp;${st.done ? 'DONE' : st === s.cur ? 'NOW' : ''}`, raw: true, dim: st.done, a: () => {} }))];
  const tracked = G.trackQ === id;
  if (!s.done) rows.push({ t: tracked ? 'STOP TRACKING' : 'TRACK ON THE COMPASS', a: () => { G.trackQ = tracked ? null : id; sfx('tick', { rate: 1.3 }); MENU.msg = tracked ? 'THE COMPASS FOLLOWS THE STORY AGAIN' : 'THE COMPASS AND THE MAP FOLLOW THIS QUEST'; renderMenu(); } });
  rows.push({ t: 'BACK', a: () => menuBack() });
  return rows;
}
// ---------------------------------------------------------------- Wren's map (map.js): what you've walked is drawn in
const wmap = new WorldMap(world, ISLAND_R, [{ map: 0x4f8f3c }, { map: 0xd9b46e }, { map: 0xdfe9f2 }]);
window.__game.wmap = ctx.wmap = wmap;
const mmapC = $('mmap'), bigC = $('bigc');
function exploreTick(dt) {
  if (G.inKeep || G.inGrotto || G.summit || G.inGharn || G.inJail) return;
  G.exploreT = (G.exploreT || 0) - dt;
  if (G.exploreT > 0) return;
  G.exploreT = 0.25;
  wmap.reveal(player.pos.x, player.pos.z, 30);
  G.mapPct = wmap.pct;
  for (const h of grottos.holes) if (!h.found && ((h.den == null && !h.doorRoom) || h.rise >= 1) && Math.hypot(h.p.x - player.pos.x, h.p.z - player.pos.z) < 16) h.found = true;
}
// where the story wants you next (the compass's fourth mark, the map's star), act by act and after the end. (The
// three land marks show the sigils, then the beasts)
function objectivePoint() {
  if (G.inGharn || G.inJail || G.racing || G.voyage || archery.on) return null;
  const at = (k) => { const n = k === 'ollo' ? npcs.merchant : npcs.list.find((x) => x.f.key === k); return n ? [n.pos.x, n.pos.z] : null; };
  const roof = () => [fortress.door.x, fortress.door.z];
  if (G.trackQ) { const tp = trackedPoint(G.trackQ, questCtx()); if (tp) return tp; }   // (a quest tracked in the journal)
  // act 1: Bram, the sigils (their marks), home to Bram with all three, the thief at the stone, the sword
  if (!G.metBram) return at('bram');
  if (!world.unlocked) return G.got.every(Boolean) ? at('bram') : null;
  if (!G.swordDrawn) return [0, 0];
  // act 2: the beasts (their marks), Bram with the news, the keep's gate
  if (!G.beastsDone) return null;
  if (!G.hasBow) return at('bram');
  if (!G.throneDone) return [castle.c.x, castle.c.z];
  // act 3: the beam to the sky base
  if (!G.won) return G.skyOpen && !G.skyDone && isle.pad?.visible ? [isle.pad.position.x, isle.pad.position.z] : at('bram');
  // after the end: the horses, Kip's hay, Bram's last word, the door, the key, the tournament and the race, the hall
  if (G.gharnDone) { const cq = allStates(questCtx()).find((s) => s.q.kind === 'cradle' && s.started && !s.done); return cq?.cur?.at || null; }   // (then the Cradle)
  if (!G.hasHorse || !G.hasPegasus) return at('ollo');
  if (!G.kipHay) return at('kip');
  if (!G.fortRevealed) return at('bram');
  if (!G.fortDoorSeen) return roof();
  if (!G.keyQuest) return at('bram');
  if (G.keyQuest === 1) return at('ollo');
  if (!G.fortKey) {
    if (!G.tourneyAsk) return at('oska');
    if (!G.archeryWon) return at('saffron');
    if (G.coins < 999 && !G.raceWon) return G.raceAsk ? at('bramble') : at('kip');
    return at('ollo');
  }
  return roof();
}
const BIOME_HEX = ['#6ad04a', '#ffb040', '#9fe8ff'];
function mapMarks() {
  const out = [];
  if (G.huntOn && G.swordDrawn) beasts.forEach((b, k) => { if (!G.beasts[k]) out.push({ x: b.home.x, z: b.home.z, kind: 'hunt', r: 34 }); });
  for (const s of world.shrines) out.push({ x: s.x, z: s.z, kind: 'shrine', color: BIOME_HEX[s.k], done: s.collected && (!G.huntOn || G.beasts[s.k]) });
  for (const h of grottos.holes) if (h.found) out.push({ x: h.p.x, z: h.p.z, kind: 'hole', color: h.den != null || h.doorRoom ? '#e8c070' : h.fountain ? '#ff9ad8' : '#bfefff' });
  if (roost.state >= 1 || roost.seen) out.push({ x: roost.c.x, z: roost.c.z, kind: 'shrine', color: '#e8c070', done: roost.state === 2 });
  for (const S of gales.sites) if (S.found) out.push({ x: S.p.x, z: S.p.z, kind: 'shrine', color: '#9feaff', done: S.state === 2 });
  if (drift.state >= 1) out.push({ x: drift.eyrie.c.x, z: drift.eyrie.c.z, kind: 'shrine', color: '#ffe8a0', done: drift.state === 2 });
  out.push({ x: world.treehouse.x, z: world.treehouse.z, kind: 'home', color: '#e8c070' });
  out.push({ x: olloAt.x, z: olloAt.z, kind: 'shop', color: '#ff9ad8' });
  out.push(...coop.marks());   // the other heroes in a lobby
  beasts.forEach((b, k) => { if (G.beasts[k]) { const s = world.shrines[k]; out.push({ x: s.x + 9, z: s.z + 9, kind: 'home', color: '#c8a070' }); } });
  if (G.bossDone && !G.skyDone && castle.progress > 0) out.push({ x: castle.c.x, z: castle.c.z, kind: 'shrine', color: '#4a2a6a' });
  const o = objectivePoint();
  if (o) out.push({ x: o[0], z: o[1], kind: 'goal', color: '#ffe040' });
  return out;
}
// the corner map: the island with the map; a dungeon's rooms only with that dungeon's map
function drawMinimap() {
  const out = !G.inKeep && !under() && !G.summit;
  mmapC.classList.toggle('hidden', !(out && G.hasMap && G.state === 'play' && !G.mapOpen));
  if (out && G.hasMap && !G.mapOpen) wmap.drawMini(mmapC, player.pos, player.facing, mapMarks(), G.time);
}
// SELECT / M: the big map. Outside: the island (pan with the stick or WASD, J / X zooms). In a dungeon: its rooms
function openMap() {
  if (!G.inKeep && !G.hasMap) { pipToast('No map yet! Wren in the village draws them.', 15); return; }
  if (under()) return;
  G.mapOpen = { x: player.pos.x, z: player.pos.z, zoom: 2, relock: document.pointerLockElement === canvas };
  try { document.exitPointerLock?.(); } catch { /* fine */ }   // (the cursor's back: drag the map, wheel it)
  mmapC.classList.add('hidden'); kmap.classList.add('hidden');
  $('bigmap').classList.remove('hidden');
  $('bmtitle').innerHTML = t3d(G.inKeep ? (G.inSky ? 'THE SKY BASE' : 'THE HIVE KEEP') : 'THE THREE LANDS');
  sfx('wheel', { rate: 0.8 });
}
// the big map by hand: a drag pans (the ground under the pointer stays under it), the wheel or a pinch zooms toward the
// pointer, a finger held still finds you again
const mapPts = new Map();   // (pointers down on the map)
const mapK = (zoom) => (wmap.R * 2) / zoom / bigC.getBoundingClientRect().width;   // world units a screen pixel spans
function mapZoomAt(z, px, py) {
  const M = G.mapOpen, b = bigC.getBoundingClientRect();
  z = Math.max(1, Math.min(6, z));
  const d = mapK(M.zoom) - mapK(z);
  M.x += (px - b.left - b.width / 2) * d; M.z += (py - b.top - b.height / 2) * d;
  M.zoom = z;
}
bigC.addEventListener('pointerdown', (ev) => {
  const M = G.mapOpen; if (!M) return;
  ev.preventDefault();
  try { bigC.setPointerCapture(ev.pointerId); } catch { /* fine */ }
  const p = { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, t0: performance.now() };
  mapPts.set(ev.pointerId, p);
  M.hold = mapPts.size === 1 && ev.pointerType === 'touch' ? p : null;
  bigC.classList.add('drag');
});
bigC.addEventListener('pointermove', (ev) => {
  const M = G.mapOpen, p = mapPts.get(ev.pointerId); if (!M || !p) return;
  if (mapPts.size > 1) {   // two fingers: pinch, and pan by their middle
    const [a, b] = mapPts.values();
    const d0 = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    p.x = ev.clientX; p.y = ev.clientY;
    const d1 = Math.hypot(a.x - b.x, a.y - b.y), nx = (a.x + b.x) / 2, ny = (a.y + b.y) / 2;
    const k = mapK(M.zoom);
    M.x -= (nx - mx) * k; M.z -= (ny - my) * k;
    if (d0 > 8) mapZoomAt(M.zoom * d1 / d0, nx, ny);
    M.hold = null;
    return;
  }
  const k = mapK(M.zoom);
  M.x -= (ev.clientX - p.x) * k; M.z -= (ev.clientY - p.y) * k;
  p.x = ev.clientX; p.y = ev.clientY;
  if (M.hold && Math.hypot(p.x - p.x0, p.y - p.y0) > 12) M.hold = null;   // (moved: a drag, not a hold)
});
const mapUp = (ev) => { mapPts.delete(ev.pointerId); if (G.mapOpen) G.mapOpen.hold = null; if (!mapPts.size) bigC.classList.remove('drag'); };
bigC.addEventListener('pointerup', mapUp);
bigC.addEventListener('pointercancel', mapUp);
function closeMap() {
  const relock = G.mapOpen?.relock;
  G.mapOpen = null; mapPts.clear(); bigC.classList.remove('drag');
  $('bigmap').classList.add('hidden'); sfx('wheel', { rate: 1.2 });
  if (relock) lockPointer(true);   // (the mouse turns the camera again, no extra click)
}
$('bigmap').addEventListener('wheel', (ev) => {
  const M = G.mapOpen; if (!M) return;
  ev.preventDefault();
  if (G.inKeep) return;
  const dy = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1);
  mapZoomAt(M.zoom * Math.exp(-dy * 0.0015), ev.clientX, ev.clientY);
}, { passive: false });
$('bigmap').addEventListener('pointerdown', (ev) => { if (G.mapOpen && ev.target !== bigC) closeMap(); });
bigC.addEventListener('auxclick', (ev) => { if (G.mapOpen && ev.button === 1) { ev.preventDefault(); G.mapOpen.center = true; } });
bigC.addEventListener('mousedown', (ev) => { if (G.mapOpen && ev.button === 1) { ev.preventDefault(); G.mapOpen.center = true; } });
function updateBigMap(inp, dt) {
  const M = G.mapOpen;
  if (inp.map || inp.back || inp.pause || inp.roll) { closeMap(); return; }
  const close = { kb: `${devIcons('M / SELECT')}  CLOSE`, pad: `${devIcons('SHIFT / B')}  CLOSE`, touch: `${binds.touchIcon('tap')} OUTSIDE  CLOSE` }[DEV.mode];
  if (G.inKeep) {
    drawKeepMap(bigC, 26, true);
    mapHint(DEV.mode === 'touch' ? (dun.hasMap ? '' : 'ROOMS YOU HAVE SEEN') : dun.hasMap ? close : `ROOMS YOU HAVE SEEN  \u00b7  ${close}`);
    return;
  }
  M.zoom = Math.max(1, Math.min(6, M.zoom * Math.exp(-(inp.padCamY || 0) * 2.2 * dt)));
  if (M.hold && performance.now() - M.hold.t0 > 450) { M.hold = null; M.center = true; navigator.vibrate?.(15); }   // (a finger held still)
  if (inp.jump || inp.sword || M.center) { M.x = player.pos.x; M.z = player.pos.z; M.center = false; sfx('wheel', { rate: 1.5, vol: 0.5 }); }   // (Space / Y, middle click, a held finger: back to you)
  const sp = 160 / M.zoom;
  M.x += ((inp.ix || 0) + (inp.camKeys || 0)) * sp * dt; M.z += (-(inp.iy || 0) + (inp.camKeysY || 0)) * sp * dt;
  const lim = ISLAND_R * (1 - 1 / M.zoom);
  M.x = Math.max(-lim, Math.min(lim, M.x)); M.z = Math.max(-lim, Math.min(lim, M.z));
  wmap.drawBig(bigC, M.x, M.z, M.zoom, player.pos, player.facing, mapMarks(), G.time);
  // the words for the device in use, nothing for the others
  const how = {
    kb: `${binds.mouseIcon('left')} / ${binds.moveLabel(true)}  PAN  \u00b7  ${binds.mouseIcon('scroll')}  ZOOM  \u00b7  ${devIcons('SPACE / Y')}  YOU`,
    pad: `${binds.stickIcon('l')}  PAN  \u00b7  ${binds.stickIcon('r')}  ZOOM  \u00b7  ${devIcons('SPACE / Y')}  YOU`,
    touch: `${binds.touchIcon('swipe_move')}  PAN  \u00b7  ${binds.touchIcon('zoom_in')}  ZOOM  \u00b7  ${binds.touchIcon('tap_hold')}  YOU`,
  }[DEV.mode];
  mapHint(DEV.mode === 'touch' ? `MAPPED ${Math.floor(wmap.pct * 100)}%` : `MAPPED ${Math.floor(wmap.pct * 100)}%  \u00b7  ${how}  \u00b7  ${close}`);
}
let mapHintWas = '';
function mapHint(s) { if (s !== mapHintWas) { mapHintWas = s; $('bmhint').innerHTML = t3d(s); } }
const fairies = new Fairies(scene, T, fx);
Object.assign(window.__game, { grottos, fairies, enterGrotto, leaveGrotto, enterIce, fishEnd, startArchery, raceEnd, spawnGem, spawnMagic, newsOf, payBundle: (...a) => payBundle(...a), gemWords: (n) => gemWords(n),spawnWildFairy: (p) => spawnWildFairy(p || player.pos.clone().addScaledVector(player.F, 1.5)) });
const fadeEl = $('fade'), fade = (k) => { fadeEl.style.opacity = Math.max(0, Math.min(1, k)); };
function spawnWildFairy(p) {
  const g = V(p.x, world.ground(p.x, p.z, p.y + 1), p.z);
  fairies.add(p.clone().add(V(0, 0.4, 0)), { home: g, wild: true, tint: FAIRY_TINTS[Math.random() < 0.5 ? 0 : 1] });
  sfx('fairy');
  if (!G.sawWild) { G.sawWild = true; pipSay('A fairy! Go to it!', 'fairy'); }
}
function jarFairy(f) {
  fairies.remove(f);
  G.jars[emptyJar()] = 'pixie';
  hud.jars(G.jars);
  G.fairiesJarred = (G.fairiesJarred || 0) + 1;
  const again = ['It\'s glowing! A spare life in a jar.', 'Got one! Keep it safe.', 'Another fairy! You won\'t faint today.'];
  holdUp('pixie', 'FAIRY', G.fairiesJarred === 1 ? ['A fairy in a jar! Pick it on the wheel and press J / X: full hearts.', 'Faint with it in a jar and it brings you back!'] : [again[Math.floor(Math.random() * again.length)]]);
}
function fallInto(h) {
  if (led()) return;
  const i = grottos.holes.indexOf(h), c0 = camera.position.clone(), look = V(h.p.x, h.top, h.p.z);
  sfx('whoosh', { rate: 0.5, vol: 1.1 });
  player.target = null;
  startStory([
    { enter: () => { player.clearLayers(0.05); player.layer('Surprised', { fadeIn: 0.08 }); }, until: (t) => t > 0.75,
      tick: (dt, t) => { player.pos.set(h.p.x, h.top - t * t * 5, h.p.z); player.vy = 0; shot(c0, look, dt, 3); fade(t / 0.55); } },
    { enter: () => enterGrotto(i), until: (t) => t > 0.7,
      tick: (dt, t) => { const r = G.inGrotto; player.pos.set(r.entry.x, r.entry.y + Math.max(0, 0.35 - t) * 9, r.entry.z); player.vy = 0;
        if (t > 0.35 && !G.landT) { G.landT = 1; sfx('land'); fx.dust(r.entry.clone(), 8, 0x8a7a6a); }
        shot(r.entry.clone().add(V(Math.sin(player.facing + Math.PI) * 4, 2.4, Math.cos(player.facing + Math.PI) * 4)), r.entry.clone().add(V(0, 1, 0)), dt, 8); fade(1 - t / 0.5); } },
  ], () => { fade(0); G.landT = 0; hud.banner(G.inGrotto.fountain ? 'FAIRY FOUNTAIN' : 'GROTTO', ''); if (G.inGrotto.fountain && !G.sawFountain) pipSay('Stand still by the water. The fairies will come!', 'fountain'); G.sawFountain ||= G.inGrotto.fountain; });
  G.cine.freeze = true;
}
function enterGrotto(i) {
  G.grottoT = 0;
  const r = grottos.enter(i);
  G.inGrotto = r;
  G.grottoHole = grottos.holes[i];
  showOutdoors(false);
  fairies.clear((f) => f.wild);
  const face = r.door ? r.face : r.fountain ? Math.PI : Math.atan2(r.puddle.x - r.entry.x, r.puddle.z - r.entry.z);
  player.spawn(r.entry.clone(), face);
  rig.yaw = face + Math.PI; rig.snap = true;
  camera.position.copy(r.entry).add(V(Math.sin(face + Math.PI) * 4, 2.4, Math.cos(face + Math.PI) * 4));
  G.camLook = r.entry.clone().add(V(0, 1, 0));
  const lean = !!(r.fountain && G.grottoHole?.lean);   // (the visit after the easter egg: one fairy; the next one, all back)
  if (G.grottoHole) G.grottoHole.lean = false;
  G.spearHits = 0; G.eggAll = null; G.eggFoes = null; G.eggQ = null; G.fountainLean = lean;
  if (lean) setTimeout(() => pipSay('Only one fairy came back... I wonder why.', 'lean'), 2500);
  if (r.fountain) for (let k = 0; k < (lean ? 1 : 8); k++) { const f = fairies.add(r.C.clone().add(V(0, 1.5, 0)), { home: r.C, r: 3.0 + (k % 3) * 0.7, tint: FAIRY_TINTS[k % 2] }); f.fountain = true; }
  audio.music(r.door ? 'keep' : r.fountain ? 'sky' : null, 1.5);
  hud.prompt('');
}
function enterDen(h) {
  if (led()) return;
  const i = grottos.holes.indexOf(h);
  sfx('door', { rate: 0.7 });
  player.target = null;
  startStory([
    { until: (t) => t > 0.6, tick: (dt, t) => { player.vy = 0; fade(t / 0.5); } },
    { enter: () => enterGrotto(i), until: (t) => t > 0.6, tick: (dt, t) => { shot(player.pos.clone().add(V(0, 2.4, -4)), player.pos.clone().add(V(0, 1, 0)), dt, 8); fade(1 - t / 0.5); } },
  ], () => { fade(0); hud.banner(h.vault ? 'THE WINDWORN VAULT' : DENS[h.den].name, ''); if (!h.vault && G.dens[h.den] < 2 && !coop.guest && seenOnce('den' + h.den)) runScene(() => denLookBeats(ctx, G.inGrotto)); });
  G.cine.freeze = true;
}
function leaveGrotto() {
  const h = G.grottoHole;
  wardenQuit();
  G.inGrotto?.boss?.sleep();
  if (G.eggAll) { for (const c of G.eggAll) grunts.remove(c); G.eggAll = G.eggFoes = G.eggQ = null; }   // (the turned fairies stay down there)
  fairies.clear((f) => f.fountain);
  G.swarm = null;
  grottos.leave();
  G.inGrotto = null;
  showOutdoors(true);
  const p = grottos.exitOf(h);
  player.spawn(p, Math.atan2(p.x - h.p.x, p.z - h.p.z));
  rig.yaw = player.facing + Math.PI; rig.snap = true;
  G.region = null;
  audio.music(G.won || G.throneDone ? 'overworld' : G.bossDone ? 'storm' : 'overworld', 2);
}
function climbOut() {
  sfx('beam', { rate: 1.3, vol: 0.7 });
  startStory([
    { until: (t) => t > 0.5, tick: (dt, t) => { if (!G.inGrotto.door) player.pos.y = G.inGrotto.entry.y + t * t * 6; fade(t / 0.45); } },
    { enter: () => leaveGrotto(), until: (t) => t > 0.5, tick: (dt, t) => { fade(1 - t / 0.45); } },
  ], () => fade(0));
  G.cine.freeze = true;
}
const FISH_LINES = [[`A fish! Ollo pays ${PRICE.fish} gems for one.`], ['Slippery! Into the jar.'], ['Got it! Ollo will want this one.']];
function catchPondFish(r, fish) {
  fish.caught = true; fish.m.visible = false;
  G.jars[emptyJar()] = 'fish'; hud.jars(G.jars);
  G.fishCaught = (G.fishCaught || 0) + 1;
  sfx('splash');
  fx.sparks(fish.m.position.clone().add(V(0, 0.2, 0)), 0xbfe8ff, 12, 3);
  holdUp('fish', 'FISH', FISH_LINES[G.fishCaught === 1 ? 0 : 1 + Math.floor(Math.random() * 2)]);
}
function catchRiverFish(rf) {
  rf.caught = true; rf.back = 60; rf.m.visible = false;
  G.jars[emptyJar()] = 'fish'; hud.jars(G.jars);
  G.fishCaught = (G.fishCaught || 0) + 1;
  sfx('splash'); fx.sparks(rf.m.position.clone().add(V(0, 0.2, 0)), 0xbfe8ff, 10, 3);
  holdUp('fish', 'FISH', FISH_LINES[G.fishCaught === 1 ? 0 : 1 + Math.floor(Math.random() * 2)]);
}
function grottoUpdate(r, inp, dt) {
  const P = player.pos, free = player.state === 'free' && player.grounded;
  G.grottoT = (G.grottoT || 0) + dt;
  // walk into the light at the far end and you're out (no button)
  // (a den's door is a button, not a step: a bug's knock-back mustn't throw you out mid-fight)
  if (r.door && free && Math.hypot(P.x - r.exitP.x, P.z - r.exitP.z) < 1.6) { if (inp.use && !led()) { climbOut(); return true; } G.kpAt = r.exitP.clone().add(V(0, 2, 0)); return 'E / A  LEAVE'; }
  if (!r.door && free && G.grottoT > 1.2 && Math.hypot(P.x - r.exitP.x, P.z - r.exitP.z) < 1.3) { climbOut(); return true; }
  if (r.puddle && free && Math.hypot(P.x - r.puddle.x, P.z - r.puddle.z) < (r.pondR || 1.5) + 1.2) {
    const fish = r.fish.filter((f) => !f.caught).sort((a, b) => a.m.position.distanceTo(P) - b.m.position.distanceTo(P))[0];
    if (fish && fish.m.position.distanceTo(P) > 1.8) return '';
    if (fish) {
      if (!G.jars.includes('empty')) { pipSay(G.jars.length ? 'A fish! Empty a jar first.' : 'A fish! Ollo sells jars to catch it.', 'fishjar', 25); return ''; }
      if (inp.use) { catchPondFish(r, fish); return true; }
      G.kpAt = fish.m.position;
      return 'E / A  CATCH A FISH';
    }
  }
  if (r.fountain) {
    // stand still by the water and every fairy comes to you, one after another
    const d = Math.hypot(P.x - r.C.x, P.z - r.C.z), sp = r.spear;
    if (sp && Math.hypot(P.x - sp.p.x, P.z - sp.p.z) < 0.42 && P.y + 1.6 > sp.y0 && P.y < sp.y1) zapSpear();   // (touched the golden spire)
    if (!G.swarm && d < 3.7 && player.speed < 0.15 && player.state === 'free' && player.hearts < player.maxHearts) {
      G.stillT = (G.stillT || 0) + dt;
      if (G.stillT > 1) { G.swarm = { t: 0, list: fairies.list.filter((f) => f.fountain && f.state === 'idle') }; sfx('fairy'); }
    } else G.stillT = 0;
    if (G.swarm) {
      const S = G.swarm;
      S.t -= dt;
      if (S.t <= 0 && S.list.length) {
        S.t = 0.4;
        const f = S.list.shift();
        if (f.state === 'idle') fairies.fly(f, () => { healAll(); if (!S.list.length && !fairies.list.some((x) => x.fountain && x.state === 'fly')) { G.swarm = null; pipSay('Hearts full! Thank you, fairies!', 'fountainfull', 8); } });
      }
      if (!S.list.length && !fairies.list.some((x) => x.fountain && x.state === 'fly')) G.swarm = null;
    }
  }
  return '';
}

// ---------------------------------------------------------------- the sky base
function enterSky() {
  if (led()) return;
  dun = skyBase;
  dungeonPots(skyBase, true);
  hud.keys(skyBase.keys, skyBase.bossKey);
  G.inKeep = G.inSky = true;
  skyBase.active = true;
  showOutdoors(false);
  hud.flash('flash', 1.0);
  player.spawn(skyBase.entry, 0);
  player.toFree(0.1);
  rig.yaw = Math.PI; rig.snap = true;
  G.checkpoint = skyBase.entry.clone();
  hud.banner('THE SKY BASE', '');
  if (!G.hasBoots) pipSay('We can\'t cross that yet. Let\'s look around!', 'skyacross');
  hud.prompt('');
  sfx('beam');
  audio.music('sky', 2);
}

function leaveSky() {
  grunts.clear(); for (const r of skyBase.rooms) r.grunts = false;
  hud.keys(0, false);
  G.inKeep = G.inSky = false;
  skyBase.active = false;
  skyBase.climb = null;
  dun = keep;
  showOutdoors(true);
  drawKeepMap();
  hud.compass([{ on: false }, { on: false }, { on: false }, { on: false }]);
  audio.music('overworld', 2);
  hud.flash('flash', 1.0);
  const p = isle.padAt(3.2);
  player.spawn(p, castle.yaw);
  rig.yaw = castle.yaw + Math.PI; rig.snap = true;
  G.checkpoint = p.clone();
  camera.up.set(0, 1, 0);
  sfx('beam');
}

// the floating island over the old keep (outdoor scenery), the beam and the lift pad under it
const isle = (() => {
  const g = new THREE.Group();
  const stone = ps1Mat({ map: T.stone, color: 0xc8d0e8 }), rock = ps1Mat({ map: T.rock, color: 0x8a8aa0 }), roof = ps1Mat({ map: T.roof, color: 0x5a7ac0 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(tiledCyl(0.4, 16, 30, 30).rotateX(Math.PI), rock, 0, -15, 0);   // (tiled, 30 sides: the rock's texture even all round)
  add(tiledCyl(16.5, 16, 2, 34), stone, 0, 0.5, 0);
  for (const [x, z, h] of [[0, 0, 16], [-8, -5, 10], [8, -5, 10], [-6, 7, 8], [7, 6, 9]]) {
    add(tiledCyl(2.2, 2.6, h, 8), stone, x, 1.5 + h / 2, z);
    add(new THREE.ConeGeometry(3, 4.5, 8), roof, x, 1.5 + h + 2.2, z);
  }
  for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 10 + (i % 3) * 3; add(new THREE.DodecahedronGeometry(1.4 + (i % 2), 0), rock, Math.cos(a) * r, -10 - i * 2.5, Math.sin(a) * r); }
  g.visible = false;
  scene.add(g);
  const beamMat = ps1Mat({ color: 0xbfe8ff, emissive: true, transparent: true, additive: true, opacity: 0.4, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 1, 12, 1, true), beamMat);
  beam.visible = false;
  scene.add(beam);
  const pad = skyTpl.Lift.clone();
  pad.visible = false;
  scene.add(pad);
  const I = {
    g, beam, pad, shown: false, gone: false, k: 0, c: castle.c.clone(), y: castle.base + 70,
    show(instant = false) {
      this.shown = true; this.k = instant ? 1 : 0;
      const gy = world.terrain(this.c.x, this.c.z);
      pad.position.set(this.c.x, gy, this.c.z);
      beam.scale.y = this.y - gy; beam.position.set(this.c.x, (this.y + gy) / 2, this.c.z);
      this.place(!G.inKeep);
    },
    place(out) { g.visible = out && this.shown && !this.gone; beam.visible = pad.visible = out && this.shown && !this.gone; },
    padAt(d) { const p = pad.position.clone(); p.x += Math.sin(castle.yaw) * d; p.z += Math.cos(castle.yaw) * d; p.y = world.ground(p.x, p.z, p.y + 2); return p; },
    crumble() { this.falling = 0; beam.visible = pad.visible = false; },
    update(dt, t) {
      if (!this.shown || this.gone) return;
      this.k = Math.min(1, this.k + dt * 0.25);
      const e = this.k * this.k * (3 - 2 * this.k);
      g.scale.setScalar(Math.max(0.02, e));
      g.position.set(this.c.x, this.y - (1 - e) * 30 + Math.sin(t * 0.4) * 0.8, this.c.z);
      g.rotation.y = t * 0.02;
      beamMat.uniforms.uOpacity.value = (0.3 + Math.sin(t * 2.5) * 0.08) * e;
      if (this.falling !== undefined) {
        this.falling += dt;
        g.position.y -= this.falling * this.falling * 6;
        g.rotation.z = this.falling * 0.08;
        if (Math.random() < dt * 10) fx.dust(g.position.clone().add(V(rnd(-12, 12), -5, rnd(-12, 12))), 4, 0x8a8aa0);
        if (this.falling > 5.5) { this.gone = true; g.visible = false; }
      }
    },
  };
  return I;
})();

window.__game.isle = isle;

// leaving for good: the shade is gone, the base comes down
ctx.skyFall = () => {
  G.skyDone = true;
  isle.crumble();
  isle.gone = true;
  isle.shown = false;
  isle.place(false);
  leaveSky();
  player.spawn(isle.padAt(12), castle.yaw);
  for (const e of enemies.list) if (e.summoned && !e.dead && !e.isBoss) { e.dead = true; e.root.visible = false; }
};

const SKY_ATM = { fog: [0.66, 0.74, 0.9], zen: [0.24, 0.44, 0.86], near: 28, far: 150, sun: [1.15, 1.08, 0.98], amb: [0.6, 0.64, 0.78] };
const skyToast = (m) => pipToast(m, 30);   // (Pip says it)
skyBase.hooks.room = (r) => {
  G.checkpoint = skyBase.respawnPoint();
  if (SKEL_ROOMS.has(r.type)) gruntsFor(skyBase, r, 'skeleton');
  if (r.type !== 'entry' && !r.named) { r.named = true; hud.banner(r.name, ''); if (PAN_ROOMS.has(r.type)) setTimeout(() => roomPan(r), 30); }
  if (r.type === 'floatgap') skyToast(G.hasBoots ? 'WALK OFF THE EDGE. THE BOOTS HOLD YOU' : 'TOO FAR TO JUMP...');
  if (r.type === 'chains' && !skyBase.bossKey && !r.chest?.open) pipSay('The boss key! Up on that balcony. Swing from the far lantern, or bite the post with the Chainshot!', 'bosskeyhint', 90);
  if (r.type === 'wind') pipSay('That gap... in this wind? We\'re not floating across that.', 'galegap', 90);
  if (r.type === 'pegwalls') pipSay('Three walls, three pegs... and only two will stay down?', 'gates', 90);
  if (r.type === 'window' && !r.solved) pipSay('Hm. Something up in that wall... and it looks cold.', 'windowhint', 90);
  if (r.type === 'wisp' && !G.wispDone && !G.wispOn && coop.lead('Something big is in here. Bring HERO 1!')) { /* (HERO 1's) */ }
  else if (r.type === 'wisp' && !G.wispDone && !G.wispOn) {
    G.wispOn = true;
    skyBase.lockIn(r);
    wisp.setup(r, SKY_Y);
    partyStory(G.wispMet ? [{ until: (t) => t > 0.5 }] : wispBeats(ctx, wisp), () => {
      G.wispMet = true; wisp.startFight(); faceToward(wisp.e?.pos || wisp.pos || player.pos); hud.bossBar(true, 'STORM WISP', 1); pipSay('Hold the draw (RT / K) till it burns: a fire arrow into its lantern!', 'wispTip'); });
  }
  if (r.type === 'shell' && !G.shellDone && !G.shellOn && coop.lead('Something big is in here. Bring HERO 1!')) { /* (HERO 1's) */ }
  else if (r.type === 'shell' && !G.shellDone && !G.shellOn) {
    G.shellOn = true;
    skyBase.lockIn(r);
    shell.setup(r, SKY_Y);
    partyStory(G.shellMet ? [{ until: (t) => t > 0.5 }] : shellBeats(ctx, shell), () => {
      G.shellMet = true; shell.startFight(); faceToward(shell.e?.pos || shell.pos || player.pos); hud.bossBar(true, 'IRON SHELL', 1); if (player.item !== 'hammer') { player.setItem('hammer'); hud.item('hammer'); } });
  }
  if (r.type === 'shade' && !G.shadeOn && coop.lead('Something big is in here. Bring HERO 1!')) { /* (HERO 1's) */ }
  else if (r.type === 'shade' && !G.shadeOn) {
    G.shadeOn = true;
    skyBase.lockIn(r);
    shade.setup(r, SKY_Y, skyBase);
    // the Mirror Hall goes dark: only a ring of lanterns on a chain lights it
    G.shadeDark = true;
    if (!shadeRing) { shadeRing = new LightRing(XT, glowSprite, { hub: false }); skyBase.group.add(shadeRing.g, shadeRing.links); }
    shadeRing.hang(skyBase.L(r, 0, 0, 8.5), SKY_Y + 15);
    partyStory(shadeBeats(ctx, shade), () => { shade.startFight(); faceToward(shade.e?.pos || shade.pos || player.pos); hud.bossBar(true, 'SHADE', 1); pipSay('So dark... Make me glow (N / \u25b2)! It can\'t hide from my light!', 'shadedark'); });
  }
};
skyBase.hooks.leave = () => { if (!led()) leaveSky(); };
skyBase.hooks.pegs = () => pipSay('The pegs are down!', 'pegs', 20);
skyBase.hooks.lift = () => pipSay('Steps! Up onto that pillar!', 'liftsteps', 30);
// Pip's tip button in the keeps: what the room you're in wants. Pip only wonders aloud on the way in; asking gets the how
const ROOM_TIPS = {
  eye: (r) => !r.solved && 'Every eye on these walls. Shoot them all and the bars lift.',
  kill: (r) => !r.solved && 'Beat every guard and the bars rise. Block, then strike back!',
  guard: () => 'A whole gang. The archer first, then draw them out one at a time.',
  lever: (r) => !r.solved && 'The lever on this side runs a bridge out. Hit it!',
  torch: (r) => !r.solved && 'Shoot through the brazier\'s flame and the arrow catches. Then the torches!',
  crystal: () => 'Strike the crystal and the bars lift a while. Then run!',
  key: (r) => !r.chest?.open && 'A small key in that chest. A locked door waits further on.',
  vault: (r) => (!r.chest?.open ? 'The big chest is up on the ledge. Shoot the eye across the pit: the ladder drops.' : 'Bite the ringed post across the pit with the Chainshot!'),
  chasm: () => 'Chainshot the ringed post up on the pillar, then on to the far side!',
  wind: (r, d) => (d === skyBase ? 'Too far to float in that wind. Bite the ringed post across the gap with the Chainshot!' : 'The gusts shove you about. Wait behind a pillar, then dash!'),
  pegwalls: (r) => !r.solved && 'Only two walls stay down: pound a third peg and the oldest wall rises. Mind the order!',
  twist: () => 'The arches roll the whole view. Watch the floor, not the walls!',
  swing: (r) => (!r.long ? 'Jump onto a lantern, swing, then leap to the next. One chain climbs to the balcony!' : !r.chest?.open ? 'Jump onto a lantern, swing, then leap to the next. Swing sideways off the middle one for that chest!' : 'Jump onto a lantern, swing, then leap to the next.'),
  trial: () => 'Pull the lever and stones rise out of the pit. Cross before they sink!',
  maproom: (r) => !r.chest?.open && 'Shoot through the brazier\'s flame and the arrow catches. Light every torch and the map turns up!',
  bootvault: (r) => !r.chest?.open && 'The chest is up on that ledge. Shoot the eye, or bite the post with the Chainshot!',
  floatgap: () => (G.hasBoots ? 'Walk off the edge: the boots hold you while the green bar lasts.' : 'Far too far to jump. Something in here must help.'),
  wisp: () => !G.wispDone && 'Fire arrows into its lantern (hold the draw)! Shield up against the gusts.',
  pegs: (r, d) => {
    if ((d.braz || []).some((b) => b.r === r && !b.lit)) return 'Cold braziers... a fire arrow wakes them. Light both and see what turns up.';
    if (d.pegs?.some((g) => g.r === r && !g.down)) return G.hasHammer ? 'Pound those pegs flat with the hammer!' : 'Those pegs won\'t budge for a sword.';
    return null;
  },
  heavy: (r) => !r.solved && 'That plate wants real weight. Pound it with the hammer!',
  window: (r) => !r.solved && 'Pound the plate by the door: steps rise to the pillar. From up there, a fire arrow reaches the window!',
  chains: () => !skyBase.bossKey && 'The boss key is up on that balcony. Swing from the far lantern, or bite the post!',
  combo: (r) => !r.solved && 'Float out to the island, then pound its plate!',
  shell: () => !G.shellDone && 'Pound the floor beside it and it flips. Then the belly! When its horns crackle, shield up or roll.',
  shade: () => (shade.phase2 ? 'Break its guard (a fire arrow, or its beam blocked back), then float over on the boots and close the gap!' : 'It parries every blade. Pound it down with the hammer!'),
};
function roomTip() {
  if (G.inGharn) return gharnTip();
  if (G.inJail) return jailTip();
  const d = G.inSky ? skyBase : G.inKeep ? keep : null, r = d?.cur;
  if (!r) return null;
  const sec = r.secret && !r.secret.torches.every((t) => t.lit) ? ' Those cold sconces... fire might wake them.' : '';
  return ((ROOM_TIPS[r.type]?.(r, d) || '') + sec).trim() || null;
}
// Lord Gharn, by what he's doing now
function gharnTip() {
  if (G.gkStage === 'horde') return 'His guards first. Clear the hall!';
  if (gk.bones) return gk.frenzy ? 'A frenzy! Jump his rings, block the charge, then the hammer!' : 'Just bones now. Block his charge with the shield, then the hammer: only it cracks them!';
  if (gk.aura) return 'That dark shell turns every blade. Fire arrows into all four braziers!';
  if (gk.dark) return 'Pitch dark! Let me glow (N / ▲) and I\'ll show you where he is.';
  if (gk.st === 'hang' || gk.st === 'leap') return 'He won\'t come down by himself. Chainshot the chandelier\'s gold rings!';
  return 'Send his bolts back with the shield (Q / LT), then strike while he reels!';
}
skyBase.hooks.lowShot = () => pipSay('It just chips the stone from down here.', 'lowshot', 25);
const itemNear = (dt) => shot(player.pos.clone().add(V(Math.sin(player.facing + 2.3) * 3.4, 1.9, Math.cos(player.facing + 2.3) * 3.4)), player.pos.clone().add(V(0, 1.2, 0)), dt, 3);
// the boot vault's chest: the boots (the one model, sky.glb's) rise out of it a moment, then they're in your hands, held
// up, and on your feet from then on
skyBase.hooks.boots = (c) => {
  G.hasBoots = true; sfx('float');
  const sh = skyBase.shows?.at(-1), at = c?.p?.clone() || player.pos.clone();
  const back = player.pos.clone().sub(at).setY(0); if (back.lengthSq() < 0.01) back.set(0, 0, 1); back.normalize();
  const cam = at.clone().addScaledVector(back, 4.4).add(V(back.z * 1.2, 2.7, -back.x * 1.2));   // (from where you stand, over your shoulder)
  startStory([{ until: (t) => t > 1.3, tick: (dt) => shot(cam, at.clone().add(V(0, 1.9, 0)), dt, 3) }], () => {
    if (sh) sh.t = 0;   // (out of the air and into your hands)
    holdUp('boots', 'FLOAT BOOTS', ['Float boots! Walk off an edge and they hold you up.', 'Each step drinks magic, so watch the green bar.'], undefined, propOf(skyTpl.Boots, 0.72));
  });
};
skyBase.hooks.hammer = () => {
  G.hasHammer = true; sfx('pound', { vol: 0.6 });
  holdUp('hammer', 'QUAKE HAMMER', ['The Quake Hammer! Attack to bring it down. The whole floor shakes!', 'Pound pegs flat, press heavy switches, and flip anything in armor.'],
    () => { player.setItem('hammer'); hud.item('hammer'); pipSay('Hold TAB / LB / RB to switch to the hammer any time.', 'swhammer'); }, propOf(skyTpl.Hammer, 0.55));
};

// the Storm Wisp
wisp.hooks.hp = (hp, max) => hud.bossBar(true, 'STORM WISP', hp / max);
wisp.hooks.needFire = () => skyToast('PLAIN ARROWS JUST RING OFF. FIRE!');
wisp.hooks.snuffed = () => { G.slow = Math.max(G.slow, 0.5); };
wisp.hooks.down = () => pipSay('It fell! Float over and cut it!', 'wispdown', 30);
wisp.hooks.recover = () => pipSay('It relit! Snuff it again.', 'wisprelit', 40);
wisp.hooks.dying = () => { G.slow = 1.6; audio.music(null, 2); };
wisp.hooks.defeated = () => {
  G.wispDone = true;
  skyBase.unlockOut('wisp');
  hud.bossBar(false);
  const r = skyBase.rooms.find((x) => x.type === 'wisp');
  skyBase.solve(r);
  skyBase.reveal(r);
  skyBase.raiseSteps(r);
  audio.music('sky', 2);
  hud.banner('STORM WISP', 'Snuffed out');
};
// the Iron Shell
shell.hooks.hp = (hp, max) => hud.bossBar(true, 'IRON SHELL', hp / max);
shell.hooks.clank = () => { G.hitstop = Math.max(G.hitstop, 0.04); skyToast('ALL IRON! POUND THE FLOOR NEXT TO IT'); };
shell.hooks.flipped = () => { G.slow = Math.max(G.slow, 0.5); pipToast('It\'s on its back! Pound the belly!', 25); };
shell.hooks.bellyClank = () => { G.hitstop = Math.max(G.hitstop, 0.04); skyToast('ONLY THE HAMMER\'S POUND HURTS ITS BELLY'); };
shell.hooks.hurt = () => { sfx('hit'); G.hitstop = Math.max(G.hitstop, 0.06); };
shell.hooks.recover = () => pipSay('It rolled back over! Flip it again.', 'shellrec', 40);
shell.hooks.charge = () => skyToast('IT\'S CHARGING! SIDESTEP!');
shell.hooks.zapCharge = () => pipSay('Its horns are crackling! Shield up, or roll out of the way!', 'shellzap', 40);
shell.hooks.phase2 = () => { sfx('roar', { rate: 1.1 }); fx.shake = 1.2; pipToast('It\'s furious now! Careful!', 60); };
shell.hooks.dying = () => { G.slow = 2; audio.music(null, 2); };
// up on its wings: a fire arrow at the horn shorts it out; then the Chainshot's claw on the horn drags it down
shell.hooks.lift = () => pipSay('It\'s flying! A fire arrow at that horn!', 'shellfly', 40);
shell.hooks.shorted = () => pipSay('Its horn\'s shorted out! Now the Chainshot, on the horn!', 'shellshort', 25);
shell.hooks.downed = () => { G.slow = Math.max(G.slow, 0.5); pipToast('Down it comes! It\'s on its back!', 25); };
shell.hooks.chainFrom = () => player.pos.clone().add(V(0, 1.2, 0));
shell.hooks.zapChain = () => { player.hurt(1, shell.pos.clone(), true); fx.shake = Math.max(fx.shake, 0.6); pipSay('Ow! Its horn\'s still live. Short it with a fire arrow first!', 'shelllive', 25); };
shell.hooks.defeated = () => {
  G.shellDone = true;
  skyBase.unlockOut('shell');
  hud.bossBar(false);
  skyBase.solve(skyBase.rooms.find((x) => x.type === 'shell'));
  audio.music('sky', 2);
  hud.banner('IRON SHELL', 'Scrap iron');
  { const at = (shell.e?.pos || shell.pos || player.pos).clone(); spawnGem(at.add(V(0, 0.9, 0)), 100); }   // (its yellow: the only one out there)
};
// Shade
shade.hooks.hp = (hp, max) => hud.bossBar(true, 'SHADE', hp / max);
shade.hooks.parry = () => { G.hitstop = Math.max(G.hitstop, 0.05); skyToast(shade.phase2 ? 'IT\'S GUARDING! FIRE ARROW, OR BLOCK ITS BEAM BACK' : 'IT PARRIES EVERYTHING! POUND IT DOWN'); };
shade.hooks.floored = () => { G.slow = Math.max(G.slow, 0.5); pipToast('It\'s down! Strike!', 25); };
shade.hooks.noLight = () => { sfx('clank', { rate: 0.8 }); pipSay('It hides in the dark! Make me glow (N / \u25b2)!', 'shadenolight', 5); };

shade.hooks.hurt = () => { sfx('hit'); G.hitstop = Math.max(G.hitstop, 0.06); };
shade.hooks.recover = () => pipToast('It\'s up again!', 40);
shade.hooks.phase2 = () => { fx.shake = 1.4; pipSay('The floor\'s going! Break its guard, then float over on the boots and close the gap!', 'shadefloor'); };
shade.hooks.stagger = () => { G.slow = Math.max(G.slow, 0.5); pipToast('It\'s reeling! Get over there!', 25); };
shade.hooks.dying = () => { G.slow = 2.4; audio.music(null, 2); };
shade.hooks.defeated = () => { G.shadeDark = false; skyBase.unlockOut('shade'); hud.bossBar(false); audio.music(null, 2); partyStory(summitBeats(), startDuel); };

// hoofbeats for every horse on legs (yours, the black horse, the racers', the shrines'): full in the saddle, fading
// out by 32 m, none from one out of sight, at the hay or sent off (Gharn's rider has his own: rider.hooks.hoof)
// (gap: at most one beat that often, so a pack of five galloping round you stays a rhythm, not a din)
const hoofHook = (m, k0 = 1, gap = 0) => (kind, sp) => {
  if (!m.root.visible || m.atHay || m.awayT > 0) return;
  if (gap && G.time - (m.hoofT ?? -9) < gap) return;
  const k = m.riding ? 1 : Math.max(0, 1 - m.pos.distanceTo(player.pos) / 32);
  if (k > 0.03) { m.hoofT = G.time; sfx('hoof_' + kind, { vol: Math.min(1, 0.3 + sp / 14) * k * k0 }); }
};
// (the black horse gets the same hooks as the other two: the loops below)
for (const b of race.bots) b.s.hooks.hoof = hoofHook(b.s, 0.85, 0.12);   // (a touch quieter than your own)
for (const m of [steed, pegasus, blackHorse]) {
  m.hooks.hoof = hoofHook(m);
  m.hooks.kick = (n, quiet) => { if (!quiet) fx.dust(m.pos.clone(), 8); if (n === 0) pipSay('It\'s winded! Save the last carrot.', 'winded', 60); };   // (quiet: a carrot back while nobody rides it)
  m.hooks.noKick = () => sfx('deny', { vol: 0.5 });
  m.hooks.hardLand = () => { fx.shake = Math.max(fx.shake, 0.7); G.hitstop = Math.max(G.hitstop, 0.08); };
  // a jump from a standstill: it bucks, and now and then throws you (half a heart for the thud)
  m.hooks.buck = (toss, why) => {
    sfx('snort', { rate: 0.75, vol: 1.2 }); fx.dust(m.pos.clone(), 8); fx.shake = Math.max(fx.shake, 0.3);
    if (!toss || player.state !== 'ride') return;
    const F = V(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    if (why === 'stink') player.iframes = 0;   // (a stinker throws you, flashing or not)
    if (player.hurt(1, player.pos.clone().addScaledVector(F, 2), true)) { sfx('land', { rate: 0.6, vol: 1.2 }); pipToast(why === 'fall' ? 'Too far a drop! It threw you.' : why === 'stink' ? 'A stinker! It threw you. Back on, quick!' : why === 'tired' ? 'It had nothing left! Let the carrots come back first.' : 'Thrown! Get up to speed before you jump.', 20); }
  };
  m.hooks.bump = () => { sfx('snort', { rate: 0.9 }); fx.shake = Math.max(fx.shake, 0.3); };
}
steed.hooks.mount = () => { if (!G.rideTip) { G.rideTip = true; pipSay('SHIFT / B kicks it on, SPACE / Y jumps!', 'ridetip'); } };
blackHorse.hooks.mount = steed.hooks.mount;
pegasus.hooks.mount = () => { if (!G.flyTip) { G.flyTip = true; pipSay('SPACE / Y flies! In the air, Y / B flaps. Hold E / A or C / L3 to dive.', 'flytip'); } };
pegasus.hooks.flap = (p) => { sfx('wingbeat', { vol: 1.0, rate: 0.95 + Math.random() * 0.1 }); fx.shake = Math.max(fx.shake, 0.15); fx.ring(p.add(V(0, 1.2, 0)), 0xe8ecff, 2.4, 0.35); };   // (a flap in the air)
pegasus.hooks.gust = (i, p) => { sfx('wingbeat', { vol: 1.1, rate: i ? 0.92 : 1 }); fx.shake = Math.max(fx.shake, 0.2 + i * 0.08); const g = p.clone(); g.y = world.ground(p.x, p.z, p.y + 0.5); fx.dust(g, 14, 0xd8d8e8); fx.ring(g.add(V(0, 0.1, 0)), 0xe8ecff, 3 + i, 0.5); };
pegasus.hooks.landed = () => { fx.shake = Math.max(fx.shake, 0.25); };
window.__game.steed = steed; window.__game.pegasus = pegasus;

// ---------------------------------------------------------------- Kip's hay: once you own both horses, Kip asks to mind
// the brown one. He sets up two bales (straw blocks, one torn open on top: Hollowmere's finest, green inside); when you
// ride the white horse the brown one runs to them and grazes. Its first bite clears the dark smoke over the stone.
const HAY = { g: null, eatAt: null, face: 0 };
function haySpot() {
  const kip = npcs.list.find((n) => n.f.key === 'kip'), c = (kip?.home || V(4, 0, 12)).clone();
  for (const [a, d] of [[0.9, 3.4], [-0.9, 3.4], [2.2, 3.6], [-2.2, 3.6], [0, 4], [Math.PI, 4]]) {
    const p = c.clone().add(V(Math.sin(a) * d, 0, Math.cos(a) * d));
    const ys = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => world.ground(p.x + dx, p.z + dz, HUB_H + 4));
    if (Math.max(...ys) - Math.min(...ys) < 0.35 && !world.pointSolid(p.clone().setY(ys[0] + 0.5))) { p.y = ys[0]; return { p, yaw: Math.atan2(c.x - p.x, c.z - p.z) }; }
  }
  const p = c.clone().add(V(3, 0, 0)); p.y = world.ground(p.x, p.z, HUB_H + 4);
  return { p, yaw: 0 };
}
function buildHay(pop = false, whole = false) {
  if (HAY.g) return HAY;
  const { p, yaw } = haySpot();
  const g = new THREE.Group(), hay = ps1Mat({ map: T.hay }), fresh = ps1Mat({ map: T.hayFresh }), torn = new THREE.Group();
  const box = (w, h, d, m, x, y, z, ry = 0, to = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; to.add(b); return b; };
  box(1.2, 0.6, 0.62, hay, -0.66, 0.3, 0, 0.04);   // the whole bale
  box(1.2, 0.48, 0.62, hay, 0.66, 0.24, 0.02, -0.05, torn);   // the torn one: its top layer ripped off...
  box(1.06, 0.1, 0.5, fresh, 0.66, 0.52, 0.02, -0.05, torn);   // ...the green inside showing
  for (const [x, z, s] of [[0.2, 0.26, 0.2], [1.12, -0.24, 0.16], [0.38, -0.27, 0.13], [1.02, 0.25, 0.14]]) box(s, 0.12, s * 0.8, hay, x, 0.55, z, x * 3, torn);   // (torn straw clumps at the rim)
  for (const [x, z] of [[0.5, 0.7], [-0.2, 0.75], [1.3, 0.6]]) box(0.22, 0.03, 0.14, fresh, x, 0.015, z, x * 5, torn);   // (wisps fallen on the ground)
  g.add(torn);
  const twin = box(1.2, 0.6, 0.62, hay, 0.66, 0.3, 0.02, -0.05);   // (still whole, till Kip's blade opens it)
  torn.visible = !whole; twin.visible = whole;
  HAY.torn1 = torn; HAY.whole1 = twin;
  g.position.copy(p); g.rotation.y = yaw;
  scene.add(g);
  world.addCyl?.(p.x, p.z, 1.0, p.y - 1, p.y + 0.6);   // (solid: walk round it)
  HAY.g = g;
  HAY.face = yaw + Math.PI;   // the horse faces the torn bale from the front
  const F = V(Math.sin(yaw), 0, Math.cos(yaw)), R = V(F.z, 0, -F.x);
  HAY.eatAt = p.clone().addScaledVector(R, 0.66).addScaledVector(F, 1.55);
  HAY.eatAt.y = world.ground(HAY.eatAt.x, HAY.eatAt.z, p.y + 2);
  HAY.face = Math.atan2(-F.x, -F.z);
  // three places to eat at the green bale (its front, its back, its open end), each with a lead-in point straight out
  // from it so a horse comes in on a clean line; on the ground at each
  const c = p.clone().addScaledVector(R, 0.66);
  const slot = (dir, d) => { const at = c.clone().addScaledVector(dir, d), app = c.clone().addScaledVector(dir, d + 2.8);
    for (const q of [at, app]) q.y = world.ground(q.x, q.z, p.y + 2);
    return { at, app, face: Math.atan2(-dir.x, -dir.z), taken: null }; };
  HAY.slots = [slot(F, 1.55), slot(F.clone().negate(), 1.55), slot(R, 1.95)];
  if (pop) { fx.dust(p.clone(), 14, 0xd8c070); sfx('thunk', { rate: 0.8 }); }
  return HAY;
}
// after all three games and Gharn's bones: Kip's two friends, a second green bale (torn open, on the far side of the
// whole one), and the black horse that lives at it
const postGame = () => !!(G.archeryWon && G.raceWon && G.fishWon && G.gharnDone);
const CREW = { built: false, kit: null, kib: null, slots: null };
window.__game.hay = HAY; window.__game.crew = CREW;   // (debug)
function crewTint(n, fn) {   // their own clothes: the reds of Kip's build, changed (the face kept as it is)
  recolor(n.rig, (r, g, b) => (r > g * 1.35 && r > b * 1.35 && r > 80 ? fn(r, g, b).map((v) => Math.max(0, Math.min(255, v))) : [r, g, b]));
  n.rig.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (/^Folk Face/.test(m.name)) { n.face = m; if (n.mouth) m.uniforms.tMap.value = n.mouth[0]; } });
}
function buildCrew() {
  if (CREW.built || !postGame() || !G.oldSword) return;
  CREW.built = true;
  if (!HAY.g) buildHay();
  const g = HAY.g, hay = ps1Mat({ map: T.hay }), fresh = ps1Mat({ map: T.hayFresh }), torn = new THREE.Group();
  const box = (w, h, d, m, x, y, z, ry = 0, to = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; to.add(b); return b; };
  box(1.2, 0.48, 0.62, hay, -1.98, 0.24, -0.02, 0.06, torn);   // torn, the green showing
  box(1.06, 0.1, 0.5, fresh, -1.98, 0.52, -0.02, 0.06, torn);
  for (const [x, z, sc] of [[-2.42, 0.25, 0.18], [-1.52, -0.26, 0.15], [-2.25, -0.24, 0.13]]) box(sc, 0.12, sc * 0.8, hay, x, 0.55, z, x * 3, torn);
  for (const [x, z] of [[-1.6, 0.72], [-2.5, 0.66]]) box(0.22, 0.03, 0.14, fresh, x, 0.015, z, x * 5, torn);
  g.add(torn);
  const twin = box(1.2, 0.6, 0.62, hay, -1.98, 0.3, -0.02, 0.06);   // (whole till Kip opens it for the crew: crewSetupScene)
  torn.visible = !!G.crewSetup; twin.visible = !G.crewSetup;
  CREW.torn = torn; CREW.whole = twin;
  const yaw = g.rotation.y, p = g.position, F = V(Math.sin(yaw), 0, Math.cos(yaw)), R = V(F.z, 0, -F.x), c = p.clone().addScaledVector(R, -1.98);
  world.addCyl(c.x, c.z, 0.72, p.y - 1, p.y + 0.6);
  CREW.c = c.clone(); CREW.F = F.clone(); CREW.R = R.clone();
  const slot = (dir, d) => { const at = c.clone().addScaledVector(dir, d), app = c.clone().addScaledVector(dir, d + 2.8); for (const q of [at, app]) q.y = world.ground(q.x, q.z, p.y + 2); return { at, app, face: Math.atan2(-dir.x, -dir.z), taken: null }; };
  CREW.slots = [slot(F, 1.55), slot(F.clone().negate(), 1.55), slot(R.clone().negate(), 1.95)];   // (its front, its back, its open end)
  const mk = (key, name, color, at, faceTo, tint, lines) => {
    const f = { key, name, h: 1.02, voice: key === 'kib' ? 1.58 : 1.44, color, idle: 'IdleRelaxed', kid: true, lines };
    const n = npcs.build(f, at.clone(), SkeletonUtils.clone(npcs.pristine.kip));
    if (!n) return null;
    crewTint(n, tint);
    n.yaw = n.homeYaw = Math.atan2(faceTo.x - at.x, faceTo.z - at.z); n.hailed = true;
    world.addCyl(at.x, at.z, 0.34, at.y - 1, at.y + f.h, { noCam: true });
    npcs.list.push(n);
    return n;
  };
  const kitAt = c.clone().addScaledVector(R, -1.4).addScaledVector(F, 1.6); kitAt.y = world.ground(kitAt.x, kitAt.z, p.y + 2);
  CREW.kit = mk('kit', 'KIT', '#8ac8ff', kitAt, CREW.slots[0].at, (r, g, b) => [b * 0.6, g * 0.9, r * 1.05], ['Kip, Kib and me: the horse crew!', 'She loves the green bale best.']);
  CREW.lampAt = kitAt.clone().addScaledVector(R, -1.3).addScaledVector(F, -0.4); CREW.lampAt.y = world.ground(CREW.lampAt.x, CREW.lampAt.z, p.y + 2);
  if (G.kitDone) buildKitLamp();
  const kip = npcs.list.find((n) => n.f.key === 'kip'), kh = (kip?.home || V(4, 0, 12)).clone(), kibAt = kh.clone().add(V(Math.cos(kip?.homeYaw || 0) * 1.2, 0, -Math.sin(kip?.homeYaw || 0) * 1.2));
  kibAt.y = world.ground(kibAt.x, kibAt.z, kh.y + 2);
  CREW.kib = mk('kib', 'KIB', '#a8ff8a', kibAt, kibAt.clone().add(V(Math.sin(kip?.homeYaw || 0), 0, Math.cos(kip?.homeYaw || 0))), (r, g, b) => [g * 0.7, r * 0.85, b * 0.6], ['Kip says I count the carrots. I ate two.', 'Every horse in Hollowmere knows my name!']);
  blackHorse.owned = true;
  blackHome(true);
}
function blackHome(snap) {   // back to her bale (snap: straight there)
  const s = CREW.slots?.[0];
  if (!s) return;
  blackHorse.awayT = 0;
  if (snap) blackHorse.place(s.at.clone(), s.face);
  blackHorse.goToHay(s);
  if (snap) { blackHorse.homeLeg = 1; blackHorse.atHay = true; blackHorse.idleT = 0; }
}
// the brown horse at the bales, head down, grazing
function steedToHay() {
  if (!HAY.g || !G.hasHorse) return;
  const s = HAY.slots[0];
  steed.place(s.at.clone(), s.face);
  steed.goToHay(s); steed.homeLeg = 1; steed.atHay = true; steed.idleT = 0;
}
// a free place at the hay for a horse: the nearest one not taken
function haySlotFor(m) {
  if (!HAY.slots) return null;
  return HAY.slots.filter((s) => !s.taken || s.taken === m).sort((a, b) => a.app.distanceTo(m.pos) - b.app.distanceTo(m.pos))[0] || null;
}
const inHollowmere = (p) => Math.hypot(p.x, p.z) < 42 && Math.abs(p.y - world.ground(0, 0, HUB_H + 4)) < 8;
for (const m of [steed, pegasus, blackHorse]) {
  m.hayNear = (p) => !!HAY.slots && HAY.slots.some((s) => Math.hypot(s.at.x - p.x, s.at.z - p.z) < 1.5);   // (in the saddle, stood at the hay)
  m.hooks.munch = (h) => { setTimeout(() => { if (!h.riding) return; horseFed(h); sfx('leaves', { rate: 0.8, vol: 0.8 }); sfx('chip', { rate: 0.55, vol: 0.5 }); const F = V(Math.sin(h.yaw), 0, Math.cos(h.yaw)); for (let i = 0; i < 6; i++) fx.sprite(h.pos.clone().addScaledVector(F, 1.1).add(V(rnd(-0.15, 0.15), 0.5, rnd(-0.15, 0.15))), 0x9ad050, { v: V(rnd(-0.8, 0.8), rnd(0.8, 1.6), rnd(-0.8, 0.8)), life: 0.5, size: 0.1, add: false }); }, 500); };
  m.hooks.shake = (h) => { if (h.pos.distanceTo(player.pos) < 22) sfx('snort', { rate: 0.9 + Math.random() * 0.2, vol: 0.7 * earVol(h.pos) }); };
}
rider.linger = () => !G.darkCleared;   // (Gharn's horse is long gone; its smoke hangs over the stone till then)
function clearDark(at) {
  G.darkCleared = true;
  const p = V(0, world.ground(0, 0, HUB_H + 4), 0);
  fx.ring(p.clone().add(V(0, 0.4, 0)), 0xfff2c0, 4.5, 0.7);
  fx.sparks(p.clone().add(V(0, 1.6, 0)), 0xfff2c0, 30, 6);
  fx.motes(p.clone().add(V(0, 1, 0)), () => p.clone().add(V(0, 8, 0)), 10, 0xfff2c0);
  sfx('sigil', { rate: 0.85, vol: 0.8 });
  void at;
}
// Kip and the old blade: the stone's sword replaced it for good, so Kip asks for it, a red gem (20) held out. YES: you push
// the gem back into his hand and give it to him for free. NO: Oska won't have the boy turned away (OI!), and you sell it to
// him for the 20 after all. Either way it goes home with Kip, held out to him one last time: the old sword's last sighting
function oldSwordScene(kid) {
  const osk = npcs.list.find((n) => n.f.key === 'oska');
  const dir = () => kid.pos.clone().sub(player.pos).setY(0).normalize();
  const two = () => { const a = dir(), sd = V(a.z, 0, -a.x), mid = kid.pos.clone().add(player.pos).multiplyScalar(0.5); return [mid.addScaledVector(sd, 3.0).add(V(0, 1.5, 0)), kid.pos.clone().lerp(player.pos, 0.35).add(V(0, 0.9, 0))]; };
  const close = () => { const a = dir(), sd = V(a.z, 0, -a.x), mid = kid.pos.clone().add(player.pos).multiplyScalar(0.5); return [mid.clone().addScaledVector(sd, 2.3).add(V(0, 1.45, 0)), mid.add(V(0, 1.15, 0))]; };   // (side on, near: the flip)
  const onOska = () => { if (!osk) return two(); const a = player.pos.clone().sub(osk.pos).setY(0).normalize(), sd = V(a.z, 0, -a.x); return [osk.pos.clone().addScaledVector(a, 3.0).addScaledVector(sd, 1.3).add(V(0, 1.7, 0)), osk.pos.clone().add(V(0, 1.4, 0))]; };
  const cam = (f) => ({ tick: (dt) => { const [p, l] = f(); shot(p, l, dt, 4); }, cut: () => { const [p, l] = f(); camera.position.copy(p); G.camLook = l.clone(); camera.lookAt(l); } });
  const VOICE = { KIP: { color: kid.f.color, pitch: kid.f.voice }, OSKA: { color: '#ffb84a', pitch: 0.86 }, PIP };
  const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
  const boneAt = (root, b, up = 0) => { root.updateMatrixWorld(true); return b ? b.getWorldPosition(V(0, 0, 0)).add(V(0, up, 0)) : null; };
  const kidHand = () => boneAt(kid.root, kid.bones.handL || kid.bones.handR, 0.1) || kid.pos.clone().add(V(0, 1, 0));
  const kidPocket = () => (boneAt(kid.root, kid.bones.hips) || kid.pos.clone().add(V(0, 0.6, 0))).addScaledVector(V(dir().z, 0, -dir().x), 0.18);
  const heroHand = () => boneAt(player.model, player.bone('handR'), 0.05) || player.pos.clone().add(V(0, 1.2, 0));
  const heroPocket = () => (boneAt(player.model, player.bone('hips')) || player.pos.clone().add(V(0, 0.9, 0))).addScaledVector(V(-dir().z, 0, dir().x), 0.2);

  // the red gem: held up big in Kip's hand; then it flies (hand to hand, or into a pocket, shrinking away)
  const gem = makeGemBundle(20); gem.userData.fan(1); gem.scale.setScalar(1.7); gem.visible = false; scene.add(gem);
  let gemFly = null;   // { from, to, dur, arc, shrink, t, done }
  const placeGem = (dt = 0) => {
    if (!gem.visible) return;
    if (gemFly) {
      gemFly.t += dt;
      const u = Math.min(1, gemFly.t / gemFly.dur), e = ease(u);
      gem.position.copy(gemFly.from()).lerp(gemFly.to(), e); gem.position.y += Math.sin(u * Math.PI) * (gemFly.arc || 0);
      gem.scale.setScalar(gemFly.shrink ? 1.7 * (1 - 0.92 * e) : 1.7);
      if (u >= 1) { const d = gemFly.done; gemFly = null; d?.(); }
    } else gem.position.copy(kidHand());
    gem.rotation.y = Math.atan2(camera.position.x - gem.position.x, camera.position.z - gem.position.z);
  };
  const fly = (o) => { gem.visible = true; gemFly = { t: 0, arc: 0, ...o }; };

  // the old sword: the hero's own blade back in his hand for this (the stone's sword away a moment), then gone for good
  const showOld = (on) => {
    if (!player.sword || !player.legend) return;
    if (on) { player.legend.visible = false; player.sword.visible = true; player.attach('Sword', 'swordHand'); }
    else { player.sword.visible = false; player.legend.visible = true; player.clearLayers(0.15); player.setArmed(player.armed); }
  };
  // ...tossed up out of his hand, a flip in the air, caught by the blade, held out hilt first, and Kip takes it by the hilt.
  // A loose copy flies it: its geometry set in the grip's frame (the grip at the origin, the handle along Y), so it leaves
  // the hand exactly where the blade sat and lands exactly in Kip's grip
  const S = { w: null, sign: 1, len: 1 };
  // (from its parent's world and its own matrix, every call: a hidden blade's matrixWorld is never refreshed (perf.js),
  // and Kip's hidden copy is exactly the one whose grip the sword flies to)
  const grip = (obj) => { obj.parent?.updateWorldMatrix(true, false); if (obj.matrixAutoUpdate) obj.updateMatrix(); const p = V(), q = new THREE.Quaternion(), s = V(); (obj.parent ? obj.parent.matrixWorld.clone().multiply(obj.matrix) : obj.matrix.clone()).multiply(player.gripM).decompose(p, q, s); return { p, q, s }; };
  const makeFlier = () => {
    const w = new THREE.Group(), inner = new THREE.Group(), box = new THREE.Box3();
    inner.matrixAutoUpdate = false; inner.matrix.copy(player.gripM).invert();
    for (const m of player.sword.children) { const c = new THREE.Mesh(m.geometry, m.material); c.frustumCulled = false; inner.add(c); m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(inner.matrix)); }
    S.sign = Math.abs(box.max.y) > Math.abs(box.min.y) ? 1 : -1; S.len = Math.max(Math.abs(box.max.y), Math.abs(box.min.y));
    w.add(inner); scene.add(w); w.visible = false; S.w = w;
  };
  const HOLD = (a) => new THREE.Quaternion().setFromUnitVectors(V(0, S.sign, 0), a.clone().negate().add(V(0, -0.12, 0)).normalize());   // (the blade back toward the hero, the hilt toward Kip)
  const T = { up: 0.22, air: 0.8, hold: 0.9, take: 0.25, end: 0.35 };
  let q0 = null, s0 = null;
  const handover = {
    until: (t) => t > T.up + T.air + T.hold + T.take + T.end,
    enter: () => {
      cam(close).cut(); showOld(true); if (!S.w) makeFlier();
      kipBlade(kid, 'hand'); kid.oldBlade.visible = false;   // (where Kip's grip will be: the copy lands there)
      player.clearLayers(0.1); player.layer('Raise', { ts: 1.5, fadeIn: 0.12, keep: true }); sfx('swing', { rate: 0.8, vol: 0.5 });
    },
    tick: (dt, t) => {
      cam(close).tick(dt); placeGem(dt);
      const a = dir(), side = V(0, 1, 0).cross(a).normalize(), hand = () => boneAt(player.model, player.bone('handL')), catchHand = () => boneAt(player.model, player.bone('handR'));   // (Raise lifts the left, Point holds out the right)
      if (t < T.up) return;
      if (!S.w.visible) { const g0 = grip(player.sword); q0 = g0.q; s0 = g0.s; S.w.scale.copy(g0.s); S.w.position.copy(g0.p); S.w.quaternion.copy(g0.q); S.w.visible = true; player.sword.visible = false; sfx('whoosh', { rate: 1.3, vol: 0.5 }); }
      const t1 = t - T.up, holdAt = () => catchHand().addScaledVector(a, S.len * 0.8).add(V(0, 0.05, 0));
      if (t1 < T.air) {   // up and over: one flip end over end, down into his hand by the blade
        const u = t1 / T.air, e = ease(u);
        S.w.position.copy(hand()).lerp(holdAt(), e).add(V(0, 4 * 0.7 * u * (1 - u), 0));
        S.w.quaternion.copy(q0).slerp(HOLD(a), e).premultiply(new THREE.Quaternion().setFromAxisAngle(side, Math.PI * 2 * e));
        if (u > 0.85 && !S.caught) { S.caught = true; player.clearLayers(0.15); player.layer(player.actions.Point ? 'Point' : 'Raise', { ts: 0.9, fadeIn: 0.15, keep: true }); sfx('clank', { rate: 1.4, vol: 0.4 }); }
        return;
      }
      const t2 = t1 - T.air;
      if (t2 < T.hold) {   // held out by the blade, hilt first; Kip reaches for it (they already stand where the hilt meets his hand)
        if (t2 > T.hold * 0.4 && !S.reach) { S.reach = true; npcs.play(kid, 'Raise', 0.15); kid.onceT = 0; }
        const r = kid.acts.Raise;   // (his arm stops where his hand is at the hilt: the Raise held on that frame)
        if (S.reach && S.reachT && r && !r.paused && r.time >= S.reachT) { r.time = S.reachT; r.paused = true; }
        S.w.position.copy(holdAt()); S.w.quaternion.copy(HOLD(a));
        return;
      }
      const t3 = t2 - T.hold;
      if (t3 < T.take) {   // by the hilt, into his hand
        const e = ease(t3 / T.take), k = grip(kid.oldBlade);
        S.w.position.copy(holdAt()).lerp(k.p, e); S.w.quaternion.copy(HOLD(a)).slerp(k.q, e);   // (its size never changes: Kip's is the hero's size)
        return;
      }
      if (S.w.visible) { S.w.visible = false; kid.oldBlade.visible = true; player.clearLayers(0.2); npcs.play(kid, 'Cheer', 0.1); sfx('sigil', { vol: 0.5 }); }
    },
  };
  const line = (who, text, f = two, extra = {}) => { const c = cam(f), en = extra.enter; return { say: who, text, ...VOICE[who], ...extra, tick: (dt) => { c.tick(dt); placeGem(dt); }, enter: () => { c.cut(); en?.(); placeGem(); } }; };
  // where the hero stands to hand it over: worked out once from the held poses (his Point, the hilt out past his hand;
  // Kip's Raise, the grip up) and set under the first cut, so nobody is slid about during the exchange itself
  const posed = (sets, read) => {   // [root, clip, t]: those frames on those rigs for a moment, measured, then put back
    const keep = [];
    for (const [root, clip, t] of sets) for (const tr of clip.tracks) {
      const dot = tr.name.lastIndexOf('.'), o = root.getObjectByName(tr.name.slice(0, dot)), prop = tr.name.slice(dot + 1);
      if (!o || (prop !== 'quaternion' && prop !== 'position')) continue;
      keep.push([o, prop, o[prop].clone()]); o[prop].fromArray(tr.createInterpolant().evaluate(t));
    }
    for (const [root] of sets) root.updateMatrixWorld(true);
    const r = read();
    for (const [o, prop, v] of keep) o[prop].copy(v);
    for (const [root] of sets) root.updateMatrixWorld(true);
    return r;
  };
  if (player.actions.Point && kid.acts.Raise && player.clips?.Point) {
    if (!S.w) makeFlier();
    kipBlade(kid, 'hand'); kid.oldBlade.visible = false;
    const a = dir(), flat = (o, p, f) => ((p.x - o.x) * f.x + (p.z - o.z) * f.z) / (Math.hypot(f.x, f.z) || 1);
    // the hilt, held out (holdAt: 0.8 of the blade past his hand, a little over it), in front of him and how high
    const [hf, hy] = posed([[player.model, player.clips.Point, 15 / 24]], () => { const h = player.bone('handR').getWorldPosition(V()); return [flat(player.pos, h, player.model.getWorldDirection(V())) + S.len * 0.8, h.y - player.pos.y + 0.05]; });
    // Kip's reach: his Raise stopped on the way up, where his grip comes level with the hilt (his arm out and up at it,
    // not straight up over his head, which is behind him and out of reach)
    const raise = kid.acts.Raise.getClip();
    for (let f = 5; f <= 12; f += 0.5) {
      const t = (f - 1) / 24, [kf, ky] = posed([[kid.rig, raise, t]], () => { const p = grip(kid.oldBlade).p; return [flat(kid.pos, p, kid.root.getWorldDirection(V())), p.y - kid.pos.y]; });
      if (!S.reachT || Math.abs(ky - hy) < Math.abs(S.reachY - hy)) { S.reachT = t; S.reachY = ky; S.reachF = kf; }
    }
    const D = Math.max(0.66, hf + S.reachF);   // (hand to hand; never inside Kip's or the hero's room)
    const at = kid.pos.clone().addScaledVector(a, -D); at.y = player.pos.y;
    player.spawn(at, Math.atan2(a.x, a.z));
    kid.yaw = Math.atan2(-a.x, -a.z); kid.root.rotation.y = kid.yaw;   // (squared up to him under the cut: no turn on camera)
  }
  kid.faceTo = player.pos.clone(); player.facing = Math.atan2(kid.pos.x - player.pos.x, kid.pos.z - player.pos.z);
  const done = (how) => { showOld(false); kid.faceTo = null; G.oldSword = how; G.heard.kip = newsOf(kid); kipBlade(kid, 'back'); kid.swT = rnd(6, 10); scene.remove(gem); if (S.w) scene.remove(S.w); };
  const onBack = line('KIP', 'On my back, just like yours. Now I\'ll keep the bugs out of the village with it!', two, { enter: () => { kipBlade(kid, 'back'); npcs.play(kid, 'ArmsCrossed', 0.25); } });
  partyStory([
    line('KIP', 'Now you\'ve got that fancy sword the old guy mumbles about every day... can I have the one that killed the big bug?'),
    line('KIP', 'I\'ll give you a red gem for it! That\'s twenty gems!', two, { enter: () => { npcs.play(kid, 'Raise', 0.15); kid.onceT = 0; gem.visible = true; sfx('gembig', { vol: 0.7 }); } }),   // (kid.onceT = 0: the arm stays up with the gem)
  ], () => askChoice('GIVE KIP YOUR OLD SWORD?', [
    { t: 'YES', a: () => partyStory([
      // the gem pushed back: Kip tucks it in his pocket, then the sword
      line('PIP', 'You push the red gem back. Kip tucks it away, grinning.', two, { enter: () => {
        npcs.play(kid, kid.f.idle || 'IdleRelaxed', 0.3);
        fly({ from: kidHand, to: kidPocket, dur: 0.75, shrink: true, done: () => { gem.visible = false; sfx('gem', { rate: 0.85, vol: 0.7 }); } });
      } }),
      handover,
      line('KIP', 'For FREE?! I\'m going to look after it forever. I\'ll be a hero too!', two),
      onBack,
    ], () => done('given')) },
    { t: 'NO', a: () => partyStory([
      line('OSKA', 'OI!', onOska, { auto: 1.4, enter: () => { if (osk) npcs.play(osk, 'Point', 0.1); sfx('oi'); fx.shake = Math.max(fx.shake, 0.3); } }),
      line('OSKA', 'Two swords and one pair of hands? Sell the boy the old one. Go on!', onOska),
      // the gem first: from Kip's hand to yours, and into your purse
      line('PIP', 'Kip hands you the red gem. Twenty gems!', two, { enter: () => {
        npcs.play(kid, 'Point', 0.12); kid.onceT = 0;
        fly({ from: kidHand, to: heroHand, dur: 0.7, arc: 0.25, done: () => {
          sfx('gem', { rate: 1.2, vol: 0.7 }); npcs.play(kid, kid.f.idle || 'IdleRelaxed', 0.3);
          fly({ from: heroHand, to: heroPocket, dur: 0.5, shrink: true, done: () => { gem.visible = false; setCoins(G.coins + 20); sfx('gembig', { rate: 1.2, vol: 0.6 }); } });
        } });
      } }),
      handover,
      line('KIP', 'It\'s MINE! Look at it shine!', two),
      onBack,
    ], () => done('sold')) },
  ]));
}
// the old blade on Kip: the hero's own sword, hung on Kip's bones just as it hung on the hero's (their rigs share the bone
// frames): on his back, or in his hand
function kipBlade(kid, where) {
  if (!kid || !player.sword) return;
  if (!kid.oldBlade) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false;
    for (const m of player.sword.children) { const c = new THREE.Mesh(m.geometry, m.material); c.frustumCulled = false; g.add(c); }
    kid.oldBlade = g;
  }
  const s = player.sockets[where === 'hand' ? 'swordHand' : 'swordBack'], b = kid.bones[s.bone.name];
  if (!b) return;
  b.add(kid.oldBlade);
  player.model.updateMatrixWorld(true); kid.root.updateMatrixWorld(true);
  const r = s.bone.getWorldScale(V(0, 0, 0)).x / (b.getWorldScale(V(0, 0, 0)).x || 1);   // (the hero's size, not shrunk to the boy's)
  kid.oldBlade.matrix.makeScale(r, r, r).multiply(player.boneInv(s.bone)).multiply(s.M);
  kid.oldBlade.matrixWorldNeedsUpdate = true;
  kid.oldBlade.visible = true;
}
// Kip with the old sword: now and then he draws it, checks it (the hero's own tap and look along the blade), looks round
// the way the hero does, and puts it back on his back. Not in a scene, not while you talk, not out of sight
function kipFidget(dt) {
  if (!G.oldSword) return;
  const kid = npcs.list.find((n) => n.f.key === 'kip');
  if (!kid?.oldBlade) return;
  const dur = (k) => (kid.acts?.[k]?.getClip().duration || 2) - 0.15;
  if (kid.swPh && (G.cine || G.talking)) { kid.swPh = 0; kipBlade(kid, 'back'); kid.swT = rnd(10, 18); return; }
  kid.swT = (kid.swT ?? rnd(6, 12)) - dt;
  if (kid.swT > 0) return;
  if (!kid.swPh) {
    if (G.cine || G.talking || kid.puppet || kid.faceTo || player.pos.distanceTo(kid.pos) > 40) { kid.swT = 2; return; }
    kid.swPh = 1; kipBlade(kid, 'hand'); npcs.once(kid, 'CheckSword'); kid.swT = dur('CheckSword'); return;
  }
  if (kid.swPh === 1) { kid.swPh = 2; npcs.once(kid, 'LookAround'); kid.swT = dur('LookAround'); return; }
  kid.swPh = 0; kipBlade(kid, 'back'); kid.swT = rnd(10, 18);
}
// the crew's lamp: the treehouse's own, a stand with the glowing gem on it, by Kit at the green bale. Lit, it's a second
// way into co-op (coop.extraLamps): the lamp at the start of it all, and this one at the end
function buildKitLamp() {
  if (CREW.lamp || !CREW.lampAt) return;
  const at = CREW.lampAt, g = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.4), world.M.wood); stand.position.y = 0.22; g.add(stand);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), ps1Mat({ color: 0xffd080, emissive: true })); gem.position.y = 0.62; gem.scale.y = 1.4; g.add(gem);
  const glow = glowSprite(0xffc060, 1.6); glow.position.y = 0.62; g.add(glow);
  g.position.copy(at); scene.add(g);
  world.addBox(at.x, at.z, 0.2, 0.2, 0, at.y - 0.5, at.y + 0.45);
  CREW.lamp = g;
  coop.extraLamps = [at.clone().add(V(0, 0.62, 0))];
}
// Kit's glass is in: the crew sets up the lamp, it glows, and the black horse is yours to ride
function kitLampScene(kit) {
  const cam = () => { const m0 = kit.pos.clone().lerp(player.pos, 0.5), a = Math.atan2(player.pos.x - kit.pos.x, player.pos.z - kit.pos.z) + Math.PI / 2; return [m0.clone().add(V(Math.sin(a) * 3.4, 1.6, Math.cos(a) * 3.4)), m0.clone().add(V(0, 0.9, 0))]; };
  const onLamp = () => {   // (side on to the lamp, away from Kit, the hero beside it: not from where the hero stands)
    const L = CREW.lampAt.clone(), d = player.pos.clone().sub(L).setY(0).normalize(), s = V(d.z, 0, -d.x);
    if (s.dot(kit.pos.clone().sub(L)) > 0) s.negate();
    return [L.clone().addScaledVector(s, 2.7).addScaledVector(d, 0.9).add(V(0, 1.35, 0)), L.clone().addScaledVector(d, 0.5).add(V(0, 0.6, 0))];
  };
  const K = (text, f = cam, extra = {}) => ({ say: 'KIT', text, color: kit.f.color, pitch: kit.f.voice, ...extra, tick: (dt) => { const [p, l] = f(); shot(p, l, dt, 4); } });
  partyStory([
    K('That\'s all the glass! Kib! Kip! Bring the stand!', cam, { enter: () => npcs.play(kit, 'Cheer', 0.1) }),
    { until: (t) => t > 1.6, enter: () => { buildKitLamp(); sfx('sigil', { vol: 0.7 }); fx.sparks(CREW.lampAt.clone().add(V(0, 0.7, 0)), 0xffd080, 18, 3); }, tick: (dt) => { const [p, l] = onLamp(); shot(p, l, dt, 4); } },
    K('Our very own lamp! Light it, and your friends can find you here. Just like at your treehouse.', onLamp),
    K('And a deal\'s a deal: the black horse is yours to ride. Leave her anywhere, she trots home to her bale.', cam, { enter: () => npcs.play(kit, 'Nod', 0.1) }),
  ], () => { G.kitDone = true; G.heard.kit = newsOf(kit); pipSay('Two lamps now: one at home where it all began, and Kit\'s.', 'kitlamp'); });
}
// a bale torn open: the whole one goes, the torn one shows, straw and green fly
function tearBale(twin, torn, c) {
  if (twin) twin.visible = false;
  if (torn) torn.visible = true;
  const at = c.clone().add(V(0, 0.55, 0));
  for (let i = 0; i < 22; i++) fx.sprite(at.clone().add(V(rnd(-0.4, 0.4), rnd(0, 0.2), rnd(-0.3, 0.3))), i % 3 ? 0xd8c070 : 0x9ad050, { v: V(rnd(-2, 2), rnd(1.5, 3.5), rnd(-2, 2)), life: 0.9, size: 0.13, add: false });
  fx.dust(c.clone(), 10, 0xd8c070);
  sfx('cut', { rate: 0.85 }); sfx('leaves', { rate: 0.9, vol: 0.9 }); sfx('thunk', { rate: 1.2, vol: 0.5 });
}
// Kip with the old sword opens a bale: draws it and walks round to the bale's front (side: which way is out of the
// horse's road after), chops down into it, puts the blade on his back and steps aside. cam(dt) frames it all
function kipFrame(kip, c, F, R, dt) {
  const look = c.clone().lerp(kip.pos, 0.45).add(V(0, 0.85, 0));
  let best = null;
  for (const a of [0.55, 0.25, 0.9, -0.2, 1.25, -0.6]) {
    const d = F.clone().multiplyScalar(Math.cos(a)).addScaledVector(R, -Math.sin(a)), p = look.clone().addScaledVector(d, 4.6).add(V(0, 1.3, 0));
    const hero = player.pos.clone().add(V(0, 0.9, 0)), ab = p.clone().sub(look), u = Math.max(0, Math.min(1, hero.clone().sub(look).dot(ab) / ab.lengthSq()));
    const inWay = hero.distanceTo(look.clone().addScaledVector(ab, u)) < 0.9;   // (the hero stood between: try the next)
    if (!inWay && world.rayBlock(look, p, 14) >= 1) { best = p; break; }
    best ||= p;
  }
  shot(best, look, dt, 3);
}
function kipTearBeats(kip, twin, torn, c, F, R, side, cam) {
  const at = (f, r) => { const q = c.clone().addScaledVector(F, f).addScaledVector(R, r); q.y = world.ground(q.x, q.z, c.y + 2); return q; };
  const stand = at(1.0, 0), app = at(2.4, side * 0.5), aside = at(1.7, side * 2.4);
  let path = [], sp = 2.2, hitT = 0.4, opened = false;
  const open = () => { opened = true; tearBale(typeof twin === 'function' ? twin() : twin, typeof torn === 'function' ? torn() : torn, c); };   // (getters: a bale that's only built once the scene's going)
  const walk = (dt, to, s) => {
    const d = to.clone().sub(kip.pos).setY(0), L = d.length();
    if (L > 0.03) { kip.pos.addScaledVector(d.normalize(), Math.min(L, s * dt)); kip.pos.y = world.ground(kip.pos.x, kip.pos.z, kip.pos.y + 1); kip.root.position.copy(kip.pos); }
    return L;
  };
  return [
    { until: (t) => !path.length || t > 7,
      enter: () => {
        G.talking = null; kip.faceTo = null; kipBlade(kip, 'hand'); sfx('swing', { rate: 1.3, vol: 0.4 });
        path = kip.pos.distanceTo(stand) < 1.6 ? [stand] : [app, stand];
        const L = path.reduce((s, q, i) => s + q.distanceTo(i ? path[i - 1] : kip.pos), 0);
        sp = Math.max(1.8, Math.min(4.6, L / 3.2));   // (a walk; a run if it's a way off)
      },
      tick: (dt) => { kipFrame(kip, c, F, R, dt); if (path.length && walk(dt, path[0], sp) < 0.05) path.shift(); if (!path.length) kip.faceTo = c.clone(); } },
    { until: (t) => t > hitT + 0.85,
      enter: () => { kip.faceTo = c.clone(); npcs.once(kip, 'Overhead'); hitT = (kip.acts.Overhead?.getClip().duration || 0.9) * 0.45; sfx('swing', { rate: 0.9 }); },
      tick: (dt, t) => { kipFrame(kip, c, F, R, dt); if (!opened && t >= hitT) open(); } },
    { until: (t) => t > 2.6 || (t > 0.6 && kip.pos.distanceTo(aside) < 0.08),
      enter: () => { if (!opened) open(); kip.faceTo = null; kipBlade(kip, 'back'); sfx('swing', { rate: 1.5, vol: 0.3 }); },
      tick: (dt) => { kipFrame(kip, c, F, R, dt); if (walk(dt, aside, 2.0) < 0.06) kip.faceTo = c.clone(); } },
  ];
}
// Kip back at his own spot when a scene he walked in ends (under the cut: never left standing on Kit, or in the bales)
function kipHome(k) {
  if (!k?.home) return;
  k.pos.copy(k.home); k.root.position.copy(k.home); k.yaw = k.homeYaw ?? k.yaw; k.root.rotation.y = k.yaw; k.faceTo = null;
  if (k.blob) k.blob.position.set(k.pos.x, k.pos.y + 0.03, k.pos.z);
  if (k.legAt) k.legAt.copy(k.root.position);
}
// the crew's second bale: the first time you come by after Kit and Kib turn up, Kip opens it for the black horse
function crewSetupScene() {
  const kip = npcs.list.find((n) => n.f.key === 'kip'), kit = CREW.kit, c = CREW.c, F = CREW.F, R = CREW.R;
  if (!kip || !c) { G.crewSetup = true; return; }
  G.crewSetup = true;
  const cam = (dt, k = 3) => shot(c.clone().addScaledVector(F, 4.6).addScaledVector(R, -3.2).add(V(0, 2.3, 0)), c.clone().addScaledVector(F, 0.6).add(V(0, 0.85, 0)), dt, k);
  let from = null;
  const s = CREW.slots[0];
  partyStory([
    { say: 'KIP', text: 'More horses, more hay! Watch this, crew!', color: kip.f.color, pitch: kip.f.voice, tick: (dt) => cam(dt),
      enter: () => { G.talking = kip; npcs.once(kip, 'Cheer'); if (s.taken === blackHorse) s.taken = null; blackHorse.atHay = false; blackHorse.root.visible = false; blackHorse.place(s.at.clone().addScaledVector(F, 10).addScaledVector(R, -3), 0); } },   // (she's off in the meadow till her bale's open)
    ...kipTearBeats(kip, CREW.whole, CREW.torn, c, F, R, 1, cam),   // (he steps off away from Kit)
    { until: (t) => t > 2.6,   // the black horse trots in to her own bale
      enter: () => {
        G.talking = null;
        from = s.at.clone().addScaledVector(F, 10).addScaledVector(R, -3); from.y = world.ground(from.x, from.z, s.at.y + 2);
        blackHorse.awayT = 0; blackHorse.root.visible = true; blackHorse.place(from.clone(), Math.atan2(s.at.x - from.x, s.at.z - from.z)); sfx('snort', { rate: 0.95 });
      },
      tick: (dt, t) => {
        const k = Math.min(1, t / 2.0), e = 1 - (1 - k) ** 2, p = from.clone().lerp(s.at, e);
        p.y = world.ground(p.x, p.z, s.at.y + 2);
        blackHorse.pos.copy(p);
        if (k >= 1) blackHorse.yaw += wrapA(s.face - blackHorse.yaw) * (1 - Math.exp(-dt * 6));
        blackHorse.sync();
        blackHorse.m.animate(dt, k < 1 ? (2 * from.distanceTo(s.at) * (1 - k)) / 2.0 : 0, G.time, { low: k < 1 ? 0 : Math.min(1, (t - 2.0) * 2), chew: t > 2.3 ? 1 : 0 });
        cam(dt);
      } },
    ...(kit ? [{ say: 'KIT', text: 'The horse crew\'s open for business!', color: kit.f.color, pitch: kit.f.voice, enter: () => { G.talking = kit; npcs.once(kit, 'Cheer'); }, tick: (dt) => cam(dt) }] : []),
  ], () => { blackHome(true); kipHome(kip); });
}
function kipHayBeats(kip) {
  const spot = haySpot(), sp = spot.p, F = V(Math.sin(spot.yaw), 0, Math.cos(spot.yaw)), R = V(F.z, 0, -F.x);
  const onHay = (dt, k = 3) => shot(sp.clone().addScaledVector(F, 4.4).addScaledVector(R, -2.8).add(V(0, 2.2, 0)), sp.clone().add(V(0, 0.8, 0)), dt, k);
  let from = null;
  const stone = V(0, world.ground(0, 0, HUB_H + 4), 0);
  return [
    ...talkBeats(ctx, kip, ['TWO horses?! And the white one FLIES!', 'Can I look after your brown one while you ride the white one? I\'ll feed her every day!']),
    { until: (t) => t > 1.8,   // the bales go up
      enter: () => { G.talking = null; kip.faceTo = sp.clone(); npcs.once(kip, 'Cheer'); },
      tick: (dt, t) => { onHay(dt); if (t > 0.5 && !HAY.g) { buildHay(true, true); HAY.g.scale.setScalar(0.01); } if (HAY.g) HAY.g.scale.setScalar(Math.min(1, HAY.g.scale.x + dt * 3.5)); } },
    { say: 'KIP', text: 'Hollowmere\'s finest! One more thing...', color: kip.f.color, pitch: kip.f.voice, enter: () => { G.talking = kip; if (!HAY.g) buildHay(false, true); HAY.g.scale.setScalar(1); }, tick: (dt) => onHay(dt) },
    ...kipTearBeats(kip, () => HAY.whole1, () => HAY.torn1, sp.clone().addScaledVector(R, 0.66), F, R, -1, (dt) => onHay(dt)),   // (he steps off past the whole bale: the horse's shot is from the open end's side)
    { say: 'KIP', text: 'There! Here, girl!', color: kip.f.color, pitch: kip.f.voice, enter: () => { G.talking = kip; }, tick: (dt) => onHay(dt) },
    { until: (t) => t > 3.6,   // she trots in, and takes her first bite of the green
      enter: () => {
        G.talking = null; kip.faceTo = null;
        from = HAY.eatAt.clone().addScaledVector(F, 11).addScaledVector(R, -4); from.y = world.ground(from.x, from.z, HUB_H + 4);
        steed.graze = false; steed.root.visible = true; steed.place(from.clone(), Math.atan2(HAY.eatAt.x - from.x, HAY.eatAt.z - from.z)); sfx('snort', { rate: 1.1 });
      },
      tick: (dt, t) => {
        const k = Math.min(1, t / 2.2), e = 1 - (1 - k) ** 2, p = from.clone().lerp(HAY.eatAt, e);
        p.y = world.ground(p.x, p.z, HAY.eatAt.y + 2);
        steed.pos.copy(p);
        if (k >= 1) steed.yaw += wrapA(HAY.face - steed.yaw) * (1 - Math.exp(-dt * 6));
        steed.sync();
        steed.m.animate(dt, k < 1 ? (2 * from.distanceTo(HAY.eatAt) * (1 - k)) / 2.2 : 0, G.time, { low: k < 1 ? 0 : Math.min(1, (t - 2.2) * 2), bite: t > 2.45 && t < 2.75 ? 1 : 0, chew: t > 2.75 ? 1 : 0 });   // (mouth open, the bite, then chewing)
        if (t > 2.7 && !G.darkCleared) {   // the first bite
          sfx('leaves', { rate: 0.8, vol: 0.9 }); sfx('chip', { rate: 0.55, vol: 0.6 });
          for (let i = 0; i < 8; i++) fx.sprite(HAY.eatAt.clone().addScaledVector(F, -0.9).add(V(rnd(-0.2, 0.2), 0.6, rnd(-0.2, 0.2))), 0x9ad050, { v: V(rnd(-1, 1), rnd(1, 2), rnd(-1, 1)), life: 0.6, size: 0.12, add: false });
          clearDark(stone);
        }
        shot(HAY.eatAt.clone().addScaledVector(R, 3.6).addScaledVector(F, 1.2).add(V(0, 1.4, 0)), steed.pos.clone().lerp(HAY.eatAt, 0.5).add(V(0, 0.7, 0)), dt, 3);
      } },
    { say: 'PIP', text: 'Hero, look! The dark smoke over the stone... it\'s gone!', ...PIP,
      tick: (dt) => { steed.m.animate(dt, 0, G.time, { low: 0.85 + 0.15 * Math.sin(G.time * 2.6), chew: 1 }); shot(stone.clone().add(V(7, 4, 7)), stone.clone().add(V(0, 2, 0)), dt, 2.5); } },
    ...talkBeats(ctx, kip, ['She LOVES it! Ride the white one any time. She\'ll be right here.']),
  ];
}
// ---------------------------------------------------------------- the summit: Gharn comes back for the last duel
// an open stone ring high over the sky base, a low wall of boulders round the edge, clouds below
const summit = (() => {
  const c = skyBase.rooms.find((r) => r.type === 'shade').c.clone().add(V(0, 46, 0)), R = 12;
  const g = new THREE.Group();
  g.visible = false;
  scene.add(g);
  const stone = ps1Mat({ map: T.tiles, color: 0xe4e6f4, affine: 0.4 }), rock = ps1Mat({ map: T.rock, color: 0xb8bccc }), gold = ps1Mat({ color: 0xe0b040 });
  const floor = new THREE.Mesh(tiledDisk(R + 0.3, 1.4, 36), stone); floor.position.copy(c); g.add(floor);
  const under = new THREE.Mesh(tiledCyl(R + 0.3, 0.3, 14, 16, 3.5), rock); under.position.copy(c).add(V(0, -7.02, 0)); g.add(under);
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 28).rotateX(-Math.PI / 2), gold); ring.position.copy(c).add(V(0, 0.02, 0)); g.add(ring);
  world.addCyl(c.x, c.z, R + 0.3, c.y - 1, c.y);
  const n = 30;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, x = c.x + Math.cos(a) * (R + 0.6), z = c.z + Math.sin(a) * (R + 0.6);
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + (k % 3) * 0.2, 0), rock);
    b.position.set(x, c.y + 0.4, z); b.rotation.set(k, k * 2, 0); b.scale.y = 0.9 + (k % 2) * 0.4;
    g.add(b);
    world.addCyl(x, z, 1.0, c.y - 1, c.y + 14);
  }
  for (const a of [0.4, 2.0, 3.6, 5.2]) {   // four tall banner posts
    const x = c.x + Math.cos(a) * (R - 1), z = c.z + Math.sin(a) * (R - 1);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6, 6), rock); post.position.set(x, c.y + 3, z); g.add(post);
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.6), ps1Mat({ color: 0x8a1428, side: THREE.DoubleSide })); ban.position.set(x, c.y + 4.4, z); ban.rotation.y = -a; g.add(ban);
    world.addCyl(x, z, 0.3, c.y - 1, c.y + 6);
  }
  const cm = ps1Mat({ color: 0xf2f4ff, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), cm); m.scale.set(rnd(4, 8), rnd(1, 2), rnd(3, 6)); m.position.copy(c).add(V(rnd(-30, 30), rnd(-18, -9), rnd(-30, 30))); g.add(m); }
  warlord.setup(c, c.y, R);
  return { c, R, g, spawn: c.clone().add(V(0, 0, 7)) };
})();
window.__game.warlord = warlord; window.__game.summit = summit;
const towardC = (p) => Math.atan2(summit.c.x - p.x, summit.c.z - p.z);
function summitBeats() {
  const near = (dt) => { const p = player.pos; shot(p.clone().add(V(Math.sin(player.facing + 2.4) * 3.6, 1.8, Math.cos(player.facing + 2.4) * 3.6)), p.clone().add(V(0, 1.1, 0)), dt, 3); };
  const onG = (dt) => { const w = warlord.pos; shot(w.clone().add(V(Math.sin(warlord.yaw) * 7.5, 3.4, Math.cos(warlord.yaw) * 7.5)), w.clone().add(V(0, 2.6, 0)), dt, 3); };
  return [
    { wait: 1.2, tick: near },
    { say: 'PIP', text: 'Shade is gone... but the whole base is humming. Up there!', ...PIP, tick: near },
    { enter: () => { sfx('beam'); hud.flash('flash', 1.0); }, until: (t) => t > 0.6, tick: (dt, t) => { near(dt); fade(t / 0.5); } },
    { enter: () => {
        G.summit = true; summit.g.visible = true; skyBase.group.visible = false;
        player.spawn(summit.spawn.clone(), towardC(summit.spawn)); camera.position.copy(summit.spawn).add(V(0, 3, 6)); G.checkpoint = summit.spawn.clone();
      }, until: (t) => t > 0.7, tick: (dt, t) => { near(dt); fade(1 - t / 0.6); } },
    { enter: () => {
        sfx('thunder'); sfx('slam'); hud.flash('flash', 0.6); fx.shake = 1.2;
        const p = summit.c.clone().add(V(0, 0, -3.5));
        warlord.appear(p, Math.atan2(player.pos.x - p.x, player.pos.z - p.z));
        fx.ring(p.clone(), 0xffd060, 5, 0.6); fx.dust(p.clone(), 20, 0x9a9ab0);
      }, until: (t) => t > 2.0, tick: onG },
    { say: 'LORD GHARN', text: 'You took my keep. You took my sky.', ...GHARN, tick: onG },
    { say: 'LORD GHARN', text: 'Now face me, blade to blade!', ...GHARN, enter: () => { warlord.g.play('Taunt', 0.1); sfx('gob_grunt', { rate: 0.8 }); }, tick: onG },
    { say: 'PIP', text: 'He\'s huge! Hit him from behind, or charge through his guard!', ...PIP, tick: near },
  ];
}
function startDuel() {
  warlord.startFight();
  hud.bossBar(true, 'LORD GHARN', 1);
  audio.music('summit', 1);
  pipToast('HIS BLADE TURNS BLOWS. CHARGE IT, OR GET BEHIND HIM!', 60);
}
const wToast = (m) => pipToast(m, 30);
warlord.hooks.hp = (hp, max) => hud.bossBar(true, 'LORD GHARN', hp / max);
warlord.hooks.clank = () => { sfx('clank'); sfx('block', { rate: 0.8 }); G.hitstop = Math.max(G.hitstop, 0.05); player.hv.addScaledVector(player.F, -2.5); wToast('HIS BLADE TURNS IT! CHARGE (HOLD J / X) OR GET BEHIND'); };
warlord.hooks.broken = () => { sfx('kill', { rate: 0.7 }); G.slow = Math.max(G.slow, 0.5); fx.shake = Math.max(fx.shake, 0.9); pipSay('His guard broke! Go!', 'wlbroke', 30); };
warlord.hooks.hurt = () => { sfx('gob_hurt', { rate: 0.85 }); G.hitstop = Math.max(G.hitstop, 0.06); };
warlord.hooks.swing = () => { sfx('gob_grunt', { rate: 0.8 }); sfx('swing', { rate: 0.5, vol: 1.3 }); };
warlord.hooks.whoosh = () => sfx('whoosh', { rate: 0.55, vol: 1.1 });
warlord.hooks.leap = () => { sfx('whoosh', { rate: 0.45, vol: 1.3 }); sfx('gob_grunt', { rate: 0.7 }); };
warlord.hooks.slam = (p) => { fx.ring(p, 0xffd060, 4.4, 0.55); fx.dust(p, 18, 0x9a9ab0); fx.shake = Math.max(fx.shake, 1.3); sfx('slam'); wToast('JUMP THE RING!'); };
warlord.hooks.phase2 = () => { sfx('gob_grunt', { rate: 0.7 }); fx.shake = 1.2; pipToast('He\'s furious now! Careful!', 60); };
warlord.hooks.dying = () => { G.slow = 2.2; sfx('gob_hurt', { rate: 0.75 }); audio.music(null, 2); hud.bossBar(false); };
warlord.hooks.defeated = () => setTimeout(() => partyStory(rescueBeats(), homecoming), 600);
// Gharn's horse takes off: walk, gather, two wing beats that each lift it, then it climbs away flapping
const TK = { walk: 1.3, brace: 0.35, down: 0.48, up: 0.32, gains: [1.5, 2.3], done: [] };
TK.pumps = [0, 1].map((i) => TK.walk + TK.brace + i * (TK.down + TK.up));
TK.fly0 = TK.walk + TK.brace + 2 * (TK.down + TK.up);
TK.end = TK.fly0 + 3.0;
function takeoff(t) {
  const W0 = TK.walk, B0 = W0 + TK.brace, sWalk = 1.3 * W0;
  if (t < W0) return { s: 1.3 * t, h: 0, sp: 1.3, fly: 0, beat: null, dip: 0 };
  if (t < B0) { const k = (t - W0) / TK.brace; return { s: sWalk, h: 0, sp: 0, fly: k, beat: 0, dip: Math.sin(k * Math.PI * 0.5) * 0.18 }; }   // wings up, it crouches
  if (t < TK.fly0) {
    const tp = t - B0, i = Math.min(1, Math.floor(tp / (TK.down + TK.up))), tl = tp - i * (TK.down + TK.up);
    const base = i ? TK.gains[0] : 0, down = tl < TK.down;
    const e = down ? 1 - (1 - tl / TK.down) ** 2 : 1, sag = down ? 0 : Math.sin(((tl - TK.down) / TK.up) * Math.PI) * 0.15;
    const beat = down ? (tl / TK.down) * 0.58 : 0.58 + ((tl - TK.down) / TK.up) * 0.42;
    return { s: sWalk + 0.8 * tp, h: base + TK.gains[i] * e - sag, sp: 0, fly: 1, beat, dip: !i && tl < 0.1 ? 0.18 * (1 - tl / 0.1) : 0 };
  }
  const tf = t - TK.fly0, h0 = TK.gains[0] + TK.gains[1];
  return { s: sWalk + 0.8 * 2 * (TK.down + TK.up) + 2 * tf + 3 * tf * tf, h: h0 + 1.2 * tf + 1.5 * tf * tf, sp: 0, fly: 1, beat: null, dip: 0 };
}
// beaten: he kneels before the sword. His horse comes for him on black wings, and carries him off
function rescueBeats() {
  const H = warlord.horse, W = warlord, c = summit.c;
  TK.done = [];
  const side = V(Math.cos(W.yaw), 0, -Math.sin(W.yaw));
  const land = W.pos.clone().addScaledVector(side, 2.6), far = c.clone().add(V(-38, 16, -30)), away = c.clone().add(V(60, 22, 40));
  let fly = 1;
  const horseAt = (p, yaw, sp, fl, low = 0, dt = 0.016, beat = null) => { H.root.position.copy(p); H.root.rotation.y = yaw; H.animate(dt, sp, G.time, { fly: fl, low, beat }); };
  const wide = (dt) => shot(W.pos.clone().add(V(Math.sin(W.yaw + 0.9) * 8, 3.2, Math.cos(W.yaw + 0.9) * 8)), W.pos.clone().add(V(0, 1.4, 0)), dt, 2.5);
  const hero = (dt) => { const p = player.pos; shot(W.pos.clone().add(V(Math.sin(W.yaw) * 2.4, 1.2, Math.cos(W.yaw) * 2.4)).add(side.clone().multiplyScalar(1.6)), p.clone().add(V(0, 1.3, 0)), dt, 3); };
  return [
    { enter: () => {
        player.spawn(W.pos.clone().add(V(Math.sin(W.yaw) * 3.4, 0, Math.cos(W.yaw) * 3.4)), W.yaw + Math.PI);
        player.setItem('sword'); player.setArmed(true); player.clearLayers(0.1); player.layer('Resolve', { fadeIn: 0.2, auto: true, keep: true });
      }, until: (t) => t > 2.4, tick: wide },
    { say: 'PIP', text: 'It\'s over, Gharn.', ...PIP, tick: hero },
    { say: 'LORD GHARN', text: '...Not like this.', ...GHARN, tick: wide },
    { enter: () => { H.root.visible = true; sfx('snort', { rate: 0.8 }); sfx('wind', { vol: 0.8 }); },
      until: (t) => t > 3.2,
      tick: (dt, t) => {
        const k = Math.min(1, t / 3.0), e = 1 - (1 - k) ** 2;
        const p = far.clone().lerp(land, e); p.y = land.y + (1 - e) * (far.y - land.y) + Math.sin(e * Math.PI) * 3;
        fly = k < 0.92 ? 1 : 1 - (k - 0.92) / 0.08;
        horseAt(p, Math.atan2(land.x - far.x, land.z - far.z), 4 * (1 - k), fly, 0, dt);
        if (k > 0.9 && !W.landed) { W.landed = true; sfx('land', { rate: 0.6, vol: 1.3 }); fx.dust(land.clone(), 14, 0xd8d8e8); }
        shot(W.pos.clone().add(V(Math.sin(W.yaw + 1.6) * 9, 4, Math.cos(W.yaw + 1.6) * 9)), p.clone().lerp(W.pos, 0.4).add(V(0, 1.5, 0)), dt, 2.5);
      } },
    { enter: () => {   // he hauls himself into the saddle, holding his side; the horse hangs its head
        H.hb.body.add(W.rig); W.rig.position.copy(H.seat).add(V(0, -0.9, 0)); W.rig.rotation.set(0, 0, 0);
        W.g.play('RideHurt', 0.2); W.rig.scale.setScalar(1.3);
        sfx('gob_hurt', { rate: 0.7, vol: 0.8 });
      }, until: (t) => t > 1.6,
      tick: (dt) => { horseAt(land, W.yaw + Math.PI / 2, 0, 0, 1, dt); W.g.mixer.update(dt); W.g.acts.RideHurt && (W.g.acts.RideHurt.time = Math.min(W.g.acts.RideHurt.time, 0.5)); wide(dt); } },
    { until: (t) => t > TK.end,
      tick: (dt, t) => {   // a slow walk, it gathers itself, two great wing beats lift it off, then it flies away
        const dir = away.clone().sub(land).setY(0).normalize(), yaw = Math.atan2(dir.x, dir.z), k = takeoff(t);
        const p = land.clone().addScaledVector(dir, k.s); p.y = land.y + k.h;
        horseAt(p, yaw, k.sp, k.fly, 1, dt, k.beat);
        if (k.dip) H.hb.body.position.y -= k.dip;
        for (const [i, at] of TK.pumps.entries()) if (t >= at && !TK.done[i]) {   // each downstroke: a gust, the dust blown flat
          TK.done[i] = true;
          sfx('wingbeat', { vol: 1.1, rate: i ? 0.92 : 1 }); fx.shake = Math.max(fx.shake, 0.25 + i * 0.1);
          const g = land.clone().addScaledVector(dir, k.s);
          fx.dust(g, 16, 0xd8d8e8); fx.ring(g.clone().add(V(0, 0.1, 0)), 0xe8ecff, 3.2 + i, 0.5);
        }
        W.g.mixer.update(dt);
        const toH = p.clone().sub(player.pos).setY(0).normalize(), sd = V(toH.z, 0, -toH.x);
        shot(player.pos.clone().addScaledVector(toH, -3.4).addScaledVector(sd, 1.6).add(V(0, 2.3, 0)), p.clone().add(V(0, 1.8, 0)), dt, 2.2);
      } },
    { say: 'PIP', text: 'I think he\'s gone...', ...PIP, enter: () => { H.root.visible = false; W.root.visible = false; }, tick: (dt) => hero(dt) },
    { say: 'PIP', text: 'Let\'s go back to the village.', ...PIP, tick: (dt) => hero(dt) },
  ];
}
// home: the sky base comes down behind you; you walk up the square and everyone is out waving
function homecoming() {
  const folk = ['bram', 'wren', 'oska', 'tilda', 'kip', 'ollo'].map((k) => npcs.list.find((n) => n.f.key === k)).filter(Boolean);
  const meet = V(0, 0, 13.5), start = V(0, 0, 27);
  const gy = (x, z) => world.ground(x, z, HUB_H + 4);   // (ground level: not the sky base overhead)
  meet.y = gy(meet.x, meet.z); start.y = gy(start.x, start.z);
  const lines = [
    ['bram', 'The skies are clear... You did it, hero.'],
    ['wren', 'We watched the sky base fall from right here!'],
    ['kip', 'Did you REALLY beat Lord Gharn? With that sword?!'],
    ['PIP', 'He flew off on a horse with wings. He won\'t be back soon.'],
    ['oska', 'Then tonight, we feast!'],
    ['ollo', 'A feast! And for the hero of the three lands, a fantastic new steed. Come see me!'],
    ['tilda', 'The three lands sing again. Thank you.'],
    ['PIP', 'Go on, hero. Wave back!'],
  ];
  const speakerAt = (k) => (k === 'PIP' ? fairy.position.clone() : (folk.find((n) => n.f.key === k)?.pos.clone().add(V(0, 1.3, 0)) || meet.clone().add(V(0, 1.4, 0))));
  let pan = 0;
  const beats = [
    { enter: () => {
        fade(1);
        G.summit = false; summit.g.visible = false;
        ctx.skyFall(); isle.crumble(); isle.gone = true; isle.g.visible = false;
        G.stormWant = G.storm = 0;
        audio.music('overworld', 2);
        // everyone out in the square, in a wide arc facing the road in
        folk.forEach((n, i) => {
          const a = (i - (folk.length - 1) / 2) * 0.42, p = V(meet.x + Math.sin(a) * 4.6, 0, meet.z - Math.cos(a) * 4.6 + 2.2);
          p.y = gy(p.x, p.z);
          n.pos.copy(p); n.root.position.copy(p);
          n.homeYaw = n.yaw = Math.atan2(start.x - p.x, start.z - p.z);
          n.root.visible = true;
        });
        player.spawn(start.clone(), Math.PI); player.setArmed(false); player.clearLayers(0.1);
        camera.position.copy(meet).add(V(6, 4, -4)); G.camLook = meet.clone().add(V(0, 1.4, 6));
      }, until: (t) => t > 4.2,
      tick: (dt, t) => {
        fade(1 - t / 0.8);
        const want = meet.clone().add(V(0, 0, 4.2));
        if (player.pos.distanceTo(want) > 0.4) { const d = want.clone().sub(player.pos).setY(0).normalize(); player.hv.copy(d.multiplyScalar(3.4)); player.facing = Math.PI; }
        for (const [i, n] of folk.entries()) if (Math.floor((t + i * 0.37) / 1.35) !== Math.floor((t + i * 0.37 - dt) / 1.35)) npcs.once(n, n.f.kid ? 'Cheer' : 'Wave');
        pan += dt;
        shot(meet.clone().add(V(Math.sin(pan * 0.18) * 9 + 2, 3.2, -5 + Math.cos(pan * 0.18) * 2)), player.pos.clone().lerp(meet, 0.5).add(V(0, 1.3, 0)), dt, 1.4);
      } },
    ...lines.map(([k, text]) => {
      const n = folk.find((x) => x.f.key === k);
      const st = k === 'PIP' ? { ...PIP } : { color: n?.f.color || '#ffd060', pitch: n?.f.voice || 1 };
      let ot = 0;
      return {
        say: k === 'PIP' ? 'PIP' : n?.f.name || k, text, ...st,
        enter: () => { G.talking = n || null; if (k === 'PIP') G.fairy = player.pos.clone().add(V(0.6, 1.6, -0.6)); if (text.startsWith('Go on')) setTimeout(() => player.layer('Wave', { fadeIn: 0.15, auto: true, keep: true }), 900); },
        tick: (dt) => {   // a slow drift round whoever is talking
          ot += dt;
          const sp = speakerAt(k), to = player.pos.clone().add(V(0, 1.2, 0)), side = V(to.z - sp.z, 0, sp.x - to.x).normalize();
          shot(sp.clone().lerp(to, 0.35).addScaledVector(side, 2.6 + Math.sin(ot * 0.4) * 0.4).add(V(0, 0.5, 0)), sp.clone().lerp(to, 0.15), dt, 2.2);
        },
      };
    }),
    { until: (t) => t > 2.6, tick: (dt, t) => { pan += dt; shot(meet.clone().add(V(Math.sin(pan * 0.3) * 11, 4.5 + t, 8 + Math.cos(pan * 0.3) * 4)), meet.clone().add(V(0, 1.2, 2)), dt, 1.2); } },
  ];
  partyStory(beats, () => { coop.after('end'); theEnd(); });   // (and each guest's game goes on to the end with it)
}

const PAN_ROOMS = new Set(['swing', 'trial', 'chains', 'vault', 'chasm', 'floatgap', 'wind']);
keep.hooks.room = (r) => {
  G.checkpoint = keep.respawnPoint();
  if (GOB_ROOMS.has(r.type)) gruntsFor(keep, r, 'goblin');
  if (r.type !== 'entry' && !r.named) { r.named = true; hud.banner(r.name, ''); if (PAN_ROOMS.has(r.type)) setTimeout(() => roomPan(r), 30); }
  if (r.type === 'dining' && !G.ghostsOn && coop.lead('The sisters are waiting for HERO 1. Bring them here!')) { /* (HERO 1's: they join when it starts) */ }
  else if (r.type === 'dining' && !G.ghostsOn) {
    G.ghostsOn = true;
    partyStory(ghostBeats(ctx, ghosts, r, KEEP_Y), () => { ghosts.endPreview(); ghosts.start(r, KEEP_Y); audio.music('ghosts', 1.5); });
  }
  if (r.type === 'throne' && !G.throneOn && coop.lead('Gharn is waiting for HERO 1. Bring them here!')) { /* (HERO 1's) */ }
  else if (r.type === 'throne' && !G.throneOn) {
    keep.lockIn(r);
    G.throneOn = true;
    partyStory(throneBeats(ctx, throne, r, KEEP_Y), () => { throne.startFight(); faceToward(throne.e?.pos || throne.pos || player.pos); hud.bossBar(true, 'LORD GHARN', 1); pipSay('Block his bolts (Q / LT), or shoot that gem on his crown!', 'throneTip'); });
  }
};

// the Supper Sisters
const sisToast = (m) => pipToast(m, 30);
ghosts.hooks.appear = (s) => hud.bossBar(true, s.D.name, Math.max(0, s.hp) / s.D.hp);
// the sisters call up a skeleton now and then (two up at a time at most): out of the dining room's floor by the hero
ghosts.hooks.summonOK = () => grunts.raised().length < 2;
ghosts.hooks.summon = (s, at) => grunts.raise('skeleton', at, { room: dun.cur });
ghosts.hooks.hit = (s) => { hud.bossBar(true, s.D.name, Math.max(0, s.hp) / s.D.hp); sfx('hit'); G.hitstop = Math.max(G.hitstop, 0.05); };
ghosts.hooks.recover = (s) => pipToast(`${s.D.name} SLIPS AWAY! KNOCK HER DOWN AGAIN!`, 40);
ghosts.hooks.reel = () => sisToast('SHE\'S DOWN! CUT HER!');
ghosts.hooks.block = () => sisToast('HER LANTERN BLOCKS IT. SEND HER FIRE BACK (Q / LT)!');
ghosts.hooks.fake = () => sisToast('A FAKE! FIND THE ONE WITH THE LIT LANTERN');
ghosts.hooks.fire = () => {};
ghosts.hooks.dying = () => { G.slow = Math.max(G.slow, 0.8); };
ghosts.hooks.defeated = (s) => { sfx('kill', { rate: 1.3 }); hud.banner(s.D.name, 'Snuffed out'); };
ghosts.hooks.allDone = () => {
  G.ghostsDone = true;
  hud.bossBar(false);
  const r = keep.rooms.find((x) => x.type === 'dining');
  keep.solve(r);
  audio.music('keep', 2);
  // the last lantern's flame leaps into the hero's quiver: magic, and fire arrows
  const near = (dt) => shot(player.pos.clone().add(V(Math.sin(player.facing + 2.4) * 3.4, 2.0, Math.cos(player.facing + 2.4) * 3.4)), player.pos.clone().add(V(0, 1.1, 0)), dt, 3);
  partyStory([
    { enter: () => { hud.banner('THE SISTERS ARE GONE', ''); }, until: (t) => t > 1.4, tick: near },
    { enter: () => { G.hasMagic = true; setMP(MP_MAX); fx.ring(player.pos.clone().add(V(0, 1, 0)), 0xff7020, 3, 0.6); fx.sparks(player.pos.clone().add(V(0, 1.2, 0)), 0xff9030, 24, 5); sfx('sigil'); sfx('fire', { rate: 0.8 }); hud.banner('FIRE ARROWS', ''); pipSay('Fire arrows! Hold the draw (K / RT) past full and it catches fire.', 'firearrows'); },
      until: (t) => t > 2.2, tick: (dt, t) => { near(dt); if (Math.random() < 0.6) fx.sprite(player.pos.clone().add(V((Math.random() - 0.5) * 0.6, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6)), 0xff8030, { v: V(0, 1.4, 0), life: 0.4, size: 0.25 }); } },
    ...giveBeats('fire'),   // (co-op: every other hero's quiver lit too)
    { say: 'PIP', text: 'Her lantern flame jumped into your arrows! Hold X or J with the bow to shoot a fire arrow.', ...PIP, tick: near },
    { say: 'PIP', text: 'Fire burns magic, that green bar. Green orbs from foes fill it back up.', ...PIP, tick: near },
  ]);
};

// Gharn on foot
const gToast = (m) => pipToast(m, 30);
throne.hooks.hp = (hp, max) => hud.bossBar(true, 'LORD GHARN', hp / max);
throne.hooks.guard = () => { sfx('shield', { rate: 0.7 }); sfx('gob_grunt', { rate: 0.9 }); if (!G.sawShield) { G.sawShield = true; pipToast('HE RAISES A SPIKED SHIELD'); } };
throne.hooks.shieldClank = () => { sfx('block', { rate: 0.7 }); G.hitstop = Math.max(G.hitstop, 0.04); gToast('IT TURNS EVERY BLOW'); };
throne.hooks.yanked = () => { sfx('gob_hurt'); G.slow = Math.max(G.slow, 0.6); fx.shake = Math.max(fx.shake, 1); pipSay('His shield\'s gone! Go!', 'throneyank', 30); };
throne.hooks.shieldBack = () => sfx('charge', { rate: 0.5, vol: 0.7 });
throne.hooks.clank = () => { G.hitstop = Math.max(G.hitstop, 0.04); gToast('HIS WARD HOLDS! BLOCK A BOLT BACK, OR SHOOT THE GEM AS HE CASTS'); };
throne.hooks.broken = () => { sfx('kill', { rate: 0.7 }); G.slow = Math.max(G.slow, 0.5); fx.shake = Math.max(fx.shake, 0.9); pipSay('His ward shattered! Go!', 'thronebroke', 30); };
throne.hooks.hurt = () => { sfx('gob_hurt'); G.hitstop = Math.max(G.hitstop, 0.06); };
throne.hooks.summon = () => pipToast('He\'s calling his bugs!', 40);
throne.hooks.slam = () => { sfx('slam'); fx.shake = Math.max(fx.shake, 1); gToast('JUMP THE RING!'); };
throne.hooks.recover = () => { sfx('charge', { rate: 0.6 }); pipSay('His ward\'s back up. Break it again!', 'thronerec', 40); };
throne.hooks.phase2 = () => { sfx('gob_grunt', { rate: 0.85 }); pipToast('He\'s furious now! Careful!', 60); };
throne.hooks.dying = () => { G.slow = 2.2; sfx('gob_hurt', { rate: 0.8 }); audio.music(null, 2); };
throne.hooks.defeated = () => { keep.unlockOut('throne'); hud.bossBar(false); partyStory(endingBeats(ctx, throne), afterThrone); };
function afterThrone() {
  G.throneDone = true;
  hud.banner('LORD GHARN', 'Beaten');   // (the keep sank in the scene; Bram's "!" is next)
}

// out under a dawn sky; the keep sinks; the lands calm down
function outside() {
  G.inKeep = false;
  drawKeepMap();
  keep.active = false;
  showOutdoors(true);
  rider.rig.visible = false;
  const p = castle.at(0, 46);
  player.spawn(p, castle.yaw + Math.PI);
  player.clearLayers(0.05);
  camera.up.set(0, 1, 0);
  G.stormWant = 0;
  G.storm = 0.6;
  enemies.darkWorld = false;
  for (const e of enemies.list) if (e.summoned && !e.dead && !e.isBoss) { e.dead = true; e.root.visible = false; fx.sparks(e.center, 0xffffff, 6, 3); }
}
ctx.outside = outside;

// ---------------------------------------------------------------- a purple potion, drunk (the hero or anyone)
// Ollo's own jar, as on his carpet, in the right hand. It isn't on the hand bone: each frame it's placed from the hand
// (upright, the hand round its belly) or, drinking, from the lips (its mouth on them, its base tipped up past the hand).
// toast(low): held up high to the others (or out at the chest). drink(then): the cork squeaks and pops off and flies,
// the jar goes up to the lips, head back, gulps as it drains, and down again. done(): the jar goes
const SIPS = new Set(), CORKS = [];
const SIPT = { pop: 0.4, in0: 0.46, in1: 0.76, out0: 1.62, out1: 1.95, end: 2.33 };   // (the Drink clip's beats, 24 fps)
const sm01 = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
function sipper(who, play = null) {
  const hero = who === player;
  const bone = (n) => (hero ? player.bone(n) : who?.bones?.[n]);
  const hand = bone('handR'), head = bone('head'), upper = bone('upperarmR'), fore = bone('forearmR');
  if (!hand || !head) return null;
  const yaw = () => (hero ? player.facing : who.yaw ?? 0);
  // (the face's front from the body as it stands this moment, not the yaw it's about to turn to: someone just put in
  // place, the hero at THE END, hasn't turned yet, and lips found on the side of the head stay there all game)
  const root = hero ? player.model : who.root;
  if (hero) player.model.rotation.y = player.facing; else if (who.root) who.root.rotation.y = who.yaw ?? who.root.rotation.y;
  root.updateMatrixWorld(true);
  const { lips, headH } = lipsOf(root, head, V(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize());
  const k = JAR_SIZE, jar = makeJar('potion');   // (the carpet's size: the drink's reach and lips work from it)
  jar.scale.setScalar(k); scene.add(jar);
  const run = play || ((clip) => (hero ? player.layer(clip, { fadeIn: 0.2 }) : npcs.play(who, clip, 0.2)));
  const s = {
    who, hero, hand, head, upper, fore, jar, k, lips, yaw, mode: 'held', t: 0, popped: false, then: null,
    toast(low = false) { s.mode = 'held'; run(low ? 'ToastLow' : 'Toast'); return s; },
    drink(then = null) { if (s.mode === 'drink') return s; s.mode = 'drink'; s.t = 0; s.then = then; s.gulp = false; run('Drink'); return s; },
    done() { jar.removeFromParent(); SIPS.delete(s); },
  };
  SIPS.add(s);
  return s;
}
// where someone's lips are, in their head bone's own frame, and how tall the head is: the front of the head's skin,
// low on the face (worked out once per body from its mesh; a guess in front of the head bone if it has none)
const LIPS = new WeakMap();
function lipsOf(root, head, F) {
  const got = LIPS.get(root);
  if (got) return got;
  root.updateMatrixWorld(true);
  const hp = head.getWorldPosition(V()), pts = [], v = V();
  root.traverse((m) => {
    if (!m.isSkinnedMesh || !m.visible) return;
    const bi = m.skeleton.bones.indexOf(head), ga = m.geometry.attributes;
    if (bi < 0 || !ga.skinIndex) return;
    for (let i = 0; i < ga.position.count; i++) {
      let best = -1, bw = 0;
      for (let j = 0; j < 4; j++) { const w = ga.skinWeight.getComponent(i, j); if (w > bw) { bw = w; best = ga.skinIndex.getComponent(i, j); } }
      if (best !== bi) continue;
      m.getVertexPosition(i, v); m.localToWorld(v);
      pts.push(v.clone().sub(hp));
    }
  });
  let out;
  if (pts.length < 8) out = { lips: head.worldToLocal(hp.clone().addScaledVector(F, 0.1).add(V(0, 0.05, 0))), headH: 0.25 };
  else {
    let lo = 1e9, hi = -1e9;
    for (const p of pts) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
    const y = lo + (hi - lo) * 0.3, band = (hi - lo) * 0.1;
    let f = -1e9;
    for (const p of pts) if (Math.abs(p.y - y) < band) f = Math.max(f, p.dot(F));
    out = { lips: head.worldToLocal(hp.clone().add(V(0, y, 0)).addScaledVector(F, f + 0.01)), headH: hi - lo };
  }
  LIPS.set(root, out);
  return out;
}
function popCork(s) {
  s.popped = true;
  const c = s.jar.userData.cork;
  if (!c || c.parent !== s.jar) return;
  const at = s.jar.localToWorld(c.position.clone());
  c.removeFromParent(); c.position.copy(at); c.scale.setScalar(s.k); scene.add(c);
  const f = V(Math.sin(s.yaw()), 0, Math.cos(s.yaw()));
  CORKS.push({ c, v: f.multiplyScalar(0.7).add(V(rnd(-0.5, 0.5), 2.9, rnd(-0.5, 0.5))), spin: V(rnd(-14, 14), rnd(-6, 6), rnd(-14, 14)), t: 0 });
  sfx('cork', { vol: s.hero ? 0.9 : 0.45, rate: rnd(0.95, 1.08) });
  fx.sparks(at, 0xd080ff, 6, 1.6);
}
// a world-space turn of one bone (its children go with it)
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function turnBone(b, qw) {
  b.parent.getWorldQuaternion(_qa); b.getWorldQuaternion(_qb);
  b.quaternion.copy(_qa.invert().multiply(qw.clone().multiply(_qb)));
  b.updateMatrixWorld(true);
}
// two-bone reach, after the animation: the elbow opens or closes to the span, then the upper arm swings the hand onto
// t (w: how far from where the clip put it)
function reach(upper, fore, hand, t, w) {
  if (!upper || !fore || w <= 0) return;
  const a = upper.getWorldPosition(V()), b = fore.getWorldPosition(V()), c = hand.getWorldPosition(V());
  const goal = c.clone().lerp(t, w), l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, a.distanceTo(goal)));
  const ba = a.clone().sub(b).normalize(), bc = c.clone().sub(b).normalize(), n = V().crossVectors(ba, bc);
  if (n.lengthSq() > 1e-8) {
    const cur = Math.acos(Math.min(1, Math.max(-1, ba.dot(bc)))), want = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
    turnBone(fore, new THREE.Quaternion().setFromAxisAngle(n.normalize(), want - cur));
  }
  const c2 = hand.getWorldPosition(V());
  turnBone(upper, new THREE.Quaternion().setFromUnitVectors(c2.sub(a).normalize(), goal.clone().sub(a).normalize()));
}
function updateSips(dt) {
  for (const s of SIPS) {
    s.t += dt;
    let q = new THREE.Quaternion(), base = null, w = 0;
    if (s.mode === 'drink') {
      const t = s.t, fill = s.jar.userData.fill;
      if (t >= SIPT.pop && !s.popped) popCork(s);
      w = t < SIPT.in0 ? 0 : t < SIPT.in1 ? sm01((t - SIPT.in0) / (SIPT.in1 - SIPT.in0)) : t < SIPT.out0 ? 1 : 1 - sm01((t - SIPT.out0) / (SIPT.out1 - SIPT.out0));
      if (w > 0) {
        // the jar's mouth on the lips, tipped up in front of the face (more with each gulp); the hand onto its belly
        const lips = s.head.localToWorld(s.lips.clone()), yw = s.yaw(), f = V(Math.sin(yw), 0, Math.cos(yw)), r = V(-Math.cos(yw), 0, Math.sin(yw));
        const ang = 0.5 + 0.55 * sm01((t - SIPT.in1) / (SIPT.out0 - SIPT.in1)), dir = f.clone().multiplyScalar(Math.cos(ang)).setY(Math.sin(ang));
        base = lips.clone().addScaledVector(dir, 0.225 * s.k);
        reach(s.upper, s.fore, s.hand, lips.clone().addScaledVector(dir, 0.15 * s.k).addScaledVector(r, 0.05 * s.k).add(V(0, -0.04 * s.k, 0)), w);
        q.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.negate()), w);
      }
      if (fill) {   // tipped up, the potion runs down to the mouth end and drains from there (narrowing into the neck)
        const left = Math.max(0.04, 1 - sm01((t - SIPT.in1) / (SIPT.out0 - SIPT.in1))), sx = 0.5 + 0.5 * left;
        fill.scale.set(sx, left, sx);
        fill.position.y = w * (0.225 - 0.118 * left);
        fill.visible = left > 0.05;
      }
      if (t >= SIPT.in1 && !s.gulp) { s.gulp = true; sfx('drink', { vol: s.hero ? 0.9 : 0.35 }); }
      if (t >= SIPT.end) { s.mode = 'held'; const then = s.then; s.then = null; then?.(s); }
    }
    const pos = s.hand.getWorldPosition(V()).add(V(0, -0.11 * s.k, 0));   // (upright, the hand round its belly; after the reach)
    if (base) pos.lerp(base, w);
    s.jar.position.copy(pos); s.jar.quaternion.copy(q);
  }
  for (let i = CORKS.length - 1; i >= 0; i--) {   // corks in the air
    const o = CORKS[i];
    o.t += dt; o.v.y -= 9.8 * dt;
    o.c.position.addScaledVector(o.v, dt);
    const gy = world.ground(o.c.position.x, o.c.position.z, o.c.position.y + 0.5) + 0.02;
    if (o.c.position.y < gy) { o.c.position.y = gy; o.v.set(o.v.x * 0.4, Math.abs(o.v.y) * 0.3, o.v.z * 0.4); o.spin.multiplyScalar(0.5); }   // (a bounce, then it lies there)
    o.c.rotation.x += o.spin.x * dt; o.c.rotation.y += o.spin.y * dt; o.c.rotation.z += o.spin.z * dt;
    if (o.t > 3) { o.c.removeFromParent(); CORKS.splice(i, 1); }
  }
}
window.__game.sipper = sipper; window.__game.wakeUp = (k) => wakeUp(k);   // (debug)

// a hint once written as a shout, said by Pip instead: sentence case, names and button names kept (they follow the
// player's bindings), each one now and then
const SAYNAMES = /\b(elder bram|bram|oska|ollo|kip|wren|tilda|gharn|pip|saffron|bramble|hollowmere|mossgrove|sunscar|frostreach|i)\b/g;
function sentence(m) {
  const keep = [];
  let t = String(m).replace(/([A-Z▼◀▲▶][A-Z0-9▼◀▲▶]*)((?: \/ [A-Z▼◀▲▶][A-Z0-9▼◀▲▶]*)+)|\(([A-Z])\)/g, (x) => { keep.push(x); return `\u0001${keep.length - 1}\u0001`; });
  t = t.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (x, a, c) => a + c.toUpperCase()).replace(SAYNAMES, (w) => w.replace(/\b\w/g, (c) => c.toUpperCase()));
  return t.replace(/\u0001(\d+)\u0001/g, (x, k) => keep[+k]);
}
function pipToast(m, every = 25) { pipSay(sentence(m), m, every); }
hud.sayAction = sentence;   // (the prompt box: 'TALK TO WREN' reads "Talk to Wren.")
// ---------------------------------------------------------------- Pip, mid-play
// A hint or a word of coaching in the dialogue box: typed out, read, gone again by itself. Play goes on (no button,
// no pause). key/every: the same kind of line not again for that many seconds. A cutscene takes the box over
const PIPQ = { cur: null, q: [], said: {} };
function pipSay(text, key = text, every = 0) { autoSay('PIP', text, PIP, key, every); }
// a line in the dialogue box that types and closes by itself (Pip's tips; Tilda calling her match)
function autoSay(who, text, style, key = text, every = 0) {
  if (every && G.time - (PIPQ.said[key] ?? -1e9) < every) return;
  PIPQ.said[key] = G.time;
  if (PIPQ.cur?.text === text || PIPQ.q.some((x) => x.text === text)) return;
  PIPQ.q.push({ who, text, style });
  if (PIPQ.q.length > 2) PIPQ.q.shift();   // (only the freshest waits)
}
function pipDrop(hide) {
  if (!PIPQ.cur) return;
  PIPQ.cur = null;
  box.el.classList.remove('auto');
  if (hide) box.hide();
}
// Windows' own boxes (keyguard.js): no page can stop them, so Pip says where they're switched off
const OS_TIP = {
  sticky: () => `Windows pops that box after five ${binds.keyIcon('ShiftLeft')} taps. To stop it: Settings > Accessibility > Keyboard > Sticky keys, shortcut off.`,
  filter: () => `Windows pops that box when right ${binds.keyIcon('ShiftRight')} is held. To stop it: Settings > Accessibility > Keyboard > Filter keys, shortcut off.`,
};
function updatePipSay(dt) {
  if (G.state !== 'play') { if (G.state !== 'pause') { pipDrop(G.state !== 'cine'); PIPQ.q.length = 0; } return; }
  if (G.osTip) { pipSay(OS_TIP[G.osTip](), 'os:' + G.osTip, 300); G.osTip = null; }
  if (!PIPQ.cur && PIPQ.q.length && !box.open) {
    PIPQ.cur = PIPQ.q.shift();
    box.el.classList.add('auto');
    box.show(PIPQ.cur.who, PIPQ.cur.text, PIPQ.cur.style);
    PIPQ.cur.full = box.full;
    if (PIPQ.cur.who === 'PIP') sfx('fairy', { vol: 0.5, rate: 1.3 });
  }
  if (!PIPQ.cur) return;
  if (!box.open || box.full !== PIPQ.cur.full) { pipDrop(false); return; }   // (someone else's line has the box now: let it be, never close it)
  box.update(dt, false);
  if (!box.typing && box.readT > 1.5 + PIPQ.cur.text.length * 0.03) { box.hide(); pipDrop(false); }
}
window.__game.pipSay = pipSay; window.__game.keyguard = keyguard;   // (debug)

// ---------------------------------------------------------------- waking in the treehouse (after either ending)
// Morning in the treehouse: asleep in the sun, Pip flies in and boops him awake, he gets up, she fetches the purple
// potion off the stool, he raises it and drinks (hearts filling one by one, then magic), and she says what's next.
// The camera ends behind him looking out over the square, as play takes over (the intro's framing).
// kind 'free': after the summit (Bram has news); 'final': after Gharn's last stand
const nameOf = (s) => (s || 'STINKY JUNIOR').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
function wakeBeats(kind) {
  const th = world.treehouse, H = th.top;
  const L = (lx, y, lz) => { const [x, z] = th.W(lx, lz); return V(x, H + y, z); };
  const S = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  const camBed = L(0.75, 1.25, 0.55), lookBed = L(-0.95, 0.3, -0.9), floor = L(-0.05, 0, -0.55), camWide = L(1.0, 1.7, 3.1);
  const camFront = L(0.85, 1.5, 1.35), camBack = L(-0.95, 1.6, -1.35), lookOut = L(0.35, 0.9, 4.2), mid = L(-0.05, 0, 0.45);
  const hover = L(-0.4, 1.05, -0.8), far = L(0.2, 1.6, 3.4), head = L(-0.95, 0.42, -1.3), stool = L(1.1, 0.5, -1.15);
  const bob = (q, t, a = 1) => q.clone().add(V(Math.sin(t * 2.2) * 0.12 * a, Math.sin(t * 3.7) * 0.08 * a, Math.cos(t * 1.8) * 0.1 * a));
  const byHim = (t) => bob(player.pos.clone().add(V(0, 1.55, 0)).addScaledVector(th.front, 0.55).add(V(0.3 * Math.cos(th.yaw), 0, -0.3 * Math.sin(th.yaw))), t);
  const face = () => player.pos.clone().add(V(0, 1.2, 0));
  const inBed = (dt, t) => { G.fairy = bob(hover, t); shot(camBed, lookBed, dt, 3); };
  const front = (dt, t) => { G.fairy = byHim(t); shot(camFront, face(), dt, 2.5); };
  const lines = kind === 'cradle' ? ['Oh no. Not AGAIN.', `${nameOf(G.cr.name)}. It's six in the morning.`, 'The village chipped in. Sorry about the feather in it.', 'Come on then, Windkeeper. Somebody wants to go out and play!'] : kind === 'final'
    ? ['Psst. Hero. HERO. The sun\'s been up for ages!', 'No storm. No bugs. No Gharn. Not ever again.', 'Everyone in Hollowmere chipped in for this one. Cheers, hero!', 'The three lands are ours to roam now. Let\'s go and see everyone!']
    : ['Psst. Hero. You slept like a log after all that.', 'The storm\'s gone. The sky is ours again!', 'Tilda sent up her very best. Bottoms up!', 'The three lands are free! And Elder Bram has been asking for you.'];
  let pot = null, sip = null, filled = false;
  const fill = () => {   // (all of it, at once: a skipped scene still leaves you full)
    if (filled) return; filled = true;
    player.hearts = player.maxHearts; hud.hearts(player.hearts, player.maxHearts);
    if (G.hasMagic) setMP(MP_MAX);
  };
  const beats = [
    { enter: () => {
        hud.show(true); hud.flash('flash', 1.6); hud.letterbox(true);
        if (G.inSky || G.inKeep || G.summit || G.inGharn || G.inJail) { G.summit = false; G.inKeep = G.inSky = false; G.inGharn = false; if (G.inJail) { jail.leave(); G.inJail = false; } showOutdoors(true); }
        for (const m of MOUNTS) if (m.riding) m.dismount(player);
        G.wakeItem = player.item; player.item = 'sword';   // (nothing in his hands in bed: the bow or hammer back after)
        player.setArmed(false); player.clearLayers(0.01);
        player.spawn(th.bed.clone(), th.yaw);
        player.layer('Sleep', { loop: true, fadeIn: 0.01 });
        camera.position.copy(camBed); G.camLook = lookBed.clone(); camera.lookAt(lookBed);
        pot = makeJar('potion'); pot.scale.setScalar(JAR_SIZE); pot.position.copy(L(1.0, 0.45, -1.16)); scene.add(pot);   // (on the stool by the lamp)
        G.fairy = far.clone();
        audio.music('overworld', 2);
      }, wait: 2.4,
      tick: (dt, t) => { G.fairy = far.clone().lerp(hover, S((t - 0.5) / 1.6)); shot(camBed, lookBed, dt, 1.5); if (t > 1.9 && !G.wakeChime) { G.wakeChime = true; sfx('fairy', { vol: 0.6 }); } } },
    { say: 'PIP', text: lines[0], ...PIP, tick: inBed },
    // a soft boop on the nose; he sits bolt upright and climbs off the mattress
    { until: (t) => t > 0.75,
      tick: (dt, t) => {
        if (t < 0.2) G.fairy = hover.clone().lerp(head, S(t / 0.2));
        else {
          if (!G.wakeBoop) { G.wakeBoop = true; sfx('bonk', { rate: 1.3, vol: 0.5 }); fx.sparks(head.clone(), 0xfff2b0, 5, 2.5); player.layer('Bonk', { mask: player.UPPER, fadeIn: 0.03, auto: true, keep: true }); }
          G.fairy = head.clone().lerp(hover, S((t - 0.2) / 0.4));
        }
        shot(camBed, lookBed, dt, 3);
      } },
    { enter: () => { player.clearLayers(0.08); player.layer('WakeUp', { fadeIn: 0.06 }); sfx('surprise', { vol: 0.6 }); fx.shake = 0.25; },
      until: (t) => t > 2.9,
      tick: (dt, t) => {
        const k = S((t - 0.85) / 0.6), q = th.bed.clone().lerp(floor, k);
        player.pos.set(q.x, Math.max(q.y, floor.y), q.z); player.vy = 0;
        G.fairy = bob(hover.clone().lerp(L(0.4, 1.35, 0.6), S(t / 1.5)), t);
        shot(camBed.clone().lerp(camWide, S((t - 0.6) / 1.8)), player.pos.clone().add(V(0, 0.8 - (1 - k) * 0.5, 0)), dt, 3);
      } },
    { say: 'PIP', text: lines[1], ...PIP, tick: (dt, t) => { G.fairy = bob(L(0.4, 1.35, 0.6), t); shot(camWide, face(), dt, 3); } },
    // she zips to the stool, and back with the potion (it rides under her)
    { until: (t) => t > 2.3,
      enter: () => sfx('fairy', { vol: 0.5, rate: 1.2 }),
      tick: (dt, t) => {
        const out = L(0.4, 1.35, 0.6), at = stool.clone().add(V(0, 0.28, 0)), hand = player.bone('handR').getWorldPosition(V()).add(V(0, -0.09, 0));
        if (t < 0.8) G.fairy = out.clone().lerp(at, S(t / 0.8));
        else {
          const k = S((t - 0.95) / 1.1);
          G.fairy = at.clone().lerp(byHim(t), k);
          if (pot) pot.position.copy(G.fairy).add(V(0, -0.22, 0)).lerp(hand, k * k);
        }
        if (t > 2.05 && pot) { pot.removeFromParent(); pot = null; sip = sipper(player); sfx('pluck', { vol: 0.6 }); }   // (in his hand)
        shot(camWide.clone().lerp(camFront, S((t - 0.9) / 1.3)), face(), dt, 2.5);
      } },
    // raised to the room (a toast), then drunk: the hearts fill one by one, then the magic
    { say: 'PIP', text: lines[2], ...PIP, tick: front,
      enter: () => {
        if (!sip) { pot?.removeFromParent(); pot = null; sip = sipper(player); }
        player.clearLayers(0.1); sip?.toast();
      } },
    { until: (t) => t > 2.6,
      enter: () => { sip?.drink(); G.wakeFill = Math.min(player.hearts, player.maxHearts); },   // (the cork pops; up to his lips)
      tick: (dt, t) => {
        front(dt, t);
        if (t > SIPT.in1 + 0.1 && !filled) {
          const h = Math.min(player.maxHearts, Math.floor((t - SIPT.in1 - 0.1) / 0.08) * 0.5 + G.wakeFill);
          if (h > player.hearts) { player.hearts = h; hud.hearts(h, player.maxHearts); if (h % 1 === 0) sfx('heart', { rate: 0.9 + h * 0.04, vol: 0.5 }); }
          if (h >= player.maxHearts) {
            fill(); sfx('heal'); fx.ring(player.pos.clone().add(V(0, 0.8, 0)), 0xb040ff, 2.6, 0.5);
            fx.sparks(player.pos.clone().add(V(0, 1.2, 0)), 0xd080ff, 22, 4);
            if (G.hasMagic) sfx('magicfill', { vol: 0.9 });
          }
        }
      } },
    // the last word, from behind him: out the open front, over the square
    { say: 'PIP', text: lines[3], ...PIP,
      enter: () => { sip?.done(); sip = null; player.clearLayers(0.05); player.pos.copy(mid); player.vy = 0; G.fairy = byHim(0); camera.position.copy(camBack); G.camLook = lookOut.clone(); camera.lookAt(lookOut); },   // (a cut: he's stepped to the middle of the hut)
      tick: (dt, t) => { G.fairy = bob(player.pos.clone().add(V(0, 1.7, 0)).addScaledVector(th.front, 0.9), t, 1.4); shot(camBack, lookOut, dt, 2); } },
  ];
  if (kind === 'cradle') {   // (knock. Knock-knock. And it's only...)
    const g = flock.by.gold, at = L(0.35, 0, 0.75), at0 = L(0.5, 0, 2.6);
    let n = 0;
    beats.splice(1, 0, { until: (t) => t > 2.0, enter: () => { n = 0; }, tick: (dt, t) => { while (n < 3 && t > [0.3, 0.95, 1.2][n]) { n++; sfx('thunk', { rate: 0.75, vol: 1 }); sfx('pound', { rate: 0.9, vol: 0.5 }); fx.shake = Math.max(fx.shake, 0.18); } inBed(dt, t); } });
    for (const b of beats) { const was = b.tick; b.tick = (dt, t) => { was?.(dt, t); if (g.root.visible) { if (g.to(at, 1.8, dt, 0.1)) { g.face(player.pos, dt); g.hop = 0.5 + 0.4 * Math.sin(G.time * 2); if (Math.random() < dt * 0.5) g.peep((k, o) => sfx(k, o)); } g.pos.y = H; g.show(dt, G.time); } }; }
    const up = beats[4], was = up.enter; up.enter = () => { was?.(); G.flockBusy = true; flock.hide(); g.at(at0, th.yaw + Math.PI); g.sc = 1; g.peep((k, o) => sfx(k, o)); };
  }
  beats.cleanup = () => { if (kind === 'cradle') { G.flockBusy = false; flock.hide(); } pot?.removeFromParent(); pot = null; sip?.done(); sip = null; fill(); G.wakeChime = G.wakeBoop = false; G.fairy = null; };
  return beats;
}
// once the wake-up is over (or skipped): full, free, the camera behind him as play takes over
function afterWake(beats, title, sub) {
  beats.cleanup();
  // (everyone back in their own spot: no one left standing where a scene put them)
  for (const n of npcs.list) if (!n.puppet && !n.f.noTalk && n.home && n.root.position.distanceTo(n.home) > 0.5) { n.endClip = null; n.faceTo = null; n.pos.copy(n.home); n.root.position.copy(n.home); n.yaw = n.homeYaw ?? n.yaw; npcs.play(n, n.f.idle, 0.3); }
  hud.letterbox(false);
  const th = world.treehouse, [x, z] = th.W(-0.05, 0.45);
  if (player.pos.distanceTo(th.bed) < 0.8) player.spawn(V(x, th.top, z), th.yaw);   // (skipped while in bed: up already)
  player.clearLayers(0.2); player.toFree(0.2);
  if (G.wakeItem && G.wakeItem !== 'sword') player.setItem(G.wakeItem);
  G.wakeItem = null; hud.item(player.item);
  rig.yaw = th.yaw + Math.PI; rig.pitch = 0.3; rig.snap = true;
  G.checkpoint = player.pos.clone();
  hud.banner(title, '');
  if (sub) pipSay(sub, 'wake:' + title);
}
function wakeUp(kind) {
  const beats = wakeBeats(kind);
  const [title, sub] = kind === 'cradle' ? ['A NEW MORNING', ''] : kind === 'final' ? ['THE THREE LANDS ARE YOURS', 'Let\'s go and see everyone!'] : ['THE THREE LANDS ARE FREE', 'Elder Bram has news for us!'];   // (sub: Pip's)
  startStory(beats, () => afterWake(beats, title, sub));
  G.cine.skip = () => { const th = world.treehouse, [x, z] = th.W(-0.05, 0.45); player.clearLayers(0.01); player.spawn(V(x, th.top, z), th.yaw); };
}

// the summit won: the homecoming's party ends the night; morning in the treehouse
function theEnd() {
  G.won = true;
  G.stormWant = G.storm = 0;
  try { const i = pickSlot(); if (writeSave(i, snapshot())) G.slot = i; } catch { /* not kept */ }
  wakeUp('free');
}

// ---------------------------------------------------------------- the end (after Gharn's last stand)
// The square, in sepia: everyone lined up raising a purple potion to the hero (each their own way: high, low, both
// hands), THE END over it, and a choice like the game over's: save and carry on (morning in the treehouse), or quit
// front row: the village (Kip in the middle); back row: the folk who settled the freed lands. Each raises the potion
// their own way (high, both hands, a wave, at the chest), so the potions sit at all heights
const TOAST = [['wren', 'Toast'], ['oska', 'Toast'], ['kip', 'Toast'], ['bram', 'ToastLow'], ['tilda', 'Toast'], ['ollo', 'ToastLow']];
const TOAST2 = [['fern', 'ToastLow'], ['bramble', 'Toast'], ['saffron', 'Toast'], ['cobb', 'ToastLow'], ['holly', 'Toast'], ['tor', 'ToastLow']];
const END_AT = V(0, 0, 15.5);
function showEnd(kind = '') {
  G.state = 'end'; G.endT = 0; G.endSel = 0; G.endKind = kind;
  hud.show(false); hud.letterbox(false); hud.prompt(''); box.hide();
  const gy = (x, z) => world.ground(x, z, HUB_H + 4);
  END_AT.y = gy(END_AT.x, END_AT.z);
  G.endPots = []; G.endSips = [];
  const line = (list, r, step) => list.forEach(([k, clip], i) => {
    const n = k === 'ollo' ? npcs.merchant : npcs.list.find((x) => x.f.key === k);
    if (!n) return;
    const a = (i - (list.length - 1) / 2) * step, p = V(END_AT.x + Math.sin(a) * r, 0, END_AT.z - Math.cos(a) * r);
    p.y = gy(p.x, p.z);
    n.pos.copy(p); n.root.position.copy(p); n.root.visible = true; n.faceTo = END_AT.clone();
    n.yaw = Math.atan2(END_AT.x - p.x, END_AT.z - p.z);
    n.root.updateMatrixWorld(true);
    const s = sipper(n), low = clip === 'ToastLow';
    if (s) { s.toast(low); G.endSips.push({ s, low, at: 2.4 + G.endSips.length * 0.14 }); } else npcs.play(n, 'Cheer', 0.3);
    n.endClip = clip;
  });
  line(TOAST, 3.3, 0.42);
  line(TOAST2, 5.2, 0.34);
  for (const m of MOUNTS) if (m.riding) m.dismount(player);
  player.toFree(0.05); player.spawn(END_AT.clone(), Math.PI);
  G.endItem = player.item; player.item = 'sword'; player.setArmed(false);   // (unarmed: just the potion)
  player.clearLayers(0.1); player.model.updateMatrixWorld(true);
  { const s = sipper(player); if (s) { s.toast(); G.endSips.push({ s, low: false, at: 2.1 }); } }
  renderer.domElement.style.filter = 'sepia(0.9) contrast(1.06) brightness(0.96)';
  const s = Math.floor(G.time);
  if (kind === 'cradle') {   // (her behind everybody, the four of them underfoot)
    const M = WARDENS.mother, at = V(END_AT.x - 0.6, 0, END_AT.z - 8.6); at.y = gy(at.x, at.z);
    M.A ||= {}; M.state = 'calm'; M.lift = 0; M.pos.copy(at); M.yaw = 0; M.root.visible = true; G.flockBusy = true;
    flock.list.forEach((c, i) => { const x = END_AT.x + [-1.5, 1.45, 0.75, -0.55][i], z = END_AT.z + [-1.5, -1.3, -1.9, -1.1][i]; c.at(V(x, gy(x, z), z), [0.4, -0.4, -0.2, 0.15][i]); c.sc = 1; c.y = 0; c.hop = 0; c.sleep = 0; });
  }
  $('end').querySelector('h1').textContent = kind === 'cradle' ? 'THE END (AGAIN)' : 'THE END';
  $('endstats').textContent = `TIME ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}  ·  BUGS ${G.kills}  ·  HEARTS ${player.maxHearts}`;
  renderEnd();
  $('end').classList.add('hidden'); $('end').classList.remove('shot');   // (THE END comes with the photo)
  G.endFrozen = false;
  audio.music('overworld', 2); setTimeout(() => sfx('crowd', { vol: 0.7 }), 400);
  document.exitPointerLock?.();
}
// the photo: the toast frozen on a sepia card (a flash, the shutter), THE END round it, the square dim behind
const END_SNAP = 3.3;   // (the hero and the front row mid-gulp, the rest still raised)
function endPhoto() {
  let url = '';
  try { url = canvas.toDataURL('image/jpeg', 0.9); } catch { /* (tainted or lost: the card shows the live square) */ }
  if (G.endFov) { camera.fov = G.endFov; G.endFov = 0; camera.updateProjectionMatrix(); }
  const img = $('endphoto');
  if (url) img.src = url;
  img.parentElement.classList.toggle('hidden', !url);
  renderer.domElement.style.filter = url ? 'sepia(0.9) brightness(0.32) blur(3px)' : 'sepia(0.9) contrast(1.06) brightness(0.96)';
  $('end').classList.remove('hidden'); $('end').classList.add('shot');
  hud.flash('flash', 0.7); sfx('shutter', { vol: 0.9 }); setTimeout(() => sfx('fanfare'), 350);
}
const endItems = () => [
  { t: 'CONTINUE', a: () => endContinue() },
  { t: 'QUIT', a: () => { sfx('enter'); location.search = `?seed=${seed}&title=load`; } },
];
function renderEnd() { $('endlist').innerHTML = endItems().map((it, k) => `<div class="mi${k === G.endSel ? ' sel' : ''}" data-k="${k}">${t3d(it.t)}</div>`).join(''); }
$('endlist').addEventListener('click', (ev) => { const el = ev.target.closest('.mi'); if (!el || G.state !== 'end') return; G.endSel = +el.dataset.k; endItems()[G.endSel].a(); });
$('endlist').addEventListener('mouseover', (ev) => { const el = ev.target.closest('.mi'); if (!el || G.state !== 'end') return; const k = +el.dataset.k; if (k !== G.endSel) { G.endSel = k; renderEnd(); } });
// save, and morning in the treehouse
function endContinue() {
  sfx('enter');
  renderer.domElement.style.filter = '';
  $('end').classList.add('hidden'); $('end').classList.remove('shot'); $('endphoto').removeAttribute('src');
  G.endFrozen = false;
  for (const p of G.endPots || []) p.removeFromParent();
  for (const e of G.endSips || []) e.s.done();
  G.endPots = []; G.endSips = [];
  if (G.endItem) { player.item = G.endItem; G.endItem = null; }
  for (const n of npcs.list) if (n.endClip) { n.endClip = null; n.faceTo = null; n.pos.copy(n.home); n.root.position.copy(n.home); npcs.play(n, n.f.idle, 0.3); }
  player.clearLayers(0.1);
  G.state = 'play';
  try { const i = pickSlot(); if (writeSave(i, snapshot())) G.slot = i; } catch { /* not kept */ }
  if (G.endKind === 'cradle') { flock.hide(); wardenRest(); }
  wakeUp(G.endKind === 'cradle' ? 'cradle' : 'final');
}
// each frame of the end: the camera on the toast, slowly drifting; the choice
function updateEnding(dt, inp) {
  G.endT += dt;
  if (!G.endFrozen && !G.endShoot) updateToast(dt);
  if (G.state !== 'end' || !inp || !G.endFrozen) return;
  if (G.endT < (G.endSnapAt ?? END_SNAP) + 0.9) return;   // (a beat first: the last line's press doesn't pick for you)
  menuNav(inp, $('endlist'), () => G.endSel, (k) => { G.endSel = k; }, renderEnd);
  if (inp.confirm || inp.use) endItems()[G.endSel].a();
}
// the toast, live, up to the photo
function updateToast(dt) {
  player.update(dt, null, 0, world, enemies);
  npcs.update(dt, G.time, player, G, null, false);
  if (G.endKind === 'cradle') { WARDENS.mother.show(dt, G.time); for (const c of flock.list) { c.hop = 0.35 + 0.35 * Math.sin(G.endT * 2 + c.ph * 0.01); c.show(dt, G.time); } }
  // over his shoulder at the toast, drifting slowly side to side
  const c = END_AT, sw = Math.sin(G.endT * 0.18);
  camera.position.set(c.x + 1.5 + sw * 1.1, c.y + 2.6, c.z + 4.6 - Math.abs(sw) * 0.3);
  camera.lookAt(c.x - 0.3 - sw * 0.4, c.y + 0.9, c.z - 2.2);
  for (const e of G.endSips || []) if (!e.drunk && G.endT > e.at) { e.drunk = true; e.s.drink(() => e.s.toast(e.low)); }   // (all together, then raised again)
  if (G.endT >= (G.endSnapAt ?? END_SNAP)) {   // (taken once this frame's drawn: a step in, a longer lens, the toast filling the print)
    G.endShoot = true;
    camera.position.set(c.x + 0.9, c.y + 2.0, c.z + 3.3); camera.lookAt(c.x - 0.25, c.y + 1.2, c.z - 3.0);
    G.endFov = camera.fov; camera.fov = 44; camera.updateProjectionMatrix();
  }
}

// ---------------------------------------------------------------- quick camera moments for the dungeons (no text)
// the camera swings over to what just changed, holds a beat, swings back. Any button skips.
function miniShot(target, dur = 1.5, high = 2.4) {
  if (G.state !== 'play' || !target) return;
  const look = target.clone(), cam0 = camera.position.clone();
  const away = cam0.clone().sub(look).setY(0);
  if (away.lengthSq() < 0.01) away.set(0, 0, 1);
  away.normalize();
  const pos = look.clone().addScaledVector(away, 6).add(V(0, high, 0));
  startStory([{ until: (t) => t > dur, tick: (dt, t) => { const back = t > dur - 0.4; shot(back ? cam0 : pos, back ? player.pos.clone().add(V(0, 1.1, 0)) : look, dt, back ? 10 : 5.5); } }]);
  G.cine.freeze = true;
  G.cine.skip = () => {};
  hud.letterbox(false);
}
// a first look over a room you have to cross
function roomPan(r) {
  if (G.state !== 'play') return;
  const c = r.c.clone(), cam0 = camera.position.clone(), back = player.pos.clone().sub(c).setY(0).normalize(), L = r.long ? (r.hl - 8) : 0;
  const hi = c.clone().addScaledVector(back, 2 + L * 0.7).add(V(0, 8, 0)), mid = c.clone().addScaledVector(back, -3 - L * 0.6), T = r.long ? 2.4 : 1.7;
  startStory([{ until: (t) => t > T, tick: (dt, t) => { if (t < T - 0.45) shot(hi, mid, dt, 4); else shot(cam0, player.pos.clone().add(V(0, 1.1, 0)), dt, 9); } }]);
  G.cine.freeze = true;
  G.cine.skip = () => {};
  hud.letterbox(false);
}
keep.hooks.solved = (dr) => { pipToast('The bars are up!', 12); if (dr?.bars) miniShot(dr.bars.position.clone().add(V(0, 1.6, 0))); };
keep.hooks.map = () => { G.mapT = 0; holdUp('map', 'MAP & COMPASS', ['The map and the compass! SELECT / M shows every room. The compass points the way on.'], null, makeMapProp()); };
keep.hooks.chain = (c) => {
  G.hasChain = true; sfx('chain_bite', { vol: 0.8 });
  holdUp('chain', 'CHAINSHOT', ['The Chainshot! Its claw bites anything with the gold rings, and hauls you over.', 'Hold attack to aim, let go to fire. Rings in reach turn your sight gold!'],
    () => { player.setItem('chain'); hud.item('chain'); pipSay('Hold TAB / LB / RB to switch to the Chainshot any time.', 'swchain'); }, propOf(keep.tpl.Chainshot || chain.gun, 1.2));
};
keep.hooks.toast = (t) => pipToast(t, 25);
skyBase.hooks.toast = (t) => pipToast(t, 25);   // (the sky base's own words were said to nobody)
// a lit brazier underfoot: it throws you (half a heart), like a horse bucking you off
keep.hooks.burn = (b) => {
  if (player.state !== 'free' || (G.burnT && G.time - G.burnT < 0.8)) return;
  G.burnT = G.time;
  if (player.hurt(1, b.p.clone(), true)) { const a = Math.random() * Math.PI * 2; player.hv.set(Math.sin(a) * 5, 0, Math.cos(a) * 5); player.vy = 6.5; player.grounded = false; sfx('fire', { rate: 1.3 }); fx.sparks(b.p.clone().add(V(0, b.top - b.p.y, 0)), 0xff8030, 14, 5); pipSay('Hot! Not on a lit one!', 'burnt', 60); }
};
keep.hooks.brazier = (r, k) => { if (k >= 1 && !r.brazChest) pipSay('Every brazier lit! That\'s better.', 'braziers', 60); };
keep.hooks.ladder = () => { pipToast('A ladder dropped!', 12); const lr = dun.cur?.ladder; if (lr) miniShot(lr.base.clone().add(V(0, 1.5, 0)), 1.3); };
keep.hooks.needFire = () => gToast('THE RED EYE SHRUGS IT OFF');
keep.hooks.secret = (r) => { pipSay('A chest! Over there!', 'secret', 10); if (r?.chest) miniShot(r.chest.p.clone().add(V(0, 0.8, 0)), 1.4, 2); };
keep.hooks.magic = (c) => { spawnJar(c.p.clone().add(V(0, 1.4, 0)), true); hud.banner('MAGIC JAR', ''); };
keep.hooks.guards = () => pipSay('The bars slammed shut! Beat them all!', 'bars', 30);
keep.hooks.crystal = () => pipSay('Quick, the bars are up!', 'crystal', 20);
keep.hooks.key = (n) => { hud.keys(n); holdUp('key', 'SMALL KEY', [(G.smallKeys = (G.smallKeys || 0) + 1) === 1 ? 'A small key! It opens one locked door.' : 'A small key!'], null, propOf(keep.tpl.Key, 2)); };
keep.hooks.keys = (n) => hud.keys(n);
// every dungeon lock opens with its key in it (keep and sky base alike)
keep.hooks.unlock = skyBase.hooks.unlock = (lock, kind, pop, done) => unlockScene({ lock, key: kind === 'BossKey' ? XT.BossKey : keep.tpl.Key, keyScale: kind === 'BossKey' ? 0.9 : 1.4, pop, done });
keep.hooks.lever = (r) => { pipToast('A bridge slid out!', 12); if (r?.bridge) setTimeout(() => miniShot(r.bridge.m.position.clone(), 1.6, 3), 450); };
keep.hooks.gems = (c) => { spawnGem(c.p.clone().add(V(0, 1.2, 0)), 20); hud.banner('RED GEM', ''); };
// the boss key: this one matters, so it gets the hold-up and a word from Pip
keep.hooks.bossKey = () => {
  hud.keys(dun.keys, true);
  const k = XT.BossKey.clone();
  k.scale.setScalar(0.55);
  holdUp('boss', 'BOSS KEY', [dun === skyBase ? 'The boss key! The red door to the Mirror Hall, then the top.' : 'The BOSS KEY! It opens the big red door. Gharn waits behind it.'], undefined, k);
};
keep.hooks.bossDoor = (dr) => { hud.keys(dun.keys, false); hud.banner('THE BOSS DOOR', ''); miniShot(dr.bars.position.clone().add(V(0, 1.6, 0)), 1.6); };
keep.hooks.trial = (r, d, again) => pipSay(again ? 'The clock\'s started again!' : 'The stones are rising! Run!', 'trial', 8);
keep.hooks.trialTick = (n) => { if (n > 0) hud.toast(`${n}`); };
keep.hooks.trialEnd = () => pipSay('They sank. Hit the switch again!', 'trialend', 20);
keep.hooks.hang = () => { if (!G.hangTip) { G.hangTip = true; pipSay('Push to swing! Jump to let go.', 'hang'); } };
keep.hooks.leave = () => { if (!led()) leaveKeep(); };
keep.hooks.fell = (p) => {
  // a fall: half a heart, back at the room's way in. Fallen again straight after coming back? The spot's to blame, not
  // you: no heart, and onto solid floor (never a loop of falls that drains the hearts)
  const again = G.time - (G.fellT ?? -9) < 2;
  G.fellT = G.time;
  if (!again) { hud.flash('hurt', 0.7); sfx('hurt'); player.hearts = Math.max(0.5, player.hearts - 0.5); hud.hearts(player.hearts, player.maxHearts); }
  p = p.clone(); p.y = Math.max(p.y, world.ground(p.x, p.z, p.y + 4));
  if (again && dun?.cur?.c) { const c = dun.cur.c.clone(); c.y = world.ground(c.x, c.z, c.y + 4); if (c.y > p.y - 3) p = c; }
  player.spawn(p, player.facing);
  player.vy = 0;
  rig.snap = true;
};
for (const k of ['fell', 'solved', 'secret', 'magic', 'guards', 'key', 'keys', 'map', 'ladder', 'needFire', 'crystal', 'lever', 'chain', 'gems', 'bossKey', 'bossDoor', 'trial', 'trialTick', 'trialEnd', 'hang', 'toast', 'burn', 'brazier']) skyBase.hooks[k] = keep.hooks[k];
const KEEP_ATM = { fog: [0.05, 0.035, 0.07], zen: [0.02, 0.01, 0.03], near: 7, far: 48, sun: [0.55, 0.48, 0.62], amb: [0.36, 0.3, 0.42] };
// Gharn's hall: torchlit purple; snuffed (Pip's light shows a little)
const GHARN_ATM = { fog: [0.035, 0.018, 0.055], zen: [0.01, 0.005, 0.02], near: 12, far: 52, sun: [0.55, 0.42, 0.62], amb: [0.27, 0.2, 0.33] };
const GHARN_DARK = { fog: [0.005, 0.0, 0.01], zen: [0, 0, 0], near: 2, far: 14, sun: [0.08, 0.06, 0.1], amb: [0.04, 0.03, 0.06] };
const GHARN_BONES = { fog: [0.03, 0.02, 0.03], zen: [0, 0, 0], near: 7, far: 34, sun: [0.42, 0.32, 0.24], amb: [0.16, 0.12, 0.14] };   // (the roof dark: the fallen lanterns' light)
const SHADE_DARK = { fog: [0.03, 0.03, 0.06], zen: [0.005, 0.005, 0.02], near: 7, far: 36, sun: [0.45, 0.42, 0.55], amb: [0.17, 0.16, 0.24] };   // (the Mirror Hall, lit only by its lanterns)
const GHARN_LIT = { fog: [0.03, 0.04, 0.07], zen: [0, 0, 0], near: 5, far: 30, sun: [0.35, 0.45, 0.6], amb: [0.22, 0.26, 0.34] };
const GROTTO_ATM = { fog: [0.03, 0.06, 0.07], zen: [0.01, 0.02, 0.03], near: 6, far: 26, sun: [0.55, 0.6, 0.6], amb: [0.42, 0.48, 0.5] };
const FOUNTAIN_ATM = { fog: [0.16, 0.08, 0.16], zen: [0.05, 0.02, 0.06], near: 9, far: 34, sun: [0.95, 0.85, 0.95], amb: [0.62, 0.55, 0.66] };

// once the keep is up, dark bugs roam the lands
const ROAMERS = 10;   // (roaming foes out at once, at most)
function roam(dt) {
  if (!G.bossDone || G.inKeep || G.inGrotto || archery.on) return;   // (none roam in on the tournament)
  enemies.darkWorld = true;
  G.roamT = (G.roamT ?? 8) - dt;
  if (G.roamT > 0) return;
  G.roamT = 14;
  if ((fortress.on && fortress.inside(player.pos)) || player.pos.y - world.terrain(player.pos.x, player.pos.z) > 3) return;
  const reg = world.region(player.pos.x, player.pos.z).idx;
  if (reg < 0) return;
  const near = enemies.list.filter((e) => !e.dead && !e.isBoss && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < 40).length;
  // never more than ROAMERS out at once, however long the game's left running: the farthest go first
  const roamers = enemies.list.filter((e) => e.summoned && e.dark && !e.dead && e.home.y < 300);
  if (roamers.length >= ROAMERS) {
    roamers.sort((u, v) => Math.hypot(v.pos.x - player.pos.x, v.pos.z - player.pos.z) - Math.hypot(u.pos.x - player.pos.x, u.pos.z - player.pos.z));
    for (const e of roamers.slice(0, roamers.length - ROAMERS + 2)) if (Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) > 30) { e.dead = true; e.root.visible = false; }
  }
  if (near >= 6) return;
  for (let i = 0; i < 2; i++) {
    const a = Math.random() * Math.PI * 2, d = 16 + Math.random() * 8;
    const x = player.pos.x + Math.cos(a) * d, z = player.pos.z + Math.sin(a) * d;
    const ty = world.terrain(x, z);
    if (ty < 1 || Math.abs(world.ground(x, z, ty + 30) - ty) > 0.5 || Math.abs(ty - player.pos.y) > 6) continue;   // (a wall, a floor or a roof over that spot, or another level)
    if (fortress.on && (fortress.inside(V(x, ty, z)) || fortress.inside(V(x, FORT.B, z)))) continue;
    const kinds = BIOME_MIX[reg];
    enemies.spawn(kinds[Math.floor(Math.random() * kinds.length)], x, z, { dark: true });
  }
  // let roamers that got left far behind go
  for (const e of enemies.list) if (e.summoned && e.dark && !e.dead && e.home.y < 300 && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) > 110) { e.dead = true; e.root.visible = false; }
}

// heart containers: +1 heart for good
function spawnContainer(p) {
  const g = heartModel(world);
  g.position.copy(p);
  g.userData = { vy: 0, life: Infinity, still: true, base: p.y, container: true };
  scene.add(g);
  pickups.push(g);
  fx.ring(p.clone(), 0xff6070, 3, 0.6);
}

// the theme, arranged for each land: Hollowmere (lute), Mossgrove (flute), Sunscar (oud), Frostreach (bells)
const LAND_TRACK = ['forest', 'dunes', 'snow'], LAND_SET = new Set(['overworld', 'forest', 'dunes', 'snow']);
audio.landTrack = () => (G.inKeep || G.inGrotto || G.summit || G.region == null || G.region < 0 ? 'overworld' : LAND_TRACK[G.region]);
function region(dt) {
  if (G.inGharn || G.inJail || G.racing || G.voyage) return;   // (his hall, his jail, the race island and the ship are no land's)
  const r = world.region(player.pos.x, player.pos.z).idx;
  if (r === G.region) { G.cand = null; return; }
  if (r !== G.cand) { G.cand = r; G.candT = 0; }
  G.candT += dt;
  if (G.candT < 0.6 && G.region !== null) return;
  G.region = r;
  G.cand = null;
  if (LAND_SET.has(audio.musicName)) audio.music('overworld', 3);   // crossfade to this land's arrangement
  else if (/^storm/.test(audio.musicName || '')) audio.music('storm', 3);   // (and the storm's)
  // the place's name alone (what to do next is Pip's: the TIP button)
  if (r < 0) hud.banner(HUB.name, '');
  else { G.visited[r] = true; hud.banner(BIOMES[r].name, ''); }
}

// Frostreach's cold: stand still out in the snow for 2 s and it bites, half a heart (a hit, as from a foe), and again
// every 2 s you stay put; a frosty breath just before. Moving or jumping keeps it off, and so does the saddle (the
// horse keeps the hero warm); not in a talk or a scene, a race, Gharn's hall or underground
// a horse that isn't yours, touched on foot (a racer's mid-race, Gharn's as it circles or charges): a kick, the same
// zap and knock-down as the fountain's spire, half a heart
// a stinker under your horse's hooves throws you, as on the race course. A horse's own fresh one waits till you've gone
// a way off from it (never a throw at the hay where it was dropped); one your sword turned up is live from the start.
// Thrown, that one rests till you've gone off again
function horseStinks() {
  const m = riding();
  for (const pp of poops) {
    if (pp.race) continue;
    const q = pp.g.position;
    if (!pp.armed) { if (Math.hypot(q.x - player.pos.x, q.z - player.pos.z) > 7) pp.armed = true; continue; }
    if (!m || m.flying || player.state !== 'ride') continue;
    if (Math.hypot(q.x - m.pos.x, q.z - m.pos.z) < 0.95 && Math.abs(q.y - m.pos.y) < 1.2) {
      pp.armed = false;
      m.speed = (m.speed || 0) * 0.15; m.buckT = 0; m.bucked = false; m.forceToss = true; m.tossWhy = 'stink';
      sfx('splat', { rate: 0.9, vol: 0.6 }); sfx('snort', { rate: 0.75, vol: 1.2 });
    }
  }
}
function horseTouch() {
  if (!['free', 'land'].includes(player.state) || riding()) return;
  const P = player.pos, near = (q, r) => Math.hypot(q.x - P.x, q.z - P.z) < r && Math.abs(q.y - P.y) < 1.6;
  if (G.racing) for (const b of race.bots || []) if (b.s?.pos && near(b.s.pos, 1.15)) { horseZap(b.s.pos); return; }
  if (rider?.mounted && ['circle', 'charge'].includes(rider.state) && rider.e?.pos && near(rider.e.pos, 1.5)) horseZap(rider.e.pos);
}
// (a plain knock-down: the thud and some dust. The zap sound and sparks are the fountain spire's alone)
function horseZap(from) {
  if (G.time - (G.hzT ?? -9) < 1.2) return;
  G.hzT = G.time;
  fx.dust(player.pos.clone(), 8);
  fx.shake = Math.max(fx.shake, 0.4);
  if (player.hurt(1, from.clone().setY(player.pos.y), true)) sfx('land', { rate: 0.6, vol: 1.2 });
}
// Tilda's Fish Grotto is as cold, while the match is on, and the bite knocks loose the fish you carry
function coldBite(dt) {
  const still = player.state === 'free' && player.grounded && player.speed < 0.4;
  const cold = G.inIce ? !!icefish.go : !G.inGharn && !G.inJail && !G.racing && !G.voyage && !riding() && world.region(player.pos.x, player.pos.z).idx === 2;
  if (!cold || !still || (box.open && !box.el.classList.contains('auto'))) { G.coldT = 0; G.coldPuff = false; return; }
  G.coldT = (G.coldT || 0) + dt;
  if (G.coldT > 1.2 && !G.coldPuff) { G.coldPuff = true; fx.sparks(player.pos.clone().add(V(0, 1.5, 0)).addScaledVector(player.F, 0.25), 0xe8f6ff, 6, 0.8); }
  if (G.coldT < 2) return;
  G.coldT = 0; G.coldPuff = false;
  fx.sparks(player.pos.clone().add(V(0, 1, 0)), 0xd8f0ff, 14, 2.5);
  sfx('crystal', { rate: 1.6, vol: 0.4 });
  const fish = G.inIce && icefish.hero?.carry.length;
  if (fish) icefish.drop(icefish.hero, true);
  if (player.hurt(1, player.pos.clone().addScaledVector(player.F, -1), false)) pipSay(fish ? 'Brr! We dropped our fish!' : "It's cold! Better keep moving!", fish ? 'coldFish' : 'cold', fish ? 20 : 40);
}

function fallNet() {
  const p = player.pos;
  if (![p.x, p.y, p.z, player.vy].every(Number.isFinite)) { player.spawn((G.checkpoint || world.start).clone(), 0); rig.snap = true; return true; }
  if (G.inKeep && p.y < dun.Y - 12 && !player.dead) { (dun.hooks.fell || keep.hooks.fell)(dun.respawnPoint()); return true; }
  if (G.inGrotto?.fallTo && p.y < G.inGrotto.Y - 10 && !player.dead) { player.facing = 0; keep.hooks.fell(G.inGrotto.fallTo(p).at); rig.yaw = Math.PI; return true; }   // (the vault: a fall is the keep's half heart, back at the room's start)
  if (G.inGrotto && p.y < (G.inGrotto.Y ?? GROTTO_Y) - 12) { player.spawn(G.inGrotto.entry.clone(), 0); rig.snap = true; return true; }
  if (!G.inKeep && !under() && p.y < -40) { player.spawn((G.checkpoint || world.start).clone(), 0); rig.snap = true; return true; }
  return false;
}
// the sea, the lake, any deep water: never stuck in it. The hero can't wade deeper than ~1 m, so one thrown in (a buck
// off a flying horse, a fall, a landing out at sea) had nowhere to step: put back on the last dry ground stood on (or the
// nearest shore), and any horse of yours that ended up in it with him
const DEEP = -0.9;
function shoreNear(p) {
  for (let r = 4; r < 260; r += 4) for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, t = world.terrain(x, z);
    if (t > 0.3 && !world.pointSolid(V(x, t + 0.9, z))) return V(x, world.ground(x, z, t + 2), z);
  }
  return (G.checkpoint || world.start).clone();
}
function deepAt(p) { const t = world.terrain(p.x, p.z); return t < DEEP && !(world.ground(p.x, p.z, p.y + 0.5) > t + 0.05) && p.y < 0.4; }
function seaNet(dt) {
  if (G.inKeep || under() || G.inGrotto || G.inIce || G.racing || G.inJail || G.inGharn || G.summit) return false;
  const p = player.pos;
  if (player.state === 'free' && player.grounded && !deepAt(p) && world.terrain(p.x, p.z) > -0.5) { (G.dryAt ||= V()).copy(p); G.dryF = player.facing; }
  G.deepT = !riding() && player.state !== 'cine' && deepAt(p) ? (G.deepT || 0) + dt : 0;
  for (const m of MOUNTS) if (m.owned && !m.riding && !m.flying && deepAt(m.pos)) { const q = (G.dryAt && !deepAt(G.dryAt) ? G.dryAt : shoreNear(m.pos)).clone(); q.x += 2.5; q.y = world.ground(q.x, q.z, q.y + 2); m.place(q, G.dryF || 0); }
  if (G.deepT < 0.6) return false;
  G.deepT = 0;
  const q = G.dryAt && !deepAt(G.dryAt) ? G.dryAt.clone() : shoreNear(p);
  sfx('splash', { rate: 0.8, vol: 1 }); fx.dust(p.clone(), 10, 0xd8f0ff);
  player.toFree(0.1); player.spawn(q, G.dryF ?? player.facing); rig.snap = true;
  pipSay('Too deep for us! Back to dry land.', 'deepwater', 20);
  return true;
}
function updatePlay(dt, gdt, inp) {
  if (fallNet() || seaNet(dt)) return;
  if (G.mapOpen) { updateBigMap(inp, dt); return; }
  if (inp.map && ['free', 'ride'].includes(player.state)) { openMap(); return; }
  if (inp.wheelHeld && !['cine', 'zip', 'climb'].includes(player.state) && !chain.busy && !(archery.on && archery.finale) && !G.racing) { updateWheel(inp); return; }
  G.time += dt;
  // a boss fight going badly: Pip says so, and what you carry that helps
  if (!$('bossbar').classList.contains('hidden') && player.hearts > 0 && player.hearts <= Math.max(1.5, player.maxHearts * 0.25)) {
    const pot = G.jars.includes('potion'), fay = G.jars.includes('pixie');
    pipSay(pot ? 'You\'re hurt! Quick, a potion! (R, or the wheel: TAB / LB)' : fay ? 'You\'re hurt! Your fairy can help! (R, or the wheel: TAB / LB)' : 'Careful! You\'re nearly out of hearts!', 'lowhp', 45);
  }
  if (G.racing) {
    inp.sword = inp.tech = inp.swordHeld = inp.techHeld = inp.map = inp.drink = false;   // (no blades, no items: ride)
    if (riding()) { G.raceGetOff = inp.use; inp.use = inp.useHeld = false; }   // (in the saddle, USE only gets you off)
    if (!G.raceGo) {
      inp.ix = inp.iy = 0; inp.jump = inp.roll = inp.jumpHeld = inp.rollHeld = false;
      const was = Math.ceil(G.raceCount); G.raceCount -= dt; const now = Math.ceil(G.raceCount);
      if (now !== was) { if (now > 0) { hud.toast(String(now)); sfx('tick', { rate: 1.2 }); } else { G.raceGo = true; G.raceT = 0; hud.toast('GO!'); sfx('horn'); sfx('crowd', { vol: 0.5 }); } }
    } else G.raceT += dt;
    // off the horse mid-race (got off, thrown, bucked): back in the saddle within RACE_OFF s or you're out
    G.offT = riding() || !G.raceGo ? 0 : (G.offT || 0) + dt;
    if (G.offT > 0) { const left = Math.ceil(RACE_OFF - G.offT); if (left !== G.offLeft) { G.offLeft = left; if (left > 0) { hud.toast(`BACK IN THE SADDLE! ${left}`); sfx('tick', { rate: 1.3 }); } } }
    else G.offLeft = 0;
    if (G.offT > RACE_OFF) { raceEnd('dqfoot'); return; }
    const r = race.update(dt, G.time, player, G.raceGo);
    if (!G.raceGrove && race.heroI / race.P.length > 0.6) { G.raceGrove = true; audio.music('race_grove', 2.5); }   // (out of the snow, into the woods)
    if (r) { raceEnd(r); return; }
    const tm = Math.floor(G.raceT || 0);
    $('archhud').innerHTML = t3d(G.raceGo ? `PLACE ${race.place || race.bots.length + 1}/${race.bots.length + 1} \u00b7 ${Math.round(race.left ?? race.len)} M TO GO \u00b7 ${Math.floor(tm / 60)}:${String(tm % 60).padStart(2, '0')}` : 'NO FLYING!');
    // the compass as the course: you where you are, start to the line; the riders by their gap to you, the gap
    // magnified close by (10 m reads clearly) and levelling off far away, so you see them come up and fall behind
    { const fin = race.along(race.finishI) || 1, heroS = race.along(race.heroI), me = heroS / fin;
      hud.raceTrack({ me, riders: race.bots.map((b, i) => { const d = b.sAlong - heroS; return { f: me + (d / (Math.abs(d) + 60)) * 0.3, near: Math.abs(d) < 45, c: RIDER_C[b.name] || RIDER_C[i % 5] }; }) }); }
  } else if (hud.rt) hud.raceTrack(null);
  if (archery.on) {
    archery.clocking = G.state === 'play' && !G.acam;   // (your clock: it waits through the talk and your arrow's flight)
    if (player.item !== 'bow' && player.state === 'free') { player.setItem('bow'); hud.item('bow'); }
    if (G.oiWant && G.state === 'play') { G.oiWant = false; oskaOi(); return; }
    if (archery.update(dt, G.time, player) === 'done') { archeryRound(); return; }
    archHud();
  }
  const nearSword = G.bossDone && !G.swordDrawn && Math.hypot(player.pos.x, player.pos.z) < 2.6 && player.pos.y > HUB_H + 1.2;
  const calm = player.state === 'free' && player.grounded && !player.target;
  const lockN = lockedOn()?.isNpc ? lockedOn().npc : null, saddle = player.state === 'ride' && riding() && !riding().flying && !G.racing;
  const lockTalk = lockN && (player.state === 'free' || saddle) && Math.hypot(lockN.pos.x - player.pos.x, lockN.pos.z - player.pos.z) < (saddle ? 4.2 : 3.2) && Math.abs(lockN.pos.y - player.pos.y) < 2.2 ? lockN : null;
  const tipTalk = inp.tip && lockN && !lockTalk && G.state === 'play' && (['free', 'attack', 'guard'].includes(player.state) || saddle) ? lockN : null;
  const folk = tipTalk || lockTalk || (calm ? npcs.near(player.pos) : null);
  if (tipTalk) { inp = { ...inp, use: true, tip: false }; sfx('fairy', { vol: 0.5, rate: 1.2 }); }   // (Pip calls them over)
  const callN = !folk && lockN && (player.state === 'free' || saddle) ? lockN : null;   // (locked on, out of reach: the tip button calls them)
  hud.prompt(nearSword ? 'E / A  DRAW THE SWORD' : folk ? `SHIFT / B  TALK TO ${folk.f.name}` : callN ? (callN.f.key === 'prisoner' ? 'T / \u25B6  SEND PIP OVER' : `T / \u25B6  CALL ${callN.f.name}`) : G.horsePrompt || '',
    nearSword ? V(0, world.ground(0, 0, HUB_H + 4) + 1.4, 0) : (folk || callN) ? (folk || callN).pos.clone().add(V(0, ((folk || callN).f.h || 1.5) + 0.2, 0)) : G.horseAt || null);
  if (folk && saddle && (inp.roll || inp.use)) G.talkMount = riding();   // (talking from the saddle: back in it after)
  if (nearSword && inp.use) {
    if (coop.lead('Only HERO 1 can draw it. Bring them here: the stone has light for all of us!')) return;
    if (G.beastsDone) partyStory([...swordBeats(ctx), ...gateBeats(ctx, rider)], startGharn);
    else partyStory(swordBeats(ctx, false), () => { startHunt(); hud.banner('THE HUNT', ''); pipSay('Three beasts, one in each land. Let\'s hunt!', 'hunt'); });
    return;
  }
  // a stinker underfoot: scoop it into an empty jar
  const pp = !nearSword && !folk && player.state === 'free' && player.grounded ? poops.find((q) => q.g.position.distanceTo(player.pos) < 1.4) : null;
  if (pp) {
    const has = G.jars.includes('empty');
    if (has) hud.prompt('E / A  SCOOP THE STINKER', pp.g.position);
    else pipSay(G.jars.length ? 'A stinker! Empty a jar first.' : 'A stinker! Ollo sells jars to scoop it.', 'stinkjar', 25);
    if (inp.use && has) { scoop(pp); return; }
  }
  // the treehouse lamp (co-op lobbies), or a fallen hero to pick up
  if (coop.play(dt, inp, calm && !folk && !nearSword && !pp) === 'stop') return;
  if (G.revive) { G.revive = false; startRevive(); return; }
  // the horse
  if (MOUNTS.some((m) => m.owned) && !G.inKeep && !under() && !G.summit && !(G.talkMount && folk)) {
    let hp = '';
    const on = riding();
    for (const m of MOUNTS) {
      m.solidSync();   // (solid while it stands)
      if (!m.owned) continue;
      if (m.awayT > 0 && m === steed && G.kipHay && HAY.g) { m.awayT = 0; const s = haySlotFor(m); if (s) m.goToHay(s); }   // (sent off: back to Kip's bales)
      // left standing in Hollowmere a moment: off to a free place at the hay on its own
      if (m === blackHorse && CREW.slots && !m.riding && !(m.awayT > 0)) {   // she lives at her green bale: leave her and she goes home
        const home = CREW.slots[0].at, dh = m.pos.distanceTo(home);
        if (!m.root.visible) blackHome(true);
        else if (!m.homeTo && dh > 1.5) {
          m.idleHome = (m.idleHome || 0) + dt;
          if (m.idleHome > 3) { m.idleHome = 0; if (dh < 45) blackHome(false); else if (m.pos.distanceTo(player.pos) > 25) blackHome(true); }
        } else m.idleHome = 0;
      } else if (G.kipHay && HAY.slots && m !== blackHorse && !m.riding && !m.homeTo && m.root.visible && !(m.awayT > 0) && !m.flying && inHollowmere(m.pos)) {
        m.idleHome = (m.idleHome || 0) + dt;
        if (m.idleHome > 2) { m.idleHome = 0; const s = haySlotFor(m); if (s) m.goToHay(s); }
      } else m.idleHome = 0;
      if (m.awayT > 0) {
        m.awayT -= dt;
        m.pos.addScaledVector(m.awayDir, (m.o.fly ? 10 : 12) * dt);
        if (m.o.fly) m.pos.y += 9 * dt; else m.pos.y = world.ground(m.pos.x, m.pos.z, m.pos.y + 1.5);
        m.yaw = Math.atan2(m.awayDir.x, m.awayDir.z);
        m.sync(); m.m.animate(dt, m.o.fly ? 0 : 12, G.time, { fly: m.o.fly ? 1 : 0, flap: 1.2 });
        if (m.awayT <= 0) m.root.visible = false;
        continue;
      }
      const kitsYet = m === blackHorse && !G.kitDone && !m.riding;   // (the crew's horse till their lamp is lit)
      if (!on && !m.riding && m.near(player.pos) && player.state === 'free' && player.grounded && inp.use) { inp.use = false; if (kitsYet) pipSay('That\'s the crew\'s horse. Kit looks after her: ask Kit.', 'kitshorse', 8); else m.mount(player); }
      else if (m.riding && (inp.use || (G.racing && G.raceGetOff)) && !m.flying) { inp.use = false; G.raceGetOff = false; m.dismount(player); }
      { const h0 = m.update(dt, G.time, player, m.riding ? inp : null, rig.yaw), h = kitsYet ? '' : h0; if (h && m.riding && !box.open) m.tipSeen = true; if (h) { hp = h; G.horseAt = m.riding ? null : m.pos.clone().add(V(0, 1.7, 0)); G.horseKind = m === pegasus ? 'pegasus' : m === blackHorse ? 'black' : 'horse'; } }
      if (m.riding && m !== blackHorse) G.lastMount = m === pegasus ? 'pegasus' : 'horse';
    }
    { const rm = riding(); hud.carrots(rm ? rm.kicks : 0, rm ? rm.o.stamina : 0, !!rm, rm?.winded > 0 || !!rm?.exhausted); player.blob.visible = !rm; for (const m of MOUNTS) m.blob.visible = m.root.visible && !(m.awayT > 0); }
    if (riding()) {
      rideAttack(inp, dt);
      inp = { ...inp, sword: false, tech: false, swordHeld: false, techHeld: false, jump: false, roll: false };
    }
    G.horsePrompt = hp; if (!hp) G.horseAt = null;
  } else { G.horsePrompt = ''; player.blob.visible = true; }
  // Pip: a tip on whatever you're locked on to, or what to do next
  if (inp.tip && ['free', 'attack', 'guard'].includes(player.state) && !G.swarm) {
    const text = player.target && !player.target.isNpc ? (player.target.kind === 'gharnking' ? gharnTip() : tipFor(player.target)) : roomTip() || (G.trackQ && questHint(questCtx(), G.trackQ)) || hintFor(G, world.unlocked, questHint(questCtx(), null));
    startStory([{ say: 'PIP', text, ...PIP, tick: () => { G.fairy = player.pos.clone().add(V(Math.sin(player.facing + 0.6) * 0.7, 1.55, Math.cos(player.facing + 0.6) * 0.7)); } }]);
    G.cine.freeze = true; G.cine.keepArmed = true;   // (a tip mid-fight: the sword stays out)
    sfx('fairy', { vol: 0.5, rate: 1.2 });
    return;
  }
  // a fairy close by: take it (full hearts), or catch it in an empty jar
  const fy = player.state === 'free' && !G.swarm ? fairies.nearest(player.pos, 1.5) : null;
  if (fy) {
    const jar = G.jars.includes('empty');
    hud.prompt(jar ? 'E / A  TAKE IT \u00b7 J / X  JAR IT' : 'E / A  TAKE IT', fy.g.position);
    if (inp.use) { inp.use = false; sfx('fairy'); fairies.fly(fy, () => healAll()); }
    else if ((inp.drink || inp.sword) && jar) { inp.drink = false; jarFairy(fy); return; }
    inp.drink = false;
  }
  // the d-pad: down swaps the boots, up widens the fairy's light, right plays the ocarina for your horse
  if (G.state === 'play' && ['free', 'ride'].includes(player.state)) {
    if (inp.boots) {
      if (!G.hasBoots) pipSay('We don\'t have any other boots yet.', 'noboots', 6);
      else if (G.bootsLock) { sfx('deny', { vol: 0.5 }); pipSay('Oska said plain boots till it\'s over.', 'bootslock', 6); }
      else { G.bootsOn = G.bootsOn === false; sfx(G.bootsOn ? 'bootson' : 'bootsoff'); hud.toast(G.bootsOn ? 'FLOAT BOOTS' : 'PLAIN BOOTS'); if (!G.bootsOn) player.hover = null; }
    }
    if (inp.light) { G.nightLight = !G.nightLight; sfx(G.nightLight ? 'lighton' : 'lightoff'); pipSay(G.nightLight ? 'Bright as I can!' : 'Dimming down.', 'light'); }
    if (inp.ocarina && (player.state === 'free' || G.racing || G.voyage)) {
      if (!G.hasHorse && !G.hasPegasus) pipSay(G.hasOcarina ? 'We don\'t have a horse to call yet.' : 'We\'d need an ocarina for that.', 'nohorse', 6);
      else if (ocarinaBlocked()) { sfx('deny', { vol: 0.5 }); pipSay(...ocarinaBlocked()); }
      else {
        const both = G.hasHorse && G.hasPegasus, near = both ? MOUNTS.find((m) => m.owned && m.root.visible && !m.riding && m.pos.distanceTo(player.pos) < 14) : null;
        const which = near ? (near === pegasus ? 'horse' : 'pegasus') : G.hasPegasus && (!G.hasHorse || G.lastMount !== 'horse') ? 'pegasus' : 'horse';
        G.sendAway = near || null;
        setTimeout(() => playOcarina(which), 0);
        return;
      }
    }
  }
  if (inp.drink && G.state === 'play' && player.state === 'free' && !G.inIce && !archery.on && !G.racing) {   // (no drinking in the games)
    const fullH = player.hearts >= player.maxHearts, fullM = !G.hasMagic || G.mp >= MP_MAX;
    if (G.jars.includes('potion') && !(fullH && fullM)) drinkPotion();
    else if (G.jars.includes('pixie') && !fullH) freeFairy();
    else if (G.jars.includes('potion') || G.jars.includes('pixie')) pipSay(fullH ? 'Your hearts are full. Save it!' : 'We\'re all full! Save it.', 'drinkfull', 6);
    else if (G.jars.length) pipSay('Nothing to drink in our jars.', 'nodrink', 6);
  }
  // a hole underfoot: down you go
  if (!G.inKeep && !under() && player.grounded && !player.dead && player.state !== 'cine') {
    const h = grottos.holeAt(player.pos);
    if (h) { fallInto(h); return; }
  }
  if (CREW.built && !G.crewSetup && CREW.c && !coop.guest && player.state === 'free' && player.grounded && !riding() && !G.talking && player.pos.distanceTo(CREW.c) < 16) { crewSetupScene(); return; }
  if (folk && (inp.roll || inp.use) && coop.guest && storyTalk(folk)) { coop.lead(`${folk.f.name} has news for HERO 1. Bring them over!`); return; }   // (the story moves on for the party, with HERO 1)
  if (folk && (inp.roll || inp.use) && folk.f.key === 'prisoner') { prisonerTalk(folk); return; }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'oska' && G.chainAt === 'ollo' && G.chainPrice) { oskaChain(folk); return; }
  if (folk && (inp.roll || inp.use) && folk.f.shop && !coop.guest && G.chainAt === 'ollo' && !G.chainPrice) {
    G.metOllo = true; G.chainPrice = true; G.heard.ollo = newsOf(folk);
    audio.music('ollo', 1.2);
    startStory(talkBeats(ctx, folk, ['The Chainshot? Fine piece! A goblin sold it to me this morning, in a terrible hurry.', 'Yours, you say? Then you know what it\'s worth. Three thousand gems!']), openShop);
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.shop && !coop.guest && (G.keyQuest === 1 || (G.archeryWon && !G.fortKey && !G.keyDealHeard))) {
    G.metOllo = true;
    audio.music('ollo', 1.2);
    const deal = G.keyQuest !== 1;
    G.heard.ollo = newsOf(folk);
    if (deal) { G.keyDealHeard = true; G.heard.ollo = newsOf(folk); }
    else { G.keyQuest = 2; purseWide(); }
    startStory(talkBeats(ctx, folk, deal ? ['Oska told me. You won the tournament!', 'Fine, fine. For the champion: 999 gems. One gem off! I\'m practically giving it away.']
      : ['Gharn\'s key? Funny you should ask...', 'It\'s right here on my rug! Dug it out of a dune myself. Well, Oska\'s lot did.', 'One thousand gems. Not a gem less. Hah!']), openShop);
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.shop) {
    const first = !G.metOllo;
    G.metOllo = true;
    audio.music('ollo', 1.2);   // (his carpet's own tune: sitar and tabla)
    const hint = G.won && !G.hasHorse && (G.stinkersSold || 0) < 5 ? ['Psst, hero. Bring me five stinkers and I\'ll do you a stinking good deal on that horse.'] : null;
    startStory(talkBeats(ctx, folk, first ? ['Welcome, welcome! Ollo\'s carpet: jars, potions...', '...and I buy stinkers and fish. Don\'t ask.'] : hint || [(G.olloSpent || 0) >= 250 ? 'My best customer! Have a look!' : 'Back again? Have a look!']), openShop);
    return;
  }
  if (folk && (inp.roll || inp.use) && !coop.guest && cradleTalk(folk)) return;   // (the Beasts' Cradle: cradle.js)
  if (folk && (inp.roll || inp.use)) G.heard[folk.f.key] = newsOf(folk);
  // Wren, the first time you talk to her: a map she drew of the three lands (the first big find); finished, it pays
  if (folk && (inp.roll || inp.use) && folk.f.key === 'wren' && !G.hasMap) {
    startStory(talkBeats(ctx, folk, ['Off exploring? Take this. I drew it myself.', 'Every land and path I know. Fill in the rest, and I\'ll pay you well!']),
      () => { G.hasMap = true; holdUp('map', 'MAP OF THE THREE LANDS', ['A map! Wren drew the lands she knows.', 'SELECT / M opens it big. Walk the blank parts and they fill in.', 'Map the whole island and she says she\'ll pay you well!'], () => hud.minimap?.(true), makeMapProp()); });
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'wren' && G.hasMap && !G.mapPaid && (G.mapPct || 0) >= 0.97) {
    G.mapPaid = true;
    startStory(talkBeats(ctx, folk, ['You mapped ALL of it? Every hole and hill!', 'I said I\'d pay you well. 500 gems, hero!']), () => payBundle(500, "WREN'S PAY", '500 gems for the whole map!'));
    return;
  }
  // Tilda: got a jar? First she'd love three fish (100 gems and a potion for them); after that, fairies for the village
  if (folk && (inp.roll || inp.use) && folk.f.key === 'tilda' && G.jars.length && !G.tildaFish) {
    G.tildaFish = 1;
    startStory(talkBeats(ctx, folk, ['A jar! Oh, would you do me a kindness?', 'Catch me three fish from the grotto ponds. Nothing beats a fish supper.', 'Bring me three and I\'ll make it worth your while!']));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'tilda' && G.tildaFish === 1 && G.jars.includes('fish')) {
    const n = G.jars.filter((j) => j === 'fish').length;
    const left = 3 - (G.tildaFishN || 0);
    confirm(`HAND TILDA ${n > 1 ? `YOUR ${n} FISH` : 'YOUR FISH'}? SHE NEEDS ${left} MORE`, () => {
      G.jars = G.jars.map((j) => (j === 'fish' ? 'empty' : j)); hud.jars(G.jars);
      G.tildaFishN = (G.tildaFishN || 0) + n;
      if (G.tildaFishN >= 3) {
        G.tildaFish = 2;
        const i = G.jars.indexOf('empty'); if (i >= 0) G.jars[i] = 'potion'; hud.jars(G.jars);
        startStory(talkBeats(ctx, folk, ['Three fish! Oh, you lovely thing. Smell that!', 'Here: a hundred gems. And I\'ve filled one of your jars with a potion.']),
          () => holdUp('potion', 'TILDA\'S THANKS', ['A purple potion from Tilda!'], () => payBundle(100, "TILDA'S THANKS", 'And 100 gems! Tilda really, REALLY loves fish.')));
      } else startStory(talkBeats(ctx, folk, [`${n > 1 ? `${n} fish` : 'A fish'}! Lovely. ${3 - G.tildaFishN} more, please.`]), () => sfx('fish'));
    });
    return;
  }
  // Kit, by the green bale: the black horse is yours; break three jars; then sell him three
  if (folk && (inp.roll || inp.use) && folk.f.key === 'kit' && !riding()) {
    G.heard.kit = newsOf(folk);
    if (!G.kitAsk) {   // (the count starts now; a hero who's smashed three already owes him six)
      G.kitAsk = 1; G.kitBase = G.jarsBroken || 0; G.kitNeed = G.kitBase >= 3 ? 6 : 3;
      startStory(talkBeats(ctx, folk, ['I\'m Kit! Kip\'s friend. Kib and me look after the horses now. See the black one at the green bale?',
        'Kip says there\'s a lamp in your treehouse that calls your friends from far away. We want one too. A crew needs a lamp!',
        `I only need the glass for it. Jars make the best glass... if somebody smashed ${G.kitNeed} of them. Swing an empty one at a rock!`,
        'Help us light our lamp and she\'s yours to ride. Deal?']));
      G.heard.kit = newsOf(folk);
      return;
    }
    if (G.kitDone) { startStory(talkBeats(ctx, folk, ['Our lamp still glows! Light it any time. And she\'s yours to ride.'])); return; }
    const got = (G.jarsBroken || 0) - (G.kitBase || 0), need = G.kitNeed || 3;
    if (got < need) { startStory(talkBeats(ctx, folk, [`${got} smashed for the lamp so far. ${need - got} more! An empty jar on a rock or a crystal.`])); return; }
    kitLampScene(folk);
    return;
  }
  // Kib, with Kip: a bigger gem bag; after the dune race on the black horse, the biggest
  if (folk && (inp.roll || inp.use) && folk.f.key === 'kib' && !riding() && (!G.bag1 || (G.blackRaceWon && !G.bag2))) {
    G.heard.kib = newsOf(folk);
    if (!G.bag1) {
      G.bag1 = true; G.purse = Math.max(purseCap(), 1999); purseWide();
      startStory(talkBeats(ctx, folk, ['You\'re the one with ALL the gems! Your purse must be bursting.', 'Here! Kip and me sewed you a bigger bag.']),
        () => holdUp('sack', 'BIG GEM BAG', ['A bigger gem bag! It holds 1999 gems now.', 'Kib sewed a gem on the front. Fancy!'], null, makeGemSack()));
    } else {
      G.bag2 = true; G.purse = Math.max(purseCap(), 4999); purseWide();
      startStory(talkBeats(ctx, folk, ['You won the dune race on our black horse?!', 'Then you need the BIGGEST bag. Here!']),
        () => holdUp('sack', 'GIANT GEM BAG', ['The giant gem bag! 4999 gems fit in this one.', 'We could live in it.'], null, makeGemSack(true)));
    }
    return;
  }
  // Tilda, once you've a hammer: her Fish Grotto (the first time she tells you about it; after that, a game whenever)
  if (folk && (inp.roll || inp.use) && folk.f.key === 'tilda' && G.hasHammer && !riding()) {
    G.heard.tilda = newsOf(folk);
    const first = !G.fishAsk; G.fishAsk = true;
    const lines = first ? ['A hammer! Oh, you\'ll love my Fish Grotto.', 'Down my hole: a frozen pond, and ice crystals with fish inside. Smash one and three flop out!',
      `Run them to your corner, three at a time. First to ${ICE_GOAL} wins ${ICE_PRIZE} gems. ${ICE_FEE} to play.`]
      : [G.fishWon ? 'Back for the ice, champ? The fish are biting.' : 'Fancy a go in the Fish Grotto, love?'];
    startStory(talkBeats(ctx, folk, lines), () => confirm(`PLAY IN THE FISH GROTTO? ${ICE_FEE} GEMS TO PLAY, ${ICE_PRIZE} TO WIN`, () => fishEnter(folk)));
    return;
  }
  // Wren, once you have a jar (beside the map, either way round): scoop fairies for the villagers (Kip first, round to
  // her), or keep one to save yourself
  if (folk && (inp.roll || inp.use) && folk.f.key === 'wren' && G.hasMap && G.jars.length && !G.tildaAsk) {
    G.tildaAsk = true;
    startStory(talkBeats(ctx, folk, ['A jar! Fairies love a jar.', 'Scoop one up (J / X by a fairy) and bring it to me. I\'ll pass them round: every villager should have a fairy.', 'Or keep it for yourself: faint with a fairy in a jar and it brings you back!']));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'wren' && G.tildaAsk && G.jars.includes('pixie')) {
    const given = G.tildaGiven || 0;
    confirm(given < FAIRY_ROUND.length ? `GIVE WREN YOUR FAIRY? ${given + 1} OF ${FAIRY_ROUND.length} FOR THE VILLAGE` : 'SELL WREN YOUR FAIRY FOR 50 GEMS?', () => {
      G.jars[G.jars.indexOf('pixie')] = 'empty'; hud.jars(G.jars);
      const n = G.tildaGiven || 0;
      if (n < FAIRY_ROUND.length) {
        G.tildaGiven = n + 1;
        villageFairies();
        const who = FAIRY_ROUND[n], name = who === 'wren' ? 'me' : (npcs.list.find((x) => x.f.key === who)?.f.name || who).toLowerCase().replace(/^\w|\s\w/g, (c) => c.toUpperCase());
        const last = G.tildaGiven === FAIRY_ROUND.length;
        startStory(talkBeats(ctx, folk, [`A fairy! This one's for ${name}.`, last ? 'That\'s everyone in Hollowmere, even me! From now on I\'ll buy every fairy you bring: 50 gems each.' : `${FAIRY_ROUND.length - G.tildaGiven} more to go. Thank you, hero!`]), () => sfx('fairy'));
      } else {
        startStory(talkBeats(ctx, folk, ['Another fairy! 50 gems, as promised.']), () => payBundle(50, 'FAIRY PAY', '50 gems for the fairy.'));
      }
    });
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'oska' && !G.metOllo && !G.oskaIntro && npcs.merchant) {
    G.oskaIntro = true;
    G.freeJar = true;
    const ollo = npcs.merchant, osk = folk;
    const toOllo = () => ollo.pos.clone().sub(osk.pos).setY(0).normalize();
    // over Oska's shoulder, across the square to Ollo
    const camOi = (dt) => { const d = toOllo(), sd = V(-d.z, 0, d.x); shot(osk.pos.clone().addScaledVector(d, -1.8).addScaledVector(sd, 1.4).add(V(0, 1.75, 0)), osk.pos.clone().addScaledVector(d, 3).add(V(0, 1.3, 0)), dt, 5); };
    // on Ollo, from Oska's side of him
    const camOllo = (dt, k = 3) => { const d = toOllo(), sd = V(-d.z, 0, d.x); shot(ollo.pos.clone().addScaledVector(d, -3.0).addScaledVector(sd, 1.3).add(V(0, 1.45, 0)), ollo.pos.clone().add(V(0, 1.15, 0)), dt, k); };
    const olloSays = (text) => ({ say: 'OLLO', text, color: '#ffb0e0', pitch: 0.8, enter: () => { G.talking = ollo; ollo.faceTo = osk.pos.clone(); }, tick: (dt) => camOllo(dt) });
    startStory([
      ...talkBeats(ctx, osk, G.bossDone ? ['You kept that bug off Ollo and me, hero. We owe you.', 'Ollo! The trader. He owes me too. Watch this.'] : ['Hero. Name\'s Oska. I swing a sword for coin... but for you, no charge.', 'Ollo! The trader. He owes me. Watch this.']),
      { say: 'OSKA', text: 'OI!', color: osk.f.color, pitch: osk.f.voice, silent: true, auto: 1.25,
        enter: () => { G.talking = null; osk.faceTo = ollo.pos.clone(); npcs.once(osk, 'Point'); setTimeout(() => sfx('oi', { vol: 1.0 }), 180); },
        tick: (dt) => camOi(dt) },
      { until: (t) => t > 1.1, enter: () => { ollo.faceTo = osk.pos.clone(); npcs.once(ollo, 'Surprised'); }, tick: (dt) => camOllo(dt, 2.6) },
      olloSays('Oska?! Coming, coming!'),
      olloSays('Ah, the hero! Oska and I crossed the Sunscar together. We came to help your quest.'),
      olloSays('Come by my carpet. Your first jar is on me!'),
      { until: (t) => t > 0.6, enter: () => { G.talking = null; ollo.faceTo = null; osk.faceTo = null; }, tick: (dt) => camOi(dt) },
      ...talkBeats(ctx, osk, ['Free. From Ollo. Remember this day, hero.']),
    ], () => { osk.faceTo = null; ollo.faceTo = null; });
    return;
  }
  // Elder Bram first: the sigils. Find all three; his magic sets each in its brazier (any you found before meeting
  // him wait with you until now)
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bram' && (!G.metBram || heldSigils().length) && !G.bossDone) {
    const first = !G.metBram;
    G.metBram = true;
    const held = heldSigils(), n = G.got.filter(Boolean).length;
    const lines = !first ? ['The last sigil! You found it!', 'Stand by me, child. Watch.']
      : held.length === 0 ? ['Find them all. As you find each one, my magic sets it in its brazier.', 'Bring me the last, and I\'ll break the seal myself.']
        : n === 1 ? ['And you\'ve found one already, before you even came to see me!', 'Let my magic set it in its brazier. Watch.']
          : n === 2 ? ['Two already! You didn\'t wait for an old man, did you?', 'Let my magic set these two in their braziers. Watch.']
            : ['And you carry all three already? Before an old man said a word?', 'The old songs said the true hero would find the way alone. Stand by me, child. Watch.'];
    const lore = first ? bramLoreBeats(folk) : [];
    partyStory([...lore, ...talkBeats(ctx, folk, lines), ...(held.length ? sigilSpellBeats(folk, held) : [])], () => { hall.teardown(); if (past.on) { past.teardown(); pastStorm(); for (const n of npcs.list) n.root.visible = true; player.root.visible = true; fairy.visible = true; } G.heard.bram = newsOf(folk); });
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'kip' && G.swordDrawn && !G.oldSword && !riding()) { oldSwordScene(folk); return; }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'kip' && G.oldSword && G.hasHorse && G.hasPegasus && !G.kipHay && !riding()) {
    partyStory(kipHayBeats(folk), () => { G.kipHay = true; kipHome(folk); buildHay(); steedToHay(); hud.banner("KIP'S HAY", ''); pipSay('Your brown horse can graze here now. Ride the white one!', 'kiphay'); });
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bram' && G.won && !G.fortRevealed) { partyStory(fortressRevealBeats(folk), () => { fortress.reveal(1); G.farSee = 0; hud.banner("GHARN'S FORTRESS", ''); pipSay('Gharn\'s fortress! Out past the Mossgrove coast.', 'fortwhere'); }); return; }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bram' && G.fortDoorSeen && !G.keyQuest) {
    G.keyQuest = 1;
    startStory(talkBeats(ctx, folk, ['A lock as big as a shield... that is Gharn\'s own door.', 'Only one key ever fit it. His goblins lost it in the Sunscar, long ago.', 'Ollo deals in every lost thing in three lands. Ask him.']));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'oska' && G.keyQuest >= 2 && !G.tourneyAsk) {
    G.tourneyAsk = true; G.heard.oska = newsOf(folk);
    startStory(talkBeats(ctx, folk, ['Gharn\'s key? Ha! My lot dug that out of his old camp in the Sunscar. Sold it to Ollo.', 'Tell you what. There\'s an archery tournament in the dunes. Win it, and I\'ll have a word with Ollo.', 'Saffron runs it, in the Sunscar village. And no fire arrows. Oi.']));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'kip' && G.oldSword && G.keyQuest >= 2 && G.kipHay && !G.raceAsk) {
    G.raceAsk = true; G.heard.kip = newsOf(folk);
    startStory(talkBeats(ctx, folk, ['A horse race! On the island past the snow! The winner gets 500 gems!', 'Bramble in Mossgrove takes you there. He\'s got a boat!', 'But no flying. They\'re SUPER strict about that.']));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bramble' && G.raceAsk && G.talkMount && lockTalk) {   // (locked on, in the saddle: straight to the ship on this horse)
    G.heard.bramble = newsOf(folk);
    const m = G.talkMount, fee = G.raceRuns ? 50 : 100;
    G.talkMount = null;
    if (m === pegasus && !G.hasPegasus) return;
    confirm(`ENTER THE RACE ON THIS HORSE? ${fee} GEMS TO ENTER, ${racePrize()} TO WIN`, () => enterRace(m, fee, true));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bramble' && G.raceAsk) {
    G.heard.bramble = newsOf(folk);
    const first = !G.raceRuns, fee = first ? 100 : 50, prize = racePrize();
    startStory(talkBeats(ctx, folk, first ? ['You\'re the hero Kip told me about! Here for the race?', `The ship takes you out to the island. ${fee} gems to enter, ${prize} to the winner!`, 'Bring a horse, either one. But NO flying. Wings off the ground and you\'re out!']
      : [`Another race? A brand new course! ${fee} gems, and ${prize} to the winner.`, 'Still no flying, mind.']),
    () => askChoice(`ENTER THE RACE? ${fee} GEMS TO ENTER, ${prize} TO WIN`, [
      { t: 'THE BROWN HORSE', dim: !G.hasHorse, why: 'We have no brown horse.', a: () => enterRace(steed, fee) },
      { t: 'THE WINGED HORSE', dim: !G.hasPegasus, why: 'We have no winged horse yet.', a: () => enterRace(pegasus, fee) },
      ...(blackHorse.owned ? [{ t: 'THE BLACK HORSE: THE DUNES', a: () => enterRace(blackHorse, fee) }] : []),
      { t: 'NO' }]));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'saffron' && G.tourneyAsk) {
    G.heard.saffron = newsOf(folk);
    const first = !G.archeryRuns;
    startStory(talkBeats(ctx, folk, first ? ['The tournament! Oska sent you? Good, good.', 'Three rounds, up on three mesas. Eight arrows a round: break the clay, and the middle scores best.', 'Every arrow you don\'t need is worth three more. Off we go!']
      : ['Back for another round? The archers are always ready.']), () => confirm('ENTER THE SUNSCAR TOURNAMENT?', () => startArchery()));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'oska' && G.archeryWon && !riding()) {
    startStory(talkBeats(ctx, folk, ['The champion! Fancy another go at the Sunscar tournament?']), () => confirm('BACK TO THE SUNSCAR TOURNAMENT?', () => startArchery()));
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bram' && G.toBram) {
    G.toBram = false;
    partyStory([...talkBeats(ctx, folk, ['All three beasts... gone! You did it, child.', 'But listen. That grinding, from the keep... the gate!', 'Gharn is riding out. Go, quickly!']), ...gateBeats(ctx, rider)], startGharn);
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bram' && G.throneDone && !G.skyOpen && !G.won) {   // his magic: the sky base, and the way up
    G.heard.bram = newsOf(folk);
    partyStory(bramSkyBeats(ctx, isle, folk, npcs), () => { G.skyOpen = true; hud.banner('THE SKY BASE', ''); pipSay('The beam! Ride it up to the sky base.', 'ridebeam'); });
    return;
  }
  if (folk && (inp.roll || inp.use) && folk.f.key === 'bram' && G.swordDrawn && G.huntOn && !G.beastsDone) G.bramHunt = true;
  if (folk && (inp.roll || inp.use)) {
    const hunt = folk.f.key === 'bram' && G.throneDone && !G.huntOn && !coop.guest;
    startStory(talkBeats(ctx, folk, (!hunt && cradleLines(folk)) || npcs.lines(folk, G)), hunt ? startHunt : undefined);
    return;
  }
  if (G.wheel) closeWheel();
  rig.locked = !!lockedOn();   // (locked on: the stick sways the view instead of turning it)
  rig.input(camInput(inp), dt);
  updateLock(inp);
  if (player.item === 'bow' || player.item === 'chain') updateAim(); else hud.cross(false);
  player.update(gdt, inp, rig.yaw, world, enemies);
  G.dtLast = dt;
  chain.update(gdt, player, world);
  rider.update(gdt, player, G.time);
  const bootsIdle = G.hasMagic && G.hasBoots && G.bootsOn !== false && G.mp < MP_MAX && !player.floating
    && (riding() || (player.state === 'free' && player.grounded && player.speed < 0.4));
  if (bootsIdle) {
    setMP(G.mp + dt * 2.5 / 3);
    G.refillT = (G.refillT || 0) - dt;
    if (G.refillT <= 0) { G.refillT = 0.6; sfx('boothum', { vol: 0.32, rate: 0.8 + (G.mp / MP_MAX) * 0.45 }); if (!riding()) goldStep(player.pos); }
  } else if (G.hasMagic && G.mp < MP_COST && !G.bootsLock) setMP(Math.min(MP_COST, G.mp + dt / 3));   // (not while Oska holds your boots and magic)
  applyNewItem();
  updateHandJar();
  updateBootsLook();
  if (player.floating) {   // the boots drink magic and hold you level; standing still, a tile keeps glowing underfoot
    setMP(G.mp - (G.cr.hatched ? 0 : G.galeCharm ? 3 : 6) * dt);   // (the Gale Charm: half; a Windkeeper: none)
    if (!G.wasFloat) { sfx('float', { vol: 0.7 }); goldStep(player.pos); }
    G.floatT = (G.floatT || 0) - dt;
    if (player.speed < 0.7 && G.floatT <= 0) { G.floatT = 0.45; goldStep(player.pos); sfx('boothum', { vol: 0.45, rate: 0.9 }); }
    if (Math.random() < dt * 10) fx.sprite(player.pos.clone().add(V(rnd(-0.25, 0.25), 0.04, rnd(-0.25, 0.25))), 0xffe080, { v: V(0, -0.5, 0), life: 0.5, size: 0.1 });
    if (G.mp <= 0.06 && !G.cr.hatched && G.time - (G.dryT || -9) > 4) { G.dryT = G.time; pipSay('Out of magic! The boots can\'t hold us.', 'dry', 8); }
  }
  G.wasFloat = player.floating;
  updateGold(dt);
  updateFace(dt);
  exploreTick(dt);
  drawMinimap();
  updateVillFairies(G.time);
  updateRiverFish(dt, G.time);
  for (const f of riverFish) if (f.caught && (f.back -= dt) <= 0 && f.home.distanceTo(player.pos) > 40) f.caught = false;
  // a river fish close by: an empty jar catches it
  if (!G.inKeep && !under() && player.state === 'free' && player.grounded) {
    const rf = riverFish.find((f) => !f.caught && f.m.visible && f.m.position.distanceTo(player.pos) < 1.8);
    if (rf) {
      const jar = G.jars.includes('empty');
      if (jar) hud.prompt('E / A  CATCH A FISH', rf.m.position);
      else pipSay(G.jars.length ? 'A fish! Empty a jar first.' : 'A fish! Ollo sells jars to catch it.', 'fishjar', 25);
      if (jar && inp.use) { inp.use = false; catchRiverFish(rf); return; }
    }
  }
  world.updatePots(dt, player.pos);
  if (G.summit) {
    warlord.update(gdt, player, G.time);
    if (player.pos.y < summit.c.y - 6) { player.spawn(summit.spawn.clone(), towardC(summit.spawn)); rig.snap = true; }   // (never off the edge for good)
  } else if (G.inGrotto) {
    G.kpAt = null;
    while (G.eggQ?.length && G.time >= G.eggQ[0].at) turnFairy(G.eggQ.shift());
    if (G.eggAll) grunts.update(gdt, player, G.time, gruntSees);   // (the fountain's turned fairies)
    const kp = grottoUpdate(G.inGrotto, inp, dt);
    if (kp === true) return;
    if (kp) hud.prompt(kp, G.kpAt);
  } else if (G.inIce) {
    iceTick(dt);
  } else if (G.inSky) {
    const kp = skyBase.update(dt, G.time, player, inp);
    grunts.update(gdt, player, G.time, gruntSees);
    if (kp) hud.prompt(kp, skyBase.promptAt);
    drawKeepMap();
    { const fwd = Math.atan2(-Math.sin(rig.yaw), -Math.cos(rig.yaw)), br = skyBase.rooms.find((x) => ['wisp', 'shell', 'shade'].includes(x.type) && !x.solved) || skyBase.rooms.find((x) => x.type === 'shade');
      const a = br ? wrapA(Math.atan2(br.c.x - player.pos.x, br.c.z - player.pos.z) - fwd) : 0;
      hud.compass([{ on: false }, { on: false }, { on: false }, { rel: a, on: !!br && skyBase.hasCompass && skyBase.cur !== br }]); }
    // a boss fights only while you're in its hall. Out of it (a fall, a revive, a load), it settles and waits, its door
    // opens, and walking back in starts the fight again: no gusts or bolts reaching you two rooms away
    for (const [b, on] of [[wisp, 'wispOn'], [shell, 'shellOn']]) if (G[on] && b.room && skyBase.cur && skyBase.cur !== b.room && !['dead', 'die'].includes(b.state)) {
      b.state = 'dormant'; (b.root || b.g).visible = false; if (b.g) b.g.visible = false;
      if (b.e) { b.e.dead = true; enemies.list = enemies.list.filter((x) => x !== b.e); }
      G[on] = false; hud.bossBar(false); skyBase.unlockOut(b.room.type);
    }
    wisp.update(gdt, player, G.time);
    shell.update(gdt, player, G.time);
    shade.update(gdt, player, G.time);
    shadeRing?.flicker(G.time);
    if (player.grounded && player.state === 'free' && skyBase.plateUnder(player.pos)) skyToast(G.hasHammer ? 'TOO HEAVY TO STEP DOWN. POUND IT!' : 'TOO HEAVY TO PRESS');
  } else if (G.inJail) {
    if (jailTick(dt, gdt, inp)) return;
  } else if (G.inGharn) {
    gharnTick(dt, gdt, inp);
  } else if (G.inKeep) {
    const kp = keep.update(dt, G.time, player, inp);   // (keep.promptAt: where it is)
    grunts.update(gdt, player, G.time, gruntSees);
    if (kp) hud.prompt(kp, keep.promptAt);
    drawKeepMap();
    // the compass points at the throne room once you have it
    const fwd = Math.atan2(-Math.sin(rig.yaw), -Math.cos(rig.yaw)), tr = keep.rooms.find((x) => x.type === 'throne');
    const a = wrapA(Math.atan2(tr.c.x - player.pos.x, tr.c.z - player.pos.z) - fwd);
    hud.compass([{ on: false }, { on: false }, { on: false }, { rel: a, on: keep.hasCompass && keep.cur !== tr }]);
    ghosts.update(gdt, player, G.time);
    throne.update(gdt, player, G.time);
  } else roam(dt);
  // the trireme at anchor off Mossgrove's river mouth (once Kip has told of the race), when it's in sight
  if (decorHorses.length && !G.inGharn && !G.inJail) decorTick(gdt);
  { const show = G.raceAsk && !G.voyage && !G.racing && race.ship && !G.inGharn && !G.inJail;
    const P = show ? race.port() : null, d = P ? Math.hypot(player.pos.x - P.A.x, player.pos.z - P.A.z) : 1e9, close = d < 70;
    if (show && d < 320) race.shipAt(P.A, P.yaw, close ? 0 : G.time, 0);   // (close by it rides steady: a deck to stand on, the plank out)
    else if (race.ship && !G.voyage && !G.racing) race.ship.visible = false;
    if (!G.voyage && !G.racing) race.plank(show && close);
    race.anchorSolids?.(show && close); }
  // Gharn's search parties (gangs.js): real near you, put away far off and indoors
  if (gangs.list.length) {
    const outside = !G.inKeep && !under() && !G.summit && !G.inGharn && !G.inJail && !G.racing && !G.voyage && !archery.on;
    if (gangs.update(gdt, player, outside) && outside && !(fortress.on && fortress.near)) grunts.update(gdt, player, G.time, gruntSees);
  }
  // Gharn's fortress: its gate, his army, the archers on the roof, the door
  if (fortress.on && !G.inKeep && !under() && !G.summit && !G.inGharn && !G.inJail) {
    const fp = fortress.update(gdt, G.time, player);
    if (fortress.near) grunts.update(gdt, player, G.time, gruntSees);
    // the moat inside his walls is deep: in you go, out you come, back up on the wall walk
    if (fortress.inMoat(player.pos) && player.state !== 'ride' && !riding()) {
      const q = fortress.wallSpot(player.pos);
      sfx('splash', { rate: 0.8, vol: 1 }); fx.dust(player.pos.clone(), 10, 0xd8f0ff);
      player.toFree(0.1); player.spawn(q, player.facing); rig.snap = true; pipSay('Too deep! Back up on the wall.', 'moatdeep', 6);
    }
    G.fortSee = fortress.near ? 240 : 0;
    if (fp) { hud.prompt(fp, fortress.door.clone().add(V(0, 1.6, 0))); if (inp.use) { if (fortress.doorOpen) enterJail(); else fortDoor(); return; } }
    if (!G.gharnDone && fortress.atHall(player.pos) && player.state === 'free') { hud.prompt("E / A  INTO GHARN'S HALL", fortress.hallAt); if (inp.use) { enterGharn(); return; } }
  }
  // the beam up to the sky base
  if (G.skyOpen && !G.skyDone && !G.inKeep && player.state === 'free' && isle.pad.visible) {
    const pp = isle.pad.position;
    if (Math.hypot(player.pos.x - pp.x, player.pos.z - pp.z) < 2.4 && Math.abs(player.pos.y - pp.y) < 2) {
      hud.prompt('E / A  RIDE THE BEAM UP', pp.clone().add(V(0, 1.4, 0)));
      if (inp.use) { enterSky(); return; }
    }
  }
  // a beast's den, risen out of the ground
  if (!G.inKeep && !G.inGrotto && !G.inSky && !G.summit && !G.inGharn && !G.inJail && !G.racing && !G.voyage && player.state === 'free' && !riding()) {
    const dh = denAt(grottos, player.pos);
    if (dh) { hud.prompt('E / A  ENTER', V(dh.door.x, player.pos.y + 2, dh.door.z)); if (inp.use) { enterDen(dh); return; } }
    if (vaultDoorAt(vaultHole, player.pos, world)) { hud.prompt('E / A  ENTER', V(vaultHole.door.x, player.pos.y + 2, vaultHole.door.z)); if (inp.use) { enterDen(vaultHole); return; } }
  }
  // the keep's gate, once Gharn has fled through it
  if (G.gateOpen && !G.throneDone && !G.inKeep && player.state === 'free') {
    const gp = castle.at(0, 21.2);
    if (Math.hypot(player.pos.x - gp.x, player.pos.z - gp.z) < 3) {
      hud.prompt('E / A  ENTER THE KEEP', V(gp.x, player.pos.y + 2, gp.z));
      if (inp.use) { enterKeep(); return; }
    }
  }
  if (!archery.on && !G.racing) enemies.update(gdt, player, G.time);   // (the tournament and the race: no bugs)
  boss.update(gdt, player, G.time);
  wardenTick(gdt);
  for (const b of beasts) {
    b.update(gdt, player, G.time);
    // a sleeping beast wakes when the hero comes close
    const nearB = b.state === 'sleep' && Math.hypot(player.pos.x - b.e.pos.x, player.pos.z - b.e.pos.z) < 24 && player.state === 'free';
    if (nearB && !G.swordDrawn) { pipToast('NO PLAIN BLADE CAN CUT IT. DRAW THE SWORD FIRST!', 40); }
    else if (nearB && coop.guest) coop.lead("It's asleep. Let HERO 1 wake it, and we fight it together!");
    else if (nearB) {
      partyStory(beastBeats(ctx, b), () => { G.checkpoint = player.pos.clone(); b.startFight(); audio.music(b.kind); hud.bossBar(true, b.D.name, 1); faceToward(b.e.pos); });
      return;
    }
  }
  proj.update(gdt, player, enemies);

  if (!world.unlocked) {
    const d = Math.hypot(player.pos.x, player.pos.z);
    if (d < 7.8) {
      const k = 7.8 / Math.max(d, 1e-3);
      player.pos.x *= k; player.pos.z *= k;
      const rm = riding(); if (rm) { rm.pos.x *= k; rm.pos.z *= k; rm.speed = 0; }
      player.pos.y = Math.max(player.pos.y, world.ground(player.pos.x, player.pos.z, player.pos.y));
      if (G.time - G.denyT > 2) { G.denyT = G.time; pipToast(G.metBram && !G.sigilHeld ? 'It\'s sealed. We need the three sigils!' : 'It\'s sealed. Take the sigils to Elder Bram!', 20); sfx('deny'); }
    }
  } else if (!G.bossStarted && !coop.guest && Math.hypot(player.pos.x, player.pos.z) < 13) {
    G.bossStarted = true;
    const at = player.pos.clone().setY(0).normalize().multiplyScalar(6.5);
    partyStory(stealBeats(ctx, at), () => { boss.startFight(); faceToward(boss.e.pos); hud.bossBar(true, 'CARAPACE THIEF', 1); pipToast('HIT ITS BACK! ONLY CHARGED ATTACKS BREAK ITS GUARD.', 60); });
    return;
  }
  { const rm = riding(), want = rm ? (rm.flying ? 7.4 : 5.6) : 0;   // (further back in the saddle, further still in the air)
    if (!!rm !== !!G.wasRiding) { G.wasRiding = !!rm; if (rm) G.prevDist = rig.dist; else rig.dist = G.prevDist ?? 4; }
    if (rm) rig.dist += (Math.max(G.prevDist ?? 4, want) - rig.dist) * (1 - Math.exp(-dt * 2)); }
  // touch: running on ROLL (no finger on the camera) eases the camera round behind the run, on foot or in the saddle
  { const rm = riding(), sp = rm ? rm.speed || 0 : Math.hypot(player.hv.x, player.hv.z);
    rig.chase = DEV.mode === 'touch' && !!window.__game.touch?.chase && sp > 3 && !player.target && ['free', 'ride'].includes(player.state); }
  if (G.acam && archery.on) arrowCam(dt); else { G.acam = null; rig.update(dt, player, world); }
  if (G.inKeep) twistView(dt); else if (!under()) { region(dt); coldBite(dt); horseTouch(); horseStinks(); } else if (G.inIce) coldBite(dt);

  for (const s of world.shrines) {
    if (s.collected) continue;
    if (Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 1.7 && Math.abs(player.pos.y - s.y - 1) < 2.6) grab(s.k);
  }

  // footsteps on the gait phase
  if (player.state === 'free' && player.grounded && player.speed > 0.7) {
    const ph = player.phase % 0.5, prev = G.lastPhase % 0.5;
    if (ph < prev) {
      if (player.floating) { sfx('boothum', { vol: Math.min(1, 0.4 + player.speed / 8), rate: 0.95 + Math.random() * 0.12 }); goldStep(player.pos); }   // the boots: a hum, a gold tile
      else if (inWater()) { sfx('splash', { rate: 1.5 + Math.random() * 0.4, vol: 0.32 + Math.min(0.3, player.speed / 25) }); surfFx(0.3 + Math.min(0.7, player.speed / 11)); }
      else { sfx('step', { vol: Math.min(1.4, player.speed / 3) }); surfFx(0.25 + Math.min(0.6, player.speed / 12)); }
    }
  }
  G.lastPhase = player.phase;
  if (player.sprinting && Math.random() < dt * 9 && !underfoot()) fx.dust(player.pos.clone(), 1);   // (on snow, sand and in water: their own)
  wadeTick(dt);

  G.comboT -= dt;
  if (G.comboT <= 0 && G.combo) { G.combo = 0; hud.combo(0); }

  const fwd = Math.atan2(-Math.sin(rig.yaw), -Math.cos(rig.yaw));
  const rel = (x, z) => { const a = Math.atan2(x - player.pos.x, z - player.pos.z) - fwd; return Number.isFinite(a) ? a - 2 * Math.PI * Math.round(a / (2 * Math.PI)) : 0; };
  // the compass: sigils, then the sword; Bram once Gharn is down; the beasts on the hunt; the beam at the end
  const aim4 = objectivePoint();
  updateBangs(dt);
  $('compass').classList.toggle('hidden', !!(under() || (G.inKeep && !dun.hasCompass)));   // (a strict boolean: undefined would flip it every frame)
  const shrineOn = (s) => (G.swordDrawn && G.huntOn ? !G.beasts[s.k] : !world.unlocked && !s.collected);
  if (!G.inKeep && !under()) hud.compass([...world.shrines.map((s) => ({ rel: rel(s.x, s.z), on: shrineOn(s) })), { rel: aim4 ? rel(aim4[0], aim4[1]) : 0, on: !!aim4 }]);
  else if (under()) hud.compass([{ on: false }, { on: false }, { on: false }, { on: false }]);
  hud.time(G.time);
  $('quest').classList.toggle('hidden', !!G.bossDone || G.inKeep || under());
}

// ---------------------------------------------------------------- game over: GAME OVER in red, then save & continue
// (back in Hollowmere with everything you've done) or quit (to the title's load list)
function gameOver() {
  G.state = 'gameover';
  G.goT = 0; G.goStage = 'plate'; G.goSel = 0;
  hud.bossBar(false); hud.letterbox(false); hud.prompt('');
  player.target = null;
  sfx('gameover');
  $('gameover').classList.remove('hidden');
  $('gomenu').classList.add('hidden');
  $('goplate').classList.remove('hidden');
  document.exitPointerLock?.();
}
const goItems = () => coop.goItems() || [
  { t: 'CONTINUE', a: () => saveContinue() },
  { t: 'QUIT', a: () => { sfx('enter'); location.search = `?seed=${seed}&title=load`; } },
];
function renderGO() {
  $('golist').innerHTML = goItems().map((it, k) => `<div class="mi${k === G.goSel ? ' sel' : ''}" data-k="${k}">${t3d(it.t)}</div>`).join('');
  $('gotip').innerHTML = iconHTML(devIcons('PIP: Save often! ESC / START, then SAVE GAME.'));
}
$('golist').addEventListener('click', (ev) => { const el = ev.target.closest('.mi'); if (!el || G.goStage !== 'menu') return; G.goSel = +el.dataset.k; goItems()[G.goSel].a(); });
$('golist').addEventListener('mouseover', (ev) => { const el = ev.target.closest('.mi'); if (!el || G.goStage !== 'menu') return; const k = +el.dataset.k; if (k !== G.goSel) { G.goSel = k; document.querySelectorAll('#golist .mi').forEach((m, i) => m.classList.toggle('sel', i === k)); } });
$('gameover').addEventListener('click', () => { if (G.state === 'gameover' && G.goStage === 'plate' && G.goT > 0.6) G.goT = 99; });
function saveContinue() {
  const d = snapshot(), was = [G.inKeep, G.inSky, G.inGrotto];
  // in a dungeon: back out at its door (the keep's gate, the sky beam, the grotto's hole); outside: by the sword
  let at = world.start.clone(), face = Math.PI;
  if (G.inSky && isle.pad) { const p = isle.pad.position; at = V(p.x + 4, 0, p.z + 4); face = Math.atan2(p.x - at.x, p.z - at.z); }
  else if (G.inKeep) { at = castle.at(0, 20).addScaledVector(castle.fwd, 7); face = Math.atan2(castle.c.x - at.x, castle.c.z - at.z); }
  else if (G.inGrotto) { const h = grottos.holes[grottos.rooms.indexOf(G.inGrotto)]; if (h) at = h.den != null || h.doorRoom ? grottos.exitOf(h) : V(h.p.x + 2.5, 0, h.p.z + 2.5); }
  else if (G.inGharn && G.prisonerFree) { const o = gateOut(); at = o.p; face = o.f; }   // (his hall, through the open gate: out in front of it)
  else if (G.inGharn || G.inJail) { at = fortress.door.clone().addScaledVector(fortress.d, -3); face = Math.atan2(fortress.d.x, fortress.d.z); }   // (his hall, his jail: back on his roof, by the door)
  else if (G.inIce && G.iceFrom) at = G.iceFrom.clone();
  at.y = G.inGharn && G.prisonerFree ? at.y : G.inGharn || G.inJail ? fortress.roofY + 0.1 : world.ground(at.x, at.z, world.terrain(at.x, at.z) + 3);
  G.inKeep = G.inSky = false; G.inGrotto = null;
  Object.assign(d, { pos: at.toArray(), facing: face, inKeep: false, inSky: false, hearts: Math.min(3, player.maxHearts), checkpoint: null, stage: stageLabel() });
  [G.inKeep, G.inSky, G.inGrotto] = was;
  const slot = pickSlot();
  writeSave(slot, d);
  sfx('sigil', { vol: 0.6 });
  bootSlot(seed, slot);
}
function updateGameOver(dt, inp) {
  G.goT += dt;
  player.update(dt, null, 0, world, enemies);
  camera.position.y += dt * 0.25;
  camera.lookAt(player.pos.x, player.pos.y + 0.4, player.pos.z);
  if (G.goStage === 'plate') {
    if (G.goT > 3.5 || (G.goT > 0.6 && (inp.confirm || inp.use || inp.sword || inp.jump || inp.pause || inp.roll))) {
      G.goStage = 'menu';
      $('goplate').classList.add('hidden');
      $('gomenu').classList.remove('hidden');
      renderGO();
    }
    return;
  }
  menuNav(inp, $('golist'), () => G.goSel, (k) => { G.goSel = k; }, renderGO);
  if (inp.confirm || inp.use) goItems()[G.goSel].a();
}

window.__game.theEnd = theEnd;

function updateFairy(dt, t) {
  if (G.fairy) {   // a storyboard is flying Pip
    fairy.position.lerp(G.fairy, 1 - Math.exp(-dt * 30));
    wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
    fairy.lookAt(camera.position);
    U.uPtPos.value.copy(fairy.position);
    return;
  }
  const f = player.facing;
  let want = player.pos.clone().add(V(Math.cos(f) * -0.45, 1.25 + Math.sin(t * 2.3) * 0.08, -Math.sin(f) * -0.45 - Math.cos(f) * 0.1));
  if (player.target) want = player.target.center.add(V(0, 1.1 * player.target.T.scale * (player.target.isBoss ? 1.8 : 1) + Math.sin(t * 4) * 0.08, 0));
  else if (G.state === 'play' && hud.promptAt) want = hud.promptAt.clone().lerp(player.pos.clone().add(V(0, 1.4, 0)), 0.18).add(V(Math.sin(t * 2.1) * 0.08, 0.25 + Math.sin(t * 3.3) * 0.08, Math.cos(t * 1.7) * 0.08));   // (by the chest, the lever, whoever you'd talk to)
  else if (G.state === 'play' && player.speed < 0.2 && player.state === 'free') {
    G.idleT = (G.idleT || 0) + dt;
    if (G.idleT > 2.5) {
      const open = world.shrines.filter((s) => (G.huntOn ? !G.beasts[s.k] : !G.swordDrawn && !s.collected));
      const tgt = open.length ? open.sort((a, b) => Math.hypot(a.x - player.pos.x, a.z - player.pos.z) - Math.hypot(b.x - player.pos.x, b.z - player.pos.z))[0] : { x: 0, z: 0 };
      want.addScaledVector(V(tgt.x - player.pos.x, 0, tgt.z - player.pos.z).normalize(), 1.1 + Math.sin(t * 3) * 0.2);
    }
  } else G.idleT = 0;
  fairy.position.lerp(want, 1 - Math.exp(-dt * 5));
  wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 40) * 0.6); });
  fairy.lookAt(camera.position);
  U.uPtPos.value.copy(fairy.position);
  const wide = !!G.nightLight, k = 1 - Math.exp(-dt * 4);
  U.uPtRange.value += ((wide ? 13 : 3.5) - U.uPtRange.value) * k;
  U.uPtCol.value.lerp(wide ? NIGHT_COL : PIP_COL, k);
}
const PIP_COL = U.uPtCol.value.clone(), NIGHT_COL = new THREE.Color(0.85, 0.88, 1.0);

// the keep map (rooms you've seen; all of them with the map; the throne and chests with the compass)
const kmap = $('kmap'), kctx = kmap.getContext('2d');
function drawKeepMap(cv = kmap, C = 13, big = false) {
  if (!big) kmap.classList.toggle('hidden', !G.inKeep || !dun.hasMap || !!G.mapOpen);
  if (!G.inKeep || (!big && !dun.hasMap)) return;
  const kctx = cv.getContext('2d'), kmap0 = cv;
  const R = dun.rooms, xs = R.flatMap((r) => (r.long ? [r.gx, r.ex] : [r.gx])), zs = R.flatMap((r) => (r.long ? [r.gz, r.ez] : [r.gz]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const W = (x1 - x0 + 1) * C + 8, H = (z1 - z0 + 1) * C + 8;
  if (!big && (kmap0.width !== W || kmap0.height !== H)) { kmap0.width = W; kmap0.height = H; }
  if (big) { kctx.fillStyle = '#100c20'; kctx.fillRect(0, 0, cv.width, cv.height); kctx.save(); const k = Math.min(cv.width / W, cv.height / H); kctx.translate((cv.width - W * k) / 2, (cv.height - H * k) / 2); kctx.scale(k, k); }
  const gx = (r) => (r.long ? Math.min(r.gx, r.ex) : r.gx), gz = (r) => (r.long ? Math.max(r.gz, r.ez) : r.gz);
  const cw = (r) => (r.long && r.gx !== r.ex ? 2 : 1), ch = (r) => (r.long && r.gz !== r.ez ? 2 : 1);
  const px = (r) => 4 + (gx(r) - x0) * C, pz = (r) => 4 + (z1 - gz(r)) * C;
  if (!big) kctx.clearRect(0, 0, W, H);
  const seen = (r) => r.visited || dun.hasMap;
  for (const d of dun.doors) {
    if (!seen(d.ra) || !seen(d.rb)) continue;
    kctx.fillStyle = d.opened || d.req === 'open' ? '#b8a8c8' : '#6a5a7a';
    const ax = px(d.ra) + (C * cw(d.ra)) / 2, az = pz(d.ra) + (C * ch(d.ra)) / 2, bx = px(d.rb) + (C * cw(d.rb)) / 2, bz = pz(d.rb) + (C * ch(d.rb)) / 2;
    kctx.fillRect(Math.min(ax, bx) - 1, Math.min(az, bz) - 1, Math.abs(bx - ax) + 2, Math.abs(bz - az) + 2);
  }
  const blink = Math.floor(G.time * 3) % 2 === 0;
  for (const r of R) {
    if (!seen(r)) continue;
    kctx.fillStyle = r === dun.cur ? (blink ? '#ffd060' : '#c89a30') : r.visited ? '#8a7aa0' : '#3a3050';
    kctx.fillRect(px(r) + 1, pz(r) + 1, C * cw(r) - 2, C * ch(r) - 2);
    if (dun.hasCompass && r.type === 'throne') { kctx.fillStyle = '#ff3a2a'; kctx.fillRect(px(r) + C / 2 - 2, pz(r) + C / 2 - 2, 4, 4); }
    if (dun.hasCompass && r.chest && !r.chest.open) { kctx.fillStyle = '#ffe070'; kctx.fillRect(px(r) + C - 5, pz(r) + 2, 3, 3); }
  }
  if (big) kctx.restore();
}

// the twisting hall: the view rolls and breathes
function twistView(dt) {
  G.twistW = (G.twistW || 0) + ((dun.twist || 0) - (G.twistW || 0)) * (1 - Math.exp(-dt * 2));
  const w = G.twistW, t = G.time;
  if (w > 0.01) camera.rotateZ(Math.sin(t * 0.75) * 0.38 * w);
  const fov = baseFov + Math.sin(t * 1.3) * 7 * w;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

function updateAtmosphere(dt, at) {
  const { w, hub } = world.weights(at.x, at.z);
  const ws = [hub, ...w.map((v) => v * (1 - hub))];
  const src = [HUB, ...BIOMES];
  const night = G.storm;
  if (G.inKeep || G.inGrotto || G.inGharn || G.inJail) {
    const k = 1 - Math.exp(-dt * 3), A = G.inJail ? KEEP_ATM : G.inGharn ? (gk.dark ? (G.nightLight ? GHARN_LIT : GHARN_DARK) : gk.bonesDark ? GHARN_BONES : GHARN_ATM) : G.inSky && G.shadeDark ? SHADE_DARK : G.inGrotto ? (G.inGrotto.fountain ? FOUNTAIN_ATM : GROTTO_ATM) : G.inSky ? SKY_ATM : KEEP_ATM;
    for (const key of ['fog', 'zen', 'sun', 'amb']) atm[key].lerp(new THREE.Color(...A[key]), k);
    { const lit = G.inKeep && !G.inSky && dun?.cur ? dun.litLevel?.(dun.cur) || 0 : 0; if (lit) { atm.amb.lerp(new THREE.Color(0.62, 0.5, 0.42), lit * 0.5 * k); atm.sun.lerp(new THREE.Color(0.85, 0.62, 0.42), lit * 0.4 * k); } }   // (a room's braziers lit: warmer, brighter)
    atm.near += (A.near - atm.near) * k;
    atm.far += (A.far - atm.far) * k;
    atm.snow = 0;
    sky.material.uniforms.uZen.value.copy(atm.zen);
    U.uFogCol.value.copy(atm.fog); U.uSunCol.value.copy(atm.sun); U.uAmb.value.copy(atm.amb);
    U.uFogNear.value = atm.near; U.uFogFar.value = atm.far;
    renderer.setClearColor(atm.fog);
    return;
  }
  const mix = (key) => [0, 1, 2].map((c) => src.reduce((s, b, i) => s + b[key][c] * ws[i], 0) * (1 - night) + NIGHT[key][c] * night);
  const num = (key) => src.reduce((s, b, i) => s + b[key] * ws[i], 0) * (1 - night) + NIGHT[key] * night;
  const k = G.airSnap ? 1 : 1 - Math.exp(-dt * 1.5);
  atm.fog.lerp(new THREE.Color(...mix('fog')), k);
  atm.zen.lerp(new THREE.Color(...mix('zen')), k);
  atm.sun.lerp(new THREE.Color(...mix('sun')), k);
  atm.amb.lerp(new THREE.Color(...mix('amb')), k);
  atm.near += (num('near') - atm.near) * k;
  atm.far += (num('far') - atm.far) * k;
  atm.snow += (ws[3] * (1 - night) - atm.snow) * k;
  // lightning
  const fl = Math.max(0, G.flashT);
  const flash = fl > 0 ? (Math.sin(fl * 60) > 0 ? 1 : 0.4) * Math.min(1, fl * 6) : 0;
  U.uFogCol.value.copy(atm.fog).lerp(new THREE.Color(0.75, 0.78, 0.95), flash * 0.6);
  U.uSunCol.value.copy(atm.sun).lerp(new THREE.Color(1.3, 1.3, 1.5), flash * 0.7);
  U.uAmb.value.copy(atm.amb).lerp(new THREE.Color(0.9, 0.92, 1.1), flash * 0.7);
  // (a long view: Gharn's fortress rising, or standing over you)
  // (eased in and out over a couple of seconds: coming up on the fortress, the far hills thin into view, never a pop)
  const seeWant = Math.max(G.farSee || 0, G.fortSee || 0, G.racing ? 230 : 0);
  const see = (G.seeNow = (G.seeNow ?? seeWant) + (seeWant - (G.seeNow ?? seeWant)) * (1 - Math.exp(-dt * (G.cine || G.state !== 'play' ? 6 : 0.9))));
  U.uFogNear.value = Math.max(atm.near, see * 0.35);
  U.uFogFar.value = Math.max(atm.far, see);
  sky.material.uniforms.uZen.value.copy(atm.zen).lerp(new THREE.Color(0.6, 0.6, 0.85), flash * 0.8);
  renderer.setClearColor(atm.fog);
}

// ---------------------------------------------------------------- the world's loops, from where they are (audio.js)
// every flame crackles where it burns: the hub's braziers, the keeps' torches and braziers, the fortress roof, the
// jail's sconces, Gharn's braziers. A flame that's out (or a place that's hidden) is quiet
const FIRES = new Map();
let fireScan = 0;
const shownAll = (o) => { for (let v = o; v; v = v.parent) if (v.visible === false) return false; return true; };
function fireList() {
  const out = [];
  for (const b of world.braziers || []) out.push([b.flame, 0.7]);
  for (const d of [keep, skyBase]) for (const f of d?.flames || []) out.push([f.m, 0.55]);
  for (const m of [fortress, jail, gk]) for (const f of m?.flames || []) out.push([f, 0.6]);
  for (const b of gk?.braziers || []) out.push([b.f, 0.9]);
  return out;
}
function updateFires(dt) {
  if ((fireScan -= dt) > 0) return;
  fireScan = 0.5;
  const seen = new Set();
  for (const [o, vol] of fireList()) {
    if (!o?.isObject3D) continue;
    seen.add(o);
    let e = FIRES.get(o);
    if (!e) { e = audio.emitter('torchloop', V(0, 0, 0), { vol, ref: 2.2, far: 24 }); FIRES.set(o, e); }
    o.getWorldPosition(e.pos);
    e.on = shownAll(o);
  }
  for (const [o, e] of FIRES) if (!seen.has(o)) { audio.drop(e); FIRES.delete(o); }
}
// Mossgrove's river runs loud along its banks, its lake laps
for (const [i, [x, z]] of (world.river || []).entries()) if (i % 5 === 2) audio.emitter('brook', V(x, world.terrain(x, z) + 0.8, z), { vol: 0.75, ref: 5, far: 34 });
if (world.lake) audio.emitter('brook', V(world.lake.x, world.terrain(world.lake.x, world.lake.z) + 0.8, world.lake.z), { vol: 0.35, ref: world.lake.r, far: world.lake.r + 30 });
// the tournament's crowd murmurs from behind the line
const CROWD = audio.emitter('crowdloop', V(0, -999, 0), { vol: 0.55, ref: 6, far: 70 });
function updateCrowd() {
  const c = archery.on && archery.crowd?.length ? archery.crowd : null;
  CROWD.on = !!c;
  if (c) { CROWD.pos.set(0, 0, 0); for (const n of c) CROWD.pos.add(n.pos); CROWD.pos.multiplyScalar(1 / c.length).y += 1.4; }
}

function updateWeather(dt) {
  G.storm += (G.stormWant - G.storm) * (1 - Math.exp(-dt * 0.35));
  G.flashT -= dt;
  if (G.storm > 0.4) {
    G.lightT -= dt;
    if (G.lightT <= 0) { G.lightT = rnd(4, 10); G.flashT = 0.28; G.thunderT = rnd(0.2, 1.2); }
  }
  if (G.thunderT > 0) { G.thunderT -= dt; if (G.thunderT <= 0) { sfx('thunder', { vol: 0.8 + G.storm * 0.4 }); fx.shake = Math.max(fx.shake, 0.25); } }
  const c = camera.position;
  rainMat.opacity = Math.min(0.6, G.storm * 0.7);
  rain.visible = rainMat.opacity > 0.02;
  if (rain.visible) {
    const a = rainGeo.attributes.position;
    for (let i = 0; i < rainN; i++) {
      let y = a.getY(i * 2) - dt * 22, x = a.getX(i * 2) - dt * 4;
      if (y < -6) y += 22;
      if (x < -22) x += 44;
      const z = a.getZ(i * 2);
      a.setXYZ(i * 2, x, y, z);
      a.setXYZ(i * 2 + 1, x - 0.12, y - 0.7, z);
    }
    a.needsUpdate = true;
    rain.position.set(c.x, c.y, c.z);
  }
  const quiet = () => { audio.amb('birds', 0); audio.amb('crickets', 0); };
  if (under()) { rain.visible = false; audio.amb('rain', 0); audio.amb('wind', 0.06); quiet(); return; }
  if (G.inKeep || G.inGharn || G.inJail) { rain.visible = false; audio.amb('rain', 0); audio.amb('wind', (G.inSky ? 0.45 : 0.15) + (dun.wind || 0) * 0.8); quiet(); return; }
  audio.amb('rain', G.storm * 0.9);
  // each land's own air: birds over Mossgrove and the village, insects in the deep woods, a dry breeze over the dunes
  const at = G.state === 'title' ? V(0, 0, 0) : player.pos, { w, hub } = world.weights(at.x, at.z), day = 1 - G.storm;
  const wood = w[0] * (1 - hub), dune = w[1] * (1 - hub);
  audio.amb('wind', Math.max(atm.snow * 0.6, G.storm * 0.5, dune * 0.16 * day));
  audio.amb('birds', (wood * 0.85 + hub * 0.4) * day * 0.9);
  audio.amb('crickets', wood * 0.22 * day);
}

function updateBits(dt) {
  for (const b of bits) {
    if (!b.visible) continue;
    const u = b.userData;
    u.life -= dt;
    u.v.y -= 9.8 * dt;
    b.position.addScaledVector(u.v, dt);
    b.rotation.x += dt * 9; b.rotation.y += dt * 7;
    if (u.life <= 0) b.visible = false;
  }
  for (let i = pickups.length - 1; i >= 0; i--) {
    const m = pickups[i], u = m.userData;
    if (u.chained || (u.still && !m.visible)) continue;   // (riding home in the Chainshot's claw; put away with its climb)
    u.life -= dt;
    if (u.still) m.position.y = u.base + Math.sin(G.time * 2.5 + i) * 0.12;
    else {
      const g = world.ground(m.position.x, m.position.z, m.position.y) + (u.orb ? 0.55 : u.gem ? 0.5 : 0.35);   // (a gem's long point clear of the grass)
      if (u.vx) { m.position.x += u.vx * dt; m.position.z += u.vz * dt; const fr = Math.exp(-dt * 2.2); u.vx *= fr; u.vz *= fr; }
      if (u.rest) m.position.y = g + Math.sin(G.time * 3 + i) * (u.orb ? 0.1 : 0.06);
      else {
        u.vy -= 12 * dt;
        m.position.y += u.vy * dt;
        if (m.position.y <= g) { m.position.y = g; if (u.vy < -3) u.vy = -u.vy * 0.4; else u.rest = true; }   // a bounce or two
      }
    }
    m.rotation.y += dt * (u.spin || 3);
    if (u.glow) u.glow.material.opacity = (u.gem ? 0.42 : 0.75) + Math.sin(G.time * 5 + i) * 0.18;
    if (u.gem && Math.random() < dt * 1.6) fx.sprite(m.position.clone().add(V(rnd(-0.1, 0.1), 0.15 + Math.random() * 0.1, rnd(-0.1, 0.1))), 0xffffff, { life: 0.22, size: 0.26 });
    if (u.mp && Math.random() < dt * 5) fx.sprite(m.position.clone().add(V(rnd(-0.12, 0.12), 0, rnd(-0.12, 0.12))), 0x6aff90, { v: V(0, 0.6, 0), life: 0.6, size: 0.12 });
    const rm = riding(), c = rm ? rm.pos.clone().add(V(0, 0.7, 0)) : player.pos.clone().add(V(0, 0.6, 0)), d = m.position.distanceTo(c);   // (in the saddle: ride over them)
    if (d < (u.still ? 1.2 : rm ? 3.4 : 2.6)) m.position.lerp(c, 1 - Math.exp(-dt * 8));
    if (d < (rm ? 1.1 : 0.6) && !player.dead && !(u.container && coop.gate('heart'))) {
      if (u.coin) {
        setCoins(G.coins + u.coin);
        const col = GEM[u.coin][1], at = m.position.clone();
        fx.sparks(at, col, 10, 3);
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; fx.sprite(at, k % 2 ? col : 0xffffff, { v: V(Math.cos(a) * 2.4, 1.4, Math.sin(a) * 2.4), life: 0.45, size: 0.16 }); }
        fx.sprite(at, 0xffffff, { life: 0.25, size: 1.3 });
        sfx(u.coin >= 5 ? 'gembig' : 'gem', { rate: u.coin >= 20 ? 0.85 : 0.96 + Math.random() * 0.1, vol: 0.75 });
        u.life = 0;
        if (u.coin >= 50 && !riding()) holdUp('gems', u.coin >= 100 ? 'YELLOW GEM' : 'PURPLE GEM', [u.coin >= 100 ? 'A yellow gem! A hundred, all in one!' : 'A purple gem! That\'s fifty in one.'], null, makeGemBundle(u.coin));
        scene.remove(m); pickups.splice(i, 1);
        continue;
      }
      if (u.mp) {
        setMP(G.mp + u.mp);
        const at = m.position.clone();
        fx.sparks(at, 0x6aff90, 12, 3);
        fx.motes(at, () => player.pos.clone().add(V(0, 1, 0)), 5, 0x8affb0);
        sfx(u.orb ? 'magic' : 'magicfill', { rate: u.orb ? 1.1 + Math.random() * 0.12 : 1, vol: u.orb ? 0.6 : 0.85 });   // (the boots' hum, in a chord)
        u.life = 0;
        scene.remove(m); pickups.splice(i, 1);
        continue;
      }
      if (u.container) {
        player.maxHearts = Math.min(12, player.maxHearts + 1);
        player.hearts = player.maxHearts;
        coop.did('heart', player.maxHearts);
        hud.banner('HEART CONTAINER', '');
        fx.sparks(m.position.clone(), 0xffd060, 20, 5);
        fx.ring(player.pos.clone(), 0xff6070, 3, 0.5);
        sfx('sigil');
        if (G.beasts.every(Boolean) && !G.beastsDone) { G.beastsDone = true; onBeastsDone(); }
      } else player.hearts = Math.min(player.maxHearts, player.hearts + (u.still ? player.maxHearts : 1));
      hud.hearts(player.hearts, player.maxHearts);
      fx.sparks(m.position.clone(), 0xff6070, 8, 3);
      sfx('heart');
      u.life = 0;
    }
    if (u.life <= 0) { scene.remove(m); pickups.splice(i, 1); }
  }
}

function updateSnow(dt) {
  snowMat.opacity = Math.min(0.9, atm.snow * 1.2);
  snow.visible = snowMat.opacity > 0.02;
  if (!snow.visible) return;
  const a = snowGeo.attributes.position, c = camera.position;
  for (let i = 0; i < snowN; i++) {
    let x = a.getX(i), y = a.getY(i) - dt * (1.2 + (i % 5) * 0.2);
    const z = a.getZ(i);
    x += Math.sin(y * 0.7 + i) * dt * 0.3;
    if (y < -12) y += 24;
    a.setXYZ(i, x, y, z);
  }
  a.needsUpdate = true;
  snow.position.set(Math.floor(c.x / 40) * 40, c.y, Math.floor(c.z / 40) * 40);
}

// ---------------------------------------------------------------- co-op: the treehouse lamp's lobbies (coop.js, lobby-worker/)
const coop = new Coop({ scene, world, player, gltf, G, hud, sfx, fx, enemies, keep, skyBase, seed, audio, MENU, MP_MAX, PIP, pipSay: (t, k, e) => pipSay(t, k, e),
  snapshot, setCoins, setMP, startStory, shot, gameOver, lockPointer, openMenu, renderMenu, grab, setPause, riding, grunts, grottos, ghosts,
  bosses: { thief: boss, boar: beasts[0], maw: beasts[1], yak: beasts[2], rider, throne, wisp, shell, shade, warlord, ...WARDENS },
  snapCam: () => { rig.yaw = player.facing + Math.PI; rig.snap = true; } });
window.__game.coop = coop; window.__game.renderer = renderer; window.__game.scene = scene;   // (debug: the perf and soak tools)
coop.onMg = onCoopMg;
window.__game.enterKeep = () => enterKeep(); window.__game.holdUp = (...a) => holdUp(...a);   // (debug, tests)
// ---------------------------------------------------------------- co-op: what the others see of this hero, and of theirs
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
// an arrow: a ghost of it flies in the other heroes' games (their foes take its hit from this game, as all hits are shared)
function shotOut(p, v, grav, fire) { if (coop.live) coop.send({ t: 'sh', p: p.toArray().map(r2), v: v.toArray().map(r2), g: grav || 0, f: fire ? 1 : 0 }); }
coop.onShot = (m) => { sfx(m.f ? 'firearrow' : 'arrow', { at: V(...m.p), vol: 0.6 }); proj.fire(V(...m.p), V(...m.v), { color: m.f ? 0xff7020 : 0xffe8b0, grav: m.g, arrow: true, friendly: true, ghost: true, r: 0.25, life: 3, fire: !!m.f }); };
// something held up (a chest's find, a gift): its kind, its words, where it is against the hero, which way, how big
coop.heldOut = () => {
  const h = G.held, o = h?.obj;
  if (!o?.parent) return null;
  const q = o.quaternion, p = player.pos;
  return [h.kind, h.title || '', r2(o.position.x - p.x), r2(o.position.y - p.y), r2(o.position.z - p.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w), r3(o.scale.x)];
};
// ...and the same thing made here, for another hero's hands (the jars from their kind, the rest from their maker)
coop.heldModel = (kind, title) => {
  const JARS = ['potion', 'empty', 'fish', 'poop', 'pixie'];
  try {
    if (JARS.includes(kind)) return makeJar(kind);
    if (kind === 'key') return /GHARN/.test(title) ? gharnKey() : propOf(keep.tpl.Key, 2);
    if (kind === 'boss') return propOf(XT.BossKey, 1.5);
    if (kind === 'map') return makeMapProp();
    if (kind === 'boots') return propOf(skyTpl.Boots, 0.72);
    if (kind === 'sack') return makeGemSack(/BIG/.test(title));
    if (kind === 'gems') return makeGemBundle(20);
    if (kind === 'ocarina') return propOf(XT.Ocarina, 1);
    if (kind === 'chain') return propOf(keep.tpl.Chainshot, 0.9);
    if (kind === 'hammer') return propOf(skyTpl.Hammer, 1);
  } catch { /* (an item this game can't make yet: none shown) */ }
  return null;
};
// HERO 1 leads the party in and out of places: a guest is taken along (as soon as they're free), and stood beside them
function travelTo(w) {
  const cur = coop.place();
  if (!w || w === cur) return;
  coop.going = true;
  try {
    const on = riding(); if (on) on.dismount(player);
    if (cur === 'k') leaveKeep(); else if (cur === 's') leaveSky(); else if (cur === 'j') leaveJail(); else if (cur === 'h') leaveGharn(); else if (cur[0] === 'g') leaveGrotto();
    if (w === 'k') enterKeep(); else if (w === 's') enterSky(); else if (w === 'j') enterJail(); else if (w === 'h') enterGharn(true); else if (w[0] === 'g') enterGrotto(+w.slice(1) || 0);
  } finally { coop.going = false; }
}
coop.onGo = (m) => {
  if (G.state !== 'play' || G.cine || G.talking || G.wheel || player.dead || player.state === 'dead') return false;   // (not yet: once free)
  const w = m.w;
  travelTo(w);
  if (Array.isArray(m.at)) {   // beside HERO 1 (each guest their own side)
    const f = m.at[3] || 0, F = V(Math.sin(f), 0, Math.cos(f)), R = V(F.z, 0, -F.x), s = coop.slot === 2 ? 1 : -1;
    const p = V(m.at[0], m.at[1], m.at[2]).addScaledVector(F, -1.0).addScaledVector(R, 1.3 * s); p.y = world.ground(p.x, p.z, m.at[1] + 1.2);
    if ([p.x, p.y, p.z].every(Number.isFinite) && Math.abs(p.y - m.at[1]) < 2) { player.spawn(p, f); rig.yaw = f + Math.PI; rig.snap = true; }
  }
  hud.flash('flash', 0.6); sfx('beam', { rate: 1.3, vol: 0.7 }); fx.ring(player.pos.clone(), coop.colorOf(coop.slot), 2.2, 0.5);
  hud.toast(w === 'o' ? 'HERO 1 TOOK THE PARTY BACK OUT' : `HERO 1 TOOK THE PARTY INTO ${({ k: 'THE KEEP', s: 'THE SKY BASE', j: "GHARN'S JAIL", h: "GHARN'S HALL" })[w] || 'A GROTTO'}`);
  return true;
};

// ---------------------------------------------------------------- co-op: scenes
// HERO 1's story scenes (partyStory) are the party's. While one plays there, ~10 times a second every guest gets its
// shot, the line in the box, the villagers as they stand there, the spot each guest stands on, what was sounded and
// shown since (sounds, cards, flashes, sparks), the music, the weather, the shake, and its stages (Bram's hall, the
// past, the fortress rising, the sky base). Each guest is brought to watch, wherever they are, as soon as they're free
// (not in a talk, a game or a menu), stood beside HERO 1 and kept there; pause skips it. It ends for them when it ends
// there, when HERO 1 stops sending or leaves. The line's arrow never shows for a watcher: HERO 1 turns the pages.
// Everything else said (a talk, the shop, Pip in a scene of a hero's own) goes to the others as a speech bubble over
// whoever's speaking, that hero or the villager: nobody's taken anywhere for it
const PARTYREC = { ev: [], quiet: /^(blip|tick)$/ };
const vec3 = (p) => (p && Number.isFinite(p.x) ? [r2(p.x), r2(p.y), r2(p.z)] : null);
const evOut = (x) => (x?.isVector3 ? { v: vec3(x) } : typeof x === 'number' ? Math.round(x * 1000) / 1000 : x);
const evIn = (x) => (x == null ? undefined : x.v ? V(...x.v) : x);
const recording = () => coop.live && coop.slot === 1 && G.state === 'cine' && !!G.cine?.party;
// what a party scene sounds and shows, recorded as it happens (the originals replay it in a watching game)
const SFX0 = audio.sfx.bind(audio), MUS0 = audio.music.bind(audio), HUD0 = {}, FX0 = {};
audio.sfx = (name, o) => { if (recording() && !PARTYREC.quiet.test(name) && PARTYREC.ev.length < 90) PARTYREC.ev.push(['s', name, r2(o?.vol ?? 1), r2(o?.rate ?? 1), vec3(o?.at)]); return SFX0(name, o); };
for (const k of ['card', 'banner', 'flash']) {
  HUD0[k] = hud[k].bind(hud);
  hud[k] = (...a) => { if (recording() && PARTYREC.ev.length < 90) PARTYREC.ev.push(['h', k, ...a.map(evOut)]); return HUD0[k](...a); };
}
for (const k of ['ring', 'sparks', 'shatter', 'puff', 'dust', 'splash']) {
  FX0[k] = fx[k].bind(fx);
  fx[k] = (...a) => { if (recording() && PARTYREC.ev.length < 60) PARTYREC.ev.push(['x', k, ...a.map(evOut)]); return FX0[k](...a); };
}
{ const rv = fortress.reveal.bind(fortress); fortress.reveal = (u) => { fortress.revealU = u; return rv(u); }; }   // (how far it's risen: for the stage)
function applyEv(ev) {
  for (const e of ev || []) {
    try {
      if (e[0] === 's') SFX0(e[1], { vol: e[2], rate: e[3], at: e[4] ? V(...e[4]) : null });
      else if (e[0] === 'h') HUD0[e[1]]?.(...e.slice(2).map(evIn));
      else if (e[0] === 'x') FX0[e[1]]?.(...e.slice(2).map(evIn));
    } catch { /* (a sound or a spark this game can't make: skipped) */ }
  }
}
// the past Bram tells and his hall: stages a party scene builds, built the same in a watching game
const STAGE = { hidden: [] };
function pastIn() {
  hall.teardown();
  STAGE.hidden = npcs.list.filter((n) => n.root.visible);
  for (const n of STAGE.hidden) { n.root.visible = false; if (n.blob) n.blob.visible = false; }
  player.root.visible = false; fairy.visible = false; G.fairy = null;
  past.build();
  past.stormWas = [G.storm, G.stormWant]; G.storm = G.stormWant = 1; G.lightT = 0.6;   // (that day was a storm: his magic)
}
function pastOut() {
  past.teardown();
  pastStorm();
  for (const n of STAGE.hidden) n.root.visible = true;
  STAGE.hidden = [];
  player.root.visible = true; fairy.visible = true;
}
// where each guest stands for HERO 1's scene: beside and a step behind (one each side, the next further back), on
// clear ground. Set from where HERO 1 stands as it starts, and again only when they've moved on (no hopping about)
const STAND = { a: null, f: 0 };
function standSpots() {
  const P = player.pos;
  if (!STAND.a || STAND.a.distanceTo(P) > 3) { STAND.a = P.clone(); STAND.f = Number.isFinite(player.facing) ? player.facing : 0; }
  const A = STAND.a, F = V(Math.sin(STAND.f), 0, Math.cos(STAND.f)), R = V(F.z, 0, -F.x), out = {}, taken = [];
  const ok = (q) => [q.x, q.y, q.z].every(Number.isFinite) && Math.abs(q.y - A.y) < 1.5 && !world.pointSolid?.(q.clone().add(V(0, 0.9, 0))) && q.distanceTo(A) > 0.9 && taken.every((t) => t.distanceTo(q) > 1.0);
  [...coop.peers.keys()].filter((s) => s !== 1).sort((a, b) => a - b).forEach((s, i) => {
    const k = i % 2 ? -1 : 1, b = i < 2 ? 0 : 1.1;
    for (const [f, r] of [[-1.0 - b, 1.4 * k], [-1.7 - b, 0.7 * k], [0.4, 1.7 * k], [-1.0 - b, -1.4 * k], [-2.4 - b, 0], [1.2, 1.4 * k]]) {
      const q = A.clone().addScaledVector(F, f).addScaledVector(R, r);
      q.y = world.ground(q.x, q.z, A.y + 1.2);
      if (ok(q)) { taken.push(q); out[s] = [r2(q.x), r2(q.y), r2(q.z), r3(STAND.f)]; break; }
    }
    out[s] ||= [r2(A.x), r2(A.y), r2(A.z), r3(STAND.f)];   // (no room anywhere: right by them)
  });
  return out;
}
const SCENE = { t: 0, on: false, id: 0, bOn: false, bt: 0 };
function partyMsg() {
  const L = G.camLook || camera.position.clone().add(V(0, 0, -1).applyQuaternion(camera.quaternion));
  const m = { t: 'sc', p: 1, id: SCENE.id, w: coop.place(), c: [...camera.position.toArray(), ...L.toArray()].map(r2), st: standSpots(), np: [],
    mu: audio.musicName ?? null, wx: [r2(G.storm || 0), r2(G.stormWant || 0)],
    sg: { nf: film.on ? r2(film.T) : -1, ...(G.flockBusy && !film.on ? { hc: flock.out() } : {}), pa: past.on ? r2(past.T) : -1, ha: hall.built ? 1 : 0, fo: fortress.revealU ?? -1, fs: G.farSee || 0, is: isle.shown && !isle.gone ? (isle.beam.visible ? 2 : 1) : 0, sw: world.swordStone && !world.swordStone.visible ? 1 : 0, su: G.summit ? 1 : 0 } };
  if (fx.shake > 0.02) m.sh = r2(fx.shake);
  if (box.open) m.bx = [box.nameEl.textContent || '', box.full, box.nameEl.style.color || '#ffd060'];
  const near = npcs.list.filter((n) => n.root.visible && n.pos.distanceTo(L) < 22).sort((a, b) => a.pos.distanceTo(L) - b.pos.distanceTo(L)).slice(0, 8);
  for (const n of near) m.np.push(npcs.poseOf(n, G.talking === n && box.typing));
  if (PARTYREC.ev.length) m.ev = PARTYREC.ev.splice(0, 90);
  return m;
}
// who's saying the line in the box: the villager in the talk, one of that name close by, Ollo on his carpet
function speakerOf(name) {
  if (!name) return null;
  if (G.talking?.f?.name === name) return G.talking;
  if (npcs.merchant?.f?.name === name) return npcs.merchant;
  return npcs.list.find((n) => n.f.name === name && n.pos.distanceTo(player.pos) < 30) || null;
}
function sceneOut(dt) {
  if (AFTER.k && G.state === 'play' && !G.watch) runAfter();
  const c = G.cine, party = recording() && !!c.story;
  if (!party) { if (SCENE.on) { SCENE.on = false; PARTYREC.ev.length = 0; coop.send({ t: 'sc', end: 1, id: SCENE.id }); } }
  else {
    if (!SCENE.on) { SCENE.on = true; SCENE.id = (SCENE.id + 1) % 1e6; SCENE.t = 1; STAND.a = null; }
    if ((SCENE.t += dt) >= 0.1) { SCENE.t = 0; coop.send(partyMsg()); }
  }
  // a talk of this hero's own (a villager, the shop, Pip, something held up): a bubble over them for the others
  const talk = coop.live && box.open && !party && ((G.state === 'cine' && c && !c.watch) || SHOPTALK.on);
  if (!talk) { if (SCENE.bOn) { SCENE.bOn = false; coop.send({ t: 'sc', b: 1, end: 1 }); } return; }
  if ((SCENE.bt += dt) < 0.2 && SCENE.bOn) return;
  SCENE.bOn = true; SCENE.bt = 0;
  const name = box.nameEl.textContent || '', who = speakerOf(name);
  const m = { t: 'sc', b: 1, w: coop.place(), n: name, tx: box.full, col: box.nameEl.style.color || '#ffd060', k: who?.f?.key || null, pip: name === 'PIP' ? 1 : 0 };
  if (who && npcs.list.includes(who)) m.np = [npcs.poseOf(who, box.typing)];
  coop.send(m);
}
// (a guest) the others' talks, as bubbles: over the villager talking (posed as they are there), else over that hero
const TALKPOSE = new Map();
const npcOf = (k) => (k ? npcs.list.find((x) => x.f.key === k) || (npcs.merchant?.f?.key === k ? npcs.merchant : null) : null);
function bubbleIn(m) {
  if (m.end || m.w !== coop.place()) { coop.bubbleEnd(m.from); return; }
  const h = coop.peers.get(m.from);
  if (!h) return;
  const n = npcOf(m.k);
  const at = n?.pos ? () => n.pos.clone().add(V(0, (n.f.h || 1.8) + 0.5, 0))
    : () => (h.seen && h.here ? h.pos.clone().add(V(m.pip ? 0.45 : 0, m.pip ? 3.0 : 2.8, 0)) : null);   // (over their name and hearts)
  coop.bubble(m.from, m.n, m.tx, m.col, at);
  for (const x of m.np || []) TALKPOSE.set(x.k, { x, at: performance.now() });
}
npcs.netPose = (n) => {
  const w = G.watch?.np?.[n.f.key];
  if (w) return w;
  if (G.talking === n) return null;   // (in a talk here: theirs, not the other hero's)
  const p = TALKPOSE.get(n.f.key);
  return p && performance.now() - p.at < 600 ? p.x : null;
};
// (a guest) HERO 1's story scene: watched from beside them
const WATCHED = { mu: undefined, wx: null, fs: 0, told: 0, fort: false };
coop.onScene = (m) => {
  if (m.b) { bubbleIn(m); return; }
  const W = G.watch;
  if (m.end) { if (W && W.from === m.from && W.id === m.id) W.end = true; return; }
  if (!m.p || m.from !== 1 || coop.slot === 1) return;   // (only HERO 1's are the party's)
  if (W) { if (W.from === m.from) watchIn(W, m); return; }
  if (G.watchSkip?.[1] === m.id) return;
  partyWatch(m);
};
function partyWatch(m) {
  if (player.dead || player.state === 'dead' || coop.downed) return;   // (down: the scene goes on without them)
  if (G.state !== 'play' || G.cine || G.talking || G.racing || G.voyage || archery.on || G.inIce) {   // (busy: in as soon as they're free)
    if (performance.now() - WATCHED.told > 8000 && G.state !== 'pause') { WATCHED.told = performance.now(); hud.toast('HERO 1\'S SCENE IS ON: YOU\'RE IN WHEN YOU\'RE FREE'); }
    return;
  }
  if (G.mapOpen) closeMap();
  if (G.wheel) { G.wheel = null; hud.wheel(false); }
  { const on = riding(); if (on) on.dismount(player); }
  player.target = null;
  travelTo(m.w);
  Object.assign(WATCHED, { mu: audio.musicName, wx: [G.storm, G.stormWant], fs: G.farSee || 0, fort: false });
  G.watch = { from: 1, id: m.id, m, at: performance.now(), np: {}, cam: null, spot: null, idleT: 1.2, bx: null };
  startStory([{ until: () => !G.watch || G.watch.end || performance.now() - G.watch.at > 2500, tick: watchTick }], watchEnd, 'watch');
  G.cine.watch = true; G.cine.keepArmed = true;   // (their sword where it was)
  box.el.classList.add('watch');   // (no arrow, no keys: HERO 1 turns the pages)
  G.cine.skip = () => { (G.watchSkip ||= {})[1] = G.watch?.id ?? m.id; G.watch = null; };
  watchIn(G.watch, m);
  standAt(G.watch, true);
  hud.toast('HERO 1\'S SCENE  ·  PAUSE TO SKIP');
}
function watchIn(W, m) {
  if (m.id !== W.id) { W.id = m.id; W.end = false; }   // (one scene straight into the next: the watch goes on)
  W.m = m; W.at = performance.now();
  W.np = Object.fromEntries((m.np || []).map((x) => [x.k, x]));
  applyEv(m.ev);
  if (m.mu !== undefined && m.mu !== audio.musicName) MUS0(m.mu, 1.2);
  if (m.wx) { G.storm = m.wx[0]; G.stormWant = m.wx[1]; }
  if (m.sh) fx.shake = Math.max(fx.shake, m.sh);
  stageSync(m.sg);
}
function stageSync(sg) {
  if (!sg) return;
  if (sg.ha && !hall.built) hall.build(); else if (!sg.ha && hall.built) hall.teardown();
  if (sg.pa >= 0 && !past.on) pastIn(); else if (sg.pa < 0 && past.on) pastOut();
  if (past.on && Math.abs(past.T - sg.pa) > 1.2) past.T = sg.pa;   // (the film on their clock)
  const nf = sg.nf ?? -1;
  if (nf >= 0 && !film.on) { film.build(); player.root.visible = fairy.visible = false; G.fairy = null; } else if (nf < 0 && film.on) { film.teardown(); player.root.visible = fairy.visible = true; }
  if (film.on && Math.abs(film.T - nf) > 1.2) film.T = nf;
  if (Array.isArray(sg.hc)) { G.flockBusy = true; flock.put(sg.hc, (n, o) => SFX0(n, o)); } else if (G.flockBusy) { G.flockBusy = false; flock.hide(); }
  if (sg.fo >= 0 && !G.fortRevealed) { if (!WATCHED.fort) { WATCHED.fort = true; fortress.build(true); } fortress.reveal(sg.fo); }
  G.farSee = sg.fs || 0;
  if (sg.is && !isle.shown && !isle.gone) isle.show();
  if (isle.shown && !isle.gone && sg.is) isle.beam.visible = isle.pad.visible = sg.is === 2 && !G.inKeep;
  if (sg.su && !G.summit) enterSummit();   // (up on the summit with HERO 1)
  if (sg.sw && world.swordStone?.visible) { world.takeSword(); G.beamSuck = 1.4; }   // (the sword out of the stone, the beacon pouring away)
}
function standAt(W, first) {
  const st = W.m.st?.[coop.slot];
  if (!Array.isArray(st) || !st.every(Number.isFinite)) return;
  const p = V(st[0], st[1], st[2]);
  if (W.spot && W.spot.distanceTo(p) < 2.5 && player.pos.distanceTo(p) < 2.5) return;
  W.spot = p;
  if (player.pos.distanceTo(p) < 0.8) return;
  const col = coop.colorOf(coop.slot);
  fx.ring(player.pos.clone(), col, 1.6, 0.4);
  player.spawn(p, st[3]); player.state = 'cine';
  fx.ring(p.clone(), col, 1.6, 0.4);
  if (first) { sfx('beam', { rate: 1.5, vol: 0.4 }); hud.flash('flash', 0.4); }
}
function watchEnd() {
  G.watch = null;
  box.el.classList.remove('watch');
  if (box.open) box.hide();
  box.nextEl.style.visibility = '';
  if (past.on) pastOut();
  if (film.on) { film.teardown(); player.root.visible = fairy.visible = true; }
  if (G.flockBusy) { G.flockBusy = false; flock.hide(); }
  if (hall.built) hall.teardown();
  if (WATCHED.wx) { [G.storm, G.stormWant] = WATCHED.wx; WATCHED.wx = null; }
  G.farSee = WATCHED.fs || 0;
  if (WATCHED.mu !== undefined && audio.musicName !== WATCHED.mu) MUS0(WATCHED.mu, 1.5);
  WATCHED.mu = undefined;
  player.root.visible = true;
  coop.partyEndAt = performance.now();   // (the scene's world comes with them now: coop.js reloads them into it)
  if (AFTER.k) runAfter();
}
const WATCH_IDLES = ['LookAround', 'CheckSword', 'ShiftWeight', 'ArmsCrossed', 'AdjustCap'];
function watchTick(dt) {
  const W = G.watch;
  if (!W) return;
  const m = W.m;
  if (m.w !== coop.place()) { travelTo(m.w); player.state = 'cine'; W.spot = null; }   // (the scene went in, or out)
  if ((W.idleT -= dt) <= 0) { W.idleT = 2.6 + Math.random() * 1.8; const k = WATCH_IDLES[(W.idleN = ((W.idleN ?? -1) + 1 + Math.floor(Math.random() * 2)) % WATCH_IDLES.length)]; if (player.actions[k]) player.layer(k, { fadeIn: 0.3, auto: true }); }   // (standing by: a look round, the sword checked...)
  const p = V(m.c[0], m.c[1], m.c[2]), l = V(m.c[3], m.c[4], m.c[5]);
  if (!W.cam || W.cam.distanceTo(p) > 8) { camera.position.copy(p); G.camLook = l.clone(); camera.lookAt(l); }   // (a cut there: a cut here)
  else shot(p, l, dt, 10);
  W.cam = p;
  standAt(W, false);
  // facing what the scene looks at (HERO 1, when it looks at this hero)
  const h = coop.peers.get(1), tg = l.distanceTo(player.pos) < 2.5 && h?.seen ? h.pos : l;
  if (Math.hypot(tg.x - player.pos.x, tg.z - player.pos.z) > 0.5) player.faceTo(tg.x, tg.z, 3, dt);
  if (hall.built) hall.update(dt, performance.now() / 1000);
  if (past.on) past.tick(dt);
  if (film.on) film.tick(dt, false); else if (G.flockBusy) flock.show(dt, G.time);
  if (m.bx) {
    const [n, t, col] = m.bx;
    if (!box.open || W.bx !== t) { W.bx = t; box.show(n, t, { color: col }); }
    box.update(dt, false);
    box.nextEl.style.visibility = 'hidden';   // (HERO 1 turns the pages)
  } else if (box.open) { box.hide(); W.bx = null; }
}
// what HERO 1's scene leads on to, run here once the watch is over: the end
const AFTER = { k: null };
coop.onAfter = (m) => { AFTER.k = m.k; };
function runAfter() {
  const k = AFTER.k; AFTER.k = null;
  if (k === 'end' && !G.won) { G.won = true; G.stormWant = G.storm = 0; wakeUp('free'); }   // (no save: a guest's game is HERO 1's)
}
// (a guest) HERO 1's scene hands this hero their share: the sword from the stone, the goblin bow, fire for the arrows
coop.onGive = (m) => {
  const k = m.k, at = player.pos.clone().add(V(0, 1.2, 0));
  if (k === 'sword') {
    G.swordDrawn = true; fx.setTrail(true); hud.legend = true;
    if (world.swordStone?.visible) world.takeSword();
    if (player.hasShield) player.attach('Shield', 'shieldBack');
    player.equipLegend(); player.setArmed(true); G.keepArmed = true; G.bladeGlow = true;
    hud.item(player.item); G.flashT = 0.3;
    hud.toast('THE SWORD OF THE THREE LANDS');
  } else if (k === 'bow') {
    G.hasBow = true; player.setItem('bow'); hud.item('bow');
    hud.toast('GOBLIN BOW');
  } else if (k === 'fire') {
    G.hasMagic = true; setMP(MP_MAX);
    hud.toast('FIRE ARROWS');
  } else return;
  if (player.root.visible) player.layer('Raise', { ts: 1, fadeIn: 0.2 });
  FX0.ring(at, coop.colorOf(coop.slot), 3, 0.6);
};
coop.onLeft = (slot) => { if (slot === 1 && G.watch) G.watch.end = true; TALKPOSE.clear(); };
coop.watching = () => !!G.watch;
coop.sceneParty = () => recording();
coop.heroesHidden = () => past.on || film.on;
coop.setPurse = (cap) => { G.purse = cap; purseWide(); };
// the story so far, for coop.js: a guest behind HERO 1 on any of these reloads into HERO 1's world (each one a save keeps)
coop.storyFlags = () => [G.got[0], G.got[1], G.got[2], G.metBram, ...world.shrines.map((s) => s.placed), G.bossDone, G.swordDrawn, G.huntOn, G.beasts[0], G.beasts[1], G.beasts[2], G.beastsDone,
  G.hasBow, G.throneDone, G.ghostsDone, G.skyOpen, G.wispDone, G.shellDone, G.won, G.fortRevealed, G.fortDoorSeen, (G.keyQuest || 0) >= 1, (G.keyQuest || 0) >= 2, G.fortKey, G.fortOpen,
  G.jailSeen, G.prisonerFree, G.gkHordeDone, G.gharnDone, G.kipHay, G.crewSetup, G.kitDone, G.oldSword, G.tourneyAsk, G.archeryWon, G.raceAsk,
  ...G.dens.map((n) => n === 2), roost.state === 2, ...G.gales.map((n) => n >= 1), ...G.gales.map((n) => n === 2), G.galeCharm, G.longChain, drift.state === 2, G.cradleDone, ...WARDEN_KEYS.map((k) => !!G.wardens[k]), G.cr.open, G.cr.hatched];

// ---------------------------------------------------------------- co-op: HERO 1's fights are the party's
// A boss's intro is HERO 1's scene; a guest copies the boss as it plays (coop.js), so first it's made ready here (its
// room, its stage: stageBoss). When HERO 1's fight starts, each guest goes in as soon as they're free: brought beside
// HERO 1 if they're off somewhere in the same place, locked in the room with them, the boss's bar up, its music on
const JOINED = {};
const joinKey = (key) => (/^g\d$/.test(key) ? 'ghosts' : key);   // (the sisters: one fight)
const roomOf = (dg, type) => dg.rooms.find((x) => x.type === type) || null;
function enterSummit() { G.summit = true; summit.g.visible = true; skyBase.group.visible = false; G.checkpoint = summit.spawn.clone(); }
coop.inFight = (key) => !!JOINED[joinKey(key)];
coop.stageBoss = (key) => {
  if (key === 'throne' && G.inKeep && !throne.room) { const r = roomOf(keep, 'throne'); if (r) throne.setup(r, r.throne, KEEP_Y); }
  else if (key === 'wisp' && G.inSky && !wisp.room) { const r = roomOf(skyBase, 'wisp'); if (r) wisp.setup(r, SKY_Y); }
  else if (key === 'shell' && G.inSky && !shell.room) { const r = roomOf(skyBase, 'shell'); if (r) shell.setup(r, SKY_Y); }
  else if (key === 'shade' && G.inSky && !shade.room) {
    const r = roomOf(skyBase, 'shade');
    if (!r) return;
    shade.setup(r, SKY_Y, skyBase);
    G.shadeDark = true;   // (the Mirror Hall dark, its ring of lanterns hung: as in HERO 1's)
    if (!shadeRing) { shadeRing = new LightRing(XT, glowSprite, { hub: false }); skyBase.group.add(shadeRing.g, shadeRing.links); }
    shadeRing.hang(skyBase.L(r, 0, 0, 8.5), SKY_Y + 15);
  } else if (key === 'warlord' && !G.summit && G.inSky) enterSummit();
  else if (WARDENS[key] && (!WARDENS[key].A || WARDENS[key].state === 'dormant') && (key === 'mother' ? !G.inGrotto : G.inGrotto === wardenRoom(key))) wardenPlace(key);
};
// beside HERO 1, on clear ground (a guest off elsewhere in the same place, brought to the fight)
function besideHost(h) {
  const P = h.pos;
  for (const a of [0, 1.6, -1.6, 3.1, 0.8, -0.8, 2.4, -2.4]) {
    const q = P.clone().add(V(Math.sin(a) * 1.9, 0, Math.cos(a) * 1.9));
    q.y = world.ground(q.x, q.z, P.y + 1.2);
    if ([q.x, q.y, q.z].every(Number.isFinite) && Math.abs(q.y - P.y) < 1.5 && !world.pointSolid?.(q.clone().add(V(0, 0.9, 0)))) {
      fx.ring(player.pos.clone(), coop.colorOf(coop.slot), 1.6, 0.4);
      player.spawn(q, Math.atan2(P.x - q.x, P.z - q.z)); rig.yaw = player.facing + Math.PI; rig.snap = true;
      fx.ring(q.clone(), coop.colorOf(coop.slot), 1.6, 0.4); sfx('beam', { rate: 1.5, vol: 0.4 });
      return true;
    }
  }
  return false;
}
coop.joinFight = (key) => {
  const jk = joinKey(key);
  if (JOINED[jk]) return true;
  const h = coop.peers.get(1);
  if (!h?.seen || !h.here || G.state !== 'play' || G.cine || G.talking || G.wheel || G.mapOpen) return false;   // (once free, in the same place)
  if (WARDENS[key] && (G.wardens[key] || (key === 'mother' ? G.inGrotto : G.inGrotto !== wardenRoom(key)))) return false;
  if (player.dead || player.state === 'dead' || coop.downed || G.racing || G.voyage || archery.on || G.inIce) return false;
  coop.stageBoss(key);
  { const on = riding(); if (on && !['thief', 'boar', 'maw', 'yak', 'rider'].includes(key)) on.dismount(player); }
  if (h.pos.distanceTo(player.pos) > 24) besideHost(h);
  const lock = (dg, type) => { const r = roomOf(dg, type); if (r) dg.lockIn(r); return r; };
  const beast = { boar: beasts[0], maw: beasts[1], yak: beasts[2] }[key];
  if (key === 'thief') { G.bossStarted = true; boss.startFight(); hud.bossBar(true, 'CARAPACE THIEF', 1); faceToward(boss.e.pos); }
  else if (beast) { G.checkpoint = player.pos.clone(); beast.startFight(); audio.music(beast.kind); hud.bossBar(true, beast.D.name, 1); faceToward(beast.e.pos); }
  else if (key === 'rider') startGharn();
  else if (key === 'throne') { if (!G.inKeep) return false; lock(keep, 'throne'); G.throneOn = true; throne.startFight(); hud.bossBar(true, 'LORD GHARN', 1); faceToward(throne.e?.pos || player.pos); }
  else if (jk === 'ghosts') {
    if (!G.inKeep || ghosts.active || G.ghostsDone) return false;
    const r = roomOf(keep, 'dining');
    if (!r) return false;
    G.ghostsOn = true; ghosts.endPreview(); ghosts.start(r, KEEP_Y); audio.music('ghosts', 1.5);
  } else if (key === 'wisp') { if (!G.inSky) return false; lock(skyBase, 'wisp'); G.wispOn = G.wispMet = true; wisp.startFight(); hud.bossBar(true, 'STORM WISP', 1); faceToward(wisp.e?.pos || player.pos); }
  else if (key === 'shell') { if (!G.inSky) return false; lock(skyBase, 'shell'); G.shellOn = G.shellMet = true; shell.startFight(); hud.bossBar(true, 'IRON SHELL', 1); if (G.hasHammer && player.item !== 'hammer') { player.setItem('hammer'); hud.item('hammer'); } }
  else if (key === 'shade') { if (!G.inSky) return false; lock(skyBase, 'shade'); G.shadeOn = true; shade.startFight(); hud.bossBar(true, 'SHADE', 1); }
  else if (key === 'warlord') { if (!G.summit) enterSummit(); if (h.pos.distanceTo(player.pos) > 24) besideHost(h); startDuel(); }
  else if (WARDENS[key]) { if (h.pos.distanceTo(player.pos) > (key === 'mother' ? 7 : 12)) besideHost(h); wardenFight(key); }
  else return false;
  JOINED[jk] = true;
  hud.toast('HERO 1\'S FIGHT: YOU\'RE IN!');
  return true;
};
// touch: BLINGO-style stick and buttons on phones and tablets (touch.js)
const touch = setupTouch(input, { G, hud, target: () => player.target, gear: () => ({ item: player.item, armed: player.armed, shield: player.hasShield, jar: G.jars[G.jarIdx], legend: !!hud.legend, horse: G.horseKind }) });
window.__game.touch = touch;

// ---------------------------------------------------------------- loop
let last = performance.now();
// a fault anywhere in a frame is caught where it happens, logged once (with where), and the game runs on: the next
// frame is asked for first, so nothing can stop the loop. window.__game.faults lists them (the smoke test reads it)
const FAULTS = new Map();
function fault(where, e) {
  const k = `${where}: ${e?.message || e}`;
  const n = (FAULTS.get(k) || 0) + 1;
  FAULTS.set(k, n);
  if (n === 1) console.error(`[fault] ${where}`, e);
}
window.__game.faults = () => [...FAULTS.entries()].map(([k, n]) => `${k} (x${n})`);
function frame(now) {
  requestAnimationFrame(frame);
  try { tick(now); } catch (e) { fault('frame', e); }
}
window.__game.step = (n = 1, ms = 1000 / 60) => { for (let i = 0; i < n; i++) tick(last + ms); };
window.__game.view = (ang = 0, dist = 2.6, h = 1.0) => {
  const p = player.pos, a = player.facing + ang;
  camera.position.set(p.x + Math.sin(a) * dist, p.y + h, p.z + Math.cos(a) * dist);
  camera.lookAt(p.x, p.y + 0.6, p.z);
  pipe.render(scene, camera);
};
window.__game.cam = (p, l) => { camera.position.set(...p); camera.lookAt(...l); pipe.render(scene, camera); };
function tick(now) {
  if (now < last) { last = now; return; }   // debug stepping ran ahead of real time: resync
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  let gdt = dt;
  if (G.wheel) gdt = 0;
  else if (G.hitstop > 0) { G.hitstop -= dt; gdt = 0; }
  else if (G.slow > 0) { G.slow -= dt; gdt = dt * 0.3; }
  const t = (U.uTime.value += gdt);
  const inp = input.poll();
  if (inp.any && G.state !== 'title') audio.init();   // (resumes a context the browser held back)
  updatePipSay(dt);   // (Pip's mid-play box: gives way to cutscenes and menus)
  if (G.state !== 'title' || G.tStage !== 'menu') titlePip.stop();
  try {   // (the state's own update, fenced: a fault here, and the world still moves and the frame still draws)
  if (G.state === 'title') {
    titleInput(dt, inp);
    if (G.state === 'title' && G.tStage === 'menu') titlePip.update(dt, inp);
    const a = t * 0.08;
    camera.position.set(Math.sin(a) * 20, HUB_H + 7, Math.cos(a) * 20);
    camera.lookAt(0, HUB_H + 2, 0);
    player.update(dt, null, 0, world, enemies);
  } else if (G.state === 'play') {
    if (inp.pause && !G.mapOpen) setPause(true); else updatePlay(dt, gdt, inp);   // (Esc on the map: it closes the map)
  } else if (G.state === 'controls') {
    if (inp.back || inp.pause || inp.confirm || inp.use) closeControls();
    else {   // the page scrolls: up / down (d-pad, stick, keys) or the right stick
      const el = $('ctl'), dy = (inp.down ? 90 : 0) - (inp.up ? 90 : 0) + (inp.padCamY || 0) * 900 * dt;
      if (dy) el.scrollTop += dy;
      ctlBar();
    }
    if (G.ctlPrev === 'title') { const a = t * 0.08; camera.position.set(Math.sin(a) * 20, HUB_H + 7, Math.cos(a) * 20); camera.lookAt(0, HUB_H + 2, 0); }
  } else if (G.state === 'pause' || G.state === 'titlemenu' || G.state === 'shop' || G.state === 'lobby') {
    if (SHOPTALK.on) shopTalkTick(dt, inp); else menuInput(inp);   // (Ollo's talking over the carpet: the rows wait)
    if (G.state === 'titlemenu') { const a = t * 0.08; camera.position.set(Math.sin(a) * 20, HUB_H + 7, Math.cos(a) * 20); camera.lookAt(0, HUB_H + 2, 0); }
  } else if (G.state === 'gameover') {
    updateGameOver(dt, inp);
  } else if (G.state === 'cine') {
    if (inp.pause && G.cine.skip) {
      const c = G.cine;
      c.skip();
      c.story.done = true;
      box.hide();
      c.story.onDone?.();
    } else updateCine(dt, gdt, inp.roll || inp.confirm || inp.sword || inp.jump || G.click, inp.use, inp.useHeld);
    G.click = false;
    if (!G.cine?.freeze) {   // (tips, holes and fairy scenes hold the fight still)
      enemies.update(gdt, player, U.uTime.value);
      proj.update(gdt, player, enemies);
    }
  } else {
    updateEnding(dt, inp);
  }
  } catch (e) { fault(`state ${G.state}`, e); }
  try {   // (the world's updates, fenced)
  world.update(gdt, t);
  if (G.state !== 'play' || G.mapOpen) mmapC.classList.add('hidden');
  updateBeam(dt);
  allyFight(gdt);
  castle.update(gdt, t);
  isle.update(gdt, t);
  updatePoops(dt);
  grottos.update(dt, t, player);
  updateDens(grottos, dt, t, player, G.cr.open ? G.beasts : NO_BEASTS, grottos.api);
  if (!G.inGrotto && !G.inKeep) updateVault(grottos, vaultHole, dt, player, G.galeCharm && (vaultHole.state >= 1 || (roost.state === 2 && (coop.guest || sceneFree()))), grottos.api.vault);
  roost.update(dt, t, player, roost.api); G.roost = roost.state;
  gales.update(dt, t, player, gales.api);
  if (G.longChain && drift.state === 0 && !G.inGrotto && !G.inKeep && !G.cine && (coop.guest || sceneFree()) && Math.hypot(player.pos.x - roost.c.x, player.pos.z - roost.c.z) < 140) { drift.arrive(false); drift.api.come(); }
  drift.update(dt, t, player, drift.api);
  if (!film.on && !G.flockBusy) { if (drift.state < 2 || G.cr.hatched) goldEgg.visible = false; else if (G.eggShown) goldEgg.visible = true; }   // (the nest's fourth egg: shown by its scene, or a load)
  { const R = G.inGrotto, M = R?.mural; if (M) { if (!M.hold && !G.cine && G.wardens[WARDEN_KEYS[R.den]]) M.want = 1; M.tick(dt); } }   // (what's scratched on the den's wall)
  freeTick(dt); knockTick(dt); hatchTick(); flockTick(dt, t);
  if (goldEgg.visible) {
    const w = 0.5 + Math.sin(t * 2.2) * 0.5;
    goldEgg.userData.halo.material.opacity = 0.34 + w * 0.24;
    for (const col of goldEgg.userData.cols) col.setRGB(1.45 + w * 0.25, 1.0 + w * 0.25, 0.22 + w * 0.2);   // (over 1: lit gold, brighter than the sand shell)
  }
  questTick(dt);
  laterTick(dt);
  fairies.update(dt, t, player, camera);
  npcs.update(dt, t, player, G, G.talking, box.typing);
  jarLight(dt);
  moteTick(dt);
  kipFidget(dt);
  updateFlights(dt);
  updateLooseLocks(dt);
  sceneOut(dt);   // (a scene here: shared with the heroes near)
  coop.update(dt, camera);   // the other heroes, and what this one sends them
  touch.update();
  $('pbox').classList.toggle('on', G.state === 'play' && !!hud.promptRaw && !box.open);
  { const m = ['pause', 'titlemenu', 'controls', 'lobby', 'shop'].includes(G.state); if (m !== G.menusOn) { G.menusOn = m; document.body.classList.toggle('menus', m); } }   // (every pause page, the shop)
  document.body.classList.toggle('mapon', !!G.mapOpen);   // (the big map up: Pip's box and the HUD wait under it)
  // wherever the screen shakes, the pad in use rumbles with it (even with screen shake off)
  if (fx.shake > (G.lastShake || 0) + 0.05) { const k = Math.min(1, fx.shake); input.rumble(0.25 + k * 0.5, k * 0.9, 90 + k * 280); }
  if (!SET.shake) fx.shake = 0;
  G.lastShake = fx.shake;
  fx.update(gdt, camera);
  updateFairy(dt, t);
  { const at = G.state === 'title' ? V(0, 0, 0) : (G.cine && G.eyeAt) || player.pos; G.airSnap = !!G.airAt && at.distanceTo(G.airAt) > 60; G.airAt = at.clone(); updateAtmosphere(dt, at); }   // (a scene's shot of somewhere else: the air there)
  updateWeather(dt);
  updateBits(gdt);
  updateSnow(dt);
  if (G.state !== 'title') foeShadows.update(shadowCasters(), camera.position);   // (shadows under every foe, boss and villager)
  sky.position.copy(camera.position);
  if (!G.endFrozen) updateSips(dt);   // (potions in hand, at the lips; corks in the air)
  platformsAway(!!archery.on);
  audio.listen(camera); updateFires(dt); updateCrowd(); audio.emitters();   // (the ear where the eye is; the world's loops)
  } catch (e) { fault('world', e); }
  pipe.render(scene, camera);
  if (G.endShoot) { G.endShoot = false; G.endFrozen = true; endPhoto(); }   // (right after the frame's drawn: the canvas still holds it)
}
{   // ?coop=1: a guest on its way into HERO 1's world (coop.js left it for this one reload)
  const b = Coop.take(qs, seed);
  if (b) {
    try { G.coopBoot = true; bootFromSave(sanitizeSave(b.snap)); coop.resume(b); }
    catch (err) { console.warn('[coop] could not boot into the lobby', err); }
  }
}
// ---------------------------------------------------------------- TEST jumps (debug/index.html, the /debug page): ?debug=KEY
// Every milestone of the story, in order. A jump builds the save a player would have at that point (all that came
// before: sigils, hearts, items, gems, jars, horses, quests), loads it through the game's own loader, and puts the
// hero just before the milestone's scene, so the whole of it plays. has(d): what the milestone before it left you
// with (they add up). at(): where to stand. go(): after the load (into a dungeon, a scene that starts on its own)
const npcAt = (k, dist = 2.2) => () => {
  const n = npcs.list.find((x) => x.f.key === k) || (k === 'ollo' ? npcs.merchant : null);
  if (!n) return null;
  const dir = V(Math.sin(n.homeYaw ?? n.yaw ?? 0), 0, Math.cos(n.homeYaw ?? n.yaw ?? 0));
  const p = n.pos.clone().addScaledVector(dir, dist);
  return { p, f: Math.atan2(n.pos.x - p.x, n.pos.z - p.z) };
};
const outsideAt = (x, z, faceX, faceZ) => () => { const p = V(x, 0, z); p.y = world.ground(x, z, world.terrain(x, z) + 3); return { p, f: Math.atan2(faceX - x, faceZ - z) }; };
const roofAt = () => { const p = fortress.L(452, 0); p.y = fortress.roofY + 0.1; return { p, f: Math.atan2(fortress.d.x, fortress.d.z) }; };   // (the roof's far end: his guards still between you and the door)
const nearBeast = (k) => () => { const h = beasts[k].home, dir = h.clone().setY(0).normalize(), p = h.clone().addScaledVector(dir, -30); p.y = world.terrain(p.x, p.z); return { p, f: Math.atan2(h.x - p.x, h.z - p.z) }; };
const denView = (k = 0) => { const h = grottos.holes.find((x) => x.den === k); if (!h) return null; const s = h.shrine || V(0, 0, 0), dx = s.x - h.p.x, dz = s.z - h.p.z, L = Math.hypot(dx, dz) || 1; return outsideAt(h.p.x + dx / L * 40, h.p.z + dz / L * 40, h.p.x, h.p.z)(); };
const ringAt = (k) => { const S = gales.sites[k]; return { p: S.p.clone().add(V(Math.sin(S.dir + Math.PI) * 1.5, 0.1, Math.cos(S.dir + Math.PI) * 1.5)), f: S.dir }; };
const isleAt = (k) => { const S = gales.sites[k], a = S.dir + 0.8, r = 3.4, p = V(S.isle.x - Math.sin(a) * r, 0, S.isle.z - Math.cos(a) * r); p.y = world.ground(p.x, p.z, S.isle.y + 2); return { p, f: Math.atan2(S.isle.x - p.x, S.isle.z - p.z) }; };
const roostTop = () => { const C = roost.c, p = V(C.x + Math.sin(roost.dir) * 3.2, 0, C.z + Math.cos(roost.dir) * 3.2); p.y = world.ground(p.x, p.z, C.y + 2); return { p, f: roost.dir + Math.PI }; };
const roostView = () => outsideAt(roost.stair.x + 22, roost.stair.z + 22, roost.stair.x, roost.stair.z)();
const eyrieView = () => { const E = drift.eyrie.c, p = V(E.x + 3, E.y + 0.3, E.z); return { p, f: Math.atan2(E.x - p.x, E.z - p.z) }; };
const gateAt = () => { const p = castle.at(0, 25); p.y = world.ground(p.x, p.z, p.y + 3); return { p, f: castle.yaw + Math.PI }; };
const padAt = () => { const p = isle.padAt(4.5); return { p, f: castle.yaw + Math.PI }; };
// in a dungeon: just outside a room (in the one before it), facing its door; that door open, or its key in hand
function beforeRoom(d, type) {
  const r = d.rooms.find((x) => x.type === type);
  if (!r) return;
  const dr = d.doors.find((x) => x.b === r.i), a = d.rooms[dr.a];
  if (dr.req === 'boss') d.bossKey = true; else if (dr.req === 'locked') d.keys = Math.max(1, d.keys); else d.openDoor(dr, true);
  hud.keys(d.keys, d.bossKey);
  // (a few steps back from the door, on real floor: some rooms have a pit by their door)
  const door = dr.barAt?.p || r.c, L = Math.max(1, door.distanceTo(a.c));
  let p = null;
  for (let s = 3.5; s < L && !p; s += 1) { const q = door.clone().lerp(a.c, s / L), y = world.ground(q.x, q.z, d.Y + 1.5); if (y > d.Y - 1) { q.y = y; p = q; } }
  if (!p) { p = a.c.clone(); p.y = world.ground(p.x, p.z, d.Y + 1.5); }
  player.spawn(p, Math.atan2(door.x - p.x, door.z - p.z));
  rig.yaw = player.facing + Math.PI; rig.snap = true;
  G.checkpoint = p.clone();
}
const jarsOf = (...k) => (d) => { d.jars = k; d.jarsBought = Math.max(d.jarsBought || 0, k.length); d.potionJar = true; };
const heartWon = (d) => { d.maxHearts = d.hearts = Math.min(12, d.maxHearts + 1); };   // (a heart container on the way: two dens, the Roost, the Eyrie)
const DEBUG = [
  { act: 'Act 1: The sword in the stone', key: 'start', name: 'Wake in the treehouse' },
  { key: 'bram', name: 'Elder Bram\'s telling', at: npcAt('bram') },
  { key: 'sigil1', name: 'The first sigil (Mossgrove)', has: (d) => { d.metBram = true; d.hasMap = true; d.oskaIntro = d.freeJar = d.freeJarGot = d.metOllo = true; jarsOf('empty')(d); d.coins = 40; },
    at: () => { const s = world.shrines[0], dir = V(s.x, 0, s.z).normalize(), p = V(s.x, 0, s.z).addScaledVector(dir, -9); p.y = world.ground(p.x, p.z, s.y + 4); return { p, f: Math.atan2(s.x - p.x, s.z - p.z) }; } },
  { key: 'sigils', name: 'Three sigils for Bram', has: (d) => { d.got = [true, true, true]; d.placed = [false, false, false]; d.coins = 120; jarsOf('potion')(d); d.tildaAsk = true; d.tildaFish = 1; }, at: npcAt('bram') },   // (with a jar: Wren's fairies asked, Tilda's fish asked)
  { key: 'thief', name: 'The Carapace Thief', has: (d) => { d.placed = [true, true, true]; }, at: outsideAt(0, 17, 0, 0) },
  { key: 'sword', name: 'Draw the sword', has: (d) => { d.bossDone = true; d.maxHearts = d.hearts = 4; d.coins = 220; d.huntOn = true; d.tildaFish = 2; d.tildaFishN = 3; }, at: () => { const p = V(0, 0, 1.9); p.y = world.ground(0, 1.9, HUB_H + 4); return { p, f: Math.PI }; } },
  { act: 'Act 2: The beasts and the keep', key: 'boar', name: 'Barkback (Mossgrove)', has: (d) => { d.swordDrawn = true; d.item = 'sword'; d.bramHunt = true; }, at: nearBeast(0) },   // (Bram has told you of the hunt)
  { key: 'maw', name: 'Dunemaw (Sunscar)', has: (d) => { d.beasts = [true, false, false]; d.maxHearts = d.hearts = 5; d.coins = 260; }, at: nearBeast(1) },
  { key: 'yak', name: 'Frosthorn (Frostreach)', has: (d) => { d.beasts = [true, true, false]; d.maxHearts = d.hearts = 6; d.coins = 300; }, at: nearBeast(2) },
  { key: 'rider', name: 'Gharn rides out (tell Bram)', has: (d) => { d.beasts = [true, true, true]; d.beastsDone = true; d.toBram = true; d.maxHearts = d.hearts = 7; d.coins = 340; jarsOf('potion', 'empty')(d); }, at: npcAt('bram') },
  { key: 'keep', name: 'The Hive Keep', has: (d) => { d.toBram = false; d.hasBow = true; d.item = 'bow'; d.tildaGiven = FAIRY_ROUND.length; }, at: gateAt },   // (every villager has Wren's fairy)
  { key: 'sisters', name: 'The Supper Sisters', dun: () => [keep, 'dining'], at: gateAt, go: () => { enterKeep(); beforeRoom(keep, 'dining'); } },
  { key: 'throne', name: 'Gharn on his throne', has: (d) => { d.ghostsDone = true; d.hasChain = true; d.hasMagic = true; d.mp = MP_MAX; }, dun: () => [keep, 'throne'], at: gateAt, go: () => { enterKeep(); beforeRoom(keep, 'throne'); } },
  { act: 'Act 3: The sky base', key: 'skyrise', name: 'Bram raises the sky base', has: (d) => { d.throneDone = true; d.coins = 420; jarsOf('potion', 'pixie')(d); }, at: npcAt('bram') },
  { key: 'wisp', name: 'Storm Wisp', has: (d) => { d.hasBoots = true; d.skyOpen = true; }, dun: () => [skyBase, 'wisp'], at: padAt, go: () => { enterSky(); beforeRoom(skyBase, 'wisp'); } },
  { key: 'shell', name: 'Iron Shell', has: (d) => { d.wispDone = true; d.hasHammer = true; }, dun: () => [skyBase, 'shell'], at: padAt, go: () => { enterSky(); beforeRoom(skyBase, 'shell'); } },
  { key: 'shade', name: 'The Shade (Mirror Hall)', has: (d) => { d.shellDone = true; }, dun: () => [skyBase, 'shade'], at: padAt, go: () => { enterSky(); beforeRoom(skyBase, 'shade'); } },
  { key: 'summit', name: 'The summit duel', dun: () => [skyBase, 'shade', true], at: padAt,
    go: () => { enterSky(); G.shadeOn = true; const r = skyBase.rooms.find((x) => x.type === 'shade'); player.spawn(skyBase.L(r, 0, 0), player.facing); rig.snap = true; startStory(summitBeats(), startDuel); } },   // (in the Mirror Hall, the Shade just gone)
  { key: 'freed', name: 'The lands are free (home)', at: outsideAt(0, 27, 0, 13), go: () => homecoming() },
  { key: 'icefish', name: 'Tilda\'s Fish Grotto', has: (d) => { d.won = true; d.coins = Math.max(d.coins || 0, 300); d.tildaFish = 2; }, at: npcAt('tilda') },
  { act: 'After the end: Gharn\'s fortress', key: 'horse', name: 'Ollo\'s horse', has: (d) => { d.events = { ...(d.events || {}), fAsk: true }; d.won = true; d.coins = 450; }, at: npcAt('ollo') },
  { key: 'pegasus', name: 'The winged horse', has: (d) => { d.hasHorse = d.hasOcarina = true; d.horse = [olloAt.x + 5, HUB_H, olloAt.z + 2, 0]; d.coins = 999; }, at: npcAt('ollo') },
  { key: 'hay', name: 'Kip\'s hay', has: (d) => { d.oldSword = d.oldSword || 'given'; d.hasPegasus = true; d.pegasus = [olloAt.x - 5, HUB_H, olloAt.z + 2, 0]; d.coins = 300; }, at: npcAt('kip') },
  { key: 'reveal', name: 'Bram\'s last word: the fortress', has: (d) => { d.kipHay = true; }, at: npcAt('bram') },
  { key: 'door', name: 'The locked door on his roof', has: (d) => { d.fort = { ...(d.fort || {}), revealed: true }; d.pegasus = null; }, at: roofAt, go: () => { const p = fortress.L(450, 3); p.y = fortress.roofY; pegasus.place(p, Math.atan2(fortress.d.x, fortress.d.z)); } },
  { key: 'bramkey', name: 'Bram on the lock', has: (d) => { d.fort = { ...d.fort, door: true }; }, at: npcAt('bram') },
  { key: 'ollokey', name: 'Ollo\'s key (1000 gems)', has: (d) => { d.fort = { ...d.fort, quest: 1 }; }, at: npcAt('ollo') },
  { key: 'tourney', name: 'The Sunscar tournament', has: (d) => { d.fort = { ...d.fort, quest: 2 }; d.events = { ...(d.events || {}), tAsk: true }; }, at: npcAt('saffron') },
  { key: 'race', name: 'The island race', has: (d) => { d.events = { ...d.events, aWon: true, aRuns: 1, rAsk: true }; d.coins = 400; }, at: npcAt('bramble') },
  { key: 'deal', name: 'Gharn\'s key: the deal', has: (d) => { d.events = { ...d.events, rWon: true, rRuns: 1, rWins: 1 }; d.coins = 999; }, at: npcAt('ollo') },
  { key: 'jail', name: 'Gharn\'s jail: the prisoner', has: (d) => { d.fort = { ...d.fort, deal: true, key: true, open: true }; d.coins = 0; jarsOf('potion', 'potion', 'potion')(d); }, at: roofAt, go: () => enterJail() },
  { key: 'chainback', name: 'The Chainshot on Ollo\'s carpet', has: (d) => { d.fort = { ...d.fort, deal: true, key: true, open: true, pris: 3, free: true, chainAt: 'ollo', horde: true }; d.hasChain = false; }, at: npcAt('oska') },
  { key: 'hall', name: 'Into Gharn\'s hall (the gate open)', has: (d) => { d.fort = { ...d.fort, deal: true, key: true, open: true, pris: 3, free: true, chainAt: null, horde: false }; d.hasChain = true; d.coins = 0; jarsOf('potion', 'potion', 'pixie')(d); }, at: () => gateOut() },
  { act: 'The last stand', key: 'gharn', name: 'Gharn comes down (horde cleared)', has: (d) => { d.fort = { ...d.fort, open: true }; }, at: roofAt, go: () => { G.debugClearHorde = true; enterGharn(true); } },
  { key: 'bones', name: 'His bones rise', at: roofAt, go: () => { enterGharnQuiet(); gk.fight(); G.gkStage = 'fight'; gk.e.hp = 1; gk.go('stun'); gk.hurt(1, gk.e.center); } },
  { key: 'end', name: 'The end of him, and THE END', at: roofAt, go: () => { enterGharnQuiet(); gk.fight(); gk.skeleton(); G.gkStage = 'bones'; if (G.hasHammer) { player.setItem('hammer'); hud.item('hammer'); } gk.go('sstun'); gk.e.hp = 1; gk.hurt(1, gk.e.center); } },
  { key: 'crew', name: 'Kip\'s crew and the black horse', has: (d) => { d.gharnDone = true; d.won = true; d.events = { ...(d.events || {}), aWon: true, aRuns: 1, rWon: true, rRuns: 1, rWins: 1, fAsk: true, fWon: true, fRuns: 1, fWins: 1 }; d.coins = 600; jarsOf('empty', 'empty', 'empty')(d); d.tildaFish = 2; }, at: npcAt('kip') },
  // ---- the Beasts' Cradle, on top of the finished game: a jump for every scene in it, in the order they come
  { act: 'The Beasts\' Cradle: something\'s knocking', key: 'knock', name: 'The knock (eight seconds in)', has: (d) => { Object.assign(d, { dens: [0, 0, 0], roost: [0, 0], gales: [[0, 0], [0, 0], [0, 0]], galeCharm: false, vault: [0, 0, 0, 0, 0], longChain: false, drift: [0, 0], cradleDone: false, trackQ: null, wardens: [], cr: {} }); d.post = { ...(d.post || {}), cs: true }; }, at: outsideAt(0, 14, 0, 0) },
  { key: 'askfern', name: 'Fern asks (the Knocking Wood)', has: (d) => { d.cr = { open: true, h: {}, ask: {}, th: {}, seen: {} }; }, at: npcAt('fern') },
  { key: 'asksaffron', name: 'Saffron and Cobb ask (the Hungry Dunes)', at: npcAt('saffron') },
  { key: 'askholly', name: 'Holly and Tor ask (the Stomp in the Snow)', at: npcAt('holly') },
  { act: 'Chapter one: the Knocking Wood', key: 'den', name: 'Barkback\'s Wallow rises', has: (d) => { d.trackQ = 'moss'; for (const k of ['fern', 'saffron', 'holly']) { d.cr.ask[k] = 1; d.cr.h[k + ':cr:ask'] = 1; } }, at: () => denView(0) },
  { key: 'vines', name: 'The vines, wired to the door', has: (d) => { d.dens = [1, 0, 0]; }, at: () => denView(0), go: () => enterDen(ctx.den(0)) },
  { key: 'gloop', name: 'King Gloop (and the first drawing)', has: (d) => { d.cr.seen.den0 = 1; }, at: () => denView(0), go: () => wardenJump(0) },
  { key: 'fern', name: 'Fern\'s thanks, and the humming stones', has: (d) => { d.dens = [2, 0, 0]; d.wardens = ['gloop']; heartWon(d); }, at: npcAt('fern') },
  { key: 'spire', name: 'The first spire', has: (d) => { d.cr.th.fern = 1; d.cr.h['fern:cr:thanks'] = 1; d.gales = [[0, 1], [0, 0], [0, 0]]; d.item = 'hammer'; }, at: () => ringAt(0) },
  { key: 'isle', name: 'The cage on the isle', has: (d) => { d.cr.seen.spire = 1; d.gales = [[1, 1], [0, 0], [0, 0]]; }, at: () => isleAt(0) },
  { key: 'tilda', name: 'Tilda\'s song', at: npcAt('tilda') },
  { act: 'Chapter two: the Hungry Dunes', key: 'sink', name: 'Dunemaw\'s Sink rises', has: (d) => { d.cr.seen.isle0 = 1; d.cr.h['tilda:cr:winds'] = 1; d.gales = [[2, 1], [0, 0], [0, 0]]; d.trackQ = 'sand'; d.item = 'sword'; }, at: () => denView(1) },
  { key: 'digsby', name: 'Digsby (and the second drawing)', has: (d) => { d.dens = [2, 1, 0]; d.cr.seen.den1 = 1; }, at: () => denView(1), go: () => wardenJump(1) },
  { key: 'saffron', name: 'Cobb gets his hat', has: (d) => { d.dens = [2, 2, 0]; d.wardens = ['gloop', 'digsby']; }, at: npcAt('saffron') },
  { act: 'Chapter three: the Stomp in the Snow', key: 'cairn', name: 'Frosthorn\'s Cairn rises', has: (d) => { d.cr.th.saffron = 1; d.cr.h['saffron:cr:thanks'] = 1; d.gales = [[2, 1], [2, 1], [0, 0]]; d.cr.seen.isle1 = 1; d.trackQ = 'snow'; }, at: () => denView(2) },
  { key: 'chill', name: 'Big Chill (and the last drawing)', has: (d) => { d.dens = [2, 2, 1]; d.cr.seen.den2 = 1; }, at: () => denView(2), go: () => wardenJump(2) },
  { key: 'holly', name: 'Holly\'s thanks', has: (d) => { d.dens = [2, 2, 2]; d.wardens = ['gloop', 'digsby', 'chill']; heartWon(d); }, at: npcAt('holly') },
  { key: 'charm', name: 'The third feather: the Gale Charm', has: (d) => { d.cr.th.holly = 1; d.cr.h['holly:cr:thanks'] = 1; d.gales = [[2, 1], [2, 1], [1, 1]]; d.cr.seen.isle2 = 1; }, at: () => isleAt(2), go: () => { const S = gales.sites[2]; S.feather.visible = false; S.state = 2; galeFeather(2); } },
  { act: 'Up: the Roost and the Vault', key: 'wren', name: 'Wren\'s map', has: (d) => { d.gales = [[2, 1], [2, 1], [2, 1]]; d.galeCharm = true; d.item = 'sword'; }, at: npcAt('wren') },
  { key: 'roost', name: 'The stair to the Beasts\' Roost', has: (d) => { d.cr.h['wren:cr:roost'] = 1; d.trackQ = 'roost'; }, at: () => roostView() },
  { key: 'perches', name: 'The three perches', has: (d) => { d.roost = [1, 0]; }, at: () => roostTop() },
  { key: 'hum', name: 'Elder Bram knows that hum', has: (d) => { d.roost = [2, 1]; d.cr.seen.roost = 1; d.trackQ = null; heartWon(d); }, at: npcAt('bram') },
  { key: 'vault', name: 'The Windworn Vault rises', has: (d) => { d.cr.h['bram:cr:vault'] = 1; d.trackQ = 'vault'; }, at: () => roostView() },
  { key: 'bluster', name: 'Old Bluster (the Vault\'s last hall)', has: (d) => { d.vault = [1, 1, 1, 0, 0]; }, at: () => roostView(), go: () => wardenJump(3) },
  { act: 'The Eyrie', key: 'drift', name: 'The Drift comes down', has: (d) => { d.vault = [1, 1, 1, 1, 1]; d.longChain = true; d.wardens = [...d.wardens, 'bluster']; d.trackQ = 'drift'; }, at: () => roostView(), go: () => drift.load(null, false) },
  { key: 'eyrie', name: 'The Eyrie (whose nest is it?)', has: (d) => { d.drift = [1, DRIFT_N - 1]; }, at: () => eyrieView() },
  { key: 'mother', name: 'The Gale Mother', has: (d) => { d.drift = [1, DRIFT_N]; d.cr.seen.eyrie = 1; }, at: () => eyrieView(), go: () => { (drift.done ||= {})[DRIFT_N] = true; wardenIntro('mother'); } },
  { key: 'nest', name: 'The nest, and the fourth egg', has: (d) => { d.wardens = [...d.wardens, 'mother']; }, at: () => eyrieView(), go: () => drift.won(drift.api) },
  { act: 'Home', key: 'cradle', name: 'Bram\'s telling (the night of the sacks)', has: (d) => { d.drift = [2, DRIFT_N]; d.trackQ = 'cradle'; heartWon(d); }, at: npcAt('bram') },
  { key: 'hatch', name: 'The hatching, the ride home', has: (d) => { d.cradleDone = true; d.cr.h['bram:cr:cradle'] = 1; }, at: () => eyrieView(), go: () => {} },
  { key: 'home', name: 'The homecoming, and the name', has: (d) => { d.cr.hatched = true; }, at: outsideAt(0, 18, 0, 13), go: () => { G.eggShown = false; homeScene(); } },
  { key: 'endagain', name: 'THE END (AGAIN), and the morning', has: (d) => { d.cr.name = 'STINKY JUNIOR'; }, at: outsideAt(0, 18, 0, 13), go: () => showEnd('cradle') },
  { key: 'after', name: 'After it all (Kip, the babysitter)', at: npcAt('kip') },
];
// into a den's far hall (its puzzle done), or the Vault's (its waves down), a step from its boss
function wardenJump(k) {
  const r = k < 3 ? denRoom(k) : vaultRoomOf();
  enterGrotto(grottos.rooms.indexOf(r));
  if (k < 3) { r.spawned = true; if (k === 0) { r.solved = true; r.open(); r.gate.m.position.y = r.Y - 4.2; } r.bars.open(true); player.spawn(r.arena.door.clone().add(V(0, 0, 4)), 0); }
  else { r.fightE = true; r.wave = 99; player.spawn(r.arena.c.clone().setY(r.arena.y).add(V(0, 0, -4)), 0); }
  rig.yaw = Math.PI; rig.snap = true;
}
// a dungeon cleared up to a room: everything you can reach without going through it solved, its chests open (the
// map and compass among them), its doors open; the room itself and what lies past it as they were (past: that room
// cleared too). A key out of one of those chests is in hand if the door it's for is still ahead, so the rest plays through
function clearedBefore(dn, type, past = false) {
  const s = dn.snapshot(), t = dn.rooms.find((r) => r.type === type);
  if (!t) return s;
  const seen = new Set([0]), todo = [0];
  while (todo.length) {
    const i = todo.pop();
    for (const dr of dn.doors) { const j = dr.a === i ? dr.b : dr.b === i ? dr.a : -1; if (j >= 0 && (past || j !== t.i) && !seen.has(j)) { seen.add(j); todo.push(j); } }
  }
  s.rooms = dn.rooms.map((r, i) => (seen.has(i) ? [1, r.chest ? 1 : 0, (r.torches || []).map(() => 1), (r.eyes || []).map(() => 1), (r.secret?.torches || []).map(() => 1)] : s.rooms[i]));
  s.doors = dn.doors.map((dr, i) => (seen.has(dr.a) && seen.has(dr.b) ? 1 : s.doors[i]));
  const got = (kind) => dn.rooms.filter((r, i) => seen.has(i) && r.chest?.kind === kind).length, spent = (req) => dn.doors.filter((dr, i) => dr.req === req && s.doors[i]).length;
  s.keys = Math.max(0, got('key') - spent('locked')); s.bossKey = got('boss') > spent('boss');
  const done = (list) => list.map((x) => (seen.has(x.r.i) ? 1 : 0));
  if (s.pegs) { s.pegs = done(dn.pegs); s.plates = done(dn.plates); s.steps = done(dn.steps).some(Boolean) ? 1 : 0; }
  return s;
}
// straight into the hall, the horde gone, Gharn not yet down (for the later jumps)
function enterGharnQuiet() {
  const on = riding(); if (on) on.dismount(player);
  gk.enter(); G.inGharn = true; showOutdoors(false); if (race.ship) race.ship.visible = false;
  G.gkFoes = []; gk.shut(true);
  player.spawn(gk.at(0, 0, 9), Math.PI); rig.yaw = 0; rig.snap = true; G.checkpoint = gk.entry.clone();
  gk.descend(1); hud.bossBar(true, 'LORD GHARN', 1); audio.music('boss', 1);
}
// the save for a milestone: a fresh world with everything before it
function debugSave(key) {
  const i = DEBUG.findIndex((m) => m.key === key);
  const d = snapshot();
  Object.assign(d, { got: [false, false, false], placed: [false, false, false], beasts: [false, false, false], heard: {}, jars: [], coins: 0, maxHearts: 3, hearts: 3, item: 'sword', inKeep: false, inSky: false, checkpoint: null });
  for (let k = 0; k <= i; k++) DEBUG[k].has?.(d);
  if (DEBUG[i].dun) { const [dn, type, past] = DEBUG[i].dun(); d[dn === keep ? 'keep' : 'sky'] = clearedBefore(dn, type, past); }
  const at = DEBUG[i].at?.();
  if (at) { d.pos = at.p.toArray(); d.facing = at.f; }
  d.stage = `TEST: ${DEBUG[i].name}`;
  return d;
}
window.__game.snapshot = snapshot; window.__game.loadSave = (d) => bootFromSave(sanitizeSave(d)); window.__game.debugSave = debugSave; window.__game.DEBUG = DEBUG; window.__game.audio = audio; window.__game.objective = () => objectivePoint();
{   // ?debug=KEY: a TEST jump (the very start plays the intro instead)
  const key = qs.get('debug'), m = DEBUG.find((x) => x.key === key);
  if (m && key !== 'start') {
    G.debug = key;
    if (m.hold) G.debugHoldSky = true;
    try {
      bootFromSave(sanitizeSave(debugSave(key)));
      // (again, now the world is loaded: a land's settlers only stand there once it's built)
      const at = m.at?.();
      if (at && !m.go) { player.spawn(at.p, at.f); rig.yaw = player.facing + Math.PI; rig.snap = true; G.checkpoint = at.p.clone(); }
      const target = at ? npcs.list.filter((n) => !n.puppet && n.pos.distanceTo(at.p) < 3.5).sort((a, b) => a.pos.distanceTo(at.p) - b.pos.distanceTo(at.p))[0] : null;
      for (const n of npcs.list) { const w = !n.puppet && n !== target ? newsOf(n) : ''; if (w && w.startsWith('st:')) G.heard[n.f.key] = w; }   // (caught up: heard it already)
      setTimeout(() => { try { m.go?.(); } catch (err) { console.warn('[test] go', err); } }, 350); }
    catch (err) { console.warn('[test] could not jump to', key, err); }
  }
}
{   // ?slot=N: continue a saved game
  let sq = qs.get('slot'), pass = null;
  try { pass = sessionStorage.getItem('bootSlot'); sessionStorage.removeItem('bootSlot'); } catch { pass = sq; }
  if (sq !== null && pass !== sq) { history.replaceState(null, '', `?seed=${seed}`); sq = null; }   // (a refresh: the title, not a quick resume)
  const d = sq !== null ? readSave(+sq) : null;
  if (d && d.seed === seed) {
    G.slot = +sq;
    try { bootFromSave(sanitizeSave(d)); }
    catch (err) {
      console.warn('[save] could not load slot', sq, err);
      history.replaceState(null, '', `?seed=${seed}`);
      setTimeout(() => location.reload(), 50);
    }
  }
}
requestAnimationFrame(frame);
