// partnerJackLead (src/bot.js, Jalaja and Keaton): a partner's lead in the suit of the Jack I showed asks for that Jack,
// in a side suit or at no-trump, and only while an opponent could still beat the partner's card. Never in trumps
// (hand #4271: Dileep led the 9 of trumps, already safe, and the rule made Jalaja waste the Jack on it).
const assert = require('assert');
const E = require('../src/engine');
const Bot = require('../src/bot');
const { rigHand } = require('./imitate');

const dealt = ['JS0 AS0 QS1 9H1 KH1 9C1 AC1 JD0', '10S0 10H0 KH0 QH0 JC1 JC0 QC1 QD1', '9S1 QS0 JH0 AH1 9C0 AC0 10C0 AD1',
  'JS1 AS1 10S1 KS0 AH0 KC1 9D0 KD0', '9S0 KS1 JH1 9H0 QH1 10C1 9D1 KD1', '10H1 KC0 QC0 JD1 AD0 10D1 10D0 QD0'].map((x) => x.split(' '));
const bid = (value, suit) => ({ type: 'bid', value, suit }), plus = { type: 'plus', n: 1, suit: 'H' };
// seat 2's view after seat 0 leads `led` and seat 1 plays the heart Queen
function view(auction, led) {
  const s = rigHand({ players: 6, dealer: 5, dealt });
  for (const [seat, a] of auction) {
    while (s.turn !== seat) E.applyBid(s, s.turn, { type: 'pass' });
    const plusHere = a.type === 'plus' && E.legalBidActions(s, seat).plusSuit === a.suit;
    E.applyBid(s, seat, plusHere ? { type: 'plus', n: a.n } : a);
  }
  while (s.phase === 'bidding') E.applyBid(s, s.turn, { type: 'pass' });
  while (s.phase === 'selfraise') E.applyBid(s, s.turn, { type: 'keep' });
  assert.strictEqual(s.phase, 'playing'); assert.strictEqual(s.turn, 0);
  E.playCard(s, 0, led);
  E.playCard(s, 1, 'QH0');
  return Bot.botView(s, 2);
}
// the auction of the hand: both heart Jacks shown by the team
const real = [[0, bid(28, 'S')], [5, bid(29, 'D')], [4, bid(30, 'H')], [5, bid(31, 'D')], [2, bid(32, 'H')], [4, plus],
  [5, bid(34, 'D')], [0, plus], [2, plus], [4, bid(40, 'H')]];
assert.strictEqual(Bot.partnerJackLead(view(real, '9H1')), null, 'trump lead: no rule');
assert.strictEqual(Bot.partnerJackLead(view(real, 'KH1')), null, 'trump lead: no rule');
// spades trump, hearts a side suit, both heart Jacks shown by the team
const both = [[0, bid(28, 'S')], [2, bid(29, 'H')], [4, bid(30, 'H')], [0, bid(31, 'S')]];
assert.strictEqual(Bot.partnerJackLead(view(both, 'KH1')), 'JH0', 'the King can be beaten: the Jack goes on');
assert.strictEqual(Bot.partnerJackLead(view(both, '9H1')), null, 'the 9 cannot be beaten: the Jack stays');
// only my own Jack is known: the other one may be with the opponents
const mine = [[0, bid(28, 'S')], [2, bid(29, 'H')], [0, bid(30, 'S')]];
assert.strictEqual(Bot.partnerJackLead(view(mine, '9H1')), 'JH0', 'the other Jack may be with the opponents');
console.log('partner Jack lead passed');
