import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { frame, PANEL_DARK, PANEL_RAISED, TONES } from '../lib/frame'
import type { IconName } from '../lib/sprites'
import { usePendingCount } from '../hooks/useAdmin'
import { useAuth } from '../hooks/useAuth'
import { useChatPings, useGuest } from '../hooks/useCtx'
import { Avatar } from './Avatar'
import { CrocAvatar } from './pixel/Croc'
import { LeaveGuestModal } from './LeaveGuestModal'
import { PixelButton } from './pixel/kit'
import { PixelIcon } from './pixel/PixelIcon'

interface Item {
  to: string
  label: string
  icon: IconName
  end?: boolean
}

const PRIMARY: Item[] = [
  { to: '/', label: 'Quests', icon: 'map', end: true },
  { to: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
  { to: '/problems', label: 'Problems', icon: 'puzzle' },
  { to: '/chat', label: 'Chat', icon: 'chat' },
  { to: '/meet', label: 'Meet', icon: 'megaphone' },
]
const MORE: Item[] = [
  { to: '/arena', label: 'Battle Royale', icon: 'colosseum' },
  { to: '/pass', label: 'Season Pass', icon: 'ticket' },
  { to: '/den', label: 'My Den', icon: 'home' },
  { to: '/shop', label: 'Shop & Wardrobe', icon: 'cart' },
  { to: '/bugle', label: 'Billabong Bugle', icon: 'book' },
]

/** unread Swamp Chat messages (SPEC §31) */
function Unread({ to, className = '' }: { to: string; className?: string }) {
  const { unread } = useChatPings()
  if (to !== '/chat' || !unread) return null
  return (
    <span className={`absolute -top-1.5 -right-1.5 min-w-[18px] rounded-full bg-rose-500 px-1 text-center font-ui text-[10px] leading-[18px] font-extrabold text-white ring-2 ring-zinc-950 ${className}`} aria-label={`${unread} unread`}>
      {unread > 9 ? '9+' : unread}
    </span>
  )
}

function NavItem({ item, compact }: { item: Item; compact?: boolean }) {
  return (
    <NavLink to={item.to} end={item.end} className="shrink-0">
      {({ isActive }) => (
        <span
          className={`flex items-center gap-1.5 px-2 py-1 font-ui text-sm font-bold transition ${isActive ? 'text-zinc-950' : 'text-zinc-300 hover:text-white'}`}
          style={isActive ? frame(TONES.croc.face, 1.5) : { border: '2px solid transparent', borderRadius: 9 }}
        >
          <span className="relative"><PixelIcon name={item.icon} size={16} /><Unread to={item.to} /></span>
          {!compact && <span className="hidden xl:inline">{item.label}</span>}
        </span>
      )}
    </NavLink>
  )
}

function Stat({ icon, value, title, cls }: { icon: IconName; value: number | string; title: string; cls: string }) {
  return (
    <span className={`flex items-center gap-1 font-ui text-sm font-bold tabular-nums ${cls}`} title={title}>
      <PixelIcon name={icon} size={16} />
      {value}
    </span>
  )
}

export function Navbar() {
  const { profile, signOut } = useAuth()
  const { isGuest, openSignup } = useGuest()
  const [menu, setMenu] = useState(false)
  const [more, setMore] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const pending = usePendingCount()
  const loc = useLocation()
  const moreActive = MORE.some((m) => loc.pathname.startsWith(m.to))
  return (
    <>
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur" style={{ borderBottom: '3px solid #0b1a0f', boxShadow: '0 3px 0 #22332a' }}>
        <nav className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3">
          <Link to="/" className="mr-1 flex shrink-0 items-center gap-1.5" aria-label="MeetCode home">
            <CrocAvatar size={34} pose="happy" bg="transparent" ring="transparent" />
            <span className="hidden font-arcade text-[13px] leading-none sm:inline">
              <span className="text-zinc-50">MEET</span>
              <span className="text-croc-400">CODE</span>
            </span>
          </Link>
          <div className="no-scrollbar hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex">
            {PRIMARY.map((i) => <NavItem key={i.to} item={i} />)}
            <div className="relative">
              <button
                onClick={() => setMore((m) => !m)}
                className={`flex items-center gap-1 px-2 py-1 font-ui text-sm font-bold ${moreActive ? 'text-zinc-950' : 'text-zinc-300 hover:text-white'}`}
                style={moreActive ? frame(TONES.croc.face, 1.5) : { border: '2px solid transparent', borderRadius: 9 }}
                aria-expanded={more}
              >
                <PixelIcon name="sparkle" size={14} /> More ▾
              </button>
              <AnimatePresence>
                {more && (
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute top-10 left-0 z-50 w-56 p-1" style={frame(PANEL_RAISED, 2, '#050b07')} onClick={() => setMore(false)}>
                    {MORE.map((m) => (
                      <Link key={m.to} to={m.to} className="flex items-center gap-2 px-2 py-2 font-ui text-sm hover:bg-zinc-700">
                        <PixelIcon name={m.icon} size={16} /> {m.label}
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          {profile?.username && (
            <div className="relative ml-auto flex shrink-0 items-center gap-3">
              {isGuest && (
                <PixelButton size="sm" tone="mango" icon="star" onClick={() => openSignup()} title="You're a guest: sign up to keep your progress and join the leaderboard">
                  <span className="hidden sm:inline">Save progress</span>
                  <span className="sm:hidden">Save</span>
                </PixelButton>
              )}
              <Stat icon="fire" value={profile.streak} title={`${profile.streak}-day streak · ${profile.freezes} freezes`} cls={profile.streak ? 'text-sunset-400' : 'text-zinc-500'} />
              <Link to="/shop"><Stat icon="coin" value={profile.coins} title="Coins" cls="text-amber-300" /></Link>
              <Stat icon="gem" value={profile.mp} title="Meet Points" cls="text-billabong-300" />
              <button onClick={() => setMenu((m) => !m)} aria-label="Account menu" aria-expanded={menu} className="relative">
                <Avatar user={profile} size={34} />
                {pending > 0 && <span className="absolute -top-1 -right-1 min-w-[18px] rounded-full bg-amber-400 px-1 text-center font-ui text-[10px] leading-[18px] font-extrabold text-zinc-950 ring-2 ring-zinc-950" aria-label={`${pending} waiting for approval`}>{pending}</span>}
              </button>
              <AnimatePresence>
                {menu && (
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute top-11 right-0 z-50 w-48 p-1" style={frame(PANEL_RAISED, 2, '#050b07')} onClick={() => setMenu(false)}>
                    <Link className="flex items-center gap-2 px-2 py-2 font-ui text-sm hover:bg-zinc-700" to={`/profile/${profile.username}`}><PixelIcon name="user" size={14} /> My critter</Link>
                    <Link className="flex items-center gap-2 px-2 py-2 font-ui text-sm hover:bg-zinc-700" to="/settings"><PixelIcon name="hammer" size={14} /> Settings</Link>
                    {profile.is_admin && <Link className="flex items-center gap-2 px-2 py-2 font-ui text-sm hover:bg-zinc-700" to="/admin"><PixelIcon name="shield" size={14} /> Admin{pending > 0 && <span className="ml-auto rounded-full bg-amber-400 px-1.5 text-[10px] font-extrabold text-zinc-950">{pending}</span>}</Link>}
                    {isGuest ? (
                      <>
                        <button onClick={() => openSignup()} className="flex w-full items-center gap-2 px-2 py-2 text-left font-ui text-sm text-amber-300 hover:bg-zinc-700">
                          <PixelIcon name="star" size={14} /> Save my progress
                        </button>
                        <button onClick={() => setLeaving(true)} className="flex w-full items-center gap-2 px-2 py-2 text-left font-ui text-sm text-zinc-400 hover:bg-zinc-700">
                          <PixelIcon name="cross" size={12} /> Leave guest mode
                        </button>
                      </>
                    ) : (
                      <button onClick={() => void signOut()} className="flex w-full items-center gap-2 px-2 py-2 text-left font-ui text-sm text-zinc-400 hover:bg-zinc-700">
                        <PixelIcon name="cross" size={12} /> Sign out
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </nav>
      </header>

      {/* mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around px-1 py-1 md:hidden" style={{ ...frame(PANEL_DARK, 2), borderBottomWidth: 0 }}>
        {[...PRIMARY, { to: '/more', label: 'More', icon: 'sparkle' as IconName }].map((i) =>
          i.to === '/more' ? (
            <button key={i.to} onClick={() => setMore((m) => !m)} className="flex flex-col items-center gap-0.5 px-2 font-ui text-[10px] text-zinc-300">
              <PixelIcon name={i.icon} size={18} />
              {i.label}
            </button>
          ) : (
            <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `flex flex-col items-center gap-0.5 px-2 font-ui text-[10px] ${isActive ? 'text-croc-400' : 'text-zinc-300'}`}>
              <span className="relative"><PixelIcon name={i.icon} size={18} /><Unread to={i.to} /></span>
              {i.label}
            </NavLink>
          ),
        )}
      </nav>
      <AnimatePresence>
        {more && (
          <motion.div className="fixed inset-x-2 bottom-16 z-50 p-2 md:hidden" style={frame(PANEL_RAISED, 2, '#050b07')} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} onClick={() => setMore(false)}>
            {MORE.map((m) => (
              <Link key={m.to} to={m.to} className="flex items-center gap-2 px-2 py-2.5 font-ui hover:bg-zinc-700">
                <PixelIcon name={m.icon} size={18} /> {m.label}
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {isGuest && <LeaveGuestModal open={leaving} onClose={() => setLeaving(false)} />}
    </>
  )
}
