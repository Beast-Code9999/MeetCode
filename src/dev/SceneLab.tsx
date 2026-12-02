// Dev-only: every critter home under any sky (served at /__scenes in `npm run dev`).
// /__scenes?hour=18.5&weather=storm&season=wet&w=200&h=64
import { SwampScene } from '../components/pixel/SwampScene'
import { skyCaption } from '../lib/skyText'
import { BIOMES, BIOME_BY_SPECIES, type BiomeId } from '../lib/biomes'
import { skyAt, type Weather } from '../lib/sky'
import { urlOverride } from '../lib/skyPrefs'

export default function SceneLab() {
  const q = new URLSearchParams(window.location.search)
  const o = urlOverride(window.location.search)
  const w = Number(q.get('w') ?? 200)
  const h = Number(q.get('h') ?? 64)
  const only = q.get('biome') as BiomeId | null
  const hours = q.get('hours')?.split(',').map(Number)
  const species = Object.entries(BIOME_BY_SPECIES).filter(([, b]) => !only || b === only)
  const sky = skyAt(new Date(), { hour: o.hour, weather: o.weather as Weather | undefined, season: o.season })
  return (
    <main className="space-y-3 bg-zinc-950 p-4" data-ready="1">
      <p className="font-ui text-sm text-zinc-300">{skyCaption(sky)}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {species.flatMap(([sp, b]) => (hours ?? [o.hour ?? sky.hour]).map((hr) => (
          <figure key={`${sp}${hr}`} className="space-y-1">
            <SwampScene className="aspect-[200/64] w-full" w={w} h={h} species={sp} seed={7} hour={hr} weather={o.weather} season={o.season} />
            <figcaption className="font-ui text-xs text-zinc-400">{BIOMES[b].name} · {sp} · {hr.toFixed(1)}h</figcaption>
          </figure>
        )))}
      </div>
    </main>
  )
}
