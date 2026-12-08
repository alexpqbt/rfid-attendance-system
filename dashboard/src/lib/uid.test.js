import { describe, expect, it } from 'vitest'
import { isValidUid, normalizeUid } from './uid.js'

describe('normalizeUid', () => {
  it('accepts a valid upper-case UID', () => {
    expect(normalizeUid('A1B2C3D4')).toBe('A1B2C3D4')
  })

  it('normalizes lower case and surrounding whitespace', () => {
    expect(normalizeUid('  deadbeef ')).toBe('DEADBEEF')
  })

  it('strips byte separators', () => {
    expect(normalizeUid('0a:0b:0c:0d')).toBe('0A0B0C0D')
    expect(normalizeUid('0A 0B 0C 0D')).toBe('0A0B0C0D')
  })

  it('rejects wrong length', () => {
    expect(normalizeUid('A1B2C3')).toBeNull()
    expect(normalizeUid('A1B2C3D4E5F607')).toBeNull()
    expect(normalizeUid('')).toBeNull()
  })

  it('rejects non-hex', () => {
    expect(normalizeUid('A1B2C3DG')).toBeNull()
    expect(normalizeUid('ZZZZZZZZ')).toBeNull()
  })

  it('rejects non-strings', () => {
    expect(normalizeUid(null)).toBeNull()
    expect(normalizeUid(12345678)).toBeNull()
  })
})

describe('isValidUid', () => {
  it('reflects normalizeUid', () => {
    expect(isValidUid('a1b2c3d4')).toBe(true)
    expect(isValidUid('xyz')).toBe(false)
  })
})
