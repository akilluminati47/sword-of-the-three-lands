// Sample playback (rendered by gen_audio.py): sfx with pitch variation, crossfaded music, ambience loops.
const NAMES = ['arrow', 'arrowhit', 'blip', 'block', 'bonk', 'bounce', 'bowdraw', 'castle', 'chain_bite', 'chain_fire', 'chain_miss', 'chain_pull', 'chain_yank', 'charge', 'charged',
  'chest', 'clank', 'cut', 'deflect', 'deny', 'dodge', 'door', 'draw', 'enter', 'faint', 'fire', 'gate', 'ghost_die',
  'ghost_laugh1', 'ghost_laugh2', 'ghost_laugh3', 'ghost_swoosh1', 'ghost_swoosh2', 'gob_grunt1', 'gob_grunt2',
  'gob_grunt3', 'gob_hurt1', 'gob_hurt2', 'heart', 'hit1', 'hit2', 'hit3', 'hoof_grass1', 'hoof_grass2',
  'hoof_sand1', 'hoof_sand2', 'hoof_snow1', 'hoof_snow2', 'hoof_stone1', 'hoof_stone2', 'hurt', 'jump', 'key',
  'kill', 'land', 'lever', 'lock', 'lswing1', 'lswing2', 'lswing3', 'lting', 'music_boss', 'music_keep', 'music_overworld', 'music_storm', 'puzzle', 'quake', 'rain', 'roar',
  'roll', 'sheathe', 'shield', 'sigil', 'slam', 'snort', 'splat', 'steal', 'step1', 'step2', 'step3', 'surprise',
  'swing1', 'swing2', 'swing3', 'switch', 'sword', 'target', 'thunder1', 'thunder2', 'tick', 'torch', 'unlock',
  'wheel', 'whoosh', 'wind', 'pound', 'peg', 'plate', 'float', 'beam', 'build', 'gust', 'shell_flip', 'shade_laugh', 'crumble', 'music_sky', 'coin', 'scoop', 'drink', 'leaves', 'chip',
  'gem', 'gembig', 'magic', 'fairy', 'heal', 'splash', 'fish', 'gameover', 'thunk', 'pluck', 'crystal', 'horsecall',
  'magicfill', 'boothum1', 'boothum2', 'boothum3', 'pegasuscall', 'wingbeat', 'rockhit', 'firehum', 'firearrow', 'bootson', 'bootsoff',
  'jarbreak', 'lighton', 'lightoff', 'punch', 'music_forest', 'music_dunes', 'music_snow', 'oi',
  'music_thief', 'music_boar', 'music_maw', 'music_yak', 'music_rider', 'music_ghosts', 'music_throne', 'music_wisp', 'music_shell',
  'music_shade', 'music_summit', 'music_storm_forest', 'music_storm_dunes', 'music_storm_snow', 'music_ollo', 'music_jail',
  'clayhit', 'claybreak', 'crowd', 'horn', 'fanfare', 'music_race_snow', 'music_race_grove', 'cork',
  'stinkfind1', 'stinkfind2', 'horsepoop'];   // (not rendered: the user's own, converted in with ffmpeg; see WORKLOG)
// game event -> sample (and default volume)
const MAP = {
  swing: ['swing', 0.55], whoosh: ['whoosh', 0.55], hit: ['hit', 0.8], kill: ['kill', 0.85], pop: ['splat', 0.5],
  clank: ['clank', 0.6], block: ['block', 0.75], deflect: ['deflect', 0.7], jump: ['jump', 0.4], land: ['land', 0.5],
  roll: ['roll', 0.5], dodge: ['dodge', 0.5], step: ['step', 0.22], bounce: ['bounce', 0.7], charge: ['charge', 0.45],
  charged: ['charged', 0.55], draw: ['draw', 0.6], sheathe: ['sheathe', 0.55], shield: ['shield', 0.5], hurt: ['hurt', 0.8],
  faint: ['faint', 0.8], heart: ['heart', 0.55], sigil: ['sigil', 0.75], sword: ['sword', 0.8], lock: ['lock', 0.45],
  deny: ['deny', 0.6], enter: ['enter', 0.5], fire: ['fire', 0.45], roar: ['roar', 0.9], slam: ['slam', 0.85],
  quake: ['quake', 0.8], thunder: ['thunder', 0.85], steal: ['steal', 0.75], cut: ['cut', 0.4], castle: ['castle', 0.9],
};

let ctx = null, master, sfxBus, musicBus, ambBus, verbIn;
const vols = { master: 1, music: 1, sfx: 1 };   // the player's settings, 0..1
const buffers = {}, ambs = {};
let musicNow = null, wantMusic = null;
let loops = {};   // music name -> where its loop starts (each track opens with its own last bars, then loops to bar 1)

function makeIR(c, secs = 1.4) {
  const n = Math.floor(c.sampleRate * secs), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  }
  return b;
}

export const audio = {
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0.9 * vols.master; master.connect(ctx.destination);
    const verb = ctx.createConvolver(); verb.buffer = makeIR(ctx);
    verbIn = ctx.createGain(); verbIn.gain.value = 0.18; verbIn.connect(verb); verb.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = vols.sfx; sfxBus.connect(master); sfxBus.connect(verbIn);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.42 * vols.music; musicBus.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = 0.5 * vols.sfx; ambBus.connect(master);
    fetch('assets/audio/loops.json').then((r) => r.json()).then((j) => { loops = j; }).catch(() => {});
    for (const n of NAMES) {
      fetch(`assets/audio/${n}.ogg`).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a))
        .then((b) => { buffers[n] = b; if (n.startsWith('music_') && wantMusic === n.slice(6)) this.music(wantMusic, 0.5); if (ambs[n]) this.amb(n, ambs[n].want, true); })
        .catch(() => {});
    }
  },

  // sound is still locked (browsers unlock it on a key, click or tap; a gamepad press doesn't count)
  get locked() { return !ctx || ctx.state !== 'running'; },

  // master / music / effects, each 0..1
  setVolumes(v) {
    Object.assign(vols, v);
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(0.9 * vols.master, t, 0.05);
    musicBus.gain.setTargetAtTime(0.42 * vols.music, t, 0.05);
    sfxBus.gain.setTargetAtTime(vols.sfx, t, 0.05);
    ambBus.gain.setTargetAtTime(0.5 * vols.sfx, t, 0.05);
  },

  sfx(name, { vol = 1, rate = 1, vary = 0.07 } = {}) {
    this.onSfx?.(name, vol);   // (the pad's rumble listens here, sound or no sound)
    if (!ctx) return;
    const [base, v0] = MAP[name] || [name, 0.6];
    let b = buffers[base];
    if (!b) { const vs = [1, 2, 3].map((i) => buffers[base + i]).filter(Boolean); b = vs[Math.floor(Math.random() * vs.length)]; }
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b;
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
    g.gain.value = v0 * vol;
    src.connect(g).connect(sfxBus);
    src.start();
  },

  music(name, fade = 1.6) {
    if (name === 'overworld' && this.landTrack) name = this.landTrack();
    if (name === 'storm' && this.landTrack) { const l = this.landTrack(); if (l !== 'overworld') name = 'storm_' + l; }   // (outdoors: each land has its own take on the theme and the storm)
    wantMusic = name;
    if (!ctx) return;
    if (musicNow?.name === name) return;
    const t = ctx.currentTime;
    if (musicNow) {
      const old = musicNow;
      old.g.gain.cancelScheduledValues(t);
      old.g.gain.setValueAtTime(old.g.gain.value, t);
      old.g.gain.linearRampToValueAtTime(0, t + fade);
      old.src.stop(t + fade + 0.1);
      musicNow = null;
    }
    const b = name && buffers['music_' + name];
    if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b;
    src.loop = true;
    if (loops[name] > 0 && loops[name] < b.duration) { src.loopStart = loops[name]; src.loopEnd = b.duration; }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + fade);
    src.connect(g).connect(musicBus);
    src.start();
    musicNow = { name, src, g };
  },

  get musicName() { return wantMusic; },

  // looping ambience with a target gain (0 stops it quietly)
  amb(name, gain, force = false) {
    const a = ambs[name] || (ambs[name] = { want: 0 });
    if (!force && Math.abs(a.want - gain) < 0.02) return;
    a.want = gain;
    if (!ctx || !buffers[name]) return;
    if (!a.src && gain > 0.01) {
      a.src = ctx.createBufferSource();
      a.src.buffer = buffers[name];
      a.src.loop = true;
      a.g = ctx.createGain();
      a.g.gain.value = 0;
      a.src.connect(a.g).connect(ambBus);
      a.src.start();
    }
    if (a.g) a.g.gain.setTargetAtTime(gain, ctx.currentTime, 0.4);
  },
};

export const sfx = (name, o) => audio.sfx(name, o);
// out of sight or out of focus (another window or tab, the phone's home screen, a locked screen): no music and no sound
// until the game's back in front
const away = () => document.hidden || !document.hasFocus();
const syncAway = () => { if (!ctx) return; if (away()) { if (ctx.state === 'running') ctx.suspend(); } else if (ctx.state === 'suspended') ctx.resume(); };
for (const ev of ['blur', 'focus', 'pagehide', 'pageshow']) addEventListener(ev, syncAway);
document.addEventListener('visibilitychange', syncAway);
