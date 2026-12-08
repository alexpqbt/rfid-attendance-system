const UID_RE = /^[0-9A-F]{8}$/

/** Normalizes a card UID to 8 upper-case hex chars (spaces and ':' / '-' separators removed); null if invalid. */
export function normalizeUid(input) {
  if (typeof input !== 'string') return null
  const s = input.replace(/[\s:-]/g, '').toUpperCase()
  return UID_RE.test(s) ? s : null
}

export function isValidUid(input) {
  return normalizeUid(input) !== null
}
