-- MeetCode server functions — SPEC.md §3–§18, §20.1. All game-state writes go through these
-- security-definer functions. Safe to re-run. Run after schema.sql.
--
-- Sections:  1 core helpers · 2 rewards · 3 profile/settings · 4 streaks & daily · 5 badges
--            6 submit_result · 7 duels · 8 bounties · 9 shop & power-ups · 10 seasons & group goal
--            11 season pass, cosmetics & prestige · 12 battle royale · 13 admin · 14 discord · 15 permissions

-- ═════════════════════════════════════════════════════════════ 1. core helpers
-- Keep in sync with tierFor() in src/lib/ranking.ts.
create or replace function public.tier_for(mp int)
returns text language sql immutable set search_path = '' as $$
  select case
    when mp >= 2400 then 'MeetCode Legend'
    when mp >= 2000 then '10x Engineer'
    when mp >= 1700 then 'Algorithm Wizard'
    when mp >= 1450 then 'Bug Hunter'
    when mp >= 1250 then 'Code Monkey'
    when mp >= 1100 then 'Junior Dev'
    else 'Hatchling'
  end;
$$;

create or replace function public.tier_rank(mp int)
returns int language sql immutable set search_path = '' as $$
  select case when mp >= 2400 then 6 when mp >= 2000 then 5 when mp >= 1700 then 4 when mp >= 1450 then 3
              when mp >= 1250 then 2 when mp >= 1100 then 1 else 0 end;
$$;

-- Darwin midnight of a given Darwin date, as timestamptz.
create or replace function public.darwin_midnight(d date)
returns timestamptz language sql immutable set search_path = '' as $$
  select d::timestamp at time zone 'Australia/Darwin';
$$;

create or replace function public.username_of(p_user uuid)
returns text language sql stable set search_path = '' as $$
  select username from public.profiles where id = p_user;
$$;

create or replace function public.problem_title(p_problem text)
returns text language sql stable set search_path = '' as $$
  select coalesce(title, id) from public.problems_meta where id = p_problem;
$$;

create or replace function public.notify(p_user uuid, p_type text, p_payload jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, payload) values (p_user, p_type, coalesce(p_payload, '{}'));
$$;

create or replace function public.post_feed(p_type text, p_actor uuid, p_target uuid, p_payload jsonb default '{}')
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  -- §25: nothing a guest does reaches the feed (or Discord, which reads from it).
  if not public.is_member(p_actor) or (p_target is not null and not public.is_member(p_target)) then return null; end if;  -- §34 pending accounts too
  insert into public.feed_events (type, actor, target, payload)
  values (p_type, p_actor, p_target,
          coalesce(p_payload, '{}') || jsonb_build_object('actor_name', public.username_of(p_actor))
            || case when p_target is not null then jsonb_build_object('target_name', public.username_of(p_target)) else '{}'::jsonb end)
  returning id into v_id;
  return v_id;
end;
$$;

-- The ONLY place profiles.mp changes (§3.4). Floors at 0, logs the applied delta, and handles
-- rank-up broadcast / quiet rank-down (§4) and rival overtakes (§11.5).
create or replace function public.award_mp(
  p_user uuid, p_delta int, p_reason text, p_ref_type text, p_ref_id text, p_meta jsonb default '{}'
) returns int language plpgsql security definer set search_path = '' as $$
declare
  v_old int;
  v_new int;
  v_rival record;
begin
  select mp into v_old from public.profiles where id = p_user for update;
  if not found then raise exception 'award_mp: unknown user %', p_user; end if;
  v_new := greatest(0, v_old + p_delta);
  update public.profiles set mp = v_new where id = p_user;
  insert into public.mp_events (user_id, delta, reason, ref_type, ref_id, meta)
  values (p_user, v_new - v_old, p_reason, p_ref_type, p_ref_id,
          coalesce(p_meta, '{}') || case when v_new - v_old <> p_delta
            then jsonb_build_object('requested_delta', p_delta, 'clamped', true) else '{}'::jsonb end);

  if p_reason <> 'prestige_reset' then
    if public.tier_rank(v_new) > public.tier_rank(v_old) then
      perform public.notify(p_user, 'rank_up', jsonb_build_object('tier', public.tier_for(v_new), 'mp', v_new));
      perform public.post_feed('rank_up', p_user, null, jsonb_build_object('tier', public.tier_for(v_new), 'mp', v_new));
    elsif public.tier_rank(v_new) < public.tier_rank(v_old) then
      perform public.notify(p_user, 'rank_down', jsonb_build_object('tier', public.tier_for(v_new), 'mp', v_new));
    end if;
  end if;

  -- Rival overtakes: anyone whose rival is p_user and who just got passed…
  if v_new > v_old then
    for v_rival in select id, mp from public.profiles where rival_id = p_user and mp >= v_old and mp < v_new and is_member loop
      perform public.notify(v_rival.id, 'rival_overtake', jsonb_build_object('rival', public.username_of(p_user), 'gap', v_new - v_rival.mp));
      perform public.post_feed('rival_overtake', p_user, v_rival.id, jsonb_build_object('mp', v_new));
    end loop;
  elsif v_new < v_old then
    -- …or p_user dropped below their own rival.
    for v_rival in select r.id, r.mp from public.profiles me join public.profiles r on r.id = me.rival_id
                   where me.id = p_user and r.mp > v_new and r.mp <= v_old loop
      perform public.notify(p_user, 'rival_overtake', jsonb_build_object('rival', public.username_of(v_rival.id), 'gap', v_rival.mp - v_new));
      perform public.post_feed('rival_overtake', v_rival.id, p_user, jsonb_build_object('mp', v_rival.mp));
    end loop;
  end if;
  return v_new - v_old;
end;
$$;

create or replace function public.award_coins(p_user uuid, p_delta int, p_reason text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_old int; v_new int;
begin
  if p_delta = 0 then return 0; end if;
  select coins into v_old from public.profiles where id = p_user for update;
  v_new := greatest(0, v_old + p_delta);
  update public.profiles set coins = v_new where id = p_user;
  insert into public.coin_events (user_id, delta, reason) values (p_user, v_new - v_old, p_reason);
  return v_new - v_old;
end;
$$;

create or replace function public.current_pass_month()
returns date language sql stable set search_path = '' as $$
  select date_trunc('month', public.darwin_today())::date;
$$;

-- XP only goes up; resets monthly (lazy reset if the cron job hasn't run).
create or replace function public.award_xp(p_user uuid, p_delta int, p_reason text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_prof record; v_level int;
begin
  if p_delta <= 0 then return 0; end if;
  perform public.roll_pass_month(p_user);
  select xp, pass_level into v_prof from public.profiles where id = p_user for update;
  v_level := least(30, (v_prof.xp + p_delta) / 100);
  update public.profiles set xp = xp + p_delta, pass_level = v_level where id = p_user;
  insert into public.xp_events (user_id, delta, reason) values (p_user, p_delta, p_reason);
  if v_level > v_prof.pass_level then
    perform public.notify(p_user, 'pass_level', jsonb_build_object('level', v_level));
  end if;
  return p_delta;
end;
$$;

create or replace function public.grant_powerup(p_user uuid, p_powerup text, p_qty int default 1)
returns int language plpgsql security definer set search_path = '' as $$
declare v_have int; v_add int;
begin
  insert into public.powerup_inventory (user_id, powerup, qty) values (p_user, p_powerup, 0) on conflict do nothing;
  select qty into v_have from public.powerup_inventory where user_id = p_user and powerup = p_powerup for update;
  v_add := least(p_qty, 3 - v_have);
  if v_add > 0 then
    update public.powerup_inventory set qty = qty + v_add where user_id = p_user and powerup = p_powerup;
  end if;
  return greatest(v_add, 0);
end;
$$;

create or replace function public.award_badge(p_user uuid, p_badge text)
returns bool language plpgsql security definer set search_path = '' as $$
begin
  insert into public.badges (user_id, badge) values (p_user, p_badge) on conflict do nothing;
  if not found then return false; end if;
  perform public.notify(p_user, 'badge', jsonb_build_object('badge', p_badge));
  perform public.post_feed('badge', p_user, null, jsonb_build_object('badge', p_badge));
  return true;
end;
$$;

create or replace function public.is_opted_out(p_user uuid)
returns bool language sql stable set search_path = '' as $$
  select coalesce((select shame_opt_out from public.profiles where id = p_user), true);
$$;

-- §25 guest mode: guests are anonymous Supabase users. They play the solo game for real (MP, streaks,
-- quests, coins) but nobody else can see them, and they can't touch anything shared.
create or replace function public.is_guest(p_user uuid)
returns bool language sql stable security definer set search_path = '' as $$
  select coalesce((select is_guest from public.profiles where id = p_user), false);
$$;

-- Social and shared actions are for members. The 'guest' hint tells the client to offer sign-up.
-- §34 a real, approved account (the admin always counts)
create or replace function public.is_member(p_user uuid)
returns bool language sql stable security definer set search_path = '' as $$
  select coalesce((select is_member or is_admin from public.profiles where id = p_user), false);
$$;

create or replace function public.assert_member(p_what text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if public.is_guest(auth.uid()) then
    raise exception 'Sign up to %', p_what using hint = 'guest';
  end if;
  if not public.is_member(auth.uid()) then
    raise exception 'Your account is waiting for approval' using hint = 'pending';
  end if;
end;
$$;

-- ═════════════════════════════════════════════════════════════ 2. rewards (mystery box, pass)
-- Apply a reward object: {kind: coins|xp|powerup|streak_freeze|cosmetic, ...}. Returns what was actually granted.
create or replace function public.apply_reward(p_user uuid, p_reward jsonb, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_kind text := p_reward ->> 'kind'; v_n int;
begin
  if v_kind = 'coins' then
    perform public.award_coins(p_user, (p_reward ->> 'amount')::int, p_reason);
  elsif v_kind = 'xp' then
    perform public.award_xp(p_user, (p_reward ->> 'amount')::int, p_reason);
  elsif v_kind = 'powerup' then
    v_n := public.grant_powerup(p_user, p_reward ->> 'powerup', 1);
    if v_n = 0 then  -- inventory full → 20 coins instead
      perform public.award_coins(p_user, 20, p_reason);
      return jsonb_build_object('kind', 'coins', 'amount', 20, 'note', 'inventory full');
    end if;
  elsif v_kind = 'streak_freeze' then
    update public.profiles set freezes = freezes + 1 where id = p_user and freezes < 2;
    if not found then
      perform public.award_coins(p_user, 40, p_reason);
      return jsonb_build_object('kind', 'coins', 'amount', 40, 'note', 'freezes full');
    end if;
  elsif v_kind = 'cosmetic' then
    insert into public.user_cosmetics (user_id, cosmetic_id) values (p_user, p_reward ->> 'cosmetic_id') on conflict do nothing;
    if not found then
      perform public.award_coins(p_user, 50, p_reason);
      return jsonb_build_object('kind', 'coins', 'amount', 50, 'note', 'already owned');
    end if;
  end if;
  return p_reward;
end;
$$;

-- §12: first AC of each Darwin day unlocks a box; the roll happens here, never on the client.
create or replace function public.open_mystery_box()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_day date;
  v_roll int := floor(random() * 100)::int;
  v_reward jsonb;
  v_cos text;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select day into v_day from public.mystery_boxes
  where user_id = v_uid and opened_at is null order by day desc limit 1 for update;
  if v_day is null then raise exception 'No mystery box to open — solve something first!'; end if;

  if v_roll < 40 then v_reward := jsonb_build_object('kind', 'coins', 'amount', 10 + floor(random() * 21)::int);
  elsif v_roll < 65 then v_reward := jsonb_build_object('kind', 'xp', 'amount', 50);
  elsif v_roll < 80 then
    v_reward := jsonb_build_object('kind', 'powerup', 'powerup', (array['fog', 'shuffle', 'freeze_ray', 'shield', 'hint'])[1 + floor(random() * 5)::int]);
  elsif v_roll < 88 then v_reward := jsonb_build_object('kind', 'streak_freeze');
  elsif v_roll < 95 then
    select c.id into v_cos from public.cosmetics c
    where c.source in ('pass', 'shop') and not exists (select 1 from public.user_cosmetics u where u.user_id = v_uid and u.cosmetic_id = c.id)
    order by random() limit 1;
    v_reward := case when v_cos is null then jsonb_build_object('kind', 'coins', 'amount', 50)
                     else jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', v_cos) end;
  else v_reward := jsonb_build_object('kind', 'coins', 'amount', 150, 'jackpot', true);
  end if;

  v_reward := public.apply_reward(v_uid, v_reward, 'mystery_box');
  update public.mystery_boxes set reward = v_reward, opened_at = now() where user_id = v_uid and day = v_day;
  return v_reward;
end;
$$;

-- ═════════════════════════════════════════════════════════════ 3. profile & settings
create or replace function public.open_problem(p_problem_id text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_at timestamptz;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  insert into public.problem_opens (user_id, problem_id) values (v_uid, p_problem_id)
  on conflict (user_id, problem_id) do nothing;
  select opened_at into v_at from public.problem_opens where user_id = v_uid and problem_id = p_problem_id;
  return v_at;
end;
$$;

create or replace function public.set_username(p_username text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := lower(trim(p_username));
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if public.is_guest(v_uid) then raise exception 'Sign up to claim a handle' using hint = 'guest'; end if;
  if v_name !~ '^[a-z0-9_]{3,20}$' then raise exception 'Username must be 3–20 characters: a–z, 0–9 or _'; end if;
  if v_name ~ '^guest_' then raise exception 'Handles starting with guest_ are saved for guests. Pick another!'; end if;
  if v_name = 'chomp' then raise exception 'That name belongs to the host 🐊 Pick another!'; end if;
  if exists (select 1 from public.profiles where username = v_name and id <> v_uid) then
    raise exception 'That username is taken';
  end if;
  -- Covers accounts created before the on_auth_user_created trigger existed.
  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;
  update public.profiles set username = v_name where id = v_uid;
  return v_name;
end;
$$;

-- §25: guests skip the handle. They get a private placeholder (never shown to anyone) and claim a
-- real handle when they sign up.
create or replace function public.hatch_guest(p_species text, p_skin text, p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_croc jsonb;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if not public.is_guest(v_uid) then raise exception 'Only guests hatch without a handle'; end if;
  v_croc := public.set_critter(p_species, p_skin, p_name);
  update public.profiles set username = 'guest_' || left(replace(v_uid::text, '-', ''), 14)
  where id = v_uid and username is null;
  return v_croc;
end;
$$;

-- §25: "leave guest mode" — a guest can't log back in, so their critter is released for good.
create or replace function public.discard_guest()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_guest(auth.uid()) then raise exception 'Only guest critters can be released'; end if;
  delete from auth.users where id = auth.uid() and is_anonymous;  -- cascades to every game row
end;
$$;

-- §25 housekeeping (daily cron): delete guests nobody has seen for p_days. "Seen" = signed in, refreshed
-- a session (any open tab does, hourly) or submitted code.
create or replace function public.purge_stale_guests(p_days int default 30)
returns int language plpgsql security definer set search_path = '' as $$
declare v_cut timestamptz := now() - make_interval(days => p_days); v_n int;
begin
  delete from auth.users u
  where u.is_anonymous
    and u.created_at < v_cut
    and coalesce(u.last_sign_in_at, u.created_at) < v_cut
    and not exists (select 1 from auth.sessions s where s.user_id = u.id
                    and greatest(s.created_at, s.updated_at, s.refreshed_at) >= v_cut)
    and not exists (select 1 from public.submissions x where x.user_id = u.id and x.created_at >= v_cut);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- §11.5: one rival, changeable once per week.
create or replace function public.set_rival(p_rival uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_prof record;
begin
  perform public.assert_member('pick a rival');
  if p_rival = v_uid then raise exception 'You cannot be your own rival (deep, though)'; end if;
  if p_rival is not null and not exists (select 1 from public.profiles where id = p_rival and username is not null and is_member) then
    raise exception 'No such player';
  end if;
  select rival_id, rival_changed_at into v_prof from public.profiles where id = v_uid for update;
  if v_prof.rival_id is not distinct from p_rival then return; end if;
  if v_prof.rival_id is not null and v_prof.rival_changed_at > now() - interval '7 days' then
    raise exception 'You can change your rival again on %',
      to_char(v_prof.rival_changed_at + interval '7 days' at time zone 'Australia/Darwin', 'Dy DD Mon HH24:MI');
  end if;
  update public.profiles set rival_id = p_rival, rival_changed_at = now() where id = v_uid;
end;
$$;

-- Equip an owned cosmetic (or clear a slot with null).
create or replace function public.set_equipped(p_slot text, p_cosmetic_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_eq jsonb;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_slot not in ('editor_theme', 'name_color', 'profile_frame', 'avatar_border', 'rankup_sound', 'confetti', 'croc_hat', 'app_theme') then
    raise exception 'Unknown slot %', p_slot;
  end if;
  if p_cosmetic_id is not null and not exists (
    select 1 from public.user_cosmetics u join public.cosmetics c on c.id = u.cosmetic_id
    where u.user_id = v_uid and u.cosmetic_id = p_cosmetic_id and c.type = p_slot) then
    -- §26 app themes: every critter's home colours are free; rank themes unlock at their tier
    if not exists (
      select 1 from public.cosmetics c
      where c.id = p_cosmetic_id and c.type = p_slot and p_slot = 'app_theme'
        and (c.source = 'free' or (c.source = 'tier' and public.tier_rank((select mp from public.profiles where id = v_uid)) >= (c.data ->> 'tier')::int))) then
      if exists (select 1 from public.cosmetics c where c.id = p_cosmetic_id and c.source = 'tier') then
        raise exception 'Reach % to unlock that theme', (select public.tier_for(case (c.data ->> 'tier')::int when 1 then 1100 when 2 then 1250 when 3 then 1450 when 4 then 1700 when 5 then 2000 else 2400 end) from public.cosmetics c where c.id = p_cosmetic_id);
      end if;
      raise exception 'You do not own that cosmetic';
    end if;
  end if;
  update public.profiles
  set equipped = case when p_cosmetic_id is null then equipped - p_slot else equipped || jsonb_build_object(p_slot, p_cosmetic_id) end
  where id = v_uid returning equipped into v_eq;
  return v_eq;
end;
$$;

create or replace function public.pin_badge(p_badge text, p_pinned bool)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if p_pinned and (select count(*) from public.badges where user_id = v_uid and pinned and badge <> p_badge) >= 3 then
    raise exception 'You can pin up to 3 badges';
  end if;
  update public.badges set pinned = p_pinned where user_id = v_uid and badge = p_badge;
end;
$$;

-- Head-to-head between two players (§11.5).
create or replace function public.get_h2h(p_a uuid, p_b uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when not public.can_view_board() then null else jsonb_build_object(
    'a_wins', (select count(*) from public.duels where status = 'finished' and winner = p_a and p_b in (challenger, opponent)),
    'b_wins', (select count(*) from public.duels where status = 'finished' and winner = p_b and p_a in (challenger, opponent)),
    'draws', (select count(*) from public.duels where status = 'finished' and winner is null
              and ((challenger = p_a and opponent = p_b) or (challenger = p_b and opponent = p_a))),
    'mp_gap', (select mp from public.profiles where id = p_a) - (select mp from public.profiles where id = p_b),
    'a_first', (select count(*) from public.solves sa join public.solves sb on sa.problem_id = sb.problem_id
                where sa.user_id = p_a and sb.user_id = p_b and sa.first_ac_at < sb.first_ac_at),
    'b_first', (select count(*) from public.solves sa join public.solves sb on sa.problem_id = sb.problem_id
                where sa.user_id = p_a and sb.user_id = p_b and sb.first_ac_at < sa.first_ac_at)
  ) end;
$$;

-- ═════════════════════════════════════════════════════════════ 4. streaks & daily problem
-- Counts today's AC toward the streak. Bridges missed days with held freezes (so the nightly job
-- is not strictly required). Returns the new streak.
create or replace function public.touch_streak(p_user uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_today date := public.darwin_today();
  v_prof record;
  v_gap int;
  v_streak int;
  v_freezes int;
begin
  select streak, best_streak, last_active_day, freezes into v_prof from public.profiles where id = p_user for update;
  if v_prof.last_active_day = v_today then return v_prof.streak; end if;
  v_freezes := v_prof.freezes;
  if v_prof.last_active_day is null or v_prof.streak = 0 then
    v_streak := 1;
  else
    v_gap := v_today - v_prof.last_active_day - 1;  -- missed days
    if v_gap <= 0 then v_streak := v_prof.streak + 1;
    elsif v_gap <= v_freezes then v_streak := v_prof.streak + 1; v_freezes := v_freezes - v_gap;
    else v_streak := 1;
    end if;
  end if;
  if v_streak % 7 = 0 then v_freezes := least(2, v_freezes + 1); end if;  -- earned every 7 days
  update public.profiles
  set streak = v_streak, best_streak = greatest(best_streak, v_streak), last_active_day = v_today, freezes = v_freezes
  where id = p_user;
  if v_streak in (7, 30, 100) then
    perform public.post_feed('streak_milestone', p_user, null, jsonb_build_object('streak', v_streak));
  end if;
  return v_streak;
end;
$$;

-- Cron 00:05 Darwin: consume a freeze for anyone who missed yesterday, else reset (§5).
create or replace function public.nightly_streaks()
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_yesterday date := public.darwin_today() - 1;
  r record;
  v_missed int;
  v_n int := 0;
begin
  for r in select id, streak, freezes, last_active_day from public.profiles
           where streak > 0 and last_active_day < v_yesterday for update loop
    v_missed := v_yesterday - r.last_active_day;
    if v_missed <= r.freezes then
      update public.profiles set freezes = freezes - v_missed, last_active_day = v_yesterday where id = r.id;
      perform public.notify(r.id, 'freeze_used', jsonb_build_object('used', v_missed, 'streak', r.streak));
    else
      update public.profiles set streak = 0, freezes = 0 where id = r.id;
      if r.streak >= 7 then perform public.notify(r.id, 'streak_lost', jsonb_build_object('streak', r.streak)); end if;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- Picks the Daily Problem for a Darwin day (§8.1): Mon/Tue Easy, Wed–Fri Medium, Sat Hard, Sun Random.
create or replace function public.pick_daily(p_day date default null)
returns public.daily_problems language plpgsql security definer set search_path = '' as $$
declare
  v_day date := coalesce(p_day, public.darwin_today());
  v_dow int := extract(isodow from v_day);
  v_diff text := case when v_dow in (1, 2) then 'Easy' when v_dow in (3, 4, 5) then 'Medium' when v_dow = 6 then 'Hard' end;
  v_problem text;
  v_row public.daily_problems;
begin
  select * into v_row from public.daily_problems where day = v_day;
  if found then return v_row; end if;
  select m.id into v_problem from public.problems_meta m
  where (v_diff is null or m.difficulty = v_diff)
  order by (m.id in (select problem_id from public.daily_problems where day > v_day - 14)),  -- avoid recent repeats
           (select count(*) from public.solves s where s.problem_id = m.id),                  -- fewest solvers first
           random()
  limit 1;
  if v_problem is null then raise exception 'No problems loaded — run problems_meta.sql'; end if;
  insert into public.daily_problems (day, problem_id, modifier)
  values (v_day, v_problem, (array['no_loops', 'short_king', 'js_day', 'snake_day', 'one_shot', 'speedrun', 'no_comments'])[1 + floor(random() * 7)::int])
  on conflict (day) do nothing;
  select * into v_row from public.daily_problems where day = v_day;
  return v_row;
end;
$$;

-- Client-callable: today's daily (picks lazily if the cron hasn't run).
create or replace function public.ensure_daily()
returns jsonb language sql security definer set search_path = '' as $$
  select to_jsonb(d) || jsonb_build_object('title', public.problem_title(d.problem_id),
                                           'difficulty', (select difficulty from public.problems_meta where id = d.problem_id))
  from public.pick_daily(null) d;
$$;

-- §8.2 modifier checks. Keep in sync with src/lib/modifiers.ts.
create or replace function public.strip_comments(p_language text, p_code text)
returns text language sql immutable set search_path = '' as $$
  select case when p_language = 'python' then regexp_replace(p_code, '#[^\n]*', '', 'g')
              else regexp_replace(regexp_replace(p_code, '/\*.*?\*/', '', 'g'), '//[^\n]*', '', 'g') end;
$$;

create or replace function public.check_modifier(
  p_modifier text, p_language text, p_code text, p_prior_subs int, p_opened_at timestamptz, p_at timestamptz default now()
) returns bool language plpgsql stable set search_path = '' as $$
begin
  return case p_modifier
    when 'no_loops' then public.strip_comments(p_language, p_code) !~ '\m(for|while)\M'
    when 'short_king' then (select count(*) from regexp_split_to_table(p_code, '\n') l where btrim(l) <> '') <= 10
    when 'js_day' then p_language = 'javascript'
    when 'snake_day' then p_language = 'python'
    when 'one_shot' then p_prior_subs = 0
    when 'speedrun' then p_opened_at is not null and p_at - p_opened_at <= interval '10 minutes'
    when 'no_comments' then case when p_language = 'python' then p_code !~ '#' else p_code !~ '//|/\*' end
    else false
  end;
end;
$$;

-- §3.2 Comeback: in the bottom 25% of all-time MP, i.e. at least 75% of the other players are
-- strictly above you (ties don't count, so a fresh group at 1000 MP gets no comeback). Needs ≥ 3 players.
-- Keep in sync with isComeback() in src/lib/ranking.ts.
create or replace function public.is_comeback(p_user uuid)
returns bool language sql stable set search_path = '' as $$
  with me as (select mp from public.profiles where id = p_user),
       n as (select count(*) as total, count(*) filter (where p.mp > (select mp from me)) as above
             from public.profiles p where p.username is not null and (p.is_member or p.id = p_user))
  select total >= 3 and above::numeric >= (total - 1) * 0.75 from n;
$$;

-- ═════════════════════════════════════════════════════════════ 5. badges (§18)
create or replace function public.evaluate_badges(p_user uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v_new text[] := '{}';
  v_prof record;
  v_fb int;
  v_check record;
begin
  select * into v_prof from public.profiles where id = p_user;
  -- First Bloods actually awarded, so guests (who can't take one, §25) never get these badges.
  select count(*) into v_fb from public.mp_events e
  where e.user_id = p_user and e.reason = 'solve' and e.meta -> 'bonuses' ? 'first_blood';

  for v_check in
    select * from (values
      ('first_blood', v_fb >= 1),
      ('vampire', v_fb >= 10),
      ('night_owl', exists (select 1 from public.submissions where user_id = p_user and passed
                            and extract(hour from created_at at time zone 'Australia/Darwin') < 4)),
      ('early_bird', exists (select 1 from public.submissions where user_id = p_user and passed
                             and extract(hour from created_at at time zone 'Australia/Darwin') in (5, 6))),
      ('polyglot', exists (select 1 from public.submissions where user_id = p_user and passed
                           group by problem_id having count(distinct language) = 2)),
      ('perfectionist', v_prof.clean_streak >= 10),
      ('gladiator', (select count(*) from public.duels where status = 'finished' and winner = p_user) >= 10),
      ('undefeated', v_prof.duel_win_streak >= 5),
      ('bounty_hunter', (select count(*) from public.bounties where claimed_by = p_user) >= 5),
      ('high_roller', exists (select 1 from public.bounties where poster = p_user and stake = 200)),
      ('monarch', (select count(*) from public.crowns where holder = p_user) >= 10),
      ('on_fire', v_prof.best_streak >= 7),
      ('inferno', v_prof.best_streak >= 30),
      ('eternal_flame', v_prof.best_streak >= 100),
      ('explorer', (select count(*) from public.quests_progress where user_id = p_user) >= 3),
      ('completionist', (select count(*) from public.solves where user_id = p_user) >= (select count(*) from public.problems_meta)
                        and (select count(*) from public.problems_meta) > 0)
    ) as t(badge, ok)
  loop
    if v_check.ok and public.award_badge(p_user, v_check.badge) then
      v_new := v_new || v_check.badge;
    end if;
  end loop;
  return v_new;
end;
$$;

-- ═════════════════════════════════════════════════════════════ 6. submit_result & solve-time hooks
-- §13 crown steal rule. Keep in sync with crownBeats() in src/lib/ranking.ts.
create or replace function public.crown_beats(p_new_rt int, p_new_len int, p_old_rt int, p_old_len int)
returns bool language sql immutable set search_path = '' as $$
  select (p_new_rt < p_old_rt and p_new_rt <= p_old_rt * 0.9) or (p_new_rt = p_old_rt and p_new_len < p_old_len);
$$;

-- King of the Hill (§13). Returns null or {status: claimed|improved|stolen, from?}.
create or replace function public.check_crown(p_user uuid, p_problem text, p_sub uuid, p_runtime int, p_len int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_crown record;
begin
  if p_runtime is null then return null; end if;
  select * into v_crown from public.crowns where problem_id = p_problem for update;
  if not found then
    insert into public.crowns (problem_id, holder, runtime_ms, code_length, submission_id) values (p_problem, p_user, p_runtime, p_len, p_sub);
    return jsonb_build_object('status', 'claimed');
  end if;
  if v_crown.holder = p_user then
    if (p_runtime, p_len) < (v_crown.runtime_ms, v_crown.code_length) then
      update public.crowns set runtime_ms = p_runtime, code_length = p_len, submission_id = p_sub where problem_id = p_problem;
      return jsonb_build_object('status', 'improved');
    end if;
    return null;
  end if;
  if public.crown_beats(p_runtime, p_len, v_crown.runtime_ms, v_crown.code_length) then
    update public.crowns set holder = p_user, runtime_ms = p_runtime, code_length = p_len, submission_id = p_sub, since = now()
    where problem_id = p_problem;
    perform public.award_mp(v_crown.holder, -15, 'crown_steal', 'problem', p_problem, jsonb_build_object('thief', p_user));
    perform public.award_mp(p_user, 15, 'crown_steal', 'problem', p_problem, jsonb_build_object('from', v_crown.holder));
    perform public.notify(v_crown.holder, 'crown_lost', jsonb_build_object('problem_id', p_problem, 'title', public.problem_title(p_problem), 'thief', public.username_of(p_user)));
    perform public.post_feed('crown_steal', p_user, v_crown.holder, jsonb_build_object('problem_id', p_problem, 'title', public.problem_title(p_problem)));
    return jsonb_build_object('status', 'stolen', 'from', public.username_of(v_crown.holder), 'mp', 15);
  end if;
  return null;
end;
$$;

-- Bounty claims on AC (§9). Returns array of claimed bounties.
create or replace function public.claim_bounties(p_user uuid, p_problem text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b record; v_out jsonb := '[]'; v_amount int;
begin
  for b in select * from public.bounties
           where problem_id = p_problem and status = 'open' and expires_at > now() and poster <> p_user
             and not exists (select 1 from public.solves s where s.user_id = p_user and s.problem_id = p_problem
                             and s.first_ac_at < bounties.created_at)
           order by created_at for update loop
    v_amount := b.stake + b.house_bonus;
    update public.bounties set status = 'claimed', claimed_by = p_user where id = b.id;
    perform public.award_mp(p_user, v_amount, 'bounty_win', 'bounty', b.id::text, jsonb_build_object('problem_id', p_problem));
    perform public.notify(b.poster, 'bounty_claimed', jsonb_build_object('by', public.username_of(p_user), 'amount', v_amount, 'title', public.problem_title(p_problem)));
    perform public.post_feed('bounty_claimed', p_user, b.poster, jsonb_build_object('amount', v_amount, 'problem_id', p_problem, 'title', public.problem_title(p_problem)));
    v_out := v_out || jsonb_build_object('amount', v_amount, 'poster', public.username_of(b.poster));
  end loop;
  return v_out;
end;
$$;

-- Quest completion (§14). Returns completed quest ids.
create or replace function public.check_quests(p_user uuid, p_problem text)
returns text[] language plpgsql security definer set search_path = '' as $$
declare q record; v_done text[] := '{}';
begin
  for q in select * from public.quests where p_problem = any(problem_ids) or boss_id = p_problem loop
    if not exists (select 1 from public.quests_progress where user_id = p_user and quest_id = q.id)
       and (select count(*) from public.solves where user_id = p_user and problem_id = any(q.problem_ids || q.boss_id))
           = cardinality(q.problem_ids) + 1 then
      insert into public.quests_progress (user_id, quest_id) values (p_user, q.id);
      perform public.award_xp(p_user, 200, 'quest');
      perform public.award_coins(p_user, 50, 'quest');
      perform public.award_badge(p_user, 'quest:' || q.id);
      perform public.post_feed('quest_complete', p_user, null, jsonb_build_object('quest', q.name, 'emoji', q.emoji));
      v_done := v_done || q.id;
    end if;
  end loop;
  return v_done;
end;
$$;

-- Group goal for a week (§17). Lazily created; progress = distinct (player, problem) ACs this week.
create or replace function public.ensure_group_goal(p_week date default null)
returns public.group_goals language plpgsql security definer set search_path = '' as $$
declare
  v_week date := coalesce(p_week, (public.darwin_week_start() at time zone 'Australia/Darwin')::date);
  v_row public.group_goals;
  v_active int;
begin
  select * into v_row from public.group_goals where week_start = v_week;
  if found then return v_row; end if;
  select count(distinct s.user_id) into v_active from public.submissions s join public.profiles p on p.id = s.user_id and p.is_member
  where s.created_at >= public.darwin_midnight(v_week) - interval '14 days' and s.created_at < public.darwin_midnight(v_week) + interval '7 days';
  insert into public.group_goals (week_start, target) values (v_week, greatest(10, v_active * 3)) on conflict do nothing;
  select * into v_row from public.group_goals where week_start = v_week;
  return v_row;
end;
$$;

create or replace function public.group_goal_progress(p_week date)
returns int language sql stable set search_path = '' as $$
  select count(*)::int from (
    select distinct s.user_id, s.problem_id from public.submissions s join public.profiles p on p.id = s.user_id and p.is_member
    where s.passed and s.created_at >= public.darwin_midnight(p_week) and s.created_at < public.darwin_midnight(p_week) + interval '7 days') x;
$$;

create or replace function public.group_goal_status()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_goal public.group_goals := public.ensure_group_goal(null); v_mvp record;
begin
  select s.user_id, count(distinct s.problem_id) as n into v_mvp from public.submissions s
  join public.profiles p on p.id = s.user_id and p.is_member
  where s.passed and s.created_at >= public.darwin_midnight(v_goal.week_start)
  group by s.user_id order by n desc, min(s.created_at) limit 1;
  return to_jsonb(v_goal) || jsonb_build_object(
    'progress', public.group_goal_progress(v_goal.week_start),
    'mvp', case when v_mvp.user_id is null or not public.can_view_board() then null else jsonb_build_object('username', public.username_of(v_mvp.user_id), 'count', v_mvp.n) end,
    'guest', public.is_guest(auth.uid()),
    'mine', case when public.is_guest(auth.uid()) then 0 else
             (select count(distinct problem_id) from public.submissions where user_id = auth.uid() and passed
              and created_at >= public.darwin_midnight(v_goal.week_start)) end);
end;
$$;

-- THE entry point after every run (§20.1).
create or replace function public.submit_result(
  p_problem_id text,
  p_language text,
  p_code text,
  p_passed bool,
  p_tests_passed int,
  p_tests_total int,
  p_runtime_ms int,
  p_context text default 'practice',
  p_context_id uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_meta record;
  v_prof record;
  v_today date := public.darwin_today();
  v_sub_id uuid;
  v_prior_subs int;
  v_opened_at timestamptz;
  v_daily public.daily_problems;
  v_is_daily bool := false;
  v_first_solve bool := false;
  v_streak int;
  v_streak_mult int := 100;
  v_base int := 0;
  v_pct int := 0;
  v_mp int := 0;
  v_breakdown jsonb := '[]'::jsonb;
  v_bonuses text[] := '{}';
  v_xp int := 0;
  v_coins int := 0;
  v_modifier_ok bool;
  v_crown jsonb;
  v_bounties jsonb := '[]';
  v_quests text[] := '{}';
  v_badges text[] := '{}';
  v_duel jsonb;
  v_fails int;
  v_box bool;
  v_final_mp int;
  v_len int := char_length(coalesce(p_code, ''));
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select * into v_meta from public.problems_meta where id = p_problem_id;
  if not found then raise exception 'Unknown problem %', p_problem_id; end if;
  if p_language not in ('python', 'javascript') then raise exception 'Unknown language'; end if;
  if p_tests_total < 1 or p_tests_passed < 0 or p_tests_passed > p_tests_total then raise exception 'Invalid test counts'; end if;
  if p_passed and p_tests_passed <> p_tests_total then raise exception 'Invalid result'; end if;
  if v_len > 50000 then raise exception 'Code too long'; end if;
  if p_context not in ('practice', 'duel', 'daily', 'bounty', 'arena') then raise exception 'Bad context'; end if;

  -- Lock the player's row: serialises their submits (rate limit + all balance math).
  select * into v_prof from public.profiles where id = v_uid for update;
  if not found then raise exception 'No profile'; end if;
  if exists (select 1 from public.submissions where user_id = v_uid and created_at > now() - interval '3 seconds') then
    raise exception 'Slow down! Max 1 submit every 3 seconds.' using errcode = 'P0001', hint = 'rate_limited';
  end if;

  perform public.expire_bounties();
  select count(*) into v_prior_subs from public.submissions where user_id = v_uid and problem_id = p_problem_id;
  select opened_at into v_opened_at from public.problem_opens where user_id = v_uid and problem_id = p_problem_id;
  v_daily := public.pick_daily(v_today);
  v_is_daily := v_daily.problem_id = p_problem_id;

  if p_passed then
    -- Serialise ACs on the same problem: one First Blood, one crown holder, one bounty winner.
    perform pg_advisory_xact_lock(hashtext('solve:' || p_problem_id));
    v_first_solve := not exists (select 1 from public.solves where user_id = v_uid and problem_id = p_problem_id);
  end if;

  insert into public.submissions (user_id, problem_id, language, code, passed, tests_passed, tests_total,
                                  runtime_ms, code_length, context, context_id)
  values (v_uid, p_problem_id, p_language, p_code, p_passed, p_tests_passed, p_tests_total,
          p_runtime_ms, v_len, case when v_is_daily and p_context = 'practice' then 'daily' else p_context end, p_context_id)
  returning id into v_sub_id;

  if not p_passed then
    -- Hall of Shame (§11.2) — opted-out players never appear.
    if not v_prof.shame_opt_out then
      if coalesce(p_runtime_ms, 0) >= 4500 and not exists (
        select 1 from public.feed_events where type = 'shame' and actor = v_uid and payload ->> 'kind' = 'timeout'
          and payload ->> 'problem_id' = p_problem_id and created_at >= public.darwin_midnight(v_today)) then
        perform public.post_feed('shame', v_uid, null, jsonb_build_object('kind', 'timeout', 'problem_id', p_problem_id, 'title', v_meta.title));
      end if;
      select count(*) into v_fails from public.submissions
      where user_id = v_uid and problem_id = p_problem_id and not passed and created_at >= public.darwin_midnight(v_today);
      if v_fails = 5 then
        perform public.post_feed('shame', v_uid, null, jsonb_build_object('kind', 'wa', 'count', 5, 'problem_id', p_problem_id, 'title', v_meta.title));
      end if;
    end if;
  else
    -- §24 nudge bonus: your first solve of the day after a friend nudged you pays you both.
    if v_prof.last_active_day is distinct from v_today then
      perform public.pay_nudges(v_uid);
    end if;
    v_streak := public.touch_streak(v_uid);
    insert into public.mystery_boxes (user_id, day) values (v_uid, v_today) on conflict do nothing;

    if v_first_solve then
      v_base := case v_meta.difficulty when 'Easy' then 20 when 'Medium' then 40 else 80 end;
      if v_meta.is_boss then v_base := round(v_base * 1.5)::int; end if;
      v_breakdown := v_breakdown || jsonb_build_object('key', 'base', 'label', case when v_meta.is_boss then 'Boss' else 'Base' end, 'value', v_base);

      -- First Blood is a group thing (§25): guests can't take it and their solves don't block it.
      if v_prof.is_member and not exists (select 1 from public.solves s join public.profiles o on o.id = s.user_id
                                             where s.problem_id = p_problem_id and o.is_member) then
        v_pct := v_pct + 50; v_bonuses := v_bonuses || 'first_blood'::text;
        v_breakdown := v_breakdown || jsonb_build_object('key', 'first_blood', 'label', 'First Blood', 'emoji', '🩸', 'pct', 50);
        perform public.post_feed('first_blood', v_uid, null, jsonb_build_object('problem_id', p_problem_id, 'title', v_meta.title));
      end if;
      if v_opened_at is not null and now() - v_opened_at <= interval '15 minutes' then
        v_pct := v_pct + 25; v_bonuses := v_bonuses || 'speed'::text;
        v_breakdown := v_breakdown || jsonb_build_object('key', 'speed', 'label', 'Speed', 'emoji', '⚡', 'pct', 25);
      end if;
      if v_prior_subs = 0 then
        v_pct := v_pct + 25; v_bonuses := v_bonuses || 'clean'::text;
        v_breakdown := v_breakdown || jsonb_build_object('key', 'clean', 'label', 'Clean', 'emoji', '✨', 'pct', 25);
      end if;
      if v_is_daily then
        v_pct := v_pct + 50; v_bonuses := v_bonuses || 'daily'::text;
        v_breakdown := v_breakdown || jsonb_build_object('key', 'daily', 'label', 'Daily', 'emoji', '📅', 'pct', 50);
        v_modifier_ok := public.check_modifier(v_daily.modifier, p_language, p_code, v_prior_subs, v_opened_at);
        if v_modifier_ok then
          v_pct := v_pct + 25; v_bonuses := v_bonuses || 'modifier'::text;
          v_breakdown := v_breakdown || jsonb_build_object('key', 'modifier', 'label', 'Modifier', 'emoji', '🎲', 'pct', 25);
        end if;
      end if;
      if public.is_comeback(v_uid) then
        v_pct := v_pct + 20; v_bonuses := v_bonuses || 'comeback'::text;
        v_breakdown := v_breakdown || jsonb_build_object('key', 'comeback', 'label', 'Comeback', 'emoji', '💪', 'pct', 20);
      end if;
      v_pct := least(v_pct, 100);
      v_streak_mult := case when v_streak >= 30 then 130 when v_streak >= 7 then 120 when v_streak >= 3 then 110 else 100 end;
      if v_streak_mult > 100 then
        v_breakdown := v_breakdown || jsonb_build_object('key', 'streak', 'label', 'Streak', 'emoji', '🔥', 'mult', v_streak_mult / 100.0);
      end if;

      -- mp = round(base × (1 + min(Σbonuses, 1)) × streak_mult)
      v_mp := round(v_base * (100 + v_pct) * v_streak_mult / 10000.0)::int;
      insert into public.solves (user_id, problem_id, best_runtime_ms) values (v_uid, p_problem_id, p_runtime_ms);
      v_mp := public.award_mp(v_uid, v_mp, 'solve', 'submission', v_sub_id::text,
        jsonb_build_object('problem_id', p_problem_id, 'difficulty', v_meta.difficulty, 'bonuses', to_jsonb(v_bonuses)));

      v_xp := v_xp + public.award_xp(v_uid, case v_meta.difficulty when 'Easy' then 30 when 'Medium' then 60 else 120 end, 'first_solve');
      v_coins := v_coins + public.award_coins(v_uid, case v_meta.difficulty when 'Easy' then 5 when 'Medium' then 10 else 20 end, 'first_solve');
      update public.profiles set clean_streak = case when v_prior_subs = 0 then clean_streak + 1 else 0 end where id = v_uid;
    else
      update public.solves set best_runtime_ms = least(coalesce(best_runtime_ms, p_runtime_ms), p_runtime_ms)
      where user_id = v_uid and problem_id = p_problem_id;
      -- Re-solve: 25% XP, once per problem per day.
      if not exists (select 1 from public.xp_events where user_id = v_uid and reason = 'resolve:' || p_problem_id
                     and created_at >= public.darwin_midnight(v_today)) then
        v_xp := v_xp + public.award_xp(v_uid, case v_meta.difficulty when 'Easy' then 8 when 'Medium' then 15 else 30 end, 'resolve:' || p_problem_id);
      end if;
    end if;

    -- Daily problem coins/XP: once per Darwin day.
    if v_is_daily and not exists (select 1 from public.coin_events where user_id = v_uid and reason = 'daily'
                                  and created_at >= public.darwin_midnight(v_today)) then
      v_coins := v_coins + public.award_coins(v_uid, 10, 'daily');
      v_xp := v_xp + public.award_xp(v_uid, 40, 'daily');
    end if;

    -- Crowns, bounties and the Mega Croc are shared territory: members only (§25).
    if v_prof.is_member then
      v_crown := public.check_crown(v_uid, p_problem_id, v_sub_id, p_runtime_ms, v_len);
      v_bounties := public.claim_bounties(v_uid, p_problem_id);
    end if;
    v_quests := public.check_quests(v_uid, p_problem_id);
    if v_prof.is_member then
      perform public.ensure_group_goal(null);
      update public.group_goals set progress = public.group_goal_progress(week_start)
      where week_start = (public.darwin_week_start() at time zone 'Australia/Darwin')::date;
    end if;

    if p_context = 'duel' and p_context_id is not null then
      v_duel := public.duel_on_ac(p_context_id, v_uid, p_problem_id);
    end if;
  end if;

  if p_context = 'arena' and p_context_id is not null then
    perform public.tick_arena_internal(p_context_id);
  end if;

  v_badges := public.evaluate_badges(v_uid);
  select mp into v_final_mp from public.profiles where id = v_uid;
  select exists (select 1 from public.mystery_boxes where user_id = v_uid and opened_at is null) into v_box;

  return jsonb_build_object(
    'submission_id', v_sub_id,
    'passed', p_passed,
    'first_solve', v_first_solve,
    'mp_delta', v_mp,
    'old_mp', v_prof.mp,
    'new_mp', v_final_mp,
    'breakdown', v_breakdown,
    'xp_delta', v_xp,
    'coins_delta', v_coins,
    'old_tier', public.tier_for(v_prof.mp),
    'new_tier', case when public.tier_rank(v_final_mp) > public.tier_rank(v_prof.mp) then public.tier_for(v_final_mp) end,
    'streak', coalesce(v_streak, v_prof.streak),
    'daily', v_is_daily,
    'modifier', case when v_is_daily and p_passed and v_first_solve then jsonb_build_object('key', v_daily.modifier, 'respected', coalesce(v_modifier_ok, false)) end,
    'badges', to_jsonb(v_badges),
    'crown', v_crown,
    'bounties_claimed', v_bounties,
    'quests_completed', to_jsonb(v_quests),
    'duel', v_duel,
    'guest', v_prof.is_guest,
    'mystery_box_available', v_box
  );
end;
$$;

-- ═════════════════════════════════════════════════════════════ 7. duels (§7, §11.3)
-- Elo transfer (§7.2). Keep in sync with eloDelta() in src/lib/ranking.ts.
create or replace function public.elo_delta(p_winner_mp int, p_loser_mp int)
returns int language sql immutable set search_path = '' as $$
  select least(40, greatest(5, round(32 * (1 - 1 / (1 + power(10, (p_loser_mp - p_winner_mp) / 400.0))))::int));
$$;

create or replace function public.duel_minutes(p_difficulty text)
returns int language sql immutable set search_path = '' as $$
  select case p_difficulty when 'Easy' then 15 when 'Medium' then 25 else 40 end;
$$;

create or replace function public.expire_duels()
returns int language plpgsql security definer set search_path = '' as $$
declare d record; v_n int := 0;
begin
  update public.duels set status = 'expired', ended_at = now()
  where status = 'pending' and created_at < now() - interval '10 minutes';
  get diagnostics v_n = row_count;
  for d in select id from public.duels where status = 'active' and ends_at < now() loop
    perform public.finish_duel_internal(d.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

create or replace function public.create_duel(p_opponent uuid, p_difficulty text, p_wager text default null, p_rematch_of uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  perform public.assert_member('duel your mates');
  if p_opponent = v_uid then raise exception 'Dueling yourself is just called practice'; end if;
  if p_difficulty not in ('Easy', 'Medium', 'Hard', 'Random') then raise exception 'Bad difficulty'; end if;
  if not exists (select 1 from public.profiles where id = p_opponent and username is not null and is_member) then raise exception 'No such player'; end if;
  perform public.expire_duels();
  if exists (select 1 from public.duels where status in ('pending', 'active')
             and ((challenger = v_uid and opponent = p_opponent) or (challenger = p_opponent and opponent = v_uid))) then
    raise exception 'You already have a duel going with this player';
  end if;
  insert into public.duels (challenger, opponent, difficulty, wager, rematch_of)
  values (v_uid, p_opponent, p_difficulty, nullif(btrim(p_wager), ''), p_rematch_of) returning id into v_id;
  perform public.notify(p_opponent, 'duel_invite', jsonb_build_object('duel_id', v_id, 'from', public.username_of(v_uid),
    'difficulty', p_difficulty, 'wager', nullif(btrim(p_wager), '')));
  return v_id;
end;
$$;

-- Opponent accepts/declines within 10 minutes. On accept the server picks a problem neither has
-- solved (fallback: least recently solved) and starts a 3-2-1 countdown (§7.1).
create or replace function public.respond_duel(p_duel uuid, p_accept bool)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); d record; v_problem text; v_diff text; v_start timestamptz;
begin
  select * into d from public.duels where id = p_duel for update;
  if not found or d.opponent <> v_uid then raise exception 'Duel not found'; end if;
  if d.status <> 'pending' then raise exception 'This duel is already %', d.status; end if;
  if d.created_at < now() - interval '10 minutes' then
    update public.duels set status = 'expired', ended_at = now() where id = p_duel;
    raise exception 'This challenge expired';
  end if;
  if not p_accept then
    update public.duels set status = 'declined', ended_at = now() where id = p_duel;
    perform public.notify(d.challenger, 'duel_declined', jsonb_build_object('duel_id', p_duel, 'by', public.username_of(v_uid)));
    return jsonb_build_object('status', 'declined');
  end if;

  select m.id, m.difficulty into v_problem, v_diff from public.problems_meta m
  where d.difficulty = 'Random' or m.difficulty = d.difficulty
  order by (select max(s.first_ac_at) from public.solves s where s.problem_id = m.id and s.user_id in (d.challenger, d.opponent)) asc nulls first,
           random()
  limit 1;
  if v_problem is null then raise exception 'No problems available for that difficulty'; end if;
  v_start := now() + interval '4 seconds';
  update public.duels set status = 'active', problem_id = v_problem, started_at = v_start,
         ends_at = v_start + make_interval(mins => public.duel_minutes(v_diff)),
         challenger_mp = (select mp from public.profiles where id = d.challenger),
         opponent_mp = (select mp from public.profiles where id = d.opponent)
  where id = p_duel;
  perform public.notify(d.challenger, 'duel_accepted', jsonb_build_object('duel_id', p_duel, 'by', public.username_of(v_uid)));
  return jsonb_build_object('status', 'active', 'duel_id', p_duel);
end;
$$;

-- Awards MP/coins/XP for a finished duel. p_winner null = draw.
create or replace function public.resolve_duel(p_duel uuid, p_winner uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d record; v_loser uuid; v_wmp int; v_lmp int; v_delta int; v_rival bool;
begin
  select * into d from public.duels where id = p_duel for update;
  if d.status <> 'active' then return jsonb_build_object('status', d.status, 'winner', d.winner, 'mp_delta', d.mp_delta); end if;

  perform public.award_xp(d.challenger, 20, 'duel_played');
  perform public.award_xp(d.opponent, 20, 'duel_played');

  if p_winner is null then
    update public.duels set status = 'finished', winner = null, mp_delta = 0, ended_at = now() where id = p_duel;
    perform public.post_feed('duel_result', d.challenger, d.opponent, jsonb_build_object('draw', true, 'duel_id', p_duel, 'title', public.problem_title(d.problem_id)));
    return jsonb_build_object('status', 'finished', 'winner', null, 'mp_delta', 0);
  end if;

  v_loser := case when p_winner = d.challenger then d.opponent else d.challenger end;
  -- Pre-duel ratings (snapshot at accept), falling back to current MP.
  v_wmp := coalesce(case when p_winner = d.challenger then d.challenger_mp else d.opponent_mp end, (select mp from public.profiles where id = p_winner));
  v_lmp := coalesce(case when v_loser = d.challenger then d.challenger_mp else d.opponent_mp end, (select mp from public.profiles where id = v_loser));
  v_delta := public.elo_delta(v_wmp, v_lmp);
  select rival_id = v_loser into v_rival from public.profiles where id = p_winner;
  if coalesce(v_rival, false) then v_delta := round(v_delta * 1.25)::int; end if;  -- Rival Week bonus (§11.5)

  update public.duels set status = 'finished', winner = p_winner, mp_delta = v_delta, ended_at = now() where id = p_duel;
  perform public.award_mp(p_winner, v_delta, 'duel_win', 'duel', p_duel::text, jsonb_build_object('rival_bonus', coalesce(v_rival, false)));
  perform public.award_mp(v_loser, -v_delta, 'duel_loss', 'duel', p_duel::text);
  perform public.award_coins(p_winner, 15, 'duel_win');
  perform public.award_xp(p_winner, 30, 'duel_win');
  update public.profiles set duel_win_streak = duel_win_streak + 1 where id = p_winner;
  update public.profiles set duel_win_streak = 0 where id = v_loser;
  if v_wmp <= v_lmp - 200 then perform public.award_badge(p_winner, 'comeback_kid'); end if;
  perform public.post_feed('duel_result', p_winner, v_loser, jsonb_build_object('mp', v_delta, 'duel_id', p_duel,
    'title', public.problem_title(d.problem_id), 'wager', d.wager));
  perform public.evaluate_badges(p_winner);
  perform public.evaluate_badges(v_loser);
  return jsonb_build_object('status', 'finished', 'winner', p_winner, 'mp_delta', v_delta);
end;
$$;

-- First AC in a live duel wins (§7.1.6).
create or replace function public.duel_on_ac(p_duel uuid, p_user uuid, p_problem text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d record;
begin
  select * into d from public.duels where id = p_duel;
  if not found or d.status <> 'active' or p_user not in (d.challenger, d.opponent) or d.problem_id <> p_problem
     or now() < d.started_at or now() > d.ends_at then
    return null;
  end if;
  return public.resolve_duel(p_duel, p_user);
end;
$$;

-- Time ran out: most tests passed wins, ties → whoever reached that count first, 0–0 draw.
create or replace function public.finish_duel_internal(p_duel uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d record; v_best record;
begin
  select * into d from public.duels where id = p_duel;
  if d.status <> 'active' or now() < d.ends_at then
    return jsonb_build_object('status', d.status, 'winner', d.winner, 'mp_delta', d.mp_delta);
  end if;
  select user_id, tests_passed into v_best from public.submissions
  where context = 'duel' and context_id = p_duel and user_id in (d.challenger, d.opponent)
    and created_at between d.started_at and d.ends_at
  order by tests_passed desc, created_at asc limit 1;
  if v_best.user_id is null or v_best.tests_passed = 0 then
    return public.resolve_duel(p_duel, null);
  end if;
  return public.resolve_duel(p_duel, v_best.user_id);
end;
$$;

create or replace function public.finish_duel(p_duel uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.duels where id = p_duel and auth.uid() in (challenger, opponent)) then
    raise exception 'Duel not found';
  end if;
  return public.finish_duel_internal(p_duel);
end;
$$;

-- Both parties confirm a wager was paid (§11.3).
create or replace function public.confirm_wager(p_duel uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); d record;
begin
  select * into d from public.duels where id = p_duel for update;
  if not found or d.status <> 'finished' or d.winner is null or d.wager is null or v_uid not in (d.challenger, d.opponent) then
    raise exception 'Nothing to confirm';
  end if;
  if v_uid = d.winner then update public.duels set wager_paid_by_winner_confirmed = true where id = p_duel;
  else update public.duels set wager_paid_by_loser_confirmed = true where id = p_duel;
  end if;
end;
$$;

-- Both solutions are revealed side by side once the duel is over (§7.4).
create or replace function public.get_duel_solutions(p_duel uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d record;
begin
  select * into d from public.duels where id = p_duel;
  if not found or auth.uid() not in (d.challenger, d.opponent) or d.status <> 'finished' then return '[]'; end if;
  return coalesce((
    select jsonb_agg(x) from (
      select distinct on (s.user_id) s.user_id, s.language, s.code, s.passed, s.tests_passed, s.tests_total, s.runtime_ms
      from public.submissions s
      where s.context = 'duel' and s.context_id = p_duel
      order by s.user_id, s.passed desc, s.tests_passed desc, s.created_at desc) x), '[]');
end;
$$;

-- ═════════════════════════════════════════════════════════════ 8. bounties (§9)
create or replace function public.expire_bounties()
returns int language plpgsql security definer set search_path = '' as $$
declare b record; v_n int := 0;
begin
  for b in select * from public.bounties where status = 'open' and expires_at <= now() for update skip locked loop
    update public.bounties set status = 'expired' where id = b.id;
    perform public.award_mp(b.poster, b.stake, 'bounty_refund', 'bounty', b.id::text);
    perform public.notify(b.poster, 'bounty_expired', jsonb_build_object('title', public.problem_title(b.problem_id), 'stake', b.stake));
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

create or replace function public.post_bounty(p_problem text, p_stake int, p_message text default null, p_hours int default 24)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_mp int; v_id uuid; v_house int := round(p_stake * 0.2)::int;
begin
  perform public.assert_member('post bounties');
  if p_stake is null or p_stake < 10 or p_stake > 200 then raise exception 'Stake must be 10–200 MP'; end if;
  if p_hours not in (24, 72) then raise exception 'Duration must be 24h or 72h'; end if;
  if not exists (select 1 from public.problems_meta where id = p_problem) then raise exception 'Unknown problem'; end if;
  perform public.expire_bounties();
  select mp into v_mp from public.profiles where id = v_uid for update;
  if v_mp < p_stake then raise exception 'You only have % MP', v_mp; end if;
  if (select count(*) from public.bounties where poster = v_uid and status = 'open') >= 2 then
    raise exception 'Max 2 active bounties at a time';
  end if;
  insert into public.bounties (poster, problem_id, stake, house_bonus, message, expires_at)
  values (v_uid, p_problem, p_stake, v_house, nullif(btrim(p_message), ''), now() + make_interval(hours => p_hours))
  returning id into v_id;
  perform public.award_mp(v_uid, -p_stake, 'bounty_stake', 'bounty', v_id::text);
  perform public.post_feed('bounty_posted', v_uid, null, jsonb_build_object('amount', p_stake + v_house, 'stake', p_stake,
    'problem_id', p_problem, 'title', public.problem_title(p_problem), 'message', nullif(btrim(p_message), ''), 'hours', p_hours));
  perform public.evaluate_badges(v_uid);
  return v_id;
end;
$$;

-- ═════════════════════════════════════════════════════════════ 9. shop & power-ups (§10)
create or replace function public.shop_price(p_item text)
returns int language sql immutable set search_path = '' as $$
  select case p_item when 'fog' then 40 when 'shuffle' then 60 when 'freeze_ray' then 50 when 'shield' then 30
                     when 'hint' then 25 when 'streak_freeze' then 80 end;
$$;

create or replace function public.buy_powerup(p_item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_price int := public.shop_price(p_item); v_prof record;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if v_price is null then raise exception 'Unknown item'; end if;
  select coins, freezes into v_prof from public.profiles where id = v_uid for update;
  if v_prof.coins < v_price then raise exception 'Not enough coins (need %)', v_price; end if;
  if p_item = 'streak_freeze' then
    if v_prof.freezes >= 2 then raise exception 'You already hold the max 2 streak freezes'; end if;
    update public.profiles set freezes = freezes + 1 where id = v_uid;
  elsif public.grant_powerup(v_uid, p_item, 1) = 0 then
    raise exception 'You already hold the max 3';
  end if;
  perform public.award_coins(v_uid, -v_price, 'shop:' || p_item);
  return jsonb_build_object('item', p_item, 'coins', v_prof.coins - v_price);
end;
$$;

-- Validated + logged server-side; the effect itself is a Realtime broadcast (friends-trust, §10.2).
create or replace function public.use_powerup(p_duel uuid, p_powerup text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); d record; v_target uuid; v_blocked bool := false;
begin
  if p_powerup not in ('fog', 'shuffle', 'freeze_ray') then raise exception 'That power-up cannot be fired'; end if;
  select * into d from public.duels where id = p_duel;
  if not found or d.status <> 'active' or v_uid not in (d.challenger, d.opponent) or now() < d.started_at or now() > d.ends_at then
    raise exception 'Not in a live duel';
  end if;
  if (select count(*) from public.powerup_uses where duel_id = p_duel and user_id = v_uid) >= 2 then
    raise exception 'Max 2 power-ups per duel';
  end if;
  update public.powerup_inventory set qty = qty - 1 where user_id = v_uid and powerup = p_powerup and qty > 0;
  if not found then raise exception 'You do not have that power-up'; end if;
  v_target := case when v_uid = d.challenger then d.opponent else d.challenger end;
  update public.powerup_inventory set qty = qty - 1 where user_id = v_target and powerup = 'shield' and qty > 0;
  v_blocked := found;  -- Shield auto-triggers
  insert into public.powerup_uses (user_id, target, powerup, duel_id, blocked) values (v_uid, v_target, p_powerup, p_duel, v_blocked);
  return jsonb_build_object('powerup', p_powerup, 'target', v_target, 'blocked', v_blocked);
end;
$$;

-- 💡 Hint: consumes one Hint (first time per problem), works anywhere, doesn't block bonuses.
create or replace function public.use_hint(p_problem text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_hint text;
begin
  select hint into v_hint from public.problems_meta where id = p_problem;
  if v_hint is null then raise exception 'No hint for this problem'; end if;
  if exists (select 1 from public.hint_unlocks where user_id = v_uid and problem_id = p_problem) then return v_hint; end if;
  update public.powerup_inventory set qty = qty - 1 where user_id = v_uid and powerup = 'hint' and qty > 0;
  if not found then raise exception 'You have no 💡 Hints — buy one in the shop'; end if;
  insert into public.hint_unlocks (user_id, problem_id) values (v_uid, p_problem);
  return v_hint;
end;
$$;

create or replace function public.get_unlocked_hint(p_problem text)
returns text language sql stable security definer set search_path = '' as $$
  select m.hint from public.problems_meta m
  where m.id = p_problem and exists (select 1 from public.hint_unlocks h where h.user_id = auth.uid() and h.problem_id = p_problem);
$$;

-- ═════════════════════════════════════════════════════════════ 10. weekly seasons & group goal (§6, §17)
create or replace function public.close_group_goal(p_week date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_week date := coalesce(p_week, (public.darwin_week_start() at time zone 'Australia/Darwin')::date - 7);
  v_goal public.group_goals := public.ensure_group_goal(v_week);
  v_progress int := public.group_goal_progress(v_week);
  r record; v_n int := 0;
begin
  if v_goal.closed then return to_jsonb(v_goal); end if;
  update public.group_goals set progress = v_progress, completed = v_progress >= target, closed = true where week_start = v_week;
  if v_progress >= v_goal.target then
    for r in select distinct s.user_id from public.submissions s join public.profiles p on p.id = s.user_id and p.is_member
             where s.passed and s.created_at >= public.darwin_midnight(v_week) and s.created_at < public.darwin_midnight(v_week) + interval '7 days' loop
      perform public.award_mp(r.user_id, 30, 'group_goal', 'group_goal', v_week::text);
      perform public.award_xp(r.user_id, 100, 'group_goal');
      v_n := v_n + 1;
    end loop;
    perform public.post_feed('group_goal', null, null, jsonb_build_object('target', v_goal.target, 'progress', v_progress, 'players', v_n));
  end if;
  return jsonb_build_object('week_start', v_week, 'target', v_goal.target, 'progress', v_progress, 'completed', v_progress >= v_goal.target, 'rewarded', v_n);
end;
$$;

-- Cron Mon 00:00 Darwin: closes the PREVIOUS week (so the final minute of Sunday still counts).
create or replace function public.close_season(p_week date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_week date := coalesce(p_week, (public.darwin_week_start() at time zone 'Australia/Darwin')::date - 7);
  v_from timestamptz := public.darwin_midnight(v_week);
  v_to timestamptz := public.darwin_midnight(v_week) + interval '7 days';
  v_title_until timestamptz := public.darwin_midnight(v_week) + interval '14 days';
  v_weekno int := extract(week from v_week);
  v_n int;
  v_champ uuid;
  v_novelist uuid;
  v_debugger uuid;
  v_clean record;
  v_podium jsonb;
  r record;
begin
  if exists (select 1 from public.season_results where week_start = v_week) then
    return jsonb_build_object('week_start', v_week, 'already_closed', true);
  end if;
  insert into public.season_results (week_start, user_id, mp_gained, place)
  select v_week, user_id, gained, row_number() over (order by gained desc, first_at)
  from (select e.user_id, sum(e.delta)::int as gained, min(e.created_at) as first_at from public.mp_events e
        join public.profiles p on p.id = e.user_id and p.is_member  -- §25
        where e.delta > 0 and e.created_at >= v_from and e.created_at < v_to group by e.user_id) g
  where gained > 0;
  get diagnostics v_n = row_count;

  for r in select * from public.season_results where week_start = v_week and place <= 3 order by place loop
    if r.place = 1 then
      v_champ := r.user_id;
      update public.profiles set title = 'Champion of Week ' || v_weekno, title_expires_at = v_title_until where id = r.user_id;
      perform public.award_coins(r.user_id, 200, 'season_1st');
    else
      perform public.award_coins(r.user_id, case r.place when 2 then 100 else 50 end, 'season_' || r.place);
    end if;
    perform public.notify(r.user_id, 'season_place', jsonb_build_object('place', r.place, 'week', v_weekno, 'mp', r.mp_gained));
  end loop;

  -- 📜 Novelist: longest accepted solution of the week (opted-out players are skipped).
  select s.user_id into v_novelist from public.submissions s join public.profiles p on p.id = s.user_id
  where s.passed and s.created_at >= v_from and s.created_at < v_to and not p.shame_opt_out and p.is_member and s.user_id is distinct from v_champ
  order by s.code_length desc limit 1;
  if v_novelist is not null then
    update public.profiles set title = '📜 Novelist', title_expires_at = v_title_until where id = v_novelist;
  end if;

  -- 🪲 Lowest non-zero gainer (only when there's more than a podium).
  if v_n >= 4 then
    select r2.user_id into v_debugger from public.season_results r2 join public.profiles p on p.id = r2.user_id
    where r2.week_start = v_week and not p.shame_opt_out and r2.user_id is distinct from v_novelist
    order by r2.place desc limit 1;
    if v_debugger is not null and v_debugger <> v_champ then
      update public.profiles set title = 'Professional Debugger 🪲', title_expires_at = v_title_until where id = v_debugger;
    else v_debugger := null;
    end if;
  end if;

  -- 🧼 Clean Coder: most-🔥'd solution of the week.
  select s.user_id, s.problem_id, count(*) as fires into v_clean
  from public.solution_reactions sr join public.submissions s on s.id = sr.submission_id
  join public.profiles p on p.id = s.user_id and p.is_member
  where sr.emoji = '🔥' and s.created_at >= v_from and s.created_at < v_to
  group by s.id, s.user_id, s.problem_id order by count(*) desc, min(sr.created_at) limit 1;
  if v_clean.user_id is not null then
    perform public.award_badge(v_clean.user_id, 'clean_coder');
    perform public.post_feed('clean_coder', v_clean.user_id, null, jsonb_build_object('title', public.problem_title(v_clean.problem_id), 'fires', v_clean.fires));
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('place', place, 'username', public.username_of(user_id), 'mp', mp_gained) order by place), '[]')
  into v_podium from public.season_results where week_start = v_week and place <= 3;
  perform public.post_feed('season_closed', v_champ, null, jsonb_build_object('week', v_weekno, 'week_start', v_week, 'podium', v_podium,
    'debugger', public.username_of(v_debugger), 'novelist', public.username_of(v_novelist), 'players', v_n));

  perform public.close_group_goal(v_week);
  return jsonb_build_object('week_start', v_week, 'players', v_n, 'podium', v_podium);
end;
$$;

-- ═════════════════════════════════════════════════════════════ 11. season pass, cosmetics, prestige (§15, §4.1)
-- Deterministic reward track for a month. Level 30 is unique to the month and never returns.
create or replace function public.pass_reward(p_month date, p_level int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_m int := extract(month from p_month)::int; v_id text;
begin
  if p_level = 30 then
    v_id := 'pass30-' || to_char(p_month, 'YYYY-MM');
    insert into public.cosmetics (id, type, name, data, source)
    values (v_id, 'profile_frame', to_char(p_month, 'FMMonth YYYY') || ' Legend Frame',
            jsonb_build_object('class', (array['ring-fuchsia-500', 'ring-emerald-400', 'ring-orange-400', 'ring-cyan-400'])[1 + v_m % 4],
                               'emoji', (array['🐊', '🦐', '🌴', '☀️', '🌩️', '🦘'])[1 + v_m % 6]),
            'pass:' || to_char(p_month, 'YYYY-MM'))
    on conflict (id) do nothing;
    return jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', v_id, 'big', true);
  elsif p_level = 10 then
    return jsonb_build_object('kind', 'cosmetic', 'big', true, 'cosmetic_id',
      (array['theme-neon', 'theme-synthwave', 'theme-terminal', 'theme-darwin'])[1 + v_m % 4]);
  elsif p_level = 20 then
    return jsonb_build_object('kind', 'cosmetic', 'big', true, 'cosmetic_id',
      (array['confetti-prawn', 'confetti-croc', 'confetti-mixed', 'sound-airhorn', 'sound-arcade'])[1 + v_m % 5]);
  elsif p_level = 5 then
    return jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', (array['hat-santa', 'hat-pirate', 'hat-halo', 'hat-gradcap'])[1 + v_m % 4]);
  elsif p_level = 8 then
    return jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', (array['name-gold', 'name-cyan', 'name-pink'])[1 + v_m % 3]);
  elsif p_level = 15 then
    return jsonb_build_object('kind', 'cosmetic', 'big', true, 'cosmetic_id', (array['skin-albino', 'skin-golden', 'skin-sunset'])[1 + v_m % 3]);
  elsif p_level = 18 then
    return jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', (array['border-gold', 'border-violet', 'border-rose'])[1 + v_m % 3]);
  elsif p_level = 25 then
    return jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', (array['frame-flames', 'frame-ice', 'frame-croc', 'name-rainbow'])[1 + v_m % 4]);
  elsif p_level in (7, 22) then
    return jsonb_build_object('kind', 'streak_freeze');
  elsif p_level % 3 = 0 then
    return jsonb_build_object('kind', 'powerup', 'powerup', (array['hint', 'fog', 'shield', 'shuffle', 'freeze_ray'])[1 + (p_level / 3) % 5]);
  end if;
  return jsonb_build_object('kind', 'coins', 'amount', 20 + p_level * 2);
end;
$$;

-- Moves a player into the current pass month, auto-claiming last month's unclaimed rewards (§15).
create or replace function public.roll_pass_month(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_now date := public.current_pass_month(); v_prof record; l int; v_reward jsonb;
begin
  select pass_month, pass_level into v_prof from public.profiles where id = p_user for update;
  if v_prof.pass_month = v_now then return; end if;
  update public.profiles set pass_month = v_now, xp = 0, pass_level = 0 where id = p_user;
  if v_prof.pass_month is null then return; end if;
  for l in 1 .. v_prof.pass_level loop
    if not exists (select 1 from public.pass_claims where user_id = p_user and month = v_prof.pass_month and level = l) then
      v_reward := public.apply_reward(p_user, public.pass_reward(v_prof.pass_month, l), 'pass');
      insert into public.pass_claims (user_id, month, level, reward, auto) values (p_user, v_prof.pass_month, l, v_reward, true);
    end if;
  end loop;
end;
$$;

create or replace function public.reset_pass()
returns int language plpgsql security definer set search_path = '' as $$
declare r record; v_n int := 0;
begin
  for r in select id from public.profiles where pass_month is distinct from public.current_pass_month() loop
    perform public.roll_pass_month(r.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

create or replace function public.get_pass_track()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_month date := public.current_pass_month(); v_prof record;
begin
  perform public.roll_pass_month(v_uid);
  select xp, pass_level into v_prof from public.profiles where id = v_uid;
  return jsonb_build_object(
    'month', v_month, 'xp', v_prof.xp, 'level', v_prof.pass_level,
    'ends_at', public.darwin_midnight((v_month + interval '1 month')::date),
    'rewards', (select jsonb_agg(jsonb_build_object(
        'level', l, 'reward', rw,
        'cosmetic', (select to_jsonb(c) from public.cosmetics c where c.id = rw ->> 'cosmetic_id'),
        'claimed', exists (select 1 from public.pass_claims pc where pc.user_id = v_uid and pc.month = v_month and pc.level = l))
      order by l)
      from (select l, public.pass_reward(v_month, l) as rw from generate_series(1, 30) l) t));
end;
$$;

create or replace function public.claim_pass_reward(p_level int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_month date := public.current_pass_month(); v_reward jsonb;
begin
  perform public.roll_pass_month(v_uid);
  if p_level < 1 or p_level > (select pass_level from public.profiles where id = v_uid) then raise exception 'Level not reached yet'; end if;
  if exists (select 1 from public.pass_claims where user_id = v_uid and month = v_month and level = p_level) then
    raise exception 'Already claimed';
  end if;
  v_reward := public.apply_reward(v_uid, public.pass_reward(v_month, p_level), 'pass');
  insert into public.pass_claims (user_id, month, level, reward) values (v_uid, v_month, p_level, v_reward);
  return v_reward;
end;
$$;

-- §4.1 Prestige: MeetCode Legend only. Back to 1000 MP, ⭐ +1, exclusive frame. History kept.
create or replace function public.prestige()
returns int language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_prof record; v_level int; v_cos text;
begin
  select mp, prestige into v_prof from public.profiles where id = v_uid for update;
  if v_prof.mp < 2400 then raise exception 'Prestige unlocks at MeetCode Legend (2400 MP)'; end if;
  v_level := v_prof.prestige + 1;
  perform public.award_mp(v_uid, 1000 - v_prof.mp, 'prestige_reset', 'prestige', v_level::text);
  update public.profiles set prestige = v_level where id = v_uid;
  v_cos := 'prestige-' || v_level;
  insert into public.cosmetics (id, type, name, data, source)
  values (v_cos, 'profile_frame', 'Prestige ⭐' || v_level || ' Frame',
          jsonb_build_object('class', 'ring-amber-300', 'emoji', repeat('⭐', least(v_level, 5))), 'prestige')
  on conflict (id) do nothing;
  insert into public.user_cosmetics (user_id, cosmetic_id) values (v_uid, v_cos) on conflict do nothing;
  perform public.post_feed('prestige', v_uid, null, jsonb_build_object('prestige', v_level));
  return v_level;
end;
$$;

-- ═════════════════════════════════════════════════════════════ 12. battle royale (§16)
create or replace function public.schedule_arena(p_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  perform public.assert_member('host a Battle Royale');
  if p_at < now() + interval '1 minute' then raise exception 'Schedule it at least a minute from now'; end if;
  insert into public.arenas (host, scheduled_at) values (v_uid, p_at) returning id into v_id;
  insert into public.arena_players (arena_id, user_id) values (v_id, v_uid);
  perform public.post_feed('arena_scheduled', v_uid, null, jsonb_build_object('arena_id', v_id, 'at', p_at));
  return v_id;
end;
$$;

create or replace function public.join_arena(p_arena uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_member('enter the Battle Royale');
  if not exists (select 1 from public.arenas where id = p_arena and status = 'scheduled') then raise exception 'Arena is not open for sign-ups'; end if;
  insert into public.arena_players (arena_id, user_id) values (p_arena, auth.uid()) on conflict do nothing;
end;
$$;

create or replace function public.leave_arena(p_arena uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.arenas where id = p_arena and status = 'scheduled') then raise exception 'Too late to leave'; end if;
  delete from public.arena_players where arena_id = p_arena and user_id = auth.uid();
end;
$$;

create or replace function public.arena_start_round(p_arena uuid, p_round int)
returns void language plpgsql security definer set search_path = '' as $$
declare v_diff text := (array['Easy', 'Medium', 'Hard'])[p_round]; v_problem text; v_mins int := (array[10, 15, 20])[p_round];
begin
  select m.id into v_problem from public.problems_meta m
  where m.difficulty = v_diff and m.id not in (select problem_id from public.arena_rounds where arena_id = p_arena)
  order by (select count(*) from public.solves s join public.arena_players ap on ap.user_id = s.user_id
            where s.problem_id = m.id and ap.arena_id = p_arena and ap.eliminated_round is null), random()
  limit 1;
  update public.arenas set round = p_round, round_problem_id = v_problem, round_started_at = now(),
         round_ends_at = now() + make_interval(mins => v_mins) where id = p_arena;
  insert into public.arena_rounds (arena_id, round, problem_id, started_at, ends_at)
  values (p_arena, p_round, v_problem, now(), now() + make_interval(mins => v_mins));
end;
$$;

-- First AC time in the current round for every surviving player (null = not solved yet).
create or replace function public.arena_round_times(p_arena uuid)
returns table (user_id uuid, solved_at timestamptz) language sql stable security definer set search_path = '' as $$
  select ap.user_id,
         (select min(s.created_at) from public.submissions s
          where s.user_id = ap.user_id and s.passed and s.context = 'arena' and s.context_id = a.id
            and s.problem_id = a.round_problem_id and s.created_at between a.round_started_at and a.round_ends_at)
  from public.arena_players ap join public.arenas a on a.id = ap.arena_id
  where ap.arena_id = p_arena and ap.eliminated_round is null;
$$;

-- Idempotent state machine: start when due, advance rounds when time's up or everyone alive has solved.
create or replace function public.tick_arena_internal(p_arena uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a record; v_n int; v_alive int; v_solvers int; v_k int; v_remaining int; v_share int; r record; v_winners uuid[]; v_w uuid;
begin
  select * into a from public.arenas where id = p_arena for update;
  if not found then return null; end if;

  if a.status = 'scheduled' and now() >= a.scheduled_at then
    select count(*) into v_n from public.arena_players where arena_id = p_arena;
    if v_n < 3 then
      update public.arenas set status = 'cancelled' where id = p_arena;
      for r in select user_id from public.arena_players where arena_id = p_arena loop
        perform public.notify(r.user_id, 'arena_cancelled', jsonb_build_object('arena_id', p_arena));
      end loop;
      return jsonb_build_object('status', 'cancelled');
    end if;
    for r in select user_id from public.arena_players where arena_id = p_arena loop
      perform public.award_mp(r.user_id, -25, 'battle_royale', 'arena', p_arena::text, '{"entry":true}');
    end loop;
    update public.arenas set status = 'active', pot = round(v_n * 25 * 1.5)::int where id = p_arena;
    perform public.arena_start_round(p_arena, 1);
    return jsonb_build_object('status', 'active', 'round', 1);
  end if;

  if a.status <> 'active' then return jsonb_build_object('status', a.status); end if;

  select count(*), count(solved_at) into v_alive, v_solvers from public.arena_round_times(p_arena);
  if now() < a.round_ends_at and v_solvers < v_alive then
    return jsonb_build_object('status', 'active', 'round', a.round);
  end if;

  if v_solvers = 0 then
    null;  -- nobody solved → nobody eliminated
  elsif v_solvers = v_alive then
    v_k := greatest(1, floor(v_alive * 0.25)::int);  -- slowest 25% (min 1)
    update public.arena_players set eliminated_round = a.round
    where arena_id = p_arena and user_id in (select t.user_id from public.arena_round_times(p_arena) t order by t.solved_at desc limit v_k);
  else
    update public.arena_players set eliminated_round = a.round
    where arena_id = p_arena and user_id in (select t.user_id from public.arena_round_times(p_arena) t where t.solved_at is null);
  end if;

  select count(*) into v_remaining from public.arena_players where arena_id = p_arena and eliminated_round is null;
  if a.round >= 3 or v_remaining <= 1 then
    select array_agg(user_id) into v_winners from public.arena_players where arena_id = p_arena and eliminated_round is null;
    v_share := round(a.pot::numeric / greatest(cardinality(v_winners), 1))::int;
    foreach v_w in array coalesce(v_winners, '{}') loop
      perform public.award_mp(v_w, v_share, 'battle_royale', 'arena', p_arena::text, '{"payout":true}');
    end loop;
    if cardinality(v_winners) = 1 then perform public.award_badge(v_winners[1], 'last_one_standing'); end if;
    update public.arenas set status = 'finished', winners = v_winners where id = p_arena;
    perform public.post_feed('battle_royale_result', v_winners[1], null, jsonb_build_object('arena_id', p_arena, 'pot', a.pot,
      'winners', (select jsonb_agg(public.username_of(w)) from unnest(v_winners) w), 'share', v_share));
    return jsonb_build_object('status', 'finished', 'winners', to_jsonb(v_winners));
  end if;
  perform public.arena_start_round(p_arena, a.round + 1);
  return jsonb_build_object('status', 'active', 'round', a.round + 1);
end;
$$;

create or replace function public.tick_arena(p_arena uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select public.tick_arena_internal(p_arena);
$$;

create or replace function public.tick_all_arenas()
returns int language plpgsql security definer set search_path = '' as $$
declare r record; v_n int := 0;
begin
  for r in select id from public.arenas where (status = 'scheduled' and scheduled_at <= now()) or (status = 'active' and round_ends_at <= now()) loop
    perform public.tick_arena_internal(r.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- ═════════════════════════════════════════════════════════════ 13. admin (§21)
create or replace function public.assert_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce((select is_admin from public.profiles where id = auth.uid()), false) then raise exception 'Admins only'; end if;
end;
$$;

create or replace function public.admin_adjust_mp(p_user uuid, p_delta int, p_note text)
returns int language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if coalesce(btrim(p_note), '') = '' then raise exception 'A reason is required'; end if;
  return public.award_mp(p_user, p_delta, 'admin_adjust', 'admin', auth.uid()::text, jsonb_build_object('note', p_note));
end;
$$;

create or replace function public.admin_delete_submission(p_submission uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  delete from public.crowns where submission_id = p_submission;
  delete from public.submissions where id = p_submission;
end;
$$;

-- Rebuilds solves from accepted submissions and re-evaluates badges for everyone.
create or replace function public.admin_recompute()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_removed int; v_added int;
begin
  perform public.assert_admin();
  delete from public.solves s where not exists (
    select 1 from public.submissions x where x.user_id = s.user_id and x.problem_id = s.problem_id and x.passed);
  get diagnostics v_removed = row_count;
  insert into public.solves (user_id, problem_id, first_ac_at, best_runtime_ms)
  select user_id, problem_id, min(created_at), min(runtime_ms) from public.submissions where passed group by user_id, problem_id
  on conflict (user_id, problem_id) do update set first_ac_at = excluded.first_ac_at, best_runtime_ms = excluded.best_runtime_ms;
  get diagnostics v_added = row_count;
  for r in select id from public.profiles where username is not null loop perform public.evaluate_badges(r.id); end loop;
  return jsonb_build_object('solves_removed', v_removed, 'solves_upserted', v_added);
end;
$$;

-- Run any scheduled job by hand (handy for testing cron behaviour).
create or replace function public.admin_run_job(p_job text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return case p_job
    when 'pick_daily' then to_jsonb(public.pick_daily(null))
    when 'nightly_streaks' then to_jsonb(public.nightly_streaks())
    when 'close_season' then public.close_season(null)
    when 'close_season_current' then public.close_season((public.darwin_week_start() at time zone 'Australia/Darwin')::date)
    when 'close_group_goal' then public.close_group_goal(null)
    when 'reset_pass' then to_jsonb(public.reset_pass())
    when 'expire_bounties' then to_jsonb(public.expire_bounties())
    when 'expire_duels' then to_jsonb(public.expire_duels())
    when 'tick_arenas' then to_jsonb(public.tick_all_arenas())
    when 'purge_guests' then to_jsonb(public.purge_stale_guests(30))
    else null end;
end;
$$;

-- ═════════════════════════════════════════════════════════════ 14. discord outbox (§11.6)
create or replace function public.queue_discord()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.type in ('rank_up', 'first_blood', 'crown_steal', 'duel_result', 'bounty_posted', 'bounty_claimed',
                  'season_closed', 'streak_milestone', 'battle_royale_result') then
    insert into public.discord_queue (feed_event_id) values (new.id);
  end if;
  return new;
end;
$$;
drop trigger if exists feed_to_discord on public.feed_events;
create trigger feed_to_discord after insert on public.feed_events for each row execute function public.queue_discord();

-- Called by the discord-notify Edge Function (service role). Atomically claims unsent events.
create or replace function public.claim_discord_batch()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_out jsonb;
begin
  with claimed as (
    update public.discord_queue q set claimed_at = now()
    where q.id in (select id from public.discord_queue where sent_at is null
                   and (claimed_at is null or claimed_at < now() - interval '2 minutes')
                   order by id limit 25 for update skip locked)
    returning q.id, q.feed_event_id)
  select coalesce(jsonb_agg(jsonb_build_object('queue_id', c.id, 'type', f.type, 'payload', f.payload, 'created_at', f.created_at,
           'actor_mp', (select mp from public.profiles where id = f.actor)) order by c.id), '[]')
  into v_out from claimed c join public.feed_events f on f.id = c.feed_event_id;
  return v_out;
end;
$$;

create or replace function public.mark_discord_sent(p_ids bigint[])
returns void language sql security definer set search_path = '' as $$
  update public.discord_queue set sent_at = now() where id = any(p_ids);
$$;

-- ═════════════════════════════════════════════════════════════ 16. croc & social layer (SPEC §24)
create or replace function public.free_skins() returns text[] language sql immutable set search_path = '' as $$
  select array['classic', 'saltie', 'ocean', 'hibiscus'];
$$;

-- Every player picks a Top End critter (Chomp the croc is the mascot). All species are free;
-- skins recolour any species. Keep in sync with src/lib/critters.ts.
create or replace function public.critter_default_name(p_species text) returns text language sql immutable set search_path = '' as $$
  select case p_species
    when 'croc' then 'Chomp' when 'roo' then 'Skip' when 'kooka' then 'Kooky' when 'frilly' then 'Frilly'
    when 'frog' then 'Ribbit' when 'barra' then 'Barry' when 'crab' then 'Snips' when 'python' then 'Pip'
    when 'cocky' then 'Cheeky' end;
$$;

create or replace function public.set_critter(p_species text, p_skin text, p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := btrim(coalesce(p_name, ''));
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if public.critter_default_name(p_species) is null then raise exception 'Unknown critter'; end if;
  if not (p_skin = any(public.free_skins()) or exists (
      select 1 from public.user_cosmetics u join public.cosmetics c on c.id = u.cosmetic_id
      where u.user_id = v_uid and c.type = 'croc_skin' and c.data ->> 'skin' = p_skin)) then
    raise exception 'You don''t own that skin yet';
  end if;
  if v_name = '' then v_name := public.critter_default_name(p_species); end if;
  if char_length(v_name) > 16 or v_name !~ '^[A-Za-z0-9 _''.-]+$' then
    raise exception 'Critter names: up to 16 letters, numbers, spaces or _ - . ''';
  end if;
  update public.profiles set croc = jsonb_build_object('species', p_species, 'skin', p_skin, 'name', v_name) where id = v_uid;
  return jsonb_build_object('species', p_species, 'skin', p_skin, 'name', v_name);
end;
$$;

-- Back-compat: change skin/name and keep whichever critter you already are.
create or replace function public.set_croc(p_skin text, p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return public.set_critter(
    coalesce((select croc ->> 'species' from public.profiles where id = auth.uid()), 'croc'), p_skin, p_name);
end;
$$;

create or replace function public.set_status(p_status text)
returns text language plpgsql security definer set search_path = '' as $$
declare v text := nullif(btrim(coalesce(p_status, '')), '');
begin
  if char_length(v) > 80 then raise exception 'Keep it under 80 characters'; end if;
  update public.profiles set status = v where id = auth.uid();
  return v;
end;
$$;

-- @mentions → private notifications (max 5 per message).
create or replace function public.notify_mentions(p_from uuid, p_text text, p_ctx jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare r record; v_n int := 0;
begin
  for r in select distinct p.id from public.profiles p
           where p.username in (select lower(m[1]) from regexp_matches(coalesce(p_text, ''), '@([A-Za-z0-9_]{3,20})', 'g') m)
             and p.id <> p_from and p.is_member
           limit 5 loop
    perform public.notify(r.id, 'mention', coalesce(p_ctx, '{}') || jsonb_build_object('by', public.username_of(p_from), 'snippet', left(p_text, 140)));
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

create or replace function public.send_chat(p_room text, p_body text default null, p_sticker text default null, p_reply_to bigint default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_room text := coalesce(nullif(p_room, ''), 'swamp'); v_body text := nullif(btrim(coalesce(p_body, '')), ''); v_id bigint;
begin
  perform public.assert_member('chat with the swamp');
  if v_room like 'duel:%' and not exists (select 1 from public.duels d where 'duel:' || d.id::text = v_room and v_uid in (d.challenger, d.opponent)) then
    raise exception 'Only the two duellists can trash-talk in here';
  end if;
  if v_body is null and p_sticker is null then raise exception 'Say something!'; end if;
  if char_length(v_body) > 500 then raise exception 'Max 500 characters'; end if;
  if (select count(*) from public.chat_messages where user_id = v_uid and bot is null and created_at > now() - interval '10 seconds') >= 5 then
    raise exception 'Easy, chatterbox. Give it a sec.' using hint = 'rate_limited';
  end if;
  insert into public.chat_messages (room, user_id, body, sticker, reply_to)
  values (v_room, v_uid, v_body, p_sticker, p_reply_to) returning id into v_id;
  if v_body is not null then
    perform public.notify_mentions(v_uid, v_body, jsonb_build_object('kind', 'chat', 'room', v_room));
  end if;
  return v_id;
end;
$$;

create or replace function public.delete_chat(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_messages set deleted = true, body = null, sticker = null
  where id = p_id and (user_id = auth.uid() or coalesce((select is_admin from public.profiles where id = auth.uid()), false));
end;
$$;

create or replace function public.post_comment(p_type text, p_target text, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_owner uuid;
  v_problem text;
  v_id bigint;
begin
  perform public.assert_member('leave comments');
  if v_body = '' or char_length(v_body) > 500 then raise exception 'Comments are 1–500 characters'; end if;
  if (select count(*) from public.comments where user_id = v_uid and created_at > now() - interval '1 minute') >= 6 then
    raise exception 'Slow down there, mate.' using hint = 'rate_limited';
  end if;
  if p_type = 'feed' then
    if p_target !~ '^[0-9]+$' then raise exception 'Bad target'; end if;
    select actor into v_owner from public.feed_events where id = p_target::bigint;
    if not found then raise exception 'That post is gone'; end if;
  elsif p_type = 'solution' then
    if p_target !~ '^[0-9a-f-]{36}$' then raise exception 'Bad target'; end if;
    select user_id, problem_id into v_owner, v_problem from public.submissions where id = p_target::uuid and passed;
    if not found then raise exception 'That solution is gone'; end if;
    if v_owner <> v_uid and not exists (select 1 from public.solves where user_id = v_uid and problem_id = v_problem) then
      raise exception 'Solve it yourself first, then roast away';
    end if;
  elsif p_type = 'profile' then
    if p_target !~ '^[0-9a-f-]{36}$' or not exists (select 1 from public.profiles where id = p_target::uuid and username is not null and is_member) then
      raise exception 'No such player';
    end if;
    v_owner := p_target::uuid;
  else
    raise exception 'Bad comment type';
  end if;
  insert into public.comments (target_type, target_id, user_id, body) values (p_type, p_target, v_uid, v_body) returning id into v_id;
  if v_owner is not null and v_owner <> v_uid then
    perform public.notify(v_owner, case p_type when 'profile' then 'guestbook' else 'comment' end,
      jsonb_build_object('by', public.username_of(v_uid), 'target_type', p_type, 'target_id', p_target, 'snippet', left(v_body, 140), 'problem_id', v_problem));
  end if;
  perform public.notify_mentions(v_uid, v_body, jsonb_build_object('kind', 'comment', 'target_type', p_type, 'target_id', p_target));
  return v_id;
end;
$$;

create or replace function public.delete_comment(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.comments c
  where c.id = p_id and (c.user_id = auth.uid()
    or (c.target_type = 'profile' and c.target_id = auth.uid()::text)
    or coalesce((select is_admin from public.profiles where id = auth.uid()), false));
end;
$$;

-- 🙌 Hype: once per friend per day (max 10/day). The first 5 hypes you receive each day are worth +5 XP.
create or replace function public.hype(p_to uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_today timestamptz := public.darwin_midnight(public.darwin_today()); v_xp int := 0;
begin
  perform public.assert_member('hype your mates');
  if p_to = v_uid then raise exception 'Self-hype is just confidence'; end if;
  if not exists (select 1 from public.profiles where id = p_to and username is not null and is_member) then raise exception 'No such player'; end if;
  if exists (select 1 from public.social_actions where kind = 'hype' and from_user = v_uid and to_user = p_to and created_at >= v_today) then
    raise exception 'You already hyped % today', public.username_of(p_to);
  end if;
  if (select count(*) from public.social_actions where kind = 'hype' and from_user = v_uid and created_at >= v_today) >= 10 then
    raise exception 'Max 10 hypes a day. Save some for tomorrow!';
  end if;
  insert into public.social_actions (kind, from_user, to_user, payload)
  values ('hype', v_uid, p_to, jsonb_build_object('reason', left(nullif(btrim(coalesce(p_reason, '')), ''), 80)));
  if (select count(*) from public.social_actions where kind = 'hype' and to_user = p_to and created_at >= v_today) <= 5 then
    v_xp := public.award_xp(p_to, 5, 'hype');
  end if;
  perform public.notify(p_to, 'hype', jsonb_build_object('from', public.username_of(v_uid), 'reason', left(nullif(btrim(coalesce(p_reason, '')), ''), 80), 'xp', v_xp));
  return jsonb_build_object('ok', true, 'xp', v_xp);
end;
$$;

-- 👉 Nudge a friend who hasn't coded today. If they solve something today you BOTH get +10 XP.
create or replace function public.nudge(p_to uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_today date := public.darwin_today(); v_target record;
begin
  perform public.assert_member('nudge your mates');
  if p_to = v_uid then raise exception 'Nudging yourself? Just go code!'; end if;
  select username, streak, last_active_day, is_member into v_target from public.profiles where id = p_to;
  if v_target.username is null or not v_target.is_member then raise exception 'No such player'; end if;
  if v_target.last_active_day = v_today then raise exception '% already coded today 💪', v_target.username; end if;
  if exists (select 1 from public.social_actions where kind = 'nudge' and from_user = v_uid and to_user = p_to
             and created_at >= public.darwin_midnight(v_today)) then
    raise exception 'You already nudged % today', v_target.username;
  end if;
  insert into public.social_actions (kind, from_user, to_user) values ('nudge', v_uid, p_to);
  perform public.notify(p_to, 'nudge', jsonb_build_object('from', public.username_of(v_uid), 'streak', v_target.streak));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.pay_nudges(p_user uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare n record; v_n int := 0;
begin
  for n in select * from public.social_actions
           where kind = 'nudge' and to_user = p_user and not paid and created_at >= public.darwin_midnight(public.darwin_today())
           for update loop
    update public.social_actions set paid = true where id = n.id;
    perform public.award_xp(n.from_user, 10, 'nudge_bonus');
    perform public.award_xp(p_user, 10, 'nudge_bonus');
    perform public.notify(n.from_user, 'nudge_paid', jsonb_build_object('who', public.username_of(p_user)));
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- ── daily missions
create or replace function public.mission_defs()
returns table (key text, kind text, title text, target int, reward jsonb) language sql immutable set search_path = '' as $$
  values
    ('solve2', 'solo', 'Chomp 2 problems', 2, '{"kind":"coins","amount":15}'::jsonb),
    ('clean', 'solo', 'Land a Clean solve (pass on your first submit)', 1, '{"kind":"coins","amount":20}'::jsonb),
    ('medium', 'solo', 'Solve a Medium or Hard', 1, '{"kind":"xp","amount":40}'::jsonb),
    ('daily', 'solo', 'Beat today''s Daily Problem', 1, '{"kind":"coins","amount":20}'::jsonb),
    ('js', 'solo', 'Solve something in JavaScript', 1, '{"kind":"xp","amount":30}'::jsonb),
    ('py', 'solo', 'Solve something in Python', 1, '{"kind":"xp","amount":30}'::jsonb),
    ('quest', 'solo', 'Clear a quest node', 1, '{"kind":"xp","amount":30}'::jsonb),
    ('react3', 'social', 'React to 3 posts, messages or solutions', 3, '{"kind":"coins","amount":10}'::jsonb),
    ('hype2', 'social', 'Hype 2 friends', 2, '{"kind":"xp","amount":30}'::jsonb),
    ('chat3', 'social', 'Send 3 messages in Swamp Chat', 3, '{"kind":"coins","amount":10}'::jsonb),
    ('comment', 'social', 'Leave a comment (post, solution or guestbook)', 1, '{"kind":"coins","amount":15}'::jsonb),
    ('nudge', 'social', 'Nudge a friend who hasn''t coded today', 1, '{"kind":"xp","amount":20}'::jsonb),
    ('duel', 'rival', 'Play a duel', 1, '{"kind":"coins","amount":25}'::jsonb)
$$;

-- 3 missions per player per day: one solo, one social, one wildcard (deterministic).
create or replace function public.missions_for(p_user uuid, p_day date)
returns text[] language plpgsql stable set search_path = '' as $$
declare
  solo text[] := array['solve2', 'clean', 'medium', 'daily', 'js', 'py', 'quest'];
  social text[] := array['react3', 'hype2', 'chat3', 'comment', 'nudge'];
  wild text[] := array['solve2', 'clean', 'medium', 'daily', 'js', 'py', 'quest', 'react3', 'hype2', 'chat3', 'comment', 'nudge', 'duel'];
  h bigint := abs(hashtext(p_day::text || ':' || p_user::text)::bigint);
  a text; b text; c text; i int;
begin
  -- §25 guests can't do social missions yet: three different solo ones instead.
  if public.is_guest(p_user) then
    return array(select k from unnest(solo) k order by hashtext(p_day::text || ':' || p_user::text || ':' || k) limit 3);
  end if;
  a := solo[1 + (h % cardinality(solo))];
  b := social[1 + ((h / 7) % cardinality(social))];
  i := (h / 49) % cardinality(wild);
  loop
    c := wild[1 + i];
    exit when c <> a and c <> b;
    i := (i + 1) % cardinality(wild);
  end loop;
  return array[a, b, c];
end;
$$;

create or replace function public.mission_progress(p_user uuid, p_key text, p_day date)
returns int language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := public.darwin_midnight(p_day); v_to timestamptz := public.darwin_midnight(p_day) + interval '1 day';
begin
  return case p_key
    when 'solve2' then (select count(distinct problem_id) from public.submissions where user_id = p_user and passed and created_at >= v_from and created_at < v_to)
    when 'clean' then (select count(*) from public.submissions s where s.user_id = p_user and s.passed and s.created_at >= v_from and s.created_at < v_to
                       and not exists (select 1 from public.submissions e where e.user_id = s.user_id and e.problem_id = s.problem_id and e.created_at < s.created_at))
    when 'medium' then (select count(distinct s.problem_id) from public.submissions s join public.problems_meta m on m.id = s.problem_id
                        where s.user_id = p_user and s.passed and m.difficulty in ('Medium', 'Hard') and s.created_at >= v_from and s.created_at < v_to)
    when 'daily' then (select count(*) from public.submissions s join public.daily_problems d on d.problem_id = s.problem_id and d.day = p_day
                       where s.user_id = p_user and s.passed and s.created_at >= v_from and s.created_at < v_to)
    when 'js' then (select count(*) from public.submissions where user_id = p_user and passed and language = 'javascript' and created_at >= v_from and created_at < v_to)
    when 'py' then (select count(*) from public.submissions where user_id = p_user and passed and language = 'python' and created_at >= v_from and created_at < v_to)
    when 'quest' then (select count(distinct s.problem_id) from public.submissions s join public.problems_meta m on m.id = s.problem_id
                       where s.user_id = p_user and s.passed and m.quest_id is not null and s.created_at >= v_from and s.created_at < v_to)
    when 'react3' then (select count(*) from public.feed_reactions where user_id = p_user and created_at >= v_from and created_at < v_to)
                     + (select count(*) from public.chat_reactions where user_id = p_user and created_at >= v_from and created_at < v_to)
                     + (select count(*) from public.solution_reactions where user_id = p_user and created_at >= v_from and created_at < v_to)
    when 'hype2' then (select count(*) from public.social_actions where kind = 'hype' and from_user = p_user and created_at >= v_from and created_at < v_to)
    when 'chat3' then (select count(*) from public.chat_messages where user_id = p_user and bot is null and not deleted and created_at >= v_from and created_at < v_to)
    when 'comment' then (select count(*) from public.comments where user_id = p_user and created_at >= v_from and created_at < v_to)
    when 'nudge' then (select count(*) from public.social_actions where kind = 'nudge' and from_user = p_user and created_at >= v_from and created_at < v_to)
    when 'duel' then (select count(*) from public.duels where status = 'finished' and p_user in (challenger, opponent) and ended_at >= v_from and ended_at < v_to)
    else 0 end;
end;
$$;

create or replace function public.get_missions()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := public.darwin_today(); v_keys text[]; v_list jsonb;
begin
  v_keys := public.missions_for(v_uid, v_day);
  select jsonb_agg(jsonb_build_object('key', d.key, 'kind', d.kind, 'title', d.title, 'target', d.target, 'reward', d.reward,
           'progress', least(d.target, public.mission_progress(v_uid, d.key, v_day)),
           'claimed', exists (select 1 from public.mission_claims c where c.user_id = v_uid and c.day = v_day and c.mission = d.key))
         order by array_position(v_keys, d.key))
  into v_list from public.mission_defs() d where d.key = any(v_keys);
  return jsonb_build_object('day', v_day, 'missions', v_list,
    'chest_claimed', exists (select 1 from public.mission_claims where user_id = v_uid and day = v_day and mission = 'chest'),
    'ends_at', public.darwin_midnight(v_day + 1));
end;
$$;

create or replace function public.claim_mission(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := public.darwin_today(); d record; v_reward jsonb;
begin
  if not (p_key = any(public.missions_for(v_uid, v_day))) then raise exception 'That''s not one of today''s missions'; end if;
  select * into d from public.mission_defs() m where m.key = p_key;
  if public.mission_progress(v_uid, p_key, v_day) < d.target then raise exception 'Not done yet: %', d.title; end if;
  if exists (select 1 from public.mission_claims where user_id = v_uid and day = v_day and mission = p_key) then raise exception 'Already claimed'; end if;
  v_reward := public.apply_reward(v_uid, d.reward, 'mission');
  insert into public.mission_claims (user_id, day, mission, reward) values (v_uid, v_day, p_key, v_reward);
  return v_reward;
end;
$$;

-- §28.4 Side quests: progress is always computed from real submissions (never trusted from the client).
create or replace function public.side_quest_progress(p_user uuid, p_kind text, p_ids text[])
returns int language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'bonus' then (select count(*) from public.solves where user_id = p_user and problem_id = any(p_ids))
    -- your very first submit on the problem passed
    when 'clean' then (select count(*) from (
        select distinct on (problem_id) passed from public.submissions
        where user_id = p_user and problem_id = any(p_ids) order by problem_id, created_at) f where f.passed)
    when 'polyglot' then (select count(*) from (
        select problem_id from public.submissions where user_id = p_user and passed and problem_id = any(p_ids)
        group by problem_id having count(distinct language) = 2) b)
    when 'speed' then (select count(*) from public.problem_opens o
        where o.user_id = p_user and o.problem_id = any(p_ids) and exists (
          select 1 from public.submissions s where s.user_id = p_user and s.problem_id = o.problem_id and s.passed
            and s.created_at <= o.opened_at + interval '10 minutes'))
    else 0 end::int;
$$;

create or replace function public.my_side_quests()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(q.id, jsonb_build_object(
      'progress', least(q.need, public.side_quest_progress(auth.uid(), q.kind, q.problem_ids)),
      'claimed', exists (select 1 from public.side_quest_claims c where c.user_id = auth.uid() and c.side_quest_id = q.id))), '{}'::jsonb)
  from public.side_quests q;
$$;

create or replace function public.claim_side_quest(p_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); q record;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select * into q from public.side_quests where id = p_id;
  if not found then raise exception 'Unknown side quest'; end if;
  if public.side_quest_progress(v_uid, q.kind, q.problem_ids) < q.need then raise exception 'Not done yet: %', q.title; end if;
  insert into public.side_quest_claims (user_id, side_quest_id) values (v_uid, p_id) on conflict do nothing;
  if not found then raise exception 'Already claimed'; end if;
  perform public.award_coins(v_uid, q.coins, 'side_quest');
  perform public.award_xp(v_uid, q.xp, 'side_quest');
  return jsonb_build_object('coins', q.coins, 'xp', q.xp);
end;
$$;

-- 🧰 The croc chest: unlocked by claiming all three missions.
create or replace function public.claim_chest()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := public.darwin_today(); v_out jsonb := '[]'; v_cos text;
begin
  if (select count(*) from public.mission_claims where user_id = v_uid and day = v_day and mission <> 'chest') < 3 then
    raise exception 'Claim all three missions to open the chest';
  end if;
  if exists (select 1 from public.mission_claims where user_id = v_uid and day = v_day and mission = 'chest') then raise exception 'Chest already opened today'; end if;
  v_out := v_out || public.apply_reward(v_uid, '{"kind":"coins","amount":40}', 'chest') || public.apply_reward(v_uid, '{"kind":"xp","amount":40}', 'chest');
  if random() < 0.3 then
    select c.id into v_cos from public.cosmetics c
    where c.source in ('pass', 'shop') and not exists (select 1 from public.user_cosmetics u where u.user_id = v_uid and u.cosmetic_id = c.id)
    order by random() limit 1;
    if v_cos is not null then v_out := v_out || public.apply_reward(v_uid, jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', v_cos), 'chest'); end if;
  end if;
  insert into public.mission_claims (user_id, day, mission, reward) values (v_uid, v_day, 'chest', v_out);
  return v_out;
end;
$$;

-- 🛍️ Wardrobe: cosmetics with a coin price (source = 'shop').
create or replace function public.buy_cosmetic(p_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); c record; v_price int; v_coins int;
begin
  select * into c from public.cosmetics where id = p_id and source = 'shop' and (data ->> 'price') is not null;
  if not found then raise exception 'Not for sale'; end if;
  if exists (select 1 from public.user_cosmetics where user_id = v_uid and cosmetic_id = p_id) then raise exception 'Already in your wardrobe'; end if;
  v_price := (c.data ->> 'price')::int;
  select coins into v_coins from public.profiles where id = v_uid for update;
  if v_coins < v_price then raise exception 'Not enough coins (need %)', v_price; end if;
  perform public.award_coins(v_uid, -v_price, 'wardrobe:' || p_id);
  insert into public.user_cosmetics (user_id, cosmetic_id) values (v_uid, p_id);
  return jsonb_build_object('cosmetic_id', p_id, 'coins', v_coins - v_price);
end;
$$;

-- Profile extras: solve heatmap (others' submissions aren't readable directly) + hype tally.
create or replace function public.get_profile_extras(p_user uuid, p_days int default 140)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'activity', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d) from (
        select (created_at at time zone 'Australia/Darwin')::date as d, count(distinct problem_id)::int as n
        from public.submissions where user_id = p_user and passed and created_at >= now() - make_interval(days => least(p_days, 400))
        group by 1) x), '[]'::jsonb),
    'hypes_received', (select count(*) from public.social_actions where kind = 'hype' and to_user = p_user),
    'hypes_week', (select count(*) from public.social_actions where kind = 'hype' and to_user = p_user and created_at >= public.darwin_week_start()),
    'guestbook', (select count(*) from public.comments where target_type = 'profile' and target_id = p_user::text))
  where p_user = auth.uid() or (public.is_member(p_user) and public.can_view_board());  -- §25 guests are invisible; §34 the gate sees nothing
$$;

-- 📰 The Billabong Bugle: one week of group stats for the newspaper page.
create or replace function public.get_bugle(p_week date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_week date := coalesce(p_week, (public.darwin_week_start() at time zone 'Australia/Darwin')::date);
  v_from timestamptz := public.darwin_midnight(v_week);
  v_to timestamptz := public.darwin_midnight(v_week) + interval '7 days';
  v_members uuid[] := array(select id from public.profiles where is_member);  -- §25
  top3 jsonb;
begin
  if not public.can_view() then return null; end if;  -- §34 the Bugle quotes the chat: members only
  return jsonb_build_object(
    'week_start', v_week,
    'week_no', extract(week from v_week),
    'solves', (select count(*) from public.submissions where passed and created_at >= v_from and created_at < v_to and user_id = any(v_members)),
    'players', (select count(distinct user_id) from public.submissions where created_at >= v_from and created_at < v_to and user_id = any(v_members)),
    'top_solvers', coalesce((select jsonb_agg(x) from (
        select public.username_of(user_id) as username, count(distinct problem_id) as n from public.submissions
        where passed and created_at >= v_from and created_at < v_to and user_id = any(v_members) group by user_id order by n desc, min(created_at) limit 3) x), '[]'),
    'mp_gainers', coalesce((select jsonb_agg(x) from (
        select public.username_of(user_id) as username, sum(delta)::int as n from public.mp_events
        where delta > 0 and created_at >= v_from and created_at < v_to and user_id = any(v_members) group by user_id order by n desc limit 3) x), '[]'),
    'first_bloods', coalesce((select jsonb_agg(x) from (
        select payload ->> 'actor_name' as username, count(*) as n from public.feed_events
        where type = 'first_blood' and created_at >= v_from and created_at < v_to group by 1 order by n desc limit 3) x), '[]'),
    'crown_steals', coalesce((select jsonb_agg(x) from (
        select payload ->> 'actor_name' as username, count(*) as n, max(payload ->> 'title') as example from public.feed_events
        where type = 'crown_steal' and created_at >= v_from and created_at < v_to group by 1 order by n desc limit 3) x), '[]'),
    'biggest_bounty', (select jsonb_build_object('username', payload ->> 'actor_name', 'poster', payload ->> 'target_name', 'amount', (payload ->> 'amount')::int, 'title', payload ->> 'title')
        from public.feed_events where type = 'bounty_claimed' and created_at >= v_from and created_at < v_to order by (payload ->> 'amount')::int desc limit 1),
    'duels', (select count(*) from public.duels where status = 'finished' and ended_at >= v_from and ended_at < v_to),
    'upset', (select jsonb_build_object('winner', public.username_of(winner), 'loser', public.username_of(case when winner = challenger then opponent else challenger end),
                'gap', (case when winner = challenger then opponent_mp - challenger_mp else challenger_mp - opponent_mp end), 'mp', mp_delta)
        from public.duels where status = 'finished' and winner is not null and ended_at >= v_from and ended_at < v_to
          and (case when winner = challenger then opponent_mp - challenger_mp else challenger_mp - opponent_mp end) > 0
        order by (case when winner = challenger then opponent_mp - challenger_mp else challenger_mp - opponent_mp end) desc limit 1),
    'most_hyped', (select jsonb_build_object('username', public.username_of(to_user), 'n', count(*)) from public.social_actions
        where kind = 'hype' and created_at >= v_from and created_at < v_to group by to_user order by count(*) desc limit 1),
    'chattiest', (select jsonb_build_object('username', public.username_of(user_id), 'n', count(*)) from public.chat_messages
        where not deleted and created_at >= v_from and created_at < v_to group by user_id order by count(*) desc limit 1),
    'shame', (select jsonb_build_object('n', count(*), 'top', (select payload ->> 'actor_name' from public.feed_events
                where type = 'shame' and created_at >= v_from and created_at < v_to group by 1 order by count(*) desc limit 1))
        from public.feed_events where type = 'shame' and created_at >= v_from and created_at < v_to),
    'streak_king', (select jsonb_build_object('username', username, 'n', streak) from public.profiles where username is not null and is_member and streak > 0 order by streak desc limit 1),
    'quests', (select count(*) from public.quests_progress where completed_at >= v_from and completed_at < v_to and user_id = any(v_members)),
    'newbies', coalesce((select jsonb_agg(username) from public.profiles where username is not null and is_member and created_at >= v_from and created_at < v_to), '[]'),
    'rank_ups', coalesce((select jsonb_agg(x) from (select payload ->> 'actor_name' as username, payload ->> 'tier' as tier from public.feed_events
        where type = 'rank_up' and created_at >= v_from and created_at < v_to order by created_at desc limit 5) x), '[]'),
    'goal', (select jsonb_build_object('target', target, 'progress', public.group_goal_progress(v_week)) from public.group_goals where week_start = v_week)
  );
end;
$$;

-- 📊 SPEC §30 Stats: per-player aggregates since p_since (awards, first-try rates, vs the world).
-- Others' submissions stay unreadable: only counts leave this function, never code.
create or replace function public.get_group_stats(p_since timestamptz)
returns jsonb language sql stable security definer set search_path = '' as $$
  with members as (
    select id from public.profiles where username is not null and (id = auth.uid() or (is_member and public.can_view_board()))  -- §25, §34
  ),
  sub as materialized (
    select s.user_id, s.problem_id, s.language, s.passed, s.code_length, s.created_at
    from public.submissions s join members m on m.id = s.user_id where s.context <> 'arena'
  ),
  -- each player's very first submit on each problem (did it pass first try?)
  firsts as materialized (
    select distinct on (user_id, problem_id) user_id, problem_id, passed, created_at from sub order by user_id, problem_id, created_at
  ),
  win_solves as materialized (
    select s.user_id, s.problem_id, s.first_ac_at from public.solves s join members m on m.id = s.user_id where s.first_ac_at >= p_since
  ),
  grind as (
    select w.user_id, w.problem_id,
           (select count(*) from sub x where x.user_id = w.user_id and x.problem_id = w.problem_id and not x.passed and x.created_at < w.first_ac_at)::int as fails
    from win_solves w
  ),
  speed as (
    select w.user_id, w.problem_id, extract(epoch from w.first_ac_at - o.opened_at)::int as secs
    from win_solves w join public.problem_opens o on o.user_id = w.user_id and o.problem_id = w.problem_id
    where o.opened_at <= w.first_ac_at
  ),
  golf as materialized (
    select user_id, problem_id, min(code_length) as len from sub where passed and created_at >= p_since group by 1, 2
  ),
  -- shortest passing code on a problem at least two players solved
  golf_win as (
    select distinct on (problem_id) problem_id, user_id from golf g
    where (select count(*) from golf h where h.problem_id = g.problem_id) >= 2
    order by problem_id, len, user_id
  )
  select jsonb_build_object(
    'users', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'solves', (select count(*) from win_solves w where w.user_id = m.id),
        'mp_gain', coalesce((select sum(delta) from public.mp_events e where e.user_id = m.id and e.delta > 0 and e.created_at >= p_since), 0),
        'tried', (select count(*) from firsts f where f.user_id = m.id and f.created_at >= p_since),
        'first_try', (select count(*) from firsts f where f.user_id = m.id and f.created_at >= p_since and f.passed),
        'night', (select count(*) from win_solves w where w.user_id = m.id and extract(hour from w.first_ac_at at time zone 'Australia/Darwin') < 5),
        'early', (select count(*) from win_solves w where w.user_id = m.id and extract(hour from w.first_ac_at at time zone 'Australia/Darwin') between 5 and 7),
        'fastest', (select jsonb_build_object('secs', secs, 'problem', problem_id) from speed s where s.user_id = m.id order by secs limit 1),
        'grind', (select jsonb_build_object('fails', fails, 'problem', problem_id) from grind g where g.user_id = m.id and fails > 0 order by fails desc, problem_id limit 1),
        'py', (select count(*) from sub where user_id = m.id and passed and language = 'python' and created_at >= p_since),
        'js', (select count(*) from sub where user_id = m.id and passed and language = 'javascript' and created_at >= p_since),
        'golf', (select count(*) from golf_win g where g.user_id = m.id),
        'last_ac', (select max(first_ac_at) from public.solves s where s.user_id = m.id)
      )) from members m), '[]'::jsonb),
    'group', jsonb_build_object(
      'busiest', (select jsonb_build_object('day', d, 'n', n) from (
          select (first_ac_at at time zone 'Australia/Darwin')::date as d, count(*) as n from win_solves group by 1 order by 2 desc, 1 desc limit 1) x),
      'popular', (select jsonb_build_object('problem', problem_id, 'n', n) from (
          select problem_id, count(*) as n from win_solves group by 1 order by 2 desc, 1 limit 1) x),
      'feared', (select jsonb_build_object('problem', problem_id, 'rate', rate, 'n', n) from (
          select problem_id, round(avg(passed::int), 3) as rate, count(*) as n from firsts group by 1 having count(*) >= 2 order by 2, 3 desc, 1 limit 1) x)
    ),
    -- all time: player → problem → passed on the first try (the client compares this with LeetCode's acceptance rates)
    'first_tries', coalesce((select jsonb_object_agg(user_id, probs) from (
        select user_id, jsonb_object_agg(problem_id, passed) as probs from firsts group by user_id) x), '{}'::jsonb)
  );
$$;

-- 👀 SPEC §30 Visiting a friend's quest map: their side-quest chests (read-only).
create or replace function public.get_side_quests_of(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(q.id, jsonb_build_object(
      'progress', least(q.need, public.side_quest_progress(p_user, q.kind, q.problem_ids)),
      'claimed', exists (select 1 from public.side_quest_claims c where c.user_id = p_user and c.side_quest_id = q.id))), '{}'::jsonb)
  from public.side_quests q
  where p_user = auth.uid() or (public.is_member(p_user) and public.can_view_board());  -- §25 guests are invisible; §34
$$;

-- ═════════════════════════════════════════════════════════════ 17. Chomp, the host (SPEC §32)
-- 🐊 Chomp answers "@chomp …" messages. The asker's app writes the (rule-based) reply; the server only checks it
-- answers that person's own fresh @chomp message, once. Friends trust, like /roll.
create or replace function public.chomp_reply(p_to bigint, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); m record; v_id bigint;
begin
  perform public.assert_member('talk to Chomp');
  select * into m from public.chat_messages where id = p_to;
  if not found or m.user_id <> v_uid or m.bot is not null or m.deleted or coalesce(m.body, '') !~* '^\s*@chomp\M'
     or m.created_at < now() - interval '2 minutes' then
    raise exception 'Chomp only answers your own fresh @chomp messages';
  end if;
  perform pg_advisory_xact_lock(hashtext('chomp:' || p_to));
  if exists (select 1 from public.chat_messages where reply_to = p_to and bot = 'chomp') then raise exception 'Chomp already answered that'; end if;
  if coalesce(btrim(p_body), '') = '' or char_length(p_body) > 500 then raise exception 'Chomp lost his words'; end if;
  insert into public.chat_messages (room, user_id, body, reply_to, bot) values (m.room, v_uid, p_body, p_to, 'chomp') returning id into v_id;
  return v_id;
end;
$$;

-- Today's quiz: the same question for everyone, cycling through the bank.
create or replace function public.chomp_quiz_for(p_day date)
returns int language sql stable security definer set search_path = '' as $$
  select id from public.chomp_quiz order by id
  offset (((p_day - date '2026-01-01') % greatest((select count(*) from public.chomp_quiz), 1)::int + greatest((select count(*) from public.chomp_quiz), 1)::int)
          % greatest((select count(*) from public.chomp_quiz), 1)::int)
  limit 1;
$$;

-- How many of the crew must solve the Daily for Chomp's dare: 2 or 3, depending on who's been around this week.
create or replace function public.chomp_dare_target()
returns int language sql stable security definer set search_path = '' as $$
  select least(3, greatest(2, (select count(distinct s.user_id)::int from public.submissions s join public.profiles p on p.id = s.user_id
                                where p.is_member and s.created_at > now() - interval '7 days')));
$$;

create or replace function public.chomp_dare_solvers(p_day date)
returns table (user_id uuid, at timestamptz) language sql stable security definer set search_path = '' as $$
  select s.user_id, min(s.created_at) from public.submissions s join public.profiles p on p.id = s.user_id and p.is_member
  where s.passed and s.problem_id = (select problem_id from public.daily_problems where day = p_day)
    and s.created_at >= public.darwin_midnight(p_day) and s.created_at < public.darwin_midnight(p_day) + interval '1 day'
  group by s.user_id;
$$;

-- Everything Chomp's games need today, for the chat. The quiz answer only appears once you've answered.
create or replace function public.chomp_today()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_day date := public.darwin_today();
  q record;
  me record;
begin
  select * into q from public.chomp_quiz where id = public.chomp_quiz_for(v_day);
  select * into me from public.chomp_quiz_answers where day = v_day and user_id = v_uid;
  if not public.can_view() then return null; end if;  -- §34 Chomp's games live in the members' chat
  return jsonb_build_object(
    'day', v_day,
    'quiz', case when q.id is null then null else jsonb_build_object(
      'id', q.id, 'kind', q.kind, 'question', q.question, 'code', q.code, 'lang', q.lang, 'options', q.options,
      'mine', case when me.user_id is null then null else jsonb_build_object('choice', me.choice, 'correct', me.correct) end,
      'answer', case when me.user_id is not null then q.answer end,
      'explain', case when me.user_id is not null then q.explain end,
      'answers', (select count(*) from public.chomp_quiz_answers a join public.profiles p on p.id = a.user_id and p.is_member where a.day = v_day),
      'right', (select count(*) from public.chomp_quiz_answers a join public.profiles p on p.id = a.user_id and p.is_member where a.day = v_day and a.correct),
      'winner', (select p.username from public.chomp_quiz_answers a join public.profiles p on p.id = a.user_id and p.is_member
                 where a.day = v_day and a.correct order by a.created_at limit 1)) end,
    'dare', jsonb_build_object(
      'target', public.chomp_dare_target(),
      'solvers', coalesce((select jsonb_agg(p.username order by d.at) from public.chomp_dare_solvers(v_day) d join public.profiles p on p.id = d.user_id), '[]'::jsonb),
      'claimed', exists (select 1 from public.chomp_dare_claims where day = v_day and user_id = v_uid),
      'coins', 15));
end;
$$;

-- One answer per player per day. First correct answer: +15 coins. Any correct answer: +10 XP.
create or replace function public.answer_chomp_quiz(p_choice int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := public.darwin_today(); q record; v_ok bool; v_first bool := false; v_coins int := 0;
begin
  perform public.assert_member('play Chomp''s quiz');
  select * into q from public.chomp_quiz where id = public.chomp_quiz_for(v_day);
  if not found then raise exception 'No quiz today'; end if;
  if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q.options) then raise exception 'Pick one of the options'; end if;
  perform pg_advisory_xact_lock(hashtext('chomp_quiz:' || v_day));
  v_ok := p_choice = q.answer;
  insert into public.chomp_quiz_answers (day, user_id, choice, correct) values (v_day, v_uid, p_choice, v_ok) on conflict do nothing;
  if not found then raise exception 'You already answered today''s quiz. Back tomorrow!'; end if;
  if v_ok then
    v_first := not exists (select 1 from public.chomp_quiz_answers where day = v_day and correct and user_id <> v_uid);
    if v_first then v_coins := public.award_coins(v_uid, 15, 'chomp_quiz'); end if;
    perform public.award_xp(v_uid, 10, 'chomp_quiz');
  end if;
  return jsonb_build_object('correct', v_ok, 'answer', q.answer, 'explain', q.explain, 'first', v_first, 'coins', v_coins);
end;
$$;

create or replace function public.claim_chomp_dare()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_day date := public.darwin_today(); v_n int;
begin
  perform public.assert_member('take Chomp''s dare');
  if not exists (select 1 from public.chomp_dare_solvers(v_day) where user_id = v_uid) then raise exception 'Solve today''s Daily first!'; end if;
  select count(*) into v_n from public.chomp_dare_solvers(v_day);
  if v_n < public.chomp_dare_target() then raise exception 'Not yet: % of % have solved the Daily', v_n, public.chomp_dare_target(); end if;
  insert into public.chomp_dare_claims (day, user_id) values (v_day, v_uid) on conflict do nothing;
  if not found then raise exception 'Already claimed. Nice one!'; end if;
  return jsonb_build_object('coins', public.award_coins(v_uid, 15, 'chomp_dare'));
end;
$$;

-- ═════════════════════════════════════════════════════════════ 15. permissions
-- ═════════════════════════════════════════════════════════════ 18. Dens (SPEC §33)
-- Starter furniture/styles are everyone's; the rest must be in your wardrobe (bought via buy_cosmetic).
create or replace function public.owns_den_thing(p_user uuid, p_id text)
returns bool language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cosmetics c where c.id = p_id and c.type = 'den'
    and (c.source = 'starter' or exists (select 1 from public.user_cosmetics u where u.user_id = p_user and u.cosmetic_id = p_id)));
$$;

create or replace function public.save_den(p_layout jsonb, p_wall text, p_floor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); e jsonb; v_ids text[] := '{}'; v_clean jsonb := '[]'; v_id text; v_x int; v_y int;
begin
  perform public.assert_member('decorate a den');
  if jsonb_typeof(p_layout) is distinct from 'array' then raise exception 'Bad layout'; end if;
  if jsonb_array_length(p_layout) > 40 then raise exception 'That''s a lot of stuff! Max 40 things in a den.'; end if;
  for e in select * from jsonb_array_elements(p_layout) loop
    v_id := e ->> 'i';
    if v_id is null or v_id = any (v_ids) then raise exception 'Each thing can only go in once'; end if;
    if not exists (select 1 from public.cosmetics where id = v_id and type = 'den' and data ? 'art') then raise exception 'Unknown furniture %', v_id; end if;
    if not public.owns_den_thing(v_uid, v_id) then raise exception 'You don''t own %', v_id; end if;
    begin
      v_x := (e ->> 'x')::int; v_y := (e ->> 'y')::int;
    exception when others then raise exception 'Bad position';
    end;
    if v_x is null or v_y is null or v_x < 0 or v_x > 200 or v_y < 0 or v_y > 120 then raise exception 'Out of the room'; end if;
    v_ids := v_ids || v_id;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object('i', v_id, 'x', v_x, 'y', v_y) || case when (e ->> 'f')::bool then '{"f":true}'::jsonb else '{}'::jsonb end);
  end loop;
  if not public.owns_den_thing(v_uid, 'wall-' || p_wall) then raise exception 'You don''t own that wallpaper'; end if;
  if not public.owns_den_thing(v_uid, 'floor-' || p_floor) then raise exception 'You don''t own that floor'; end if;
  insert into public.dens (user_id, layout, wall, floor, updated_at) values (v_uid, v_clean, p_wall, p_floor, now())
  on conflict (user_id) do update set layout = excluded.layout, wall = excluded.wall, floor = excluded.floor, updated_at = now();
  return jsonb_build_object('saved', jsonb_array_length(v_clean));
end;
$$;

-- A den to look at: yours or a friend's (guests are invisible, like everywhere else). layout null = never decorated.
create or replace function public.get_den(p_username text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'owner', jsonb_build_object('id', p.id, 'username', p.username, 'croc', p.croc, 'equipped', p.equipped, 'mp', p.mp),
    'layout', d.layout, 'wall', coalesce(d.wall, 'wood'), 'floor', coalesce(d.floor, 'planks'), 'updated_at', d.updated_at,
    'likes', (select count(*) from public.den_likes l where l.owner = p.id),
    'liked', exists (select 1 from public.den_likes l where l.owner = p.id and l.user_id = auth.uid()),
    'visitors', coalesce((select jsonb_agg(q.username order by q.created_at desc) from (
        select pr.username, l.created_at from public.den_likes l join public.profiles pr on pr.id = l.user_id
        where l.owner = p.id order by l.created_at desc limit 8) q), '[]'::jsonb))
  from public.profiles p left join public.dens d on d.user_id = p.id
  where lower(p.username) = lower(p_username) and auth.uid() is not null and (p.id = auth.uid() or (p.is_member and public.can_view()));
$$;

-- 🔥 Cosy! Once per friend per den; the owner gets +5 coins and a ping the first time each friend does it.
create or replace function public.like_den(p_owner uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text; v_n int;
begin
  perform public.assert_member('cheer a den');
  if p_owner = v_uid then raise exception 'You can''t cosy your own den 😄'; end if;
  if not exists (select 1 from public.profiles where id = p_owner and is_member) then raise exception 'No such den'; end if;
  insert into public.den_likes (owner, user_id) values (p_owner, v_uid) on conflict do nothing;
  if found then
    select username into v_name from public.profiles where id = v_uid;
    perform public.award_coins(p_owner, 5, 'den_like');
    perform public.notify(p_owner, 'den_like', jsonb_build_object('from', v_name));
  end if;
  select count(*) into v_n from public.den_likes where owner = p_owner;
  return jsonb_build_object('likes', v_n);
end;
$$;

-- ═════════════════════════════════════════════════════════════ 19. Invite-only + admin (SPEC §34)
-- A new account says who they are; the admin gets a ping. Calling again just updates the note.
create or replace function public.request_access(p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_me record; v_note text := left(btrim(coalesce(p_note, '')), 300); a record;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select * into v_me from public.profiles where id = v_uid;
  if v_me.is_guest then raise exception 'Sign up first' using hint = 'guest'; end if;
  if v_me.username is null then raise exception 'Pick a username first'; end if;
  if v_me.access <> 'pending' then raise exception 'Your request was already answered'; end if;
  if char_length(v_note) < 3 then raise exception 'Tell Jason who you are (a few words is fine)'; end if;
  insert into public.access_requests (user_id, note) values (v_uid, v_note)
  on conflict (user_id) do update set note = excluded.note, updated_at = now();
  update public.profiles set access_requested_at = coalesce(access_requested_at, now()) where id = v_uid;
  if v_me.access_requested_at is null then
    for a in select id from public.profiles where is_admin loop
      perform public.notify(a.id, 'access_request', jsonb_build_object('from', v_me.username, 'note', v_note));
    end loop;
  end if;
  return jsonb_build_object('requested_at', coalesce(v_me.access_requested_at, now()));
end;
$$;

-- Everyone with a real account (pending first), with what the admin needs to decide. Guests are just counted.
create or replace function public.admin_users()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'users', coalesce((select jsonb_agg(x order by (x ->> 'access') <> 'pending', x ->> 'access_requested_at' desc nulls last, x ->> 'created_at' desc) from (
      select jsonb_build_object(
        'id', p.id, 'username', p.username, 'avatar_url', p.avatar_url, 'croc', p.croc, 'equipped', p.equipped,
        'email', u.email, 'provider', coalesce(u.raw_app_meta_data ->> 'provider', 'email'),
        'created_at', p.created_at, 'last_sign_in_at', u.last_sign_in_at,
        'access', p.access, 'access_note', (select r.note from public.access_requests r where r.user_id = p.id), 'access_requested_at', p.access_requested_at, 'access_reviewed_at', p.access_reviewed_at,
        'is_admin', p.is_admin, 'mp', p.mp, 'coins', p.coins, 'xp', p.xp, 'streak', p.streak, 'freezes', p.freezes,
        'status', p.status, 'last_active_day', p.last_active_day,
        'solved', (select count(*) from public.solves s where s.user_id = p.id)) as x
      from public.profiles p left join auth.users u on u.id = p.id
      where not p.is_guest) q), '[]'::jsonb),
    'guests', (select count(*) from public.profiles where is_guest),
    'guests_week', (select count(*) from public.profiles where is_guest and created_at >= now() - interval '7 days'));
end;
$$;

-- The navbar badge: how many people are waiting at the gate (admin only; 0 for everyone else).
create or replace function public.admin_pending_count()
returns int language sql stable security definer set search_path = '' as $$
  select case when coalesce((select is_admin from public.profiles where id = auth.uid()), false)
    then (select count(*)::int from public.profiles where access = 'pending' and not is_guest and username is not null) else 0 end;
$$;

-- Approve / reject / ban / back to pending. The person gets a ping either way.
create or replace function public.admin_set_access(p_user uuid, p_access text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  perform public.assert_admin();
  if p_user = auth.uid() then raise exception 'You can''t change your own access'; end if;
  if p_access not in ('pending', 'approved', 'rejected', 'banned') then raise exception 'Unknown access %', p_access; end if;
  select access into v_old from public.profiles where id = p_user and not is_guest;
  if not found then raise exception 'No such account'; end if;
  if v_old = p_access then return; end if;
  update public.profiles set access = p_access, access_reviewed_at = now() where id = p_user;
  if p_access in ('approved', 'rejected', 'banned') then
    perform public.notify(p_user, 'access_' || p_access, '{}');
  end if;
end;
$$;

-- Edit an account: rename, fix the status line, set coins / streak / freezes. (MP has its own audited tool.)
create or replace function public.admin_update_user(p_user uuid, p_username text default null, p_status text default null,
  p_coins int default null, p_streak int default null, p_freezes int default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_name text := lower(btrim(coalesce(p_username, ''))); v_coins int;
begin
  perform public.assert_admin();
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'No such account'; end if;
  if v_name <> '' then
    if v_name !~ '^[a-z0-9_]{3,20}$' then raise exception 'Username must be 3–20 characters: a–z, 0–9 or _'; end if;
    if v_name = 'chomp' or v_name ~ '^guest_' then raise exception 'That name is reserved'; end if;
    if exists (select 1 from public.profiles where username = v_name and id <> p_user) then raise exception 'That username is taken'; end if;
    update public.profiles set username = v_name where id = p_user;
  end if;
  if p_status is not null then
    update public.profiles set status = nullif(left(btrim(p_status), 80), '') where id = p_user;
  end if;
  if p_coins is not null then
    if p_coins < 0 or p_coins > 100000 then raise exception 'Coins must be 0–100000'; end if;
    select coins into v_coins from public.profiles where id = p_user;
    if p_coins <> v_coins then perform public.award_coins(p_user, p_coins - v_coins, 'admin:' || coalesce(nullif(btrim(p_note), ''), 'edit')); end if;
  end if;
  if p_streak is not null then
    if p_streak < 0 or p_streak > 3650 then raise exception 'Streak must be 0–3650'; end if;
    update public.profiles set streak = p_streak, best_streak = greatest(best_streak, p_streak) where id = p_user;
  end if;
  if p_freezes is not null then
    if p_freezes < 0 or p_freezes > 3 then raise exception 'Freezes must be 0–3'; end if;
    update public.profiles set freezes = p_freezes where id = p_user;
  end if;
  return (select jsonb_build_object('username', username, 'coins', coins, 'streak', streak, 'freezes', freezes, 'status', status) from public.profiles where id = p_user);
end;
$$;

-- Remove an account for good (auth user + everything that cascades from the profile). Never the admin.
create or replace function public.admin_delete_user(p_user uuid, p_confirm text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  perform public.assert_admin();
  if p_user = auth.uid() or coalesce((select is_admin from public.profiles where id = p_user), false) then raise exception 'You can''t delete the admin'; end if;
  select coalesce(username, '') into v_name from public.profiles where id = p_user;
  if not found then raise exception 'No such account'; end if;
  if p_confirm is distinct from v_name then raise exception 'Type the username to confirm'; end if;
  delete from auth.users where id = p_user;
  delete from public.profiles where id = p_user;  -- in case the profile outlived its auth user
end;
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

grant execute on function
  public.tier_for(int), public.darwin_week_start(timestamptz), public.darwin_today(timestamptz),
  public.open_problem(text), public.set_username(text), public.hatch_guest(text, text, text), public.discard_guest(), public.set_rival(uuid), public.set_equipped(text, text),
  public.pin_badge(text, bool), public.get_h2h(uuid, uuid), public.ensure_daily(), public.open_mystery_box(),
  public.submit_result(text, text, text, bool, int, int, int, text, uuid),
  public.create_duel(uuid, text, text, uuid), public.respond_duel(uuid, bool), public.finish_duel(uuid),
  public.confirm_wager(uuid), public.get_duel_solutions(uuid), public.use_powerup(uuid, text),
  public.use_hint(text), public.get_unlocked_hint(text), public.buy_powerup(text),
  public.post_bounty(text, int, text, int), public.group_goal_status(),
  public.get_pass_track(), public.claim_pass_reward(int), public.prestige(),
  public.schedule_arena(timestamptz), public.join_arena(uuid), public.leave_arena(uuid), public.tick_arena(uuid),
  public.admin_adjust_mp(uuid, int, text), public.admin_delete_submission(uuid), public.admin_recompute(),
  public.admin_run_job(text),
  public.set_croc(text, text), public.set_critter(text, text, text), public.set_status(text), public.send_chat(text, text, text, bigint), public.delete_chat(bigint),
  public.post_comment(text, text, text), public.delete_comment(bigint), public.hype(uuid, text), public.nudge(uuid),
  public.get_missions(), public.claim_mission(text), public.claim_chest(), public.buy_cosmetic(text),
  public.my_side_quests(), public.claim_side_quest(text),
  public.get_profile_extras(uuid, int), public.get_bugle(date), public.get_group_stats(timestamptz), public.get_side_quests_of(uuid),
  public.chomp_reply(bigint, text), public.chomp_today(), public.answer_chomp_quiz(int), public.claim_chomp_dare(),
  public.save_den(jsonb, text, text), public.get_den(text), public.like_den(uuid),
  public.can_view(), public.can_view_board(),
  public.request_access(text), public.admin_users(), public.admin_pending_count(), public.admin_set_access(uuid, text),
  public.admin_update_user(uuid, text, text, int, int, int, text), public.admin_delete_user(uuid, text)
to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_discord_batch(), public.mark_discord_sent(bigint[]) to service_role;
  end if;
end $$;
