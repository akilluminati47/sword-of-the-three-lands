"""YouTube thumbnails (1280x720 JPEG, under 2 MB): a frame from the game, the logo, one short line in the game's own 3D gold
glyph font (assets/font3d). Writes renders/thumb-<name>.jpg.
    python tools/thumbs.py
"""
import json
import os
import subprocess

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'assets')
FONT = json.load(open(os.path.join(A, 'font3d', 'font3d.json')))
ATLAS = Image.open(os.path.join(A, 'font3d', 'atlas.png')).convert('RGBA')
LOGO = Image.open(os.path.join(A, 'logo.png')).convert('RGBA')
W, H = 1280, 720


def frame(clip, t):
    out = os.path.join(ROOT, 'renders', f'_f_{clip}_{t}.png')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', os.path.join(A, 'clips', clip + '.mp4'), '-frames:v', '1', out], check=True)
    return Image.open(out).convert('RGB').resize((W, H), Image.LANCZOS)


def text(s, h):
    """the line as one RGBA image, glyph by glyph from the atlas"""
    gh = FONT['h']
    parts, x = [], 0
    for ch in s:
        if ch == ' ':
            x += int(h * 0.3)
            continue
        g = FONT['g'].get(str(ord(ch)))
        if not g:
            continue
        gx, gw = g
        im = ATLAS.crop((gx, 0, gx + gw, gh)).resize((max(1, round(gw / gh * h)), h), Image.LANCZOS)
        parts.append((x, im))
        x += im.width - int(h * 0.1)
    out = Image.new('RGBA', (x + int(h * 0.1), h), (0, 0, 0, 0))
    for px, im in parts:
        out.alpha_composite(im, (px, 0))
    return out


def shadow(im, r=8, a=170):
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    sh.putalpha(im.getchannel('A').point(lambda v: v * a // 255))
    return sh.filter(ImageFilter.GaussianBlur(r))


def shade(img, top, bottom):
    """a soft dark band behind the words (top and/or bottom), so they read on any frame"""
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(H):
        a = 0
        if top:
            a = max(a, int(150 * max(0, 1 - y / (H * top))))
        if bottom:
            a = max(a, int(170 * max(0, (y - H * (1 - bottom)) / (H * bottom))))
        d.line([(0, y), (W, y)], fill=(0, 0, 0, a))
    return Image.alpha_composite(img.convert('RGBA'), ov)


def place(img, part, x, y):
    img.alpha_composite(shadow(part), (x + 6, y + 8))
    img.alpha_composite(part, (x, y))


def thumb(name, clip, t, line, logo_y, line_y, top=0.0, bottom=0.45, line_h=92, logo_w=760, line_x=None):
    img = shade(frame(clip, t), top, bottom)
    lg = LOGO.resize((logo_w, round(LOGO.height * logo_w / LOGO.width)), Image.LANCZOS)
    place(img, lg, (W - lg.width) // 2, logo_y)
    if line:
        tx = text(line, line_h)
        x = (W - tx.width) // 2 if line_x is None else (W - tx.width - 48 if line_x == 'right' else line_x)
        place(img, tx, x, line_y)
    out = os.path.join(ROOT, 'renders', f'thumb-{name}.jpg')
    img.convert('RGB').save(out, quality=92)
    print(out, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    thumb('legend', 't_summit', 16.6, 'OUT NOW', 548, 36, top=0.22, bottom=0.36, logo_w=600, line_h=88, line_x='right')
    thumb('pip', 'p_brief1', 4.6, '', 36, 0, top=0.42, bottom=0.0, logo_w=700)
    thumb('heroes', 't_coop_run', 2.6, '3 HEROES', 26, 182, top=0.45, bottom=0.0, logo_w=620, line_h=84)
