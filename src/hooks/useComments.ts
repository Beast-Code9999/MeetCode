import { useCallback, useEffect, useState } from 'react'
import { uniqueTopic } from '../lib/realtime'
import { supabase } from '../lib/supabase'
import { useGuest } from './useCtx'
import { useToasts } from './useToasts'

export interface Comment {
  id: number
  target_type: 'feed' | 'solution' | 'profile'
  target_id: string
  user_id: string
  body: string
  created_at: string
}

/** Threads on feed posts, solutions and profile guestbooks (SPEC §24). */
export function useComments(type: Comment['target_type'], target: string | null) {
  const { push } = useToasts()
  const { isGuest, openSignup } = useGuest()
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!target) return
    let cancelled = false
    supabase.from('comments').select('*').eq('target_type', type).eq('target_id', target).order('id').then(({ data }) => {
      if (!cancelled && data) setComments(data as Comment[])
    })
    return () => {
      cancelled = true
    }
  }, [type, target, version])

  useEffect(() => {
    if (!target) return
    const ch = supabase
      .channel(uniqueTopic(`comments:${type}:${target}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: `target_id=eq.${target}` }, () => setVersion((v) => v + 1))
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [type, target])

  const post = useCallback(
    async (body: string) => {
      if (!target) return false
      if (isGuest) {
        openSignup('leave comments')
        return false
      }
      const { error } = await supabase.rpc('post_comment', { p_type: type, p_target: target, p_body: body })
      if (error) push({ tone: 'error', croc: 'wow', title: 'Comment not posted', body: error.message })
      else setVersion((v) => v + 1)
      return !error
    },
    [type, target, push, isGuest, openSignup],
  )

  const remove = useCallback(async (id: number) => {
    await supabase.rpc('delete_comment', { p_id: id })
    setVersion((v) => v + 1)
  }, [])

  return { comments, post, remove }
}

/** Comment counts for many targets at once (feed badges). */
export function useCommentCounts(type: Comment['target_type'], targets: string[], version = 0) {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const key = targets.join(',')
  useEffect(() => {
    if (!key) return
    let cancelled = false
    supabase.from('comments').select('target_id').eq('target_type', type).in('target_id', key.split(',')).then(({ data }) => {
      if (cancelled || !data) return
      const c: Record<string, number> = {}
      for (const r of data) c[r.target_id] = (c[r.target_id] ?? 0) + 1
      setCounts(c)
    })
    return () => {
      cancelled = true
    }
  }, [type, key, version])
  return counts
}
