# Work log: Sword of the Three Lands, pass 2 (2026-11-19, /loop)

Live: https://sword-of-the-three-lands.pages.dev · repo: gitlab.com/akilluminati247/sword-of-the-three-lands
Local preview: launch config `three-sigils` (serve.py, port 8361). Debug: `window.__game` (step, view, cam, tp, ...).
Deploy: `wrangler pages deploy game --project-name sword-of-the-three-lands --branch main`, then push to `gitlab`
(identity in the repo config is the no-reply one; push with `_gitlab-migration/gl.py` git_auth_args).

## Story flow (G.phase)
0 intro: wake in the treehouse (fairy PIP bonks the sleeping hero), talk to villagers, find 3 sigils
1 Carapace Thief steals the shield at the dais; beat it, shield back
2 storm night, Hive Keep (Lord Gharn's goblin castle) rises; villagers hail the hero; draw the sword
3 drawing the sword wakes three biome beasts (one per land); each drops a heart container (+1 max heart)
4 after the third: cutscene, Gharn on his dark horse rides out of the gate; horse fight outside the keep
5 Gharn drops bow + arrows; dungeon (generated, solvable): switches, levers, eye targets, torches, keys
6 dining hall: three lantern ghosts (arrows; last one needs shield deflect), magic halls (wind, twist)
7 throne: Gharn on foot (sword + arrows + shield deflect); ending

## Checklist
- [ ] dialogue box + storyboard runner (text advances the scene; speaker talk/hold anims)
- [ ] hero anims (Blender): Sleep, Bonk, WakeUp, Nod, Surprised, Resolve, LeverPull; SkyRend -> reverse air spin
- [ ] treehouse + intro cutscene
- [ ] NPCs (5) with lore per phase; hail the hero after the castle + sword
- [ ] item wheel (hold RB/LB or Tab): vignette, pause, square sword/bow icons, release to switch
- [ ] bow: aim (hold X/J), arrows, lock-on aim assist, arrow hits (enemies, targets, ghosts, bosses)
- [ ] three biome beasts + heart containers
- [ ] gate cutscene + horse fight (hoof sounds per ground, deep grunts only on hurt/attack)
- [ ] dungeon generator + puzzles + solvability check (no soft locks)
- [ ] dining hall ghosts (laughs, swooshes), magic halls (wind, twist)
- [ ] final boss + ending
- [ ] dark enemy variants after the castle, higher spawn rate
- [ ] head twitch in charged attacks
- [ ] sounds: hooves x4 grounds, goblin grunts, ghost laughs/swoosh, horse, arrows, bow, lever, door, etc.
- [ ] playtest every phase end to end, deploy, push

## Log
