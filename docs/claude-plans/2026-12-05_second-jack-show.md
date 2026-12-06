# 2026-12-05 Showing the second Jack / showing Jacks

Hand #2369 (6p): a partner held the other Jack of hearts after a teammate's Jack-signal heart bid and never showed it
(Plus 1 means a singleton Jack, and no rule told a bot to make a support call). All-cards: S/H/NT = 56 for the team; the hand ended 40S.

## Human hands (2369 logged)
Teammate holds the other Jack of a suit a partner showed a Jack in (6p): humans show it 50%, bots 49%.
Shown -> team declares 40+ 47% (human) / 35% (bot); not shown -> 29% / 21%. Made% 70-79% throughout.
Only 5 hands where the team stopped below 40 without showing it and then took 48+ points.

## Change
`src/bot.js` chooseBid:
- `secondJackMax` (now 40), `secondJackSlack` 2: a partner showed the Jack of suit X, I hold the other Jack, not yet shown,
  bid below 40, team-aware estimate >= minBid - 2 -> call X at the minimum (shows the Jack). Both when partner and when opponents hold the bid.
- `showJacksMax` (OFF, 0), `showJacksSlack` 4, `showLevelJacks` 3 (user idea): after my team opened, call every suit with an unshown Jack;
  with 3+ team Jacks known, Monte Carlo NT and the two best suits and jump to 40/48/56.

## Self-play (seeded deals, sides swapped, tables gained per match)
| test | 6p | 8p |
|---|---|---|
| secondJackMax 40 vs off | +1.70 +/- 0.12 (2000) | +2.05 +/- 0.27 (600) |
| + showJacksMax 40 vs secondJack only | -2.62 +/- 0.22 (1000) | -6.0 +/- 0.47 (300) |

Show-Jacks as built loses badly: kept off. Likely causes (not checked): the extra calls push the team's own bid up step by step and the
Monte Carlo jump then fires on noisy layouts. Ideas: show only below ~32, or drop the jump and let the existing level logic use the Jacks.

#2369 itself: at slack 2 the knob does not fire for that seat (own heart estimate 28 + read 3 = 31 < 32 needed for 34). Not tuned for one hand.
All-bot replay of logged deals: no auction changed (bots never create the situation from those deals).

Scripts (scratch, not in repo): ab.js (A/B), replay.js, jj.js (human-hand counts). npm test passes.

## 2026-12-06 No-trump trick count and no-trump play
User: in NT the team can count its tricks; the lead must reach the winner (opener leads first; a low card passes the
lead to a partner's winners; via the third team mate when the opener is void). If the opponents lead, every suit must be stopped.
Only for bots with a human team mate. NT card play differs from trump play.

`ntSureTricks(view)`: sure winners per suit from my hand + partners' shown cards (J down until a card the team may not hold),
played round by round (team mates follow suit, a partner's unshown cards count as no low cards), only where the lead can reach.
`ntCount`: 1 = bid 40/48/56 NT at 6/7/8 sure tricks; 2 = the same, confirmed by the NT layout check (simLevel).
Server: a bot gets `ntCount = 2` only when a team mate's seat is human (`NT_COUNT_WITH_HUMAN`); all-bot teams unchanged.
`ntPlay` (on): bidding side in NT leads low into a suit where a partner holds a shown master; keeps its last low card of such a suit when discarding.

| test | 6p | 8p |
|---|---|---|
| ntCount 1 (first version) | -6.04 +/- 0.16 (1500) | -7.74 +/- 0.48 (254) |
| ntCount 2 (collisions fixed + layout check) | +0.11 +/- 0.07 (1500) | -0.11 +/- 0.17 (400) |
| ntPlay alone | 0 exactly (1000) | 0 exactly (300) |
| ntPlay with ntCount 2 vs ntCount 2 | 0.00 +/- 0.02 (1000) | +0.05 +/- 0.05 (300) |
Diagnosis of v1: 39% of its NT level bids made (winners held by different seats fell on the same trick; 6 tricks != 40 points).
v2 count alone 61%, with the layout check 7/8 (40-match sample). #2369 replay: Dileep's seat counts 8 sure NT tricks from bid 14.
Self-play has no humans, so the human-team-mate case is untested; watch made% of NT contracts with humans in the log.
