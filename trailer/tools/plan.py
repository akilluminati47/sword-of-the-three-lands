"""The three trailers, beat by beat (STORYLINES.md). Each act: id, bpm (its track's tempo), beats, shots =
[(clip or None for black, beats, media start s, {push, flash})], texts = [(kind, text, at beat, beats)], blacks, flashes,
box (Pip's lines), logo, panes. music: (track, act, at beat, beats, media start s, volume, fade in, fade out);
fx: (name, act, at beat, volume). The score's files start on a bar (8 beats of loop tail, then the loop), so a track
started at media 0 lands its bars on the act's beats.
Tempos: sky 88, storm 70, boss 140, summit 148, overworld 100, keep 92, storm_<land> 76."""

URL = 'sword-of-the-three-lands.pages.dev'
SUMMIT_PRE = 8 * 60 / 148   # where the summit theme's loop starts (to run it past its file's end)

# the end: the game's own splash screen, as it plays (specks pile into the swirl, the title, the sword drops in, the town
# fades in behind); its own sounds at its own times, the title music from the sword's landing. The line goes under the logo.
END = lambda hi=False: dict(id='end', bpm=60, beats=10.5, shots=[('t_splash', 10.5, 0.2)],
                            texts=([] if hi else [('kickend', 'PLAY FREE IN YOUR BROWSER', 6.6, 3.9)]) + [('urlend', URL, 7.2, 3.3)])
END_FX = [('wind', 'end', 0, 0.5), ('whoosh', 'end', 1.0, 0.7), ('whoosh', 'end', 2.2, 0.55), ('splat', 'end', 3.45, 0.8), ('bonk', 'end', 3.45, 0.5),
          ('lting', 'end', 3.8, 0.6), ('whoosh', 'end', 5.0, 0.7), ('splat', 'end', 5.3, 0.8), ('slam', 'end', 5.3, 0.7), ('sword', 'end', 5.3, 0.8)]
END_MUSIC = [('overworld', 'end', 5.55, 4.95, 0, 0.5, 0.15, 1.0)]

# ---------------------------------------------------------------- A. The Legend
LEGEND = dict(
    title='Sword of the Three Lands: The Legend (launch trailer)',
    acts=[
        dict(id='world', bpm=88, beats=32,
             shots=[('t_dawn', 8, 0.6, {'push': 1.05}), ('t_fly_forest', 4, 0.5), ('t_fly_dunes', 4, 0.5), ('t_fly_snow', 4, 0.5),
                    ('t_tree', 4, 1.2), ('t_village', 4, 2.4), ('t_wake', 4, 11.0)],
             texts=[('top', 'THREE LANDS', 2, 5.6), ('low', 'MOSSGROVE', 8.4, 3.4), ('low', 'SUNSCAR DUNES', 12.4, 3.4),
                    ('low', 'FROSTREACH', 16.4, 3.4), ('low', 'HOLLOWMERE', 24.4, 3.4)]),
        dict(id='threat', bpm=70, beats=16,
             shots=[('t_keep', 6, 0.4), ('t_thief', 4, 0.3), ('t_summit', 6, 5.2)],
             texts=[('lowcard', 'A KEEP RISES', 1.5, 4.3), ('top', 'A GOBLIN KING', 11, 4.8)]),
        dict(id='call', bpm=70, beats=6,
             shots=[('t_sword', 6, 0.9)],
             texts=[('card', 'ONE SWORD', 2.5, 3.4)]),
        dict(id='montage', bpm=140, beats=64,
             shots=[('t_combat', 4, 2.4, {'flash': 1}), ('t_beast', 4, 2.2), ('t_maw', 4, 5.0), ('t_yak', 4, 2.0),
                    ('t_grotto', 4, 1.3, {'flash': 1}), ('t_fountain', 4, 9.6), ('t_swing', 4, 4.4), ('t_trial', 4, 6.0),
                    ('t_bosskey', 4, 1.5, {'flash': 1}), ('t_grunts', 4, 1.6), ('t_boots', 2, 1.0), ('t_summit', 2, 8.0),
                    ('t_ride', 2, 4.4), ('t_ocarina', 2, 6.5), ('t_pegasus', 2, 3.0), ('t_rescue', 2, 8.4),
                    ('t_combat', 2, 6.0), ('t_beast', 2, 5.8), ('t_grunts', 2, 2.4), ('t_summit', 2, 15.0), ('t_sword', 4, 3.0)],
             texts=[('top', 'THREE BEASTS', 4.3, 7.5), ('top', 'HIDDEN GROTTOS', 16.3, 3.5), ('top', 'FAIRY FOUNTAINS', 20.3, 3.5),
                    ('top', 'LANTERN HALLS', 24.3, 7.5), ('top', 'A KEEP OF GOBLINS', 32.3, 7.5), ('top', 'A BASE IN THE SKY', 40.3, 3.5),
                    ('top', 'A HORSE OF YOUR OWN', 44.3, 3.5), ('card', 'ONE HERO', 60.2, 3.8)]),
        dict(id='drop', bpm=148, beats=48,
             shots=[('t_coop_run', 8, 1.4), ('t_coop_fight', 8, 3.0), ('t_coop_boss', 8, 3.4), ('t_summit', 8, 17.0),
                    ('t_coop_lamp', 8, 1.6), ('t_pegasus', 8, 5.0)],
             flashes=[0],
             texts=[('card', 'OR THREE', 0, 6), ('kick', 'CO-OP FOR UP TO 3 HEROES', 2, 6), ('top', 'HOST OR JOIN A LOBBY', 32.3, 7.5)]),
        END(),
    ],
    music=[('sky', 'world', 0, 32.5, 0, 0.6, 0, 0.6), ('storm', 'threat', 0, 22, 0, 0.62, 0.2, 0.4),
           ('boss', 'montage', 0, 60, 0, 0.6, 0, 0.15), ('summit', 'drop', 0, 48, 0, 0.62, 0, 0.08),
           *END_MUSIC],
    fx=[('beam', 'world', 0.2, 0.5), ('sigil', 'world', 2, 0.6), ('roar', 'threat', 10.5, 0.7), ('castle', 'threat', 0.3, 0.6),
        ('sword', 'call', 2.4, 0.9), ('slam', 'montage', 0, 0.8), ('roar', 'montage', 4.2, 0.6), ('chest', 'montage', 32.1, 0.6),
        ('whoosh', 'montage', 16.1, 0.6), ('fairy', 'montage', 20.2, 0.6), ('chain_pull', 'montage', 24.2, 0.6),
        ('wingbeat', 'montage', 52.1, 0.6), ('horsecall', 'montage', 48.1, 0.5), ('slam', 'drop', 0, 0.9), ('kill', 'drop', 0.05, 0.6),
        *END_FX],
)

# ---------------------------------------------------------------- B. Pip's Briefing (v2, the user's notes)
# At the fairy fountain Pip briefs the fairies before each flies off to a hero (the player). Her lines are in the game's own
# dialogue box, filmed in the game (p_* shots); the cuts follow her lines, so these acts run in seconds (bpm 60).
PIPB = dict(
    title='Sword of the Three Lands: Pip\'s Briefing (launch trailer)',
    acts=[
        dict(id='brief', bpm=60, beats=10.7, shots=[('p_brief1', 10.7, 0.2)]),
        dict(id='world', bpm=60, beats=30.95,
             shots=[('p_lands', 5.95, 0.0), ('p_village', 6.5, 0.1), ('p_combat', 6.2, 0.8), ('p_thief', 5.7, 0.1), ('p_beast', 6.6, 1.5)]),
        dict(id='mid', bpm=60, beats=5.75, shots=[('p_brief_mid', 5.75, 0.2)]),
        dict(id='places', bpm=60, beats=40.45,
             shots=[('p_grotto', 2.3, 0.5), ('p_grotto', 4.3, 4.0), ('p_swing', 6.6, 3.5), ('p_boots', 6.2, 0.1), ('p_ride', 6.6, 0.2), ('p_coop', 6.85, 0.1),
                    ('p_summit', 7.6, 13.8)]),
        dict(id='sendoff', bpm=60, beats=8.6, shots=[('p_brief2', 8.6, 0.2)]),
        END(),
    ],
    music=[('sky', 'brief', 0, 11.2, 0, 0.5, 0.8, 0.6), ('overworld', 'world', 0, 31.3, 0, 0.5, 0.4, 0.6),
           ('sky', 'mid', 0, 6.1, 10.9, 0.45, 0.4, 0.5), ('forest', 'places', 0, 40.8, 0, 0.5, 0.4, 0.8),
           ('sky', 'sendoff', 0, 8.6, 21.8, 0.5, 0.5, 1.2), *END_MUSIC],
    fx=[('fairy', 'brief', 0.1, 0.5), ('blip', 'brief', 0.2, 0.6), ('blip', 'brief', 5.53, 0.6),
        ('blip', 'world', 0.2, 0.6), ('blip', 'world', 6.12, 0.6), ('blip', 'world', 12.65, 0.6), ('blip', 'world', 18.75, 0.6), ('blip', 'world', 24.52, 0.6),
        ('roar', 'world', 26.0, 0.45), ('fairy', 'mid', 0.0, 0.45), ('blip', 'mid', 0.13, 0.6),
        ('blip', 'places', 0.17, 0.6), ('blip', 'places', 2.97, 0.6), ('blip', 'places', 6.77, 0.6), ('blip', 'places', 13.3, 0.6), ('blip', 'places', 19.53, 0.6),
        ('blip', 'places', 26.17, 0.6), ('blip', 'places', 33.05, 0.6), ('whoosh', 'places', 0.9, 0.5), ('chain_pull', 'places', 7.6, 0.5),
        ('horsecall', 'places', 19.6, 0.4), ('blip', 'sendoff', 0.2, 0.6), ('fairy', 'sendoff', 4.8, 0.7), ('whoosh', 'sendoff', 5.0, 0.6),
        *END_FX],
)

# ---------------------------------------------------------------- C. Three Heroes
HEROES = dict(
    title='Sword of the Three Lands: Three Heroes (launch trailer)',
    acts=[
        dict(id='alone', bpm=76, beats=32, shots=[(None, 28, 0), ('t_c_blue', 4, 7.9)],
             panes=[
                 dict(at=0, beats=8, clips=[('t_grass', 0.4), ('t_c_red_dunes', 0.0), ('t_c_blue_frost', 0.8)], open=[0, 1, 2]),
                 dict(at=8, beats=8, clips=[('t_grotto', 3.4), ('t_c_red_grotto', 3.4), ('t_c_blue_swing', 3.6, 700)]),
                 dict(at=16, beats=12, clips=[('t_c_green', 1.4), ('t_c_red', 0.8), ('t_c_blue', 0.2)], fall=[7.7, 8.5, 9.2]),
             ],
             texts=[('card', 'ALONE', 28.2, 3.6)]),
        dict(id='lamp', bpm=76, beats=8, shots=[('t_coop_lamp', 8, 0.6, {'push': 1.04})],
             texts=[('top', 'LIGHT THE LAMP', 1, 6.6)]),
        dict(id='together', bpm=148, beats=80,
             shots=[('t_coop_run', 8, 1.0), ('t_coop_fight', 8, 3.0), ('t_grunts', 4, 1.6), ('t_coop_boss', 8, 3.4), ('t_beast', 4, 6.0),
                    ('t_coop_fight', 4, 6.0), ('t_summit', 8, 15.0), ('t_maw', 4, 5.0), ('t_coop_boss', 8, 1.0), ('t_pegasus', 4, 3.0),
                    ('t_rescue', 4, 8.0), ('t_coop_run', 8, 3.6), ('t_coop_lamp', 8, 0.6)],
             panes=dict(at=0, beats=2.2, third=True, clips=[('t_coop_run', 1.0)] * 3, join=2.0),
             flashes=[2],
             texts=[('card', 'TOGETHER', 2, 6), ('kick', 'CO-OP FOR UP TO 3 HEROES', 4, 4), ('top', 'HOST OR JOIN A LOBBY', 36.3, 7.5)]),
        END(),
    ],
    music=[('storm_forest', 'alone', 0, 29, 0, 0.32, 0.3, 1.0), ('storm_dunes', 'alone', 0, 29, 0, 0.3, 0.3, 1.0),
           ('storm_snow', 'alone', 0, 29, 0, 0.3, 0.3, 1.0), ('sky', 'lamp', 0, 8.5, 0, 0.45, 0.6, 0.4),
           ('summit', 'together', 0, 72, 0, 0.62, 0, 0.1), ('summit', 'together', 72, 8, SUMMIT_PRE, 0.62, 0, 0.4),
           *END_MUSIC],
    fx=[('slam', 'alone', 0, 0.6), ('slam', 'alone', 1, 0.5), ('slam', 'alone', 2, 0.5), ('fairy', 'lamp', 0.3, 0.6),
        ('slam', 'together', 1.9, 0.9), ('kill', 'together', 2, 0.6), ('roar', 'together', 28.2, 0.6), *END_FX],
)

TRAILERS = {'legend': LEGEND, 'pip': PIPB, 'heroes': HEROES}
