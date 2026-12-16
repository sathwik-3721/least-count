# Multiplayer

Online play runs through Socket.io rooms on the game server. The browser and server talk only through the typed contract in `packages/protocol`.

## Rooms

- **Codes:** 5 characters from an alphabet that avoids look-alikes (no 0/O, 1/I/L), for example `K7QXP`.
- **Seats:** 2 to 8, people and bots. The host can add bots and set their level, change house rules, lock the room, remove players and pass the host role on.
- **Invites:** `https://<site>/?room=CODE`. The lobby has **Copy invite link**, plus **Share** where the device supports it. Older `#/join/CODE` links still work.
- **Between rounds:** everyone can tap **Ready**. The next round deals when every connected person is ready, or after 12 seconds. Nobody can skip the pause for the others, and a player who drops or leaves doesn't hold it up.
- **After a match:** the host can **Play again** (same seats and rules) or go **Back to the lobby** (change rules or seats first).
- **Limits:** the server caps the number of rooms (`MAX_ROOMS`, and `MAX_ROOMS_PER_IP` = 20 open rooms per network address) and keeps incoming messages small. After 20 wrong room codes in a minute (`MAX_WRONG_CODES`), an address can't join by code until the minute is over.

## Seats, reconnects and bots standing in

- Each browser tab keeps a secret token in `sessionStorage`. A refresh resumes the same seat, and every tab is its own player.
- **Seat hold:** if a player drops, their seat is held for **60 seconds**. After that:
  - in the lobby, the seat is freed;
  - mid-game, a **Medium bot plays the seat** until the player comes back.
- **Leaving** mid-game, or being removed by the host (allowed only once they're disconnected), turns the seat into a bot for the rest of the match, because seats can't change mid-match.
- **Host role:** passes to a connected player when the host leaves or their hold runs out. The room closes when no people are left.
- **Duplicated tab:** it shares the token, so the newest tab takes the seat and the old one is told it was replaced.
- **One seat per socket:** joining somewhere new puts your old seat offline (with the usual hold).

## Time and clocks

The server keeps all game time. It sends `turnElapsedMs` (how long ago the current turn began), not a timestamp, and the client counts from when the message arrived. So timers look right whatever each device's clock says.

After every deal, the first turn starts once the deal animation has played (`dealAnimationMs` in `protocol/src/room.ts`). Until then, `turnElapsedMs` is negative.

## Events

Every client request takes an acknowledgement callback and gets back `{ ok: true }` or `{ ok: false, error }`. A refused move or rule break comes back as an `error` message to show the player.

### Client → server

| Event | Who | Purpose |
|---|---|---|
| `room:create` `{ name, token, avatar? }` | Anyone | Create a room; the reply carries its `code` |
| `room:join` `{ code, name, token, avatar? }` | Anyone | Join, or rejoin with the same token. `avatar` (0–11, default 0) is shown on your seat; bots take the lowest free one |
| `room:resume` `{ code, token }` | Seated | Reclaim your seat after a refresh or dropped connection |
| `room:leave` | Seated | Leave the room |
| `room:update` `{ config?, locked? }` | Host | Change house rules (between games) or lock the room |
| `room:addBot` `{ level }` | Host | Add a bot (lobby) |
| `room:setBotLevel` `{ playerId, level }` | Host | Change a bot's level (lobby) |
| `room:kick` `{ playerId }` | Host | Remove a bot or player (lobby), or hand a disconnected player's seat to a bot (mid-game) |
| `room:transferHost` `{ playerId }` | Host | Make someone else host |
| `game:start` | Host | Deal the first match |
| `game:nextRound` | Anyone | "I'm ready" between rounds. Deals once every connected person is ready, or when the countdown ends |
| `game:rematch` | Host | After a match: a new match with the same seats and rules |
| `game:backToLobby` | Host | After a match: everyone back to the lobby |
| `game:action` `ClientAction` | Seated | A move: `SHOW`, `DROP { cardIds }`, `DRAW { source }`, `REENTER` |
| `room:react` `{ emoji }` | Seated | A quick emoji reaction (playing only, rate limited) |

### Server → client

| Event | Purpose |
|---|---|
| `room:state` `RoomView` | Sent after every change, built for each player |
| `room:removed` `{ reason }` | You lost your seat: `kicked`, `closed` or `replaced` |
| `room:reaction` `{ playerId, emoji }` | Someone at your table reacted |

## What a player receives: `RoomView`

`code`, `you`, `hostId`, `locked`, `status` (`lobby` or `playing`), `config`, `seats`, `matchNumber`, `ready` (who has tapped Ready between rounds), `turnElapsedMs`, and:

- `game`: **your** `PlayerView` of the match, never the full state.
- `log`: the move log, with other players' private text (the card they drew) removed.

## Reactions

Six fixed emojis (`REACTIONS`). Anything else is refused. The server rate limits each player to one a second and 5 in 10 seconds. Reactions are fire-and-forget: they never touch room state or the move log. Players can mute others' reactions.

## Security notes

- Every payload is validated on the server (`rooms/validate.ts`), and rule changes go through `resolveRuleConfig`, which refuses unknown keys and values.
- Clients only ever get their own `PlayerView`, never other hands or the deck.
- Match seeds are 128 random bits from `crypto.getRandomValues`. Room codes and player ids come from it too.
- Limits are counted per address, read from Cloudflare's `cf-connecting-ip` header (Render sits behind Cloudflare), or the socket's own address without it. `x-forwarded-for` isn't used, because clients can fake it.
- `room:resume` gives the same answer for an unknown room and an unknown token, so it can't be used to test codes.
- A bot's thinking time counts from the last move, so reconnecting over and over can't hold up the game.
- Seat tokens are per tab and never shown to other players.
