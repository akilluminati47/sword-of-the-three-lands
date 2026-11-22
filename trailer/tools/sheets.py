"""Contact sheets with timestamps for picking each clip's window: sheets/<clip>.jpg, 2 frames a second, 8 across.
    python tools/sheets.py [clip ...]
"""
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLIPS = os.path.join(ROOT, 'assets', 'clips')
FONT = "C\\:/Windows/Fonts/arialbd.ttf"
names = sys.argv[1:] or sorted(f[:-4] for f in os.listdir(CLIPS) if f.endswith('.mp4'))
for n in names:
    src, out = os.path.join(CLIPS, n + '.mp4'), os.path.join(ROOT, 'sheets', n + '.jpg')
    d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout or 10)
    rows = max(1, -(-int(d * 2) // 8))
    vf = (f"fps=2,scale=320:-1,drawtext=fontfile='{FONT}':text='%{{pts\\:hms}}':x=6:y=6:fontsize=22:"
          f"fontcolor=yellow:box=1:boxcolor=black@0.6,tile=8x{rows}")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', vf, '-frames:v', '1', '-update', '1', out], check=False)
    print(out)
