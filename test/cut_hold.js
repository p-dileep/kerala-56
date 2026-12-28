// cutHold (src/bot.js): a team mate said NS in a side suit I hold, so the trumps are kept for cutting: the declarer
// leads that suit for the cut, where without the knob it starts drawing trumps with the Jack.
const assert = require('assert');
const E = require('../src/engine');
const Bot = require('../src/bot');
const { rigHand } = require('./imitate');

const dealt = ['QS0 JH0 9H0 AH0 KH0 AC0 KC0 QD0', 'JS0 9S0 AS0 10H0 9C0 10C0 JD0 9D0', 'KS0 QS1 10H1 QH0 AD0 10D0 KD0 QD1',
  'JS1 9S1 AS1 KH1 JC0 QC0 JD1 9D1', '10S0 10S1 KS1 QH1 AD1 10D1 KD1 AH1', 'JH1 9H1 JC1 9C1 AC1 10C1 KC1 QC1'].map((x) => x.split(' '));
const h = { players: 6, dealer: 5, dealt };   // seat 0 opens and leads; seat 2 (team mate) holds no clubs
function lead(P) {
  const s = rigHand(h);
  E.applyBid(s, 0, { type: 'bid', value: 28, suit: 'C' });
  E.applyBid(s, 1, { type: 'pass' });
  const ns = E.legalBidActions(s, 2).ns[0];
  assert.strictEqual(ns.suit, 'C', 'NS names the suit of the bid it answers');
  E.applyBid(s, 2, { type: 'ns', value: ns.value });
  for (const seat of [3, 4, 5]) E.applyBid(s, seat, { type: 'pass' });
  E.applyBid(s, 0, { type: 'bid', value: 30, suit: 'H' });
  for (const seat of [1, 2, 3, 4, 5]) E.applyBid(s, seat, { type: 'pass' });
  while (s.phase === 'selfraise') E.applyBid(s, s.turn, { type: 'keep' });
  assert.strictEqual(s.phase, 'playing'); assert.strictEqual(s.turn, 0);
  return Bot.choosePlay(Bot.botView(s, 0), { ...Bot.DEFAULT_PARAMS, ...P });
}
assert.strictEqual(lead({}).slice(0, -1), 'JH', 'old: draws trumps with the Jack');
const c = lead({ cutHold: 1 });
assert.strictEqual(c.slice(-2, -1), 'C', 'cutHold: leads the suit the team mate cuts, got ' + c);
console.log('cut hold passed');
