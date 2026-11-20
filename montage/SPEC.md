GOAL:    a stranger finishes wanting to play it in their browser, and knows what each part of the game is like
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps
TIME:    128 s x 30 = 3840 frames. Music: the game's overworld (0-38 s), boss (38-86 s), sky (86-128 s), cross-faded 1.2 s
LOOK:    ground: always the game's own footage, full bleed (never a void). Ink: the game's 3D gold glyph font (gold face,
         dark brown extrusion, from font3d/atlas.png) for every word; place and boss names as the game's own plates.
         Accent: the hit counter's fiery gold digits, only on the score. Captions sit on a 120 px band of the game's
         letterbox black (the cutscene bars) at the bottom, never over the HUD. The closing words sit in the game's own
         dialogue box (navy gradient #10143a to #080a1e at 0.92, 6 px cream rim #e8dcc0, a name tag).
         Display: glyph height 9% of the frame for chapter verdicts (97 px), 5.5% for captions (59 px).
OBJECTS: the hero, the lands, Gharn, the keep's lantern chains, the fairy fountain, Ollo's horse: all real footage
MOTION:  a plate SLAMS: scale 1.6 -> 1.0 over 7 frames on expo.out with a 4 px 3-frame shake on landing; captions type
         in glyph by glyph, 1 frame a glyph, then hold still; chapter cuts on the game's white flash (5 frames to 0);
         the letterbox bars close (8 frames) into the verdict and open out of it; no text moves while it is read
SHOTS:   0-7 hook: summit duel, title slam (logo.png), "THE REVIEW" types in
         7-24 THE THREE LANDS: village run, grass and gems, the dunes' cactus, the hammer and a fairy
         24-41 THE FIGHTS: combat combo, the Carapace Thief, Gharn on horseback, Barkback
         41-55 THE SECRETS: down a hole to a grotto, the fairy fountain, the item wheel, game over
         55-71 THE KEEP: the lantern hall swing, the rising hall, the boss key
         71-88 THE SKY: floating with the boots, Gharn's return, the winged horse
         88-101 HOME: the homecoming, Ollo's carpet, riding the horse
         101-108 THE VERDICT: the score in fiery digits over the homecoming
         108-122 THE ROAD AHEAD: Claude in the dialogue box over the fairy fountain and the village
         122-128 end card: the logo carried in, "PLAY IT FREE" and the address, held 3 s
BANNED:  a dark void ground; glow, particles, lens flares as decoration; three cards in a row; KPI grids; titles that
         drift after they land; everything fading up; the logo docked in a corner; a title over a dimmed screenshot;
         any text not in the game's own font or box
QA:      0.5 s (thumbnail: footage + title), 10 s, 30 s, 47 s, 60 s, 80 s, 95 s, 104 s (score), 115 s (box), 126 s (end card)
