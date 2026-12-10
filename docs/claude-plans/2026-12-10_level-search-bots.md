# Level search for Jalaja and Keaton (2026-12-10)

User request: two bots that support a human partner toward 40/48/56 (suit or no trump), only when our team opened.

Knobs in src/bot.js (all 0 by default; server.js turns them on for `LEVEL_SEARCH_BOTS` = Jalaja, Keaton when a team mate is human):
- `levelSearch`: where the bot would pass, lay out NT and every suit, bid the highest 40/48/56 that holds up (`levelSearchBid`). Never replaces an informative call, so later Jack bids still come out.
- `plus2Len`: a Plus 2 after a team mate's Jack call in that suit = 3+ cards there in the layouts.
- `askAnswer`: partner showed Jacks in two suits and calls a third without its Jack: hold the Jack -> bid it; void -> NS in it; neither and last team mate before the prober -> back to a Jack suit / own 3+ suit within `askSlack` 2, else NT at the minimum (human fixes the trump).
- All three only when our team opened.

Results: self-play (levelSearch+plus2Len+askAnswer, before the last-mate rule) +0.43 +/- 0.18 tables/match (720, 6p). On the 9-10 Dec human hands the search fired only in opponent-opened auctions (#2538, #2571; all-cards C values 56 and 50, both would have made), so with the "our open" gate it changes nothing there. npm test passes.

## Later the same day
- `partnerJackLead` (server, Jalaja/Keaton on top of net card play): a team mate leads a suit where I showed the Jack -> play it if it still wins. #2607 (Jalaja K-club instead of J-club at trick 1) is the only change on 1159 logged hands; exact solver: better.
- `oppJackShow`: where I would pass, my team opened, a team mate showed Jacks in 2+ suits or bid NT (not when the team mate already holds NT): bid an opponent's Jack suit in which I hold the other Jack (up to 40), so NT knows it is stopped. #2607: Keaton shows J-heart at 36H (all-cards: 56 NT was there). Self-play full package +0.40 +/- 0.21 tables/match (480).
- NT entry planner `ntPlanLead` (lay out deals, search the longest chain of team tricks cashing masters and passing the lead to the next master holder): NT-only paired self-play 615 hands +0.20 +/- 0.29 pts, +0.05 +/- 0.07 chips, made 522 -> 530: level. Code in, OFF (`NT_PLAN.ntPlanDeals` 0). Next: plan the follow/entry plays too.
