# MeetCode — Full Product & Gamification Spec

> This is the source of truth for MeetCode's game systems. CLAUDE.md covers the stack and
> conventions; this file covers WHAT to build and the exact rules. When this spec and code
> disagree, the spec wins. If a rule is ambiguous, ask instead of guessing.

---

## 0. Product vision

MeetCode is a LeetCode-style practice site for one friend group (≈5–30 people). It is not
meant to be a quieter LeetCode. It is meant to be a **competitive game where the moves are
solving coding problems**. People should open it to check where they rank, to defend a crown,
to answer a duel challenge or to roast a friend's terrible solution. Getting better at
algorithms is the side effect.

Design pillars, used to settle any design decision:
1. **Always visible standing.** Your rank, tier, streak and rival are on screen everywhere.
2. **Something to do in 5 minutes.** Daily problem, mystery box, bounties.
3. **Social pressure, playful not toxic.** Banter features are opt-in and never punish
   anyone in a way that actually hurts (no MP below 0, joke titles only last a week).
4. **Catch-up mechanics.** New or casual players can still win something (weekly
   seasons, group goals, comeback bonuses).
5. **Celebrate loudly.** Every achievement gets animation, sound and a feed post.

Timezone for ALL day/week boundaries: **Australia/Darwin (UTC+09:30, no DST)**.

---

## 1. Glossary

| Term | Meaning |
|------|---------|
| MP | Meet Points: the main competitive rating. Starts at 1000, never below 0. |
| XP | Experience: progression currency for the Season Pass. Only goes up, resets monthly. |
| Coins | 🪙 soft currency for power-ups and bounties' house contribution. Never purchasable with money. |
| Accepted / AC | A submission that passes all tests. |
| First solve | A user's first AC on a given problem. |
| First Blood | The first AC on a problem by anyone in the group. |
| Season | One calendar week (Mon 00:00 → Sun 23:59:59 Darwin). |
| Pass Season | One calendar month (Season Pass track). |

---

## 2. Core loop

```
Open app → Leaderboard home (see rank, streak, feed, active duels/bounties)
        → Pick: Daily Problem | Bounty | Duel | Quest | Free practice
        → Solve in editor → Submit → Tests run in browser
        → Server validates & awards: MP, XP, Coins, badges, crowns, streak
        → Celebration (toast/confetti/rank-up overlay) + feed post + Discord post
        → Back to leaderboard to see your arrow go ▲
```

---

## 3. MP: the competitive rating

### 3.1 Base award (first solve only)
| Difficulty | Base MP |
|-----------|---------|
| Easy | 20 |
| Medium | 40 |
| Hard | 80 |

Re-solving a problem you've already solved: **0 MP**, but it still gives XP (25%) and keeps
your streak alive.

### 3.2 Bonus multipliers (applied to base, additive, total bonus capped at +100%)
| Bonus | Condition | Bonus |
|-------|-----------|-------|
| First Blood 🩸 | First AC by anyone on this problem | +50% |
| Speed ⚡ | AC within 15 min of `opened_at` (first open of the problem) | +25% |
| Clean ✨ | AC on the first submit for this problem | +25% |
| Daily 📅 | Problem is today's Daily Problem, solved today | +50% |
| Modifier 🎲 | Daily modifier respected (see §8.2) | +25% |
| Comeback 💪 | User is in the bottom 25% of all-time MP | +20% |

### 3.3 Streak multiplier (applied AFTER bonuses)
| Current streak | Multiplier |
|---------------|-----------|
| 0–2 days | ×1.0 |
| 3–6 | ×1.1 |
| 7–29 | ×1.2 |
| 30+ | ×1.3 |

**Formula:**
```
mp = round( base × (1 + min(sum(bonuses), 1.0)) × streak_mult )
```
Example: a Medium solved as First Blood, Clean, on a 7-day streak = 40 × 1.75 × 1.2 = **84 MP**.

### 3.4 Rules
- MP changes ONLY through Postgres security-definer functions. The client never writes `mp`.
- Every change inserts a row into `mp_events(user_id, delta, reason, ref_type, ref_id, meta jsonb)`.
- `reason` enum: `solve`, `duel_win`, `duel_loss`, `bounty_win`, `bounty_stake`, `bounty_refund`,
  `crown_steal`, `battle_royale`, `group_goal`, `admin_adjust`, `prestige_reset`.
- MP floor is 0. If a loss would go below 0, clamp it (and log the clamped delta).

---

## 4. Tiers

| Min MP | Tier | Emoji | Colour (Tailwind) |
|-------|------|-------|-------------------|
| 0 | Hatchling | 🥚 | stone-400 |
| 1100 | Junior Dev | 🐣 | yellow-400 |
| 1250 | Code Monkey | 🐒 | amber-500 |
| 1450 | Bug Hunter | 🐛 | lime-500 |
| 1700 | Algorithm Wizard | 🧙 | violet-500 |
| 2000 | 10x Engineer | 🚀 | sky-500 |
| 2400 | MeetCode Legend | 👑 | gradient amber→rose (animated shimmer) |

- `tier` is derived from `mp`. Compute it in a single SQL function `tier_for(mp int)` and a
  matching TS helper `tierFor(mp)` in `src/lib/ranking.ts`. Keep both in sync and add a unit test.
- **Rank-up:** full-screen `RankUpOverlay` (Framer Motion scale/rotate on emoji, confetti burst,
  sound `rankup.mp3`), realtime toast to everyone online, feed post, Discord post.
- **Rank-down:** quiet. Small toast to the user only. Never broadcast demotions.

### 4.1 Prestige
- Available at MeetCode Legend. Optional, and confirmed through a dialog.
- Resets MP to 1000, increments `prestige` (shown as ⭐ ×N before the username), grants an
  exclusive profile frame per prestige level, and logs `prestige_reset`.
- Badges, crowns, trophies and history are kept.

---

## 5. Streaks

- A day counts if the user has ≥1 AC (any problem, re-solves included) that Darwin day.
- `streak` increments on the first AC of a new day if the last active day was yesterday;
  otherwise resets to 1.
- **Streak Freeze 🧊:** earned automatically every 7 consecutive days (max 2 held). A nightly job
  at 00:05 Darwin checks everyone who missed yesterday: if they hold a freeze, consume one and
  keep the streak; otherwise set streak to 0.
- UI: `StreakFlame` component. Flame size and colour scale with the streak (orange <7, red 7–29,
  blue 30+). Show "🔥 12 · 🧊 1".
- Losing a 7+ day streak triggers a sad trombone toast for the user only, never broadcast.
- Milestones at 7, 30 and 100 days give a badge and a feed post.

---

## 6. Weekly Seasons

- Weekly leaderboard = sum of positive MP `delta` from `mp_events` this week (losses don't
  subtract, so it rewards activity).
- At Sunday 23:59:59 Darwin, a `pg_cron` job runs `close_season()`:
  1. Writes `season_results(week_start, user_id, mp_gained, place)` for everyone with >0 gain.
  2. 1st: 🏆 trophy (permanent), title **"Champion of Week N"** until next close, +200 Coins.
  3. 2nd/3rd: 🥈/🥉 medal counts on profile, +100/+50 Coins.
  4. Lowest non-zero gainer: joke title **"Professional Debugger 🪲"** for the week (opt-out in
     settings → they're simply skipped).
  5. Posts a season summary to the feed and Discord.
- Titles are stored in `profiles.title` with `title_expires_at`.

---

## 7. Duels ⚔️

### 7.1 Flow
1. Challenger opens a friend's profile → "Duel" → picks difficulty (Easy/Medium/Hard/Random) and
   an optional wager text (§11.3).
2. Opponent gets a realtime notification and has **10 minutes** to accept/decline. If neither,
   the duel expires.
3. On accept, the server picks a random problem **neither player has solved**, falling back to
   least recently solved. Both clients navigate to `/duel/:id`, with a 3-2-1 countdown.
4. Time limit: Easy 15 min, Medium 25, Hard 40.
5. Each submit broadcasts `{ user_id, tests_passed, tests_total }` over a Realtime channel
   `duel:{id}`. Opponent code is NEVER sent.
6. First AC wins. If time runs out, the player with the most tests passed wins, ties go to
   whoever reached that count first, and 0–0 is a draw.

### 7.2 MP transfer (Elo)
```
expected_w = 1 / (1 + 10^((mp_loser - mp_winner)/400))
delta = round(32 × (1 - expected_w))   -- clamp to [5, 40]
winner += delta ; loser -= delta
```
Draw: no MP change. Duel solves also count as normal first solves (base MP etc. still apply).

### 7.3 Power-ups in duels (§10). Max 2 used per duel per player.

### 7.4 UI
Split view: your editor on the left; on the right, opponent's avatar, a tier badge, a live
progress bar of tests passed, the power-up tray and the timer. On the result screen: confetti for
the winner, the MP delta animating, "Rematch?" button, and both solutions revealed side by side.

---

## 8. Daily Problem

### 8.1 Selection
`pg_cron` at 00:00 Darwin picks a problem: Mon/Tue Easy, Wed/Thu/Fri Medium, Sat Hard, Sun
Random. Prefer problems solved by the fewest group members.

### 8.2 Daily Modifier 🎲 (one per day, random)
| Modifier | Rule | Checked by |
|----------|------|------------|
| No Loops | No `for`/`while` (recursion, map, etc. are fine) | regex/AST on submitted code |
| Short King | ≤ 10 non-empty lines | line count |
| JS Day | Must be JavaScript | language field |
| Snake Day | Must be Python | language field |
| One Shot | Only 1 submit allowed for the bonus | submission count |
| Speedrun | Must AC within 10 min of opening | timestamps |
| No Comments | Zero comments in code | regex |

Respecting the modifier = +25% bonus (§3.2). Not respecting it = still a valid solve, just no
modifier bonus. Show the modifier as a big card on the home page and the problem page.

---

## 9. Bounties 💰

- Any user can post a bounty on any problem: stake **10–200 MP** from their own MP (deducted
  immediately, logged `bounty_stake`), plus an optional message.
- The house adds 20% of the stake (as MP, from no one).
- Duration: 24h or 72h. The poster can't claim their own bounty, and nor can anyone who already
  solved that problem before the bounty was posted.
- First eligible AC wins `stake × 1.2` MP (`bounty_win`).
- If nobody solves it before expiry, the stake is refunded (`bounty_refund`).
- Max 2 active bounties per user. Bounty board on the home page shows the pot size, countdown
  and poster.
- Feed + Discord post on post and on claim: "💰 Kevin claimed Jason's 120 MP bounty on Word Ladder".

---

## 10. Coins 🪙 & Power-ups

### 10.1 Earning coins
| Action | Coins |
|--------|-------|
| First solve | Easy 5 / Medium 10 / Hard 20 |
| Daily problem | +10 |
| Duel win | +15 |
| Mystery box | random (§12) |
| Season placings | §6 |

### 10.2 Shop (power-ups, consumable, held max 3 each)
| Power-up | Cost | Effect (duels only unless noted) |
|----------|------|-------|
| 🌫️ Fog | 40 | Opponent's editor blurs for 10s |
| 🔀 Shuffle | 60 | Opponent's test-case panel is hidden for 60s |
| 🧊 Freeze Ray | 50 | Opponent can't submit for 20s |
| 🛡️ Shield | 30 | Blocks the next power-up used on you (auto-triggers) |
| 💡 Hint | 25 | Reveals a hint for the current problem (also works outside duels; doesn't block bonuses) |
| 🧊 Streak Freeze | 80 | +1 streak freeze (still max 2 held) |

Power-up effects are sent as Realtime events and enforced client-side (friends-trust model), but
use is validated and logged server-side (`powerup_uses`) so coins and inventory can't be faked.
Play a distinct sound and screen effect when hit.

---

## 11. Social & banter

### 11.1 Live Feed (home page, right column)
Realtime list of `feed_events` (type, actor, payload, created_at): rank-ups, first bloods, crown
steals, duel results, bounty posts/claims, streak milestones, badges, season results, and the
**Hall of Shame** items below. Users can react with 🔥 🤡 🧠 💀 😂 (one reaction per user per event).

### 11.2 Hall of Shame 💀 (opt-in in settings, default ON, can turn off)
Generated automatically:
- Timeout after ≥4.5s: "Jason's solution took the scenic route 🐢 (timed out)"
- ≥5 failed submits on one problem in a day: "Pedro is in a fight with Two Sum and losing (5 WA)"
- Longest accepted solution of the week (by chars) earns a "📜 Novelist" weekly title
- Opted-out users never appear here.

### 11.3 Wagers 🤝
Free-text real-life stake attached to a duel ("loser buys Maccas"). Both must accept the duel
with the wager visible. Stored in `duels.wager`. Profile has a **Debt Ledger**: unpaid wagers
owed/owing with a "Mark paid ✅" button (both parties must confirm).

### 11.4 Solution Reveal & Reactions
After you AC a problem you can view everyone else's accepted solutions for it (not before).
React with 🔥 🧠 🤡. The most-🔥'd solution each week earns the **"Clean Coder 🧼"** badge and a
feed post. Solutions can be voted "Most Cursed 😈" for fun.

### 11.5 Rivals
- Pick one rival in the profile (changeable once per week).
- Profile shows the head-to-head: duel record, MP gap, and problems where each solved first.
- Notification + feed post when your rival overtakes you in all-time MP.
- "Rival Week" bonus: beating your rival in a duel gives +25% duel delta.

### 11.6 Discord Integration
- A Supabase Edge Function `discord-notify` posts to one webhook URL (secret
  `DISCORD_WEBHOOK_URL`). Triggered by DB trigger/queue on `feed_events` of type: rank_up,
  first_blood, crown_steal, duel_result, bounty_posted, bounty_claimed, season_closed,
  streak_milestone, battle_royale_result.
- Use rich embeds with the tier colour, an emoji and a link back to the app.
- Rate-limit: batch events in 1 message if >5 within 60s.

---

## 12. Mystery Box 🎁 (daily)

First AC of each Darwin day unlocks one box. Open animation (shake → burst). Weighted loot:
| Reward | Weight |
|--------|--------|
| 10–30 Coins | 40 |
| 50 XP | 25 |
| Random power-up | 15 |
| Streak Freeze | 8 |
| Cosmetic (random unowned) | 7 |
| 💎 Jackpot: 150 Coins | 5 |
Roll happens server-side (`open_mystery_box()`), never on the client.

---

## 13. King of the Hill 👑 (problem crowns)

- Each problem has a **crown holder** = the user with the best accepted solution by
  `(runtime_ms asc, code_length asc, created_at asc)` measured in the browser runner.
- Runtime is noisy in the browser, so run tests 3× and take the median; record `runtime_ms`.
- To steal a crown, you must beat the holder's runtime by ≥10% OR tie runtime with shorter code.
- Steal = +15 MP from holder to thief (`crown_steal`) + feed post: "👑 Ricky stole the crown on
  Valid Parentheses from Jason".
- Problem list shows the crown holder's avatar on each problem. Profile shows "Crowns held: N".
- Badge **"Monarch"** for holding 10 crowns at once.

---

## 14. Quests / Dungeons 🗺️ (topic packs)

- A quest = a themed pack of 4 problems + 1 "Boss" (Hard). Unlock in order.
- Starter quests: Arrays Cave, Hash Map Harbour, Two Pointers Pass, Stack Swamp, Tree Temple,
  Graph Jungle, DP Volcano.
- Completing a quest gives a topic badge, 200 XP and 50 Coins, and lights up that node on the
  profile **Skill Map** (a hex grid of topics, grey → coloured).
- Boss problems give ×1.5 base MP.
- Quests defined in `problems/quests.json`: `{ id, name, emoji, problemIds[], bossId }`.

---

## 15. Season Pass 🎟️ (monthly, free)

- 30 levels per month. 100 XP per level (flat).
- XP sources: first solve (Easy 30 / Med 60 / Hard 120), re-solve 25% of that, duel played 20,
  duel won +30, daily 40, quest complete 200, mystery box.
- Every level gives a reward; levels 10/20/30 give big ones:
  - Cosmetics: editor themes (Neon, Synthwave, Terminal Green, Darwin Sunset), username colours,
    profile frames, avatar borders, custom rank-up sounds, confetti styles (emoji confetti 🦐🐊).
  - Coins and power-ups for the other levels.
- Level 30 cosmetic is unique to that month and never returns (FOMO, on purpose).
- Resets on the 1st of the month (Darwin). Unclaimed rewards auto-claim.
- `cosmetics(id, type, name, data jsonb, source)`, `user_cosmetics(user_id, cosmetic_id)`,
  `profiles.equipped jsonb`.

---

## 16. Battle Royale 🏟️ (scheduled event)

- Any user can schedule an event (date/time, min 3 players). Lobby opens 10 min before.
- 3 rounds, problems revealed per round: Easy (10 min) → Medium (15 min) → Hard (20 min).
- After each round, everyone who didn't AC is eliminated. If everyone solved it, the slowest
  25% (min 1) are eliminated. If nobody solved it, nobody is eliminated.
- Survivors after round 3 split the pot: each player's entry = 25 MP; the house adds 50%.
  If one winner: they take all. If several: split equally, rounded.
- Live arena view: avatars of all players, eliminated ones greyed and marked "💀 OUT",
  spectators can watch progress bars and spam reactions.
- Results to feed + Discord.

---

## 17. Group Goal 🤝 (co-op, weekly)

- Each week the group gets a shared target: `max(10, active_players × 3)` total ACs.
- Progress bar on home page. If hit by Sunday, everyone who contributed ≥1 AC gets +30 MP and
  100 XP (`group_goal`).
- Shows "MVP of the goal" (most contributions).

---

## 18. Badges 🏅 (full list v1)

| Badge | Condition |
|-------|-----------|
| 🩸 First Blood | 1 first blood |
| 🧛 Vampire | 10 first bloods |
| 🦉 Night Owl | AC between 00:00–04:00 Darwin |
| 🐓 Early Bird | AC between 05:00–07:00 Darwin |
| 🌐 Polyglot | Same problem solved in both Python and JS |
| 💪 Comeback Kid | Win a duel while ≥200 MP below opponent |
| ✨ Perfectionist | 10 clean (first-submit) ACs in a row |
| ⚔️ Gladiator | 10 duel wins |
| 🗡️ Undefeated | 5 duel wins in a row |
| 💰 Bounty Hunter | Claim 5 bounties |
| 🎰 High Roller | Post a 200 MP bounty |
| 👑 Monarch | Hold 10 crowns at once |
| 🔥 On Fire / 🔥🔥 Inferno / 🔥🔥🔥 Eternal Flame | 7 / 30 / 100-day streak |
| 🏟️ Last One Standing | Win a Battle Royale solo |
| 🧼 Clean Coder | Most-🔥'd solution of the week |
| 🗺️ Explorer | Complete 3 quests |
| 🎖️ Completionist | Solve every problem on the site |

Badges are evaluated in `evaluate_badges(user_id)` after every relevant event. Badge unlock gets
a toast with a shine animation, a feed post, and a showcase on the profile (pin up to 3).

---

## 19. Pages & UI

### 19.1 Home / Leaderboard (`/`)
Three-column desktop, stacked on mobile:
- **Left:** your card (avatar, tier badge, MP, ▲▼ since yesterday, streak, coins, XP bar,
  rival mini-card "You're 42 MP behind Kevin").
- **Center:** Leaderboard with tabs **All-time · This Week · Streaks · Duels · Crowns**. Top-3 podium
  (gold/silver/bronze, animated). Rows animate with Framer Motion `layout` when positions change.
  Your row is pinned at the bottom if off-screen. Live updates via Realtime.
- **Right:** Today card (Daily Problem + modifier + mystery box status), Bounty board, Group goal
  bar, Live feed.

### 19.2 Other pages
- `/problems`: filter by difficulty/topic/solved/crown; show crown avatar + solve count + your status.
- `/problem/:id`: editor, description, tests, console, submit; shows bounty pot, crown holder
  runtime to beat, and the daily modifier if relevant.
- `/duel/:id`, `/arena/:id` (Battle Royale), `/quests`, `/pass`, `/shop`, `/profile/:username`
  (stats, badges showcase, trophies, skill map, rival H2H, debt ledger, MP history chart),
  `/settings` (opt-outs, sounds on/off, equipped cosmetics).

### 19.3 Juice (feel)
- Sounds (toggle in settings): submit, pass, fail, rank-up, duel start, power-up hit, coin.
  Put them in `public/sfx/`. Use tiny free sounds (or generate with jsfxr).
- Failed tests: subtle editor shake (Framer Motion x: [0,-6,6,-4,4,0]).
- AC: green flash + MP counter ticking up (+84) with breakdown chips
  ("Base 40 · 🩸 +50% · ✨ +25% · 🔥 ×1.2").
- Respect `prefers-reduced-motion`.

---

## 20. Data model (Supabase / Postgres)

```sql
profiles(id uuid pk references auth.users, username text unique, avatar_url text,
  mp int default 1000, prestige int default 0, coins int default 0,
  xp int default 0, pass_level int default 0,
  streak int default 0, best_streak int default 0, last_active_day date, freezes int default 0,
  rival_id uuid, rival_changed_at timestamptz, title text, title_expires_at timestamptz,
  shame_opt_out bool default false, equipped jsonb default '{}', created_at timestamptz)

problems_meta(id text pk, difficulty text, topic text, quest_id text, is_boss bool)
  -- problem content lives in /problems JSON; this table mirrors ids/difficulty for SQL logic

problem_opens(user_id, problem_id, opened_at, primary key(user_id, problem_id))
submissions(id, user_id, problem_id, language, code, passed bool, tests_passed int,
  tests_total int, runtime_ms int, code_length int, context text /* practice|duel|daily|bounty|arena */,
  context_id uuid, created_at)
solves(user_id, problem_id, first_ac_at, best_runtime_ms, primary key(user_id, problem_id))

mp_events(id, user_id, delta int, reason text, ref_type text, ref_id text, meta jsonb, created_at)
xp_events(id, user_id, delta, reason, created_at)
coin_events(id, user_id, delta, reason, created_at)

daily_problems(day date pk, problem_id text, modifier text)
mystery_boxes(user_id, day date, reward jsonb, opened_at, primary key(user_id, day))

duels(id uuid, challenger uuid, opponent uuid, difficulty text, problem_id text, wager text,
  wager_paid_by_winner_confirmed bool, wager_paid_by_loser_confirmed bool,
  status text /* pending|active|finished|declined|expired */, winner uuid, mp_delta int,
  started_at, ends_at, ended_at, created_at)

bounties(id uuid, poster uuid, problem_id text, stake int, house_bonus int, message text,
  status text /* open|claimed|expired */, claimed_by uuid, expires_at, created_at)

crowns(problem_id text pk, holder uuid, runtime_ms int, code_length int, submission_id uuid, since timestamptz)

powerup_inventory(user_id, powerup text, qty int, primary key(user_id, powerup))
powerup_uses(id, user_id, target uuid, powerup text, duel_id uuid, created_at)

badges(user_id, badge text, earned_at, pinned bool, primary key(user_id, badge))
season_results(week_start date, user_id, mp_gained int, place int, primary key(week_start, user_id))

feed_events(id, type text, actor uuid, target uuid, payload jsonb, created_at)
feed_reactions(event_id, user_id, emoji text, primary key(event_id, user_id))
solution_reactions(submission_id, user_id, emoji text, primary key(submission_id, user_id))

quests_progress(user_id, quest_id, completed_at, primary key(user_id, quest_id))
cosmetics(id text pk, type text, name text, data jsonb, source text)
user_cosmetics(user_id, cosmetic_id, acquired_at, primary key(user_id, cosmetic_id))

arenas(id uuid, host uuid, scheduled_at, status, round int, pot int, created_at)
arena_players(arena_id, user_id, eliminated_round int, primary key(arena_id, user_id))

group_goals(week_start date pk, target int, progress int, completed bool)
```

### 20.1 Key server functions (security definer, all in `supabase/functions.sql`)
- `submit_result(problem_id, language, code, passed, tests_passed, tests_total, runtime_ms, context, context_id)`
  is the ONLY entry point after a run. It inserts the submission and, if AC: upserts solves,
  updates streak, computes MP (§3), XP, coins, checks first blood, crown, bounty claim,
  duel/arena progress, daily/modifier, group goal and badges, then writes feed events. It
  returns a JSON breakdown for the celebration UI:
  `{ mp_delta, breakdown:[...], xp_delta, coins_delta, new_tier?, badges:[...], crown_stolen?, bounty_claimed?, mystery_box_available }`
- `open_problem(problem_id)` inserts into problem_opens if it isn't there yet
- `tier_for(mp)`, `award_mp(user, delta, reason, ref_type, ref_id, meta)`
- `create_duel`, `accept_duel`, `resolve_duel`, `use_powerup`
- `post_bounty`, `expire_bounties()` (cron)
- `open_mystery_box()`, `buy_powerup(powerup)`
- `close_season()` (cron Sun 23:59:59), `pick_daily()` (cron 00:00), `nightly_streaks()` (cron 00:05),
  `close_group_goal()` (cron Sun 23:59), `reset_pass()` (cron 1st of month 00:00)
- `evaluate_badges(user_id)`
- Remember: pg_cron schedules are in UTC. Darwin 00:00 = 14:30 UTC the previous day.

### 20.2 RLS
- Everyone (authenticated) can read profiles, leaderboard views, feed, crowns, bounties,
  duels they're in, solves (counts) and season results.
- Users can read others' submission code ONLY for problems they themselves have solved.
- No direct writes to profiles.mp/coins/xp/streak, mp_events, crowns, badges, etc. Only through functions.
- Users may update their own `username, avatar_url, rival_id (weekly limit enforced in fn),
  shame_opt_out, equipped (only owned cosmetics, validated in fn)`.

### 20.3 Realtime channels
- `leaderboard` (postgres_changes on profiles mp), `feed` (feed_events inserts),
  `duel:{id}` (broadcast progress and powerups), `arena:{id}`, `presence:online` (who's
  coding now and on which problem; the sidebar shows "🟢 Kevin is on Two Sum").

---

## 21. Anti-cheat stance (friends-trust)

Tests run in the browser, so a determined friend can fake an AC. We accept that, but make
cheating visible and the economy hard to break:
- All currency/MP math is server-side; the client only reports results.
- Store submitted code. Anyone who solved the problem can see it, and cheaters get roasted.
- Rate-limit `submit_result` (max 1 per 3s per user).
- Admin (Jason) gets `/admin`: adjust MP with a reason, delete a submission, recompute stats.

---

## 22. Build phases (do them in order; stop after each for me to test & commit)

**Phase 1: Core (MVP)**
Editor, Pyodide + JS runners with timeout, 10 problems, auth + username, `submit_result` with
base MP + first blood/speed/clean, tiers + rank-up overlay, leaderboard home (All-time + This
Week) with podium and animations, AC breakdown animation.
✅ Done when: two accounts can solve problems, see MP change correctly, and see each other move
on the leaderboard live.

**Phase 2: Daily habits**
Streaks + freezes + nightly job, daily problem + modifiers, mystery box, coins, live feed with
reactions, sounds, Discord webhook.
✅ Done when: cron jobs run (test by calling the functions manually), Discord gets a rank-up post.

**Phase 3: Head-to-head**
Duels (flow, Realtime progress, Elo, result screen, rematch), wagers + debt ledger, rivals,
presence sidebar.
✅ Done when: two browsers can duel end-to-end and MP transfers correctly.

**Phase 4: Economy & territory**
Bounties, King of the Hill crowns, shop + power-ups in duels, Hall of Shame, solution reveal +
reactions, badges (full list).

**Phase 5: Long-term progression**
Weekly seasons + titles, quests + skill map, Season Pass + cosmetics + equipping, prestige,
group goal.

**Phase 6: Events & polish**
Battle Royale, profile MP history chart, admin page, mobile polish, reduced motion,
empty/loading/error states, 40+ problems.

---

## 23. Testing

- Vitest unit tests for: `tierFor`, the MP formula (all bonus combos and cap), Elo delta, streak
  day math across Darwin midnight, modifier checks, crown-steal comparison.
- SQL: a `supabase/tests/` folder with scripts that create 3 fake users and simulate a solve,
  a duel and a bounty, then assert the balances.
- Seed script `npm run seed` that creates demo users with varied MP/streaks so the leaderboard
  looks alive in dev.

---

## 24. Croc & Social layer (added 2026-11-18)

> Added on request ("make it way more quirky, personalised, gamified and social — Duolingo has an owl,
> MeetCode is a croc"). Everything above still applies; this section adds to it.

### 24.1 Chomp & your critter
- **Chomp** is the mascot: a saltwater croc from the Darwin billabong (pixel art, drawn procedurally in
  `src/lib/croc.ts`). He greets you (Darwin-time-aware lines), runs the shop, reports for the Bugle and
  fronts loaders, empty states and the 404.
- **Every player is a critter.** Avatars are critter heads, not photos. `profiles.croc = {species, skin, name}`
  (historic column name). Nine Top End species, **all free**: Saltwater Croc 🐊 (Chomp's kind, the default),
  Agile Wallaby 🦘, Kookaburra 🐦, Frill-necked Lizard 🦎, Green Tree Frog 🐸, Barramundi 🐟, Mud Crab 🦀,
  Carpet Python 🐍, Cockatoo 🦜. Each has its own default name (Chomp, Skip, Kooky, Frilly, Ribbit, Barry,
  Snips, Pip, Cheeky), its own full-body sprite (perched birds, a running frill-neck, a coiled python…) and hat
  anchors so every hat fits. Species live in `src/lib/critters.ts`; `critter_default_name()` mirrors the list
  on the server (a unit test checks they match).
- **Skins** recolour any species' body; signature features (the frill, the cockatoo's crest, beaks, eyes) keep
  their natural colours. Free skins: Natural, Olive, Harbour Blue, Hibiscus Pink. Premium skins
  (Albino, Golden, Midnight, Neon Mindil, Darwin Sunset) come from the Pass, mystery boxes or the Wardrobe.
- **Server:** `set_critter(species, skin, name)` validates the species, skin ownership and the name (≤16 chars;
  blank → that species' default). `set_croc(skin, name)` still works and keeps your species. Switching species
  in Settings keeps MP, hats and skins; a default name follows the species, a custom one is kept.
- **Evolution:** each tier (§4) has a hat: 🥚 Egg Shell → 🐣 Propeller Beanie → 🐒 Headphones → 🐛 Akubra →
  🧙 Wizard Hat → 🚀 Cyber Visor → 👑 Golden Crown. Rank-up (§4) is shown as an **evolution sequence**.
  An equipped cosmetic hat (`croc_hat`) overrides the tier hat on avatars.
- **Croc mood** (UI only): fed & happy if you solved today; hungry if not; STARVING after 19:00 Darwin with a
  streak at risk; snoozing with no streak.
- **Onboarding** = hatching: crack the egg (it hatches into a random critter), keep it or pick another,
  pick colours, name it, pick a handle.
- New cosmetic types `croc_skin`, `croc_hat`; frames/borders carry a `color` for pixel frames.

### 24.2 Swamp Chat
- Rooms: `swamp` (everyone), `meet:<code>`, `duel:<id>` (the two duellists only), `arena:<id>`.
- Text (≤500 chars) or a **sticker** (a pose of the *sender's own* critter: species + skin). Replies, one reaction per
  player per message (🔥 😂 💀 🐊 👏 ❤️), delete your own (admins: any).
- `@username` mentions → private `mention` notification (max 5 per message).
- Rate limit: 5 messages per 10 s per player.

### 24.3 Comments
- Threads on feed posts, accepted solutions and profile **guestbooks** (1–500 chars, 6/min).
- Solution comments follow §11.4: you can only see/comment on solutions to problems you've solved.
- The target's owner gets a `comment` / `guestbook` notification; @mentions notify too.
- Delete: your own; guestbook owners can delete entries on their wall; admins anything.

### 24.4 Hype, nudge, cheer
- **Hype** 🙌: kudos to a friend. Once per friend per Darwin day, max 10/day. The first 5 hypes a player
  receives each day give them **+5 XP**. Not posted to the feed (no spam), but counted on profiles and the Bugle.
- **Nudge** 👉: only for a friend who hasn't solved anything today; once per friend per day. If they
  solve something later that day, **both** of you get **+10 XP** (`nudge_bonus`, paid on their first AC).
- **Cheer** 📣: a live floating emoji sent to someone who's online right now (Realtime broadcast on
  `presence:online`, nothing stored).

### 24.5 Daily missions
- 3 per player per Darwin day: one solo, one social, one wildcard (deterministic from day + player).
- Pool: solve 2 · clean solve · Medium/Hard · today's daily · solve in JS · solve in Python · quest node ·
  react ×3 · hype ×2 · chat ×3 · comment · nudge · play a duel. Rewards 10–25 🪙 or 20–40 XP each.
- Claim all three → open the **Croc Chest**: +40 🪙, +40 XP and a 30% chance of an unowned cosmetic.

### 24.6 Meet rooms
- Ephemeral group sessions (`/meet/<code>`, code like `salty-barra-42`) on Realtime presence + broadcast.
- Host = earliest joiner (hands over automatically). Host picks a problem (or random by difficulty)
  and starts a round with a 3-2-1; crocs race down swim lanes as their tests pass; medals by finish time.
- Room chat persists in `chat_messages`. Solves are normal `practice` submissions (§3 rewards apply).

### 24.7 Wardrobe & shop
- Cosmetics with `source = 'shop'` and `data.price` can be bought with coins (`buy_cosmetic`).
  Never real money. Some cosmetics stay Pass/mystery-box only.

### 24.8 The Billabong Bugle
- A weekly pixel newspaper (`/bugle`, `get_bugle(week)`): headline from the week's biggest story
  (upset → crown heist → bounty → top solver), top chompers, MP movers, crown watch, first blood, duel
  desk, social pages, Hall of Shame corner (opt-outs never appear), classifieds; browsable by week.

### 24.9 Content
- **154 problems** (the original 42 + 112 new, NeetCode-150-style coverage): arrays & hashing, two pointers,
  sliding window, stack, binary search, linked lists (`{val, next}` objects), trees, tries, heaps,
  backtracking, graphs, advanced graphs, 1-D/2-D DP, greedy, intervals, maths & bits. Design problems
  (LRU Cache, Min Stack, Trie, Median Finder) take `(ops, args)` and return each call's result.
- **18 quests**: the 7 from §14 plus Sliding Window Shallows, Binary Search Billabong, Linked List Lagoon,
  Termite Mound Heaps, Bush Track Backtracking, Katherine Gorge Greedy, Tiwi Interval Islands, Cattle
  Station Strings, Arnhem Advanced Graphs, Kakadu Grid DP, Mangrove Maths. The quest page is a
  Duolingo-style path.

### 24.10 Look & feel: modern pixel (added 2026-11-18)
- **Pixel art** for everything that is a *thing*: critters, hats, icons, the swamp scene, the logo, page titles
  and big numbers (Tiny5 display face; Press Start 2P only for arcade moments: CHOMPED!, VS, K.O., countdowns).
- **Modern, readable UI** for everything you *read*: Nunito for labels, buttons, chat and body copy; text tones
  tuned for ≥ 4.5:1 contrast on the dark surfaces.
- **Surfaces** (`frame()` in `src/lib/frame.ts`): rounded cards with a 2px edge, soft top highlight and a solid
  3D lip; buttons are Duolingo-style (lip underneath, sink by exactly the lip when pressed); pill chips, pill
  tabs, rounded progress bars, rounded avatar tiles (an equipped frame colour glows).
- **Retro frames** (`retroFrame()`, notched 9-slice pixel borders) only for in-world props: the Billabong Bugle
  and WANTED posters.

### 24.11 Data model & functions (additions)
```sql
profiles.croc jsonb {species, skin, name}, profiles.status text (≤80)
chat_messages(id, room, user_id, body, sticker, reply_to, deleted, created_at)
chat_reactions(message_id, user_id, emoji, created_at)
comments(id, target_type feed|solution|profile, target_id, user_id, body, created_at)
social_actions(id, kind hype|nudge, from_user, to_user, payload, paid, created_at)
mission_claims(user_id, day, mission, reward, claimed_at)
feed_reactions.created_at
```
Functions: `set_critter, critter_default_name, set_croc, set_status, send_chat, delete_chat, post_comment, delete_comment, hype, nudge,
pay_nudges, mission_defs, missions_for, mission_progress, get_missions, claim_mission, claim_chest,
buy_cosmetic, get_profile_extras, get_bugle, notify_mentions`. Realtime adds `chat_messages`,
`chat_reactions`, `comments`.

**Phase 7: Croc & social layer** — everything in §24. ✅ Done when: two players can hatch crocs, chat
with mentions/stickers, hype/nudge (with the nudge payout), clear missions, race in a Meet room and read
the Bugle.

---

## 25. Guest mode 👻 (added 2026-11-19)

> Added on request: "a continue as guest mode … saved in their browser … won't be visible to the other
> players … if they want to save their progress they must sign up, and be on the leaderboard."

### 25.1 Playing as a guest
- The login screen offers **👻 Just let me play (guest)**: a Supabase *anonymous sign-in*. It's a real but
  hidden account whose session lives in this browser's storage (localStorage, not a cookie). Same browser =
  same guest; clearing site data, closing a private window or switching device loses it.
- Guests hatch a critter like everyone else (egg, species, colours, name) but **skip the handle**. They get a
  private placeholder `guest_<14 hex>` that the app never shows.
- **The solo game is real**: MP (Base, Speed, Clean, Daily, Modifier, Comeback, streak multiplier), XP, coins,
  streaks and freezes, quests, daily missions (three *solo* ones), mystery boxes, the Season Pass, the shop
  and wardrobe, badges, evolution and rank-up celebrations.
- **Invisible**: never on the leaderboard (a guest sees a see-through "you'd be #N, tap to claim it" row
  instead), the feed, Discord, the online list, the Bugle, the weekly season or anyone else's profile. RLS
  hides their rows (profiles, solves, mp_events, badges, quests_progress, user_cosmetics, submissions) from
  everyone else, admins included.
- **Takes nothing shared**: no First Blood (and a guest's solve doesn't stop a member getting one), no crowns,
  no bounty claims, no Mega Croc progress or group-goal reward, no season placing or titles.
- **Members only** (the server refuses with hint `guest`; the app opens the sign-up sheet instead): chat
  (§34: guests no longer read it), comments, reactions, hype, nudge, cheers, duels, rivals, bounties, Battle Royale,
  Meet rooms and handles. Members can't hype, nudge, duel, mention or rival a guest either.

### 25.2 Signing up keeps everything
- **Save my progress** (navbar, home banner, account menu, Settings, any locked feature) opens the sheet:
  **Save with GitHub** (`linkIdentity`) or **Email me** (`updateUser({ email })`, then tap the confirmation
  link). Both keep the same user id, so every row carries over.
- When `auth.users.is_anonymous` flips to false, a trigger sets `profiles.is_guest = false`. The app then asks
  the new member to **claim a handle** (the `guest_` prefix is reserved) and they land on the leaderboard with
  all their MP.
- If that GitHub account or email already has its own critter, the sheet says so in plain words; the guest
  stays a guest in this browser.

### 25.3 Leaving & housekeeping
- A guest can't log back in, so **Leave guest mode** warns first, then deletes the guest (`discard_guest`).
- Daily cron `purge_stale_guests(30)` deletes guests nobody has seen for 30 days (no sign-in, session refresh
  or submission). Admin job `purge_guests` runs it by hand.

### 25.4 Data model, functions & settings
```sql
profiles.is_guest bool        -- synced from auth.users.is_anonymous (insert + upgrade triggers)
leaderboard.is_guest           -- the view returns members, plus your own row while you're a guest
```
Functions: `is_guest, assert_member, hatch_guest, discard_guest, purge_stale_guests`; `submit_result` also
returns `guest`. Supabase settings: **Allow anonymous sign-ins** and **Allow manual linking**
(Authentication → Sign In / Providers). If strangers ever abuse guest sign-ins, add CAPTCHA (Turnstile) to
anonymous sign-ins; the per-IP rate limit is 30 an hour by default.

**Phase 8: Guest mode**, everything in §25. ✅ Done when: a guest can hatch, solve and see where they'd rank
without anyone else seeing them; every shared feature asks them to sign up; signing up with GitHub or email
keeps every point and, after claiming a handle, puts them on the leaderboard.

## 26. The living billabong 🌅 (added 2026-12-02)
The world should feel alive: the sky follows the real clock, the Top End seasons bring their weather, every
critter has its own home, and players can wear the app in their own colours. Scenes stay procedural pixel
art (one SVG, CSS animations, `prefers-reduced-motion` respected), so none of this costs hosting.

### 26.1 Sky, seasons & weather (`src/lib/sky.ts`)
- **Real time, smooth:** the sky blends through night → first light → sunrise → morning → midday → arvo →
  golden hour → sunset → twilight on the **viewer's own clock**, updating every minute. The sun arcs east to
  west, the moon and stars come out at night, and scenery is lit to match (warm at dusk, blue at night).
- **Darwin seasons by month:** dry (May–Sep), the build-up (Oct–Nov), the wet (Dec–Apr).
- **Shared weather:** each 2-hour block's weather is seeded by the date, so mates see the same storm.
  Wet: afternoon storms (rain, lightning), showers, cloud. Build-up: storms building, haze. Dry: clear skies
  and burn-off smoke. A **rainbow** can follow rain in daylight.
- **Wildlife:** birds by day (cockatoos in the treetops), bats at dusk, jumping fish, fireflies after dark
  (not in the dry), the odd shooting star.
- **Settings → Billabong sky** (per device): Real time / always dawn, day, dusk or night; weather and wildlife
  on/off. `?hour=18.5&weather=storm&season=wet` on any page previews a sky.

### 26.2 Critter homes (`src/lib/biomes.ts`)
| Critter | Home | Features |
|---|---|---|
| Croc | Billabong | lily pads, reeds, mangrove shore |
| Wallaby | Red Centre | red sand, spinifex, desert oak, a mesa |
| Kookaburra | Gum Woodland | ghost gums, long grass, wildflowers |
| Frill-neck | Escarpment | sandstone cliffs, waterfall, plunge pool, pandanus |
| Frog | Monsoon Forest | vines, ferns, waterfall, lily pond |
| Barra | Estuary | mangrove roots, a tinny, city lights after dark |
| Mud crab | Mudflats | low tide, crab holes, scuttling crabs, shells |
| Python | Savanna | spear grass, magnetic + cathedral termite mounds |
| Cockatoo | Treetops | canopy, a branch to perch on |

Your home is your Home banner; a profile shows *that player's* home (visiting mates). The login screen shows
a random critter's home each visit; onboarding shows the home of the critter you're hatching.

### 26.3 App themes (cosmetic type `app_theme`)
A theme is an accent colour + a neutral hue. The client re-hues the whole palette in OKLCH, keeping every
colour's **lightness**, so contrast stays as tuned (unit tests check every shipped theme). Points gold, tier
colours and success green never change.
- **Critter homes (free):** each species' colours; with nothing equipped you wear your critter's.
- **Rank rewards (`source = 'tier'`):** Monsoon (Junior Dev), Mango Season (Code Monkey), Firefly (Bug Hunter),
  Wizard's Robe (Algorithm Wizard), Mindil Neon (10x Engineer), Legend Gold (MeetCode Legend). Equippable once
  you've reached the tier; equipped themes stay if you drop.
- **Trading Post (coins):** Ochre 100, Wet Season 120, Box Jelly 150, Ghost Gum 200.
- Picked in **Settings → App colours**; saved in `profiles.equipped.app_theme`, so it follows you across devices.
  `set_equipped('app_theme', id)` checks free / tier / owned server-side.

### 26.4 Chomp's banter (`src/lib/banter.ts`)
The home-banner speech bubble is built from what's true right now, then the most relevant lines win
(priority 5 → 1): a streak dying at midnight, someone within 40 MP above or behind you, an evolution within
40 MP, a long break, your first solve; then hot streaks, personal bests, being #1 or last, your rival, the
week's leader, milestones; then the daily, coins, the weather, the season and the hour. It never claims
anything false (no "0 MP ahead", no streak talk without a streak, no last-place jabs at brand-new players).
Tap the bubble to hear another line.

**Phase 9: Living billabong**, everything in §26. ✅ Done when: the home banner changes with the clock and
the weather, every critter has its own home, and a player can switch to any unlocked theme and see the whole
app recolour.

## 27. Interview-grade problems & the roadmap 🎯 (added 2026-12-02)
Goal: a player who works through MeetCode can pass a FAANG-style coding interview. The problem set mirrors the
**NeetCode 150** (the standard interview curriculum) plus 26 warm-ups and extras, 176 problems in total.

### 27.1 LeetCode-faithful judging
- **Same shapes as LeetCode:** `ListNode`, `TreeNode` and `Node` are predefined; tests store LeetCode arrays
  (`root = [4,2,7,1,3,6,9]`, `head = [3,2,0,-4], pos = 1`). Design problems are real classes (`LRUCache`,
  `MinStack`, `Trie`…) driven by method calls; codecs round-trip (`Codec.serialize/deserialize`, `encode/decode`).
- **In-place** problems (Move Zeroes, Rotate Image…) return nothing; the judge inspects the argument afterwards.
- **"Return in any order"** is honoured: `any-order`, `any-order-nested`, and validators for problems with many
  correct answers (`topo-order` for Course Schedule II, `alien-order`, `longest-palindrome`).
- One judge per language: `src/runners/harness.py` (Pyodide in the browser and the verifier) and
  `src/runners/judge.ts` (JS worker), kept in step by unit tests that run JS solutions for every input type.

### 27.2 Every problem page
Statement in our own words · worked **examples** with explanations (real tests, so they are verified) ·
**constraints** · **follow-up** · ≥ 6 tests (≥ 4 for design) covering edge cases, the rest hidden until you run ·
the **key idea** (`pattern`) revealed once solved · the 💡 hint power-up as before.

### 27.3 Proven correct
`npm run verify:problems` runs each problem's reference solution (`problems/solutions/<id>.py`, never shipped to
the browser) through the real judge against every test, and checks the page is complete (examples, constraints,
params, starter code, hint, unique tests). Larger expected outputs (e.g. all 92 eight-queens boards) are generated
by the reference; small hand-written cases double-check it.

### 27.4 The roadmap
Problems → **Roadmap** shows the 18 NeetCode topics in order (Arrays & Hashing → Two Pointers / Stack → … →
Advanced Graphs, 2-D DP, Bit Manipulation), what each builds on, progress per topic, solid pills for the NeetCode 150
and dashed ones for extras, and **Next on your path**: the first unsolved core problem. **Interview readiness**
grows with NeetCode 150 progress: Just hatched → Finding your feet → Phone-screen ready → Onsite contender →
Almost interview-ready → FAANG ready.

**Phase 10: Interview-grade problems**, everything in §27. ✅ Done when: every problem verifies, the 150 core
problems match NeetCode's topic counts, and a player can follow the roadmap from their first Easy to the last Hard.

## 28. Quest worlds: the home page 🗺️ (added 2026-12-02)
Quests are the main event: the home page (`/`) is a Super Mario-style world map of the roadmap (§27), and the
leaderboard moves to a side panel (full board, podium, bounties and feed at `/leaderboard`).

### 28.1 Worlds, levels and bosses
- **18 worlds**, one per NeetCode topic, in roadmap order: Hash Harbour ⚓, Twin Rivers 🌊, Stack Swamp 🥞,
  Window Wetlands 🪟, Binary Billabong 🔎, Linked List Lagoon 🔗, Tree Temple 🌳, Trie Treetops 🔤, Heap Mounds ⛰️,
  Backtrack Bush 🧭, Graph Jungle 🕸️, Pathfinder Plateau 🗺️, DP Volcano 🌋, Grid Gorge 🧮, Greedy Gorge 🍯,
  Interval Islands 🏝️, Mangrove Maths 📐, Bitwise Bay 🔢 (`problems/quests.json`).
- **Levels** are the world's NeetCode 150 problems in order; each opens when the one before is cleared.
- **The boss** is the world's hardest problem (base MP ×1.5), guarded by a named boss (The Collision King, Rootkit,
  Dijkstra's Daemon…). It opens once every level is cleared.
- **Worlds branch like the roadmap:** a world opens when every world it builds on is conquered (beating Hash
  Harbour opens Twin Rivers and Stack Swamp).
- **Bonus ? blocks** are the world's warm-ups and extras (optional).
- Conquering a world (all levels + boss) still pays 200 XP, 50 coins and the world's badge (`check_quests`).
  `problems_meta.sql` retires old quests and re-checks progress against the new worlds.

### 28.2 Enemies: Bugs
Players are animals, so the enemies are **Bugs**: glitchy gremlins from bad code (Off-by-One Imp, Null Pointer
Wisp, Heisenbug, Merge Conflict…). Hand-drawn body plans with per-level seeded spots, neon colours per world; two
frames swapped by CSS plus an occasional glitch flicker; bosses are big, horned and crowned (`src/lib/bugs.ts`).
Locked levels show the Bug as a shadow.

### 28.3 The map and the victory march
- Chomp introduces quests on the first visit (typewriter dialogue; "How do quests work?" replays it).
- World strip (all 18, conquered 👑 / open / locked), then the world map: themed title card, snaking trail,
  a Bug on every level, boss lair, ? blocks, and your critter standing at your current level.
- Tapping a level shows its card: level code (1-3), problem, difficulty, the Bug guarding it and **Fight!**
- **Coming back after a solve:** the map remembers what you have already seen (per device). New kills replay in
  order: your critter walks over, chomps, the Bug flashes and bursts into pixels ("SQUASHED!"), the trail turns
  gold, your critter walks to the next level and it pops open ("NEW!"). Bosses take three hits with an HP bar and
  screen shake, then **WORLD CLEAR!** with confetti, the rewards and the worlds that just opened; **Onward!** flies
  you there. A binge of solves replays only the last few.
- Cheap by design: one SVG per sprite, CSS frame swaps, Framer Motion only for moves; reduced motion skips
  straight to the result.

### 28.4 The journey, side quests and victory (update)
- **One long vertical journey** (Duolingo-style): all 18 worlds stacked top to bottom, each a different place:
  its own ground, trail, landscape feature (river, lava flow, open sea with islands, glowing grid), hand-drawn
  pixel props recoloured per world (palms, gums, ruins, totems, termite mounds, crystals, lanterns, boats…),
  big landmarks at the edges and ambient life (fireflies, bubbles, embers, falling leaves, stars, dust, clouds,
  binary rain, coins, sparkles, waves) (`src/lib/worldThemes.ts`, `src/lib/props.ts`). Worlds are joined by a
  **warp gate** after each boss. A sticky world strip follows your scroll; 📍 Me jumps back to your critter.
  Offscreen worlds skip rendering (`content-visibility`), so the long page stays light.
- **Victory screen:** clearing a quest level for the first time plays the fight full-screen on the world's
  scenery (face-off → chomp → the Bug bursts → VICTORY! / BOSS DEFEATED! with MP, coins, XP, streak), then
  **March on** opens the map, where the Bug pops and your critter walks on to the next level with the camera
  following. After a boss it walks into the warp gate, WORLD CLEAR plays, and **Warp onward!** carries you to
  the next world.
- **Main quests** are the levels and bosses (the NeetCode 150 path). **Side quests** are 4 optional challenges
  per world (72 in all), shown as 🧰 chests on little side paths:
  Treasure Hunt (crack its ? blocks) or Speedrunner (a level within 10 minutes of opening it), First-Try Hero
  (levels cleared on your first submit), Bilingual Bandit (levels passed in both Python and JavaScript) and
  Flawless Boss (the boss on your first submit). Progress is computed server-side from real submissions
  (`side_quest_progress`, `my_side_quests`); `claim_side_quest` pays coins + XP once. Coins buy hats, skins,
  themes and power-ups in the Trading Post; XP fills the Season Pass.

**Phase 11: Quest worlds**, everything in §28. ✅ Done when: the home page is the quest map, solving a level and
returning plays the squash-and-march sequence, and beating a boss opens the next worlds.

## 29. Code hints & the 📖 Reference 💡 (added 2026-12-03)
Help with the *language*, never the *solution*. Like VS Code, but tuned for interview prep.

**What players get**
- **Type `.` after a variable** and a list of that type's methods appears. Each method shows its signature and Big-O, and the docs include an example and a gotcha.
  - **Python types are guessed lightly** from type hints, assignments (`seen = {}`, `q = deque()`), method return values (`s.split()` → list), loop variables, and the problem's own inputs (`nums` is a list in Two Sum).
  - **When the type is unknown,** methods of every common container are offered, labelled by type.
  - **`TreeNode`/`ListNode`** suggest `val`/`left`/`right`/`next`.
- **Hover a built-in or method** (`len`, `sorted`, `heappush`, `Counter`…) to see what it does, Big-O, an example and the common gotcha.
- **Inside `(`,** parameter hints show the parameters, with the current one highlighted.
- **JavaScript** keeps Monaco's own TypeScript engine, limited to the ES2022 library (no DOM noise), with `ListNode`/`TreeNode`/`Node` declared. Hovers add a "🐊 MeetCode notes" card (e.g. `sort()` without a comparator sorts as strings).
- **📖 Reference** is a toolbar button that opens a searchable side drawer. Searching by purpose ("frequency" → `Counter`, "queue" → `deque`) works through tags. It has group chips, expandable cards, and a mode switch.

**Not cheating:** the hints never complete code beyond one identifier. There are no snippets, no AI and no pattern hints. All data is static (`src/lib/codeHelp/python.ts`, `javascript.ts`).

**Not in your face: modes** (per device, `localStorage meetcode:code-hints`, also in Settings → Code hints):
| Mode | Behaviour |
|---|---|
| Gentle (default) | suggestions only after `.` or Ctrl+Space; hover docs; parameter hints |
| Full | suggestions as you type (VS Code feel) |
| Off | nothing pops up; 📖 Reference stays in the toolbar |

**Discoverable, not hidden:**
- On the first visit to the editor, Chomp shows a callout ("New: code hints!") with *Show me*, which opens the Reference. It is shown once (`meetcode:code-hints-intro`).
- A NEW badge sits on 📖 until the player has seen the callout.
- A one-line tip strip sits under the editor.
- Chomp's idle quips include hint tips.

**Files:**
- `src/lib/codeHelp/` (`types`, `python`, `javascript`, `engine` + `engine.test.ts`, `prefs`, `monaco`)
- `src/components/CodeReference.tsx`, `CodeHintSettings.tsx`
- wired up in `CodeEditor.tsx`

**Coverage test:** every built-in and method used in `problems/solutions/*.py` must have a reference entry.

## 30. Stats, rivalries & visiting friends 📊 (added 2026-12-04)
The leaderboard page gets a **🏆 Rankings | 📊 Stats** switch (`/leaderboard?view=stats`). The window is **This week** (Darwin Monday), **30 days** or **All time**. Everything is computed from data we already keep: no new tables.

**The race**
- A step-line chart of everyone's MP over the window, replayed backwards from today's MP using `mp_events`.
- **You are always gold.** The 4 players nearest to you get validated colours (`src/lib/chartColors.ts`): colour follows the player (join order), never their rank. Everyone else is a grey line.
- Legend, direct labels, crosshair tooltip, and a table view.
- **Overtake ticker:** "X passed Y → #2 · 3h ago". **Gap to next:** "190 MP behind jess: about 3 Hard solves", also on YourCard.

**Awards** (only real winners; ties go to whoever is listed first):

| Award | Rule |
|---|---|
| 🔥 On Fire | most MP gained |
| 🦉 Night Owl | solves before 5am (Darwin) |
| 🌅 Early Croc | solves from 5 to 8am |
| ⚡ Speed Demon | fastest open → first accepted |
| 🎯 Sniper | best first-try rate (3+ problems weekly, 5+ otherwise) |
| 🔨 Never Gives Up | most fails before the first AC on one problem |
| 🩳 Code Golfer | shortest passing code on problems 2+ players solved |
| 🗣️ Polyglot | solves in both languages |
| 🧊 Hibernating | longest without a solve, 5+ days (cheeky; icy card) |

Runtime awards are left out on purpose: runtimes depend on each player's device.

**By the numbers:** solves, MP, active critters, busiest day, crowd favourite, most feared (lowest first-try pass rate, all time).

**Rivalries**
- The closest race.
- Your 😈 nemesis and 🍖 favourite snack (from your own duels).
- Head-to-head with any mate: duel record (`get_h2h`), solved-first count, problems only you or only they have solved, and the topic where each of you leads. Plus a "Visit their map" button.

**You vs the world**
- **FAANG readiness /100**, a rough guide: 70% NeetCode 150 coverage, 15% Mediums & Hards, 15% first-try passes.
- The NeetCode 150 checkpoint, plus your biggest gap with a "Try …" button.
- **Topic radar:** you vs the crew average, with the 150 finish line as the outer ring.
- **First try vs LeetCode:** your (and the crew's) first-try pass rate vs LeetCode's public acceptance rate on the same problems. This reads `src/lib/leetcodeAcceptance.json` (`rates: { problemId: percent }`, `snapshot` date). While that file is empty, the card honestly says "coming soon".

**Visiting a friend's map:** `/quest/:username`. Nothing about it can be confused with your own map:
- A sticky banner in their critter's colour: "👀 Visiting Miguel's billabong", with "Back to my map".
- A dashed frame in their colour.
- Their critter on the trail; the 📍 button carries their name.
- Chomp gives a tour-guide line.
- **Read-only:** level cards say "Miguel cleared this on Sat 7 Nov ⭐" (or "fighting this right now", or "hasn't reached this yet") with a "Try it yourself" link. Chests show their progress (`get_side_quests_of`).
- **Your ghost:** a faded twin of you stands where you'd be on your own map.
- Visiting your own handle just goes home.

**Friends on your map:** each mate's critter stands on the level they're up to. Tap one to visit their map. The toggle "👥 Hide/Show mates on the map" is saved per device. Profiles show a **Journey** card (worlds as hexes, their critter, your ghost) with "Visit their map".

**Server:** `get_group_stats(since)` (security definer; only aggregates leave it, never code; guests excluded) and `get_side_quests_of(user)`. Tests are in `supabase/tests/game.sql` (§30 block) and `src/lib/stats.test.ts`.

## 31. The campfire chat 🔥 (added 2026-12-04)
Swamp Chat should feel like the group's place, not a work chat. Code: `src/lib/chat.ts` (pure, tested in `chat.test.ts`), `src/components/chat/`, `src/hooks/useTyping.ts`, `src/lib/prefs.ts`.

**🔥 The campfire** sits at the top of Swamp Chat, a pixel sandbank on the billabong under the live sky (§26).
- Everyone online (presence, §20.3) sits around the fire as their full-body critter, facing it. New arrivals walk in; leavers walk off.
- A new message pops up as a speech bubble over its sender for ~7 s. Only live messages do this, never history.
- Typers show "…" bubbles. Typing is an ephemeral broadcast on `typing:<room>`; nothing is stored, and guests are never announced.
- From 23:00 to 05:00, critters who haven't spoken for 2 minutes doze off (z z). At night the fire glows brighter.
- 💻 under a name means that mate is on a problem. Tap a critter to open their profile.

**💬 Messages**
- Speech bubbles tinted with the sender's critter colour. Yours sit on the right.
- Day dividers, and a "New since you left" line. The last-seen message id is stored per device.
- Formatting: ```fenced code``` (a tiny Python/JS highlighter), `inline code`, **bold**, @mentions and links.
- A problem link (`/problem/id`, or the full URL) also shows as a card with a "Try it" button.
- Hover a message (or tap it on a phone) to react or reply.

**🔥 Game moments:** feed events (first bloods, rank-ups, duels, crowns, bounties…) are woven into Swamp Chat between messages, with feed reactions. They only fill the span the loaded messages cover. You can switch them off.

**🐊 Chomp, the host:** posts are computed on the client and are the same for everyone, so nothing is stored.
- Each morning (06:30 Darwin, or now if that's still ahead), Chomp announces the Daily Problem and its modifier, with a card.
- After 36 hours of silence, Chomp pokes the group: a coding riddle (answer behind a spoiler) or a nudge to /duel or /poll.

**/ Commands** (type `/` for a palette):
- `/duel @mate` opens the challenge modal; `/hype @mate [why]` and `/nudge @mate` use the §24 RPCs.
- `/poll Q | a | b` takes up to 4 options. It's stored as a normal message (`📊 POLL: …` plus 1️⃣–4️⃣ lines). A vote is your one reaction on it, so it's one vote each and you tap again to take it back.
- `/roll [sides]`, `/flip` and `/shrug` post fun results. Friends trust: these rolls happen on the client.

**📣 Chat follows you:**
- An unread badge sits on the Chat tab (desktop and mobile).
- When a mate posts in Swamp Chat while you're on another page, a pop-up (bottom left) shows their critter and message, with ↩ quick reply and "Open chat".
- Its 🔕 menu offers: "Not on this page" (until you reload), "Only when I'm @mentioned" or "Turn chat pop-ups off".
- Never during duels or a Battle Royale. Guests don't get pop-ups.

**Preferences** live in one per-device store, `src/lib/prefs.ts` (`chatPopups: all|mentions|off`, `chatMoments`, `matesOnMap`), shown in Settings → Chat. New toggles go there, ready for a future all-in-one settings hub.

**Server:** only one change: `chat_reactions` also accepts 1️⃣–4️⃣ (poll votes). Reactions everywhere now switch with UPDATE instead of upsert, because only the `emoji` column is updatable. The old upsert was being rejected.

## 32. Chomp, the host 🐊 (added 2026-12-04)
Chomp lives in Swamp Chat. He watches the game, answers questions and runs two small daily games. There's no AI yet: everything is rule-based. An AI "brain" is far-future scope.

**His eyes (posts).** `chompPosts()` in `src/lib/chomp.ts` works these out on each client. They're deterministic, so everyone sees the same thing, and nothing is stored. All times are Darwin time.

| When | Post |
|---|---|
| 06:30 | Today's Daily and its modifier, plus the 🎯 dare card |
| 10:00 | 🧠 quiz card |
| First Daily solve | "X just chomped the Daily". This replaces the first-blood moment. |
| 12:30 | Check-in (who has solved it so far) |
| 19:00 Sunday | Weekly recap (the week's MVP) |
| 20:30 | Wrap-up: MVP and streaks at risk |
| Rank-ups / streak milestones | A cheer in his own voice. This replaces the feed moment (`voices`). |
| 36h of silence | A poke with a riddle (answer hidden as a `||spoiler||`) |

**His ears (`@chomp`).** A message starting with `@chomp` gets a reply. Commands: `hint` (topic plus pattern blurb for the Daily, no spoilers), `next` (the roadmap's next problem), `standings`, `roast me`, `riddle` and `fact`. The composer suggests him after `@` and lists his commands.

The asker's client writes the reply. It's stored as a `chat_messages` row with `bot='chomp'`, `reply_to` set to the question, and `user_id` = the asker, through `chomp_reply()`. The server only accepts it as a reply to your own non-bot `@chomp` message that's under 2 minutes old, and only once per question.

Bot rows:
- render as Chomp
- don't group with the asker's messages
- don't trigger pop-ups
- don't count toward the chat rate limit or the chat mission

**His games** (`chomp_today()` returns both):
- **Daily quiz.** One question a day from a 40-question bank (`supabase/chomp_quiz.sql`): concept quizzes plus Python/JS "guess the output". The bank is readable only through RPCs, so answers never ship to the client. You get one guess (`answer_chomp_quiz`). The first correct answer wins +15 🪙, and every correct answer earns +10 XP. The answer and explanation show up only after you've guessed.
- **Group dare.** The target is 2–3 solves of today's Daily, depending on how many people were active this week. Once the target is met, each solver claims +15 🪙 (`claim_chomp_dare`, once per day).

**At the campfire.** Chomp sits behind the fire. His mood is `chompMood()`: asleep from 23:00 to 05:00, happy once half the crew has solved something today, hungry/sad after noon with no solves, idle otherwise. New posts and replies pop up over his head.

The username `chomp` is reserved.

## 33. Dens 🏠 (added 2026-12-04)
Every critter has a den: a little pixel room at `/den/:username`. You can get there from the More menu ("My Den") and from every profile ("Visit den"). Coins buy furniture, and friends can drop by.

**Shop.** There's a new **Den** tab in the Trading Post. Den things are cosmetics with `type = 'den'`, bought with `buy_cosmetic`. The price mix:

| Range | Items |
|---|---|
| 30–80 🪙 | Big fern, Big-O poster, cactus, rugs, wall clock, floor lamp, mug shelf, fairy lights, window, beanbag, gaming chair |
| 90–300 🪙 | Bookshelf, coding desk, neon `</>` sign, comfy bed, barra tank, trophy cabinet, server rack |
| Big goals | Arcade cabinet (500), Golden Chomp statue (800) |
| Wallpapers | Timber (free), Mint 40, Red brick 60, Jungle 80, Night sky 120 |
| Floors | Floorboards (free), Teal carpet 50, Checker tiles 60, Indoor lawn 80 |

Everyone starts with three free starters: a milk crate, a pot plant and a Hello World poster (`source = 'starter'`, not for sale).

**The room** is 200×120 art pixels, drawn as one SVG (`src/components/den/DenRoom.tsx`), with the wall on top and the floor below.
- Wall things hang on the wall, rugs lie flat on the floor, and everything else stands on the floor. Floor things are drawn back to front by their feet (`drawOrder`).
- The window shows the live Darwin sky, the trophy cup takes the owner's tier colour, and the neon sign glows at night.
- Your critter wanders around the room, and falls asleep from 11pm to 6am.

**Decorating** (owner only):
- **Decorate** opens a tray of things you own but haven't placed. Tap one to drop it in.
- Drag things around; they snap into their zone (`clampPlace`). Tap one for Flip, Put away and arrow nudges.
- Pick a wallpaper and floor (locked ones show 🔒).
- **Save den** calls `save_den(layout, wall, floor)`. The server checks that every item is starter or owned, used once, at most 40 items, inside the room, and that you own the wallpaper and floor.

**Visiting.** Friends press **🔥 Cosy!** (`like_den`). It works once per friend per den, can't be used on your own den, and is members only. The first time each friend does it, the owner gets +5 🪙 and a `den_like` ping. The den also shows a count of cosies and the last 8 visitors.

`get_den(username)` returns the owner, layout (`null` = never decorated, so the starter room is shown), wall, floor, likes, whether you've liked it, and visitors. Guests' dens are invisible, like guests everywhere else.

**Data:** `dens(user_id pk, layout jsonb, wall, floor, updated_at)` and `den_likes(owner, user_id, pk(owner, user_id))`. Both have RLS on and no policies; all access is through RPCs.

The art, prices and placement rules live in `src/lib/den.ts`. The catalogue rows in `schema.sql` must match it (`den.test.ts` checks this). Preview the art with `node scripts/sprite-sheet.ts out.png den`.

## 34. Invite-only, the admin & the Settings hub 🔒 (added 2026-12-04)
MeetCode is in Jason's portfolio, so real accounts are **invite-only**. The **guest demo stays open**: anyone can try it without an account. Guests are invisible, can't do social things, and are purged after 30 days.

**Access** is stored in `profiles.access`: `pending | approved | rejected | banned`.
- Accounts that existed before this change were set to `approved`.
- New GitHub/email sign-ups start `pending`, and so do guests who sign up.
- `profiles.is_member` is a generated column: `not is_guest and access = 'approved'`. Everything that used to hide guests now hides non-members: the leaderboard view, RLS read and insert policies, feed events, stats, chat, rivals, duels, dens, quiz and dare counts.
- `assert_member()` raises "Your account is waiting for approval" (hint `pending`) for anyone not approved. The admin always counts as a member.

**The gate.** After picking a username, a non-approved account sees only `AwaitingAccess`:
- **Pending:** Chomp asks "who are you? how do you know Jason?" `request_access(note)` saves the note (3–300 characters) and pings the admin once (`access_request`). The page checks in every 15s and on focus. Once approved, the app opens with a "You're in!" toast (`access_approved`).
- **Rejected / banned:** a polite dead end, with a "Try the guest demo" button and sign out.

**One admin.** `profiles.is_admin` can't be written by clients, and a unique partial index allows only one admin. Set it once in the SQL editor: `update public.profiles set is_admin = (username = '<your handle>');`. Every admin RPC calls `assert_admin()`.

**Control room** (`/admin`). The navbar avatar shows a badge with the number of people waiting (`admin_pending_count`). There are three tabs:
- **Requests:** each card shows the critter, handle, email, sign-in method, sign-up time and note, with **Let in** and **Reject** buttons (`admin_set_access`).
- **People:** everyone with a real account (`admin_users`, which includes email and last sign-in). Search, filter by access, and tap a row to edit:
  - access: member / waiting / rejected / banned (you can't change your own);
  - username, with the same rules as `set_username`;
  - status line, coins (0–100000), streak, and freezes (0–3), via `admin_update_user`;
  - MP adjust with a reason, via `admin_adjust_mp` (audited);
  - delete the account by typing the username (`admin_delete_user`), which removes the auth user and everything cascading from it. The admin can never be deleted.
- **Tools:** jobs (now including purge idle guests), recompute stats, and recent submissions.

**Settings hub** (`/settings`). One page, one tab per area. Desktop shows a side nav with your critter; phones show tabs across the top. Deep link with `?tab=`.

| Tab | Contents |
|---|---|
| Critter | Species, skin + name, hat |
| Look | App colours, Billabong sky, other cosmetics, den shortcuts |
| Social | Status line, chat pop-ups, game moments, mates on map, Hall of Shame |
| Coding | Code hints |
| Sound | 8-bit sounds |
| Account | Handle, sign-in method + email, member since, access, sign out (admin: Control room); guests get the save / leave card |

The sections live in `src/components/settings/Sections.tsx`. New per-device toggles still go in `src/lib/prefs.ts`; give them a home in one of these tabs.

### 34.4 Who may look (security pass, 2026-12-04)
Three kinds of viewer, enforced in Postgres (RLS + every data-returning RPC), not just in the UI:

| Viewer | Sees |
|---|---|
| Member (approved) / admin | Everything social: chat, comments, guestbooks, feed, dens, Bugle, presence, live rooms |
| Guest (public demo) | "The board" only: leaderboard, friends' critters / MP / ranks, quest maps, stats, crowns, bounties, seasons. Chat, Bugle and friends' dens show a Members-only lock; guestbooks are hidden |
| Waiting / rejected / banned | Their own rows only (the waiting screen) |

- Helpers: `can_view()` (member or admin) and `can_view_board()` (+ guests), used by policies and RPCs.
- Join notes live in `access_requests` (owner + admin only; not in Realtime), never on `profiles`.
- `profiles.avatar_url` is not client-writable (set from GitHub at sign-up), so nobody can plant a tracking image.
- Broadcast / presence topics are **private channels** (`joinChannel` sets `private: true`); `realtime.messages`
  policies admit members only, and `duel:{id}` only its two duellists. Dashboard: Realtime → turn off
  "Allow public access".
- `public/_headers` ships a CSP (scripts: self + cdn.jsdelivr.net, with eval only because the runners execute
  your own code), `frame-ancestors 'none'`, nosniff, HSTS and a strict referrer policy. New external hosts must
  be added there.
- Known trust limit: solutions run in the browser, so `submit_result` trusts the client's pass/fail (friends
  trust). The admin can fix scores with the MP tool and delete submissions.
