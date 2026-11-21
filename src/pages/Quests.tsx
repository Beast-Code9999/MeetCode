import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { useAuth } from '../hooks/useAuth'
import { useCrocLook } from '../hooks/useEquipped'
import { useSolves } from '../hooks/useSolves'
import { frame, TONES, type Tone } from '../lib/frame'
import { getProblem, QUESTS } from '../lib/problems'
import { supabase } from '../lib/supabase'
import { CritterAvatar } from '../components/pixel/Croc'
import { Chip, PixelBar, SpeechBubble } from '../components/pixel/kit'
import { PixelIcon } from '../components/pixel/PixelIcon'

const UNIT_TONES: Tone[] = ['croc', 'billabong', 'mango', 'hibiscus', 'violet', 'sunset']
const OFFSETS = [0, 52, 72, 40, -10] // zig-zag like a river path

/** SPEC §14 quests as a learning path: units of 4 problems + a Boss, unlocked in order. */
export default function Quests() {
  const { profile } = useAuth()
  const look = useCrocLook(profile)
  const { mine } = useSolves()
  const navigate = useNavigate()
  const reduce = useReducedMotion()
  const [done, setDone] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!profile) return
    supabase.from('quests_progress').select('quest_id').eq('user_id', profile.id).then(({ data }) => data && setDone(new Set(data.map((d) => d.quest_id))))
  }, [profile, mine.size])

  // The first unfinished node of the first unlocked, unfinished quest = where your croc stands.
  const current = useMemo(() => {
    for (let qi = 0; qi < QUESTS.length; qi++) {
      const q = QUESTS[qi]
      const unlocked = qi === 0 || done.has(QUESTS[qi - 1].id)
      if (!unlocked) return null
      const ids = [...q.problemIds, q.bossId]
      const next = ids.find((id) => !mine.has(id))
      if (next) return next
    }
    return null
  }, [done, mine])

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-3 pb-24 md:pb-6">
      <div className="text-center">
        <h1 className="font-display text-3xl">Quest trail</h1>
        <p className="mt-1 text-sm text-zinc-300">A trek across the Top End. Each region: 4 problems + a 🐉 Boss (base MP ×1.5). Clear it for a badge, 200 XP and 50 🪙.</p>
      </div>
      {QUESTS.map((q, qi) => {
        const unlocked = qi === 0 || done.has(QUESTS[qi - 1].id)
        const complete = done.has(q.id)
        const ids = [...q.problemIds, q.bossId]
        const solvedCount = ids.filter((id) => mine.has(id)).length
        const tone = TONES[UNIT_TONES[qi % UNIT_TONES.length]]
        return (
          <section key={q.id} className={unlocked ? '' : 'opacity-60'}>
            <div className="flex items-center gap-3 p-3" style={frame(unlocked ? tone.face : TONES.stone.face, 3, unlocked ? tone.lip : '#121c16')}>
              <span className={`text-4xl ${unlocked ? '' : 'grayscale'}`}>{unlocked ? q.emoji : '🔒'}</span>
              <div className="min-w-0 flex-1" style={{ color: unlocked ? tone.text : '#e1ecd8' }}>
                <p className="font-ui text-xs font-bold tracking-widest uppercase opacity-80">Unit {qi + 1}</p>
                <h2 className="truncate font-ui text-xl font-bold">{q.name}</h2>
                <p className="font-ui text-xs opacity-80">{complete ? '✓ Conquered' : unlocked ? `${solvedCount}/5 cleared` : `Clear ${QUESTS[qi - 1].name} to unlock`}</p>
              </div>
              {complete && <Chip tone="mango">🏅 Badge</Chip>}
            </div>
            {unlocked && <PixelBar value={solvedCount / 5} tone="croc" height={6} className="mt-1" />}

            <div className="relative mt-4 flex flex-col items-center gap-4 [--zz:0.45] sm:[--zz:1]">
              {ids.map((id, i) => {
                const p = getProblem(id)
                const boss = id === q.bossId
                const solved = mine.has(id)
                const open = unlocked && (boss ? q.problemIds.every((x) => mine.has(x)) : i === 0 || mine.has(ids[i - 1]) || solved)
                const here = id === current
                const size = boss ? 84 : 66
                const nodeTone = solved ? TONES.mango : open ? tone : TONES.stone
                return (
                  <div key={id} className="relative flex items-center" style={{ transform: `translateX(calc(${OFFSETS[i]}px * var(--zz)))` }}>
                    {here && (
                      <motion.div className="absolute -left-24 flex flex-col items-center" animate={reduce ? undefined : { y: [0, -4, 0] }} transition={{ duration: 1.2, repeat: Infinity }}>
                        <SpeechBubble tail="bottom" className="mb-1 text-[11px]">You're here!</SpeechBubble>
                        <CritterAvatar species={look.species} skin={look.skin} hat={look.hat} pose="happy" size={56} bg="transparent" ring="transparent" />
                      </motion.div>
                    )}
                    <motion.button
                      disabled={!open && !solved}
                      onClick={() => navigate(`/problem/${id}`)}
                      whileHover={open || solved ? { scale: 1.08 } : undefined}
                      animate={here && !reduce ? { y: [0, -5, 0] } : undefined}
                      transition={here ? { duration: 0.9, repeat: Infinity } : undefined}
                      className="px-press flex items-center justify-center disabled:cursor-not-allowed"
                      style={{ width: size, height: size, ...frame(nodeTone.face, 3, nodeTone.lip) }}
                      title={p?.title}
                      aria-label={`${p?.title}${solved ? ' (solved)' : open ? '' : ' (locked)'}`}
                    >
                      {solved ? <PixelIcon name="check" size={28} /> : !open ? <PixelIcon name="lock" size={24} /> : boss ? <span className="text-4xl">🐉</span> : <PixelIcon name="star" size={28} />}
                    </motion.button>
                    <span className={`absolute left-full ml-3 w-28 font-ui text-sm leading-tight font-bold sm:w-40 ${open || solved ? 'text-zinc-100' : 'text-zinc-500'}`}>
                      {boss && <span className="block text-[11px] tracking-widest text-hibiscus-300 uppercase">Boss</span>}
                      {p?.title}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </main>
  )
}
