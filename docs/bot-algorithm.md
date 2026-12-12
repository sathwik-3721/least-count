# How the Least Count bots play

The bots live in `packages/engine/src/BotPlayer.ts`. The entry point is `chooseBotAction(view, level, rng)`, and the levels are **Easy**, **Medium** and **Hard**.

**In short:** the bots don't search ahead. There's no minimax, no tree search, no learning. Each level is a set of **hand-written rules** (heuristics). Medium and Hard pick their drop by **one-step expected value**: which drop leaves the lowest hand after the draw that follows. Hard adds a **Monte Carlo simulation** to decide when calling Show is safe enough.

This fits the game. Least Count has hidden information (other hands, the deck order) and a short horizon (one drop, one draw), so a fast heuristic does well. It also decides in under a millisecond.

## What a bot can see

A bot decides from a `PlayerView`, the same view a person gets, never the full `GameState`. So a bot **can't cheat**: it never sees other players' hands or the order of the closed pile.

The one difference: whoever runs the game (the server, solo play or the simulator) builds the bot's view with `{ botMemory: true }`. That includes every card each opponent has taken from the open pile and still holds, which amounts to **perfect memory**. A person sees those cards only if the host turns on the "Picked-up cards: Shown" rule.

## The three decisions

On its turn a bot answers up to three questions, in this order:

1. **Call Show?** (only when the hand is within the Show limit)
2. **If not, what to drop?** (all cards of one rank)
3. **After a drop that isn't a match, where to draw from?** (the closed pile, or a card from the open pile)

Between rounds there's one more: **re-enter?** Every level re-enters whenever the rules allow it.

## Card values: what's left in the deck

Medium and Hard estimate how good a blind draw from the closed pile is (`expectedDraw`, the average value of a possible card):

| Level | Cards a draw might be |
|---|---|
| Easy, Medium | A full deck |
| Hard | Only cards it hasn't seen: not in its hand, not on the open pile, not the Open Joker, and not cards it knows opponents hold |

Card values come from the engine's own `cardValue`: wilds are 0, J/Q/K follow the house rule, and so on. That way bots and scoring always agree.

## Level by level

### Easy: greedy and impatient
- **Show:** calls it the moment it's allowed.
- **Drop:** throws away its highest-value rank (all cards of it).
- **Draw:** always draws blind from the closed pile.
- No randomness.

### Medium: one-step expected value
- **Drop:** for each rank in its hand, it estimates the hand total after dropping that rank and then drawing:

  ```
  after = handTotal − value of the dropped cards + (matching drop ? 0 : drawCost)
  drawCost = min(expectedDraw, the lowest card it could pick up from the open pile)
  ```

  It picks the lowest `after`. On a tie it prefers dropping more cards, then a matching drop, since that skips the draw. Wild cards are worth 0, so it effectively keeps jokers.
- **Draw:** it ranks each pickable open card by
  `gain = expectedDraw − card value (+ 0.8 × expectedDraw if the card pairs with its hand)`.
  It takes the best open card if its gain is over 0.5, and otherwise draws blind.
  - **Near the Show limit,** it plays to stay under the limit rather than for the average. It takes the lowest open card if that keeps it within the limit. Otherwise it draws blind if at least 20% of possible draws would keep it under.
- **Show:** only when its hand is 0–2, or every opponent still holds 3 or more cards, or after 12 turns per player this round. This is its patience limit.
- No randomness.

### Hard: Medium plus card counting and simulation
- **Drop and draw:** the same rules as Medium, but `expectedDraw` uses only cards it hasn't seen (card counting).
- **Show:** a **Monte Carlo estimate** of the risk of a Bad Show (`badShowRisk`):
  1. Opponents' cards it knows count at their real value.
  2. Each unknown opponent card is drawn at random from its unseen cards. It takes the **lower of two random cards**, because players tend to keep low cards.
  3. A trial counts as "bad" if any opponent's total is at or below its own hand.
  4. It runs **150 trials**. The risk is the share of bad ones.

  It calls Show if the risk is under a threshold that **grows as the round goes on**:

  ```
  maxRisk = min(0.70, 0.15 + 0.01 × turns per player)
  ```

  Early on it only calls when a Bad Show looks very unlikely (under 15%). Later it accepts more risk.
- Its randomness comes from the seeded RNG in the game state (sfc32), so a match replays exactly from its seed.

## The stall breaker (every level)

Two careful bots can swap the same low cards forever. After **30 turns per player in one round** (`STALL_TURNS`), every level calls Show as soon as it's allowed and always draws blind. That guarantees every round ends.

## How strong are they?

`npm run sim -w @least-count/engine [matches]` plays bot-only matches and prints head-to-head win rates. A 300-match run on this version:

| Duel (2 players, seats alternate) | Win rate |
|---|---|
| Medium beats Easy | 96.3% |
| Hard beats Easy | 97.7% |
| Hard beats Medium | 58.3% |

Hard's edge over Medium is real but small. Both use the same drop logic, so the difference comes from card counting and better-timed Shows. After any change to the bot logic, rerun the sim and check the ranking still holds: Hard > Medium > Easy.

## Where the bots are used

- **Solo play:** the bot seats (`nextBotStep` in `apps/web/src/game/solo.ts`).
- **Online rooms:** bot seats, plus a Medium stand-in for a player who's been away longer than the 60-second seat hold (`Room.ts`).
- **Simulation and tests:** `runBotMatch` in `simulation.ts`.

Bots never send `TIMEOUT` or `NEXT_ROUND`. Whoever runs the game handles the clock and adds the "thinking" delay before each bot move.

## Tuning constants (top of `BotPlayer.ts`)

| Constant | Value | Effect |
|---|---|---|
| `HARD_MAX_BAD_SHOW_RISK` | 0.15 | Hard's starting risk tolerance for Show |
| `HARD_RISK_PER_TURN` | 0.01 | How fast that tolerance grows |
| `HARD_MAX_RISK_CAP` | 0.70 | The most risk Hard ever accepts |
| `HARD_SIMULATIONS` | 150 | Monte Carlo trials per Show decision |
| `MEDIUM_PATIENCE` | 12 | Turns per player before Medium calls Show whenever allowed |
| `STALL_TURNS` | 30 | Stall breaker for every level |
| `PAIR_BONUS` | 0.8 | How much an open card that makes a pair is worth extra |
| `CLOSED_GAMBLE_MIN_CHANCE` | 0.2 | Near the limit, the minimum chance a blind draw stays under it |
