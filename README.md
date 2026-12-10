# Sword of the Three Lands

A PS1-style sword game in the browser.

**Play:** https://sword-of-the-three-lands.pages.dev

| Trailer | Pip's Briefing |
|---|---|
| [![Trailer](https://img.youtube.com/vi/zso9D78BgmM/mqdefault.jpg)](https://youtu.be/zso9D78BgmM) | [![Pip's Briefing](https://img.youtube.com/vi/G8QiBiVJlkY/mqdefault.jpg)](https://youtu.be/G8QiBiVJlkY) |
| **Online co-op** | **The Legend** |
| [![Online co-op](https://img.youtube.com/vi/KKa9eE-kaOk/mqdefault.jpg)](https://youtu.be/KKa9eE-kaOk) | [![The Legend](https://img.youtube.com/vi/17qJvbGbqcA/mqdefault.jpg)](https://youtu.be/17qJvbGbqcA) |

**Something stinks in the Three Lands.** Grab a sword, bring a fairy who won't stop talking, and have a stinking good time.

**Fight** goblins, goblin archers, skeletons, beetles, wasps, scarabs, stingers, crabs, ice crabs and mites, then the bosses: the Carapace Thief, Barkback, Dunemaw,
Frosthorn, the Supper Sisters (Wick, Tallow, Ember), Storm Wisp, Iron Shell, Shade and Lord Gharn.

**Use** a sword and shield, a bow with fire arrows, the Chainshot, the Quake Hammer, Float Boots, a night light,
an ocarina, jars, potions, Wren's map, gems, heart containers and boss keys.

**Ride** your horse (a leap costs a carrot; save the last one), then a white winged horse, and a black one after the end. Swing twice from the saddle: the second cut leans out low.

**Save the Three Lands:** Elder Bram tells how Lord Gharn cursed the sword and how the sigils sealed it. Bring them home and draw it.

**The Beasts' Cradle:** once a beast falls, its tracks lead away from its shrine. Follow them to hidden dens, a stair up to the Beasts' Roost, the Windkeepers' three Gale Spires, the Windworn Vault and the Drift, a trail of floating rocks up to the Eyrie. Each den has a squatter to turn out (King Gloop, Digsby and Big Chill), Old Bluster has guarded the Vault for sixty years without a visitor, and somebody very large is still looking for her eggs. The villagers send you, Pip has opinions, and Elder Bram knows how it ends.

**Quests:** the pause menu's QUESTS page lists every story, Cradle and side quest with its steps. Track one and the compass points the way.

**After the end:** the story runs on to Gharn's sea fortress and his last stand, and the archery tournament, the horse races (a new course every run) and Tilda's ice fishing can be played again and again.

**Co-op:** up to three heroes online (light the treehouse lamp). The host leads the story: every cutscene they start plays for the whole party, each hero gets their own sword, bow and fire arrows in it, and everyone goes into the host's boss fights. Chats with the villagers show as speech bubbles for the others.

Keyboard and mouse, controller or touch.

**Share a world:** click WORLD on the title or pause screen to copy its link (or add `?seed=` and its number).

**Saving:** pause, pick SAVE GAME and one of 3 slots (kept in your browser). To carry on, pick LOAD GAME on the title screen.

**Run it locally:** serve `game/` with any static server (`python -m http.server -d game`).

![hero](render/hero_ps1.png)

## Controls

| | Keyboard | Pad (XInput shown\*) | Touch |
|---|---|---|---|
| Move | <img src="game/assets/inputs/kbm/keyboard_w.png" alt="W" height="24"><img src="game/assets/inputs/kbm/keyboard_a.png" alt="A" height="24"><img src="game/assets/inputs/kbm/keyboard_s.png" alt="S" height="24"><img src="game/assets/inputs/kbm/keyboard_d.png" alt="D" height="24"> | <img src="game/assets/inputs/xbox/xbox_stick_l.png" alt="Left stick" height="24"> | Left thumb |
| Camera | <img src="game/assets/inputs/kbm/mouse_move.png" alt="Mouse" height="24">, <img src="game/assets/inputs/kbm/keyboard_arrow_left.png" alt="Left" height="24"><img src="game/assets/inputs/kbm/keyboard_arrow_right.png" alt="Right" height="24"><img src="game/assets/inputs/kbm/keyboard_arrow_up.png" alt="Up" height="24"><img src="game/assets/inputs/kbm/keyboard_arrow_down.png" alt="Down" height="24"> | <img src="game/assets/inputs/xbox/xbox_stick_r.png" alt="Right stick" height="24"> | <img src="game/assets/inputs/touch/touch_swipe_move.png" alt="drag" height="24"> |
| Camera zoom | <img src="game/assets/inputs/kbm/mouse_scroll.png" alt="wheel" height="24"> | – | <img src="game/assets/inputs/touch/touch_zoom_in.png" alt="pinch" height="24"> |
| Jump | <img src="game/assets/inputs/kbm/keyboard_space.png" alt="Space" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_y.png" alt="Y" height="24"> | JUMP |
| Roll (hold: sprint) | <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24"> | ROLL (or <img src="game/assets/inputs/touch/touch_tap.png" alt="tap" height="24"> the screen) |
| Sprint on (till you slow) | Hold <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24"> | <img src="game/assets/inputs/xbox/xbox_ls.png" alt="L3" height="24"> | Hold ROLL: the camera follows |
| Sneak (at a sprint: powerslide) | <img src="game/assets/inputs/kbm/keyboard_c.png" alt="C" height="24"> | <img src="game/assets/inputs/xbox/xbox_rs.png" alt="R3" height="24"> | – |
| Use, open, climb | <img src="game/assets/inputs/kbm/keyboard_e.png" alt="E" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_a.png" alt="A" height="24"> | USE |
| Sword or item away, out again | <img src="game/assets/inputs/kbm/keyboard_e.png" alt="E" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_a.png" alt="A" height="24"> | USE |
| Talk | <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24"> | TALK (on ROLL) |
| Next line, skip (hold: rush) | <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24">, <img src="game/assets/inputs/kbm/keyboard_e.png" alt="E" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24">, <img src="game/assets/inputs/xbox/xbox_button_color_a.png" alt="A" height="24"> | <img src="game/assets/inputs/touch/touch_tap.png" alt="tap" height="24"> |
| Sword (hold: charge) | <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24"> / <img src="game/assets/inputs/kbm/mouse_left.png" alt="click" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24"> | SWORD |
| Kick (hold: charged kick), shield bash | <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> / <img src="game/assets/inputs/kbm/mouse_scroll.png" alt="middle-click" height="24"> | <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | ITEM |
| Lock on | <img src="game/assets/inputs/kbm/keyboard_q.png" alt="Q" height="24"> / <img src="game/assets/inputs/kbm/mouse_right.png" alt="right-click" height="24"> | <img src="game/assets/inputs/xbox/xbox_lt.png" alt="LT" height="24"> | LOCK (<img src="game/assets/inputs/touch/touch_tap.png" alt="tap" height="24">: on, off) |
| Shield (sword away) | Hold <img src="game/assets/inputs/kbm/keyboard_q.png" alt="Q" height="24"> | Hold <img src="game/assets/inputs/xbox/xbox_lt.png" alt="LT" height="24"> | LOCK |
| Locked on: side hop, back flip | <img src="game/assets/inputs/kbm/keyboard_space.png" alt="Space" height="24"> or <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24"> + move | <img src="game/assets/inputs/xbox/xbox_button_color_y.png" alt="Y" height="24"> or <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24"> + stick | JUMP or ROLL + stick |
| Spin attack | Circle <img src="game/assets/inputs/kbm/keyboard_w.png" alt="W" height="24"><img src="game/assets/inputs/kbm/keyboard_a.png" alt="A" height="24"><img src="game/assets/inputs/kbm/keyboard_s.png" alt="S" height="24"><img src="game/assets/inputs/kbm/keyboard_d.png" alt="D" height="24">, then <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24"> | Spin the stick, then <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24"> | Spin the stick, then SWORD |
| In the air: slash, kick to plunge | <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24"> / <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24"> / <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | SWORD / ITEM |
| Roll, then slash or bash (hold: charged) | <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24">, then <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24"> / <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24">, then <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24"> / <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | ROLL, then SWORD / ITEM |
| Run behind, duck under | Hold <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | Hold <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | Hold ITEM |
| Item wheel (let go on one) | Hold <img src="game/assets/inputs/kbm/keyboard_tab.png" alt="Tab" height="24"> | Hold <img src="game/assets/inputs/xbox/xbox_lb.png" alt="LB" height="24"> / <img src="game/assets/inputs/xbox/xbox_rb.png" alt="RB" height="24"> | Hold ITEMS, slide (or volume down) |
| Bow: draw, shoot | Hold <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | Hold <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | Hold ITEM |
| Fire arrow (magic) | Keep holding <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | Keep holding <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | Keep holding ITEM |
| Snap shot (locked on) | Tap <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | Tap <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | Tap ITEM |
| Chainshot: aim, reach (tap: the ring ahead) | Hold <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | Hold <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | Hold ITEM |
| Hammer: pound, tap twice to slam | <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24"> / <img src="game/assets/inputs/kbm/mouse_left.png" alt="click" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24"> | SWORD |
| Punch (no blade) | <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24"> / <img src="game/assets/inputs/kbm/mouse_left.png" alt="click" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24"> | SWORD |
| Jar: drink, swing, jar a fairy | <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24"> / <img src="game/assets/inputs/kbm/mouse_left.png" alt="click" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24"> | SWORD |
| Drink a potion, any time | <img src="game/assets/inputs/kbm/keyboard_r.png" alt="R" height="24"> | The jar on the wheel | DRINK (jar in hand) |
| Float boots | <img src="game/assets/inputs/kbm/keyboard_b.png" alt="B" height="24"> | <img src="game/assets/inputs/xbox/xbox_dpad_down.png" alt="D-pad down" height="24"> | BOOTS |
| Night light | <img src="game/assets/inputs/kbm/keyboard_n.png" alt="N" height="24"> | <img src="game/assets/inputs/xbox/xbox_dpad_up.png" alt="D-pad up" height="24"> | LIGHT |
| Ocarina: call your horse | <img src="game/assets/inputs/kbm/keyboard_o.png" alt="O" height="24"> | <img src="game/assets/inputs/xbox/xbox_dpad_left.png" alt="D-pad left" height="24"> | SONG |
| Ask Pip (locked on someone: Pip calls them) | <img src="game/assets/inputs/kbm/keyboard_t.png" alt="T" height="24"> | <img src="game/assets/inputs/xbox/xbox_dpad_right.png" alt="D-pad right" height="24"> | TIP |
| Wren's map | <img src="game/assets/inputs/kbm/keyboard_m.png" alt="M" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_view.png" alt="Back" height="24"> | MAP |
| Pause, save, load | <img src="game/assets/inputs/kbm/keyboard_escape.png" alt="Esc" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_menu.png" alt="Start" height="24"> | ❚❚ (or volume up) |
| Map: pan, zoom | Drag or <img src="game/assets/inputs/kbm/keyboard_w.png" alt="W" height="24"><img src="game/assets/inputs/kbm/keyboard_a.png" alt="A" height="24"><img src="game/assets/inputs/kbm/keyboard_s.png" alt="S" height="24"><img src="game/assets/inputs/kbm/keyboard_d.png" alt="D" height="24">, <img src="game/assets/inputs/kbm/mouse_scroll.png" alt="wheel" height="24"> | <img src="game/assets/inputs/xbox/xbox_stick_l.png" alt="Left stick" height="24">, <img src="game/assets/inputs/xbox/xbox_stick_r.png" alt="Right stick" height="24"> | <img src="game/assets/inputs/touch/touch_swipe_move.png" alt="drag" height="24">, <img src="game/assets/inputs/touch/touch_zoom_in.png" alt="pinch" height="24"> |
| Map: back to you, close | <img src="game/assets/inputs/kbm/keyboard_space.png" alt="Space" height="24">, <img src="game/assets/inputs/kbm/keyboard_m.png" alt="M" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_y.png" alt="Y" height="24">, <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24"> | <img src="game/assets/inputs/touch/touch_tap_hold.png" alt="hold" height="24">, <img src="game/assets/inputs/touch/touch_tap.png" alt="tap" height="24"> outside |
| Horse: get on, get off | <img src="game/assets/inputs/kbm/keyboard_e.png" alt="E" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_a.png" alt="A" height="24"> | USE |
| Kick: a carrot for a gallop | <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24"> | ROLL |
| Leap: a carrot, from a run | <img src="game/assets/inputs/kbm/keyboard_space.png" alt="Space" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_y.png" alt="Y" height="24"> | JUMP |
| Sword from the saddle: left, right (twice: low) | <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24">, <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24">, <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | SWORD, ITEM |
| Bow from the saddle: shoot, hold for fire | <img src="game/assets/inputs/kbm/keyboard_j.png" alt="J" height="24">, hold <img src="game/assets/inputs/kbm/keyboard_k.png" alt="K" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_x.png" alt="X" height="24">, hold <img src="game/assets/inputs/xbox/xbox_rt.png" alt="RT" height="24"> | SWORD, hold ITEM |
| Winged horse: take off, flap up | <img src="game/assets/inputs/kbm/keyboard_space.png" alt="Space" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_y.png" alt="Y" height="24"> | JUMP |
| Flap on | <img src="game/assets/inputs/kbm/keyboard_shift.png" alt="Shift" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_b.png" alt="B" height="24"> | ROLL |
| Winged horse: dive | <img src="game/assets/inputs/kbm/keyboard_e.png" alt="E" height="24"> or <img src="game/assets/inputs/kbm/keyboard_c.png" alt="C" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_a.png" alt="A" height="24"> or <img src="game/assets/inputs/xbox/xbox_rs.png" alt="R3" height="24"> | USE |
| Dive steeper | <img src="game/assets/inputs/kbm/keyboard_e.png" alt="E" height="24"> and <img src="game/assets/inputs/kbm/keyboard_c.png" alt="C" height="24"> | <img src="game/assets/inputs/xbox/xbox_button_color_a.png" alt="A" height="24"> and <img src="game/assets/inputs/xbox/xbox_rs.png" alt="R3" height="24"> | – |

\*PlayStation and Nintendo pads work too; the game shows their own buttons.

**Touch:** the four face buttons sit in a diamond as on a pad: JUMP top, SWORD left, ROLL right, USE bottom.

**Remap:** pause, Settings, Remap Controls. Rebind any action to a key, mouse button or pad button; on touch, move and resize the buttons. Your layout is kept in Settings and in each save.

Every mouse and keyboard control, on a keyboard map: **[sword-of-the-three-lands.pages.dev/mnk](https://sword-of-the-three-lands.pages.dev/mnk/)**.
The game is built controller-first, so mouse and keyboard feedback is welcome: [suggest a layout change](https://gitlab.com/akilluminati247/sword-of-the-three-lands/-/issues/new?issuable_template=MnK-layout).

---

<img src="render/prize_spread.gif" alt="The hero fans out a 500-gem prize" align="right">

<sub><i>A free, unofficial tribute. Not affiliated with Nintendo or The Legend of Zelda.</i></sub><br>
<sub>Built with <a href="https://threejs.org">three.js</a> · <a href="https://fonts.google.com/specimen/Press+Start+2P">Press Start 2P</a> font · button pictures by <a href="https://kenney.nl">Kenney</a> (CC0) · <a href="LICENSE">MIT</a></sub>

<br clear="right">
