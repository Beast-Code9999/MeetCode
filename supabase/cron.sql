-- MeetCode scheduled jobs (pg_cron) + Discord delivery (pg_net → Edge Function).
-- Run AFTER schema.sql / functions.sql. Safe to re-run (jobs are upserted by name).
--
-- pg_cron runs in UTC. Darwin is UTC+09:30 with no DST, so Darwin 00:00 = 14:30 UTC the previous day.
--
-- One-time setup for Discord (Dashboard → SQL editor), replacing the placeholders:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'meetcode_project_url');
--   select vault.create_secret('<service-role-key>', 'meetcode_service_key');
-- then deploy the function:  supabase functions deploy discord-notify
-- and set its secrets:       supabase secrets set DISCORD_WEBHOOK_URL=... APP_URL=https://your-app.pages.dev

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Daily problem at Darwin midnight.
select cron.schedule('meetcode-pick-daily',     '30 14 * * *', $$select public.pick_daily(public.darwin_today())$$);
-- Streak freezes / resets at 00:05 Darwin.
select cron.schedule('meetcode-nightly-streaks', '35 14 * * *', $$select public.nightly_streaks()$$);
-- Weekly season + group goal: Monday 00:00 Darwin (= Sunday 14:30 UTC) closes the week that just ended,
-- i.e. exactly at the Sunday 23:59:59 boundary in SPEC §6.
select cron.schedule('meetcode-close-season',   '30 14 * * 0', $$select public.close_season(null)$$);
-- Season Pass: idempotent, so run daily just after Darwin midnight; it only resets on a new month.
select cron.schedule('meetcode-reset-pass',     '31 14 * * *', $$select public.reset_pass()$$);
-- Housekeeping.
select cron.schedule('meetcode-expire-bounties', '*/5 * * * *', $$select public.expire_bounties()$$);
select cron.schedule('meetcode-expire-duels',    '* * * * *',   $$select public.expire_duels()$$);
select cron.schedule('meetcode-tick-arenas',     '* * * * *',   $$select public.tick_all_arenas()$$);
-- §25 guest mode: delete guests nobody has seen for 30 days (03:30 Darwin).
select cron.schedule('meetcode-purge-guests',   '0 18 * * *',  $$select public.purge_stale_guests(30)$$);

-- Discord: once a minute, if anything is queued, poke the Edge Function. Batching >5 events per
-- message happens in the function (SPEC §11.6).
select cron.schedule('meetcode-discord', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'meetcode_project_url') || '/functions/v1/discord-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'meetcode_service_key')),
    body := '{}'::jsonb)
  where exists (select 1 from public.discord_queue where sent_at is null)
    and exists (select 1 from vault.decrypted_secrets where name = 'meetcode_project_url')
$$);
