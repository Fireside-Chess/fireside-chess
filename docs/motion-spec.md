# Piece Motion Spec

Nov 29, 2026

## Principles and motion tokens

Every piece moves as if a calm hand moved a weighted boxwood or ebony piece with a felt base across a walnut board. Motion is quick to start, smooth in the middle, and soft at the end, because felt absorbs the landing. Nothing bounces, flashes or shakes.

Five rules hold everywhere:

1. **Weight over speed.** Heavier pieces (king, queen) follow the finger a little more lazily and land a touch deeper. Pawns are lightest.
2. **Human reach, not robot tween.** The carry follows a minimum-jerk curve, the path human arm movements take, so it never looks linear or mechanical.
3. **Sound is the anchor.** The landing sound fires at the exact frame of contact. If frames drop, the animation skips ahead, but the sound stays on time.
4. **Depth comes from shadow.** On a phone the lift is only a few pixels tall, so the shadow (spreading and softening as the piece rises) does most of the work of showing height.
5. **Time never costs the player.** The clock switches the moment a piece is released, not when the animation ends.

Scale: 1 board square = 1 scene unit, about 55 mm on a real tournament board. Heights below are in squares.

| Token | Value | Used for |
| --- | --- | --- |
| `lift.hover` | 0.30 sq (about 16 mm), 120 ms | Piece picked up by finger or mouse |
| `lift.carry` | peak 0.40 + 0.05 per square travelled, max 0.75 sq | Tap-to-move, bot and opponent moves |
| `lift.knight` | peak 0.65 sq | Knight hop, always lifted |
| `lift.slide` | 0.015 sq | Short slides along the felt |
| `dur.carry` | 230 + 85 x sqrt(squares) ms, clamped 280 to 560 ms | Carry time grows slowly with distance |
| `dur.slide` | 200 + 70 x squares ms | Slides of 1 to 2 squares |
| `dur.place` | 110 ms | Final descent onto the square |
| `dur.settle` | 180 ms | Sink, wobble and shadow sharpen after contact |
| `dur.return` | 260 ms | Illegal drop flying back home |
| `ease.lift` | cubic-bezier(0.2, 0.8, 0.3, 1) | Fast off the felt, gentle at the top |
| `ease.carry` | minimum jerk: 10t^3 - 15t^4 + 6t^5 | Horizontal travel of every carried move |
| `ease.place` | ease-in quad (t^2) | Descent, so contact happens at full speed and sounds right |
| `spring.follow` | omega 28 rad/s, damping 0.9 (king and queen: omega 24) | Piece following the finger while dragged |
| `spring.settle` | omega 40 rad/s, damping 0.75 | Landing sink of 0.008 sq and tilt recovery |
| `tilt.carry` | up to 4 degrees, leaning into travel | Inertia lag while moving |
| `tilt.drag` | up to 6 degrees, from pointer velocity | Inertia lag while dragging |
| `speed.bot` | 1.15 x the carry time | Bot and online moves read slightly slower so you can follow them |

All tokens live in one file so a single "move speed" setting (Relaxed 1.2x, Standard 1x, Brisk 0.7x) can scale every duration at once.

## Moving a piece

Both drag and tap-tap work in every mode, and both end in the same landing. A standard one-square drag takes about 410 ms from release to rest.

### Pick up

- On pointer down over your own piece, it rises to `lift.hover` in 120 ms with `ease.lift`.
- Its shadow grows 18% wider and 35% fainter at the same time. On a phone this is the main cue that the piece is in your hand.
- The piece turns to a slight random angle (up to 3 degrees) as a hand would, and keeps it after landing so the board never looks machine-perfect.
- Legal target squares show small satin-brass dots that fade in over 120 ms, starting nearest the piece and spreading out 8 ms per square. Capture targets get a thin brass ring instead of a dot.
- `pickup_0x` plays at the start of the rise, at low volume.

### Drag

- The piece tracks the pointer on a plane at hover height through `spring.follow`, so it trails the finger by a few millimetres. That lag is what makes it feel heavy.
- On touch screens the piece sits 0.6 squares above the finger (toward the far side of the board) so your thumb never hides it. Mouse dragging has no offset.
- The piece leans up to `tilt.drag` against its direction of travel, then rights itself when the pointer stops.
- The square under the piece gets a soft amber pool of light. Dragging over an illegal square shows nothing.

### Drop and landing

- Release within 0.35 squares of a legal square's centre and the piece glides to centre while descending (`dur.place`, `ease.place`). Further away, it uses the nearest legal square the pointer is over.
- **Contact** is the frame the felt meets the board. `place_0x` fires here, the clock switches, and the last-move highlight starts fading in (200 ms).
- **Settle** (`dur.settle`): the piece sinks 0.008 squares and springs back, any tilt recovers with one small wobble under 1.5 degrees, and the shadow sharpens to its resting size.

### Illegal or cancelled drop

The piece flies back to its own square on a low arc (`dur.return`) and lands with `place_0x` at 60% volume. No buzz, no red flash and no shake: the board simply declines. Dropping back on its own square counts as a cancel.

### Tap to move, bot and online moves

These moves are played for you, so the system picks the path. Short moves slide, longer ones are lifted, as real players do.

| Move | Path | Timing |
| --- | --- | --- |
| 1 square, any piece except the knight | Slide along the felt (`lift.slide`), slight lean | `dur.slide`, about 270 ms |
| 2 squares, rook, bishop, queen, king or pawn | Slide | about 340 ms |
| 3 or more squares | Lifted carry on an arc (`lift.carry`), lean into travel | `dur.carry`, 380 to 560 ms |
| Knight, any move | Hop on a high arc (`lift.knight`), turns 8 degrees toward its target in the air | 380 ms |
| Any capture | Always lifted, never slid onto a piece | `dur.carry` |

Bot and online moves add `speed.bot` and wait 250 ms before starting, so the move reads as a decision rather than a reflex.

## Special moves and game moments

Each special move is built from the same pieces (lift, carry, place, settle), so it feels like the same hands are playing.

### Capture

1. The attacker lifts and carries as normal. The captured piece stays put until the attacker is 80 ms from contact, as if your other hand lifts it out of the way.
2. The captured piece rises 0.35 squares and arcs to the captured row on the desk, along the board edge in front of the capturer (this stays in view on a phone in portrait) (520 ms, `ease.carry`).
3. The attacker lands. `capture_0x` plays at the attacker's contact (it already holds the hit and the rattle).
4. The captured piece lands in its row with `place_0x` at 45% volume. Pieces stand in a neat row 0.62 squares apart, each turned at a random angle up to 8 degrees, pawns in front, others behind.

En passant is the same, except the captured pawn leaves from the square beside the attacker, not under it.

### Castling

The king moves first, as the rules ask. It carries two squares (lifted, 380 ms). 120 ms after it lands, the rook lifts over it on a 0.55-square arc (420 ms). Two `place_0x` sounds, the second at 85% volume. Total about 920 ms. When dragging, you drag only the king and the rook follows by itself.

### Promotion

1. The pawn lands on the last rank as normal.
2. A small amber-glass card rises beside the square with queen, rook, bishop and knight standing on it, each a real 3D piece that turns slowly. Queen is pre-selected. Optional setting: always promote to a queen.
3. On choosing, the pawn lifts and arcs to the captured row (300 ms). The new piece descends from 0.9 squares straight down onto the square (260 ms, `ease.place`) and settles with `place_0x` plus a quiet `clock_tap_0x` ping for the brass collar.

### Check

- No piece shakes. A warm red-amber pool of light (like firelight) blooms under the checked king over 280 ms, pulses once, then holds at 40% until the check ends.
- The king rocks once by 1.5 degrees, as if the table was nudged (300 ms).
- `check_01` starts 60 ms after the checking move's contact, so the landing and the chime are heard as two events.

### Game end

- **Checkmate, resignation or loss on time:** the losing king tips over. It leans back 2 degrees (anticipation, 200 ms), then falls about its base edge with gravity (ease-in, 520 ms), hits the board, rolls a quarter turn and settles (400 ms). A low `capture_0x` hit (pitched down 15%) plays on impact, and `game_end_01` begins 400 ms later.
- **Draw:** nothing falls. Both kings' light pools glow softly and `game_end_02` plays.
- **After either:** a 600 ms pause, then the camera pulls back to the wide desk view (section below) while the result appears as a cream invitation card. If you won, the lamp warms by 10% and the fire flares briefly. No confetti.

### Undo and takeback

The last move plays backward along the same path at 0.8x the time, and a captured piece returns from its row to the board. Sounds are the same, at 70% volume.

## Camera

The camera behaves like a person seated at the desk: it stays still while you think, and moves only between moments. It never shakes, zooms on captures or cuts.

| Shot | Position | When | Move |
| --- | --- | --- | --- |
| Play view | Behind your side, pitched 58 degrees down, field of view 36 degrees (phone portrait) or 32 degrees (landscape and desktop), board filling the width with a 4% margin | During play | Still. On desktop, pointer parallax up to 1.5 degrees. On phones, none by default |
| Desk view (wide) | Low, three-quarter angle across the desk toward the window, as in the home screen hero | Home, game start, game end | Slow drift of plus or minus 0.2 rad over 35 s |
| Opening dolly | Desk view to play view | Game start | 2.2 s, ease-in-out sine. Tap skips it |
| Closing pull-back | Play view to desk view | 600 ms after game end | 2.4 s, ease-in-out sine |

### Two-player turning camera (pass and play)

In pass and play each player sees the board from their own side, so the camera walks around the table after every move.

1. **Wait:** the move lands and settles, then a 250 ms beat so the mover sees the result.
2. **Orbit:** the camera circles 180 degrees around the board centre in 1.6 s with ease-in-out sine. It rises 10 degrees at the midpoint and pulls back 6% so the board never clips the screen edge, like walking around a table rather than spinning it.
3. **Swap:** the clocks, captured rows and leather UI rails cross-fade to the new side during the middle 600 ms. Coordinates on the board frame are engraved on both sides already.
4. **Hand over:** the next player can touch a piece once the orbit is 70% done. Their clock starts when the orbit ends, so the turn costs no one time.

Options in settings: Turn camera (default), Fast turn (1.0 s), or Fixed view (board stays put, for players sitting side by side).

Against the bot and online, the camera stays on your side for the whole game.

## Sound sync

Every sound is tied to a motion moment, and its start time is known before the motion begins, so it is scheduled ahead on the audio clock rather than fired from an animation frame. Files are from the chess sound set v0.1 (felt placements).

| Motion moment | Sound | Start | Variation |
| --- | --- | --- | --- |
| Pick up (rise starts) | `pickup_01-03` (50 ms) | 0 ms | 40% volume |
| Slide (1 to 2 squares) | `slide_01-03`, the clip closest to the slide length (370 to 760 ms) | Slide start | Faded out over 60 ms at contact |
| Landing contact | `place_01-08` (160 to 190 ms) | Contact frame | Main event, 100% |
| Capture contact | `capture_01-04` (355 ms, hit plus rattle) | Attacker contact | Replaces the place sound |
| Captured piece lands in its row | `place_01-08` | Its own contact | 45% volume |
| Castling rook lands | `place_01-08` | Rook contact | 85% volume |
| Promotion piece lands | `place_01-08` plus `clock_tap_01-03` | Contact, ping +40 ms | Ping at 50% |
| Check | `check_01` (910 ms) | Checking move contact + 60 ms | `check_02` on repeats |
| Clock switch | `clock_tap_01-03` (121 ms) | Release frame | Only when a timer is on, 35% |
| King tips over | `capture_01-04` pitched down 15% | Impact | 90% volume |
| Game end | `game_end_01` (4.5 s) win or loss, `game_end_02` (4.9 s) draw | Impact + 400 ms | Fades with the camera pull-back |
| Illegal drop return | `place_01-08` | Return contact | 60% volume |

**Natural variation.** Each play picks a file at random but never the same one twice in a row, varies pitch by plus or minus 3% and volume by plus or minus 1.5 dB. King and queen play 4% lower and 1 dB louder, pawns 3% higher and 1 dB softer, so weight is heard as well as seen.

**Timing rules.** Sounds are decoded at load into memory buffers. The start time accounts for the device's output latency (Web Audio `outputLatency`, often 20 to 40 ms on Android) so sound and contact line up on screen. At most 6 sounds at once. Audio is unlocked on the first touch, as iOS requires.

## Phones, performance and reduced motion

Every player's phone is at least iPhone 17 class (the owner, 29 Nov), so the High tier is the default and the target is 120 fps on ProMotion screens, 60 fps at minimum. Every animation must still survive dropped frames without looking broken.

### Performance rules

- **Time-based, never frame-based.** Each move is a timeline sampled by the clock. A slow frame skips ahead; it never slows the move down.
- **Move only transforms.** No geometry, material or texture changes during a move. Highlights and light pools are pre-built and only fade.
- **Render on demand.** When nothing moves, the app stops drawing new frames, apart from slow ambient effects at a reduced rate (fire flicker at 20 fps, or baked on the low tier). This saves most of the battery while a player is thinking.
- **Shadows update only during motion.** The shadow map redraws while a piece moves and freezes when it rests.
- **High refresh screens.** Runs at the screen's rate (120 Hz on iPhone 17) on the High tier, capped at 60 on Medium and Low. Because moves are sampled by time, the same move looks smoother at 120 Hz with no change to its timing.
- **Input is never blocked by rendering.** Pointer events are read every frame, and the drag uses the latest pointer position even if a frame was late.

| Feature | High | Medium | Low |
| --- | --- | --- | --- |
| Piece shadow while lifted | Live soft shadow, spreads with height | Live shadow, 1024 px map | Soft blob decal under the piece, scaled with height |
| Tilt, lean and wobble | On | On | Lean only, no wobble |
| Captured piece arc | Full arc to the row | Full arc | Shorter arc, 380 ms |
| Turning camera | 1.6 s orbit | 1.6 s orbit | 1.0 s orbit |
| Check light pool | Real light | Real light | Glowing decal |
| King tip | Full fall and roll | Full fall and roll | Fall without roll |
| Ambient fire and rain | Live | 20 fps | Baked, still |

High is the default for every player. Medium and Low stay only as a safety net: the fps governor in the 3D asset plan steps down if frames stay over 20 ms for 3 seconds (for example in Low Power Mode or when the phone is hot). A 2D board remains the last fallback.

### Reduced motion

Used when the device asks for reduced motion, or when the player picks **Calm motion** in settings. Sounds stay the same, because they carry meaning without movement.

| Moment | Full motion | Calm motion |
| --- | --- | --- |
| Any move | Lift, arc, tilt, settle | Glides flat in 160 ms, ease-out, no lift or tilt |
| Capture | Captured piece arcs to its row | Captured piece fades out in 150 ms and appears in its row |
| Turning camera | 180 degree orbit | 240 ms cross-fade to the other side |
| Opening dolly, pull-back | Camera moves | Cuts with a 300 ms fade |
| Check | Pulse and king rock | Static glow under the king |
| King tip | Falls over | King stays up, result card fades in |
| Ambient drift and parallax | On | Off |

### Speed settings

A separate **Move speed** setting (Relaxed, Standard, Brisk, Instant) scales all move timings. In timed games under 10 seconds on your clock, moves switch to Brisk automatically, and premoves always play at Instant.

## Building it, and open questions

Try every moment in the Piece Motion Lab on the walnut board. It shows each move's timing and sound cues, and has switches for Calm motion, move speed and phone tier. It is a test bench, not the app build. Its promotion picker is a flat card; the spec's version stands real 3D pieces on it.

### How it will be built

- **One motion planner.** A small module turns each move (from chess.js, which already flags captures, castling, en passant and promotion) into a timeline of segments: which piece, which path, how long, which curve, and which sound at which moment. The 3D scene only samples that timeline each frame. This keeps timing testable without a screen and lets sounds be scheduled the moment a move starts.
- **Own tweens and springs for the 3D pieces.** Drag and settle need per-frame springs, so pieces use a tiny custom sampler. GSAP stays for the 2D interface (rails, cards, menus).
- **No physics engine.** Moves are scripted, so they stay smooth, cheap and identical every time. The king tip is a hand-tuned curve that looks physical. A real physics engine (Rapier, about 1 MB) can come later if we want pieces to topple freely.
- **Online moves** arrive over the network and play exactly like bot moves.
- **Tokens** from the first section live in one file, so the feel prototype can tune them live with sliders before they are frozen.

### Decisions

The owner approved the spec on 29 Nov 2026 with the current defaults:

- The losing king tips over at checkmate, resignation and loss on time.
- The pass-and-play camera turn takes 1.6 s, with Fast turn (1.0 s) as an option.
- The next player's clock starts when the camera turn ends.
- Moves of 1 or 2 squares slide along the felt; longer moves, captures and knight moves are lifted.
- The set-up ceremony at the start of a game stays out of v1 for now.
