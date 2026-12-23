# Bot ratings (2026-12-23)

Asked by the user: every named bot gets a rating like a player's, shown under its name at the table, with the same
30-hand rule, and a place on the leaderboard.

## How

- `makeAccounts({ bots })` (src/accounts.js): each named bot gets a record in the same store as the players
  (`players` table, or the local file). Its `pin_hash` is the word `bot`, which matches no PIN, and bot names are
  reserved, so nobody can sign in as one. Created once per name; the second server finds the row already there.
- `recordHand` now receives the bot's record id for a bot seat, so the bot's rating moves hand by hand and the two
  team averages use the bots' real ratings (before: every bot counted as 1000).
- Seat view carries `rating`, `provisional` and `botId` for a bot; the table shows the rating under the name, the
  seat opens the bot's record card. Leaderboard rows carry `bot: true` (the word "Bot" after the name, no follow
  button); bots are left out of the follow search and cannot be followed.

## Starting numbers

`BOT_START` in src/server.js: each bot's record in the hands logged up to 2026-12-23 (3,483 hands), rated with the
players' own rule (`handDelta`), old bot names folded into the new ones. Matches are not in the log and start at 0.
The bots changed a great deal over those weeks, so these are a starting point; live hands move them from here.

## To know

- Players' rating changes now depend on which bots sit at the table (a strong bot partner raises the team's average).
- Bots take ranks on the leaderboard and in a player's "Rank" tile.
- A bot playing for a player who is away is rated to nobody, as before.
- Test: `test/bot_ratings.js` (in `npm test`).
