# Shareable hands (2026-12-22)

Asked for by the collaborator: every hand recorded and shareable, so anyone can replay it with all bids and
cards visible, the way a chess game is passed round as a PGN. His ruling on privacy: the full hand log stays
private; one hand, shared by someone who played it, is fine. Players should reach their hands of at least the
past 7 days.

## What was built

- Every hand was already logged in full (`logHand`: dealt cards, calls, plays, result). Nothing new is stored.
- A share link is `/?hand=<id>-<signature>`. The signature is an HMAC of the hand id that only the server can
  make (`shareToken` / `sharedId` in `src/server.js`), so links cannot be guessed and the log cannot be walked
  by counting ids. Key: `SHARE_SECRET` if set, else derived from the store's key (so both servers agree), else
  random per run (local play).
- Who can make a link: a signed-in player for their own hands (`myHands` rows carry `share`), and anyone seated
  at the table, guests included, for the hand that just ended there (`shareLast`, "Share this hand" in the
  result box).
- Who can open one: anyone (`sharedHand`). They get `sharedView`: every hand, call and card, names as shown at
  the table; no player ids, no table code, no one's private card review.
- "Replay my hands" on the account page now lists the past 7 days (up to 40 hands) instead of the last 5.
- The replay viewer: head line with the contract, the whole auction (folds under one line once play starts),
  the trick on the table, all hands with every card on one line (cards size to the screen on phones),
  start / back / play-pause / next / end, and a share button. Opened from a link it sits over the lobby and
  closes to it.
- Test: `test/share.js` (added to `npm test`).

## For the owner

- No database change.
- Links stop working if the store's key is rotated. Setting a `SHARE_SECRET` environment variable (any long
  random text, the same on every server) avoids that; it belongs with the other private settings, not here.
- The names in a shared hand are the display names used at the table, visible to whoever holds the link.

## Not done

- A copy-as-text record of a hand (the PGN idea proper).
- Running points per team during the replay (the final points are shown at the end).
- Hands older than 7 days are off a player's list; a link made earlier still opens.

## Readability pass done with this change (2026-12-22)

The collaborator found the names in "Show the initial hands" invisible in some themes (`.deal-row .who` used
the light shade of the team colour on the ivory pop-up). Fixed (dark shade), then every screen and pop-up was
checked in all six themes, desktop and phone, with a scratch script (headless Chrome; not in the repo, it
needs Playwright): computed contrast for text on plain backgrounds, screen pixels for text on the felt.
Also fixed from that pass: Noir accent buttons (dark text on a slightly lighter red: was white at 4.2:1),
the Serpentine felt (deepened so its cream text reads: was about 2.4:1), and the cards-left number on a seat
(now a small tab on the seat's top edge; it was touching the end of the name).
Left as designed: suits you cannot bid (disabled, dimmed) and the "Bid higher" row (dimmed until pointed at).

## Replay as a table (2026-12-23)

The first viewer listed the hands as rows; the collaborator could not tell the teams apart or follow the play
and asked for the table itself with every player and card shown. `showReplay` now draws a full-screen overlay
(`#replay`, classes `rt-*` in style.css):

- seats round the felt in their team colours (name, team, dealer / bidder marks), each with its whole hand face
  up; the viewer's own seat (or the bidder's, for a shared hand) is at the bottom;
- calls as bubbles at the seats with the standing bid in the middle; cards played to the middle, each under
  its player's name; the trick's taker ringed; points taken by each team running in the top bar
  (`rtTricks`: a trick's taker is the next trick's leader, the last trick's side is read off the final points);
- desktop: a side list of every call and trick; controls start / back / play-pause / next / end, arrow keys,
  space, Esc; the private card review moved to a button at the end of one's own hands;
- layouts for desktop, phone, short phone and a phone held sideways, 6 and 8 players.

Checked by script at 1280x860, 390x800, 360x640 and 844x390 for both table sizes: all 48 / 64 cards on screen
at the deal, no seat off-screen or overlapping another; text on the bars, name plates and lists measured in
the six themes; the felt text looked at in each theme.

Lesson kept for next time: a clean-up of old rules left one stray `}` in style.css, which silently dropped the
`.card` rule after it (every card face on the site would have gone blank). Caught on the theme screenshots
before upload. The scratch checks now include a bracket-balance check of style.css.
