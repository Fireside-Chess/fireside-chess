# Fireside Chess: feel prototype

One playable board for tuning motion, sound and the bot levels with friends (Plan 1 in [../docs/PLANS.md](../docs/PLANS.md)).

## Run it

```sh
npm install        # also copies the Stockfish and ONNX Runtime files into public/
npm run model      # once: builds public/models/maia3_5m_int8.onnx (needs: pip install onnx onnxruntime)
npm run dev        # serves on this Mac and on your Wi-Fi
```

**On your phone:** join the same Wi-Fi network as the Mac and open the `Network:` address that `npm run dev` prints (for example `http://192.168.1.20:5173`). Sound starts after your first tap.

```sh
npm test           # motion planner checks
npm run build      # type-check and build into dist/ (about 34 MB: bot 26 MB, board and pieces 5 MB)
```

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
| `src/tokens.ts` | Every motion number from the motion spec, in one place. The Tune drawer edits these live. |
| `src/motion.ts` | Turns a chess move into a timeline: which piece moves, along which path, for how long, and which sound plays when |
| `src/scene.ts` | The study (code-built), the Blender board and pieces, timeline playback, drag and tap |
| `scripts/blender_set.py` | Builds the set in Blender: turned pieces, the scripted knight, the board, baked shading, GLB export |
| `scripts/blender_room.py` | Bakes the lamp, window, fire and HDRI light onto the desk and leather, with the board's and books' shadows |
| `src/sound.ts` | The v0.1 sounds from `../sounds/mp3`, timed to the moment a piece touches the board |
| `src/bot.ts`, `src/maia.worker.ts` | The 8 levels: Maia3 for levels 1–6 (always sampled), a Stockfish mistake check at levels 4–6, Stockfish for levels 7–8 |
| `src/main.ts` | Game flow, clock, promotion picker, end card and "felt human" rating, Tune drawer |

## Collecting feedback

After each game, the end card asks how human the bot felt (1–5) and for a note. Answers stay on the phone. **Copy all results** copies every game (PGN, level, rating, note, current motion values) to paste back into the chat.

## Not in the prototype yet

These wait for the full build, following the PRD phases:

- Pass-and-play camera turn
- Saved games, review, insights and Practice
- The Study Desk UI kit
- PWA and offline use
- Fire and rain ambience
- Calm motion
- Premoves

