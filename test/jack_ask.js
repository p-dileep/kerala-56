// jackAsk (src/bot.js): the team has settled on a suit, then a human team mate calls another suit with its Jack.
// The bots answer with a Jack the team has not shown, and the no-trump count (ntCount + ntCalledLead) then finds
// 40 no-trump. Deal and calls of hand #4088 (2026-12-28); seat 0 is the human.
const assert = require('assert');
const E = require('../src/engine');
const Bot = require('../src/bot');
const { rigHand, toAction } = require('./imitate');

const dealt = ['10S0 KS0 JH1 10H0 9C1 10C0 JD0 10D1', 'AS1 JH0 9H0 JC0 AC1 KC0 9D0 QD1', 'JS0 JS1 KS1 KH0 QH1 JD1 9D1 10D0',
  '9S1 9S0 10S1 9H1 9C0 KC1 QC0 QD0', 'QS0 AH1 10H1 JC1 AC0 AD0 AD1 KD0', 'AS0 QS1 AH0 KH1 QH0 10C1 QC1 KD1'].map((x) => x.split(' '));
const auction = [{ seat: 4, suit: 'D', type: 'bid', value: 28, hasJack: false }, { seat: 5, type: 'pass' },
  { seat: 0, suit: 'D', type: 'bid', value: 29, hasJack: true }, { seat: 1, type: 'pass' },
  { n: 2, seat: 2, suit: 'D', type: 'plus', value: 31, hasJack: true }, { seat: 3, type: 'pass' }, { seat: 4, type: 'pass' }, { seat: 5, type: 'pass' },
  { seat: 0, suit: 'H', type: 'bid', value: 32, hasJack: true }, { seat: 1, type: 'pass' }];
const h = { id: 1, players: 6, dealer: 3, handNo: 1, seats: [0, 1, 2, 3, 4, 5].map((i) => ({ kind: i ? 'bot' : 'human', name: 'P' + i })), dealt, auction };
const P = (on) => ({ ...Bot.DEFAULT_PARAMS, simDeals: 0, ...(on ? { jackAsk: [0], ntCalledLead: 1, ntCount: 1 } : {}) });
const start = () => { const s = rigHand(h); for (const a of auction) E.applyBid(s, a.seat, toAction(s, a)); return s; };
const call = (s, seat, on = true) => Bot.chooseBid(Bot.botView(s, seat), P(on));

let s = start();
let a = call(s, 2);
assert.deepStrictEqual([a.type, a.value, a.suit], ['bid', 33, 'S'], 'seat 2 shows its spade Jack');
assert.notStrictEqual(call(s, 2, false).suit, 'S', 'without jackAsk it does not');
E.applyBid(s, 2, a); E.applyBid(s, 3, { type: 'pass' });
a = call(s, 4);
assert.deepStrictEqual([a.type, a.value, a.suit], ['bid', 34, 'C'], 'seat 4 shows its club Jack');
E.applyBid(s, 4, a); E.applyBid(s, 5, { type: 'pass' });
// the asker passes: the team is not left in the answer suit. Seat 2 now counts six sure tricks and calls 40 no-trump
E.applyBid(s, 0, { type: 'pass' }); E.applyBid(s, 1, { type: 'pass' });
assert.strictEqual(Bot.ntSureTricks(Bot.botView(s, 2), P(true)) >= 6, true, 'six sure no-trump tricks seen from seat 2');
a = call(s, 2);
assert.deepStrictEqual([a.type, a.value, a.suit], ['bid', 40, 'NT']);
// without the count the same seat goes back to the settled suit
a = Bot.chooseBid(Bot.botView(s, 2), { ...P(true), ntCount: 0 });
assert.deepStrictEqual([a.type, a.suit], ['bid', 'D'], 'back to diamonds, not left in clubs');
console.log('jack ask passed');
