import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { frame, PANEL, PANEL_DARK, PANEL_RAISED, TONES, type FrameColors, type Tone } from '../../lib/frame'
import type { IconName } from '../../lib/sprites'
import { PixelIcon } from './PixelIcon'

// ───────────────────────────────────────────── cards
interface CardProps {
  title?: ReactNode
  icon?: IconName
  action?: ReactNode
  children: ReactNode
  className?: string
  variant?: 'panel' | 'dark' | 'raised'
  colors?: FrameColors
  bodyClass?: string
}

const SURFACE = { panel: PANEL, dark: PANEL_DARK, raised: PANEL_RAISED }

/** Rounded card with a 3D lip; the title row carries a pixel icon. */
export function PixelCard({ title, icon, action, children, className = '', variant = 'panel', colors, bodyClass = '' }: CardProps) {
  return (
    <section className={`relative ${className}`} style={frame(colors ?? SURFACE[variant], 3, '#060d09')}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
          {title && (
            <h2 className="flex min-w-0 items-center gap-2 font-ui text-[17px] leading-tight font-extrabold tracking-tight text-zinc-50">
              {icon && <PixelIcon name={icon} size={20} />}
              <span className="truncate">{title}</span>
            </h2>
          )}
          {action}
        </header>
      )}
      <div className={`px-3.5 pb-3.5 ${title || action ? '' : 'pt-3.5'} ${bodyClass}`}>{children}</div>
    </section>
  )
}

/** A recessed well (lists, code, stats). */
export function Well({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={className} style={{ ...frame(PANEL_DARK, 2), ...style }}>
      {children}
    </div>
  )
}

// ───────────────────────────────────────────── buttons
type Size = 'sm' | 'md' | 'lg'
const SIZES: Record<Size, { unit: number; cls: string }> = {
  sm: { unit: 2, cls: 'px-3 py-1 text-xs min-h-8' },
  md: { unit: 3, cls: 'px-4 py-2 text-sm min-h-10' },
  lg: { unit: 3, cls: 'px-6 py-3 text-base min-h-12' },
}

interface BtnProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  tone?: Tone
  size?: Size
  icon?: IconName
  to?: string
  children?: ReactNode
  block?: boolean
}

/** Chunky 3D button (Duolingo-style lip; sinks when pressed). Pass `to` for a link. */
export function PixelButton({ tone = 'croc', size = 'md', icon, to, children, block, className = '', style, ...rest }: BtnProps) {
  const t = TONES[tone]
  const s = SIZES[size]
  const st: CSSProperties = { ...frame({ ...t.face, edge: t.lip }, s.unit, t.lip, size === 'sm' ? 10 : 14), color: t.text, ...style }
  const cls = `px-press inline-flex select-none items-center justify-center gap-1.5 font-ui font-extrabold uppercase tracking-wider leading-none ${s.cls} ${block ? 'w-full' : ''} ${className}`
  const body = (
    <>
      {icon && <PixelIcon name={icon} size={size === 'lg' ? 20 : size === 'sm' ? 12 : 16} />}
      {children}
    </>
  )
  if (to) {
    return (
      <Link to={to} className={cls} style={st}>
        {body}
      </Link>
    )
  }
  return (
    <button type="button" className={cls} style={st} {...rest}>
      {body}
    </button>
  )
}

// ───────────────────────────────────────────── bars
const BAR_FILL: Record<string, [string, string]> = {
  croc: ['var(--color-croc-400, #86dc4c)', 'var(--color-croc-600, #43a01f)'],
  mango: ['#ffe08a', '#f5a623'],
  sunset: ['#ffb98a', '#ff6b2c'],
  hibiscus: ['#ff9cc6', '#f0468a'],
  billabong: ['#7ff0e2', '#1d9a8c'],
  violet: ['#bfa0ff', '#7a4ae8'],
  danger: ['#ff7a6e', '#c9332a'],
}

/** Rounded progress bar with a glossy highlight (optionally segmented like an HP bar). value 0..1 */
export function PixelBar({ value, tone = 'croc', segments = 0, height = 14, className = '', label }: { value: number; tone?: keyof typeof BAR_FILL; segments?: number; height?: number; className?: string; label?: ReactNode }) {
  const [hi, lo] = BAR_FILL[tone]
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className={`relative overflow-hidden p-[3px] ${className}`} style={{ ...frame(PANEL_DARK, 2, undefined, 999), height: height + 10 }}>
      <motion.div
        className="relative h-full rounded-full"
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ type: 'spring', stiffness: 90, damping: 18 }}
        style={{
          minWidth: pct > 0 ? height : 0,
          background: lo,
          maskImage: segments ? `repeating-linear-gradient(90deg, #000 0 calc(${100 / segments}% - 3px), transparent calc(${100 / segments}% - 3px) ${100 / segments}%)` : undefined,
        }}
      >
        <span className="absolute inset-x-1.5 top-[3px] h-[30%] rounded-full opacity-80" style={{ background: hi }} />
      </motion.div>
      {label && <span className="absolute inset-0 flex items-center justify-center font-ui text-xs font-extrabold text-white text-outline">{label}</span>}
    </div>
  )
}

// ───────────────────────────────────────────── chips & bubbles
export function Chip({ children, tone = 'stone', className = '' }: { children: ReactNode; tone?: Tone; className?: string }) {
  const t = TONES[tone]
  return (
    <span className={`inline-flex items-center gap-1 px-2 font-ui text-xs leading-5 font-extrabold whitespace-nowrap ${className}`} style={{ ...frame({ ...t.face, edge: t.lip, light: undefined }, 1.5, undefined, 999), color: t.text }}>
      {children}
    </span>
  )
}

/** Speech bubble. `tail` = side the tail points from. */
export function SpeechBubble({ children, tail = 'left', className = '' }: { children: ReactNode; tail?: 'left' | 'bottom' | 'right'; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <div className="px-3 py-2 font-ui text-sm leading-snug font-bold text-zinc-950" style={frame({ edge: '#0b1a0f', fill: '#f4f9ef' }, 2, '#0b1a0f', 14)}>
        {children}
      </div>
      {tail === 'left' && <span className="absolute top-1/2 -left-[7px] h-3 w-3 -translate-y-1/2 rotate-45 border-b-2 border-l-2 border-[#0b1a0f] bg-[#f4f9ef]" />}
      {tail === 'right' && <span className="absolute top-1/2 -right-[7px] h-3 w-3 -translate-y-1/2 rotate-45 border-t-2 border-r-2 border-[#0b1a0f] bg-[#f4f9ef]" />}
      {tail === 'bottom' && <span className="absolute -bottom-[7px] left-6 h-3 w-3 rotate-45 border-r-2 border-b-2 border-[#0b1a0f] bg-[#f4f9ef]" />}
    </div>
  )
}

/** Big arcade-style number/label. */
export function Arcade({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-arcade leading-none ${className}`}>{children}</span>
}

/** Pixel tabs (segmented control). */
export function PixelTabs<T extends string>({ tabs, value, onChange, className = '' }: { tabs: { id: T; label: ReactNode; icon?: IconName }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`no-scrollbar flex gap-1 overflow-x-auto p-1 ${className}`} style={frame(PANEL_DARK, 2, undefined, 14)} role="tablist">
      {tabs.map((t) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border-2 px-3 py-1.5 font-ui text-sm font-extrabold whitespace-nowrap transition ${active ? 'text-zinc-950' : 'border-transparent text-zinc-300 hover:bg-white/5 hover:text-white'}`}
            style={active ? frame({ ...TONES.croc.face, edge: TONES.croc.lip }, 1.5, undefined, 10) : undefined}
          >
            {t.icon && <PixelIcon name={t.icon} size={12} />}
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
