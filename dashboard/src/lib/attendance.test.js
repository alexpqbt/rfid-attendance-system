import { describe, expect, it } from 'vitest'
import { pairEvents, summarizeDay } from './attendance.js'

const TZ = 'Asia/Manila' // UTC+8
const DATE = '2026-12-08'

const roster = [
  { id: 'b', student_no: '2', full_name: 'Ben Cruz' },
  { id: 'a', student_no: '1', full_name: 'Ana Santos' },
  { id: 'c', student_no: '3', full_name: 'Carla Reyes' },
]

let nextId = 1
function ev(student_id, direction, created_at, status = 'ok') {
  return { id: nextId++, student_id, status, direction: status === 'ok' ? direction : null, created_at }
}

function row(summary, id) {
  return summary.find((r) => r.student.id === id)
}

describe('summarizeDay', () => {
  it('pairs in/out and computes duration', () => {
    const s = summarizeDay(
      roster,
      [ev('a', 'in', '2026-12-08T00:00:00Z'), ev('a', 'out', '2026-12-08T01:30:59Z')],
      DATE,
      TZ,
    )
    const a = row(s, 'a')
    expect(a.timeIn).toBe('2026-12-08T00:00:00Z')
    expect(a.timeOut).toBe('2026-12-08T01:30:59Z')
    expect(a.minutes).toBe(90)
    expect(a.open).toBe(false)
    expect(a.absent).toBe(false)
    expect(a.status).toBe('out')
  })

  it('reports an open session with no out', () => {
    const s = summarizeDay(roster, [ev('a', 'in', '2026-12-08T00:00:00Z')], DATE, TZ)
    const a = row(s, 'a')
    expect(a.open).toBe(true)
    expect(a.status).toBe('in')
    expect(a.timeIn).toBe('2026-12-08T00:00:00Z')
    expect(a.timeOut).toBeNull()
    expect(a.minutes).toBe(0)
    expect(a.pairs).toEqual([{ in: '2026-12-08T00:00:00Z', out: null }])
  })

  it('sums multiple in/out pairs, first in and last out', () => {
    const s = summarizeDay(
      roster,
      [
        // deliberately unordered
        ev('a', 'out', '2026-12-08T03:20:00Z'),
        ev('a', 'in', '2026-12-08T00:00:00Z'),
        ev('a', 'in', '2026-12-08T03:00:00Z'),
        ev('a', 'out', '2026-12-08T01:00:00Z'),
      ],
      DATE,
      TZ,
    )
    const a = row(s, 'a')
    expect(a.pairs).toHaveLength(2)
    expect(a.minutes).toBe(80)
    expect(a.timeIn).toBe('2026-12-08T00:00:00Z')
    expect(a.timeOut).toBe('2026-12-08T03:20:00Z')
    expect(a.status).toBe('out')
  })

  it('second session open: duration counts closed pairs only', () => {
    const s = summarizeDay(
      roster,
      [
        ev('a', 'in', '2026-12-08T00:00:00Z'),
        ev('a', 'out', '2026-12-08T00:45:00Z'),
        ev('a', 'in', '2026-12-08T02:00:00Z'),
      ],
      DATE,
      TZ,
    )
    const a = row(s, 'a')
    expect(a.minutes).toBe(45)
    expect(a.open).toBe(true)
    expect(a.timeOut).toBe('2026-12-08T00:45:00Z')
  })

  it('marks students with no ok tap as absent and ignores non-ok and non-roster events', () => {
    const s = summarizeDay(
      roster,
      [
        ev('a', 'in', '2026-12-08T00:00:00Z'),
        ev('b', null, '2026-12-08T00:00:00Z', 'not_enrolled'),
        ev('zzz', 'in', '2026-12-08T00:00:00Z'),
      ],
      DATE,
      TZ,
    )
    expect(s.map((r) => r.student.id)).toEqual(['a', 'b', 'c']) // sorted by name
    const b = row(s, 'b')
    expect(b.absent).toBe(true)
    expect(b.status).toBe('absent')
    expect(b.minutes).toBeNull()
    expect(row(s, 'c').absent).toBe(true)
  })

  it('uses the school timezone for the day boundary', () => {
    const events = [
      ev('a', 'in', '2026-12-07T15:59:59Z'), // 2026-12-07 23:59:59 Manila
      ev('a', 'in', '2026-12-07T16:00:00Z'), // 2026-12-08 00:00:00 Manila
      ev('b', 'in', '2026-12-08T15:59:59Z'), // 2026-12-08 23:59:59 Manila
      ev('c', 'in', '2026-12-08T16:00:00Z'), // 2026-12-09 00:00:00 Manila
    ]
    const s = summarizeDay(roster, events, DATE, TZ)
    expect(row(s, 'a').timeIn).toBe('2026-12-07T16:00:00Z')
    expect(row(s, 'a').pairs).toHaveLength(1)
    expect(row(s, 'b').absent).toBe(false)
    expect(row(s, 'c').absent).toBe(true)
  })
})

describe('pairEvents', () => {
  it('out without in yields a pair with in = null', () => {
    expect(pairEvents([{ direction: 'out', created_at: 't1' }])).toEqual([{ in: null, out: 't1' }])
  })

  it('ignores a repeated in while open', () => {
    expect(
      pairEvents([
        { direction: 'in', created_at: 't1' },
        { direction: 'in', created_at: 't2' },
        { direction: 'out', created_at: 't3' },
      ]),
    ).toEqual([{ in: 't1', out: 't3' }])
  })
})
