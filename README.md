# MeetCode 🐊
Meet, Code, for Fun. A pixel-art competitive coding game for one friend group, hosted by Chomp the croc.
Hatch your own Top End critter (croc, wallaby, kookaburra, frill-neck, frog, barra, mud crab, python or cockatoo),
solve problems to evolve it, duel your mates, race in Meet rooms and trash-talk in Swamp Chat.
Not ready to sign up? **Just let me play (guest)** hatches a critter straight away; guests play solo, stay
invisible to everyone else, and keep every point when they sign up (SPEC §25).
The rules live in [SPEC.md](SPEC.md) (§24 covers the critters, the social layer and the look & feel; §26 the
living sky, critter homes and app themes).

## Run it locally (recommended for testing)
Needs Docker.
1. `npm install`
2. `npx supabase init` (once). In `supabase/config.toml` under `[auth]`, set
   `site_url = "http://localhost:5173"` and `additional_redirect_urls = ["http://localhost:5173"]`
   (edit the existing lines; don't add duplicates).
3. `npx supabase start`
4. Load the game (safe to re-run after every pull; it upgrades in place):
   ```bash
   DB=$(docker ps --format '{{.Names}}' | grep supabase_db)
   for f in schema functions problems_meta cron; do docker exec -i $DB psql -U postgres -q < supabase/$f.sql; done
   ```
5. `.env`: `VITE_SUPABASE_URL=http://127.0.0.1:54321` and `VITE_SUPABASE_ANON_KEY=<anon key from supabase start>`
6. `npm run dev`, open http://localhost:5173, log in with an email magic link and click it in Mailpit
   (http://127.0.0.1:54324). Use a private window with another email to play against yourself, or tap
   **Just let me play (guest)** to try guest mode (`supabase/config.toml` already turns on anonymous sign-ins
   and manual linking; restart with `npx supabase stop && npx supabase start` after pulling).
7. Admin (run jobs by hand): `docker exec $DB psql -U postgres -c "update profiles set is_admin = true where username = '<you>';"`

## Hosted Supabase
Run the same four SQL files in the SQL editor of your project, enable GitHub + Email auth, add your app URLs
to the redirect list and fill `.env`.

Guest mode (SPEC §25) needs two switches in **Authentication → Sign In / Providers**: **Allow anonymous
sign-ins** (the "Just let me play" button) and **Allow manual linking** (so a guest can attach GitHub when they
sign up and keep their progress). Guests who sign up by email get a confirmation link, so that route needs a
working mail setup; GitHub works out of the box. Idle guests are deleted after 30 days by the
`meetcode-purge-guests` job in `cron.sql`.

### Discord (optional)
1. In the SQL editor:
   `select vault.create_secret('https://<project-ref>.supabase.co', 'meetcode_project_url');`
   `select vault.create_secret('<service-role-key>', 'meetcode_service_key');`
2. `supabase functions deploy discord-notify`
3. `supabase secrets set DISCORD_WEBHOOK_URL=<webhook> APP_URL=<your app url>`

### Deploy (Cloudflare Pages)
Build command `npm run build`, output `dist/`, env vars as in `.env`. `public/_redirects` handles SPA routes.

## Commands
| | |
|---|---|
| `npm run dev` / `build` / `lint` | the usual |
| `npm test` | Vitest: ranking rules, Elo, crowns, modifiers, Darwin time, pixel engine, critter art (every hat fits every species), social helpers, guest mode helpers, sky/seasons/weather, critter homes, theme readability |
| `npm run gen:problems` | regenerate `supabase/problems_meta.sql` after editing `problems/` |
| `npm run gen:sfx` | regenerate the 8-bit sounds in `public/sfx/` |
| `npm run seed` | demo players (needs `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`; refuses non-local URLs unless `SEED_ALLOW_REMOTE=1`) |
| `node scripts/sprite-sheet.ts out.png [roo,frog]` | render the cast, hats, skins and icons to a PNG for art review (name critters to see every expression/hat/skin) |

`/__kit` (dev server only) shows the design system and the whole critter cast; `/__scenes` shows every critter
home (try `/__scenes?hour=18.5&weather=storm&season=wet`). `?hour=…&weather=…` works on any page too.

**SQL tests:** run `supabase/tests/game.sql` (SQL editor or psql). It simulates solves, streaks, the daily problem,
duels, bounties, crowns, quests, seasons, the pass, prestige, Battle Royale, admin, chat, comments, hype/nudge,
missions, critters, the wardrobe, app themes and guest mode (invisibility, members-only actions, signing up, clean-up),
then asserts balances. Everything runs inside a savepoint that is always rolled back.

## Adding a problem
1. Add `problems/<id>.json` (schema in CLAUDE.md, plus `topic`). Trees are `{val,left,right}` objects, linked lists
   `{val,next}`; design problems take `(ops, args)` and return each call's result.
2. Add its hint to `problems/hints.json` (hints are revealed server-side only, by the 💡 power-up).
3. Optionally add it to a quest in `problems/quests.json`.
4. `npm run gen:problems`, then re-run `supabase/problems_meta.sql`.
