import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useGuest } from '../hooks/useCtx'
import { PixelButton } from './pixel/kit'
import { Modal } from './ui'

/** SPEC §25: a guest can't log back in, so "sign out" really means "release my critter". */
export function LeaveGuestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { leaveGuest } = useAuth()
  const { openSignup } = useGuest()
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title="Leave guest mode?">
      <p className="text-sm text-zinc-300">
        Guests can't log back in, so leaving <b className="text-white">deletes your critter and all its progress</b>. Save it first and you can come back any time, on any device.
      </p>
      <div className="mt-4 flex flex-col gap-2">
        <PixelButton tone="mango" icon="star" onClick={() => { onClose(); openSignup() }}>Save my progress instead</PixelButton>
        <PixelButton tone="danger" disabled={busy} onClick={() => { setBusy(true); void leaveGuest() }}>{busy ? 'Releasing…' : 'Delete it and leave'}</PixelButton>
      </div>
    </Modal>
  )
}
