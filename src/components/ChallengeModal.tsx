import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useToasts } from '../hooks/useToasts'
import { Modal } from './ui'
import { btn, input } from './styles'

const DIFFS = ['Easy', 'Medium', 'Hard', 'Random'] as const

/** SPEC §7.1 step 1 + §11.3 wager. */
export function ChallengeModal({ opponentId, opponentName, open, onClose }: { opponentId: string; opponentName: string; open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { push } = useToasts()
  const [diff, setDiff] = useState<(typeof DIFFS)[number]>('Medium')
  const [wager, setWager] = useState('')
  const [busy, setBusy] = useState(false)

  const send = async () => {
    setBusy(true)
    const { data, error } = await supabase.rpc('create_duel', { p_opponent: opponentId, p_difficulty: diff, p_wager: wager || null })
    setBusy(false)
    if (error) return push({ tone: 'error', emoji: '⚔️', title: 'Duel', body: error.message })
    onClose()
    navigate(`/duel/${data as string}`)
  }

  return (
    <Modal open={open} onClose={onClose} title={`⚔️ Challenge ${opponentName}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2">
          {DIFFS.map((d) => (
            <button key={d} onClick={() => setDiff(d)} className={diff === d ? btn.primary : btn.secondary}>
              {d}
            </button>
          ))}
        </div>
        <p className="text-xs text-zinc-500">Easy 15 min · Medium 25 · Hard 40. A problem neither of you has solved. First AC wins; Elo MP transfer.</p>
        <label className="block text-sm">
          <span className="text-zinc-400">🤝 Wager (optional, real-life stakes)</span>
          <input className={`${input} mt-1`} maxLength={140} placeholder="loser buys Maccas" value={wager} onChange={(e) => setWager(e.target.value)} />
        </label>
        <button disabled={busy} onClick={() => void send()} className={`${btn.primary} w-full`}>
          {busy ? 'Sending…' : 'Send challenge'}
        </button>
      </div>
    </Modal>
  )
}
