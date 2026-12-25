# Bot conventions asked for by a player, and bot ratings from the log (2026-12-23)

Asked for by the collaborator, who plays with the bots daily: they do not read some table conventions he uses,
and he wants them improved from the logged hands and rated. Hand log read on 2026-12-23: 3,481 settled hands.

## 1. The probe ("who can cut this suit?")  -> `probeBack` (built, off by default)

His convention: after the team has a suit in the auction, he names another suit in which he holds no Jack, to
learn whether a team mate holds none of it (and could cut it under the team's trump). A team mate with none
should say NS; otherwise someone should take the bid back to the team's suit so he is not left to play the
asked suit.

In the log: a human named a new suit without the Jack while the own team held the bid 119 times. In 24 of them
every team mate passed and the human had to play that suit (14 made, 10 failed).

`probeBack` in `chooseBid` (src/bot.js), answered ahead of the older go-back rule:
- a bot with no card of the asked suit says NS, whatever its place in the order;
- the team mate who called the team's suit, and the last team mate to speak, bid the team's suit at the minimum
  unless the hand supports the asked suit (its Jack, or three cards with the 9) or rates it higher
  (`probeGap` 0); capped by `backMaxValue`.
- 0 = off (default). `server.js` gives a bot the seats of its HUMAN team mates, so it reads only their calls this
  way. Bots do not ask like this themselves.

Numbers:
- Replay of the 149 logged bot decisions after such a call: 50 change (15 NS, 35 back to the team's suit); a bot
  now answers in 22 of the 24 hands where the human was left in the asked suit.
- Was the team's suit really better? The real deals played out by the bots in both suits (30 hands): team's
  suit took more points in 16, the asked suit in 13, level in 1; means 32.3 vs 33.5. So this is NOT a points
  gain on average: its value is that the human gets the bid back, with the information, and decides.
- All-bot play with the rule on for every partner (`probeBack: 1`): 3000 duplicate deals -0.010 +/- 0.003 chips
  a hand, 150 matches -0.24 tables a match. Hence human askers only. With the default (off) 2000 duplicate deals:
  0.000 +/- 0.000. `npm test` files pass (`test/probe.js` added); the known replay-timing failure in
  test/socket.js is unchanged.

Reworked the same day at the collaborator's request ("not a strict rule, let the bot weigh it"): `probeWeigh` 1
(default) has the bot play sampled layouts out in both suits (the asked suit with the asker as declarer) and go
back only when the team's suit does at least `probeGap` points better; NS with none of the suit is kept as it
is plain information. On the logged calls this changes little (33-37 of the ~35 go-backs remain): the bot's
layouts nearly always rate the team's suit at least level. With all cards known and perfect play (10-12 of
those hands solved, slow): team's suit better in 4-5, asked suit better in 5-6. So the evidence stays "about
level"; the case for the answer is the player's, that the decision and the information go back to the asker.

Note: a call "without the Jack" is not chosen by the player, the engine marks it from the hand.

## 2. The blocking jump (28 -> 35 to deny the opponents cheap calls)  -> not built

In the log humans jumped 4+ over the minimum (below 40) 78 times; bots never did (0). 32 of the 78 became the
contract; the jumper's team took the chips in 49. Two things to build and measure next: bots not reading a
team mate's blocking jump as strength, and bots using it themselves when the opponents are trading
information. Needs a definition of "the opponents are trading information" from the auction; not attempted.

## 3. Card-play rules he follows  -> not built, to be measured one at a time

a. Under our Jack's trick a team mate who throws a low, pointless card has probably run out of point cards
   or of the suit: the Jack's holder should lead the suit again so that team mate can cut.
b. Count the trumps played, place the rest, and do not spend two high trumps of one team on one trick.
c. A lead toward an opponent's shown Jack, chosen by where that opponent sits (wording to be confirmed with him).
`track()` already places shown cards and voids; each rule needs: how often the situation occurs in the log,
what the solver (`src/review.js`) says the bots lost there, a knob, and a duplicate A/B.

### 3c measured (2026-12-23): tactics are situational, so they must be weighed, not hard-coded

The collaborator's clarification: these are tactics a good player is aware of and uses when the position calls
for it; he does not want them as fixed rules. 3c in full: defending against a suit contract and on lead, with
no Jack to lead and trump being the opponents' strength, lead a side suit X in which the opponent who plays
LAST to the trick showed a Jack in the auction. Equal cards: the first one played wins, so a team mate holding
the other Jack of X takes the trick before the opponent's Jack gets its turn.

Log, 6-player suit contracts: 356 such positions (279 led by a bot, 77 by a human). The newest 150 solved with
all cards known (the solver of src/review.js; points for the defending side, positive = leading X is better):

| | Positions | X vs the best other side suit | X vs a trump lead |
|---|---|---|---|
| A team mate holds the other Jack of X | 43 | +3.35 | +4.50 |
| No team mate holds it | 107 | -4.36 | -0.94 |
| All | 150 | -2.16 | +0.50 |

So as a fixed rule it would lose 2 points a time; used when a team mate probably holds the other Jack it gains
3 to 4. That is a judgement about where the unseen cards are, which is what the layout sampling
(`inferFacts` / `dealUnseen`) and a search over sampled layouts are for.
In these positions the lead gave away 2.69 points on average when a bot led (117) and 1.67 when a human led (33).

### 3a measured (2026-12-23): the low card under our Jack

Log, 6-player suit contracts, tricks a side-suit Jack won:
- the inference holds: a team mate who followed with a pointless card (K/Q) was out of the suit afterwards in
  50% of 4,007 cases, against 37% of 9,456 when the card carried points;
- 2,938 positions where the Jack's holder then led and still held the suit. The newest 120 solved with all cards
  known (points for the leader's side, repeating the suit against the best other lead):

| | Positions | Mean |
|---|---|---|
| Team mate really out, holds a trump | 48 | -0.71 |
| Team mate really out, no trump | 10 | -4.90 |
| Team mate still has the suit | 62 | -5.26 |
| All | 120 | -3.41 |

Repeating the suit was one of the best leads in 61 of 120, and strictly best in 17. So the read is sound but the
follow-up lead is right less often than it feels; it needs the rest of the position (who can overcut, what
else there is to lead). Leads here gave away 2.06 points when a bot led (97), 1.78 when a human led (23).
Not split yet by bidding side / defending side, which may matter. Same caveat as 3c: the solver sees all cards.

Proposed way of working, replacing "one rule per tactic":
1. A tactics exam: for each tactic, the logged positions where it applies, solved; a bot's score is the points
   its choices give away there. Run on every bot change. (3c above is the first paper.)
2. Better beliefs, not rules: what a card or a call says about a hand becomes a weight on the sampled layouts
   (a team mate throwing a pointless card under our Jack is probably out of the suit; trumps played place the
   rest; a team mate's silence over X says something about its Jack).
3. Choose by playing the sampled layouts out, so a tactic is used when it pays in that position.
The neural bots already learn from such a search (CLAUDE.md, 2026-11-18); the training code and data are on
the owner's machine, so steps 2 and 3 for those bots are his to run. Scratch scripts for the measurements are
not in the repo (they read the private hand log).

## 3d. Choosing the card by play-out  -> `playSearch` (built, off by default)

`searchPlay` in src/bot.js: before a card, deal the unseen cards `playSearchDeals` (40) ways that fit the auction
and the play so far, play every legal card on each layout with the rule bot finishing the hand for all seats, and
take the best average (the contract's chips, points as a tie-break) when it beats the rules' card by
`playSearchMargin` (0.2 chips). `playSearch` 1 = leads only, 2 = every card. `playBeliefs` adds what the play
shows: seats that failed to follow (certain), and `sigLowVoid` (0.3): in that share of layouts a seat that
followed its team's winning Jack with a pointless card gets none of the suit (a read, not a rule).

Duplicate play against the default rule bot (same deals, sides swapped; chips per hand):

| Setting | Deals | Result |
|---|---|---|
| every card, 40 layouts (the defaults) | 1600 | +0.132 +/- 0.018 |
| every card, 40 layouts, no low-card read | 700 | +0.130 +/- 0.026 |
| every card, 40 layouts, with the read (same 700 deals) | 700 | +0.141 +/- 0.026 |
| leads only, 40 layouts | 700 | +0.045 +/- 0.025 |
| every card, 16 layouts | 1200 | +0.022 +/- 0.022 |
| off (control) | 1500 | 0.000 +/- 0.000 |

16 layouts are too few; 40 give about the gain the 2026-11-18 note reports for its search. Cost: about 0.3-0.4 s of
computing per HAND with the play-out on (6 and 8 players), a few milliseconds a card. 8-player hands run clean.
`npm test` files pass with it off; the known replay-timing failure in test/socket.js is unchanged.

The two exam papers (points given away per lead, all cards known; lower is better):

| Paper | Positions | Rule bot | Play-out | Play-out without the low-card read |
|---|---|---|---|---|
| 3c, left opponent's Jack | 95 | 1.44 | 1.73 | 1.91 |
| 3a, low card under our Jack | 200 | 2.67 | 2.59 | 2.83 |

Reading: the play-out makes the bot stronger overall, mostly on the cards it FOLLOWS with; on these two lead
papers it is no better than the rules yet. The low-card read helps on both papers. What is still missing for
3c is a belief about who holds the OTHER Jack (silence in the auction, cards thrown), and rollouts that play
the tactic themselves. Switched ON for live play on 2026-12-23 at the collaborator's decision ("we can go back later"): `server.js`
sets `playSearch` 2 for every bot decision that goes through the rules (the neural bots' own card play is
untouched; `DEFAULT_PARAMS.playSearch` stays 0, so tests, tuning and self-play are as before).
To go back: set the environment variable `PLAY_SEARCH=0` on the server (1 = leads only), no code change needed.
Owner, please note: this blurs the human-tuned / self-play comparison from this date; both halves get the
same play-out on top of their own numbers.

## 4. Bot ratings from the log

Every seat rated the same way (the plain 2026-11-20 Elo, all from 1000, bots included), over the logged hands:

| Bot | Rating | Hands | Hands won | Bids | Bids made |
|---|---|---|---|---|---|
| Jalaja | 1165 | 1265 | 55% | 161 | 79% |
| Buffett | 1096 | 881 | 52% | 150 | 75% |
| Ammini | 1084 | 2002 | 49% | 169 | 72% |
| Keaton | 998 | 1212 | 50% | 141 | 75% |
| Chinnu | 991 | 1888 | 48% | 286 | 70% |
| Navratilova | 982 | 676 | 49% | 101 | 71% |
| Kuttan | 960 | 1807 | 52% | 391 | 67% |
| Pappan | 938 | 1854 | 51% | 213 | 74% |
| Kunjamma | 929 | 1615 | 45% | 142 | 75% |
| Unni | 922 | 1316 | 47% | 201 | 71% |
| Eisenhower | 875 | 816 | 48% | 120 | 69% |
| Chamberlain | 872 | 601 | 45% | 41 | 85% |

Humans with 30+ hands on the same scale: 1144, 1040, 974, 938, 932.
Caveats: a bot's rating here also reflects which humans it happened to sit with and against, and bots renamed
on 2026-11-20 carry only the hands under the current name. A clean strength rating needs an all-bot
round-robin on identical deals (not run yet). Showing bot ratings on the site, or using them in the players'
rating instead of the flat 1000, is the owner's decision.

## Cutting too low (hand #3561, 2026-12-23)

Buffett, void in hearts, cut a heart trick an opponent was winning (5 points on the table) with the 10 of trumps
while holding the 9 and the Ace; the next opponent cut over with the other 9 and took 11 points. The old rule always
cut with the lowest winning trump. Paper: 160 recent logged positions (bot void in the led suit, holds trumps, an
opponent winning), judged by the solver with all cards known: "cut too low" was the costliest mistake type (12 cases,
58 points), ahead of "cut, should have discarded" (13 cases, 52 points).

Knobs `cutRiskPts` (0 = off), `cutRiskMax`, `cutRiskJack` in `src/bot.js`: with at least `cutRiskPts` points on the
table and an opponent still to play who may hold trumps, cut with the lowest trump that at most `cutRiskMax` unseen
opponent trumps can beat (never a Jack unless `cutRiskJack`). Paper, points given away per position: old 0.70,
3 / 0 -> 0.61, 3 / 1 -> 0.65. Duplicate self-play, 8000 deals: 3 / 0 -> 0.000 +/- 0.002 chips per hand, 3 / 1 ->
0.001 +/- 0.003 (level: bots rarely cut over each other). `src/server.js` sets 3 / 0 for the live bots. The neural
bots (card play through `src/netplay.js`) do not use this rule.

## Survey of card mistakes (2026-12-23)

3,040 random bot turns from logged hands after #2600 (tricks 2 to 7, trump contracts, six players), played by today's
live bot (rules + play-out + cutRisk) and judged by the solver with all cards known. Wrong card in 524 (17%), 0.83
points given away per card. Share of the points lost: leads 64% (wrong side suit 935 points in 109 cases; side suit
when trump was right 428 in 54; trump when a side suit was right 140 in 20), no cards of the led suit but trumps in
hand 21% (did not cut when it should 279 in 45; cut when a discard was right 155 in 42), following suit 11%, plain
discards 4%. The solver sees every hand, so lead "mistakes" are overstated: many are guesses no player could make.

## Not cutting, and the stranded Jack in 56 NT (hand #3610), 2026-12-23

Two asks from the user: fix "did not cut when it should" (45 cases, 279 points in the survey), and hand #3610, where
Buffett cashed J-heart, J-club, J-diamond in his team's 56 NT and never reached his partner's shown J-heart (the user's
line: low heart to that Jack first, heart back). With all cards known the 56 was still there after the first two
Jacks; the J-diamond at trick 4 lost it.

What was tried, on the survey positions (solver verdict, paired against the live bot) and in duplicate self-play:
- A rule for the unblock (low card first into a partner's shown master) was already tested on 2026-12-05 and lost
  (-0.30 chips per NT hand in self-play, see `2026-12-05_second-jack-show.md`): not repeated.
- The entry planner `ntPlanLead` does not find the play in #3610 (leads a Jack at tricks 2, 3 and 4).
- No simple signal separates "cut" from "throw" when a partner holds the trick with a plain card (unseen cards of the
  led suit, opponents still to play: no pattern in 78 positions). Rules alone and rules + play-out give away the same
  there (0.94 and 0.97 points per position, 451 positions).
- `playSearchTrack` (new knob, src/bot.js, 0 = off): the players inside a play-out use the bot's full rules with card
  tracking, where before they used plain rules without it. All 2,397 survey positions: saves 0.074 +/- 0.034 points
  per position against the live bot (leads +0.40 +/- 0.24; following, cutting and discards level). NT paper (433
  positions from the 73 logged NT hands): +0.03 +/- 0.09, level. Duplicate self-play, 1,140 deals: +0.024 +/- 0.021
  chips per hand. #3610: K-heart at trick 2 in 6 of 8 runs, at trick 3 in 8 of 8, still J-diamond at trick 4.
  Time per card: typical 24 ms, slowest 135 ms (before: 7 ms and 47 ms). On for the live bots (src/server.js).

Open: the cutting decision itself is not improved by any of this; and on the NT paper rules alone gave away slightly
less than rules + play-out (0.59 against 0.75 points per position, difference 0.15 +/- 0.15).

## Long match, 2026-12-23 evening

- Tracking play-out against the plain play-out, duplicate self-play, 1,810 deals in five runs: +0.033 +/- 0.016 chips
  per hand.
- NT question (does the play-out hurt in no-trump?): the 88 logged six-player NT deals with their real auctions, cards
  played by bots, 3,960 hands in all. Bidding side with the tracking play-out against rules only: contracts made 71.2%
  against 68.2%, +0.32 +/- 0.27 chips per NT hand, points level (-0.5 +/- 1.1). Tracking against plain play-out on
  the bidding side: level (+0.03 +/- 0.14 chips). Defence with the play-out against defence with rules only: the
  bidding side takes 1.7 +/- 0.9 points fewer. The spread is between deals (it helps in some, costs in others) and
  more repeats of the same 88 deals do not narrow it. No sign that the play-out hurts in NT: left on.

## Hand #3655 (2026-12-24)

The user's team had settled on hearts (partner 29 with the Jack, the user 33, partner Plus 1 = 34 with both Jacks);
Buffett, holding one heart, called 35 diamonds on J-9-K-K and went down. In the play he threw the J-spade on a trick
the opponents had already won with the J of trumps, keeping two Kings of trumps that could not win.

- `altAgreed` (bidding, src/bot.js): the "offer an alternative suit" rule is skipped once the team has settled on
  partner's suit (two team mates called it, or one answered with a Plus). As a blanket rule it costs in all-bot
  self-play (-0.006 +/- 0.003 chips per hand, 6000 deals), so it takes a list of seats and applies only when one of
  them called the suit; server.js passes the human team mates (same list as `probeBack`). #3655: pass, 10 of 10.
- `discardPts` (play): when the trick is not safely ours and the card the rules would throw is worth at least
  `discardPts` points, throw the legal card worth the fewest points instead, a trump that cannot win included.
  Survey positions with no card of the led suit (951): 2 saves 0.100 +/- 0.040 points per position, 1 saves
  0.007 +/- 0.042. Duplicate self-play with 2: +0.022 +/- 0.028 chips per hand (300 deals). On for live bots at 2.
- `playSearchKeepCut` (the play-out may not turn a cut chosen by the rules into a discard): +0.056 +/- 0.042 on the
  survey but -0.098 +/- 0.023 chips per hand in self-play (300 deals). Left off.
- Not a mistake on review: at trick 2 Buffett discarded instead of cutting and the user cut with the 9 behind him;
  the team won the trick either way. And by the J-spade the 35 was already gone: the opponents had 21 points in hand
  and on the table and the next opponent held only point cards to add.

## Bid check (2026-12-24)

Asked by the user: bots should weigh a call, not just follow a rule. `bidCheck` (src/bot.js, `bidCheckFails`): when the
rules produce a bid below 40 in a suit other than the one a team mate holds the bid in, the bot lays out the unseen
cards as the auction describes them (`bidCheckDeals` layouts, the same ones for both contracts), plays "my suit at my
value, me declaring" and "the team mate's suit at its value, the team mate declaring", scores both in chips, and
passes unless its own call is worth `bidCheckMargin` chips more. 2 = check only suits the team has not called.
Duplicate self-play (rule bots): 1 with 24 layouts +0.006 +/- 0.005 (3000 deals); 2: +0.004 +/- 0.004 (3000);
1 with 48 layouts: +0.003 +/- 0.002 (9000); 1 with 48 layouts and margin 0.3: +0.005 +/- 0.003 (9000).
#3655 (35 diamonds over 34 hearts): passes in 13 of 30 runs at margin 0, 26 of 30 at margin 0.3; the layouts know
the partner's two heart Jacks but not what the human's jump to 33 hearts held, so they rate hearts lower than it was.
On for all live bots at 1 / 48 / 0.3 since 2026-12-24 (src/server.js).
With `altAgreed`, which is live, this hand is a pass every time.

## Play-out back to leads only (2026-12-24)

Players reported, the day the every-card play-out went live, that bots stopped cutting when a cut was needed (threw a
side card instead) and cut low leaving the Jack of trumps alone, later lost under an opponent's Jack lead. Hand #3655
trick 2 shows the first: the rules cut, the play-out changed it to a discard in half the runs.
- Survey, all 2,397 positions: leads-only against every-card play-out -0.035 +/- 0.040 points per position (level);
  cutting positions (451): rules 0.94, leads-only 0.93, every-card 1.00 points given away. Self-play had favoured
  every card (+0.13 against +0.045 chips per hand on 2026-12-23), but that is bots against bots.
- Decision: `PLAY_SEARCH` default 1 in src/server.js: the play-out weighs leads only; following, cutting and
  discards are the rules again (with `cutRiskPts` and `discardPts`). `PLAY_SEARCH=2` brings every card back.
- `cutBareJack` (cut with the Jack when the low trump would leave it alone, opponent winning, other Jack unseen):
  survey -0.049 +/- 0.031 points per position on the 451 cutting positions, self-play -0.002 +/- 0.003 chips per hand
  (8000 deals). Not supported by either test: in the code, off.

## Blunder audit and guard (hand #3725, 2026-12-24)

The user led the Jack of trumps in his 40; Chinnu, holding the other Jack and the Ace, put the Jack on it, and the
bare Ace then lost to the opponents' 9. Replayed: the rules play the Ace 8 times of 8; the every-card play-out (live
on the site that day, already taken back to leads only) plays the Jack about 1 time in 8.

Audit (scratch script, logged hands, no solver): every bot turn that is not a lead, checked for plays no player
would make. Blunders found:

| | every-card play-out, 8,800 turns | rules + leads-only play-out, 20,000 turns |
|---|---|---|
| 9 or Jack given to a trick the opponents hold | 90 | 0 |
| void, opponents hold 3+ points, a winning trump not used | 17 | 0 |
| last to play, 3+ points left to the opponents | 5 | 0 |
| last to play, trumped a team mate's winning trick | 4 | 0 |
| Jack on a team mate's winning Jack, no 9 behind it | 25 | 8 |

So the complaints of 2026-12-24 came from the every-card play-out, not from the rules.

`blunder(view, cardId)` in src/bot.js names these plays; with `noBlunder` (on for live bots) the play-out may never
pick one, and a Jack of trumps on a team mate's winning Jack is swapped for the best card below it. Two rule flaws
fixed on the way: `answerJackLead` no longer answers a team mate's Jack with the Jack, and the last player wins a
trick with a card that is not a later sure winner when it has one. After: all five rows are 0 for both set-ups, save
side-suit Jacks banked on a team mate's Jack (5 in 20,000, left as they are: a side suit may be cut next round).
Duplicate self-play, 8000 deals: +0.001 chips per hand. Test: `test/blunder.js`.
#3725 replayed with the user's plan (Jack, then a low heart): Chinnu plays the Ace, wins the second round with the
Jack and leads her spade to Buffett's shown Jack in 3 runs of 4 (the fourth cashes the J-diamond first); 40 made in
3 of 4.

## Hand #3837 (2026-12-25)

Kuttan's 33 diamonds (J-9-A-10-K-Q of trumps) went down with 26. Solver, all cards known, at the moments the user
raised:
- Trick 3 was the losing card. A team mate's J-spade held the trick, Kuttan had only trumps left and played the 9
  (the "give the most points to a safe trick" line, applied to a card that takes the trick itself): 31 points at
  best from there; the K or Q of trumps: 36, contract made. Fixed under `noBlunder`: only trumps in hand and a plain
  suit led onto a team mate's safe winner -> the lowest trump. Self-play 8000 deals: 0.000 +/- 0.001.
- Trick 2, defender Pappan holding the bare Jack of trumps led the J-heart: level with leading the trump Jack on this
  deal (32 either way), but the user's point stands in general (a bare trump Jack is drawn by the other Jack and
  lost). Today's bot (play-out on leads) leads the trump Jack there in 7 runs of 8.
- Trick 7, Kuttan A-K of trumps against Unni's 9-10: both leads lose both tricks (the 9 beats the Ace): 26 either way.
- The bid: 196 of 200 layouts from Kuttan's seat make 33; the deal makes 36 with the right card at trick 3. The
  aggressive style calls it, medium and defensive pass.

Lone Jack of trumps (user, 2026-12-25: it must not be dragged out): `loneJackLead` (on lead with the Jack as the only
trump and the other Jack not yet played: lead it) and `cutBareJack` (see above) are on for the live bots. Duplicate
self-play, 8000 deals each: lead rule -0.002 +/- 0.003 chips per hand; both rules -0.005 +/- 0.003. #3837 trick 2:
Pappan leads the Jack of trumps, 8 of 8. Switched on at the user's word; the bot-against-bot numbers are level to
slightly negative, so watch live results.
