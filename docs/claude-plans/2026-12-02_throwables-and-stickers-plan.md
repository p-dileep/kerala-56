# Throwables and stickers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Seated players can throw an item at another seat or show a sticker over their own seat; everyone in the room sees it; nothing is stored.

**Architecture:** One shared catalogue file (`public/reactions.js`, loaded by the browser and `require`d by the server) lists item and sticker ids. A pure checker in `src/react.js` decides whether a send is allowed; `src/server.js` wires two socket events through it and relays to the room without touching room state. The client adds a top-bar button, a picker, an aim layer over the seats and the animations.

**Tech Stack:** Node 18+, express 5, socket.io 4 (server + `socket.io-client` in tests), plain browser JS/CSS, no new dependencies.

**Spec:** `docs/claude-plans/2026-12-02_throwables-and-stickers.md`

## Global Constraints
- Only seated humans can send; watchers see but cannot send.
- Nothing is saved: not in room state, `room.chat`, the hand log or Supabase; no `broadcast(room)` for a reaction.
- At most one send (throw or sticker together) per seat every 5000 ms, enforced on the server.
- Never blocks the game: no modal, cards and bid buttons stay usable.
- Items, ids and looks: egg, tomato, slipper, coconut, chilli, water (bad); garland, ponnada, crown, clap, payasam, fireworks (good). Emoji for egg 🥚, tomato 🍅, slipper 🩴, coconut 🥥, chilli 🌶️, water 🪣, crown 👑, clap 👏, fireworks 🎆; own inline SVG for ponnada, garland, payasam, plus the egg-splat and water-splash effects.
- Stickers (ids -> text): ayyo "അയ്യോ!", kollam "കൊള്ളാം!", paali "പണി പാളി", chathi "ചതിച്ചല്ലോ", entammo "എന്റമ്മോ", laugh 😂, angry 😡, shock 😱, pray 🙏, facepalm 🤦, cool 😎. Shown as written in both languages.
- No sounds. No chat line for a reaction.
- Labels (item names, button titles, "Mute throws") in English with Malayalam in `public/lang.js`.
- PUBLIC repo: no hosting details in any tracked file. Ask the user before every commit and push.

## Review Focus
1. A throw at an empty seat, at oneself, or at a seat number outside 0..N-1 (including `"3"` as a string) is refused (Task 1 test).
2. Junk ids such as `"__proto__"`, `"constructor"` or a missing field are refused, never crash the server (Task 1 test).
3. A refresh or rejoin shows no old reaction: the room payload carries no reaction data (Task 2 test checks the payload keys).
4. The sender's or target's seat element is missing at animation time (layout re-render, seat emptied): the animation is skipped without an exception (Task 3 check).
5. Several throws arrive at once: each animates and every overlay element is removed afterwards (Task 3 check: `.react-fx` count back to 0).

---

### Task 1: Catalogue and send checker

**Files:**
- Create: `public/reactions.js`
- Create: `src/react.js`
- Create: `test/react.js`
- Modify: `package.json` (`test` script: add `&& node test/react.js` at the end)

**Interfaces:**
- Produces: `public/reactions.js` defines `REACTIONS = { throws: [{ id, kind: 'bad'|'good', emoji?, svg?, name }], stickers: [{ id, text }] }`; in the browser it sets `window.REACTIONS`, under Node it does `module.exports = REACTIONS` (guard with `typeof module !== 'undefined'`). `svg` holds the inline SVG string for ponnada, garland, payasam; two more SVG strings `REACTIONS.fx = { splat, splash }`.
- Produces: `src/react.js` exports `COOLDOWN_MS = 5000` and `checkReaction(room, seat, kind, msg, now)` -> the event payload to relay, or `null`. `kind` is `'throw'` (msg `{ to, item }`, returns `{ from: seat, to, item }`) or `'sticker'` (msg `{ id }`, returns `{ from: seat, id }`). On success it records `room.reactAt[seat] = now` (creating `room.reactAt = {}` if missing). Refusals return `null` silently.

- [ ] **Step 1: Write the failing test** `test/react.js` (unit part), with `room = { seats: [human, human, bot, empty, human, bot] }` built from `{ kind }`:
```js
assert.deepEqual(checkReaction(room, 0, 'throw', { to: 2, item: 'egg' }, 1000), { from: 0, to: 2, item: 'egg' });
assert.equal(checkReaction(room, 0, 'throw', { to: 4, item: 'crown' }, 5999), null);     // cooldown, shared
assert.ok(checkReaction(room, 0, 'sticker', { id: 'ayyo' }, 6000));                       // 5000 ms later: allowed
assert.equal(checkReaction(room, -1, 'sticker', { id: 'ayyo' }, 9e9), null);              // watcher
for (const to of [1, 3, 6, -1, '4', 2.5, undefined]) assert.equal(checkReaction(room, 1, 'throw', { to, item: 'egg' }, 9e9), null); // self (1), empty (3), out of range, wrong type
assert.deepEqual(checkReaction(room, 1, 'throw', { to: 5, item: 'egg' }, 9e9), { from: 1, to: 5, item: 'egg' }); // a bot is a fine target
for (const item of ['__proto__', 'constructor', '', null, 'rock']) assert.equal(checkReaction(room, 4, 'throw', { to: 0, item }, 9e9), null);
assert.equal(checkReaction(room, 4, 'sticker', { id: 'toString' }, 9e9), null);
assert.equal(checkReaction(room, 4, 'throw', null, 9e9), null);
assert.equal(REACTIONS.throws.length, 12); assert.equal(REACTIONS.stickers.length, 11);
```
(Use a fresh `now` per refused case so the cooldown never masks the reason; the self/empty/range loop must not consume seat 1's cooldown.)

- [ ] **Step 2: Run it**: `node test/react.js` -> FAIL, `Cannot find module '../src/react'`.
- [ ] **Step 3: Implement** `public/reactions.js` (ids, emoji, names and texts exactly as in Global Constraints; SVGs small, viewBox 0 0 64 64, under 1 KB each) and `src/react.js` (`require('../public/reactions')`; look ids up in a `Set`, check `Number.isInteger(to)`, `0 <= to < room.seats.length`, `to !== seat`, `room.seats[to].kind !== 'empty'`, `seat >= 0`).
- [ ] **Step 4: Run it**: `node test/react.js` -> prints `react checks passed`, exit 0.

### Task 2: Server events

**Files:**
- Modify: `src/server.js` (new handlers beside `socket.on('chat', ...)` near line 728; room payload near line 328)
- Test: `test/react.js` (socket part, after the unit part)

**Interfaces:**
- Consumes: `checkReaction`, `COOLDOWN_MS` from Task 1.
- Produces: client -> server `throw` `{ to, item }`, `sticker` `{ id }`; server -> room `thrown` `{ from, to, item }`, `stickered` `{ from, id }` via `io.to(room.code).emit`. Room payload gains `reactions: true`. Seat for the sender: `seatOfToken(room, socket.data.token)`.

- [ ] **Step 1: Write the failing socket test** in `test/react.js`: set env like `test/socket.js` (`PORT=0`, `HAND_LOG` to a temp file, `PLAYERS_FILE=off`, short bot delays), `require('../src/server')`, `server.listen(0)`. Host `a` creates a 6-player room (`createRoom { name: 'A', players: 6 }`), `b` joins by code (`name: 'B'`), then `a` emits `start` (bots fill the rest); `w` then joins by code (`name: 'W'`): once a game is running `joinRoom` does not seat newcomers, so `w`'s `mySeat` is `null` (a watcher). Bots keep playing during the test; that is fine. Assertions:
```js
// a's room payload: r.reactions === true and no key matching /react/i other than 'reactions'
const chatBefore = rooms.get(code).chat.length;
a.emit('throw', { to: bSeat, item: 'tomato' });   // w receives thrown { from: aSeat, to: bSeat, item: 'tomato' }
a.emit('sticker', { id: 'kollam' });              // within 5 s: nobody receives stickered (wait 300 ms)
w.emit('sticker', { id: 'ayyo' });                // watcher: nobody receives (wait 300 ms)
b.emit('sticker', { id: 'cool' });                // a receives stickered { from: bSeat, id: 'cool' }
// nothing stored: room.chat has no new line from a reaction (only bot/system lines may appear: filter by /tomato|kollam|cool|ayyo/)
```
- [ ] **Step 2: Run it**: `node test/react.js` -> FAIL (timeout waiting for `thrown`).
- [ ] **Step 3: Implement** the two handlers (`getRoom()`, seat lookup, `checkReaction`, emit to `room.code`; no `broadcast`) and `reactions: true` in the payload.
- [ ] **Step 4: Run** `node test/react.js` -> `react checks passed`, `react socket passed`, exit 0; then `npm test` -> all suites pass.

### Task 3: Client: button, picker, aim, animations, mute

**Files:**
- Modify: `public/index.html` (top bar: `<button id="reactBtn" class="chip react hidden" ...>` before `railToggle`; `<script src="/reactions.js"></script>` before `/app.js`)
- Modify: `public/app.js`, `public/style.css`, `public/lang.js` (Malayalam for item names, "Throw or react", "Pick a player", "Cancel", "Mute throws")
- Modify: `README.md` (one short paragraph), `CLAUDE.md` (Recent entry, size rules)

**Interfaces:**
- Consumes: `window.REACTIONS`; socket events and `room.reactions` from Task 2; seat elements `#seats .seat[data-seat="i"]`; `Lang.get/set` for localStorage.
- Produces: functions in app.js `openReactPicker()`, `aimThrow(item)`, `flyThrow(from, to, item)`, `showSticker(from, id)`; mute key `g56mute` ('1' = muted).

- [ ] **Step 1: Button and picker.** `reactBtn` shows only when `room.reactions && room.mySeat !== null`. It opens a panel just under the top bar (never at the bottom, where the hand and bid panel are): a row of stickers, a row of bad items, a row of good items, a "Mute throws" toggle. The panel closes on pick, on the button again, or a tap outside. While the 5 s cooldown runs after a send, the items show disabled.
- [ ] **Step 2: Aim.** Picking a throwable adds a full-screen `.react-aim` layer above the seats with one target button over each non-empty seat except mine (positioned from each seat's `getBoundingClientRect()`), a "Pick a player" hint and Cancel; this avoids clashing with seat buttons underneath. Tapping a target emits `throw` and removes the layer.
- [ ] **Step 3: Animations.** On `thrown`: unless muted, `flyThrow` creates a `.react-fx` element at the sender seat's centre and moves it to the target's centre (~700 ms ease-out; the slipper spins), then a landing effect (~800 ms): egg -> `fx.splat` yellow and drip, tomato -> red splat, water -> `fx.splash`, coconut -> target seat shakes, chilli -> seat flashes red with steam, garland/ponnada drop over the seat, crown sits on top, clap pulses, payasam slides and stops, fireworks bursts above. Remove the element at the end. On `stickered`: `showSticker` pops the text/emoji over the sender's seat for 2000 ms. If either seat element is missing, do nothing. Muted screens ignore both events.
- [ ] **Step 4: Check in a browser** (scratch Playwright script, nothing added to the repo): start `node src/server.js`, open two pages on one table plus one watcher page, at 360x640 and 1280x800, 6- and 8-player. Expected: button hidden for the watcher; throw and sticker seen on all three pages; screenshot mid-flight and on landing look right; no console errors; 3 s after a burst of throws from two players, `document.querySelectorAll('.react-fx').length === 0`; Malayalam labels with `?lang=ml`; mute survives a reload. Also `node --check public/app.js public/reactions.js` and `npm test` pass.
- [ ] **Step 5: Docs and commit.** README paragraph, CLAUDE.md Recent entry pointing to the design and this plan. Ask the user, then commit (`Throwables and stickers at the table`); push only when the user says so. Note for deploy: the client goes live at once but hides the button until the server sends `reactions: true` after the night deploy.
