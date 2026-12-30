// The blunder guard (src/bot.js `blunder`, `noBlunder`): plays no player would make are named, and with noBlunder
// neither the rules nor the play-out may choose them. Hand #3725 is the model: a team mate leads the Jack of
// trumps, I hold the other Jack and the Ace: the Ace goes on it, the Jack stays to win the next round.
const assert = require('assert');
const E = require('../src/engine');
const Bot = require('../src/bot');

const card = (id) => ({ id, rank: id.slice(0, -2), suit: id.slice(-2, -1) });
function view(trump, table, hand, seat = 3) {   // table: [[seat, id], ...]
  const cards = table.map(([s, id]) => ({ seat: s, card: card(id) }));
  const h = hand.map(card), led = cards[0].card.suit;
  const follow = h.filter((c) => c.suit === led);
  return { players: 6, mySeat: seat, phase: 'playing', hand: h, contract: { suit: trump, seat: 1, team: 1, value: 30, mult: 1 },
    trick: { cards, leader: cards[0].seat }, legal: { cards: (follow.length ? follow : h).map((c) => c.id) } };
}

// jack-under-jack: partner (seat 1) led the Jack of trumps
let v = view('H', [[1, 'JH1'], [2, 'QS1']], ['AS0', 'JH0', 'AH0', '9C0', 'JD1']);
assert.strictEqual(Bot.blunder(v, 'JH0'), 'jack-under-jack');
assert.strictEqual(Bot.blunder(v, 'AH0'), null);
// with the 9 behind it the Jack may go (the 9 is the top trump once both Jacks are out)
v = view('H', [[1, 'JH1'], [2, 'QS1']], ['JH0', '9H0', 'AD1']);
assert.strictEqual(Bot.blunder(v, 'JH0'), null);
// points-to-them: opponents (seat 2) hold the trick with the Jack of trumps; I cannot win
v = view('D', [[2, '10C0'], [1, 'AC0'], [4, 'JD0']], ['JS1', 'JD1', '9D0', 'KD0', 'KD1'], 5);
assert.strictEqual(Bot.blunder(v, 'JS1'), 'points-to-them');
assert.strictEqual(Bot.blunder(v, 'KD0'), null);
// no-cut: opponents hold 5 points, I am void and a trump of mine wins
v = view('D', [[1, '9H1'], [2, 'JH0']], ['QC0', '9D1', 'AD0', '10D0']);
assert.strictEqual(Bot.blunder(v, 'QC0'), 'no-cut');
assert.strictEqual(Bot.blunder(v, '9D1'), null);
// left-to-them and trumped-partner: last to play
v = view('S', [[4, '10H0'], [5, 'KH0'], [0, 'JH0'], [1, 'QH0'], [2, 'AH0']], ['9H1', 'QH1', 'KC0']);
assert.strictEqual(Bot.blunder(v, 'QH1'), null, 'the Jack cannot be beaten: nothing to win');
v = view('S', [[4, '10H0'], [5, 'KH0'], [0, 'AH0'], [1, 'QH0'], [2, 'AH1']], ['9H1', 'QH1', 'KC0']);
assert.strictEqual(Bot.blunder(v, 'QH1'), 'left-to-them');
v = view('S', [[4, '10H0'], [5, 'JH0'], [0, 'AH0'], [1, 'QH0'], [2, 'KH1']], ['9S1', 'QC1', 'KC0']);
assert.strictEqual(Bot.blunder(v, '9S1'), 'trumped-partner');
assert.strictEqual(Bot.blunder(v, 'KC0'), null);
// leading is never judged here
assert.strictEqual(Bot.blunder({ ...v, trick: { cards: [] } }, 'KC0'), null);
console.log('blunder guard passed');

// netGuard: the neural bots' card passes through the firm rules (hand #4307). Keaton, declarer at clubs, on lead
// with the Jack as his only trump: whatever the net proposes, the Jack of trumps is led; a blunder is replaced.
{
  const hand = ['9S0', 'KS1', 'QS0', 'QS1', 'JH1', 'QH1', 'JC1'].map(card);
  const lead = { players: 6, mySeat: 4, phase: 'playing', hand, played: [], contract: { suit: 'C', seat: 4, team: 0, value: 33, mult: 1 },
    trick: { cards: [], leader: 4 }, legal: { cards: hand.map((c) => c.id) } };
  assert.strictEqual(Bot.netGuard(lead, 'JH1', { ...Bot.DEFAULT_PARAMS, loneJackLead: 1, noBlunder: 1 }), 'JC1');
  assert.strictEqual(Bot.netGuard(lead, 'JH1', Bot.DEFAULT_PARAMS), 'JH1', 'off by default');
  const done = { ...lead, played: [{ seat: 5, card: card('JC0') }] };
  assert.strictEqual(Bot.netGuard(done, 'JH1', { ...Bot.DEFAULT_PARAMS, loneJackLead: 1 }), 'JH1', 'the other Jack is gone: no rush');
  console.log('net guard passed');
}

// trumpFirst: the bidding side leads a trump no one can beat before a side-suit Jack
{
  const hand = ['9S0', 'KS1', 'JH1', 'QH1', 'JC1', '9C0', 'JD0'].map(card);
  const v = { players: 6, mySeat: 4, phase: 'playing', hand, played: [], bidding: { actions: [], opener: 4 }, contract: { suit: 'C', seat: 4, team: 0, value: 33, mult: 1 },
    trick: { cards: [], leader: 4 }, legal: { cards: hand.map((c) => c.id) } };
  const P = { ...Bot.DEFAULT_PARAMS, trumpFirst: 2 };
  assert.strictEqual(Bot.netGuard(v, 'JH1', P), 'JC1', 'Jack of trumps before the Jack of hearts');
  assert.strictEqual(Bot.netGuard(v, 'KS1', P), 'KS1', 'other leads are left alone');
  assert.strictEqual(Bot.netGuard({ ...v, mySeat: 5 }, 'JH1', P), 'JH1', 'defenders are left alone');
  console.log('trump first passed');
}
