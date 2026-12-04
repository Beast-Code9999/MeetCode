import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useComments, type Comment } from '../hooks/useComments'
import { useGuest } from '../hooks/useCtx'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useNow } from '../hooks/useNow'
import { timeAgo } from '../lib/feed'
import { Avatar } from './Avatar'
import { RichText } from './chat/RichBody'
import { PixelButton } from './pixel/kit'
import { input } from './styles'

interface Props {
  type: Comment['target_type']
  target: string
  placeholder?: string
  /** profile owner (can delete guestbook entries) */
  ownerId?: string
  emptyText?: string
}

export function CommentThread({ type, target, placeholder = 'Add a comment… (@ to mention)', ownerId, emptyText = 'No comments yet.' }: Props) {
  const { profile } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const { byId } = useLeaderboard()
  const { comments, post, remove } = useComments(type, target)
  const now = useNow(30_000)
  const [text, setText] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (text.trim() && (await post(text.trim()))) setText('')
  }
  return (
    <div className="space-y-2">
      {comments?.length === 0 && <p className="text-sm text-zinc-500">{emptyText}</p>}
      {comments?.map((c) => {
        const u = byId.get(c.user_id)
        const canDelete = c.user_id === profile?.id || ownerId === profile?.id || profile?.is_admin
        return (
          <motion.div key={c.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2">
            <Avatar user={u} size={28} />
            <div className="min-w-0 flex-1">
              <p className="text-xs">
                <span className="font-ui font-bold text-zinc-100">{u?.username ?? '…'}</span> <span className="text-zinc-500">{timeAgo(c.created_at, now)}</span>
                {canDelete && <button onClick={() => void remove(c.id)} className="ml-2 text-zinc-500 hover:text-rose-400">delete</button>}
              </p>
              <p className="text-sm break-words whitespace-pre-wrap text-zinc-200"><RichText text={c.body} me={profile?.username} /></p>
            </div>
          </motion.div>
        )
      })}
      {isGuest ? (
        <button onClick={() => openSignup('leave comments')} className="font-ui text-xs font-bold text-violet-300 hover:text-violet-200">
          🔒 Sign up to join the conversation
        </button>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="flex gap-2">
          <input className={`${input} py-1.5 text-sm`} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={placeholder} />
          <PixelButton type="submit" size="sm" disabled={!text.trim()}>Post</PixelButton>
        </form>
      )}
    </div>
  )
}
