# Sword of the Three Lands

A PS1-style sword game in the browser.

**Play:** https://sword-of-the-three-lands.pages.dev

Wake up in the treehouse, find the sigil in each land, beat the Carapace Thief, draw the sword, hunt three beasts,
then face Lord Gharn and his dark horse. Share a world with `?seed=1234`. Esc / Start skips the intro.
You start with 3 hearts; most hits cost half a heart. Three save slots live in the pause menu (and L on the title).

![hero](render/hero_ps1.png)

## Controls

| | Keyboard | Pad |
|---|---|---|
| Move | WASD | Left stick |
| Jump | Space | Y |
| Roll (hold: sprint) | Shift | B |
| Sword or bow (hold: charge, aim) | J / click | X |
| Kicks | K / middle-click | RT |
| Lock on / shield | Q / right-click | LT |
| Use, sheathe | E | A |
| Items (hold, pick, let go) | Tab | LB / RB |
| Sneak | C | L3 |
| Pause, save, load (3 slots) | Esc | Start |

## Run locally

```bash
python serve.py
```

Then open http://127.0.0.1:8361

## Rebuild

- `build_hero_ps1.py`, `render_ps1.py`: the hero and its render (Blender 5.1).
- `rig_hero.py` + `attacks.py`: rig, 82 animations (the folk and Gharn play them too), `game/assets/hero.glb`.
- `build_folk.py`, `build_beasts.py`, `build_gharn.py`: villagers, beasts, Gharn, his horse and the bow.
- `gen_audio.py`: music and sounds into `game/assets/audio` (numpy, ffmpeg).

```bash
blender -b --python rig_hero.py
```
