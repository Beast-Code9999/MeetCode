// SPEC §28.3 Each world on the journey is its own place: ground, trail, props, a landscape feature and ambient life.
import type { PropColours } from './props'

export type Ambient = 'fireflies' | 'bubbles' | 'embers' | 'leaves' | 'stars' | 'dust' | 'clouds' | 'binary' | 'coins' | 'sparkles' | 'waves'
export type Feature = 'river' | 'lava' | 'sea' | 'grid' | 'none'

export interface WorldTheme {
  /** section background, top → bottom */
  bg: [string, string, string]
  trail: string
  feature: Feature
  featureColor: string
  ambient: Ambient
  ambientColor: string
  props: string[]
  colours: PropColours
  /** text on the ground (labels) needs an outline either way; this tints level codes */
  accent: string
}

export const WORLD_THEMES: Record<string, WorldTheme> = {
  'hash-harbour': { bg: ['#1f5a35', '#1a4a2c', '#163f26'], trail: '#efe0b0', feature: 'river', featureColor: '#2a9d8f', ambient: 'fireflies', ambientColor: '#fff27a', props: ['tree', 'bush', 'reeds', 'lantern', 'boat', 'flower', 'tree'], colours: { a: '#3fae4a', b: '#2a7a33', e: '#7fd85c', c: '#6b4a2e', d: '#ff79b6' }, accent: '#ffd23f' },
  'twin-rivers': { bg: ['#125a63', '#0f4a52', '#0d3d44'], trail: '#f4e3c0', feature: 'river', featureColor: '#3fd9c8', ambient: 'bubbles', ambientColor: '#bdf4ff', props: ['palm', 'reeds', 'boat', 'rock', 'coral'], colours: { a: '#3a8a4a', b: '#2a6a38', e: '#6fbf5a', c: '#7a5a3a', d: '#ff8f6b' }, accent: '#7ff0e2' },
  'stack-swamp': { bg: ['#4a3524', '#3d2c1d', '#2e2116'], trail: '#d9c39a', feature: 'river', featureColor: '#5f5a2a', ambient: 'bubbles', ambientColor: '#c9e48a', props: ['mushroom', 'reeds', 'rock', 'lantern', 'mushroom'], colours: { a: '#6a7a3a', b: '#4a5a2a', e: '#9aaa5a', c: '#5a4030', d: '#c96aff', g: '#d4ff7a' }, accent: '#dcb4ff' },
  'window-wetlands': { bg: ['#8a4424', '#7a3a1e', '#5e2b16'], trail: '#ffd9a8', feature: 'none', featureColor: '#000', ambient: 'dust', ambientColor: '#f2b27a', props: ['rock', 'bush', 'gum', 'sign', 'flower'], colours: { a: '#9aa84a', b: '#6e7a30', e: '#c9d27a', c: '#8a3a20', d: '#ffd84a' }, accent: '#ffc596' },
  'binary-billabong': { bg: ['#13234a', '#0c1838', '#0a1430'], trail: '#9fb8ff', feature: 'river', featureColor: '#1d3b7a', ambient: 'stars', ambientColor: '#fffbe0', props: ['tree', 'reeds', 'lantern', 'rock', 'crystal'], colours: { a: '#2a5a6a', b: '#1a3a4a', e: '#4a8a9a', c: '#3a3a5a', d: '#3dffb0', g: '#7affd0' }, accent: '#3dffb0' },
  'linked-lagoon': { bg: ['#11506f', '#0e3f5a', '#0b3248'], trail: '#f6e6c4', feature: 'sea', featureColor: '#1a6a8a', ambient: 'bubbles', ambientColor: '#a6ecff', props: ['palm', 'coral', 'boat', 'island', 'rock'], colours: { a: '#3fae4a', b: '#2a7a33', e: '#8ad86a', c: '#8a6a4a', d: '#ff6f7d' }, accent: '#ffa3a3' },
  'tree-temple': { bg: ['#164a2c', '#103a22', '#0c2e1b'], trail: '#cfc3a0', feature: 'none', featureColor: '#000', ambient: 'leaves', ambientColor: '#8ad86a', props: ['tree', 'pillar', 'totem', 'bush', 'mushroom', 'tree'], colours: { a: '#2f8a3a', b: '#1f6a2a', e: '#5fbf4a', c: '#8a8070', d: '#ffcf4a', g: '#ffe79a' }, accent: '#e6ff9e' },
  'trie-treetops': { bg: ['#5aa8e0', '#3f8fd0', '#2f7ab8'], trail: '#8a5a3a', feature: 'none', featureColor: '#000', ambient: 'clouds', ambientColor: '#ffffff', props: ['tree', 'cloud', 'gum', 'bush', 'tree'], colours: { a: '#3fae4a', b: '#2a7a33', e: '#8ad86a', c: '#7a5a3a', d: '#ffd84a' }, accent: '#fff0a6' },
  'heap-mounds': { bg: ['#7d6a2a', '#6b5a22', '#54461a'], trail: '#fff0c8', feature: 'none', featureColor: '#000', ambient: 'dust', ambientColor: '#ffe9a8', props: ['mound', 'mound', 'bush', 'rock', 'gum'], colours: { a: '#b8a04a', b: '#8a7830', e: '#e0cc7a', c: '#b8743a', d: '#ff9a3a' }, accent: '#ffb3ec' },
  'backtrack-bush': { bg: ['#284a22', '#1f3a1a', '#172d14'], trail: '#e8d39a', feature: 'none', featureColor: '#000', ambient: 'fireflies', ambientColor: '#d8ff7a', props: ['bush', 'bush', 'sign', 'tree', 'flower'], colours: { a: '#3a7a2a', b: '#285a1d', e: '#6aa84a', c: '#6a4a2a', d: '#ffd84a' }, accent: '#b4c5ff' },
  'graph-jungle': { bg: ['#0f3d31', '#0b2f26', '#08231c'], trail: '#a6fff9', feature: 'grid', featureColor: '#3dfff1', ambient: 'fireflies', ambientColor: '#3dfff1', props: ['tree', 'mushroom', 'crystal', 'reeds', 'totem'], colours: { a: '#1f7a4a', b: '#145a35', e: '#3fae6a', c: '#3a4a3a', d: '#3dfff1', g: '#a6fff9' }, accent: '#3dfff1' },
  'pathfinder-plateau': { bg: ['#8a4a22', '#7a3a1a', '#5e2c12'], trail: '#ffe0b0', feature: 'river', featureColor: '#3fb2e8', ambient: 'dust', ambientColor: '#ffcf9a', props: ['rock', 'pillar', 'sign', 'gum', 'crystal'], colours: { a: '#7a8a3a', b: '#5a6a2a', e: '#aab86a', c: '#b8592a', d: '#ffd23f' }, accent: '#ffa6bd' },
  'dp-volcano': { bg: ['#3a1410', '#2a1010', '#1a0a08'], trail: '#ffb48a', feature: 'lava', featureColor: '#ff6a1a', ambient: 'embers', ambientColor: '#ffb14a', props: ['rock', 'crystal', 'pillar', 'totem', 'rock'], colours: { a: '#5a2a1a', b: '#3a1a10', e: '#8a4a2a', c: '#3a2a2a', d: '#ff6a1a', g: '#ffd23f' }, accent: '#ffb48a' },
  'grid-gorge': { bg: ['#33205a', '#2a1a4a', '#1f1338'], trail: '#d4b0ff', feature: 'grid', featureColor: '#a45bff', ambient: 'sparkles', ambientColor: '#e0c8ff', props: ['crystal', 'crystal', 'rock', 'pillar'], colours: { a: '#5a4a8a', b: '#3a2a6a', e: '#8a7ac0', c: '#4a3a6a', d: '#a45bff', g: '#e0c8ff' }, accent: '#d4b0ff' },
  'greedy-gorge': { bg: ['#6a4810', '#5a3a0a', '#432a06'], trail: '#fff3a8', feature: 'none', featureColor: '#000', ambient: 'coins', ambientColor: '#ffd23f', props: ['rock', 'crystal', 'bush', 'totem'], colours: { a: '#8a7a2a', b: '#6a5a1a', e: '#c0aa4a', c: '#7a5a2a', d: '#ffd23f', g: '#fff3a8' }, accent: '#fff3a8' },
  'interval-islands': { bg: ['#0f5a80', '#0b4a6a', '#083a54'], trail: '#ffe9c0', feature: 'sea', featureColor: '#1a7aa0', ambient: 'waves', ambientColor: '#bfe8ff', props: ['island', 'palm', 'boat', 'coral'], colours: { a: '#3fae4a', b: '#2a7a33', e: '#8ad86a', c: '#8a6a4a', d: '#ff7a6b' }, accent: '#a6dcff' },
  'mangrove-maths': { bg: ['#174a3d', '#123a30', '#0d2c24'], trail: '#ffd6f4', feature: 'river', featureColor: '#2a7a6a', ambient: 'sparkles', ambientColor: '#ffa6ef', props: ['tree', 'reeds', 'crystal', 'rock'], colours: { a: '#2f7a4a', b: '#1f5a35', e: '#5fae6a', c: '#5a4030', d: '#ff3dd8' }, accent: '#ffa6ef' },
  'bitwise-bay': { bg: ['#0a1430', '#050a1a', '#03060f'], trail: '#a6ffbd', feature: 'sea', featureColor: '#0a2a4a', ambient: 'binary', ambientColor: '#3dff6e', props: ['lantern', 'crystal', 'boat', 'rock'], colours: { a: '#1a4a3a', b: '#0f2f25', e: '#2a6a5a', c: '#2a3a4a', d: '#3dff6e', g: '#a6ffbd' }, accent: '#3dff6e' },
}

export const themeOf = (world: string): WorldTheme => WORLD_THEMES[world] ?? WORLD_THEMES['hash-harbour']
