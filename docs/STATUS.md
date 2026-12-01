# Status (1 Dec 2026)

Planning and design are done. The feel prototype is built in [`../app/`](../app/) (29 Nov) and is ready to play on phones. The docs in this folder were exported from the project's Claude Docs on 29 Nov 2026; the online originals may be edited later, so treat them as the latest copy only until then.

## Docs

| File | What it covers |
| --- | --- |
| [PRD.md](PRD.md) | Product requirements, scope, phases and all decisions |
| [ui-kit.md](ui-kit.md) | Study Desk UI Kit: materials, tokens, layout, 26 components |
| [motion-spec.md](motion-spec.md) | Piece motion, camera, sound sync, performance tiers |
| [coaching-spec.md](coaching-spec.md) | Stats, 24 coaching tips, Practice mode |
| [sound-plan.md](sound-plan.md) | Sound sources and licences |
| [bot-levels.md](bot-levels.md) | Eight bot levels (Maia3 + Stockfish) |
| [maia3-test-findings.md](maia3-test-findings.md) | Maia3 speed and strength test, changes to the level plan |
| [online-play.md](online-play.md) | Online invite games on Cloudflare Durable Objects |
| [3d-assets-plan.md](3d-assets-plan.md) | High-res 3D board and pieces plan |
| [PLANS.md](PLANS.md) | Every approved plan and its progress |

## Approved decisions

- **Name:** Fireside Chess.
- **Platform:** React + TypeScript + Vite, an offline PWA first, then Capacitor for Android and iOS. No app stores.
- **Look:** real-time 3D board from v1 (Three.js / react-three-fiber). Walnut & Brass in a cozy old-money study: lamp, rain at the window, fire. Every control is a desk object; nothing generic or AI-looking. Satin (modern) brass, not brushed.
- **Pieces:** the Study Set draft 3, 19th-century collector style, tall king and queen with brass collars, maple light side and ebonised walnut dark side. Wood must look like real wood (scanned CC0 veneers, not code-drawn grain).
- **Devices:** every player has an iPhone 17 class phone or similar, so the High tier is the default. 3D download up to 30 MB is fine.
- **Modes in v1:** bot, pass and play face to face (the camera tilts over the board to the mover's side and the panel turns to face them; turning round the table is a setting; owner taps their side first), Practice mode. Online play is phase 6.
- **Bots:** Maia3-5M (8-bit, via `maia3-js`) for levels 1 to 6, Stockfish lite for 7, 8 and game analysis. Total bot download about 26 MB.
- **Licence:** AGPL-3.0, so the source must be public once the app is shared with anyone.
- **Coaching:** all five proposals approved: 24 template tips, at most 3 shown, none during play.
- **Sounds:** the v0.1 set in [`../sounds/`](../sounds/), felt placements (`place_01` to `08`).
- **Motion:** spec approved with its defaults.
- **Data:** stored on the device, file export only.

## Next steps

1. **Feel prototype: built.** Play it on phones over Wi-Fi (see [`../app/README.md`](../app/README.md)), tune the motion in the Tune drawer, and have friends rate each bot level. Approved plans are in [PLANS.md](PLANS.md).
2. **Blender set: built** and in the prototype. The board and pieces are modelled in Blender with scanned CC0 veneers; the knight is approved, reflections use a CC0 HDRI, and the desk's light is baked. Open items are listed under Plan 3 in [PLANS.md](PLANS.md).
3. Phone checks still open: an iPhone run of the board phone test and the bot speed test.
4. **Step 1, core play: built** (Plan 5 in [PLANS.md](PLANS.md)): pass and play with the turning camera, undo and hints in untimed games, premoves, and games saved on the device with resume and file backup.
5. **Step 2, review: built** (Plan 6 in [PLANS.md](PLANS.md)): games are analysed in the background after they end, and a Games list opens any of them for replay with an eval bar, move marks, accuracy and the better move on mistakes.
6. **Step 3, insights, tips and Practice: built** (Plan 7 in [PLANS.md](PLANS.md)): stats over the last 20 games, the 24 tips with their picking rules, the review tip, opening names, and Practice from your own mistakes.
7. **Step 4, Study Desk UI kit: built** (Plan 8 in [PLANS.md](PLANS.md)):
   - 4a: tokens, self-hosted fonts and baked textures, a new Home screen (invitation card, book spines), the game rails with medallions, clocks, scoresheet and plaques, and letter dialogs.
   - 4b: Review, Insights and Practice to the mockups, saved games as ledger rows, settings as desk objects, and keyboard play with moves read out.
8. **Step 5, phone polish: built** (Plan 9 in [PLANS.md](PLANS.md)):
   - 5a: installable with an icon, fully offline after the first visit, updates at launch, and a board that idles at 20 fps. A GitHub Pages workflow is ready for when the repo goes public.
   - 5b: fire and rain in the room, brass click, paper and nib sounds, haptics, larger text, a calm motion setting and the brass light.

## Other files in this repo

- `mockups/`: the 3D mockup scene (`scene.js`) and a test render.
- `sounds/`: the v0.1 sound set as WAV and MP3, with `CREDITS.md`.
- `app/`: the feel prototype (Vite + TypeScript + three.js). The Study Set piece profiles now live in `app/src/profiles.js`.
- `prototypes/3d-plan/`: the phone test page and the piece render page.
- `prototypes/bot-spike/`: the Maia3 and Stockfish test scripts and results.

Interactive pages that only exist online (Study Set pieces, Piece Motion Lab, Sound Board, mood boards and mockups) are in the project's artifacts on claude.ai.
