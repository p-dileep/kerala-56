'use strict';
// probeBack: a team mate's new suit called WITHOUT the Jack, when the team already had another suit, is a question.
// The bot with none of that suit says NS; the team mate who called the team's suit, and the last to speak, go back.
const assert = require('assert');
const E = require('../src/engine'); const B = require('../src/bot');
const { rigHand } = require('./imitate');

// seat 0 asks. Team A = seats 0, 2, 4. Seat 2 called hearts; seat 4 holds no club.
const dealt = [
  ['JH0', '9H0', 'AH0', '10C1', '9C0', 'AC0', 'KS0', 'QS0'],   // the asker: clubs without the Jack (the engine marks that itself)
  ['JS0', '9S0', 'AS0', '10S0', 'KD0', 'QD0', 'KC0', 'QC0'],
  ['JH1', '9H1', '10H0', 'KH0', '10C0', 'KC1', 'AD0', '10D0'],
  ['JS1', '9S1', 'AS1', '10S1', 'KD1', 'QD1', 'QC1', 'QH0'],
  ['AH1', '10H1', 'KH1', 'QH1', 'JD0', '9D0', 'AD1', '10D1'],
  ['JD1', '9D1', 'JC1', '9C1', 'AC1', 'JC0', 'KS1', 'QS1']
];
function auction(calls) {
  const s = rigHand({ players: 6, dealer: 5, dealt });
  for (const [seat, act] of calls) { assert.equal(s.turn, seat, `turn ${s.turn}, expected ${seat}`); E.applyBid(s, seat, act); }
  return s;
}
const P = (extra) => Object.assign({}, B.DEFAULT_PARAMS, { simDeals: 0 }, extra);
const pass = { type: 'pass' };
// 0: 28 hearts (holds the Jack); 2: 29 hearts (so hearts is "its" suit too); 0: 30 clubs, a suit it holds no Jack in
const s = auction([[0, { type: 'bid', value: 28, suit: 'H' }], [1, pass], [2, { type: 'bid', value: 29, suit: 'H' }], [3, pass], [4, pass], [5, pass],
  [0, { type: 'bid', value: 30, suit: 'C' }], [1, pass]]);
// seat 2 called hearts and holds two small clubs: back to hearts
assert.deepEqual(B.decide(B.botView(s, 2), P({ probeBack: [0] })).action, { type: 'bid', value: 31, suit: 'H' });
// off, or the asker not on the list: the rule does nothing
const off = B.decide(B.botView(s, 2), P({ probeBack: 0 })).action, other = B.decide(B.botView(s, 2), P({ probeBack: [4] })).action;
assert.deepEqual(other, off);
// seat 4, when seat 2 passes instead: no club at all -> NS
E.applyBid(s, 2, pass); E.applyBid(s, 3, pass);
const a4 = B.decide(B.botView(s, 4), P({ probeBack: [0] })).action;
assert.equal(a4.type, 'ns');
// with the club Jack in hand probeBack does not pull the asker out of clubs
const dealt2 = dealt.map((x) => x.slice()); dealt2[2][4] = 'JC1'; dealt2[5][2] = '10C0';   // seat 2 now holds a club Jack
const s2 = rigHand({ players: 6, dealer: 5, dealt: dealt2 });
for (const [seat, act] of [[0, { type: 'bid', value: 28, suit: 'H' }], [1, pass], [2, { type: 'bid', value: 29, suit: 'H' }], [3, pass], [4, pass], [5, pass], [0, { type: 'bid', value: 30, suit: 'C' }], [1, pass]]) E.applyBid(s2, seat, act);
// (the older go-back rule may still act; probeBack itself adds nothing here)
assert.deepEqual(B.decide(B.botView(s2, 2), P({ probeBack: [0] })).action, B.decide(B.botView(s2, 2), P({ probeBack: 0 })).action);
console.log('probe passed');
