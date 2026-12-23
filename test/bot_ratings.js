// Named bots have a rated record of their own (src/accounts.js `bots`): created once from the starting numbers,
// moved by recordHand like a player's, never open to sign-in, kept out of the follow search.
const assert = require('assert');
const { makeAccounts } = require('../src/accounts');

(async () => {
  const acc = makeAccounts({ reserved: ['Kuttan', 'Ammini'], bots: { Kuttan: { rating: 1100, hands: 200, hands_won: 100, bids: 20, bids_made: 15 }, Ammini: {} } });
  await acc.loaded;
  const k = acc.botId('Kuttan'), a = acc.botId('Ammini');
  assert(k && a && k !== a, 'each bot has a record');
  assert.strictEqual(acc.botId('Nobody'), null);
  assert.deepStrictEqual([acc.get(k).rating, acc.get(k).hands, acc.get(k).provisional, acc.get(k).bot], [1100, 200, false, true]);
  assert.deepStrictEqual([acc.get(a).rating, acc.get(a).hands, acc.get(a).provisional], [1000, 0, true], 'no start given: 1000, not settled');
  assert((await acc.login('Kuttan', '1234')).err, 'nobody signs in as a bot');
  assert((await acc.register('Kuttan', '1234')).err, 'a bot name cannot be registered');
  const me = (await acc.register('Asha', '1234')).id;
  // Asha + Kuttan (team 0... seats 0,2) beat Ammini's side: Kuttan gains, Ammini loses, Asha gains
  const seats = [{ pid: me, human: true }, { pid: a, human: false }, { pid: k, human: false }, { pid: null, human: false }, { pid: null, human: false }, { pid: null, human: false }];
  const changed = acc.recordHand(seats, { receiver: 0, made: true, contract: { seat: 0, value: 30, mult: 1 } }, null, 0);
  assert.deepStrictEqual(changed.slice().sort(), [me, a, k].sort());
  assert(acc.get(k).rating > 1100 && acc.get(a).rating < 1000 && acc.get(me).rating > 1000, 'ratings moved');
  assert.strictEqual(acc.get(k).hands, 201);
  const b = await acc.board();
  assert(b.ranked.some((r) => r.id === k && r.bot && r.active), 'a settled bot is ranked and counts as active');
  assert(b.fresh.some((r) => r.id === a && r.bot), 'a new bot waits among the new players');
  assert(!acc.search('kut').length, 'bots are not in the follow search');
  assert.strictEqual(acc.profile(k).bot, true);
  console.log('bot ratings passed');
})().catch((e) => { console.error(e); process.exit(1); });
