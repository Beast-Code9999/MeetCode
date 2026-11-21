import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useToasts } from '../hooks/useToasts'
import { Modal } from './ui'
import { btn, input } from './styles'

/** SPEC §9: stake 10–200 of your own MP; the house adds 20%. */
export function PostBounty({ problemId, open, onClose, onPosted }: { problemId: string; open: boolean; onClose: () => void; onPosted: () => void }) {
  const { profile, refreshProfile } = useAuth()
  const { push } = useToasts()
  const [stake, setStake] = useState(50)
  const [hours, setHours] = useState(24)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const post = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('post_bounty', { p_problem: problemId, p_stake: stake, p_message: message, p_hours: hours })
    setBusy(false)
    if (error) return push({ tone: 'error', emoji: '💰', title: 'Bounty', body: error.message })
    push({ tone: 'success', emoji: '💰', title: 'Bounty posted!', body: `${stake + Math.round(stake * 0.2)} MP pot` })
    void refreshProfile()
    onPosted()
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title="💰 Post a bounty">
      <div className="space-y-4">
        <label className="block text-sm">
          <span className="text-zinc-400">Stake (from your {profile?.mp} MP)</span>
          <div className="mt-1 flex items-center gap-3">
            <input type="range" min={10} max={200} step={5} value={stake} onChange={(e) => setStake(Number(e.target.value))} className="flex-1 accent-amber-400" />
            <span className="w-14 text-right font-mono font-bold text-amber-300">{stake}</span>
          </div>
          <span className="text-xs text-zinc-500">House adds 20% → pot {stake + Math.round(stake * 0.2)} MP. Refunded if nobody solves it.</span>
        </label>
        <div className="flex gap-2">
          {[24, 72].map((h) => (
            <button key={h} onClick={() => setHours(h)} className={hours === h ? btn.primary : btn.secondary}>
              {h}h
            </button>
          ))}
        </div>
        <input className={input} placeholder="Trash talk (optional)" maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} />
        <button disabled={busy} onClick={() => void post()} className={`${btn.primary} w-full`}>
          {busy ? 'Posting…' : `Stake ${stake} MP`}
        </button>
      </div>
    </Modal>
  )
}
