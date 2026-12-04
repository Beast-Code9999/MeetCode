-- MeetCode schema — SPEC.md §20 (all phases).
-- Run in the Supabase SQL editor in this order:
--   schema.sql → functions.sql → problems_meta.sql → (optional) cron.sql
-- Safe to re-run (idempotent).

-- ═════════════════════════════════════════════════════════════ helpers
-- Start of the Darwin week (Mon 00:00 Australia/Darwin) containing at_time.
create or replace function public.darwin_week_start(at_time timestamptz default now())
returns timestamptz language sql stable set search_path = '' as $$
  select date_trunc('week', at_time at time zone 'Australia/Darwin') at time zone 'Australia/Darwin';
$$;

-- Current Darwin calendar date.
create or replace function public.darwin_today(at_time timestamptz default now())
returns date language sql stable set search_path = '' as $$
  select (at_time at time zone 'Australia/Darwin')::date;
$$;

-- ═════════════════════════════════════════════════════════════ core
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  avatar_url text,
  mp int not null default 1000 check (mp >= 0),
  prestige int not null default 0,
  coins int not null default 0 check (coins >= 0),
  xp int not null default 0,
  pass_level int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0,
  last_active_day date,
  freezes int not null default 0 check (freezes between 0 and 2),
  rival_id uuid references public.profiles (id) on delete set null,
  rival_changed_at timestamptz,
  title text,
  title_expires_at timestamptz,
  shame_opt_out bool not null default false,
  equipped jsonb not null default '{}',
  created_at timestamptz not null default now()
);
-- Columns added after Phase 1 (kept as ALTERs so existing databases upgrade in place).
alter table public.profiles add column if not exists is_admin bool not null default false;
alter table public.profiles add column if not exists clean_streak int not null default 0;     -- Perfectionist
alter table public.profiles add column if not exists duel_win_streak int not null default 0;  -- Undefeated
alter table public.profiles add column if not exists pass_month date;                         -- month the current XP belongs to
alter table public.profiles add column if not exists croc jsonb not null default '{"species":"croc","skin":"classic","name":"Chomp"}'; -- §24 your critter
alter table public.profiles alter column croc set default '{"species":"croc","skin":"classic","name":"Chomp"}';
alter table public.profiles add column if not exists status text;                             -- §24 status line
alter table public.profiles drop constraint if exists profiles_status_len;
alter table public.profiles add constraint profiles_status_len check (status is null or char_length(status) <= 80);
-- §25 guest mode: an anonymous Supabase user who plays solo and is invisible to everyone else until
-- they sign up (same user id, so all progress carries over).
alter table public.profiles add column if not exists is_guest bool not null default false;
create index if not exists profiles_guest_idx on public.profiles (created_at) where is_guest;

-- §34 Invite-only: every real account waits for the admin's OK. Existing rows were 'approved' when the column
-- arrived; new sign-ups (and guests who upgrade) start 'pending'. is_member = can be seen and play socially.
alter table public.profiles add column if not exists access text not null default 'approved';
alter table public.profiles alter column access set default 'pending';
alter table public.profiles drop constraint if exists profiles_access_check;
alter table public.profiles add constraint profiles_access_check check (access in ('pending', 'approved', 'rejected', 'banned'));
alter table public.profiles add column if not exists access_requested_at timestamptz;
alter table public.profiles add column if not exists access_reviewed_at timestamptz;
alter table public.profiles add column if not exists is_member bool generated always as (not is_guest and access = 'approved') stored;
-- The note a new account writes to the admin lives in its own table (owner + admin only, not in Realtime),
-- so it never travels with the profile row to other players.
create table if not exists public.access_requests (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  note text not null check (char_length(note) between 3 and 300),
  updated_at timestamptz not null default now()
);
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'access_note') then
    insert into public.access_requests (user_id, note)
    select id, access_note from public.profiles where char_length(access_note) between 3 and 300 on conflict do nothing;
    alter table public.profiles drop column access_note;
  end if;
end $$;
create index if not exists profiles_pending_idx on public.profiles (access_requested_at) where access = 'pending' and not is_guest;
-- §34 exactly one admin (the owner). is_admin is never client-writable; set it once in the SQL editor.
do $$
begin
  if (select count(*) from public.profiles where is_admin) <= 1 then
    create unique index if not exists profiles_one_admin on public.profiles ((true)) where is_admin;
  end if;
end $$;

create table if not exists public.problems_meta (
  id text primary key,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  topic text,
  quest_id text,
  is_boss bool not null default false
);
alter table public.problems_meta add column if not exists title text;
alter table public.problems_meta add column if not exists hint text;

create table if not exists public.problem_opens (
  user_id uuid not null references public.profiles (id) on delete cascade,
  problem_id text not null references public.problems_meta (id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (user_id, problem_id)
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  problem_id text not null references public.problems_meta (id) on delete cascade,
  language text not null check (language in ('python', 'javascript')),
  code text not null,
  passed bool not null,
  tests_passed int not null,
  tests_total int not null,
  runtime_ms int,
  code_length int not null,
  context text not null default 'practice' check (context in ('practice', 'duel', 'daily', 'bounty', 'arena')),
  context_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists submissions_user_problem_idx on public.submissions (user_id, problem_id, created_at);
create index if not exists submissions_user_created_idx on public.submissions (user_id, created_at desc);
create index if not exists submissions_context_idx on public.submissions (context_id) where context_id is not null;
create index if not exists submissions_problem_passed_idx on public.submissions (problem_id) where passed;

create table if not exists public.solves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  problem_id text not null references public.problems_meta (id) on delete cascade,
  first_ac_at timestamptz not null default now(),
  best_runtime_ms int,
  primary key (user_id, problem_id)
);
create index if not exists solves_problem_idx on public.solves (problem_id, first_ac_at);

create table if not exists public.mp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta int not null,
  reason text not null check (reason in ('solve', 'duel_win', 'duel_loss', 'bounty_win', 'bounty_stake',
    'bounty_refund', 'crown_steal', 'battle_royale', 'group_goal', 'admin_adjust', 'prestige_reset')),
  ref_type text,
  ref_id text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists mp_events_created_idx on public.mp_events (created_at);
create index if not exists mp_events_user_created_idx on public.mp_events (user_id, created_at);

create table if not exists public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta int not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists xp_events_user_idx on public.xp_events (user_id, created_at);

create table if not exists public.coin_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta int not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists coin_events_user_idx on public.coin_events (user_id, reason, created_at);

-- ═════════════════════════════════════════════════════════════ daily habits (Phase 2)
create table if not exists public.daily_problems (
  day date primary key,
  problem_id text not null references public.problems_meta (id) on delete cascade,
  modifier text not null check (modifier in ('no_loops', 'short_king', 'js_day', 'snake_day', 'one_shot', 'speedrun', 'no_comments'))
);

create table if not exists public.mystery_boxes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  reward jsonb,
  opened_at timestamptz,
  primary key (user_id, day)
);

create table if not exists public.feed_events (
  id bigint generated always as identity primary key,
  type text not null,
  actor uuid references public.profiles (id) on delete cascade,
  target uuid references public.profiles (id) on delete set null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists feed_events_created_idx on public.feed_events (created_at desc);

create table if not exists public.feed_reactions (
  event_id bigint not null references public.feed_events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  emoji text not null check (emoji in ('🔥', '🤡', '🧠', '💀', '😂')),
  primary key (event_id, user_id)
);
alter table public.feed_reactions add column if not exists created_at timestamptz not null default now();

-- Private per-user notifications (rank-ups, demotions, streak loss, duel invites, badges…).
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

-- Outbox for the discord-notify Edge Function.
create table if not exists public.discord_queue (
  id bigint generated always as identity primary key,
  feed_event_id bigint not null references public.feed_events (id) on delete cascade,
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists discord_queue_unsent_idx on public.discord_queue (id) where sent_at is null;

-- ═════════════════════════════════════════════════════════════ duels (Phase 3)
create table if not exists public.duels (
  id uuid primary key default gen_random_uuid(),
  challenger uuid not null references public.profiles (id) on delete cascade,
  opponent uuid not null references public.profiles (id) on delete cascade,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard', 'Random')),
  problem_id text references public.problems_meta (id),
  wager text check (char_length(wager) <= 140),
  wager_paid_by_winner_confirmed bool not null default false,
  wager_paid_by_loser_confirmed bool not null default false,
  status text not null default 'pending' check (status in ('pending', 'active', 'finished', 'declined', 'expired')),
  winner uuid references public.profiles (id),
  mp_delta int,
  started_at timestamptz,
  ends_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check (challenger <> opponent)
);
alter table public.duels add column if not exists rematch_of uuid references public.duels (id);
-- MP snapshot at accept time: Elo uses pre-duel ratings, not ratings after the duel's own solve MP.
alter table public.duels add column if not exists challenger_mp int;
alter table public.duels add column if not exists opponent_mp int;
create index if not exists duels_players_idx on public.duels (challenger, opponent, status);
create index if not exists duels_opponent_idx on public.duels (opponent, status);

-- ═════════════════════════════════════════════════════════════ economy & territory (Phase 4)
create table if not exists public.bounties (
  id uuid primary key default gen_random_uuid(),
  poster uuid not null references public.profiles (id) on delete cascade,
  problem_id text not null references public.problems_meta (id) on delete cascade,
  stake int not null check (stake between 10 and 200),
  house_bonus int not null,
  message text check (char_length(message) <= 200),
  status text not null default 'open' check (status in ('open', 'claimed', 'expired')),
  claimed_by uuid references public.profiles (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists bounties_open_idx on public.bounties (problem_id) where status = 'open';

create table if not exists public.crowns (
  problem_id text primary key references public.problems_meta (id) on delete cascade,
  holder uuid not null references public.profiles (id) on delete cascade,
  runtime_ms int not null,
  code_length int not null,
  submission_id uuid references public.submissions (id) on delete set null,
  since timestamptz not null default now()
);

create table if not exists public.powerup_inventory (
  user_id uuid not null references public.profiles (id) on delete cascade,
  powerup text not null check (powerup in ('fog', 'shuffle', 'freeze_ray', 'shield', 'hint')),
  qty int not null default 0 check (qty between 0 and 3),
  primary key (user_id, powerup)
);

create table if not exists public.powerup_uses (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  target uuid references public.profiles (id) on delete cascade,
  powerup text not null,
  duel_id uuid references public.duels (id) on delete cascade,
  blocked bool not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.hint_unlocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  problem_id text not null references public.problems_meta (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, problem_id)
);

create table if not exists public.badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge text not null,
  earned_at timestamptz not null default now(),
  pinned bool not null default false,
  primary key (user_id, badge)
);

create table if not exists public.solution_reactions (
  submission_id uuid not null references public.submissions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  emoji text not null check (emoji in ('🔥', '🧠', '🤡', '😈')),
  created_at timestamptz not null default now(),
  primary key (submission_id, user_id)
);

-- ═════════════════════════════════════════════════════════════ long-term progression (Phase 5)
create table if not exists public.season_results (
  week_start date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  mp_gained int not null,
  place int not null,
  primary key (week_start, user_id)
);

create table if not exists public.quests_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  quest_id text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, quest_id)
);

create table if not exists public.quests (
  id text primary key,
  name text not null,
  emoji text not null,
  ord int not null,
  problem_ids text[] not null,
  boss_id text not null
);

-- §28.4 Side quests: optional challenges in each world (generated from problems/quests.json).
create table if not exists public.side_quests (
  id text primary key,
  world text not null,
  kind text not null check (kind in ('bonus', 'clean', 'polyglot', 'speed')),
  title text not null,
  need int not null check (need > 0),
  problem_ids text[] not null,
  coins int not null,
  xp int not null
);
create table if not exists public.side_quest_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  side_quest_id text not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, side_quest_id)
);

create table if not exists public.cosmetics (
  id text primary key,
  type text not null,
  name text not null,
  data jsonb not null default '{}',
  source text not null default 'pass'
);
alter table public.cosmetics drop constraint if exists cosmetics_type_check;
alter table public.cosmetics add constraint cosmetics_type_check check (type in
  ('editor_theme', 'name_color', 'profile_frame', 'avatar_border', 'rankup_sound', 'confetti', 'croc_skin', 'croc_hat', 'app_theme', 'den'));

create table if not exists public.user_cosmetics (
  user_id uuid not null references public.profiles (id) on delete cascade,
  cosmetic_id text not null references public.cosmetics (id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, cosmetic_id)
);

create table if not exists public.pass_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  month date not null,
  level int not null check (level between 1 and 30),
  reward jsonb not null,
  auto bool not null default false,
  claimed_at timestamptz not null default now(),
  primary key (user_id, month, level)
);

create table if not exists public.group_goals (
  week_start date primary key,
  target int not null,
  progress int not null default 0,
  completed bool not null default false,
  closed bool not null default false
);

-- ═════════════════════════════════════════════════════════════ events (Phase 6)
create table if not exists public.arenas (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references public.profiles (id) on delete cascade,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'active', 'finished', 'cancelled')),
  round int not null default 0,
  pot int not null default 0,
  round_problem_id text references public.problems_meta (id),
  round_started_at timestamptz,
  round_ends_at timestamptz,
  winners uuid[],
  created_at timestamptz not null default now()
);

create table if not exists public.arena_players (
  arena_id uuid not null references public.arenas (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  eliminated_round int,
  joined_at timestamptz not null default now(),
  primary key (arena_id, user_id)
);

create table if not exists public.arena_rounds (
  arena_id uuid not null references public.arenas (id) on delete cascade,
  round int not null,
  problem_id text not null references public.problems_meta (id),
  started_at timestamptz not null,
  ends_at timestamptz not null,
  primary key (arena_id, round)
);

-- ═════════════════════════════════════════════════════════════ croc & social layer (SPEC §24)
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  room text not null default 'swamp'
    check (room ~ '^(swamp|meet:[a-z0-9-]{4,40}|duel:[0-9a-f-]{36}|arena:[0-9a-f-]{36})$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) <= 500),
  sticker text check (sticker ~ '^[a-z_]{2,24}$'),
  reply_to bigint references public.chat_messages (id) on delete set null,
  deleted bool not null default false,
  created_at timestamptz not null default now(),
  check (deleted or body is not null or sticker is not null)
);
create index if not exists chat_room_idx on public.chat_messages (room, id desc);
create index if not exists chat_user_idx on public.chat_messages (user_id, created_at);

create table if not exists public.chat_reactions (
  message_id bigint not null references public.chat_messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
-- §31 polls: a vote is your one reaction on the poll (1️⃣–4️⃣).
alter table public.chat_reactions drop constraint if exists chat_reactions_emoji_check;
alter table public.chat_reactions add constraint chat_reactions_emoji_check
  check (emoji in ('🔥', '😂', '💀', '🐊', '👏', '❤️', '1️⃣', '2️⃣', '3️⃣', '4️⃣'));

-- §32 Chomp's replies are stored as chat messages: bot = 'chomp', user_id = whoever asked (they reply_to the question).
alter table public.chat_messages add column if not exists bot text check (bot in ('chomp'));

-- §32 Chomp's daily quiz. The bank (supabase/chomp_quiz.sql) holds the answers, so nobody reads it directly:
-- the quiz goes out through chomp_today(), which only reveals the answer once you've answered.
create table if not exists public.chomp_quiz (
  id int primary key,
  kind text not null default 'quiz' check (kind in ('quiz', 'output')),
  question text not null,
  code text,
  lang text check (lang in ('python', 'javascript')),
  options jsonb not null,
  answer int not null,
  explain text not null
);
create table if not exists public.chomp_quiz_answers (
  day date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  choice int not null,
  correct bool not null,
  created_at timestamptz not null default now(),
  primary key (day, user_id)
);
-- §32 Chomp's group dare: once enough of the crew solve the Daily, each of them claims coins.
create table if not exists public.chomp_dare_claims (
  day date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (day, user_id)
);

-- §33 Dens: your critter's room. Layout is a list of placed furniture ({i: cosmetic id, x, y, f: flipped});
-- written only through save_den(), which checks you own everything.
create table if not exists public.dens (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  layout jsonb not null default '[]',
  wall text not null default 'wood',
  floor text not null default 'planks',
  updated_at timestamptz not null default now()
);
-- "🔥 Cosy!" from a visiting friend: once per friend per den, ever.
create table if not exists public.den_likes (
  owner uuid not null references public.profiles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner, user_id)
);

-- Threads on feed events, accepted solutions and profile guestbooks.
create table if not exists public.comments (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('feed', 'solution', 'profile')),
  target_id text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists comments_target_idx on public.comments (target_type, target_id, id);
create index if not exists comments_user_idx on public.comments (user_id, created_at);

-- Hype (kudos) and nudges (a poke for friends who haven't coded today).
create table if not exists public.social_actions (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('hype', 'nudge')),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  payload jsonb not null default '{}',
  paid bool not null default false,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists social_to_idx on public.social_actions (to_user, kind, created_at);
create index if not exists social_from_idx on public.social_actions (from_user, kind, created_at);

-- Daily missions (3 per player per Darwin day + a chest for clearing all three).
create table if not exists public.mission_claims (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  mission text not null,
  reward jsonb not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, day, mission)
);

-- ═════════════════════════════════════════════════════════════ new-user trigger
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, avatar_url, is_guest)
  values (new.id, new.raw_user_meta_data ->> 'avatar_url', coalesce(new.is_anonymous, false))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- §25: a guest who links GitHub or confirms an email stops being anonymous. Same user id, so every
-- solve, coin and critter stays; from now on they're visible (after claiming a handle).
create or replace function public.handle_user_upgraded()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set is_guest = false, avatar_url = coalesce(avatar_url, new.raw_user_meta_data ->> 'avatar_url'),
      access = 'pending', access_requested_at = null  -- §34 a guest who signs up still needs the admin's OK
  where id = new.id and is_guest;
  return new;
end;
$$;

drop trigger if exists on_auth_user_upgraded on auth.users;
create trigger on_auth_user_upgraded
  after update of is_anonymous on auth.users
  for each row when (old.is_anonymous and not new.is_anonymous)
  execute function public.handle_user_upgraded();

-- ═════════════════════════════════════════════════════════════ who may look (SPEC §34)
-- can_view():       an approved member (or the admin): sees everything social.
-- can_view_board(): members, plus guests (the public demo): the leaderboard, critters, quest maps and stats,
--                   but not chat, comments, the feed, dens or presence.
-- Accounts waiting for approval (or rejected / banned) get neither: only their own rows.
create or replace function public.can_view()
returns bool language sql stable security definer set search_path = '' as $$
  select coalesce((select is_member or is_admin from public.profiles where id = (select auth.uid())), false);
$$;
create or replace function public.can_view_board()
returns bool language sql stable security definer set search_path = '' as $$
  select coalesce((select is_member or is_admin or is_guest from public.profiles where id = (select auth.uid())), false);
$$;

-- ═════════════════════════════════════════════════════════════ views (owner rights; aggregate without exposing rows)
drop view if exists public.leaderboard_week;
drop view if exists public.leaderboard;
create view public.leaderboard as
select p.id, p.username, p.avatar_url, p.mp, p.prestige, p.streak, p.best_streak, p.freezes,
       case when p.title_expires_at is null or p.title_expires_at > now() then p.title end as title,
       p.equipped, p.created_at, p.croc, p.status, p.last_active_day,
       coalesce((select sum(e.delta) from public.mp_events e
                 where e.user_id = p.id and e.delta > 0 and e.created_at >= public.darwin_week_start()), 0)::int as week_mp,
       (select count(*) from public.duels d where d.status = 'finished' and d.winner = p.id)::int as duel_wins,
       (select count(*) from public.duels d where d.status = 'finished' and d.winner is not null
          and d.winner <> p.id and p.id in (d.challenger, d.opponent))::int as duel_losses,
       (select count(*) from public.crowns c where c.holder = p.id)::int as crowns,
       (select count(*) from public.solves s where s.user_id = p.id)::int as solved,
       (select count(*) from public.season_results r where r.user_id = p.id and r.place = 1)::int as trophies,
       p.is_guest
from public.profiles p
-- Guests (§25) never show up for anyone else; a guest gets their own row (is_guest = true) so their
-- stats work, and the client keeps it off the board.
where p.username is not null and (p.id = (select auth.uid()) or (p.is_member and (select public.can_view_board())));

-- ═════════════════════════════════════════════════════════════ RLS
do $$
declare t text;
begin
  foreach t in array array['profiles', 'problems_meta', 'problem_opens', 'submissions', 'solves', 'mp_events',
    'xp_events', 'coin_events', 'daily_problems', 'mystery_boxes', 'feed_events', 'feed_reactions', 'notifications',
    'discord_queue', 'duels', 'bounties', 'crowns', 'powerup_inventory', 'powerup_uses', 'hint_unlocks', 'badges',
    'solution_reactions', 'season_results', 'quests_progress', 'quests', 'cosmetics', 'user_cosmetics', 'pass_claims',
    'group_goals', 'arenas', 'arena_players', 'arena_rounds', 'chat_messages', 'chat_reactions', 'comments',
    'social_actions', 'mission_claims', 'side_quests', 'side_quest_claims', 'chomp_quiz', 'chomp_quiz_answers', 'chomp_dare_claims', 'dens', 'den_likes',
    'access_requests']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Helper: drop + create a policy (idempotent).
create or replace function pg_temp.policy(p_name text, p_table text, p_sql text) returns void language plpgsql as $$
begin
  execute format('drop policy if exists %I on public.%I', p_name, p_table);
  execute format('create policy %I on public.%I %s', p_name, p_table, p_sql);
end $$;

-- Game content: readable by every signed-in account.
do $$
declare t text;
begin
  foreach t in array array['problems_meta', 'daily_problems', 'quests', 'cosmetics', 'group_goals', 'side_quests']
  loop
    perform pg_temp.policy(t || ' readable', t, 'for select to authenticated using (true)');
  end loop;
end $$;
-- The board (who holds what): members and guests, not accounts waiting at the gate.
do $$
declare t text;
begin
  foreach t in array array['bounties', 'crowns', 'season_results', 'arenas', 'arena_players', 'arena_rounds']
  loop
    perform pg_temp.policy(t || ' readable', t, 'for select to authenticated using ((select public.can_view_board()))');
  end loop;
end $$;
-- The social side: members only.
do $$
declare t text;
begin
  foreach t in array array['feed_events', 'feed_reactions', 'solution_reactions']
  loop
    perform pg_temp.policy(t || ' readable', t, 'for select to authenticated using ((select public.can_view()))');
  end loop;
end $$;
select pg_temp.policy('access_requests read own', 'access_requests', 'for select to authenticated using (user_id = (select auth.uid()))');

-- §25 guests are invisible: everyone reads members' rows, and a guest also reads their own.
-- (The subquery runs under profiles' own policy, which already hides other people's guests.)
select pg_temp.policy('profiles readable', 'profiles',
  'for select to authenticated using (id = (select auth.uid()) or (is_member and (select public.can_view_board())))');
do $$
declare t text;
begin
  foreach t in array array['solves', 'mp_events', 'badges', 'quests_progress', 'user_cosmetics']
  loop
    perform pg_temp.policy(t || ' readable', t, format($p$for select to authenticated using (
      user_id = (select auth.uid())
      or ((select public.can_view_board()) and exists (select 1 from public.profiles o where o.id = %I.user_id and o.is_member)))$p$, t));
  end loop;
end $$;

-- Own rows only.
do $$
declare t text;
begin
  foreach t in array array['problem_opens', 'xp_events', 'coin_events', 'mystery_boxes', 'notifications',
    'powerup_inventory', 'hint_unlocks', 'pass_claims', 'mission_claims', 'side_quest_claims']
  loop
    perform pg_temp.policy(t || ' read own', t, 'for select to authenticated using (user_id = (select auth.uid()))');
  end loop;
end $$;

select pg_temp.policy('profiles update own', 'profiles',
  'for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()))');

-- Own submissions always; others' only for problems you have solved yourself (§11.4 / §20.2).
select pg_temp.policy('submissions read', 'submissions', $p$for select to authenticated using (
  user_id = (select auth.uid())
  or ((select public.can_view()) and exists (select 1 from public.profiles o where o.id = submissions.user_id and o.is_member)  -- §25 a guest's code is theirs alone; §34 members only
      and ((passed and exists (select 1 from public.solves s where s.user_id = (select auth.uid()) and s.problem_id = submissions.problem_id))
           or exists (select 1 from public.profiles a where a.id = (select auth.uid()) and a.is_admin)))  -- §21 admin moderation
)$p$);

select pg_temp.policy('duels read own', 'duels',
  'for select to authenticated using ((select auth.uid()) in (challenger, opponent))');
select pg_temp.policy('powerup_uses read own', 'powerup_uses',
  'for select to authenticated using ((select auth.uid()) in (user_id, target))');

-- Reactions: write your own row only.
select pg_temp.policy('feed_reactions write own', 'feed_reactions',
  'for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_member))');  -- §25 members only
select pg_temp.policy('feed_reactions update own', 'feed_reactions',
  'for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))');
select pg_temp.policy('feed_reactions delete own', 'feed_reactions',
  'for delete to authenticated using (user_id = (select auth.uid()))');
select pg_temp.policy('solution_reactions update own', 'solution_reactions',
  'for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))');
select pg_temp.policy('solution_reactions delete own', 'solution_reactions',
  'for delete to authenticated using (user_id = (select auth.uid()))');
-- You may only react to solutions you can see (i.e. you solved that problem too).
select pg_temp.policy('solution_reactions write own', 'solution_reactions', $p$for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_member)  -- §25 members only
  and exists (select 1 from public.submissions sub join public.solves s on s.problem_id = sub.problem_id
              where sub.id = submission_id and sub.passed and s.user_id = (select auth.uid()))
)$p$);
select pg_temp.policy('notifications mark read', 'notifications',
  'for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))');

-- Chat: public rooms readable by everyone; duel rooms only by the two duellists.
select pg_temp.policy('chat readable', 'chat_messages', $p$for select to authenticated using ((select public.can_view()) and (
  room not like 'duel:%'
  or exists (select 1 from public.duels d where 'duel:' || d.id::text = chat_messages.room
             and (select auth.uid()) in (d.challenger, d.opponent)))
)$p$);
select pg_temp.policy('chat_reactions readable', 'chat_reactions', 'for select to authenticated using ((select public.can_view()))');
select pg_temp.policy('chat_reactions write own', 'chat_reactions',
  'for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.is_member))');  -- §25 members only
select pg_temp.policy('chat_reactions update own', 'chat_reactions',
  'for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))');
select pg_temp.policy('chat_reactions delete own', 'chat_reactions',
  'for delete to authenticated using (user_id = (select auth.uid()))');
-- Comments on solutions follow the solution-visibility rule (you must have solved it too).
select pg_temp.policy('comments readable', 'comments', $p$for select to authenticated using ((select public.can_view()) and (
  target_type <> 'solution'
  or user_id = (select auth.uid())
  or exists (select 1 from public.submissions sub join public.solves s on s.problem_id = sub.problem_id
             where sub.id::text = comments.target_id and s.user_id = (select auth.uid())))
)$p$);
select pg_temp.policy('social read own', 'social_actions',
  'for select to authenticated using ((select auth.uid()) in (from_user, to_user))');

-- ═════════════════════════════════════════════════════════════ grants
-- Clients never write game state directly; only security-definer functions do (§3.4, §20.2).
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
revoke all on public.discord_queue from authenticated;
revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to authenticated;

-- Handles change only through set_username (validation + the reserved guest_ prefix, §25).
-- avatar_url comes from GitHub at sign-up (trigger); no client may point it at an arbitrary URL.
revoke update on public.profiles from authenticated;
grant update (shame_opt_out) on public.profiles to authenticated;
grant insert, update (emoji), delete on public.feed_reactions to authenticated;
grant insert, update (emoji), delete on public.solution_reactions to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert, update (emoji), delete on public.chat_reactions to authenticated;

-- ═════════════════════════════════════════════════════════════ realtime
do $$
declare t text;
begin
  foreach t in array array['profiles', 'feed_events', 'feed_reactions', 'notifications', 'duels', 'bounties',
    'crowns', 'arenas', 'arena_players', 'arena_rounds', 'solution_reactions', 'chat_messages', 'chat_reactions',
    'comments']
  loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- §34 Broadcast + presence (who's online, typing, Meet rooms, Battle Royale, duels) use private channels:
-- only members may join, and a duel channel only its two players. Turn off "Allow public access" in the
-- dashboard's Realtime settings so nobody can join the same topics as public channels.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    -- (row-level security is already on for realtime.messages; only its owner may toggle it)
    execute 'drop policy if exists "meetcode members listen" on realtime.messages';
    execute 'drop policy if exists "meetcode members send" on realtime.messages';
    execute $p$create policy "meetcode members listen" on realtime.messages for select to authenticated using (
      (select public.can_view()) and (realtime.topic() not like 'duel:%' or exists (
        select 1 from public.duels d where 'duel:' || d.id::text = realtime.topic() and (select auth.uid()) in (d.challenger, d.opponent))))$p$;
    execute $p$create policy "meetcode members send" on realtime.messages for insert to authenticated with check (
      (select public.can_view()) and (realtime.topic() not like 'duel:%' or exists (
        select 1 from public.duels d where 'duel:' || d.id::text = realtime.topic() and (select auth.uid()) in (d.challenger, d.opponent))))$p$;
  end if;
end $$;

-- ═════════════════════════════════════════════════════════════ cosmetics catalogue (§15)
insert into public.cosmetics (id, type, name, data, source) values
  ('theme-neon', 'editor_theme', 'Neon', '{"base":"vs-dark","bg":"#0b0217","fg":"#f0abfc","accent":"#22d3ee","keyword":"#f472b6","string":"#a3e635","number":"#facc15","comment":"#7c3aed"}', 'pass'),
  ('theme-synthwave', 'editor_theme', 'Synthwave', '{"base":"vs-dark","bg":"#241b2f","fg":"#f8f8f2","accent":"#ff7edb","keyword":"#fede5d","string":"#ff8b39","number":"#f97e72","comment":"#848bbd"}', 'pass'),
  ('theme-terminal', 'editor_theme', 'Terminal Green', '{"base":"vs-dark","bg":"#000000","fg":"#33ff33","accent":"#33ff33","keyword":"#7CFC00","string":"#adff2f","number":"#00ff7f","comment":"#1f7a1f"}', 'pass'),
  ('theme-darwin', 'editor_theme', 'Darwin Sunset', '{"base":"vs-dark","bg":"#1a0f0a","fg":"#ffe4c4","accent":"#fb923c","keyword":"#f97316","string":"#fde047","number":"#f43f5e","comment":"#a16207"}', 'pass'),
  ('theme-billabong', 'editor_theme', 'Billabong', '{"base":"vs-dark","bg":"#0f1f1a","fg":"#d9f2e6","accent":"#5cc531","keyword":"#86dc4c","string":"#ffc53d","number":"#ff8f4f","comment":"#4a7a5e","price":120}', 'shop'),
  ('name-gold', 'name_color', 'Gold Name', '{"class":"text-amber-300"}', 'pass'),
  ('name-cyan', 'name_color', 'Cyan Name', '{"class":"text-cyan-300"}', 'pass'),
  ('name-pink', 'name_color', 'Pink Name', '{"class":"text-pink-400"}', 'pass'),
  ('name-rainbow', 'name_color', 'Rainbow Name', '{"class":"legend-shimmer"}', 'pass'),
  ('name-croc', 'name_color', 'Croc Green Name', '{"class":"text-croc-400","price":60}', 'shop'),
  ('frame-flames', 'profile_frame', 'Flame Frame', '{"class":"ring-orange-500","color":"#ff8a1f","emoji":"🔥"}', 'pass'),
  ('frame-ice', 'profile_frame', 'Ice Frame', '{"class":"ring-sky-300","color":"#7fd8ff","emoji":"🧊"}', 'pass'),
  ('frame-croc', 'profile_frame', 'Croc Frame', '{"class":"ring-lime-500","color":"#86dc4c","emoji":"🐊"}', 'pass'),
  ('frame-mangrove', 'profile_frame', 'Mangrove Frame', '{"class":"ring-lime-700","color":"#4a7a3a","emoji":"🌿","price":90}', 'shop'),
  ('border-gold', 'avatar_border', 'Gold Border', '{"class":"ring-amber-400","color":"#ffc53d"}', 'pass'),
  ('border-violet', 'avatar_border', 'Violet Border', '{"class":"ring-violet-500","color":"#9b6bff"}', 'pass'),
  ('border-rose', 'avatar_border', 'Rose Border', '{"class":"ring-rose-500","color":"#ff6fa8"}', 'pass'),
  ('sound-airhorn', 'rankup_sound', 'Airhorn Rank-up', '{"sound":"airhorn"}', 'pass'),
  ('sound-arcade', 'rankup_sound', 'Arcade Rank-up', '{"sound":"arcade"}', 'pass'),
  ('confetti-prawn', 'confetti', 'Prawn Confetti 🦐', '{"emoji":["🦐"]}', 'pass'),
  ('confetti-croc', 'confetti', 'Croc Confetti 🐊', '{"emoji":["🐊"]}', 'pass'),
  ('confetti-mixed', 'confetti', 'Top End Confetti', '{"emoji":["🦐","🐊","🌴","☀️"]}', 'pass'),
  -- §24 croc wardrobe: skins + hats (pass / mystery box / shop)
  ('skin-albino', 'croc_skin', 'Albino', '{"skin":"albino"}', 'pass'),
  ('skin-golden', 'croc_skin', 'Golden Croc', '{"skin":"golden"}', 'pass'),
  ('skin-midnight', 'croc_skin', 'Midnight', '{"skin":"midnight","price":250}', 'shop'),
  ('skin-neon', 'croc_skin', 'Neon Mindil', '{"skin":"neon","price":300}', 'shop'),
  ('skin-sunset', 'croc_skin', 'Darwin Sunset', '{"skin":"sunset"}', 'pass'),
  ('hat-party', 'croc_hat', 'Party Hat', '{"hat":"party","price":60}', 'shop'),
  ('hat-santa', 'croc_hat', 'Santa Hat', '{"hat":"santa"}', 'pass'),
  ('hat-chef', 'croc_hat', 'Chef Hat', '{"hat":"chef","price":80}', 'shop'),
  ('hat-flower', 'croc_hat', 'Hibiscus', '{"hat":"flower","price":50}', 'shop'),
  ('hat-pirate', 'croc_hat', 'Pirate Bandana', '{"hat":"pirate"}', 'pass'),
  ('hat-halo', 'croc_hat', 'Halo', '{"hat":"halo"}', 'pass'),
  ('hat-horns', 'croc_hat', 'Devil Horns', '{"hat":"horns","price":120}', 'shop'),
  ('hat-gradcap', 'croc_hat', 'Grad Cap', '{"hat":"gradcap"}', 'pass'),
  ('hat-bucket', 'croc_hat', 'Bucket Hat', '{"hat":"bucket","price":70}', 'shop'),
  ('hat-sunnies', 'croc_hat', 'Sunnies', '{"hat":"sunnies","price":100}', 'shop'),
  -- §26 app themes: accent + neutral hue. 'free' = any critter's home colours, 'tier' = unlocked by rank, 'shop' = coins.
  ('app-billabong', 'app_theme', 'Billabong', '{"accent":"#5cc531","species":"croc","emoji":"🐊"}', 'free'),
  ('app-red-centre', 'app_theme', 'Red Centre', '{"accent":"#e8642f","hue":45,"species":"roo","emoji":"🦘"}', 'free'),
  ('app-kingfisher', 'app_theme', 'Kingfisher Blue', '{"accent":"#3fb2e8","hue":225,"species":"kooka","emoji":"🪶"}', 'free'),
  ('app-escarpment', 'app_theme', 'Escarpment', '{"accent":"#f59a3a","hue":60,"species":"frilly","emoji":"🦎"}', 'free'),
  ('app-rainforest', 'app_theme', 'Rainforest', '{"accent":"#2fd38a","hue":165,"species":"frog","emoji":"🐸"}', 'free'),
  ('app-estuary', 'app_theme', 'Estuary', '{"accent":"#33d1c4","hue":200,"species":"barra","emoji":"🐟"}', 'free'),
  ('app-mud-crab', 'app_theme', 'Mud Crab', '{"accent":"#ff6f7d","hue":10,"species":"crab","emoji":"🦀"}', 'free'),
  ('app-spinifex', 'app_theme', 'Spinifex', '{"accent":"#d4be3a","hue":95,"species":"python","emoji":"🐍"}', 'free'),
  ('app-sulphur-crest', 'app_theme', 'Sulphur Crest', '{"accent":"#f5e04a","hue":250,"tint":0.7,"species":"cocky","emoji":"🦜"}', 'free'),
  ('app-monsoon', 'app_theme', 'Monsoon', '{"accent":"#8fa4ff","hue":255,"tier":1,"emoji":"🌧️"}', 'tier'),
  ('app-mango', 'app_theme', 'Mango Season', '{"accent":"#ffab2e","hue":65,"tier":2,"emoji":"🥭"}', 'tier'),
  ('app-firefly', 'app_theme', 'Firefly', '{"accent":"#d4f53c","hue":265,"tier":3,"emoji":"✨"}', 'tier'),
  ('app-wizard', 'app_theme', 'Wizard''s Robe', '{"accent":"#a77bff","hue":290,"tier":4,"emoji":"🧙"}', 'tier'),
  ('app-mindil-neon', 'app_theme', 'Mindil Neon', '{"accent":"#ff4fc3","hue":300,"tier":5,"emoji":"🌃"}', 'tier'),
  ('app-legend-gold', 'app_theme', 'Legend Gold', '{"accent":"#ffcc33","hue":80,"tier":6,"emoji":"👑"}', 'tier'),
  ('app-box-jelly', 'app_theme', 'Box Jelly', '{"accent":"#5ef0ff","hue":230,"price":150,"emoji":"🪼"}', 'shop'),
  ('app-ochre', 'app_theme', 'Ochre', '{"accent":"#d08a4a","hue":40,"tint":1.3,"price":100,"emoji":"🪨"}', 'shop'),
  ('app-wet-season', 'app_theme', 'Wet Season', '{"accent":"#7fb7d9","hue":235,"tint":0.6,"price":120,"emoji":"⛈️"}', 'shop'),
  ('app-ghost-gum', 'app_theme', 'Ghost Gum', '{"accent":"#dfe8e2","hue":150,"tint":0.15,"price":200,"emoji":"🌳"}', 'shop')
on conflict (id) do update set type = excluded.type, name = excluded.name, data = excluded.data, source = excluded.source;

-- §33 den furniture + wall/floor styles (generated from src/lib/den.ts; a unit test keeps them in sync).
-- 'starter' rows are everyone's from day one; 'shop' rows are bought with buy_cosmetic().
insert into public.cosmetics (id, type, name, data, source) values
  ('den-crate', 'den', 'Milk crate', '{"price":0,"art":"crate","layer":"floor"}', 'starter'),
  ('den-pot_plant', 'den', 'Pot plant', '{"price":0,"art":"pot_plant","layer":"floor"}', 'starter'),
  ('den-poster_hello', 'den', 'Hello World poster', '{"price":0,"art":"poster_hello","layer":"wall"}', 'starter'),
  ('den-fern', 'den', 'Big fern', '{"price":30,"art":"fern","layer":"floor"}', 'shop'),
  ('den-poster_bigo', 'den', 'Big-O poster', '{"price":35,"art":"poster_bigo","layer":"wall"}', 'shop'),
  ('den-cactus', 'den', 'Cactus', '{"price":35,"art":"cactus","layer":"floor"}', 'shop'),
  ('den-rug_round', 'den', 'Round rug', '{"price":40,"art":"rug_round","layer":"rug"}', 'shop'),
  ('den-clock', 'den', 'Wall clock', '{"price":40,"art":"clock","layer":"wall"}', 'shop'),
  ('den-lamp', 'den', 'Floor lamp', '{"price":45,"art":"lamp","layer":"floor"}', 'shop'),
  ('den-shelf', 'den', 'Mug shelf', '{"price":45,"art":"shelf","layer":"wall"}', 'shop'),
  ('den-lights', 'den', 'Fairy lights', '{"price":55,"art":"lights","layer":"wall"}', 'shop'),
  ('den-rug_long', 'den', 'Runner rug', '{"price":60,"art":"rug_long","layer":"rug"}', 'shop'),
  ('den-window', 'den', 'Window', '{"price":60,"art":"window","layer":"wall"}', 'shop'),
  ('den-beanbag', 'den', 'Beanbag', '{"price":70,"art":"beanbag","layer":"floor"}', 'shop'),
  ('den-chair', 'den', 'Gaming chair', '{"price":80,"art":"chair","layer":"floor"}', 'shop'),
  ('den-bookshelf', 'den', 'Bookshelf', '{"price":90,"art":"bookshelf","layer":"floor"}', 'shop'),
  ('den-desk', 'den', 'Coding desk', '{"price":120,"art":"desk","layer":"floor"}', 'shop'),
  ('den-neon', 'den', 'Neon </> sign', '{"price":150,"art":"neon","layer":"wall"}', 'shop'),
  ('den-bed', 'den', 'Comfy bed', '{"price":150,"art":"bed","layer":"floor"}', 'shop'),
  ('den-aquarium', 'den', 'Barra tank', '{"price":200,"art":"aquarium","layer":"floor"}', 'shop'),
  ('den-trophy', 'den', 'Trophy cabinet', '{"price":250,"art":"trophy","layer":"floor"}', 'shop'),
  ('den-server', 'den', 'Server rack', '{"price":300,"art":"server","layer":"floor"}', 'shop'),
  ('den-arcade', 'den', 'Arcade cabinet', '{"price":500,"art":"arcade","layer":"floor"}', 'shop'),
  ('den-statue', 'den', 'Golden Chomp statue', '{"price":800,"art":"statue","layer":"floor"}', 'shop'),
  ('wall-wood', 'den', 'Timber', '{"price":0,"surface":"wall","key":"wood"}', 'starter'),
  ('wall-mint', 'den', 'Mint paint', '{"price":40,"surface":"wall","key":"mint"}', 'shop'),
  ('wall-brick', 'den', 'Red brick', '{"price":60,"surface":"wall","key":"brick"}', 'shop'),
  ('wall-leafy', 'den', 'Jungle paper', '{"price":80,"surface":"wall","key":"leafy"}', 'shop'),
  ('wall-stars', 'den', 'Night sky', '{"price":120,"surface":"wall","key":"stars"}', 'shop'),
  ('floor-planks', 'den', 'Floorboards', '{"price":0,"surface":"floor","key":"planks"}', 'starter'),
  ('floor-carpet', 'den', 'Teal carpet', '{"price":50,"surface":"floor","key":"carpet"}', 'shop'),
  ('floor-tiles', 'den', 'Checker tiles', '{"price":60,"surface":"floor","key":"tiles"}', 'shop'),
  ('floor-grass', 'den', 'Indoor lawn', '{"price":80,"surface":"floor","key":"grass"}', 'shop')
 on conflict (id) do update set type = excluded.type, name = excluded.name, data = excluded.data, source = excluded.source;
