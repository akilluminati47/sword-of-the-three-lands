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
(G.beasts[k]) -> heart containers -> all three (G.beastsDone) -> gate cutscene, Gharn rides out (goblin.js Rider,
scenes.gateBeats) -> horse fight -> he flees, drops his bow (scenes.fleeBeats, G.hasBow, G.gateOpen) ->
gate trigger "ENTER THE KEEP" (main.enterKeep) -> the keep (dungeon.js) -> dining hall: the Supper Sisters
(ghosts.js, scenes.ghostBeats) -> throne: Gharn on foot (throne.js, scenes.throneBeats) -> ending (scenes.endingBeats:
the keep sinks, dawn, THE END with stats).

## Checklist
- [x] dialogue box + storyboard runner (story.js: TextBox, Story; scenes.js has the boards)
- [x] hero anims: Sleep, Bonk, WakeUp, Nod, Surprised, Resolve, LeverPull, Talk, Talk2, OldIdle, Wave, Cheer;
      SkyRend replaced by SkyCyclone (reverse air spin)
- [x] treehouse (world.buildTreehouse) + intro; Esc/Start skips it
- [x] villagers (npcs.js + folk.glb), lore per stage (seal/open/castle/hero/rider/bow), hail + wave after the sword
- [x] steal / victory / sword / beast-intro cutscenes use text boxes
- [x] three beasts (beasts.js + beasts.glb) with gimmicks, intros, boss bar, heart containers (+1 max heart)
- [x] head twitch: head look off while charging/attacking/airborne, decays fast
- [x] item wheel (hold Tab / LB / RB): freezes the game, square SWORD/BOW slots, release to switch (main.updateWheel)
- [x] bow: hold attack to aim (over-shoulder camera, procedural arms, nocked arrow), tap to snap-shoot; aim assist;
      arrows (projectiles friendly, Blender arrow model) hit bugs and bosses; proj.onArrow(p) hook for keep targets
- [x] gate cutscene + horse fight: Gharn + dark horse + bow from Blender (build_gharn.py -> gharn.glb); Gharn plays
      hero clips incl. Ride/RideSwing/RideShoot/RideHurt/Taunt/Point; hooves by world.groundKind; grunts only on hurt/attack;
      his text boxes are silent (GHARN.silent)
- [x] dungeon (dungeon.js Keep, KEEP_Y 400 above the island; props from build_keep.py -> keep.glb). Order from the
      seed: entry, eye, shuffle(lever, torch, crystal, kill), wind, twist, dining, throne + a key store room off an
      early room; the lock sits on a lever/wind/twist exit. validate() BFS proves the throne reachable (500 seeds: 0
      fails). Doors stay open once solved; the crystal can be struck again; pits respawn at the room you came in by
      (never below 1 heart); enemies that fall in are removed. Interactions: E pulls levers, opens chests, unlocks, leaves.
      Play-tested every puzzle with real arrows and keys (seed 4242). The dining hall shows TO BE CONTINUED for now.
- [x] wind hall (gusts push you off the walk unless a pillar shelters you), twisting hall (camera roll + fov breathing,
      spinning red arches)
- [x] dining hall: the Supper Sisters (build_ghost.py -> ghost.glb, tinted per sister): WICK (arrow while she shows ->
      reel -> cut), TALLOW (two fakes, only the real lantern burns), EMBER (lantern blocks arrows and blades; block her
      fireball back). Snickers on show, swooshes on moves, a wail on death. Preview in the cutscene, each speaks.
- [x] final boss: Gharn on foot behind a dark ward; block a bolt back or shoot his crown gem while he casts -> reel;
      ward down -> cleaver combos and sword gets through; phase 2: triple bolts, summons dark bugs, stomp ring (jump).
      Grunts only on attack/hurt; his text boxes silent. Ending storyboard -> THE END (G.won).
- [x] dark enemy variants (enemies.darken): purple shells, red eyes, 1.6x hp, faster; after the castle: respawns in 30 s
      (half come back dark), roaming dark pairs spawn near the hero every 14 s in the lands; all keep enemies are dark
- [x] sounds (gen_audio.py bank2, `python gen_audio.py new`): blip, tick, bonk, surprise, gate, hoof_* x4 grounds,
      snort, gob_grunt1-3, gob_hurt1-2, arrow, bowdraw, arrowhit, wheel, ghost_laugh1-3, ghost_swoosh1-2, ghost_die,
      lever, switch, door, chest, key, unlock, target, torch, puzzle. Voices are glottal pulses through vowel formants.
- [ ] nice-to-have: Bram's staff leans with his stoop; the boar's stumps are code lathes (bark texture from beasts.glb)

## Log
- 2026-11-21 (asked): **touch screens**, laid out like BLINGO's (its web index.html `#touchlayer`, game.js "touch (Roblox
  mobile style)"). game/js/touch.js: a floating stick in the bottom-left that glides back to a faded home; drag
  anywhere else to turn the camera, two fingers pinch to zoom (the wheel's steps), a quick tap confirms (Enter); round
  buttons in three sizes on the safe-area corners: SWORD, JUMP / USE, ROLL / ITEM (wears the item in hand, the HUD's
  item box hides), LOCK, ITEMS; a small d-pad cross above the stick (LIGHT, TIP, BOOTS and SONG once owned); MAP and
  pause top right (the minimap drops below them). Every button presses the keyboard's key (Input.touchKey), so holds,
  prompts and menus work unchanged; Input.stick feeds the movement. The first touch makes touch the device
  (body.touchmode; a keyboard or mouse switches back, phones' pretend mouse after a tap is ignored); the layer shows
  only in play. Prompts name the touch buttons ("E / A" reads USE; hud.js TOUCH). The HUD unit is now
  `min(100vw / 980, 100vh / 550)` (1920x1080 unchanged at ~1.96 px), so phones keep desktop's one top line (portrait:
  the compass 38vw, the magic bar shorter); on touch the boss bar sits under the compass and prompts rise above the
  thumbs. Tall screens see wider: the vertical view opens from 55 to ~85 degrees at phone portrait (main.js baseFov).
- 2026-11-21 (asked, from a reference video): the hero's horse restyled (build_gharn.py steed()): a deep red-brown coat,
  dark lower legs (`points`), a thick cream roll of mane on the crest with short locks both ways, a fuller three-lock
  forelock, a long all-cream three-strand tail, heavy white feathering (a flared skirt + tufts) over the hooves. The winged
  horse keeps white legs (pal points). horse.js: the tail lifts out behind with speed and streams at a gallop (the lift had
  the wrong sign: tails tucked under at speed on every horse).
- 2026-11-21 (asked): **co-op, part 3: one boss for everyone.** In a boss's fight states (`FIGHT` in coop.js) one game runs it
  and the others copy it. The first game into the fight with no `bst` stream heard for 1.2 s runs it (two at once: the
  lower slot keeps it; a copy that stops hearing it takes over with the copied fields). The runner's brain goes after the
  nearest hero who is in that fight (pose `bf`, `Hero.bproxy`; 2 s sticky), and a blow on another hero is sent there
  (`hurt`, that game calls `player.hurt`, so blocking and iframes are theirs). ~12 times a second it streams the boss
  (`bst`): its own number / flag / vector fields and its record's (never hp, dead, halved, phase2: health still comes
  through `bh`), every node of its model (one list per boss from its own Object3D props, traversed once, new parts appended;
  quaternions x1000, positions, scales, visibility, parent index so a rider thrown off his horse is reparented too; a
  rolling slice of 24 nodes plus whatever changed; split under the lobby's 16 KB) and uFlash / uOpacity. Copies ease every
  node toward it and copy the fields (e.pos for hit tests). Hooks go through a Proxy: state hooks (hp, dying, defeated,
  recover, phase2, hurt, hit, appear, allDone) run in every game from its own damage; hitter hooks (clank, parry, block,
  needFire, crack, fake) only in the game whose hero struck; the rest the runner plays and sends (`bev`), with its sounds,
  fx calls (spike and slam rings are fx, so they show), shots (`proj.fire`: each game's copy hits its own hero), summons
  (`enemies.spawn`, ids like `thief3`, hits shared through `eh`) and felled trees. A hit on a copy runs onHit there with
  damage held back (its clank, its sparks), then goes to the runner (`bhit`, also onArrow / onPound / reflectedHit /
  allyStun). Once the boss falls (HP sync), each game runs its own death and story. Not copied: the ghost sisters (shared
  HP only; spawns and decoys live in their update). Ring and slam damage only hits the hero the boss is after. Tested with
  two headless games on the live Worker: thief and Barkback within 2 cm, the thief hurting HERO 2 when it went for them,
  HERO 2's charged hit landing through HERO 1, the swarm's bugs and volleys in both, Gharn thrown off his horse in both,
  the kill and death story in both.
- 2026-11-21 (asked): **co-op, part 2.** Boss health is the party's: each game still fights its own copy (the boss chases
  that game's hero), but every `damage()` sends what it took and what's left (`bh`); the others take the larger of the two
  (simultaneous blows both count, a guard or floor that held catches up), half-health stops happen in every game, and a
  boss at 0 anywhere dies everywhere (the halving and window floors are skipped for that blow). A fight started late starts
  where the party has it (`party[key]`, 2 min fresh; a beaten boss stays beaten until TRY AGAIN). Thief, beasts (and
  their tree `selfHurt`), the horse fight, the throne, the ghost sisters (one key each), wisp, shell, shade, the summit
  duel; boss.js / beasts.js / warlord.js got a `damage(n, at)` split out of onHit. "HERO n IS FIGHTING X" and "HERO n BEAT
  X" toasts for those not in it. Keep and sky base grunts: an id by room and spawn turn (`k3.1`), hits and kills shared
  (`gh`; the killer gets the drop), and they chase the nearest hero (`grunts.pick`). Places: heroes in the keep, sky base
  or another grotto aren't drawn (pose `w`), with a toast when one goes into the keep or sky base. Pause menu: CO-OP page
  (only in a lobby) with GO TO / GO HELP beside a hero in the same place. Hurt heroes flash red (player.js `hurtT`,
  `redFlash`; others from their hearts dropping), and the name tags show hearts (DOWN when kneeling). Remote heroes' cloned
  materials keep the world's shared uniforms (fog, light).
- 2026-11-21 (asked): **co-op**, up to three heroes. The treehouse lamp (E / A): Pip's remark on your progress, then the
  CO-OP menu (host PUBLIC / PRIVATE with name + password, PROGRESSION HOST or SHARED, MASTER QUEST; or join from the public
  list / by name + password). Server: `lobby-worker/` (Cloudflare Worker `three-lands-lobby`, Durable Objects: Directory
  + a Lobby per room relaying JSON; `npx wrangler deploy` there). Client: `game/js/coop.js`. HERO 1 hosts (green), HERO 2
  red, HERO 3 blue (tunic and cap hue-shifted), names over heads, dots on the map. Others are the hero's model posed bone
  by bone (~10 sends a second). A guest reloads into the host's snapshot (`?coop=1` + sessionStorage, one reload only),
  standing behind HERO 1, and again when the host's story moves past it. Shared: gem purse (host's count settles drift),
  items (bow as an item only: `G.coopBow`), keep / sky chests and doors, hits on the island's foes (by list index; drops
  only for the killer). HOST progression: only HERO 1 takes sigils, heart containers, chests. Foes chase the nearest hero.
  0 hearts with no fairy: kneel until someone holds E / A by you; all down: game over (TRY AGAIN keeps the lobby). Master
  quest: blows x(1 + 0.35 per extra hero), foes take 1 / (1 + 0.5 per extra hero), come back sooner. Not synced yet: the ghost
  sisters' positions (health shared; the other bosses are one boss for all since part 3), grotto rooms. Tested with 2 and 3 headless pages on the live Worker.
- 2026-11-21 (asked): a theme for every fight and seamless loops. 11 boss themes (thief, boar, maw, yak, rider, ghosts,
  throne, wisp, shell, shade, summit) and the storm remixed per land (storm_forest/dunes/snow); audio.music picks
  storm_<land>. Loops: each track renders one period with wrapping reverb, opens on its own last bars, and
  loops.json gives the loop start (src.loopStart). tools_seams.py measures seams. Backups in soundtrack/.
- 2026-11-20 (asked, the HANDOFF-2026-11-20 request plus mid-turn asks):
  - **Money is gems** (extras.glb `Extra_Gem`, flat facets, tinted green 1 / blue 5 / gold 20, glow + twinkle, bounce
    and spin, `gem`/`gembig` chimes, burst on pickup). UI says GEMS; the save key is still `coins`. `dropGems()`.
  - **Magic:** foes drop green orbs (`spawnMagic(p,'orb')`, +5); grass, bushes and mushrooms drop a flask with the same
    orb inside (`Extra_Flask`, +12); keep chests the big flask (full). Only once the hero has magic.
  - **Drops** (`DROPS` in main.js: fairy, stinker, heart, magic, gem): mostly green gems; stinkers rare (bush 4%).
    Mushrooms cut like grass (18% fairy); crystals smash to the hammer (40% fairy).
  - **Scenery:** a cactus loses a piece per cut (3 hp), rocks crack per hammer pound (3, spires 5), crystals shatter,
    the hammer fells trees. Pieces are `world.debris` chunks: tumble, settle, cut/smash smaller (`hitDebris`), fade
    after 9 s. Softer sounds: `thunk` (wood), `leaves` (rustle), `hit1-3` (less snap); rock keeps chip/clank.
  - **Treehouse:** one big tree (`limb()` tubes): the trunk leans back from its roots, rises behind the hut, limbs carry
    one crown. **Thief** hp 70 -> 35; Pip says to save before the fight.
  - **Shop:** jars 1 + thief + horse fight (3), potion 69 (hearts AND magic), SELL A FISH +10. `G.olloSpent` shows
    riches (coin pile 30, vase 99, piles 150, parasol 250, crown on his head bone 400).
  - **Jars:** fish, pixie. A jarred fairy: R / d-pad down for full hearts, or it revives you (`startRevive`).
  - **Holes** (grotto.js, 2 per land + the fairy fountain, seeded): fall in -> rooms at GROTTO_Y 1300 (puddle, 3
    fish, light beam to climb out; or 12 columns, arches, fountain, 8 fairies: take one, jar one, or stand still by
    the water for all of them). `G.inGrotto`, own atmospheres, saves put you beside the hole.
  - **Game over** replaces revive: GAME OVER plate, then CONTINUE? SAVE & CONTINUE (Hollowmere, progress kept,
    `pickSlot()`), QUIT (`?title=load`). Keep/sky progress now restores even outdoors.
  - **Pip:** T / d-pad left: a tip on the locked foe (`tipFor` in scenes.js) or what to do next (`hintFor`). The
    intro has Pip say any controller works. Tips and hole/fairy scenes set `G.cine.freeze` (foes hold still).
  - **Devices:** `Input.device` (kb / pad, from the last thing used); `devText()` in hud.js shows only that device's
    buttons in "E / A" text (prompts, toasts, banners, dialogue, `[data-dev]` hints, menus).
  - **HUD:** sized by `--u`, extruded text (`--x3d`), 3D hit counter (label digits 0-9 + HITS, Cambria Bold),
    top-left cluster `#tl`. **Menus:** 3D logo-gold titles (PAUSED, SAVE GAME, LOAD GAME, SETTINGS, CONTROLS,
    OLLO'S CARPET, CONTINUE?); sliders take click and drag. `build_labels.py -- <name|theme>` renders just those.
  - serve.py takes PORT from the environment (the preview tool may hand out another port).
- 2026-11-20 (asked): the Carapace Thief drops the first heart container (and 25 coins). SETTINGS on the pause menu
  and the title (kept in localStorage sotl_settings): master / music / effects volume, camera speed, invert camera,
  screen shake, text speed, pixels (240 / 360 / 480 lines), dither, fullscreen, defaults; left / right adjust.
  Treehouse: the roof is open underneath (roofGeo soffit=false) with a ridge beam and rafters, so from inside you look
  up into the peak; a knotted rope net (T.net, alpha-cut, sagging) hangs across the back corner with two floats; the
  canopy and branches moved outside the hut. More bushes everywhere (hub fringe, woods, clearings, banks, savanna).
  Scenery on every swing (world.strike, one set per swing, outdoors): bushes burst (leaves; coins 38%, a heart if hurt,
  a STINKER 12%), cacti chunk away (either sword), trees shed leaves and bark and the sword from the stone fells them
  (TIMBER!), rocks and ice shed chips and dust and stay. Money: coins (copper 1, silver 5, gold 20) from foes, bushes,
  grass, bosses; purse under the hearts. OLLO the trader on a carpet at the edge of the square (an Oska-bodied folk,
  carpet texture, jars on display): talk opens his shop on the pause menu: EMPTY JAR 30 (the first after the thief,
  a second after Gharn's horse fight, two at most), PURPLE POTION 20 (fills an empty jar; R / d-pad down drinks it
  for full hearts; it also saves you from fainting by itself), SELL A STINKER +25. Stinkers (the title swirl, small,
  steaming) turn up when cutting bushes; E scoops one into an empty jar and the hero holds it up overhead with Pip's
  line every time (holdUp; buying a jar or a potion does the same). Saves keep coins, jars, stinkers, metOllo.
  New sounds (gen_audio.py shop): coin, scoop, drink, leaves, chip.
- 2026-11-20 (asked): ACT 2 (handoff plan). Story now: sword -> Gharn rides out at once (swordBeats + gateBeats, roars
  gone) -> horse fight -> bow -> keep -> sisters -> throne -> outside, castle stays, storm clears, roars (endingBeats) ->
  ELDER BRAM sends you on the hunt (talk to him: startHunt, beasts wake) -> each beast: heart container + a hamlet of
  three houses rises by its shrine with two settlers (world.buildHamlet, npcs.addVillage: FERN/BRAMBLE, SAFFRON/COBB,
  HOLLY/TOR) -> all three: the keep sinks, a floating island forms 70 m over it with a beam and a lift pad (skyBeats,
  main isle) -> E on the pad: THE SKY BASE (sky.js SkyBase on dungeon.js Keep, now built at any height: this.Y,
  opts tpl/colors/pits/names; fixed 9-room run at SKY_Y 800): landing, boot vault (chain post or eye-ladder up to the
  big chest: FLOAT BOOTS), the drift (9 m gap: hold jump in the air after the top of a jump, sinks 0.35 m/s, 6 magic/s),
  STORM WISP (ghost.glb x2.3, storm blue; gusts shove you off the ring, sleet; fire arrow into its lantern drops it on
  the raised middle platform for 6.5 s; first window stops at half; steps rise to the platform and its chest holds the
  QUAKE HAMMER), peg hall (three pegs in the passage out: pound them), weight room (heavy plate), the anvil (float to the
  island, pound its plate), IRON SHELL (sky.glb beetle; swords and arrows clank; a pound within 3.6 m flips it 5.5 s;
  belly takes 1.5x; first window stops at half), MIRROR HALL: SHADE (a skeleton clone of hero.glb, dark, red eyes, dark
  legend blade; mirrors your position across the hall, parries every blade; a pound floors it; at half the floor drops
  to 5 islands; it hops and throws dark beams; a fire arrow or a blocked-back beam staggers it; windows cap at 1/2 and
  1/4) -> finalBeats: the island falls -> THE END. Hammer: 4th wheel slot (down), Overhead clip at 0.78x, strike at
  0.25 s when the haft points out; stuns small foes, flips guarded ones, drives pegs, presses plates. build_sky.py ->
  sky.glb (Boots, Hammer with a mallet face and a back spike, Peg, Plate, Lift, Shell); icons for hammer and boots;
  gen_audio.py sky: pound, peg, plate, float, beam, build, gust, shell_flip, shade_laugh, crumble, music_sky.
  Saves v2 (throneDone, huntOn, skyOpen, inSky, hasBoots, hasHammer, wispDone, shellDone, sky snapshot); v1 saves whose
  beasts fell before Gharn count the hunt as done. Debug: __game.act2({ boots, hammer, sky }).
  Also asked: every swing uses the kick (RT) whoosh recipe (swing_bank; legend keeps a faint shimmer). Bow: the trigger
  (RT / K) draws plain arrows, the face button (X / J) fire arrows. Sound after loading a save: audio starts at boot and
  resumes on any input (gamepad too). HEAD TWITCH (the old one): three's mixer skips writing a bone whose mixed value
  did not change, so on frames where a clip holds still the head kept last frame's look turn and the look went on twice
  (a full-angle snap every second or so). Player.applyWeights now puts back what the mixer last wrote before each update
  (all bones); villagers' heads the same. Tested: idle glancing 10 s, 0 pops (was 3 in 7 s).
- 2026-11-20 (asked): TITLE v2 wired in. The 3D opening (game/js/intro.js, from drafts/intro3d.js) hangs in front of
  the title camera: 900 specks fly out of the dark onto the Blender swirl (title.glb), it shines, the Blender logo
  (assets/logo.png) fades in over its lower half, the hero's own LegendSword drops and sticks tip-down in the curl
  with a splat and a flash, and the island fades in behind. The 2D introfx canvas is gone. The sword prop is a group
  of meshes set at a slant in the hand, so the intro finds its long axis and narrow (tip) end and stands it tip-down.
  The user found the assembly a bit fast: specks now set off over 1.7 s and fly 2 s each (was 0.9 s and 1.2 s);
  every later beat moved back 1.5 s (menu at ~6.9 s). ?skip / ?slot poses the end state and shows the menu.
- 2026-11-19 (asked, via the Windhawk session): the TITLE. Press any key (browsers want one before sound), then
  game/js/intro.js plays: brown specks swirl in out of the dark and settle into a shiny three-tier swirl emblem, a
  glint, the title and "SOMETHING STINKS IN THE THREE LANDS" fade in, the sword from the stone drops and sticks in it
  (splat, shake, flash), and the live island fades in behind with stink lines rising. Any key skips. Then a menu:
  NEW GAME, LOAD GAME, CONTROLS. CONTROLS (also in the pause menu) is one organized page: Move, Fight, Items, Talk &
  Menus, keyboard and pad side by side. The canvas is 240 px tall and as wide as the window's shape (no stretching).
  Modeled on the beat of a classic title sequence, all our own art and words.
- 2026-11-19 (asked): GEOGRAPHY. The island is ~25% bigger (N 156, ISLAND_R 262) with a ragged coast of bays and
  points. Lands meet along sweeping, bending borders in belts (taiga, savanna, badlands) instead of a speckled seam.
  Mossgrove: rolling woods with clearings; a river springs from the hills by Frostreach and runs through a lake to the
  sea, on the side away from the shrine (paths cross at shallow fords; gently shelving banks, reeds and bushes).
  Sunscar: a basin of dunes combed across a seeded wind, with four wide flat-topped mesas (rock cliffs, one ramp each).
  Frostreach: foothills to a ridged massif up to ~50 m, cut by a swinging glacial valley; the shrine and its path sit
  on the valley floor; pines below 15 m, bare rock and ice above. Paths ease the ground under them (no cliffs). The
  castle and Gharn's field get flat pads (world.castleSpot). Props follow the ground (woods vs clearings, the snow
  line, no trees on cliffs). Roofs: gables in line with the walls, a soffit underneath, double-sided (no hollow shells
  or gaps from below); the treehouse trunk no longer pokes through the deck (the flickering "mat").
- 2026-11-19 (asked): the BOW draws: hold to pull, let go to loose; a weak pull lets the string down (no tap
  spam, a short cooldown between shots); a full draw flies fast and flat and hits for 3. The sword is never in hand with
  the bow out. Aiming tilts the camera well up (switches high on walls), the shot flies at whatever the sight is really
  on (walls stop the line: no parallax misses), and the sight snaps gold onto the keep's switches.
  MAGIC: the Supper Sisters are now a mid-keep fight in a bigger dining hall (22 m, pillars, three chandeliers); the last
  lantern's flame leaps into the hero's arrows: a magic bar and FIRE ARROWS on K / RT with the bow (4 of 32 magic,
  +1 damage, burning trail). Green magic jars drop from foes once you have magic; magic always creeps back to one shot,
  so a red eye can never lock you out. Keep order: entry, eyes, (lever, crystal, guards), DINING, torches, vault, chasm,
  wind, twist, throne. The vault's eye is a RED EYE: only a fire arrow wakes it. SECRET TORCHES: unlit sconces that open
  no door; light them all with fire and a hidden chest grows out of the floor (twisting hall: the throne key; the
  chasm: a big magic jar). The throne door is locked, and a second lock sits after the chasm (the store-room key).
  Item icons are rendered from the real models (render_icons.py: old sword, sword from the stone, bow, Chainshot).
- 2026-11-19 (asked): leaving the keep dropped the hero back onto the keep's invisible floors 400 m up (the keep's
  update ran on after the leave and took the drop for a pit fall): it stops the moment you leave now, and the keep map,
  compass mark and keep music go too. Keep floors and walls are cut into ~2 m pieces and tiled by world size (no more
  stretched, swimming textures). The item wheel is radial: hold it and point the stick, WASD or the mouse at any slot,
  change your mind freely; whatever is lit when you let go is equipped.
- 2026-11-19 (asked): the CHAINSHOT (Blender-built in build_keep.py with a big chest, ringed grapple post, ladder,
  Gharn's spiked shield, map and compass; its own sounds from gen_audio.py chain_bank: fire, bite, pull, miss, yank).
  Hold attack to aim (the sight turns gold on anything with the crossed gold rings), let go to fire; a tap bites the
  ringed thing in front. Posts haul the hero over; foes get a knock and a drag. Keep: the hall of eyes has a chest
  with the MAP and COMPASS (top-right keep map: rooms you've seen, all of them with the map; throne and unopened chests
  with the compass; the compass bar points at the throne room). New rooms after the four puzzles: CHAIN VAULT (shoot
  the eye across the pit to drop a ladder, climb to the ledge, big chest = Chainshot, bite the post across the pit to
  leave) and THE CHASM (chain to the ringed post on a high pillar, then to the far side). Throne: when his ward breaks
  Gharn raises the spiked shield (rings at its heart); every blow glances off until the Chainshot tears it away; then
  he reels and fights open; the shield flies back with the ward. Gharn in the field: the horse rears hard when he's
  thrown and bolts across the field when he's beaten; his line is now "No... no! This is impossible! / The sword was
  never supposed to be freed!" and he still drops the bow as he runs. Chest lids sat inside the boxes: fixed.
  Saves from the older keep layout (no signature) restart the keep fresh.
- 2026-11-19 (asked): Barkback no longer gets stuck at its shrine: in its intro it rams the low ruin pillar beside
  the shrine to rubble (the pillar made a pocket it could not leave). A charging Barkback fells trees (they tip over,
  lie a while, sink) and tramples bushes; a tree stuns it and costs it 4 HP, so leading it through the woods wears it
  down. Beasts that stop making progress in a chase unstick themselves: Barkback paws and charges, Frosthorn leaps.
  Talking: SHIFT / B starts a talk (shown in the prompt) and reads at the normal pace (finish line, then next);
  E / A jumps straight to the next line, holding it rushes through.
- 2026-11-19 (asked): the rift ring at the castle is gone (it never lay flat). Every boss needs its trick at least
  twice: one weak window can only take it to half (clamped), then it recovers (Barkback shakes off the stun, Dunemaw
  rolls back over and dives, Frosthorn's horns regrow, the thief leaps off to call its swarm with 2.5 s of safety,
  Gharn scrambles back to his horse, a sister fades off, the throne ward snaps back). Frosthorn now only takes damage
  with both horns broken; mounted/running Gharn only takes damage while thrown or getting up.
- 2026-11-19 (asked): three save slots (localStorage sotl_save_0-2) in the pause menu and on the title (L); a load
  reloads ?seed=S&slot=N and bootFromSave() rebuilds the story state, keep puzzles (keep.snapshot/restore), hearts,
  item and position; fights in progress restart. 3 starting hearts, damage in half hearts (dmg 1 = half, heavy 2 = one).
  The Carapace Thief's guard breaks only to charged attacks. Kip before the fight: "Nice shield! But I bet a charged
  attack still messes you up!". The sword from the stone: +0.55 reach, longer trail, gold trail and glitter, hand glow,
  gold hit bursts, lswing/lting sounds.
- 2026-11-19 (asked): Gharn rebuilt as a tall goblin (~2.3 m: long legs and arms, broad shoulders); the horse rebuilt
  as an athletic warhorse (deep chest, shoulder/rump/stifle muscle, tucked waist, long legs, arched crest). A
  Horse_Seat marker in gharn.glb tells goblin.js where his hips sit; hit centres, arrow height, ward size and cutscene
  cameras follow his size.
- 2026-11-19 pass 5 (audit, seed 9137): death in the guard room with guards up -> back at its door, bars still shut,
  clearing them opens it; leave the keep and come back -> solved doors stay open; death mid ghost fight -> back at the
  hall door, the sister fight carries on; 3000 frames of random input in the keep and outdoors: no errors, no NaNs.
  Beast/rider/thief deaths respawn at the fight's checkpoint. The loop is done; everything on the list is in.
- 2026-11-19 pass 4: ghosts, throne fight, ending, music_keep; deployed. Tested: each sister's weak point, the throne
  door opening after the third, ward broken by gem arrow and by a reflected bolt, ending to THE END.
- 2026-11-19 pass 3: the keep: generator + validator, 9 room types, Blender props, dark enemies; deployed.
  NEXT: dining-hall ghosts (Blender, 3 lantern sisters), throne fight (Gharn on foot), ending, a dungeon music track.
- 2026-11-19 pass 2: Gharn/horse/bow in Blender, gate scene, horse fight (reflect arrows to throw him), flee + bow,
  item wheel, bow aiming, 38 new sounds; deployed (7cb96173). Play-tested: blocking reflects his arrows, he is thrown,
  remounts, charges; beaten -> flees -> bow given; wheel switches items.
- 2026-11-19 pass 1: story system, treehouse intro, villagers (first as code boxes; the user asked for Blender-made
  ones "like the boy", redone as folk.glb), beasts (redone as beasts.glb), scenes with text, heart containers,
  deployed (57ea0447).
