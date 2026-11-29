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
