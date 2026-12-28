# No-trump: the Jack ask, the trick count, and the play (2026-12-28)

Hand #4088 (user): his team settled on diamonds (28, 29 with the Jack, Plus 2), he then called 32 hearts with the
Jack "to check the other Jacks among team mates"; the bots went back to 33 diamonds and made 34. The team held Jacks
in all four suits. Solver, all cards known: no-trump takes 49, diamonds all 56.

## Bidding (bots with a human team mate only)

- `jackAsk` (list of human team-mate seats, src/server.js): once the team has settled on a suit (a Plus, or two team
  mates called it) and one of those seats calls ANOTHER suit with its Jack, a bot answers with a suit whose Jack it
  holds and the team has not shown, at the minimum (up to `jackAskMax` 38). The answer skips `bidCheck`. With
  nothing to show it passes after a team mate's answer (the asker places the contract); if the asker passes, the
  next bot goes back to the settled suit, so the team is never left in an answer suit.
- `ntCalledLead`: in `ntSureTricks` a team mate who called a suit can lead it (before, a partner's low cards counted
  as unknown, so the lead could not travel and the count stopped at 1).
- #4088 replayed: seat 2 answers 33 spades, seat 4 answers 34 clubs; if the user passes, seat 2 counts six sure
  tricks and calls 40 no-trump itself. Test: `test/jack_ask.js`.
- Not measurable in self-play (no human seats there, so the rule never fires).

## Play

- 88 logged six-player NT deals, real auctions, cards by bots, 1,950 hands. Bidding side with a play-out on every
  card (80 layouts, tracking, behind the blunder guard) against today's leads-only: contracts made 76.1% against
  68.4%, +0.46 +/- 0.17 chips per NT hand, +2.3 +/- 1.0 points. 40 layouts: 74.8%, +0.34 +/- 0.20. Defence with
  every card: no change (-0.2 +/- 1.0 points). So src/server.js now gives the bidding side in NT `playSearch` 2
  with 80 layouts; the defence and all trump contracts stay on leads only.
- The neural bots play their cards through the net, so this does not reach them.

## Corrections after the user's review (same day)

- `jackAsk` answers only when our side leads the first trick (`E.team(bidding.opener)` is my team): the answers show
  the opponents where the Jacks are too, and with the lead in their hands that can be used against us.
- Trump play, "lead one round of trumps into a team mate's shown Jack before the side-suit Jacks" (`drawToJack`,
  with `drawToJackSide` = only when I hold a side-suit Jack to protect, `drawToJackOpp` = only when the opponents
  can hold at most that many trumps). Duplicate self-play, 8000 deals each: every time -0.007 +/- 0.004 chips per
  hand; only to protect a side Jack -0.015 +/- 0.004; opponents with 5 trumps or fewer 0.000 (hardly ever fires).
  #4088 at 33 diamonds, bots on all seats: 37 to 40 points today (8 runs), 37 to 39 with the rule. In the code, off.
