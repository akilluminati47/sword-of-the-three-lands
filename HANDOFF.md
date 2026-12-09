# Handoff: the Three Lands expansion

For whoever picks this up next. [EXPANSION_REPORT.md](EXPANSION_REPORT.md) covers what shipped, in what order you play it,
and what was verified. This file is what you need in order to *work* on it.

## Where things stand

- 12 new locations, all playable start to finish:
  - 3 beast dens;
  - the Beasts' Roost;
  - 3 Gale Spires, each with a sky isle above it;
  - the Windworn Vault (a dungeon);
  - the Drift and the Eyrie.
- **Nothing is committed.** This folder is a plain copy of `github.com/xkwe32/sword-of-the-three-lands` and has no git
  history. To keep the work, copy it into a clone of the repo, or run `git init`, and commit from there.
- Not started: making the existing dungeons longer (Gharn's keep, the sky base).
- Not tested: co-op.
- Open question: one unexplained drop over the Vault's float gap. See "Known issues".

## Running it

The game is static three.js; there is no build step. Serve `game/` and open it in a browser.

```powershell
python -m http.server 8001 -d game
```

The browser caches modules aggressively. While editing, either turn off the cache in devtools or use a server that
sends `Cache-Control: no-store`. The playtests used a small `http.server` subclass that adds that header. It was a
scratch file and is not in the repo.

### Jumping straight to a point in the story

- `?debug=horse&seed=N`: post-game save with every item. Use this for all of the expansion.
- `?debug=start&seed=N`: early game. Use it to check that new things stay hidden.
- The full list of debug points is `DEBUG` in `game/js/main.js` (search for `TEST jumps`).
- `?seed=N` picks the world. Test placement on **several seeds**: most placement bugs only showed up on seeds 2–5.

The game exposes `window.__game` (`G`, `player`, `world`, `snapshot()`, `loadSave(d)`, `step(dt)`, and the new
`roost`, `gales`, `vault`, `vaultRoom()`, `drift`, `grottos`).

## The playtest bots

`game/debug/` holds the bots. The game never loads them. Run them from the console of a `?debug=horse` page:

```js
const t = (await import('/debug/vaulttest.js')).vt; await t.boot(); await t.full();
```

| File | Entry point | Covers |
|---|---|---|
| `bot.js` | `bot.walkTo`, `bot.fight`, `bot.tap`, `bot.run` | Shared driving: real key input, real frames |
| `roosttest.js` | `rt.fullRun()` | The Roost's stair, Chainshot and waves |
| `galetest.js` | `gt.all()` | All three spires and isles |
| `vaulttest.js` | `vt.full()` | Gatehouse, all 5 rooms, the prize, the exit |
| `drifttest.js` | `dt.full()`, `dt.shots()` | The climb, the fights, the heart; `shots()` checks every shot is 20–30 m |

Things to know about the bots:
- **`requestAnimationFrame` is paused in a background or embedded browser pane.** The bots drive the game through
  `__game.step(1/60)`, so they work there anyway.
- **A full run takes about 40–55 s.** Start it, save the result to a `window` variable, and read that back in a
  second call. Browser automation tools tend to time out at about 45 s.
- **Check the bot before the game.** Several "bugs" turned out to be the bot walking a line no player would: straight
  through the Roost's stair, diagonally off the Vault's 2.6 m bridge. Fix the bot's route first, then look at the
  game.
- **Save and reload test:** write `snapshot()` to `localStorage['sotl_save_2']`, set
  `sessionStorage.bootSlot = '2'`, then navigate to `?seed=N&slot=2`.

## Code map (what's new or changed)

| File | What |
|---|---|
| `game/js/dens.js` | The three dens: barrows outside, rooms behind a door at `DEN_Y = 1600` |
| `game/js/roost.js` | `Roost`: stair, rock, ring post, waves, heart |
| `game/js/gales.js` | `Gales`: 3 sites, each with a stone ring, a peg, a spire, a gust and an isle with its puzzle |
| `game/js/vault.js` | `placeVault` / `dressVault` / `buildVault` / `updateVault`: gatehouse outside, 5 rooms at `VAULT_Y = 2400` |
| `game/js/drift.js` | `Drift`: 5 rocks above the Roost, the Eyrie, the nest |
| `game/js/grotto.js` | **New `addDoorHole(h, dress, build)`**: adds a room you enter by a door. Dens and the Vault use it. Door rooms set `h.doorRoom` / `room.door` |
| `game/js/chainshot.js` | `CHAIN_RANGE` is now `let`, with `setChainRange(r)` (the Long Chain sets it to 30) |
| `game/js/main.js` | Every hook: GLB loading, the `api` objects, `chain.points`, the hammer's pound, `fallNet`, `canFloat`, `snapshot` / `bootFromSave`, `mapMarks`, the update loop |
| `blender/build_*.py` | Headless model builders. Run `blender -b --factory-startup --python blender/build_X.py -- game/assets/X.glb [preview.png]` |

### Patterns to follow

- **Each new module gets an `api` object from `main.js`** (`sfx`, `spawn`, `say`, `reward`…) and never imports
  `main.js` itself. Pip's lines, banners and rewards live in `main.js`.
- **Save state is a small array or flags under a new key** (`roost`, `gales`, `vault`, `drift`, `galeCharm`,
  `longChain`). `sanitizeSave` passes unknown keys through, so old saves load. When the key is missing, everything
  means "not yet".
- **`load()` must reset fully.** A load in the same session can go *back* in progress: a spire has to sink again,
  colliders have to come off. Every module rebuilds from scratch in `load`.
- **Hole and room indices are saved.** New door rooms are appended *after* the dens, so existing indices never move.
  Don't insert into `grottos.holes`.
- **Clear the scatter under anything you place.** Trees, rocks and cacti are instanced solids with
  `kind` / `im` / `idx`. Zero the instance matrix, then call `world.removeSolid` (see `placeVault`).
- **Chainshot targets** are `{ p, r, land, on }`:
  - put the post on the **near lip**, so the target's own rock doesn't block the line;
  - keep the shot under about 50° up (aiming pitch stops at -0.9 rad);
  - put the post collider low (about 1.5 m) so the hop off the chain clears it.
- **Interiors stack by height:** keep 400, sky base 800, grottos 1300, dens 1600, ice 1700, hall 2000, vault 2400. A
  new interior needs its own height.
- **Falls:**
  - inside a room, fall back to the start of that room with `keep.hooks.fell(at)` (half a heart, and none for a second fall in a row);
  - outdoors, a fall costs nothing.
  - Never call `player.hurt` without a source position: it crashes.

## Known issues and gaps

1. **Co-op was never played.** Heart containers and the Long Chain are host-only through `coop.gate`. The Long Chain
   is not sent to guests: `coop.did` only syncs `sigil` and `heart`. Room progress is per game, as with the dens.
   Needs a two-client test; the lobby is `lobby-worker/` (Cloudflare, `wrangler.toml`).
2. **The float-gap drop.** Once, on seed 2, the hero dropped mid-float in Vault room D. It didn't reproduce in 5 more
   tries. If you see it, log `player.hover`, `stillT`, `canFloat()` and `under` per frame (`player.js` around line 1559).
3. **The dens weren't re-run** after `grotto.js` was changed for door rooms. Run each den once.
4. **The third Drift rock's wisps** come back after a reload, as ordinary enemies do. That's harmless, but could be saved.
5. **An old, unchanged quirk:** loading a save while one of Pip's flying scenes is playing leaves `G.cine` set (the
   hero freezes). Only test hooks or a co-op resume mid-scene can trigger it.

## Suggested next work

1. **Make the existing dungeons longer** (part of the original brief, not started). Gharn's keep and the sky base are
   in `dungeon.js` / `sky.js`. Look at how their rooms are listed before adding new ones, and keep saved room
   progress compatible.
2. **A co-op test**, plus syncing the Long Chain to guests if that's wanted.
3. **Re-run the dens** on seeds 1–5 and write a `denstest.js` like the others.
4. **Commit everything.**

## Tooling notes

- **Blender 5.3** is installed. The Blender MCP add-on is installed in Blender and starts its own server.
- **The Claude desktop app never loaded the `blender` MCP server**, from either `~/.claude.json` or
  `C:\Game project\.mcp.json`. Every model was built headlessly with the `blender/` scripts instead, which also keeps
  them repeatable. If you get the MCP working, keep the scripts as the source of truth.
- **The textures are generated in the scripts** as small pixel images with `Closest` filtering. `ps1ify()` in
  `puppet.js` converts GLB materials. Material names containing `Crystal`, `Jewel`, `Eye` or `Gem` become emissive.
