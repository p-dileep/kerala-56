# Profile pictures and clickable names (2026-12-21)

Asked for by the collaborator: a picture for every player (guests too), a default for all, a way to change it,
and every player name opening that player's card.

## What was built

- `public/avatars.js`: 24 built-in pictures (a sign on a fixed colour), shared by the browser and the server.
  No uploads: nothing to store, nothing to moderate, no image hosting.
- Default picture: the first letter of the name on a colour worked out from the name. Bots show a robot.
- Change it: the round button beside "Your name" in the lobby (guest or signed in), "Change picture" on the
  account page, and on your own card at the table.
- Where it is kept: a guest's choice in the browser (`localStorage g56avatar`), sent with `hello` and carried
  on the seat. A registered player's choice on the account (`avatar`), so it follows them to any device.
  A browser's guest choice is copied to an account that has none at sign-in.
- Server: socket event `avatar` `{id}` (only ids from the list are accepted, anything else becomes the
  default); `avatar` on the seat view, account view, profile, leaderboard, search and friends rows.
- Names: every seat name at the table (seats, call bubbles, contract chip, trick and result pop-ups, concede
  request) is a button. Registered player -> profile card; guest -> short guest card; bot -> short bot card.
  Opened from a seat, the card also has "Throw something" (the throw panel), so nothing is lost by the name
  taking the tap. A game pop-up that needs an answer is never replaced by a card.

## OWNER STEP (once, Supabase SQL editor)

    alter table public.players add column if not exists avatar text;

Until this column exists the site keeps working: a registered player's picture holds for the visit (and comes
back from their own browser at the next sign-in on the same device) but is not stored, so others see it only
while that player is connected. The server stops trying for 10 minutes after a failed save, then tries again.
The local JSON store needs nothing.

## Not done

- Photo upload (needs image storage and someone to moderate what every player sees).
- Names in the chat lines, the watcher list, the recap and the hand replay: those carry plain text with no
  seat or player id.

## Checks

- `test/follow.js`: picture set on an account, bad id refused, guest picture on the seat, live change.
- Real browsers (guest + registered player + bots at one table): picker, seat pictures, guest / bot / profile
  cards from names, throw panel from a card, picture change seen by the other player, leaderboard rows,
  phone width. No console errors.
