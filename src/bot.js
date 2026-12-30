'use strict';
/**
 * Heuristic computer player for 56. Uses only what a real player could know:
 * its own hand, the bidding, and the cards played so far.
 */
const E = require('./engine');

const pts = (c) => E.POINTS[c.rank];
const pow = (c) => E.RANK_POWER[c.rank];

// Judgment numbers. Tuned by self-play (test/tune.js); pass a different object to decide() to experiment.
const DEFAULT_PARAMS = {
  // hand estimate
  estBase: 24, estPtsW: 0.6, estLenW: 2.0, estJackW: 1.5, estNineW: 0.5, estNtJackW: 2.5, estNtPenalty: 3,
  // opening lead: the seat right of the dealer leads the first trick whoever wins the bid. A team that
  // has the lead plays to the Jacks it showed; worth about 2 points to the bidding side in self-play
  // (test/par.js). Added to every estimate when my team leads (0 = off); taking it off when the other
  // team leads lost chips in duplicate play, so nothing is subtracted
  leadW: 0,
  // compete by expected chips (0 = off): opponents hold a bid below competeMaxValue and the estimate
  // says pass, but my best suit is within competeSlack of the next bid. Lay the hand out twice, once in
  // their contract and once in my suit, and bid when mine is worth at least competeEv chips more
  competeEv: 0, competeSlack: 4, competeMaxValue: 36,
  // partner holds the bid
  plusMaxValue: 40, plus2Margin: 3, raiseMargin: 5, raiseMaxValue: 36,
  // alternative-suit offer to a partner who holds the bid
  altMaxValue: 36, altMinLen: 3, altMargin: 0, altGap: 4, altAgreed: 0,
  bidCheck: 0, bidCheckDeals: 24, bidCheckMargin: 0,
  // NS signal
  nsMaxValue: 36, nsMargin: 0,
  // partner probed with a second suit: go back to the first suit / call NT
  backMaxValue: 40, backGap: 2, backNtMargin: 0,
  // show the Jack of partner's suit by raising one step ("30 Hearts" form)
  showJackMargin: 0,
  // go for 40 / 48 / 56 when partner's bid plus our extra strength reaches the level
  levelMargin: 4,
  // own bids
  bidContestMargin: 2, jumpEst: 42, jumpGap: 10,
  // double
  doubleMinValue: 44, doubleMinPts: 15,
  // play
  cutMinPts: 3, fightMinPts: 2,
  // cutting over a partner who is already winning with the master trump needs this many points on the table
  cutOverPartnerMasterPts: 5,
  // card tracking (1 = use inferred voids / remaining trumps, 0 = plain heuristics)
  useTracking: 1,
  // Monte Carlo check before a level bid (40/48/56) or a contested bid at 36+: deals laid out
  // from what the auction revealed (0 = heuristics only), confidence required, slack below the target
  simDeals: 24, simConf: 0.75, simMargin: 1, simContest: 1,
  // a jump to 40/48/56 that the check allows is checked again on this many layouts (0 = no second check).
  // Medium style only: same-deal self-play (3000 deals) was level for medium and aggressive, and lost
  // 0.005 +/- 0.002 chips per hand for defensive, so the other two styles switch it off.
  levelSimDeals: 96,
  // probe: holding one suit, name a second one cheaply so partner can choose (back to the first / NT)
  probeMaxValue: 31, probeMinLen: 3, probeSlack: 2,
  // reading the other seats' calls (auctionRead): a shown Jack / Nine of the suit, each call in the
  // suit (length, up to two), and a partner who has only passed. Partners add, opponents subtract.
  readJackW: 2, readNineW: 1, readLenW: 1, readPassW: 1,
  // an NS (void in suit X) lets that seat cut X: worth this much in any other trump suit
  readCutW: 2,
  // answer a partner's NS by naming a suit (1 = on): an NS is a prompt, not a contract to play
  nsAnswer: 1,
  // once a team mate has passed a partner's NS, the next team mate must call (1 = on): a suit it is sure of,
  // else the next value in no-trump ("nothing here, you choose"), and the NS caller then names the trump.
  // Otherwise the NS caller is left playing no-trump, which an NS never asks for (user's convention)
  nsForce: 1,
  // Plus 1 only when the team can still stand the raised contract (estimate within this slack)
  plusSlack: 2,
  // contested bids from this value up are checked by the Monte Carlo layout (which honours the auction)
  simMinValue: 32,
  // play: place the cards the auction showed (Jacks, Plus cards) with their seat until played (1 = on)
  trackBids: 1,
  // play: the bidding side draws trumps when it holds at least this many and at least as many as
  // the opponents can still have (99 = off)
  drawMinTrumps: 3,
  // going back to a probing partner's first suit (1 = checked): not after a support bid, not into a
  // partner's NS suit, team-aware estimate within backSlack of the value, Monte Carlo from simMinValue
  backCheck: 1, backSlack: 2,
  // answering a partner's probe (a new suit after earlier calls): go back to any suit the TEAM called before,
  // not only the prober's first suit (1 = on; user: "J hearts was settled, my J spade asked how other suits are")
  backTeam: 1,
  // second Jack: a partner showed the Jack of a suit and we hold the other one: call that suit (the bid
  // shows our Jack) while the bid is below secondJackMax and the team-aware estimate is within
  // secondJackSlack of the call (0 = off). At 40: 6p +1.70 +/- 0.12 (2000 matches), 8p +2.05 +/- 0.27 (600). Hand #2369: a partner never showed the other Jack of hearts.
  secondJackMax: 40, secondJackSlack: 2,
  // show Jacks (user, 2026-12-05): once my team opened, while the bid is below showJacksMax, call each suit
  // where I hold an unshown Jack at the minimum (the call shows it; partners' Jack suits first) if the
  // team-aware estimate is within showJacksSlack of the call. When the team has shown or holds
  // showLevelJacks+ Jacks, lay out NT and the two best suits and jump to the highest level that holds
  // (40/48/56). 0 = off. Self-play at 40 LOST (6p -2.62 +/- 0.22, 8p -6.0 +/- 0.47 tables/match): keep off.
  showJacksMax: 0, showJacksSlack: 4, showLevelJacks: 3,
  // No-trump trick count (user, 2026-12-06): from my hand and the cards partners showed, count the team's sure
  // NT tricks (top cards of a suit held by the team, from the J down, until a card the team may not hold) that
  // the lead can reach (the opener leads first; a seat with the lead passes it to a winner holder with a low
  // card in that suit). If the opponents lead first, every suit must be stopped (both top cards ours).
  // ntTricks40/48/56 sure tricks -> bid that level in NT. 0 = off.
  ntCalledLead: 0,
  ntCount: 0, ntTricks40: 6, ntTricks48: 7, ntTricks56: 8,
  // (user, 2026-12-18, hand #3133) ntSafeEntry: a team mate is reached only through a top card whose equal is also
  // ours (a lone Jack loses to an opponent's equal Jack played earlier). ntReveal: before an NT call below 40,
  // show any unshown Jack first (bid its suit at the minimum) so partners know the entries. 0 = old behaviour.
  ntSafeEntry: 1, ntReveal: 1,
  // (user) a Plus 1 after the team mates showed both Jacks (Plus 1 = the 9) promises plusNineLen cards in the suit
  plusNineLen: 3,
  // level search (user, 2026-12-10): where the bot would pass (never in place of an informative call: more Jacks may
  // come in the next rounds), once a team mate has called, lay out NT and every suit and bid the highest level
  // (40/48/56) that holds up in the layouts, whatever suit the team called so far. Only when my team opened (user).
  // levelSearch, plus2Len and askAnswer all apply only when my team opened (0 = off). server.js turns it
  // on for LEVEL_SEARCH_BOTS when a team mate is human.
  levelSearch: 0,
  // Plus 2 after a team mate's Jack call in that suit means at least 3 cards there (the 9 needs a low card to go
  // with the team mate's Jack; user, 2026-12-10): the layouts give that seat 3+ cards of the suit (0 = off)
  plus2Len: 0,
  // answer a partner's probe (user, 2026-12-10): a partner who has shown Jacks in two other suits calls a new suit
  // without its Jack, asking "Jack or cut?": hold that Jack -> bid the suit (shows it); void -> NS in it; neither and I
  // am the prober's last team mate to speak -> back to the team's best suit (estimate within askSlack), else NT (0 = off)
  askAnswer: 0, askSlack: 2,
  // probeBack: a partner who holds the bid in a suit X called without the Jack, when the team already had another
  // suit in the auction, is asking who can cut X (a human convention; see 2026-12-23_bot-conventions-and-ratings.md).
  // Answer: NS with no card of X; a team mate who called the team's suit, and the last team mate to speak, go back
  // to that suit at the minimum unless the hand supports X (its Jack, or 3 cards with the 9) or rates the team's suit
  // less than probeGap above X (probeWeigh 1: both suits played out on sampled layouts; 0: by the estimate); capped by backMaxValue. 0 = off, 1 = for any partner, or a list of the seats whose
  // calls are read this way. Bots do not ask like this themselves, so among bots alone 1 loses a little (3000 duplicate
  // deals: -0.010 +/- 0.003 chips a hand); server.js gives a bot the seats of its human team mates.
  probeBack: 0, probeGap: 0, probeWeigh: 1,
  jackAsk: 0, jackAskMax: 38,   // see chooseBidRules: answer a human team mate's Jack-showing call with my own unshown Jack
  // playSearch: choose the card by playing sampled layouts out instead of by the rules alone (0 = off, 1 = when
  // leading, 2 = every card). playSearchDeals layouts that fit the auction and the play so far; each legal card is
  // played and the hand finished by the rule bot for all seats; the best average result (contract chips, points as
  // a tie-break) wins if it beats the rules' card by playSearchMargin chips. sigLowVoid: share of layouts in which a
  // seat that followed its team's winning Jack with a pointless card is given none of that suit (a read, not a
  // certainty). See docs/claude-plans/2026-12-23_bot-conventions-and-ratings.md.
  // cutting a trick an opponent may cut over: with at least cutRiskPts points on the table (0 = off) use the
  // lowest trump that at most cutRiskMax unseen opponent trumps can beat; cutRiskJack 1 lets that be a Jack
  cutRiskPts: 0, cutRiskMax: 1, cutRiskJack: 0,
  trumpFirst: 0, noOverTrump: 0,
  discardPts: 0, cutBareJack: 0, loneJackLead: 0, cutHold: 0, safeUnseen: 0, takeControl: 0, takeControlUnseen: 3, drawToJack: 0, drawToJackOpp: 12, drawToJackSide: 0,
  noBlunder: 0,   // 1: see blunder(): the play-out may not pick a blunder, and a wasted Jack is swapped
  // discardPts: see choosePlayRules (2 = a forced 9 or Jack). playSearchKeepCut: when the rules cut a trick, the play-out
  // may change the trump used but not turn the cut into a discard; LOST in self-play (-0.098 +/- 0.023, 300 deals): off
  playSearchKeepCut: 0,
  playSearch: 0, playSearchTrack: 0, playSearchDeals: 40, playSearchMargin: 0.2, sigLowVoid: 0.3,
  // show the opponents' Jack (user, 2026-12-10): where I would pass, my team opened, a team mate has shown Jacks in
  // 2+ suits or bid NT, and I hold the other Jack of a suit an opponent showed a Jack in: bid that suit at the
  // minimum (up to oppJackMax) so the team knows that suit is stopped for NT (0 = off)
  oppJackShow: 0, oppJackMax: 40,
  // no-trump entry planner (user, 2026-12-10): on my lead in our NT contract, lay out ntPlanDeals deals (auction
  // facts + voids shown in play) and for each lead card search the longest run of tricks the team keeps by cashing
  // masters and passing the lead (a low card) to the team mate who holds the next master; lead the card with the
  // most points kept on average (0 = off)
  ntPlanDeals: 0, ntPlanNodes: 4000, ntPlanFollow: 0,
  // no-trump card play for the bidding side (1 = on): with no sure winner of my own, lead low into a suit
  // where a partner holds the shown master (passes them the lead); when discarding, keep my last low card of
  // such a suit (the link to that partner)
  ntPlay: 1, ntReturn: 0,
  // going back to the team's suit after a probe: skip the Monte Carlo check when the team holds both Jacks
  // there (mine plus the ones partners showed in the auction); 1 = on. Hand #920: Ponnappan (JS) passed
  // Dileep's 32H probe after both had shown JS; spades made 42, hearts 29 for the bots
  backJacks: 1,
  // play: a partner holds the trick but an opponent still to play could beat it; take it with my
  // cheapest sure winner when the trick holds at least this many points (0 = always, 99 = off: duck)
  coverMinPts: 0,
  // play: a partner led trump into the Jack of trump I showed in the auction: play that Jack (1 = on)
  answerJackLead: 1,
  // play: once trumps have been led this hand, the bidding side leads trump again only when its side
  // cards win after trumps are gone (masters, or a partner holds that suit's Jack from the auction);
  // otherwise it leads a side suit so a partner can cut with the trumps a further draw would pull
  // (1 = on, 0 = always keep drawing)
  drawCheck: 1,
  // play, void in the led suit: a partner holds the trick but an opponent behind me could take it, and
  // my cheapest discard carries at least this many points: cut with a trump no one behind me can beat
  // (0 = off: discard as before). A low singleton (at most voidDiscardMaxPts points) is still discarded, to make a void.
  saveDiscardCut: 2, voidDiscardMaxPts: 1
};

// Behaviour presets: overrides on DEFAULT_PARAMS. 'medium' is the tuned default.
const STYLES = {
  defensive: { estBase: 22, bidContestMargin: 4, raiseMargin: 7, plus2Margin: 5, levelMargin: 99, jumpEst: 99,
    showJackMargin: 2, altMargin: 2, doubleMinPts: 17, raiseMaxValue: 32, plusMaxValue: 36, backMaxValue: 36,
    simConf: 0.85, simMargin: 2, probeMaxValue: 29, levelSimDeals: 0 },
  medium: {},
  aggressive: { estBase: 26, bidContestMargin: 0, raiseMargin: 3, plus2Margin: 1, levelMargin: 2, jumpEst: 38, jumpGap: 6,
    showJackMargin: -1, altMargin: -1, doubleMinPts: 13, raiseMaxValue: 44, plusMaxValue: 48, backMaxValue: 48,
    // Level jumps (40/48/56) and the self-raise need the same Monte Carlo confidence as 'medium':
    // a 40 pays 2 / costs 3, so jumping over a safe lower contract needs ~75% to pay. At 0.6 with
    // no margin on 24 noisy layouts, aggressive bots made 63% of their 40+ contracts in self-play;
    // this (with 48 layouts) makes 80% and gains ~5 tables/match on all-aggressive tables.
    simConf: 0.75, simMargin: 1, simDeals: 48, probeMaxValue: 33, levelSimDeals: 0 }
};
// Each named bot has its own temperament; the host's table setting 'mixed' uses these.
const BOT_PERSONALITY = { Kuttan: 'aggressive', Ammini: 'defensive', Pappan: 'medium', Chinnu: 'aggressive', Unni: 'medium',
  Kunjamma: 'defensive', Navratilova: 'aggressive', Buffett: 'medium', Chamberlain: 'defensive', Eisenhower: 'medium',
  Jalaja: 'medium', Keaton: 'medium' };   // pick-only: rule bidding, card play by a neural net (src/netplay.js)
// Human-tuned bidding: test/imitate.js fits the bidding knobs to the humans' calls in the logged hands
// (data/hands.jsonl). Half of the named bots always carry these numbers (as shifts on top of their style),
// the other half keep the self-play numbers, so live play keeps comparing the two. Retune as hands accumulate;
// keep HUMAN_TUNED_BOTS fixed so the comparison stays clean. Tuned 2026-11-10 on 261 hands / 1294 decisions.
const HUMAN_TUNED = { estBase: 25, estLenW: 2.5, estJackW: 2, plusMaxValue: 38, nsMargin: -2, bidContestMargin: 1,
  readJackW: 2.5, readLenW: 1.5, simMinValue: 34 };
const HUMAN_TUNED_BOTS = new Set(['Kuttan', 'Ammini', 'Unni', 'Buffett', 'Eisenhower']);
// Self-play half (the named bots not in HUMAN_TUNED_BOTS): numbers found by duplicate self-play
// (test/par.js). leadW 2 gained 0.030 +/- 0.009 chips per hand over 4000 deals (2026-11-12).
// competeEv 0.05 gained 0.092 +/- 0.013 over 3000 deals (defensive +0.11, medium +0.06, aggressive level).
const SELF_PLAY_TUNED = { leadW: 2, competeEv: 0.05 };
const paramsFor = (style, name) => {
  const P = { ...DEFAULT_PARAMS, ...(STYLES[style === 'mixed' ? BOT_PERSONALITY[name] : style] || {}) };
  if (HUMAN_TUNED_BOTS.has(name)) for (const k of Object.keys(HUMAN_TUNED)) P[k] = +(P[k] + HUMAN_TUNED[k] - DEFAULT_PARAMS[k]).toFixed(3);
  else if (name in BOT_PERSONALITY) Object.assign(P, SELF_PLAY_TUNED);
  return P;
};

// ---------------------------------------------------------------- bidding

function estimateFor(hand, suit, P = DEFAULT_PARAMS, players = 6) {
  // Baseline: a team expects ~28 of 56 on an average hand (avg hand = 56/players points).
  // Both table sizes deal 8 cards (8 players add the pointless 8s and 7s), so suit length keeps its
  // 6-player baseline; points and Jacks are shared among more players at 8.
  const avgPts = 56 / players, avgLen = 1.33, avgJ = 8 / players;
  const myPts = hand.reduce((s, c) => s + pts(c), 0);
  let est = P.estBase + (myPts - avgPts) * P.estPtsW;
  if (suit !== 'NT') {
    const t = hand.filter((c) => c.suit === suit);
    const jacks = t.filter((c) => c.rank === 'J').length;
    const nines = t.filter((c) => c.rank === '9').length;
    est += (t.length - avgLen) * P.estLenW + jacks * P.estJackW + (jacks ? nines : 0) * P.estNineW;
  } else {
    // No-trump wants top cards everywhere
    const js = hand.filter((c) => c.rank === 'J').length;
    est += (js - avgJ) * P.estNtJackW - P.estNtPenalty;
  }
  return Math.round(est);
}

// What the other seats' calls have shown about `suit` (public information only), in estimate points.
// estimateFor assumes average partners and opponents; this moves the estimate by what the auction
// revealed: shown Jacks / Nines (Jack-signal bids, Plus cards), repeated calls in the suit (length),
// an NS void in another suit (that seat can cut it), and a partner who has only passed (a weak hand).
// Returns { partner, opp }: add partner, subtract opp.
function auctionRead(view, suit, P) {
  const out = { partner: 0, opp: 0 };
  if (suit === 'NT') return out;
  const me = view.mySeat, N = view.players || 6;
  const facts = inferFacts(view);
  for (let s = 0; s < N; s++) {
    if (s === me) continue;
    const acts = view.bidding.actions.filter((a) => a.seat === s);
    let v = facts.must[s].filter((rs) => rs === 'J' + suit).length * P.readJackW +
      facts.must[s].filter((rs) => rs === '9' + suit).length * P.readNineW +
      Math.min(2, acts.filter((a) => (a.type === 'bid' || a.type === 'plus') && a.suit === suit).length) * P.readLenW +
      [...facts.voids[s]].filter((x) => x !== suit).length * P.readCutW;
    const partner = E.team(s) === E.team(me);
    if (partner && acts.length && acts.every((a) => a.type === 'pass')) v -= P.readPassW;
    if (partner) out.partner += v; else out.opp += v;
  }
  return out;
}

// Level search (see levelSearch): the highest 40/48/56 in any suit or NT that the layouts support, or null.
// Used only where the bot would otherwise pass, so the auction's normal calls (Jacks, Plus) still come out first.
function levelSearchBid(view, P) {
  const legal = view.legal.bid, b = view.bidding, seat = view.mySeat;
  if (!P.simDeals || !legal.minBid || !b.high || b.high.value >= 56 || E.team(b.opener) !== E.team(seat)) return null;   // our team opened
  if (!b.actions.some((a) => a.seat !== seat && E.team(a.seat) === E.team(seat) && (a.type === 'bid' || a.type === 'plus' || a.type === 'ns'))) return null;
  let pick = null;
  for (const su of legal.suits) {
    const q = simPoints(view, su, P);
    if (q === null) continue;
    const L = simLevel(view, su, P, Math.max(b.high.value, legal.minBid - 1), q);
    if (L && L >= legal.minBid && (!pick || L > pick.value || (L === pick.value && q > pick.q))) pick = { value: L, suit: su, q };
  }
  return pick && { type: 'bid', value: pick.value, suit: pick.suit };
}

// A team mate led a side suit (or any suit at no-trump; never trumps) in which I showed a Jack: that lead is meant for my
// Jack. Play it when it still wins the trick (no opponent Jack of that suit already on it, no trump cut yet), unless
// a team mate's card already holds the trick and no opponent can have a higher one in the suit (hand #4271).
// Used on top of the neural card play for LEVEL_SEARCH_BOTS (server.js); returns a card id or null.
function partnerJackLead(view) {
  const cards = view.trick && view.trick.cards;
  if (!cards || !cards.length || view.phase !== 'playing') return null;
  const seat = view.mySeat, lead = cards[0], X = lead.card.suit;
  if (lead.seat === seat || E.team(lead.seat) !== E.team(seat)) return null;
  const trump = view.contract.suit === 'NT' ? null : view.contract.suit;
  if (X === trump || cards.some((c) => c.card.suit === trump)) return null;
  if (cards.some((c) => c.card.suit === X && c.card.rank === 'J')) return null;
  if (!inferFacts(view).must[seat].includes('J' + X)) return null;
  const w = cards[E.winningIndex(cards, trump || 'NT')];
  if (E.team(w.seat) === E.team(seat) && track(view).oppOutside(X, pow(w.card)) === 0) return null;
  const jack = view.hand.find((c) => c.suit === X && c.rank === 'J' && view.legal.cards.includes(c.id));
  return jack ? jack.id : null;
}

// see oppJackShow; returns a bid or null
function oppJackBid(view, P) {
  const legal = view.legal.bid, b = view.bidding, seat = view.mySeat, me = E.team(seat);
  if (!legal.minBid || legal.minBid > P.oppJackMax || E.team(b.opener) !== me) return null;
  if (b.high && b.high.suit === 'NT' && E.team(b.high.seat) === me) return null;   // a team mate already chose NT
  const facts = inferFacts(view);
  const mateLead = b.actions.some((a) => a.seat !== seat && E.team(a.seat) === me && a.type === 'bid' && a.suit === 'NT') ||
    b.actions.some((a, i) => a.seat !== seat && E.team(a.seat) === me &&
      new Set(facts.must[a.seat].filter((rs) => rs[0] === 'J').map((rs) => rs.slice(-1))).size >= 2);
  if (!mateLead) return null;
  for (const su of legal.suits) {
    if (su === 'NT' || !view.hand.some((c) => c.suit === su && c.rank === 'J')) continue;
    if (b.actions.some((a) => a.seat === seat && a.suit === su)) continue;
    if (b.actions.some((a) => E.team(a.seat) !== me && a.suit === su && ((a.type === 'bid' && a.hasJack) || a.type === 'plus')))
      return { type: 'bid', value: legal.minBid, suit: su };
  }
  return null;
}

// bidCheck: before a bot takes the contract away from a team mate's suit into another suit, it lays the unseen
// cards out as the auction describes them (the same layouts for both contracts), plays each contract out, and keeps
// its call only when the new contract is worth at least `bidCheckMargin` chips more than leaving the team mate in.
// 1 = any other suit, 2 = only a suit the team has not called before. Hand #3655 (35 diamonds over 34 hearts).
const chipsAt = (pts, value) => { const st = value >= 56 ? 5 : value >= 48 ? 3 : value >= 40 ? 2 : 1; return pts >= value ? st : -(st + 1); };
function seededRng(seed) { let x = seed >>> 0 || 1; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); }
function bidCheckFails(view, P, a) {
  const b = view.bidding, seat = view.mySeat, high = b.high;
  if (!high || high.seat === seat || E.team(high.seat) !== E.team(seat) || high.suit === 'NT' || !high.suit) return false;
  if (a.type !== 'bid' || a.suit === 'NT' || a.suit === high.suit || a.value >= 40) return false;
  if (P.bidCheck === 2 && b.actions.some((x) => E.team(x.seat) === E.team(seat) && (x.type === 'bid' || x.type === 'plus') && x.suit === a.suit)) return false;
  const SP = { ...P, simDeals: P.bidCheckDeals, simNet: null }, seed = 1 + Math.floor(Math.random() * 1e9);
  const mine = simRun(view, a.suit, SP, seededRng(seed), seat), theirs = simRun(view, high.suit, SP, seededRng(seed), high.seat);
  if (!mine || !theirs || mine.length < 8 || theirs.length < 8) return false;
  const ev = (xs, v) => xs.reduce((t, p) => t + chipsAt(p, v), 0) / xs.length;
  return ev(mine, a.value) < ev(theirs, high.value) + P.bidCheckMargin;
}
function chooseBid(view, P = DEFAULT_PARAMS) {
  const a = chooseBidRules(view, P);
  if (a.told) return { type: a.type, value: a.value, suit: a.suit };
  if (P.bidCheck && P.bidCheckDeals && view.legal.bid.pass && bidCheckFails(view, P, a)) return { type: 'pass' };
  return a;
}
function chooseBidRules(view, P = DEFAULT_PARAMS) {
  const legal = view.legal.bid;
  const hand = view.hand;
  const b = view.bidding;
  const seat = view.mySeat;
  const N = view.players || 6;
  const leadAdj = E.team(b.opener) === E.team(seat) ? P.leadW : 0;
  const estimate = (h, s, PP) => estimateFor(h, s, PP, N) + leadAdj;
  const read = (s) => auctionRead(view, s, P);
  // own hand plus what partners and opponents have shown in the suit
  const teamAware = (s) => { const r = read(s); return estimate(hand, s, P) + r.partner - r.opp; };
  const options = [...legal.suits].map((s) => ({ suit: s, est: teamAware(s) }))
    .sort((a, b2) => b2.est - a.est);
  const best = options[0];

  const partnerHolds = b.high && E.team(b.high.seat) === E.team(seat);
  // Answer a partner's "Jack or cut?" probe (see askAnswer)
  if (P.askAnswer && E.team(b.opener) === E.team(seat) && b.high && b.high.seat !== seat && E.team(b.high.seat) === E.team(seat) && b.high.suit !== 'NT' && !b.high.hasJack) {
    const X = b.high.suit, p = b.high.seat;
    const jackSuits = new Set(inferFacts(view).must[p].filter((rs) => rs[0] === 'J' && rs.slice(-1) !== X).map((rs) => rs.slice(-1)));
    const probeIdx = b.actions.map((a) => a.seat === p && a.type === 'bid' && a.suit === X).lastIndexOf(true);
    if (jackSuits.size >= 2 && probeIdx >= 0 && !b.actions.slice(probeIdx + 1).some((a) => a.seat === seat)) {
      if (hand.some((c) => c.suit === X && c.rank === 'J') && legal.minBid && legal.suits.includes(X)) return { type: 'bid', value: legal.minBid, suit: X };
      const cut = legal.ns.find((o) => o.suit === X);
      if (cut && !hand.some((c) => c.suit === X)) return { type: 'ns', value: cut.value };
      // neither: the last team mate to speak before the prober must not leave the probe suit as trump. Go back to the
      // team's strongest suit (the prober's Jack suits or mine), or call no trump ("you choose") when none stands out
      let lastMate = true;
      for (let q = E.nextSeat(seat, N); q !== p; q = E.nextSeat(q, N)) if (E.team(q) === E.team(seat)) lastMate = false;
      if (lastMate && legal.minBid) {
        const back = options.filter((o) => o.suit !== 'NT' && o.suit !== X && legal.suits.includes(o.suit) &&
          (jackSuits.has(o.suit) || hand.filter((c) => c.suit === o.suit).length >= 3)).sort((a, c) => c.est - a.est)[0];
        if (back && back.est >= legal.minBid - P.askSlack) return { type: 'bid', value: legal.minBid, suit: back.suit };
        if (legal.suits.includes('NT')) return { type: 'bid', value: legal.minBid, suit: 'NT' };
      }
    }
  }
  // No-trump trick count (see ntCount)
  if (P.ntCount && legal.minBid && legal.suits.includes('NT') && (!b.high || b.high.value < 56)) {
    const t = ntSureTricks(view, P);
    let L = t >= P.ntTricks56 ? 56 : t >= P.ntTricks48 ? 48 : t >= P.ntTricks40 ? 40 : 0;
    // the count finds the chance; layouts played out (points, not tricks) confirm the level (ntCount 2)
    if (L && P.ntCount > 1 && P.simDeals) {
      const q = simPoints(view, 'NT', P);
      const L2 = q === null ? 0 : simLevel(view, 'NT', P, b.high ? b.high.value : legal.minBid - 1, q) || 0;
      L = Math.min(L, L2);
    }
    if (L && L >= legal.minBid && (!b.high || L > b.high.value)) {
      if (P.ntReveal && legal.minBid < 40) {
        const must = inferFacts(view).must;
        const mateJ = (s) => must.some((m, i) => i !== seat && E.team(i) === E.team(seat) && m.includes('J' + s));
        const hid = E.SUITS.filter((s) => legal.suits.includes(s) && hand.some((c) => c.suit === s && c.rank === 'J') && !must[seat].includes('J' + s))
          .sort((x, y) => mateJ(y) - mateJ(x) || hand.filter((c) => c.suit === y).length - hand.filter((c) => c.suit === x).length);
        if (hid.length) return { type: 'bid', value: legal.minBid, suit: hid[0] };
      }
      return { type: 'bid', value: L, suit: 'NT' };
    }
  }
  // plusNineLen: once both Jacks are shown a Plus 1 is the 9, and it promises plusNineLen cards (with fewer the 9 falls in round one)
  const nineShort = () => {
    if (!P.plusNineLen || !legal.plusSuit) return false;
    const m = E.plusMeaning(b.actions, legal.plusSuit)[1] || [];
    return m[0] === '9' && hand.filter((c) => c.suit === legal.plusSuit).length < P.plusNineLen;
  };
  // a suit where I can show an unshown Jack (see showJacksMax)
  const showJack = () => {
    if (!P.showJacksMax || E.team(b.opener) !== E.team(seat) || !b.high || b.high.value >= P.showJacksMax || !legal.minBid) return null;
    const must = inferFacts(view).must;
    const pj = (s) => must.some((m, i) => i !== seat && E.team(i) === E.team(seat) && m.includes('J' + s));
    return options.filter((o) => o.suit !== 'NT' && legal.suits.includes(o.suit) && hand.some((c) => c.suit === o.suit && c.rank === 'J') &&
      !must[seat].includes('J' + o.suit) && o.est >= legal.minBid - P.showJacksSlack)
      .sort((x, y) => pj(y.suit) - pj(x.suit))[0]?.suit || null;
  };
  // the team's Jacks are out in the open (shown, or in my hand): jump to the highest level a layout supports
  if (P.showJacksMax && P.simDeals && legal.minBid && b.high && b.high.value < 56) {
    const must = inferFacts(view).must;
    let jacks = hand.filter((c) => c.rank === 'J').length;
    must.forEach((m, i) => { if (i !== seat && E.team(i) === E.team(seat)) jacks += m.filter((x) => x[0] === 'J').length; });
    if (jacks >= P.showLevelJacks) {
      let pick = null;
      for (const su of ['NT', ...options.filter((o) => o.suit !== 'NT').slice(0, 2).map((o) => o.suit)]) {
        if (!legal.suits.includes(su)) continue;
        const q = simPoints(view, su, P);
        const L = q === null ? null : simLevel(view, su, P, Math.max(b.high.value, legal.minBid - 1), q);
        if (L && L >= legal.minBid && (!pick || L > pick.value)) pick = { type: 'bid', value: L, suit: su };
      }
      if (pick) return pick;
    }
  }
  // a suit where a partner showed a Jack and we can show the other one (see secondJackMax)
  const secondJack = () => {
    if (!P.secondJackMax || !b.high || b.high.value >= P.secondJackMax || !legal.minBid) return null;
    const must = inferFacts(view).must;
    return legal.suits.find((s) => s !== 'NT' && hand.some((c) => c.suit === s && c.rank === 'J') &&
      must.some((m, i) => i !== seat && E.team(i) === E.team(seat) && m.includes('J' + s)) &&
      !must[seat].includes('J' + s) && teamAware(s) >= legal.minBid - P.secondJackSlack) || null;
  };
  // Partner holds the bid: only push if our hand clearly adds value.
  if (partnerHolds) {
    const partnerSuit = b.high.suit;
    // Partner's NS ("I hold none of X, I will cut it") is a prompt, not a no-trump contract they want:
    // name our own leading suit (their cut on X helps it), otherwise go back to the suit they called
    // before, otherwise to the suit we called before.
    const nsAt = b.high.ns ? b.actions.findLastIndex((a) => a.type === 'ns' && a.seat === b.high.seat) : -1;
    const mustAnswer = P.nsForce && nsAt >= 0 &&
      b.actions.slice(nsAt + 1).some((a) => a.type === 'pass' && a.seat !== seat && E.team(a.seat) === E.team(seat));
    if (P.nsAnswer && b.high.ns && legal.minBid && (b.high.value < P.backMaxValue || mustAnswer)) {
      const ok = (s) => s && s !== 'NT' && s !== b.high.ns && legal.suits.includes(s);
      const lead = options.find((o) => ok(o.suit) && hand.filter((c) => c.suit === o.suit).length >= P.altMinLen &&
        hand.some((c) => c.suit === o.suit && (c.rank === 'J' || c.rank === '9')) && o.est >= legal.minBid + P.altMargin);
      if (lead) return { type: 'bid', value: legal.minBid, suit: lead.suit };
      const lastSuit = (s2) => [...b.actions].reverse().find((a) => a.seat === s2 && (a.type === 'bid' || a.type === 'plus') && a.suit !== 'NT');
      for (const a of [lastSuit(b.high.seat), lastSuit(seat)]) if (a && ok(a.suit)) return { type: 'bid', value: legal.minBid, suit: a.suit };
      // a team mate passed: we are the last answer before the NS caller would have to play no-trump.
      // A suit we are sure of (3+ cards, or 2 with the Jack), else no-trump one up: "nothing here, you choose".
      if (mustAnswer) {
        const n = (s2) => hand.filter((c) => c.suit === s2).length, hasJ = (s2) => hand.some((c) => c.suit === s2 && c.rank === 'J');
        const sure = options.find((o) => ok(o.suit) && (n(o.suit) >= P.altMinLen || (n(o.suit) >= 2 && hasJ(o.suit))));
        if (sure) return { type: 'bid', value: legal.minBid, suit: sure.suit };
        if (legal.suits.includes('NT')) return { type: 'bid', value: legal.minBid, suit: 'NT' };
        const any = options.find((o) => ok(o.suit));
        if (any) return { type: 'bid', value: legal.minBid, suit: any.suit };
      }
    }
    // Our NS was answered with no-trump ("nothing here, you choose"): name the trump ourselves.
    const myNs = [...b.actions].reverse().find((a) => a.seat === seat && a.type === 'ns');
    if (P.nsForce && myNs && b.high.suit === 'NT' && !b.high.ns && legal.minBid) {
      const pick = options.find((o) => o.suit !== 'NT' && o.suit !== myNs.ns && legal.suits.includes(o.suit));
      if (pick) return { type: 'bid', value: legal.minBid, suit: pick.suit };
    }
    // Partner probed: the high bidder earlier named a different suit (their strong one) and is now
    // on a second suit to ask for information. If everyone passes they play the weak suit, so answer
    // once: go back to the first suit when we can support it, otherwise call no-trump when strong.
    const hb = b.high.seat;
    // jackAsk (a list of seats, the human team mates, set by server.js): the team has settled on a suit Y and one of
    // those seats then calls another suit X with its Jack. That is not a wish to play X: it shows a second Jack and
    // asks who holds the others, looking for no-trump (hand #4088: diamonds settled, 32 hearts with the Jack, and
    // the team held Jacks in all four suits). Answer by calling a suit whose Jack I hold and the team has not shown,
    // at the minimum; the asker then places the contract. With nothing to show the older rules below go back to Y.
    // Only when our side leads the first trick: the answers tell the opponents where the Jacks are too, and with
    // the lead in their hands they could use that against us (user, 2026-12-28).
    if (Array.isArray(P.jackAsk) && E.team(b.opener) === E.team(seat) && legal.minBid && legal.minBid <= P.jackAskMax && !b.high.ns && partnerSuit !== 'NT') {
      const mine = b.actions.filter((a) => E.team(a.seat) === E.team(seat) && (a.type === 'bid' || a.type === 'plus') && a.suit && a.suit !== 'NT');
      const count = {}; let plus = null;
      for (const a of mine) { (count[a.suit] = count[a.suit] || new Set()).add(a.seat); if (a.type === 'plus') plus = a.suit; }
      const settled = plus || Object.keys(count).find((su) => count[su].size >= 2);
      const ask = [...mine].reverse().find((a) => P.jackAsk.includes(a.seat));
      const shown = new Set(mine.filter((a) => a.hasJack).map((a) => a.suit));
      if (settled && ask && ask.hasJack && ask.suit !== settled && mine.indexOf(ask) > mine.findIndex((a) => a.suit === settled) &&
          mine.slice(mine.indexOf(ask) + 1).every((a) => a.hasJack && a.suit !== settled)) {
        const tell = E.SUITS.filter((su) => !shown.has(su) && legal.suits.includes(su) && hand.some((c) => c.suit === su && c.rank === 'J'))
          .sort((x, y) => hand.filter((c) => c.suit === y && c.rank === 'J').length - hand.filter((c) => c.suit === x && c.rank === 'J').length ||
            hand.filter((c) => c.suit === y).length - hand.filter((c) => c.suit === x).length)[0];
        if (tell && !b.actions.slice(b.actions.indexOf(ask) + 1).some((a) => a.seat === ask.seat && a.type === 'pass'))
          return { type: 'bid', value: legal.minBid, suit: tell, told: true };   // told: an answer, not a contract (no bidCheck)   // told: an answer, not a contract (no bidCheck)
        // the asker has had a turn since and passed: do not leave the team in an answer suit, go back to Y
        const askerPassed = b.actions.slice(b.actions.indexOf(ask) + 1).some((a) => a.seat === ask.seat && a.type === 'pass');
        if (hb !== ask.seat && askerPassed && legal.suits.includes(settled)) return { type: 'bid', value: legal.minBid, suit: settled, told: true };
        if (hb !== ask.seat) return { type: 'pass' };   // a team mate has answered and I have nothing to add: the asker decides
      }
    }
    // probeBack (see DEFAULT_PARAMS): the high bidder called a new suit X WITHOUT the Jack while our team already had
    // another suit in the auction. That is a question ("who can cut X?"), not a wish to play X. It is answered here,
    // ahead of the older go-back rule below, so that a hand with none of X says so.
    if ((Array.isArray(P.probeBack) ? P.probeBack.includes(hb) : P.probeBack) && legal.minBid && partnerSuit !== 'NT' && !b.high.ns && !b.high.hasJack && b.high.value < P.backMaxValue) {
      const X = partnerSuit;
      const at = b.actions.findLastIndex((a) => a.seat === hb && a.type === 'bid' && a.suit === X);
      const mine = (a) => E.team(a.seat) === E.team(seat);
      const teamSuits = at < 0 ? [] : [...new Set(b.actions.filter((a, i) => i < at && mine(a) && (a.type === 'bid' || a.type === 'plus') && a.suit && a.suit !== 'NT' && a.suit !== X).map((a) => a.suit))];
      const firstInX = at >= 0 && !b.actions.some((a, i) => i < at && mine(a) && (a.type === 'bid' || a.type === 'plus') && a.suit === X);
      const unanswered = at >= 0 && !b.actions.some((a, i) => i > at && mine(a) && a.type !== 'pass');
      if (teamSuits.length && firstInX && unanswered) {
        const inX = hand.filter((c) => c.suit === X);
        // none of X: say so, whoever I am in the order
        const cut = legal.ns.find((o) => o.suit === X);
        if (!inX.length && cut) return { type: 'ns', value: cut.value };
        // the last team mate to speak before the bid returns to the asker must not leave X as trump, unless this
        // hand really supports X (its Jack, or three cards with the 9): go back to the team's suit
        let lastMate = true;
        for (let q = E.nextSeat(seat, N); q !== hb; q = E.nextSeat(q, N)) if (E.team(q) === E.team(seat)) lastMate = false;
        const supportsX = inX.some((c) => c.rank === 'J') || (inX.length >= 3 && inX.some((c) => c.rank === '9'));
        // ... and so does a team mate who called that suit themself, whatever their place in the order (the last
        // one to speak may hold none of it)
        const mySuits = teamSuits.filter((y) => b.actions.some((a, i) => i < at && a.seat === seat && (a.type === 'bid' || a.type === 'plus') && a.suit === y));
        if (!supportsX) {
          const Y = (lastMate ? teamSuits : mySuits).filter((y) => legal.suits.includes(y)).sort((x, y) => teamAware(y) - teamAware(x))[0];
          // Not a rule: go back only when the team's suit should play at least probeGap points better than X.
          // probeWeigh: judged by playing sampled layouts out in both suits (X with the asker as declarer);
          // without it, or with no layouts, by the estimate with what the auction showed.
          if (Y) {
            const mean = (r) => r.reduce((x, y) => x + y, 0) / r.length;
            const rx = P.probeWeigh && P.simDeals ? simRun(view, X, P, Math.random, hb) : null;
            const ry = rx ? simRun(view, Y, P, Math.random, seat) : null;
            const better = rx && ry ? mean(ry) >= mean(rx) + P.probeGap : teamAware(Y) >= teamAware(X) + P.probeGap;
            if (better) return { type: 'bid', value: legal.minBid, suit: Y };
          }
        }
      }
    }
    const own = b.actions.filter((a) => a.seat === hb && (a.type === 'bid' || a.type === 'plus') && a.suit !== 'NT');
    const firstSuit = own.length ? own[0].suit : null;
    const probeIdx = own.length ? b.actions.indexOf(own[own.length - 1]) : -1;
    const answered = b.actions.some((a, i) => i > probeIdx && a.seat === seat && a.type !== 'pass');
    // Not a probe when a teammate had already called the high bidder's new suit: that bid supports them.
    const supportBid = P.backCheck && b.actions.some((a, i) => i < probeIdx && a.seat !== hb &&
      E.team(a.seat) === E.team(seat) && (a.type === 'bid' || a.type === 'plus') && a.suit === partnerSuit);
    const probing = own.some((a) => a.suit !== partnerSuit);
    if (legal.minBid && firstSuit && (P.backTeam ? probing : firstSuit !== partnerSuit) && !answered && !supportBid && b.high.value < P.backMaxValue) {
      const estProbe = estimate(hand, partnerSuit, P);
      // Going back must still be a contract the team can make: no partner has said NS in that suit, the
      // auction-aware estimate is near the value, and from simMinValue up the Monte Carlo layout agrees.
      const backHolds = (bs) => {
        if (!P.backCheck) return true;
        const facts = inferFacts(view);
        if (Array.from({ length: N }, (_, x) => x).some((x) => x !== seat && E.team(x) === E.team(seat) &&
          [...facts.voids[x]].includes(bs))) return false;
        if (teamAware(bs) < legal.minBid - P.backSlack) return false;
        const bothJacks = P.backJacks && hand.filter((c) => c.suit === bs && c.rank === 'J').length +
          facts.must.reduce((n, m, x) => n + (x !== seat && E.team(x) === E.team(seat) ? m.filter((r) => r === `J${bs}`).length : 0), 0) >= 2;
        if (P.simDeals && legal.minBid >= P.simMinValue && !bothJacks) {
          const q = simPoints(view, bs, P);
          if (q !== null && q < simNeed(legal.minBid, P)) return false;
        }
        return true;
      };
      // where to go back: the prober's first suit, or (backTeam) any suit the team called before the probe,
      // the one our hand rates highest
      const back = P.backTeam
        ? [...new Set(b.actions.filter((a, i) => i < probeIdx && E.team(a.seat) === E.team(seat) &&
          (a.type === 'bid' || a.type === 'plus') && a.suit !== 'NT' && a.suit !== partnerSuit).map((a) => a.suit))]
          .sort((x, y) => estimate(hand, y, P) - estimate(hand, x, P))
        : [firstSuit];
      for (const bs of back) {
        const inB = hand.filter((c) => c.suit === bs), power = inB.some((c) => c.rank === 'J' || c.rank === '9');
        if (legal.suits.includes(bs) && (inB.length >= 2 || power) && estimate(hand, bs, P) >= estProbe + P.backGap && backHolds(bs))
          return { type: 'bid', value: legal.minBid, suit: bs };
      }
      const estNt = estimate(hand, 'NT', P);
      if (legal.suits.includes('NT') && estNt >= legal.minBid + P.backNtMargin && estNt >= estProbe + P.backGap)
        return { type: 'bid', value: legal.minBid, suit: 'NT' };
    }
    // Plus convention: signal power cards in partner's suit (Plus 1 = bare Jack, Plus 2 = two Jacks, Plus 3 = Jack+Nine)
    // Say Plus once per suit per auction: repeating it tells the table nothing new.
    const saidPlus = b.actions.some((a) => a.type === 'plus' && a.seat === seat && a.suit === partnerSuit);
    if (legal.plus.length && !saidPlus && b.high.value < P.plusMaxValue) {
      const support = estimate(hand, partnerSuit, P);
      // Plus 1 raises the team's contract by one and makes us declarer if everyone passes:
      // say it only when the team, as the auction shows it, can still stand the higher value.
      const teamPlus = b.high.value + (support - P.estBase) - read(partnerSuit).opp;
      if (legal.plus.includes(1) && !nineShort() && teamPlus >= b.high.value + 1 - P.plusSlack) return { type: 'plus', n: 1 };
      // Plus 2 (two Jacks, or Jack+Nine after a Plus 1) / Plus 3 (Jack+Nine): say the lowest that applies
      const n = legal.plus.find((k) => k >= 2);
      if (n && support >= b.high.value + P.plus2Margin) return { type: 'plus', n };
    }
    // Offer an alternative suit: when weak in partner's suit but strong elsewhere, call that suit
    // one step up. Partner may pass (accept the shift) or raise their own suit by one on top of it.
    const offered = b.actions.some((a) => a.type === 'bid' && a.seat === seat);
    // altAgreed: the team has settled on partner's suit (two team mates called it, or one answered it with a
    // Plus): do not pull it to a suit of my own (hand #3655: 35 diamonds over a 34 hearts both partners had bid).
    // 1 = always; a list of seats = only when one of those seats (human team mates, set by server.js) called the
    // suit. All-bot self-play with 1: -0.006 +/- 0.003 chips per hand (6000 deals), so the server uses the list.
    const callers = partnerSuit === 'NT' ? [] : b.actions.filter((a) => E.team(a.seat) === E.team(seat) && a.seat !== seat &&
      (a.type === 'bid' || a.type === 'plus') && a.suit === partnerSuit);
    const agreed = P.altAgreed && (Array.isArray(P.altAgreed) ? callers.some((a) => P.altAgreed.includes(a.seat)) : true) &&
      (new Set(callers.map((a) => a.seat)).size >= 2 || callers.some((a) => a.type === 'plus'));
    if (legal.minBid && !offered && !agreed && b.high.value < P.altMaxValue) {
      const inPartner = hand.filter((c) => c.suit === partnerSuit);
      const weakHere = partnerSuit === 'NT' || inPartner.length <= 1;
      const partnerEst = partnerSuit === 'NT' ? -99 : estimate(hand, partnerSuit, P);
      const alt = options.find((o) => o.suit !== 'NT' && o.suit !== partnerSuit && legal.suits.includes(o.suit) &&
        hand.filter((c) => c.suit === o.suit).length >= P.altMinLen &&
        hand.some((c) => c.suit === o.suit && (c.rank === 'J' || c.rank === '9')) &&
        o.est >= legal.minBid + P.altMargin && o.est >= partnerEst + P.altGap);
      if (weakHere && alt) return { type: 'bid', value: legal.minBid, suit: alt.suit };
    }
    if (legal.minBid && partnerSuit !== 'NT' && legal.suits.includes(partnerSuit)) {
      const support = estimate(hand, partnerSuit, P);
      // Levels pay more tables: 40+ = 2, 48+ = 3. Partner's bid is their estimate assuming an average
      // partner; add how much our hand exceeds average and go straight to the highest level reached.
      // Opponents' shown cards and calls in this suit are working against the team.
      const teamEst = b.high.value + (support - P.estBase) - read(partnerSuit).opp;
      let level = [56, 48, 40].find((L) => L > b.high.value && teamEst >= L + P.levelMargin);
      // With the auction's facts (shown Jacks, Plus cards, voids) laid out, see how many points the
      // team really collects and go to the highest level that holds up; this also overrules the guess.
      if (P.simDeals && b.high.value < 56 && teamEst >= 40 - P.levelMargin - 4) {
        const q = simPoints(view, partnerSuit, P);
        if (q !== null) level = simLevel(view, partnerSuit, P, b.high.value, q);
      }
      if (level && level >= legal.minBid) return { type: 'bid', value: level, suit: partnerSuit };
      const sj = secondJack() || showJack();
      if (sj) return { type: 'bid', value: legal.minBid, suit: sj };
      // Holding the Jack of partner's suit: tell the team by raising one step (the "30 Hearts" form
      // shows the Jack), unless we already showed it or the level is getting high.
      const haveJ = hand.some((c) => c.suit === partnerSuit && c.rank === 'J');
      const shownJ = b.actions.some((a) => a.seat === seat && a.suit === partnerSuit && a.hasJack);
      if (haveJ && !shownJ && b.high.value < P.raiseMaxValue && support >= legal.minBid + P.showJackMargin)
        return { type: 'bid', value: legal.minBid, suit: partnerSuit };
      const target = Math.min(E.MAX_BID, Math.max(b.high.value, support) + 0);
      // Raise partner's suit by one to show support when the hand is clearly strong in it
      if (support >= b.high.value + P.raiseMargin && legal.minBid <= target - 3 && b.high.value < P.raiseMaxValue)
        return { type: 'bid', value: legal.minBid, suit: partnerSuit };
    }
    return legal.pass ? { type: 'pass' } : { type: 'bid', value: legal.minBid, suit: best.suit };
  }

  // Opponents hold the bid but a partner named a suit: a cheap Plus 1 (top remaining card) keeps the
  // partnership informed; say it once per suit.
  if (legal.plus.includes(1) && !nineShort() && b.high && !partnerHolds && b.high.value < P.plusMaxValue &&
      !b.actions.some((a) => a.type === 'plus' && a.seat === seat && a.suit === legal.plusSuit) &&
      teamAware(legal.plusSuit) >= b.high.value + 1 - P.plusSlack)
    return { type: 'plus', n: 1 };
  const sj = secondJack() || showJack();
  if (sj && !partnerHolds) return { type: 'bid', value: legal.minBid, suit: sj };
  // NS convention: opponents hold a suit bid and we are void in it. Tell the partnership only
  // when it is worth the raise: a partner has already named a suit we can support (so the void
  // becomes a cut on their trump), and the NS level stays cheap. Otherwise keep quiet.
  const saidNS = b.actions.some((a) => a.type === 'ns' && a.seat === seat);
  if (legal.ns.length && b.high && !partnerHolds && !saidNS && b.high.value < P.nsMaxValue) {
    const partnerSuits = b.actions
      .filter((a) => (a.type === 'bid' || a.type === 'plus') && a.suit !== 'NT' && E.team(a.seat) === E.team(seat))
      .map((a) => a.suit);
    const opt = legal.ns.find((o) => o.suit === b.high.suit);   // cheapest: the standing opponent suit
    if (opt && partnerSuits.length) {
      const ps = partnerSuits[partnerSuits.length - 1];
      const inPs = hand.filter((c) => c.suit === ps);
      const power = inPs.some((c) => c.rank === 'J' || c.rank === '9');
      if (inPs.length >= 2 && power && estimate(hand, ps, P) >= opt.value - P.nsMargin) return { type: 'ns', value: opt.value };
    }
  }

  // Forced opener or genuine bid
  if (!legal.pass) {
    const s = options.find((o) => o.suit !== 'NT') || best;
    // Open with Plus N in our suit when the hand shows it and the estimate covers 27+N (the opening value)
    const po = (legal.plusOpen || []).filter((o) => o.suit === s.suit && s.est >= E.MIN_BID - 1 + o.n).sort((a, c) => c.n - a.n)[0];
    if (po) return { type: 'plus', n: po.n, suit: po.suit };
    return { type: 'bid', value: legal.minBid, suit: s.suit };
  }

  // Probe: we named a suit, opponents hold a cheap bid, and we have a second suit worth naming.
  // Calling it asks partner to choose: back to our first suit, no-trump, or pass to keep the second.
  const mySuits = [...new Set(b.actions.filter((a) => a.seat === seat && (a.type === 'bid' || a.type === 'plus') && a.suit !== 'NT').map((a) => a.suit))];
  if (legal.minBid && b.high && mySuits.length === 1 && b.high.value < P.probeMaxValue) {
    const second = options.find((o) => o.suit !== 'NT' && o.suit !== mySuits[0] && legal.suits.includes(o.suit) &&
      hand.filter((c) => c.suit === o.suit).length >= P.probeMinLen &&
      hand.some((c) => c.suit === o.suit && (c.rank === 'J' || c.rank === '9')) && o.est >= legal.minBid - P.probeSlack);
    if (second) return { type: 'bid', value: legal.minBid, suit: second.suit };
  }

  if (legal.minBid && best.est >= legal.minBid + (b.high ? P.bidContestMargin : 0)) {
    // Bid economically: just the minimum, but jump to a level when strong and contested.
    let value = legal.minBid;
    if (b.high && best.est >= P.jumpEst && value < 40 && best.est - value > P.jumpGap) value = 40;
    // A contested bid at simMinValue or more is checked by laying the hand out (consistent with what
    // the auction showed): bid only what holds up.
    if (P.simDeals && P.simContest && b.high && value >= P.simMinValue) {
      const q = simPoints(view, best.suit, P);
      if (q !== null) {
        if (q < simNeed(value, P)) return legal.pass ? { type: 'pass' } : { type: 'bid', value, suit: best.suit };
        value = simLevel(view, best.suit, P, value - 1, q) || Math.min(value, legal.minBid);
      }
    }
    return { type: 'bid', value, suit: best.suit };
  }

  // Compete: the estimate says pass, but letting a cheap contract through is a choice too. Compare the
  // chips of defending their contract with the chips of declaring my suit one step up, on layouts.
  if (P.competeEv && P.simDeals && legal.minBid && b.high && legal.minBid < P.competeMaxValue) {
    const mine = options.find((o) => o.suit !== b.high.suit && o.est >= legal.minBid - P.competeSlack);
    if (mine) {
      const theirs = simRun(view, b.high.suit, P, Math.random, b.high.seat), ours = simRun(view, mine.suit, P);
      if (theirs && ours && evAt(ours, legal.minBid) >= -evAt(theirs.map((x) => 56 - x), b.high.value) + P.competeEv)
        return { type: 'bid', value: legal.minBid, suit: mine.suit };
    }
  }

  // Double an opponent's overreach when we're very strong in defence
  if (legal.double && b.high) {
    const myPts = hand.reduce((s, c) => s + pts(c), 0);
    if (b.high.value >= P.doubleMinValue && myPts >= P.doubleMinPts) return { type: 'double' };
  }
  return { type: 'pass' };
}

// Sure no-trump tricks for my team from public facts plus my hand (see ntCount). Equal cards: the first played wins.
function ntSureTricks(view, P = DEFAULT_PARAMS) {
  const N = view.players || 6, me = view.mySeat, myTeam = E.team(me), ranks = E.ranksFor(N);
  const facts = inferFacts(view), at = {};
  const put = (rs, seat) => (at[rs] = at[rs] || []).push(seat);
  view.hand.forEach((c) => put(c.rank + c.suit, me));
  facts.must.forEach((m, i) => { if (i !== me && E.team(i) === myTeam) m.forEach((rs) => put(rs, i)); });
  const win = {}, safe = {};   // suit -> seats holding each sure winner; seats whose winner no equal card of an opponent can tie
  for (const su of E.SUITS) {
    win[su] = []; safe[su] = new Set();
    for (const r of ranks) {
      const h = at[r + su] || [];
      win[su].push(...h.slice(0, 2));
      if (h.length < 2) break;
      h.forEach((x) => safe[su].add(x));
    }
  }
  const weLead = E.team(view.bidding.opener) === myTeam;
  if (!weLead && E.SUITS.some((su) => win[su].length < 2)) return 0;   // an opponent's lead could win a trick
  // seats that can get the lead; a seat with the lead cashes its winners and passes the lead on with a low card
  const reach = new Set(weLead ? [view.bidding.opener] : E.SUITS.flatMap((su) => win[su]));
  for (let grew = true; grew;) {
    grew = false;
    for (const su of E.SUITS) {
      if (!win[su].length) continue;
      // I know my low cards; a partner's low cards are unknown
      // ntCalledLead: a team mate who called a suit in the auction holds cards in it and can lead it
      const canLead = win[su].some((x) => reach.has(x)) || (reach.has(me) && view.hand.some((c) => c.suit === su)) ||
        (P.ntCalledLead && view.bidding.actions.some((a) => reach.has(a.seat) && (a.type === 'bid' || a.type === 'plus') && a.suit === su));
      // ntSafeEntry: a lone top card (its equal unaccounted) is no way in: an opponent playing the equal card earlier wins
      if (canLead) for (const x of win[su]) if (!reach.has(x) && (!P.ntSafeEntry || safe[su].has(x))) { reach.add(x); grew = true; }
    }
  }
  // teammates must follow suit, so winners held by different seats can fall on the same trick. Play the suit
  // round by round: the seat with most winners leads one, the others follow with a low card if they have one
  // (mine are known; a partner's unshown cards count as none), else they must spend a winner.
  const suitTricks = (su) => {
    const w = {}, low = {};
    for (const x of win[su]) w[x] = (w[x] || 0) + 1;
    low[me] = view.hand.filter((c) => c.suit === su).length - (w[me] || 0);
    let t = 0;
    for (;;) {
      const seats = Object.keys(w).filter((x) => w[x] > 0);
      if (!seats.length) return t;
      const lead = seats.sort((a, c) => w[c] - w[a])[0];
      w[lead]--; t++;
      for (const x of Object.keys(w)) if (x !== lead && w[x] > 0) { if (low[x] > 0) low[x]--; else w[x]--; }
    }
  };
  return Math.min(view.handSize || 8, E.SUITS.reduce((t, su) => t + (win[su].some((x) => reach.has(x)) ? suitTricks(su) : 0), 0));
}

// ---------------------------------------------------------------- team knowledge
/**
 * What the auction has told everyone about each seat's cards. Only public information:
 * a suit call made with the Jack signal shows one Jack; each Plus shows the cards it claimed
 * (a Plus 1 on the Jack means the Jack is that seat's only card in the suit, unless that very seat
 * had already shown a Jack there: then it is just the other Jack); NS shows a void.
 * Returns { must: [[rank+suit...]], lone: [Set(suit)], voids: [Set(suit)] } per seat.
 */
function inferFacts(view) {
  const N = view.players || 6;
  const must = Array.from({ length: N }, () => []);
  const lone = Array.from({ length: N }, () => new Set());
  const voids = Array.from({ length: N }, () => new Set());
  const acts = view.bidding.actions;
  acts.forEach((a, i) => {
    if (a.type === 'ns') voids[a.seat].add(a.ns);
    if (a.suit === 'NT' || !a.suit) return;
    // a Jack-showing bid after a Plus that already showed a Jack there is the same Jack, not another one
    if (a.type === 'bid' && a.hasJack && !must[a.seat].includes(`J${a.suit}`)) must[a.seat].push(`J${a.suit}`);
    if (a.type === 'plus') {
      const m = E.plusMeaning(acts.slice(0, i), a.suit)[a.n] || [];
      if (a.n === 1 && m[0] === 'J' && !must[a.seat].includes(`J${a.suit}`)) lone[a.seat].add(a.suit);
      for (const r of m) must[a.seat].push(`${r}${a.suit}`);
    }
  });
  return { must, lone, voids };
}

/**
 * Deal the cards I cannot see to the other seats at random, honouring the facts where possible.
 * A shown card that is not available (a false or mistaken call) is skipped. Returns hands[] (mine included).
 */
// seat -> { suit: 3 } for each Plus 2 made after a team mate's Jack call in that suit (see plus2Len)
function plus2Lengths(view) {
  const acts = view.bidding.actions, out = {};
  acts.forEach((a, i) => {
    if (a.type !== 'plus' || a.n !== 2 || !a.suit || a.seat === view.mySeat) return;
    const mateJack = acts.slice(0, i).some((b) => b.seat !== a.seat && E.team(b.seat) === E.team(a.seat) && b.suit === a.suit &&
      ((b.type === 'bid' && b.hasJack) || b.type === 'plus'));
    if (mateJack) (out[a.seat] = out[a.seat] || {})[a.suit] = 3;
  });
  return out;
}

function dealUnseen(view, facts, rng) {
  const N = view.players || 6, me = view.mySeat;
  const seen = new Set([...view.hand.map((c) => c.id), ...(view.playedIds || [])]);
  const pool = E.shuffle(E.makeDeck(N).filter((c) => !seen.has(c.id)), rng);
  const hands = Array.from({ length: N }, () => []);
  hands[me] = view.hand.slice();
  const room = view.handCounts.slice();
  room[me] = 0;
  for (let s = 0; s < N; s++) {
    if (s === me) continue;
    for (const rs of facts.must[s]) {
      const i = pool.findIndex((c) => c.rank + c.suit === rs);
      if (i < 0 || room[s] <= 0) continue;
      hands[s].push(pool.splice(i, 1)[0]); room[s]--;
    }
  }
  // minimum lengths (plus2Len): top up those seats with cards of the suit from the pool
  for (const [st, m] of Object.entries(facts.minLen || {})) {
    for (const [su, n] of Object.entries(m)) {
      while (hands[st].filter((c) => c.suit === su).length < n && room[st] > 0) {
        const i = pool.findIndex((c) => c.suit === su);
        if (i < 0) break;
        hands[st].push(pool.splice(i, 1)[0]); room[st]--;
      }
    }
  }
  for (const c of pool) {
    const ok = [], any = [];
    for (let s = 0; s < N; s++) {
      if (s === me || room[s] <= 0) continue;
      any.push(s);
      if (!facts.voids[s].has(c.suit) && !facts.lone[s].has(c.suit)) ok.push(s);
    }
    const pick = (ok.length ? ok : any)[Math.floor(rng() * (ok.length ? ok : any).length)];
    if (pick === undefined) return null;
    hands[pick].push(c); room[pick]--;
  }
  return hands;
}

/**
 * Monte Carlo: play the hand out in `suit` on `deals` random layouts consistent with the auction,
 * both teams using the bot's own play. Returns my team's points at confidence `conf`
 * (the value reached in at least that share of deals), or null when no deal could be laid out.
 */
// Points the layouts must show before bidding `value`: the margin on top, but 56 is all there is.
const simNeed = (value, P) => Math.min(56, value + P.simMargin);
function simPoints(view, suit, P, rng = Math.random) {
  const results = simRun(view, suit, P, rng);
  return results && results[Math.min(results.length - 1, Math.floor((1 - P.simConf) * results.length))];
}
// Highest level above `floor` that the layout value `q` allows. The value of a small sample swings by
// several points from run to run, and a bot is asked again every time its turn comes, so one lucky
// sample used to send it to 40 (hands 643, 789): a jump must also hold on a second, larger sample.
function simLevel(view, suit, P, floor, q) {
  const pick = (x) => [56, 48, 40].find((L) => L > floor && x >= simNeed(L, P));
  const level = pick(q);
  if (!level || !(P.levelSimDeals > P.simDeals)) return level;
  const q2 = simPoints(view, suit, { ...P, simDeals: P.levelSimDeals });
  return q2 === null ? level : pick(q2);
}
// Expected chips for the declaring side at `value`, given its points in each layout.
const evAt = (results, value) => {
  const p = results.filter((x) => x >= value).length / results.length, t = E.bidBaseTables(value);
  return p * t.win - (1 - p) * t.lose;
};
// My team's points in each layout (sorted), with `suit` as trump and `declSeat` as the declarer.
function simRun(view, suit, P, rng = Math.random, declSeat = view.mySeat) {
  const deals = P.simDeals | 0;
  if (!deals) return null;
  // optional learned evaluator (neural/bidnet.js): same sorted list of my team's points, no layouts
  if (P.simNet) { const r = P.simNet(view, suit, declSeat); if (r) return r; }
  const N = view.players || 6, me = E.team(view.mySeat), hs = view.handSize || 8;
  const facts = inferFacts(view);
  if (P.plus2Len && E.team(view.bidding.opener) === E.team(view.mySeat)) facts.minLen = plus2Lengths(view);
  // plusNineLen: a Plus 1 that showed the 9 (both Jacks already shown) promises that many cards
  if (P.plusNineLen) view.bidding.actions.forEach((a, i) => {
    if (a.type !== 'plus' || a.n !== 1 || !a.suit || a.seat === view.mySeat) return;
    if ((E.plusMeaning(view.bidding.actions.slice(0, i), a.suit)[1] || [])[0] !== '9') return;
    const m = (facts.minLen = facts.minLen || {})[a.seat] = (facts.minLen || {})[a.seat] || {};
    m[a.suit] = Math.max(m[a.suit] || 0, P.plusNineLen);
  });
  const results = [];
  const playP = { ...DEFAULT_PARAMS, useTracking: 0 };
  for (let d = 0; d < deals; d++) {
    const hands = dealUnseen(view, facts, rng);
    if (!hands) continue;
    const st = {
      settings: view.settings, phase: 'playing', handNo: view.handNo, dealer: view.dealer, tables: [99, 99],
      hands: hands.map((h) => E.sortHand(h)), bidding: view.bidding, history: [], winner: null, log: [], result: null,
      contract: { seat: declSeat, team: E.team(declSeat), value: 56, suit, hasJack: false, mult: 1 },
      trick: { leader: view.bidding.opener, cards: [], complete: false, winner: null }, turn: view.bidding.opener,
      tricksTaken: [0, 0], points: [0, 0], played: [], trickNo: 0, lastTrick: null
    };
    while (st.trickNo < hs) {
      if (st.trick.complete) {
        const w = st.trick.winner;
        st.points[E.team(w)] += st.trick.points; st.trickNo++;
        st.trick = { leader: w, cards: [], complete: false, winner: null }; st.turn = w;
        continue;
      }
      E.playCard(st, st.turn, choosePlay(botView(st, st.turn), playP));
    }
    results.push(st.points[me]);
  }
  if (!results.length) return null;
  return results.sort((a, b) => a - b);
}

// ---------------------------------------------------------------- play helpers

function unseenHigher(card, view) {
  // Count copies of strictly higher ranks in the same suit that are not in my hand and not played.
  const playedIds = new Set(view.playedIds);
  const myIds = new Set(view.hand.map((c) => c.id));
  let n = 0;
  for (const r of E.ranksFor(view.players || 6)) {
    if (E.RANK_POWER[r] <= pow(card)) continue;
    for (const copy of [0, 1]) {
      const id = `${r}${card.suit}${copy}`;
      if (!playedIds.has(id) && !myIds.has(id)) n++;
    }
  }
  return n;
}

const isMaster = (card, view) => unseenHigher(card, view) === 0;

// ---------------------------------------------------------------- card tracking
// Everything here is public information: cards played (and who failed to follow suit),
// plus what the bidding conventions revealed (NS = void in a suit; with trackBids, the Jacks and
// Plus cards each seat showed, and a Plus 1 on the Jack = that seat's only card in the suit).
function track(view, P = DEFAULT_PARAMS) {
  const trump = view.contract.suit === 'NT' ? null : view.contract.suit;
  const N = view.players || 6, me = view.mySeat;
  const voids = Array.from({ length: N }, () => new Set());
  const byTrick = new Map();
  for (const p of view.played || []) {
    if (!byTrick.has(p.trick)) byTrick.set(p.trick, []);
    byTrick.get(p.trick).push(p);
  }
  for (const t of byTrick.values()) {
    const led = t[0].card.suit;
    for (const p of t) if (p.card.suit !== led) voids[p.seat].add(led);
  }
  for (const a of view.bidding.actions) if (a.type === 'ns') voids[a.seat].add(a.ns);
  const seen = new Set([...(view.playedIds || []), ...view.hand.map((c) => c.id)]);
  // cards of `suit` with power above `minPow` that are neither played nor in my hand
  const outside = (suit, minPow = -1) => {
    let n = 0;
    for (const r of E.ranksFor(view.players || 6)) {
      if (E.RANK_POWER[r] <= minPow) continue;
      for (const copy of [0, 1]) if (!seen.has(`${r}${suit}${copy}`)) n++;
    }
    return n;
  };
  const trumpOutside = trump ? outside(trump) : 0;
  // Cards the auction placed with a seat that it has not played yet ("J" + suit, "9" + suit, ...)
  const held = Array.from({ length: N }, () => []);
  if (P.trackBids) {
    const facts = inferFacts(view);
    for (let s = 0; s < N; s++) {
      if (s === me) continue;
      const played = (view.played || []).filter((p) => p.seat === s).map((p) => p.card.rank + p.card.suit);
      for (const rs of facts.must[s]) {
        const i = played.indexOf(rs);
        if (i >= 0) played.splice(i, 1); else held[s].push(rs);
      }
      for (const suit of facts.lone[s]) if (!held[s].includes('J' + suit)) voids[s].add(suit);
    }
  }
  const partners = [];
  for (let s = 0; s < N; s++) if (s !== me && E.team(s) === E.team(me)) partners.push(s);
  // unseen cards of `suit` above `minPow` that a partner is not known to hold (what opponents may have)
  const oppOutside = (suit, minPow = -1) => outside(suit, minPow) -
    partners.reduce((n, p) => n + held[p].filter((rs) => rs.slice(-1) === suit && E.RANK_POWER[rs.slice(0, -1)] > minPow).length, 0);
  const oppTrumps = trump ? oppOutside(trump) : 0;
  // Can any of the opponents `seats` still beat `card` when `led` is the suit led?
  const canBeat = (card, led, seats) => seats.some((o) => {
    if (trump && card.suit === trump) return !voids[o].has(trump) && oppOutside(trump, pow(card)) > 0;
    const follow = !voids[o].has(led) && card.suit === led && oppOutside(led, pow(card)) > 0;
    const cut = trump && voids[o].has(led) && !voids[o].has(trump) && oppTrumps > 0;
    return follow || cut;
  });
  return { trump, voids, outside, trumpOutside, oppTrumps, oppOutside, held, canBeat };
}

function lowest(cards) {
  return cards.slice().sort((a, b) => pts(a) - pts(b) || pow(a) - pow(b))[0];
}
function highestPoints(cards) {
  return cards.slice().sort((a, b) => pts(b) - pts(a) || pow(a) - pow(b))[0];
}

function beats(card, winningCard, ledSuit, trump) {
  const cT = card.suit === trump, wT = winningCard.suit === trump;
  if (cT && !wT) return true;
  if (!cT && wT) return false;
  return card.suit === winningCard.suit && pow(card) > pow(winningCard);
}

// The bidding side is on lead holding trumps: should it stop drawing them? Yes when trumps were already
// led this hand, a partner may still have trumps to cut with, and some side suit of mine is not good
// after trumps are out (neither my top card in it is the master nor a partner showed its Jack).
function sideNeedsCut(legal, view, T, trump, partners) {
  const side = legal.filter((c) => c.suit !== trump);
  if (!side.length || T.trumpOutside === 0) return false;
  if (!(view.played || []).some((p, i, a) => p.card.suit === trump && (i === 0 || a[i - 1].trick !== p.trick))) return false;
  if (!partners.some((p) => !T.voids[p].has(trump))) return false;
  const suits = [...new Set(side.map((c) => c.suit))];
  return suits.some((suit) => {
    const top = side.filter((c) => c.suit === suit).sort((a, b) => pow(b) - pow(a))[0];
    return !isMaster(top, view) && !partners.some((p) => T.held[p].includes('J' + suit));
  });
}

// Suits where a partner still holds a card shown in the auction that is now the master (all higher
// copies played, in my hand, or shown by a partner).
function partnerMasterSuits(view) {
  const N = view.players || 6, me = view.mySeat, ranks = E.ranksFor(N), facts = inferFacts(view);
  const played = (view.played || []).map((x) => ({ rs: x.card.rank + x.card.suit, seat: x.seat }));
  const held = {};   // rank+suit -> copies a partner still holds (shown, not yet played by them)
  for (let p = 0; p < N; p++) {
    if (p === me || E.team(p) !== E.team(me)) continue;
    const left = {};
    facts.must[p].forEach((rs) => (left[rs] = (left[rs] || 0) + 1));
    played.filter((x) => x.seat === p).forEach((x) => { if (left[x.rs]) left[x.rs]--; });
    for (const rs in left) if (left[rs] > 0) held[rs] = (held[rs] || 0) + left[rs];
  }
  const out = new Set();
  for (const rs in held) {
    const su = rs.slice(-1), r = rs.slice(0, -1), i = ranks.indexOf(r);
    const higherOpen = ranks.slice(0, i).some((h) => {
      const k = h + su, gone = played.filter((x) => x.rs === k).length +
        view.hand.filter((c) => c.rank + c.suit === k).length + (held[k] || 0);
      return gone < 2;
    });
    if (!higherOpen) out.add(su);
  }
  return out;
}

// ---- no-trump entry planner (see ntPlanDeals)
// One trick on known hands: leader plays `id`; opponents try to win (highest card that wins, else lowest), team mates
// let a team winner stand (lowest) or try to win. Returns { winner, pts, hands } (new hands, cards removed).
function planTrick(hands, leader, id, team, N, start = []) {
  const out = hands.map((h) => h.slice()), cards = start.slice();
  let seat = start.length ? (start[start.length - 1].seat + 1) % N : leader;
  for (let k = start.length; k < N; k++, seat = (seat + 1) % N) {
    const h = out[seat];
    let c;
    if (k === start.length) c = h.find((x) => x.id === id);
    else {
      const led = cards[0].card.suit, follow = h.filter((x) => x.suit === led), pool = follow.length ? follow : h;
      const w = cards[E.winningIndex(cards, null)];
      const wins = pool.filter((x) => x.suit === led && pow(x) > pow(w.card));
      const ours = E.team(w.seat) === E.team(seat);
      if (!ours && wins.length) c = wins.sort((a, b) => pow(b) - pow(a))[0];
      else if (ours) c = (follow.length ? follow : pool).slice().sort((a, b) => pow(a) - pow(b) || pts(a) - pts(b))[0];
      else c = pool.slice().sort((a, b) => pow(a) - pow(b) || pts(a) - pts(b))[0];
    }
    if (!c) return null;
    h.splice(h.indexOf(c), 1);
    cards.push({ seat, card: c });
  }
  const winner = cards[E.winningIndex(cards, null)].seat;
  return { winner, pts: cards.reduce((a, x) => a + pts(x.card), 0), hands: out, team: E.team(winner) === team };
}
// Most points the team can take in a row from this position (lead held by `leader`), searching every lead card.
function planChain(hands, leader, team, N, budget) {
  if (!hands[leader].length || budget.n <= 0) return 0;
  let best = 0;
  const tried = new Set();
  for (const c of hands[leader]) {
    if (tried.has(c.rank + c.suit)) continue;
    tried.add(c.rank + c.suit);
    if (--budget.n <= 0) break;
    const t = planTrick(hands, leader, c.id, team, N);
    if (!t || !t.team) continue;
    best = Math.max(best, t.pts + planChain(t.hands, t.winner, team, N, budget));
  }
  return best;
}
function ntPlanLead(view, P, rng = Math.random) {
  const N = view.players || 6, seat = view.mySeat, team = E.team(seat);
  const legal = view.hand.filter((c) => view.legal.cards.includes(c.id));
  if (legal.length < 2) return null;
  const facts = inferFacts(view);
  // voids shown in play: a seat that did not follow the led suit
  const tricks = {};
  for (const x of view.played || []) (tricks[x.trick] = tricks[x.trick] || []).push(x);
  for (const t of Object.values(tricks)) for (const x of t.slice(1)) if (x.card.suit !== t[0].card.suit) facts.voids[x.seat].add(t[0].card.suit);
  const kinds = [...new Map(legal.map((c) => [c.rank + c.suit, c])).values()];
  const score = new Map(kinds.map((c) => [c.id, 0]));
  let n = 0;
  for (let d = 0; d < P.ntPlanDeals; d++) {
    const hands = dealUnseen(view, facts, rng);
    if (!hands) continue;
    n++;
    for (const c of kinds) {
      const t = planTrick(hands, seat, c.id, team, N);
      const v = !t ? 0 : t.team ? t.pts + planChain(t.hands, t.winner, team, N, { n: P.ntPlanNodes }) : 0;
      score.set(c.id, score.get(c.id) + v);
    }
  }
  if (!n) return null;
  const best = [...score.entries()].sort((a, b) => b[1] - a[1]);
  return best[0][1] > 0 ? best[0][0] : null;
}
// Following in our NT contract: try each legal card, finish the trick on the layouts, then the team's chain.
function ntPlanFollow(view, P, rng = Math.random) {
  const N = view.players || 6, seat = view.mySeat, team = E.team(seat);
  const legal = view.hand.filter((c) => view.legal.cards.includes(c.id));
  if (legal.length < 2) return null;
  const facts = inferFacts(view);
  const tricks = {};
  for (const x of view.played || []) (tricks[x.trick] = tricks[x.trick] || []).push(x);
  for (const t of Object.values(tricks)) for (const x of t.slice(1)) if (x.card.suit !== t[0].card.suit) facts.voids[x.seat].add(t[0].card.suit);
  const start = view.trick.cards.map((x) => ({ seat: x.seat, card: x.card }));
  const kinds = [...new Map(legal.map((c) => [c.rank + c.suit, c])).values()];
  const score = new Map(kinds.map((c) => [c.id, 0]));
  let n = 0;
  for (let d = 0; d < P.ntPlanDeals; d++) {
    const hands = dealUnseen(view, facts, rng);
    if (!hands) continue;
    n++;
    for (const c of kinds) {
      const t = planTrick(hands, null, c.id, team, N, start);
      const v = !t ? 0 : t.team ? t.pts + planChain(t.hands, t.winner, team, N, { n: P.ntPlanNodes }) : 0;
      score.set(c.id, score.get(c.id) + v);
    }
  }
  if (!n) return null;
  const best = [...score.entries()].sort((a, b) => b[1] - a[1]);
  if (best[0][1] <= 0 || best[0][1] === best[best.length - 1][1]) return null;   // no difference: leave it to the rules
  return best[0][0];
}

// ---- choosing by play-out (see playSearch)
// What the play so far says about the unseen hands, on top of the auction (inferFacts):
//  - a seat that did not follow a led suit holds none of it (certain);
//  - sigLowVoid: a seat that followed its own team's winning Jack with a pointless card, having had the chance to
//    feed points, is probably out of the suit. Not certain, so it is applied to that share of the layouts.
function playBeliefs(view, P, rng) {
  const facts = inferFacts(view);
  const tricks = {};
  for (const x of view.played || []) (tricks[x.trick] = tricks[x.trick] || []).push(x);
  const N = view.players || 6, later = new Set();
  const done = Object.values(tricks).filter((t) => t.length === N);
  for (const t of Object.values(tricks)) for (const x of t.slice(1)) if (x.card.suit !== t[0].card.suit) facts.voids[x.seat].add(t[0].card.suit);
  if (P.sigLowVoid > 0) {
    const trump = view.contract.suit === 'NT' ? null : view.contract.suit;
    for (const t of done) {
      const X = t[0].card.suit, w = t[E.winningIndex(t.map((x) => ({ seat: x.seat, card: x.card })), trump)];
      if (X === trump || w.card.rank !== 'J' || w.card.suit !== X) continue;
      for (const x of t) {
        if (x.seat === w.seat || x.seat === view.mySeat || E.team(x.seat) !== E.team(w.seat) || x.card.suit !== X || pts(x.card) > 0) continue;
        if ((view.played || []).some((y) => y.seat === x.seat && y.card.suit === X && y.trick > x.trick)) continue;   // seen with the suit since
        if (rng() < P.sigLowVoid) later.add(`${x.seat}:${X}`);
      }
    }
    for (const k of later) { const [st, su] = k.split(':'); facts.voids[Number(st)].add(su); }
  }
  return facts;
}
// The hand played to its end from this position on one layout: I play `cardId`, then every seat plays by the
// rules (no search inside). Returns the result for my team: the chips of the contract, the points as a tie-break.
function playOutFrom(view, hands, cardId, playP) {
  const seat = view.mySeat, me = E.team(seat);
  const st = {
    settings: view.settings, phase: 'playing', handNo: view.handNo, dealer: view.dealer, tables: [99, 99], history: [], winner: null, log: [],
    hands: hands.map((h) => E.sortHand(h.slice())), turn: seat, bidding: view.bidding, contract: view.contract,
    trick: { leader: view.trick.leader, cards: view.trick.cards.slice(), complete: false, winner: null },
    tricksTaken: view.tricksTaken.slice(), points: view.points.slice(), played: (view.played || []).slice(), lastTrick: view.lastTrick, trickNo: view.trickNo, result: null
  };
  E.playCard(st, seat, cardId);
  for (let guard = 0; st.phase === 'playing' && guard < 400; guard++) {
    if (st.trick.complete) { E.collectTrick(st); continue; }
    E.playCard(st, st.turn, choosePlay(botView(st, st.turn), playP));
  }
  if (!st.result) return 0;
  const t = E.bidBaseTables(st.contract.value), chips = st.result.made ? t.win : -t.lose;
  return (st.contract.team === me ? chips : -chips) + (st.points[me] - st.points[1 - me]) / 100;
}
// Try every card I may play on playSearchDeals layouts that fit what is known and believed, and return the one
// that does best on average, or null to leave the choice to the rules: when nothing can be laid out, or when
// the best card is not at least playSearchMargin chips better than the card the rules would play.
function searchPlay(view, P, ruleCard, rng = Math.random) {
  const legal = view.hand.filter((c) => view.legal.cards.includes(c.id));
  const kinds = [...new Map(legal.map((c) => [c.rank + c.suit, c])).values()];
  if (kinds.length < 2) return null;
  // the players inside a play-out: plain rules, or (playSearchTrack) rules that follow the cards like the live bot
  const playP = P.playSearchTrack ? { ...P, playSearch: 0, ntPlanDeals: 0 } : { ...DEFAULT_PARAMS, useTracking: 0, playSearch: 0 };
  const sum = new Map(kinds.map((c) => [c.rank + c.suit, 0]));
  let n = 0;
  for (let d = 0; d < P.playSearchDeals; d++) {
    const hands = dealUnseen(view, playBeliefs(view, P, rng), rng);
    if (!hands) continue;
    let ok = true;
    const got = [];
    for (const c of kinds) { try { got.push(playOutFrom(view, hands, c.id, playP)); } catch (e) { ok = false; break; } }
    if (!ok) continue;
    n++;
    kinds.forEach((c, i) => sum.set(c.rank + c.suit, sum.get(c.rank + c.suit) + got[i]));
  }
  if (!n) return null;
  const rule = legal.find((c) => c.id === ruleCard), ruleKey = rule ? rule.rank + rule.suit : null;
  const best = kinds.slice().sort((a, b) => sum.get(b.rank + b.suit) - sum.get(a.rank + a.suit))[0];
  const gain = (sum.get(best.rank + best.suit) - (ruleKey ? sum.get(ruleKey) : -Infinity)) / n;
  if (P.playSearchKeepCut && rule && view.trick.cards.length && view.contract.suit !== 'NT') {
    const led = view.trick.cards[0].card.suit, tr = view.contract.suit;
    if (led !== tr && rule.suit === tr && best.suit !== tr) {
      const bt = kinds.filter((c) => c.suit === tr).sort((a, b) => sum.get(b.rank + b.suit) - sum.get(a.rank + a.suit))[0];
      return (sum.get(bt.rank + bt.suit) - sum.get(ruleKey)) / n >= P.playSearchMargin ? bt.id : null;
    }
  }
  return gain >= P.playSearchMargin ? best.id : null;
}

// Plays no player would make, judged from the table and the hand alone. `blunder` names the first one a card
// commits (or null). With `noBlunder` the play-out may not pick such a card, and a wasted Jack is swapped.
//  jack-under-jack: my Jack of trumps (or of the led suit at NT) on a team mate's winning Jack, with another card of
//    the suit to play and no 9 behind it (hand #3725: J-heart on J-heart, the Ace left bare for the opponents' 9)
//  points-to-them: a 9 or Jack given to a trick the opponents hold, when a legal card gives fewer points
//  left-to-them: last to play, 3+ points on the table, a legal card wins and mine does not
//  trumped-partner: last to play, a team mate winning, a trump spent though a plain card could go
//  no-cut: void in the led suit, the opponents hold 3+ points, a trump of mine wins and I throw a plain card
function blunder(view, cardId) {
  const tc = view.trick.cards;
  if (!tc.length) return null;
  const seat = view.mySeat, trump = view.contract.suit === 'NT' ? null : view.contract.suit, N = view.players || 6;
  const legal = view.hand.filter((c) => view.legal.cards.includes(c.id)), card = legal.find((c) => c.id === cardId);
  if (!card || legal.length < 2) return null;
  const led = tc[0].card.suit, w = tc[E.winningIndex(tc, trump || 'NT')], mine = E.team(w.seat) === E.team(seat);
  const wins = (c) => { const t = [...tc, { seat, card: c }]; return E.winningIndex(t, trump || 'NT') === t.length - 1; };
  const last = tc.length === N - 1, follows = legal.some((c) => c.suit === led), pts = tc.reduce((n, x) => n + E.POINTS[x.card.rank], 0);
  if (mine && card.rank === 'J' && card.suit === led && (led === trump || !trump) && w.card.rank === 'J' && w.card.suit === led &&
      legal.some((c) => c.suit === led && c.rank !== 'J') && !legal.some((c) => c.suit === led && c.rank === '9')) return 'jack-under-jack';
  if (!mine && !wins(card) && E.POINTS[card.rank] >= 2 && legal.some((c) => E.POINTS[c.rank] < E.POINTS[card.rank])) return 'points-to-them';
  if (last && !mine && pts >= 3 && !wins(card) && legal.some(wins)) return 'left-to-them';
  if (last && mine && !follows && trump && card.suit === trump && led !== trump && legal.some((c) => c.suit !== trump)) return 'trumped-partner';
  if (!last && !mine && !follows && trump && led !== trump && pts >= 3 && card.suit !== trump && legal.some((c) => c.suit === trump && wins(c))) return 'no-cut';
  return null;
}
// The neural bots choose their card with the net (src/netplay.js). netGuard puts the firm rules on top of that card
// (hand #4307: the net led a side Jack while holding the bare Jack of trumps, and the next heart was cut):
//  - on lead with the Jack as my only trump and the other Jack not yet played: lead it (`loneJackLead`)
//  - a card that is a named blunder (`blunder`) is replaced by the rule bot's card
// Net cards against the live rule bot, duplicate, 1200 deals: +0.141 +/- 0.020 chips per hand as it was,
// +0.120 +/- 0.020 with this guard: the guard costs a little against bots and removes the plays people object to.
// ntReturn: no-trump, bidding side, on lead. I won the last trick in a suit a team mate led with a low card (1: only
// when that team mate is the declarer, 2: any team mate): that lead put me in to play the suit back, so I lead my
// highest card of it (hand #4343: the declarer led a low diamond to Buffett's Jack, Buffett switched to a club, the
// lead stuck in the third hand and the declarer's two Jacks never took a trick). The play-out does not overrule
// it: its layouts cannot know why the declarer wanted the suit back.
function ntReturnLead(view, P) {
  if (!P.ntReturn || view.trick.cards.length || view.contract.suit !== 'NT' || E.team(view.mySeat) !== view.contract.team) return null;
  const N = view.players || 6, seat = view.mySeat, pl = view.played || [];
  const lastNo = pl.length ? pl[pl.length - 1].trick : -1, lt = pl.filter((x) => x.trick === lastNo);
  if (lt.length !== N || lt[0].seat === seat || E.team(lt[0].seat) !== E.team(seat)) return null;
  if (P.ntReturn < 2 && lt[0].seat !== view.contract.seat) return null;
  if (lt[0].card.rank === 'J' || lt[E.winningIndex(lt, 'NT')].seat !== seat) return null;
  const back = view.hand.filter((c) => view.legal.cards.includes(c.id) && c.suit === lt[0].card.suit).sort((a, b) => pow(b) - pow(a))[0];
  return back ? back.id : null;
}
// trumpFirst: about to lead a side-suit Jack while holding a trump no one can beat, and the opponents may still
// hold trumps: lead that trump first. It takes trumps out of their hands, and the side Jack is then safer from a
// cut (user, 2026-12-30). Returns the trump to lead instead, or null.
function trumpBeforeJack(view, cardId, P) {
  if (!P.trumpFirst || view.trick.cards.length || view.contract.suit === 'NT') return null;
  if (P.trumpFirst === 2 && E.team(view.mySeat) !== view.contract.team) return null;   // 2: bidding side only
  if (P.trumpFirst === 3 && E.team(view.mySeat) === view.contract.team) return null;   // 3: defenders only
  const trump = view.contract.suit, legal = view.hand.filter((c) => view.legal.cards.includes(c.id));
  const card = legal.find((c) => c.id === cardId);
  if (!card || card.rank !== 'J' || card.suit === trump) return null;
  const top = legal.filter((c) => c.suit === trump).sort((a, b) => pow(b) - pow(a))[0];
  if (!top || !isMaster(top, view)) return null;
  const T = track(view), N = view.players || 6;
  const opps = []; for (let p = 0; p < N; p++) if (E.team(p) !== E.team(view.mySeat)) opps.push(p);
  if (T.oppTrumps <= 0 || opps.every((o) => T.voids[o].has(trump))) return null;
  return top.id;
}
function netGuard(view, cardId, P = DEFAULT_PARAMS) {
  const trump = view.contract.suit === 'NT' ? null : view.contract.suit;
  const legal = view.hand.filter((c) => view.legal.cards.includes(c.id));
  if (P.loneJackLead && trump && !view.trick.cards.length) {
    const tr = legal.filter((c) => c.suit === trump);
    if (tr.length === 1 && tr[0].rank === 'J' && !(view.played || []).some((x) => x.card.suit === trump && x.card.rank === 'J')) return tr[0].id;
  }
  if (P.noBlunder && blunder(view, cardId)) return choosePlay(view, { ...P, playSearch: 0 });
  return trumpBeforeJack(view, cardId, P) || cardId;
}
function choosePlay(view, P = DEFAULT_PARAMS) {
  // playSearch: the rules pick a card, then (1: when leading, 2: on every card) the play-out may overrule it
  let ruleCard = choosePlayRules(view, P);
  if (P.noBlunder && blunder(view, ruleCard) === 'jack-under-jack') {
    const led = view.trick.cards[0].card.suit;
    ruleCard = highestPoints(view.hand.filter((c) => view.legal.cards.includes(c.id) && c.suit === led && c.rank !== 'J')).id;
  }
  if (ruleCard === ntReturnLead(view, P)) return ruleCard;
  if (!P.playSearch || !P.playSearchDeals || (P.playSearch < 2 && view.trick.cards.length)) return trumpBeforeJack(view, ruleCard, P) || ruleCard;
  let pick = searchPlay(view, P, ruleCard) || ruleCard;
  if (P.noBlunder && pick !== ruleCard && blunder(view, pick)) pick = ruleCard;
  return trumpBeforeJack(view, pick, P) || pick;
}
function choosePlayRules(view, P = DEFAULT_PARAMS) {
  const legalIds = new Set(view.legal.cards);
  const legal = view.hand.filter((c) => legalIds.has(c.id));
  if (legal.length === 1) return legal[0].id;

  const trump = view.contract.suit === 'NT' ? null : view.contract.suit;
  const seat = view.mySeat;
  const myTeam = E.team(seat);
  const bidding = view.contract.team === myTeam;
  const cards = view.trick.cards;
  const T = P.useTracking ? track(view, P) : null;
  const N = view.players || 6;
  const seats = Array.from({ length: N }, (_, s2) => s2);
  const opps = seats.filter((s2) => E.team(s2) !== myTeam);
  const partners = seats.filter((s2) => s2 !== seat && E.team(s2) === myTeam);
  // an opponent is void in this suit and trumps remain: a point-bearing lead may be cut
  const cutThreat = (suit) => !!T && !!trump && suit !== trump && T.oppTrumps > 0 &&
    opps.some((o) => T.voids[o].has(suit) && !T.voids[o].has(trump));

  // ---- leading
  if (P.ntPlanDeals && !trump && bidding) { const pl = cards.length ? (P.ntPlanFollow ? ntPlanFollow(view, P) : null) : ntPlanLead(view, P); if (pl) return pl; }
  if (cards.length === 0) {
    const trumps = legal.filter((c) => c.suit === trump);
    // loneJackLead: my only trump is the Jack and the other Jack has not been played. Whoever leads that one first
    // draws mine and wins it (3 points and the strongest card lost); led now, mine cannot be beaten (hand #3837).
    if (P.loneJackLead && trump && trumps.length === 1 && trumps[0].rank === 'J' &&
        !(view.played || []).some((x) => x.card.suit === trump && x.card.rank === 'J')) return trumps[0].id;
    // keep the partners' trumps for cutting when a further draw would not make my side cards good
    // cutHold: a team mate is out of a side suit I hold (said NS in it, or showed out in the play) and may still
    // have trumps: do not draw trumps, keep them for cutting each other's suits (user, 2026-12-28). 1 = voids
    // called with NS only, 2 = voids seen in the play too.
    const mateCuts = P.cutHold && T && trump && partners.some((p) => !T.voids[p].has(trump) && legal.some((c) => c.suit !== trump &&
      (P.cutHold >= 2 ? T.voids[p].has(c.suit) : view.bidding.actions.some((a) => a.type === 'ns' && a.seat === p && a.ns === c.suit))));
    const holdTrumps = bidding && trumps.length && T && trump && (mateCuts || (P.drawCheck && sideNeedsCut(legal, view, T, trump, partners)));
    if (bidding && trumps.length && !holdTrumps) {
      const top = trumps.slice().sort((a, b) => pow(b) - pow(a))[0];
      if (isMaster(top, view)) {
        // A partner showed the Jack of trump in the auction and still holds it: lead a low trump
        // so their Jack takes this trick and mine stays the sole master. Two sure tricks, not one.
        const facts = inferFacts(view);
        const partnerJack = top.rank === 'J' && trumps.length > 1 && partners.some((p) => facts.must[p].includes(`J${trump}`)) &&
          !(view.played || []).some((x) => x.card.suit === trump && x.card.rank === 'J' && E.team(x.seat) === myTeam && x.seat !== seat);
        if (partnerJack) return lowest(trumps).id;
        return top.id;
      }
      // drawToJack: a team mate showed the Jack of trumps and still holds it, the opponents may still hold trumps and
      // fewer than `drawToJack` trumps have been played: lead my lowest trump into that Jack. One round takes
      // trumps out of the opponents' hands before our side-suit Jacks are led into a cut (hand #4088).
      if (P.drawToJack && T && T.oppTrumps > 0 && T.oppTrumps <= P.drawToJackOpp && !opps.every((o) => T.voids[o].has(trump)) &&
          (P.drawToJackSide ? legal.some((c) => c.suit !== trump && c.rank === 'J') : true) &&
          (view.played || []).filter((x) => x.card.suit === trump).length < P.drawToJack &&
          partners.some((p) => inferFacts(view).must[p].includes(`J${trump}`)) &&
          !(view.played || []).some((x) => x.card.suit === trump && x.card.rank === 'J' && E.team(x.seat) === myTeam)) return lowest(trumps).id;
      // Draw trumps: we hold at least as many as the opponents can still have, so lead a low one
      // and pull theirs before they can cut our winners (our higher trumps stay for later).
      if (T && trumps.length >= P.drawMinTrumps) {
        const oppTr = opps.every((o) => T.voids[o].has(trump)) ? 0 : T.oppTrumps;
        if (oppTr > 0 && trumps.length >= oppTr) return lowest(trumps).id;
      }
    }
    const masters = legal.filter((c) => c.suit !== trump && isMaster(c, view))
      .sort((a, b) => pts(b) - pts(a));
    const safeMasters = masters.filter((c) => !cutThreat(c.suit));
    if (safeMasters.length) return safeMasters[0].id;
    // Tracking: a partner is known void in a suit and trumps remain; lead that suit low so they can cut
    if (T && trump && T.trumpOutside > 0) {
      const forCut = legal.filter((c) => c.suit !== trump && !cutThreat(c.suit) &&
        partners.some((p) => T.voids[p].has(c.suit) && !T.voids[p].has(trump)));
      if (forCut.length) return lowest(forCut).id;
    }
    if (masters.length && !T) return masters[0].id;
    { const back = ntReturnLead(view, P); if (back) return back; }
    // No trump: pass the lead to a partner's master with a low card of that suit
    if (P.ntPlay && !trump && bidding) {
      const ps = partnerMasterSuits(view);
      const link = legal.filter((c) => ps.has(c.suit) && !isMaster(c, view));
      if (link.length) return lowest(link).id;
    }
    // Lead a worthless card from the longest side suit (prefer suits no opponent can cut)
    const side = legal.filter((c) => c.suit !== trump);
    const pool = side.length ? side : legal;
    const bySuit = {};
    pool.forEach((c) => (bySuit[c.suit] = (bySuit[c.suit] || 0) + 1));
    const pick = pool.slice().sort((a, b) =>
      pts(a) - pts(b) || (cutThreat(a.suit) - cutThreat(b.suit)) || bySuit[b.suit] - bySuit[a.suit] || pow(a) - pow(b))[0];
    return pick.id;
  }

  // ---- following
  const led = cards[0].card.suit;
  const wi = E.winningIndex(cards, trump);
  const winCard = cards[wi].card;
  const partnerWinning = E.team(cards[wi].seat) === myTeam;
  const last = cards.length === N - 1;
  const trickPts = cards.reduce((s, x) => s + pts(x.card), 0);
  const following = legal[0].suit === led;
  // opponents still to play in this trick
  const toPlay = [];
  for (let s2 = E.nextSeat(seat, N); toPlay.length < N - cards.length - 1; s2 = E.nextSeat(s2, N)) toPlay.push(s2);
  const oppsToPlay = toPlay.filter((s2) => E.team(s2) !== myTeam);
  const safeWin = T
    ? (c) => !T.canBeat(c, led, oppsToPlay)
    : (c) => last || (c.suit === trump ? isMaster(c, view) : (isMaster(c, view) && !trump));
  // safeUnseen: a team mate's plain-suit winner is not called safe when at most `safeUnseen` cards of the led suit
  // are still unseen and an opponent who may hold trumps plays after me: that opponent is probably out of the suit
  const thinSuit = P.safeUnseen && T && trump && led !== trump && winCard.suit !== trump && T.outside(led) <= P.safeUnseen &&
    oppsToPlay.some((o) => !T.voids[o].has(trump));
  const partnerSafe = partnerWinning && !thinSuit && (T
    ? !T.canBeat(winCard, led, oppsToPlay)
    : (last || (winCard.suit === trump ? isMaster(winCard, view) : isMaster(winCard, view) && winCard.suit === led)));

  // Points to add to a partner's safe trick: never a master (the sole top trump or a sure winner
  // elsewhere), which wins its own trick later, points included.
  const spare = (cards_) => { const keep = cards_.filter((c) => !isMaster(c, view)); return keep.length ? keep : cards_; };

  if (following) {
    if (partnerSafe) return highestPoints(spare(legal)).id;
    const winners = legal.filter((c) => beats(c, winCard, led, trump));
    // partner's card is not safe: cover it with a card no opponent still to play can beat
    if (partnerWinning && !partnerSafe) {
      // the partner led trump into the Jack I showed in the auction: that lead is meant for this Jack
      if (P.answerJackLead && trump && led === trump && E.team(cards[0].seat) === myTeam && winCard.rank !== 'J' &&
          inferFacts(view).must[seat].includes(`J${trump}`)) {
        const jack = legal.find((c) => c.rank === 'J' && safeWin(c));
        if (jack) return jack.id;
      }
      if (trickPts >= P.coverMinPts) {
        const sure = winners.filter(safeWin).sort((a, b) => pow(a) - pow(b));
        if (sure.length) return sure[0].id;
      }
    }
    if (!partnerWinning && winners.length) {
      const sure = winners.filter(safeWin).sort((a, b) => pow(a) - pow(b));
      if (sure.length) return (last ? highestPoints(P.noBlunder ? spare(sure) : sure) : sure[0]).id;
      if (trickPts >= P.fightMinPts) return winners.sort((a, b) => pow(b) - pow(a))[0].id;
    }
    return lowest(legal).id;
  }
  // takeControl: bidding side, none of the led suit, a team mate holds the trick with a plain card and opponents
  // still play after me. With `takeControl` or more trumps, the top trump among them, I cut with my lowest trump
  // that no unseen opponent trump beats: nobody can cut over the trick, and I have the lead to draw trumps and
  // then cash the side Jacks as at no-trump (hand #4091: 9 of trumps on a partner's J-spade; the bot threw its
  // J-heart there and the next opponent could cut).
  if (P.takeControl && T && trump && bidding && led !== trump && partnerWinning && winCard.suit !== trump && oppsToPlay.length &&
      oppsToPlay.some((o) => !T.voids[o].has(trump))) {
    const tr = legal.filter((c) => c.suit === trump).sort((a, b) => pow(a) - pow(b));
    const firm = tr.find((c) => T.oppOutside(trump, pow(c)) === 0 && c.rank !== 'J');   // never a Jack: those draw trumps next
    // an over-cut is a real threat only when the led suit is nearly gone: few cards of it are still unseen
    const unseenLed = T.outside(led);
    if (tr.length >= P.takeControl && tr.some((c) => isMaster(c, view)) && firm && unseenLed <= P.takeControlUnseen && trickPts >= 3) return firm.id;
  }

  // ---- void in led suit
  const trumps = legal.filter((c) => c.suit === trump);
  const nonTrump = legal.filter((c) => c.suit !== trump);
  const pool = nonTrump.length ? nonTrump : legal;
  if (!partnerSafe && trumps.length) {
    const winningTrumps = trumps.filter((c) => beats(c, winCard, led, trump)).sort((a, b) => pow(a) - pow(b));
    // A partner holds the trick but an opponent still to play may take it (hand #548, Kuttan threw J♥
    // and Chinnu cut). Do not feed it points: take it with a trump no one behind me can beat. A free
    // discard (no points) still goes in, and so does a low singleton (it leaves me void to cut later).
    if (P.saveDiscardCut && T && partnerWinning && nonTrump.length) {
      // only with trumps to spare: the cut must leave me a higher trump (never my top one)
      const sure = winningTrumps.filter((c) => safeWin(c) && trumps.some((x) => pow(x) > pow(c)));
      const single = nonTrump.filter((c) => pts(c) <= P.voidDiscardMaxPts && view.hand.filter((x) => x.suit === c.suit).length === 1);
      if (sure.length && pts(lowest(nonTrump)) >= P.saveDiscardCut) return single.length ? lowest(single).id : sure[0].id;
    }
    // noOverTrump: a team mate already holds the trick with a trump. Mine on top spends a second trump on the
    // same trick and takes the lead away from the hand that planned the cut (hand #4362: Buffett put the 10 of
    // trumps on his partner's King). Throw a plain card instead, unless my trump is one no opponent can beat.
    // 3 (user): the over-cut stays when the team mate's cut is weak and the suit is on its second round or later,
    // when more players are out of it: an unseen opponent trump beats the team mate's card, an opponent who may
    // hold trumps plays after me, and the led suit was already played in an earlier trick.
    // 4: as 3, and only with a trump of mine that no unseen opponent trump beats (an over-cut that can itself be cut
    // over gains nothing).
    const weakCut = P.noOverTrump >= 3 && T && (P.noOverTrump === 3 || winningTrumps.some((c) => T.oppOutside(trump, pow(c)) === 0)) && T.oppOutside(trump, pow(winCard)) > 0 && oppsToPlay.some((o) => !T.voids[o].has(trump)) &&
      (view.played || []).some((x) => x.card.suit === led && x.trick < view.played[view.played.length - 1].trick);   // an earlier trick
    const overTrump = P.noOverTrump && partnerWinning && led !== trump && winCard.suit === trump && nonTrump.length && !weakCut &&
      !(P.noOverTrump === 2 && winningTrumps.some((c) => T && T.oppOutside(trump, pow(c)) === 0));
    if (winningTrumps.length && !overTrump && (trickPts >= P.cutMinPts || last || !partnerWinning)) {
      let cut = winningTrumps[0];
      // cutRisk: opponents still to play may cut over me (hand #3561: Buffett cut a 5-point heart trick with the
      // 10 of trumps holding the 9, and the next opponent took it with the other 9). With points on the table,
      // cut with my lowest trump that at most `cutRiskMax` unseen opponent trumps can beat.
      if (P.cutRiskPts && T && oppsToPlay.some((o) => !T.voids[o].has(trump)) && trickPts >= P.cutRiskPts) {
        const firm = winningTrumps.find((c) => T.oppOutside(trump, pow(c)) <= P.cutRiskMax && (P.cutRiskJack || c.rank !== 'J'));
        if (firm) cut = firm;
      }
      // cutBareJack: cutting with my low trump would leave the Jack of trumps alone in my hand, where an opponent's
      // lead of the other Jack takes it (3 points lost, reported by players 2026-12-24). With the other Jack still
      // unseen and not shown by a team mate, cut with the Jack and keep the low one.
      if (P.cutBareJack && T && !partnerWinning && cut.rank !== 'J' && trumps.length === 2 && trumps.some((c) => c.rank === 'J') &&
          winningTrumps.some((c) => c.rank === 'J') && T.oppOutside(trump, pow(cut)) > 0 &&
          (view.played || []).concat(cards).filter((x) => x.card.suit === trump && x.card.rank === 'J').length === 0 &&
          !T.held.some((hs, p) => E.team(p) === myTeam && p !== seat && hs.includes('J' + trump)))
        cut = winningTrumps.find((c) => c.rank === 'J');
      // partner is winning: do not spend the master trump to protect a small trick
      if (!partnerWinning || !isMaster(cut, view) || trickPts >= P.cutOverPartnerMasterPts || last) return cut.id;
    }
  }
  // No trump: when discarding, keep my last low card of a suit where a partner holds the master
  if (P.ntPlay && !trump && bidding) {
    const ps = partnerMasterSuits(view);
    const isLink = (c) => ps.has(c.suit) && !isMaster(c, view) && view.hand.filter((x) => x.suit === c.suit).length === 1;
    const keep = pool.filter((c) => !isLink(c));
    if (keep.length) return (partnerSafe ? highestPoints(spare(keep)) : lowest(keep)).id;
  }
  // Only trumps left and a plain suit led: whatever I play takes the trick from my team mate, so the trump's own
  // points are mine either way and a high trump is better kept (hand #3837: 9 of trumps spent on a team mate's
  // winning Jack; the lowest trump made the contract).
  if (P.noBlunder && trump && !nonTrump.length && cards[0].card.suit !== trump && partnerSafe) return lowest(legal).id;
  const out = partnerSafe ? highestPoints(spare(pool)) : lowest(pool);
  // discardPts: the trick is going to the opponents (or may): do not hand them a point card when a card worth
  // fewer points can go instead, a trump that cannot win included (hand #3655: J-spade thrown, K-diamond kept).
  if (P.discardPts && !partnerSafe && E.POINTS[out.rank] >= P.discardPts) {
    const few = legal.slice().sort((a, b) => E.POINTS[a.rank] - E.POINTS[b.rank] || (a.suit === trump) - (b.suit === trump) || pow(a) - pow(b))[0];
    if (E.POINTS[few.rank] < E.POINTS[out.rank]) return few.id;
  }
  return out.id;
}

// Self-raise window: the bot won the bid and may convert it once to 40/48/56. Lay the unseen cards
// out consistent with the auction and go to the highest tier its team collects in most layouts.
function chooseSelfRaise(view, P) {
  const high = view.bidding.high;
  if (!high || view.bidding.raised || !E.LEVELS.some((l) => l > high.value)) return { type: 'keep' };
  const q = P.simDeals ? simPoints(view, high.suit, P) : null;
  if (q === null) return { type: 'keep' };
  const level = simLevel(view, high.suit, P, high.value, q);
  return level ? { type: 'raise', value: level } : { type: 'keep' };
}

function decide(view, P = DEFAULT_PARAMS) {
  if (view.phase === 'bidding') {
    const a = chooseBid(view, P);
    if (P.levelSearch && a.type === 'pass') { const up = levelSearchBid(view, P); if (up) return { kind: 'bid', action: up }; }
    if (P.oppJackShow && a.type === 'pass') { const oj = oppJackBid(view, P); if (oj) return { kind: 'bid', action: oj }; }
    return { kind: 'bid', action: a };
  }
  if (view.phase === 'selfraise') return { kind: 'bid', action: chooseSelfRaise(view, P) };
  if (view.phase === 'playing') return { kind: 'play', cardId: choosePlay(view, P) };
  return null;
}

/** Build the view a bot sees, including the public list of played cards. */
function botView(state, seat) {
  const v = E.getView(state, seat);
  v.playedIds = state.played.map((p) => p.card.id);
  v.played = state.played;     // public: who played what, and in which trick
  return v;
}

const estimate = estimateFor;
// ntCount used for a bot whose team has a human (server.js); 2 = count + layout check
const NT_COUNT_WITH_HUMAN = 2;
// bots that search every suit and NT for 40/48/56 when a team mate is human (user, 2026-12-10)
const LEVEL_SEARCH_BOTS = new Set(['Jalaja', 'Keaton']);
const NT_PLAN = { ntPlanDeals: 0, ntPlanNodes: 2000 };   // planner off: level in self-play (2026-12-10)
module.exports = { blunder, netGuard, NT_PLAN, ntPlanLead, ntPlanFollow, partnerJackLead, LEVEL_SEARCH_BOTS, NT_COUNT_WITH_HUMAN, ntSureTricks, decide, botView, estimate, chooseBid, choosePlay, track, inferFacts, dealUnseen, simPoints, simRun, evAt, DEFAULT_PARAMS, STYLES, BOT_PERSONALITY, HUMAN_TUNED, HUMAN_TUNED_BOTS, SELF_PLAY_TUNED, paramsFor };
