import type { ReactNode } from 'react'
import { skinPalette } from '../lib/skinPalette'
import { AnimatePresence, motion } from 'framer-motion'
import { frame, PANEL_RAISED } from '../lib/frame'
import type { IconName } from '../lib/sprites'
import { CrocAvatar } from './pixel/Croc'
import { PixelCard } from './pixel/kit'
import { Sprite } from './pixel/Sprite'
import { crocPeek } from '../lib/sprites'

export function Card({ title, icon, action, children, className = '' }: { title?: ReactNode; icon?: IconName; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <PixelCard title={title} icon={icon} action={action} className={className}>
      {children}
    </PixelCard>
  )
}

const PEEK = crocPeek('open')

/** Loading: Chomp paddling across the billabong. */
export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 p-8 text-sm text-zinc-400" role="status">
      <div className="relative h-10 w-40 overflow-hidden">
        <div className="absolute bottom-1 h-1 w-full bg-billabong-600/40" />
        <motion.div className="absolute bottom-1" initial={{ x: -60 }} animate={{ x: 170 }} transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}>
          <Sprite grid={PEEK} palette={skinPalette('classic')} scale={2} />
        </motion.div>
      </div>
      <span className="font-ui">{label}</span>
    </div>
  )
}

export function Empty({ emoji, children }: { emoji?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 p-6 text-center text-sm text-zinc-400">
      {emoji ? <p className="text-3xl">{emoji}</p> : <CrocAvatar pose="sleep" size={56} bg="transparent" />}
      <div>{children}</div>
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="p-2 text-sm text-white" style={frame({ edge: '#5a0f12', fill: '#3a1214', light: '#4a1a1c', dark: '#2a0c0e' }, 2)}>
      ⚠️ {children}
    </p>
  )
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/75 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-label={title}
            className="w-full max-w-md p-4"
            style={frame(PANEL_RAISED, 3, '#050b07')}
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            transition={{ type: 'spring', stiffness: 400, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-ui text-xl font-bold">{title}</h2>
              <button onClick={onClose} className="font-ui text-zinc-400 hover:text-white" aria-label="Close">
                ✕
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
