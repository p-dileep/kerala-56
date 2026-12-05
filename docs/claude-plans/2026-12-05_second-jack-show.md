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
