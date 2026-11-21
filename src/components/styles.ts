// Shared Tailwind class strings (kept out of ui.tsx so Fast Refresh works).
// Square, chunky, with a 3D lip — the class-only cousin of <PixelButton>.
const base = 'px-press inline-flex items-center justify-center gap-1.5 font-ui font-bold uppercase tracking-wide border-[3px] border-[#0b1a0f] px-3 py-1.5 leading-none'
export const btn = {
  primary: `${base} bg-croc-500 text-zinc-950 shadow-[inset_0_3px_0_#86dc4c,0_4px_0_#235713] hover:bg-croc-400`,
  secondary: `${base} bg-zinc-700 text-zinc-50 shadow-[inset_0_3px_0_#4a5f4a,0_4px_0_#121c16] hover:bg-zinc-600`,
  danger: `${base} bg-[#ef4b3f] text-white shadow-[inset_0_3px_0_#ff7a6e,0_4px_0_#8a1c17]`,
  ghost: 'rounded-none px-2 py-1 font-ui text-sm text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-40',
}

export const input = 'w-full border-[3px] border-zinc-700 bg-zinc-950 px-3 py-2 font-sans text-zinc-50 outline-none placeholder:text-zinc-500 focus:border-croc-500'
