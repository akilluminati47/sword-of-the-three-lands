// The Windworn Vault: the end of the Gale route. With all three Gale Feathers woven into the boots, the spires' winds
// meet at the foot of the Roost's stair and a gatehouse rises there. Inside (high over the world, like the dens), five
// rooms in a line, each wanting a different thing you've earned:
//   A the wind hall      a fight; the gate opens when it's won
//   B the peg bridge     three pegs on the landing: pound all three before the clock runs out and the bridge rises
//   C the ring chasm     a wide chasm and a high ledge: the Chainshot's rings on its post
//   D the float gap      thirteen metres of nothing, level: walk off and let the Float Boots carry you (a vent refills magic)
//                        (B's pit has the gale pouring down into it: no floating over that one)
//   E the warden's hall  the doors bar behind you, three waves from every land, then the Long Chain (Chainshot reach 30 m)
// A fall drops you back at the start of the room you fell from (half a heart, as in the keep). What's won stays won (the gate, the
// bridge, the prize); a fight left half done starts over. The way out is the light by the door, or the one past the prize.
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const VAULT_Y = 2400;
const HX = 6, TILE = 2, PEG_TIME = 10, LEDGE = 2.5, GAP0 = 52, GAP1 = 65, L = 89;
const seg = (n) => Math.max(1, Math.min(24, Math.round(n / TILE)));
const WAVES = [['gloop', 'wasp', 'mite', 'crab'], ['stinger', 'spitter', 'rockling', 'scarab'], ['wisp', 'gustling', 'fusebug', 'fusebug', 'icecrab']];

// ------------------------------------------------------------------ outside: where the gatehouse rises
export function placeVault(g, roost) {
  const W = g.world, S = roost.stair, d = roost.dir;
  // a spot round the stair (not on the rock's side) as flat as can be, dry, clear of buildings and holes; the door
  // looks at the stair
  const built = (x, z, r) => {
    for (let gx = Math.floor((x - r - 1) / 8); gx <= Math.floor((x + r + 1) / 8); gx++)
      for (let gz = Math.floor((z - r - 1) / 8); gz <= Math.floor((z + r + 1) / 8); gz++)
        for (const s of W.grid.get(gx * 4096 + gz) || []) if (!s.off && !(s.kind && s.im) && W.inside(s, x, z, r)) return true;
    return false;
  };
  let best = null;
  for (const dist of [10.5, 13, 16]) for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2]) {
    const a = d + Math.PI + off, x = S.x + Math.sin(a) * dist, z = S.z + Math.cos(a) * dist;
    const face = Math.atan2(S.x - x, S.z - z), c = Math.cos(face), sn = Math.sin(face);
    const pts = [[0, 0], [-2.8, -2.3], [2.8, -2.3], [-2.8, 2.3], [2.8, 2.3], [0, 3.3], [0, 5]].map(([lx, lz]) => [x + lx * c + lz * sn, z - lx * sn + lz * c]);
    const hs = pts.map(([px, pz]) => W.terrain(px, pz));
    if (Math.min(...hs) < 1.5 || W.reserved?.(x, z) || (W.river && W.riverAt(x, z).d < 9) || (W.mesaAt && W.mesaAt(x, z) > 1)) continue;
    if (built(x, z, 3.8) || g.holes.some((h) => Math.hypot(h.p.x - x, h.p.z - z) < 12)) continue;
    const score = Math.max(...hs) - Math.min(...hs) + off * off * 0.05 + (dist - 10.5) * 0.04;
    if (!best || score < best.score) best = { score, x, z, face };
  }
  if (!best) { const a = d + Math.PI; best = { x: S.x + Math.sin(a) * 10.5, z: S.z + Math.cos(a) * 10.5, face: d, score: 99 }; }
  const p = V(best.x, 0, best.z), face = best.face;
  const door = V(p.x + Math.sin(face) * 3.3, 0, p.z + Math.cos(face) * 3.3);
  const top = Math.min(W.terrain(p.x, p.z), W.terrain(door.x, door.z));
  p.y = top; door.y = top;
  // a clearing for it (the trees and rocks of the scatter)
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let gx = Math.floor((p.x - 7) / 8); gx <= Math.floor((p.x + 7) / 8); gx++)
    for (let gz = Math.floor((p.z - 7) / 8); gz <= Math.floor((p.z + 7) / 8); gz++)
      for (const s of [...(W.grid.get(gx * 4096 + gz) || [])]) if (!s.off && s.kind && s.im && W.inside(s, p.x, p.z, 5.5)) { s.im.setMatrixAt(s.idx, zero); s.im.instanceMatrix.needsUpdate = true; W.removeSolid(s); }
  return { vault: true, p, top, face, door, found: false, state: 0, rise: 0, slope: +best.score.toFixed(2) };
}

export function dressVault(tpl) {
  return (g, h) => {
    const m = tpl.Gatehouse.clone();
    m.position.set(h.p.x, h.top - 5.5, h.p.z);
    m.rotation.y = h.face;
    m.visible = false;
    g.world.group.add(m);
    h.mesh = m;
  };
}

function solidifyVault(g, h) {
  if (h.solids) return;
  h.solids = [g.world.addMesh(h.mesh, { mat: 'masonry' })];   // (its own faces: the arch's recess is open, you stand in it to go in)
}

// the gatehouse rising (unlocked: the Gale Charm), the door's glow; and up at once on a load
export function updateVault(g, h, dt, player, unlocked, api) {
  if (!h) return;
  const p = player.pos, d = Math.hypot(p.x - h.p.x, p.z - h.p.z);
  if (h.state === 0 && unlocked && d < 70 && !api.inside?.()) { h.state = 1; h.found = true; h.rise = 0.0001; api.rising?.(h); }
  if (h.state >= 1 && h.rise < 1) {
    const r0 = h.rise;
    h.rise = Math.min(1, h.rise + dt / 3.5);
    if (Math.floor(r0 * 7) !== Math.floor(h.rise * 7)) { api.sfx?.('slam', { rate: 0.5 + h.rise * 0.2, vol: 0.8 }); api.fx?.dust(h.p.clone().add(V(0, 0.2, 0)), 12, 0x8a7a6a); }
    const e = h.rise * h.rise * (3 - 2 * h.rise);
    h.mesh.visible = true;
    h.mesh.position.y = h.top - 5.5 * (1 - e);
    if (h.rise >= 1) { solidifyVault(g, h); api.risen?.(h); }
  }
}
export function raiseVaultNow(g, h) {
  h.state = Math.max(h.state, 1); h.rise = 1; h.found = true;
  h.mesh.visible = true; h.mesh.position.y = h.top;
  solidifyVault(g, h);
}
export function vaultDoorAt(h, p, world) {
  return h && h.rise >= 1 && Math.hypot(p.x - h.door.x, p.z - h.door.z) < 1.7 && Math.abs(p.y - world.ground(h.door.x, h.door.z, h.top + 3)) < 1.2;
}

// ------------------------------------------------------------------ inside
export function buildVault(tpl) {
  return (g, i, h) => {
    const W = g.world, M = g.M, T = g.T, Y = VAULT_Y, C = V(1500, Y, 1100);
    const grp = new THREE.Group();
    grp.visible = false;
    g.scene.add(grp);
    const stone = ps1Mat({ map: T.stone, color: 0x9aa4b4 }), floorM = ps1Mat({ map: T.tiles, color: 0xb0b8c8, affine: 0.4 }), dark = ps1Mat({ color: 0x05060a });
    const iron = ps1Mat({ color: 0x4a4a54 });
    const slabGeo = (w, hh, d, x, z) => {
      const geo = new THREE.BoxGeometry(w, hh, d, seg(w), seg(hh), seg(d)), uv = geo.attributes.uv, ps = geo.attributes.position, nr = geo.attributes.normal;
      for (let k = 0; k < uv.count; k++) {
        const wx = x + ps.getX(k), wz = z + ps.getZ(k), wy = ps.getY(k);
        if (Math.abs(nr.getY(k)) > 0.5) uv.setXY(k, wx / 3, wz / 3); else if (Math.abs(nr.getX(k)) > 0.5) uv.setXY(k, wz / 3, wy / 3); else uv.setXY(k, wx / 3, wy / 3);
      }
      return geo;
    };
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(C.x + x, Y + y, C.z + z); grp.add(m); return m; };
    // a floor block from z0 to z1 with its top at `top` (and down to `top - depth`)
    const floor = (z0, z1, top, depth = 1) => {
      const d = z1 - z0, m = add(slabGeo(HX * 2, depth, d, 0, (z0 + z1) / 2), floorM, 0, top - depth / 2, (z0 + z1) / 2);
      W.addBox(C.x, C.z + (z0 + z1) / 2, HX, d / 2, 0, Y + top - depth, Y + top, { mat: 'masonry' });
      return m;
    };
    const room = { i, h, vault: true, door: true, C, g: grp, Y, fish: [], props: [], foes: [], timers: {}, grapples: [] };
    // the shell: long walls, the two ends, a high dark ceiling, a void under the pits
    for (const sx of [-1, 1]) { add(slabGeo(1, 16, L + 2, sx * (HX + 0.5), L / 2), stone, sx * (HX + 0.5), 5, L / 2); W.addBox(C.x + sx * (HX + 0.5), C.z + L / 2, 0.5, L / 2 + 1, 0, Y - 20, Y + 13, { mat: 'masonry' }); }
    for (const z of [-0.5, L + 0.5]) { add(slabGeo(HX * 2 + 2, 16, 1, 0, z), stone, 0, 5, z); W.addBox(C.x, C.z + z, HX + 1, 0.5, 0, Y - 20, Y + 13, { mat: 'masonry' }); }
    add(slabGeo(HX * 2 + 2, 1, L + 2, 0, L / 2), dark, 0, 13, L / 2);
    add(new THREE.PlaneGeometry(HX * 2, L).rotateX(-Math.PI / 2), dark, 0, -14, L / 2);
    // the floors: A and B's landing; B's far side and C's start; C's ledge, D, and E (all LEDGE up)
    floor(0, 18, 0); floor(26, 33, 0); floor(45, GAP0, LEDGE, LEDGE + 1); floor(GAP1, L, LEDGE, LEDGE + 1);
    // lights: pale blue glows along the walls
    for (let z = 4; z < L; z += 8) for (const sx of [-1, 1]) { const f = W.glow(0x9fd8ff, 3.0); f.position.set(C.x + sx * (HX - 0.4), Y + (z > 44 ? LEDGE : 0) + 3, C.z + z); f.material.opacity = 0.45; grp.add(f); }
    const glyph = (z, y) => { const f = W.glow(0xbff4ff, 1.6); f.position.set(C.x, Y + y, C.z + z); f.material.opacity = 0.7; grp.add(f); return f; };
    // the ways out: the light by the door, and (once won) the one past the prize
    room.entry = C.clone().add(V(0, 0, 2.6));
    room.exitA = C.clone().add(V(0, 0, 0.9));
    room.exitE = C.clone().add(V(0, LEDGE, L - 1.4));
    room.exitP = room.exitA;
    room.face = 0;
    const beamA = [add(new THREE.CylinderGeometry(0.9, 1.5, 8, 12, 1, true), M.beam, 0, 4, 0.9), add(new THREE.CircleGeometry(1.5, 14).rotateX(-Math.PI / 2), M.beam, 0, 0.03, 0.9)];
    const beamE = [add(new THREE.CylinderGeometry(0.9, 1.5, 8, 12, 1, true), M.beam, 0, LEDGE + 4, L - 1.4), add(new THREE.CircleGeometry(1.5, 14).rotateX(-Math.PI / 2), M.beam, 0, LEDGE + 0.03, L - 1.4)];
    room.beams = beamA;
    const api = () => g.api?.vault || {};
    // a gate of iron bars across the hall at z (down in the floor when open)
    const gate = (z, y0) => {
      const bars = new THREE.Group();
      for (let k = 0; k < 13; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.2, 0.14), iron); b.position.set(-HX + 0.5 + k * ((HX * 2 - 1) / 12), 2.1, 0); bars.add(b); }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(HX * 2, 0.25, 0.2), iron); rail.position.y = 3.9; bars.add(rail);
      bars.position.set(C.x, Y + y0, C.z + z); grp.add(bars);
      const gt = { bars, z, y0, so: null, shut: false };
      gt.close = () => { if (gt.shut) return; gt.shut = true; bars.position.y = Y + y0; gt.so = W.addBox(C.x, C.z + z, HX, 0.25, 0, Y + y0 - 1, Y + y0 + 4.2, { mat: 'masonry' }); };
      gt.open = (now) => { if (!gt.shut && !now) return; gt.shut = false; if (gt.so) { W.removeSolid(gt.so); gt.so = null; } gt.sinkT = now ? 9 : 0; if (now) bars.position.y = Y + y0 - 4.4; };
      gt.tick = (dt) => { if (!gt.shut && gt.sinkT !== undefined && gt.sinkT < 1.2) { gt.sinkT += dt; bars.position.y = Y + y0 - Math.min(1, gt.sinkT / 1.2) * 4.4; } };
      return gt;
    };
    const gateA = gate(14, 0), gateE = gate(GAP1 + 4.5, LEDGE);
    room.gates = [gateA, gateE];
    // B: the pegs and the bridge (two columns of planks over the pit, down out of sight till they rise)
    room.pegs = [-3.2, 0, 3.2].map((x) => {
      const q = C.clone().add(V(x, 0, 16.6)), m = tpl.Peg.clone();
      m.position.copy(q); grp.add(m);
      return { p: q, m, down: false, so: null };
    });
    room.planks = [];
    for (let r = 0; r < 4; r++) for (const x of [-0.66, 0.66]) {
      const z = 19.1 + r * 1.95, m = tpl.Plank.clone();
      m.rotation.y = Math.PI / 2; m.position.set(C.x + x, Y - 7, C.z + z); grp.add(m);
      room.planks.push({ m, x, z, up: 0, so: null, k: r });
    }
    // C: the ledge's post with the gold rings
    {
      const at = C.clone().add(V(0, LEDGE, 45.7));
      if (tpl.post) { const o = tpl.post.clone(); o.position.copy(at); o.rotation.y = Math.PI; grp.add(o); }
      W.addCyl(at.x, at.z, 0.32, at.y - 1, at.y + 1.5, { mat: 'wood' });
      room.grapples.push({ p: at.clone().add(V(0, 3.15, 0)), r: 0.8, land: C.clone().add(V(0, LEDGE, 47.6)) });
    }
    // D: the vent at the gap's edge (it fills your magic), the gap's own glyph over the far side
    room.vent = C.clone().add(V(0, LEDGE, 50));
    const ventM = add(new THREE.CylinderGeometry(1.1, 1.1, 3, 12, 1, true), M.beam, 0, LEDGE + 1.5, 50);
    glyph(GAP1 + 0.5, LEDGE + 3.5);
    // B's downdraft: the gale falling into the pit (the boots can't hold you over it)
    const draft = add(new THREE.BoxGeometry(HX * 2 - 0.2, 14, 7.8), ps1Mat({ map: T.water, color: 0xd8f4ff, transparent: true, additive: true, opacity: 0.16, scroll: new THREE.Vector2(0, 1.4), side: THREE.DoubleSide, emissive: true, fog: false }), 0, -5, 22);
    room.noFloat = (q) => { const z = q.z - C.z; return z > 18.05 && z < 25.95 && q.y < Y + 3; };
    // E: the pedestal and the Long Chain on it
    room.ped = C.clone().add(V(0, LEDGE, L - 5));
    if (tpl.Altar) { const a = tpl.Altar.clone(); a.position.copy(room.ped); grp.add(a); }
    W.addCyl(room.ped.x, room.ped.z, 0.6, room.ped.y - 0.5, room.ped.y + 1.15, { mat: 'masonry', noCam: true });
    room.arena = { c: C.clone().add(V(0, LEDGE, (GAP1 + 5 + L - 1) / 2)), y: Y + LEDGE, hx: HX, hz: (L - 1 - GAP1 - 5) / 2, posts: [{ x: room.ped.x, z: room.ped.z, r: 0.9 }] };   // (Old Bluster's: wardens.js)
    room.coil = tpl.Coil.clone(); room.coil.scale.setScalar(1.6); room.coil.position.copy(room.ped).add(V(0, 1.25, 0)); room.coil.visible = false; grp.add(room.coil);

    // ---------------------------------------------------------------- what's won (kept on the hole, saved)
    h.prog ||= { a: false, b: false, done: false };
    const P = h.prog;
    room.spawn = (kinds, z0, y) => kinds.forEach((k, n) => {
      const a = (n / kinds.length) * Math.PI * 2, x = Math.sin(a) * 3.6, z = z0 + Math.cos(a) * 3.6;
      const e = api().spawn?.(k, C.x + x, C.z + z, Y + y);
      if (e) { e.pack = room.foes; room.foes.push(e); }
      (room.seen ||= []).push(e ? `${k}@${(z0 > 40 ? 'E' : 'A')}${e.dark ? '*' : ''}` : `${k}:FAILED`);   // (for the playtests)
    });
    room.clearFoes = () => { for (const e of room.foes) if (!e.dead) { e.dead = true; e.root.visible = false; } room.foes = []; };
    const alive = () => room.foes.some((e) => !e.dead && e.state !== 'dying');
    const raiseBridge = (now) => { P.b = true; room.bridgeT = now ? 99 : 0; };
    const setPeg = (pg, down) => {
      pg.down = down; pg.m.position.y = pg.p.y - (down ? 0.8 : 0);
      if (down && pg.so) { W.removeSolid(pg.so); pg.so = null; }
      if (!down && !pg.so) pg.so = W.addCyl(pg.p.x, pg.p.z, 0.42, pg.p.y - 0.5, pg.p.y + 0.95, { mat: 'wood', noCam: true });
    };

    room.reset = () => {
      room.clearFoes();
      room.timers = { age: 0 }; room.pegT = 0; room.fightA = false; room.fightE = false; room.bossOn = false; room.wave = 0; room.told = {};
      room.boss?.sleep();
      gateA.shut = true; if (!gateA.so) gateA.so = W.addBox(C.x, C.z + 14, HX, 0.25, 0, Y - 1, Y + 4.2, { mat: 'masonry' });
      if (P.a) gateA.open(true); else gateA.bars.position.y = Y;
      gateE.open(true);
      for (const pg of room.pegs) setPeg(pg, P.b);
      for (const pl of room.planks) { pl.up = P.b ? 1 : 0; room.setPlank(pl); }
      room.coil.visible = !!P.won && !P.done;
      room.beams = P.done ? [...beamA, ...beamE] : beamA;
      for (const m of beamE) m.visible = P.done;
    };
    room.setPlank = (pl) => {
      const e = pl.up * pl.up * (3 - 2 * pl.up);
      pl.m.position.y = Y - 7 * (1 - e);
      if (pl.up >= 1 && !pl.so) pl.so = W.addBox(C.x + pl.x, C.z + pl.z, 0.72, 1.05, 0, Y - 0.3, Y, { mat: 'wood' });   // (the two columns overlap: no seam down the middle)
      if (pl.up < 1 && pl.so) { W.removeSolid(pl.so); pl.so = null; }
    };

    // a hammer's blow in the vault (B's pegs)
    room.pound = (p) => {
      if (P.b) return false;
      for (const pg of room.pegs) if (!pg.down && Math.hypot(p.x - pg.p.x, p.z - pg.p.z) < 1.3 && Math.abs(p.y - pg.p.y) < 1.5) {
        setPeg(pg, true);
        api().sfx?.('lock', { rate: 0.8 + room.pegs.filter((q) => q.down).length * 0.12 });
        if (room.pegT <= 0) { room.pegT = PEG_TIME; api().say?.('pegs'); }
        if (room.pegs.every((q) => q.down)) { room.pegT = 0; raiseBridge(false); api().bridge?.(); }
        return true;
      }
      return false;
    };
    room.strike = () => [];

    // where a fall puts you: the start of the room you fell from (main costs it half a heart, as in the keep)
    room.fallTo = (p) => {
      const z = p.z - C.z;
      if (z < 30) return { at: C.clone().add(V(0, 0, 15.0)) };
      if (z < 48) return { at: C.clone().add(V(0, 0, 31.5)) };
      return { at: C.clone().add(V(0, LEDGE, 49.5)) };
    };

    room.tick = (dt, t, player) => {
      const p = player.pos, z = p.z - C.z, up = p.y - Y;
      room.timers.age = (room.timers.age || 0) + dt;
      for (const gt of room.gates) gt.tick(dt);
      for (const e of room.foes) if (!e.dead && e.pos.y < Y + (e.pos.z - C.z > 44 ? LEDGE : 0) - 6) { e.dead = true; e.root.visible = false; }
      // A: the hall's fight, a moment after you come in
      if (!P.a && !room.fightA && room.timers.age > 1.0) { room.fightA = true; room.spawn(['stinger', 'scarab', 'spitter'], 8, 0); api().say?.('hall'); }
      if (!P.a && room.fightA && !alive() && room.foes.length) { P.a = true; gateA.open(); api().sfx?.('door', { rate: 0.8 }); api().say?.('gate'); }
      // B: the clock on the pegs; the bridge rising plank by plank
      if (room.pegT > 0) {
        const t0 = room.pegT; room.pegT -= dt;
        if (Math.ceil(t0) !== Math.ceil(room.pegT) && room.pegT > 0) api().sfx?.('tick', { rate: room.pegT < 3 ? 1.4 : 1, vol: 0.6 });
        if (room.pegT <= 0 && !P.b) { for (const pg of room.pegs) setPeg(pg, false); api().sfx?.('deny'); api().say?.('pegfail'); }
      }
      if (P.b && room.bridgeT !== undefined) {
        room.bridgeT += dt;
        for (const pl of room.planks) if (pl.up < 1) {
          const k = Math.max(0, Math.min(1, (room.bridgeT - pl.k * 0.45) / 0.8));
          if (k > 0 && pl.up === 0) api().sfx?.('slam', { rate: 1.1 + pl.k * 0.1, vol: 0.5 });
          pl.up = k; room.setPlank(pl);
        }
      }
      if (!room.told.b && z > 14.5 && z < 18 && !P.b) { room.told.b = true; api().say?.('pit'); }
      if (!room.told.c && z > 30 && z < 33) { room.told.c = true; api().say?.('chasm'); }
      // D: the vent fills your magic; Pip at the gap
      ventM.rotation.y += dt * 2; draft.material.uniforms && (draft.material.uniforms.uOpacity.value = P.b ? 0.08 : 0.16);
      if (Math.hypot(p.x - room.vent.x, p.z - room.vent.z) < 1.4 && Math.abs(up - LEDGE) < 1) api().refill?.(dt);
      if (!room.told.d && z > 48 && z < GAP0 && up > LEDGE - 0.5) { room.told.d = true; api().say?.('gap'); }
      // E: the doors bar behind you and the waves come; then the Long Chain
      if (!P.won && !room.fightE && !room.bossOn && z > GAP1 + 6.5 && up > LEDGE - 0.5) { room.fightE = true; room.wave = 0; gateE.close(); api().say?.('warden'); room.nextWave(); }
      if (room.fightE && !alive()) {
        if (room.wave < WAVES.length) room.nextWave();
        else {   // the last guard gets up ('wait': it's for HERO 1 to start)
          const r = api().boss ? api().boss(room) : false;
          if (r !== 'wait') { room.fightE = false; if (r) room.bossOn = true; else room.won(); }
        }
      }
      // (the hall won before its guard was there to wake: it's waiting)
      if (P.won && !room.bossOn && z > GAP1 + 6.5 && up > LEDGE - 0.5 && api().bossLeft?.()) { const r = api().boss(room); if (r && r !== 'wait') { room.bossOn = true; gateE.close(); } }
      if (room.coil.visible && !room.bossOn) {
        room.coil.rotation.y += dt * 1.6; room.coil.position.y = room.ped.y + 1.25 + Math.sin(t * 2) * 0.08;
        if (Math.hypot(p.x - room.ped.x, p.z - room.ped.z) < 1.6 && Math.abs(up - LEDGE) < 1.5) {
          if (api().prize?.() !== false) { room.coil.visible = false; P.done = true; for (const m of beamE) m.visible = true; room.beams = [...beamA, ...beamE]; }
        }
      }
      // the nearer light is the way out (the far one once the prize is won)
      room.exitP = P.done && p.distanceTo(room.exitE) < p.distanceTo(room.exitA) ? room.exitE : room.exitA;
    };
    // the guard's beaten: the bars sink, the chain's there to take
    room.won = () => { room.fightE = false; room.bossOn = false; gateE.open(); P.won = true; if (!P.done) { room.coil.visible = true; api().say?.('won'); } api().sfx?.('sigil', { vol: 0.7 }); };
    room.shutIn = () => { room.fightE = false; room.bossOn = true; gateE.close(); };
    room.nextWave = () => { room.spawn(WAVES[room.wave], L - 12, LEDGE); room.wave++; api().wave?.(room.wave); };
    for (const m of beamE) m.visible = false;
    return room;
  };
}
