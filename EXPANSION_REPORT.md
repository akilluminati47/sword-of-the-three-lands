# The Three Lands expansion: final report

Twelve new locations, built as one connected route that runs from the end of the beast hunt into the late game. Every
location adds to the systems already in the game (the grotto rooms, the Chainshot, the Quake Hammer, the Float Boots,
saves, the map). None of them replaces anything. Old saves load as before. New fields in a save are optional and
default to "not yet".

## The route, in the order you play it

| # | Location | Where and when | What it asks of you | What you get |
|---|---|---|---|---|
| 1–3 | **The beasts' dens**: Barkback's Wallow, Dunemaw's Sink, Frosthorn's Cairn | Once a land's beast falls, its tracks lead from the shrine to a barrow that rises out of the ground | Wallow: cut four stumps in the rhythm they knock. Sink: keep moving over sand that gives way. Cairn: jump rings of ice spikes | A heart container (Wallow, Cairn); Dunemaw's chart, which puts every hole and fountain on the map (Sink) |
| 4 | **The Beasts' Roost** | A rock in the sky that the three dens' beams point to. A stair rises when all three dens are done | Climb the stair, fire the Chainshot at the ring post, then fight two waves (6 bug kinds) | A heart container and 60 gems. The three Gale rings appear on the map |
| 5–7 | **The Gale Spires**: Mossgrove, Sunscar, Frostreach | A ring of standing stones in each land | Hammer the peg: a spire rises and its gust carries you up | — |
| 8–10 | **The sky isles** above each spire | Up the gust | Mossgrove: hammer 5 pegs before a 14 s clock runs out. Sunscar: Chainshot across to a smaller rock. Frostreach: clear two waves | A Gale Feather each. All three make the **Gale Charm**, which halves the Float Boots' magic cost |
| 11 | **The Windworn Vault** (a dungeon) | A gatehouse rises beside the Roost's stair once you hold the Gale Charm | Five rooms: a fight; three pegs on a clock to raise a bridge (wind blocks floating over that pit); the Chainshot up to a ledge; a 13 m float gap with a vent that refills your magic; three waves behind barred doors | The **Long Chain**: the Chainshot reaches 30 m instead of 20 |
| 12 | **The Drift and the Eyrie** | Rocks come down out of the clouds over the Roost once you have the Long Chain | Five Chainshot shots of 21–28 m, which only the Long Chain reaches. Wisps guard the third rock; wisps and stingers guard the Eyrie | The last heart container, 100 gems, and the beasts' story: three hatched shells, one lit for each den you cleared |

Each location shows on Wren's map once you've found it, and a finished one is marked done.

## Where it lives

- Code (`game/js/`):
  - `dens.js`: the three dens;
  - `roost.js`: the Roost;
  - `gales.js`: the spires and the sky isles;
  - `vault.js`: the Windworn Vault;
  - `drift.js`: the Drift and the Eyrie;
  - small hooks in `main.js`: saves, the map, the Chainshot targets, the hammer, falls, Pip's lines;
  - `grotto.js`: gained `addDoorHole()`, so the dens and the vault share one way of being "a room behind a door";
  - `chainshot.js`: gained `setChainRange()` for the Long Chain.
- Models:
  - `game/assets/gales.glb`, built by `blender/build_gales.py`;
  - `game/assets/vault.glb`, built by `blender/build_vault.py`;
  - `game/assets/drift.glb`, built by `blender/build_drift.py`.

  Each script rebuilds its file with `blender -b --factory-startup --python <script> -- <out.glb> [preview.png]`.
- Playtest bots (`game/debug/`; the game never loads these):
  - `bot.js`;
  - `roosttest.js` (`rt.fullRun()`);
  - `galetest.js` (`gt.all()`);
  - `vaulttest.js` (`vt.full()`);
  - `drifttest.js` (`dt.full()`).

  Run them from the console of `?debug=horse&seed=N`.

## What was verified, and how

"Played" means a bot drove the real game: real inputs, the real physics and real frames, through `__game.step`. It did
not skip or teleport past the thing being tested.

**Played on seeds 1–5:**
- The Roost: the stair, the Chainshot up, both waves, the heart.
- All three Gale sites: raise, ride, solve, feather, and the Charm. The Charm's magic cost was measured at 3.0/s against 6.3/s without it.
- The Windworn Vault, start to finish: gatehouse, all five rooms, the Long Chain, out by the far door. On every seed, all 16 of its bugs spawned as the right kind in the right room.
- The Drift: all five shots, both fights, the heart.

**Played on one seed:**
- Falls and how you come back from them, in the Roost, the Vault and the Drift. A Vault fall costs half a heart, as in the keep. An outdoor fall costs nothing.
- Death in the Roost and in the Vault, then Continue.
- A real page reload after a pause-menu or slot save, for the Roost, the Gales, mid-Vault and after the Eyrie.
- Loading back to an earlier state in the same session: a spire lowers again, the stair sinks, the Drift goes away.
- The early game: none of this shows, and nothing errors.
- The Long Chain's reach: the same 24.8 m shot misses with the old reach and lands with the new one.

**Seen in screenshots only:** the outside of each location, plus the vault's bridge, chasm and warden's hall. That
covers how they look, not every angle.

**Not verified:**
- **Co-op** was never played; there was no second client. By design, the heart containers and the Long Chain can only be taken by Hero 1, and the Long Chain is not sent to other players. Room progress, like the dens', is per game.
- **The dens** were played in an earlier session and haven't been re-run since the later changes to `grotto.js`. The shared code paths they rely on were re-checked by reading.

## Bugs the playtests found, all fixed

**Roost**
- The spiral stair wound over itself.
- The rock's lip blocked the Chainshot.
- The hero could land on top of the ring post.
- Loading a save didn't reset the stair.
- A tree trunk blocked the stair on seed 2.

**Gales**
- A rising spire trapped the hero inside its stone ring; now the hero is thrown clear.
- The gust didn't lift you on sloped ground.
- The gust set you down on top of a peg.
- A ring post stood in the line of fire.
- The island boulders had no colliders.
- The map reveal waited on a real-time timer.

**Vault**
- You could fall through the bridge down its centre line.
- The last fight restarted after it was won.
- A fall could crash the game: `player.hurt` was called with no source.
- The gatehouse site was never checked; it now gets a flat, dry spot.

## Unfinished, or known issues

- **Longer versions of the existing dungeons** (Gharn's keep, the sky base) were not built. The new long dungeon is the Windworn Vault instead.
- **An unexplained drop over the float gap:** on one Vault run (seed 2) the hero dropped once mid-float. Five repeat tries didn't reproduce it. If it happens, you're back at the vent with half a heart lost.
- **The third Drift rock's wisps** come back after a reload, like ordinary enemies do. The Eyrie's guards don't once its heart is taken.
- **The Blender MCP server never loaded** in the Claude desktop app, from either `~/.claude.json` or the project's `.mcp.json`. All the models were built with headless Blender scripts instead, which also makes them repeatable.
- **Nothing is committed to git.** The folder isn't a git repository.

## What I learned building it

- **Every placed structure needs testing on several seeds.** Most placement bugs (slopes, trees, the river, a hole) showed up on seeds 2–5, not seed 1.
- **Instanced scatter has to be cleared under new structures.** Placement that avoided it drifted too far from where it should be.
- **Anything you fire the Chainshot at needs a clear line and a gentle angle:** the target on the near lip, no more than about 50° up, nothing standing in front of it.
- **Anything that moves the ground** (a rising spire, a stair) has to move the hero out of the way.
- **The bot needs its own route.** Several "failures" were the bot walking a line a player never would. Each was checked before the game was changed, and each bot fix is noted above as a bot fix.
