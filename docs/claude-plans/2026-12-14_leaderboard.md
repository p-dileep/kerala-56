# Leaderboard with provisional ratings (2026-12-14)

Asked for by a collaborator; modelled on lichess.org (a "?" after a rating that is not settled, and no
leaderboard place until enough rated games).

## Decisions (collaborator)
- A rating is provisional until 30 rated hands (`NEW_HANDS`, the point where the Elo step drops from 24 to 12).
  It is shown as "1042?" on the lobby button, the account page and the leaderboard.
- Provisional players are kept out of the ranking; they are listed below it under "New players", without a rank.
- Hands against bots count as before (no separate "hands with humans" column).
- Players with no rated hand are not listed.

## What changed
- `src/accounts.js`: `publicView` adds `provisional`; `board()` returns `{ ranked, fresh, minHands, activeDays }`
  (name, rating, hands, hands won, active = seen in the last 30 days; at most 200 rows per list). With a shared
  store the records are re-read at most once a minute, since the other server may have rated hands since.
- `src/server.js`: socket event `leaderboard` (one request a second per socket).
- `public/`: "Leaderboard" button in the lobby, page `#leaderboard` inside the account screen
  ("Active (last 30 days)" / "Everyone", own row highlighted, own rank or hands still needed), EN + ML text.
- `test/socket.js`: leaderboard test (ranking, provisional list, no private fields in a row).

## Checks
- Browser (headless Chrome, made-up players in a scratch `PLAYERS_FILE`): 1280x900 and 360x740, EN + ML, no console errors.
- `npm test`: all pass except the replay check in `test/socket.js` ("replay rows wrong"), which also fails on
  untouched `main` on the test machine: the test asks for `myHands` before the server has finished appending
  hand 3 to the local hand log. With the request delayed 300 ms it passes on both. Not changed here.

## Not in this change
- Search, follow and friends (needs a new store table).
- The Malayalam strings need a native reader's check.
