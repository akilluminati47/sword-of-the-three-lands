# Work log: Sword of the Three Lands, pass 2 (2026-11-19, /loop)

Live: https://sword-of-the-three-lands.pages.dev · repo: gitlab.com/akilluminati247/sword-of-the-three-lands
Local preview: launch config `three-sigils` (serve.py, port 8361). `?skip` skips the intro. Debug: `window.__game`
(step, view, cam, tp, grab(k), story('onBeastsDone'|'afterSword'), beasts, npcs, box ...).
Deploy: `wrangler pages deploy game --project-name sword-of-the-three-lands --branch main`, then push to `gitlab`
(identity in the repo config is the no-reply one; push with `_gitlab-migration/gl.py` git_auth_args).
Syntax check: copy a module to the scratchpad as .mjs and `node --check` it (plain .js is checked as CommonJS).
Never write JS with backslashes through a bash heredoc (it eats them): use Write/Edit.

## Art rule (the user, 2026-11-19)
Every character and creature is modelled in Blender like the hero (lathe/sphere/tube/prism from
build_hero_ps1.py, painted nearest textures, curvature, elf ears on folk), never three.js boxes in code.
- build_folk.py -> game/assets/folk.glb: 5 villagers, each on a hero-layout skeleton (same bone directions, own
  lengths). The game plays the hero's clips on them (quaternion tracks + re-based hips position).
- build_beasts.py -> game/assets/beasts.glb: Beast_boar/maw/yak as named rigid parts (Body, Head, Jaw, Leg0-3, Tail,
  Fin, Core, Belly, HornL/R, ArmorL/R) that beasts.js animates.
- Run either via the Blender MCP (exec with __name__ "__main__") or `blender -b --python <script>`.
- Hero anims: attacks.py (rebuild with `blender -b --factory-startup --python rig_hero.py`, ~1 min).

## Story flow (G flags)
intro (treehouse, PIP bonks the sleeping hero) -> sigils (G.got) -> thief steals shield (G.bossStarted) -> beaten
(G.bossDone): storm, keep rises -> draw the sword (G.swordDrawn, legend blade +1 dmg) -> 3 beasts wake at the shrines
(G.beasts[k]) -> heart containers -> all three (G.beastsDone) -> [placeholder: TO BE CONTINUED]
NEXT: gate cutscene, Gharn on his dark horse, horse fight -> bow (G.hasBow) -> dungeon -> ghosts -> final boss.

## Checklist
- [x] dialogue box + storyboard runner (story.js: TextBox, Story; scenes.js has the boards)
- [x] hero anims: Sleep, Bonk, WakeUp, Nod, Surprised, Resolve, LeverPull, Talk, Talk2, OldIdle, Wave, Cheer;
      SkyRend replaced by SkyCyclone (reverse air spin)
- [x] treehouse (world.buildTreehouse) + intro; Esc/Start skips it
- [x] villagers (npcs.js + folk.glb), lore per stage (seal/open/castle/hero/rider/bow), hail + wave after the sword
- [x] steal / victory / sword / beast-intro cutscenes use text boxes
- [x] three beasts (beasts.js + beasts.glb) with gimmicks, intros, boss bar, heart containers (+1 max heart)
- [x] head twitch: head look off while charging/attacking/airborne, decays fast
- [ ] item wheel (hold RB/LB or Tab): vignette, pause, square sword/bow icons, release to switch (CSS is in index.html: #wheel, .slot, #cross, #item)
- [ ] bow: aim (hold X/J), arrows, aim assist, arrow hits (enemies, targets, ghosts, bosses)
- [ ] gate cutscene + horse fight: Gharn (goblin) + dark horse modelled in Blender; hooves by ground; deep grunts only on hurt/attack
- [ ] dungeon generator + puzzles + solvability check (no soft locks)
- [ ] dining hall: three lantern ghosts (Blender), laughs/swooshes, last needs shield deflect; magic halls (wind, twist)
- [ ] final boss (sword + arrows + shield deflect) + ending
- [ ] dark enemy variants after the castle, higher spawn rate
- [ ] sounds: blip/tick (text), bonk, surprise, hooves x4, goblin grunts, ghost laughs/swoosh, bow/arrow, lever/door/chest, container fanfare
- [ ] Bram's staff pose; Kip's cap brim check in game; boar stumps from Blender

## Log
- 2026-11-19 pass 1: story system, treehouse intro, villagers (first as code boxes; the user asked for Blender-made
  ones "like the boy", redone as folk.glb), beasts (redone as beasts.glb), scenes with text, heart containers,
  deployed (57ea0447).
