# Plans awaiting approval (29 Nov 2026)

Four plans. Approved on 29 Nov: Plan 1 as written, Plan 2 in full, Plan 3 after Plan 1. Plan 4 is waiting on you.

---

## Plan 1 · Feel prototype

**Goal (from STATUS.md):** one playable board with real motion, sound and the bot, good enough to tune timings and bot levels with friends.

### Stack

Vite + TypeScript + plain three.js. No React and no PWA yet.

- A bundler is needed anyway: `maia3-js/web`, onnxruntime and the Stockfish worker must be bundled or served (the bot spike was bundled too).
- The parts that carry into the real app are written as plain TS modules: motion planner, motion tokens, sound, bot worker, clock. React Three Fiber can wrap the same three.js scene in the full build.
- Code lives in `app/`. It is the real app's start, not a throwaway, so the full build continues from it.

### What it does

| Area | In the prototype | Source it reuses |
| --- | --- | --- |
| Scene | Study room and board from the High tier of the phone test; Study Set draft 3 pieces turned from `profiles.js` | `prototypes/3d-plan/phone-test.html` scene, `pieces/profiles.js`, `pieces/render.html` piece builder |
| Rules | chess.js: full rules, auto-queen plus a simple 4-piece picker | npm `chess.js` |
| Input | Drag and tap-tap; legal-move dots; capture rings; illegal drop flies back | motion-spec "Moving a piece" |
| Motion | Lift, carry (minimum-jerk), slide for 1–2 squares, knight hop, capture to the row, castling, promotion, check glow, king tips at mate | motion-spec tokens, all in one `tokens.ts` |
| Sound | v0.1 MP3s, decoded at load, scheduled on the audio clock at the contact moment, no repeats twice in a row, ±3% pitch | `sounds/mp3/`, motion-spec "Sound sync" |
| Bot | 8 levels as revised in maia3-test-findings: Maia3 int8 sampled at 400/650/900/1100/1400/1800; mistake cap at levels 4–6; Stockfish UCI_Elo 2000 + Maia tie-break at 7; full Stockfish at 8; think time 0.5–6 s; both engines in Web Workers, loaded when the page opens | `prototypes/bot-spike/` (`app.js` worker wiring, `quant2.py` for the int8 model) |
| Clock | Untimed, 3+2, 5+0, 10+0; clock switches on release | — |
| Tuning panel | Hidden drawer: sliders for every motion token, move speed (Relaxed/Standard/Brisk), level picker | — |
| Feedback | After each game: "felt human" 1–5 plus a note, saved on the phone, "Copy results" button to paste to you | Same pattern as the Bot Speed Test page |
| Check | One small test file for the motion planner (durations, which moves slide vs lift, sound times) | — |

### Not in the prototype

Not in the prototype; each waits for the full build or a later step:

- Pass-and-play camera turn
- Saved games, review, insights and Practice
- UI kit controls (plain buttons for now)
- PWA and offline use
- Room ambience (fire and rain audio)
- Calm motion
- Premoves
- Scanned wood, which comes with Plan 2

### How friends get it

**Decided 29 Nov: no new Cloudflare account.**

- **While building:** served from this Mac. You open it on your phone over Wi-Fi.
- **When friends need a link:** make the repo public, then deploy to GitHub Pages with a GitHub Actions workflow. Going public also meets AGPL, which requires the source to be available to anyone who uses the app.

### Size and time

- Bot files are about 26 MB, about 10 MB compressed (findings doc).
- The int8 model is rebuilt locally from the `maia3-js` fp32 model with `quant2.py`. This needs Python with `onnx` and `onnxruntime`, which I'll install in a venv.

**Approved 29 Nov, as written. Built 29 Nov** in [`../app/`](../app/).

Checked in a desktop browser at phone size:
- A bot game plays end to end at levels 3, 5, 7 and 8.
- Drag and tap-tap both work.
- Capture, en passant, castling, promotion with the picker, check and mate all play, and the king tips over at mate.
- The 10 motion checks pass (`npm test`).

Not yet checked: sound on a real phone, and how the motion feels to a person. That is what the prototype is for.

---

## Plan 2 · Repo cleanup (from the audit)

A small step, done as part of Plan 1:

1. Delete `prototypes/3d-plan/scene_bench.js`. It is an exact copy of the scene inside `phone-test.html`.
2. Delete `prototypes/3d-plan/scene_hi.js`. It equals the High preset.
3. Leave `mockups/scene.js` in place, because `3d-assets-plan.md` refers to it as the "before" baseline.
4. Delete `place_firm_01–06` (WAV and MP3). The PRD says they are unused.
5. Fix three stale lines in `docs/PRD.md`:
   - bot size 12.5 MB → 26 MB (int8)
   - "app's name" removed from Still open
   - a note that the phases table did not export

   The online Claude Doc stays the master. Tell me if you'd rather fix it there.
6. Trim the extra libraries the audit flagged (Lenis, transitions-dev, Magic UI, Cult UI, Howler, Base UI) from the PRD's plan. Native features cover them. This is a docs change only.

**Approved 29 Nov, all items. Done 29 Nov.**

---

## Plan 3 · Final Blender set

**Blender is not installed on this Mac.** Options:

- (a) You install Blender 4.x. I script everything headless from here.
- (b) I install it with `brew install --cask blender`.

Steps once Blender is available (from 3d-assets-plan.md):

1. Script the five turned pieces from `profiles.js` with the Screw modifier. Make a high version (~200k triangles) and a game version (pawn 3–5k, king/queen 8–12k triangles), then bake normal and AO maps.
2. Knight: a scripted base plus a sculpt pass. Fallback: commission a modeller (your call later).
3. Board mesh: 64 bevelled squares with seams, moulded frame, brass inlay, engraved coordinates.
4. Textures: CC0 walnut and maple veneers from ambientCG / Poly Haven, plus a Poly Haven evening HDRI.
5. Pipeline: glTF Transform → meshopt + KTX2, one script, target 20–25 MB.
6. Swap the result into the Plan 1 prototype.

This can run after Plan 1, or alongside it once the prototype's board is playable. It is long, and the knight is the risk.

**Approved 29 Nov: after Plan 1, installing Blender with Homebrew. First pass built 29 Nov** and now in the prototype (`app/public/set/study-set.glb`, 5.3 MB).

What was built:
- **Pieces:** the five turned pieces from the draft 3 profiles, with brass collars, flutes, crowns and felt pads. The grain runs up each piece.
- **Knight:** shaped by script. The silhouette is thickened, voxel-remeshed and smoothed into rounded carved forms. The muzzle is narrowed, with a ridged mane and set-in eyes. There was no hand sculpt.
- **Board:** bevelled squares with seams, a moulded frame and the brass inlay.
- **Textures:** CC0 scanned veneers from Poly Haven. Light pieces and squares are white maple, dark pieces ebonised black walnut, dark squares American walnut, and the frame natural walnut.
- **Size:** every piece is exactly on its triangle budget (pawn 4.5k to king and queen 12k).

Shortcuts, each with its upgrade path:
- Detail is kept in geometry rather than a high-to-low normal-map bake. Add the bake if close-ups look faceted.
- Ambient occlusion is baked into vertex colours rather than an AO texture.
- Textures are WebP, not KTX2, until KTX-Software is installed. KTX2 is smaller in GPU memory, which matters on phones.

**Knight approved 29 Nov.** Also done 29 Nov:
- **HDRI:** Poly Haven's CC0 `fireplace` (a night lounge, 1.5 MB) replaces the hand-made reflection room. Its fire already sits on the same side as the scene's fire light.
- **Room bake:** `scripts/blender_room.py` bakes the lamp, the window (with real mullions as the gobo), the fire and the HDRI onto the desk and leather (24 KB of lightmaps). The board and books cast no live shadows any more; their shadows are baked, softer and with bounce light. The live lights still add reflections, so the lacquer's window glare and the leather's sheen stay. A shadow-only layer keeps live shadows from captured and lifted pieces on the desk.
- Shortcut: the fire's flicker now moves only the reflections and the board and pieces, not the desk's diffuse light. Bake a separate fire map if that's missed.

Still open:
- KTX2, which needs the KTX-Software `.pkg` installed with an admin password.

---

## Plan 4 · Phone checks (needs you, about 5 minutes)

Open both pages on your iPhone and paste the results back:

- Board phone test: the phone test artifact (`prototypes/3d-plan/phone-test.html`)
- Bot Speed Test

These don't block Plan 1. They confirm the High tier and the bot start-up time on iOS.

---

## Plan 5 · Step 1, core play

**Goal:** finish the v1 play loop on top of `app/`: pass-and-play with the turning camera, undo and hints in casual games, premoves, and every game saved on the device. Review, insights and Practice are later steps; this step only stores what they will need.

### What it does

| Area | Behaviour | Source |
| --- | --- | --- |
| Mode picker | Rail gets **Bot / Pass and play**. Pass and play hides the level picker and asks "Which side are you?" (White, Black, Neither). Neither still saves the game, but marks it not for analysis | PRD #15, coaching-spec "Player in pass and play" |
| Turning camera | After each pass-and-play move: settle, 250 ms beat, 180° orbit in 1.6 s (ease-in-out sine, rises 10° and pulls back 6% at the midpoint). The next player can touch a piece at 70% of the orbit; their clock starts when it ends. Clocks swap top and bottom mid-orbit. Setting: Turn (default), Fast turn (1.0 s), Fixed view. Reduced motion uses a 240 ms cross-fade | motion-spec "Two-player turning camera" |
| Casual games | A game is casual when it is **untimed**. Undo and Hint buttons show only in casual games | PRD "Move aids" |
| Undo | Against the bot it takes back your move and the bot's reply; in pass and play, the last move. Each move plays backward along its own path at 0.8× time, and captured pieces fly back from the row. Sounds play at 70% volume. Each undo is counted on the game | motion-spec "Undo and takeback", coaching-spec "Assists used" |
| Hint | Stockfish (already loaded for levels 7–8) searches the position to depth 12. A pencil-grey arrow is drawn from the piece to the square over 400 ms and fades after your next move. Counted on the game | ui-kit "Hint" |
| Premoves | Timed bot games only. While the bot thinks you can pick up a piece and set one move. Its ghost sits at 40% on the target square, and a tap off the board clears it. When the bot moves, the premove plays at Instant speed if it is still legal and is dropped quietly if not. Also from the spec: under 10 s on your clock, your moves play at Brisk | PRD "Move aids", ui-kit "Premove", motion-spec move speed |
| Saved games | Every game is written to IndexedDB, finished or abandoned: date, mode, bot level or "pass and play", owner side, result and how it ended, time control, undo and hint counts, and PGN with clock times (`[%clk]`). The felt-human rating and note join the same record. `navigator.storage.persist()` is requested on the first save | PRD "Game storage", coaching-spec "Per game" |
| Resume | The game in progress is saved after every move. Reloading the page puts you back in it, clocks paused until your first touch | Not in the spec; without it a phone killing the tab loses the game |
| Backup | **Export games** downloads one JSON file. **Import** reads it back and skips games already stored | PRD "Backup" |

### How it's built

- `src/store.ts` (new): plain IndexedDB, one `games` store keyed by id, about 40 lines. Dexie (PRD's suggestion) is skipped because one store with put, get and getAll doesn't need it.
- `src/record.ts` (new, pure): builds the game record and the clocked PGN from chess.js, decides undo depth and whether a premove is still legal. Tested in `record.test.ts`.
- `motion.ts`: a reversed plan for undo, plus the camera orbit curve. New checks go in `motion.test.ts`.
- `scene.ts`: camera orbit and fade, playing a plan backward, hint arrow, premove ghost.
- `bot.ts`: export a `hint(fen)` that uses the existing `search`.
- `main.ts` and `index.html`: mode, owner-side, Undo, Hint, Export and Import controls, still as plain buttons; the Study Desk UI kit is a later step. `copyAll` reads from the new store.
- The felt-human results already in `localStorage` move into IndexedDB once, so nothing collected so far is lost.

### Not in this step

- Review screen, game list, analysis, insights, Practice: step 2 and 3. The saved records already carry what they need.
- Opening names and ECO codes, which need the bundled opening book from step 3.
- Undo and hints in timed games, and more than one queued premove.
- Draw offers. The spec doesn't ask for them; tell me if you want them.

### Checks

- `npm test`: the motion checks, plus new ones for the reversed plan, the orbit (at 70% and 100%), undo depth, premove legality and the record/PGN round trip.
- In the browser at phone size: a pass-and-play game with Turn, Fast and Fixed views; undo through a capture, castling and a promotion; a hint; a premove that plays and one that gets dropped; a reload mid-game that resumes; export, clear the data, import.

**Approved 29 Nov. Built 29 Nov.** 19 checks pass (`npm test`), and the build type-checks.

Checked in a desktop browser at phone size:
- Pass and play: the camera walks round to Black after White moves, and back to White after an undo.
- Undo puts pieces back correctly after a capture, castling, and a promotion that captured.
- A hint draws its arrow.
- A premove plays at Instant when the bot replies; an illegal one is dropped.
- A reload mid-game resumes with the moves, the captured rows and both clocks, and the clock waits for a touch.
- A resigned game is saved with its result, its clocks and the felt-human rating. A game left for a new one is kept, marked abandoned.

Checked on 30 Nov in the browser:
- The reduced-motion cross-fade: the board fades out and back in over 233 ms (spec 240 ms) and the view switches sides.
- Import: a file with one good game and two broken records adds 1 game; importing it again adds none ("1 already here").
- Export builds `fireside-games-<date>.json` with every game and its analysis, and starts the download.

Not yet checked:
- How the camera walk feels on a phone.

Shortcuts:
- Premove targets use geometry only, so the ghost can sit on an illegal square. The move is checked when it plays.
- The hint arrow draws over the pieces rather than under them.

---

## Plan 6 · Step 2, review

**Goal:** open any saved game, replay it on the 3D board and see the engine's view of every move. Insights, tips and Practice are step 3.

### What it does

| Area | Behaviour |
| --- | --- |
| Analysis | When a game ends, Stockfish analyses every position in the background at depth 12 with the top 2 lines. Each position is its own engine job, so a bot game started straight after waits for one position at most. Results are kept on the game record (`analysis`: eval, best move and second line per position, from White's side) and never re-run; an interrupted run carries on where it stopped. Imported games are analysed when first opened |
| Labels | Win % lost per move from the evals before and after: best (the engine's move), good (under 10), inaccuracy (10–19), mistake (20–29), blunder (30+). Both sides are labelled; step 3's stats count only the owner's moves |
| Accuracy | Per side per game, from win % lost (the common online formula) |
| Games list | **Games** in the top rail lists finished and abandoned games, newest first: date, opponent, result, your accuracy |
| Review | The scoresheet sits at the top on paper. The board steps with Start, Back, Forward and End (and arrow keys, Home and End); one step plays at normal speed with sound, jumps are instant. An eval bar runs down the left edge ("M3", "-M2", "#" for mates). Marks follow the ui-kit: gilt star for best, a sepia tick for an inaccuracy, a red underline for a mistake, a red double underline for a blunder, with the label also in the accessible name. On a mistake or blunder the better move is drawn with the hint arrow and named ("Better was Nf3"). **Back to play** resumes an unfinished game or starts a new one. The end card has a **Review** button |
| Pass and play | Games with no side picked replay without analysis |

### How it's built

- `src/review.ts` (new, pure): `winPct` (moved from `bot.ts`), labels, accuracy, eval text. Tested in `review.test.ts`.
- `src/review-screen.ts` (new): the background analysis queue and the review screen.
- `bot.ts`: `analysePosition(fen)` on the existing `search`, which now also returns each line's depth so a shallow second line isn't mistaken for the real one.
- `record.ts`: optional `analysis` field. `main.ts`, `index.html`, `style.css`: Games list, review panel, eval bar, plain controls.

### Not in this step

- Motif tags, phases, the review tip, stats, Insights, Practice: step 3.
- Opening names: step 3, with the opening book.

**Approved and built 30 Nov.** 24 checks pass (`npm test`), and the build type-checks.

Checked in the browser:
- A finished pass-and-play game (Scholar's mate) was fully analysed in the background before Review was pressed, and saved.
- Marks and accuracy show; Nf6 is a blunder with a g6 arrow; stepping back over Qxf7# brings the pawn back from the captured row; Start and End work.
- An imported game (fool's mate) is analysed on opening: g4 is a blunder, the bar reads "-M1" before the mate and "#" after.
- Back to play resumes the unfinished game.

Shortcuts:
- Jumps replay one move per frame (the scene steps its timelines newest first, so moves can't overlap), so a jump of 80 moves takes about a second.
- Labels use depth 12; the thresholds are still to tune on the first 50 real games.

---

## Plan 7 · Step 3, insights, tips and Practice

**Goal:** the coaching spec on the device: stats, up to 3 tips, the review tip, and Practice from your own mistakes. Built in two commits, 3a then 3b.

### 3a · Facts, stats, Insights, Practice

| Area | Behaviour |
| --- | --- |
| Per-move facts | From the saved analysis and PGN, no new engine runs: phase (spec rules; the book part waits for 3b), time left and spent, tactic chance (best beats second-best by 20 win % or more) with its motif, free material, king exposed, and one motif tag per mistake or blunder |
| Eligible games | Fully analysed, side known, 10 moves or more, finished. Undo or hint games count for style and results only. Window: last 20, compared with the 20 before (trend arrows once there are 5 or more before and 10 in all) |
| Stats | Accuracy overall and by phase, errors per game, first serious mistake, leads converted, comebacks, blunder types, winning moves found, free material taken, time stats on timed games, castling, early queen, trades, aggression, length, endgames, score by colour |
| Insights | **Insights** in the rail: All / Bot / Friend filter, style line, accuracy graph (tap a point to review that game) and the ledger. "Play N more games for your first tips" before 5 games. Finished games not yet analysed are analysed while it's open, with a count |
| Practice | Your mistakes, blunders and missed winning moves as cards: find the move. The engine's move counts, or any move within 5 win % of it (two depth-12 checks). Solved cards are stamped and go to the back; a wrong move goes back and you try again; Show answer draws the arrow. Review has **Practise this** on those moves. Progress is in `localStorage` |

Built 30 Nov. 37 checks pass (`npm test`: motif tags on real positions, forks and pins, phases, time spent, eligibility, stats, style line, Practice cards and order), and the build type-checks.

Checked in the browser with 24 imported weak-play test games:
- Insights analysed all 24 in the background (about 90 s on a laptop) and filled the ledger and graph; the Friend filter shows only pass-and-play games.
- A graph point opens that game in review; **Practise this** shows on your mistakes only and opens that card.
- A card solved with the engine's move is stamped and saved; a wrong move is undone with "Not this one"; Show answer draws the arrow; the count updates.
- Back to play resumes the game in progress.

Fixed on the way: an instant step back in review still waited the 180 ms settle, so jumping back 49 moves took 9 s (now 0.8 s); the accuracy graph never showed (SVG has no `.hidden`).

Shortcuts:
- Motif tags read only the engine's best reply; style thresholds are first guesses against your own opponents.
- Practice has no spaced repetition: unsolved first, then the longest since solved.

### 3b · Tips and openings

| Area | Behaviour |
| --- | --- |
| Openings | `public/openings.json` (464 KB): 3,865 named lines from Lichess's chess-openings list (CC0-1.0), keyed by position so transpositions match. A game's opening is the deepest named position it reached; it leaves the book at its first move into an unknown position. The phase rule now uses it (opening until move 12 or the end of the book, at most 15). Ledger: top openings by colour with score, win % lost per move after the book, first move with White, replies to 1.e4 and 1.d4. Review names the opening |
| Tips | All 24 templates with the spec's gates (5 games for any tip; 10 for most; 150 moves in a phase; 8 tactic chances; 5 timed games with 30 low-time moves; 5 games in an opening). Tips are worked out over all games, so the filter only changes the ledger |
| Picking | Up to 2 weaknesses from different groups and 1 strength, weaknesses ranked by a rough cost per game times how often, ties by group order. The shown set changes at most once a day. A weakness retires when its stat improves by a third or it has been off for 10 games, leaving a progress note for a week, and rests 14 days. One stuck for 30 days steps aside for 14. **Not now** hides one for 14 days and the slot refills at once. Tip state is in `localStorage` |
| Review tip | One line under the summary when a move of yours in that game matches a shown weakness ("Move 7 is the same pattern as your tip about early mistakes."); tapping it jumps there |

Built 30 Nov. 44 checks pass (`npm test`, adding tip gates, templates, the time-control suggestion, picking, the daily limit, retiring, rotating, Not now, the review tip and the opening lookup), and the build type-checks.

Checked in the browser with the 24 test games: three tips show (Loose moved piece, Early trouble, Comebacks); Not now hides Loose moved piece for 14 days and Many openings takes the slot; review shows "English Opening: Great Snake Variation" and the review tip jumps to 7. Qh5; no console errors.

Shortcuts:
- Tip scores are rough costs, good enough to rank three tips.
- Insights recomputes every game's facts each time it opens; cache per game if it gets slow past a few hundred games.

## Plan 8 · Step 4, the Study Desk UI kit

**Goal:** replace the plain controls with the desk objects from [ui-kit.md](ui-kit.md) and the approved mockups (Home, Game, Review, Insights and the Kit sheet). The look changes; play, review and coaching keep working as they do now. Built in two commits, 4a then 4b.

**How:** plain TypeScript and CSS, as now. Native `button`, `dialog` and radio inputs give the behaviour, and CSS transitions give the motion. No React, React Aria or GSAP: the app was never React, and the PRD already says native elements supply the behaviour. Where the mockups and ui-kit.md differ, the mockups win: everyday controls over leather are amber glass with a brass hairline, as on the Kit sheet, and solid satin brass is kept for main actions (take your seat, show best move).

**Needs your OK:**
- **Fonts (download):** Cormorant Garamond, Cormorant SC, EB Garamond and Bodoni Moda from Fontsource on npm (SIL Open Font License), Latin only and just the weights used, about 400 KB. They're bundled with the app so it works offline.
- **Textures (no download):** a script bakes the mockups' own leather, cloth and paper grain into small tileable WebP files, under 120 KB each, as the kit's build notes say. Real CC0 scans can replace them later if they look flat.

### 4a · Foundation, Home and Game

| Area | Behaviour |
| --- | --- |
| Tokens | `src/tokens.css` holds every colour, type, space, depth and easing token from the kit; components use only tokens. Shared states for every control: pressed (1 px down, 90 ms down and 140 ms up), keyboard focus (a gilt rule outside the object), disabled (patina) |
| Room light | A cool window wash from the left and a warm fire edge from the right that flickers over 3.1 s. It holds still with reduced motion |
| Ink marks | Hand-drawn SVG rings and underlines, three variants of each, drawn on in 220 / 160 ms. Used for every choice |
| Home (new) | The board at the top, a "good evening" greeting by time of day and "The fire is lit." The invitation card: opponent name ("against *Club player*"), a side row, a level row i–viii ringed in red ink, a clock row underlined, and a brass **take your seat** plaque. Book spines below: **resume** (only when a game is in progress: "move 14 · against level v"), **pass and play** (the card switches to "which side are you?"), **insights** ("accuracy 79% · 3 tips") and **saved games**. A brass button opens settings |
| Game, phone | Top rail with a back button to Home, a nameplate ("club player · level v · 10 min") and a sound toggle, then the opponent's medallion, name, level line and clock. Bottom rail with your medallion, name, turn lamp with "your move", and clock. Below that a scoresheet strip with the last 4 half-moves (latest in oxblood, underlined; tap opens the full sheet) and plaques for undo, hint and resign. The 3D board fills the space between the rails and refits itself |
| Game details | Clocks in brass bezels: running gets a halo and a pressed top button; under 20 s the digits turn red and tenths show; a flag drops on time loss. A lamp-light ring circles the bot's medallion while it thinks. Material count (+2) in italic beside each name. In pass and play the rails swap with the turning camera |
| Tablet and desktop | Tablet: the phone layout, centred. Desktop and phone landscape: board on the left, a 380 px leather panel on the right (300 px in landscape) with the opponent at the top, the full scoresheet in two columns in the middle and you at the bottom |
| Letters and slips | Game end, resign (now asks first) and promotion use the letter dialog; game end gets a wax seal with the result and keeps the "how human" rating. Status lines ("Game saved", import results) become paper slips that slide out for 3 s |
| Settings, for now | The Tune drawer moves into a card behind the settings button, unchanged inside. 4b turns it into desk objects |
| Kit page | `kit.html` (dev only) shows every component in every state, for a side-by-side check with the mockup Kit sheet |

Built 30 Nov. `npm test` (44 checks) and the build pass.

Checked in the browser at 390 × 844, 768 × 1024 and 1456 × 827:
- Home matches the mockup layout, and the ink marks redraw on each choice.
- A bot game: the bot thinks with its lamp and ring, the clocks run, and the strip and full sheet fill in.
- Back to Home mid-game, then **resume** puts the game back and the bot replies.
- An untimed pass-and-play game: undo and hint show, the camera turns, and the rails swap names.
- Resign asks first; the end letter carries the wax seal.
- Loss on time: the flag drops, with red tenths.
- The desktop and tablet layouts, the settings letter and the promotion tray. No console errors.

Fonts are 257 KB in all, and the three textures 47 KB.

Fixed on the way:
- At game end the running clock lost the time already used. That bug was older than this step.
- "1 games saved".

Shortcuts:
- Medallions show a king glyph, not a name; the app has no player names yet.
- Pieces on the promotion tray are font glyphs, not small renders.
- Phone landscape uses a 300 px panel that scrolls when it can't fit everything.

### 4b · Review, Insights, Practice, settings and keyboard play

| Area | Behaviour |
| --- | --- |
| Review | Header "The post-mortem" with "won · level v · 34 moves" and a back button. Two enamel accuracy gauges (you, opponent). Ribbon tabs: **summary** (ink graph of the game with blunders ringed, tap to jump; counts of best, good, inaccuracies, mistakes, blunders) and **moves** (the full scoresheet with quality marks in the margin). Under the board, a move card: the move, its label, winning chance before → after, one sentence from its motif tag ("Your queen moved and left the knight on e5 undefended."), the better move, and **show best move** / **practise this**. The eval gauge becomes a brass rule with an ivory marker |
| Insights | The ledger sheet from the mockup: "your last 20 games", the filter as an ink row, accuracy with its trend, the tips as margin notes with a brass clip, a star or red dot and "Try this:". Then the detail: accuracy by phase, time under the clock (timed games only), a Solid-to-Attacking scale under the style line, and openings by colour |
| Practice | An index card: "card 3 of 12", what to find, "from your game of 12 Nov". Solved gets a red "solved" stamp; a wrong move gets a pencil tick and "not this one" |
| Saved games | Ledger rows: date, opponent, result, accuracy |
| Settings | Lever switches (sound, always promote to a queen), a brass volume knob (master, a real slider for screen readers), camera as an ink row (turn, fast turn, fixed), and plaques for export and import. The motion sliders stay behind `?tune` in the address |
| Keyboard play | Arrow keys move a gilt frame over the board, Enter picks up and places, Escape cancels. Every move is read out in plain words ("white knight to f3, check"). The board is a grid of named squares for screen readers |

**Checks:** `npm test` and the build pass. In the browser, at 390 × 844, 768 × 1024 and 1440 × 900:
- Every screen side by side with its mockup, on the kit's review checklist.
- A full game against the bot and a full pass-and-play game.
- Review, Insights and Practice.
- A whole game played by keyboard alone.
- Contrast pairs as in the kit, and no console errors.

Built 30 Nov. `npm test` (46 checks, including new ones for the plain-word moves and the move card's "why" sentence) and the build pass.

Checked in the browser at 390 × 844, 768 × 1024 and 1456 × 715:
- Review: gauges, ribbon tabs, the ink graph with blunders ringed, counts, the move card with its winning chances, the "why" sentence and the better move, and the brass eval rule. On desktop it sits in the side panel.
- Insights: the filter row, the accuracy gauge and trend, tips as margin notes, phase bars, the style scale, openings and the ledger.
- Practice: the index card, and a solve stamped "solved".
- Saved games as ledger rows, and Settings: levers, the volume knob, camera and pace as ink rows. The motion sliders show only with `?tune`.
- Keyboard play in a bot game, a pass-and-play game and Practice. Every move, the bot's included, is read out ("black knight to c6"). No console errors.

Also:
- Back on an away screen returns to where you came from: Insights, or the review you left for Practice.
- Move speed (relaxed, standard, brisk, instant) became a "pace" ink row in Settings, since motion-spec makes it a player setting.
- When the current move has nothing to say, its review tip shows in the move card.

Shortcuts:
- The eval rule is horizontal on desktop too, under the panel's pages, not vertical beside the board.
- Practice cards show no small 2D diagram, because the 3D board above them already shows the position.
- There is one volume knob (master), not three.
- The mockup's "export this game" button on Review was left out; the export in Settings covers it.
- Tapping the ink graph is pointer-only. The moves page gives keyboard and screen reader access to the same moves.
- Ledger rows have a dotted rule, not a dotted leader.
- The full keyboard game was checked move by move through the board grid, not over a whole game.

**Left for step 5 (phone polish):**
- The brass click, paper and nib sounds, and the room sounds.
- Haptics.
- A larger-text setting.
- A reduced-motion override.
- The brass highlight that follows the pointer or the phone's tilt.

**Left until it exists:** the draw plaque and wax seal (there are no draw offers yet). The captured-piece tray, since the 3D board already lines up captured pieces.

## Plan 9 · Step 5, phone polish

Approved 1 Dec.

**Goal:** the app installs from a link, works with no network, and feels finished in the hand: room sounds, interface sounds, haptics, larger text, calm motion and a battery-friendly board. Built in two commits, 5a then 5b.

**How:** plain TypeScript and CSS, as now. No new runtime dependencies: the service worker is hand-written (about 40 lines) with a list of files that a small script writes after each build, not Workbox or vite-plugin-pwa.

**Needs your OK:**
- **Sounds (download):** CC0 clips only, so no credits are needed. Fire: "Campfire 01" by HECKFRICKER (seamless, low roar rolled off). Rain: "Rain on Window Loop" by alxl (OpenGameArt). Brass click, paper slide and nib scratch: cut from CC0 packs (Kenney's interface and RPG sets, or Freesound CC0 clips), using Freesound's free previews as for v0.1, so no account is needed. Cut and levelled the same way as v0.1, about 3 MB in all.
- **Offline size:** the first visit after install downloads about 33 MB (engines 24 MB, the 3D set 5 MB, the rest), then nothing again until an update.
- **Offline needs HTTPS:** phones only allow a service worker on a secure address, so offline works once the app is on GitHub Pages, not over Wi-Fi from this Mac. This step adds the Pages workflow file but doesn't push or make the repo public; you decide when.

### 5a · Install, offline and battery

| Area | Behaviour |
| --- | --- |
| Install | A web manifest (name, oxblood theme colour, standalone, portrait) and icons (192, 512, maskable and the Apple touch icon) rendered from the Study Set king on leather. Opens full screen from the home screen on Android and iPhone |
| Offline | The service worker stores the whole build on first visit, engines, 3D set and sounds included, and serves it from the device after that. A new version downloads in the background and takes over on the next launch, with a paper slip "Updated". Old copies are removed |
| Keep data | Asks the browser to keep the app's storage (`navigator.storage.persist`), so iOS is less likely to clear saved games |
| Battery | The board stops drawing when nothing moves; the fire flicker keeps going at 20 fps. Drawing resumes at full rate on any touch, move, camera turn or animation. Closes the ponytail note in `scene.ts` |
| Pages | `.github/workflows/pages.yml` builds `app/` and publishes `dist/` to GitHub Pages. Unused until the repo is public |

Built 1 Dec. `npm test` (46 checks) and the build pass; the build now ends by writing `dist/sw.js` with 66 files.

Checked in Chrome on the production build (`vite preview`):
- All 66 files stored on the first visit (36 MB in storage).
- With the server stopped: Home loads, a bot game starts and the bot replies, Insights and Practice open, and a finished game is analysed by Stockfish and opens in Review with its opening name. No console errors.
- A changed build downloads in the background and waits; the next launch reloads once, shows "Updated" and removes the old copy.
- The board draws at 18 fps when idle and 61 fps while the pointer moves.

Changed on the way:
- The manifest has no orientation lock, since phone landscape has its own layout.
- The Pages workflow also builds the Maia3 model (`npm run model`), because the model isn't in the repo.
- Clearing old copies leaves maia3-js's own cache alone.

Shortcuts:
- An update waiting on an iPhone home-screen app takes over only when the app is fully closed and opened again.
- Chrome on a Mac didn't grant persistent storage (it decides by how much the site is used); it can't be checked on iPhone from here.

### 5b · Sounds, haptics, text and motion

| Area | Behaviour |
| --- | --- |
| Room | Fire and rain as quiet loops (-30 dB) that cross-fade at the loop point. Off by default; a "room" lever and its own knob in Settings. Paused when the app is hidden. Room tone is left out: under fire and rain it can't be heard |
| Interface sounds | Brass click on plaques and buttons (-20 dB), paper slide when a letter or card opens and closes (-22 dB), a very short nib scratch as an ink mark draws (-26 dB). They follow the master knob and the sound lever |
| Haptics | A "haptics" lever, on by default. 10 ms on place, 20 ms on capture, on your own moves and the bot's. Android uses the vibration API. iPhone Safari has none; there is a trick (toggling a hidden iOS switch control gives a system tick) that only fires on your own taps. I'll wire it, but it can't be checked from this Mac, so it may do nothing until the Capacitor shell |
| Larger text | A "larger text" lever: +2 px on every size token and the hard-coded sizes moved onto tokens. Rails and plaques grow to fit |
| Calm motion | A "motion" ink row: follow device, calm, full. Calm uses the existing reduced-motion paths (flat glides, cross-fade camera, no flicker or spin), now switched by a class on the page instead of only the system setting |
| Brass light | The highlight on brass follows the pointer on desktop (6 px at most) and sweeps once across a plaque when pressed. On phones it follows the tilt on Android; iPhone asks for motion permission, so it stays still there rather than pop a permission prompt. Off in calm motion |

**Checks:** `npm test` and the build pass. In the browser at 390 × 844 and 1440 × 900:
- The production build from `vite preview`: install prompt offered, then stop the server and reload: Home, a bot game, review and Practice all work offline.
- A new build replaces the old one on the next load and shows "Updated".
- The frame counter drops to about 20 fps when idle and returns to 60 on a move.
- Each new sound plays at its level; room on, off and the app hidden; mute silences everything.
- Larger text on every screen without clipping, and calm motion on and off over the system setting.

**Not in this step:** Capacitor shells, the three separate volume knobs (pieces, interface, room under master: this has master plus room), and draw offers.

Built 1 Dec. `npm test` (47 checks, one new for calm moves) and the build pass. The new sounds are 632 KB; the room loops are only fetched and decoded once the room is turned on.

Checked in Chrome at 390 × 844 and 1456 × 715:
- Settings: the room, haptics and larger text levers, the room knob, and the motion row (device, calm, full), all kept between visits. Turning the room on fetches the two loops.
- Larger text on Home, the game rails, Review, Insights, Practice and Settings. Nothing clips; the Review subtitle shortens with its ellipsis, as before.
- Calm: a knight move takes 359 ms (160 ms flat glide plus settle) against 570 ms in full motion. The camera cross-fades and the flicker stops.
- The brass light follows the mouse by up to 6 px and stays still in calm; a press sweeps a gleam across the plaque.
- No console errors.

Not checked: the sounds by ear (I can't hear them; they're cut to the kit's levels, and each is in `sounds/CREDITS.md` if one needs swapping), and haptics, which need a phone.

Changed on the way:
- Calm motion had no piece path yet (only the camera and CSS had one), so it was added: a flat 160 ms glide, captured pieces and castling rooks stay low, no tilt, a still check glow, and the losing king stays up.
- Kenney's site blocks scripted downloads, so the brass click and paper come from Freesound CC0 clips.
- The nib scratch plays only when you mark a choice, not on every scoresheet underline, so it doesn't stack on every move.
- Game end ducks the room 6 dB for 4 s, as the kit's sound table says.

Shortcuts:
- The interface sounds use the master knob only.
- The fire loop is 30 s and the rain 9 s; listen for repeats on a long game.
- Captured pieces in calm glide low to their row; they don't fade out and back in as motion-spec describes.
