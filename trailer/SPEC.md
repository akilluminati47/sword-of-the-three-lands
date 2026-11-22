# Launch trailers: spec

All three storylines (STORYLINES.md) are built, from one plan (tools/plan.py) and one builder (tools/build.py), into
three projects sharing `assets/`: `legend/` (A), `pip/` (B), `heroes/` (C). 1920x1080, 30 fps, 80 to 100 s each.

- Footage: the current build filmed frame by frame in headless Chrome (tools/capture.mjs, tools/shots.mjs), no HUD.
  Co-op shots use the game's own HERO 2 and 3 (red and blue tunics, names and hearts overhead), posed from the hero's
  own recent poses. HERO 2 and 3 alone in C: old shots with the game's co-op tint.
- Type: the game's 3D gold glyph font only (assets/font3d). Cards: 128 px centred; place names 64 px low; one line,
  at most 6 words, no trailing periods. Pip's box: the game's navy box with the cream rim, her tag, the line typed at
  0.028 s a glyph.
- Cuts: hard, on the beat of the act's track (sky 88, storm 70, boss 140, summit 148, overworld 100, keep 92,
  storm per land 76 bpm). Montage cuts every 4 beats, then every 2. A white flash only on act downbeats.
- Sound: the game's own score and effects. Each act starts its track at media 0 (a bar line). One drop per trailer.
- End card: the logo lands (1.9x to 1x in 0.24 s, a 4-step shudder), PLAY FREE IN YOUR BROWSER, the URL, OUT NOW.

BANNED: floating cards, a dark void with small things, glow and particles added on top, slide-up fades on every line,
three cards in a row, a docked logo, CSS colour grades on footage, invented UI, claims the game doesn't back.
