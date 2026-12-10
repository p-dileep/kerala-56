# Level search for Jalaja and Keaton (2026-12-10)

User request: two bots that support a human partner toward 40/48/56 (suit or no trump), only when our team opened.

Knobs in src/bot.js (all 0 by default; server.js turns them on for `LEVEL_SEARCH_BOTS` = Jalaja, Keaton when a team mate is human):
- `levelSearch`: where the bot would pass, lay out NT and every suit, bid the highest 40/48/56 that holds up (`levelSearchBid`). Never replaces an informative call, so later Jack bids still come out.
- `plus2Len`: a Plus 2 after a team mate's Jack call in that suit = 3+ cards there in the layouts.
- `askAnswer`: partner showed Jacks in two suits and calls a third without its Jack: hold the Jack -> bid it; void -> NS in it; neither and last team mate before the prober -> back to a Jack suit / own 3+ suit within `askSlack` 2, else NT at the minimum (human fixes the trump).
- All three only when our team opened.

Results: self-play (levelSearch+plus2Len+askAnswer, before the last-mate rule) +0.43 +/- 0.18 tables/match (720, 6p). On the 9-10 Dec human hands the search fired only in opponent-opened auctions (#2538, #2571; all-cards C values 56 and 50, both would have made), so with the "our open" gate it changes nothing there. npm test passes.
