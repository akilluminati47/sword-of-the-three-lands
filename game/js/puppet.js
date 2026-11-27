// Shared for Blender-built people (villagers, Gharn): PS1 materials, talking mouths, and the
// hero's clips moved onto their own skeletons (rotations as they are, hips height re-based).
import * as THREE from 'three';
import { ps1Mat } from './ps1.js';

export function ps1ify(root) {
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const out = list.map((src) => {
      if (src.uniforms) return src;   // (already a PS1 material: a copy of something done before)
      if (!cache.has(src)) {
        if (src.map) {
          src.map.colorSpace = THREE.NoColorSpace;
          src.map.magFilter = src.map.minFilter = THREE.NearestFilter;
          src.map.generateMipmaps = false;
          src.map.needsUpdate = true;
        }
        const m = ps1Mat({ map: src.map, color: src.map ? 0xffffff : src.color.clone().convertLinearToSRGB(), emissive: /Crystal|Jewel|Eye|Gem/.test(src.name) });
        m.name = src.name;
        cache.set(src, m);
      }
      return cache.get(src);
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}

// closed / open mouth versions of a painted face
export function mouthTextures(map, rect) {
  const img = map.image, w = img.width, h = img.height;
  const make = (open) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    if (open) {
      const [x0, y0, x1] = rect;
      g.fillStyle = '#3a0c0c'; g.fillRect(x0, y0 - 1, x1 - x0, 3);
      g.fillStyle = '#b84a4a'; g.fillRect(x0 + 1, y0 + 1, x1 - x0 - 2, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  };
  return [make(false), make(true)];
}


export function retarget(clip, bones, heroRest) {
  const hipsD = bones.hips && heroRest.hips ? bones.hips.position.clone().sub(heroRest.hips) : new THREE.Vector3();
  const tracks = [];
  for (const t of clip.tracks) {
    if (t.name.endsWith('.quaternion') || t.name === 'root.position') tracks.push(t);
    else if (t.name === 'hips.position') {
      const c = t.clone();
      for (let i = 0; i < c.values.length; i += 3) { c.values[i] += hipsD.x; c.values[i + 1] += hipsD.y; c.values[i + 2] += hipsD.z; }
      tracks.push(c);
    }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// a GLB rig node -> ready-to-use puppet with named actions
export function puppet(rig, clips, heroRest, names, once = []) {
  rig.traverse((o) => { if (o.isBone) o.name = o.name.replace(/_\d+$/, ''); });
  ps1ify(rig);
  let face = null;
  rig.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (/Face/.test(m.name)) face = m; }); });
  const mouth = face && rig.userData.mouth ? mouthTextures(face.uniforms.tMap.value, rig.userData.mouth) : null;
  if (mouth) face.uniforms.tMap.value = mouth[0];
  const bones = {};
  rig.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const mixer = new THREE.AnimationMixer(rig);
  const acts = {};
  for (const c of clips) {
    if (!names.includes(c.name)) continue;
    const a = mixer.clipAction(retarget(c, bones, heroRest));
    if (once.includes(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    acts[c.name] = a;
  }
  const P = {
    rig, mixer, acts, bones, face, mouth, cur: null,
    play(name, fade = 0.2, ts = 1) {
      const a = acts[name];
      if (!a) return;
      if (P.cur === a && !once.includes(name)) { a.timeScale = ts; return; }
      a.reset().setEffectiveWeight(1).setEffectiveTimeScale(ts).fadeIn(fade).play();
      if (P.cur && P.cur !== a) P.cur.fadeOut(fade);
      P.cur = a;
    },
    talk(on, t) { if (mouth) face.uniforms.tMap.value = on && Math.sin(t * 22) > 0 ? mouth[1] : mouth[0]; },
    // legs at the pace a scene moves the body along its own path (no gliding): `at` is where it stands (world), and
    // since the last call the ground it covered picks Walk / Run / Sprint, timed like the hero's stride (player.js
    // STRIDE, metres a loop) scaled by s, its size against his; stopped, the stance. Over 0.6 m in a frame is a cut
    // a body that picks its own clips: only its pace. Whatever walk, run or strafe it's in is timed to the ground it
    // really covered since last frame (a wall it runs into: its legs all but stop, never a run on the spot); any other
    // clip is left alone. s: its size against the hero's
    retime(at, dt, s = 1) {
      const L = P.rtAt || (P.rtAt = at.clone()), v = dt > 0 ? Math.hypot(at.x - L.x, at.z - L.z) / dt : 0;
      L.copy(at);
      if (!(dt > 0) || v * dt > 0.6) return;
      P.rtSp = (P.rtSp ?? v) + (v - (P.rtSp ?? v)) * (1 - Math.exp(-dt * 10));
      const a = P.cur, st = a && STRIDE_ALL[a.getClip().name];
      if (st) { const dur = a.getClip().duration; a.timeScale = Math.min(5.5 * dur, Math.max(0.12, P.rtSp * dur / (st * s))); }
    },
    pace(at, dt, s = 1, stance = 'IdleRelaxed') {
      const L = P.legAt || (P.legAt = at.clone()), v = dt > 0 ? Math.hypot(at.x - L.x, at.z - L.z) / dt : 0;
      L.copy(at);
      if (v * dt > 0.6) { P.legSp = 0; return 0; }
      const sp = (P.legSp = (P.legSp || 0) + (v - (P.legSp || 0)) * (1 - Math.exp(-dt * 10)));
      const want = sp < 0.25 ? stance : sp < 3.0 * s ? 'Walk' : sp < 5.5 * s || !acts.Sprint ? 'Run' : 'Sprint';
      if (acts[want]) { const dur = acts[want].getClip().duration; P.play(want, 0.2, want in STRIDE ? Math.min(5.5 * dur, Math.max(0.3, sp * dur / (STRIDE[want] * s))) : 1); }   // (at most 5.5 loops a second)
      return sp;
    },
  };
  return P;
}
const STRIDE = { Walk: 0.62, Run: 1.15, Sprint: 1.65 };   // (player.js STRIDE)
const STRIDE_ALL = { ...STRIDE, LockFwd: 0.95, LockBack: 0.6, StrafeL: 0.58, StrafeR: 0.58 };
