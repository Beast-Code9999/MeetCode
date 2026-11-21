// SPEC §10.2 shop catalogue (prices are enforced server-side in shop_price()).
export type PowerupKey = 'fog' | 'shuffle' | 'freeze_ray' | 'shield' | 'hint'
export type ShopItem = PowerupKey | 'streak_freeze'

export const SHOP: Record<ShopItem, { emoji: string; name: string; price: number; effect: string; max: number }> = {
  fog: { emoji: '🌫️', name: 'Fog', price: 40, effect: "Blurs your opponent's editor for 10s", max: 3 },
  shuffle: { emoji: '🔀', name: 'Shuffle', price: 60, effect: "Hides your opponent's test panel for 60s", max: 3 },
  freeze_ray: { emoji: '🧊', name: 'Freeze Ray', price: 50, effect: "Your opponent can't submit for 20s", max: 3 },
  shield: { emoji: '🛡️', name: 'Shield', price: 30, effect: 'Auto-blocks the next power-up used on you', max: 3 },
  hint: { emoji: '💡', name: 'Hint', price: 25, effect: 'Reveals a hint for any problem (keeps your bonuses)', max: 3 },
  streak_freeze: { emoji: '🧊', name: 'Streak Freeze', price: 80, effect: 'Saves your streak for one missed day', max: 2 },
}

export const ATTACKS: PowerupKey[] = ['fog', 'shuffle', 'freeze_ray']
export const EFFECT_SECONDS: Record<'fog' | 'shuffle' | 'freeze_ray', number> = { fog: 10, shuffle: 60, freeze_ray: 20 }
