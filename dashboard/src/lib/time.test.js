import { describe, expect, it } from 'vitest'
import { addDays, dayBounds, formatDuration, formatTime, localDate } from './time.js'

describe('time', () => {
  it('dayBounds returns UTC bounds of a Manila day', () => {
    expect(dayBounds('2026-12-08', 'Asia/Manila')).toEqual({
      start: '2026-12-07T16:00:00.000Z',
      end: '2026-12-08T16:00:00.000Z',
    })
  })

  it('dayBounds handles a DST zone', () => {
    // 2026-03-08: US spring-forward day, 23 h long
    expect(dayBounds('2026-03-08', 'America/New_York')).toEqual({
      start: '2026-03-08T05:00:00.000Z',
      end: '2026-03-09T04:00:00.000Z',
    })
  })

  it('localDate and formatTime use the zone', () => {
    expect(localDate('2026-12-07T16:00:00Z', 'Asia/Manila')).toBe('2026-12-08')
    expect(formatTime('2026-12-07T16:05:00Z', 'Asia/Manila')).toBe('00:05')
  })

  it('addDays crosses month/year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('formatDuration', () => {
    expect(formatDuration(0)).toBe('0h 00m')
    expect(formatDuration(125)).toBe('2h 05m')
    expect(formatDuration(null)).toBe('')
  })
})
