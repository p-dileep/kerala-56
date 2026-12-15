'use strict';
// A player's year at the table, worked out from the logged hands they sat in (the `hands` rows: seats,
// contract, result, created_at). Pure: buildRecap(rows, pid) -> the numbers the client's recap shows.
// Void hands (no chips moved) are left out. Bots count as partners and opponents, by their names.
const team = (seat) => seat % 2;

function buildRecap(rows, pid) {
  const hands = rows.filter((h) => h && h.seats && h.result && !h.result.void && h.contract && h.seats.some((s) => s.pid === pid))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const out = { hands: hands.length, won: 0, days: 0, busiest: null, first: null, streak: 0, called: 0, made: 0, big: null, suit: null,
    chips: 0, partner: null, bestMate: null, rival: null, humans: 0, hours: new Array(24).fill(0), six: 0, eight: 0, defended: 0, beaten: 0 };
  if (!hands.length) return out;
  const days = new Map(), suits = new Map(), mates = new Map(), foes = new Map(), met = new Set();
  let run = 0;
  for (const h of hands) {
    const me = h.seats.findIndex((s) => s.pid === pid), mine = team(me), win = h.result.receiver === mine, at = new Date(h.created_at);
    const day = h.created_at.slice(0, 10);
    days.set(day, (days.get(day) || 0) + 1);
    out.hours[at.getUTCHours()]++;
    if (h.seats.length === 8) out.eight++; else out.six++;
    if (win) { out.won++; run++; out.streak = Math.max(out.streak, run); } else run = 0;
    out.chips += (win ? 1 : -1) * (h.result.paid || 0);
    const c = h.contract;
    if (c.seat === me) {
      out.called++;
      suits.set(c.suit, (suits.get(c.suit) || 0) + 1);
      if (h.result.made) { out.made++; if (!out.big || c.value > out.big.value) out.big = { value: c.value, suit: c.suit, at: day }; }
    } else if (c.team !== mine) { out.defended++; if (!h.result.made) out.beaten++; }
    h.seats.forEach((s, i) => {
      if (i === me || s.kind === 'empty') return;
      const key = s.pid ? `p${s.pid}` : `${s.kind}:${s.name}`, book = team(i) === mine ? mates : foes;
      const e = book.get(key) || book.set(key, { name: s.name, bot: s.kind === 'bot', pid: s.pid || null, n: 0, won: 0 }).get(key);
      e.name = s.name; e.n++; if (win) e.won++;
      if (s.kind === 'human') met.add(key);
    });
  }
  const top = (m, score, min = 1) => [...m.values()].filter((e) => e.n >= min).sort((a, b) => score(b) - score(a) || b.n - a.n)[0] || null;
  const show = (e) => e && { name: e.name, bot: e.bot, pid: e.pid, hands: e.n, won: e.won };
  const [bd, bn] = [...days.entries()].sort((a, b) => b[1] - a[1])[0];
  out.days = days.size; out.busiest = { day: bd, hands: bn }; out.first = hands[0].created_at.slice(0, 10);
  out.suit = suits.size ? [...suits.entries()].sort((a, b) => b[1] - a[1])[0][0] : null;
  // partners and rivals: people first; a bot only when no person qualifies
  const people = (m) => new Map([...m].filter(([, e]) => !e.bot));
  out.partner = show(top(people(mates), (e) => e.n) || top(mates, (e) => e.n));
  out.bestMate = show(top(people(mates), (e) => e.won / e.n, 8) || top(mates, (e) => e.won / e.n, 8));
  out.rival = show(top(people(foes), (e) => e.n - e.won, 5) || top(foes, (e) => e.n - e.won, 5));   // the one I lost to most often
  out.humans = met.size;
  return out;
}

module.exports = { buildRecap };
