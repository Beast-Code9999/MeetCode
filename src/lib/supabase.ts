import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && key)

/** Where we landed, before anything tidies the URL: OAuth / email-link errors come back in it (SPEC §25). */
export const landingUrl = typeof window === 'undefined' ? '' : window.location.href

// Placeholders keep createClient from throwing; App shows a setup screen when unconfigured.
export const supabase = createClient(url || 'http://localhost:54321', key || 'missing-anon-key')
