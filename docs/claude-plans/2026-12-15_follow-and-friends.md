# Follow and friends (2026-12-15)

Asked for by a collaborator, modelled on lichess.org: follow any player without asking; see who is online and
where; join or watch their table.

## Decisions (collaborator)
- Follow is one-way and needs no approval. Two players who follow each other are friends.
- Registered players only (a guest has no lasting identity). No "appear offline" switch.
- A public table is shown to every follower, with Join / Watch. A private table is shown as "at a private
  table"; its code, and so Join / Watch, goes only to a friend (the player at the table follows the viewer back).

## OWNER STEP: one table in Supabase (until then the feature stays hidden, nothing breaks)

```sql
create table public.follows (
  follower   bigint not null references public.players(id) on delete cascade,
  followed   bigint not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followed),
  check (follower <> followed)
);
create index follows_followed on public.follows (followed);
alter table public.follows enable row level security;   -- no policies: only the server's service key reads and writes
```

Each server tries the table at start and then every five minutes, so creating it switches the feature on
without a restart or a deploy. Locally (no Supabase) follows are kept in `data/local_follows.json`
(git-ignored; `FOLLOWS_FILE` chooses another file).

## What changed
- `src/follows.js` (new): the store. `set(a, b, on)`, `isFollowing`, `following`, `followers`, `available`,
  `refresh` (with a shared store, re-read at most once a minute). At most 200 follows per player.
- `src/accounts.js`: `search(text)`: names that start with the text, then names that contain it (2+ characters,
  10 rows; only the names this server has loaded).
- `src/server.js`: socket events `following` (my list: name, rating, friend, online, where), `findPlayers`,
  `follow`; the server sends `follows` (on/off) after `hello`. `presenceOf(pid, viewer)` decides what a viewer may
  see. `tellFollowers(pid)` pushes a fresh list to a player's connected followers when they sign in or out,
  connect or disconnect, create, join or leave a table. `joinRoom` takes `watch: true` (look on, take no seat).
  All three events are throttled per socket.
- `public/`: a "Friends" button in the lobby (hidden until the server says the feature is on) and page
  `#friends` inside the account screen: search, Follow / Unfollow, the list with a green dot, where they are and
  Join / Watch. On wide screens "Online now" sits under the lobby's leaderboard. The full leaderboard has a
  Follow button per row for a signed-in player. A toast when someone you follow comes online. EN + ML.
- Also fixed here: since the three-column lobby (cb66575) the account, leaderboard and friends pages were
  stretched across the screen from 1180px, because `#accountPage` shares the class `lobby-card`; the rule is now
  `#lobby > .lobby-card`.
- `test/follow.js` (new, added to `npm test`): the store, a store whose table is missing and appears later,
  search, follow, private-table privacy, friends, watching, public table, going offline.

## Privacy notes
- Nothing about a player's whereabouts is sent to anyone who does not follow them, and a guest gets nothing.
- Search returns name and rating only, the same as the leaderboard.
- The Malayalam strings need a native reader's check.

## Not in this change
- Notifications when the site is closed, blocking a follower, an "appear offline" switch.
