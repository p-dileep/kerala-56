# Throwables and stickers at the table (design, 2026-12-02)

## Why
The user wants players to react to the play the way GGPoker tables allow: throw something at a player
who played badly, give something to one who played well, and show a quick feeling over your own seat.
Our own items, Kerala-flavoured; nothing taken from GGPoker.

## Goals
- Seated players can throw an item at any other seat (partner, opponent or bot).
- Seated players can show a sticker over their own seat.
- Everyone in the room (players and watchers) sees them.
- Any player can mute throwables and stickers on their own screen.

## Non-goals / anti-goals
- Watchers cannot send anything (user decision).
- Nothing is saved: not in room state, chat history, the hand log or Supabase; a rejoin shows nothing old.
- Never blocks or slows the game: no modal, no waiting, cards and bid buttons stay usable underneath.
- No spam: one send per player every 5 s, checked on the server.
- No sounds (my call; can come later).

## Items (user approved the list)
Bad play, thrown at a seat: rotten egg (splat, drips), tomato (squash), slipper (spins, bonks),
coconut (thud, small shake), green chilli (seat flashes red, steam), bucket of water (splash).
Good play, given to a seat: jasmine garland (drops round the seat), ponnada (settles over the seat),
crown (lands on top), clapping hands, payasam glass (slides across), fireworks (burst above the seat).
Stickers over your own seat, about 2 s: "അയ്യോ!", "കൊള്ളാം!", "പണി പാളി", "ചതിച്ചല്ലോ", "എന്റമ്മോ",
and 😂 😡 😱 🙏 🤦 😎.

## Approaches considered
1. All emoji + CSS animation: quickest, but looks differ by phone and there is no emoji for a ponnada
   or a jasmine garland.
2. All our own drawings: same everywhere, most Kerala, most work (12 items + 6 effects).
3. **Mix (chosen by the user):** emoji for egg, tomato, slipper, coconut, chilli, bucket, crown, clapping
   hands, fireworks; our own small inline SVGs for the ponnada, jasmine garland, payasam glass, and the
   egg-splat and water-splash effects. Text stickers are styled text in any approach.

## How it works
- Server: new socket events `throw` `{ to, item }` and `sticker` `{ id }`. Accept only from a seated
  player, only known item/sticker ids, `to` a real seat that is not the sender, at most one send per
  seat every 5 s. Pass on at once to the room as `thrown` `{ from, to, item }` / `stickered`
  `{ from, id }`; do not call `broadcast(room)` and keep nothing.
- Client: a small button in the top bar (seated players only) opens a light picker: the sticker row,
  then the throwables; pick a throwable, then tap a highlighted seat. The item flies from the sender's
  seat to the target using `seatPos()`, so 6- and 8-player layouts and phone layouts all work.
- Mute: a toggle in the picker, remembered in localStorage; muted screens ignore incoming events.
- Labels in English and Malayalam via `public/lang.js`.

## Left to the builder
- Exact animation timings and sizes (aim: under about 1.5 s flight + landing, readable on a 360px phone).
- Where the picker sits on phones so it never covers the player's own cards or the bid panel.
- Seat taps already show seat buttons before the deal on phones (8-player): the target-picking step must
  not clash with that.
- Tests: a socket test for the server checks (watcher refused, unknown item refused, cooldown, self-target
  refused); a headless-browser look at the animation at 360x640 and desktop.
- Deploy: the client part goes live at once, the server part in the night window; the button should stay
  hidden until the server answers the new events (or ship both together and accept a night's gap).
