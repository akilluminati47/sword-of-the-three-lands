"""Measure every music loop's seam: the jump in loudness and tone from the last moment to the first.
python tools_seams.py [names...]   (reads game/assets/audio/music_*.ogg)"""
import glob, json, os, subprocess, sys
import numpy as np

SR = 44100


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float64) / 32768


def db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)


def bands(x):
    s = np.abs(np.fft.rfft(x * np.hanning(len(x))))
    f = np.fft.rfftfreq(len(x), 1 / SR)
    edges = [40, 150, 400, 1000, 2500, 6000, 16000]
    return np.array([20 * np.log10(s[(f >= a) & (f < b)].mean() + 1e-9) for a, b in zip(edges, edges[1:])])


def seam(x, P=0):
    """the loop runs x[P:] round and round: the seam is the file's end into x[P]"""
    w = int(0.25 * SR)
    end, start = x[-w:], x[P:P + w]
    x = np.concatenate([x[P:], x[P:P + w]])
    loud = db(start) - db(end)
    tone = float(np.abs(bands(start) - bands(end)).mean())
    # the same measure across every other quarter-second boundary in the track, for scale
    ref = []
    for i in range(w, len(x) - w, w):
        ref.append(abs(db(x[i:i + w]) - db(x[i - w:i])))
    click = abs(x[-w - 1] - x[-w]) / (np.abs(np.diff(x)).mean() + 1e-9)   # the step across the seam itself
    return loud, tone, float(np.percentile(ref, 90)), click


def listen(x, P, out):
    """an MP3 to hear the seam: the opening, the loop twice, a fade"""
    y = np.concatenate([x, x[P:]])
    f = int(4 * SR)
    y[-f:] *= np.linspace(1, 0, f)
    pcm = (np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ac", "1", "-ar", str(SR), "-i", "-", "-c:a", "libmp3lame",
                    "-q:a", "2", out], input=pcm, check=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    out_dir = args[args.index("--listen") + 1] if "--listen" in args else None
    names = [a for a in args if not a.startswith("--") and a != out_dir]
    files = sorted(glob.glob("game/assets/audio/music_*.ogg"))
    if names: files = [f for f in files if os.path.basename(f)[6:-4] in names]
    lp = "game/assets/audio/loops.json"
    loops = json.load(open(lp)) if os.path.exists(lp) else {}
    if out_dir: os.makedirs(out_dir, exist_ok=True)
    print(f"{'track':16} {'len s':>6} {'loop@':>6} {'loud dB':>8} {'90% dB':>7} {'tone':>5} {'click':>6} {'pre=end':>8}")
    for f in files:
        name = os.path.basename(f)[6:-4]
        x = load(f)
        P = int(round(loops.get(name, 0) * SR))
        loud, tone, ref, click = seam(x, P)
        # the opening bars against the loop's last bars (they should be the same music)
        k = int(0.06 * SR)
        match = db(x[k:P] - x[len(x) - P + k:]) - db(x[len(x) - P + k:]) if P > k else float("nan")
        flag = " <-" if abs(loud) > max(3, ref * 1.2) or click > 8 else ""
        print(f"{name:16} {len(x) / SR:6.2f} {P / SR:6.2f} {loud:+8.1f} {ref:7.1f} {tone:5.1f} {click:6.1f} {match:+8.1f}{flag}")
        if out_dir: listen(x, P, os.path.join(out_dir, name + ".mp3"))
