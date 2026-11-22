"""Builds the three launch trailers (STORYLINES.md: A legend, B pip, C heroes) as HyperFrames projects that share
../assets (a junction in each): index.html (scene hosts, music, effects) and one scene per act in compositions/.
Every word is set in the game's own 3D gold font (assets/font3d/atlas.png, glyph by glyph). Cuts sit on the score's
beats: each act names its track and tempo, and shots are given in beats.
    python tools/build.py [legend|pip|heroes ...]
"""
import json
import os
import subprocess
import sys

from plan import TRAILERS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = json.load(open(os.path.join(ROOT, 'assets', 'font3d', 'font3d.json')))
FPS = 30
HERO = {1: '#7ae05a', 2: '#ff6a58', 3: '#6aa8ff'}


def t3d(text, h, cls=''):
    """the text as glyph spans from the atlas, h = glyph height in px"""
    H, W = FONT['h'], FONT['w']
    out = []
    for ch in text:
        if ch == ' ':
            out.append(f'<i class="sp" style="width:{h * 0.3:.1f}px"></i>')
            continue
        g = FONT['g'].get(str(ord(ch))) or FONT['g'].get(str(ord(ch.upper())))
        if not g:
            out.append(f'<b class="gt" style="font-size:{h * 0.6:.0f}px">{ch}</b>')
            continue
        x, w = g
        out.append(f'<i class="g" style="width:{w / H * h:.1f}px;height:{h}px;background-size:{W / H * h:.1f}px {h}px;'
                   f'background-position:-{x / H * h:.1f}px 0;margin:0 -{h * 0.05:.1f}px"></i>')
    return f'<span class="t3d {cls}">{"".join(out)}</span>'


STYLE = """
  #root { position: absolute; inset: 0; overflow: hidden; background: #000; }
  .v { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }
  .t3d { display: inline-flex; align-items: flex-end; white-space: nowrap; line-height: 1; }
  .t3d i.g { display: inline-block; background-image: url(assets/font3d/atlas.png); background-repeat: no-repeat; }
  .t3d i.sp { display: inline-block; }
  .t3d b.gt { color: #ffd060; font-family: 'Archivo Black', sans-serif; align-self: center; }
  .blk { position: absolute; inset: 0; background: #000; }
  .flash { position: absolute; inset: 0; background: #fff; }
  .row { position: absolute; left: 0; right: 0; display: flex; justify-content: center; }
  .row .t3d { filter: drop-shadow(0 8px 10px rgba(0,0,0,.75)); }
  .card { top: 470px; } .card2 { top: 600px; } .top { top: 120px; } .low { top: 860px; } .url { top: 820px; } .kick { top: 710px; } .tail { top: 930px; } .kickhi { top: 610px; } .lowcard { top: 830px; } .kickend { top: 830px; } .urlend { top: 925px; } .urlhi { top: 705px; }
  .plate { position: absolute; left: 0; right: 0; top: 300px; display: flex; justify-content: center; }
  .plate img { width: 1180px; height: auto; filter: drop-shadow(0 10px 14px rgba(0,0,0,.7)); }
  .box { position: absolute; left: 50%; bottom: 70px; width: 1520px; margin-left: -760px; box-sizing: border-box; padding: 46px 52px 42px;
    background: linear-gradient(rgba(16, 20, 56, .93), rgba(8, 10, 30, .93)); border: 6px solid #e8dcc0; border-radius: 18px;
    box-shadow: 0 0 0 6px #000, 12px 12px 0 rgba(0,0,0,.5); min-height: 188px; }
  .box .tag { position: absolute; left: 30px; top: -36px; background: #1a1030; border: 6px solid #e8dcc0; border-radius: 12px; padding: 8px 18px; box-shadow: 0 0 0 4px #000; }
  .box .line { display: flex; flex-wrap: wrap; row-gap: 14px; }
  .pane { position: absolute; top: 0; width: 640px; height: 1080px; overflow: hidden; }
  .pane .in { position: absolute; inset: 0; overflow: hidden; transform-origin: 50% 50%; }
  .pane video { position: absolute; top: 0; width: 1920px; height: 1080px; object-fit: cover; }
  .pane .edge { position: absolute; inset: 0; border: 8px solid; box-sizing: border-box; }
  .pane .dim { position: absolute; inset: 0; background: #000; }
  .pane .lab { position: absolute; left: 0; right: 0; top: 70px; display: flex; flex-direction: column; align-items: center; gap: 12px; }
  .pane .lab .bar { width: 180px; height: 10px; border: 3px solid #000; }
  .pane .down { position: absolute; left: 0; right: 0; top: 500px; display: flex; justify-content: center; }
"""


class Scene:
    def __init__(self, sid, dur):
        self.sid, self.dur, self.out, self.tl, self.n = sid, dur, [], [], 0

    def nid(self, k):
        self.n += 1
        return f'{self.sid}-{k}{self.n}'

    def add(self, html):
        self.out.append(html)

    def anim(self, js):
        self.tl.append(js)

    def html(self):
        body = '\n  '.join(self.out)
        script = '\n    '.join(self.tl)
        return f"""<template>
<style>{STYLE}</style>
<div id="root" data-composition-id="{self.sid}" data-width="1920" data-height="1080" data-start="0" data-duration="{self.dur:.3f}">
  {body}
</div>
<script>
    window.__timelines = window.__timelines || {{}};
    const tl = gsap.timeline({{ paused: true }});
    {script}
    tl.to({{}}, {{ duration: {self.dur:.3f} }}, 0);
    window.__timelines["{self.sid}"] = tl;
</script>
</template>
"""


def r3(x):
    return round(x, 3)


def build_scene(act, bpm):
    """act: dict(id, beats, shots=[(clip|None, beats, media start s, opts)], texts=[(kind, text, at beat, beats)], ...)"""
    b = 60.0 / bpm
    dur = act['beats'] * b
    S = Scene(act['id'], dur)
    t = 0.0
    z = 1
    for i, shot in enumerate(act.get('shots', [])):
        clip, beats, ms = shot[:3]
        o = shot[3] if len(shot) > 3 else {}
        du = beats * b
        if clip:
            vid = S.nid('v')
            S.add(f'<video id="{vid}" class="clip v" src="assets/clips/{clip}.mp4" muted playsinline data-start="{r3(t)}" data-duration="{r3(du)}" data-media-start="{ms}" data-track-index="1" style="z-index:{z}"></video>')
            if o.get('push'):   # a slow push in over the shot
                S.anim(f'tl.fromTo("#{vid}", {{scale: 1.0}}, {{scale: {o["push"]}, duration: {r3(du)}, ease: "none"}}, {r3(t)});')
            if o.get('flash'):
                fid = S.nid('fl')
                S.add(f'<div id="{fid}" class="clip flash" data-start="{r3(t)}" data-duration="0.2" data-track-index="2" style="z-index:40"></div>')
                S.anim(f'tl.fromTo("#{fid}", {{opacity: 0.85}}, {{opacity: 0, duration: 0.17, ease: "power2.out"}}, {r3(t)});')
        else:   # a black card
            S.add(f'<div id="{S.nid("k")}" class="clip blk" data-start="{r3(t)}" data-duration="{r3(du)}" data-track-index="1" style="z-index:{z}"></div>')
        z += 1
        t += du
    for kind, text, at, beats in act.get('texts', []):
        st, du = at * b, beats * b
        h = {'card': 128, 'card2': 84, 'top': 92, 'low': 64, 'url': 52, 'kick': 70, 'tail': 60, 'kickhi': 70, 'urlhi': 52, 'lowcard': 116, 'kickend': 70, 'urlend': 52}[kind]
        tid = S.nid('t')
        S.add(f'<div id="{tid}" class="clip row {kind}" data-start="{r3(st)}" data-duration="{r3(du)}" data-track-index="4" style="z-index:60">{t3d(text, h)}</div>')
        S.anim(f'tl.fromTo("#{tid} .t3d > *", {{opacity: 0}}, {{opacity: 1, duration: 0.01, stagger: {1 / FPS:.4f}}}, {r3(st)});')
        if kind in ('card', 'top', 'kick', 'kickhi', 'lowcard', 'kickend'):   # it lands: a hit of scale, then still
            S.anim(f'tl.fromTo("#{tid} .t3d", {{scale: 1.4}}, {{scale: 1, duration: 0.22, ease: "expo.out"}}, {r3(st)});')
    for at, beats in act.get('blacks', []):   # the footage drops to black under a card
        st, du = at * b, beats * b
        S.add(f'<div id="{S.nid("b")}" class="clip blk" data-start="{r3(st)}" data-duration="{r3(du)}" data-track-index="3" style="z-index:50"></div>')
    for at in act.get('flashes', []):
        st = at * b
        fid = S.nid('fl')
        S.add(f'<div id="{fid}" class="clip flash" data-start="{r3(st)}" data-duration="0.25" data-track-index="2" style="z-index:55"></div>')
        S.anim(f'tl.fromTo("#{fid}", {{opacity: 1}}, {{opacity: 0, duration: 0.22, ease: "power2.out"}}, {r3(st)});')
    for name, text, at, beats in act.get('box', []):   # Pip's box: her name on the tag, the line typed out
        st, du = at * b, beats * b
        bid = S.nid('x')
        S.add(f'<div id="{bid}" class="clip box" data-start="{r3(st)}" data-duration="{r3(du)}" data-track-index="5" style="z-index:80">'
              f'<div class="tag">{t3d(name, 40)}</div><div class="line">{t3d(text, 52)}</div></div>')
        S.anim(f'tl.fromTo("#{bid}", {{y: 24, opacity: 0}}, {{y: 0, opacity: 1, duration: 0.18, ease: "power2.out"}}, {r3(st)});')
        S.anim(f'tl.fromTo("#{bid} .line .t3d > *", {{opacity: 0}}, {{opacity: 1, duration: 0.01, stagger: 0.028}}, {r3(st + 0.12)});')
    if act.get('logo'):   # the mark lands: in big and bright, a shudder, then still
        at, beats = act['logo']
        st, du = at * b, beats * b
        S.add(f'<div id="{act["id"]}-logo" class="clip plate" data-start="{r3(st)}" data-duration="{r3(du)}" data-track-index="5" style="z-index:70"><img id="{act["id"]}-logoimg" src="assets/logo.png" alt=""></div>')
        S.anim(f'tl.fromTo("#{act["id"]}-logoimg", {{scale: 1.9, opacity: 0}}, {{scale: 1, opacity: 1, duration: 0.24, ease: "expo.out"}}, {r3(st)});')
        S.anim(f'tl.fromTo("#{act["id"]}-logoimg", {{x: 8}}, {{x: 0, duration: 0.12, ease: "steps(4)"}}, {r3(st + 0.24)});')
    pl = act.get('panes')
    for P in (pl if isinstance(pl, list) else [pl] if pl else []):
        panes(S, P, b)
    return S


def panes(S, P, b):
    """three panes side by side (C). P: dict(at, beats, clips=[(clip, media start), x3], open=[beat x3], fall=[beat x3],
    labels=True, join=beat|None, gap px). join: the panes slide shut into one frame (all three show thirds of one clip)."""
    st0, du = P['at'] * b, P['beats'] * b
    gap = P.get('gap', 24)
    for k in range(3):
        slot = [1, 2, 3][k]
        pid = S.nid('p')
        x = k * 640
        clip, ms = P['clips'][k][:2]
        view = P['clips'][k][2] if len(P['clips'][k]) > 2 else 640   # (which 640 px of the frame the pane shows)
        third = P.get('third')   # one wide clip, each pane its own third
        vx = -x if third else -view
        # (the pane and its inner box are untimed holders; the video and the overlay inside are the timed clips)
        S.add(f'<div id="{pid}" class="pane" style="left:{x}px;z-index:{10 + k}"><div id="{pid}-in" class="in">'
              f'<video id="{pid}-v" class="clip" src="assets/clips/{clip}.mp4" muted playsinline data-start="{r3(st0)}" data-duration="{r3(du)}" data-media-start="{ms}" data-track-index="{2 + k}" style="left:{vx}px"></video>'
              f'<div id="{pid}-ov" class="clip" data-start="{r3(st0)}" data-duration="{r3(du)}" data-track-index="{5 + k}" style="position:absolute;inset:0">'
              f'<div id="{pid}-dim" class="dim" style="opacity:0"></div>'
              + (f'<div id="{pid}-lab" class="lab">{t3d(f"HERO {slot}", 64)}<div class="bar" style="background:{HERO[slot]}"></div></div>' if P.get('labels', True) else '')
              + (f'<div id="{pid}-down" class="down" style="opacity:0">{t3d("DOWN", 96)}</div>' if P.get('fall') else '')
              + f'<div id="{pid}-edge" class="edge" style="border-color:{HERO[slot]}"></div></div></div></div>')
        if P.get('open'):   # each opens on its beat, a hard vertical snap
            o = P['open'][k] * b
            S.anim(f'tl.fromTo("#{pid}-in", {{scaleY: 0}}, {{scaleY: 1, duration: 0.16, ease: "expo.out"}}, {r3(st0 + o)});')
        if P.get('fall'):   # down: the pane darkens, DOWN lands
            f = P['fall'][k] * b
            S.anim(f'tl.fromTo("#{pid}-dim", {{opacity: 0}}, {{opacity: 0.72, duration: 0.5, ease: "power2.out"}}, {r3(st0 + f)});')
            S.anim(f'tl.fromTo("#{pid}-down", {{opacity: 0, scale: 1.5}}, {{opacity: 1, scale: 1, duration: 0.2, ease: "expo.out"}}, {r3(st0 + f + 0.15)});')
        if P.get('join') is not None:   # from apart (gaps, staggered heights) to one frame on the beat; the edges go
            j = P['join'] * b
            dy = [-60, 50, -40][k]
            dx = (k - 1) * gap
            S.anim(f'tl.fromTo("#{pid}", {{x: {dx}, y: {dy}}}, {{x: 0, y: 0, duration: 0.2, ease: "power4.in"}}, {r3(st0 + j - 0.2)});')
            S.anim(f'tl.to("#{pid}-edge", {{opacity: 0, duration: 0.12}}, {r3(st0 + j)});')
            if P.get('labels', True):
                S.anim(f'tl.to("#{pid}-lab", {{opacity: 0, duration: 0.12}}, {r3(st0 + j)});')


def secs(f):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True)
    return float(r.stdout.strip() or 1)


def build(name):
    T = TRAILERS[name]
    proj = os.path.join(ROOT, name)
    os.makedirs(os.path.join(proj, 'compositions'), exist_ok=True)
    link = os.path.join(proj, 'assets')
    if not os.path.exists(link):
        subprocess.run(['cmd', '/c', 'mklink', '/J', link, os.path.join(ROOT, 'assets')], check=True, capture_output=True)
    for f, body in (('hyperframes.json', {"$schema": "https://hyperframes.heygen.com/schema/hyperframes.json", "registry": "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
                                          "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"}, "media": {"autoProxy": True}}),
                    ('meta.json', {"id": f"trailer-{name}", "name": f"trailer-{name}", "createdAt": "2026-11-21T18:00:00.000Z"}),
                    ('package.json', {"name": f"trailer-{name}", "private": True, "type": "module",
                                      "scripts": {"dev": "npx --yes hyperframes@0.9.72 preview", "check": "npx --yes hyperframes@0.9.72 check", "render": "npx --yes hyperframes@0.9.72 render"}})):
        json.dump(body, open(os.path.join(proj, f), 'w'), indent=2)
    t, hosts, audio = 0.0, [], []
    for act in T['acts']:
        S = build_scene(act, act['bpm'])
        open(os.path.join(proj, 'compositions', f"{act['id']}.html"), 'w', encoding='utf-8').write(S.html())
        hosts.append(f'<div id="{act["id"]}" data-composition-id="{act["id"]}" data-composition-src="compositions/{act["id"]}.html" data-start="{r3(t)}" data-duration="{r3(S.dur)}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
        act['_t'] = t
        act['_b'] = 60.0 / act['bpm']
        t += S.dur
    acts = {a['id']: a for a in T['acts']}
    # music: (track, act id, at beat, beats, media start s, volume, fade in, fade out)
    for i, (track, aid, at, beats, ms, vol, fi, fo) in enumerate(T['music']):
        a = acts[aid]
        st, du = a['_t'] + at * a['_b'], beats * a['_b']
        audio.append(f'<audio id="mus{i}" class="clip" src="assets/audio/music_{track}.ogg" data-start="{r3(st)}" data-duration="{r3(du)}" data-media-start="{r3(ms)}" data-volume="{vol}" data-fade-in="{fi}" data-fade-out="{fo}" data-track-index="{7 + i % 3}"></audio>')
    # effects: (name, act id, at beat, volume)
    for i, (fx, aid, at, vol) in enumerate(T['fx']):
        a = acts[aid]
        st = a['_t'] + at * a['_b']
        du = min(secs(os.path.join(ROOT, 'assets', 'audio', f'{fx}.ogg')), max(0.2, t - st))
        audio.append(f'<audio id="fx{i}" class="clip" src="assets/audio/{fx}.ogg" data-start="{r3(st)}" data-duration="{r3(du)}" data-volume="{vol}" data-track-index="{10 + i % 4}"></audio>')
    nl = '\n    '
    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>{T['title']}</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #000; }}
      #root {{ position: relative; width: 1920px; height: 1080px; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{r3(t)}" data-width="1920" data-height="1080">
    {nl.join(hosts)}
    {nl.join(audio)}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
"""
    open(os.path.join(proj, 'index.html'), 'w', encoding='utf-8').write(html)
    print(f'{name}: {len(T["acts"])} acts, {t:.1f} s')


if __name__ == '__main__':
    for n in (sys.argv[1:] or list(TRAILERS)):
        build(n)
