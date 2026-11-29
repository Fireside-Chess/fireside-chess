# Maia3 bot test findings

Nov 29, 2026

**Go.** Maia3 works for levels 1 to 6. Its rating input keeps changing how it plays all the way down to 400, its levels are spaced about 175 to 260 rating points apart, and one move takes about 30 to 300 ms even on slow phones. The plan needs six small changes, listed below, and the download is about 26 MB rather than 12.5 MB.

## Speed on phones

Speed is not a risk. Even with the browser slowed 4x, one Maia3 move takes about 120 ms, well inside the planned 0.5 to 6 s think time. Phones at iPhone 17 level should be near the top row.

| Browser speed | Model file | Bot start-up | First move | Each move after (median) |
| --- | --- | --- | --- | --- |
| Full speed (one 2.1 GHz cloud server core; an iPhone 17 core is likely faster) | Small, 7.8 MB | 0.8 s | 0.11 s | 28 ms |
| Full speed | Medium, 12.2 MB | 1.1 s | 0.18 s | 42 ms |
| 4x slower (older mid-range phone) | Small | 3.2 s | 0.45 s | 120 ms |
| 6x slower | Small | 5.1 s | 0.96 s | 193 ms |
| 10x slower (worst case) | Small | 7.2 s | 1.5 s | 321 ms |
| 10x slower | Medium | 15.3 s | 1.8 s | 506 ms |

- **Use the small model.** I shrank the 5M model to 8-bit numbers. It is 7.8 MB instead of 22.6 MB, it is the fastest, and it picks the same top move as the full model 98.5% of the time on 200 test positions. The medium (16-bit) file was no better and slower.
- **Start-up is the slowest part.** Most of it is the browser compiling the 14.8 MB AI runtime. Start loading the bot in the background when the app opens, not when a game starts.
- **Real download size is about 26 MB, not 12.5 MB.** The bot levels doc left out the AI runtime. Totals: runtime 14.8 MB, Maia3 7.8 MB, Stockfish 1.8 MB, all downloaded once and cached offline. Compressed over the network it is about 10 MB.
- **Stockfish is fast enough.** In 0.2 s it searches 16 moves deep at full speed, far more than needed to check a move for a blunder.
- **No WebGPU needed.** The processor-only runtime is half the size of the GPU build and fast enough.

Timings came from a headless Chromium with CPU slowdown. Throttling did not apply to Stockfish, which runs in a background worker, so its numbers are full speed. The phone test page will give real numbers: Bot Speed Test.

## How Maia3 plays at low ratings

The rating input works all the way down to 400. Each step down makes the bot blunder more often, smoothly, with no floor where it stops changing. At 400 it blunders on about 1 move in 8, about half as often as a bot playing random legal moves.

I fed 300 positions from real Maia games to Maia3 at each rating and checked every move it might play with Stockfish. A blunder here means a move that drops at least 20 points of win chance, which is roughly a piece.

| Rating input | Blunder chance per move (sampled) | Blunder chance if it always plays its top move | Same top move as at 1100 |
| --- | --- | --- | --- |
| Random legal moves | 23% | n/a | n/a |
| 200 | 22% |  | 42% |
| 400 | 16% (12% on a second set) | 2% | 59% |
| 600 | 10% | 3% | 75% |
| 800 | 7% | 2% | 87% |
| 1100 | 5% | 2% | 100% |
| 1400 | 3.6% |  | 86% |
| 1800 | 2.6% | 0.7% | 77% |
| 2500 | 1.9% |  | 68% |

Three things follow from this:

1. **The bot must sample, never take the top move.** Played greedily, Maia3 at 400 blunders as rarely as at 1100. All the weakness lives in the spread of its choices. The plan already says to sample; this makes it a hard rule.
2. **Below 400 it turns into random moves.** At 200 it is almost as bad as random. Keep the lowest input at 400.
3. **Above about 2500 it gets worse, not better.** At 3000 it blunders more than at 2500, so 2200 to 2500 is the useful ceiling for Maia.

The mistakes look human, not random. In one 400-vs-600 game the 400 side opened with the classic beginner attack: bishop takes f7 check, then queen to h5. About a quarter of its blunders at 400 are greedy captures or checks (under a fifth at higher ratings). The rest are quiet moves that leave something open, which is how beginners lose. I only read a few sample games, so the "felt human" check with friends is still needed.

## Bot-vs-bot games

Neighbouring levels are well spaced: in every pairing the higher rating won 63 to 82% of the points, close to the 70 to 80% the plan aims for. Raw Maia3 stops getting stronger around 1800, so the top levels need Stockfish's help, as planned.

Each row is 30 games of sampled Maia3 against itself, colours alternating, every move checked by Stockfish.

| Match | Higher rating scored | Gap this implies | Blunders per game (lower / higher) |
| --- | --- | --- | --- |
| 400 vs 600 | 73% | about 175 | 5.2 / 4.6 |
| 600 vs 800 | 82% | about 260 | 2.6 / 1.9 |
| 800 vs 1100 | 75% | about 190 | 2.8 / 2.3 |
| 1100 vs 1400 | 73% | about 175 | 1.7 / 1.6 |
| 1400 vs 1800 | 63% | about 95 | 1.4 / 1.2 |
| 1800 vs 2200 | 78% | about 220 | 1.6 / 1.3 |
| 400 vs 800 | 87% | about 330 | 2.7 / 2.0 |

Against Stockfish at its weakest built-in setting (UCI\_Elo 1320, 0.1 s per move, 20 games each), Maia3 scored 10% at 1100, 25% at 1400, 45% at 1800 and 40% at 2200. The 2200 input did not beat 1800, which confirms that Maia alone tops out near level 6.

With 30 games a row, each gap is only good to about plus or minus 120 points, and all these ratings are relative to Maia itself. Whether "Maia 400" feels like a real 400 player can only be judged by people playing it.

## Changes to the level plan

The eight levels and their target ratings stay. Six details change.

| Part of the plan | Was | Now |
| --- | --- | --- |
| Model file | Maia3-5M fp16, 10.8 MB | Maia3-5M shrunk to 8-bit, 7.8 MB, via the `maia3-js` package |
| Total bot download | About 12.5 MB | About 26 MB (the AI runtime was missing), about 10 MB compressed |
| Blunder model at levels 1 to 3 | Always on, needed to reach 400 | Not needed at first. Maia3 at 400 already blunders about 5 times a game. Keep it as a tuning knob if friends find level 1 too strong |
| Sampling | Warm at low levels, cooler at level 6 | Always sample. Never use the top move alone, since that removes the weakness. Level 6 may sample slightly cooler |
| Rating inputs | 400 to 1800 | 400, 650, 900, 1100, 1400, 1800 for levels 1 to 6, nothing below 400 or above 2500 |
| Mistake budget | Stockfish caps kept mistakes at every Maia level | Only levels 4 to 6 need the cap: Maia's own blunder rates already match the budgets at 1 to 3. Level 6 gets the strictest cap, about 1 per game |

Levels 7 and 8 stay with Stockfish as planned. Maia3 alone cannot reach 2100, so level 7 keeps Stockfish in charge with Maia choosing between moves Stockfish rates as nearly equal.

**Bigger model, since everyone has fast phones.** You said your friends all have iPhone 17 class phones, so the 23M model is now an option. It should match human moves more closely, at about 4 times the work per move (roughly 120 ms on a fast phone) and about 23 MB once shrunk. I could not download it here because Hugging Face is blocked from my workspace, and the Maia authors give no per-size accuracy figures I could find. My suggestion is to ship 5M first, and try 23M in the feel prototype if the bots feel off.

## Still to check

- [ ] Run the Bot Speed Test on the owner's iPhone and Android and paste the results in the thread.
- [ ] Friends play each level in the feel prototype and rate "felt human" from 1 to 5.
- [ ] Try the 23M model in the prototype if levels feel too mechanical.
- [ ] Re-read the Maia3 weights licence before release. Its model card points to the code repository for the weights licence, and the ONNX copies say AGPL-3.0.

## How the test was run

- Model: Maia3-5M from the `maia3-js` npm package, run with ONNX Runtime 1.31 in Node and in headless Chromium (WebAssembly, 1 thread).
- Checker: Stockfish 16 natively for the analysis, Stockfish 19 lite single-threaded in the browser test.
- Positions: 300 positions from Maia self-play games at ratings 800 to 1850. Blunder = a move that loses at least 20 points of win chance on the Lichess win-chance scale.
- Games: 210 Maia-vs-Maia games and 80 games against Stockfish, every move sampled from Maia's policy with the move history passed in.

## Sources

- [Maia3 repository and UCI options](https://github.com/CSSLab/maia3)
- [Maia3-5M model card](https://huggingface.co/UofTCSSLab/Maia3-5M)
- [Maia3 ONNX builds and sizes](https://huggingface.co/bqrio/maia3-onnx)
- [maia3-js package](https://www.npmjs.com/package/maia3-js)
- [Chessformer paper](https://arxiv.org/abs/2605.19091)
- Bot difficulty levels, the plan this test checks
