# Game rules

Least Count is an Indian card game of keeping your hand as low as possible. These are the rules exactly as this app's engine (`packages/engine`) plays them. The in-game **How to play** sheet is a shorter version of the same rules.

## Goal

Get your hand total low, then call **Show** to end the round. When a round ends, the cards left in a player's hand become their points. Reach the elimination score and you're out. The last player standing wins the match.

## Players and cards

- **2 to 8 players.** Online rooms mix people and bots; solo play is you against 1–7 bots.
- **Decks:** one standard deck plus 2 printed jokers for up to 4 players, two decks (108 cards) for 5 or more.
- **Hand size:** 7 cards each by default (5, 6 or 7 is a house rule).

## Card values

| Card | Points |
|---|---|
| Ace | 1 |
| 2–10 | Face value |
| J, Q, K | 10 each (or 11, 12, 13 with the "ranked" house rule) |
| Printed joker | 0 |
| Any card of the Open Joker's rank | 0 (wild) |

**The Open Joker:** at the start of each round, one card is turned up under the closed pile. Every card of its rank is wild that round and worth 0. With the "same color only" house rule, only the cards of its rank in the same color are wild. The Open Joker itself is out of play.

Example: with a 5 as the Open Joker, a hand of A, 7, 5, K is 1 + 7 + 0 + 10 = 18.

## Dealing

- The dealer deals each player their cards, one at a time round the table.
- The Open Joker is turned up, and the dealer turns one more card face up to start the **open pile** (the *start card*). The rest of the deck is the face-down **closed pile**.
- Play starts with the player after the dealer. Each new round, the deal passes to the next player still in the match.

## Your turn

On your turn, either **call Show** (see below) or **drop**:

1. **Drop** one or more cards of the **same rank** onto the open pile. For example, one 9, or two Kings.
2. **Draw** one card: the top of the closed pile, or one of the cards the previous player just dropped.

### Matching drop: no draw

If your drop is the **same rank** as the cards the previous player just dropped (or as the start card, on the first turn of a round), you **skip the draw**. Your hand gets one card smaller.

### When the closed pile runs out

As soon as the closed pile is empty, the open pile (except its top drop) is shuffled into a new closed pile.

## Calling Show

You may call Show at the start of your turn when your hand total is within the **Show limit** (5 or less by default). An empty hand must call Show. Then everyone reveals:

- **Good Show:** your total is the strictly lowest. You score **0**, and everyone else scores their hand total.
- **Bad Show:** anyone ties or beats you. You score the **penalty** (+25 by default). Every other player tied for the lowest total scores 0, and the rest score their hand total.
- **Tied Show** (house rule, off by default): with "Play continues", a Show that exactly ties the lowest other hand is turned down instead of being a Bad Show. The caller is told another player has the same total, must drop, and can't call Show again until their next turn. Everyone else sees in Moves only that a Show was tied, not the total or who tied. If anyone is lower, it's still a Bad Show, and so is a tie when the caller's hand is empty (they have nothing to drop).

Points add up across rounds.

## Elimination, re-entry and winning

- A player whose total reaches the **elimination score** (200 by default) is out.
- **Re-entry** (off by default): an eliminated player may come back **once per match**, between rounds, on the highest score among the players still in.
- The match ends when only one player is left. That player wins.

## Turn timer

With a timer on (30 s by default), running out of time plays for you: your highest-value card is dropped and you draw from the closed pile. If your hand is empty, it calls Show.

## House rules

The host sets these before a match (online), or you pick them in solo setup.

| Setting | Options | Default |
|---|---|---|
| Show limit | ≤ 3, ≤ 5, ≤ 7, ≤ 10, any total | ≤ 5 |
| Elimination score | 100, 200, 300 | 200 |
| Cards dealt | 5, 6, 7 | 7 |
| J, Q, K worth | 10 each, or 11 / 12 / 13 | 10 each |
| Bad Show penalty | +25, +40, double your hand | +25 |
| Tied Show | Bad Show, or play continues | Bad Show |
| Open Joker wild for | all 4 suits, or the same color only | All 4 suits |
| Re-entry | off, on (once per match) | Off |
| Turn timer | none, 15 s, 30 s, 45 s | 30 s |
| Picked-up cards | hidden, or shown on the seat | Hidden |

**Picked-up cards:** everyone sees a player take a card from the open pile. With "Hidden" (like a real table) you have to remember it. With "Shown", the card stays face up on that player's seat while they hold it.

With "any total" as the Show limit, Show becomes a press-and-hold when your hand is over 10, because a Bad Show is likely.
