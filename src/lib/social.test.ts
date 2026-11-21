import { describe, expect, it } from 'vitest'
import { crocMood } from './mood'
import { newRoomCode } from './rooms'
import { STICKERS } from './stickers'
import { darwinTimeOfDay } from './time'

describe('social helpers', () => {
  it('room codes satisfy the chat room check constraint', () => {
    for (let i = 0; i < 50; i++) expect(`meet:${newRoomCode()}`).toMatch(/^meet:[a-z0-9-]{4,40}$/)
  })
  it('sticker keys satisfy the chat sticker check constraint', () => {
    for (const k of Object.keys(STICKERS)) expect(k).toMatch(/^[a-z_]{2,24}$/)
  })
  it('croc mood follows today\'s activity and the Darwin clock', () => {
    const noonDarwin = Date.parse('2026-11-18T02:30:00Z') // 12:00 Darwin
    const eveningDarwin = Date.parse('2026-11-18T11:00:00Z') // 20:30 Darwin
    expect(crocMood({ last_active_day: '2026-11-18', streak: 3 }, noonDarwin).pose).toBe('happy')
    expect(crocMood({ last_active_day: '2026-11-17', streak: 3 }, noonDarwin).pose).toBe('sad')
    expect(crocMood({ last_active_day: '2026-11-17', streak: 3 }, eveningDarwin).pose).toBe('wow')
    expect(crocMood({ last_active_day: null, streak: 0 }, noonDarwin).pose).toBe('sleep')
  })
  it('the billabong sky follows Darwin time', () => {
    expect(darwinTimeOfDay(new Date('2026-11-18T02:30:00Z'))).toBe('day') // 12:00
    expect(darwinTimeOfDay(new Date('2026-11-18T09:00:00Z'))).toBe('dusk') // 18:30
    expect(darwinTimeOfDay(new Date('2026-11-18T14:00:00Z'))).toBe('night') // 23:30
    expect(darwinTimeOfDay(new Date('2026-11-17T21:00:00Z'))).toBe('dawn') // 06:30
  })
})
