"""controls/mnk.html (the page body, also published as a Claude artifact) -> game/mnk/index.html, the same page as a
full document on the game's site (sword-of-the-three-lands.pages.dev/mnk): a proper head, the favicon, and the
link-preview tags so the address unfurls in Discord with the game's loop. Run after editing mnk.html:

    python controls/build.py
"""
import io
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "mnk.html")
OUT = os.path.join(HERE, "..", "game", "mnk", "index.html")
SITE = "https://sword-of-the-three-lands.pages.dev"
DESC = "Every mouse and keyboard control in Sword of the Three Lands, on a keyboard map and by situation."

body = io.open(SRC, encoding="utf-8").read()
title_end = body.index("</title>") + len("</title>")
title, rest = body[:title_end], body[title_end:]
head_end = rest.index("</style>") + len("</style>")
head_bits, page = rest[:head_end], rest[head_end:]
head_bits = head_bits.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', "")

doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
{title}
<meta name="description" content="{DESC}">
<meta name="theme-color" content="#e0b040">
<link rel="canonical" href="{SITE}/mnk/">
<link rel="icon" type="image/png" href="/favicon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Sword of the Three Lands">
<meta property="og:title" content="Keyboard &amp; Mouse Controls">
<meta property="og:description" content="{DESC}">
<meta property="og:url" content="{SITE}/mnk/">
<meta property="og:image" content="{SITE}/og.gif?v=20261122">
<meta property="og:image:type" content="image/gif">
<meta property="og:image:width" content="800">
<meta property="og:image:height" content="420">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{SITE}/og.gif?v=20261122">
{head_bits.strip()}
</head>
<body>
{page.strip()}
</body>
</html>
"""
os.makedirs(os.path.dirname(OUT), exist_ok=True)
io.open(OUT, "w", encoding="utf-8", newline="\n").write(doc)
print("wrote", os.path.relpath(OUT, os.path.join(HERE, "..")), len(doc), "bytes")
