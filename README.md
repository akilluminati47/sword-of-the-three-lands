# Sword of the Three Lands

A PS1-style sword game in the browser.

**Play:** https://sword-of-the-three-lands.pages.dev

| The Legend | Pip's Briefing | Online co-op |
|---|---|---|
| [![The Legend](https://img.youtube.com/vi/17qJvbGbqcA/mqdefault.jpg)](https://youtu.be/17qJvbGbqcA) | [![Pip's Briefing](https://img.youtube.com/vi/G8QiBiVJlkY/mqdefault.jpg)](https://youtu.be/G8QiBiVJlkY) | [![Online co-op](https://img.youtube.com/vi/KKa9eE-kaOk/mqdefault.jpg)](https://youtu.be/KKa9eE-kaOk) |

Wake up in the treehouse, find the sigil in each land, beat the Carapace Thief, draw the sword, hunt three beasts,
then face Lord Gharn in his keep and his sky base. Light the treehouse lamp to play with up to three heroes online.
Keyboard, pad or touch. To share a world, add `?seed=1234` to the link.

**Saving:** pause, pick SAVE GAME and one of 3 slots (kept in your browser). To carry on, pick LOAD GAME on the title screen.

![hero](render/hero_ps1.png)

## Controls

| | Keyboard | Pad |
|---|---|---|
| Move, camera | WASD, mouse | Sticks |
| Jump | Space | Y |
| Roll (hold: sprint) | Shift | B |
| Sword or item in hand | J / click | X |
| Kick, shield bash, bow | K | RT |
| Lock on, shield | Q / right-click | LT |
| Sneak | C | L3 |
| Use, open, put sword away | E | A |
| Item wheel (hold) | Tab | LB |
| Boots, light, ocarina, Pip | B, N, O, T | D-pad |
| Map | M | Back |
| Pause, save, load | Esc | Start |

## Run locally

```bash
python serve.py
```

Then open http://127.0.0.1:8361

## Rebuild

- `build_hero_ps1.py`, `render_ps1.py`: the hero and its render (Blender 5.1).
- `rig_hero.py` + `attacks.py`: rig and animations (the folk and Gharn play them too), `game/assets/hero.glb`.
- `build_folk.py`, `build_beasts.py`, `build_gharn.py`: villagers, beasts, Gharn, his horse and the bow.
- `gen_audio.py`: music and sounds into `game/assets/audio` (numpy, ffmpeg).
- `trailer/`: the three trailers (HyperFrames).

```bash
blender -b --python rig_hero.py
```
