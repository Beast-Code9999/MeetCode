-- MeetCode server test suite (SPEC §23): fake users simulate solves, streaks, daily + modifiers,
-- duels, bounties, crowns, quests, seasons, the pass, prestige, Battle Royale, admin and guest mode,
-- then assert balances.
--
-- Paste into the Supabase SQL editor after schema.sql, functions.sql and problems_meta.sql.
-- SAFE ON A LIVE DATABASE: everything runs inside a savepoint that is always rolled back
-- (it briefly clears game tables inside that savepoint so results are deterministic).
-- Success = notice "✅ ALL MEETCODE SQL TESTS PASSED". Any failure raises an assertion error.

create or replace function pg_temp.act(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', u::text, true);
$$;
-- now() is frozen inside a transaction, so push a user's submissions back to dodge the 3s rate limit.
create or replace function pg_temp.unthrottle(u uuid) returns void language sql as $$
  update public.submissions set created_at = created_at - interval '10 seconds' where user_id = u;
$$;
create or replace function pg_temp.mp(u uuid) returns int language sql as $$ select mp from public.profiles where id = u $$;
create or replace function pg_temp.coins(u uuid) returns int language sql as $$ select coins from public.profiles where id = u $$;
-- §25: true when a call is refused with the 'guest' hint (the client's cue to offer sign-up).
create or replace function pg_temp.guest_blocked(q text) returns bool language plpgsql as $$
declare h text;
begin
  execute q;
  return false;
exception when others then
  get stacked diagnostics h = pg_exception_hint;
  return h is not distinct from 'guest';
end $$;
-- Run a check as a real signed-in client would (RLS on), then switch back.
create or replace function pg_temp.as_client(u uuid, q text) returns bool language plpgsql as $$
declare ok bool;
begin
  perform pg_temp.act(u);
  perform set_config('role', 'authenticated', true);
  execute 'select (' || q || ')::bool' into ok;
  perform set_config('role', 'postgres', true);
  return ok;
end $$;

do $$
declare
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  u3 uuid := gen_random_uuid();
  g1 uuid := gen_random_uuid();  -- §25 guests
  g2 uuid := gen_random_uuid();
  g3 uuid := gen_random_uuid();
  g4 uuid := gen_random_uuid();
  v_week date := (public.darwin_week_start() at time zone 'Australia/Darwin')::date;
  r jsonb;
  v int;
  v_before int;
  v_before2 int;
  v_duel uuid;
  v_bounty uuid;
  v_arena uuid;
  v_today date := public.darwin_today();
  v_prob text;
  failed bool;
begin
  begin  -- savepoint: always rolled back at the end
    -- ── isolate from any real data
    delete from public.duels; delete from public.bounties; delete from public.crowns; delete from public.solves;
    delete from public.submissions; delete from public.daily_problems; delete from public.feed_events;
    delete from public.mystery_boxes; delete from public.group_goals; delete from public.season_results;
    delete from public.arenas; delete from public.quests_progress; delete from public.mp_events;
    update public.profiles set username = null, rival_id = null;

    insert into auth.users (id, email, raw_user_meta_data) values
      (u1, 't1@meetcode.test', '{}'), (u2, 't2@meetcode.test', '{}'), (u3, 't3@meetcode.test', '{}');
    assert (select count(*) from public.profiles where id in (u1, u2, u3)) = 3, 'trigger creates profiles';
    perform pg_temp.act(u1); perform public.set_username('t_alice');
    perform pg_temp.act(u2); perform public.set_username('t_bob');
    perform pg_temp.act(u3); perform public.set_username('t_carol');

    -- ── §34 invite-only: new accounts wait for the (single) admin
    declare adm uuid := gen_random_uuid(); x jsonb;
    begin
      update public.profiles set is_admin = false where is_admin;
      insert into auth.users (id, email, raw_user_meta_data) values (adm, 'admin@meetcode.test', '{}');
      update public.profiles set is_admin = true, access = 'approved', username = 't_admin' where id = adm;
      failed := false;
      begin update public.profiles set is_admin = true where id = u3; exception when unique_violation then failed := true; end;
      assert failed, 'access: only one admin';
      assert (select access from public.profiles where id = u1) = 'pending', 'access: new accounts start pending';
      perform pg_temp.act(u1);
      failed := false;
      begin perform public.hype(u2, null); exception when others then failed := sqlerrm ~ 'waiting for approval'; end;
      assert failed, 'access: pending accounts can''t do member things';
      failed := false;
      begin perform public.request_access(''); exception when others then failed := true; end;
      assert failed, 'access: a note is required';
      perform public.request_access('Alice from uni, Jason''s mate');
      perform public.request_access('Alice from uni');
      assert (select count(*) from public.notifications where user_id = adm and type = 'access_request') = 1, 'access: admin pinged once';
      failed := false;
      begin perform public.admin_users(); exception when others then failed := true; end;
      assert failed, 'access: admin tools are admin-only';
      perform pg_temp.act(u2);
      assert not exists (select 1 from public.leaderboard where id = u1), 'access: pending accounts are invisible';
      perform pg_temp.act(adm);
      x := public.admin_users();
      assert (x -> 'users' -> 0 ->> 'username') = 't_alice' and (x -> 'users' -> 0 ->> 'access_note') = 'Alice from uni', 'access: requests come first, with the note';
      perform public.admin_set_access(u1, 'approved'); perform public.admin_set_access(u2, 'approved'); perform public.admin_set_access(u3, 'approved');
      assert exists (select 1 from public.notifications where user_id = u1 and type = 'access_approved'), 'access: approval pings the player';
      failed := false;
      begin perform public.admin_set_access(adm, 'banned'); exception when others then failed := true; end;
      assert failed, 'access: the admin can''t lock themselves out';
      perform pg_temp.act(u2);
      assert exists (select 1 from public.leaderboard where id = u1), 'access: approved accounts appear';

      -- ── §34 who may look: members see everything social, guests only the board, the gate sees nothing
      declare pend uuid := gen_random_uuid(); gst uuid := gen_random_uuid();
      begin
        insert into auth.users (id, email, raw_user_meta_data) values (pend, 'pend@meetcode.test', '{}');
        insert into auth.users (id, raw_user_meta_data, is_anonymous) values (gst, '{}', true);
        perform pg_temp.act(pend); perform public.set_username('t_pend'); perform public.request_access('Just a stranger');
        insert into public.chat_messages (room, user_id, body) values ('swamp', u2, 'secret plans');
        insert into public.feed_events (type, actor, payload) values ('badge', u2, '{}');
        insert into public.comments (target_type, target_id, user_id, body) values ('profile', u1::text, u2, 'hi alice');
        -- a member
        assert pg_temp.as_client(u2, 'exists (select 1 from public.chat_messages where body = ''secret plans'')'), 'look: members read the chat';
        assert pg_temp.as_client(u2, 'exists (select 1 from public.comments where body = ''hi alice'')'), 'look: members read guestbooks';
        assert pg_temp.as_client(u2, 'exists (select 1 from public.feed_events where actor = ''' || u2 || ''')'), 'look: members read the feed';
        assert pg_temp.as_client(u2, 'not exists (select 1 from public.profiles where id = ''' || pend || ''')'), 'look: nobody sees accounts at the gate';
        assert pg_temp.as_client(u2, 'not exists (select 1 from public.access_requests where user_id = ''' || pend || ''')'), 'look: join notes are private';
        -- an account waiting at the gate
        assert pg_temp.as_client(pend, '(select count(*) from public.profiles) = 1'), 'look: the gate sees only its own profile';
        assert pg_temp.as_client(pend, '(select count(*) from public.leaderboard) = 1'), 'look: the gate sees only itself on the board';
        assert pg_temp.as_client(pend, 'not exists (select 1 from public.chat_messages) and not exists (select 1 from public.feed_events) and not exists (select 1 from public.comments)'), 'look: the gate reads no chat, feed or comments';
        assert pg_temp.as_client(pend, '(select note from public.access_requests) = ''Just a stranger'''), 'look: you can read your own note';
        assert pg_temp.as_client(pend, 'public.get_profile_extras(''' || u1 || ''') is null and public.get_group_stats(now() - interval ''1 day'') -> ''users'' = (select jsonb_agg(x) from jsonb_array_elements(public.get_group_stats(now() - interval ''1 day'') -> ''users'') x where x ->> ''id'' = ''' || pend || ''')'), 'look: the gate gets no stats on others';
        -- a guest (the public demo): the board, but nothing social
        perform pg_temp.act(gst); perform public.hatch_guest('frog', 'classic', 'Visitor');
        assert pg_temp.as_client(gst, 'exists (select 1 from public.leaderboard where id = ''' || u1 || ''') and exists (select 1 from public.profiles where id = ''' || u1 || ''')'), 'look: guests see the board';
        assert pg_temp.as_client(gst, 'not exists (select 1 from public.chat_messages) and not exists (select 1 from public.feed_events) and not exists (select 1 from public.comments)'), 'look: guests read no chat, feed or comments';
        assert pg_temp.as_client(gst, 'public.get_den(''t_alice'') is null and public.get_bugle(null) is null and public.chomp_today() is null'), 'look: guests get no dens, Bugle or Chomp games';
        assert pg_temp.as_client(gst, 'public.get_den(''' || public.username_of(gst) || ''') is not null'), 'look: guests still have their own den';
        -- nobody points their avatar at an arbitrary URL
        failed := false;
        begin
          perform pg_temp.act(u2); perform set_config('role', 'authenticated', true);
          update public.profiles set avatar_url = 'https://evil.example/pixel.gif' where id = u2;
          perform set_config('role', 'postgres', true);
        exception when insufficient_privilege then failed := true; perform set_config('role', 'postgres', true);
        end;
        assert failed, 'look: avatar links are not client-writable';
        delete from auth.users where id in (pend, gst);
        delete from public.chat_messages where body = 'secret plans';
        delete from public.comments where body = 'hi alice';
      end;
      perform pg_temp.act(adm);
      x := public.admin_update_user(u3, p_username => 't_caz', p_coins => 77, p_streak => 4, p_freezes => 2, p_status => 'hello');
      assert x ->> 'username' = 't_caz' and (x ->> 'coins')::int = 77 and (x ->> 'streak')::int = 4, 'access: admin edits a player';
      perform public.admin_update_user(u3, p_username => 't_carol', p_coins => 0);
      failed := false;
      begin perform public.admin_update_user(u3, p_username => 't_alice'); exception when others then failed := true; end;
      assert failed, 'access: rename can''t steal a handle';
      declare dead uuid := gen_random_uuid();
      begin
        insert into auth.users (id, email, raw_user_meta_data) values (dead, 'spam@meetcode.test', '{}');
        perform pg_temp.act(dead); perform public.set_username('t_spam'); perform pg_temp.act(adm);
        perform public.admin_set_access(dead, 'rejected');
        failed := false;
        begin perform public.admin_delete_user(dead, 'nope'); exception when others then failed := true; end;
        assert failed, 'access: delete needs the username typed';
        perform public.admin_delete_user(dead, 't_spam');
        assert not exists (select 1 from auth.users where id = dead) and not exists (select 1 from public.profiles where id = dead), 'access: delete removes the account';
      end;
      failed := false;
      begin perform public.admin_delete_user(adm, 't_admin'); exception when others then failed := true; end;
      assert failed, 'access: the admin can''t be deleted';
      update public.profiles set username = null where id = adm;  -- off the board so the MP maths below stays 3-player
    end;
    -- Pin today's daily so it can't randomly collide with the problems below.
    insert into public.daily_problems (day, problem_id, modifier) values (v_today, 'fizz-buzz', 'short_king');

    -- ── §3 MP: First Blood + Speed (not Clean) = 20 × 1.75 = 35; coins 5; XP 30
    perform pg_temp.act(u1);
    perform public.open_problem('two-sum');
    r := public.submit_result('two-sum', 'python', 'def two_sum(n,t): pass', false, 3, 6, 1);
    assert (r ->> 'mp_delta')::int = 0, 'failed submit gives 0';
    perform pg_temp.unthrottle(u1);
    r := public.submit_result('two-sum', 'python', 'def two_sum(n,t): return [0,1]', true, 6, 6, 2);
    assert (r ->> 'mp_delta')::int = 35, format('u1 two-sum expected 35, got %s', r);
    assert (r ->> 'coins_delta')::int = 5 and (r ->> 'xp_delta')::int = 30, format('coins/xp %s', r);
    assert (r ->> 'streak')::int = 1, 'first AC starts streak';
    assert (r ->> 'mystery_box_available')::bool, 'first AC of the day unlocks a mystery box';
    assert r -> 'crown' ->> 'status' = 'claimed', 'first AC claims the crown';
    assert pg_temp.mp(u1) = 1035;
    assert exists (select 1 from public.feed_events where type = 'first_blood' and actor = u1), 'first blood feed post';
    assert exists (select 1 from public.badges where user_id = u1 and badge = 'first_blood'), 'First Blood badge';
    perform pg_temp.unthrottle(u1);

    -- re-solve: 0 MP, 25% XP once per day
    r := public.submit_result('two-sum', 'javascript', 'function twoSum(){return [0,1]}', true, 6, 6, 3);
    assert (r ->> 'mp_delta')::int = 0 and (r ->> 'xp_delta')::int = 8, format('re-solve %s', r);
    assert exists (select 1 from public.badges where user_id = u1 and badge = 'polyglot'), 'Polyglot (py + js)';
    perform pg_temp.unthrottle(u1);

    -- u2: Speed + Clean = 30, slower and longer code → no crown steal
    perform pg_temp.act(u2);
    perform public.open_problem('two-sum');
    r := public.submit_result('two-sum', 'javascript', 'function twoSum(nums, target) { /* long */ }', true, 6, 6, 2);
    assert (r ->> 'mp_delta')::int = 30, format('u2 expected 30, got %s', r);
    assert r -> 'crown' = 'null'::jsonb, 'no steal without beating the holder';
    -- rate limit
    failed := false;
    begin perform public.submit_result('fizz-buzz', 'python', 'x', false, 0, 5, 1); exception when others then failed := true; end;
    assert failed, 'rate limit rejects a second submit within 3s';
    perform pg_temp.unthrottle(u2);

    -- ── §8 Daily + modifier: Easy, First Blood + Clean + Daily + Modifier (short) → capped +100% = 40
    perform pg_temp.act(u3);
    r := public.submit_result('fizz-buzz', 'python', 'def fizz_buzz(n):\n    return []', true, 5, 5, 1);
    assert (r ->> 'mp_delta')::int = 40, format('daily capped expected 40, got %s', r);
    assert (r -> 'modifier' ->> 'respected')::bool, 'short_king respected';
    assert (r ->> 'coins_delta')::int = 15 and (r ->> 'xp_delta')::int = 70, format('daily coins/xp %s', r);
    perform pg_temp.unthrottle(u3);

    -- ── §13 crown steal: u3 runtime 1 vs holder 2 (≥10% faster) → +15 / -15
    v_before := pg_temp.mp(u1); v_before2 := pg_temp.mp(u3);
    perform public.open_problem('two-sum');
    r := public.submit_result('two-sum', 'python', 'def two_sum(n,t): return [0,1]', true, 6, 6, 1);
    assert r -> 'crown' ->> 'status' = 'stolen', format('crown steal %s', r);
    assert pg_temp.mp(u1) = v_before - 15, 'holder loses 15';
    assert pg_temp.mp(u3) = v_before2 + (r ->> 'mp_delta')::int + 15, 'thief gains solve MP + 15';
    assert (select holder from public.crowns where problem_id = 'two-sum') = u3;
    assert public.crown_beats(90, 500, 100, 10) and not public.crown_beats(91, 1, 100, 10)
       and public.crown_beats(100, 9, 100, 10) and not public.crown_beats(0, 999, 0, 10) and not public.crown_beats(0, 10, 0, 10),
       'crown_beats rule';
    perform pg_temp.unthrottle(u3);

    -- ── §3.2 Comeback: u1 (1020, after losing the crown) is strictly lowest of 3 → +20%.
    -- palindrome-number: FB + Clean + Comeback = 95% → 39
    assert pg_temp.mp(u1) < pg_temp.mp(u2) and pg_temp.mp(u1) < pg_temp.mp(u3), 'u1 lowest';
    perform pg_temp.act(u1);
    r := public.submit_result('palindrome-number', 'python', 'def is_palindrome(x): ...', true, 7, 7, 1);
    assert (r ->> 'mp_delta')::int = 39, format('comeback expected 39, got %s', r);
    perform pg_temp.unthrottle(u1);
    perform pg_temp.act(u3);  -- top of the table
    r := public.submit_result('valid-anagram', 'python', 'def is_anagram(s,t): ...', true, 5, 5, 1);
    assert not (r -> 'breakdown' @> '[{"key":"comeback"}]'), 'top player gets no comeback';
    perform pg_temp.unthrottle(u3);

    -- ── §5 streaks: 6 → 7 today gives ×1.2, a freeze and a milestone
    update public.profiles set streak = 6, best_streak = 6, last_active_day = v_today - 1, freezes = 0 where id = u1;
    update public.profiles set last_active_day = v_today - 1 where id = u1;
    perform pg_temp.act(u1);
    r := public.submit_result('single-number', 'python', 'def single_number(n): ...', true, 4, 4, 1);
    -- (already active today earlier → reset that so this counts as the first AC of a new day)
    assert (r ->> 'streak')::int in (6, 7), format('streak %s', r);
    perform pg_temp.unthrottle(u1);
    update public.profiles set streak = 6, best_streak = 6, last_active_day = v_today - 1, freezes = 0 where id = u1;
    r := public.submit_result('running-sum', 'python', 'def running_sum(n): ...', true, 5, 5, 1);
    assert (r ->> 'streak')::int = 7, format('streak should be 7: %s', r);
    -- running-sum: FB + Clean = 75% → 20 × 1.75 × 1.2 = 42
    assert (r ->> 'mp_delta')::int = 42, format('streak multiplier expected 42, got %s', r);
    assert (select freezes from public.profiles where id = u1) = 1, 'freeze earned at 7 days';
    assert exists (select 1 from public.badges where user_id = u1 and badge = 'on_fire'), 'On Fire badge';
    assert exists (select 1 from public.feed_events where type = 'streak_milestone' and actor = u1), 'milestone feed';
    perform pg_temp.unthrottle(u1);

    -- freezes bridge missed days
    update public.profiles set streak = 10, last_active_day = v_today - 3, freezes = 2 where id = u2;
    perform pg_temp.act(u2);
    r := public.submit_result('binary-search', 'python', 'def search(n,t): ...', true, 5, 5, 1);
    assert (r ->> 'streak')::int = 11 and (select freezes from public.profiles where id = u2) = 0, format('freeze bridge %s', r);
    perform pg_temp.unthrottle(u2);
    -- nightly job resets a 7+ streak and tells the user privately
    update public.profiles set streak = 8, last_active_day = v_today - 2, freezes = 0 where id = u3;
    perform public.nightly_streaks();
    assert (select streak from public.profiles where id = u3) = 0, 'nightly reset';
    assert exists (select 1 from public.notifications where user_id = u3 and type = 'streak_lost'), 'sad trombone notification';

    -- ── §12 mystery box
    perform pg_temp.act(u1);
    r := public.open_mystery_box();
    assert r ? 'kind', format('box reward %s', r);
    failed := false;
    begin perform public.open_mystery_box(); exception when others then failed := true; end;
    assert failed, 'only one box per day';

    -- ── §10 shop
    perform public.award_coins(u1, 500, 'test');
    v_before := pg_temp.coins(u1);
    perform public.buy_powerup('fog');
    assert pg_temp.coins(u1) = v_before - 40, 'fog costs 40';
    perform public.buy_powerup('hint');
    assert public.use_hint('two-sum') is not null, 'hint revealed';
    assert public.use_hint('two-sum') is not null, 're-viewing a hint is free';
    perform public.grant_powerup(u2, 'shield', 1);

    -- ── §7 duel: u1 challenges u2, shield blocks fog, u1 ACs first → Elo transfer
    v_duel := public.create_duel(u2, 'Easy', 'loser buys Maccas');
    assert exists (select 1 from public.notifications where user_id = u2 and type = 'duel_invite'), 'invite notification';
    perform pg_temp.act(u2);
    r := public.respond_duel(v_duel, true);
    select problem_id into v_prob from public.duels where id = v_duel;
    assert v_prob is not null and not exists (select 1 from public.solves where problem_id = v_prob and user_id in (u1, u2)),
      format('duel problem %s should be unsolved by both', v_prob);
    update public.duels set started_at = now() - interval '1 minute' where id = v_duel;
    perform pg_temp.act(u1);
    r := public.use_powerup(v_duel, 'fog');
    assert (r ->> 'blocked')::bool, 'shield auto-blocks';
    perform pg_temp.act(u2);
    perform public.submit_result(v_prob, 'python', 'def f(): pass', false, 2, 5, 1, 'duel', v_duel);
    perform pg_temp.unthrottle(u2);
    perform pg_temp.act(u1);
    v_before := pg_temp.mp(u1); v_before2 := pg_temp.mp(u2);
    v := public.elo_delta(v_before, v_before2);
    r := public.submit_result(v_prob, 'python', 'def f(): return 1', true, 5, 5, 1, 'duel', v_duel);
    assert r -> 'duel' ->> 'winner' = u1::text, format('duel winner %s', r);
    assert pg_temp.mp(u1) = v_before + (r ->> 'mp_delta')::int + coalesce((r -> 'crown' ->> 'mp')::int, 0) + v,
      format('winner gets solve MP (+ any crown steal) + Elo delta %s: %s', v, r);
    assert pg_temp.mp(u2) = v_before2 - v, 'loser pays Elo delta';
    assert (select status from public.duels where id = v_duel) = 'finished';
    assert jsonb_array_length(public.get_duel_solutions(v_duel)) = 2, 'both solutions revealed';
    perform pg_temp.unthrottle(u1);
    -- wager ledger: both must confirm
    perform public.confirm_wager(v_duel);
    perform pg_temp.act(u2); perform public.confirm_wager(v_duel);
    assert (select wager_paid_by_winner_confirmed and wager_paid_by_loser_confirmed from public.duels where id = v_duel), 'wager settled';
    -- Elo bounds
    assert public.elo_delta(1000, 1000) = 16 and public.elo_delta(2400, 1000) = 5 and public.elo_delta(1000, 2400) = 32, 'elo';

    -- timeout with 0–0 → draw, no MP change
    v_duel := public.create_duel(u3, 'Random', null);
    perform pg_temp.act(u3); perform public.respond_duel(v_duel, true);
    update public.duels set started_at = now() - interval '30 minutes', ends_at = now() - interval '1 minute' where id = v_duel;
    v_before := pg_temp.mp(u3);
    r := public.finish_duel(v_duel);
    assert r ->> 'status' = 'finished' and r -> 'winner' = 'null'::jsonb and pg_temp.mp(u3) = v_before, format('draw %s', r);

    -- ── §9 bounty: u3 stakes 100 on climbing-stairs; u1 claims 120
    v_before := pg_temp.mp(u3);
    v_bounty := public.post_bounty('climbing-stairs', 100, 'go on then', 24);
    assert pg_temp.mp(u3) = v_before - 100, 'stake deducted';
    failed := false;
    begin perform public.post_bounty('climbing-stairs', 5, null, 24); exception when others then failed := true; end;
    assert failed, 'stake below 10 rejected';
    perform pg_temp.act(u1);
    v_before := pg_temp.mp(u1);
    r := public.submit_result('climbing-stairs', 'python', 'def climb_stairs(n): ...', true, 7, 7, 1);
    assert (r -> 'bounties_claimed' -> 0 ->> 'amount')::int = 120, format('bounty claim %s', r);
    assert pg_temp.mp(u1) = v_before + (r ->> 'mp_delta')::int + 120, 'bounty pays stake × 1.2';
    perform pg_temp.unthrottle(u1);
    -- expired bounty refunds; players who solved before posting can't claim
    update public.solves set first_ac_at = now() - interval '1 hour' where problem_id = 'two-sum';  -- frozen now()
    perform pg_temp.act(u3);
    v_bounty := public.post_bounty('two-sum', 50, null, 72);
    perform pg_temp.act(u1);
    r := public.submit_result('two-sum', 'python', 'def two_sum(n,t): return [0,1]', true, 6, 6, 5);
    assert jsonb_array_length(r -> 'bounties_claimed') = 0, 'pre-existing solvers are ineligible';
    perform pg_temp.unthrottle(u1);
    update public.bounties set expires_at = now() - interval '1 second' where id = v_bounty;
    v_before := pg_temp.mp(u3);
    perform public.expire_bounties();
    assert pg_temp.mp(u3) = v_before + 50 and (select status from public.bounties where id = v_bounty) = 'expired', 'refund';

    -- ── §14/§28 quests: clear Twin Rivers' levels, then beat its boss (Hard × 1.5 base)
    insert into public.solves (user_id, problem_id) select u3, unnest(problem_ids) from public.quests where id = 'twin-rivers'
    on conflict do nothing;
    perform pg_temp.act(u3);
    r := public.submit_result('trapping-rain-water', 'python', 'def trap(h): ...', true, 7, 7, 1);
    assert r -> 'breakdown' -> 0 ->> 'value' = '120', format('boss base 120: %s', r);
    assert r -> 'quests_completed' ? 'twin-rivers', format('quest complete %s', r);
    assert exists (select 1 from public.badges where user_id = u3 and badge = 'quest:twin-rivers'), 'quest badge';
    assert not exists (select 1 from public.quests where id = 'arrays-cave'), 'old quests are retired';

    -- ── §28.4 side quests: proven from real submissions, paid once
    perform pg_temp.act(u3);
    failed := false;
    begin perform public.claim_side_quest('binary-billabong:clean'); exception when others then failed := true; end;
    assert failed, 'cannot claim a side quest before doing it';
    insert into public.submissions (user_id, problem_id, language, code, passed, tests_passed, tests_total, code_length, created_at) values
      (u3, 'binary-search', 'python', 'x', true, 6, 6, 1, now() - interval '3 hours'),
      (u3, 'search-2d-matrix', 'python', 'x', false, 1, 6, 1, now() - interval '3 hours'),
      (u3, 'search-2d-matrix', 'python', 'x', true, 6, 6, 1, now() - interval '2 hours'),
      (u3, 'koko-bananas', 'javascript', 'x', true, 6, 6, 1, now() - interval '2 hours');
    assert (public.my_side_quests() -> 'binary-billabong:clean' ->> 'progress')::int = 2, format('first-try count %s', public.my_side_quests() -> 'binary-billabong:clean');
    v_before := pg_temp.coins(u3);
    r := public.claim_side_quest('binary-billabong:clean');
    assert pg_temp.coins(u3) = v_before + (r ->> 'coins')::int and (r ->> 'coins')::int > 0, 'side quest pays coins';
    assert (public.my_side_quests() -> 'binary-billabong:clean' ->> 'claimed')::bool, 'claim recorded';
    failed := false;
    begin perform public.claim_side_quest('binary-billabong:clean'); exception when others then failed := true; end;
    assert failed, 'a side quest pays only once';
    insert into public.submissions (user_id, problem_id, language, code, passed, tests_passed, tests_total, code_length) values
      (u3, 'binary-search', 'javascript', 'x', true, 6, 6, 1);
    assert (public.my_side_quests() -> 'binary-billabong:polyglot' ->> 'progress')::int = 1, 'polyglot counts problems passed in both languages';
    insert into public.problem_opens (user_id, problem_id, opened_at) values (u3, 'task-scheduler', now() - interval '25 minutes'), (u3, 'last-stone-weight', now() - interval '5 minutes')
      on conflict (user_id, problem_id) do update set opened_at = excluded.opened_at;
    insert into public.submissions (user_id, problem_id, language, code, passed, tests_passed, tests_total, code_length) values
      (u3, 'task-scheduler', 'python', 'x', true, 6, 6, 1);
    assert (public.my_side_quests() -> 'heap-mounds:speed' ->> 'progress')::int = 0, 'a 25-minute solve is not a speedrun';
    insert into public.submissions (user_id, problem_id, language, code, passed, tests_passed, tests_total, code_length) values
      (u3, 'last-stone-weight', 'python', 'x', true, 6, 6, 1);
    assert (public.my_side_quests() -> 'heap-mounds:speed' ->> 'progress')::int = 1, 'speedrun within 10 minutes of opening';
    perform public.claim_side_quest('heap-mounds:speed');
    failed := false;
    begin perform public.claim_side_quest('nope'); exception when others then failed := true; end;
    assert failed, 'unknown side quest';
    perform pg_temp.unthrottle(u3);
    perform pg_temp.unthrottle(u3);

    -- ── §17 group goal + §6 season close (current week, for the test)
    r := public.group_goal_status();
    assert (r ->> 'target')::int >= 10 and (r ->> 'progress')::int > 0, format('group goal %s', r);
    v_before := pg_temp.coins((select user_id from public.mp_events where delta > 0 group by user_id order by sum(delta) desc limit 1));
    r := public.close_season((public.darwin_week_start() at time zone 'Australia/Darwin')::date);
    assert (r ->> 'players')::int = 3, format('season %s', r);
    assert (select title from public.profiles p join public.season_results s on s.user_id = p.id
            where s.place = 1 and s.week_start = (r ->> 'week_start')::date) like 'Champion of Week %', 'champion title';
    assert (public.close_season((r ->> 'week_start')::date) ->> 'already_closed')::bool, 'close_season idempotent';
    assert exists (select 1 from public.feed_events where type = 'season_closed'), 'season feed post';

    -- ── §15 season pass
    perform pg_temp.act(u1);
    update public.profiles set xp = 290, pass_level = 2, pass_month = public.current_pass_month() where id = u1;
    perform public.award_xp(u1, 20, 'test');
    assert (select pass_level from public.profiles where id = u1) = 3, 'level up at 300 XP';
    r := public.claim_pass_reward(1);
    assert r ? 'kind', 'claimed level 1';
    failed := false;
    begin perform public.claim_pass_reward(4); exception when others then failed := true; end;
    assert failed, 'cannot claim unreached level';
    assert jsonb_array_length(public.get_pass_track() -> 'rewards') = 30, '30-level track';
    -- month rollover auto-claims unclaimed levels and resets XP
    update public.profiles set pass_month = (public.current_pass_month() - interval '1 month')::date, pass_level = 3, xp = 350 where id = u1;
    perform public.reset_pass();
    assert (select xp from public.profiles where id = u1) = 0, 'xp reset';
    assert (select count(*) from public.pass_claims where user_id = u1 and auto) = 3, 'auto-claimed 3 levels';
    -- equip an owned cosmetic only
    insert into public.user_cosmetics (user_id, cosmetic_id) values (u1, 'theme-neon') on conflict do nothing;
    assert public.set_equipped('editor_theme', 'theme-neon') ->> 'editor_theme' = 'theme-neon', 'equip';
    failed := false;
    begin perform public.set_equipped('editor_theme', 'theme-darwin'); exception when others then failed := true; end;
    assert failed or exists (select 1 from public.user_cosmetics where user_id = u1 and cosmetic_id = 'theme-darwin'), 'cannot equip unowned';

    -- ── §4.1 prestige
    perform public.award_mp(u1, 2500 - pg_temp.mp(u1), 'admin_adjust', null, null);
    assert exists (select 1 from public.feed_events where type = 'rank_up' and actor = u1 and payload ->> 'tier' = 'MeetCode Legend'), 'rank-up feed';
    assert public.prestige() = 1 and pg_temp.mp(u1) = 1000, 'prestige resets to 1000';
    assert exists (select 1 from public.user_cosmetics where user_id = u1 and cosmetic_id = 'prestige-1'), 'prestige frame';
    assert not exists (select 1 from public.notifications where user_id = u1 and type = 'rank_down'
                       and created_at = now() and payload ->> 'mp' = '1000'), 'prestige is not a demotion';

    -- ── §16 battle royale with 3 players
    perform pg_temp.act(u2);
    v_arena := public.schedule_arena(now() + interval '5 minutes');
    perform pg_temp.act(u1); perform public.join_arena(v_arena);
    perform pg_temp.act(u3); perform public.join_arena(v_arena);
    update public.arenas set scheduled_at = now() - interval '1 second' where id = v_arena;
    v_before := pg_temp.mp(u1);
    r := public.tick_arena(v_arena);
    assert r ->> 'status' = 'active' and pg_temp.mp(u1) = v_before - 25, format('arena start %s', r);
    assert (select pot from public.arenas where id = v_arena) = 113, 'pot = 3 × 25 × 1.5';
    -- round 1: u1 + u2 solve, u3 doesn't
    update public.arenas set round_started_at = now() - interval '5 minutes', round_ends_at = now() + interval '5 minutes' where id = v_arena;
    select round_problem_id into v_prob from public.arenas where id = v_arena;
    perform pg_temp.unthrottle(u1); perform pg_temp.unthrottle(u2);
    perform pg_temp.act(u1); perform public.submit_result(v_prob, 'python', 'x', true, 3, 3, 1, 'arena', v_arena);
    perform pg_temp.act(u2); perform public.submit_result(v_prob, 'python', 'x', true, 3, 3, 1, 'arena', v_arena);
    update public.submissions set created_at = now() - interval '1 minute' where context_id = v_arena;
    update public.arenas set round_ends_at = now() - interval '1 second' where id = v_arena;
    r := public.tick_arena(v_arena);
    assert (select eliminated_round from public.arena_players where arena_id = v_arena and user_id = u3) = 1, format('u3 out in r1 %s', r);
    assert (select round from public.arenas where id = v_arena) = 2, 'round 2 started';
    -- round 2: nobody solves → nobody eliminated
    update public.arenas set round_started_at = now() - interval '20 minutes', round_ends_at = now() - interval '1 second' where id = v_arena;
    r := public.tick_arena(v_arena);
    assert (select count(*) from public.arena_players where arena_id = v_arena and eliminated_round is null) = 2, 'nobody out in r2';
    -- round 3: only u1 solves → solo winner takes the pot
    update public.arenas set round_started_at = now() - interval '5 minutes', round_ends_at = now() + interval '5 minutes' where id = v_arena;
    select round_problem_id into v_prob from public.arenas where id = v_arena;
    perform pg_temp.unthrottle(u1);
    perform pg_temp.act(u1);
    v_before := pg_temp.mp(u1);
    r := public.submit_result(v_prob, 'python', 'x', true, 3, 3, 1, 'arena', v_arena);
    update public.submissions set created_at = now() - interval '1 minute' where context_id = v_arena and problem_id = v_prob;
    update public.arenas set round_ends_at = now() - interval '1 second' where id = v_arena;
    perform public.tick_arena(v_arena);
    assert (select status from public.arenas where id = v_arena) = 'finished', 'arena finished';
    assert (select winners from public.arenas where id = v_arena) = array[u1], 'u1 sole survivor';
    assert pg_temp.mp(u1) = v_before + (r ->> 'mp_delta')::int + coalesce((r -> 'crown' ->> 'mp')::int, 0) + 113,
      format('winner takes the pot: %s', r);
    assert exists (select 1 from public.badges where user_id = u1 and badge = 'last_one_standing'), 'Last One Standing';

    -- ── §21 admin
    perform pg_temp.act(u2);
    failed := false;
    begin perform public.admin_adjust_mp(u3, 10, 'nope'); exception when others then failed := true; end;
    assert failed, 'non-admins blocked';
    update public.profiles set is_admin = false where is_admin;  -- §34 one admin at a time
    update public.profiles set is_admin = true where id = u2;
    v_before := pg_temp.mp(u3);
    perform public.admin_adjust_mp(u3, -10, 'test adjust');
    assert pg_temp.mp(u3) = v_before - 10, 'admin adjust';
    assert (public.admin_run_job('pick_daily') ->> 'day')::date = v_today, 'admin can run jobs';

    -- ── tiers + floor
    assert public.tier_for(1099) = 'Hatchling' and public.tier_for(1100) = 'Junior Dev' and public.tier_for(2400) = 'MeetCode Legend';
    v := public.award_mp(u3, -100000, 'admin_adjust', null, null);
    assert pg_temp.mp(u3) = 0 and (select (meta ->> 'clamped')::bool from public.mp_events where user_id = u3 order by id desc limit 1), 'floor 0 + clamp logged';

    -- ── modifier checks (mirror of src/lib/modifiers.ts)
    assert public.check_modifier('no_loops', 'python', 'def f(n):\n    return sum(map(int, n))', 0, null)
       and not public.check_modifier('no_loops', 'python', 'def f(n):\n    for x in n: pass', 0, null)
       and public.check_modifier('no_loops', 'python', '# for while\ndef f(): return 1', 0, null)
       and public.check_modifier('no_loops', 'javascript', 'const forEach = 1 // while', 0, null)
       and public.check_modifier('no_comments', 'javascript', 'let a = 1', 0, null)
       and not public.check_modifier('no_comments', 'python', 'x = 1  # hi', 0, null)
       and public.check_modifier('js_day', 'javascript', '', 0, null) and not public.check_modifier('snake_day', 'javascript', '', 0, null)
       and public.check_modifier('one_shot', 'python', '', 0, null) and not public.check_modifier('one_shot', 'python', '', 1, null)
       and public.check_modifier('speedrun', 'python', '', 0, now() - interval '9 minutes')
       and not public.check_modifier('speedrun', 'python', '', 0, now() - interval '11 minutes')
       and not public.check_modifier('short_king', 'python', repeat(E'x\n', 11), 0, null),
       'modifier checks';

    -- ── discord outbox
    assert (select count(*) from public.discord_queue) > 0, 'events queued for Discord';
    assert jsonb_array_length(public.claim_discord_batch()) > 0, 'batch claim';

    -- ── §24 croc & social layer
    perform pg_temp.act(u1);
    assert public.set_croc('ocean', 'Snappy') ->> 'skin' = 'ocean', 'free skins are free';
    failed := false;
    begin perform public.set_croc('golden', 'Goldie'); exception when others then failed := true; end;
    assert failed, 'premium skins must be owned';
    insert into public.user_cosmetics (user_id, cosmetic_id) values (u1, 'skin-golden');
    assert public.set_croc('golden', 'Goldie') ->> 'name' = 'Goldie', 'owned skin + name';
    -- critters: any species is free, skins carry over, blank name → that species' default
    r := public.set_critter('kooka', 'golden', '');
    assert r ->> 'species' = 'kooka' and r ->> 'name' = 'Kooky' and r ->> 'skin' = 'golden', 'pick a kookaburra';
    assert (select croc ->> 'species' from public.profiles where id = u1) = 'kooka', 'species stored';
    assert public.set_croc('ocean', 'Laughing Larry') ->> 'species' = 'kooka', 'set_croc keeps your species';
    failed := false;
    begin perform public.set_critter('dropbear', 'classic', 'Nope'); exception when others then failed := true; end;
    assert failed, 'unknown critters are rejected';
    failed := false;
    begin perform public.set_critter('roo', 'classic', repeat('x', 17)); exception when others then failed := true; end;
    assert failed, 'critter names are capped';
    assert public.set_status('grinding DP 🌋') = 'grinding DP 🌋', 'status line';

    -- chat, @mentions, rate limit, duel-room privacy
    v := public.send_chat('swamp', 'oi @t_bob, rematch?', null, null);
    assert exists (select 1 from public.notifications where user_id = u2 and type = 'mention'), '@mention notifies';
    perform public.send_chat('swamp', null, 'chomp', null);
    perform public.send_chat('swamp', 'three', null, null);
    perform public.send_chat('swamp', 'four', null, null);
    perform public.send_chat('swamp', 'five', null, null);
    failed := false;
    begin perform public.send_chat('swamp', 'six', null, null); exception when others then failed := true; end;
    assert failed, 'chat rate limit (5 per 10s)';
    failed := false;
    begin perform public.send_chat('duel:' || v_duel::text, 'let me in', null, null); exception when others then failed := true; end;
    assert failed, 'only duellists can talk in a duel room';
    perform public.delete_chat(v);
    assert (select deleted and body is null from public.chat_messages where id = v), 'delete own message';

    -- comments: solutions need you to have solved the problem; guestbooks notify the owner
    perform pg_temp.act(u3);
    failed := false;
    begin
      perform public.post_comment('solution', (select s.id::text from public.submissions s where s.user_id = u2 and s.passed
        and not exists (select 1 from public.solves x where x.user_id = u3 and x.problem_id = s.problem_id) limit 1), 'spoilers pls');
    exception when others then failed := true;
    end;
    assert failed, 'no roasting solutions you have not solved';
    perform public.post_comment('profile', u2::text, 'g''day neighbour 🐊');
    assert exists (select 1 from public.notifications where user_id = u2 and type = 'guestbook'), 'guestbook notifies the owner';
    perform pg_temp.act(u1);
    perform public.post_comment('solution', (select s.id::text from public.submissions s where s.user_id = u2 and s.passed and s.problem_id = 'two-sum' limit 1), 'nice and tidy');
    assert exists (select 1 from public.notifications where user_id = u2 and type = 'comment'), 'solution comment notifies the author';

    -- hype: once per friend per day, +5 XP to the receiver
    v_before := (select xp from public.profiles where id = u2);
    r := public.hype(u2, 'gg');
    assert (r ->> 'xp')::int = 5 and (select xp from public.profiles where id = u2) = v_before + 5, format('hype xp %s', r);
    failed := false;
    begin perform public.hype(u2, 'again'); exception when others then failed := true; end;
    assert failed, 'one hype per friend per day';

    -- nudge: only for friends who haven't coded today; pays both when they solve
    failed := false;
    begin perform public.nudge(u2); exception when others then failed := true; end;
    assert failed, 'cannot nudge someone who already coded today';
    update public.profiles set last_active_day = v_today - 1 where id = u3;
    perform public.nudge(u3);
    v_before := (select xp from public.profiles where id = u1);
    v_before2 := (select xp from public.profiles where id = u3);
    perform pg_temp.unthrottle(u3);
    perform pg_temp.act(u3);
    select m.id into v_prob from public.problems_meta m where not exists (select 1 from public.solves s where s.user_id = u3 and s.problem_id = m.id) order by m.id limit 1;
    r := public.submit_result(v_prob, 'python', 'x', true, 3, 3, 1);
    assert (select xp from public.profiles where id = u1) = v_before + 10, 'nudger gets +10 XP when the nudge works';
    assert (select xp from public.profiles where id = u3) >= v_before2 + 10, 'nudged player gets +10 XP too';
    assert (select paid from public.social_actions where kind = 'nudge' and to_user = u3 limit 1), 'nudge marked paid';
    assert exists (select 1 from public.notifications where user_id = u1 and type = 'nudge_paid'), 'nudger told it worked';

    -- daily missions + chest
    perform pg_temp.act(u1);
    r := public.get_missions();
    assert jsonb_array_length(r -> 'missions') = 3, format('3 missions %s', r);
    assert (select count(distinct m ->> 'kind') from jsonb_array_elements(r -> 'missions') m) >= 2, 'mix of solo + social';
    assert public.mission_progress(u1, 'chat3', v_today) >= 3, 'chat mission counts messages';
    failed := false;
    begin perform public.claim_mission('not_a_mission'); exception when others then failed := true; end;
    assert failed, 'unknown missions cannot be claimed';
    v := 0;
    for r in select m.value from jsonb_array_elements(public.get_missions() -> 'missions') m loop
      if (r ->> 'progress')::int >= (r ->> 'target')::int then
        perform public.claim_mission(r ->> 'key');
        v := v + 1;
      else
        failed := false;
        begin perform public.claim_mission(r ->> 'key'); exception when others then failed := true; end;
        assert failed, 'unfinished missions cannot be claimed';
      end if;
    end loop;
    failed := false;
    begin perform public.claim_chest(); exception when others then failed := true; end;
    assert (v = 3) = (not failed), 'chest opens only after all three missions';

    -- wardrobe
    perform public.award_coins(u1, 500, 'test');
    v_before := pg_temp.coins(u1);
    perform public.buy_cosmetic('hat-party');
    assert pg_temp.coins(u1) = v_before - 60, 'party hat costs 60';
    failed := false;
    begin perform public.buy_cosmetic('hat-party'); exception when others then failed := true; end;
    assert failed, 'cannot buy twice';
    failed := false;
    begin perform public.buy_cosmetic('skin-albino'); exception when others then failed := true; end;
    assert failed, 'pass-only cosmetics are not for sale';
    assert public.set_equipped('croc_hat', 'hat-party') ->> 'croc_hat' = 'hat-party', 'equip a croc hat';

    -- §26 app themes: any critter's colours are free, rank themes unlock by tier, shop themes cost coins
    v := (select mp from public.profiles where id = u1);
    update public.profiles set mp = 1000 where id = u1;
    assert public.set_equipped('app_theme', 'app-spinifex') ->> 'app_theme' = 'app-spinifex', 'critter themes are free for everyone';
    failed := false;
    begin perform public.set_equipped('app_theme', 'app-firefly'); exception when others then failed := sqlerrm like 'Reach Bug Hunter%'; end;
    assert failed, 'Firefly is locked below Bug Hunter (and says so)';
    update public.profiles set mp = 1460 where id = u1;
    assert public.set_equipped('app_theme', 'app-firefly') ->> 'app_theme' = 'app-firefly', 'Firefly unlocks at Bug Hunter';
    failed := false;
    begin perform public.set_equipped('app_theme', 'app-legend-gold'); exception when others then failed := true; end;
    assert failed, 'Legend Gold needs MeetCode Legend';
    failed := false;
    begin perform public.set_equipped('app_theme', 'app-box-jelly'); exception when others then failed := true; end;
    assert failed, 'shop themes must be bought first';
    v_before := pg_temp.coins(u1);
    perform public.buy_cosmetic('app-box-jelly');
    assert pg_temp.coins(u1) = v_before - 150, 'Box Jelly costs 150';
    assert public.set_equipped('app_theme', 'app-box-jelly') ->> 'app_theme' = 'app-box-jelly', 'equip a bought theme';
    failed := false;
    begin perform public.buy_cosmetic('app-firefly'); exception when others then failed := true; end;
    assert failed, 'rank themes are not for sale';
    failed := false;
    begin perform public.set_equipped('app_theme', 'hat-party'); exception when others then failed := true; end;
    assert failed, 'only themes go in the theme slot';
    assert not (public.set_equipped('app_theme', null) ? 'app_theme'), 'clearing the slot follows your critter again';
    update public.profiles set mp = v where id = u1;

    -- profile extras + the Billabong Bugle
    assert jsonb_array_length(public.get_profile_extras(u1) -> 'activity') >= 1, 'activity heatmap';
    assert (public.get_profile_extras(u2) ->> 'hypes_received')::int >= 1, 'hype tally';
    r := public.get_bugle(null);
    assert (r ->> 'solves')::int > 0 and jsonb_array_length(r -> 'top_solvers') > 0, format('bugle %s', left(r::text, 300));

    -- ── §25 guest mode: an anonymous player who plays solo and is invisible to everyone else
    insert into auth.users (id, raw_user_meta_data, is_anonymous) values (g1, '{}', true), (g2, '{}', true);
    assert (select is_guest from public.profiles where id = g1), 'an anonymous sign-in creates a guest profile';
    assert not (select is_guest from public.profiles where id = u1), 'members are not guests';
    perform pg_temp.act(g1);
    assert pg_temp.guest_blocked($q$select public.set_username('sneaky_guest')$q$), 'guests cannot claim a handle';
    r := public.hatch_guest('frog', 'classic', 'Hops');
    assert (select username from public.profiles where id = g1) ~ '^guest_[0-9a-f]{14}$', 'guests get a private placeholder handle';
    assert (select croc ->> 'name' from public.profiles where id = g1) = 'Hops', 'guests hatch a critter';
    perform pg_temp.act(g2); perform public.hatch_guest('roo', 'classic', '');
    perform pg_temp.act(u1);
    failed := false;
    begin perform public.hatch_guest('roo', 'classic', ''); exception when others then failed := true; end;
    assert failed, 'members cannot hatch as a guest';

    -- solo play is real (MP, XP, coins, streak) but takes nothing shared
    select m.id into v_prob from public.problems_meta m
    where m.difficulty = 'Easy' and not exists (select 1 from public.solves s where s.problem_id = m.id) order by m.id limit 1;
    v_before := public.group_goal_progress(v_week);
    perform pg_temp.act(g1);
    perform public.open_problem(v_prob);
    r := public.submit_result(v_prob, 'python', 'x', true, 3, 3, 1);
    assert (r ->> 'guest')::bool, 'submit_result tells the client it was a guest';
    assert (r ->> 'mp_delta')::int > 0 and (r ->> 'coins_delta')::int > 0 and (r ->> 'streak')::int = 1, format('guests earn for real %s', r);
    assert not (r -> 'breakdown') @> '[{"key":"first_blood"}]', format('guests never take First Blood %s', r);
    assert r -> 'crown' = 'null'::jsonb and not exists (select 1 from public.crowns where holder = g1), 'guests never take crowns';
    assert not exists (select 1 from public.feed_events where actor = g1), 'nothing a guest does reaches the feed';
    assert public.group_goal_progress(v_week) = v_before, 'guest solves do not feed the Mega Croc';
    assert (public.group_goal_status() ->> 'mine')::int = 0 and (public.group_goal_status() ->> 'guest')::bool, 'goal card knows you are a guest';
    assert not exists (select 1 from public.badges where user_id = g1 and badge = 'first_blood'), 'no First Blood badge for guests';
    r := public.get_missions();
    assert jsonb_array_length(r -> 'missions') = 3 and (select bool_and(m ->> 'kind' = 'solo') from jsonb_array_elements(r -> 'missions') m),
      format('guests get three solo missions %s', r);
    -- a member solving it afterwards still gets First Blood
    perform pg_temp.act(u2); perform pg_temp.unthrottle(u2);
    r := public.submit_result(v_prob, 'python', 'x', true, 3, 3, 1);
    assert (r -> 'breakdown') @> '[{"key":"first_blood"}]', format('a guest solve does not block First Blood %s', r);
    perform pg_temp.unthrottle(u2);

    -- invisible: nobody else can find a guest (row-level security + the leaderboard view)
    assert pg_temp.as_client(u1, format('not exists (select 1 from public.leaderboard where id = %L)', g1)), 'guests are not on the leaderboard';
    assert pg_temp.as_client(u1, format('not exists (select 1 from public.profiles where id = %L)', g1)), 'guest profiles are hidden';
    assert pg_temp.as_client(u1, format('not exists (select 1 from public.solves where user_id = %L)', g1)), 'guest solves are hidden';
    assert pg_temp.as_client(u1, format('not exists (select 1 from public.mp_events where user_id = %L)', g1)), 'guest MP history is hidden';
    assert pg_temp.as_client(u2, format('not exists (select 1 from public.submissions where user_id = %L)', g1)), 'guest code is hidden, even from solvers';
    assert pg_temp.as_client(u1, format('exists (select 1 from public.leaderboard where id = %L)', u2)), 'members are still visible';
    assert pg_temp.as_client(g1, format('(select is_guest from public.leaderboard where id = %L)', g1)), 'a guest sees their own (flagged) row';
    assert pg_temp.as_client(g1, 'not exists (select 1 from public.leaderboard where is_guest and id <> auth.uid())'), 'but never other guests';
    assert pg_temp.as_client(g1, format('exists (select 1 from public.solves where user_id = %L)', g1)), 'a guest sees their own solves';
    perform pg_temp.act(u1);
    assert public.get_profile_extras(g1) is null, 'guest profile extras are private';
    perform pg_temp.act(g1);
    assert public.get_profile_extras(g1) is not null, 'but the guest sees their own';
    assert public.get_bugle(null) is null, 'guests don''t get the Bugle (§34)';
    perform pg_temp.act(u1);
    assert public.get_bugle(null)::text not like '%guest\_%', 'the Bugle never names a guest';
    perform pg_temp.act(g1);

    -- social & shared actions are members-only, in both directions
    perform pg_temp.act(g1);
    assert pg_temp.guest_blocked($q$select public.send_chat('swamp', 'g''day')$q$), 'guests cannot chat';
    assert pg_temp.guest_blocked(format('select public.hype(%L)', u1)), 'guests cannot hype';
    assert pg_temp.guest_blocked(format('select public.nudge(%L)', u1)), 'guests cannot nudge';
    assert pg_temp.guest_blocked(format('select public.create_duel(%L, %L)', u1, 'Easy')), 'guests cannot duel';
    assert pg_temp.guest_blocked(format('select public.post_bounty(%L, 10)', v_prob)), 'guests cannot post bounties';
    assert pg_temp.guest_blocked(format('select public.post_comment(%L, %L, %L)', 'profile', u1, 'hi')), 'guests cannot comment';
    assert pg_temp.guest_blocked(format('select public.set_rival(%L)', u1)), 'guests cannot pick a rival';
    assert pg_temp.guest_blocked(format('select public.schedule_arena(%L)', now() + interval '1 hour')), 'guests cannot host a Battle Royale';
    failed := false;
    begin
      execute format($q$set local "meetcode.ev" = %L$q$, (select id from public.feed_events limit 1));
      perform set_config('role', 'authenticated', true);
      insert into public.feed_reactions (event_id, user_id, emoji) values (current_setting('meetcode.ev')::bigint, g1, '🔥');
      perform set_config('role', 'postgres', true);
    exception when others then failed := true; perform set_config('role', 'postgres', true);
    end;
    assert failed and exists (select 1 from public.feed_events), 'guests cannot react to the feed (row-level security)';
    perform pg_temp.act(u1);
    failed := false;
    begin perform public.hype(g1); exception when others then failed := sqlerrm = 'No such player'; end;
    assert failed, 'members cannot hype a guest';
    failed := false;
    begin perform public.create_duel(g1, 'Easy'); exception when others then failed := sqlerrm = 'No such player'; end;
    assert failed, 'members cannot duel a guest';
    failed := false;
    begin perform public.set_rival(g1); exception when others then failed := sqlerrm = 'No such player'; end;
    assert failed, 'members cannot pick a guest as their rival';

    -- signing up keeps everything: same user id, now a member who claims a real handle
    v := pg_temp.mp(g1);
    update auth.users set is_anonymous = false, email = 'g1@meetcode.test' where id = g1;
    assert not (select is_guest from public.profiles where id = g1), 'linking GitHub / confirming an email turns a guest into a member';
    assert pg_temp.mp(g1) = v and exists (select 1 from public.solves where user_id = g1) and (select croc ->> 'name' from public.profiles where id = g1) = 'Hops',
      'progress and critter carry over';
    perform pg_temp.act(g1);
    failed := false;
    begin perform public.set_username('guest_impostor'); exception when others then failed := true; end;
    assert failed, 'guest_ handles are reserved';
    assert public.set_username('t_gary') = 't_gary', 'the new member claims a handle';
    assert (select access from public.profiles where id = g1) = 'pending', '§34 a guest who signs up waits for approval';
    assert not pg_temp.as_client(u1, format('exists (select 1 from public.leaderboard where id = %L)', g1)), 'still hidden while pending';
    update public.profiles set access = 'approved' where id = g1;
    assert pg_temp.as_client(u1, format('exists (select 1 from public.leaderboard where id = %L and not is_guest)', g1)), 'and once approved shows on the leaderboard';
    failed := false;
    begin perform public.discard_guest(); exception when others then failed := true; end;
    assert failed, 'members cannot be released like a guest';

    -- leaving guest mode releases the guest; idle guests are purged, active ones kept
    perform pg_temp.act(g2);
    perform public.discard_guest();
    assert not exists (select 1 from auth.users where id = g2) and not exists (select 1 from public.profiles where id = g2), 'discard_guest deletes the guest';
    insert into auth.users (id, raw_user_meta_data, is_anonymous, created_at) values
      (g3, '{}', true, now() - interval '60 days'), (g4, '{}', true, now() - interval '60 days');
    insert into public.submissions (user_id, problem_id, language, code, passed, tests_passed, tests_total, code_length)
    values (g4, v_prob, 'python', 'x', false, 0, 1, 1);
    perform public.purge_stale_guests(30);
    assert not exists (select 1 from auth.users where id = g3), 'idle guests are purged after 30 days';
    assert exists (select 1 from auth.users where id = g4), 'guests who coded recently are kept';
    assert exists (select 1 from auth.users where id = u1) and exists (select 1 from auth.users where id = g1), 'members are never purged';

    -- ── §30 stats: awards inputs, first tries, golf, group facts; guests stay out
    delete from public.solves; delete from public.submissions; delete from public.problem_opens; delete from public.mp_events;
    declare
      y timestamptz := public.darwin_midnight(v_today - 1);  -- yesterday 00:00 Darwin
      s jsonb; a jsonb; b jsonb; g uuid := gen_random_uuid();
    begin
      insert into auth.users (id, raw_user_meta_data, is_anonymous) values (g, '{}', true);
      insert into public.problem_opens (user_id, problem_id, opened_at) values (u1, 'two-sum', y + interval '1 hour 50 minutes');
      insert into public.submissions (user_id, problem_id, language, code, passed, tests_passed, tests_total, code_length, created_at) values
        (u1, 'two-sum', 'python', 'x', false, 1, 3, 120, y + interval '1 hour 55 minutes'),
        (u1, 'two-sum', 'python', 'x', false, 2, 3, 110, y + interval '1 hour 57 minutes'),
        (u1, 'two-sum', 'python', 'x', true, 3, 3, 100, y + interval '2 hours'),           -- 2am: night owl, 10 min, 2 fails first
        (u2, 'two-sum', 'javascript', 'x', true, 3, 3, 60, y + interval '6 hours'),        -- 6am: early croc, first try, shortest
        (g, 'two-sum', 'python', 'x', true, 3, 3, 10, y + interval '6 hours');            -- a guest: invisible
      insert into public.solves (user_id, problem_id, first_ac_at) values
        (u1, 'two-sum', y + interval '2 hours'), (u2, 'two-sum', y + interval '6 hours'), (g, 'two-sum', y + interval '6 hours');
      insert into public.mp_events (user_id, delta, reason, created_at) values (u1, 30, 'solve', y + interval '2 hours'), (u2, 35, 'solve', y + interval '6 hours');
      perform pg_temp.act(u1);
      s := public.get_group_stats(now() - interval '7 days');
      select x into a from jsonb_array_elements(s -> 'users') x where x ->> 'id' = u1::text;
      select x into b from jsonb_array_elements(s -> 'users') x where x ->> 'id' = u2::text;
      assert not exists (select 1 from jsonb_array_elements(s -> 'users') x where x ->> 'id' = g::text), 'stats: guests are not in the group';
      assert (a ->> 'solves')::int = 1 and (a ->> 'mp_gain')::int = 30, 'stats: solves + MP gained';
      assert (a ->> 'night')::int = 1 and (a ->> 'early')::int = 0 and (b ->> 'early')::int = 1, 'stats: night owl / early croc by Darwin hour';
      assert (a ->> 'tried')::int = 1 and (a ->> 'first_try')::int = 0 and (b ->> 'first_try')::int = 1, 'stats: first-try passes';
      assert (a -> 'fastest' ->> 'secs')::int = 600, 'stats: open → AC time';
      assert (a -> 'grind' ->> 'fails')::int = 2 and b -> 'grind' = 'null'::jsonb, 'stats: fails before the first AC';
      assert (a ->> 'py')::int = 1 and (b ->> 'js')::int = 1, 'stats: language split';
      assert (b ->> 'golf')::int = 1 and (a ->> 'golf')::int = 0, 'stats: shortest code on a shared problem (guest ignored)';
      assert (s -> 'group' -> 'popular' ->> 'n')::int = 2 and (s -> 'group' -> 'feared' ->> 'rate')::numeric = 0.5, 'stats: group facts';
      assert (s -> 'first_tries' -> u2::text ->> 'two-sum')::bool and not (s -> 'first_tries' -> u1::text ->> 'two-sum')::bool, 'stats: first tries per problem';
      assert (select count(*) from jsonb_object_keys(public.get_side_quests_of(u2))) = (select count(*) from public.side_quests), 'stats: friend side quests readable';
      assert public.get_side_quests_of(g) = '{}'::jsonb, 'stats: a guest''s chests are invisible';
    end;

    -- ── §33 dens: only owned/starter furniture, unique, in the room; Cosy once per friend (+5 coins to the owner)
    declare d jsonb; c0 int;
    begin
      perform pg_temp.act(u1);
      perform public.save_den('[{"i":"den-crate","x":10,"y":90},{"i":"den-poster_hello","x":40,"y":10,"f":true}]', 'wood', 'planks');
      d := public.get_den('t_alice');
      assert jsonb_array_length(d -> 'layout') = 2 and (d -> 'layout' -> 1 ->> 'f')::bool, 'den: starters save (flip kept)';
      failed := false;
      begin perform public.save_den('[{"i":"den-arcade","x":10,"y":60}]', 'wood', 'planks'); exception when others then failed := true; end;
      assert failed, 'den: unowned furniture rejected';
      failed := false;
      begin perform public.save_den('[{"i":"den-crate","x":10,"y":90},{"i":"den-crate","x":50,"y":90}]', 'wood', 'planks'); exception when others then failed := true; end;
      assert failed, 'den: no duplicates';
      failed := false;
      begin perform public.save_den('[{"i":"den-crate","x":999,"y":90}]', 'wood', 'planks'); exception when others then failed := true; end;
      assert failed, 'den: must be inside the room';
      failed := false;
      begin perform public.save_den('[]', 'stars', 'planks'); exception when others then failed := true; end;
      assert failed, 'den: unowned wallpaper rejected';
      update public.profiles set coins = 1000 where id = u1;
      perform public.buy_cosmetic('den-arcade'); perform public.buy_cosmetic('wall-stars');
      perform public.save_den('[{"i":"den-arcade","x":10,"y":60}]', 'stars', 'planks');
      assert (public.get_den('t_alice') ->> 'wall') = 'stars', 'den: bought things can be placed';
      failed := false;
      begin perform public.buy_cosmetic('den-crate'); exception when others then failed := true; end;
      assert failed, 'den: starters are not for sale';
      select coins into c0 from public.profiles where id = u1;
      perform pg_temp.act(u2);
      assert (public.like_den(u1) ->> 'likes')::int = 1, 'den: cosy';
      perform public.like_den(u1);
      assert (select coins from public.profiles where id = u1) = c0 + 5, 'den: owner gets +5 once per friend';
      assert exists (select 1 from public.notifications where user_id = u1 and type = 'den_like'), 'den: owner is pinged';
      assert (public.get_den('t_alice') ->> 'liked')::bool, 'den: liked flag';
      failed := false;
      begin perform public.like_den(u2); exception when others then failed := true; end;
      assert failed, 'den: can''t cosy your own';
      assert (public.get_den('t_bob') -> 'layout') = 'null'::jsonb, 'den: undecorated den has no layout';
    end;

    raise exception 'MEETCODE_TESTS_OK';
  exception when others then
    if sqlerrm = 'MEETCODE_TESTS_OK' then
      raise notice '✅ ALL MEETCODE SQL TESTS PASSED (all changes rolled back)';
    else
      raise;
    end if;
  end;
end $$;
