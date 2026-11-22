"""The three trailers, beat by beat (STORYLINES.md). Each act: id, bpm (its track's tempo), beats, shots =
[(clip or None for black, beats, media start s, {push, flash})], texts = [(kind, text, at beat, beats)], blacks, flashes,
box (Pip's lines), logo, panes. music: (track, act, at beat, beats, media start s, volume, fade in, fade out);
fx: (name, act, at beat, volume). The score's files start on a bar (8 beats of loop tail, then the loop), so a track
started at media 0 lands its bars on the act's beats.
Tempos: sky 88, storm 70, boss 140, summit 148, overworld 100, keep 92, storm_<land> 76."""

URL = 'sword-of-the-three-lands.pages.dev'
SUMMIT_PRE = 8 * 60 / 148   # where the summit theme's loop starts (to run it past its file's end)

END = lambda line=None, hi=False: dict(id='end', bpm=60, beats=9, shots=[(None, 9, 0)], logo=(0.6, 8.4),
                                      texts=[('kickhi' if hi else 'kick', 'PLAY FREE IN YOUR BROWSER', 2.2, 6.8), ('urlhi' if hi else 'url', URL, 2.9, 6.1)]
                                      + ([('tail', line, 4.2, 4.8)] if line else []))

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
                    ('t_combat', 2, 6.0), ('t_beast', 2, 5.8), ('t_grunts', 2, 2.4), ('t_summit', 2, 15.0), (None, 4, 0)],
             texts=[('top', 'THREE BEASTS', 4.3, 7.5), ('top', 'HIDDEN GROTTOS', 16.3, 3.5), ('top', 'FAIRY FOUNTAINS', 20.3, 3.5),
                    ('top', 'LANTERN HALLS', 24.3, 7.5), ('top', 'A KEEP OF GOBLINS', 32.3, 7.5), ('top', 'A BASE IN THE SKY', 40.3, 3.5),
                    ('top', 'A HORSE OF YOUR OWN', 44.3, 3.5), ('card', 'ONE HERO', 60.2, 3.8)]),
        dict(id='drop', bpm=148, beats=48,
             shots=[('t_coop_run', 8, 1.4), ('t_coop_fight', 8, 3.0), ('t_coop_boss', 8, 3.4), ('t_summit', 8, 17.0),
                    ('t_coop_lamp', 8, 1.6), ('t_pegasus', 8, 5.0)],
             flashes=[0],
             texts=[('card', 'OR THREE', 0, 6), ('kick', 'CO-OP FOR UP TO 3 HEROES', 2, 6), ('top', 'HOST OR JOIN A LOBBY', 32.3, 7.5)]),
        END('OUT NOW'),
    ],
    music=[('sky', 'world', 0, 32.5, 0, 0.6, 0, 0.6), ('storm', 'threat', 0, 22, 0, 0.62, 0.2, 0.4),
           ('boss', 'montage', 0, 60, 0, 0.6, 0, 0.15), ('summit', 'drop', 0, 48, 0, 0.62, 0, 0.08),
           ('overworld', 'end', 1.6, 7.4, 6.0, 0.45, 1.4, 1.2)],
    fx=[('beam', 'world', 0.2, 0.5), ('sigil', 'world', 2, 0.6), ('roar', 'threat', 10.5, 0.7), ('castle', 'threat', 0.3, 0.6),
        ('sword', 'call', 2.4, 0.9), ('slam', 'montage', 0, 0.8), ('roar', 'montage', 4.2, 0.6), ('chest', 'montage', 32.1, 0.6),
        ('whoosh', 'montage', 16.1, 0.6), ('fairy', 'montage', 20.2, 0.6), ('chain_pull', 'montage', 24.2, 0.6),
        ('wingbeat', 'montage', 52.1, 0.6), ('horsecall', 'montage', 48.1, 0.5), ('slam', 'drop', 0, 0.9), ('kill', 'drop', 0.05, 0.6),
        ('slam', 'end', 0.6, 0.9), ('sigil', 'end', 0.7, 0.7)],
)

# ---------------------------------------------------------------- B. Pip Won't Shut Up
PIP = lambda text, at, beats: ('PIP', text, at, beats)
PIPB = dict(
    title='Sword of the Three Lands: Pip Won\'t Shut Up (launch trailer)',
    acts=[
        dict(id='wake', bpm=100, beats=12, shots=[('t_wake', 12, 6.4)],
             box=[PIP('Up. There\'s a trailer.', 2, 9.5)]),
        dict(id='lands', bpm=100, beats=32,
             shots=[('t_fly_forest', 8, 0.4), ('t_fly_dunes', 4, 0.6), ('t_fly_snow', 4, 0.6), ('t_village', 8, 1.4), ('t_tree', 8, 1.0)],
             box=[PIP('Three lands. Grass, sand, snow. Keep up.', 0.5, 15), PIP('Hollowmere. Everybody here wants a favour.', 16.5, 7.2),
                  PIP('Your house. It\'s a tree.', 24.5, 7.2)]),
        dict(id='fights', bpm=140, beats=48,
             shots=[('t_combat', 8, 2.4), ('t_thief', 8, 0.3), ('t_beast', 8, 2.2), ('t_maw', 4, 5.0), ('t_yak', 4, 2.0),
                    ('t_grunts', 8, 0.8), ('t_summit', 8, 15.0)],
             box=[PIP('You hit things. They drop gems. Riveting.', 0.5, 7.3), PIP('A bug stole your shield. A BUG.', 8.5, 7.3),
                  PIP('Three beasts. You\'ll cry at the boar.', 16.5, 15.3), PIP('Goblins. Skeletons. Same thing, really.', 32.5, 7.3),
                  PIP('And Gharn. Always Gharn.', 40.5, 7.3)]),
        dict(id='places', bpm=92, beats=32,
             shots=[('t_grotto', 8, 0.8), ('t_fountain', 8, 7.6), ('t_swing', 8, 4.0), ('t_boots', 8, 0.6)],
             box=[PIP('Holes in the ground? Jump in. What could go wrong.', 0.5, 7.3), PIP('Fairies! Finally, someone competent.', 8.5, 7.3),
                  PIP('Swinging on lanterns over a pit. Your idea.', 16.5, 7.3), PIP('A base in the sky. Of course there is.', 24.5, 7.3)]),
        dict(id='friends', bpm=148, beats=40,
             shots=[('t_coop_lamp', 8, 1.2), ('t_coop_run', 8, 1.4), ('t_coop_fight', 8, 3.0), ('t_coop_boss', 8, 3.4), ('t_ride', 8, 0.6)],
             box=[PIP('Light the lamp and two friends can join.', 0.5, 7.3), PIP('Three heroes now. More heroes to hide behind.', 8.5, 15.3),
                  PIP('Ollo sells a horse. It\'s smarter than you.', 32.5, 7.3)]),
        dict(END(hi=True), box=[PIP('Fine. Play it. It\'s free.', 4.6, 4.3)]),
    ],
    music=[('overworld', 'wake', 0, 44.5, 0, 0.5, 0.6, 0.5), ('boss', 'fights', 0, 48.5, 0, 0.55, 0, 0.5),
           ('keep', 'places', 0, 32.5, 0, 0.55, 0.2, 0.5), ('summit', 'friends', 0, 40.5, 0, 0.55, 0, 0.6),
           ('overworld', 'end', 0.3, 8.7, 6.0, 0.45, 0.6, 1.2)],
    fx=[('bonk', 'wake', 1.4, 0.8), ('fairy', 'wake', 2.0, 0.5), ('slam', 'fights', 0, 0.7), ('roar', 'fights', 16.2, 0.6),
        ('whoosh', 'places', 0.2, 0.6), ('fairy', 'places', 8.3, 0.6), ('chain_pull', 'places', 16.3, 0.6),
        ('fairy', 'friends', 0.2, 0.6), ('horsecall', 'friends', 32.2, 0.5), ('slam', 'end', 0.6, 0.9), ('sigil', 'end', 0.7, 0.7)],
)

# ---------------------------------------------------------------- C. Three Heroes
HEROES = dict(
    title='Sword of the Three Lands: Three Heroes (launch trailer)',
    acts=[
        dict(id='alone', bpm=76, beats=32, shots=[(None, 32, 0)],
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
                    ('t_rescue', 4, 8.0), ('t_coop_run', 8, 3.6), (None, 8, 0)],
             panes=dict(at=0, beats=2.2, third=True, clips=[('t_coop_run', 1.0)] * 3, join=2.0),
             flashes=[2],
             texts=[('card', 'TOGETHER', 2, 6), ('kick', 'CO-OP FOR UP TO 3 HEROES', 4, 4), ('top', 'HOST OR JOIN A LOBBY', 36.3, 7.5)]),
        END('OUT NOW'),
    ],
    music=[('storm_forest', 'alone', 0, 29, 0, 0.32, 0.3, 1.0), ('storm_dunes', 'alone', 0, 29, 0, 0.3, 0.3, 1.0),
           ('storm_snow', 'alone', 0, 29, 0, 0.3, 0.3, 1.0), ('sky', 'lamp', 0, 8.5, 0, 0.45, 0.6, 0.4),
           ('summit', 'together', 0, 72, 0, 0.62, 0, 0.1), ('summit', 'together', 72, 4, SUMMIT_PRE, 0.62, 0, 0.3),
           ('overworld', 'end', 1.6, 7.4, 6.0, 0.45, 1.4, 1.2)],
    fx=[('slam', 'alone', 0, 0.6), ('slam', 'alone', 1, 0.5), ('slam', 'alone', 2, 0.5), ('fairy', 'lamp', 0.3, 0.6),
        ('slam', 'together', 1.9, 0.9), ('kill', 'together', 2, 0.6), ('roar', 'together', 28.2, 0.6), ('slam', 'end', 0.6, 0.9), ('sigil', 'end', 0.7, 0.7)],
)

TRAILERS = {'legend': LEGEND, 'pip': PIPB, 'heroes': HEROES}
