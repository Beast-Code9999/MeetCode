// Dev seed (SPEC §23): demo players with varied MP / streaks / coins so the leaderboard looks alive.
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=... npm run seed
// MP goes through award_mp() so mp_events stays consistent. Refuses non-local URLs unless SEED_ALLOW_REMOTE=1.
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (service role, never commit it).')
  process.exit(1)
}
if (!/localhost|127\.0\.0\.1/.test(url) && process.env.SEED_ALLOW_REMOTE !== '1') {
  console.error(`Refusing to seed ${url}. Set SEED_ALLOW_REMOTE=1 if you really mean it.`)
  process.exit(1)
}
const sb = createClient(url, key, { auth: { persistSession: false } })

const DEMO = [
  { username: 'demo_kevin', mp: 1520, streak: 12, coins: 140 },
  { username: 'demo_pedro', mp: 1310, streak: 4, coins: 60 },
  { username: 'demo_ricky', mp: 1780, streak: 31, coins: 220 },
  { username: 'demo_sasha', mp: 1120, streak: 1, coins: 15 },
  { username: 'demo_mia', mp: 2050, streak: 8, coins: 300 },
  { username: 'demo_tom', mp: 980, streak: 0, coins: 5 },
  { username: 'demo_lena', mp: 2420, streak: 57, coins: 410 },
]

const today = new Date(Date.now() + 9.5 * 3600_000).toISOString().slice(0, 10)

for (const d of DEMO) {
  const email = `${d.username}@meetcode.demo`
  let id: string | undefined
  const { data: created, error } = await sb.auth.admin.createUser({ email, password: 'demo-password', email_confirm: true })
  if (error) {
    const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 })
    id = list.users.find((u) => u.email === email)?.id
  } else id = created.user.id
  if (!id) throw new Error(`Could not create ${email}`)

  await sb.from('profiles').update({ username: d.username, streak: d.streak, best_streak: d.streak, last_active_day: d.streak ? today : null, freezes: Math.min(2, Math.floor(d.streak / 7)) }).eq('id', id)
  const { data: p } = await sb.from('profiles').select('mp, coins').eq('id', id).single()
  if (p && p.mp !== d.mp) await sb.rpc('award_mp', { p_user: id, p_delta: d.mp - p.mp, p_reason: 'admin_adjust', p_ref_type: 'seed', p_ref_id: null, p_meta: { seed: true } })
  if (p && p.coins !== d.coins) await sb.rpc('award_coins', { p_user: id, p_delta: d.coins - p.coins, p_reason: 'seed' })
  console.log(`✓ ${d.username.padEnd(12)} ${d.mp} MP  🔥${d.streak}  🪙${d.coins}`)
}
console.log('Seeded. Demo logins: <username>@meetcode.demo / demo-password')
