import { localDate, SCHOOL_TZ } from './time.js'

function byTimeThenId(a, b) {
  const d = new Date(a.created_at) - new Date(b.created_at)
  if (d !== 0) return d
  return (a.id ?? 0) - (b.id ?? 0)
}

/**
 * Pairs a student's ordered 'ok' events into in/out sessions.
 * An 'in' while a session is open is ignored; an 'out' with no open session
 * produces a pair with in = null.
 */
export function pairEvents(events) {
  const pairs = []
  let open = null
  for (const e of events) {
    if (e.direction === 'in') {
      if (!open) open = { in: e.created_at, out: null }
    } else if (e.direction === 'out') {
      if (open) {
        open.out = e.created_at
        pairs.push(open)
        open = null
      } else {
        pairs.push({ in: null, out: e.created_at })
      }
    }
  }
  if (open) pairs.push(open)
  return pairs
}

/**
 * Day summary per enrolled student.
 * @param roster  [{ id, student_no, full_name }]
 * @param events  attendance_events rows ({ id, student_id, status, direction, created_at })
 * @param date    'YYYY-MM-DD' local date in tz
 * @returns [{ student, pairs, timeIn, timeOut, minutes, open, absent, status }]
 *          sorted by full_name; status is 'absent' | 'in' | 'out'.
 */
export function summarizeDay(roster, events, date, tz = SCHOOL_TZ) {
  const byStudent = new Map(roster.map((s) => [s.id, []]))
  for (const e of events) {
    if (e.status !== 'ok' || !e.direction) continue
    const list = byStudent.get(e.student_id)
    if (!list) continue
    if (localDate(e.created_at, tz) !== date) continue
    list.push(e)
  }

  return [...roster]
    .sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? ''))
    .map((student) => {
      const list = byStudent.get(student.id).sort(byTimeThenId)
      const pairs = pairEvents(list)
      const ins = list.filter((e) => e.direction === 'in')
      const outs = list.filter((e) => e.direction === 'out')
      const ms = pairs
        .filter((p) => p.in && p.out)
        .reduce((sum, p) => sum + (new Date(p.out) - new Date(p.in)), 0)
      const open = pairs.length > 0 && pairs[pairs.length - 1].out === null
      const absent = list.length === 0
      return {
        student,
        pairs,
        timeIn: ins.length ? ins[0].created_at : null,
        timeOut: outs.length ? outs[outs.length - 1].created_at : null,
        minutes: absent ? null : Math.floor(ms / 60000),
        open,
        absent,
        status: absent ? 'absent' : open ? 'in' : 'out',
      }
    })
}
