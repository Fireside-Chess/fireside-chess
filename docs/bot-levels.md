# Bot difficulty levels

Nov 28, 2026

## Recommendation

Use two engines side by side. **Maia3** (a small neural network trained to predict what a human of a given rating would play) picks the moves for levels 1 to 6. **Stockfish** checks those moves and decides how many real mistakes the bot is allowed to keep, and plays levels 7 and 8 on its own.

- Weak levels then lose the way people lose: a piece left hanging after a distracting move, a missed fork, a greedy pawn grab. They do not throw the queen away at random.
- Both engines run on the phone with no server. The two files add up to about 12.5 MB (Maia3-5M fp16 at 10.8 MB plus Stockfish lite single-threaded at about 1.7 MB).
- The catch is the licence. Maia3 is AGPL-3.0, which is fine for a free app shared with friends as long as its source code is published. If that is a problem, the older Maia-1 models (GPL-3.0, ratings 1100 to 1900) are the fallback.

Planned strengths run from about 400 to full strength in eight steps. All numbers below are targets to calibrate in testing, not measured results.

## What makes a weak bot feel human

A weak bot feels human when its mistakes have a reason the player can recognise. Engines weakened by randomness play near-perfect chess for ten moves, then drop a rook for nothing, which feels like cheating in both directions.

Goals for every level:

- **Plausible mistakes.** A bad move should be one a person of that rating might choose: missing a threat, over-valuing material, moving a defender away.
- **Consistent style.** A beginner should play like a beginner every move, not like a master who sometimes forgets the rules.
- **Punishable but not hopeless.** After the bot errs, the player should get a real chance to take advantage, and the bot should keep fighting.
- **Human pace.** Fast on obvious recaptures, slower in sharp positions.
- **Variety.** Different moves in the same position from game to game, so friends can't memorise a win.

Failure modes to avoid: random queen drops, perfect tactics paired with aimless strategy, instant moves every turn, playing on forever when completely lost, and a bot that never converts a won position.

## Approaches compared

No single method covers 400 to full strength well. Maia gives the human feel in the middle range, and Stockfish gives control and the top end.

| Approach | How it weakens | Human feel | Range it covers | Licence | Offline size |
| --- | --- | --- | --- | --- | --- |
| [Stockfish UCI\_Elo](https://raw.githubusercontent.com/gmh5225/chess-Stockfish/master/README.md) | Built-in strength limit, calibrated at 60s+0.6s and anchored to the CCRL 40/4 engine list | Low. Strong play with occasional odd moves | About 1320 and up (engine-list Elo, which feels stronger than the same human rating) | GPL-3.0 | \~1.7 MB lite single-threaded |
| Stockfish Skill Level 0 to 20 | Picks a weaker move from its own top candidates, more often at low levels | Low. Errors are random rather than human | Goes lower than UCI\_Elo but uncalibrated | GPL-3.0 | Same engine |
| Depth, node or time limits | Stops the search early | Medium-low. Misses deep tactics but never makes simple oversights | Roughly 1000 to 2000, hard to tune | GPL-3.0 | Same engine |
| Multi-PV sampling | Ask for the top 4 to 8 moves, pick one by weighted chance from their scores | Medium. Better than Skill Level but still an engine's idea of a mistake | Any, needs tuning | Our own code | None extra |
| Rule-based blunder model | Deliberate human-style blind spots: ignore the opponent's last threat, over-value captures, forget back-rank checks | Medium-high if written well | Best below 900 | Our own code | None extra |
| [Maia-1](https://github.com/CSSLab/maia-chess) | Nine networks trained on Lichess games at 1100 to 1900, one move with no search | High in its range | 1100 to 1900, and plays a bit stronger than its label because it plays the average move | GPL-3.0 | [ONNX](https://huggingface.co/cstr/maia-chess-onnx-opset15) per rating, size not stated (small) |
| [Maia-2](https://github.com/CSSLab/maia2) | One network, rating passed in as input for both players | High | Lichess ratings, one model | MIT | Python/PyTorch first, browser builds exist via ONNX |
| [Maia3](https://huggingface.co/UofTCSSLab/Maia3-5M) | Transformer, rating as input, 57.1% match with real human moves (family figure) | Highest of the options | Set by input, exact low end not stated | AGPL-3.0 | [5M model 10.8 MB fp16](https://huggingface.co/bqrio/maia3-onnx), runs in onnxruntime-web |

The Maia authors now recommend Maia3 for new projects. Maia models play the same move every time when run greedily, so we sample from their move probabilities instead of always taking the top move.

## The eight levels

Each step is about 200 to 300 rating points, so a player who beats one level about 70% of the time is ready for the next. Ratings are Lichess-style targets to calibrate, and names are placeholders for the app's own voice.

| Level | Target rating | Method | Kept mistakes per game | Character |
| --- | --- | --- | --- | --- |
| 1 · Newcomer | \~400 | Maia3 at its lowest rating, sampled warmly, plus the blunder model at full strength: often ignores threats, grabs any capture | 4 to 6 | Knows how the pieces move. Chases your queen, leaves pieces hanging, rarely sees checkmate coming |
| 2 · Learner | \~650 | Maia3 low rating plus blunder model at medium strength | 3 to 4 | Spots one-move threats about half the time. Trades whenever it can |
| 3 · Casual | \~900 | Maia3 at 900, light blunder model | 2 to 3 | Develops pieces, castles, still falls for forks and pins |
| 4 · Club novice | \~1100 | Maia3 at 1100, Stockfish caps kept mistakes | 1 to 2 | Plays sensible openings, punishes loose pieces, struggles in endgames |
| 5 · Club player | \~1400 | Maia3 at 1400, Stockfish caps kept mistakes | About 1 | Solid and patient. Mistakes come in complex middlegames and under time pressure |
| 6 · Strong club | \~1750 | Maia3 at 1800, sampled cooler | Under 1 | Positional ideas, sees two-move tactics, converts won endgames |
| 7 · Expert | \~2100 | Stockfish UCI\_Elo around 2000 (engine-list), with Maia3 breaking ties between near-equal moves for a human style | Rare | Hard to beat. Plays human-looking moves rather than engine moves |
| 8 · Master | Full | Stockfish lite at full strength, 1 to 3 s per move | None | No mercy. For analysis checks and showing off |

Kept mistakes means moves that lose more than about 1.5 pawns of value that the bot is allowed to play. Smaller inaccuracies are not counted and happen naturally from Maia.

## How the bot picks each move

For levels 1 to 6, every move goes through the same steps:

1. Maia3 lists the moves a player of the level's rating would likely play, with a chance for each. Illegal moves are filtered out.
2. The bot samples one move from that list. A warmer setting at low levels spreads the choice; a cooler one at level 6 keeps it near the top move.
3. Stockfish checks the chosen move with a short search (about 100 to 300 ms on a phone).
4. If the move loses more than about 1.5 pawns and the game's mistake budget is used up, the bot samples again from Maia's list without that move. Otherwise it plays the move.
5. Levels 1 to 3 also apply the blunder model before sampling: with a set chance, the bot "doesn't see" the opponent's last threat, so it judges the position as if that threat were absent.

Other behaviour:

- **Think time.** Wait 0.5 to 1 s on forced moves and recaptures, 2 to 6 s in positions with many good-looking options or a big gap between Maia's top choices. Slightly faster when the clock is low.
- **Mistake budget.** Spread across the game so mistakes don't come in a burst. A small "tilt" bump after the bot loses material makes a second mistake a little more likely, as with people.
- **Openings.** Maia's sampling already gives variety. For the first few moves, levels 4 to 8 can also use a small offline opening book weighted by how often real players choose each line.
- **Endgames.** Low levels keep their human weakness, so a 600 bot may fail to mate with king and rook. Levels 5 and up never kept-blunder in a won endgame.
- **Resign and draws.** Levels 1 to 3 never resign. Levels 4 and up resign after three moves at -6 pawns or worse, and accept draw offers only when Stockfish rates the position roughly equal or worse for them.
- **Takebacks and hints.** Allowed at levels 1 to 4 by default, off above that.
- **Later: "Match me".** Once the coaching stats estimate the player's rating from saved games, the app can suggest a level, or set Maia's rating input to that number directly for a fine-grained opponent.

## Licences, size and offline use

The recommended setup adds about 12.5 MB, runs fully offline after the first load, and needs no special server headers.

| Part | File | Size | Licence | Phone notes |
| --- | --- | --- | --- | --- |
| [Stockfish lite, single-threaded](https://unpkg.com/stockfish@19.0.1/README.md) | js + wasm | \~1.7 MB | GPL-3.0 | No SharedArrayBuffer or COOP/COEP headers needed, so it works in an iOS home-screen PWA and in Capacitor. Listed for iOS 16+ and Android |
| [Maia3-5M fp16](https://huggingface.co/bqrio/maia3-onnx) | ONNX | 10.8 MB | AGPL-3.0 | Runs with onnxruntime-web (WebAssembly, or WebGPU where present). Use graph optimisation level "basic", since higher levels hit a known fp16 bug |
| Fallback: [Maia-1](https://huggingface.co/cstr/maia-chess-onnx-opset15) 1100 to 1900 | ONNX per rating | Not stated, expected to be small | GPL-3.0 | Several files instead of one, no rating below 1100 |

- **Offline.** The service worker caches both files on first launch, and Capacitor bundles them in the app. Both fit comfortably in iOS PWA storage.
- **Licence impact.** The app is already GPL because of Stockfish, which the PRD accepted. Maia3's AGPL adds one duty: anyone who uses the app, including over the network for online play, must be able to get its source. Publishing the repository satisfies this.
- **Speed.** One Maia3-5M move prediction plus a short Stockfish check should fit well inside the think-time delay on a phone from the last four years, but this is an estimate to confirm in the prototype.

## Risks and how to check strength

The biggest unknown is how low Maia3's rating input can go and still behave sensibly. Levels 1 and 2 depend on the blunder model either way.

- [ ] Test Maia3 at rating inputs of 400, 600 and 800 and see whether the moves look like real beginners.
- [ ] Time one Maia3-5M prediction and a 200 ms Stockfish check on an older iPhone and a mid-range Android.
- [ ] Run bot-vs-bot matches of 100 games between neighbouring levels. Aim for the stronger level scoring about 70 to 80%.
- [ ] Anchor levels 5 to 8 against Stockfish UCI\_Elo settings, keeping in mind that engine-list Elo runs higher than human ratings.
- [ ] Have the owner and friends play each level and rate "felt human" from 1 to 5 after each game. Tune warmth and mistake budgets from that.

Other risks: Maia3 is new and its licence terms should be re-read before release; if AGPL is unwanted, swap in Maia-1 and extend levels 1 to 3 with the blunder model only.

## Sources

- [Maia-1 repository](https://github.com/CSSLab/maia-chess) and [Maia-1 ONNX exports](https://huggingface.co/cstr/maia-chess-onnx-opset15)
- [Maia-2 repository](https://github.com/CSSLab/maia2) and [Maia-2 in a browser app (Lichess blog)](https://lichess.org/@/HollowLeaf/blog/integrating-maia2-the-human-like-chess-engine-into-my-chess-application/zi3EhDn5)
- [Maia3-5M model card](https://huggingface.co/UofTCSSLab/Maia3-5M) and [Maia3 ONNX builds](https://huggingface.co/bqrio/maia3-onnx)
- [Stockfish option descriptions (README mirror)](https://raw.githubusercontent.com/gmh5225/chess-Stockfish/master/README.md)
- [Stockfish.js builds and sizes](https://unpkg.com/stockfish@19.0.1/README.md)
