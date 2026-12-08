// School timezone. Must match private.school_tz() in the database migration.
export const SCHOOL_TZ = 'Asia/Manila'

const formatters = new Map()

function formatterFor(tz) {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    formatters.set(tz, f)
  }
  return f
}

function zonedParts(ts, tz) {
  const out = {}
  for (const p of formatterFor(tz).formatToParts(new Date(ts))) out[p.type] = p.value
  return out
}

function parseDate(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr ?? '')
  if (!m) throw new Error(`invalid date: ${dateStr}`)
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

// Offset of tz from UTC at the given instant, in ms.
function offsetMs(ms, tz) {
  const p = zonedParts(ms, tz)
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  return asUtc - Math.floor(ms / 1000) * 1000
}

function zonedMidnight(dateStr, tz) {
  const [y, m, d] = parseDate(dateStr)
  const guess = Date.UTC(y, m - 1, d)
  let t = guess - offsetMs(guess, tz)
  t = guess - offsetMs(t, tz)
  return t
}

/** 'YYYY-MM-DD' of the instant in tz. */
export function localDate(ts, tz = SCHOOL_TZ) {
  const p = zonedParts(ts, tz)
  return `${p.year}-${p.month}-${p.day}`
}

export function today(tz = SCHOOL_TZ, now = new Date()) {
  return localDate(now, tz)
}

export function addDays(dateStr, n) {
  const [y, m, d] = parseDate(dateStr)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** UTC ISO bounds [start, end) of a local day in tz. */
export function dayBounds(dateStr, tz = SCHOOL_TZ) {
  return {
    start: new Date(zonedMidnight(dateStr, tz)).toISOString(),
    end: new Date(zonedMidnight(addDays(dateStr, 1), tz)).toISOString(),
  }
}

/** 'HH:mm' in tz; '' for null. */
export function formatTime(ts, tz = SCHOOL_TZ) {
  if (ts == null) return ''
  const p = zonedParts(ts, tz)
  return `${p.hour}:${p.minute}`
}

/** 'YYYY-MM-DD HH:mm:ss' in tz; '' for null. */
export function formatDateTime(ts, tz = SCHOOL_TZ) {
  if (ts == null) return ''
  const p = zonedParts(ts, tz)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`
}

/** Minutes -> 'Hh MMm'; '' for null. */
export function formatDuration(minutes) {
  if (minutes == null) return ''
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h}h ${String(m).padStart(2, '0')}m`
}
