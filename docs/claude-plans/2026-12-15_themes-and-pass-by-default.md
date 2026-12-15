# Themes and "Pass by default" (2026-12-15)

Asked for by a collaborator. Browser only: no server or engine change.

## Pass by default
- A tick box just above the player's cards, on the right, shown during their auction while the others call
  (`#autoPass`, `autoPassStep` in public/app.js). Modelled on the check/fold box at an online poker table.
- Ticked, the client sends `pass` on each of the player's turns for the rest of that hand, also with the tab
  in the background (it acts on the `room` update, not on a timer).
- It switches itself off with the next hand, and with a toast when a pass is not allowed (the opener must
  bid) or the call is the player's alone (their own raise window).
- The same at every table, bots or humans.

## Themes
- "Classic" is the look as it was. Others: Aurora, Noir, Brahmaputra (slate and river blue) and Serpentine
  (deep forest green), the last two named after the river and the lake at IIT Guwahati. A per-player choice (`.theme-sel` in the
  lobby and in the table's side panel, localStorage `g56theme`, `data-theme` on `<html>`).
- public/style.css: the colours a theme changes are variables on `:root` (new: `--bg`, `--panel-rgb`,
  `--mist-rgb`, `--pai-stripe`, `--mat-bg`, `--mat-edge`, `--mat-ink`, `--mat-red`, `--mat-t0/t1`,
  `--mat-blue/green`); the fixed `rgba(8,42,48,…)` and `rgba(207,227,226,…)` became `rgba(var(--panel-rgb),…)`
  and `rgba(var(--mist-rgb),…)` with the same values, so Classic is unchanged. Themes: end of the file.
- Cards, the bid panel and the pop-ups keep their light look in every theme.
- Each theme has its own pair of team colours (`--teamA`, `--teamB` with `-rgb` for the seat tint, `-lt` for names
  on dark panels and `-dk` for names on the ivory pop-ups): seats, names, score boxes and chip piles follow it.
  Classic keeps gold and red.

## Checks
- Headless Chrome, local table with bots: two hands with the box ticked ended their auctions without input;
  every theme in the lobby, bidding and play at 1280x800 and 390x780, no console errors. `node test/react.js` passes.
