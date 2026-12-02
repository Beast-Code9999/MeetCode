// Human words for the sky ("🌇 Golden hour · Storm · Wet season").
import { BIOMES, type BiomeId } from './biomes'
import type { SkyState } from './sky'

const WX_EMOJI = { clear: '', cloudy: '☁️', rain: '🌧️', storm: '⛈️', rainbow: '🌈', haze: '🌫️' } as const
const WX_NAME = { clear: '', cloudy: 'Cloudy', rain: 'Rain', storm: 'Storm', rainbow: 'Rainbow', haze: 'Smoky haze' } as const
const SEASON_NAME = { dry: 'Dry season', buildup: 'The build-up', wet: 'Wet season' } as const

export function timeEmoji(s: SkyState) {
  if (s.label === 'Night') return '🌙'
  if (s.label === 'First light' || s.label === 'Sunrise') return '🌅'
  if (s.label === 'Golden hour' || s.label === 'Sunset') return '🌇'
  if (s.label === 'Twilight') return '🌆'
  return '☀️'
}

export function skyCaption(s: SkyState, biome?: BiomeId) {
  const wx = WX_NAME[s.weather]
  return `${WX_EMOJI[s.weather] || timeEmoji(s)} ${s.label}${wx ? ` · ${wx}` : ''} · ${SEASON_NAME[s.season]}${biome ? ` · ${BIOMES[biome].name}` : ''}`
}

