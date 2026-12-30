// ntReturn (src/bot.js): in the team's no-trump contract the declarer leads a low card to my winner; on lead next I
// play that suit back with my highest card, and the play-out does not overrule it. Deal and calls of hand #4343.
const assert = require('assert');
const E = require('../src/engine');
const Bot = require('../src/bot');
const { rigHand } = require('./imitate');

const dealt = ['JS1 9S1 JH0 JC1 10C1 QC1 JD0 QD0', '9S0 QS1 9H0 10H0 KH0 QH1 9C1 AD0', 'AS0 KS1 QH0 10C0 QC0 JD1 9D1 KD1',
  'JS0 10S1 KS0 QS0 KH1 KC1 AD1 QD1', '10S0 JH1 AH0 10H1 JC0 9C0 AC1 KC0', 'AS1 9H1 AH1 AC0 9D0 10D1 10D0 KD0'].map((x) => x.split(' '));
const s = rigHand({ players: 6, dealer: 0, dealt });
for (const [seat, a] of [[1, { type: 'bid', value: 28, suit: 'H' }], [2, { type: 'bid', value: 29, suit: 'D' }], [3, { type: 'bid', value: 30, suit: 'S' }],
  [4, { type: 'bid', value: 31, suit: 'C' }], [5, { type: 'pass' }], [0, { type: 'bid', value: 48, suit: 'NT' }],
  [1, { type: 'pass' }], [2, { type: 'pass' }], [3, { type: 'pass' }], [4, { type: 'pass' }], [5, { type: 'pass' }]]) E.applyBid(s, seat, a);
while (s.phase === 'selfraise') E.applyBid(s, s.turn, { type: 'keep' });
for (const x of '1:9C1 2:QC0 3:KC1 4:KC0 5:AC0 0:JC1 0:JH0 1:QH1 2:QH0 3:KH1 4:AH0 5:AH1 0:QD0 1:AD0 2:JD1 3:QD1 4:10S0 5:KD0'.split(' ')) {
  if (s.trick.complete) E.collectTrick(s);
  const [seat, id] = x.split(':'); E.playCard(s, +seat, id);
}
if (s.trick.complete) E.collectTrick(s);
assert.strictEqual(s.turn, 2, 'seat 2 won the diamond the declarer led and is on lead');
const view = Bot.botView(s, 2);
assert.strictEqual(Bot.choosePlay(view, { ...Bot.DEFAULT_PARAMS }).slice(-2, -1) === 'D', false, 'old: switches suit');
assert.strictEqual(Bot.choosePlay(view, { ...Bot.DEFAULT_PARAMS, ntReturn: 1 }), '9D1', 'returns the diamond');
assert.strictEqual(Bot.choosePlay(view, { ...Bot.DEFAULT_PARAMS, ntReturn: 1, playSearch: 2, playSearchDeals: 20 }), '9D1', 'the play-out does not overrule it');
console.log('nt return passed');
