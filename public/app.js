/* 56 — browser client. All rules are enforced on the server; this only renders and sends intents. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const SYM = { S: '♠', H: '♥', D: '♦', C: '♣', NT: 'NT' };
  // Text: T('English', args...) gives the player's language (lang.js); English is the source everywhere.
  const T = window.T, Lang = window.Lang;
  const named = (o) => new Proxy(o, { get: (t, k) => T(t[k]) });   // a table of words, read in the player's language
  // each bot's temperament and which ones bid with the human-tuned numbers (keep in step with BOT_PERSONALITY and HUMAN_TUNED_BOTS in src/bot.js)
  const BOT_CHAR = { Kuttan: 'aggressive', Ammini: 'defensive', Pappan: 'medium', Chinnu: 'aggressive', Unni: 'medium', Kunjamma: 'defensive', Navratilova: 'aggressive', Buffett: 'medium', Chamberlain: 'defensive', Eisenhower: 'medium', Jalaja: 'medium', Keaton: 'medium' };
  const BOT_TUNED = ['Kuttan', 'Ammini', 'Unni', 'Buffett', 'Eisenhower'];
  const BOT_NET = ['Jalaja', 'Keaton'];   // card play by a neural net (src/netplay.js); host's pick only
  const CHAR_NAME = named({ aggressive: 'Bold', medium: 'Steady', defensive: 'Careful' });
  const CHAR_TEXT = named({ aggressive: 'Bids often, fights for the contract and jumps to 40 when strong.', medium: 'Bids what the hand is worth and jumps only when it is sure.', defensive: 'Bids rarely and stays low, but usually makes what it bids.' });
  // the bots with their character: a list to read (lobby, table panel) or buttons to pick from (host, before the first deal)
  function botCards(pick, used = []) {
    return `<div class="bot-list">${Object.keys(BOT_CHAR).map((n) => {
      const c = BOT_CHAR[n];
      const kind = BOT_NET.includes(n) ? 'net' : BOT_TUNED.includes(n) ? 'human' : '';
      const how = kind === 'net' ? T('Plays its cards with a neural network that learned from millions of searched positions.') : kind === 'human' ? T('Bidding learned from human play.') : '';
      const inner = `<b>${esc(Lang.botName(n))}</b><span class="chr ${c}">${CHAR_NAME[c]}</span>${kind ? `<span class="chr ${kind}">${T(kind === 'net' ? 'Neural net' : 'Human-trained')}</span>` : ''}<span class="what">${CHAR_TEXT[c]}</span>${how ? `<span class="how">${how}</span>` : ''}`;
      return pick ? `<button class="bot-card ${kind}" data-pick="${n}" ${used.includes(n) ? 'disabled' : ''}>${inner}</button>` : `<div class="bot-card ${kind}">${inner}</div>`;
    }).join('')}</div>`;
  }
  function pickBot(seat) {
    const used = room.seats.filter((s) => s.seat !== seat && s.kind === 'bot' && s.picked).map((s) => s.name);
    openModal(`<h2>${T('Choose a bot for this seat')}</h2>
      ${room.botStyle && room.botStyle !== 'mixed' ? `<p class="sub">${T('The table is set to {0}: every bot plays that way, whatever its own character.', T(room.botStyle))}</p>` : ''}
      ${botCards(true, used)}
      <div class="row"><button class="btn" data-pick="">${T('Any bot')}</button><button class="btn ghost" data-close>${T('Cancel')}</button></div>`, true);
    $('modalBody').querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { closeModal(); socket.emit('setBot', { seat, on: true, name: b.dataset.pick || undefined }); }));
  }
  const SUIT_NAME = named({ S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs', NT: 'No trump' });
  const RED = new Set(['H', 'D']);
  // suit classes: 'red' for the two-colour deck, 'su-X' for the four-colour option (body.four in style.css)
  const sc = (s) => `${RED.has(s) ? 'red ' : ''}su-${s}`;
  const POINTS = { J: 3, 9: 2, A: 1, 10: 1, K: 0, Q: 0, 8: 0, 7: 0 };
  const TEAM_DEFAULT = named(['Team A', 'Team B']);
  const SEAT_POS = [[50, 93], [93, 69], [93, 27], [50, 7], [7, 27], [7, 69]];
  const SEAT_POS_NARROW = [[50, 95], [85, 69], [85, 29], [50, 5], [15, 29], [15, 69]];
  const TRICK_POS = [[50, 72], [69, 62], [69, 36], [50, 27], [31, 36], [31, 62]];
  const SEAT_POS8 = [[50, 93], [82, 86], [95, 50], [82, 14], [50, 7], [18, 14], [5, 50], [18, 86]];
  const SEAT_POS8_NARROW = [[50, 95], [82, 82], [86, 47], [82, 18], [50, 5], [18, 18], [14, 47], [18, 82]];   // the ends a little high, clear of the host's controls before the deal
  // 8 players on a phone whose bid panel squeezes the table to 360px or less: three rows (three across the top, one at
  // each end, three along the bottom) in place of the oval's five; style.css packs the seats to match
  const SEAT_POS8_SHORT = [[50, 86], [84, 86], [92, 50], [84, 14], [50, 14], [16, 14], [8, 50], [16, 86]];
  const TRICK_POS8 = [[50, 72], [65, 66], [71, 50], [65, 34], [50, 27], [35, 34], [29, 50], [35, 66]];
  const TRICK_POS8_NARROW = [[50, 72], [65, 66], [67, 50], [65, 34], [50, 27], [35, 34], [33, 50], [35, 66]];   // the ends' cards clear of a long name
  const narrow = () => window.matchMedia('(max-width: 700px)').matches;
  const shortArena = () => document.querySelector('.arena').getBoundingClientRect().height <= 360;
  window.addEventListener('resize', () => room && room.game !== undefined && render());

  const store = {
    get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
  };

  let room = null;
  let bidVal = 28;
  let bidKey = '';
  let chgVal = 29, chgKey = '';
  let lastPhaseKey = '';
  let chipHold = null;          // chip counts shown while the chips of a settled hand are still flying (see chipsFly)
  const chipsNow = (g, t) => (g ? (chipHold ? chipHold[t] : g.tables[t]) : (room && room.players === 8 ? 15 : 12));
  let chipPain = null;          // the paying team while its chips are being taken (its seats dim)
  // the team's chips beside its captain: a vertical pile, one disc per chip (up to 30: the 8-player table holds 30 chips); the first disc is the top one
  const towerHtml = (n) => '<i></i>'.repeat(Math.max(0, Math.min(n, 30)));
  const reviewSeen = new Set();   // review keys already shown (in the result box or a toast)
  const reviewBoxes = new Set();  // review keys whose result box has been opened
  const shedding = new Set();   // seats whose kunukku has just come off (see kunukkuSmash)
  let smashQueued = false;      // the hand-result screens will run the smash when they are done
  // End-of-hand chain (sweep -> chips -> trophy -> smash / kayaral -> result box). While it runs the mat, log and
  // chat keep quiet so they do not give the result away; Skip ends the whole chain, a tap ends one screen.
  let endSeq = false, skipChain = false, chainFinish = null;
  const holdChips = (payer, receiver, n, tables) => { chipHold = []; chipHold[payer] = tables[payer] + n; chipHold[receiver] = tables[receiver] - n; };
  function endChain() {
    endSeq = false; skipChain = false; chainFinish = null;
    $('skipBtn').classList.add('hidden');
    if (room && room.game) { renderCenter(room.game); renderRail(room.game); }
  }
  $('skipBtn').onclick = () => { skipChain = true; if (chainFinish) chainFinish(); };
  const socket = io({ transports: ['websocket', 'polling'] });

  // ------------------------------------------------------------ connection
  socket.on('connect', () => {
    socket.emit('hello', { token: store.get('g56token', ''), login: store.get('g56login', ''), avatar: store.get('g56avatar', '') });
    if (sharedLink() && !rpShared) socket.emit('sharedHand', { share: sharedLink() });   // opened from a shared hand's link
  });
  socket.on('token', (t) => {
    store.set('g56token', t);
    const code = new URLSearchParams(location.search).get('room');
    if (code) socket.emit('joinRoom', { code, name: myName() });
  });
  socket.on('errorMsg', (m) => toast(Lang.fromServer(m)));
  socket.on('room', (r) => {
    const prev = room;
    room = r;
    // seats that wore the kunukku a moment ago and no longer do: it stays drawn until the smash animation takes it
    if (prev && prev.code === r.code && r.game) r.seats.forEach((s, i) => { if (prev.seats[i] && prev.seats[i].kunukku && !s.kunukku) shedding.add(i); });
    if (location.search !== `?room=${r.code}`) history.replaceState(null, '', `?room=${r.code}`);
    show('table');
    render();
    autoPassStep();
    if (shedding.size && !smashQueued) kunukkuSmash();
    reviewArrived();
  });
  socket.on('disconnect', () => toast(T('Connection lost. Reconnecting…')));

  // ------------------------------------------------------------ lobby
  $('nameInput').value = store.get('g56name', '');
  // Registered players (name + PIN): the record follows them to any device; the name field then holds the account name.
  // Top of the lobby: "Sign in" (guest) or "✓ name · rating"; both open the account page (#account), a screen of its own.
  let account = null;
  let acctView = 'account';   // what the #account screen shows: the account page or the leaderboard
  // a rating as shown: "1042?" while it is provisional (fewer than 30 rated hands; src/accounts.js NEW_HANDS)
  const ratingText = (a) => `${a.rating}${a.provisional ? '?' : ''}`;
  function renderAccount() {
    const inp = $('nameInput');
    inp.readOnly = !!account;
    if (account) inp.value = account.name;
    else if (inp.value === inp.dataset.acct) inp.value = store.get('g56name', '');
    inp.dataset.acct = account ? account.name : '';
    $('acctBtn').innerHTML = account ? `✓ ${esc(account.name)} · <b>${ratingText(account)}</b>` : T('Sign in');
    $('acctBtn').classList.toggle('in', !!account);
    if (!$('account').classList.contains('hidden')) (acctView === 'board' ? renderBoard : acctView === 'friends' ? renderFriends : renderAccountPage)();
    renderBoardSide();
    askFollowing();
    recapButton();
    avatarButton();
  }
  // the account page's "How the rating works" (src/accounts.js handDelta: BASE 1000, step 24 then 12, weight 2 from 40)
  const RATING_HOW = [
    'Every registered player starts at 1000. Guests count as 1000 and have no rating of their own. Each named bot has a rating of its own, worked out the same way.',
    'It is an Elo rating for each player: after every finished hand, each registered player at the table gains if their team took the chips (the bid was made, or the defenders beat it) and loses if it paid them. A conceded hand is a loss for the team that conceded.',
    'How much depends on the two teams: each team counts as the average rating of its players. Beating a stronger team gains more; losing to a weaker team costs more.',
    'Two equal teams: in your first 30 hands the winners gain 12 points and the losers lose 12; after that 6. Bids of 40 and up count double. Doubles and redoubles add nothing.',
    'The method: change = step × weight × (result − expected), where step is 24 for your first 30 hands and 12 after, weight is 1 for a bid under 40 and 2 from 40, result is 1 for a win and 0 for a loss, and expected = 1 / (1 + 10^((their average − your average) / 400)).',
    'A void hand (the defenders hold no trump) changes nothing.',
    'Until you have played 30 hands your rating is shown with a ? (not settled yet) and you have no rank on the leaderboard.',
  ];
  function renderAccountPage() {
    const back = `<button type="button" class="btn small ghost acct-back" id="acctBack">← ${T('Back to the tables')}</button>`;
    if (!account) {
      $('accountPage').innerHTML = `${back}
        <h2 class="acct-title">${T('Sign in / Register')}</h2>
        <p class="lede">${T('Keep your record (rating, hands, matches) on any device.')}</p>
        <p class="hint">${T('No email needed. Pick a player name and a PIN of 4 to 8 digits. Use the same two on any phone or computer and your record follows you. Nobody else can sit under a registered name.')}</p>
        <p class="pin-warn">⚠ ${T('Use a PIN only for this game, never your ATM PIN or any other important PIN. PINs are stored scrambled, but a short PIN can still be worked out.')}</p>
        <label class="field"><span>${T('Player name')}</span><input id="acctName" maxlength="18" autocomplete="username" value="${esc($('nameInput').value.trim())}"></label>
        <label class="field"><span>${T('PIN (4 to 8 digits)')}</span><input id="acctPin" type="password" inputmode="numeric" maxlength="8" autocomplete="current-password"></label>
        <div class="acct-actions"><button type="button" class="btn primary" id="acctLogin">${T('Sign in')}</button><button type="button" class="btn" id="acctNew">${T('Register this name')}</button></div>`;
      const send = (ev) => socket.emit(ev, { name: $('acctName').value.trim(), pin: $('acctPin').value.trim() });
      $('acctLogin').onclick = () => send('login');
      $('acctNew').onclick = () => send('register');
      $('acctPin').addEventListener('keydown', (e) => { if (e.key === 'Enter') send('login'); });
    } else {
      const a = account, tile = (n, label, sub = '') => `<div class="acct-tile"><b>${n}</b><span>${label}</span>${sub ? `<em>${sub}</em>` : ''}</div>`;
      $('accountPage').innerHTML = `${back}
        <h2 class="acct-title"><button type="button" class="avwrap" data-av="pick" title="${T('Change picture')}">${avHtml(a, 'big')}</button> ✓ ${esc(a.name)}</h2>
        <p class="acct-links"><button type="button" class="btn small" data-av="pick">${T('Change picture')}</button> <button type="button" class="btn small" data-prof="${a.id}">${T('My profile')}</button></p>
        <div class="acct-stats">${tile(ratingText(a), T('Rating'))}${tile(a.hands, T('Hands'), T('won {0}', a.hands_won))}${tile(a.bids, T('Bids'), T('made {0}', a.bids_made))}${tile(a.matches, T('Matches'), T('won {0}', a.matches_won))}</div>
        <details class="rules"><summary>${T('How the rating works')}</summary><ul>${RATING_HOW.map((x) => `<li>${T(x)}</li>`).join('')}</ul></details>
        <div class="acct-actions"><button type="button" class="btn primary" id="replayBtn">${T('Replay my hands')}</button><button type="button" class="btn" id="coachBtn">${T('What went wrong')}</button><button type="button" class="btn ghost" id="signOutBtn">${T('Sign out')}</button></div>`;
      $('replayBtn').onclick = () => socket.emit('myHands');
      $('coachBtn').onclick = () => socket.emit('coachNote');
      $('signOutBtn').onclick = () => { socket.emit('logout'); store.set('g56login', ''); leaveAccount(); };
    }
    $('acctBack').onclick = leaveAccount;
  }
  let acctPushed = false;    // the page added its own history entry, so Back (browser or button) returns to the lobby
  function openAccount() {
    acctView = 'account';
    if (location.hash !== '#account') { history.pushState(null, '', '#account'); acctPushed = true; }
    show('account');
    renderAccountPage();
    const f = $('acctName') && ($('acctName').value ? $('acctPin') : $('acctName'));
    if (f) f.focus();
  }
  function leaveAccount() {
    if (acctPushed) history.back();
    else { history.replaceState(null, '', location.pathname + location.search); show('lobby'); }
  }
  // Leaderboard (#leaderboard): players with 30+ rated hands ranked by rating; below them the new players,
  // whose rating carries a "?" and no rank. "Active" = seen in the last 30 days (the default view).
  let board = null, boardActive = true, boardBots = false;   // boardBots: the bots are listed too (off = people only, the default)
  function renderBoard() {
    const back = `<button type="button" class="btn small ghost acct-back" id="acctBack">← ${T('Back to the tables')}</button>`;
    const head = `${back}<h2 class="acct-title">${T('Leaderboard')}</h2>`;
    if (!board) { $('accountPage').innerHTML = `${head}<p class="hint">${T('Loading…')}</p>`; $('acctBack').onclick = leaveAccount; return; }
    const keep = (r) => (boardBots || !r.bot) && (!boardActive || r.active || (account && r.id === account.id));
    const pct = (r) => (r.hands ? Math.round(100 * r.hands_won / r.hands) : 0);
    const rows = (list, prov) => list.map((r, i) => `<tr${account && r.id === account.id ? ' class="me"' : ''}><td class="rk">${prov ? '' : i + 1}</td><td class="nm"><button type="button" class="namebtn" data-prof="${r.id}">${avHtml(r)}${esc(r.name)}</button>${r.bot ? ` <span class="botword">${T('Bot')}</span>` : ''}</td><td class="rt">${r.rating}${prov ? '?' : ''}</td><td>${r.hands}</td><td>${pct(r)}%</td>${folCell(r.id, r.bot)}</tr>`).join('');
    const table = (list, prov) => `<table class="board"><thead><tr><th class="rk">${prov ? '' : '#'}</th><th class="nm">${T('Player')}</th><th class="rt">${T('Rating')}</th><th>${T('Hands')}</th><th>${T('Won')}</th>${followsOn && account ? '<th></th>' : ''}</tr></thead><tbody>${rows(list, prov)}</tbody></table>`;
    const ranked = board.ranked.filter(keep), fresh = board.fresh.filter(keep);
    const mine = account ? ranked.findIndex((r) => r.id === account.id) : -1;
    const myLine = !account ? '' : mine >= 0 ? T('You are #{0} of {1}.', mine + 1, ranked.length)
      : account.hands < board.minHands ? T('You have played {0} of the {1} hands needed for a rank.', account.hands, board.minHands) : '';
    $('accountPage').innerHTML = `${head}
      <div class="board-filter"><button type="button" class="btn small${boardActive ? ' primary' : ''}" id="boardAct">${T('Active (last {0} days)', board.activeDays)}</button><button type="button" class="btn small${boardActive ? '' : ' primary'}" id="boardAll">${T('Everyone')}</button><span class="board-gap"></span><button type="button" class="btn small${boardBots ? '' : ' primary'}" id="boardPpl">${T('Players')}</button><button type="button" class="btn small${boardBots ? ' primary' : ''}" id="boardBots">${T('With bots')}</button></div>
      ${myLine ? `<p class="board-me">${myLine}</p>` : ''}
      ${ranked.length ? table(ranked, false) : `<p class="hint">${T('No ranked players yet. A player gets a rank after {0} rated hands.', board.minHands)}</p>`}
      ${fresh.length ? `<h3 class="board-sub">${T('New players')}</h3><p class="hint">${T('A rating with a ? is not settled yet: fewer than {0} hands played. These players get a rank after {0} hands.', board.minHands)}</p>${table(fresh, true)}` : ''}`;
    $('acctBack').onclick = leaveAccount;
    $('boardAct').onclick = () => { boardActive = true; renderBoard(); };
    $('boardAll').onclick = () => { boardActive = false; renderBoard(); };
    $('boardPpl').onclick = () => { boardBots = false; renderBoard(); };
    $('boardBots').onclick = () => { boardBots = true; renderBoard(); };
  }
  // The same list beside the lobby on wide screens (style.css shows #lobbyBoard from 1000px): the top 10 active
  // ranked players, the signed-in player's own place, and a way into the full page.
  let boardAskedAt = 0;
  function askBoard() {
    if (Date.now() - boardAskedAt < 30000 || !window.matchMedia('(min-width: 1000px)').matches) return;
    boardAskedAt = Date.now();
    socket.emit('leaderboard');
  }
  function renderBoardSide() {
    const el = $('lobbyBoard');
    if (!board) { el.innerHTML = ''; return; }
    const ranked = board.ranked.filter((r) => (boardBots || !r.bot) && (r.active || (account && r.id === account.id))), top = ranked.slice(0, 10);
    const pct = (r) => (r.hands ? Math.round(100 * r.hands_won / r.hands) : 0);
    const mine = account ? ranked.findIndex((r) => r.id === account.id) : -1;
    const row = (r, i) => `<tr${account && r.id === account.id ? ' class="me"' : ''}><td class="rk">${i + 1}</td><td class="nm"><button type="button" class="namebtn" data-prof="${r.id}">${avHtml(r)}${esc(r.name)}</button>${r.bot ? ` <span class="botword">${T('Bot')}</span>` : ''}</td><td class="rt">${r.rating}</td><td class="num">${r.hands}</td><td class="num">${pct(r)}%</td></tr>`;
    const myLine = !account ? T('Sign in to get a rating and a place here.') : mine >= 0 ? T('You are #{0} of {1}.', mine + 1, ranked.length)
      : account.hands < board.minHands ? T('You have played {0} of the {1} hands needed for a rank.', account.hands, board.minHands) : '';
    const fresh = board.fresh.filter((r) => r.active && (boardBots || !r.bot)).length;
    el.innerHTML = `<h2>${T('Leaderboard')}</h2>
      <div class="board-filter side"><button type="button" class="btn small${boardBots ? '' : ' primary'}" id="sidePpl">${T('Players')}</button><button type="button" class="btn small${boardBots ? ' primary' : ''}" id="sideBots">${T('With bots')}</button></div>
      ${top.length ? `<table class="board"><thead><tr><th class="rk">#</th><th class="nm">${T('Player')}</th><th class="rt">${T('Rating')}</th><th class="num">${T('Hands')}</th><th class="num">${T('Won')}</th></tr></thead><tbody>${top.map(row).join('')}${mine >= 10 ? row(ranked[mine], mine) : ''}</tbody></table>` : `<p class="hint">${T('No ranked players yet. A player gets a rank after {0} rated hands.', board.minHands)}</p>`}
      ${myLine ? `<p class="side-note">${myLine}</p>` : ''}
      ${fresh ? `<p class="hint">${T('{0} new players are not ranked yet (rating shown with a ?).', fresh)}</p>` : ''}
      <button type="button" class="btn small" id="sideBoardBtn">${T('Full leaderboard')}</button>${sideFriends()}`;
    $('sideBoardBtn').onclick = openBoard;
    $('sidePpl').onclick = () => { boardBots = false; renderBoardSide(); };
    $('sideBots').onclick = () => { boardBots = true; renderBoardSide(); };
  }

  // ---- Follows (src/follows.js; as on lichess: follow anyone, no approval; friends when both follow).
  // Signed-in players only. The lobby shows who is online and where, with Join / Watch; a private table
  // shows its code only to a friend. `followsOn`: the server has a store for it (else nothing is shown).
  let followsOn = false, follow = null, found = null, findText = '', folAskedFor = null;
  const iFollow = (id) => !!(follow && follow.list.some((p) => p.id === id));
  function askFollowing() {
    const id = account ? account.id : null;
    if (!followsOn || id === folAskedFor) return;
    folAskedFor = id; follow = null;
    if (id) socket.emit('following');
  }
  const whereText = (p) => (!p.online ? T('Offline') : p.where === 'lobby' ? T('In the lobby')
    : `${p.where === 'public' ? T('At the {0}-player table', p.players) : T('At a private table')}, ${T(!p.seated ? 'watching' : p.playing ? 'playing' : 'waiting to start')}`);
  const folBtn = (id, on) => `<button type="button" class="btn small${on ? '' : ' primary'}" data-fol="set" data-id="${id}" data-on="${on ? '' : '1'}">${T(on ? 'Unfollow' : 'Follow')}</button>`;
  const folCell = (id, bot) => (!followsOn || !account ? '' : `<td class="fc">${id === account.id || bot ? '' : folBtn(id, iFollow(id))}</td>`);
  const goBtns = (p) => (!p.online || !p.code ? '' : `${p.free && p.seated ? `<button type="button" class="btn small primary" data-fol="join" data-code="${esc(p.code)}">${T('Join')}</button>` : ''}<button type="button" class="btn small" data-fol="watch" data-code="${esc(p.code)}">${T('Watch')}</button>`);
  const folRow = (p, full) => `<div class="fol-row${p.online ? ' on' : ''}"><span class="dot" aria-hidden="true"></span>
      <span class="who"><b><button type="button" class="namebtn" data-prof="${p.id}">${avHtml(p)}${esc(p.name)}</button></b>${p.friend ? ` <em>${T('Friend')}</em>` : ''}${full ? ` <i>${p.rating}${p.provisional ? '?' : ''}</i>` : ''}<small>${whereText(p)}</small></span>
      <span class="acts">${goBtns(p)}${full ? folBtn(p.id, true) : ''}</span></div>`;
  function sideFriends() {
    if (!followsOn || !account || !follow) return '';
    const on = follow.list.filter((p) => p.online);
    return `<div class="side-friends"><h2>${T('Online now')}</h2>
      ${on.length ? on.slice(0, 8).map((p) => folRow(p, false)).join('') : `<p class="hint">${T(follow.list.length ? 'Nobody you follow is online.' : 'Follow players to see here when they are online.')}</p>`}
      <button type="button" class="btn small" data-fol="open">${T('Friends')}</button></div>`;
  }
  function renderFound() {
    const el = $('findOut');
    if (!el) return;
    el.innerHTML = !found || findText.trim().length < 2 ? '' : !found.list.length ? `<p class="hint">${T('No player by that name.')}</p>`
      : found.list.map((p) => `<div class="fol-row"><span class="who"><b><button type="button" class="namebtn" data-prof="${p.id}">${avHtml(p)}${esc(p.name)}</button></b>${p.followsMe ? ` <em>${T('Follows you')}</em>` : ''} <i>${p.rating}${p.provisional ? '?' : ''}</i></span><span class="acts">${folBtn(p.id, p.following)}</span></div>`).join('');
  }
  function renderFollowing() {
    const el = $('folOut');
    if (!el) return;
    el.innerHTML = !follow ? `<p class="hint">${T('Loading…')}</p>` : `${follow.list.length ? follow.list.map((p) => folRow(p, true)).join('')
      : `<p class="hint">${T('You do not follow anyone yet. Find a player above, or follow from the leaderboard.')}</p>`}
      ${follow.followers ? `<p class="hint">${follow.followers === 1 ? T('1 player follows you.') : T('{0} players follow you.', follow.followers)}</p>` : ''}`;
  }
  // the page (#friends, inside the account screen): the search box is drawn once, the two lists under it are refreshed
  function renderFriends() {
    const back = `<button type="button" class="btn small ghost acct-back" id="acctBack">← ${T('Back to the tables')}</button><h2 class="acct-title">${T('Friends')}</h2>`;
    if (!account) {
      $('accountPage').innerHTML = `<div class="friends-page">${back}<p class="hint">${T('Sign in to follow players and see when they are online.')}</p><button type="button" class="btn primary" id="folSignIn">${T('Sign in')}</button></div>`;
      $('folSignIn').onclick = openAccount;
    } else {
      $('accountPage').innerHTML = `<div class="friends-page">${back}
        <p class="hint">${T('Follow a player to see when they are online and join or watch their table. When you both follow each other you are friends, and friends can also find each other at private tables.')}</p>
        <label class="field"><span>${T('Find a player')}</span><input id="findInput" maxlength="18" autocomplete="off" placeholder="${T('Type a name')}" value="${esc(findText)}"></label>
        <div id="findOut"></div><h3 class="board-sub">${T('Following')}</h3><div id="folOut"></div></div>`;
      $('findInput').oninput = (e) => {
        findText = e.target.value;
        clearTimeout(renderFriends.t);
        if (findText.trim().length < 2) { found = null; renderFound(); return; }
        renderFriends.t = setTimeout(() => socket.emit('findPlayers', { q: findText.trim() }), 300);
      };
      renderFound(); renderFollowing();
    }
    $('acctBack').onclick = leaveAccount;
  }
  function openFriends() {
    acctView = 'friends';
    if (location.hash !== '#friends') { history.pushState(null, '', '#friends'); acctPushed = true; }
    show('account');
    renderFriends();
    if (account && followsOn) socket.emit('following');
  }
  socket.on('follows', (on) => { followsOn = !!on; folAskedFor = null; $('friendsBtn').classList.toggle('hidden', !followsOn); askFollowing(); renderBoardSide(); });
  socket.on('following', (f) => {
    if (follow && f) f.list.filter((p) => p.online && follow.list.some((q) => q.id === p.id && !q.online)).forEach((p) => toast(T('{0} is online', p.name), 3500));
    follow = f;
    renderBoardSide(); renderFollowing();
    if (acctView === 'board' && !$('account').classList.contains('hidden')) renderBoard();
  });
  socket.on('players', (p) => { if (p && p.q === findText.trim()) { found = p; renderFound(); } });
  socket.on('followed', ({ id, on }) => { if (found) found.list.forEach((p) => { if (p.id === id) p.following = on; }); renderFound(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fol]');
    if (!b) return;
    const { fol, id, on, code } = b.dataset;
    if ((fol === 'watch' || fol === 'join') && $('modal').dataset.kind === 'profile') closeModal();
    if (fol === 'open') openFriends();
    else if (fol === 'set') socket.emit('follow', { id: Number(id), on: !!on });
    else if (fol === 'watch') socket.emit('joinRoom', { code, name: myName(), watch: true });
    else if (fol === 'join' && needName()) pickTeam(T('Table {0}', code), (team) => socket.emit('joinRoom', { code, name: myName(), team }));
  });
  $('friendsBtn').onclick = openFriends;

  // ---- Profile card: tap a registered player's name (leaderboard, friends, search, the tick on a seat).
  // The record comes from the server (accounts.profile); the title, spirit card, bidding style and badges
  // are worked out here from that record, for fun.
  const TITLES = [[1250, 'Thampuran', 'Lord of the table'], [1150, 'Ashaan', 'Master'], [1050, 'Vidagdhan', 'Sharp hand'], [950, 'Kalikkaran', 'Player'], [0, 'Kunukku collector', 'Wears the earrings with pride']];
  const SPIRIT = { J: 'Leads from the front.', 9: 'Quiet, and worth more than it looks.', A: 'Turns up when it matters.', 10: 'Carries the points home.', K: 'Looks grand, takes little.', Q: 'Keeps everyone guessing.' };
  const pct100 = (a, b) => (b ? Math.round(100 * a / b) : 0);
  function profileHtml(p) {
    const mine = account && account.id === p.id, bidRate = pct100(p.bids, p.hands), made = pct100(p.bids_made, p.bids), won = pct100(p.hands_won, p.hands), mwon = pct100(p.matches_won, p.matches);
    const title = p.hands < p.minHands ? ['Puthumukham', 'New face'] : TITLES.find((t) => p.rating >= t[0]).slice(1);
    const ranks = Object.keys(SPIRIT), suits = ['S', 'H', 'D', 'C'], sign = { S: '♠', H: '♥', D: '♦', C: '♣' };
    const r = ranks[(p.id * 7 + 3) % 6], su = suits[(p.id * 5 + 1) % 4];
    const style = p.hands < 10 ? '' : bidRate < 12 ? 'Waits for the perfect hand' : bidRate < 22 ? 'Picks the moment' : bidRate < 32 ? 'Likes to call' : 'Calls on anything';
    const badges = [
      [p.hands >= 1000, '🏔️', 'Thousand hands'], [p.hands >= 500 && p.hands < 1000, '🏃', '500 hands'], [p.hands >= 100 && p.hands < 500, '💯', '100 hands'],
      [p.bids >= 20 && made >= 75, '🎯', 'Sure shot: makes 3 of every 4 contracts'], [p.matches >= 5 && mwon >= 60, '🏆', 'Closer: wins most matches'],
      [p.hands >= 50 && won >= 55, '🔥', 'Hot hand: wins more hands than most'], [p.hands >= 30 && bidRate >= 35, '🦁', 'Daredevil: calls on one hand in three'],
      [p.hands >= 30 && bidRate < 10, '🐢', 'Patient: rarely calls'], [p.rank === 1, '👑', 'Top of the leaderboard']
    ].filter((b) => b[0]);
    const tile = (v, k) => `<div class="pf-tile"><b>${v}</b><span>${T(k)}</span></div>`;
    const diff = account && !mine && !p.provisional && !account.provisional ? p.rating - account.rating : null;
    const pr = p.presence;
    return `<div class="pf">
      <div class="pf-head">${mine ? `<button type="button" class="avwrap" data-av="pick" title="${T('Change picture')}">${avHtml(p, 'huge')}</button>` : avHtml(p, 'huge')}
        <div><h3>${esc(p.name)}${mine ? ` <em>(${T('you')})</em>` : ''}</h3><p class="pf-title">${p.bot ? `${T('Bot')} · ` : ''}${T(title[0])} · ${T(title[1])}</p>
        ${p.since && !p.bot ? `<p class="pf-sub">${T('Playing since {0}', new Date(p.since).toLocaleDateString(document.documentElement.lang === 'ml' ? 'ml-IN' : 'en-GB', { month: 'long', year: 'numeric' }))}</p>` : ''}</div></div>
      <div class="pf-tiles">${tile(`${p.rating}${p.provisional ? '?' : ''}`, 'Rating')}${tile(p.rank ? `#${p.rank}` : '–', 'Rank')}${tile(p.hands, 'Hands')}${tile(`${won}%`, 'Hands won')}${tile(p.bids ? `${made}%` : '–', 'Contracts made')}${tile(p.matches ? `${p.matches_won}/${p.matches}` : '–', 'Matches won')}</div>
      ${p.provisional ? `<p class="pf-sub">${T('{0} more hands for a settled rating and a rank.', p.minHands - p.hands)}</p>` : ''}
      ${diff === null ? '' : `<p class="pf-sub">${diff === 0 ? T('Level with you on rating.') : diff > 0 ? T('{0} rating points above you.', diff) : T('{0} rating points below you.', -diff)}</p>`}
      <p class="pf-h">${T('Spirit card')}: <b class="${su === 'H' || su === 'D' ? 'red' : ''}">${r}${sign[su]}</b> ${T(SPIRIT[r])}</p>
      ${style ? `<p class="pf-h">${T('Bidding style')}: ${T(style)}</p><div class="pf-meter" title="${bidRate}%"><i style="left:${Math.min(96, bidRate * 2.2)}%"></i></div><div class="pf-ends"><span>${T('Cautious')}</span><span>${T('Daring')}</span></div>` : ''}
      <p class="pf-h">${T('Badges')}</p>
      ${badges.length ? `<ul class="pf-badges">${badges.map((b) => `<li><span>${b[1]}</span>${T(b[2])}</li>`).join('')}</ul>` : `<p class="pf-sub">${T('No badges yet. They come with hands played.')}</p>`}
      ${pr ? `<p class="pf-sub"><span class="pf-dot${pr.online ? ' on' : ''}"></span>${whereText(pr)}</p>` : ''}
      <div class="row pf-acts">${p.canFollow ? `${p.followsMe ? `<em class="pf-fm">${T(p.following ? 'Friend' : 'Follows you')}</em>` : ''}${pr ? goBtns(pr) : ''}${folBtn(p.id, p.following)}` : ''}
        ${!account && followsOn && !p.bot ? `<em class="pf-fm">${T('Sign in to follow players.')}</em>` : ''}${mine ? `<button type="button" class="btn" data-av="pick">${T('Change picture')}</button>` : ''}${throwBtn(profSeat, p.id)}<button type="button" class="btn" data-close>${T('Close')}</button></div></div>`;
  }
  // ---- The year's recap (src/recap.js): a run of cards for the signed-in player, opened from the lobby button.
  // Shown until the end of January after the year. The numbers come from the server; the wording is here.
  const RECAP_UNTIL = Date.parse('2027-02-01');
  let recap = null, recapAt = 0;
  const recapSeenKey = () => `g56recap26:${account ? account.id : 0}`;
  function recapButton() {
    const on = !!account && Date.now() < RECAP_UNTIL;
    $('recapBtn').classList.toggle('hidden', !on);
    $('recapBtn').classList.toggle('fresh', on && !store.get(recapSeenKey(), ''));
  }
  const dayText = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(document.documentElement.lang === 'ml' ? 'ml-IN' : 'en-GB', { day: 'numeric', month: 'long' });
  function recapSlides(r) {
    const pc = (a, b) => (b ? Math.round(100 * a / b) : 0), won = pc(r.won, r.hands), made = pc(r.made, r.called), rate = pc(r.called, r.hands);
    const who = (e) => `<b>${esc(e.bot ? Lang.botName(e.name) : e.name)}</b>`;
    if (r.hands < 5) return [{ big: r.hands, label: T('hands played in {0}', r.year), lines: [T('Your recap fills up as you play. Come back after a few more hands.')] }];
    // local hour: the server counts by UTC hour
    const shift = Math.round(-new Date().getTimezoneOffset() / 60), hours = r.hours.map((_, i) => r.hours[((i - shift) % 24 + 24) % 24]);
    const peak = hours.indexOf(Math.max(...hours)), clock = `${peak % 12 || 12} ${peak < 12 ? 'am' : 'pm'}`;
    const owl = peak >= 22 || peak < 5 ? 'Night owl' : peak < 10 ? 'Early bird' : peak < 15 ? 'Lunch-break player' : peak < 18 ? 'Afternoon regular' : 'Evening regular';
    const persona = rate >= 30 && made >= 65 ? ['The Captain', 'Calls often, and delivers.'] : rate >= 30 ? ['The Gambler', 'Never met a hand not worth a call.']
      : r.called >= 5 && made >= 75 ? ['The Sniper', 'Calls rarely. Misses almost never.'] : rate < 12 && won >= 50 ? ['The Silent Partner', 'Says little, wins a lot.']
        : won >= 55 ? ['The Closer', 'Somehow the chips end up on your side.'] : ['The Regular', 'Always at the table, come rain or shine.'];
    const title = r.provisional ? ['Puthumukham', 'New face'] : TITLES.find((t) => r.rating >= t[0]).slice(1);
    const red = r.suit === 'H' || r.suit === 'D', bigRed = r.big && (r.big.suit === 'H' || r.big.suit === 'D');
    return [
      { kicker: T('{0} recap', r.year), title: T('{0}, here is your year at the 56 table', esc(r.name)), lines: [T('It began with your first hand on {0}.', dayText(r.first))] },
      { big: r.hands, label: T('hands played'), lines: [T('On {0} different days.', r.days), T('Your busiest day was {0}: {1} hands.', dayText(r.busiest.day), r.busiest.hands),
        r.eight ? T('{0} at the 6-player table, {1} at the 8-player table.', r.six, r.eight) : ''] },
      { big: `${won}%`, label: T('of your hands won'), lines: [T('Longest winning run: {0} hands in a row.', r.streak),
        r.chips === 0 ? T('Chips won and lost: dead level.') : r.chips > 0 ? T('You came out {0} chips ahead.', r.chips) : T('You came out {0} chips behind. Next year.', -r.chips)] },
      r.called ? { big: `<span class="${red ? 'red' : ''}">${SYM[r.suit] || ''}</span>`, label: T('Favourite trump: {0}', T(SUIT_NAME[r.suit] || r.suit)),
        lines: [T('You called {0} contracts and made {1} ({2}%).', r.called, r.made, made),
          r.big ? T('Your biggest: {0} made on {1}.', `<b class="${bigRed ? 'red' : ''}">${r.big.value} ${SYM[r.big.suit]}</b>`, dayText(r.big.at)) : '',
          r.defended ? T('In defence you brought down {0} of {1} contracts.', r.beaten, r.defended) : ''] }
        : { big: '🤫', label: T('Not one contract called'), lines: [T('You let the others do the calling this year.'), r.defended ? T('In defence you brought down {0} of {1} contracts.', r.beaten, r.defended) : ''] },
      { kicker: T('Your people'), title: r.partner ? T('Most hands with {0}', who(r.partner)) : T('A year among the bots'), lines: [
        r.partner ? T('{0} hands on the same side.', r.partner.hands) : '',
        r.bestMate ? T('Luckiest partner: {0}. Together you won {1}%.', who(r.bestMate), pc(r.bestMate.won, r.bestMate.hands)) : '',
        r.rival ? T('Toughest opponent: {0}, who beat you {1} times.', who(r.rival), r.rival.hands - r.rival.won) : '',
        r.humans ? T('You shared a table with {0} players.', r.humans) : ''] },
      { big: clock, label: T(owl), lines: [T('That is when you play the most.')] },
      { kicker: `${T(persona[0])}`, big: `${r.rating}${r.provisional ? '?' : ''}`, label: T('Rating'), lines: [T(persona[1]),
        r.rank ? T('Rank #{0} of {1}.', r.rank, r.ranked) : '', `${T(title[0])} · ${T(title[1])}`], last: true,
        share: `56 · ${r.year}: ${r.hands} ${T('hands played')}, ${won}% ${T('of your hands won')}, ${T('Rating')} ${r.rating}. ${T(persona[0])}. play56.in` }
    ];
  }
  function showRecap(i) {
    const slides = recapSlides(recap), n = slides.length; recapAt = Math.max(0, Math.min(n - 1, i));
    const sl = slides[recapAt];
    $('recap').innerHTML = `<div class="rc-card">
      <div class="rc-bars">${slides.map((_, j) => `<i class="${j <= recapAt ? 'on' : ''}"></i>`).join('')}</div>
      <button type="button" class="rc-x" data-rc="close" aria-label="${T('Close')}">✕</button>
      <div class="rc-body">${sl.kicker ? `<p class="rc-kicker">${sl.kicker}</p>` : ''}${sl.title ? `<h2>${sl.title}</h2>` : ''}
        ${sl.big !== undefined ? `<div class="rc-big">${sl.big}</div>` : ''}${sl.label ? `<p class="rc-label">${sl.label}</p>` : ''}
        ${sl.lines.filter(Boolean).map((l, j) => `<p class="rc-line" style="animation-delay:${.25 + j * .18}s">${l}</p>`).join('')}</div>
      <div class="rc-foot">${recapAt ? `<button type="button" class="rc-btn ghost" data-rc="back">← ${T('Back')}</button>` : '<span></span>'}
        ${sl.last || n === 1 ? `${sl.share ? `<button type="button" class="rc-btn ghost" data-rc="copy">${T('Copy my recap')}</button>` : ''}<button type="button" class="rc-btn" data-rc="close">${T('Done')}</button>`
          : `<button type="button" class="rc-btn" data-rc="next">${T('Next')} →</button>`}</div>
      <p class="rc-mark">play56.in · ${recap.year}</p></div>`;
    $('recap').dataset.share = sl.share || '';
  }
  function closeRecap() { $('recap').classList.add('hidden'); $('recap').innerHTML = ''; }
  function openRecap() {
    store.set(recapSeenKey(), '1'); recapButton();
    $('recap').classList.remove('hidden');
    $('recap').innerHTML = `<div class="rc-card"><div class="rc-body"><p class="rc-label">${T('Loading…')}</p></div></div>`;
    socket.emit('recap');
  }
  socket.on('recap', (r) => { if (!r || $('recap').classList.contains('hidden')) return; recap = r; showRecap(0); });
  $('recapBtn').onclick = openRecap;
  $('recap').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rc]');
    if (!b) { if (e.target === $('recap')) closeRecap(); return; }
    if (b.dataset.rc === 'close') closeRecap();
    else if (b.dataset.rc === 'next') showRecap(recapAt + 1);
    else if (b.dataset.rc === 'back') showRecap(recapAt - 1);
    else if (b.dataset.rc === 'copy') {
      const done = () => { b.textContent = T('Copied'); };
      try { navigator.clipboard.writeText($('recap').dataset.share).then(done, () => toast($('recap').dataset.share, 6000)); } catch (err) { toast($('recap').dataset.share, 6000); }
    }
  });
  document.addEventListener('keydown', (e) => {
    if ($('recap').classList.contains('hidden') || !recap) return;
    if (e.key === 'Escape') closeRecap(); else if (e.key === 'ArrowRight') showRecap(recapAt + 1); else if (e.key === 'ArrowLeft') showRecap(recapAt - 1);
  });
  socket.on('errorMsg', () => { if (!$('recap').classList.contains('hidden') && !recap) closeRecap(); });

  let profOpen = null, profSeat = null;   // profSeat: the card was opened from this seat at the table (it then offers "Throw something")
  const throwBtn = (seat, pid) => (seat === null || !room || !room.reactions || room.mySeat === null || !room.seats[seat] || room.seats[seat].kind === 'empty' || (pid !== undefined && (room.seats[seat].pid || room.seats[seat].botId) !== pid) ? ''
    : `<button type="button" class="btn" data-throwat="${seat}">${T(seat === room.mySeat ? 'Show a sticker' : 'Throw something')}</button>`);
  socket.on('profile', (p) => { if (!p) return; profOpen = p.id; openModal(profileHtml(p), true, 'profile'); });

  // ---- Pictures (public/avatars.js): everyone has one. The default is the name's first letter on a colour
  // worked out from the name; a player, guest or registered, may pick one of the built-in pictures instead.
  // A guest's choice lives in this browser (g56avatar) and goes with their seat; a registered player's is
  // kept on the account.
  const avColour = (name) => { let h = 0; for (const ch of String(name || '?')) h = (h * 31 + ch.codePointAt(0)) % 360; return `hsl(${h} 38% 36%)`; };
  function avHtml(o, size = '') {
    const a = o && o.avatar && AVATARS.byId[o.avatar], bot = o && o.kind === 'bot';
    const sign = a ? a.sign : bot ? '🤖' : esc([...String((o && o.name) || '?').trim()][0] || '?').toUpperCase();
    return `<span class="av ${size}${a || bot ? ' pic' : ''}" style="background:${a ? a.bg : bot ? '#3D4652' : avColour(o && o.name)}" aria-hidden="true">${sign}</span>`;
  }
  const myAvatar = () => (account ? account.avatar || '' : store.get('g56avatar', ''));
  function avatarButton() { $('avBtn').innerHTML = avHtml({ avatar: myAvatar(), name: account ? account.name : $('nameInput').value }, 'mid'); }
  function pickAvatar() {
    const cur = myAvatar(), nm = account ? account.name : $('nameInput').value;
    openModal(`<h2>${T('Choose your picture')}</h2><p class="sub">${T('It shows on your seat, on the leaderboard and on your profile.')}</p>
      <div class="av-grid"><button type="button" class="av-opt${cur ? '' : ' on'}" data-av="">${avHtml({ name: nm }, 'big')}<span>${T('My initial')}</span></button>
      ${AVATARS.list.map((a) => `<button type="button" class="av-opt${cur === a.id ? ' on' : ''}" data-av="${a.id}">${avHtml({ avatar: a.id }, 'big')}</button>`).join('')}</div>
      <div class="row"><button type="button" class="btn" data-close>${T('Close')}</button></div>`, true, 'avatar');
  }
  socket.on('avatar', (id) => { store.set('g56avatar', id || ''); avatarButton(); });
  $('avBtn').onclick = pickAvatar;
  $('nameInput').addEventListener('input', avatarButton);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-av]');
    if (!b) return;
    if (b.dataset.av === 'pick') return pickAvatar();
    socket.emit('avatar', { id: b.dataset.av });
    store.set('g56avatar', b.dataset.av);
    closeModal(); avatarButton();
  });

  // ---- A seat's card: tap a name or picture at the table. A registered player's is their profile; a guest
  // and a bot get a short card of their own. From a seat the card also offers the throw panel.
  function seatCard(i) {
    const s = room && room.seats[i];
    if (!s || s.kind === 'empty') return;
    profSeat = i;
    if (s.pid || s.botId) return socket.emit('profile', { id: s.pid || s.botId });
    const bot = s.kind === 'bot', char = bot && BOT_CHAR[s.name];
    openModal(`<div class="pf"><div class="pf-head">${avHtml(s, 'huge')}<div><h3>${esc(nameOf(i))}${i === room.mySeat ? ` <em>(${T('you')})</em>` : ''}</h3>
        <p class="pf-title">${bot ? `${T('Bot')}${char && CHAR_NAME[char] ? ` · ${CHAR_NAME[char]}` : ''}` : T('Guest')}</p></div></div>
      <p class="pf-sub">${bot ? T('A bot has no record or rating. Meet them all on the home page.') : T('A guest has no record or rating. Sign in from the home page to get a profile, a rating and a place on the leaderboard.')}</p>
      <div class="row pf-acts">${!bot && i === room.mySeat ? `<button type="button" class="btn" data-av="pick">${T('Change picture')}</button>` : ''}${throwBtn(i)}<button type="button" class="btn" data-close>${T('Close')}</button></div></div>`, true, 'profile');
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-throwat]'), b = e.target.closest('[data-seatcard]');
    if (t) { closeModal(); openReactPanel(Number(t.dataset.throwat)); return; }
    if (!b) return;
    const kind = $('modal').dataset.kind, busy = !$('modal').classList.contains('hidden') && kind !== 'profile' && kind !== 'avatar';   // a game pop-up is up: leave it
    if (!busy) seatCard(Number(b.dataset.seatcard));
  });
  socket.on('followed', ({ id }) => { if (profOpen === id && $('modal').dataset.kind === 'profile' && !$('modal').classList.contains('hidden')) socket.emit('profile', { id }); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-prof]');
    if (!b) return;
    const busy = !$('modal').classList.contains('hidden') && $('modal').dataset.kind !== 'profile';   // a game pop-up is up: leave it
    if (!busy) { profSeat = null; socket.emit('profile', { id: Number(b.dataset.prof) }); }
  });
  function openBoard() {
    acctView = 'board';
    if (location.hash !== '#leaderboard') { history.pushState(null, '', '#leaderboard'); acctPushed = true; }
    show('account');
    renderBoard();
    socket.emit('leaderboard');
  }
  socket.on('leaderboard', (b) => { if (b) board = b; renderBoardSide(); if (acctView === 'board' && !$('account').classList.contains('hidden')) renderBoard(); });
  socket.on('connect', () => { boardAskedAt = 0; if (!$('lobby').classList.contains('hidden')) askBoard(); });
  $('boardBtn').onclick = openBoard;
  // What's new: red dot until this update's list has been opened once
  { const nb = $('newsBox'), v = nb.dataset.news;
    if (store.get('g56news', '') === v) nb.classList.add('seen');
    nb.addEventListener('toggle', () => { if (nb.open) { store.set('g56news', v); nb.classList.add('seen'); } }); }
  window.addEventListener('popstate', () => {
    acctPushed = false;
    if (location.hash === '#leaderboard' && !room) openBoard();
    else if (location.hash === '#friends' && !room) openFriends();
    else if (location.hash === '#account' && !room) openAccount();
    else if (!$('account').classList.contains('hidden')) show('lobby');
  });
  $('acctBtn').onclick = openAccount;
  // ready = the server could check the session: a null then means it is no longer valid
  socket.on('account', (a, ready) => { account = a || null; if (!a && ready) store.set('g56login', ''); renderAccount(); });
  socket.on('login', ({ session, account: a }) => {
    store.set('g56login', session);
    account = a;
    renderAccount();
    leaveAccount();
    toast(T('Signed in as {0}', a.name));
  });
  renderAccount();
  if (location.hash === '#account' && !new URLSearchParams(location.search).get('room')) openAccount();
  if (location.hash === '#leaderboard' && !new URLSearchParams(location.search).get('room')) openBoard();
  if (location.hash === '#friends' && !new URLSearchParams(location.search).get('room')) openFriends();

  // Coach note: a written review of my last 20 hands, made once a day on the owner's laptop (test/coach_facts.js).
  socket.on('coachNote', (n) => showCoachNote(n));
  function showCoachNote(n) {
    const text = n && (document.documentElement.lang === 'ml' ? n.note_ml : n.note_en);
    let body = `<p>${T('Your notes appear the day after you play (updated every afternoon).')}</p>`;
    if (text) {
      let html = '', list = false;
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line.startsWith('- ')) { if (!list) { html += '<ul>'; list = true; } html += `<li>${esc(line.slice(2))}</li>`; continue; }
        if (list) { html += '</ul>'; list = false; }
        if (!line) continue;
        html += line.endsWith(':') ? `<h3>${esc(line)}</h3>` : `<p>${esc(line)}</p>`;
      }
      if (list) html += '</ul>';
      const ids = n.hand_ids || [];
      body = `<p class="sub">${T('Updated {0}', new Date(n.updated_at).toLocaleString())}${ids.length ? ` · ${T('Hands #{0}–#{1}', Math.min(...ids), Math.max(...ids))}` : ''}</p><div class="coach-note">${html}</div>`;
    }
    openModal(`<h2>${T('What went wrong')}</h2>${body}<div class="row"><button class="btn" data-close>${T('Close')}</button></div>`, true);
  }

  // Replays: the signed-in player's logged hands of the past week, stepped through from the deal, call by call,
  // card by card; and one shared hand, opened from its link (?hand=...) by anyone.
  let replays = [], rpTimer = null, rpShared = false;
  const rpStop = () => { clearInterval(rpTimer); rpTimer = null; };
  socket.on('myHands', (rows) => { replays = rows; rpShared = false; showReplayList(); });
  const sharedLink = () => new URLSearchParams(location.search).get('hand');
  socket.on('sharedHand', (h) => {
    if (!h) { history.replaceState(null, '', location.pathname); return toast(T('This hand link does not work any more.'), 5000); }
    rpShared = true; showReplay(h, 0);
  });
  // hand a link over: the phone's share sheet where there is one, else the clipboard
  async function shareHand(token, title) {
    const url = `${location.origin}/?hand=${token}`;
    try { if (navigator.share && matchMedia('(hover: none)').matches) return await navigator.share({ title, url }); } catch (err) { if (err && err.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast(T('Hand link copied. Anyone with it can replay this hand.'), 4000); } catch (err) { toast(url, 8000); }
  }
  const rpTitle = (h) => { const c = h.contract; return c ? `56 · ${rpName(h, c.seat)} ${bidText(c.value, c.suit, c.hasJack)} · ${rpOutcome(h)}` : '56'; };
  socket.on('shareLast', (x) => shareHand(x.share, T('Hand {0}', x.handNo)));
  document.addEventListener('click', (e) => { if (e.target.closest('[data-sharelast]')) socket.emit('shareLast'); });
  const cardOf = (id) => ({ id, rank: id.slice(0, -2), suit: id.slice(-2, -1) });   // ids are rank + suit + copy
  const rpName = (h, i) => { const s = h.seats[i]; return s.kind === 'bot' ? Lang.botName(s.name) : s.name; };
  function rpOutcome(h) {
    const r = h.result, c = h.contract;
    if (!c || !r) return '';
    if (r.void) return T('Void hand');
    return T(r.made ? 'made with {0}' : 'down with {0}', r.points[c.team]);
  }
  function showReplayList() {
    const list = replays.map((h, k) => {
      const c = h.contract, d = new Date(h.at);
      const bid = c ? `${esc(rpName(h, c.seat))} ${colourSuits(bidText(c.value, c.suit, c.hasJack))}${c.mult > 1 ? ` ×${c.mult}` : ''} · ${rpOutcome(h)}` : '';
      return `<button class="btn replay-item" data-rp="${k}"><b>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${T('Hand {0}', h.handNo)}</b><span class="sub">${bid}</span></button>`;
    }).join('');
    openModal(`<h2>${T('My hands this week')}</h2>
      ${list ? `<div class="replay-list">${list}</div>` : `<p>${T('No hands yet. Hands you play while signed in show up here.')}</p>`}
      <div class="row"><button class="btn" data-close>${T('Close')}</button></div>`, true);
    $('modalBody').querySelectorAll('[data-rp]').forEach((b) => (b.onclick = () => showReplay(replays[Number(b.dataset.rp)], 0)));
  }
  // The replay is a table seen from above with every hand face up: the seats sit round the felt in their team
  // colours, calls show as bubbles at the seats, cards go to the middle as they were played, and the points
  // each team has taken run along the top. step 0 = the deal; then one step per call; then one per card played.
  const RT_POS = { 6: [[50, 86], [85, 66], [85, 31], [50, 11], [15, 31], [15, 66]], 8: [[50, 88], [81, 80], [90, 50], [81, 19], [50, 10], [19, 19], [10, 50], [19, 80]] };
  const RT_POS_NARROW = { 6: [[50, 88], [76, 65], [76, 34], [50, 11], [24, 34], [24, 65]], 8: [[50, 92], [77, 75], [77, 50], [77, 25], [50, 8], [23, 25], [23, 50], [23, 75]] };
  const RT_POS_SHORT = { 6: [[50, 85], [84, 67], [84, 31], [50, 14], [16, 31], [16, 67]], 8: [[50, 86], [82, 86], [84, 50], [82, 14], [50, 14], [18, 14], [16, 50], [18, 86]] };   // a phone held sideways
  // the tricks of a logged hand: who led, who took it (the next trick's leader; the last trick's side is read
  // off the final points) and what it was worth
  function rtTricks(h) {
    const n = h.players, tricks = [];
    for (const p of h.played) (tricks[p.trick] = tricks[p.trick] || { cards: [], pts: 0, winner: null, team: null }).cards.push(p);
    const sum = [0, 0];
    tricks.forEach((t, k) => {
      t.pts = t.cards.reduce((x, p) => x + (POINTS[p.card.rank] || 0), 0);
      if (t.cards.length < n) return;
      if (tricks[k + 1]) { t.winner = tricks[k + 1].cards[0].seat; t.team = t.winner % 2; } else if (h.result && h.result.points) {
        const need = [0, 1].map((x) => h.result.points[x] - sum[x]);
        t.team = need[0] === t.pts && need[1] !== t.pts ? 0 : need[1] === t.pts && need[0] !== t.pts ? 1 : t.pts === 0 ? null : need[0] >= t.pts && need[1] < t.pts ? 0 : need[1] >= t.pts && need[0] < t.pts ? 1 : null;
      }
      if (t.team !== null) sum[t.team] += t.pts;
    });
    return tricks;
  }
  let rpHand = null, rpStep = 0;
  const rpOpen = () => !$('replay').classList.contains('hidden');
  function closeReplay() {
    rpStop(); rpHand = null; $('replay').classList.add('hidden'); $('replay').innerHTML = '';
    if (rpShared) { rpShared = false; history.replaceState(null, '', location.pathname); }
  }
  function showReplay(h, step, playing = false) {
    const n = h.players, A = h.auction.length, last = A + h.played.length;
    step = Math.max(0, Math.min(step, last));
    if (!playing || step === last) rpStop();
    if (rpHand !== h) closeModal();
    rpHand = h; rpStep = step;
    const c = h.contract, inPlay = step > A, done = step === last;
    const calls = h.auction.slice(0, Math.min(step, A)), plays = h.played.slice(0, Math.max(0, step - A));
    const gone = new Set(plays.map((p) => p.card.id));
    const tricks = rtTricks(h), tNow = plays.length ? plays[plays.length - 1].trick : -1;
    const shown = plays.filter((p) => p.trick === tNow), trick = tNow >= 0 ? tricks[tNow] : null, full = !!trick && shown.length === n;
    const pts = [0, 1].map((x) => tricks.reduce((s2, t, k) => s2 + (t.team === x && (k < tNow || (k === tNow && full)) ? t.pts : 0), 0));
    const base = h.me >= 0 ? h.me : c ? c.seat : 0;                    // the seat drawn at the bottom
    const pos = (matchMedia('(max-height: 520px)').matches ? RT_POS_SHORT : narrow() ? RT_POS_NARROW : RT_POS)[n] || RT_POS[6];
    const at = (i) => pos[(i - base + n) % n];
    const teamName = (x) => T(x ? 'Team B' : 'Team A');
    const lastCall = new Map(); calls.forEach((a, k) => lastCall.set(a.seat, { a, k }));
    const high = [...calls].reverse().find((a) => a.type === 'bid' || a.value);
    const turn = done ? -1 : step < A ? h.auction[step].seat : h.played[step - A] ? h.played[step - A].seat : -1;   // who acts next
    const seats = h.dealt.map((cards, i) => {
      const [x, y] = at(i), s = h.seats[i], said = !inPlay && lastCall.get(i);
      const side = y > 70 ? 'bottom' : y < 25 ? 'top' : x < 50 ? 'left' : 'right';
      const tags = [i === h.dealer ? T('deals') : '', c && step >= A && i === c.seat ? T('bid') : ''].filter(Boolean).join(' · ');
      return `<div class="rt-seat t${i % 2} ${side}${turn === i ? ' turn' : ''}${trick && full && trick.winner === i ? ' won' : ''}" style="left:${x}%;top:${y}%">
        <div class="rt-name">${avHtml({ name: s.name, kind: s.kind })}<div><b>${esc(rpName(h, i))}</b><small>${teamName(i % 2)}${i === h.me ? ` · ${T('you')}` : ''}${tags ? ` · ${tags}` : ''}</small></div></div>
        <div class="rt-hand">${cards.filter((id) => !gone.has(id)).map((id) => cardHTML(cardOf(id))).join('')}</div>
        ${said ? `<div class="rt-said${said.k === calls.length - 1 ? ' now' : ''}${said.a.type === 'pass' ? ' quiet' : ''}">${colourSuits(actionNamed(said.a))}</div>` : ''}</div>`;
    }).join('');
    // the middle of the felt: the standing bid while they call, the trick while they play, the outcome at the end
    let mid;
    if (!inPlay) mid = `<div class="rt-mid">${high ? `<div class="rt-bid">${colourSuits(bidText(high.value, high.suit, high.hasJack))}</div><div class="rt-sub">${esc(rpName(h, high.seat))}</div>` : `<div class="rt-sub note">${T('{0} deals.', esc(rpName(h, h.dealer)))}</div>`}</div>`;
    else mid = shown.map((p, k) => { const [x, y] = at(p.seat); return `<div class="rt-played${k === shown.length - 1 && !done ? ' new' : ''}${full && trick.winner === p.seat ? ' won' : ''}" style="left:${50 + (x - 50) * (narrow() ? 0.52 : 0.34)}%;top:${50 + (y - 50) * (narrow() ? 0.4 : 0.36)}%">${cardHTML(p.card)}<span class="rt-by t${p.seat % 2}">${esc(rpName(h, p.seat))}</span></div>`; }).join('')
      + (full && trick.team !== null ? `<div class="rt-mid low"><div class="rt-sub">${T('{0} takes {1}', trick.winner !== null ? esc(rpName(h, trick.winner)) : teamName(trick.team), trick.pts)}</div></div>` : '');
    if (done && c) mid += `<div class="rt-end"><b>${esc(rpName(h, c.seat))} ${colourSuits(bidText(c.value, c.suit, c.hasJack))}${c.mult > 1 ? ` ×${c.mult}` : ''}</b><span>${rpOutcome(h)}</span></div>`;
    const d = new Date(h.at);
    const where = done ? T('End of the hand') : !inPlay ? (step ? T('Bidding: call {0} of {1}', step, A) : T('The deal')) : T('Trick {0}', tNow + 1) + ` · ${T('card {0} of {1}', shown.length, n)}`;
    const log = `<div class="rt-log"><h3>${T('Bidding')}</h3><ol>${h.auction.map((a, k) => `<li class="${k < calls.length ? '' : 'later'}${k === calls.length - 1 && !inPlay ? ' now' : ''}"><span class="who t${a.seat % 2}">${esc(rpName(h, a.seat))}</span> ${colourSuits(actionNamed(a))}</li>`).join('')}</ol>
      ${tricks.length ? `<h3>${T('Tricks')}</h3><ol>${tricks.map((t, k) => `<li class="${k < tNow || (k === tNow && full) ? '' : 'later'}${k === tNow ? ' now' : ''}">${t.team === null ? '·' : `<span class="who t${t.team}">${t.winner !== null ? esc(rpName(h, t.winner)) : teamName(t.team)}</span> ${T('{0} pts', t.pts)}`}</li>`).join('')}</ol>` : ''}</div>`;
    $('replay').innerHTML = `
      <header class="rt-bar">
        <div class="rt-title"><b>${T('Hand {0}', h.handNo)}</b><span>${isNaN(d) ? '' : d.toLocaleDateString()}</span></div>
        <div class="rt-contract">${c && step >= A ? `${esc(rpName(h, c.seat))} <b>${colourSuits(bidText(c.value, c.suit, c.hasJack))}</b>${c.mult > 1 ? ` ×${c.mult}` : ''}` : T('Bidding')}</div>
        <div class="rt-score"><span class="t0"><i></i>${teamName(0)} <b>${pts[0]}</b></span><span class="t1"><i></i>${teamName(1)} <b>${pts[1]}</b></span></div>
        <button type="button" class="btn small" id="rpClose" aria-label="${T('Close')}">✕</button>
      </header>
      <div class="rt-body"><div class="rt-arena p${n}"><div class="rt-mat"></div>${mid}${seats}</div>${log}</div>
      <footer class="rt-foot">
        <div class="rt-where">${where}</div>
        <div class="rt-ctl"><button class="btn" data-step="0" aria-label="${T('Start')}">⏮</button><button class="btn" data-step="${step - 1}" aria-label="${T('Back')}">◀</button>
          <button class="btn primary" id="rpPlay">${rpTimer ? `❚❚ ${T('Pause')}` : `▶ ${T('Play')}`}</button>
          <button class="btn" data-step="${step + 1}" aria-label="${T('Next')}">▶</button><button class="btn" data-step="${last}" aria-label="${T('End')}">⏭</button></div>
        <div class="rt-acts">${done && c && h.review ? `<button class="btn" id="rpReview">${T('Card review')}</button>` : ''}${h.share ? `<button class="btn" id="rpShare">${T('Share this hand')}</button>` : ''}${rpShared ? `<button class="btn" id="rpHome">${T('Go to the tables')}</button>` : `<button class="btn" id="rpBack">${T('My hands this week')}</button>`}</div>
      </footer>`;
    $('replay').classList.remove('hidden');
    $('replay').querySelectorAll('[data-step]').forEach((b2) => (b2.onclick = () => showReplay(h, Number(b2.dataset.step))));
    $('rpPlay').onclick = () => {
      if (rpTimer) return showReplay(h, step);            // pause where it stands
      let k = step >= last ? -1 : step;                    // at the end: run it again from the deal
      const tick = () => { if (!rpOpen() || rpHand !== h) return rpStop(); showReplay(h, ++k, true); };
      rpTimer = setInterval(tick, 1200); tick();
    };
    if ($('rpBack')) $('rpBack').onclick = () => { closeReplay(); showReplayList(); };
    if ($('rpHome')) $('rpHome').onclick = closeReplay;
    if ($('rpReview')) $('rpReview').onclick = () => openModal(`<h2>${T('Card review')}</h2><div class="review">${reviewHTML(h.review, c, T(c.team ? 'Team B' : 'Team A'))}</div><div class="row"><button class="btn" data-close>${T('Close')}</button></div>`, true);
    if ($('rpShare')) $('rpShare').onclick = () => shareHand(h.share, rpTitle(h));
    $('rpClose').onclick = closeReplay;
  }
  document.addEventListener('keydown', (e) => {            // arrows step, space plays, Esc closes
    if (!rpHand || !rpOpen() || e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight') showReplay(rpHand, rpStep + 1); else if (e.key === 'ArrowLeft') showReplay(rpHand, rpStep - 1);
    else if (e.key === ' ') { e.preventDefault(); $('rpPlay').click(); } else if (e.key === 'Escape') closeReplay();
  });
  addEventListener('resize', () => { if (rpHand && rpOpen() && !rpTimer) showReplay(rpHand, rpStep); });
  const myName = () => {
    if (account) return account.name;
    const n = $('nameInput').value.trim();
    if (n) store.set('g56name', n);
    return n;
  };
  // Team choice, asked after Start / Join: '' = any, 0 = Team A (even seats), 1 = Team B (odd seats).
  // The last choice is remembered and highlighted. Applies only when you first sit.
  const pickTeam = (title, send) => {
    const last = store.get('g56team', '');
    const opt = (v, label) => `<button class="btn${v === last ? ' primary' : ''}" data-team="${v}">${label}</button>`;
    openModal(`<h2>${esc(title)}</h2>
      <p class="sub">${T('Which team do you want to sit on? If it is full you get a seat on the other team.')}</p>
      <div class="row team-pick">${opt('0', T('Team A'))}${opt('1', T('Team B'))}${opt('', T('Any team'))}</div>
      <div class="row"><button class="btn ghost" data-close>${T('Cancel')}</button></div>`, true);
    $('modalBody').querySelectorAll('[data-team]').forEach((b) => (b.onclick = () => {
      store.set('g56team', b.dataset.team);
      closeModal();
      send(b.dataset.team === '' ? null : Number(b.dataset.team));
    }));
  };
  const initialCode = new URLSearchParams(location.search).get('room');
  if (initialCode) $('codeInput').value = initialCode.toUpperCase();

  const needName = () => { if (myName()) return true; toast(T('Please type your name first.')); $('nameInput').focus(); return false; };
  $('createBtn').onclick = () => {
    if (!needName()) return;
    const players = Number($('newPlayers').value);
    pickTeam(T('New {0}-player table', players), (team) => socket.emit('createRoom', { name: myName(), players, team }));
  };
  document.querySelectorAll('[data-fixed]').forEach((b) => (b.onclick = () => {
    if (needName()) pickTeam(T('{0}-player table', b.dataset.fixed === 'TABLE8' ? '8' : '6'), (team) => socket.emit('joinRoom', { code: b.dataset.fixed, name: myName(), team }));
  }));
  let lobbyTables = [];   // kept so the lines can be redrawn when the language changes
  function renderLobby() {
    $('botGuide').innerHTML = botCards(false);
    lobbyTables.forEach((t) => {
      const el = $(t.players === 8 ? 'info8' : 'info6'); if (!el) return;
      if (t.seated) el.innerHTML = `<span class="live">${T('LIVE')}</span> ${T('{0} seated', t.seated)}${t.watching ? T(', {0} watching', t.watching) : ''}${t.playing ? T(', playing') : ''}`;
      else el.innerHTML = t.hasGame ? T('empty, old game waiting') : T('empty');
      const rb = document.querySelector(`[data-reset-table="${t.code}"]`);
      if (rb) { rb.classList.toggle('hidden', !(t.hasGame && !t.seated)); rb.onclick = () => socket.emit('resetTable', { code: t.code }); }
    });
  }
  socket.on('lobby', (tables) => { lobbyTables = tables; renderLobby(); });
  $('joinBtn').onclick = () => {
    const code = $('codeInput').value.trim().toUpperCase();
    if (code.length < 5) return toast(T('Enter the table code.'));
    if (needName()) pickTeam(T('Table {0}', code), (team) => socket.emit('joinRoom', { code, name: myName(), team }));
  };
  $('codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('joinBtn').click(); });

  function show(which) {
    if (which === 'lobby') askBoard();
    $('lobby').classList.toggle('hidden', which !== 'lobby');
    $('account').classList.toggle('hidden', which !== 'account');
    $('table').classList.toggle('hidden', which !== 'table');
  }

  // ------------------------------------------------------------ table chrome
  $('codeChip').onclick = async () => {
    const url = `${location.origin}/?room=${room.code}`;
    try { await navigator.clipboard.writeText(url); toast(T('Invite link copied')); }
    catch { toast(url); }
  };
  $('railToggle').onclick = () => $('rail').classList.toggle('open');
  $('railClose').onclick = () => $('rail').classList.remove('open');
  // On phones the chat slides over the table: a tap on the table outside it closes it too.
  document.addEventListener('pointerdown', (e) => {
    const r = $('rail');
    if (r.classList.contains('open') && !r.contains(e.target) && !e.target.closest('#railToggle')) r.classList.remove('open');
  });

  // Full screen for phones and tablets (hidden where the browser has no Fullscreen API, e.g. iPhone Safari).
  const fsEl = document.documentElement;
  const fsOn = () => document.fullscreenElement || document.webkitFullscreenElement;
  const canFs = !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen) && window.matchMedia('(pointer: coarse)').matches;
  $('fullBtn').classList.toggle('hidden', !canFs);
  const syncFs = () => { $('fullBtn').textContent = fsOn() ? '✕' : '⛶'; $('fullBtn').title = fsOn() ? T('Exit full screen') : T('Full screen'); $('fullBtn').setAttribute('aria-label', $('fullBtn').title); };
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  $('fullBtn').onclick = async () => {
    try {
      if (fsOn()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl, { navigationUI: 'hide' });
    } catch { toast(T('Full screen is not available in this browser.')); }
  };

  // ------------------------------------------------------------ throwables and stickers
  // A seated player throws an item at another seat or shows a sticker over their own; the server passes it on to
  // the room once and keeps nothing. Anyone can mute them on their own screen (g56mute).
  const RX = window.REACTIONS;
  const rxMuted = () => store.get('g56mute', '') === '1';
  let rxSentAt = 0;
  const RX_WAIT = 5000;
  const rxImg = (name) => `<img src="/rx/${name}.webp" alt="" draggable="false">`;
  const rxIcon = (x) => rxImg(x.id);
  RX.throws.forEach((x) => { new Image().src = `/rx/${x.id}.webp`; });   // load before the first throw arrives
  // Stickers: tap your own seat (or the 🍅 button, which also holds the mute switch). Throwing: tap another player's seat.
  let rxTarget = null;   // seat the open panel sits beside (another player = throwables, my own = stickers), or null for the 🍅 button's panel
  function renderReactPanel() {
    const wait = Date.now() - rxSentAt < RX_WAIT, dis = wait ? ' disabled' : '';
    const btn = (x) => `<button data-throw="${x.id}" title="${esc(T(x.name))}" aria-label="${esc(T(x.name))}"${dis}>${rxIcon(x)}</button>`;
    const row = (kind) => RX.throws.filter((x) => x.kind === kind).map(btn).join('');
    $('reactPanel').innerHTML = rxTarget === null || rxTarget === room.mySeat
      ? `<h4>${T('Stickers')}</h4><div class="row">${RX.stickers.map((s) => `<button class="${/^\p{Extended_Pictographic}/u.test(s.text) ? '' : 'txt'}" data-sticker="${s.id}"${dis}>${s.text}</button>`).join('')}</div>
        <p class="tip">${T('Tap a player to throw something at them.')}</p>
        <label><input type="checkbox" id="rxMute"${rxMuted() ? ' checked' : ''}> ${T('Mute throws')}</label>
        <label><input type="checkbox" id="rxSound"${sndMuted() ? ' checked' : ''}> ${T('Mute sounds')}</label>`
      : `<h4 class="who">${T('Throw at: {0}', esc(room.seats[rxTarget].name))}${room.seats[rxTarget].pid ? ` <button type="button" class="btn small" data-prof="${room.seats[rxTarget].pid}">${T('Profile')}</button>` : ''}</h4>
        <h4>${T('For a bad play')}</h4><div class="row bad">${row('bad')}</div>
        <h4>${T('For a good play')}</h4><div class="row good">${row('good')}</div>`;
    if (wait) setTimeout(() => { if (!$('reactPanel').classList.contains('hidden')) renderReactPanel(); }, RX_WAIT - (Date.now() - rxSentAt) + 50);
  }
  function closeReactPanel() { $('reactPanel').classList.add('hidden'); rxTarget = null; }
  function openReactPanel(target = null) {
    rxTarget = target;
    const p = $('reactPanel');
    renderReactPanel();
    p.classList.remove('hidden');
    p.classList.toggle('at-seat', target !== null);
    if (target === null) { Object.assign(p.style, { left: '', right: '8px', top: `${document.querySelector('.topbar').getBoundingClientRect().bottom + 6}px` }); return; }
    // beside the seat: below it if there is room, else above; always inside the screen
    const r = seatBox(target), w = p.offsetWidth, h = p.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    if (!r) return closeReactPanel();
    const left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    const top = r.bottom + 6 + h <= vh - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - h);
    Object.assign(p.style, { left: `${left}px`, right: 'auto', top: `${top}px` });
  }
  $('reactBtn').onclick = () => ($('reactPanel').classList.contains('hidden') || rxTarget !== null ? openReactPanel() : closeReactPanel());
  $('reactPanel').onclick = (e) => {
    const b = e.target.closest('button');
    if (e.target.id === 'rxMute') { store.set('g56mute', e.target.checked ? '1' : ''); return; }
    if (e.target.id === 'rxSound') { store.set('g56sound', e.target.checked ? 'off' : ''); return; }
    if (!b || b.disabled) return;
    const to = rxTarget;
    closeReactPanel();
    rxSentAt = Date.now();
    if (b.dataset.sticker) socket.emit('sticker', { id: b.dataset.sticker });
    else if (b.dataset.throw && to !== null && to !== room.mySeat) socket.emit('throw', { to, item: b.dataset.throw });
  };
  document.addEventListener('pointerdown', (e) => {
    if (!$('reactPanel').classList.contains('hidden') && !e.target.closest('#reactPanel, #reactBtn')) closeReactPanel();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('reactPanel').classList.contains('hidden')) closeReactPanel(); });
  const seatEl = (i) => document.querySelector(`#seats .seat[data-seat="${i}"]`);
  const seatBox = (i) => { const el = seatEl(i), r = el && el.getBoundingClientRect(); return r && r.width ? r : null; };
  // pointerup, not click: a tap on a seat re-draws the seats on pointerdown (touch seat actions), which can swallow the click
  $('seats').addEventListener('pointerup', (e) => {
    if (e.target.closest('button') || !room || !room.reactions || room.mySeat === null) return;
    const el = e.target.closest('.seat'), s = el && room.seats[Number(el.dataset.seat)];
    if (s && s.kind !== 'empty') openReactPanel(s.seat);
  });
  const centre = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const at = ([x, y], s = 1, extra = '') => `translate(${x}px, ${y}px) scale(${s}) ${extra}`;
  function fxEl(html, cls = '', life = 4000) {
    const el = document.createElement('div');
    el.className = `react-fx ${cls}`;
    el.innerHTML = html;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), life);   // whatever happens to the animations
    return el;
  }
  // ---- impact throws (coconut, bucket of water): a wind-up, a fast flight, a hard stop on contact, the seat
  // knocked back, the table jolted, pieces flying off and something left behind for a few seconds.
  // Every keyframe uses the same translate-scale-rotate list (tf), or the browser drops the full turns.
  const calmMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const tf = ([x, y], s = 1, r = 0) => `translate(${x}px, ${y}px) scale(${s}) rotate(${r}deg)`;
  const play = (el, frames, opts) => el.animate(frames, { fill: 'both', ...opts }).finished.catch(() => {});   // both: a delayed piece waits in its first frame
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not allowed here */ } };
  // ---- sounds for the throws, made in the browser (Web Audio, no files). Own mute switch (g56sound = 'off').
  const sndMuted = () => store.get('g56sound', '') === 'off';
  let actx = null;
  const ac = () => {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; actx = new C(); }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  };
  document.addEventListener('pointerdown', () => { if (!sndMuted()) ac(); }, { once: true });   // browsers allow sound only after a tap
  let noiseBuf = null;
  const noise = (c) => {
    if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s;
  };
  // one envelope-shaped voice: noise (through a filter) or a tone, with an optional pitch/filter sweep
  function voice(c, out, { t = 0, dur = .2, vol = .5, type = 'noise', f = 1000, f2 = f, q = 1, filt = 'bandpass', atk = .005 }) {
    const t0 = c.currentTime + t, g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(out);
    let src;
    if (type === 'noise') {
      src = noise(c);
      const bq = c.createBiquadFilter(); bq.type = filt; bq.Q.value = q;
      bq.frequency.setValueAtTime(f, t0); bq.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      src.connect(bq); bq.connect(g);
    } else {
      src = c.createOscillator(); src.type = type;
      src.frequency.setValueAtTime(f, t0); src.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      src.connect(g);
    }
    src.start(t0); src.stop(t0 + dur + .05);
  }
  const SFX = {
    whoosh: [{ dur: .32, vol: .25, f: 300, f2: 2200, q: 2 }],
    lob: [{ dur: .5, vol: .12, f: 500, f2: 1400, q: 1.5 }],
    thud: [{ dur: .3, vol: .9, type: 'sine', f: 140, f2: 40 }, { dur: .06, vol: .5, f: 2500, filt: 'highpass' }, { t: .02, dur: .12, vol: .35, f: 1800, f2: 900, q: 3 }],
    splat: [{ dur: .25, vol: .7, f: 900, f2: 200, filt: 'lowpass' }, { dur: .18, vol: .5, type: 'sine', f: 220, f2: 60 }],
    slap: [{ dur: .07, vol: .8, f: 3000, filt: 'highpass' }, { dur: .1, vol: .5, f: 900, q: 2 }],
    slapHard: [{ dur: .1, vol: 1, f: 2500, filt: 'highpass' }, { dur: .14, vol: .7, f: 700, q: 2 }, { dur: .15, vol: .5, type: 'sine', f: 160, f2: 60 }],
    splash: [{ dur: .9, vol: .7, f: 3000, f2: 400, filt: 'lowpass', atk: .02 }, { t: .05, dur: .6, vol: .3, f: 6000, f2: 2000, filt: 'highpass' }],
    sizzle: [{ dur: 1.6, vol: .18, f: 5000, filt: 'highpass', atk: .1 }, { t: .3, dur: 1.2, vol: .12, f: 7000, filt: 'highpass', atk: .1 }],
    chime: [0, .12, .24].map((t, i) => ({ t, dur: 1.2, vol: .22, type: 'sine', f: [1047, 1319, 1568][i] })),
    sparkle: [0, .07, .14, .21, .28].map((t, i) => ({ t, dur: .35, vol: .12, type: 'triangle', f: 1800 + i * 300 })),
    clap: [{ dur: .06, vol: .5, f: 1400, q: 1 }, { t: .012, dur: .05, vol: .35, f: 2200, q: 1 }, { t: .025, dur: .06, vol: .3, f: 1000, q: 1 }],
    slurp: [{ dur: .5, vol: .3, f: 300, f2: 1400, q: 6, atk: .05 }, { t: .55, dur: .25, vol: .2, type: 'sine', f: 500, f2: 900 }],
    boom: [{ dur: .5, vol: .7, f: 1500, f2: 100, filt: 'lowpass' }, { dur: .4, vol: .5, type: 'sine', f: 90, f2: 35 },
      ...Array.from({ length: 8 }, (_, i) => ({ t: .15 + i * .07 + Math.random() * .04, dur: .03, vol: .25, f: 4000, filt: 'highpass' }))],
    pop: [{ dur: .12, vol: .35, type: 'sine', f: 500, f2: 1000 }],
    // the chip-taking hand: a swish in, a swish home, chips clacking (lower for a heavy stack)
    swishIn: [{ dur: .22, vol: .2, f: 200, f2: 360, q: 2.2, atk: .05 }],
    swish: [{ dur: .3, vol: .22, f: 340, f2: 560, q: 2.2, atk: .06 }],
    swishBack: [{ dur: .5, vol: .22, f: 460, f2: 230, q: 2.2, atk: .1 }],
    clack: [{ dur: .06, vol: .4, type: 'triangle', f: 1350, f2: 920 }, { dur: .06, vol: .2, type: 'sine', f: 2480, f2: 1690 }],
    clackLow: [{ dur: .08, vol: .5, type: 'triangle', f: 1050, f2: 700 }, { dur: .08, vol: .25, type: 'sine', f: 1930, f2: 1300 }, { dur: .12, vol: .4, type: 'sine', f: 180, f2: 70 }]
  };
  function sfx(name) {
    if (sndMuted() || !SFX[name]) return;
    const c = ac();
    if (!c || c.state !== 'running') return;
    const out = c.createGain(); out.gain.value = .6; out.connect(c.destination);
    SFX[name].forEach((v) => voice(c, out, v));
  }
  const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; };
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  function bit(cls, css = {}, html = '', life = 4000) { const el = fxEl(html, cls, life); Object.assign(el.style, css); return el; }
  // a piece thrown from p: `dist` px along angle `ang` (radians; up is negative y), then falling `drop` px
  function fling(el, p, ang, dist, drop, ms, spin = 0, s0 = 1, s1 = .7) {
    const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
    return play(el, [
      { transform: tf(p, s0, 0), opacity: 1, easing: 'cubic-bezier(.15,.75,.4,1)' },
      { transform: tf([p[0] + dx * .65, p[1] + dy], (s0 + s1) / 2, spin * .5), opacity: 1, offset: .42, easing: 'cubic-bezier(.55,0,.9,.55)' },
      { transform: tf([p[0] + dx, p[1] + dy + drop], s1, spin), opacity: 0 }], { duration: ms }).then(() => el.remove());
  }
  // the seat is knocked `px` along d and springs back (translate / rotate are free: the seat is placed by transform)
  function knockSeat(to, d, px, turn = 4) {
    const s = seatEl(to), t = d[0] >= 0 ? turn : -turn;
    if (!s) return;
    const k = (f, r) => ({ translate: `${d[0] * px * f}px ${d[1] * px * f}px`, rotate: `${t * r}deg` });
    s.animate([{ ...k(0, 0), easing: 'cubic-bezier(.1,.9,.3,1)' }, { ...k(1, 1), offset: .12 }, { ...k(-.4, -.5), offset: .38 }, { ...k(.18, .2), offset: .62 }, { ...k(-.06, 0), offset: .82 }, k(0, 0)], { duration: 700 });
  }
  function shakeTable(px) {
    if (calmMotion) return;
    $('table').animate([{ translate: '0 0' }, { translate: `${px}px ${-px * .6}px` }, { translate: `${-px * .8}px ${px * .5}px` }, { translate: `${px * .5}px ${px * .3}px` }, { translate: `${-px * .25}px 0` }, { translate: '0 0' }], { duration: 300, easing: 'ease-out' });
  }
  function ringAt(p, size) {
    const r = bit('ring', { width: `${size}px`, height: `${size}px`, margin: `${-size / 2}px 0 0 ${-size / 2}px` });
    play(r, [{ transform: tf(p, .25), opacity: .95 }, { transform: tf(p, 1.5), opacity: 0 }], { duration: 380, easing: 'ease-out' }).then(() => r.remove());
  }
  // pull back, then throw hard: the item speeds up all the way and is biggest on arrival
  async function hurl(el, a, b, { spin = 0, ms = 360, grow = 1.3, lean = 0 } = {}) {
    sfx('whoosh');
    const d = unit(a, b), back = [a[0] - d[0] * 18, a[1] - d[1] * 18];
    await play(el, [{ transform: tf(a, .55, lean), opacity: 0 }, { transform: tf(a, .7, lean), opacity: 1, offset: .25 }, { transform: tf(back, .85, lean - spin * .04) }], { duration: 200, easing: 'ease-out' });
    const mid = [(back[0] + b[0]) / 2, Math.min(back[1], b[1]) - 26];
    await play(el, [{ transform: tf(back, .85, lean - spin * .04) }, { transform: tf(mid, 1.05, lean + spin * .4), offset: .5 }, { transform: tf(b, grow, lean + spin) }], { duration: ms, easing: 'cubic-bezier(.5,0,.9,.5)' });
  }
  const clampTo = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const onScreen = ([x, y], m = 34) => [clampTo(x, m, window.innerWidth - m), clampTo(y, m, window.innerHeight - m)];   // for what happens above a seat at the top edge
  const icon = (x, px, cls = '', life = 4000) => { const el = fxEl(typeof x === 'string' ? rxImg(x) : rxIcon(x), cls, life); el.style.fontSize = `${px / 1.4}px`; return el; };
  // n pieces flung from p; ang in half-turns measured upward from the right (0..1 = the upper half, 0..2 = all round)
  function burst(n, make, p, ang, dist, drop, ms, spin = [0, 0], s = [1, .6]) {
    for (let i = 0; i < n; i++) fling(make(i), p, -Math.PI * rnd(ang[0], ang[1]), rnd(dist[0], dist[1]), rnd(drop[0], drop[1]), rnd(ms[0], ms[1]), rnd(spin[0], spin[1]), rnd(s[0], s[0] * 1.3), s[1]);
  }
  // something left on the seat for a while (a stain, a wet sheen, a glow): a box over the seat that fades out
  function cover(cls, b, rb, ms, pad = 0) {
    const w = rb.width + pad * 2, h = rb.height + pad * 2;
    const el = bit(cls, { width: `${w}px`, height: `${h}px`, margin: `${-h / 2}px 0 0 ${-w / 2}px` }, '', ms + 1500);
    play(el, [{ transform: tf(b), opacity: 0 }, { transform: tf(b), opacity: 1, offset: Math.min(.2, 160 / ms) }, { transform: tf(b), opacity: .85, offset: .65 }, { transform: tf(b), opacity: 0 }], { duration: ms }).then(() => el.remove());
  }
  function drips(cls, rb, n, start = 350, gap = 330) {
    for (let i = 0; i < n; i++) {
      const dp = bit(`drop drip ${cls}`, {}, '', 7000), p0 = [rb.left + rb.width * rnd(.1, .9), rb.bottom - 2];
      play(dp, [{ transform: tf(p0, .5), opacity: 0 }, { transform: tf(p0, 1), opacity: 1, offset: .3, easing: 'ease-in' }, { transform: tf([p0[0], p0[1] + 22], .9), opacity: 0 }], { duration: 520, delay: start + i * gap + rnd(0, 150) }).then(() => dp.remove());
    }
  }
  // slow things coming down around the seat (petals, confetti, glitter), swaying as they fall
  function shower(n, make, rb, { over = 50, fall = [70, 120], ms = [1500, 2600], span = 2400, spread = .7 } = {}) {
    const cx = rb.left + rb.width / 2;
    for (let i = 0; i < n; i++) {
      const el = make(i), x0 = cx + rnd(-1, 1) * rb.width * spread, y0 = rb.top - rnd(10, over), sw = rnd(8, 18) * (i % 2 ? 1 : -1), f = rnd(fall[0], fall[1]), r = rnd(-260, 260);
      play(el, [{ transform: tf([x0, y0], .6, 0), opacity: 0 }, { transform: tf([x0 + sw, y0 + f * .3], 1, r * .3), opacity: 1, offset: .25 }, { transform: tf([x0 - sw, y0 + f * .65], 1, r * .65), opacity: 1, offset: .65 },
        { transform: tf([x0 + sw * .5, y0 + f], .8, r), opacity: 0 }], { duration: rnd(ms[0], ms[1]), delay: rnd(0, span) }).then(() => el.remove());
    }
  }
  // little four-point glints blinking on and around the seat
  function sparkle(n, rb, span, pad = 14) {
    for (let i = 0; i < n; i++) {
      const el = bit('twinkle', {}, '', span + 2500), p = [rnd(rb.left - pad, rb.right + pad), rnd(rb.top - pad, rb.bottom + pad)], s = rnd(.6, 1.3);
      play(el, [{ transform: tf(p, 0, 0), opacity: 0 }, { transform: tf(p, s, 45), opacity: 1, offset: .5 }, { transform: tf(p, 0, 90), opacity: 0 }], { duration: rnd(500, 800), delay: rnd(0, span) }).then(() => el.remove());
    }
  }
  // wisps rising (steam, smoke, a bad smell)
  function wisps(cls, n, from, { rise = [36, 60], ms = [900, 1400], span = 1800, drift = 12 } = {}) {
    for (let i = 0; i < n; i++) {
      const el = bit(cls, {}, '', span + 3000), p = from(i), up = rnd(rise[0], rise[1]), sw = rnd(-drift, drift);
      play(el, [{ transform: tf(p, .4, 0), opacity: 0 }, { transform: tf([p[0] + sw, p[1] - up * .4], .9, sw), opacity: .9, offset: .35 }, { transform: tf([p[0] - sw * .6, p[1] - up * .75], 1.2, -sw), opacity: .6, offset: .7 },
        { transform: tf([p[0] + sw * .4, p[1] - up], 1.5, 0), opacity: 0 }], { duration: rnd(ms[0], ms[1]), delay: rnd(0, span), easing: 'ease-out' }).then(() => el.remove());
    }
  }
  // the seat's own moves for the kind items: a happy hop; for the chilli: a shiver
  function hopSeat(to, px = 8, n = 2) {
    const s = seatEl(to), f = [];
    if (!s) return;
    for (let i = 0; i < n; i++) f.push({ translate: '0 0', offset: i / n, easing: 'cubic-bezier(.2,.8,.4,1)' }, { translate: `0 ${-px * (1 - i * .35)}px`, offset: (i + .45) / n, easing: 'cubic-bezier(.6,0,.8,.4)' });
    f.push({ translate: '0 0' });
    s.animate(f, { duration: 300 * n });
  }
  function shiverSeat(to, ms) {
    const s = seatEl(to), f = [], n = Math.round(ms / 45);
    if (!s) return;
    for (let i = 0; i <= n; i++) { const k = i === n ? 0 : 1 - i / n * .5; f.push({ translate: `${(i % 2 ? 2.5 : -2.5) * k}px ${(i % 3 ? -1 : 1) * k}px` }); }
    s.animate(f, { duration: ms });
  }
  function seeStars(b, rb) {
    const c = [b[0], rb.top - 6], R = Math.max(18, rb.width * .26);
    const orbit = (deg, s, o) => ({ transform: `translate(${c[0]}px, ${c[1]}px) scale(1, .42) rotate(${deg}deg) translate(${R}px, 0) rotate(${-deg}deg) scale(${s}, ${s * 2.38})`, opacity: o });
    return Promise.all([0, 120, 240].map((ph) => {
      const st = bit('star', {}, '★');
      return play(st, [orbit(ph, .4, 0), { ...orbit(ph + 180, 1, 1), offset: .2 }, { ...orbit(ph + 720, 1, 1), offset: .8 }, orbit(ph + 900, .5, 0)], { duration: 1700, easing: 'linear' }).then(() => st.remove());
    }));
  }
  function powAt(p, size) {
    const el = bit('pow', { width: `${size}px`, height: `${size}px`, margin: `${-size / 2}px 0 0 ${-size / 2}px` }), r = rnd(-30, 30);
    play(el, [{ transform: tf(p, .2, r), opacity: 1, easing: 'cubic-bezier(.1,.9,.3,1.2)' }, { transform: tf(p, 1.15, r + 12), opacity: 1, offset: .35 }, { transform: tf(p, 1.3, r + 18), opacity: 0 }], { duration: 340 }).then(() => el.remove());
  }
  // a gentle throw for the kind items: a high, slow arc, no impact
  function loft(el, a, b, { ms = 850, lift = 70, s0 = .6, s1 = 1.15, r0 = -14, r1 = 6 } = {}) {
    sfx('lob');
    const mid = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - lift];
    return play(el, [{ transform: tf(a, s0, r0), opacity: 0 }, { transform: tf(a, s0, r0), opacity: 1, offset: .08, easing: 'cubic-bezier(.2,.7,.5,1)' },
      { transform: tf(mid, (s0 + s1) / 2 + .1, -r0 * .5), opacity: 1, offset: .55, easing: 'cubic-bezier(.4,0,.7,.6)' }, { transform: tf(b, s1, r1), opacity: 1 }], { duration: ms });
  }
  // holds where it is, breathing a little, then fades
  const linger = (el, p, ms, s = 1, sway = 3) => play(el, [{ transform: tf(p, s, 0), opacity: 1 }, { transform: tf(p, s * 1.03, sway), opacity: 1, offset: .25 }, { transform: tf(p, s, -sway), opacity: 1, offset: .5 }, { transform: tf(p, s * 1.03, sway * .6), opacity: 1, offset: .75 },
    { transform: tf(p, s, 0), opacity: 1, offset: .88 }, { transform: tf([p[0], p[1] - 6], s * 1.06, 0), opacity: 0 }], { duration: ms, easing: 'ease-in-out' }).then(() => el.remove());

  const THROW_FX = {
    async coconut({ to, x, a, b, rb, d }) {
      const size = clampTo(rb.width * .5, 44, 64), el = icon(x, size);
      const hit = [b[0] - d[0] * rb.width * .12, b[1] - rb.height * .18];
      await hurl(el, a, hit, { spin: 540 });
      sfx('thud'); buzz(45); knockSeat(to, d, 18); shakeTable(6); ringAt(hit, size * 1.5);
      await play(el, [{ transform: tf(hit, 1.3, 540) }, { transform: tf([hit[0] + d[0] * 3, hit[1] + d[1] * 3], 1.5, 540), offset: .45 }, { transform: tf(hit, 1.3, 540) }], { duration: 95 });   // the hard stop
      const up = [hit[0] - d[0] * 8, hit[1] - 30];
      await play(el, [{ transform: tf(hit, 1.3, 540), easing: 'cubic-bezier(.15,.8,.4,1)' }, { transform: tf(up, 1.2, 585) }], { duration: 170 });
      el.remove();
      // cracks in two: the halves fall away either side, coconut water and bits of shell fly
      fling(icon(x, size, 'half hl'), up, Math.PI * 1.18, 40, 96, 900, -190, 1.2, 1);
      fling(icon(x, size, 'half hr'), up, -Math.PI * .18, 40, 96, 900, 190, 1.2, 1);
      burst(9, () => bit('drop milk'), up, [.12, .88], [26, 58], [50, 90], [550, 850], [-90, 90], [.7, .5]);
      burst(5, () => bit('shell'), up, [.05, .95], [30, 66], [60, 100], [600, 900], [-400, 400], [1, .8]);
      await wait(180);
      await seeStars(b, rb);
    },
    async water({ to, x, a, b, rb }) {
      const size = clampTo(rb.width * .6, 50, 76), el = icon(x, size);
      const over = [b[0] - size * .42, rb.top - size * .5];
      await hurl(el, a, over, { spin: 0, lean: -20, grow: 1.25, ms: 340 });
      play(el, [{ transform: tf(over, 1.25, -20), easing: 'cubic-bezier(.4,0,.8,.6)' }, { transform: tf(over, 1.25, 118) }], { duration: 170 });   // tipped over them
      await wait(90);
      // the water comes down in one sheet
      const w = Math.max(30, rb.width * .42), top = rb.top - size * .28, h = rb.bottom - top + 4;
      const sheet = bit('pour', { width: `${w}px`, height: `${h}px`, margin: `0 0 0 ${-w / 2}px` });
      const col = (y, sy, o = 1) => ({ transform: `translate(${b[0]}px, ${y}px) scale(1, ${sy})`, opacity: o });
      play(sheet, [{ ...col(top, .05), easing: 'cubic-bezier(.5,0,1,.6)' }, { ...col(top, 1), offset: .22 }, { ...col(top, 1), offset: .62, easing: 'ease-in' }, col(top + h, 0, .8)], { duration: 640 }).then(() => sheet.remove());
      await wait(140);
      sfx('splash'); buzz(60); knockSeat(to, [0, 1], 10, 0); shakeTable(4);
      const sp = icon(RX.fx.water, clampTo(rb.width * 1.05, 64, 110));
      play(sp, [{ transform: tf(b, .35), opacity: 1, easing: 'cubic-bezier(.1,.8,.3,1)' }, { transform: tf(b, 1.15), opacity: 1, offset: .35 }, { transform: tf([b[0], b[1] + 8], 1.35), opacity: 0 }], { duration: 620 }).then(() => sp.remove());
      for (let i = 0; i < 16; i++) {
        const side = i % 2 ? 1 : -1, from = [b[0] + side * rnd(0, rb.width * .3), b[1] - rb.height * .2];
        fling(bit('drop'), from, side > 0 ? -Math.PI * rnd(.08, .42) : -Math.PI * rnd(.58, .92), rnd(34, 84), rnd(50, 110), rnd(520, 900), side * rnd(30, 120), rnd(.8, 1.4), .6);
      }
      // left soaked: a wet sheen over the seat, drips off its edge, a puddle under it
      cover('wet', b, rb, 3200);
      const pw = rb.width * 1.15, pud = bit('puddle', { width: `${pw}px`, margin: `-6px 0 0 ${-pw / 2}px` }, '', 6000), pp = [b[0], rb.bottom + 5];
      const pf = (sx, o) => ({ transform: `translate(${pp[0]}px, ${pp[1]}px) scale(${sx}, 1)`, opacity: o });
      play(pud, [pf(.15, 0), { ...pf(1, .9), offset: .16, easing: 'ease-out' }, { ...pf(1.05, .8), offset: .7 }, pf(1.05, 0)], { duration: 3200 }).then(() => pud.remove());
      drips('', rb, 7);
      await wait(330);
      const off = [over[0] - 40, over[1] - 26];   // the empty bucket tumbles off
      await play(el, [{ transform: tf(over, 1.25, 118), opacity: 1, easing: 'cubic-bezier(.15,.75,.4,1)' }, { transform: tf(off, 1.15, 20), opacity: 1, offset: .4, easing: 'cubic-bezier(.55,0,.9,.55)' }, { transform: tf([off[0] - 22, off[1] + 130], 1, -90), opacity: 0 }], { duration: 800 });
      el.remove();
    },
    async egg({ to, x, a, b, rb, d }) {
      const size = clampTo(rb.width * .42, 38, 56), el = icon(x, size);
      const hit = [b[0] - d[0] * rb.width * .1, b[1] - rb.height * .14];
      await hurl(el, a, hit, { spin: 400, grow: 1.2 });
      el.remove();
      sfx('splat'); buzz(30); knockSeat(to, d, 11, 3); shakeTable(3); ringAt(hit, size * 1.2);
      burst(7, () => bit('eggshell'), hit, [.05, .95], [24, 60], [50, 100], [500, 850], [-500, 500], [1, .8]);
      burst(7, () => bit('drop yolk'), hit, [.1, .9], [18, 50], [40, 80], [450, 750], [-60, 60], [.8, .5]);
      // splats wide, then slides slowly down the seat
      const sp = icon(RX.fx.egg, clampTo(rb.width * .9, 60, 104)), low = (dy, sx, sy) => `translate(${hit[0]}px, ${hit[1] + dy}px) scale(${sx}, ${sy}) rotate(0deg)`;
      play(sp, [{ transform: low(0, .15, .15), opacity: 1, easing: 'cubic-bezier(.1,.9,.3,1.3)' }, { transform: low(0, 1.12, 1.12), opacity: 1, offset: .07 }, { transform: low(0, 1, 1), opacity: 1, offset: .13, easing: 'ease-in' },
        { transform: low(24, .95, 1.2), opacity: .95, offset: .8 }, { transform: low(32, .9, 1.3), opacity: 0 }], { duration: 2700 }).then(() => sp.remove());
      drips('yolk', rb, 4, 500, 380);
      wisps('stink', 6, () => [rnd(rb.left + 8, rb.right - 8), rb.top + 4], { span: 1700 });   // it was a rotten one
      await wait(2700);
    },
    async tomato({ to, x, a, b, rb, d }) {
      const size = clampTo(rb.width * .46, 40, 60), el = icon(x, size);
      const hit = [b[0] - d[0] * rb.width * .1, b[1] - rb.height * .1];
      await hurl(el, a, hit, { spin: 320, grow: 1.25 });
      await play(el, [{ transform: `translate(${hit[0]}px, ${hit[1]}px) scale(1.25, 1.25) rotate(320deg)` }, { transform: `translate(${hit[0]}px, ${hit[1]}px) scale(1.6, .9) rotate(320deg)` }], { duration: 60 });   // squashed flat
      el.remove();
      sfx('splat'); buzz(35); knockSeat(to, d, 13, 3); shakeTable(4);
      burst(16, () => bit('drop pulp'), hit, [0, 2], [30, 84], [20, 70], [500, 900], [-90, 90], [.8, .5]);
      burst(7, () => bit('seed'), hit, [0, 2], [20, 60], [30, 70], [500, 800], [-300, 300], [1, .8]);
      const sp = icon(RX.fx.tomato, clampTo(rb.width * .95, 64, 108));
      play(sp, [{ transform: tf(hit, .15, -8), opacity: 1, easing: 'cubic-bezier(.1,.9,.3,1.3)' }, { transform: tf(hit, 1.2, 0), opacity: 1, offset: .08 }, { transform: tf(hit, 1.05, 0), opacity: 1, offset: .14 },
        { transform: tf([hit[0], hit[1] + 6], 1.05, 0), opacity: .95, offset: .75 }, { transform: tf([hit[0], hit[1] + 12], 1.08, 0), opacity: 0 }], { duration: 2300 }).then(() => sp.remove());
      cover('stain', b, rb, 2800);
      drips('pulp', rb, 5, 450, 300);
      await wait(2400);
    },
    async slipper({ to, x, a, b, rb, d }) {
      const size = clampTo(rb.width * .5, 44, 62), el = icon(x, size), side = d[0] >= 0 ? 1 : -1;
      const spot = (s) => [b[0] - s * rb.width * .16, b[1] - rb.height * .12];
      let p = spot(side), rot = 720 * side;
      await hurl(el, a, p, { spin: rot, grow: 1.3, ms: 320 });
      for (let i = 0; i < 3; i++) {   // three slaps, from one side then the other, the last the hardest
        const s = i % 2 ? -side : side, hard = i === 2;
        if (i) {
          const q = spot(s), back = [b[0] - s * (rb.width * .5 + 30), b[1] - rb.height * .5 - 18];
          await play(el, [{ transform: tf(p, 1.3, rot), easing: 'cubic-bezier(.2,.8,.4,1)' }, { transform: tf(back, 1.4, rot - s * 80), offset: .6, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: tf(q, 1.3, rot + s * 30) }], { duration: hard ? 360 : 270 });
          p = q; rot += s * 30;
        }
        sfx(hard ? 'slapHard' : 'slap'); buzz(hard ? 55 : 30); knockSeat(to, [s, .15], hard ? 26 : 16, hard ? 9 : 6); shakeTable(hard ? 6 : 3); powAt(p, size * (hard ? 1.9 : 1.4));
        await play(el, [{ transform: tf(p, 1.3, rot) }, { transform: tf([p[0] + s * 4, p[1] + 2], 1.5, rot), offset: .45 }, { transform: tf(p, 1.3, rot) }], { duration: hard ? 120 : 85 });
      }
      seeStars(b, rb);
      const s = side;   // the last slap came from this side: it flies off the other way
      await play(el, [{ transform: tf(p, 1.3, rot), opacity: 1, easing: 'cubic-bezier(.15,.75,.4,1)' }, { transform: tf([p[0] + s * 70, p[1] - 90], 1.1, rot + s * 400), opacity: 1, offset: .5, easing: 'cubic-bezier(.55,0,.9,.55)' },
        { transform: tf([p[0] + s * 120, p[1] + 60], .9, rot + s * 800), opacity: 0 }], { duration: 900 });
      el.remove();
      await wait(800);
    },
    async chilli({ to, x, a, b, rb }) {
      const size = clampTo(rb.width * .5, 44, 62), el = icon(x, size);
      await hurl(el, a, b, { spin: 300, grow: 1.25, ms: 380 });
      knockSeat(to, [0, 1], 5, 0);
      play(el, [{ transform: tf(b, 1.25, 300), opacity: 1 }, { transform: tf(b, 1.4, 290), opacity: 1, offset: .3 }, { transform: tf(b, .2, 340), opacity: 0 }], { duration: 420 }).then(() => el.remove());   // down the hatch
      await wait(300);
      sfx('sizzle'); buzz([25, 50, 25, 50, 25, 50, 25, 50, 40]);
      cover('hot', b, rb, 2700, 3); shiverSeat(to, 2400);
      for (let i = 0; i < 16; i++) {   // flames along the top of the seat
        const f = bit('flame', {}, '', 6000), p = [rnd(rb.left + 8, rb.right - 8), rb.top + 5], sw = rnd(-6, 6), s = rnd(.8, 1.5);
        play(f, [{ transform: tf(p, .3, 0), opacity: 0 }, { transform: tf([p[0] + sw, p[1] - 14], s, sw), opacity: 1, offset: .3 }, { transform: tf([p[0] - sw, p[1] - 26], s * .9, -sw), opacity: .9, offset: .65 }, { transform: tf([p[0], p[1] - 40], .3, 0), opacity: 0 }],
          { duration: rnd(500, 750), delay: rnd(0, 1900) }).then(() => f.remove());
      }
      [-1, 1].forEach((s) => {   // steam out of both ears
        for (let i = 0; i < 5; i++) {
          const pf = bit('puff', {}, '', 6000), p = [s > 0 ? rb.right - 2 : rb.left + 2, b[1] - rb.height * .15];
          play(pf, [{ transform: tf(p, .3, 0), opacity: 0 }, { transform: tf([p[0] + s * 22, p[1] - 4], .9, 0), opacity: .95, offset: .3 }, { transform: tf([p[0] + s * 52, p[1] - 20], 1.7, 0), opacity: 0 }], { duration: 620, delay: 150 + i * 380, easing: 'ease-out' }).then(() => pf.remove());
        }
      });
      burst(8, () => bit('drop'), [b[0], rb.top + 4], [.1, .9], [24, 54], [40, 80], [500, 800], [-60, 60], [.6, .4]);   // sweat
      await wait(2500);
      wisps('puff smoke', 5, () => [rnd(rb.left + 10, rb.right - 10), rb.top], { span: 500, rise: [40, 70] });
      await wait(1400);
    },
    async garland({ to, x, a, b, rb }) {
      const size = clampTo(rb.width * .75, 56, 86), el = icon(x, size, '', 9000);
      const over = [b[0], b[1] - rb.height * .9 - 22];
      await loft(el, a, over, { ms: 900, lift: 70, s1: 1.25, r0: -25, r1: 6 });
      const sq = (p, sx, sy, r) => `translate(${p[0]}px, ${p[1]}px) scale(${sx}, ${sy}) rotate(${r}deg)`;
      await play(el, [{ transform: sq(over, 1.25, 1.25, 6), easing: 'cubic-bezier(.5,0,.8,.5)' }, { transform: sq([b[0], b[1] + 4], 1.12, .9, 0), offset: .55, easing: 'ease-out' }, { transform: sq([b[0], b[1] - 6], .98, 1.04, -3), offset: .78 }, { transform: sq(b, 1, 1, 0) }], { duration: 520 });
      sfx('chime'); buzz(20); hopSeat(to); cover('glow', b, rb, 4300, 6);
      shower(16, () => bit('petal', {}, '', 9000), rb, { span: 2600 });
      sparkle(8, rb, 3200);
      await linger(el, b, 4300);
    },
    async ponnada({ to, x, a, b, rb }) {
      const size = clampTo(rb.width * .8, 60, 94), el = icon(x, size, '', 9000);
      const over = [b[0], rb.top - size * .35];
      await loft(el, a, over, { ms: 850, lift: 60, s0: .4, s1: 1.2, r0: -40, r1: 0 });
      const sq = (p, sx, sy) => `translate(${p[0]}px, ${p[1]}px) scale(${sx}, ${sy}) rotate(0deg)`;
      // shaken out wide, then laid over the shoulders
      await play(el, [{ transform: sq(over, 1.2, 1.2) }, { transform: sq([over[0], over[1] - 8], 1.6, .85), offset: .35, easing: 'ease-in' }, { transform: sq(b, .95, 1.18), offset: .72, easing: 'ease-out' }, { transform: sq(b, 1, 1) }], { duration: 620, easing: 'ease-out' });
      sfx('chime'); buzz(20); hopSeat(to); cover('glow', b, rb, 4300, 6);
      sparkle(14, rb, 3400);
      await linger(el, b, 4300, 1, 1.5);
    },
    async crown({ to, x, a, b, rb }) {
      const size = clampTo(rb.width * .45, 40, 62), el = icon(x, size, '', 9000);
      const top = [b[0], rb.top - size * .26], high = onScreen([b[0], rb.top - size * 1.5 - 24]), R = size * 3.2;
      await loft(el, a, high, { ms: 800, lift: 50, s1: 1.3, r0: -30, r1: 0 });
      const rays = bit('rays', { width: `${R}px`, height: `${R}px`, margin: `${-R / 2}px 0 0 ${-R / 2}px` }, '', 9000);   // light behind it, turning
      play(rays, [{ transform: tf(high, .2, 0), opacity: 0 }, { transform: tf(high, 1, 40), opacity: .9, offset: .12 }, { transform: tf(high, 1, 90), opacity: .9, offset: .22 }, { transform: tf(top, 1.1, 260), opacity: .65, offset: .6 }, { transform: tf(top, 1.25, 440), opacity: 0 }], { duration: 4600 }).then(() => rays.remove());
      await wait(420);   // hangs in the light for a moment
      setTimeout(() => { sfx('chime'); sfx('sparkle'); buzz(25); knockSeat(to, [0, 1], 6, 0); sparkle(8, rb, 300, 6); }, 280);
      const sq = (p, sx, sy) => `translate(${p[0]}px, ${p[1]}px) scale(${sx}, ${sy}) rotate(0deg)`;
      await play(el, [{ transform: sq(high, 1.3, 1.3), easing: 'cubic-bezier(.6,0,1,.6)' }, { transform: sq([top[0], top[1] + 3], 1.25, .85), offset: .4, easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: sq([top[0], top[1] - 14], 1.05, 1.12), offset: .6, easing: 'cubic-bezier(.6,0,1,.6)' },
        { transform: sq(top, 1.12, .95), offset: .78, easing: 'ease-out' }, { transform: sq([top[0], top[1] - 5], 1.1, 1.1), offset: .89, easing: 'ease-in' }, { transform: sq(top, 1.1, 1.1) }], { duration: 700 });
      cover('glow', b, rb, 3800, 6);
      sparkle(14, rb, 3000);
      await linger(el, top, 3800, 1.1, 2);
    },
    async clap({ to, x, a, b, rb }) {
      const size = clampTo(rb.width * .5, 44, 64), el = icon(x, size, '', 7000), spot = [b[0], rb.top - size * .3], beats = 7, beat = 190;
      await loft(el, a, spot, { ms: 650, lift: 50, s1: 1.1, r0: 0, r1: 0 });
      // more hands join in on either side
      const hands = [[el, spot, 1.1, 0]];
      [-1, 1].forEach((s) => {
        const h = icon(x, size * .78, '', 7000), p = [b[0] + s * (rb.width * .5 + size * .18), b[1] - rb.height * .15];
        play(h, [{ transform: tf(p, 0, s * 25), opacity: 0 }, { transform: tf(p, 1, s * 12), opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,.9,.3,1.3)' });
        hands.push([h, p, 1, s * 12]);
      });
      await wait(200);
      buzz(Array.from({ length: beats * 2 - 1 }, (_, i) => (i % 2 ? beat - 18 : 18)));
      hopSeat(to, 6, 4);
      shower(22, (i) => bit('confetti', { background: ['#F4A23C', '#FBF6E9', '#D9A93A', '#C2394A', '#6FB53A', '#4FA3E0'][i % 6] }, '', 7000), rb, { over: 70, span: 1300, ms: [1300, 2100], spread: .8 });
      for (let k = 0; k < beats; k++) {
        hands.forEach(([h, p, s, r], j) => {
          if (!j) sfx('clap');
          play(h, [{ transform: tf(p, s, r) }, { transform: tf(p, s * 1.32, r), offset: .35, easing: 'ease-out' }, { transform: tf(p, s, r) }], { duration: beat - 20, delay: j * 30 });
          burst(3, () => bit('tick'), [p[0], p[1] - size * .3], [.2, .8], [16, 30], [0, 6], [260, 360], [0, 0], [1, .6]);
        });
        await wait(beat);
      }
      await Promise.all(hands.map(([h, p, s, r]) => play(h, [{ transform: tf(p, s, r), opacity: 1 }, { transform: tf([p[0], p[1] - 10], s * 1.1, r), opacity: 0 }], { duration: 350 }).then(() => h.remove())));
      await wait(900);
    },
    async payasam({ to, x, a, b, rb }) {
      const size = clampTo(rb.width * .45, 42, 62), el = icon(x, size, '', 9000), spot = [b[0], rb.top - size * .3];
      await loft(el, a, [spot[0], spot[1] - 18], { ms: 950, lift: 40, s1: 1.15, r0: 0, r1: 0 });   // carried in level: not a drop spilled
      const sq = (p, sx, sy) => `translate(${p[0]}px, ${p[1]}px) scale(${sx}, ${sy}) rotate(0deg)`;
      await play(el, [{ transform: sq([spot[0], spot[1] - 18], 1.15, 1.15), easing: 'ease-in' }, { transform: sq(spot, 1.2, 1), offset: .5, easing: 'ease-out' }, { transform: sq([spot[0], spot[1] - 4], 1.1, 1.15), offset: .75 }, { transform: sq(spot, 1.1, 1.1) }], { duration: 300 });
      sfx('slurp'); buzz(15); cover('glow', b, rb, 4200, 6);
      setTimeout(() => hopSeat(to, 5, 3), 500);
      wisps('puff steam', 10, () => [spot[0] + rnd(-size * .2, size * .2), spot[1] - size * .35], { span: 3200, rise: [30, 54], drift: 8 });
      for (let i = 0; i < 5; i++) {   // they love it
        const h = bit('heart', {}, '♥', 9000), p = [b[0] + rnd(-rb.width * .4, rb.width * .4), rb.top + 4], sw = rnd(8, 16) * (i % 2 ? 1 : -1);
        play(h, [{ transform: tf(p, .2, 0), opacity: 0 }, { transform: tf([p[0] + sw, p[1] - 22], 1, sw), opacity: 1, offset: .3 }, { transform: tf([p[0] - sw, p[1] - 46], 1.1, -sw), opacity: .9, offset: .7 }, { transform: tf([p[0], p[1] - 66], .9, 0), opacity: 0 }],
          { duration: 1500, delay: 500 + i * 480 }).then(() => h.remove());
      }
      await linger(el, spot, 4200, 1.1, 1.5);
    },
    async fireworks({ to, x, a, b, rb }) {
      const COLS = ['#F4A23C', '#FBF6E9', '#F4C542', '#E8506A', '#7ED957', '#5BB8F0', '#C89BFF'];
      const pts = [[b[0], rb.top - 56], [b[0] - rb.width * .5, rb.top - 26], [b[0] + rb.width * .5, rb.top - 36], [b[0] + rb.width * .1, rb.top - 78]].map((p) => onScreen(p, 44));
      const shell = async (p, k) => {
        await wait(k * 330);
        const col = COLS[(k * 2 + 1) % COLS.length], deg = Math.atan2(p[1] - a[1], p[0] - a[0]) * 180 / Math.PI + 90, rk = bit('rocket', { background: `linear-gradient(${col}, rgba(255,255,255,0))` }, '', 6000);
        await play(rk, [{ transform: tf(a, .6, deg), opacity: 0 }, { transform: tf(a, 1, deg), opacity: 1, offset: .1 }, { transform: tf(p, 1, deg), opacity: 1 }], { duration: 430, easing: 'cubic-bezier(.2,.7,.4,1)' });
        rk.remove();
        sfx('boom'); buzz(25); ringAt(p, 46);
        if (!k) { const pic = icon(x, clampTo(rb.width, 80, 130), '', 6000); play(pic, [{ transform: tf(p, .15, 0), opacity: 1, easing: 'ease-out' }, { transform: tf(p, 1.25, 20), opacity: .95, offset: .45 }, { transform: tf([p[0], p[1] + 10], 1.45, 30), opacity: 0 }], { duration: 950 }).then(() => pic.remove()); cover('glow', b, rb, 1900, 6); hopSeat(to, 6, 2); }
        const n = k ? 16 : 22, R = Math.max(46, rb.width * (k ? .5 : .7));
        for (let i = 0; i < n; i++) {   // an outer ring that droops as it dies, and a tighter inner one
          const c = COLS[(i + k) % COLS.length], ang = -Math.PI * 2 * (i / n);
          fling(bit('spark', { background: c, boxShadow: `0 0 6px 1px ${c}` }, '', 6000), p, ang, R * rnd(.85, 1.05), rnd(16, 34), rnd(800, 1100), 0, 1.1, .3);
          if (i % 2) fling(bit('spark', { background: '#fff', boxShadow: `0 0 5px 1px ${col}` }, '', 6000), p, ang + .2, R * .5, rnd(8, 18), rnd(600, 800), 0, .8, .2);
        }
      };
      await Promise.all(pts.map(shell));
      shower(14, () => bit('twinkle', {}, '', 7000), rb, { over: 60, span: 700, ms: [1100, 1700], fall: [50, 100] });   // the glitter coming down
      await wait(1900);
    }
  };
  async function flyThrow(from, to, item) {
    const x = RX.throws.find((t) => t.id === item), ra = seatBox(from), rb = seatBox(to), run = THROW_FX[item];
    if (!x || !ra || !rb || !run) return;
    const a = centre(ra), b = centre(rb);
    await run({ to, x, a, b, rb, d: unit(a, b) });
  }
  function showSticker(from, id) {
    const s = RX.stickers.find((x) => x.id === id), r = seatBox(from);
    if (!s || !r) return;
    const el = fxEl(esc(s.text), 'sticker');
    sfx('pop');
    const p = [r.left + r.width / 2, r.top + 4];
    el.animate([{ transform: `${at(p, .2)} translate(-50%, -100%)`, opacity: 0 }, { transform: `${at(p, 1.1)} translate(-50%, -100%)`, opacity: 1, offset: .1 },
      { transform: `${at(p, 1)} translate(-50%, -100%)`, offset: .18 }, { transform: `${at(p, 1)} translate(-50%, -100%)`, opacity: 1, offset: .85 },
      { transform: `${at([p[0], p[1] - 16], 1)} translate(-50%, -100%)`, opacity: 0 }], { duration: 2000, fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove());
  }
  socket.on('thrown', ({ from, to, item } = {}) => { if (!rxMuted() && room) flyThrow(from, to, item); });
  socket.on('stickered', ({ from, id } = {}) => { if (!rxMuted() && room) showSticker(from, id); });
  // four-colour deck: a per-player option, remembered in the browser
  const setDeck = (on) => { document.body.classList.toggle('four', on); $('deckBtn').textContent = on ? T('2-colour deck') : T('4-colour deck'); };
  setDeck(store.get('g56deck', '') === '4');
  // theme: Classic or one of the others, a per-player option (style.css, "themes"); both lists stay in step
  const THEMES = ['classic', 'aurora', 'noir', 'brahmaputra', 'serpentine', 'core2'];
  function setTheme(t) {
    const th = THEMES.includes(t) ? t : 'classic';
    if (th === 'classic') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th;
    document.querySelectorAll('.theme-sel').forEach((el) => { el.value = th; });
  }
  setTheme(store.get('g56theme', 'classic'));
  document.querySelectorAll('.theme-sel').forEach((el) => (el.onchange = () => { store.set('g56theme', el.value); setTheme(el.value); }));
  $('botsBtn').onclick = () => openModal(`<h2>${T('Meet the bots')}</h2>${botCards(false)}<div class="row"><button class="btn" data-close>${T('Close')}</button></div>`, true);
  $('deckBtn').onclick = () => { const on = !document.body.classList.contains('four'); store.set('g56deck', on ? '4' : '2'); setDeck(on); };
  // language: English or Malayalam, a per-player option (lang.js); everything on screen is redrawn
  document.querySelectorAll('.lang-btn').forEach((b) => (b.onclick = () => {
    Lang.toggle();
    setDeck(document.body.classList.contains('four'));
    syncFs();
    renderLobby();
    renderAccount();
    if (room) render();
  }));
  syncFs();
  $('leaveBtn').onclick = () => {
    socket.emit('leave');
    room = null;
    history.replaceState(null, '', '/');
    $('rail').classList.remove('open');
    show('lobby');
  };
  $('chatForm').onsubmit = (e) => {
    e.preventDefault();
    const t = $('chatInput').value.trim();
    if (t) socket.emit('chat', { text: t });
    $('chatInput').value = '';
  };
  $('lastTrickBtn').onclick = () => {
    const g = room && room.game;
    if (!g || !g.lastTrick) return toast(T('No trick has been completed yet.'));
    openModal(`
      <h2>${T('Last trick')}</h2>
      <p>${T('{0} won it for {1} ({2} pts).', nameBtn(g.lastTrick.winner), teamName(g.lastTrick.winner % 2), g.lastTrick.points)}</p>
      <div class="mini-trick">${g.lastTrick.cards.map((x) => `
        <figure class="${x.seat === g.lastTrick.winner ? 'win' : ''}">${cardHTML(x.card)}<figcaption>${nameBtn(x.seat)}</figcaption></figure>`).join('')}
      </div>
      <div class="row"><button class="btn primary" data-close>${T('Close')}</button></div>`, true);
  };

  $('teamNamesBtn').onclick = () => {
    if (room.mySeat === null && !room.isHost) return toast(T('Sit down first to rename the teams.'));
    openModal(`<h2>${T('Team names')}</h2>
      <p class="sub">${T('Shown to everyone at this table.')}</p>
      <div class="team-edit">
        ${[0, 1].map((t) => `<label class="field t${t}"><span>${esc(TEAM_DEFAULT[t])}</span><input id="teamName${t}" maxlength="14" value="${teamName(t)}" placeholder="${esc(TEAM_DEFAULT[t])}"></label>`).join('')}
      </div>
      <div class="row"><button class="btn primary" id="teamNamesSave">${T('Save')}</button><button class="btn" data-close>${T('Cancel')}</button></div>`, true);
    $('teamName0').focus();
    const save = () => {
      [0, 1].forEach((t) => { const v = $(`teamName${t}`).value.trim(); if (v !== rawTeam(t)) socket.emit('teamName', { team: t, name: v }); });
      closeModal();
    };
    $('teamNamesSave').onclick = save;
    $('modalBody').querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); }));
  };

  // Match won: a trophy fills the screen for a few seconds (or until tapped), then the result modal follows.
  const TROPHY = `<svg viewBox="0 0 120 130" aria-hidden="true">
    <defs><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE9A6"/><stop offset=".45" stop-color="#E2B33C"/><stop offset="1" stop-color="#9A6A1A"/></linearGradient>
    <linearGradient id="gold2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6D77A"/><stop offset="1" stop-color="#B3802A"/></linearGradient></defs>
    <path d="M22 18h76l-4 34c-3 18-16 30-34 30S31 70 28 52z" fill="url(#gold)"/>
    <path d="M22 18c-14 0-18 10-14 20 3 9 10 16 20 17l-2-10c-5-1-10-5-11-10-1-5 1-9 7-9z M98 18c14 0 18 10 14 20-3 9-10 16-20 17l2-10c5-1 10-5 11-10 1-5-1-9-7-9z" fill="url(#gold2)"/>
    <rect x="52" y="82" width="16" height="16" fill="url(#gold2)"/>
    <path d="M38 98h44c4 0 6 3 6 6v6H32v-6c0-3 2-6 6-6z" fill="url(#gold)"/>
    <rect x="28" y="110" width="64" height="10" rx="3" fill="#7A2026"/>
    <path d="M34 22q6 26 20 44" stroke="#FFF6D6" stroke-width="4" stroke-linecap="round" fill="none" opacity=".75"/>
    <path d="M60 36l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#7A2026" opacity=".85"/></svg>`;
  // Kunukku: the loser's ear-drop. An ear with a coconut-leaf rib looped over it and a baby coconut dangling
  // below the lobe; the hanging part (g.kun-drop) swings.
  const KUNUKKU = `<svg viewBox="0 0 60 86" aria-hidden="true">
    <defs><radialGradient id="kunG" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#B9E36A"/><stop offset=".55" stop-color="#6FB53A"/><stop offset="1" stop-color="#3C8526"/></radialGradient></defs>
    <path d="M12 31C9 13 25 4 38 8c12 4 15 18 10 30-4 10-9 14-12 20-4 9-19 9-22-1-2-7 0-16-2-26z" fill="#F6C59C" stroke="#7A4A22" stroke-width="2" stroke-linejoin="round"/>
    <path d="M20 29c0-10 9-14 17-11 7 3 8 12 4 20-3 6-7 9-9 13" fill="none" stroke="#DDA070" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M24 35c4-3 9-1 9 4 0 4-4 6-5 10-1 3-5 3-6 0" fill="#E9AE82" stroke="#C98658" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M13 21c1 12 9 15 15 22" stroke="#5E8A2E" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <g class="kun-drop">
      <path d="M28 43c5 6 8 11 12 17" stroke="#5E8A2E" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M45 42c1 6 0 12-3 18" stroke="#8A6A32" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M31 69c0-10 21-10 21 0 0 9-4 15-10.500 15S31 78 31 69z" fill="url(#kunG)" stroke="#245E1B" stroke-width="1.4"/>
      <path d="M32 65q3-7 9.500-7t9.500 7q-3-2-4.750 0-2.250-2.500-4.750 0-2.500-2.500-4.750 0-1.750-2-4.750 0z" fill="#A39545" stroke="#5E4A1C" stroke-width=".9" stroke-linejoin="round"/>
      <ellipse cx="36.500" cy="71" rx="1.800" ry="4" fill="#fff" opacity=".4" transform="rotate(-14 36.500 71)"/>
    </g></svg>`;
  const KUNUKKU_TIP = 'Kunukku: lost the last match. Comes off when this player bids and makes a contract, or when the team wins the match.';
  // Kunukku kayaral: after the champions screen a giant kunukku drops in, then one flies to every seat of the
  // losing team and lands there. The seats' own kunukkus stay hidden (#seats.kun-pending) until the landing.
  function kunukkuKayaral(team, after) {
    if (skipChain) { $('seats').classList.remove('kun-pending'); return after && after(); }
    const old = $('kayaral'); if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'kayaral'; el.className = 'kayaral';
    el.innerHTML = `<div class="kay-card"><span class="kunukku huge">${KUNUKKU}</span>
      <div class="kicker">${T('Kunukku kayari!')}</div><div class="team t${team}">${teamName(team)}</div><div class="sub">${T('wears the kunukku')}</div></div>`;
    document.body.appendChild(el);
    let done = false;
    const land = () => { $('seats').classList.remove('kun-pending'); $('seats').classList.add('kun-landed'); setTimeout(() => $('seats').classList.remove('kun-landed'), 900); };
    const end = () => { if (done) return; done = true; land(); el.remove(); after && after(); };
    el.onclick = end;
    chainFinish = end;
    setTimeout(() => {
      if (done) return;
      const from = el.querySelector('.kunukku').getBoundingClientRect();
      el.classList.add('fly');
      const seats = [...document.querySelectorAll(`#seats .seat.t${team}:not(.empty)`)];
      const STEP = 220, FLY = 1150;
      seats.forEach((seat, i) => {
        const k = seat.querySelector('.kunukku'), sr = seat.getBoundingClientRect();
        const to = k ? k.getBoundingClientRect() : { left: sr.right - 22, top: sr.bottom - 10, width: 46, height: 66 };
        const f = document.createElement('span');
        f.className = 'kunukku flyer'; f.innerHTML = KUNUKKU;
        f.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px`;
        el.appendChild(f);
        const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
        const sc = to.width / from.width, spin = i % 2 ? -360 : 360;
        f.animate([
          { transform: 'translate(0,0) scale(1) rotate(0deg)' },
          { transform: `translate(${dx * .45}px,${dy * .45 - 140}px) scale(${(1 + sc) / 1.6}) rotate(${spin * .6}deg)`, offset: .55 },
          { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(${spin}deg)` }
        ], { duration: FLY, delay: i * STEP, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'both' });
      });
      setTimeout(end, FLY + Math.max(0, seats.length - 1) * STEP + 80);
    }, 1900);
  }
  if (location.hostname === 'localhost') window.demoKunukku = (t = 0) => kunukkuKayaral(t);
  // Who takes the kunukku off: several seats at once is always one team (match won, or first hand made), else one player.
  const shedWho = (seats) => (seats.length > 1 ? teamName(room.seats[seats[0]].team) : nameBtn(seats[0]));
  // Kunukku comes off: it is plucked from each seat in `shedding`, flies to the middle of the table and
  // breaks into pieces there, under a "Kunukku oori!" caption.
  function kunukkuSmash(after) {
    smashQueued = false;
    const seats = [...shedding];
    const els = seats.map((i) => document.querySelector(`#seats .seat[data-seat="${i}"] .kunukku`)).filter(Boolean);
    shedding.clear();
    if (!els.length || skipChain) { if (els.length) renderSeats(room.game); after && after(); return; }
    const m = $('mat').getBoundingClientRect(), cx = m.left + m.width / 2, cy = m.top + m.height / 2;
    const u = Math.min(m.width, m.height) / 4;
    const layer = document.createElement('div');
    layer.className = 'kun-smash';
    const STEP = 320, FLY = 1000, rnd = (a, b) => a + Math.random() * (b - a);
    layer.innerHTML = `<div class="kun-cap" style="left:${cx}px;top:${cy + u * .9}px;--d:${FLY}ms"><div class="kicker">${T('Kunukku oori!')}</div>
      <div class="team t${room.seats[seats[0]].team}">${shedWho(seats)}</div></div>`;
    document.body.appendChild(layer);
    const COLS = ['#6FB53A', '#3C8526', '#B9E36A', '#F4EFD8', '#F4EFD8', '#A39545', '#F6C59C'];
    const burst = () => {
      const ring = document.createElement('i');
      ring.className = 'kun-ring'; ring.style.cssText = `left:${cx}px;top:${cy}px`;
      layer.appendChild(ring);
      ring.animate([{ transform: 'scale(.2)', opacity: .95 }, { transform: `scale(${(u / 22).toFixed(2)})`, opacity: 0 }], { duration: 480, easing: 'ease-out', fill: 'forwards' });
      for (let n = 0; n < 22; n++) {
        const p = document.createElement('i'), w = rnd(.16, .4) * u, a = rnd(0, Math.PI * 2), d = rnd(.5, 1.5) * u;
        const tx = Math.cos(a) * d, ty = Math.sin(a) * d, rot = rnd(-540, 540);
        p.className = 'kun-shard';
        p.style.cssText = `left:${cx - w / 2}px;top:${cy - w / 2}px;width:${w}px;height:${w * rnd(.6, 1.1)}px;background:${COLS[n % COLS.length]};`
          + `clip-path:polygon(${rnd(0, 30)}% ${rnd(0, 30)}%, ${rnd(70, 100)}% ${rnd(0, 40)}%, ${rnd(55, 100)}% ${rnd(65, 100)}%, ${rnd(0, 35)}% ${rnd(70, 100)}%)`;
        layer.appendChild(p);
        p.animate([
          { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
          { transform: `translate(${tx * .75}px,${ty * .75 - u * .35}px) rotate(${rot * .6}deg)`, opacity: 1, offset: .5 },
          { transform: `translate(${tx}px,${ty + u * .6}px) rotate(${rot}deg)`, opacity: 0 }
        ], { duration: rnd(800, 1200), easing: 'cubic-bezier(.2,.6,.5,1)', fill: 'forwards' });
      }
    };
    els.forEach((k, n) => {
      const from = k.getBoundingClientRect();
      const f = document.createElement('span');
      f.className = 'kunukku flyer'; f.innerHTML = KUNUKKU;
      f.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px`;
      layer.appendChild(f);
      const dx = cx - (from.left + from.width / 2), dy = cy - (from.top + from.height / 2);
      const sc = Math.max(1.5, Math.min(3, u * .8 / from.width)), spin = n % 2 ? -540 : 540;
      f.animate([
        { transform: 'translate(0,0) scale(1) rotate(0deg)' },
        { transform: 'translate(0,-10px) scale(1.3) rotate(-16deg)', offset: .14 },
        { transform: 'translate(0,-16px) scale(1.3) rotate(14deg)', offset: .26 },
        { transform: `translate(${dx * .5}px,${dy * .5 - u}px) scale(${sc}) rotate(${spin * .55}deg)`, offset: .68, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { transform: `translate(${dx}px,${dy}px) scale(${sc * .85}) rotate(${spin}deg)` }
      ], { duration: FLY, delay: n * STEP, fill: 'both' });
      setTimeout(() => { f.remove(); burst(); }, FLY + n * STEP);
    });
    renderSeats(room.game);   // the flyers stand in for the seats' own from here
    let done = false;
    const finish = () => { if (done) return; done = true; layer.remove(); after && after(); };
    chainFinish = finish;
    setTimeout(finish, FLY + (els.length - 1) * STEP + 1800);   // a little longer than the shards, to read the caption
  }
  if (location.hostname === 'localhost') window.demoSmash = (...seats) => { seats.forEach((i) => shedding.add(i)); renderSeats(room.game); kunukkuSmash(); };
  // matchWin: the big six-second "Champions" version; otherwise a shorter one for the hand's winner.
  // Clean sweep: the losing team did not take a single point. A burst of suit signs and the score slammed in.
  function sweep(team, loser, score, all56, after) {
    if (skipChain) return after && after();
    const old = $('sweep'); if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'sweep'; el.className = `sweep t${team}${all56 ? ' all' : ''}`;
    const signs = ['♠', '♥', '♣', '♦'];
    const bits = Array.from({ length: all56 ? 56 : 32 }, (_, i) => `<i class="${i % 2 ? 'red' : ''}" style="--a:${Math.round(Math.random() * 360)}deg;--d:${Math.round(34 + Math.random() * 46)}vmin;--t:${(Math.random() * (all56 ? 1.6 : .7)).toFixed(2)}s">${signs[i % 4]}</i>`).join('');
    el.innerHTML = `<div class="burst">${bits}</div>
      <div class="sweep-card"><div class="score">${score}</div>
        <div class="kicker">${all56 ? T('All 56 points!') : T('Clean sweep!')}</div><div class="team">${teamName(team)}</div>
        <div class="sub">${T('{0} did not get a single point', teamName(loser))}</div></div>`;
    document.body.appendChild(el);
    $('table').classList.add('shake'); setTimeout(() => $('table').classList.remove('shake'), 900);
    let done = false;
    const finish = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.remove(); after && after(); }, 380); };
    el.onclick = finish;
    chainFinish = finish;
    setTimeout(finish, all56 ? 4600 : 3200);
  }
  // The chips of a settled hand are taken from the paying team's pile (beside its captain) to the receiving team's.
  // Made to hurt: the losers' seats dim and their pile trembles; each chip is wrenched off the top of their pile
  // (it wobbles, resists, then is yanked away), their pile flinches and a red "−1" rises; at the end their pile slumps.
  // The server has already moved the chips, so the old counts are held meanwhile (chipHold).
  function chipsFly(payer, receiver, amount, tables, after) {
    const stackOf = (t) => document.querySelector(`#seats .seat[data-seat="${capSeat(t)}"] .stack`);
    const from = stackOf(payer), to = stackOf(receiver);
    let finished = false;
    const finishFly = () => {
      if (finished) return; finished = true;
      chipHold = null; chipPain = null;
      document.querySelectorAll('.chipfly, .chiploss, .handrig').forEach((e) => e.remove());
      if (room && room.game) { renderScores(room.game); renderSeats(room.game); }
      after && after();
    };
    if (!from || !to || !(amount > 0) || payer === receiver || skipChain) return finishFly();
    holdChips(payer, receiver, amount, tables);
    chipPain = payer;
    chainFinish = finishFly;
    const paint = (t) => {
      const s = stackOf(t);
      if (s) { s.querySelector('b').textContent = chipHold[t]; s.querySelector('.tower').innerHTML = towerHtml(chipHold[t]); }
      $(`tables${t}`).textContent = chipsText(chipHold[t]);
    };
    const kick = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
    document.querySelectorAll(`#seats .seat.t${payer}`).forEach((e) => e.classList.add('pain'));
    paint(payer); paint(receiver);
    kick(from, 'dread');
    // A hand in the winners' sleeve reaches across, grabs the chips and pulls them home: "tease and snap"
    // (a sneak, a pause, a dart); from 4 chips a "heavy drop" (the hand sags under the stack, a deeper thud).
    const WAIT = 800, heavy = amount >= 4, bang = (sounds) => sounds.forEach(([n, t]) => setTimeout(() => sfx(n), t));
    const ptOf = (t) => { const s = stackOf(t), r = (s.querySelector('.tower i') || s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    setTimeout(() => {
      if (!chipHold || !stackOf(payer) || !stackOf(receiver)) return;
      const P = ptOf(payer), R = ptOf(receiver), [ux, uy] = unit(R, P), vx = -uy, vy = ux;
      const ang = Math.atan2(uy, ux) * 180 / Math.PI, REACH = innerWidth <= 700 || innerHeight <= 500 ? 14 : 22;   // the chips sit just past the fingertips
      const at = ([x, y], dx = 0, dy = 0, sc = 1) => ({ transform: `translate(${x - ux * REACH + dx}px,${y - uy * REACH + dy}px) scale(${sc})` });
      const far = Math.max(innerWidth, innerHeight) * .45 + 120, S = [R[0] - ux * far, R[1] - uy * far], M = [(P[0] + R[0]) / 2, (P[1] + R[1]) / 2];
      const rig = document.createElement('div');
      rig.className = `handrig t${receiver}`;
      rig.innerHTML = `<div class="hand-o" style="transform:rotate(${ang}deg)"><span class="hand-chips t${payer}" style="transform:translate(-50%,-50%) rotate(${-ang}deg)">${'<i></i>'.repeat(Math.min(amount, 8))}${amount > 8 ? `<b>${amount}</b>` : ''}</span>${HAND_SVG}</div>`;
      document.body.appendChild(rig);
      const move = (frames, duration, easing) => rig.animate(frames, { duration, easing, fill: 'forwards' });
      const GRAB = heavy ? 520 : 560, DROP = 1380, OUT = heavy ? 540 : 520;
      // reach in from behind the winners' pile
      if (heavy) move([at(S), at(P, 0, -4)], GRAB, 'cubic-bezier(.2,.9,.3,1)');
      else {
        const N = [S[0] + (P[0] - S[0]) * .28 + vx * 10, S[1] + (P[1] - S[1]) * .28 + vy * 10];
        move([at(S), { ...at(N), offset: .35 }, { ...at(N, -vx * 6, -vy * 6), offset: .52 }, at(P, 0, -4)], GRAB, 'cubic-bezier(.25,.9,.3,1)');
      }
      bang(heavy ? [['swish', 0]] : [['swishIn', 0], ['swish', 180]]);
      // grab: the chips leave the losers' pile
      setTimeout(() => {
        if (!chipHold) return;
        rig.classList.add('grab');
        chipHold[payer] -= amount; paint(payer); kick(stackOf(payer), 'flinch');
        const m = document.createElement('span');
        m.className = 'chiploss'; m.textContent = `−${amount}`;
        m.style.cssText = `left:${P[0] - 14}px;top:${P[1] - 40}px`;
        document.body.appendChild(m);
        m.animate([{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { transform: 'translateY(-14px) scale(1.25)', opacity: 1, offset: .2 },
          { transform: 'translateY(-46px) scale(1)', opacity: 0 }], { duration: 1100, easing: 'ease-out', fill: 'both' }).onfinish = () => m.remove();
        bang([[heavy ? 'clackLow' : 'clack', 0], ['swishBack', 20]]);
        if (heavy) move([at(P, 0, -4), { ...at(P, -ux * 6, 4), offset: .14 }, { ...at(M, 0, -12), offset: .55 }, at(R, 0, -10)], DROP - GRAB, 'cubic-bezier(.4,.1,.25,1)');
        else move([at(P, 0, -4), { ...at(M, 0, -20, 1.05), offset: .48 }, at(R, 0, -10)], DROP - GRAB, 'cubic-bezier(.5,0,.15,1)');
      }, GRAB);
      // drop on the winners' pile, then the hand leaves the way it came
      setTimeout(() => {
        if (!chipHold) return;
        rig.classList.remove('grab'); rig.classList.add('dropped');
        chipHold[receiver] += amount; paint(receiver); kick(stackOf(receiver), 'bump');
        bang(heavy ? [['clackLow', 0], ['clack', 50], ['clack', 110]] : [['clack', 0], ['clack', 60]]);
        move([at(R, 0, -10), at(S)], OUT, 'ease-in');
        kick(stackOf(payer), 'slump');
        setTimeout(() => { rig.remove(); setTimeout(finishFly, 500); }, OUT);
      }, DROP);
    }, calmMotion ? 0 : WAIT);
  }
  // the hand, drawn pointing right with the palm centre at (0,0): open, or closed on the chips; the sleeve takes the team colour
  const HAND_SVG = `<svg class="hand" viewBox="0 0 120 80" aria-hidden="true">
    <g class="h-open"><rect x="64" y="16" width="32" height="9" rx="4.5" transform="rotate(-14 64 20)"/><rect x="68" y="27" width="36" height="9.5" rx="4.7" transform="rotate(-4 68 31)"/>
      <rect x="68" y="39" width="35" height="9.5" rx="4.7" transform="rotate(5 68 43)"/><rect x="62" y="50" width="29" height="8.5" rx="4.2" transform="rotate(15 62 54)"/>
      <rect x="52" y="53" width="22" height="10" rx="5" transform="rotate(38 52 58)"/><rect x="34" y="20" width="42" height="40" rx="16"/></g>
    <g class="h-grab"><rect x="38" y="21" width="44" height="38" rx="16"/><rect x="66" y="21" width="18" height="9" rx="4.5"/><rect x="68" y="30" width="20" height="9.5" rx="4.7"/>
      <rect x="68" y="39.5" width="19" height="9.5" rx="4.7"/><rect x="64" y="49" width="16" height="8.5" rx="4.2"/><rect x="52" y="47" width="24" height="10" rx="5" transform="rotate(-12 52 52)"/></g>
    <path class="h-sleeve" d="M -28 18 L 36 21 L 36 59 L -28 62 Z"/><rect class="h-cuff" x="28" y="19" width="11" height="42" rx="3"/></svg>`;
  if (location.hostname === 'localhost') {
    window.demoSweep = (t = 0, all = false) => sweep(t, 1 - t, all ? '56 – 0' : '40 – 0', all);
    window.demoChips = (payer = 0, n = 3) => chipsFly(payer, 1 - payer, n, room.game ? room.game.tables : [12 - n, 12 + n]);
  }

  function celebrate(team, matchWin, sub, after) {
    if (skipChain) return after && after();
    const old = $('cheer'); if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'cheer'; el.className = `cheer t${team}${matchWin ? ' match' : ''}`;
    const bits = Array.from({ length: matchWin ? 70 : 36 }, (_, i) => `<i style="--x:${Math.random() * 100}%;--d:${(Math.random() * 1.6).toFixed(2)}s;--t:${(2.6 + Math.random() * 2).toFixed(2)}s;--r:${Math.round(Math.random() * 720 - 360)}deg;--s:${(.6 + Math.random() * .9).toFixed(2)}" class="c${i % 5}"></i>`).join('');
    el.innerHTML = `<div class="confetti">${bits}</div>
      <div class="cheer-card"><div class="rays"></div><div class="trophy">${TROPHY}</div>
        <div class="kicker">${matchWin ? T('Champions') : T('Hand won')}</div><div class="team">${teamName(team)}</div><div class="sub">${sub}</div>
        <div class="tap">${T('tap to continue')}</div></div>`;
    document.body.appendChild(el);
    let done = false;
    const finish = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.remove(); after && after(); }, 420); };
    el.onclick = finish;
    chainFinish = finish;
    setTimeout(finish, matchWin ? 6000 : 3800);
  }
  if (location.hostname === 'localhost') window.demoWin = (t = 0, match = true) => celebrate(t, match, match ? 'wins the match' : 'takes 2 chips');

  // ------------------------------------------------------------ bidding controls
  $('bidMinus').onclick = () => { bidVal = Math.max(bidVal - 1, room.game.legal.bid.minBid); renderBidPanel(); };
  $('bidPlus').onclick = () => { bidVal = Math.min(bidVal + 1, 56); renderBidPanel(); };
  $('passBtn').onclick = () => socket.emit('bid', { type: 'pass' });
  // "Pass by default": ticked while the others call, it passes for me on each of my turns for the rest of this
  // hand (it works with the tab in the background). It switches itself off with the next hand, and when a
  // pass is not allowed (I must open) or the decision is mine alone (my own raise window).
  let autoPass = false, autoPassHand = null, autoPassSent = '';
  function autoPassStep() {
    const g = room && room.game, seated = room && room.mySeat != null, auction = !!(g && seated && (g.phase === 'bidding' || g.phase === 'selfraise'));
    if (!auction || g.handNo !== autoPassHand) { autoPass = false; autoPassHand = g ? g.handNo : null; }
    const myTurn = auction && g.turn === room.mySeat;
    if (autoPass && myTurn) {
      const key = `${g.handNo}:${g.bidding.actions.length}`;
      if (g.phase === 'bidding' && g.legal && g.legal.bid && g.legal.bid.pass) {
        if (key !== autoPassSent) { autoPassSent = key; socket.emit('bid', { type: 'pass' }); }
      } else { autoPass = false; toast(T('Pass by default is off: this call is yours to make'), 4000); }
    }
    $('autoPass').classList.toggle('hidden', !auction || (myTurn && !autoPass));
    $('autoPass').classList.toggle('on', autoPass);
    $('autoPassBox').checked = autoPass;
  }
  $('autoPassBox').onchange = (e) => { autoPass = e.target.checked; autoPassStep(); };
  $('doubleBtn').onclick = () => socket.emit('bid', { type: 'double' });
  $('redoubleBtn').onclick = () => socket.emit('bid', { type: 'redouble' });

  // ------------------------------------------------------------ helpers
  function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  // bots' names follow the language; a player's own name is shown as typed
  // a seat's name as a button that opens that player's card (profile, guest card or bot card)
  const nameBtn = (seat) => `<button type="button" class="namebtn" data-seatcard="${seat}">${esc(nameOf(seat))}</button>`;
  function nameOf(seat) { const s = room.seats[seat]; return s && s.name ? (s.kind === 'bot' ? Lang.botName(s.name) : s.name) : T('Seat {0}', seat + 1); }
  const rawTeam = (t) => T((room && room.teamNames && room.teamNames[t]) || TEAM_DEFAULT[t]);   // "Team A" follows the language, a typed name does not
  function teamName(t) { return esc(rawTeam(t)); }   // always used inside HTML
  const N = () => (room && room.players) || 6;
  function rel(seat) { return room.mySeat === null ? seat : (seat - room.mySeat + N()) % N(); }
  const seatPos = () => N() === 8 ? (narrow() ? (shortArena() ? SEAT_POS8_SHORT : SEAT_POS8_NARROW) : SEAT_POS8) : (narrow() ? SEAT_POS_NARROW : SEAT_POS);
  const trickPos = () => (N() === 8 ? (narrow() ? TRICK_POS8_NARROW : TRICK_POS8) : TRICK_POS);
  // The team's captain seat: 0 (Team A) and 3 (Team B), so the chips fly across the table. 6 players: facing each other;
  // 8 players: a diagonal (the seats straight across and corner to corner are on the same team there).
  const capSeat = (team) => team * 3;
  // hasJack=false renders suit-first ("Hearts 30"): the caller lacks the Jack of that suit.
  // Bid buttons and seat bubbles: the suit name sits next to its sign, keeping the Jack order ("31 Spade ♠" / "Spade ♠ 31"). Returns HTML.
  const SUIT_ONE = named({ S: 'Spade', H: 'Heart', D: 'Diamond', C: 'Club' });
  function suitBtnText(v, s, hasJack) {
    if (s === 'NT') return `${v} NT`;
    const named = `<span class="sname">${SUIT_ONE[s]}</span> ${SYM[s]}`;
    return hasJack ? `${v} ${named}` : `${named} ${v}`;
  }
  function bidText(v, s, hasJack = true) { return s === 'NT' ? `${v} NT` : hasJack ? `${v} ${SYM[s]}` : `${SYM[s]} ${v}`; }
  // wrap suit symbols so hearts/diamonds show red and all suits a little larger
  const SYM_SUIT = { '♠': 'S', '♥': 'H', '♦': 'D', '♣': 'C' };
  function colourSuits(html) { return html.replace(/[♠♣♥♦]/g, (m) => `<span class="suit ${RED.has(SYM_SUIT[m]) ? 'red' : 'black'} su-${SYM_SUIT[m]}">${m}</span>`); }
  function actionText(a) {
    if (a.type === 'bid') return (a.change ? T('Change to ') : '') + bidText(a.value, a.suit, a.hasJack);
    if (a.type === 'plus') return T('Plus {0} ({1})', a.n, bidText(a.value, a.suit, a.hasJack));
    if (a.type === 'ns') return T('{0} NS (no {1})', a.value, SYM[a.ns]);
    return T({ pass: 'Pass', double: 'Double', redouble: 'Redouble' }[a.type]);
  }
  // A seat's call bubble, as HTML with suit names (actionText stays plain for the history and chat).
  function actionNamed(a) {
    if (a.type === 'bid') return (a.change ? T('Change to ') : '') + suitBtnText(a.value, a.suit, a.hasJack);
    if (a.type === 'plus') return T('Plus {0} ({1})', a.n, suitBtnText(a.value, a.suit, a.hasJack));
    if (a.type === 'ns') return T('{0} NS (no {1})', a.value, `<span class="sname">${SUIT_ONE[a.ns]}</span> ${SYM[a.ns]}`);
    return actionText(a);
  }
  function cardHTML(c, extra = '') {
    return `<div class="card ${sc(c.suit)} ${extra}" aria-label="${T('{0} of {1}', c.rank, SUIT_NAME[c.suit])}">
      <span class="r">${c.rank}</span><span class="s1">${SYM[c.suit]}</span>
      ${POINTS[c.rank] ? `<span class="pt">${POINTS[c.rank]}</span>` : ''}<span class="s2">${SYM[c.suit]}</span>
      <span class="r r2">${c.rank}</span><span class="s1 s3">${SYM[c.suit]}</span></div>`;
  }
  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }
  // ------------------------------------------------------------ card review (worked out on the server)
  // Best possible and played out are the bidding team's points with perfect play by everyone, all cards visible;
  // "you gave away" is the sum of what my own cards cost against that, next to the table average for the hand.
  const gaveText = (mine, avg) => (mine === 1 ? T('You gave away 1 point · table average {0}', avg) : T('You gave away {0} points · table average {1}', mine, avg));
  const gradeText = (mine, avg) => T(mine < avg - 0.5 ? 'better than the table' : mine > avg + 0.5 ? 'more than the table' : 'about the table average');
  function reviewHTML(rv, c, team) {
    if (!rv) return '';
    let body;
    if (rv.pending) body = `<p class="sub">${T('Reviewing the cards…')}</p>`;
    else if (rv.none) body = `<p class="sub">${T(rv.none === 'players' ? 'Review is not available on 8-player tables yet' : 'No review for this hand')}</p>`;
    else {
      body = `<p>${T('Best possible for {0}: {1} (bid {2})', team, `<b>${rv.best}</b>`, c.value)}</p>`;
      if (rv.stopped) body += `<p>${T('Played out: {0} would have finished with {1}', team, `<b>${rv.playedOut}</b>`)}</p>`;
      if (rv.mine != null) body += `<p class="mine">${gaveText(rv.mine, rv.avg)} <span class="grade">${gradeText(rv.mine, rv.avg)}</span></p>`;
    }
    return `<h3>${T('Review, with all cards visible')}</h3>${body}`;
  }
  // A room update may carry this hand's review: fill the result box if it is open, else (box closed already, or
  // a new hand under way) a toast for a seated player. While the end-of-hand screens still play, wait for the box.
  function reviewArrived() {
    const rv = room && room.review, g = room && room.game;
    if (!rv) return;
    const box = $('reviewBox');
    if (box && box.dataset.key === rv.key) {
      box.innerHTML = reviewHTML(rv, g.result.contract, teamName(g.result.contract.team));
      if (!rv.pending) reviewSeen.add(rv.key);
      return;
    }
    if (rv.pending || rv.none || rv.mine == null || reviewSeen.has(rv.key)) return;
    const sameHand = g && g.handNo === rv.handNo && (g.phase === 'handover' || g.phase === 'matchover');
    if (sameHand && !reviewBoxes.has(rv.key)) return;   // its result box has not opened yet
    reviewSeen.add(rv.key);
    toast(rv.mine === 1 ? T('Hand {0} review: you gave away 1 point · table average {1}', rv.handNo, rv.avg)
      : T('Hand {0} review: you gave away {1} points · table average {2}', rv.handNo, rv.mine, rv.avg), 6000);
  }
  function openModal(html, closable, kind = 'info') {
    $('modalBody').innerHTML = html;
    $('modal').dataset.kind = kind;
    $('modal').classList.remove('hidden');
    $('modal').dataset.closable = closable ? '1' : '';
    $('modalBody').querySelectorAll('[data-close]').forEach((b) => (b.onclick = closeModal));
    // Start / Next ignore taps in the first half second, so a tap meant for what was there before cannot deal a hand
    const openedAt = Date.now(), armed = (fn) => () => { if (Date.now() - openedAt >= 500) fn(); };
    $('modalBody').querySelectorAll('[data-start]').forEach((b) => (b.onclick = armed(() => { closeModal(); socket.emit('start'); })));
    $('modalBody').querySelectorAll('[data-next]').forEach((b) => (b.onclick = armed(() => { closeModal(); socket.emit('nextHand'); })));
    $('modalBody').querySelectorAll('[data-hands]').forEach((b) => (b.onclick = showDealtHands));
    $('modalBody').querySelectorAll('[data-reset]').forEach((b) => (b.onclick = () => { closeModal(); socket.emit('resetChips'); }));
  }
  function closeModal() { $('modal').classList.add('hidden'); $('modalBody').innerHTML = ''; }
  $('modal').onclick = (e) => { if (e.target === $('modal') && $('modal').dataset.closable) closeModal(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('modal').dataset.closable) closeModal(); });

  // ------------------------------------------------------------ render
  function render() {
    const g = room.game;
    $('handsBtn').classList.toggle('hidden', !(g && g.dealt));
    $('concedeBtn').classList.toggle('hidden', !(g && g.phase === 'playing' && room.mySeat !== null && !room.concede));
    $('resetChipsBtn').classList.toggle('hidden', !(g && room.isHost));
    $('reactBtn').classList.toggle('hidden', !(room.reactions && room.mySeat !== null));
    if (room.mySeat === null || (rxTarget !== null && room.seats[rxTarget].kind === 'empty')) closeReactPanel();
    $('table').classList.toggle('rx-on', !!(room.reactions && room.mySeat !== null));
    $('roomCode').textContent = room.fixed ? T('{0}-player table', room.players) : room.code;
    $('codeChip').classList.toggle('fixed', !!room.fixed);
    // my own auction: the bid panel keeps its room until play starts, so the table does not jump on every turn
    $('table').classList.toggle('auction', !!(g && (g.phase === 'bidding' || g.phase === 'selfraise') && room.mySeat != null));
    $('table').classList.toggle('p8', N() === 8);
    $('table').classList.toggle('nogame', !g);   // before the first deal there are no cards: the table takes their room
    renderScores(g);
    renderWatchers();
    renderSeats(g);
    renderPhaseModal(g);   // before the mat and rail: a new result starts the end-of-hand chain, which keeps them quiet
    renderCenter(g);
    renderTrick(g);
    renderHand(g);
    renderBidPanel();
    renderSelfRaise();
    renderRail(g);
    renderConcedeModal(g);
    const myTurn = g && g.turn !== null && g.turn === room.mySeat;
    document.title = myTurn ? T('● Your turn · 56') : T('56 · Kerala card table');
  }

  function renderWatchers() {
    const w = room.watchers || [];
    const el = $('watchChip');
    el.classList.toggle('hidden', !w.length);
    if (!w.length) return;
    el.innerHTML = `<span class="eye">👁</span> ${T('{0} watching', w.length)}`;
    el.title = T('Watching: {0}', w.join(', '));
    el.onclick = () => toast(T('Watching: {0}', w.join(', ')));
  }

  function renderScores(g) {
    for (const t of [0, 1]) {
      $(`tname${t}`).textContent = rawTeam(t);
      $(`tables${t}`).textContent = chipsText(chipsNow(g, t));
      $(`hpts${t}`).textContent = g && g.contract ? T('{0} pts', g.points[t]) : '';
    }
    const c = g && !(g.result && g.result.void) && g.contract;   // a void hand has no contract to chase
    $('contractChip').classList.toggle('hidden', !c);
    if (c) {
      const [win, lose] = c.value >= 56 ? [4, 5] : c.value >= 48 ? [3, 4] : c.value >= 40 ? [2, 3] : [1, 2];
      $('contractChip').innerHTML = `${T('<b>{0}</b> needs {1}{2} for {3}', nameBtn(c.seat), colourSuits(esc(bidText(c.value, c.suit, c.hasJack))), c.mult > 1 ? ` ×${c.mult}` : '', teamName(c.team))}
        <span class="stake">${T('wins {0}, loses {1} chips', win * c.mult, lose * c.mult)}</span>`;
    }
  }

  // On touch screens the seat actions stay hidden until the seat is tapped; a tap elsewhere closes them.
  let openSeat = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;           // let the button's own click go through
    const el = e.target.closest('.seat');
    const next = el ? Number(el.dataset.seat) : null;
    if (next !== openSeat) { openSeat = next; if (room) renderSeats(room.game); }
  });
  function renderSeats(g) {
    const host = room.isHost;
    const lastBy = {};
    if (g && g.phase === 'bidding') g.bidding.actions.forEach((a) => (lastBy[a.seat] = a));
    $('seats').innerHTML = room.seats.map((s) => {
      const [x, y] = seatPos()[rel(s.seat)];
      const isMe = s.seat === room.mySeat;
      const cls = ['seat', `t${s.team}`];
      if (s.kind === 'empty') cls.push('empty');
      // one captain's seat per team (capSeat): a marker only, the team's chips are kept beside them
      const cap = s.seat === capSeat(s.team);
      if (cap) cls.push('cap');
      const stack = cap ? `<span class="stack" title="${T('Team captain. The team chips are kept here')}"><b>${chipsNow(g, s.team)}</b><span class="tower">${towerHtml(chipsNow(g, s.team))}</span></span>` : '';
      if (g && chipPain === s.team) cls.push('pain');
      if (isMe) cls.push('me');
      if (g) cls.push('ingame');
      if (openSeat === s.seat) cls.push('open');
      if (s.kind === 'human' && !s.connected) cls.push('away');
      if (g && g.turn === s.seat) cls.push('turn');
      const tookTrick = g && g.phase === 'playing' && g.trick.complete && g.trick.winner === s.seat;
      if (tookTrick) cls.push('won');
      // the call bubble faces the mat: below the seats across the table, beside the seats at the ends
      if (y < 15) cls.push('top'); else if (y <= 85) cls.push(x < 50 ? 'left' : 'right');
      if (y >= 15 && y <= 85 && Math.abs(y - 50) > 10) cls.push(y < 50 ? 'upper' : 'lower');   // corner seats (8 players on a phone: their chip pile)
      let said = '';
      const a = lastBy[s.seat];
      if (tookTrick) said = `<div class="said won">${g.trick.points ? T('takes {0} pts', g.trick.points) : T('takes the trick')}</div>`;
      else if (a) {
        const k = [];
        if (a.type === 'pass') k.push('quiet');
        if (a.type === 'double' || a.type === 'redouble') k.push('dbl');
        if (a.suit && a.suit !== 'NT') k.push(sc(a.suit));
        if (g.bidding.high && g.bidding.high.seat === s.seat && a.type !== 'pass') k.push('high');
        said = `<div class="said ${k.join(' ')}">${actionNamed(a)}</div>`;
      }
      else if (g && g.contract && g.contract.seat === s.seat && g.phase === 'playing')
        said = `<div class="said ${sc(g.contract.suit)}">${suitBtnText(g.contract.value, g.contract.suit, g.contract.hasJack)}</div>`;

      let body;
      if (s.kind === 'empty') {
        body = `<div class="nm">${T('Open seat')}</div><div class="meta">${teamName(s.team)}${cap ? ' · ' + T('captain seat') : ''}</div>
          <div class="seat-actions">
            <button class="btn small" data-sit="${s.seat}">${T('Sit here')}</button>
            ${host ? `<button class="btn small ghost" data-bot="${s.seat}">${T('Add bot')}</button>` : ''}
          </div>`;
      } else {
        const meta = [];
        const anyBot = !g && s.kind === 'bot' && !s.picked;   // named only when the match starts
        if (s.kind === 'bot') meta.push(anyBot ? T('chosen at the deal') : T('bot') + (!g && BOT_CHAR[s.name] && room.botStyle === 'mixed' ? ' · ' + CHAR_NAME[BOT_CHAR[s.name]] : ''));
        if (s.kind === 'human' && !s.connected) meta.push(T('away'));
        const toks = [];
        if (cap) toks.push(`<span class="tok capt" title="${T('Team captain. The team chips are kept here')}">★</span>`);
        // "deals" / "opens" matter for the auction (and "opens" until the first lead); in play they would cover the card count
        const auction = g && (g.phase === 'bidding' || g.phase === 'selfraise');
        const firstLead = g && g.phase === 'playing' && g.trickNo === 0 && !g.trick.cards.length;
        if (auction && g.dealer === s.seat) toks.push(`<span class="tok" title="${T('Dealt this hand')}">${T('deals')}</span>`);
        if ((auction || firstLead) && (g.dealer + 1) % N() === s.seat) toks.push(`<span class="tok" title="${T('Opens the bidding and leads the first trick')}">${T('opens')}</span>`);
        let actions = '';
        const seated = room.mySeat !== null;
        if (s.kind === 'bot' && !isMe)
          actions += `<button class="btn small" data-sit="${s.seat}" title="${seated && g ? T('Move here; a bot takes your current seat') : T('Play this seat')}">${seated && g ? T('Move here') : T('Take seat')}</button>`;
        if (host && !g && s.kind === 'bot') actions += `<button class="btn small ghost" data-bot="${s.seat}">${T('Change')}</button>`;
        if (host && !g && s.kind === 'bot') actions += `<button class="btn small ghost" data-unbot="${s.seat}">${T('Remove')}</button>`;
        // any seated player (or the host) may remove / replace another player
        if (s.kind === 'human' && !isMe && (host || seated))
          actions += `<button class="btn small ghost" data-kick="${s.seat}">${g ? T('Replace with bot') : T('Remove')}</button>`;
        body = `${s.kunukku || shedding.has(s.seat) ? `<span class="kunukku" title="${T(KUNUKKU_TIP)}">${KUNUKKU}</span>` : ''}${g && g.phase === 'playing' && !firstLead ? `<span class="cnt" title="${T('Cards in hand')}">${g.handCounts[s.seat]}</span>` : ''}${toks.length ? `<div class="toks">${toks.join('')}</div>` : ''}
          <div class="nm">${anyBot ? '' : `<button type="button" class="avwrap" data-seatcard="${s.seat}" aria-label="${T('Profile')}">${avHtml(s)}</button>`}<div class="who${[...nameOf(s.seat)].length > 12 ? ' long' : ''}">${anyBot ? T('Any bot') : nameBtn(s.seat)}${(() => {   // under the name, small: tick + rating, "you". The name line keeps the whole name.
            const sub = [];
            if (s.kind === 'bot' && s.rating != null && !anyBot) sub.push(`<span class="rt" title="${T('Rating')}">${s.rating}${s.provisional ? '?' : ''}</span>`);
            if (s.verified) sub.push(`<span class="tick" title="${T('Registered player')}">✓</span>${s.rating != null && !anyBot ? `<span class="rt" title="${T('Rating')}">${s.rating}${s.provisional ? '?' : ''}</span>` : ''}`);
            const tuned = `${g && s.tuned ? `<svg viewBox="0 0 16 16" width=".85em" height=".85em" fill="currentColor" style="vertical-align:-.08em"><title>${T('Bids with numbers tuned on human play')}</title><circle cx="8" cy="5" r="3.2"/><path d="M2 15c0-3.6 2.7-5.6 6-5.6s6 2 6 5.6z"/></svg>` : ''}`;
            if (tuned) meta.push(tuned);   // a bot's mark sits with its "bot · Bold" line
            if (isMe) sub.push(`<span class="you">${T('you')}</span>`);
            return sub.length ? `<div class="sub">${sub.join('<i>·</i>')}</div>` : '';
          })()}${meta.length ? `<div class="meta">${meta.join(' ')}</div>` : ''}</div></div>
          ${actions ? `<div class="seat-actions">${actions}</div>` : ''}`;
      }
      return `<div class="${cls.join(' ')}" data-seat="${s.seat}" style="left:${x}%;top:${y}%" title="${teamName(s.team)}">${said}${stack}${body}</div>`;
    }).join('');
    $('seats').querySelectorAll('[data-sit]').forEach((b) => (b.onclick = () => socket.emit('sit', { seat: b.dataset.sit, name: myName() })));
    $('seats').querySelectorAll('[data-bot]').forEach((b) => (b.onclick = () => pickBot(Number(b.dataset.bot))));
    $('seats').querySelectorAll('[data-unbot]').forEach((b) => (b.onclick = () => socket.emit('setBot', { seat: b.dataset.unbot, on: false })));
    $('seats').querySelectorAll('[data-kick]').forEach((b) => (b.onclick = () => socket.emit('kick', { seat: b.dataset.kick })));
    keepSeatsOnScreen();
  }

  // Side seats are centred on a point near the screen edge; on a narrow phone a wide seat (name plus
  // buttons, or the kunukku hanging off its corner) spills past it. Measure each one and nudge it sideways until it fits.
  function keepSeatsOnScreen() {
    const vw = document.documentElement.clientWidth, pad = 4;
    const zoom = parseFloat(getComputedStyle($('table')).zoom) || 1;   // big screens zoom the table: --nudge is in its own px
    $('seats').querySelectorAll('.seat').forEach((el) => {
      el.style.setProperty('--nudge', '0px');
      // the seat box plus what hangs off its corners (chip pile, kunukku)
      const boxes = [el, ...el.querySelectorAll(':scope > .kunukku, :scope > .stack')].map((e) => e.getBoundingClientRect()).filter((b) => b.width);   // a hidden pile is 0x0 at the screen's corner
      const left = Math.min(...boxes.map((b) => b.left)), right = Math.max(...boxes.map((b) => b.right));
      const dx = left < pad ? pad - left : right > vw - pad ? vw - pad - right : 0;
      if (dx) el.style.setProperty('--nudge', `${Math.round(dx / zoom)}px`);
    });
  }
  // the bid panel opening or closing changes the table's height without a window resize: move the 8 seats between
  // the oval and the three rows when it crosses the line
  let wasShort = null;
  new ResizeObserver(() => {
    const s = shortArena();
    if (s !== wasShort) { wasShort = s; if (room && room.game !== undefined && N() === 8 && narrow()) renderSeats(room.game); }
  }).observe(document.querySelector('.arena'));

  const STYLE_TEXT = named({ mixed: 'Mixed: each bot keeps its own temperament (hover a bot for it)', defensive: 'Defensive: bid low, rarely raise or go for levels', medium: 'Medium: balanced (default)', aggressive: 'Aggressive: bid up, support partner, go for 40 / 48 / 56' });
  function botStyleHtml() {
    if (!room.isHost) return `<div class="sub">${T('Bots: ')}${esc(T(room.botStyle || 'mixed'))}</div>`;
    return `<label class="sub">${T('Bots: ')}<select id="botStyle" title="${esc(STYLE_TEXT[room.botStyle] || '')}">${['mixed', 'defensive', 'medium', 'aggressive']
      .map((s) => `<option value="${s}" ${s === room.botStyle ? 'selected' : ''}>${T(s)}</option>`).join('')}</select></label>`;
  }
  function wireBotStyle() { const el = $('botStyle'); if (el) el.onchange = () => socket.emit('botStyle', { style: el.value }); }

  function showDealtHands() {
    const g = room.game;
    if (!g || !g.dealt) return toast(T('Hands are shown only after the hand is over.'));
    const c = g.contract;
    openModal(`<h2>${T('Hand {0}: the deal', g.handNo)}</h2>
      <p class="sub">${T('{0} played {1}. {2} dealt.', nameBtn(c.seat), bidText(c.value, c.suit, c.hasJack), nameBtn(g.dealer))}</p>
      <div class="deal-list">${g.dealt.map((cards, seat) => `
        <div class="deal-row t${seat % 2} ${seat === c.seat ? 'bidder' : ''}">
          <div class="who t${seat % 2}">${nameBtn(seat)}</div>
          <div class="deal-cards">${cards.map((x) => cardHTML(x)).join('')}</div>
        </div>`).join('')}</div>
      <div class="row"><button class="btn primary" data-close>${T('Close')}</button></div>`, true);
  }
  $('handsBtn').onclick = showDealtHands;
  $('concedeBtn').onclick = () => {
    const g = room.game; if (!g || g.phase !== 'playing' || room.mySeat === null) return;
    const me = room.mySeat % 2, c = g.contract;
    const mates = room.seats.filter((s) => s.seat !== room.mySeat && s.team === me && s.kind === 'human' && s.connected).length;
    openModal(`<h2>${T('Concede this hand?')}</h2>
      <p>${T(me === c.team ? '{0} gives up and pays {1} to {2}, as if the bid had gone down.' : '{0} gives up and pays {1} to {2}, as if the bid had been made.', teamName(me), concedeStake(g, me), teamName(1 - me))}</p>
      ${mates ? `<p class="sub">${T('A teammate has to agree before the hand ends.')}</p>` : ''}
      <div class="row"><button class="btn warn" id="concedeGo">${T('Concede')}</button><button class="btn" data-close>${T('Play on')}</button></div>`, true);
    $('concedeGo').onclick = () => { closeModal(); socket.emit('concede', { action: 'propose' }); };
  };
  function concedeStake(g, team) {
    const c = g.contract, made = team !== c.team;
    const n = (c.value >= 56 ? (made ? 4 : 5) : c.value >= 48 ? (made ? 3 : 4) : c.value >= 40 ? (made ? 2 : 3) : (made ? 1 : 2)) * c.mult;
    return chipsText(n);
  }
  const chipsText = (n) => T(n === 1 ? '{0} chip' : '{0} chips', n);
  // Pending concede request on my team: the proposer waits, the others answer. Opponents never get room.concede.
  let lastConcedeKey = null;
  function renderConcedeModal(g) {
    const cc = room.concede;
    const key = cc && g && g.phase === 'playing' ? `${g.handNo}:${cc.by}` : null;
    if (key === lastConcedeKey) return;
    lastConcedeKey = key;
    if (!key) { if ($('modal').dataset.kind === 'concede') closeModal(); return; }
    const team = cc.team;
    if (cc.by === room.mySeat) {
      openModal(`<h2>${T('Waiting for a teammate')}</h2>
        <p>${T('Your concede request is with the rest of {0}. The hand ends when one of them agrees.', teamName(team))}</p>
        <div class="row"><button class="btn" id="concedeWithdraw">${T('Withdraw')}</button></div>`, false, 'concede');
      $('concedeWithdraw').onclick = () => socket.emit('concede', { action: 'withdraw' });
    } else {
      openModal(`<h2>${T('Concede the hand?')}</h2>
        <p>${T('<b>{0}</b> wants {1} to give up this hand and pay {2} to {3}.', nameBtn(cc.by), teamName(team), concedeStake(g, team), teamName(1 - team))}</p>
        <div class="row"><button class="btn warn" id="concedeAgree">${T('Agree')}</button><button class="btn" id="concedeDecline">${T('Play on')}</button></div>`, false, 'concede');
      $('concedeAgree').onclick = () => socket.emit('concede', { action: 'agree' });
      $('concedeDecline').onclick = () => socket.emit('concede', { action: 'decline' });
    }
  }
  $('resetChipsBtn').onclick = () => openModal(`<h2>${T('Reset chips?')}</h2><p>${T('Both teams go back to {0} chips. The current hand continues.', room.game ? room.game.settings.startingTables : 12)}</p>
    <div class="row"><button class="btn primary" data-reset>${T('Reset')}</button><button class="btn" data-close>${T('Cancel')}</button></div>`, true);

  let lastHighKey = '';
  function renderCenter(g) {
    const c = $('center');
    const mi = $('matInfo');
    // trump / lead sit in the middle of the mat while a trick is on it (no card ever lands there); above the
    // "Trick n" line while the trick is empty. Near the edge they were hidden under cards and call bubbles.
    $('mat').classList.toggle('trick-on', !!(g && g.phase === 'playing' && g.trick.cards.length));
    if (g && g.phase === 'playing' && g.contract) {
      const lead = g.trick.cards.length ? g.trick.cards[0].card.suit : null;
      mi.innerHTML = `<span>${g.contract.suit === 'NT' ? T('No trump') : T('Trump {0}', colourSuits(SYM[g.contract.suit]))}</span>${lead ? `<span>${T('Lead {0}', colourSuits(SYM[lead]))}</span>` : ''}`;
    } else mi.innerHTML = '';
    c.classList.toggle('pre', !g);   // before the deal (8 players on a phone: moved below the middle seats)
    if (!g) {
      const humans = room.seats.filter((s) => s.kind === 'human').length;
      c.innerHTML = `<div class="big">${T('Table {0}', esc(room.code))}</div>
        <div class="sub note">${T(room.fixed ? '{0} of {1} seated; empty seats become bots when the host deals.' : '{0} of {1} seated. Send the code to friends; empty seats become bots when the host deals.', humans, N())}</div>
        ${botStyleHtml()}
        ${room.isHost ? `<button class="btn primary" id="startBtn">${T('Deal the first hand')}</button>` : `<div class="sub">${T('Waiting for the host to deal.')}</div>`}`;
      const sb = $('startBtn');
      if (sb) sb.onclick = () => socket.emit('start');
      wireBotStyle();
      return;
    }
    if (g.phase === 'bidding') {
      // The mat holds only the standing bid; each player's own call sits beside their seat.
      const h = g.bidding.high;
      const waiting = g.turn === room.mySeat ? T('Your call') : T('{0} to call', `<span class="who t${g.turn % 2}">${nameBtn(g.turn)}</span>`);
      const dbl = g.bidding.doubled ? `<span class="dbl">${g.bidding.doubled === 2 ? T('Redoubled') : T('Doubled')}</span>` : '';
      const hk = h ? `${g.handNo}:${h.seat}:${h.value}:${h.suit}` : '';
      const pulse = h && hk !== lastHighKey ? ' pulse' : '';
      lastHighKey = hk;
      c.innerHTML = h
        ? `<div class="bidval${pulse}">${colourSuits(suitBtnText(h.value, h.suit, h.hasJack))}</div>
           <div class="sub"><span class="who t${h.seat % 2}">${nameBtn(h.seat)}</span> ${dbl}</div>
           <div class="sub wait">${waiting}</div>`
        : `<div class="sub">${T('Hand {0}', g.handNo)}</div><div class="sub wait">${waiting}</div>`;
      return;
    }
    if (g.phase === 'selfraise') {
      const h = g.bidding.high;
      const who = `<span class="who t${g.turn % 2}">${nameBtn(g.turn)}</span>`;
      const line = g.turn === room.mySeat
        ? (g.bidding.doubled ? T('You won the bid (doubled) — keep it, raise, or change suit') : T('You won the bid — keep it or raise to a higher tier'))
        : (g.bidding.doubled ? T('{0} won the bid (doubled) — deciding whether to keep, raise or change suit', who) : T('{0} won the bid — deciding whether to raise', who));
      c.innerHTML = `<div class="bidval">${colourSuits(suitBtnText(h.value, h.suit, h.hasJack))}</div>
        <div class="sub wait">${line}</div>`;
      return;
    }
    if (g.phase === 'playing') {
      c.innerHTML = g.trick.cards.length ? '' : `<div class="sub">${g.turn === room.mySeat ? T('Trick {0} of {1} · your lead', g.trickNo + 1, g.handSize || 8) : T('Trick {0} of {1} · {2} leads', g.trickNo + 1, g.handSize || 8, nameBtn(g.turn))}</div>`;
      return;
    }
    if (endSeq && (g.phase === 'handover' || g.phase === 'matchover')) { c.innerHTML = ''; return; }   // the result screens are still playing
    if (g.phase === 'matchover') {
      c.innerHTML = `<div class="big">${T('{0} wins', teamName(g.winner))}</div>
        ${botStyleHtml()}
        ${room.isHost ? `<button class="btn primary" id="againBtn">${T('Start a new match')}</button>` : `<div class="sub">${T('The host can start a new match.')}</div>`}`;
      const ab = $('againBtn');
      if (ab) ab.onclick = () => socket.emit('start');
      wireBotStyle();
      return;
    }
    if (g.phase === 'handover') {
      const r = g.result;
      const rb = bidText(r.contract.value, r.contract.suit, r.contract.hasJack).replace(/ /g, ' ');   // keep "40 ♥" on one line
      // below 1100px the log and the review buttons live in the Chat drawer, not on the right
      const review = window.matchMedia('(max-width: 1100px)').matches
        ? T('Open Chat for "Last trick", "Show the hands" and the hand log.')
        : T('Use "Last trick", "Show the hands" and the log on the right to review the hand.');
      c.innerHTML = `<div class="big">${r.void ? T('Hand void: {0} holds no {1}', teamName(r.voidTeam), SUIT_NAME[r.contract.suit]) : r.conceded != null ? T('{0} conceded {1}', teamName(r.conceded), rb) : T(r.made ? '{0} made {1}' : '{0} went down on {1}', teamName(r.contract.team), rb)}</div>
        <div class="sub">${review}</div>
        <button class="btn" id="handsBtn2">${T('Show the initial hands')}</button>
        ${room.isHost ? `<button class="btn primary" id="nextBtn">${T('Next hand')}</button>` : `<div class="sub">${T('The host deals the next hand.')}</div>`}`;
      const nb = $('nextBtn');
      if (nb) nb.onclick = () => socket.emit('nextHand');
      $('handsBtn2').onclick = showDealtHands;
      return;
    }
    c.innerHTML = '';
  }

  // When a trick completes: hold a moment with the winning card highlighted, then sweep every card
  // to the winner's seat. sweepKey remembers which trick is already mid-sweep so re-renders
  // (chat, reconnects) do not restart the animation.
  let sweepKey = null, sweepTimer = null;
  function renderTrick(g) {
    const t = $('trick');
    if (!g || g.phase !== 'playing') { t.innerHTML = ''; sweepKey = null; return; }
    const key = g.trick.complete ? `${g.handNo}:${g.trickNo}` : null;
    const swept = key && key === sweepKey;
    const [wx, wy] = key ? seatPos()[rel(g.trick.winner)] : [0, 0];
    t.innerHTML = g.trick.cards.map((x) => {
      const [px, py] = swept ? [wx, wy] : trickPos()[rel(x.seat)];
      const win = g.trick.complete && g.trick.winner === x.seat ? 'win' : '';
      return cardHTML(x.card, `${win} ${swept ? 'swept' : ''}`).replace('class="card', `style="left:${px}%;top:${py}%;--tilt:${(rel(x.seat) - 2.5) * 4}deg" class="card`);
    }).join('');
    if (key && !swept) {
      clearTimeout(sweepTimer);
      // stage 1: the cards gather into one stack in the middle; stage 2: the stack slides to the winner
      sweepTimer = setTimeout(() => {
        sweepKey = key;
        t.querySelectorAll('.card').forEach((el) => { el.classList.add('gather'); el.style.left = '50%'; el.style.top = '50%'; });
        sweepTimer = setTimeout(() => {
          t.querySelectorAll('.card').forEach((el) => { el.classList.add('swept'); el.style.left = `${wx}%`; el.style.top = `${wy}%`; });
          $('seats').querySelectorAll('.seat.won').forEach((el) => el.classList.add('collect'));
        }, 500);
      }, 550);
    }
  }

  function renderHand(g) {
    const h = $('hand');
    if (!g || room.mySeat === null) { h.innerHTML = ''; turnNudge(null); return; }
    const legal = new Set(g.legal ? g.legal.cards : []);
    const active = g.phase === 'playing' && g.turn === room.mySeat;
    h.classList.toggle('active', active);
    h.dataset.nudge = T('Your turn: play a card');
    turnNudge(active ? `${g.handNo}:${g.trickNo}:${g.trick.cards.length}` : null);
    let prev = null;
    h.innerHTML = g.hand.map((c) => {
      const cls = [legal.has(c.id) ? 'legal' : '', prev && prev !== c.suit ? 'gap' : ''].join(' ');
      prev = c.suit;
      const html = cardHTML(c, cls);
      return active && legal.has(c.id)
        ? html.replace('<div', `<button data-card="${c.id}"`).replace(/<\/div>$/, '</button>')
        : html;
    }).join('');
    h.querySelectorAll('[data-card]').forEach((b) => (b.onclick = () => socket.emit('play', { cardId: b.dataset.card })));
  }

  // People forget to play: 5 seconds into my turn to play a card, a "Your turn" banner pulses over my hand,
  // the cards I may play bob, and a phone buzzes, until I play.
  let nudgeKey = null, nudgeTimer = null;
  function turnNudge(key) {
    if (key === nudgeKey) return;
    nudgeKey = key;
    clearTimeout(nudgeTimer);
    $('hand').classList.remove('nudge');
    if (key) nudgeTimer = setTimeout(() => { $('hand').classList.add('nudge'); if (navigator.vibrate) navigator.vibrate([150, 100, 150]); }, 5000);
  }

  function renderBidPanel() {
    const g = room && room.game;
    const p = $('bidPanel');
    const mine = g && g.phase === 'bidding' && g.turn === room.mySeat && g.legal;
    // while others call (or the declarer decides on a raise) the panel stays as an invisible placeholder, so the
    // table keeps its size through my auction; my own self-raise panel takes its place instead
    const srMine = g && g.phase === 'selfraise' && g.turn === room.mySeat;
    const idle = !mine && !srMine && $('table').classList.contains('auction');
    p.classList.toggle('hidden', !mine && !idle);
    p.classList.toggle('idle', !!idle);
    if (!mine) return;
    const L = g.legal.bid;
    const key = `${g.handNo}:${g.bidding.actions.length}`;
    // doubled bidder on their own turn: other suits open at one more (L.changeSuits / L.changeMin)
    const chg = L.changeSuits || [];
    const lo = chg.length ? Math.min(L.minBid ?? 56, L.changeMin) : L.minBid;
    if (key !== bidKey) { bidKey = key; bidVal = lo ?? 56; }
    const canBid = lo !== null;
    if (canBid) bidVal = Math.min(56, Math.max(bidVal, lo));
    const high = g.bidding.high;
    $('bidPrompt').textContent = high ? T('Current bid {0} by {1}', high.ns ? T('{0} NS (no {1})', high.value, SYM[high.ns]) : bidText(high.value, high.suit, high.hasJack), nameOf(high.seat)) : T('You open the bidding');
    $('bidValue').textContent = canBid ? bidVal : '—';
    $('bidMinus').disabled = !canBid || bidVal <= lo;
    $('bidPlus').disabled = !canBid || bidVal >= 56;
    $('levelJumps').innerHTML = canBid ? [40, 48, 56].filter((v) => v >= lo && v !== bidVal)
      .map((v) => `<button class="btn small" data-level="${v}">${v}</button>`).join('') : '';
    $('levelJumps').querySelectorAll('[data-level]').forEach((b) => (b.onclick = () => { bidVal = Number(b.dataset.level); renderBidPanel(); }));
    $('suitBtns').innerHTML = ['S', 'H', 'D', 'C', 'NT'].map((s) => {
      const held = L.suits.includes(s) || chg.includes(s);
      const ok = (L.minBid !== null && L.suits.includes(s) && bidVal >= L.minBid) || (chg.includes(s) && bidVal >= L.changeMin);
      // the power cards you hold in the suit, so the call's meaning is visible as you make it
      const power = g.hand.filter((c) => c.suit === s && (c.rank === 'J' || c.rank === '9')).map((c) => c.rank).sort().reverse();
      const hasJ = power.includes('J');
      return `<button class="btn ${sc(s)}" data-suit="${s}" ${ok ? '' : 'disabled'}
        title="${ok ? `${T('Bid {0} {1}', bidVal, SUIT_NAME[s])}${hasJ ? '' : s === 'NT' ? '' : T(' (suit first: you hold no Jack of it)')}` : held ? (L.minBid !== null ? T('Your own suit needs {0} or more', L.minBid) : T('You already raised this suit')) : T('You hold no {0}', SUIT_NAME[s])}">${suitBtnText(bidVal, s, hasJ)}${power.length ? `<span class="tag">${power.join(' ')}</span>` : ''}</button>`;
    }).join('');
    $('suitBtns').querySelectorAll('[data-suit]').forEach((b) => (b.onclick = () => socket.emit('bid', { type: 'bid', value: bidVal, suit: b.dataset.suit })));
    const pm = L.plusMeaning || {};
    // Build the whole Plus row first, then wire it: appending with innerHTML += would rebuild the
    // partner Plus buttons and drop their click handlers.
    // "I hold J and 9 of Hearts (and nothing else in it)": what the Plus call tells the table
    const holdText = (cards, suitWord, n) => T('I hold {0} of {1}', cards.join(T(' and ')), suitWord) + (n === 1 && cards[0] === 'J' ? T(' and nothing else in it') : '');
    let plusHtml = (L.plus || []).map((n) => `<button class="btn small" data-plus="${n}"
      title="${L.plusSuit ? T('Bid {0} {1}: ', (g.bidding.high ? g.bidding.high.value : 28) + n, SUIT_NAME[L.plusSuit]) : ''}${holdText(pm[n] || [], L.plusSuit ? SUIT_NAME[L.plusSuit] : T('this suit'), n)}">${T('Plus {0}', n)}${L.plusSuit ? ` <span class="${sc(L.plusSuit)}">${SYM[L.plusSuit]}</span>` : ''} · ${(pm[n] || []).join('+')}</button>`).join('');
    if (L.plusOpen && L.plusOpen.length) {
      const base = g.bidding.high ? g.bidding.high.value : 27;   // opening Plus N = 27 + N
      plusHtml += L.plusOpen.map((o) => { const cards = o.cards || []; return `<button class="btn small ${sc(o.suit)}" data-popen="${o.n}" data-suit="${o.suit}"
        title="${T(g.bidding.high ? 'Bid {0} {1}: ' : 'Open {0} {1}: ', base + o.n, SUIT_NAME[o.suit])}${holdText(cards, SUIT_NAME[o.suit], o.n)}">${T('Plus {0}', o.n)} ${SYM[o.suit]} · ${cards.join('+')}</button>`; }).join('');
    }
    $('plusBtns').innerHTML = plusHtml;
    $('plusBtns').querySelectorAll('[data-plus]').forEach((b) => (b.onclick = () => socket.emit('bid', { type: 'plus', n: Number(b.dataset.plus) })));
    $('plusBtns').querySelectorAll('[data-popen]').forEach((b) => (b.onclick = () => socket.emit('bid', { type: 'plus', n: Number(b.dataset.popen), suit: b.dataset.suit })));
    $('nsBtns').innerHTML = (L.ns || []).map((o) => `<button class="btn small ${sc(o.suit)}" data-ns="${o.value}"
      title="${T('No trump; tells the table you hold no {0}', SUIT_NAME[o.suit])}">${T('{0} NS · no {1}', o.value, SYM[o.suit])}</button>`).join('');
    $('nsBtns').querySelectorAll('[data-ns]').forEach((b) => (b.onclick = () => socket.emit('bid', { type: 'ns', value: Number(b.dataset.ns) })));
    $('passBtn').disabled = !L.pass;
    $('passBtn').title = L.pass ? '' : T('The first bidder must open with 28 or more');
    $('doubleBtn').classList.toggle('hidden', !L.double);
    $('redoubleBtn').classList.toggle('hidden', !L.redouble);
  }

  // The declarer's one-time self-raise window: keep the won bid, or convert it to a higher tier (40/48/56).
  function renderSelfRaise() {
    const g = room && room.game;
    const p = $('selfRaisePanel');
    const mine = g && g.phase === 'selfraise' && g.turn === room.mySeat && g.legal && g.legal.bid.keep;
    p.classList.toggle('hidden', !mine);
    if (!mine) return;
    const high = g.bidding.high, L = g.legal.bid;
    const doubled = g.bidding.doubled === 1;
    const mine2 = colourSuits(esc(bidText(high.value, high.suit, high.hasJack)));
    $('selfRaisePrompt').innerHTML = doubled
      ? `${T('Your {0} was doubled and everyone passed — keep it (chips ×2), redouble (×4)', mine2)}${(L.raiseLevels || []).length ? T(', raise it') : ''}${(L.changeSuits || []).length ? T(', or change to another suit (the double is cancelled and bidding reopens)') : ''}.`
      : T('You won the bid at {0} — keep it, or convert to a higher tier.', mine2);
    const canChange = (L.changeSuits || []).length > 0;
    $('changeRow').classList.toggle('hidden', !canChange);
    if (canChange) {
      const key = `${g.handNo}:${g.bidding.actions.length}`;
      if (key !== chgKey) { chgKey = key; chgVal = L.changeMin; }
      chgVal = Math.min(56, Math.max(chgVal, L.changeMin));
      $('chgValue').textContent = chgVal;
      $('chgMinus').disabled = chgVal <= L.changeMin;
      $('chgPlus').disabled = chgVal >= 56;
      $('chgMinus').onclick = () => { chgVal -= 1; renderSelfRaise(); };
      $('chgPlus').onclick = () => { chgVal += 1; renderSelfRaise(); };
      $('chgSuits').innerHTML = L.changeSuits.map((s) => {
        const hasJ = s === 'NT' || g.hand.some((c) => c.suit === s && c.rank === 'J');
        return `<button class="btn ${sc(s)}" data-chg="${s}" title="${T('Change to {0} {1}', chgVal, SUIT_NAME[s])}">${suitBtnText(chgVal, s, hasJ)}</button>`;
      }).join('');
      $('chgSuits').querySelectorAll('[data-chg]').forEach((b) => (b.onclick = () => socket.emit('bid', { type: 'change', value: chgVal, suit: b.dataset.chg })));
    }
    $('raiseBtns').innerHTML = (L.raiseLevels || []).map((v) =>
      `<button class="btn" data-raise="${v}" title="${T('Raise your contract to {0} {1}: bigger stake, more points needed', v, high.suit === 'NT' ? 'NT' : SUIT_NAME[high.suit])}">${colourSuits(esc(bidText(v, high.suit, high.hasJack)))}</button>`).join('');
    $('raiseBtns').querySelectorAll('[data-raise]').forEach((b) => (b.onclick = () => socket.emit('bid', { type: 'raise', value: Number(b.dataset.raise) })));
    $('keepBtn').onclick = () => socket.emit('bid', { type: 'keep' });
    $('srRedoubleBtn').classList.toggle('hidden', !L.redouble);
    $('srRedoubleBtn').onclick = () => socket.emit('bid', { type: 'redouble' });
  }

  function renderRail(g) {
    // the end-of-hand screens are still playing: the log and chat wait so they do not tell the result first
    if (endSeq && g && (g.phase === 'handover' || g.phase === 'matchover')) return;
    // Calls are remembered, not read back: during the auction the rail keeps only the latest round
    // (one call per seat), without its passes and with each call marked for its team; once play starts
    // the calls are gone.
    const lines = g ? g.log : [];
    let calls = 0;
    const kept = [];
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].startsWith('Call:') && (g.phase !== 'bidding' || ++calls > N() || / — Pass$/.test(lines[i]))) continue;
      kept.unshift(lines[i]);
    }
    $('log').innerHTML = kept.map((raw) => {
      const callSeat = /^Call: seat (\d)/.exec(raw);
      const l = raw.replace(/seat (\d)/gi, (_, n) => nameOf(Number(n) - 1)).replace(/Team A/g, rawTeam(0)).replace(/Team B/g, rawTeam(1));
      let m;
      // the engine writes the log in English; lang.js turns each known line into the player's language
      const tr = Lang.fromServer;
      if ((m = /^Call: (.+?) — (.+)$/.exec(l))) return `<li class="call t${callSeat ? (Number(callSeat[1]) - 1) % 2 : 0}"><b>${esc(m[1])}</b> ${colourSuits(esc(tr(m[2])))}</li>`;
      if ((m = /^Trick (\d+): (.+?) takes (.+)$/.exec(l))) return `<li class="trick-line"><span class="n">${m[1]}</span><b>${esc(m[2])}</b> ${esc(tr(m[3]))}</li>`;
      if (/^(Hand \d|Contract)/.test(l)) return `<li class="head">${colourSuits(esc(tr(l)))}</li>`;
      return `<li>${colourSuits(esc(tr(l)))}</li>`;
    }).join('');
    $('log').scrollTop = 1e6;
    $('chat').innerHTML = room.chat.map((m) => m.from === null
      ? `<li class="sys">${esc(Lang.fromServer(m.text))}</li>`
      : `<li><b>${esc(m.from)}</b> ${esc(m.text)}</li>`).join('');
    $('chat').scrollTop = 1e6;
  }

  function renderPhaseModal(g) {
    const key = g ? `${g.handNo}:${g.phase}` : 'none';
    if (key === lastPhaseKey) return;
    lastPhaseKey = key;
    if (!g || (g.phase !== 'handover' && g.phase !== 'matchover')) {
      if ($('modal').dataset.kind === 'phase') closeModal();
      endChain();   // a new hand began while the result screens were still playing
      return;
    }
    const r = g.result, c = r.contract;
    if (r.void) {
      openModal(`<h2>${T('Hand void')}</h2>
        <p>${T('{0} bid {1}, but {2} holds no {3}. No chips change; the deal passes to the next player.', nameBtn(c.seat), bidText(c.value, c.suit, c.hasJack), teamName(r.voidTeam), SUIT_NAME[c.suit])}</p>
        ${room.isHost ? '' : `<p class="sub">${T('The host deals the next hand.')}</p>`}
        <div class="row">
          <button class="btn" data-hands>${T('Show the initial hands')}</button>
          ${room.isHost ? `<button class="btn primary" data-next>${T('Next hand')}</button>` : ''}
          <button class="btn" data-close>${T('Close')}</button>
        </div>`, true, 'phase');
      return;
    }
    const bt = teamName(c.team);
    const conceded = r.conceded != null;
    const paid = r.paid ?? r.amount;   // a team that runs out pays only what it has left
    const chips = chipsText(paid);
    const verdict = conceded ? T('{0} conceded', teamName(r.conceded)) : T(r.made ? '{0} made it' : '{0} went down', bt);
    const flow = r.made ? T('{0} pays {1} to {2}.', teamName(r.payer), chips, bt) : T('{0} pays {1} to {2}.', bt, chips, teamName(r.receiver));
    const over = g.phase === 'matchover';
    const shed = [...shedding];   // seats whose kunukku comes off with this result (set when the room arrived)
    const shedLine = shed.length ? `<p class="kun-off">${T('{0} takes off the kunukku.', shedWho(shed))}</p>` : '';
    const show = () => {
      endChain();
      if (lastPhaseKey !== key) return;   // the table moved on to a new hand meanwhile
      const rv = room.review && room.review.handNo === g.handNo ? room.review : null;
      if (rv) { reviewBoxes.add(rv.key); if (!rv.pending) reviewSeen.add(rv.key); }
      const reviewBox = rv ? `<div id="reviewBox" class="review" data-key="${esc(rv.key)}">${reviewHTML(rv, c, bt)}</div>` : '';
      openModal(`
      <h2>${verdict}</h2>
      <p>${T('{0} bid {1}{2}. ', nameBtn(c.seat), bidText(c.value, c.suit, c.hasJack), c.mult > 1 ? ` ×${c.mult}` : '')}${flow}</p>
      ${!conceded && g.trickNo < (g.handSize || 8) ? `<p class="sub">${T(r.made ? 'Stopped after trick {0}: target reached.' : 'Stopped after trick {0}: target out of reach.', g.trickNo)}</p>` : ''}
      <div class="tally">
        <span>${T('{0} points', teamName(0))}</span><span class="v">${r.points[0]}</span>
        <span>${T('{0} points', teamName(1))}</span><span class="v">${r.points[1]}</span>
        <span>${T('{0} chips', teamName(0))}</span><span class="v">${g.tables[0]}</span>
        <span>${T('{0} chips', teamName(1))}</span><span class="v">${g.tables[1]}</span>
      </div>
      ${reviewBox}
      ${shedLine}
      ${over ? `<p><b>${T('{0} wins the match.', teamName(g.winner))}</b></p>
        <p class="kun-line"><span class="kunukku big">${KUNUKKU}</span><span><b>${T('{0} wears the kunukku.', teamName(1 - g.winner))}</b><span class="how"><br>${T('Bid and win the first hand of the next match and the whole team takes it off. After that, each player sheds their own by bidding and making a contract.')}</span></span></p>` : room.isHost ? '' : `<p class="sub">${T('The host deals the next hand.')}</p>`}
      <div class="row">
        ${over && room.isHost ? `<button class="btn primary" data-start>${T('Start a new match')}</button>` : ''}
        <button class="btn" data-hands>${T('Show the initial hands')}</button>
        ${room.mySeat !== null ? `<button class="btn" data-sharelast>${T('Share this hand')}</button>` : ''}
        ${!over && room.isHost ? `<button class="btn primary" data-next>${T('Next hand')}</button>` : ''}
        <button class="btn" data-close>${T('Close')}</button>
      </div>`, true, 'phase');
    };
    // Seen already (the page was reloaded in this state): straight to the result box, no replay of the screens.
    // handNo starts again each match, so the key also carries the chips and points.
    const seenKey = `${room.code}:${key}:${g.tables.join('-')}:${r.points.join('-')}`;
    let seen = false;
    try { seen = sessionStorage.getItem('g56endseen') === seenKey; sessionStorage.setItem('g56endseen', seenKey); } catch { /* private mode */ }
    if (seen) { shedding.clear(); return show(); }
    smashQueued = true;
    endSeq = true; skipChain = false;
    $('skipBtn').classList.remove('hidden');
    // the chips on show stay at their old counts until they fly (the server has already moved them)
    if (paid > 0 && r.payer != null) { holdChips(r.payer, r.receiver, paid, g.tables); chipPain = null; renderScores(g); renderSeats(g); }
    // first the surprise when the losers took no point at all, then the chips change hands, then the trophy
    const swept = !conceded && r.points[r.payer] === 0 && r.points[r.receiver] > 0;
    const pay = (next) => chipsFly(r.payer, r.receiver, paid, g.tables, next);
    const first = (next) => (swept ? sweep(r.receiver, r.payer, `${r.points[r.receiver]} – 0`, c.value === 56 && r.made, () => pay(next)) : pay(next));
    if (over) { $('seats').classList.add('kun-pending'); first(() => celebrate(g.winner, true, T('wins the match'), () => kunukkuSmash(() => kunukkuKayaral(1 - g.winner, show)))); }
    else first(() => celebrate(r.receiver, false, conceded ? T('takes {0} as {1} concedes', chips, teamName(r.conceded)) : r.made ? T('made {0} and takes {1}', esc(bidText(c.value, c.suit, c.hasJack)), chips) : T('set {0} and takes {1}', teamName(c.team), chips), () => kunukkuSmash(show)));
  }
})();
