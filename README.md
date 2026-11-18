# Sword of the Three Lands

A PS1-style sword game in the browser.

**Play:** https://sword-of-the-three-lands.pages.dev

Find the sigil in each land, beat the Carapace Thief, draw the sword. Share a world with `?seed=1234`.

![hero](render/hero_ps1.png)

## Controls

| | Keyboard | Pad |
|---|---|---|
| Move | WASD | Left stick |
| Jump | Space | Y |
| Roll (hold: sprint) | Shift | B |
| Sword (hold: charge) | J / click | X |
| Kicks | K / middle-click | RT |
| Lock on / shield | Q / right-click | LT |
| Use, sheathe | E | A |
| Sneak | C | LB |

## Run locally

```bash
python serve.py
```

Then open http://127.0.0.1:8361

## Rebuild

- `build_hero_ps1.py`, `render_ps1.py`: the hero and its render (Blender 5.1).
- `rig_hero.py` + `attacks.py`: rig, 70 animations, `game/assets/hero.glb`.
- `gen_audio.py`: music and sounds into `game/assets/audio` (numpy, ffmpeg).

```bash
blender -b --python rig_hero.py
```
