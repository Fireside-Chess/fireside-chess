# Fireside Chess

The app opens on Home, the study: pick a side, level and clock on the invitation card and **take your seat**, or resume, switch to pass and play, or open Insights and saved games from the book spines. Play the bot or pass and play, with undo and hints in untimed games, premoves in timed bot games, and every game saved on the device. It started as the feel prototype (Plan 1) and gained core play in step 1 (Plan 5, [../docs/PLANS.md](../docs/PLANS.md)).

## Run it

```sh
npm install        # also copies the Stockfish and ONNX Runtime files into public/
npm run model      # once: builds public/models/maia3_5m_int8.onnx (needs: pip install onnx onnxruntime)
npm run dev        # serves on this Mac and on your Wi-Fi
```

**On your phone:** join the same Wi-Fi network as the Mac and open the `Network:` address that `npm run dev` prints (for example `http://192.168.1.20:5173`). Sound starts after your first tap.

```sh
npm test           # motion planner and game record checks
npm run build      # type-check and build into dist/ (about 34 MB: bot 26 MB, board and pieces 5 MB), then write dist/sw.js
npx vite preview   # serve the build on :4173 to try it installed and offline
```

**Offline:** the built app registers `sw.js`, which stores every file of the build on the first visit (`scripts/sw.js`, filled in by `scripts/sw-build.mjs`). Phones only allow this over HTTPS, so it works from GitHub Pages (`.github/workflows/pages.yml`) or on `localhost`, not from the Wi-Fi address. The dev server never registers it. `npm run icon` re-renders the app icon in Blender.

## Rebuilding the board and pieces

The board and Study Set live in `public/set/study-set.glb` (5.3 MB, committed). It is built from the approved draft 3 profiles in `src/profiles.js`:

```sh
npm run textures   # once: CC0 scanned veneers from Poly Haven into assets-src/textures/
npm run set        # export profiles, model and bake in Blender (headless), compress
```

This needs Blender (`brew install --cask blender`). KTX2 texture compression also needs KTX-Software's `ktx` tool, installed from the macOS `.pkg` on its GitHub releases page. Without it, `npm run set` packs WebP textures instead.

The desk and leather's light is baked in Blender too (about 3 minutes; rerun after moving a light in `src/scene.ts` or changing the board):

```sh
npm run room       # writes public/set/desk_lm.webp and leather_lm.webp
```

Reflections come from Poly Haven's CC0 `fireplace` HDRI in `public/env/`.

To check shapes before packing, render close-ups with `Blender -b assets-src/study-set.blend -P scripts/blender_preview.py -- out.png piece_w_n piece_b_n`.

## What's where

| File | What it does |
| --- | --- |
| `src/tokens.ts` | Every motion number from the motion spec, in one place. Settings › Motion tuning edits these live. |
| `src/motion.ts` | Turns a chess move into a timeline: which piece moves, along which path, for how long, and which sound plays when |
| `src/scene.ts` | The study (code-built), the Blender board and pieces, timeline playback, drag and tap |
| `scripts/blender_set.py` | Builds the set in Blender: turned pieces, the scripted knight, the board, baked shading, GLB export |
| `scripts/blender_room.py` | Bakes the lamp, window, fire and HDRI light onto the desk and leather, with the board's and books' shadows |
| `src/sound.ts` | The v0.1 sounds from `../sounds/mp3`, timed to the moment a piece touches the board; the interface sounds, the fire and rain loops (loaded only when the room is on) and haptics |
| `src/bot.ts`, `src/maia.worker.ts` | The 8 levels: Maia3 for levels 1–6 (always sampled), a Stockfish mistake check at levels 4–6, Stockfish for levels 7–8 |
| `src/main.ts` | Home and its invitation card, the game rails, game flow for bot and pass and play, clock, undo, hints, premoves, resume, the letters (end, resign, promotion, settings), export and import |
| `src/tokens.css`, `src/style.css` | The Study Desk UI kit: every colour, type, space and easing token, and the desk objects built from them (fonts self-hosted from Fontsource, OFL) |
| `src/ink.ts` | Hand-drawn ink rings and underlines that mark a choice |
| `scripts/textures-2d.mjs`, `src/ui/` | Bakes the leather, cloth and paper grain into small WebP tiles (needs `cwebp`) |
| `kit.html` | Dev only (`/kit.html` on the dev server): every kit component in every state |
| `src/record.ts` | The saved game record, PGN with clock times, undo depth, game result |
| `src/store.ts` | Saved games in IndexedDB |
| `src/review.ts` | Review maths: win % lost, move labels, accuracy, eval text |
| `src/review-screen.ts` | Background game analysis (Stockfish, depth 12, top 2 lines) and the review screen |
| `src/facts.ts` | Per-move coaching facts from the analysis: phase, time spent, motif tags, tactic chances |
| `src/stats.ts` | Stats over the last 20 eligible games, the style line, and Practice cards |
| `src/insights-screen.ts`, `src/practice.ts` | The Insights screen and Practice |
| `src/tips.ts` | The 24 coaching tips, and how they are picked, kept, retired and dismissed |
| `src/openings.ts`, `public/openings.json` | Opening names and ECO codes from Lichess's chess-openings list (CC0); rebuild with `node scripts/openings.mjs` |

## Collecting feedback

After each game, the end card asks how human the bot felt (1–5) and for a note. Answers are saved with the game on the phone. **Copy all results** copies every saved game (PGN, level, rating, note, current motion values) to paste back into the chat. **Export games** in Settings (the gear on Home) downloads the same games as a backup file, and **Import** reads one back.

**Saved games** (a book spine on Home, or **Review** on the end card) lists finished games. Opening one replays it on the board with an eval bar and a mark on every move; on a mistake or blunder the better move is drawn as an arrow. Arrow keys, Home and End step through it.

**Insights** shows stats over your last 20 analysed games (10 moves or more) with an accuracy graph and a style line, and analyses any finished game that isn't yet while it's open. **Practice** sets up positions from your own mistakes and missed winning moves; review has a **Practise this** button on those moves.

From 5 games on, Insights shows up to three tips (two weaknesses, one strength), each with your numbers and one thing to try; **Not now** hides one for 14 days. Review names the opening and, when a move in that game matches a current tip, links to it.

## Not built yet

- The Study Desk UI kit
- PWA and offline use
- Fire and rain ambience
- Calm motion

