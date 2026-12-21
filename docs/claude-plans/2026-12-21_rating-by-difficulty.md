# Rating by difficulty: a proposal (2026-12-21)

Status: BUILT on the collaborator's instruction (2026-12-21), `handDelta` / `MAKE_RATE` in `src/accounts.js`.
The sections below are the reasoning; "As built" at the end is what the code does.

## Today (`handDelta`, design 2026-11-20)

Elo per hand. The whole team moves by `step x weight x (won - expected)`; step 24 for the first 30 hands then
12; weight 2 from a bid of 40; `expected` comes only from the two teams' average ratings, so equal teams are
treated as 50/50 whatever the contract.

## The gap

A contract is not a coin toss. In the notes in CLAUDE.md the bidding side makes roughly three contracts in
four. So equal teams gain for the expected result (bid and make) as much as for the hard one (defeat a bid),
and the player who carried the bid moves exactly like the partners.

## Proposal

1. Difficulty. Replace the 50/50 baseline with the logged make rate `p` for the situation:
   - situation = bid band (28-33, 34-39, 40-47, 48+) x whether the bidding team plays the first card
     ("opening" side; the collaborator's point: a bid that fails despite the lead should cost more, and
     defenders who beat it should gain more), only if the log shows the lead really moves the make rate;
   - expected score for the bidding side = Elo expectation shifted by `p`
     (`1 / (1 + 10^((opp - own - 400*log10(p/(1-p))) / 400))`), so equal teams expect exactly `p` and the
     rating gap still counts on top;
   - result: make an ordinary bid = small gain, fail it = large loss, defeat it = large gain, lose to it =
     small loss; high bids pay more because they fail more, so the separate "x2 from 40" weight can go or drop
     to a mild 1.5 (to be decided from the numbers).
2. The bidder. The seat holding the final contract moves 1.25x the team's change, win or lose; partners and
   defenders 1x. Kept modest: partners' calls often made the bid possible, and a big bonus invites bid-grabbing.
   With step 1 in place a made bid is worth little, so this does not reward grabbing weak contracts.
3. Not proposed: anything for doubles (rewards gambling), for points margin, or per-seat credit among defenders.

## What the owner would need to do

- `node test/fetch_hands.js > data/hands.jsonl`, then `node test/rating_rates.js` (prints counts only, no
  names or ids). The table it prints fixes `p` per situation; groups under ~50 hands should be merged.
- Decide: bands, whether the opening split is real, the bidder factor, the fate of the x2 weight.
- No reset: the new rule applies from the next hand. A replay of the log under both rules (old vs new final
  ratings, rank changes) is easy to add before switching and is recommended.

## Open questions

- Bot-heavy tables: bots count as 1000 and never move, so a human's rating mostly measures play with and
  against bots. Should `p` come from all hands or only hands with a human bidder?
- 6-player and 8-player tables probably have different make rates (the script splits them).

## Numbers from the log (2026-12-21, 3,237 settled hands, void and conceded left out)

Made %, 6-player tables (8-player: 37 hands, too few to read):

| Who bid | Bid | Bidding side leads first | Defenders lead first |
|---|---|---|---|
| Human | 28-39 | 67.5% of 508 | 55.3% of 387 |
| Human | 40-47 | 71.4% of 175 | 65.8% of 114 |
| Human | 48+ | 40% of 30 | 0 of 7 |
| Bot | 28-39 | 72.2% of 942 | 67.9% of 713 |
| Bot | 40-47 | 80.3% of 213 | 78.9% of 90 |
| Bot | 48+ | 84.6% of 13 | 87.5% of 8 |

Overall 68.2% made. Human bids 62.4%, bot bids 71.9%. Bidding side leads first 71.0%, defenders lead first
64.2%. Whether the bidder personally leads makes no difference (69.0% vs 68.0%); it is the team that matters.

Readings:
- The opening split is real: about 4 points for bot bids, about 10 for human bids.
- 40-47 is made MORE often than lower bids (people only go there with the cards), so "higher bid = harder"
  does not hold until 48+. The x2 weight at 40 is a stake weight, not a difficulty weight.
- Human and bot bidders need separate baselines. One shared baseline would make an average human lose rating
  every time they bid and gain it by leaving the bid to a bot partner.

## Suggested numbers

`p` (chance the bid is made, equal teams): human bid 0.66 if the bidding side leads first, 0.58 if not;
bot bid 0.74 / 0.69; any bid of 48+ 0.50 until there are more hands. Weight 1.5 from 40 (was 2). Bidder 1.25x.

Settled player (step 12), equal teams, human bid under 40:

| | Bidding side leads first | Defenders lead first |
|---|---|---|
| Bid made: bidder / partners | +5.1 / +4.1 | +6.3 / +5.0 |
| Bid failed: bidder / partners | -9.9 / -7.9 | -8.7 / -7.0 |
| Defenders: bid defeated / bid made | +7.9 / -4.1 | +7.0 / -5.0 |

Today every cell is +6 or -6.

## Replay of the whole log under both rules (everyone from 1000)

9 registered players appear; 5 have 30+ hands. The order barely moves (two pairs of neighbours swap). The
average of the five drops from 1058 to 1026: today ratings drift up, the proposal holds them nearer 1000.
So this is a fairness change per hand, not a reshuffle of the board.

## As built (2026-12-21, after the collaborator's review of the first numbers)

The collaborator found the full baseline too harsh (a failed bid cost about twice what a made one earned) and
asked for a failed bid to cost about 1.25 times a made one, with doubles counted.

- `MAKE_RATE` is the logged rate pulled to about a third of its gap from 50%: human bid 0.555 (bidding team
  plays the first card) / 0.527 (not) / 0.541 (not known); bot bid 0.58 / 0.565 / 0.575. Same for every bid
  level. Consequence: bids are really made 62-72% of the time, so bidding stays mildly profitable on average
  and ratings will still drift up a little; that is the price of the gentler gap.
- Weights (collaborator's decision): 1 under 40, 1.5 from 40, 2 from 48, 3.5 for 56; doubled x1.5, redoubled x4.
- Bidder 1.25x, win or lose. Conceded hands count as a failed bid.
- Settled player, equal teams, human bid under 40, bidding team has the first card: bidder +6.7 / -8.3,
  partners +5.3 / -6.7, defenders +6.7 (defeat) / -5.3. Without the first card: bidder +7.1 / -7.9,
  partners +5.7 / -6.3, defenders +6.3 / -5.7.
- Largest single swing: a redoubled 56 held by the bidder, +93 / -117 (double that in a player's first 30
  hands). 7 redoubled hands in the log so far, none at 56. A cap on the combined weight is worth considering.
- `recordHand(seats, result, matchWinner, opener)`: seats carry `human`, the server passes who played the
  first card. `test/rebuild_ratings.js` uses the same rule.
- Applies from the next hand; existing ratings are NOT rebuilt. To rebuild them from the log under this rule:
  `node test/rebuild_ratings.js` (dry run first), owner only.
- Replay of the log, old rule -> this rule, by old rank (hands): 1184 -> 1178 (437), 1061 -> 1038 (377),
  1049 -> 1042 (304), 1004 -> 991 (41), 994 -> 985 (83). Second and third swap; the rest keep their order.
- To revisit with more hands: the 8-player table (37 hands so far) and bids of 48+ (67 hands).
