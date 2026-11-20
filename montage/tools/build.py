"""Builds the reel's HyperFrames files from one plan: index.html (scene hosts, music, effects) and one scene per chapter
in compositions/. Every word is set in the game's own 3D gold font (assets/font3d/atlas.png, glyph by glyph).
    python tools/build.py
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = json.load(open(os.path.join(ROOT, 'assets', 'font3d', 'font3d.json')))
FPS = 30


def t3d(text, h, cls=''):
    """the text as glyph spans from the atlas, h = glyph height in px"""
    H, W = FONT['h'], FONT['w']
    out = []
    for i, ch in enumerate(text):
        if ch == ' ':
            out.append(f'<i class="sp" style="width:{h * 0.3:.1f}px"></i>')
            continue
        g = FONT['g'].get(str(ord(ch)))
        if not g:
            out.append(f'<b class="gt" style="font-size:{h * 0.6:.0f}px">{ch}</b>')
            continue
        x, w = g
        out.append(f'<i class="g" style="width:{w / H * h:.1f}px;height:{h}px;background-size:{W / H * h:.1f}px {h}px;'
                   f'background-position:-{x / H * h:.1f}px 0;margin:0 -{h * 0.05:.1f}px"></i>')
    return f'<span class="t3d {cls}">{"".join(out)}</span>'


# ---------------------------------------------------------------- the plan
# clip: (file, scene start s, duration s, media start s); text: (kind, text, start, duration); plate: (img, start, dur)
# kinds: 'title' big centre-top, 'verdict' in the closing letterbox band, 'cap' small in the band
SCENES = [
    dict(id='hook', dur=7, music=None, clips=[('summit', 0, 7, 8.5)],
         plates=[('logo.png', 0.15, 6.8, 'logo')],
         texts=[('kicker', 'THE REVIEW', 1.2, 5.6)], fx=[('slam', 0.2), ('gem', 1.3)]),
    dict(id='lands', dur=17, clips=[('village', 0, 4, 1), ('grass', 4, 5, 1.5), ('dunes', 9, 4, 1.2), ('frost', 13, 4, 1.4)],
         plates=[('mossgrove.png', 4.15, 2.6, 'place'), ('sunscar_dunes.png', 9.15, 2.6, 'place'), ('frostreach.png', 13.15, 2.6, 'place')],
         texts=[('chapter', 'THE THREE LANDS', 0.25, 3.4), ('cap', 'every bush pays out in gems', 5.2, 3.6),
                ('cap', 'cacti come apart a piece at a time', 9.8, 3.0), ('cap', 'the hammer cracks crystals. fairies inside', 13.8, 3.0)],
         fx=[('gem', 5.4), ('gembig', 6.6), ('thunk', 9.9), ('crystal', 14.2), ('fairy', 15.0)]),
    dict(id='fights', dur=17, clips=[('combat', 0, 3.6, 2), ('thief', 3.6, 3.8, 2.5), ('sword', 7.4, 2.8, 2.6), ('gharn', 10.2, 3.2, 2), ('beast', 13.4, 3.6, 4.5)],
         plates=[('carapace_thief.png', 3.75, 2.6, 'place'), ('lord_gharn.png', 10.35, 2.6, 'place'), ('barkback.png', 13.55, 2.6, 'place')],
         texts=[('chapter', 'THE FIGHTS', 0.25, 2.8), ('cap', 'every boss has a trick. find it twice', 4.4, 2.8),
                ('cap', 'the sword from the stone', 7.8, 2.2), ('cap', 'block his arrows back to throw him', 11.0, 2.4),
                ('cap', 'beasts wake when you come close', 14.2, 2.6)],
         fx=[('hit1', 0.8), ('slam', 4.0), ('sword', 7.7), ('snort', 10.5), ('roar', 13.7)]),
    dict(id='secrets', dur=14, clips=[('grotto', 0, 4.5, 0.4), ('fountain', 4.5, 5, 6.5), ('wheel', 9.5, 2, 0.6), ('gameover', 11.5, 2.5, 2.4)],
         plates=[('grotto.png', 1.6, 2.6, 'place'), ('fairy_fountain.png', 4.65, 2.8, 'place')],
         texts=[('chapter', 'THE SECRETS', 0.25, 1.4), ('cap', 'fall down a hole. fish for ollo', 1.8, 2.6),
                ('cap', 'stand still and every fairy comes', 5.4, 3.8), ('cap', 'jars live in the wheel', 9.6, 1.8),
                ('cap', 'faint, and you save and carry on', 11.6, 2.3)],
         fx=[('whoosh', 0.2), ('fish', 3.4), ('fairy', 6.2), ('heal', 7.4), ('gameover', 11.7)]),
    dict(id='keep', dur=16, clips=[('swing', 0, 6, 1.6), ('trial', 6, 5, 0.6), ('bosskey', 11, 5, 3)],
         plates=[('the_hive_keep.png', 0.15, 2.6, 'place'), ('lantern_hall.png', 2.9, 2.4, 'place'), ('rising_hall.png', 6.15, 2.6, 'place')],
         texts=[('cap', 'swing on lantern chains. jump at the top', 3.0, 2.9), ('cap', 'pull the lever. the stones rise. run', 7.0, 3.6),
                ('cap', 'the boss key: a third kind of chest', 12.0, 3.6)],
         fx=[('chain_pull', 1.6), ('whoosh', 3.3), ('crumble', 6.6), ('chest', 12.2), ('sigil', 13.2)]),
    dict(id='sky', dur=17, clips=[('sky', 0, 3.5, 1.2), ('summit', 3.5, 7, 1.5), ('rescue', 10.5, 6.5, 8.2)],
         plates=[('the_sky_base.png', 0.15, 2.6, 'place'), ('lord_gharn.png', 3.65, 2.8, 'place')],
         texts=[('cap', 'float boots drink magic', 0.9, 2.4), ('cap', 'he comes back. bigger. with a longsword', 4.6, 3.6),
                ('cap', 'beaten, he kneels. his horse comes for him', 11.0, 4.2)],
         fx=[('whoosh', 3.6), ('slam', 4.0), ('snort', 12.6)]),
    dict(id='home', dur=13, clips=[('home', 0, 5, 3), ('ollo', 5, 4, 5.3), ('ride', 9, 4, 1.6)],
         plates=[('hollowmere.png', 0.15, 2.6, 'place'), ('ollo_s_carpet.png', 5.15, 2.6, 'place')],
         texts=[('cap', 'home to a square full of waving folk', 0.9, 3.6), ('cap', 'ollo sells jars, potions, and a horse', 5.8, 3.0),
                ('cap', 'kick to gallop. shoot from the saddle', 9.6, 3.2)],
         fx=[('gembig', 7.3), ('snort', 9.2), ('arrow', 11.2)]),
    dict(id='verdict', dur=7, clips=[('home', 0, 7, 10.5)],
         texts=[('chapter', 'THE VERDICT', 0.25, 6.6), ('cap', 'a world worth cutting through', 2.6, 4.2)],
         score=True, fx=[('sigil', 1.0), ('gembig', 1.3)]),
    dict(id='ahead', dur=15, clips=[('fountain', 0, 7.5, 0.5), ('village', 7.5, 4, 0), ('title', 11.5, 3.5, 6)],
         box=[('Was it fun to build? Honestly, yes.', 0.3, 2.4), ('Once the whole homecoming partied 800 m up in the sky.', 2.8, 2.9),
              ('Next: Ollo\'s horse runs mail between the three hamlets.', 5.8, 2.7), ('Gharn\'s winged horse could be won. A second sky.', 8.6, 2.7),
              ('The sigils were a lock. Who built it, and why?', 11.4, 2.6)],
         texts=[], fx=[]),
    dict(id='end', dur=6, clips=[('title', 0, 6, 7.4)], plates=[('logo.png', 0.4, 5.6, 'endlogo')],
         texts=[('kicker', 'PLAY IT FREE IN YOUR BROWSER', 2.2, 3.8), ('url', 'sword-of-the-three-lands.pages.dev', 2.9, 3.1)], fx=[('sword', 0.5)]),
]
MUSIC = [('music_overworld', 0, 24.6, 0, 0.0, 1.2), ('music_boss', 23.8, 17.6, 0, 0.8, 1.0), ('music_keep', 40.8, 30.4, 6, 0.8, 1.0),
         ('music_boss', 70.8, 17.4, 10, 0.8, 1.0), ('music_overworld', 87.8, 20.6, 17.8, 0.8, 1.2), ('music_sky', 107.6, 20.4, 0, 1.0, 2.0)]

STYLE = """
  #root { position: absolute; inset: 0; overflow: hidden; background: #000; }
  .v { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }
  .t3d { display: inline-flex; align-items: flex-end; white-space: nowrap; line-height: 1; }
  .t3d i.g { display: inline-block; background-image: url(assets/font3d/atlas.png); background-repeat: no-repeat; }
  .t3d i.sp { display: inline-block; }
  .t3d b.gt { color: #ffd060; font-family: 'Archivo Black', sans-serif; align-self: center; }
  .band { position: absolute; left: 0; right: 0; bottom: 0; height: 132px; background: #000; }
  .bandtop { position: absolute; left: 0; right: 0; top: 0; height: 0px; background: #000; }
  .cap { position: absolute; left: 0; right: 0; bottom: 30px; display: flex; justify-content: center; }
  .chapter { position: absolute; left: 0; right: 0; top: 170px; display: flex; justify-content: center; }
  .kicker { position: absolute; left: 0; right: 0; top: 640px; display: flex; justify-content: center; }
  .url { position: absolute; left: 0; right: 0; top: 760px; display: flex; justify-content: center; }
  .plate { position: absolute; left: 0; right: 0; top: 64px; display: flex; justify-content: center; }
  .plate img { height: 120px; filter: drop-shadow(0 8px 10px rgba(0,0,0,.6)); }
  .plate.logo { top: 250px; } .plate.logo img, .plate.endlogo img { height: auto; width: 1180px; }
  .plate.endlogo { top: 300px; }
  .flash { position: absolute; inset: 0; background: #fff; }
  .score { position: absolute; left: 0; right: 0; top: 330px; display: flex; justify-content: center; align-items: flex-end; gap: 24px; }
  .score img.dig { height: 300px; filter: drop-shadow(0 10px 14px rgba(0,0,0,.7)); }
  .box { position: absolute; left: 50%; bottom: 60px; width: 1500px; margin-left: -750px; box-sizing: border-box; padding: 44px 48px 40px;
    background: linear-gradient(rgba(16, 20, 56, .92), rgba(8, 10, 30, .92)); border: 6px solid #e8dcc0; border-radius: 18px;
    box-shadow: 0 0 0 6px #000, 12px 12px 0 rgba(0,0,0,.5); min-height: 180px; }
  .box .tag { position: absolute; left: 30px; top: -34px; background: #1a1030; border: 6px solid #e8dcc0; border-radius: 12px; padding: 8px 18px; box-shadow: 0 0 0 4px #000; }
  .box .line { display: flex; flex-wrap: wrap; }
"""


def scene_html(s):
    sid, out, tl = s['id'], [], []
    z = 1
    for i, (f, st, du, ms) in enumerate(s['clips']):
        out.append(f'<video id="{sid}-v{i}" class="clip v" src="assets/clips/{f}.mp4" muted playsinline data-start="{st}" data-duration="{du}" data-media-start="{ms}" data-track-index="1" style="z-index:{z}"></video>')
        z += 1
        if i > 0:   # the game's white flash on each cut
            out.append(f'<div id="{sid}-fl{i}" class="clip flash" data-start="{st}" data-duration="0.2" data-track-index="2" style="z-index:40"></div>')
            tl.append(f'tl.fromTo("#{sid}-fl{i}", {{opacity: 0.85}}, {{opacity: 0, duration: 0.17, ease: "power2.out"}}, {st});')
    # the letterbox band rises under each caption and drops after
    caps = [t for t in s.get('texts', []) if t[0] == 'cap']
    for i, (_, text, st, du) in enumerate(caps):
        out.append(f'<div id="{sid}-band{i}" class="clip band" data-start="{st - 0.25:.2f}" data-duration="{du + 0.5:.2f}" data-track-index="3" style="z-index:30"><div id="{sid}-bandin{i}" style="position:absolute;inset:0;background:#000"></div></div>')
        tl.append(f'tl.fromTo("#{sid}-bandin{i}", {{yPercent: 100}}, {{yPercent: 0, duration: 0.27, ease: "power3.out"}}, {st - 0.25:.2f});')
        tl.append(f'tl.fromTo("#{sid}-bandin{i}", {{yPercent: 0}}, {{yPercent: 100, duration: 0.2, ease: "power2.in"}}, {st + du - 0.03:.2f});')
    for i, (kind, text, st, du) in enumerate(s.get('texts', [])):
        h = {'cap': 54, 'chapter': 104, 'kicker': 72, 'url': 50}[kind]
        tid = f'{sid}-t{i}'
        out.append(f'<div id="{tid}" class="clip {kind}" data-start="{st}" data-duration="{du}" data-track-index="4" style="z-index:{50 + i}">{t3d(text, h)}</div>')
        tl.append(f'tl.fromTo("#{tid} .t3d > *", {{opacity: 0}}, {{opacity: 1, duration: 0.01, stagger: {1 / FPS:.4f}}}, {st});')
        if kind in ('chapter', 'kicker'):
            tl.append(f'tl.fromTo("#{tid} .t3d", {{scale: 1.35}}, {{scale: 1, duration: 0.23, ease: "expo.out"}}, {st});')
    for i, (img, st, du, cls) in enumerate(s.get('plates', [])):
        pid = f'{sid}-p{i}'
        src = 'assets/' + img if img == 'logo.png' else 'assets/labels/' + img
        out.append(f'<div id="{pid}" class="clip plate {cls}" data-start="{st}" data-duration="{du}" data-track-index="5" style="z-index:{60 + i}"><img id="{pid}-img" src="{src}" alt=""></div>')
        tl.append(f'tl.fromTo("#{pid}-img", {{scale: 1.6, opacity: 0}}, {{scale: 1, opacity: 1, duration: 0.23, ease: "expo.out"}}, {st});')
        tl.append(f'tl.fromTo("#{pid}-img", {{x: 6}}, {{x: 0, duration: 0.1, ease: "steps(3)"}}, {st + 0.23:.2f});')
    if s.get('score'):   # 8 out of 10, in the hit counter's fiery digits
        out.append(f'<div id="{sid}-score" class="clip score" data-start="0.9" data-duration="{s["dur"] - 1.0}" data-track-index="6" style="z-index:70">'
                   f'<img id="{sid}-dig" class="dig" src="assets/labels/8.png" alt="8"><span id="{sid}-of">{t3d("/ 10", 110)}</span></div>')
        tl.append(f'tl.fromTo("#{sid}-dig", {{scale: 2.2, opacity: 0}}, {{scale: 1, opacity: 1, duration: 0.27, ease: "expo.out"}}, 0.9);')
        tl.append(f'tl.fromTo("#{sid}-of", {{opacity: 0}}, {{opacity: 1, duration: 0.2}}, 1.25);')
    for i, (text, st, du) in enumerate(s.get('box', [])):
        bid = f'{sid}-box{i}'
        out.append(f'<div id="{bid}" class="clip box" data-start="{st}" data-duration="{du}" data-track-index="6" style="z-index:80">'
                   f'<div class="tag">{t3d("CLAUDE", 40)}</div><div class="line">{t3d(text, 50)}</div></div>')
        tl.append(f'tl.fromTo("#{bid} .line .t3d > *", {{opacity: 0}}, {{opacity: 1, duration: 0.01, stagger: {0.75 / FPS:.4f}}}, {st + 0.1:.2f});')
    body = '\n  '.join(out)
    script = '\n    '.join(tl)
    return f"""<template>
<style>{STYLE}</style>
<div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080" data-start="0" data-duration="{s['dur']}">
  {body}
</div>
<script>
    window.__timelines = window.__timelines || {{}};
    const tl = gsap.timeline({{ paused: true }});
    {script}
    tl.to({{}}, {{ duration: {s['dur']} }}, 0);
    window.__timelines["{sid}"] = tl;
</script>
</template>
"""


def main():
    os.makedirs(os.path.join(ROOT, 'compositions'), exist_ok=True)
    t, hosts, fx = 0, [], []
    for s in SCENES:
        open(os.path.join(ROOT, 'compositions', f"{s['id']}.html"), 'w', encoding='utf-8').write(scene_html(s))
        hosts.append(f'<div id="{s["id"]}" data-composition-id="{s["id"]}" data-composition-src="compositions/{s["id"]}.html" data-start="{t}" data-duration="{s["dur"]}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
        for i, (name, at) in enumerate(s.get('fx', [])):
            fx.append(f'<audio id="fx-{s["id"]}-{i}" class="clip" src="assets/audio/{name}.ogg" data-start="{t + at:.2f}" data-track-index="8" data-volume="0.8"></audio>')
        t += s['dur']
    music = [f'<audio id="mus{i}" class="clip" src="assets/audio/{n}.ogg" data-start="{st}" data-duration="{du}" data-media-start="{ms}" data-volume="0.55" data-fade-in="{fi}" data-fade-out="{fo}" data-track-index="7"></audio>'
             for i, (n, st, du, ms, fi, fo) in enumerate(MUSIC)]
    nl = '\n    '
    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>Sword of the Three Lands: the review</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #000; }}
      #root {{ position: relative; width: 1920px; height: 1080px; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{t}" data-width="1920" data-height="1080">
    {nl.join(hosts)}
    {nl.join(music)}
    {nl.join(fx)}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
"""
    open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(html)
    print('built', len(SCENES), 'scenes,', t, 's')


if __name__ == '__main__':
    main()
