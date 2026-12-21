'use strict';
// node test/rating_rates.js [data/hands.jsonl]
// How often is a contract made? Counted from the hand log (test/fetch_hands.js), split by bid level, by whether
// the bidding team plays the first card (the "opening" side) and by who bid (human or bot). Prints counts only:
// no names, no ids. Input for docs/claude-plans/2026-12-21_rating-by-difficulty.md.
const fs = require('fs');
const E = require('../src/engine');

const file = process.argv[2] || 'data/hands.jsonl';
const rows = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
const band = (v) => (v >= 48 ? '48+' : v >= 40 ? '40-47' : v >= 34 ? '34-39' : '28-33');
const tally = new Map();
const add = (key, made) => { const t = tally.get(key) || { n: 0, made: 0 }; t.n++; if (made) t.made++; tally.set(key, t); };
let used = 0;
for (const h of rows) {
  const r = h.result, c = h.contract || (r && r.contract);
  if (!r || r.void || r.conceded != null || !c || !Array.isArray(h.seats)) continue;
  const n = h.players || h.seats.length;
  const opener = Array.isArray(h.played) && h.played[0] && Number.isInteger(h.played[0].seat) ? h.played[0].seat : E.nextSeat(h.dealer, n);
  const side = opener % 2 === c.seat % 2 ? 'bidders open' : 'defenders open';
  const who = h.seats[c.seat] && h.seats[c.seat].kind === 'human' ? 'human bid' : 'bot bid';
  const humans = h.seats.some((s) => s.kind === 'human');
  used++;
  for (const key of [`all | ${band(c.value)}`, `all | ${band(c.value)} | ${side}`, `all | ${side}`, `all | ${who}`, `all | bidder leads first: ${opener === c.seat ? 'yes' : 'no'}`,
    `${n}p | ${band(c.value)} | ${side}`, ...(humans ? [`with humans | ${band(c.value)} | ${side}`] : []), ...(c.mult > 1 ? [`all | doubled x${c.mult}`] : [])]) add(key, r.made);
}
console.log(`${used} settled hands of ${rows.length} rows (void and conceded hands left out)\n`);
console.log('group'.padEnd(46) + 'hands'.padStart(7) + 'made'.padStart(7) + '  made %');
for (const [key, t] of [...tally].sort((a, b) => a[0].localeCompare(b[0])))
  console.log(key.padEnd(46) + String(t.n).padStart(7) + String(t.made).padStart(7) + ('  ' + (100 * t.made / t.n).toFixed(1) + '%' + (t.n < 50 ? '  (few hands)' : '')));
