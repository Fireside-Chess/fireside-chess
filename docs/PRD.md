# Premium Chess Game — PRD

Nov 29, 2026

## Summary

We build one web codebase that plays chess with a premium look, realistic motion and tactile sound, runs fully offline, and ships to Android and iOS without the app stores. The board, the pieces and the feel are the product; the rules, timer and bot are table stakes done well. Over time the app keeps every game on the device and tells the player how they play and where they lose.

**Goals for v1**

- A board that feels physical: pieces lift, glide and land with weight, and every move has a matching sound.
- Play a bot offline at eight levels, from about 400 to full strength, that lose the way people lose, with standard time controls.
- Save every game locally, show a useful report on the player's style and weaknesses, and let them practise their own mistakes.
- Installable on Android and iOS from a link, working with no network.

The owner answered the open questions on 28 Nov 2026 and made further decisions on 28 and 29 Nov; all are listed at the end and applied throughout.

## What changed since approval

The PRD was approved on 28 Nov; these later decisions are now written into every section below.

| Date | Area | Change |
| --- | --- | --- |
| 29 Nov | Practice mode | Added to v1: solve positions again from your own past mistakes |
| 29 Nov | Coaching | 24 template tips in six groups, at most 3 shown, first tip after 5 games, never during play |
| 29 Nov | Pass-and-play | The device owner taps their side before the game; games with no side picked are kept but not analysed |
| 29 Nov | Sounds | v0.1 set of 33 free-sourced takes; felt placements chosen (CC0, no credit needed) |
| 28 Nov | Bots | Maia3 plays levels 1 to 6, Stockfish checks them and plays 7 and 8; the source is public under AGPL-3.0 |
| 28 Nov | Online play | Cloudflare Durable Objects with PartyServer on the free plan; the server checks every move and owns the clock |
| 28 Nov | Look | Real-time 3D board from v1, high resolution in the real game; the setting is a cozy old-money study where every control is a desk object |

## Player, scope and non-goals

The players are you and friends you send a link to. They range from new players to club level, so the bot goes from a true beginner (under 800) to full strength.

**In scope for v1:** play vs bot, local pass-and-play on one device, chess clock, undo and hints in casual mode, game history, post-game review, a style and weakness report with up to three tips, Practice mode (solve positions from your own past mistakes), and the Walnut & Brass board in the study setting.

**Planned after v1:** online play with friends (phase 6) and extra board themes such as marble and midnight (phase 7); the 3D board and the turning two-player camera are in v1.

**Non-goals:** accounts and cloud sync (file export only), public matchmaking with strangers, app store listing, monetisation, an AI chat coach, tips during play.

## Experience pillars

The premium feel comes from four things working together; each gets its own acceptance bar in the build.

| Pillar | What the player feels | Concrete bar |
| --- | --- | --- |
| Look | A walnut and brass board on a green leather desk in a private study: lamp light, rain at the window, a fire glowing beside you | Real-time 3D with modelled pieces and 2K+ textures at full pixel ratio; every control drawn as a desk object; nothing that looks AI-generated or like a stock theme |
| Motion | Pieces have weight: lift, glide, settle; captures knock the piece aside; check has a subtle pulse | 60 fps on a mid-range phone; easing tuned per action; drag follows the finger with no lag; reduced-motion setting |
| Sound | Soft felt-bottomed pieces on wood, a rattle for captures, a clock tick under 10 seconds, fire and rain in the room | 8 felt placement variants and several takes of every other sound, rotated so repeats do not feel robotic; volume and mute; works offline |
| Touch | Clear feedback on every tap and drag | Haptic tick on pick-up and drop where the device allows (Android web and native shells; iOS needs the native shell) |

**Rendering (decided 28 Nov, revised):** the board is real-time 3D from v1 (Three.js, likely through React Three Fiber): lacquered walnut and maple, a brass inlay, turned pieces, soft shadows and reflections from a warm room light. In play the camera sits high behind your side; it tilts slightly with your finger or phone for depth. In pass-and-play and online games it turns to face whoever is to move. A flatter top-down camera stays as a setting for players who prefer it. In the real game the board must be high resolution: modelled pieces and scanned or 2K+ PBR wood textures, rendered at the phone's full pixel ratio, so it stays crisp on a modern screen (the mockup uses quick procedural textures). The setting is a private study (decided 28 Nov): a desk lamp overhead, rain at a window casting pane shadows across a green leather desk, and a fire glowing from the side. Every control is a real desk object: brass plaques, satin brass buttons with smoked amber glass, oxblood leather rails with gilt tooling, enamel clock faces, a cream scoresheet and cloth book-spine navigation. Nothing may feel AI-generated or like a generic theme. The kit borrows the mood of old-money interiors without any real brand's names or marks. Native HTML elements (`<button>`, `<dialog>`, `<input type=range>`, `<select>`) supply behaviour and accessibility, GSAP times the 2D motion and Bencho supplies UI sounds; every visible element is drawn for this app.

**Built to stay fast:** game logic, clock and storage stay separate from the 3D layer. The mockup pieces are built in code; for the real set we model them once in Blender with proper wood textures and load them as compressed models. Budget: 60 fps on phones from the last 4 years, with lower shadow quality as the fallback.

**Sound (decided 29 Nov):** piece sounds are the v0.1 set of 33 takes built from free Freesound clips (listening page; files in the project's chess-sounds folder). The owner chose the felt placements (place\_01 to 08, CC0, no credit needed) and approved the rest as is; the firmer placements are unused. Fire, rain and room tone also come from Freesound. Licence rule: CC0 first, CC BY with credits on an About screen, never non-commercial.

## Core features

| Feature | v1 behaviour |
| --- | --- |
| Play vs bot | Pick one of 8 levels and a colour; the bot thinks like a person, quick on recaptures and slower in sharp positions |
| Pass-and-play | Two players on one device, sitting face to face: the camera tilts over the board to the side to move and the controls turn to face that player, while each player's own rail faces them (a setting can turn the camera round the table instead); the device owner taps their side first so the game can be analysed |
| Timer | Presets: 1+0, 3+2, 5+0, 10+0, 15+10, 30+0 and untimed; increment support; low-time warning |
| Rules | Full rules incl. castling, en passant, promotion picker, threefold repetition, 50-move rule, insufficient material |
| Move aids | Legal-move dots, last-move highlight, premoves in timed games, optional hint and undo in casual mode |
| Review | Replay any game, engine evaluation bar, each move marked as best, good, inaccuracy, mistake or blunder; at most one tip, pointing at a move in that game that matches it |
| Insights | Stats over your last 20 games, a one-line style description and up to 3 tips (2 weaknesses, 1 strength), with a bot or friend filter |
| Practice (new) | Solve positions again from your own past mistakes; the review screen and tips link straight to them |
| Settings | Theme, sound, haptics, reduced motion, board coordinates, auto-queen |
| Backup | Export and import all games as a PGN or JSON file |

## Online play with friends (phase 6)

Online play is feasible and fits as a later phase; it is the one feature that needs a network. Decided (28 Nov): invite-link games with no accounts, run on Cloudflare Durable Objects with PartyServer on the free Workers plan. You start a game, share a link or a 6-letter code, your friend opens it and the game starts.

| Part | How it works |
| --- | --- |
| Game room | One Durable Object per invite code holds the game |
| Moves | The server checks every move with chess.js, so neither phone can cheat |
| Clock | The server owns the clock, credits up to about 1 s of lag per move, and an alarm ends the game when a flag falls |
| Reconnect | A seat token lets a player rejoin a dropped game |
| Fallback | Supabase Realtime with an Edge Function; free projects pause after about a week idle |
| Rejected | Firebase (no move checks on the free plan), Liveblocks (trusts the client, personal use only), peer-to-peer WebRTC (the host can cheat, and it needs a relay server) |

The comparison behind this is in Online invite games: service choice.

Both phones show the clock, but the server's time is the one that counts. Online games are saved and analysed like any other game. Chat, matchmaking with strangers and anti-cheat are out of scope.

## Tech path: browser to offline phones

Recommendation: one React + TypeScript web app, made an installable offline PWA from day one, then wrapped with Capacitor for an Android APK and, only if needed, an iOS build. The same code runs in all three.

| Step | What it is | Gives us | Limits |
| --- | --- | --- | --- |
| 1. Web app | Vite + React + TypeScript; board and animation in our own components | Fast iteration, share by link | Needs a network on first load |
| 2. PWA | Service worker caches the app, engine and sounds; manifest for Add to Home Screen | Fully offline on Android and iOS, no store, free | iOS Safari has no vibration API, so no haptics; iOS may clear storage for sites not added to the home screen |
| 3a. Android APK (Capacitor) | Same web code in a native shell, installed from a file or link | Haptics, safer storage, true app icon | Users must allow installs from unknown sources |
| 3b. iOS native (Capacitor) | Same shell built in Xcode | Haptics and safer storage on iOS | Outside the store means TestFlight, ad-hoc install (Apple developer account, about USD 99 a year) or free signing that expires every 7 days; EU users also have alternative marketplaces |

**Why this path:** the PWA alone already meets "offline on Android and iOS without a store". Capacitor adds the native touches (haptics, storage that is never evicted) and costs little because it reuses the web code. *(Apple and pricing details are from memory and should be re-checked before step 3b.)*

**Supporting libraries** *(proposed)*: chess.js for rules (BSD-2, also run on the online server), onnxruntime-web for Maia3, a motion library (GSAP or Motion, both free), the Web Audio API for low-latency sound, Dexie over IndexedDB for storage, vite-plugin-pwa for the service worker.

## Bots and difficulty (Maia3 plus Stockfish)

Decided (28 Nov): two engines, each in a Web Worker so the board never stutters, both fully offline. Maia3, a small network trained to play like a human of a given rating, picks the moves for levels 1 to 6. Stockfish checks those moves against a per-game mistake budget, plays levels 7 and 8, and analyses finished games.

**Build to use (updated 29 Nov after the [Maia3 test](maia3-test-findings.md)):** Stockfish lite single-threaded (about 1.8 MB) plus Maia3-5M shrunk to 8-bit (7.8 MB, via `maia3-js`) and the onnxruntime-web runtime (14.8 MB), about 26 MB together and about 10 MB compressed. Neither needs special cross-origin headers, so both work in an iOS home-screen PWA and in Capacitor.

**Difficulty levels** *(decided, 8 levels; names are placeholders)*:

| Level | Target rating | How it plays |
| --- | --- | --- |
| 1 · Newcomer | \~400 | Maia3 at its lowest rating plus a strong blunder model: ignores threats, grabs any capture |
| 2 · Learner | \~650 | Maia3 at a low rating plus a medium blunder model |
| 3 · Casual | \~900 | Maia3 at 900 with a light blunder model |
| 4 · Club novice | \~1100 | Maia3 at 1100; Stockfish caps kept mistakes at 1 to 2 a game |
| 5 · Club player | \~1400 | Maia3 at 1400; about 1 kept mistake a game |
| 6 · Strong club | \~1750 | Maia3 at 1800, sampled closer to its top move |
| 7 · Expert | \~2100 | Stockfish UCI\_Elo about 2000, with Maia3 breaking ties for a human style |
| 8 · Master | Full | Stockfish lite at full strength, 1 to 3 s a move |

Ratings are targets to calibrate in the feel prototype, with bot-vs-bot matches and friends rating how human each level felt. Still to test: how low Maia3's rating input behaves sensibly, and its speed on older phones. Full design: Bot difficulty levels.

**Licence (decided 28 Nov):** Maia3 is AGPL-3.0 and Stockfish is GPL-3.0, so the app's full source is published under AGPL-3.0. AGPL adds one duty on top of GPL: anyone who uses the app, including over the network in online play, must be able to get the source, which a public repository covers. chess.js is BSD-2. If AGPL is ever unwanted, Maia-1 (GPL-3.0, ratings 1100 to 1900) is the fallback.

## Game storage and player analysis

Every finished game is saved on the device, analysed once in the background by the Stockfish worker (depth 12 to 14, top 2 lines, about 25 seconds for a 40-move game), and rolled up into a report. Nothing leaves the device in v1.

**What we store per game:** moves as PGN, result and how it ended, time control and clock time left after each move, bot level and colour, opening name and code, date. After analysis: an evaluation per move and a label from the win % lost (inaccuracy 10 to 19, mistake 20 to 29, blunder 30 or more, tuned on the first 50 real games), plus a motif tag such as hanging piece or allowed fork.

**Where:** IndexedDB in the browser (via Dexie), with persistent-storage permission requested so the browser does not clear it; in the Capacitor shells the same store, or SQLite if volume grows. Export and import as a file is the backup, since there is no cloud.

**What the report shows** *(proposed)*:

| Insight | Built from |
| --- | --- |
| Accuracy per game and the trend over time | Average move quality per game |
| Weakest phase: opening, middlegame or endgame | Mistakes grouped by move number and material left |
| Openings: which you play, and win rate in each | Opening code per game |
| Time trouble: do mistakes rise under 30 seconds? | Clock time at each mistake |
| Recurring miss types: hanging pieces, missed captures, missed mates | Simple checks on each blunder position |
| Style: attacking or solid | Rate of checks, captures, sacrifices, pawn storms, early queen moves |
| Best and worst pieces | Which piece made the most mistakes |

**Tips and actionable feedback (decided 29 Nov):** the coaching spec defines 24 template tips in six groups: material safety, tactics, phases, openings, time and strengths. Each tip opens with the player's own numbers and ends with one action, for example "You lost material in 6 of your last 20 games by moving a piece that was guarding another. Before each move, check what your moved piece stops guarding." Tips are filled-in templates, so they work offline.

- Insights shows at most 3 tips: 2 weaknesses and 1 strength.
- Stats are visible after 1 game; the first tip needs 5 analysed games and most tips need 10. Stats use the last 20 games.
- The shown tips change at most once a day, stay at least 10 games or 14 days, and retire with a progress note once the player improves.
- The review screen shows at most one tip, pointing at a move in that game.
- No tips during play.
- Bot and friend games count the same, with a filter on Insights.
- In pass-and-play only the owner's side is analysed.

**Practice mode (added to v1, 29 Nov):** positions from the player's own past mistakes are kept to solve again. The tactics tip and the review screen link straight to them, and it works fully offline.

## Skills, tools and plugins by area

Short version: keep Claude's built-in frontend-design skill as the base and add Impeccable on top of it; add GSAP skills for motion; take UI sounds from Bencho and piece and room sounds from Freesound; use Matt Pocock's skills to turn this PRD into tickets. Most of the rest of the catalog overlaps or does not fit a game.

| Area | Use | Why | Overlaps and skip |
| --- | --- | --- | --- |
| Requirements | Built-in write-spec (used for this doc), then Matt Pocock's /grill-me and /to-tickets | Lean: stress-tests the PRD and splits it into build tickets | Superpowers, BMAD, gstack and elephant-goldfish all do spec-to-plan; pick one. BMAD and gstack are heavy for a solo app. Superpowers is worth adding only at build time for its test-first loop |
| Design system and mockups | Built-in frontend-design + Impeccable | Impeccable is built on frontend-design and adds a DESIGN.md plus 44 automatic checks, so the premium look stays consistent across screens | oil-ui is a good extra for turning "premium" into concrete choices during mockups. taste-skill and ui-ux-pro-max aim at marketing sites and overlap Impeccable; skip |
| Design review | Built-in design-critique and accessibility-review; jakubkrehel better-interface | Ranked critique of each mockup; contrast and touch-target checks for a phone game | All three overlap; one review pass per mockup is enough |
| Mockup canvas | HTML artifacts by default; Figma (connected) if you want to edit by hand | HTML mockups can already show real motion and sound | Mobbin for reference screens from shipped apps (paid) |
| Motion | GSAP skills; native `<dialog>`, CSS transitions and the View Transitions API for menus and dialogs | GSAP is free and strong at timelines (lift, glide, settle) | Motion (Framer) would also work; choose one. react-bits and animate-ui are for marketing pages, not board play |
| 3D pieces | Blender MCP to model the piece set and export compressed 3D models | High-resolution pieces for the live Three.js board | Babylon.js and model-viewer are not needed; Three.js draws the board |
| Sound | Bencho UI sounds (MIT) for menus; piece sounds from the v0.1 set built from Freesound clips; fire, rain and room tone from Freesound | Free and offline-friendly | ElevenLabs SFX and Artlist are paid alternatives; acedata Suno for ambient music only if wanted |
| Icons and assets | Iconoir (free SVG icons); Craftwork for textures | Consistent icon set for menus |  |
| Chess engine | Nothing in the catalog; Stockfish lite WASM, Maia3 through onnxruntime-web, and chess.js directly |  | claude-code-game-studios targets Godot, Unity and Unreal; skip |
| Insights screen | Built-in dataviz skill; dashboard-design skill for the stats layout | Honest, readable charts for accuracy trends and weaknesses | Product analytics (Amplitude, Pendo) are not needed for a private offline app |
| Build quality | Vercel agent skills for React best practices; built-in code-review |  | Apple skills (rshankras) only if we go native iOS |

**Premium UI kit (added 28 Nov):** from the catalog, the picks for the premium feel are GSAP for timed motion (piece arcs, sheet transitions), Bencho for tactile UI sounds and press states, Iconoir for icons and Craftwork for real textures. Blender MCP models the piece set; the Awwwards-3D skill covers Three.js plus GSAP patterns. Small details are built natively (trimmed 29 Nov): a short requestAnimationFrame counter for number tickers on clocks and stats, a CSS keyframe for the shimmer, `<dialog>` with CSS transitions and the View Transitions API for sheets, and native scrolling on the insights screen. Magic UI, Cult UI, Animate UI, React Bits, transitions-dev and Lenis are not needed. Vanta, Babylon.js and model-viewer are not needed: Three.js already draws the board.

## Phases

*The phases table (8 phases, 3 approval gates) is embedded in the online Claude Doc and did not come through in this export; see the online PRD.*

The first two gates are passed. The feel prototype starts only with your go-ahead, and the full build waits on it.

## Decisions (28 to 29 Nov 2026)

| # | Question | Decision |
| --- | --- | --- |
| 1 | Look | Real-time 3D board from v1 (revised 28 Nov after the first mockups looked too basic); camera faces whoever is to move in two-player games |
| 2 | Mood | Walnut & Brass chosen from three mocked-up directions, then widened to a cozy old-money study (green leather desk, lamp, rain at the window, fire); every control a desk object, nothing generic or AI-looking |
| 3 | Audience | You and friends |
| 4 | Licence | Source public under AGPL-3.0, because of Maia3 |
| 5 | iOS | PWA first |
| 6 | Modes | Bot and pass-and-play in v1; online with friends in phase 6 |
| 7 | Lowest level | True beginner, about 400 at level 1 |
| 8 | Analysis | Stats plus short rule-based tips and actionable feedback |
| 9 | Sync | File export only for now |
| 10 | Devices | Smooth on phones from the last 4 years |
| 11 | Bots | Maia3 for levels 1 to 6; Stockfish for levels 7 and 8 and for game analysis |
| 12 | Online service | Cloudflare Durable Objects with PartyServer, free plan |
| 13 | Coaching | Spec approved with all five proposals: 24 tips, at most 3 shown, none during play |
| 14 | Practice mode | Added to v1 |
| 15 | Pass-and-play owner | Owner taps their side first; games with no side picked are not analysed |
| 16 | Sounds | v0.1 set approved; felt placements chosen |

**Still open:** how low Maia3's rating input behaves sensibly and how fast it runs on older phones (Maia3 answered both in the [test findings](maia3-test-findings.md); phone timings are still to confirm on an iPhone). The name is decided: Fireside Chess. The Review and Insights mockups were restyled in the study look on 29 Nov.
