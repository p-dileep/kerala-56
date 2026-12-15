# 2026 recap (2026-12-15)

Asked for by a collaborator, after lichess's yearly recap: a signed-in player gets a run of cards about their year.

## What the player sees
- A wide button at the top of the lobby's play panel, "Your 2026 recap", for signed-in players until
  31 January 2027 (`RECAP_UNTIL` in public/app.js). A red dot until it has been opened once on that device.
- Seven full-screen cards with Back / Next (also the arrow keys, Esc closes): the opening, hands and days,
  hands won with the longest run and net chips, bidding (favourite trump, contracts called and made, the
  biggest made, contracts brought down in defence), people (most hands with, luckiest partner, toughest
  opponent, players met), the hour they play most, and a closing card with rating, rank, title and a
  "persona". The last card has "Copy my recap" (a one-line text for sharing).
- Fewer than 5 hands in the year: one card saying so.
- One look for every card: the player's own theme (its background, its accent for the big figure, the
  progress bar and the buttons). No separate colours per card.

## How it is worked out
- `src/recap.js` `buildRecap(rows, pid)`: pure, from the logged hands the player sat in (seats, contract,
  result, created_at). Void hands are left out. Hands played as a guest carry no account id and are not counted.
- `src/server.js`: `yearHands(pid, year)` reads only those columns (Supabase in pages of 1000, up to 20000
  rows; or the local hand log), socket event `recap` (signed in only, one request per 2 s), result kept
  10 minutes per player. Hours are counted in UTC and shifted to the player's clock in the browser.
- Only the player themself is sent their recap. It names partners and opponents they sat with.
- `test/recap.js` (added to `npm test`).

## Checks
- A made-up year of 241 hands in a local hand log; all seven cards on 1440x900 and 390x800 (Malayalam),
  Back / Next / arrow keys / close, no console errors.
- The Malayalam strings need a native reader's check.
