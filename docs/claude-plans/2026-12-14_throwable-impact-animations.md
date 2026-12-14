# Throwables: impact animations (2026-12-14)

Asked for by a collaborator: the twelve throwables kept, but each should feel like the real thing landing
("like being hit with a coconut or a bucket of water"). Browser only: no server, socket or list change.

## What makes a hit read as a hit (used for the six "bad play" items)
1. Wind-up, then a fast flight that speeds up and is biggest on arrival (`hurl`).
2. A hard stop of about 0.1 s on contact.
3. The target reacts: the seat is knocked along the throw and springs back (`knockSeat`), the table jolts
   (`shakeTable`, skipped with prefers-reduced-motion), a short phone vibration where the browser allows it.
4. Pieces fly off (`fling`, `burst`) and something stays on the seat for a few seconds (`cover`, `drips`).

The six "good play" items come in on a slow high arc (`loft`), settle, and stay about four seconds with a glow.

## Per item (`THROW_FX` in public/app.js, pieces in public/style.css under "impact throws")
- Coconut: thud, bounces up, cracks into two halves, coconut water and shell bits, stars circle the seat.
- Bucket of water: tips over the seat, a sheet of water, splash and droplets, wet sheen, drips and a puddle.
- Rotten egg: shell bits and yolk, the splat slides slowly down the seat, yolk drips, a bad smell rises.
- Tomato: squashed flat, pulp and seeds all round, a red stain that fades, drips.
- Slipper: three slaps from alternate sides, the last the hardest, a starburst at each, then it spins away.
- Green chilli: swallowed, the seat glows red and shivers, flames along the top, steam from both sides, smoke.
- Jasmine garland: dropped over the seat, petals drift down, glints.
- Ponnada: shaken out wide, laid over the seat, glints.
- Crown: hangs in turning light, drops and bounces twice onto the seat.
- Applause: three pairs of hands clapping in time, confetti.
- Payasam: carried in level, set down, steam and hearts.
- Fireworks: four rockets from the thrower, staggered bursts above the seat, glitter coming down.

Effects are plain elements over the page (`.react-fx`), each removed when its animation ends and by a timer in
any case. The old `.seat.react-shake` / `.seat.react-hot` classes are gone. The mute switch is unchanged.

## Checks
- Headless Chrome on a local table, every item, 900x680 and 390x760: no console errors, nothing left on screen
  8 s after a throw. `node test/react.js` passes.

## Not in this change
- Sound. Good items staying until the next hand, throw-back, pile-on, end-of-match awards.
