import { frame, PANEL_DARK, TONES } from '../../lib/frame'

/** A labelled on/off switch, used across the Settings hub. */
export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="font-ui font-bold">{label}</span>
        <span className="block text-sm text-zinc-300">{hint}</span>
      </span>
      <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="relative h-7 w-12 shrink-0" style={frame(on ? TONES.croc.face : PANEL_DARK, 1.5, undefined, 999)}>
        <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-[3px]'}`} />
      </button>
    </label>
  )
}
