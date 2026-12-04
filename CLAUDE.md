# MeetCode — competitive coding practice for a friend group

The RANKING SYSTEM is the heart of this app. Every feature should feed into it:
solving problems earns rating, and ranks are visible everywhere. The home page is the
quest map (SPEC §28); the leaderboard is a side panel there and a full page at /leaderboard. Make rank-ups, streaks and duels feel fun and celebratory.

## Stack
- React + Vite + TypeScript, Tailwind CSS, Framer Motion (animations), canvas-confetti
- Monaco editor (`@monaco-editor/react`)
- Code execution in the browser only:
  - Python via Pyodide in a Web Worker; JavaScript in a separate Web Worker
  - 5s timeout per run; terminate + recreate the worker on timeout
- Supabase: auth (GitHub + email magic link, **invite-only**: new accounts wait for the admin, SPEC §34; guest demo via anonymous sign-ins, SPEC §25), Postgres, Realtime (live leaderboard/duels)
- Cloudflare Pages (static build, `dist/`)

## Game systems
ALL ranking/gamification rules (MP formula, tiers, streaks, seasons, duels, bounties, crowns,
coins, power-ups, quests, Season Pass, Battle Royale, badges, data model, server functions,
build phases) live in **SPEC.md**. Read it before working on any feature. Build in the phase
order in SPEC.md §22 and stop after each phase.

## Folder structure
- `src/pages/` — QuestHome (the home page), QuestVisit (a friend's map), Leaderboard, Problems, Problem, Duel, Arena, Pass, Shop, Den, Profile, Settings, Admin, Login, Chat, Meet, Bugle
- `src/components/` — UI (TierBadge, StreakFlame, EvolutionOverlay, Podium, ChatPanel...); `src/components/pixel/` — the kit (Sprite, Critter/CritterAvatar + Chomp mascot, PixelCard/Button/Bar, SwampScene)
- `src/lib/critters.ts` (the 9 playable species), `src/lib/croc.ts` (Chomp), `src/lib/draw.ts`, `src/lib/sprites.ts` — all pixel art (preview: `node scripts/sprite-sheet.ts out.png [roo,frog]`); `src/lib/frame.ts` — rounded "modern pixel" surfaces; `src/lib/sky.ts`, `biomes.ts`, `themes.ts` — the living billabong (SPEC §26)
- `src/runners/` — workers plus runner API (`runPython`, `runJS`); the judge is `harness.py` (Python, also used by the verifier) and `judge.ts` (JS); `src/lib/roadmap.ts` — NeetCode topic order + readiness; `src/lib/questMap.ts` + `src/lib/bugs.ts` + `src/components/quest/` — the quest worlds; `src/lib/codeHelp/` — editor code hints + 📖 Reference data (SPEC §29); `src/lib/stats.ts` + `src/components/stats/` — Stats tab, awards, rivalries, vs the world (SPEC §30); `src/lib/chat.ts` + `src/components/chat/` — the campfire chat, pop-ups, commands (SPEC §31); `src/lib/chomp.ts` + `src/hooks/useChomp.ts` + `chat/ChompGames.tsx` — Chomp the host: posts, @chomp replies, quiz + dare (SPEC §32); `src/lib/den.ts` + `src/components/den/` + `pages/Den.tsx` — dens: furniture art, placement, visits (SPEC §33); `src/lib/prefs.ts` — per-device toggles (put new ones here); `src/components/settings/` — the Settings hub tabs (SPEC §34); `pages/Admin.tsx` + `components/admin/` + `hooks/useAdmin.ts` — invite-only approvals and user editing, one admin only (SPEC §34)
- `src/lib/` — supabase client, ranking helpers (tier from MP, etc.)
- `problems/` — one JSON per problem (schema below)
- `supabase/` — `schema.sql`, `functions.sql` (award_points, duel resolution, weekly reset via pg_cron)

## Problem JSON schema
LeetCode-style, verified by `npm run verify:problems` (SPEC §27). Reference solutions live in `problems/solutions/<id>.py`.
```json
{
  "id": "two-sum", "title": "Two Sum", "difficulty": "Easy", "topic": "arrays-hashing", "order": 4, "core": true,
  "functionName": "two_sum", "params": ["nums", "target"],
  "description": "Markdown statement (own words)...",
  "examples": [{ "test": 0, "explanation": "..." }], "constraints": ["`2 <= nums.length <= 10^4`"],
  "followUp": "...", "pattern": "Hash map of value → index",
  "spec": { "args": ["tree"], "returns": "tree", "inPlace": 0, "kind": "design" }, "compare": "any-order",
  "starterCode": { "python": "def two_sum(nums, target):\n    pass", "javascript": "function twoSum(nums, target) {\n}" },
  "tests": [{ "input": [[2,7,11,15], 9], "expected": [0,1] }]
}
```
`spec` and `compare` are optional. Trees/lists are LeetCode arrays; the judge builds `TreeNode`/`ListNode`.

## Database
Full schema, server functions, RLS and Realtime channels: SPEC.md §20.

## Commands
- `npm run dev` · `npm run build` · `npm run lint`

## Rules
- Never commit `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
- Small functional components plus hooks
- After each feature works, stop and tell me so I can test and commit
