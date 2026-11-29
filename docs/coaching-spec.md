# Coaching tips and player stats

Nov 28, 2026

Coaching shows at most three short tips at a time, each built from the player's own numbers and ending with one thing to do next. It needs 5 analysed games before the first tip and 10 before most of them. Everything runs on the device from saved games and the offline engine, so it works with no connection and nothing leaves the phone except by file export.

## Principles and voice

- **Evidence first.** Every tip opens with a count or a percentage from the player's games, such as "in 6 of your last 10 games". No tip shows without the sample sizes in the thresholds section.
- **One action.** Each tip ends with a single concrete habit, drill or setting change the player can try this week. Never a list.
- **Warm and understated.** The voice of a patient club coach in a quiet study. Plain words, no exclamation marks, no emoji, no grades or scolding words such as "terrible" or "bad". Praise is specific and rare, so it means something.
- **Short.** Two sentences, about 40 words at most: what happens, then what to try.
- **Strengths too.** One of the three slots can name something the player does well, so the report describes a style and not only faults.
- **Templates only.** Tips are fixed templates filled with numbers, so they are predictable, testable and work offline. No generated text.

Template placeholders are written in braces, such as {count} or {phase}. Numbers below are starting values to tune once there are real games to test against.

## Data captured

Each finished game is analysed once in the background by the offline engine (Stockfish lite WASM), about 0.3 seconds per position at depth 12 to 14, with the top 2 lines (MultiPV 2). A 40-move game takes roughly 25 seconds on a recent phone. Results are stored with the game so stats never need the engine again.

**Per game**

| Field | Notes |
| --- | --- |
| Date, mode, opponent | Mode is bot (with level), pass and play, or online. Opponent is the bot level or a friend's name. |
| Player's colour and result | Win, loss or draw, plus how it ended: mate, resignation, time, stalemate, repetition, agreement. |
| Time control | Base and increment, or untimed. |
| Assists used | Undo count and hint count. Games with assists count for openings and style but not for accuracy or blunder stats. |
| Opening | ECO code and name from a bundled offline opening book, plus the ply where the game left the book. |
| Full move list | PGN with clock times per move. |

**Per move**

| Field | Notes |
| --- | --- |
| Eval before and after | Centipawns or mate-in, from the mover's side. |
| Best move and second-best move | With their evals, from MultiPV 2. |
| Win % before and after | Converted from centipawns with the usual logistic curve, so a 100 cp swing at +8 counts less than one at 0. |
| Win % lost | Before minus after, never below 0. This drives accuracy and move labels. |
| Move label | Best, good, inaccuracy (lost 10 to 19 win %), mistake (20 to 29), blunder (30 or more). |
| Phase | Opening, middlegame or endgame (definitions below). |
| Clock left and time spent | Seconds. |
| Motif tags | Rule-based tags explained under blunder types, such as hanging piece or allowed fork. |

**Phase rules.** Opening runs until move 12 or until the game leaves the opening book, whichever comes later, capped at move 15. Endgame starts when both sides together have 26 points or less of non-pawn material (queen 9, rook 5, bishop and knight 3) or when queens are off and each side has at most one rook and one minor piece. Everything between is middlegame.

Games under 10 moves, abandoned games, and games where the player is not known (see decisions) are stored but excluded from stats.

## Stats

Stats are computed over a rolling window of the player's last 20 eligible games, and compared with the 20 before that to show a trend. Each stat has a short name in code style that the tip rules refer to.

### Accuracy and errors

| Stat | How it is computed |
| --- | --- |
| `accuracy` | Average move accuracy, 0 to 100, from win % lost per move (the same idea as the common online accuracy score). Shown overall and per game. |
| `accuracy_phase` | `accuracy` split into opening, middlegame and endgame. The weakest phase is the one at least 8 points below the player's overall figure. |
| `errors_per_game` | Inaccuracies, mistakes and blunders per game, each counted separately. |
| `first_error_move` | Average move number of the first mistake or blunder in a game. Early numbers point to opening trouble. |
| `lead_lost` | Games where the player reached +3.0 or better and did not win. |
| `comebacks` | Games where the player was at -3.0 or worse and drew or won. A strength stat. |

### Blunder types

Each mistake or blunder gets at most one motif tag, checked in this order. Tags come from simple board checks on the position after the move and the engine's best reply line.

| Tag | Rule |
| --- | --- |
| `allowed_mate` | The engine finds a forced mate for the opponent that did not exist before the move. |
| `missed_mate` | A mate in 3 or less was available and not played. |
| `hung_moved_piece` | The piece just moved can be taken next move, and it is undefended or attacked by a cheaper piece. |
| `hung_left_behind` | A different piece can now be taken because the moved piece was its only defender. This is the PRD example. |
| `allowed_fork` | The engine's reply attacks two or more pieces (or king plus piece) that cannot all be saved. |
| `allowed_pin_skewer` | The engine's reply pins or skewers a piece along a line, winning material. |
| `missed_capture` | The opponent left material free and the player did not take it. |
| `back_rank` | The punishment is a rook or queen landing on the player's first rank with the king boxed in by its own pawns. |
| `king_exposed` | A pawn move in front of the castled king, followed by an eval drop of 20 win % or more within 4 moves. |
| `other` | None of the above. Counted but never the subject of a tip. |

### Missed tactics

| Stat | How it is computed |
| --- | --- |
| `tactic_chances` | Positions where the best move was worth at least 20 win % more than the second-best move. These are moments with one clear winning idea. |
| `tactic_found_rate` | Share of `tactic_chances` where the player found the best move. |
| `tactic_missed_by_motif` | Missed chances grouped by the motif of the best line: fork, pin or skewer, discovered attack, mate threat, free material. |

### Openings

| Stat | How it is computed |
| --- | --- |
| `opening_record` | Wins, draws and losses per opening family and colour. |
| `opening_accuracy` | `accuracy` over the opening phase, per opening family. |
| `out_of_book_drop` | Average win % lost in the 5 moves after leaving the book. Shows whether the player is lost when the known moves run out. |
| `repertoire` | The player's most common first move with White and replies to 1.e4 and 1.d4 with Black. |

### Time

Time stats use timed games only.

| Stat | How it is computed |
| --- | --- |
| `low_time_accuracy` | `accuracy` on moves made with less than 30 seconds or under 10% of base time, whichever is larger, compared with `accuracy` on all other moves. |
| `time_losses` | Games lost on time. |
| `opening_time_spent` | Share of total thinking time used in the first 10 moves. |
| `fast_blunders` | Mistakes and blunders made in under 3 seconds while more than 2 minutes were left. These are impatience, not time trouble. |

### Style

Style stats describe the player and are never framed as faults on their own.

| Stat | How it is computed |
| --- | --- |
| `castle_move` | Average move number of castling, and share of games with no castling by move 15. |
| `early_queen` | Share of games where the queen moves before move 6. |
| `trade_rate` | Captures per game in the middlegame relative to the player's opponents. High means simplifying, low means keeping tension. |
| `aggression` | Share of moves that give check, capture or advance a pawn toward the enemy king. |
| `game_length` | Average moves per game, and share of games reaching an endgame. |
| `result_by_colour` | Score with White and with Black. |

A style line on the Insights screen combines these into one plain description, such as "You castle late, keep pieces on the board and prefer attacking the king."

## When a tip can show

A tip shows only when the pattern is both common enough and backed by enough games. Until then the Insights screen shows stats with a quiet note, such as "Play 3 more games for your first tips."

| Gate | Value |
| --- | --- |
| Stats visible | 1 analysed game. Trends need 10. |
| Any tip | 5 eligible analysed games. |
| Most weakness tips | 10 eligible games, with the pattern in at least 30% of them and at least 3 times in total. |
| Phase tips | 10 games, and at least 150 moves in the phase being judged. |
| Opening tips | 5 games in that opening family with that colour. |
| Time tips | 5 timed games, and at least 30 moves made in low time. |
| Tactic tips | At least 8 `tactic_chances` across the window. |
| Strength tips | 10 games, and the stat at least 10 points or 25% better than the player's own average elsewhere. |
| Progress notes | 10 games since the tip first showed. |

The player's own baseline is always the comparison. Tips never compare the player with other people, because there is no shared data and the audience is a small circle of friends.

## Tip rules

There are 24 tips in six groups. Each row gives the trigger and the stats it reads, the observation sentence, and the one next action. The gates from the section above apply on top of each trigger. {window} is the number of eligible games in the window, usually 20.

### Material safety

| Tip | Shows when | Says | Next action |
| --- | --- | --- | --- |
| M1 Loose moved piece | `hung_moved_piece` in 30% or more of games | In {games} of your last {window} games you lost material by moving a piece to a square where it could be taken. | Before you let go of a piece, look at every enemy piece that can reach its new square. |
| M2 Defender walked away | `hung_left_behind` in 30% or more of games | You lost material in {games} of your last {window} games by moving a piece that was guarding another. | Before each move, check what your moved piece stops guarding. |
| M3 Free material left | `missed_capture` 3 or more times, taken in under half of chances | Your opponents left material free {count} times in your last {window} games, and you took it {taken} times. | Start each move by asking what your opponent's last move left unguarded. |
| M4 Forks | `allowed_fork` in 30% or more of games | Forks cost you material in {games} of your last {window} games. | Look for any square where one enemy piece could attack two of yours, and cover it before it is used. |
| M5 Back rank | `back_rank` in 3 or more games | Your back rank was the weak point in {games} of your last {window} games. | Once rooks and queens are active, give your king an escape square with a quiet pawn move such as h3. |
| M6 Mate allowed | `allowed_mate` in 3 or more losses | {count} of your last {losses} losses ended in a mate you could have stopped a move earlier. | When an enemy queen or rook moves toward your king, look at every check they have next. |

### Tactics

| Tip | Shows when | Says | Next action |
| --- | --- | --- | --- |
| T1 Chances missed | `tactic_found_rate` under 40% | You had a clear winning move {chances} times in your last {window} games and found it {found} times. | Spend ten minutes a day on positions from your own games in Practice. |
| T2 One motif you miss | One motif is 40% or more of `tactic_missed_by_motif` | Most of the chances you missed were {motif}s, {motif\_count} of {missed}. | One line per motif. Fork: check every square your knights and queen can reach. Pin: look along each line from your long-range pieces to the enemy king and queen. Discovery: ask what moving each piece would uncover. |
| T3 Mate on the board | `missed_mate` 3 or more times | You had a mate in {n} or fewer {count} times and played something else. | Look at all your checks first, even the ones that seem to lose material. |

### Phases

| Tip | Shows when | Says | Next action |
| --- | --- | --- | --- |
| P1 Weakest phase | One phase in `accuracy_phase` is 8 or more points below `accuracy` | Your {phase} accuracy is {phase\_acc}, against {overall} across your games. | Opening: develop a new piece each move and castle by move 10. Middlegame: when nothing is attacked, improve your worst-placed piece. Endgame: bring your king to the centre as soon as the queens are off. |
| P2 Winning games slip | `lead_lost` 3 or more, and a third or more of winning positions | You were clearly winning in {ahead} games and won {converted} of them. | When ahead, trade pieces rather than pawns, and check your opponent's threats before each attack. |
| P3 Early trouble | `first_error_move` averages move 12 or earlier | Your first serious mistake comes at move {avg} on average. | For the next 10 games, finish developing and castle before you start anything sharp. |
| P4 King left open | `king_exposed` in 3 or more games | Pawn moves in front of your castled king led to trouble in {games} of your last {window} games. | Leave the three pawns in front of your king alone unless you are attacking with them. |

### Openings

| Tip | Shows when | Says | Next action |
| --- | --- | --- | --- |
| O1 Hard opening | Score in one family and colour is 30% or less and 15 points below overall | With {colour} against the {opening}, you have scored {score} from {games} games. | Replay the first 10 moves of your last loss in it, then try it three times against the bot at level {level}. |
| O2 Lost after the book | `out_of_book_drop` is at least twice the player's average loss per move | You play the known moves of your openings well, then give up {drop}% in the five moves after. | When the moves you know run out, take an extra minute to choose a plan before you move. |
| O3 Many openings | 6 or more different first moves with White in the window, and opening accuracy below overall | You have played {n} different openings with White in your last {window} games. | Choose one first move with White and keep it for 10 games. |

### Time

| Tip | Shows when | Says | Next action |
| --- | --- | --- | --- |
| C1 Low time | `low_time_accuracy` a third or more below normal | Your accuracy falls from {normal} to {low} when you have under {threshold} seconds. | Try {suggested} instead of {current} for a week. The suggestion adds an increment, or doubles the base if there already is one. |
| C2 Losses on time | `time_losses` 3 or more and a fifth or more of losses | {count} of your last {losses} losses were on time, {not\_lost} of them in positions that were not lost. | Aim to have half your time left at move 20. |
| C3 Slow start | `opening_time_spent` 35% or more | You spend {share}% of your time on the first 10 moves. | Play the opening moves you know at a steady pace, and save your thinking for the first new position. |
| C4 Quick mistakes | `fast_blunders` 3 or more and 30% or more of mistakes | {count} of your mistakes came on moves played in under 3 seconds with time to spare. | Before every capture or check, pause for one breath and look at your opponent's reply. |

### Strengths

At most one strength shows at a time.

| Tip | Shows when | Says | Next action |
| --- | --- | --- | --- |
| S1 Strong phase | One phase in `accuracy_phase` is 8 or more points above `accuracy` | Your {phase} is the strongest part of your game, at {phase\_acc} accuracy. | Steer toward it. Endgame: trade down when level. Opening or middlegame: choose sharper lines that reach it early. |
| S2 Comebacks | `comebacks` 3 or more | You saved {count} games from a lost position. You keep finding chances. | When behind, keep pieces on the board and set problems rather than trading. |
| S3 Sharp eye | `tactic_found_rate` 70% or more | You found {found} of {chances} winning tactics. | Try the bot one level up, at {level}. |
| S4 A good opening | Score 65% or more in one family and colour over 5 or more games | The {opening} suits you with {colour}, {score} from {games} games. | Keep it, and learn one new line in it this month. |

### Progress notes

When a weakness tip retires because the player improved, a one-line note takes its place for one week, for example "Pieces left undefended: 6 games in 20 before, 2 now." It has no next action and does not count toward the three slots.

## Picking and retiring tips

The Insights screen shows up to two weakness tips and one strength. Tips are recomputed after each analysed game, but the shown set changes at most once a day so it does not flicker.

1. **Find candidates.** Every tip whose trigger and gates pass is a candidate.
2. **Score weaknesses.** Score is the average win % the pattern costs per game in the window, times the share of games it appears in. Ties go to the group order: material safety, tactics, time, phases, openings.
3. **Keep one per group.** Only the highest-scoring tip from each group can show, so two material tips never crowd out everything else.
4. **Keep what is working on.** A tip already shown stays for at least 10 games or 14 days, whichever is longer, unless it retires, so the player has time to try the action.
5. **Retire on progress.** A weakness tip retires when its trigger has been false for 10 straight eligible games, or its stat improved by a third from when it first showed. A progress note replaces it.
6. **Rotate when stuck.** If a tip has shown for 30 days with no improvement, it steps aside for the next candidate for 14 days.
7. **Let the player dismiss.** "Not now" hides a tip for 14 days. It can come back after that if the pattern is still there.

**In the post-game review**, one tip at most is shown, and only when a move in that game is an example of a current tip. It points at that move: "Move 23 is the same pattern as your tip about pieces left undefended." This links the abstract habit to a position the player just felt.

## Decisions (approved 29 Nov)

The owner approved the spec and every proposal below on 29 Nov 2026.

- **Player in pass and play:** each device has one owner profile, and before a pass-and-play game the owner taps which side they are. Games with no side picked are kept but not analysed.
- **Practice mode:** added. It holds positions from the player's own mistakes to solve again, and T1 and the review links point to it. It needs adding to the PRD's v1 scope.
- **Bot and friend games:** count the same for all stats, with a filter on the Insights screen to view either one.
- **Move label thresholds:** 10, 20 and 30 win % for inaccuracy, mistake and blunder, tuned on the first 50 real games.
- **Tips during play:** never. Tips show only in review and on the Insights screen.
