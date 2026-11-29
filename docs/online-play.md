# Online invite games: service choice

Nov 28, 2026

Use **Cloudflare Durable Objects**, written with the small open-source PartyServer library (the code PartyKit became after it joined Cloudflare), on the free Workers plan. Each invite code becomes one tiny server that holds that game. It checks every move with chess.js, runs the clock itself and keeps the game saved, so players can't cheat the clock or play illegal moves.

It is the only option here that is free, never pauses and is the referee by default. The free plan allows 100,000 requests a day, and 20 incoming moves count as one request, which is thousands of times what a group of friends will use. The cost is a little server code, about 150 to 250 lines in TypeScript.

## What online play needs

Phase 6 of the PRD adds games with friends through an invite link or short code. Everything else in the app stays offline.

- **No accounts.** A player opens a link, picks a name, and plays.
- **Free.** A handful of friends will play maybe a few dozen games a month, so any free tier is far above real use.
- **Reconnect.** A phone that locks, switches to mobile data or reloads the page must rejoin the same game with the clock intact.
- **Fair clocks.** Lag must not cost a player time, and neither player can stop or edit the clock.
- **Low cheating risk.** Illegal moves are rejected. Engine help can't be blocked by any service, so it is out of scope.
- **Low setup and lock-in.** One person maintains this. The game logic should stay portable.

## Comparison

All five free tiers are far above what a few friends need, so the choice comes down to pausing, who referees the game, and effort. Rows are sorted best fit first.

| Option | Free tier (relevant parts) | Pauses or expires? | Who referees moves and clock | Reconnect | Setup effort | Lock-in |
| --- | --- | --- | --- | --- | --- | --- |
| [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing) + PartyServer | 100,000 requests/day (20 incoming WebSocket messages = 1), 13,000 GB-s/day, 5 GB storage. Idle hibernating objects aren't billed | No | The game server: authoritative by design | Socket reconnects to the same room; state is stored in the object | Medium: \~200 lines of server code, one deploy command | Low: plain WebSockets, chess.js logic is portable |
| [Supabase Realtime](https://supabase.com/docs/guides/realtime/limits) | 200 concurrent connections, 100 messages/s, [2 million messages/month](https://supabase.com/pricing) | **Yes**, [paused after a week with too little activity](https://supabase.com/kb/faqs/platform/free-project-pausing) | Clients, unless you add an Edge Function and database rules | Client library reconnects; game state lives in Postgres | Medium: tables, row rules, a function for move checks | Medium: Supabase client and Postgres schema |
| [Firebase Realtime Database](https://firebase.google.com/docs/database/usage/limits) (Spark) | 100 simultaneous connections | No | Clients; security rules can't validate chess moves, and Cloud Functions need the paid plan | Strong: offline cache and auto resync | Low | High: Firebase SDK and data model |
| [Liveblocks](https://liveblocks.io/docs/pricing/plans/free) | 500 monthly active rooms, 10 connections per room, 3,000 anonymous connections/month | Hard caps pause features until the next month | Clients: shared storage, no server logic | Good: built-in presence and resync | Low | High: Liveblocks storage API. Free plan shows a badge and is personal-use only |
| Peer-to-peer WebRTC (e.g. PeerJS) | Free public signaling servers, no SLA | Free servers come and go | One player's browser: that player can cheat | Weak: a dropped phone breaks the link and needs new signaling | High: signaling plus a TURN relay for strict mobile networks (paid or self-hosted) | Low |

The free-tier figures were read from each provider's page on 28 Nov 2026. The Firebase connection limit and Supabase monthly message figure were summarized from long pages, so check them again before relying on them.

## Fair clocks under lag

The server owns the clock and charges each player only for their own thinking time, measured on the player's phone and checked by the server. This is the method Lichess uses, simplified.

1. When a move arrives, the server records its own arrival time and deducts the elapsed time from the mover's clock.
2. The phone also sends how long the player actually thought. If that is shorter than the server's figure, the server credits back the difference, up to a lag allowance of about 1 second per move. That removes network delay without letting a phone claim free time.
3. The server sends both clock values and its timestamp with every move. Each phone counts down locally between updates, so the display stays smooth.
4. A Durable Object alarm fires when the side to move would run out, so a flag falls even if that player's phone has gone silent.
5. A disconnected player's clock keeps running, as in over-the-board chess. Optionally, the opponent can claim the win after 60 seconds away.

## Reconnects and cheating

With Durable Objects, both risks are handled on the server, so the app can stay simple.

- **Reconnect.** When a player joins, the server gives them a random seat token, which the phone stores with the game code. Rejoining with that token puts them back in their seat, and the server replies with the full position, move list and clocks. The game survives a server restart because each move is saved in the object's storage.
- **Wrong person in a seat.** The seat token is the only key. Someone with the link but no token can only watch.
- **Illegal moves or edited clocks.** The server checks every move with chess.js and ignores clock values from phones, except the capped lag credit.
- **Engine help.** No service can stop a player running Stockfish on another device. Among friends this is a trust matter. The app's own analysis could later flag games with unusually high engine agreement.

With Supabase, Firebase, Liveblocks or peer-to-peer, the phones referee each other, so a modified client could make illegal moves or freeze its clock unless extra server code is added.

## Setup effort, lock-in and fallback

Setup is a free Cloudflare account, one Worker with one Durable Object class, and a single deploy command. No card is needed on the free plan. When a daily limit is exceeded, requests fail until midnight UTC rather than billing.

Lock-in is low. The wire protocol is plain WebSocket messages (join, move, clock, resign, draw offer), and the move and clock rules live in a shared TypeScript module. Moving to another host later means re-hosting about 200 lines.

The fallback is Supabase Realtime with an Edge Function that checks moves, if Cloudflare ever stops fitting. Its main drawback is that the free project pauses after about a week without use, which is likely for occasional games with friends.

Nothing has been signed up for or built. This matches the PRD, where online play is phase 6.

## Sources

Read on 28 Nov 2026:

- [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing)
- [Durable Objects on the Workers Free plan](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier)
- [PartyKit is joining Cloudflare](https://blog.partykit.io/posts/partykit-is-joining-cloudflare/)
- [Supabase Realtime limits](https://supabase.com/docs/guides/realtime/limits)
- [Supabase pricing](https://supabase.com/pricing)
- [Supabase free project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)
- [Firebase Realtime Database limits](https://firebase.google.com/docs/database/usage/limits)
- [Liveblocks Free plan](https://liveblocks.io/docs/pricing/plans/free)
