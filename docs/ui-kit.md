# Study Desk UI Kit

Nov 29, 2026

## Principles

Every control in the app is a real object you would find on a good desk in a private study, so the build is a set of objects, not a theme. This kit turns the approved mockups (Home, Game and the Kit sheet on the mockup canvas) into rules the build can follow exactly.

1. **One object, one job.** Each element has a physical source: a brass button, an engraved nameplate, an enamel clock, a scoresheet, a book spine, an invitation card. If an element has no believable object, it does not ship until it gets one.
2. **No generic surfaces.** No glass panels, no flat cards with drop shadows, no pill chips, no gradient washes, no system toggles or sliders. Use the materials in the next section only.
3. **Light comes from the room.** One warm key light from the desk lamp above, a cool fill from the window on the left, a flickering orange edge from the fire on the right. Every highlight, shadow and bevel agrees with those three sources.
4. **Things press, slide and settle.** Controls move like their material: brass presses 1 px and returns, cards slide on felt, paper lifts and drops. Nothing fades in from nowhere or bounces like rubber.
5. **Ink marks choices.** A selection is drawn the way a person would mark paper: a red ink ring, a hand underline, a wax seal. Never a coloured fill or a check box.
6. **Quiet by default.** The room is calm. Motion is slow and short, sound is soft, and the board is always the brightest thing on screen.
7. **Words are written, not labelled.** Engraved small caps for labels, italic for moves and names, sentence case everywhere, lower case on engraved plates ("take your seat", "your move").

## Materials

Eight materials make up the whole UI; anything on screen is built from one of them. The 2D UI uses baked texture images with CSS lighting on top (not live SVG filters, which are slow on phones); the 3D scene uses PBR textures of the same material so the rails and the desk match.

| Material | Used for | Base colour | How it is built | Detail that makes it real |
| --- | --- | --- | --- | --- |
| Oxblood leather | Top and bottom rails, Home ground, dialog backs | #4A1714 | Tileable 512 px grain texture (WebP, 2x), multiplied over the base; lamp-side gradient on top | Gilt tooled border: two fillets 3 px apart at 55% and 35% opacity, a diamond stamp at the centre of the inner edge |
| Desk leather (green) | Writing inlay under the board, Practice and Review backs | #1F3527 | Same grain texture, cooler tint; in 3D a PBR leather with low roughness variation | Gilt fillet 5 px in from the edge, worn corners 20% lighter |
| Mahogany | Desk top, board frame, box lids | #3B150B to #5B2312 | 3D: wood PBR with quarter-sawn grain; 2D: grain photo, never a stripe gradient | Grain runs the long way; a soft lamp hot spot near the board |
| Satin brass | Buttons, plaques, bezels, screws, rules | #C99A4C (light #F6DFA6, dark #7A5424) | Soft satin face (fine grain at 3%, no brushing stripes), a smooth top-lit gradient with no hard step, and a moving highlight (see Modern brass below) | A 1 px polished chamfer catching the lamp, set flush into the leather; no screws, no thick bevel |
| Card stock | Invitation card, scoresheet, tip cards, dialog faces | #EFE2C6 (top #FBF4E4) | Paper texture at 4% opacity over a radial top-lit gradient | Inner printed border 6 px in; edges slightly darker; a faint deckle on large cards |
| Enamel and bone | Clock dials, avatar faces | #EFE3C8 to #CDBB98 | Radial gradient lit from the top, inner shadow 2 px | Glass gloss: a soft white arc at the top third |
| Book cloth | Secondary navigation spines | Oxblood #5A1A17, navy #16324A, hunter #2C4A2E | Woven noise texture at 7% over the colour | Gilt bands: one 3 px and one 1 px at each end; spines vary in width by 10 to 40 px |
| Ink | Selection marks, latest move, mistakes | Oxblood ink #7A3B26, red ink #8B2A1D | Hand-drawn SVG strokes (rings, underlines, ticks) with slight width variation | Never perfectly round or straight; three variants of each mark, picked at random |

Texture source: photograph or license real leather, brass and paper scans (CC0 from Poly Haven or ambientCG for 3D; a scanned paper set for cards). Keep every texture under 120 KB as WebP.

### Modern brass

Brass reads as premium when it behaves like real metal under light, not when it is drawn with stripes, screws and thick bevels; those read as 2010 skeuomorphism. The approach borrows the idea behind Apple's Liquid Glass: keep the material, but make it simple, quiet and alive to light.

| Old (mockup v1) | New |
| --- | --- |
| Horizontal brushing lines | Satin finish, grain barely visible up close |
| Hard gradient step at 50% | One smooth top-lit gradient, three stops close in value |
| Screws and rivets | None; plates sit flush, inset into the leather |
| Thick bevel and heavy drop shadow | 1 px polished chamfer and a short contact shadow (`0 1px 2px rgba(0,0,0,.45)`) |
| Embossed text with a light shadow | Etched text, slightly darker and matte, no shadow |
| Fixed highlight | A soft specular highlight that follows the pointer on desktop and device tilt on phones (max 6 px travel), and sweeps once across a control when pressed |
| Same brass everywhere | Brass only for primary actions and the clock bezels; secondary buttons become blind-stamped leather (pressed into the leather, gilt only on focus) |

Rules: brass covers no more than about 10% of any screen; plate corners are 8 px continuous (squircle) curves; the highlight is a CSS radial gradient driven by two custom properties (`--spec-x`, `--spec-y`), so it costs almost nothing on phones. Final brass colour stops will be matched to the revised button mockup once it lands.

## Design tokens

All values live as CSS custom properties in one `tokens.css`, mirrored in a `tokens.ts` for the 3D scene; no component may use a raw hex. Values are taken from the approved mockups.

### Colour

| Token | Value | Role |
| --- | --- | --- |
| `--leather-oxblood` | #4A1714 | Rails and Home ground |
| `--leather-oxblood-deep` | #2A0D0B | Page background behind the scene, fades |
| `--leather-desk` | #1F3527 | Board inlay, Review and Practice backs |
| `--wood-mahogany` | #3B150B | Desk and frame |
| `--brass-hi` / `--brass` / `--brass-lo` / `--brass-shadow` | #F6DFA6 / #C99A4C / #A9793A / #7A5424 | Brass gradient stops |
| `--brass-engrave` | #3A220C | Text and icons cut into brass |
| `--gilt-line` | rgba(214,170,90,.55) | Tooled borders on leather |
| `--card` / `--card-hi` | #EFE2C6 / #FBF4E4 | Paper faces |
| `--ink` | #2A1A0E | Body text on paper |
| `--ink-oxblood` | #7A3B26 | Labels on paper, latest move |
| `--ink-red` | #8B2A1D | Selection rings, blunder marks |
| `--ink-sepia` | #6B4A2E | Unselected options on paper |
| `--parchment` | #F3E6CF | Text on leather |
| `--parchment-dim` | #D1B48A | Secondary text on leather |
| `--gilt-text` | #E2BD74 | Titles on book cloth, accents |
| `--lamp-glow` | #F2B33D | Turn indicator, active clock halo |
| `--cloth-oxblood` / `--cloth-navy` / `--cloth-hunter` | #5A1A17 / #16324A / #2C4A2E | Book spines |
| `--window-cool` | rgba(150,175,235,.10) | Window light wash, left |
| `--fire-warm` | rgba(255,120,40,.14) | Fire light wash, right |

Move-quality marks on Review use ink, not traffic lights: best move is a gilt star, a good move plain ink, an inaccuracy one sepia tick, a mistake one red underline, a blunder a red double underline. Each also differs in shape, so colour is never the only signal.

### Type

| Token | Font | Size phone / desktop | Use |
| --- | --- | --- | --- |
| `--type-display` | Cormorant Garamond 500 | 42 / 56 px, line 1.02 | Home greeting, result titles |
| `--type-title` | Cormorant Garamond 600 | 27 / 32 px | Card titles |
| `--type-name` | Cormorant Garamond 600 italic | 22 / 24 px | Player names |
| `--type-label` | Cormorant SC 700, tracking .10 to .18em | 13 / 14 px | Engraved labels and buttons |
| `--type-cta` | Cormorant SC 700, tracking .18em | 18 / 18 px | Primary plaque |
| `--type-move` | Cormorant Garamond 600 italic | 19 / 20 px | Scoresheet moves |
| `--type-body` | EB Garamond 400 | 17 / 18 px, line 1.4 | Tips, coach notes, settings text |
| `--type-clock` | Bodoni Moda 600, tabular lining numerals | 32 / 40 px active, 28 / 34 px waiting | Clock digits only |

Self-host all four families as subset WOFF2 (Latin only) so the app works offline. Minimum text size is 13 px; engraved text on brass gets a 1 px light shadow below (`0 1px 0 rgba(255,240,200,.6)`), as if cut in.

### Space, radius and depth

- **Space:** a 4 px base. Steps are 4, 8, 12, 16, 20, 24, 32, 44. Screen gutters are 16 px on phone and 32 px on desktop.
- **Radius:** these come from the objects, not a scale. Brass button 50%, plaque 6 px, nameplate 3 px, clock bezel 10 to 11 px, card 4 px outer and 2 px inner, spine 3 px at the hinge and 6 px at the fore edge.
- **Depth:** three levels, all lit from above. `--lift-1` sits on leather (`0 2px 4px rgba(0,0,0,.6)`), `--lift-2` is a raised object (`0 3px 8px rgba(0,0,0,.6)`), `--lift-3` is a card lifted off the desk (`0 14px 30px rgba(0,0,0,.6)`). Raised metal always adds an inner top light and bottom shadow.
- **Room light:** a full-screen overlay mixes `--window-cool` on the left and `--fire-warm` on the right in screen blend mode, with a 3.1 s irregular flicker on the fire side only.

## Layout and sizes

The board always gets the most space and the controls sit at the edges of the desk, like rails around a table. Three layouts cover every screen.

| Layout | Width | Board | Opponent side | Your side | Scoresheet |
| --- | --- | --- | --- | --- | --- |
| Phone | under 600 px (design at 390 x 844) | Full width 3D view between the rails, about 358 px square at 390 px wide | Top rail, 156 px tall: back, nameplate, sound; then avatar, name, clock | Bottom rail, 250 px tall: avatar, name, turn lamp, clock; scoresheet strip; 4 plaques | One strip, last 4 half-moves, swipe for more |
| Tablet | 600 to 1023 px | Centred, up to 640 px square | Top rail, same parts, 64 px gutters | Bottom rail, plaques in one row of 6 | Strip shows the last 8 half-moves |
| Desktop | 1024 px and up | Left, square at 86% of the window height (min 560 px) | Right-hand leather panel, 380 px wide: opponent block at the top | Same panel, your block at the bottom | Full scoresheet in the middle of the panel, two columns, scrolls |

Rules for every layout:

- **Safe areas:** rails extend under the notch and home bar; their content respects `env(safe-area-inset-*)`. The leather itself is never cut off.
- **Touch targets:** 44 x 44 px minimum. Plaques are 72 px tall on phone and 64 px on desktop; level and clock options on the invitation card get 44 px hit areas even though the numerals are 17 px.
- **Board resolution:** render the 3D canvas at the device pixel ratio up to 2 (up to 3 on phones with a strong GPU), with 2048 px board and wood textures and 1024 px piece textures. On a 390 px phone that is a 780 px or larger board, about four times the mockup.
- **Orientation:** phone landscape switches to the desktop layout with a 300 px panel. Pass and play on a phone keeps portrait and turns the view to each player's side after every move.
- **Text never scales with the viewport.** Sizes switch at the breakpoints only.

## Components

The kit has 26 components; each is one desk object with fixed states. Shared state rules come first, then the components grouped by where they appear.

### Shared states

| State | What changes | Never |
| --- | --- | --- |
| Rest | Lit by the lamp; bevel light on top, shadow below | Flat colour |
| Hover (desktop only) | Highlight warms 4% and the lamp hot spot slides 2 px toward the pointer | Colour change, scale up |
| Pressed | Moves down 1 px, shadow shortens to `--lift-1`, brightness 94% | Bounce or ripple |
| Focus (keyboard) | A 2 px gilt rule 3 px outside the object, shaped like the object | Blue browser ring |
| Disabled | Patina: brass desaturated 40%, engraving at 45% opacity, no shadow change | Grey wash, hiding it |
| Selected | An ink mark (ring, underline or seal) drawn on in 220 ms | Filled background |

### At the board

| Component | Object | Anatomy and size | Special states |
| --- | --- | --- | --- |
| Brass button | Round brass stud with a cut icon | 44 px circle, radial brass, 18 to 20 px stroke icon in `--brass-engrave` | Toggle off: engraving at 72%, a small slot line across; on: full |
| Nameplate | Flush satin brass plate inset into the leather | 32 px tall, 22 px side padding, 1 px chamfer, sits 1 px below the leather surface | Tappable: opens game info card |
| Action plaque | Satin brass tile with an etched icon and word | 72 px tall, quarter width, 6 px radius, 24 px icon over 13 px label | Draw offered by the other side: a red wax seal on the corner |
| Primary plaque | Long brass bar on a card | 52 px tall, full card width, 18 px label | Loading: the label is replaced by a slowly turning brass key |
| Player medallion | Bone or ebony disc in a brass ring | 52 px outer, 3 px ring, initial or king glyph inside | Bot thinking: a faint ring of lamp light circles the bezel every 1.6 s |
| Turn lamp | Small brass jewel light | 9 px, glows `--lamp-glow` with 8 px halo, next to "your move" | Off for the other side; in pass and play it moves with the turn |
| Clock | Enamel dial in a brass bezel with a top button | Active 112 x 58 px, waiting 104 x 52 px at 72% opacity | Running: halo and the top button pressed down; under 20 s: digits in `--ink-red`, tenths shown; flag fall: a small red flag drops into the dial |
| Scoresheet strip | Ruled cream paper slip | 44 px tall, 72 px columns ruled in faint red, label column 62 px | Latest move in oxblood with a hand underline; tap opens the full sheet |
| Full scoresheet | Tournament scoresheet page | Numbered rows of 28 px, white and black columns, light ruling | Current row ringed in ink; in Review, quality marks in the margin |
| Captured tray | Shallow felt-lined wooden tray | 28 px tall per side, pieces as small 3D renders at 20 px, material count in italic | A new capture slides in from the board edge |
| Promotion tray | Four pieces stood on a brass tray over the square | 4 x 56 px pieces, tray rises 12 px from the board | Opens with a soft lift; tap outside puts the pawn back |

### Board marks (3D)

| Mark | Looks like | Notes |
| --- | --- | --- |
| Selected piece | Piece lifts 6 mm in scene units, shadow softens and widens | No coloured square |
| Legal moves | Small dimples pressed into the felt-finished square; captures get a thin brass ring around the target piece | Dimple opacity 35%, ring 60% |
| Last move | Both squares a little warmer, as if the lamp lingered | 12% warm tint, no outlines |
| Check | Faint red ink wash under the king and a single clock chime | Wash pulses once, then holds at 30% |
| Hint | A thin pencil-grey arrow drawn by hand from piece to square | Drawn in over 400 ms; fades after the move |
| Premove | Ghost of the piece at 40% on the target square | Cleared on any tap off the board |

### Around the room

| Component | Object | Anatomy and size | Special states |
| --- | --- | --- | --- |
| Invitation card | Engraved card in a brass frame | 5 px brass frame, card padding 14 x 16 px, inner printed border 6 px in; full width minus 32 px | Enters by sliding up 10 px out of the leather; changes made on it are written in ink |
| Ink choice row | Printed options on the card | Label column 46 px, options spread evenly, 44 px hit areas | Choice ringed in red ink (levels) or underlined (clocks); the ring redraws on change |
| Book spine | Cloth spine with gilt bands | 44 px tall, widths vary 322 to 358 px so the stack looks real, title in gilt small caps, detail in italic | Pressed: the book slides 4 px left as if pulled from the shelf |
| Letter dialog | Folded letter laid on the desk | Card face up to 340 px wide, title, one or two lines, two plaques; the desk behind dims to 55% | Resign, draw offer, abandon and game end all use it; game end adds a wax seal with the result |
| Paper slip | Small torn paper note | Up to 280 px wide, one line of italic, 3 s on screen | For "Game saved", "Draw declined"; slides from under the rail and back |
| Lever switch | Brass toggle lever on a small plate | 44 x 28 px plate, lever 18 px | Lever up for on, down for off, with the word engraved beside it; never a pill switch |
| Volume knob | Knurled brass knob with a dial ring | 56 px knob, 0 to 10 engraved, drag in a circle or use arrow keys | Detents every step, each with a soft tick; master, pieces and room each get one |
| Ribbon tabs | Silk bookmark ribbons at the top of a page | 32 px wide ribbons hanging 48 px; active one is 12 px longer | For Review and Insights sections (Summary, Moves, Trends) |
| Pen-line field | A rule on card stock you write on | 44 px tall, text sits on a 1 px sepia rule, caret is a nib | For names in pass and play and online invites; error is a short red note in the margin |
| Evaluation gauge | Brass rule with a sliding ivory marker | 10 px wide vertical rule beside the board (horizontal on phone review), centre engraved "=" | Marker glides to the new value in 300 ms; mate shown as a small engraved "M3" |
| Ink graph | Advantage plotted on graph paper | Card with a 4 mm grid, line in sepia ink, mistakes as red dots | Tap a point to jump to that move |
| Ledger row | Line in a bound ledger | 40 px rows, label left in italic, figure right in tabular numerals, dotted leader between | Trend shown as a small up or down ink arrow |
| Margin-note tip | A note card pinned with a brass clip | Card with a clip at the top left, title in small caps, two lines of body | Strength tips get a gilt star, weaknesses a red ink dot; "practise this" link to Practice |
| Practice card | Index card from a wooden box | Card shows the position as a small 2D diagram, the move to find, and your past mistake date | Solved: stamped "solved" in red; wrong: a pencil tick and try again |
| Loading candle | A candle on the desk with a moving flame | 32 px, flame flickers | For engine loading and long saves; over 2 s only, never a spinner |

## Motion

Motion copies the weight of the object: heavy things start slow and settle, light things move quickly, and nothing overshoots by more than 2%. Four easing curves cover the whole app.

| Token | Curve | Feels like |
| --- | --- | --- |
| `--ease-settle` | cubic-bezier(.2, .8, .2, 1) | A card or piece coming to rest on felt |
| `--ease-lift` | cubic-bezier(.4, 0, .6, 1) | Picking something up |
| `--ease-press` | cubic-bezier(.3, 0, .2, 1) | Brass giving under a finger |
| `--ease-ink` | cubic-bezier(.45, .05, .25, 1) | A pen stroke, slow at the start and end |

| Event | What moves | Duration |
| --- | --- | --- |
| Piece pick up | Lifts 6 mm, tilts 2 degrees toward the drag | 120 ms, lift |
| Piece move (tap to move) | Arcs 8 mm high along the path, knights hop higher | 260 ms plus 20 ms per square, max 420 ms, settle |
| Piece set down | Drops, a 1 mm settle, shadow sharpens | 90 ms, settle |
| Capture | Taken piece tips over and slides to the tray | 320 ms, starts 60 ms after the arrival |
| Castling | King first, rook 80 ms later | Both settle |
| Bot reply | Bot waits at least 450 ms before moving, so it feels like thinking | Plus its own move time |
| Button or plaque press | Down 1 px, back up | 90 ms down, 140 ms up, press |
| Ink mark | Stroke draws along its path | 220 ms ring, 160 ms underline, ink |
| Card or dialog in | Rises 10 px, shadow grows from `--lift-2` to `--lift-3` | 420 ms, settle; the desk dims over 300 ms |
| Screen change | The camera moves across the desk (Home to Game is a dolly toward the board) | 700 ms, settle |
| Clock switch | Top button pushes down, the other one pops up | 80 ms |
| Fire flicker | Warm overlay opacity, irregular keyframes | 3.1 s loop |
| Rain on glass | Window light shimmers with drop shadows | Continuous, 12 fps texture |

Keep the frame rate at 60 fps on phones from the last four years. All 2D motion uses only transform and opacity. With reduced motion turned on, pieces still move but in 120 ms straight slides, camera moves become fades, and the fire and rain hold still.

## Sound hooks

Every event below names its sound file from the v0.1 set in `chess-sounds/mp3/`, so the build wires sounds by event, not by screen. Each event picks a random take, never the same one twice in a row, with pitch varied by plus or minus 3% and volume by plus or minus 2 dB.

| Event | Files | Level | Notes |
| --- | --- | --- | --- |
| Piece picked up | pickup\_01-03 | -18 dB | Drag only, not tap to move |
| Piece placed | place\_01-08 (felt) | -10 dB | Plays on landing, not when the move starts |
| Piece slid (drag across the board) | slide\_01-04 | -16 dB, fades with speed | Loops while dragging over 2 squares |
| Capture | capture\_01-04 | -8 dB | Replaces the place sound |
| Check | check\_01-02 | -12 dB | check\_alt\_01 is a quieter option in settings |
| Clock pressed | clock\_tap\_01-03 | -14 dB | Every turn change with a clock on |
| Game end | game\_end\_01-02 | -10 dB | Ducks the room sound by 6 dB for 4 s |
| Low time (under 20 s, once) | clock\_tap at 60% pitch, two taps | -14 dB | Needs a softer tick later |
| Brass button or plaque | Not in the set yet | -20 dB | Needs a short brass click |
| Card or letter in and out | Not in the set yet | -22 dB | Needs a paper slide |
| Ink mark | Not in the set yet | -26 dB | Needs a nib scratch, very short |
| Room: fire, rain, room tone | Chosen in the sound plan, not yet cut | -30 dB loops | Off by default; on its own knob |

Three sounds (brass click, paper slide, nib scratch) and the room loops still need making; they can be built the same way as v0.1. Volume has three knobs (pieces, interface, room) under one master. Use the Web Audio API with all files decoded at start, so the first move has no delay.

## Accessibility and settings

All text pairs in the kit pass WCAG AA (4.5:1) today; the weakest is engraved text on the darkest brass stop at 4.7:1, so engraving must sit on the upper half of a plaque.

| Pair | Contrast |
| --- | --- |
| Parchment #F3E6CF on oxblood leather | 12.0:1 |
| Secondary #D1B48A on oxblood leather | 7.4:1 |
| Gilt #E2BD74 on navy cloth / hunter cloth | 7.4:1 / 5.5:1 |
| Oxblood ink #7A3B26 on card | 6.6:1 |
| Red ink #8B2A1D on card | 6.7:1 |
| Sepia #6B4A2E on card | 6.2:1 |
| Engraving #3A220C on brass mid / dark stop | 5.8:1 / 4.7:1 |

- **Real controls.** Every object is a real `button`, `input` or `a` with a label; ink choice rows are radio groups; knobs are sliders with `aria-valuenow`; the board is a grid with square names read aloud ("white knight, f3").
- **Keyboard and screen reader play.** Arrow keys move a focus frame on the board, Enter picks up and places, and every move is announced in plain words.
- **Not colour alone.** Turn state uses the lamp plus the words "your move"; move quality uses shape and colour; low time uses red digits plus tenths.
- **Settings, all as desk objects:** sound master and three knobs, room ambience on or off (off by default), reduced motion (follows the system setting, can be overridden), haptics on or off (a 10 ms tap on place, 20 ms on capture, on phones that support it), board view (own side or fixed white), move input (drag, tap, or both), larger text (+2 px everywhere, rails grow to fit).

## Build notes

Use libraries for behaviour only and draw every pixel ourselves; a styled component library (MUI, shadcn styles, Chakra) would bring back the generic look.

| Need | Library | Why |
| --- | --- | --- |
| Accessible behaviour for dialogs, radios, sliders, switches, tabs | React Aria Components (unstyled) | Keyboard and screen reader handling with zero visual style |
| 3D board and room | Three.js with react-three-fiber and drei | Matches the mockup scene; PBR materials, soft shadows |
| Motion | GSAP (free, including plugins) for timelines; CSS for presses | Exact easing control for piece arcs and ink drawing |
| Ink strokes | Hand-drawn SVG paths animated with stroke-dashoffset | Three variants of each mark keep it human |
| Sound | Web Audio API, a small wrapper of our own | Lowest delay, random takes and pitch |
| Textures | Poly Haven and ambientCG (CC0) for 3D; scanned paper and leather for 2D | Real surfaces beat code-made noise |

**How the kit is built:** one folder per component with its own CSS file that reads only tokens; a Kit page in the app shows every component in every state, side by side with the mockup, and is the first thing reviewed. The SVG noise filters from the mockups are swapped for baked WebP textures so phones stay at 60 fps.

**Review checklist before any screen ships:**

- [ ] Every element names its desk object and material.
- [ ] No raw hex, size or shadow outside the tokens.
- [ ] Lighting agrees with lamp above, window left, fire right.
- [ ] Selections are ink marks, never fills.
- [ ] Every state in the shared states table exists.
- [ ] Every interaction has its motion and sound hook.
- [ ] Works at 390 px, 768 px and 1440 px, with safe areas.
- [ ] AA contrast and full keyboard play.
- [ ] 60 fps on a four-year-old phone.
- [ ] Side by side with the mockup, a friend can't tell which is which.

**Still open:** the app name (the medallion shows a placeholder), the three missing interface sounds and the room loops, and matching the ledger, graph and tip components to the newly restyled Review and Insights mockups.
