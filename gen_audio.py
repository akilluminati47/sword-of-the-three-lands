"""Render the game's sound bank and music to game/assets/audio/*.ogg.

No oscillator beeps: plucked strings are Karplus-Strong physical models, bells, metal and
wood are inharmonic modal partials, drums are struck membranes, and whooshes, impacts,
splats, rain, wind and thunder are shaped noise. 22.05 kHz with a little reverb, PS1 style.

python gen_audio.py   (needs numpy and ffmpeg)
"""
import os
import sys
import subprocess
import wave

import json
import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "game", "assets", "audio")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(47)


# ---------------------------------------------------------------- building blocks
def n_(d): return int(SR * d)
def tt(d): return np.arange(n_(d)) / SR
def noise(d): return rng.uniform(-1, 1, n_(d))


def fft_filter(x, resp):
    n = len(x)
    N = 1 << max(1, (n - 1).bit_length())
    X = np.fft.rfft(x, N)
    f = np.fft.rfftfreq(N, 1 / SR)
    return np.fft.irfft(X * resp(f), N)[:n]


def lp(x, fc, o=2): return fft_filter(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * o)))
def hp(x, fc, o=2): return fft_filter(x, lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * o)))
def bp(x, f0, bw): return fft_filter(x, lambda f: np.exp(-0.5 * ((f - f0) / bw) ** 2))


def env(n, a=0.005, d=0.2, sustain=0.0):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * (sustain + (1 - sustain) * np.exp(-np.maximum(0, t - a) / max(d, 1e-4)))
    return e


def sweep(x, centers, rel_bw, path):
    """Time-varying band-pass by cross-fading a bank of static filters. path: (times, positions 0..K-1)."""
    banks = np.array([bp(x, c, c * rel_bw) for c in centers])
    pos = np.interp(np.arange(len(x)) / SR, path[0], path[1])
    out = np.zeros(len(x))
    for k in range(len(centers)):
        out += banks[k] * np.clip(1 - np.abs(pos - k), 0, 1)
    return out


def ks(freq, dur, bright=0.6, decay=0.996, pick=0.5):
    """Karplus-Strong plucked string, one period at a time."""
    N = max(2, int(round(SR / freq)))
    n = n_(dur)
    buf = rng.uniform(-1, 1, N)
    k = max(1, int(N * (1 - bright) * 0.5))
    if k > 1: buf = np.convolve(buf, np.ones(k) / k, mode='same')
    buf -= buf.mean()
    buf *= np.sin(np.pi * np.clip(np.arange(N) / N + pick * 0.1, 0, 1)) * 0.5 + 0.5
    out = np.empty(n)
    i = 0
    while i < n:
        m = min(N, n - i)
        out[i:i + m] = buf[:m]
        buf = decay * 0.5 * (buf + np.roll(buf, -1))
        i += N
    return out * env(n, 0.002, dur, 1.0)


BELL = [(0.5, 1.0, 1.0), (1.0, 0.8, 0.8), (1.19, 0.5, 0.55), (1.5, 0.45, 0.5), (2.0, 0.4, 0.4),
        (2.51, 0.28, 0.3), (2.66, 0.25, 0.28), (3.01, 0.2, 0.22), (4.16, 0.14, 0.15), (5.43, 0.1, 0.1)]


def modal(freq, dur, partials, decay=1.0, jitter=0.004):
    t = tt(dur)
    out = np.zeros(len(t))
    for r, a, dk in partials:
        f = freq * r * (1 + rng.uniform(-jitter, jitter))
        if f > SR / 2.2: continue
        out += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / (dk * decay))
    return out * env(len(t), 0.001, 99, 1.0)


def bell(freq, dur, decay=1.0): return modal(freq, dur, BELL, decay)
def metal(freq, dur): return modal(freq, dur, [(1, 1, 0.25), (2.76, 0.7, 0.16), (5.4, 0.5, 0.1), (8.93, 0.35, 0.07), (13.3, 0.2, 0.05)])
def wood(freq, dur): return modal(freq, dur, [(1, 1, 0.06), (2.3, 0.6, 0.035), (3.9, 0.35, 0.02), (6.1, 0.2, 0.012)])


def membrane(f0, dur, drop=0.5, slap=0.3, tone=1.0):
    """Struck drum head: pitch-falling body plus a filtered noise slap."""
    t = tt(dur)
    f = f0 * (1 + drop * np.exp(-t / 0.04))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (dur * 0.35)) * tone
    body += 0.35 * np.sin(2 * np.pi * np.cumsum(f * 1.59) / SR) * np.exp(-t / (dur * 0.18)) * tone
    s = lp(noise(dur), 2500) * np.exp(-t / 0.03) * slap
    return body + s


def brown(d):
    x = np.cumsum(noise(d))
    x -= np.convolve(x, np.ones(2000) / 2000, mode='same')
    return x / (np.abs(x).max() + 1e-9)


def ir(length=1.6, damp=3000, tail=0.5):
    t = tt(length)
    r = noise(length) * np.exp(-t / tail)
    r = lp(r, damp)
    r[:n_(0.012)] = 0
    return r / np.abs(r).max()


IR_SMALL, IR_HALL = ir(0.8, 3500, 0.18), ir(2.6, 2600, 0.7)


def verb(x, wet=0.25, r=None):
    r = IR_SMALL if r is None else r
    n = len(x) + len(r)
    N = 1 << (n - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(r, N), N)[:n]
    y = y / (np.abs(y).max() + 1e-9) * np.abs(x).max()
    out = np.zeros(n)
    out[:len(x)] += x * (1 - wet)
    return out + y * wet


def pad(x, d): return np.concatenate([x, np.zeros(max(0, n_(d) - len(x)))])
def at(buf, x, t0, g=1.0):
    i = n_(t0)
    if i >= len(buf): return
    m = min(len(x), len(buf) - i)
    buf[i:i + m] += x[:m] * g


def mix(*xs):
    """sum sounds of different lengths"""
    out = np.zeros(max(len(x) for x in xs))
    for x in xs: out[:len(x)] += x
    return out


def loopify(x, fade=1.0):
    F = n_(fade)
    body, tail = x[:-F].copy(), x[-F:]
    w = np.linspace(0, 1, F)
    body[:F] = body[:F] * w + tail * (1 - w)
    return body


def lofi(x):
    x = np.tanh(x * 1.1)
    return np.round(x * 2048) / 2048   # 12-bit-ish grit


def save(name, x, peak=0.89):
    x = np.asarray(x, dtype=np.float64)
    x = x / (np.abs(x).max() + 1e-9) * peak
    x = lofi(x)
    wav = os.path.join(OUT, name + ".wav")
    with wave.open(wav, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libvorbis", "-q:a", "4", os.path.join(OUT, name + ".ogg")], check=True)
    os.remove(wav)


# ---------------------------------------------------------------- sound effects
def whoosh(d, lo, hi, thick=0.35, seed_shift=0):
    x = noise(d)
    c = [lo, (lo * hi) ** 0.5, hi, (lo * hi) ** 0.5 * 0.8]
    y = sweep(x, c, thick, ([0, d * 0.35, d * 0.6, d], [0, 2, 2.6, 3]))
    t = tt(d)
    e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5
    return y * e


def impact(low=90, crack=1.0, body=1.0, d=0.3):
    t = tt(d)
    thump = np.sin(2 * np.pi * np.cumsum(low * (1 + 1.2 * np.exp(-t / 0.02))) / SR) * np.exp(-t / 0.07)
    snap = hp(noise(d), 2500) * np.exp(-t / 0.006) * crack
    b = lp(noise(d), 1400) * np.exp(-t / 0.045) * body
    chit = modal(1800, d, [(1, 0.5, 0.03), (1.6, 0.4, 0.02), (2.3, 0.3, 0.015)])
    return thump * 0.9 + snap * 0.8 + b * 0.7 + chit * 0.25


def swing_bank():
    # every swing is cut from the same full, low whoosh as the kicks (the user liked those best): three takes,
    # a little apart in pitch and length; the sword from the stone adds a faint bell shimmer on top
    takes = [(0.24, 300, 1500), (0.26, 270, 1380), (0.23, 330, 1650)]
    for i, (d, lo, hi) in enumerate(takes, 1):
        save(f"swing{i}", whoosh(d, lo, hi, 0.45), 0.7)
    for i, ((d, lo, hi), f) in enumerate(zip(takes, (2637, 2960, 2349)), 1):
        sw = whoosh(d, lo * 1.1, hi * 1.15, 0.45)
        shimmer = np.zeros(n_(0.34))
        for k, ff in enumerate([f, f * 1.26, f * 1.5]):
            at(shimmer, bell(ff, 0.25, 0.15) * (0.12 - k * 0.03), 0.04 + k * 0.025)
        save(f"lswing{i}", verb(mix(sw, shimmer), 0.2), 0.7)


def sfx_bank():
    swing_bank()
    save("whoosh", whoosh(0.24, 300, 1500, 0.45), 0.7)
    save("cut", whoosh(0.12, 1500, 4000, 0.4) + lp(noise(0.12), 3000) * np.exp(-tt(0.12) / 0.03) * 0.3, 0.5)
    for i, lo in enumerate([95, 80, 110], 1):
        save(f"hit{i}", verb(impact(lo, 1.0, 1.0), 0.15), 0.95)
    # squelchy pop of a bug bursting
    d = 0.5
    t = tt(d)
    crackle = np.zeros(n_(d))
    for k in rng.integers(0, n_(0.25), 60): crackle[k] += rng.uniform(-1, 1)
    crackle = bp(crackle, 2500, 1500) * 3
    wet = sweep(noise(d), [3200, 1600, 800, 380], 0.35, ([0, 0.08, 0.2, 0.4], [0, 1, 2, 3])) * np.exp(-t / 0.16)
    save("kill", verb(wet * 1.2 + crackle + impact(70, 0.6, 1.2, d) * 0.8, 0.2), 0.95)
    gurgle = lp(noise(0.3), 900) * (0.6 + 0.4 * np.sin(2 * np.pi * 34 * tt(0.3))) * np.exp(-tt(0.3) / 0.09)
    save("splat", gurgle, 0.7)
    save("clank", verb(metal(560, 0.7) + hp(noise(0.7), 3000) * np.exp(-tt(0.7) / 0.004), 0.25), 0.85)
    save("block", verb(wood(260, 0.3) * 1.2 + metal(780, 0.3) * 0.4 + impact(120, 0.4, 0.5, 0.3) * 0.5, 0.15), 0.85)
    save("deflect", verb(modal(1350, 0.9, [(1, 1, 0.3), (2.41, 0.6, 0.2), (3.62, 0.4, 0.14), (5.1, 0.25, 0.09)]) + whoosh(0.9, 900, 3000, 0.3) * 0.25, 0.3), 0.8)
    save("jump", whoosh(0.14, 800, 1900, 0.5), 0.45)
    save("land", impact(70, 0.15, 0.9, 0.2), 0.6)
    save("roll", lp(noise(0.38), 1800) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 9 * tt(0.38)))) * np.sin(np.pi * tt(0.38) / 0.38), 0.5)
    save("dodge", whoosh(0.2, 700, 2200, 0.5), 0.55)
    for i in range(1, 4):
        d = 0.08
        s = lp(noise(d), 700 + i * 150) * np.exp(-tt(d) / 0.018)
        for k in rng.integers(0, n_(0.03), 6): s[k] += rng.uniform(-0.6, 0.6)
        save(f"step{i}", s, 0.3)
    # mushroom bounce: a soft tom with the pitch springing up
    t = tt(0.45)
    f = 120 * (1 + 0.8 * (1 - np.exp(-t / 0.08)))
    tom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.15) * (1 + 0.3 * np.sin(2 * np.pi * 18 * t))
    save("bounce", tom + lp(noise(0.45), 1200) * np.exp(-t / 0.02) * 0.4, 0.7)
    rise = np.zeros(n_(0.8))
    for i, f in enumerate([880, 988, 1175, 1319]): at(rise, bell(f, 0.6, 0.4) * (0.4 + i * 0.15), i * 0.12)
    save("charge", verb(rise + whoosh(0.8, 300, 2400, 0.6) * 0.3, 0.3), 0.6)
    save("charged", verb(bell(1760, 1.0, 0.6) + hp(noise(1.0), 5000) * np.exp(-tt(1.0) / 0.1) * 0.2, 0.35), 0.6)
    scrape = bp(noise(0.4), 4200, 1500) * (0.6 + 0.4 * rng.uniform(0, 1, n_(0.4))) * np.sin(np.pi * tt(0.4) / 0.4)
    save("draw", verb(scrape + pad(metal(1500, 0.4), 0.4) * 0.5, 0.2), 0.7)
    save("sheathe", verb(scrape[::-1] * 0.8 + pad(np.concatenate([np.zeros(n_(0.3)), impact(140, 0.3, 0.6, 0.15)]), 0.45)[:n_(0.45)][:len(scrape)], 0.15), 0.6)
    save("shield", wood(220, 0.25) + impact(160, 0.2, 0.4, 0.25) * 0.5, 0.6)
    save("hurt", verb(impact(70, 0.8, 1.4, 0.35) + lp(noise(0.35), 600) * np.exp(-tt(0.35) / 0.08), 0.15), 0.9)
    save("faint", verb(pad(impact(55, 0.3, 1.5, 0.5), 2.0) + pad(np.zeros(n_(0.25)), 0)[:0].sum() + np.concatenate([np.zeros(n_(0.3)), bell(196, 1.7, 1.2)]), 0.4), 0.8)
    save("heart", verb(bell(1568, 0.7, 0.5) + np.concatenate([np.zeros(n_(0.09)), bell(2093, 0.61, 0.5)]), 0.3), 0.55)
    chord = np.zeros(n_(2.4))
    for i, f in enumerate([523, 659, 784, 1047]): at(chord, bell(f, 2.0, 1.2), i * 0.13, 0.8)
    save("sigil", verb(chord, 0.45, IR_HALL), 0.75)
    big = np.zeros(n_(4.0))
    for i, f in enumerate([262, 330, 392, 523, 659, 784]): at(big, bell(f, 3.4, 1.8), i * 0.16, 0.7)
    save("sword", verb(big + hp(noise(4.0), 4000) * np.exp(-tt(4.0) / 1.2) * 0.08, 0.5, IR_HALL), 0.85)
    save("lock", wood(1250, 0.06), 0.4)
    save("deny", np.concatenate([wood(160, 0.12), wood(130, 0.18)]), 0.6)
    save("enter", verb(bell(784, 1.4, 0.8), 0.4, IR_HALL), 0.55)
    puff = bp(noise(0.14), 650, 300) * np.exp(-tt(0.14) / 0.04)
    save("fire", puff + impact(160, 0.2, 0.3, 0.14) * 0.4, 0.55)
    # creature roar: growling AM noise through moving formants
    d = 1.7
    t = tt(d)
    src = noise(d) * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * (52 + 10 * np.sin(2 * np.pi * 3 * t)) * t)))
    src = lp(src, 3500)
    vow = sweep(src, [320, 520, 780, 1100], 0.5, ([0, 0.3, 0.9, 1.7], [0, 2.5, 3, 1]))
    vow += bp(src, 2400, 600) * 0.4
    e = np.minimum(1, t / 0.15) * np.exp(-np.maximum(0, t - 0.9) / 0.35)
    save("roar", verb(np.tanh(vow * e * 3), 0.35, IR_HALL), 0.95)
    save("slam", verb(impact(48, 0.6, 1.6, 0.9) + brown(0.9) * np.exp(-tt(0.9) / 0.3) * 0.6, 0.3), 0.95)
    q = lp(brown(3.0), 140) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * tt(3.0)))
    for k in rng.integers(0, n_(2.8), 25): at(q, impact(60, 0.3, 0.5, 0.2) * 0.4, k / SR)
    save("quake", q * np.sin(np.pi * tt(3.0) / 3.0) ** 0.5, 0.9)
    for i in (1, 2):
        d = 4.5
        t = tt(d)
        crack = hp(noise(d), 1800) * np.exp(-t / (0.04 + 0.03 * i))
        rum = lp(brown(d), 180 + 60 * i)
        bumps = 0.5 + 0.5 * lp(rng.uniform(0, 1, n_(d)), 3)
        save(f"thunder{i}", verb(crack * 0.7 + rum * bumps * np.exp(-t / 1.4) * 1.2, 0.4, IR_HALL), 0.95)
    save("steal", verb(scrape * 1.2 + whoosh(0.4, 400, 2600, 0.4) * 0.6 + pad(metal(700, 0.4), 0.4) * 0.4, 0.25), 0.8)
    # loops
    d = 9.0
    rain = hp(noise(d), 1400) * 0.25
    for k in rng.integers(0, n_(d), 1800):
        drop = bp(noise(0.02), rng.uniform(2500, 6000), 800) * np.exp(-tt(0.02) / 0.004)
        at(rain, drop * rng.uniform(0.2, 0.8), k / SR)
    save("rain", loopify(rain, 1.0), 0.6)
    d = 11.0
    t = tt(d)
    wind = sweep(noise(d), [260, 420, 700, 1000], 0.45, (np.linspace(0, d, 12), 1.5 + 1.4 * np.sin(np.linspace(0, 9, 12))))
    save("wind", loopify(wind * (0.6 + 0.4 * np.sin(2 * np.pi * t / 5.5)), 1.5), 0.6)
    castle = lp(brown(7.0), 120) * np.exp(-tt(7.0) / 3.0)
    at(castle, bell(73, 6.0, 3.0) * 0.8, 0.4)
    save("castle", verb(castle, 0.4, IR_HALL), 0.95)


# ---------------------------------------------------------------- voices (source-filter, no synth tones)
def glottal(f0_t, f0_v, d, jitter=0.012, open_q=0.6, fry=0.0):
    """Glottal pulse train (Rosenberg-like) following an f0 path, with jitter and optional vocal fry."""
    t = tt(d)
    j = lp(rng.standard_normal(len(t)), 30) * 6
    f = np.interp(t, f0_t, f0_v) * (1 + jitter * j)
    ph = np.cumsum(f) / SR
    frac = ph % 1.0
    g = np.where(frac < open_q, 0.5 * (1 - np.cos(np.pi * frac / open_q)), 0.0)
    src = np.diff(g, prepend=0.0)
    if fry:
        src *= 1 + fry * np.sign(np.sin(2 * np.pi * 31 * t + 3 * np.sin(2 * np.pi * 7 * t)))
    return src / (np.abs(src).max() + 1e-9)


def vowel(x, F):
    return sum(bp(x, f, bw) * g for f, bw, g in F)


UH = [(560, 90, 1.0), (1000, 110, 0.6), (2400, 170, 0.25), (3200, 260, 0.1)]
AH = [(760, 110, 1.0), (1220, 130, 0.65), (2550, 180, 0.22), (3400, 260, 0.08)]
EE = [(300, 60, 1.0), (2250, 150, 0.75), (3000, 210, 0.35)]
OO = [(330, 70, 1.0), (760, 90, 0.5), (2400, 200, 0.12)]


def grunt(f0, d, F, fry=0.6, air=0.25, push=2.6):
    t = tt(d)
    v = vowel(glottal([0, d * 0.25, d], [f0 * 1.08, f0, f0 * 0.78], d, fry=fry), F)
    b = vowel(noise(d), F) * air
    e = np.minimum(1, t / 0.025) * np.exp(-np.maximum(0, t - d * 0.35) / (d * 0.22))
    return lp(np.tanh((v + b) * e * push), 3200)


def snicker(f0, n, gap=0.13, d=0.09):
    """Ghost laugh: breathy 'hee hee hee', each one a little lower, doubled and drifting for the ghostly chorus."""
    out = np.zeros(n_(gap * n + 0.4))
    for i in range(n):
        t = tt(d)
        f = f0 * (1 - 0.05 * i) * (1 + 0.04 * np.sin(2 * np.pi * 6 * t))
        v = vowel(glottal([0, d], [f[0] * 1.06, f[-1] * 0.94], d, jitter=0.02), EE)
        h = hp(noise(d), 2500) * np.exp(-t / 0.02) * 0.6
        air = vowel(noise(d), EE) * 0.5
        e = np.sin(np.pi * t / d) ** 0.8
        at(out, (v + air) * e + h, i * gap * rng.uniform(0.9, 1.1))
    shifted = np.interp(np.arange(len(out)) * 1.018, np.arange(len(out)), out, right=0)
    return out + shifted * 0.6


def mix(*xs):
    n = max(len(x) for x in xs)
    out = np.zeros(n)
    for x in xs: out[:len(x)] += x
    return out


def legend_bank():
    # the sword from the stone: a brighter, airier swing with a little bell shimmer riding it; a glint on hits
    # (the legend swings are in swing_bank)
    save("lting", verb(mix(bell(3136, 0.5, 0.25), bell(4186, 0.4, 0.2) * 0.5, hp(noise(0.08), 4000) * np.exp(-tt(0.08) / 0.01) * 0.3), 0.3), 0.55)


def rattle(d, r0, r1, f=(2600, 4200), g=0.35):
    # chain links running over a lip: a stream of tiny metal ticks, rate r0 -> r1 per second
    buf = np.zeros(n_(d))
    t = 0.0
    while t < d - 0.03:
        rate = r0 + (r1 - r0) * (t / d)
        at(buf, metal(rng.uniform(*f), 0.03) * rng.uniform(0.5, 1.0) * g, t)
        t += 1.0 / rate * rng.uniform(0.8, 1.2)
    return buf


def chain_bank():
    # the Chainshot: spring-loaded launch, links paying out, the claw biting, the ratchet reeling in
    d = 0.55
    fire = np.zeros(n_(d))
    at(fire, ks(165, 0.3, bright=0.8, decay=0.99) * 0.9, 0.0)               # the spring's twang
    at(fire, metal(2400, 0.06) * 0.8, 0.0)                                  # the catch letting go
    at(fire, impact(140, 1.4, 0.6, 0.15) * 0.5, 0.0)
    at(fire, whoosh(0.3, 900, 3800, 0.3) * 0.5, 0.02)
    at(fire, rattle(0.45, 70, 26), 0.05)
    save("chain_fire", verb(fire, 0.18), 0.85)
    d = 0.5
    bite = np.zeros(n_(d))
    at(bite, metal(690, 0.4) * 0.9, 0.0)
    at(bite, metal(1310, 0.3) * 0.6, 0.0)
    at(bite, impact(120, 1.3, 1.0, 0.25) * 0.8, 0.0)
    at(bite, wood(220, 0.2) * 0.7, 0.0)
    at(bite, bell(1975, 0.4, 0.25) * 0.25, 0.01)                             # a bright ting when it locks on
    save("chain_bite", verb(bite, 0.22), 0.9)
    d = 0.8
    t = tt(d)
    pull = rattle(d, 18, 40, (1800, 3000), 0.55)                              # the ratchet
    pull += whoosh(d, 500, 2600, 0.4) * 0.45                                  # the zip
    pull += lp(brown(d), 200) * np.sin(np.pi * np.clip(t / d, 0, 1)) * 0.5
    save("chain_pull", verb(pull, 0.15), 0.8)
    d = 0.6
    miss = np.zeros(n_(d))
    at(miss, metal(3100, 0.12) * 0.7, 0.0)                                   # glances off
    at(miss, rattle(0.42, 30, 75, (2200, 3600), 0.4), 0.05)                  # rattles home
    at(miss, metal(900, 0.15) * 0.8, 0.48)                                   # clacks back into the barrel
    at(miss, impact(160, 0.8, 0.4, 0.1) * 0.4, 0.48)
    save("chain_miss", verb(miss, 0.15), 0.75)
    d = 0.7
    t = tt(d)
    yank = bp(noise(d), 1400, 700) * np.exp(-t / 0.18) * 0.6                 # metal tearing loose
    yank = sweep(yank, [1800, 900, 600, 500], 0.5, ([0, d * 0.3, d * 0.6, d], [0, 1, 2, 3])) * 2
    at(yank, metal(520, 0.5) * 0.9, 0.0)
    at(yank, impact(80, 1.0, 1.2, 0.35), 0.0)
    at(yank, rattle(0.4, 50, 20, (1800, 3000), 0.4), 0.1)
    save("chain_yank", verb(yank, 0.25), 0.9)


def sky_bank():
    # Act 2: the Quake Hammer, pegs, the heavy switch, the Float Boots, the lift beam, village builders, the sky foes
    d = 0.9
    pound = np.zeros(n_(d))
    at(pound, impact(55, 1.4, 1.6, 0.6) * 1.2, 0.0)                          # stone on stone, deep
    at(pound, lp(brown(0.8), 160) * np.exp(-tt(0.8) / 0.25) * 1.4, 0.0)      # the ground answering
    at(pound, metal(310, 0.6) * 0.5, 0.0)                                    # iron head ringing
    at(pound, bell(622, 0.7, 0.4) * 0.22, 0.02)                              # the rune
    save("pound", verb(pound, 0.25), 0.95)
    d = 0.5
    peg = np.zeros(n_(d))
    at(peg, wood(170, 0.35) * 1.1, 0.0)
    at(peg, impact(120, 0.8, 1.0, 0.25) * 0.7, 0.0)
    at(peg, lp(noise(0.3), 600) * np.exp(-tt(0.3) / 0.08) * 0.5, 0.03)        # grinding into the floor
    save("peg", verb(peg, 0.18), 0.85)
    d = 1.2
    t = tt(d)
    plate = lp(brown(d), 300) * np.sin(np.pi * np.clip(t / 0.9, 0, 1)) * 0.9  # stone grinding down
    at(plate, impact(70, 0.5, 1.2, 0.4), 0.85)                               # the clunk at the bottom
    at(plate, metal(440, 0.5) * 0.4, 0.86)
    save("plate", verb(plate, 0.3), 0.85)
    d = 0.5
    t = tt(d)
    fl = bp(noise(d), 1600, 900) * np.sin(np.pi * t / d) ** 2 * 0.5         # a soft rush of air
    for k, f in enumerate([1568, 2093, 2637]):
        at(fl, bell(f, 0.3, 0.2) * (0.07 - k * 0.015), 0.04 + k * 0.08)     # feather sparkle
    save("float", fl, 0.5)
    d = 2.2
    t = tt(d)
    beam = np.zeros(n_(d))
    for k, f in enumerate([523, 659, 784, 1047, 1319]):
        at(beam, bell(f, 1.6, 0.9) * (0.3 - k * 0.04), k * 0.16)
    beam += bp(noise(d), 2400, 1400) * np.sin(np.pi * t / d) * 0.25
    save("beam", verb(beam, 0.4, IR_HALL), 0.7)
    d = 1.4
    build = np.zeros(n_(d))
    for k, t0 in enumerate([0.0, 0.32, 0.6, 0.95, 1.18]):                    # village hammers
        at(build, wood(rng.uniform(420, 560), 0.15) * 0.9, t0)
        at(build, impact(200, 0.5, 0.4, 0.1) * 0.4, t0)
    save("build", verb(build, 0.3), 0.7)
    d = 1.3
    t = tt(d)
    gust = sweep(noise(d), [300, 900, 1800, 600], 0.6, ([0, 0.3, 0.7, d], [0, 1, 2, 3])) * np.sin(np.pi * t / d) ** 1.2
    save("gust", verb(gust, 0.3), 0.85)
    d = 0.9
    flip = np.zeros(n_(d))
    at(flip, metal(240, 0.8) * 1.0, 0.0)
    at(flip, metal(377, 0.6) * 0.6, 0.02)
    at(flip, impact(70, 1.0, 1.4, 0.5), 0.0)
    at(flip, bp(noise(0.5), 1200, 600) * np.exp(-tt(0.5) / 0.15) * 0.5, 0.1)  # scraping onto its back
    save("shell_flip", verb(flip, 0.25), 0.9)
    save("shade_laugh", verb(lp(snicker(150, 4, 0.16, 0.12), 2600) * 1.2, 0.35, IR_HALL), 0.75)
    d = 0.7
    t = tt(d)
    crack = hp(noise(d), 600) * np.exp(-t / 0.12) * 0.8
    at(crack, impact(60, 1.6, 1.4, 0.5), 0.0)
    for k in range(6):
        at(crack, wood(rng.uniform(300, 700), 0.1) * 0.4, rng.uniform(0.05, 0.5))   # stones tumbling
    save("crumble", verb(crack, 0.3), 0.9)


def shop_bank():
    # coins, scooping a stinker into a jar, drinking a potion, the leaves and chips the sword knocks off things
    d = 0.35
    coin = np.zeros(n_(d))
    at(coin, bell(2637, 0.3, 0.18) * 0.5, 0.0)
    at(coin, bell(3520, 0.25, 0.15) * 0.4, 0.05)
    at(coin, metal(5200, 0.06) * 0.3, 0.0)
    save("coin", coin, 0.6)
    d = 0.7
    scoop = np.zeros(n_(d))
    at(scoop, lp(noise(0.25), 900) * np.exp(-tt(0.25) / 0.06) * 0.8, 0.0)          # the squelch
    at(scoop, membrane(140, 0.3, drop=0.6, slap=0.2) * 0.6, 0.02)
    at(scoop, bell(1568, 0.35, 0.25) * 0.35, 0.22)                                  # glass clink as the lid goes on
    at(scoop, metal(2800, 0.08) * 0.3, 0.24)
    save("scoop", verb(scoop, 0.15), 0.75)
    d = 1.0
    drink = np.zeros(n_(d))
    for k in range(4):                                                              # glugs
        at(drink, membrane(rng.uniform(170, 230), 0.16, drop=0.4, slap=0.1) * 0.6, 0.08 + k * 0.17)
    for k, f in enumerate([784, 988, 1175, 1568]):
        at(drink, bell(f, 0.5, 0.35) * 0.18, 0.7 + k * 0.05)                        # the sparkle after
    save("drink", verb(drink, 0.2), 0.7)
    # (leaves: the softer rustle is in grotto_bank now)
    chip = np.zeros(n_(0.35))
    at(chip, impact(260, 1.2, 0.5, 0.2) * 0.8, 0.0)
    for k in range(3):
        at(chip, metal(rng.uniform(2400, 3600), 0.05) * 0.25, 0.03 + k * 0.05)      # bits skittering
    save("chip", chip, 0.7)


def grotto_bank():
    # gems, magic, fairies, the grottos, game over; and softer (less tinny) hits on things that aren't rock
    d = 0.9
    gem = np.zeros(n_(d))
    for k, f in enumerate([1760, 2637]):
        at(gem, bell(f, 0.7, 0.45) * (0.42 - k * 0.08), k * 0.06)
    for k in range(5):                                                               # a soft sparkle tail
        at(gem, bell(rng.uniform(3600, 5200), 0.3, 0.12) * 0.07, 0.12 + k * 0.05)
    save("gem", verb(gem, 0.3), 0.6)
    d = 1.3
    big = np.zeros(n_(d))
    for k, f in enumerate([1319, 1760, 2217, 2637]):
        at(big, bell(f, 0.9, 0.55) * 0.3, k * 0.07)
    for k in range(8):
        at(big, bell(rng.uniform(3400, 5600), 0.35, 0.14) * 0.06, 0.25 + k * 0.05)
    save("gembig", verb(big, 0.35), 0.62)
    d = 0.8                                                                          # magic: an airy rise with a glassy shimmer
    t = tt(d)
    f0 = 520 * (1 + 1.4 * (t / d) ** 0.7)
    rise = np.sin(2 * np.pi * np.cumsum(f0) / SR) * np.sin(np.pi * np.minimum(1, t / d)) * 0.25
    rise += np.sin(2 * np.pi * np.cumsum(f0 * 1.5) / SR) * np.sin(np.pi * np.minimum(1, t / d)) * 0.12
    air = bp(noise(d), 2600, 1400) * np.sin(np.pi * t / d) ** 2 * 0.18
    magic = rise + air
    for k, f in enumerate([1568, 2093, 2637]):
        at(magic, bell(f, 0.4, 0.3) * 0.12, 0.35 + k * 0.06)
    save("magic", verb(magic, 0.35), 0.6)
    d = 1.2                                                                          # a fairy: a quick twinkle up and down
    fairy = np.zeros(n_(d))
    for k, m in enumerate([84, 88, 91, 96, 91, 96, 100]):
        at(fairy, bell(midi(m), 0.5, 0.25) * 0.14, k * 0.055)
    save("fairy", verb(fairy, 0.45), 0.55)
    d = 2.0                                                                          # a fairy heals: a harp sweep up
    heal = np.zeros(n_(d))
    for k, m in enumerate([67, 71, 74, 79, 83, 86, 91]):
        at(heal, ks(midi(m), 1.4, bright=0.55, decay=0.998) * 0.28, k * 0.07)
    for k, m in enumerate([91, 95, 98]):
        at(heal, bell(midi(m), 0.6, 0.4) * 0.1, 0.55 + k * 0.08)
    save("heal", verb(heal, 0.4), 0.7)
    d = 0.9                                                                          # a plop into water, bubbles
    splash = np.zeros(n_(d))
    at(splash, membrane(110, 0.4, drop=0.7, slap=0.5) * 0.7, 0.0)
    at(splash, lp(noise(0.5), 1800) * np.exp(-tt(0.5) / 0.09) * 0.7, 0.0)
    for k in range(7):
        f = rng.uniform(500, 1100)
        tb = tt(0.06)
        at(splash, np.sin(2 * np.pi * np.cumsum(f * (1 + 2 * tb / 0.06)) / SR) * np.exp(-tb / 0.02) * 0.18, 0.12 + k * 0.07)
    save("splash", verb(splash, 0.25), 0.7)
    d = 0.5                                                                          # a fish flops in the jar
    fish = np.zeros(n_(d))
    for k in range(3):
        at(fish, lp(noise(0.08), 1200) * np.exp(-tt(0.08) / 0.015) * 0.7, k * 0.11)
        at(fish, membrane(rng.uniform(180, 240), 0.1, drop=0.3, slap=0.6) * 0.4, k * 0.11)
    save("fish", verb(fish, 0.15), 0.6)
    d = 3.2                                                                          # game over: a slow fall of low bells
    go = np.zeros(n_(d))
    for k, m in enumerate([62, 61, 58, 50]):
        at(go, bell(midi(m), 2.4 - k * 0.3, 1.2) * 0.32, k * 0.42)
        at(go, cello(m - 12, 1.2) * 0.35, k * 0.42)
    save("gameover", verb(go, 0.45), 0.75)
    d = 0.35                                                                         # wood: a dull thunk, no ring
    t = tt(d)
    thunk = np.sin(2 * np.pi * np.cumsum(150 * (1 + 0.6 * np.exp(-t / 0.015))) / SR) * np.exp(-t / 0.06) * 0.8
    thunk += lp(noise(d), 700) * np.exp(-t / 0.04) * 0.6
    thunk += wood(210, d) * 0.35
    save("thunk", thunk, 0.7)
    d = 0.45                                                                         # leaves: a softer rustle
    t = tt(d)
    rustle = bp(noise(d), 1300, 900) * (np.exp(-t / 0.12) * (1 - np.exp(-t / 0.01))) * 0.8
    at(rustle, lp(noise(0.2), 600) * np.exp(-tt(0.2) / 0.05) * 0.3, 0.0)
    save("leaves", rustle, 0.5)
    d = 0.35                                                                         # a mushroom pops
    pluck = np.zeros(n_(d))
    at(pluck, membrane(260, 0.2, drop=0.5, slap=0.15) * 0.7, 0.0)
    at(pluck, lp(noise(0.15), 1500) * np.exp(-tt(0.15) / 0.03) * 0.4, 0.0)
    save("pluck", pluck, 0.6)
    d = 1.1                                                                          # a crystal shatters (glassy, it's allowed)
    crys = np.zeros(n_(d))
    at(crys, impact(200, 0.8, 0.4, 0.25) * 0.5, 0.0)
    for k in range(9):
        at(crys, bell(rng.uniform(1800, 4200), 0.6, 0.25) * 0.14, rng.uniform(0, 0.25))
    save("crystal", verb(crys, 0.35), 0.7)
    # the ocarina's horse call: an original disco-funk riff (124 bpm, syncopated 16ths, an octave pop), ocarina tone
    def ocarina(m, d):
        f, t = midi(m), tt(d)
        vib = 1 + 0.012 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.1) / 0.1, 0, 1)
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        tone = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
        breath = bp(noise(d), f * 2, f * 0.6) * 0.08
        e = np.clip(t / 0.018, 0, 1) * np.clip((d - t) / 0.03, 0, 1)
        return (tone + breath) * e * 0.4
    step = 60 / 124 / 4   # a 16th note
    riff = [(69, 1), (69, 1), (None, 1), (67, 1), (69, 2), (None, 1), (72, 1), (74, 2), (72, 1), (69, 1),
            (76, 2), (74, 1), (72, 1), (69, 2), (67, 1), (69, 3), (81, 1), (69, 4)]
    call = np.zeros(n_(sum(n for _, n in riff) * step + 0.8))
    tcur = 0.0
    for m, nst in riff:
        if m is not None:
            at(call, ocarina(m, nst * step * 0.92), tcur)
        tcur += nst * step
    save("horsecall", verb(call, 0.3), 0.75)
    for i, lo in enumerate([95, 80, 110], 1):                                        # the sword landing: a thump, less snap
        t = tt(0.3)
        thump = np.sin(2 * np.pi * np.cumsum(lo * (1 + 1.2 * np.exp(-t / 0.02))) / SR) * np.exp(-t / 0.08)
        snap = hp(noise(0.3), 1600) * np.exp(-t / 0.005) * 0.35
        body = lp(noise(0.3), 900) * np.exp(-t / 0.05)
        save(f"hit{i}", verb(thump * 1.0 + snap + body * 0.8, 0.12), 0.95)


def hum(f, d, a=0.03, rel=0.25):
    """a warm sung hum ('mm'): a soft buzz through two low formants, a touch of vibrato, root + fifth + octave"""
    t = tt(d)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * t)
    out = np.zeros(len(t))
    for mul, g in ((1.0, 1.0), (1.5, 0.45), (2.0, 0.35)):
        ph = 2 * np.pi * np.cumsum(f * mul * vib) / SR
        buzz = sum(np.sin(k * ph) / k for k in range(1, 9))
        out += buzz * g
    out = bp(out, 320, 160) * 1.0 + bp(out, 900, 300) * 0.35
    e = np.clip(t / a, 0, 1) * np.exp(-np.maximum(0, t - a) / rel)
    return out * e


def magic_bank():
    # the Float Boots and magic share one voice: a warm hum with a gold shimmer on top
    for i, m in enumerate([62, 66, 69], 1):                                         # each step on the gold path: a short hum
        d = 0.5
        x = hum(midi(m - 12), d, 0.025, 0.14) * 0.5
        at(x, bell(midi(m + 24), 0.35, 0.18) * 0.05, 0.02)
        save(f"boothum{i}", verb(x, 0.3), 0.5)
    d = 0.75                                                                         # a magic orb: a hum swells, a sparkle
    x = hum(midi(57), d, 0.08, 0.22) * 0.45
    for k, m in enumerate([81, 86, 93]):
        at(x, bell(midi(m), 0.4, 0.25) * 0.08, 0.12 + k * 0.05)
    save("magic", verb(x, 0.35), 0.58)
    d = 1.8                                                                          # the bar fills (flask, potion): a chord, gold rising
    x = np.zeros(n_(d))
    for k, m in enumerate([50, 57, 62, 66]):
        at(x, hum(midi(m), 1.5 - k * 0.1, 0.12, 0.6) * (0.32 - k * 0.04), k * 0.07)
    for k, m in enumerate([74, 78, 81, 86, 90, 93]):
        at(x, bell(midi(m), 0.6, 0.35) * 0.08, 0.25 + k * 0.08)
    save("magicfill", verb(x, 0.4), 0.7)
    d = 0.9                                                                          # a beat of big wings: a push of air, a soft thump
    t = tt(d)
    swell = np.sin(np.pi * np.minimum(1, t / 0.55)) ** 1.5 * (t < 0.55)
    air = lp(noise(d), 700) * swell * 0.9 + bp(noise(d), 1400, 700) * swell * 0.25
    thump = np.sin(2 * np.pi * np.cumsum(70 * (1 + 0.5 * np.exp(-np.maximum(0, t - 0.3) / 0.05))) / SR) * np.exp(-np.maximum(0, t - 0.3) / 0.12) * (t > 0.3) * 0.5
    save("wingbeat", verb(air + thump, 0.2), 0.8)
    # the winged horse's call: the horse call's riff as a lead solo, up an octave, sliding into notes, a run to a
    # held top note with vibrato (an original melody: the game's own riff)
    def lead(m, d, slide=0.0, vib_amt=0.012):
        t = tt(d)
        f = midi(m) * (1 - slide * np.exp(-t / 0.05))
        vib = 1 + vib_amt * np.sin(2 * np.pi * 6.0 * t) * np.clip((t - 0.12) / 0.15, 0, 1)
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        saw = sum(np.sin(k * ph) / k for k in range(1, 14))
        tone = lp(np.tanh(saw * 1.6), 3200) * 0.55
        e = np.clip(t / 0.012, 0, 1) * np.clip((d - t) / 0.04, 0, 1)
        return tone * e
    step = 60 / 132 / 4
    riff = [(81, 1, 0.06), (81, 1, 0), (None, 1, 0), (79, 1, 0), (81, 2, 0.04), (None, 1, 0), (84, 1, 0.05), (86, 2, 0), (84, 1, 0), (81, 1, 0),
            (88, 2, 0.06), (86, 1, 0), (84, 1, 0), (81, 2, 0), (79, 1, 0), (81, 2, 0.05), (84, 1, 0), (86, 1, 0), (88, 1, 0), (93, 6, 0.08)]
    call = np.zeros(n_(sum(n for _, n, _ in riff) * step + 1.2))
    tcur = 0.0
    for m, nst, sl in riff:
        if m is not None:
            at(call, lead(m, nst * step * 0.95, sl, 0.02 if nst >= 6 else 0.01), tcur)
        tcur += nst * step
    for k, m in enumerate([45, 45, 52, 57]):                                         # a bass under it
        at(call, bass(m, step * 4) * 0.5, k * step * 8)
    save("pegasuscall", verb(call, 0.32), 0.78)


def sky_theme():
    """The sky base: A lydian, airy; harp running up, a soft pad of fifths, high bells like wind chimes."""
    def pads(buf, b):
        roots = [57, 59, 57, 55]
        for i, m in enumerate(roots * 2):
            at(buf, cello(m, b * 7.5) * 0.35, i * 8 * b)
            at(buf, cello(m + 7, b * 7.5) * 0.22, i * 8 * b)

    def harpline(buf, b):
        scale = [69, 71, 73, 75, 76, 78, 80, 81]
        for bar in range(16):
            for k in range(6):
                if (bar * 6 + k) % 11 == 10: continue
                at(buf, harp(scale[(bar + k * 2) % len(scale)] - (12 if k % 3 == 0 else 0), b * 1.2) * 0.22, (bar * 4 + k * 0.66) * b)

    def chimes(buf, b):
        for k in rng.integers(0, len(buf) - n_(1.0), 30):
            at(buf, bell(rng.choice([1760, 1976, 2217, 2489, 2637]), 0.9, 0.6) * 0.06, k / SR)

    return song(84, 64, [pads, harpline, chimes], wet=0.55, hall=True)


def bank2():
    # text box: a wooden boop when a line opens, tiny taps while it types
    save("blip", mix(wood(880, 0.12), bell(1760, 0.15, 0.2) * 0.15), 0.45)
    save("tick", wood(1500, 0.03), 0.25)
    # PIP bonks his head: hollow knock and a little ting
    save("bonk", verb(mix(wood(330, 0.25) * 1.2, np.concatenate([np.zeros(n_(0.02)), bell(2637, 0.4, 0.3) * 0.35]), whoosh(0.25, 900, 2400, 0.4) * 0.15), 0.2), 0.7)
    gasp = np.zeros(n_(0.6))
    at(gasp, bell(1046, 0.4, 0.25), 0.0, 0.5)
    at(gasp, bell(1568, 0.4, 0.25), 0.07, 0.5)
    save("surprise", verb(gasp + pad(whoosh(0.3, 700, 1800, 0.4), 0.6) * 0.2, 0.25), 0.6)
    # the portcullis grinding up on its chains
    d = 2.8
    gate = lp(brown(d), 160) * 0.8
    for k in np.linspace(0.05, 2.5, 22):
        at(gate, metal(rng.uniform(420, 900), 0.35) * rng.uniform(0.15, 0.4), k + rng.uniform(-0.03, 0.03))
    at(gate, impact(55, 0.4, 1.4, 0.6) * 0.9, 2.55)
    save("gate", verb(gate, 0.35, IR_HALL), 0.9)
    # hooves on each kind of ground (two of each)
    for i in (1, 2):
        d = 0.22
        t = tt(d)
        thud = impact(85 + 10 * i, 0.05, 1.1, d) * 0.9
        save(f"hoof_grass{i}", lp(thud, 900) + bp(noise(d), 3200, 1200) * np.exp(-t / 0.03) * 0.25, 0.75)
        grains = np.zeros(n_(d))
        for k in rng.integers(0, n_(0.12), 40): grains[k] += rng.uniform(-1, 1)
        save(f"hoof_sand{i}", lp(thud, 600) * 0.7 + bp(grains, 4000, 2000) * 1.2 + lp(noise(d), 2500) * np.exp(-t / 0.05) * 0.4, 0.65)
        crunch = np.zeros(n_(d))
        for k in rng.integers(0, n_(0.1), 90): crunch[k] += rng.uniform(-1, 1)
        save(f"hoof_snow{i}", lp(thud, 700) * 0.6 + bp(crunch, 2200, 1500) * 1.6, 0.7)
        save(f"hoof_stone{i}", verb(mix(wood(640 + 60 * i, 0.12) * 0.9, metal(2300 + 200 * i, 0.12) * 0.35, thud * 0.6), 0.2), 0.85)
    # the dark horse snorts
    d = 0.55
    t = tt(d)
    sn = vowel(noise(d), [(850, 200, 1.0), (2300, 400, 0.5)]) * (0.6 + 0.4 * np.sin(2 * np.pi * 28 * t))
    save("snort", verb(sn * np.minimum(1, t / 0.03) * np.exp(-t / 0.18), 0.2), 0.8)
    # Gharn: deep grunts when he attacks, rougher ones when he's hurt
    for i, (f0, d) in enumerate([(92, 0.32), (84, 0.38), (100, 0.28)], 1):
        save(f"gob_grunt{i}", verb(grunt(f0, d, UH), 0.12), 0.95)
    for i, (f0, d) in enumerate([(118, 0.5), (106, 0.55)], 1):
        save(f"gob_hurt{i}", verb(grunt(f0, d, AH, fry=0.8, air=0.4, push=3.2), 0.15), 0.95)
    # bow: string twang + flight, the creak of drawing, the thunk of a hit
    d = 0.5
    twang = ks(98, d, bright=0.8, decay=0.99) * 0.8
    save("arrow", mix(twang, whoosh(0.3, 1500, 4500, 0.35) * 0.6), 0.75)
    d = 0.6
    cr = np.zeros(n_(d))
    rate = np.linspace(40, 140, n_(d))
    ph = np.cumsum(rate) / SR
    cr[np.where(np.diff(np.floor(ph), prepend=0) > 0)] = 1
    save("bowdraw", bp(cr * rng.uniform(0.5, 1, n_(d)), 1300, 600) * np.sin(np.pi * tt(d) / d), 0.4)
    save("arrowhit", mix(wood(300, 0.15), impact(140, 0.5, 0.6, 0.15) * 0.6), 0.75)
    save("wheel", mix(whoosh(0.18, 600, 1600, 0.5) * 0.6, wood(1200, 0.05) * 0.6), 0.45)
    # ghosts: snickering, swooshes, a wail when they go
    for i, (f0, n) in enumerate([(380, 5), (430, 4), (340, 6)], 1):
        save(f"ghost_laugh{i}", verb(snicker(f0, n), 0.45, IR_HALL), 0.8)
    for i in (1, 2):
        d = 0.7
        t = tt(d)
        sw = whoosh(d, 300 + 100 * i, 2600, 0.6) + sweep(noise(d), [900, 1800, 1200], 0.06, ([0, d * 0.5, d], [0, 1, 2])) * np.sin(np.pi * t / d) * 0.35
        save(f"ghost_swoosh{i}", verb(sw, 0.4, IR_HALL), 0.65)
    d = 1.6
    wail = vowel(glottal([0, 0.3, d], [520, 480, 150], d, jitter=0.03), OO) * np.exp(-tt(d) / 0.7)
    save("ghost_die", verb(wail + whoosh(d, 200, 1800, 0.5) * 0.4, 0.5, IR_HALL), 0.8)
    # dungeon gear
    save("lever", verb(mix(metal(310, 0.5) * 0.7, impact(90, 0.5, 0.8, 0.4), bp(noise(0.4), 700, 300) * np.exp(-tt(0.4) / 0.1) * 0.4), 0.25), 0.85)
    save("switch", verb(mix(bell(1318, 1.0, 0.6), bell(1976, 0.8, 0.5) * 0.5), 0.35), 0.7)
    d = 2.0
    grind = bp(noise(d), 420, 200) * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * tt(d))) * np.sin(np.pi * tt(d) / d) ** 0.5
    save("door", verb(lp(brown(d), 150) * 0.8 + grind * 0.7 + pad(np.concatenate([np.zeros(n_(1.75)), impact(60, 0.3, 1.2, 0.25)]), d)[:n_(d)], 0.35, IR_HALL), 0.9)
    jingle = np.zeros(n_(1.6))
    for i, f in enumerate([784, 988, 1175, 1568]): at(jingle, mix(ks(f, 1.0, 0.7, 0.997) * 0.5, bell(f * 2, 0.6, 0.3) * 0.2), 0.25 + i * 0.09)
    save("chest", verb(mix(wood(180, 0.3) * 0.8, jingle), 0.35), 0.75)
    save("key", verb(mix(metal(2600, 0.3) * 0.5, metal(3100, 0.25) * 0.4), 0.25), 0.55)
    save("unlock", verb(pad(wood(900, 0.08), 0.4) + pad(np.concatenate([np.zeros(n_(0.1)), metal(1400, 0.3)]), 0.4) * 0.5 + pad(impact(200, 0.6, 0.4, 0.2), 0.4) * 0.6, 0.2), 0.7)
    save("target", verb(mix(membrane(180, 0.3, 0.4, 0.4) * 0.6, bell(1568, 0.8, 0.5) * 0.6), 0.3), 0.75)
    torch = whoosh(0.5, 150, 900, 0.6)
    for k in rng.integers(n_(0.1), n_(0.5), 30): torch[k] += rng.uniform(-0.6, 0.6)
    save("torch", torch, 0.7)
    fan = np.zeros(n_(1.8))
    for i, m in enumerate([60, 64, 67, 72, 76]): at(fan, ks(440 * 2 ** ((m - 69) / 12), 1.4, 0.7, 0.997) * 0.5, i * 0.1)
    save("puzzle", verb(fan, 0.4, IR_HALL), 0.75)


# ---------------------------------------------------------------- music
def midi(m): return 440.0 * 2 ** ((m - 69) / 12)


def lute(m, d): return ks(midi(m), d + 0.6, bright=0.75, decay=0.996) * 0.5
def harp(m, d): return ks(midi(m), d + 1.2, bright=0.5, decay=0.998) * 0.32
def bass(m, d): return lp(ks(midi(m), d + 0.8, bright=0.35, decay=0.997), 900) * 0.7
def cello(m, d): return lp(ks(midi(m), d + 0.4, bright=0.3, decay=0.993), 1200) * 0.6


def shaker(): return hp(noise(0.06), 4000) * np.exp(-tt(0.06) / 0.015) * 0.12
def tap(): return bp(noise(0.08), 1800, 900) * np.exp(-tt(0.08) / 0.02) * 0.25


def song(bpm, beats, parts, tail=0.0, wet=0.3, hall=False):
    beat = 60 / bpm
    total = beats * beat
    buf = np.zeros(n_(total + 4))
    for fn in parts: fn(buf, beat)
    buf = verb(buf, wet, IR_HALL if hall else IR_SMALL)
    # loop: fold the reverb tail back onto the start
    L = n_(total)
    out = buf[:L].copy()
    tailbuf = buf[L:L + n_(3)]
    out[:len(tailbuf)] += tailbuf
    return out


# ---------------------------------------------------------------- seamless loops (the score from 2026-11-21 on)
# A piece is one period of the music playing forever. Its parts write as if it started at 0 and may run past the end:
# whatever overruns (a held note, a ringing bell) wraps onto the start, and the reverb runs over two periods with the
# second kept, so the seam is the steady state, the end's echo already sounding under the first bar. Beds that fill
# the whole loop (wind, rain, a drone) are periodic by construction: noise drawn on the loop's own harmonics, tones
# tuned to a whole number of cycles per loop, every sweep and swell a whole number of turns. And each file begins on
# its end: the loop's last bars play once before bar 1 (loops.json holds where the loop starts), so the way in is
# the same turn as the way round.
LOOPS = {}


def piece(bpm, beats, parts, wet=0.3, hall=False, pre=8):
    b = 60 / bpm
    L = n_(beats * b)
    piece.L = L
    buf = np.zeros(L + n_(12))
    for fn in parts: fn(buf, b)
    dry = buf[:L].copy()
    for k in range(L, len(buf), L):
        seg = buf[k:k + L]
        dry[:len(seg)] += seg
    y = verb(np.concatenate([dry, dry]), wet, IR_HALL if hall else IR_SMALL)
    loop = y[L:2 * L]
    P = n_(pre * b)
    piece.pre = P
    out = np.concatenate([loop[L - P:], loop])
    out[:n_(0.05)] *= np.linspace(0, 1, n_(0.05))
    return out


def cfilt(x, resp):
    """a filter that treats x as one period of a loop (circular), so the result loops too"""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * resp(f), len(x))


def clp(x, fc, o=2): return cfilt(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * o)))
def chp(x, fc, o=2): return cfilt(x, lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * o)))
def cbp(x, f0, bw): return cfilt(x, lambda f: np.exp(-0.5 * ((f - f0) / bw) ** 2))


def loop_noise(L):
    """white noise exactly L samples long that repeats without a seam (random phases on the loop's harmonics)"""
    k = L // 2 + 1
    X = rng.standard_normal(k) + 1j * rng.standard_normal(k)
    X[0] = 0
    x = np.fft.irfft(X, L)
    return x / (x.std() + 1e-9) * 0.577   # the level of uniform noise


def turns(L, *spec):
    """a slow wave over the loop made of whole turns: spec = (cycles, depth, phase) ..."""
    ph = 2 * np.pi * np.arange(L) / L
    return sum(dp * np.sin(c * ph + p0) for c, dp, p0 in spec)


def loop_sweep(x, centers, rel_bw, pos):
    """sweep() for a loop: circular band-passes crossfaded along pos (0..K-1)"""
    out = np.zeros(len(x))
    for k, c in enumerate(centers):
        out += cbp(x, c, c * rel_bw) * np.clip(1 - np.abs(pos - k), 0, 1)
    return out


def loop_drone(ms, L, partials=6):
    """the string pad held forever: detuned saws, each tuned to a whole number of cycles per loop (a shift of at most
    1 / 2L Hz, far under hearing), low-passed in a circle, so the loop's end is its start"""
    T = L / SR
    t = np.arange(L) / SR
    out = np.zeros(L)
    for m in ms:
        for det in (-0.08, 0.0, 0.07):
            f = max(1, round(midi(m + det) * T)) / T
            out += sum(np.sin(2 * np.pi * k * f * t) / k for k in range(1, partials + 1))
    return clp(out, 2200) * 0.06


def overworld():
    chords = [[50, 53, 57], [48, 52, 55], [46, 50, 53], [48, 52, 55], [50, 53, 57], [41, 45, 48], [48, 52, 55], [50, 53, 57]] * 2
    mel = [(74, 1), (77, .5), (81, .5), (79, 1), (77, 1), (76, 1.5), (74, .5), (72, 1), (76, 1),
           (74, 1), (77, 1), (70, .5), (72, .5), (74, 1), (72, 2), (76, 1), (79, 1),
           (81, 1), (79, .5), (77, .5), (76, 1), (74, 1), (72, 1), (77, 1), (81, 1.5), (79, .5),
           (79, 1), (76, 1), (72, 1), (76, .5), (79, .5), (74, 3), (None, 1)]

    def melody(buf, b):
        t = 0
        for rep in range(2):
            for m, d in mel:
                if m: at(buf, lute(m + (12 if rep and d >= 1 and m < 76 else 0), d * b), t, 0.9)
                t += d * b

    def harpline(buf, b):
        for bar, ch in enumerate(chords):
            pat = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 24, ch[2] + 12]
            for i, m in enumerate(pat): at(buf, harp(m, b * 0.5), (bar * 4 + i * 0.5) * b, 0.8)

    def bassline(buf, b):
        for bar, ch in enumerate(chords):
            at(buf, bass(ch[0] - 12, b * 2), bar * 4 * b, 1)
            at(buf, bass(ch[0] - 12 + (7 if bar % 2 else 0), b * 2), (bar * 4 + 2) * b, 0.8)

    def drums(buf, b):
        for bar in range(16):
            at(buf, membrane(70, 0.6, 0.6, 0.35), bar * 4 * b, 0.55)
            at(buf, membrane(90, 0.4, 0.4, 0.3), (bar * 4 + 2) * b, 0.3)
            for i in range(8):
                if i % 2: at(buf, tap(), (bar * 4 + i * 0.5) * b, 0.7)
            for i in range(16): at(buf, shaker(), (bar * 4 + i * 0.25) * b, 0.6 + 0.4 * (i % 2 == 0))
        for bar in (0, 8): at(buf, bell(587, 3.0, 1.2) * 0.25, bar * 4 * b)

    return song(100, 64, [melody, harpline, bassline, drums])


def boss_theme():
    roots = [40, 40, 45, 47] * 4
    riff = [0, 0, 1, 0, 0, 3, 1, 0]

    def ostinato(buf, b):
        for bar, r in enumerate(roots):
            for i, s in enumerate(riff): at(buf, cello(r + s, b * 0.5), (bar * 4 + i * 0.5) * b, 0.9)

    def taiko(buf, b):
        for bar in range(16):
            at(buf, membrane(55, 0.9, 0.8, 0.5), bar * 4 * b, 1.0)
            at(buf, membrane(62, 0.7, 0.7, 0.45), (bar * 4 + 2) * b, 0.8)
            at(buf, metal(620, 0.3) * 0.18, (bar * 4 + 1) * b)
            at(buf, metal(660, 0.3) * 0.18, (bar * 4 + 3) * b)
            if bar % 4 == 3:
                for i in range(4): at(buf, membrane(80 + i * 6, 0.3, 0.5, 0.5), (bar * 4 + 3 + i * 0.25) * b, 0.6)
        for bar in (0, 8): at(buf, bell(165, 3.5, 1.5) * 0.4, bar * 4 * b)

    mel = [(76, 1), (77, .5), (76, .5), (74, 1), (71, 1), (72, .75), (71, .25), (69, 1), (71, 2),
           (76, .5), (79, .5), (77, 1), (76, 1), (74, 1), (76, 3), (None, 1)]

    def lead(buf, b):
        t = 4 * 4 * b
        for rep in range(3):
            for m, d in mel:
                if m: at(buf, lute(m, d * b) * 0.9, t)
                t += d * b

    return song(140, 64, [ostinato, taiko, lead], wet=0.25)


def storm_theme():
    def tolls(buf, b):
        for bar in range(0, 12, 2): at(buf, bell(110, 6.0, 2.5) * 0.55, bar * 4 * b)
        for bar in (3, 7, 11):
            for i in range(10): at(buf, membrane(58, 0.5, 0.3, 0.2) * (0.15 + i * 0.03), (bar * 4 + i * 0.2) * b)

    def plucks(buf, b):
        seq = [45, 52, 48, 47, 45, 52, 53, 52, 45, 48, 47, 44]
        for i, m in enumerate(seq): at(buf, bass(m, b * 3) * 0.6, i * 4 * b + b)
        for bar in (2, 6, 10): at(buf, harp(76, b * 3) * 0.5, (bar * 4 + 2.5) * b)

    def windbed(buf, b):
        d = len(buf) / SR
        w = sweep(rng.uniform(-1, 1, len(buf)), [200, 330, 520], 0.4, (np.linspace(0, d, 9), 1 + np.sin(np.linspace(0, 7, 9))))
        buf += w * 0.08

    return song(70, 48, [tolls, plucks, windbed], wet=0.45, hall=True)


def keep_theme():
    """Gharn's keep: D minor, slow; cello and bass walking down, a harp turning over, a far bell."""
    def low(buf, b):
        line = [50, 48, 46, 45, 50, 48, 46, 49]
        for i, m in enumerate(line):
            at(buf, cello(m, b * 7.5) * 0.55, i * 8 * b)
            at(buf, bass(m - 12, b * 7.5) * 0.5, i * 8 * b)

    def harpline(buf, b):
        arps = [[62, 65, 69, 74], [60, 65, 69, 72], [58, 62, 65, 70], [57, 61, 64, 69]]
        for bar in range(16):
            ch = arps[(bar // 2) % 4]
            for k, m in enumerate(ch + ch[-2:0:-1]):
                if (bar + k) % 7 == 6: continue
                at(buf, harp(m, b * 1.5) * (0.32 if k == 0 else 0.22), (bar * 4 + k * 0.66) * b)

    def bells(buf, b):
        for bar in (3, 11): at(buf, bell(147, 5.0, 2.5) * 0.35, bar * 4 * b)
        for bar in (7, 15): at(buf, bell(220, 4.0, 2.0) * 0.25, bar * 4 * b + 2 * b)

    def drips(buf, b):
        for k in rng.integers(0, len(buf) - n_(0.3), 24):
            at(buf, bell(rng.uniform(1800, 2600), 0.25, 0.15) * 0.05, k / SR)

    return song(76, 64, [low, harpline, bells, drips], wet=0.5, hall=True)


def passa_bank():
    """2026-11-20 notes: hums for charges, quick fresh draw / sheathe (the old draw becomes the rock hit), an arrow
    without the low twang, fire arrows that hum and roar away, boots swapping, a jar breaking, the night light"""
    import shutil
    old = os.path.join(OUT, "draw.ogg")
    if not os.path.exists(os.path.join(OUT, "rockhit.ogg")):
        shutil.copy(old, os.path.join(OUT, "rockhit.ogg"))       # the old draw scrape: a blade off stone
    # draw: a quick bright slide out of the scabbard and a small catch; sheathe: the slide back and a soft clack
    d = 0.17
    t = tt(d)
    slide = bp(noise(d), 5200, 1800) * np.sin(np.pi * t / d) ** 0.7 * (0.7 + 0.3 * rng.uniform(0, 1, n_(d)))
    x = np.zeros(n_(0.26))
    at(x, slide, 0.0)
    at(x, metal(2900, 0.08) * 0.35, 0.15)
    save("draw", verb(x, 0.12), 0.6)
    x = np.zeros(n_(0.28))
    at(x, slide[::-1] * 0.9, 0.0)
    at(x, wood(420, 0.08) * 0.7 + impact(180, 0.25, 0.35, 0.08) * 0.4, 0.16)
    save("sheathe", verb(x, 0.1), 0.55)
    # charging: a low hum swelling, air drawn in under it; full: the hum blooms into a fifth and an octave
    d = 0.9
    x = hum(midi(45), d, 0.35, 0.6) * 0.55 + lp(noise(d), 900) * np.sin(np.pi * tt(d) / d) * 0.12
    save("charge", verb(x, 0.25), 0.55)
    d = 0.8
    x = np.zeros(n_(d))
    for k, m in enumerate([45, 52, 57]):
        at(x, hum(midi(m), d - k * 0.05, 0.03, 0.35) * (0.5 - k * 0.1), k * 0.02)
    x += lp(noise(d), 1400) * np.exp(-tt(d) / 0.08) * 0.25
    save("charged", verb(x, 0.3), 0.6)
    # the arrow: just the flight (no low twang), a tiny string snap at the front
    d = 0.32
    snap = hp(noise(0.03), 3000) * np.exp(-tt(0.03) / 0.004)
    x = np.zeros(n_(d))
    at(x, snap * 0.5, 0.0)
    at(x, whoosh(0.3, 1500, 4500, 0.35), 0.0)
    save("arrow", x, 0.7)
    # a lit arrow on the string: a hum with fire crackling in it
    d = 1.1
    t = tt(d)
    cr = np.zeros(n_(d))
    for k in rng.integers(0, n_(d) - 200, 90):
        cr[k] += rng.uniform(-1, 1)
    cr = bp(cr, 2200, 1400) * 2.0
    roar = bp(noise(d), 420, 260) * (0.7 + 0.3 * np.sin(2 * np.pi * 7 * t))
    x = hum(midi(50), d, 0.15, 0.7) * 0.45 + roar * 0.35 * np.minimum(1, t / 0.2) + cr * 0.25
    save("firehum", verb(x, 0.25), 0.6)
    # a fire arrow away: a flaming whoosh that roars off and falls away with the distance
    d = 1.3
    t = tt(d)
    body = sweep(noise(d), [900, 650, 420, 260], 0.5, ([0, 0.15, 0.5, d], [0, 1, 2, 3]))
    env = np.minimum(1, t / 0.03) * np.exp(-t / 0.32)
    cr = np.zeros(n_(d))
    for k in rng.integers(0, n_(0.8), 70):
        cr[k] += rng.uniform(-1, 1) * (1 - k / n_(0.8))
    cr = bp(cr, 2600, 1500) * 2.2
    x = body * env * 1.1 + pad(whoosh(0.35, 700, 2600, 0.45), d) * 0.7 + cr * np.exp(-t / 0.4) * 0.35
    save("firearrow", verb(lp(x, 4200), 0.2), 0.75)
    # boots: float boots on = a shuffle and a gold hum; plain boots = two steel-toed steps
    x = np.zeros(n_(0.5))
    for k in range(3):
        at(x, lp(noise(0.06), 900) * np.exp(-tt(0.06) / 0.02) * 0.6, k * 0.07)
    at(x, hum(midi(62), 0.4, 0.03, 0.15) * 0.4, 0.1)
    at(x, bell(midi(86), 0.3, 0.2) * 0.06, 0.14)
    save("bootson", verb(x, 0.25), 0.55)
    x = np.zeros(n_(0.42))
    for k, f in enumerate([1900, 2250]):
        at(x, impact(110, 0.4, 0.6, 0.12) * 0.5 + metal(f, 0.12) * 0.35, k * 0.16)
    save("bootsoff", verb(x, 0.12), 0.6)
    # a jar smashing on stone
    d = 0.7
    x = np.zeros(n_(d))
    at(x, impact(150, 1.2, 0.5, 0.2) * 0.6, 0.0)
    for k in range(14):
        at(x, bell(rng.uniform(2600, 5200), 0.25, 0.12) * rng.uniform(0.05, 0.14), rng.uniform(0, 0.35))
    at(x, hp(noise(0.3), 3500) * np.exp(-tt(0.3) / 0.05) * 0.4, 0.0)
    save("jarbreak", verb(x, 0.2), 0.75)
    # the fairy light widening / dimming: a soft rising / falling shimmer
    x = np.zeros(n_(0.6))
    for k, m in enumerate([81, 86, 90, 93]):
        at(x, bell(midi(m), 0.4, 0.25) * 0.12, k * 0.05)
    save("lighton", verb(x, 0.4), 0.45)
    x = np.zeros(n_(0.6))
    for k, m in enumerate([93, 90, 86, 81]):
        at(x, bell(midi(m), 0.35, 0.2) * 0.1, k * 0.05)
    save("lightoff", verb(x, 0.4), 0.4)
    # a punch landing, and a fist cutting air
    save("punch", verb(impact(120, 0.5, 1.1, 0.18), 0.1), 0.8)


# ---------------------------------------------------------------- the score (2026-11-21)
# One theme in D Phrygian (D Eb F G A Bb C) for Hollowmere and the three lands, each land arranging it its own way:
# Hollowmere on lute, Mossgrove on flute over rolling lute, Sunscar on an oud with a drone and hand drums, Frostreach
# on bells and harp over strings. Battles in D melodic minor (D E F G A B C#) with brass. The goblins have their own
# tune (low, crude, a tritone in it). The cloud castle is the theme made imperial: Phrygian dominant (F#), brass and
# timpani. The storm after the thief: the theme's head, slow, on low brass and bells.
THEME = [(74, 1), (75, .5), (74, .5), (72, 1), (70, 1),
         (69, 1.5), (70, .5), (72, 1), (69, 1),
         (74, 1), (77, .5), (75, .5), (74, 1), (72, 1),
         (70, .75), (69, .25), (67, 1), (69, 2),
         (69, .5), (70, .5), (72, .5), (74, .5), (75, 1), (74, 1),
         (72, .5), (70, .5), (69, 1), (67, .5), (65, .5), (67, 1),
         (69, 1), (70, 1), (72, 1), (75, 1),
         (74, 3), (None, 1)]
PHRY = [[50, 53, 57], [51, 55, 58], [50, 53, 57], [48, 51, 55], [46, 50, 53], [48, 51, 55], [51, 55, 58], [50, 53, 57]]   # i bII i vii bVI vii bII i
# the loop's way round: the second time through, the chords end bVI - bII (the Phrygian cadence) so the last bar
# falls a half step into the first, and the theme's last bar turns down G F Eb D and up to Eb, which the opening D
# answers: the end of the tune is the start of its own first figure (D Eb D)
PHRY16 = PHRY + PHRY[:6] + [[46, 50, 53], [51, 55, 58]]
TURN = [(79, 1), (77, .5), (75, .5), (74, 1), (75, 1)]


def env_adsr(d, a=0.03, r=0.12, s=1.0):
    t = tt(d)
    return np.clip(t / a, 0, 1) * np.clip((d - t) / r, 0, 1) * s


def brass(m, d, bright=1.0, vib=0.006):
    """a horn: a buzzing harmonic stack whose top end opens on the attack (the 'blat'), a little vibrato once held"""
    d = max(d, 0.08)
    t = tt(d)
    f = midi(m)
    v = 1 + vib * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.18) / 0.2, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * v) / SR
    open_ = (0.35 + 0.65 * (1 - np.exp(-t / 0.05))) * bright * (1 - 0.25 * np.clip((t - 0.25) / max(d, 0.3), 0, 1))
    out = np.zeros(len(t))
    for k in range(1, 16):
        if k * f > 7000: break
        out += np.sin(k * ph) / k ** 1.1 * np.exp(-k / (1.2 + 9 * open_))
    return np.tanh(out * 1.4) * env_adsr(d, 0.035, 0.1) * 0.45


def horns(ms, d, bright=1.0):
    """a section: the notes together, a hair apart in time and tune"""
    out = np.zeros(n_(d + 0.05))
    for i, m in enumerate(ms):
        b = brass(m + 0.04 * (i - 1), d, bright)
        at(out, b, 0.006 * i, 0.8)
    return out


def flute(m, d, vib=0.012):
    d = max(d, 0.08)
    t = tt(d)
    f = midi(m)
    v = 1 + vib * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.15) / 0.2, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * v) / SR
    tone = np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    breath = bp(noise(d), f * 2, f * 0.6) * 0.15
    return (tone + breath) * env_adsr(d, 0.05, 0.12) * 0.35


def oud(m, d, slide=0.0):
    x = ks(midi(m), d + 0.5, bright=0.88, decay=0.994) * 0.5
    if slide:   # a slide into the note: the first moments a semitone under, bent up
        n = len(x); k = min(n, n_(0.06))
        x[:k] *= np.linspace(0.6, 1.0, k)
    return x


def strings(ms, d, a=0.5):
    """a soft string pad: detuned saws, low-passed, slow in and out"""
    out = np.zeros(n_(d))
    t = tt(d)
    for m in ms:
        for det in (-0.08, 0.0, 0.07):
            ph = 2 * np.pi * np.cumsum(np.full(len(t), midi(m + det))) / SR
            out += sum(np.sin(k * ph) / k for k in range(1, 7))
    out = lp(out, 2200) * np.clip(t / a, 0, 1) * np.clip((d - t) / 0.6, 0, 1)
    return out * 0.06


def theme_line(lead, beats_per, transpose=0, rep=2, gap=0, skip=lambda i: False):
    """a player for the theme with any lead voice: lead(m, dur) -> samples"""
    def part(buf, b):
        t = gap * b
        for r in range(rep):
            for i, (m, d) in enumerate(THEME[:-2] + TURN if r == rep - 1 else THEME):
                if m and not skip(i): at(buf, lead(m + transpose + (12 if r and d >= 1 and m < 72 else 0), d * b * beats_per), t, 0.9)
                t += d * b * beats_per
    return part


def chord_bed(voice, chords=PHRY, bars=16, per=1):
    def part(buf, b):
        for bar in range(bars):
            ch = chords[(bar // per) % len(chords)]
            at(buf, voice(ch, 4 * b), bar * 4 * b, 1)
    return part


def hand_drums(bars, pat=(1, 0, 0.5, 0, 1, 0.5, 0.8, 0), kick=70):
    def part(buf, b):
        for bar in range(bars):
            for i, v in enumerate(pat):
                if v >= 1: at(buf, membrane(kick, 0.5, 0.6, 0.35), (bar * 4 + i * 0.5) * b, 0.5 * v)
                elif v > 0: at(buf, tap(), (bar * 4 + i * 0.5) * b, v)
    return part


def hollowmere_theme():
    """Hollowmere: the theme on lute, harp turning over the Phrygian chords, a walking bass, light drums"""
    def harpline(buf, b):
        for bar in range(16):
            ch = PHRY16[bar]
            pat = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 24, ch[2] + 12]
            for i, m in enumerate(pat): at(buf, harp(m, b * 0.5), (bar * 4 + i * 0.5) * b, 0.75)

    def bassline(buf, b):
        for bar in range(16):
            r = PHRY16[bar][0] - 12
            at(buf, bass(r, b * 2), bar * 4 * b, 1)
            at(buf, bass(r + 7, b * 1.5), (bar * 4 + 2) * b, 0.7)
            at(buf, bass(r + 12, b * 0.5), (bar * 4 + 3.5) * b, 0.5)

    def shakers(buf, b):
        for bar in range(16):
            for i in range(16): at(buf, shaker(), (bar * 4 + i * 0.25) * b, 0.5 + 0.4 * (i % 4 == 0))

    return piece(100, 64, [theme_line(lute, 1), harpline, bassline, hand_drums(16), shakers])


def forest_theme():
    """Mossgrove: the theme on flute, the lute rolling triplets under it, soft drum, a horn call at the turn"""
    def rolls(buf, b):
        for bar in range(16):
            ch = PHRY16[bar]
            for i in range(12):
                m = [ch[0] + 12, ch[1] + 12, ch[2] + 12][i % 3] + (12 if i in (5, 11) else 0)
                at(buf, lute(m, b * 0.4) * 0.55, (bar * 4 + i / 3) * b)

    def low(buf, b):
        for bar in range(16): at(buf, bass(PHRY16[bar][0] - 12, b * 3.5), bar * 4 * b, 0.8)

    def horn(buf, b):
        for bar, hs in ((7, [62, 69]), (15, [63, 70])): at(buf, horns(hs, b * 3, 0.6), (bar * 4) * b, 0.6)

    return piece(96, 64, [theme_line(flute, 1), rolls, low, hand_drums(16, (0.8, 0, 0, 0.4, 0.6, 0, 0.4, 0), 64), horn], wet=0.35)


def dunes_theme():
    """Sunscar: the theme on an oud with slides and turns, a drone of D and A, a darbuka beat"""
    def lead(m, d):
        x = oud(m, d, slide=d >= 1)
        if d >= 1:   # a quick turn: the note above, back
            g = np.zeros(len(x) + n_(0.2))
            at(g, oud(m + 1, 0.06) * 0.5, 0.0)
            at(g, x, 0.07)
            return g
        return x

    def drone(buf, b):
        for m, gn in ((38, 0.5), (45, 0.35), (50, 0.25)):
            buf[:piece.L] += loop_drone([m], piece.L) * gn * 4

    def darbuka(buf, b):
        for bar in range(16):
            for i, v in enumerate((1, 0, 0.6, 0.4, 0, 0.6, 0.8, 0.4)):
                if v >= 1: at(buf, membrane(95, 0.25, 0.7, 0.6), (bar * 4 + i * 0.5) * b, 0.55)
                elif v > 0: at(buf, tap() * 1.3, (bar * 4 + i * 0.5) * b, v)

    def riff(buf, b):   # the oud's own little figure between phrases
        for bar in range(1, 16, 2):
            for i, m in enumerate([62, 63, 65, 63]): at(buf, oud(m, b * 0.4) * 0.35, (bar * 4 + 3 + i * 0.25) * b)

    return piece(104, 64, [theme_line(lead, 1), drone, darbuka, riff], wet=0.3)


def snow_theme():
    """Frostreach: the theme slow on bells and harp, strings under it, a far timpani"""
    def lead(m, d):
        return bell(midi(m), d + 1.2, 0.9) * 0.28 + harp(m, d) * 0.6

    def bed(buf, b):
        for bar in range(8):
            ch = PHRY16[8 + bar]
            at(buf, strings([c + 12 for c in ch], 8 * b, 1.5), bar * 8 * b, 1)

    def timp(buf, b):
        for bar in range(0, 16, 4): at(buf, membrane(58, 1.0, 0.25, 0.15), bar * 4 * b, 0.4)

    return piece(84, 64, [theme_line(lead, 2, rep=1), bed, timp], wet=0.55, hall=True)


def battle_theme():
    """battles: D melodic minor, fast. Cellos driving sixteenths, brass stabs on i - IV - V - i, a brass lead, taiko"""
    MM = [[50, 53, 57], [55, 59, 62], [57, 61, 64], [50, 53, 57]]   # Dm  G  A  Dm (the raised 6th and 7th)
    lead = [(74, .5), (73, .5), (74, 1), (76, .5), (77, .5), (76, 1),
            (74, .5), (71, .5), (73, 1), (69, 2),
            (69, .5), (71, .5), (73, .5), (74, .5), (76, 1), (77, 1),
            (79, .5), (77, .5), (76, .5), (73, .5), (74, 2)]

    def ost(buf, b):
        for bar in range(16):
            r = MM[(bar // 2) % 4][0] - 12
            for i, s in enumerate([0, 0, 7, 0, 12, 0, 7, 3 if r == 38 else 4, 0, 0, 7, 0, 12, 10 if r == 38 else 11, 7, 5]):
                at(buf, cello(r + s, b * 0.25), (bar * 4 + i * 0.25) * b, 0.8)

    def stabs(buf, b):
        for bar in range(16):
            ch = MM[(bar // 2) % 4]
            for beat in (0, 1.5, 3):
                at(buf, horns([c + 12 for c in ch], b * (0.45 if beat else 0.9), 0.9), (bar * 4 + beat) * b, 0.55)

    def brass_lead(buf, b):
        t = 8 * 4 * b
        for m, d in lead + lead:
            if m: at(buf, brass(m, d * b * 0.95, 1.0) * 1.1, t)
            t += d * b
            if t > 64 * b: break

    def taiko(buf, b):
        for bar in range(16):
            at(buf, membrane(55, 0.9, 0.8, 0.5), bar * 4 * b, 1.0)
            at(buf, membrane(62, 0.7, 0.7, 0.45), (bar * 4 + 2) * b, 0.8)
            at(buf, membrane(70, 0.4, 0.6, 0.4), (bar * 4 + 2.75) * b, 0.4)
            if bar % 4 == 3:
                for i in range(4): at(buf, membrane(80 + i * 6, 0.3, 0.5, 0.5), (bar * 4 + 3 + i * 0.25) * b, 0.6)
        for bar in (0, 8): at(buf, metal(330, 2.5) * 0.25, bar * 4 * b)

    return piece(140, 64, [ost, stabs, brass_lead, taiko], wet=0.25)


def goblin_theme():
    """the goblins' keep: their own tune. Low brass stomping D - Eb - D - Ab (a tritone), war drums in 3 + 3 + 2,
    a crude chant of grunts, a rattle of bones"""
    def tuba(buf, b):
        line = [38, 38, 39, 38, 44, 43, 39, 38]
        for bar in range(16):
            for i, m in enumerate([44, 43, 41, 39] if bar == 15 else line[(bar % 2) * 4:(bar % 2) * 4 + 4]):
                at(buf, brass(m, b * 0.9, 0.55) * 1.2, (bar * 4 + i) * b)

    def drums(buf, b):
        for bar in range(16):
            for i in (0, 1.5, 3):
                at(buf, membrane(52, 0.6, 0.7, 0.5), (bar * 4 + i) * b, 0.9)
            at(buf, membrane(66, 0.3, 0.6, 0.6), (bar * 4 + 2) * b, 0.5)
            if bar == 15:
                for i in range(4): at(buf, membrane(60 + 5 * i, 0.3, 0.6, 0.6), (bar * 4 + 3 + i * 0.25) * b, 0.45 + 0.1 * i)

    def chant(buf, b):
        for bar in range(2, 16, 2):
            for i in range(3):
                at(buf, grunt(98 + 6 * i, 0.22, UH, fry=0.5, air=0.2) * 0.35, (bar * 4 + i * 0.5) * b)

    def bones(buf, b):
        for bar in range(16):
            for i in range(8):
                if (bar * 8 + i) % 3 == 0: at(buf, wood(rng.uniform(900, 1400), 0.06) * 0.25, (bar * 4 + i * 0.5) * b)

    def sneer(buf, b):   # a reedy horn above: the goblins' little figure
        t0 = 4 * 4 * b
        for rep in (0, 8 * 4 * b):
            t = t0 + rep
            for m, d in [(62, .5), (63, .5), (68, 1), (67, .5), (63, .5), (62, 1), (None, 4)]:
                if m: at(buf, brass(m + 12, d * b * 0.9, 0.7) * 0.6, t)
                t += d * b

    return piece(92, 64, [tuba, drums, chant, bones, sneer], wet=0.4, hall=True)


def castle_theme():
    """the cloud castle: the theme made imperial. D Phrygian dominant (D Eb F# G A Bb C): a brass chorale and fanfare,
    timpani, harp running up, strings"""
    PD = [[50, 54, 57], [51, 55, 58], [50, 54, 57], [43, 46, 50], [48, 51, 55], [51, 55, 58], [50, 54, 57], [50, 54, 57]]   # I bII I iv vii bII I I
    PD16 = PD + PD[:7] + [[51, 55, 58]]   # (the last bar bII, into the I)
    fan = [(74, 1.5), (75, .5), (78, 1), (74, 1), (75, 1), (74, .5), (72, .5), (70, 2),
           (69, 1), (70, .5), (72, .5), (74, 1), (78, 1), (79, 1.5), (78, .5), (75, 1), (74, 1)]

    def chorale(buf, b):
        for bar in range(16):
            ch = PD16[bar]
            at(buf, horns([c + 12 for c in ch], 4 * b * 0.98, 0.55), bar * 4 * b, 0.45)

    def fanfare(buf, b):
        t = 0
        for rep in range(4):
            for m, d in (fan if rep < 3 else fan[:-2] + [(74, 1), (75, 1)]):
                if m: at(buf, brass(m, d * b * 0.95, 1.0) * 0.95, t)
                t += d * b
            if t >= 64 * b: break

    def timp(buf, b):
        for bar in range(16):
            r = PD16[bar][0]
            at(buf, membrane(midi(r - 12) * 0.9, 0.9, 0.15, 0.2), bar * 4 * b, 0.6)
            if bar % 2: at(buf, membrane(midi(r - 5) * 0.9, 0.5, 0.15, 0.2), (bar * 4 + 3) * b, 0.4)

    def harpruns(buf, b):
        scale = [62, 63, 66, 67, 69, 70, 72, 74]
        for bar in range(0, 16, 2):
            for k, m in enumerate(scale): at(buf, harp(m + 12, b * 0.5) * 0.5, (bar * 4 + 3 + k * 0.125) * b)

    def bed(buf, b):
        for bar in range(16): at(buf, strings(PD16[bar], 4 * b, 0.8) * 0.8, bar * 4 * b)

    return piece(88, 64, [chorale, fanfare, timp, harpruns, bed], wet=0.45, hall=True)


def storm_theme2():
    """after the thief, the keep rising: the theme's head slow on low brass, bells tolling, the wind"""
    def head(buf, b):
        t = 0
        for rep in range(3):
            for m, d in THEME[:10]:
                if m: at(buf, brass(m - 24, d * b * 0.95, 0.5) * 0.9, t)
                t += d * b
            t += 4 * b

    def tolls(buf, b):
        for bar in range(0, 12, 2): at(buf, bell(110, 6.0, 2.5) * 0.45, bar * 4 * b)

    def windbed(buf, b):
        L = piece.L
        pos = np.clip(1 + turns(L, (2, 0.7, 0), (3, 0.3, 1.0)), 0, 2)
        buf[:L] += loop_sweep(loop_noise(L), [200, 330, 520], 0.4, pos) * 0.07

    def turn(buf, b):
        t = 44 * b
        for m, d in [(70, 1), (72, 1), (75, 2)]:
            at(buf, brass(m - 24, d * b * 0.95, 0.5) * 0.9, t)
            t += d * b

    def low(buf, b):
        for bar in range(12): at(buf, strings([38, 45], 4 * b, 1.0) * 1.4, bar * 4 * b)

    return piece(70, 48, [head, tolls, windbed, low, turn], wet=0.45, hall=True)


def voice_oi():
    """Oska's shout across the square: "OI!" (the one spoken word in the game). A gruff voice: a buzzing glottal
    source, the pitch jumping up and falling off like a shout, its vowel sliding from O to I through three formants
    (filtered frame by frame and overlapped)"""
    d = 0.62
    t = tt(d)
    f0 = 128 + 42 * np.clip(t / 0.07, 0, 1) - 38 * np.clip((t - 0.2) / 0.38, 0, 1)
    jit = 1 + 0.012 * rng.standard_normal(len(t))
    ph = np.cumsum(f0 * jit) / SR
    src = ((ph % 1.0) * 2 - 1) ** 3 * 0.8 + (ph % 1.0 < 0.08) * 1.0          # a pulse-y saw: a chesty buzz
    src += hp(noise(d), 1500) * 0.12                                          # breath
    k = np.clip((t - 0.15) / 0.2, 0, 1)
    k = k * k * (3 - 2 * k)
    F = [(570 + (310 - 570) * k, 90, 1.0), (840 + (2200 - 840) * k, 110, 0.75), (2420 + (2950 - 2420) * k, 170, 0.32), (3300 + 200 * k, 250, 0.12)]
    N, H = 512, 256
    win = np.hanning(N)
    out = np.zeros(len(t) + N)
    freqs = np.fft.rfftfreq(N, 1 / SR)
    for i in range(0, len(t) - N, H):
        c = i + N // 2
        X = np.fft.rfft(src[i:i + N] * win)
        G = np.zeros(len(freqs))
        for fc, bw, g in F:
            G += g * np.exp(-0.5 * ((freqs - fc[c]) / bw) ** 2)
        out[i:i + N] += np.fft.irfft(X * G, N) * win
    out = out[:len(t)]
    env = np.clip(t / 0.025, 0, 1) * np.clip((d - t) / 0.2, 0, 1)
    x = np.tanh(out * env * 3.0)                                               # pushed: it's a shout
    return verb(x, 0.22)


def score_bank():
    for name, fn in (("music_overworld", hollowmere_theme), ("music_forest", forest_theme), ("music_dunes", dunes_theme),
                     ("music_snow", snow_theme), ("music_boss", battle_theme), ("music_keep", goblin_theme),
                     ("music_sky", castle_theme), ("music_storm", storm_theme2)):
        x = fn()
        LOOPS[name[6:]] = round(piece.pre / SR, 6)
        # the same loudness for every track (peak-normalising alone left the quiet ones 5 dB down): aim the RMS
        pk = float(np.abs(x).max() + 1e-9); rms = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
        save(name, x, min(0.97, 0.15 * pk / rms))
        print("score:", name)
    save_loops()


# ---------------------------------------------------------------- every boss its own theme; the storm in every land
# Each fight breathes the place it's in: the thief is a Greek tragedy on Hollowmere's instruments (lyre, aulos, frame
# drum, a choir of mourners, in 7/8); Barkback pumps with log drums and horn calls; the Dunemaw is doom in the sand
# (drone, oud, Phrygian dominant); Frosthorn is ice and timpani; Gharn's charge gallops; the Supper Sisters waltz; the
# throne is the goblins' tune at full cry; the Storm Wisp is a gale of brass; the Iron Shell an anvil works; Shade is the
# hero's own theme run backwards in the dark; the summit throws the hero's theme and the goblins' at each other.
OO = [(320, 80, 1.0), (800, 100, 0.45), (2400, 170, 0.12)]
EE = [(300, 80, 1.0), (2250, 140, 0.5), (3000, 200, 0.2)]


def aulos(m, d, vib=0.01):
    """the Greek double pipe: a nasal reed, two pipes a hair apart"""
    d = max(d, 0.08)
    t = tt(d)
    out = np.zeros(len(t))
    for det in (0.0, 0.06):
        f = midi(m + det)
        v = 1 + vib * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.1) / 0.15, 0, 1)
        ph = np.cumsum(f * v) / SR
        out += ((ph % 1.0) < 0.3).astype(float) - 0.3
    x = bp(out, 1300, 600) * 1.4 + bp(out, 2700, 700) * 0.5 + lp(out, 900) * 0.4
    return x * env_adsr(d, 0.03, 0.08) * 0.3


def choir(ms, d, F=AH, a=0.4):
    """mourners / monks: an 'ah' on a few voices, slow in"""
    out = np.zeros(n_(d))
    t = tt(d)
    for m in ms:
        for det in (-0.1, 0.08):
            ph = np.cumsum(midi(m + det) * (1 + 0.004 * np.sin(2 * np.pi * 5 * t + m))) / SR
            out += (ph % 1.0) * 2 - 1
    return vowel(out, F) * np.clip(t / a, 0, 1) * np.clip((d - t) / 0.4, 0, 1) * 0.05


def frame_drum(low=True):
    return membrane(85 if low else 140, 0.35 if low else 0.18, 0.6, 0.7 if low else 0.9)


def anvil(f=1400):
    return mix(metal(f, 0.9) * 0.6, impact(200, 1.2, 0.4, 0.2) * 0.5)


def at_beats(buf, b, x, beat, g=1.0):
    at(buf, x, beat * b, g)


def thief_theme():
    """the Carapace Thief: a Greek tragedy on Hollowmere's instruments. 7/8 (2 + 2 + 3), D Phrygian. The lyre turning,
    the aulos lamenting, frame drums, a choir of mourners on the downbeats, the lute strumming on the last three"""
    EB = 16 * 7   # in eighths
    prog = [[50, 53, 57], [51, 55, 58], [48, 51, 55], [50, 53, 57]]
    # the last four bars are the tragic cadence, Dm C Bb A: the aulos leans Bb onto A and the A falls home to D
    bars = [prog[(bar // 2) % 4] for bar in range(12)] + [[50, 53, 57], [48, 52, 55], [46, 50, 53], [45, 49, 52]]

    def lyre(buf, b):
        for bar in range(16):
            ch = bars[bar]
            pat = [ch[0] + 12, ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24, ch[2] + 12, ch[1] + 12]
            for i, m in enumerate(pat): at(buf, harp(m, b * 1.2) * 0.9, (bar * 7 + i) * b)

    def lament(buf, b):
        line = [(74, 3), (75, 1), (74, 2), (72, 1), (70, 4), (69, 3),
                (72, 2), (70, 2), (69, 3), (67, 4), (65, 2), (67, 1),
                (69, 3), (70, 1), (72, 2), (74, 1), (75, 4), (74, 3),
                (72, 2), (70, 2), (69, 1), (70, 2), (69, 5), (None, 2)]
        end = [(74, 3), (75, 1), (74, 2), (72, 1), (70, 4), (69, 3), (72, 2), (70, 2), (69, 3), (70, 2), (69, 5)]
        t = 7 * 4 * b
        for m, d in line + end:   # (bar 4 to the loop's end: 56 + 28 eighths)
            if m: at(buf, aulos(m, d * b * 0.95), t)
            t += d * b

    def drums(buf, b):
        for bar in range(16):
            for i, low in ((0, True), (2, False), (4, True), (5, False), (6, False)):
                at(buf, frame_drum(low), (bar * 7 + i) * b, 0.6 if low else 0.35)

    def mourners(buf, b):
        for bar in list(range(0, 12, 2)) + [12, 13, 14, 15]:
            n = 14 if bar < 12 else 7
            at(buf, choir([c + 12 for c in bars[bar]], n * b * 0.95, AH, 0.8 if bar < 12 else 0.3), bar * 7 * b, 1)

    def strums(buf, b):
        for bar in range(16):
            ch = bars[bar]
            for k, m in enumerate(ch): at(buf, lute(m + 12, b * 2) * 0.35, (bar * 7 + 4 + k * 0.08) * b)

    def low(buf, b):
        for bar in range(16): at(buf, cello(bars[bar][0] - 12, b * 6.5) * 0.6, bar * 7 * b)

    return piece(232, EB, [lyre, lament, drums, mourners, strums, low], wet=0.4, hall=True, pre=14)


def boar_theme():
    """Barkback, in Mossgrove: pumping. Log drums, a lute galloping in sixteenths, horn calls, the flute screaming
    runs. D melodic minor"""
    MM = [[50, 53, 57], [55, 59, 62], [48, 52, 55], [57, 61, 64]]

    def logs(buf, b):
        for bar in range(16):
            for i, (f, g) in enumerate([(62, 1), (0, 0), (90, 0.5), (62, 0.8), (0, 0), (62, 0.7), (90, 0.6), (110, 0.4)]):
                if f: at(buf, membrane(f, 0.4, 0.6, 0.6) + pad(wood(f * 6, 0.05), 0.4)[:n_(0.4)] * 0.4, (bar * 4 + i * 0.5) * b, g)
            if bar == 15:
                for i in range(4): at(buf, membrane(70 + 10 * i, 0.3, 0.6, 0.6), (bar * 4 + 3 + i * 0.25) * b, 0.5 + 0.12 * i)

    def gallop(buf, b):
        for bar in range(16):
            r = MM[(bar // 2) % 4][0]
            for i, s in enumerate([0, 0, 12, 0, 7, 0, 12, 7] * 2):
                at(buf, lute(r + s, b * 0.3) * 0.5, (bar * 4 + i * 0.25) * b)

    def hornsp(buf, b):
        for bar in range(0, 16, 2):
            ch = MM[(bar // 2) % 4]
            at(buf, horns([ch[0] + 12, ch[2] + 12], b * 1.4, 0.85), bar * 4 * b, 0.6)
            at(buf, horns([ch[1] + 12, ch[2] + 12], b * 0.6, 0.9), (bar * 4 + 1.5) * b, 0.45)

    def flutes(buf, b):
        run = [(74, .25), (76, .25), (77, .25), (79, .25), (81, 1), (79, .5), (77, .5), (76, 1),
               (77, .25), (76, .25), (74, .25), (73, .25), (74, 2), (None, 1)]
        t = 4 * 4 * b
        while t < 60 * b:
            for m, d in run:
                if m: at(buf, flute(m, d * b * 0.95, 0.015) * 1.1, t)
                t += d * b
            t += 2 * b

    return piece(150, 64, [logs, gallop, hornsp, flutes], wet=0.3)


def maw_theme():
    """the Dunemaw, in Sunscar: doom in the sand. A drone that never lets go, the oud trembling, a huge frame drum and
    the darbuka, low brass swelling up out of the dunes. D Phrygian dominant"""
    def drone(buf, b):
        buf[:piece.L] += loop_drone([38, 45], piece.L) * 6
        for bar in range(0, 16, 4): at(buf, choir([50, 57], 16 * b * 0.95, UH, 2.0) * 1.2, bar * 4 * b)

    def oud_trem(buf, b):
        line = [62, 63, 66, 67, 69, 67, 66, 63]
        for bar in range(16):
            m = line[bar % 8]
            for i in range(16): at(buf, oud(m + (12 if 8 <= bar < 15 else 0), b * 0.2) * (0.25 + 0.15 * (i % 4 == 0)), (bar * 4 + i * 0.25) * b)

    def big(buf, b):
        for bar in range(16):
            at(buf, membrane(45, 1.2, 0.5, 0.4), bar * 4 * b, 1.0)
            for i, v in enumerate((0, 0, 0.6, 0.4, 0, 0.6, 0.8, 0.4)):
                if v: at(buf, tap() * 1.2, (bar * 4 + i * 0.5) * b, v)
            if bar % 2: at(buf, membrane(52, 0.8, 0.5, 0.4), (bar * 4 + 2.5) * b, 0.7)

    def swells(buf, b):
        for bar in (3, 7, 11, 15):
            at(buf, horns([38, 45, 51], b * 4, 0.5) * 1.2, bar * 4 * b, 0.8)

    return piece(96, 64, [drone, oud_trem, big, swells], wet=0.4, hall=True)


def yak_theme():
    """Frosthorn, in Frostreach: ice and weight. Timpani, bells hammering an ostinato, strings shivering, brass stabs.
    D melodic minor"""
    MM = [[50, 53, 57], [45, 49, 52], [55, 59, 62], [57, 61, 64]]

    def timp(buf, b):
        for bar in range(16):
            r = MM[(bar // 2) % 4][0]
            for beat, g in ((0, 1.0), (1.5, 0.6), (2, 0.8), (3.5, 0.5)):
                at(buf, membrane(midi(r - 12) * 0.95, 0.9, 0.12, 0.25), (bar * 4 + beat) * b, g)

    def bells(buf, b):
        for bar in range(16):
            ch = MM[(bar // 2) % 4]
            for i, m in enumerate([ch[0] + 24, ch[2] + 24, ch[1] + 24, ch[2] + 24] * 2):
                at(buf, bell(midi(m), 0.5, 0.3) * 0.12, (bar * 4 + i * 0.5) * b)

    def shiver(buf, b):
        for bar in range(16):
            ch = MM[(bar // 2) % 4]
            d = 4 * b
            x = strings([c + 12 for c in ch], d, 0.2)
            x *= 0.7 + 0.3 * np.sin(2 * np.pi * 12 * tt(d))   # tremolo
            at(buf, x * 1.4, bar * 4 * b)

    def stabs(buf, b):
        for bar in range(16):
            if bar % 2 == 1:
                ch = MM[(bar // 2) % 4]
                at(buf, horns([c + 12 for c in ch], b * 0.5, 1.0), (bar * 4 + 3) * b, 0.6)
                at(buf, horns([c + 12 for c in ch], b * 1.2, 1.0), (bar * 4 + 3.5) * b, 0.7)

    return piece(132, 64, [timp, bells, shiver, stabs], wet=0.45, hall=True)


def rider_theme():
    """Gharn rides out: the gallop (da-da-DUM), goblin brass blaring the battle tune, a low choir of grunts"""
    MM = [[50, 53, 57], [51, 55, 58], [50, 53, 57], [57, 61, 64]]   # Dm Eb Dm A: the loop ends on the dominant
    lead = [(74, .5), (73, .5), (74, 1), (77, .5), (76, .5), (74, 1), (73, .5), (70, .5), (69, 2), (None, 1)]

    def gallop(buf, b):
        for bar in range(16):
            for beat in range(4):
                for k, (dt_, g) in enumerate(((0, 0.5), (0.25, 0.5), (0.5, 1.0))):
                    at(buf, membrane(58 + 8 * (k == 2), 0.3, 0.6, 0.5), (bar * 4 + beat + dt_) * b, g * 0.7)

    def blare(buf, b):
        t = 2 * 4 * b
        while t < 62 * b:
            for m, d in lead:
                if m: at(buf, horns([m - 12, m - 5], d * b * 0.92, 1.0) * 0.9, t)
                t += d * b

    def tuba(buf, b):
        for bar in range(16):
            r = MM[(bar // 2) % 4][0] - 12
            for i in range(4): at(buf, brass(r + (0, 7, 12, 7)[i], b * 0.85, 0.6) * 1.0, (bar * 4 + i) * b)

    def grunts(buf, b):
        for bar in range(1, 16, 2):
            at(buf, grunt(92, 0.25, UH, fry=0.6) * 0.4, (bar * 4 + 3) * b)

    return piece(160, 64, [gallop, blare, tuba, grunts], wet=0.3)


def ghosts_theme():
    """the Supper Sisters: a ghostly waltz in the dining hall. 3/4, D harmonic minor; a music-box harp, bells,
    a choir of 'oo', a slow string swell"""
    HM = [[50, 53, 57], [46, 50, 53], [45, 49, 52], [50, 53, 57]]
    tune = [(81, 2), (80, 1), (81, 2), (77, 1), (76, 3), (74, 3),
            (77, 2), (76, 1), (74, 2), (73, 1), (74, 6)]

    def box(buf, b):
        t = 0
        for rep in range(6):
            for m, d in (tune if rep < 5 else tune[:-1] + [(76, 3), (80, 3)]):
                at(buf, bell(midi(m), d * b + 0.6, 0.6), t, 0.16)
                at(buf, harp(m, d * b), t, 0.4)
                t += d * b

    def oompah(buf, b):
        for bar in range(48):
            ch = [45, 49, 52] if bar >= 44 else HM[(bar // 4) % 4]
            at(buf, harp(ch[0], b * 2) * 0.55, bar * 3 * b)
            for k in (1, 2): at(buf, harp(ch[1] + 12, b * 0.8) * 0.3 + harp(ch[2] + 12, b * 0.8) * 0.3, (bar * 3 + k) * b)

    def oo(buf, b):
        for bar in range(0, 48, 4):
            ch = [45, 49, 52] if bar >= 44 else HM[(bar // 4) % 4]
            at(buf, choir([c + 12 for c in ch], 12 * b * 0.95, OO, 1.5), bar * 3 * b, 1)

    return piece(132, 48 * 3, [box, oompah, oo], wet=0.55, hall=True, pre=12)


def throne_theme():
    """Gharn on his throne: the goblins' tune at full cry. The stomp faster, choir grunts on every bar, brass chords like
    an organ, timpani rolls"""
    def tuba(buf, b):
        line = [38, 38, 39, 38, 44, 43, 39, 38]
        for bar in range(16):
            ln = [44, 44, 43, 43, 41, 41, 39, 39] if bar == 15 else [m + (12 if bar >= 8 and i % 2 else 0) for i, m in enumerate(line)]
            for i in range(8): at(buf, brass(ln[i], b * 0.45, 0.7) * 1.1, (bar * 4 + i * 0.5) * b)

    def organ(buf, b):
        chords = [[50, 53, 56], [51, 55, 58], [44, 48, 51], [50, 53, 56]]
        for bar in range(16): at(buf, horns([c + 12 for c in (chords[1] if bar >= 14 else chords[(bar // 2) % 4])], 4 * b * 0.97, 0.45), bar * 4 * b, 0.5)

    def chant(buf, b):
        for bar in range(16):
            for i in range(2): at(buf, grunt(90 + 8 * i, 0.3, UH, fry=0.6) * 0.45, (bar * 4 + i * 2) * b)

    def timp(buf, b):
        for bar in range(16):
            at(buf, membrane(48, 1.0, 0.3, 0.3), bar * 4 * b, 1)
            if bar % 4 == 3:
                for i in range(8): at(buf, membrane(52, 0.3, 0.2, 0.2), (bar * 4 + 2 + i * 0.25) * b, 0.3 + i * 0.07)

    def sneer(buf, b):
        t = 4 * 4 * b
        for rep in range(3):
            for m, d in [(62, .5), (63, .5), (68, 1), (67, .5), (63, .5), (62, 1), (None, 4)]:
                if m: at(buf, brass(m + 12, d * b * 0.9, 1.0) * 0.8, t)
                t += d * b

    return piece(112, 64, [tuba, organ, chant, timp, sneer], wet=0.45, hall=True)


def wisp_theme():
    """the Storm Wisp: a gale of brass over the sky base. Phrygian dominant fanfares, harp swept like wind, the wind
    itself, timpani"""
    PD = [[50, 54, 57], [51, 55, 58], [48, 51, 55], [50, 54, 57]]

    def gale(buf, b):
        L = piece.L
        pos = np.clip(1.2 + turns(L, (3, 0.7, 0), (5, 0.35, 2.0)), 0, 2)
        buf[:L] += loop_sweep(loop_noise(L), [300, 600, 1100], 0.35, pos) * 0.11

    def ch_(bar): return PD[1] if bar >= 14 else PD[(bar // 2) % 4]

    def fan(buf, b):
        for bar in range(16):
            ch = ch_(bar)
            for beat, dd in ((0, 0.9), (1.5, 0.45), (2, 1.8)):
                at(buf, horns([c + 12 for c in ch], dd * b, 1.0), (bar * 4 + beat) * b, 0.55)

    def sweeps(buf, b):
        scale = [62, 63, 66, 67, 69, 70, 72, 74, 75, 78]
        for bar in range(16):
            for k, m in enumerate(scale if bar % 2 == 0 else scale[::-1]): at(buf, harp(m + 12, b * 0.4) * 0.4, (bar * 4 + k * 0.2) * b)

    def timp(buf, b):
        for bar in range(16): at(buf, membrane(midi(ch_(bar)[0] - 12) * 0.95, 0.8, 0.12, 0.2), bar * 4 * b, 0.8)

    return piece(128, 64, [gale, fan, sweeps, timp], wet=0.4, hall=True)


def shell_theme():
    """the Iron Shell: an anvil being worked. Hammer strokes in a mechanical rhythm, low brass grinding, metal ringing"""
    def hammers(buf, b):
        for bar in range(16):
            for i, (f, g) in enumerate([(1400, 1), (0, 0), (1700, 0.5), (1400, 0.8), (0, 0), (1200, 0.6), (1700, 0.5), (0, 0)]):
                if f: at(buf, anvil(f) * 0.6, (bar * 4 + i * 0.5) * b, g)

    def grind(buf, b):
        line = [38, 39, 38, 36, 38, 39, 41, 39]
        for bar in range(16):
            at(buf, brass(line[bar % 8], b * 3.8, 0.45) * 1.3, bar * 4 * b)

    def bellows(buf, b):
        for bar in range(16):
            d = 2 * b
            x = lp(noise(d), 500) * np.sin(np.pi * tt(d) / d) * 0.35
            at(buf, x, (bar * 4 + 2) * b)

    def drum(buf, b):
        for bar in range(16):
            at(buf, membrane(50, 0.7, 0.5, 0.4), bar * 4 * b, 0.9)
            at(buf, membrane(50, 0.7, 0.5, 0.4), (bar * 4 + 2) * b, 0.7)

    return piece(120, 64, [hammers, grind, bellows, drum], wet=0.35, hall=True)


def shade_theme():
    """Shade, the hero's dark mirror: the hero's own theme run backwards and down, on low strings and a dark choir,
    a heartbeat under it"""
    rev = [(m - 12 if m else None, d) for m, d in reversed(THEME)]

    def mirror(buf, b):
        t = 0
        for rep in range(2):
            for m, d in (rev if rep == 0 else rev[:-2] + [(62, .5), (63, 1)]):
                if m: at(buf, mix(cello(m, d * b * 1.4) * 0.8, strings([m], d * b * 1.2, 0.3) * 2.0), t)
                t += d * b

    def dark(buf, b):
        for bar in range(0, 16, 2):
            ch = PHRY16[8 + bar // 2]
            at(buf, choir([c for c in ch], 8 * b * 0.95, UH, 1.5) * 1.2, bar * 4 * b)

    def heart(buf, b):
        for bar in range(16):
            for beat in (0, 0.35, 2, 2.35):
                at(buf, membrane(48, 0.4, 0.4, 0.3), (bar * 4 + beat) * b, 0.7 if beat in (0, 2) else 0.45)

    def glints(buf, b):
        for bar in (3, 7, 11, 15): at(buf, bell(midi(87 if bar == 15 else 86), 2.0, 1.2) * 0.12, (bar * 4 + 3) * b)

    return piece(90, 64, [mirror, dark, heart, glints], wet=0.55, hall=True)


def summit_theme():
    """the summit: Gharn again, the last fight. The battle in D melodic minor at full tilt; the hero's theme on horns
    against the goblins' little figure on low brass; everything on the drums"""
    MM = [[50, 53, 57], [55, 59, 62], [57, 61, 64], [50, 53, 57]]

    def ost(buf, b):
        for bar in range(16):
            r = (57 if bar >= 14 else MM[(bar // 2) % 4][0]) - 12
            for i, s in enumerate([0, 12, 7, 12, 0, 12, 7, 10] * 2):
                at(buf, cello(r + s, b * 0.25) * 0.85, (bar * 4 + i * 0.25) * b)

    def hero(buf, b):
        t = 0
        for m, d in THEME:
            if m: at(buf, horns([m, m - 12], d * b * 0.95, 1.0) * 0.8, t)
            t += d * b
        for m, d in THEME[:-2] + [(76, 1), (73, 1), (69, 1), (73, 1)]:
            if m: at(buf, brass(m + 0, d * b * 0.95, 1.0) * 0.9, t)
            t += d * b

    def goblin(buf, b):
        for start in (8, 24, 40, 56):
            t = start * b
            for m, d in [(50, .5), (51, .5), (56, 1), (55, .5), (51, .5), (50, 1)]:
                at(buf, brass(m - 12, d * b * 0.9, 0.8) * 1.1, t)
                t += d * b

    def drums(buf, b):
        for bar in range(16):
            at(buf, membrane(55, 0.9, 0.8, 0.5), bar * 4 * b, 1.0)
            at(buf, membrane(62, 0.7, 0.7, 0.45), (bar * 4 + 2) * b, 0.8)
            for i in range(8): at(buf, tap(), (bar * 4 + i * 0.5) * b, 0.4 + 0.3 * (i % 2))
            if bar % 4 == 3:
                for i in range(8): at(buf, membrane(70 + i * 4, 0.25, 0.5, 0.5), (bar * 4 + 2 + i * 0.25) * b, 0.5)

    return piece(148, 64, [ost, hero, goblin, drums], wet=0.3)


def storm_land(kind):
    """the storm over a land (once the keep is up): the land's take on the theme, slowed and darkened, thunder rolling
    and the weather of the place (rain in the woods, a sand wind in the dunes, a blizzard on the heights)"""
    def head(buf, b):
        t = 0
        lead = {'forest': lambda m, d: flute(m - 12, d, 0.02) * 1.1, 'dunes': lambda m, d: oud(m - 12, d) * 1.2,
                'snow': lambda m, d: mix(bell(midi(m), d + 1.5, 1.2) * 0.25, harp(m - 12, d) * 0.5)}[kind]
        for rep in range(2):
            for m, d in THEME[:18]:
                if m: at(buf, lead(m, d * b * 1.6), t)
                t += d * b * 1.6
            t += 2 * b
        t = 56 * b
        for m, d in [(70, 2), (72, 2), (75, 4)]:
            at(buf, lead(m, d * b), t)
            t += d * b

    def weather(buf, b):
        L = piece.L
        if kind == 'forest':
            rain = chp(loop_noise(L), 3000) * 0.05
            drop = np.exp(-np.arange(200) / 40) * 0.08
            for k in rng.integers(0, L, 900): rain[(k + np.arange(200)) % L] += rng.uniform(-1, 1) * drop
            buf[:L] += rain
        else:
            band = [200, 330, 520] if kind == 'dunes' else [500, 900, 1600]
            pos = np.clip(1 + turns(L, (2, 0.7, 0), (3, 0.3, 1.0)), 0, 2)
            buf[:L] += loop_sweep(loop_noise(L), band, 0.4, pos) * (0.09 if kind == 'dunes' else 0.07)

    def thunder(buf, b):
        for bar in (2, 9):
            at(buf, mix(lp(noise(3.0), 300) * np.exp(-tt(3.0) / 0.9) * 0.6, membrane(40, 2.5, 0.2, 0.3) * 0.5), bar * 4 * b)

    def low(buf, b):
        for bar in range(16):
            ch = PHRY16[bar]
            at(buf, strings([ch[0], ch[0] + 7], 4 * b, 1.0) * (1.6 if kind != 'snow' else 1.2), bar * 4 * b)

    return piece(76, 64, [head, weather, thunder, low], wet=0.5, hall=True)


# ---------------------------------------------------------------- Ollo's carpet: a sitar over tabla and a tanpura drone
def jawari(x, amt=3.0):
    """the sitar's flat bridge: the string grazes it, a bright nasal buzz on top of the tone"""
    buzz = np.tanh(x * amt) - x * 0.55
    return x * 0.55 + hp(buzz, 1100) * 0.55


def sitar(m, d, slide=0.0):
    """a plucked sitar string: Karplus-Strong, the jawari buzz, a meend (a slide up into the note from `slide`
    semitones below), the sympathetic strings shimmering after it"""
    dur = d + 1.4
    x = ks(midi(m), dur, bright=0.88, decay=0.9978)
    if slide:   # the meend: read the string slower at first, gliding up to pitch
        n = len(x)
        t = np.arange(n) / SR
        r = 2 ** (-slide / 12 * np.clip(1 - t / 0.16, 0, 1))
        idx = np.cumsum(r)
        idx = idx[idx < n - 1]
        x = pad(np.interp(idx, np.arange(n), x), dur)
    y = jawari(x)
    y += hp(np.roll(y, n_(0.017)), 2600) * 0.22   # (the tarab strings ring along)
    return y * 0.42


def tanpura(m, d):
    """the drone's slow pluck: long, soft, buzzing"""
    return jawari(ks(midi(m), d + 2.5, bright=0.6, decay=0.9993), 2.0) * 0.2


def bayan(d=0.6, glide=0.6):
    """the low tabla: a booming stroke whose pitch the heel of the hand pushes up (the ge)"""
    t = tt(d)
    f = 82 * (1 + glide * (1 - np.exp(-t / 0.18)))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (d * 0.4))
    return (body + lp(noise(d), 700) * np.exp(-t / 0.02) * 0.25) * 0.8


def dayan(kind='na'):
    """the high tabla: na (a ringing rim stroke), tin (open, longer), te (a damped slap), ka (flat, dead)"""
    if kind in ('te', 'ka'):
        d = 0.07
        s = bp(noise(d), 2400 if kind == 'te' else 900, 900) * np.exp(-tt(d) / 0.012)
        return s * (0.5 if kind == 'te' else 0.6)
    d = 0.55 if kind == 'tin' else 0.32
    tone = modal(523, d, [(1, 1, 0.16), (2, 0.65, 0.12), (3, 0.45, 0.08), (4, 0.3, 0.06), (5.03, 0.18, 0.04)], 1.0 if kind == 'tin' else 0.6)
    return mix(tone * 0.33, bp(noise(0.04), 3000, 1200) * np.exp(-tt(0.04) / 0.006) * 0.3)


def ollo_theme():
    """Ollo's carpet, in Hollowmere's D with a bazaar colour (D Eb F# G A Bb C): the sitar sings phrases with slides,
    tabla runs a quick bol pattern under it, a tanpura drones, finger cymbals mark the bar"""
    P1 = [(62, .5, 0), (66, .5, 0), (67, .5, 0), (69, 1.5, 2), (70, .5, 0), (69, .5, 0), (67, .5, 0), (66, .5, 1), (63, 1, 0), (62, 2, 1)]
    P2 = [(69, .5, 0), (70, .5, 0), (72, .5, 0), (74, 1.5, 2), (72, .5, 0), (70, .5, 0), (69, 1, 1), (67, .5, 0), (66, .5, 0), (69, 2, 0)]
    P3 = [(m, .25, 0) for m in (74, 72, 70, 69) * 2] + [(70, 1, 1), (69, 1, 0)] + [(m, .25, 0) for m in (67, 66, 63, 62) * 2] + [(63, 1, 1), (62, 1, 0)]
    P4 = [(62, 1, 0), (None, .5, 0), (62, .5, 0), (63, .5, 0), (66, .5, 0), (67, 1, 1), (66, .5, 0), (63, .5, 0), (62, 3, 2)]
    song_ = [(P1, 0), (P2, 0), (P3, 0), (P4, 0), (P1, 12), (P2, 0), (P3, 12), (P4, 0)]

    def melody(buf, b):
        t = 0
        for ph, up in song_:
            for m, d, sl in ph:
                if m: at(buf, sitar(m + (up if m < 70 else 0), d * b, sl), t * b, 1.0)
                t += d

    # the bols, one bar in sixteenths: dha te na te | dhin na ge na | dha te te na | dhin ge na ka
    BOL = ['dha', 'te', 'na', 'te', 'dhin', 'na', 'ge', 'na', 'dha', 'te', 'te', 'na', 'dhin', 'ge', 'na', 'ka']

    def tabla(buf, b):
        for bar in range(16):
            for i, bol in enumerate(BOL):
                t0 = (bar * 4 + i * 0.25) * b
                if bol in ('dha', 'dhin', 'ge'): at(buf, bayan(0.6, 0.7 if bol == 'ge' else 0.4), t0, 0.9 if bol != 'ge' else 0.7)
                if bol in ('dha', 'na'): at(buf, dayan('na'), t0, 0.9)
                elif bol in ('dhin',): at(buf, dayan('tin'), t0, 0.85)
                elif bol in ('te', 'ka'): at(buf, dayan(bol), t0, 0.8)
            if bar % 4 == 3:   # a tihai-ish flourish into the next phrase
                for k in range(3): at(buf, dayan('na'), (bar * 4 + 3 + k / 3) * b, 0.6)

    def drone(buf, b):
        for bar in range(16):
            for i, m in enumerate((45, 50, 50, 38)):   # Pa Sa Sa Sa, the tanpura's cycle
                at(buf, tanpura(m, b), (bar * 4 + i) * b, 0.9)
        at(buf, loop_drone([38, 45], piece.L, 4) * 0.5, 0)

    def cymbals(buf, b):
        for bar in range(16):
            at(buf, bell(1760, 1.2, 0.5) * 0.12, bar * 4 * b)
            at(buf, bell(1760, 0.6, 0.3) * 0.07, (bar * 4 + 2) * b)

    return piece(104, 64, [melody, tabla, drone, cymbals], wet=0.28)


def race_theme(kind):
    """The island race: Ollo's tune (his carpet's phrases) at a gallop, dressed for the land you ride through. 'grove':
    a flute on the tune, lute rolling under it, hunting horns at the turns, hand drums on a hoofbeat. 'snow': bells
    and harp on the tune, a string bed, sleigh bells shaking, timpani on the hoofbeat"""
    P1 = [(62, .5, 0), (66, .5, 0), (67, .5, 0), (69, 1.5, 2), (70, .5, 0), (69, .5, 0), (67, .5, 0), (66, .5, 1), (63, 1, 0), (62, 2, 1)]
    P2 = [(69, .5, 0), (70, .5, 0), (72, .5, 0), (74, 1.5, 2), (72, .5, 0), (70, .5, 0), (69, 1, 1), (67, .5, 0), (66, .5, 0), (69, 2, 0)]
    P3 = [(m, .25, 0) for m in (74, 72, 70, 69) * 2] + [(70, 1, 1), (69, 1, 0)] + [(m, .25, 0) for m in (67, 66, 63, 62) * 2] + [(63, 1, 1), (62, 1, 0)]
    P4 = [(62, 1, 0), (None, .5, 0), (62, .5, 0), (63, .5, 0), (66, .5, 0), (67, 1, 1), (66, .5, 0), (63, .5, 0), (62, 3, 2)]
    song_ = [(P1, 0), (P2, 0), (P3, 0), (P4, 0), (P1, 12), (P2, 0), (P3, 12), (P4, 0)]
    # the harmony under each two-beat step: D, Eb, D, C, D, Bb, A, D (the bazaar colour, kept)
    ROOTS = [50, 51, 50, 48, 50, 46, 45, 50]
    grove = kind == 'grove'

    def lead(m, d):
        if grove: return flute(m + 12, d) * 0.55
        return mix(bell(midi(m + 12), d + 0.9, 0.9) * 0.24, harp(m + 12, d) * 0.5)

    def melody(buf, b):
        t = 0
        for ph, up in song_:
            for m, d, sl in ph:
                if m: at(buf, lead(m + (up if m < 70 else 0), d * b), t * b, 1.0)
                t += d

    def gallop(buf, b):   # da-da-DUM, every beat: the hooves
        for beat in range(64):
            for off, g in ((0, 0.55), (1 / 3, 0.45), (2 / 3, 1.0)):
                t0 = (beat + off) * b
                if grove: at(buf, membrane(92 if g > 0.9 else 130, 0.22, 0.5, 0.3), t0, 0.45 * g)
                else: at(buf, membrane(58 if g > 0.9 else 78, 0.4, 0.3, 0.2), t0, 0.4 * g)

    def under(buf, b):
        for k in range(32):
            r0 = ROOTS[k % 8]
            if grove:
                for i in range(6): at(buf, lute(r0 + 12 + (0, 7, 12, 7, 0, 12)[i], b * 0.4) * 0.4, (k * 2 + i / 3) * b)
                at(buf, bass(r0 - 12, b * 1.8), k * 2 * b, 0.7)
            elif k % 2 == 0: at(buf, strings([r0 + 12, r0 + 16 if r0 in (50, 45) else r0 + 15, r0 + 19], 4 * b, 0.6), k * 2 * b, 0.9)

    def colour(buf, b):
        if grove:
            for bar, hs in ((7, [62, 69]), (15, [62, 69])): at(buf, horns(hs, b * 3, 0.7), (bar * 4) * b, 0.55)
        else:
            for beat in range(64):   # sleigh bells, on the off-beats
                at(buf, hp(noise(0.12), 5000) * np.exp(-tt(0.12) / 0.04) * 0.3, (beat + 0.5) * b)
                if beat % 4 == 0: at(buf, bell(2093, 0.5, 0.4) * 0.08, beat * b)

    return piece(138, 64, [melody, gallop, under, colour], wet=0.3 if grove else 0.45, hall=not grove)


def score2_bank():
    for name, fn in (("music_thief", thief_theme), ("music_boar", boar_theme), ("music_maw", maw_theme), ("music_yak", yak_theme),
                     ("music_rider", rider_theme), ("music_ghosts", ghosts_theme), ("music_throne", throne_theme),
                     ("music_wisp", wisp_theme), ("music_shell", shell_theme), ("music_shade", shade_theme), ("music_summit", summit_theme),
                     ("music_storm_forest", lambda: storm_land('forest')), ("music_storm_dunes", lambda: storm_land('dunes')),
                     ("music_storm_snow", lambda: storm_land("snow")), ("music_ollo", ollo_theme)):
        x = fn()
        LOOPS[name[6:]] = round(piece.pre / SR, 6)
        pk = float(np.abs(x).max() + 1e-9); rms = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
        save(name, x, min(0.97, 0.15 * pk / rms))
        print("score2:", name, round(len(x) / SR, 1), "s")
    save_loops()


def save_loops():
    """loops.json: where each music file's loop starts (after the bars of its end it opens with), in seconds"""
    p = os.path.join(OUT, "loops.json")
    have = json.load(open(p)) if os.path.exists(p) else {}
    have.update(LOOPS)
    with open(p, "w") as fp: json.dump(have, fp, indent=1, sort_keys=True)



def events_bank():
    """The tournament and the race: fired clay struck by an arrow (a dull thunk with a short ceramic ring), clay
    shattering (the crack, then shards skittering), a crowd cheering, a horn for the start, a short fanfare"""
    d = 0.5
    hit = np.zeros(n_(d))
    at(hit, impact(150, 0.9, 1.1, 0.3) * 0.8, 0.0)
    at(hit, modal(1320, 0.35, [(1, 1, 0.05), (2.41, 0.55, 0.03), (3.9, 0.3, 0.02)]) * 0.45, 0.0)   # the clay rings
    save("clayhit", verb(hit, 0.15), 0.8)
    d = 1.1
    brk = np.zeros(n_(d))
    at(brk, impact(120, 1.6, 1.2, 0.35) * 0.9, 0.0)
    for k in range(14):                                                                  # shards
        f = rng.uniform(1700, 4200)
        at(brk, modal(f, 0.12, [(1, 1, 0.02), (1.7, 0.5, 0.012)]) * rng.uniform(0.15, 0.35), 0.05 + rng.uniform(0, 0.6))
    at(brk, lp(noise(0.6), 2500) * np.exp(-tt(0.6) / 0.15) * 0.4, 0.04)                  # the dusty crumble
    save("claybreak", verb(brk, 0.2), 0.85)
    d = 2.6
    crowd = np.zeros(n_(d))
    for k in range(18):                                                                  # many voices, each a shaped "hey"
        f0 = rng.uniform(140, 320); dd = rng.uniform(0.6, 1.6)
        v = bp(noise(dd), f0 * rng.uniform(2.5, 4.5), f0) * np.sin(np.pi * np.clip(tt(dd) / dd, 0, 1)) ** 0.7
        at(crowd, v * rng.uniform(0.3, 0.7), rng.uniform(0, 0.8))
    at(crowd, bp(noise(d), 1200, 900) * np.sin(np.pi * tt(d) / d) * 0.35, 0.0)          # the roar under it
    for k in range(10):                                                                  # claps
        at(crowd, hp(noise(0.03), 1500) * np.exp(-tt(0.03) / 0.008) * 0.4, rng.uniform(0.2, 2.2))
    save("crowd", verb(crowd, 0.3), 0.8)
    d = 1.8
    t = tt(d)
    f = 196 * (1 + 0.02 * np.minimum(1, t / 0.08))
    ph = 2 * np.pi * np.cumsum(f) / SR
    buzz = sum(np.sin(ph * h) / h ** 0.8 for h in range(1, 12))
    e = np.minimum(1, t / 0.06) * np.exp(-np.maximum(0, t - 1.2) / 0.15)
    save("horn", verb(lp(buzz * e, 2200), 0.3), 0.8)
    d = 1.6
    fan = np.zeros(n_(d))
    for k, (m, t0) in enumerate([(72, 0.0), (76, 0.14), (79, 0.28), (84, 0.42)]):
        f = 440.0 * 2 ** ((m - 69) / 12)
        at(fan, modal(f, 1.1 if k == 3 else 0.4, [(1, 1, 0.4), (2, 0.5, 0.3), (3, 0.3, 0.2)]) * 0.5, t0)
    save("fanfare", verb(fan, 0.3), 0.8)

def cork_bank():
    """A cork popped out of Ollo's potion jar: a squeak as it twists, the hollow pop, a little fizz"""
    d = 0.5
    c = np.zeros(n_(d))
    at(c, bp(noise(0.03), 3200, 1500) * np.sin(np.pi * tt(0.03) / 0.03) * 0.15, 0.0)     # the squeak
    t = tt(0.07)
    f = 900 * np.exp(-t / 0.025) + 380
    at(c, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.02) * 0.9, 0.03)          # the hollow pop
    at(c, hp(noise(0.012), 2000) * np.exp(-tt(0.012) / 0.003) * 0.6, 0.03)              # its click
    at(c, hp(noise(0.35), 3500) * np.exp(-tt(0.35) / 0.1) * 0.12, 0.05)                 # the fizz
    save("cork", verb(c, 0.1), 0.8)


if __name__ == "__main__":
    if "cork" in sys.argv:   # the potion jar's cork
        cork_bank()
        raise SystemExit
    if "race" in sys.argv:   # the island race: Ollo's tune at a gallop, for the snow and the grove
        for kind in ("snow", "grove"):
            x = race_theme(kind)
            LOOPS["race_" + kind] = round(piece.pre / SR, 6)
            pk = float(np.abs(x).max() + 1e-9); rms = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
            save("music_race_" + kind, x, min(0.97, 0.15 * pk / rms))
        save_loops()
        raise SystemExit
    if "events" in sys.argv:
        events_bank()
        raise SystemExit
    if "score2" in sys.argv:
        score2_bank()
        raise SystemExit
    if "ollo" in sys.argv:   # Ollo's carpet: sitar, tabla, tanpura
        x = ollo_theme()
        LOOPS["ollo"] = round(piece.pre / SR, 6)
        pk = float(np.abs(x).max() + 1e-9); rms = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
        save("music_ollo", x, min(0.97, 0.15 * pk / rms))
        save_loops()
        raise SystemExit
    if "score" in sys.argv:
        score_bank()
        raise SystemExit
    if "oi" in sys.argv:
        save("oi", voice_oi(), 0.85)
        raise SystemExit
    if "passa" in sys.argv:
        passa_bank()
        raise SystemExit
    if "new" in sys.argv:   # just the second bank (story, bow, horse, goblin, ghosts, dungeon)
        bank2()
        raise SystemExit
    if "legend" in sys.argv:
        legend_bank()
        raise SystemExit
    if "chain" in sys.argv:
        chain_bank()
        raise SystemExit
    if "keep" in sys.argv:
        save("music_keep", keep_theme(), 0.8)
        raise SystemExit
    if "swings" in sys.argv:
        swing_bank()
        raise SystemExit
    if "shop" in sys.argv:
        shop_bank()
        raise SystemExit
    if "grotto" in sys.argv:
        grotto_bank()
        raise SystemExit
    if "magic" in sys.argv:
        magic_bank()
        raise SystemExit
    if "sky" in sys.argv:
        sky_bank()
        save("music_sky", sky_theme(), 0.8)
        raise SystemExit
    sfx_bank()
    bank2()
    legend_bank()
    chain_bank()
    sky_bank()
    shop_bank()
    grotto_bank()
    magic_bank()
    score_bank()   # (the 2026-11-21 score; the first tracks are kept as overworld(), boss_theme() ... above)
    score2_bank()   # (every boss its own theme, the storm in every land)
    print("audio:", sorted(f for f in os.listdir(OUT) if f.endswith(".ogg")))
