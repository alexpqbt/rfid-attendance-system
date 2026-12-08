import { describe, expect, it } from 'vitest'
import { toCsv } from './csv.js'

describe('toCsv', () => {
  it('joins plain cells with commas and CRLF', () => {
    expect(toCsv([['a', 'b'], [1, 2]])).toBe('a,b\r\n1,2\r\n')
  })

  it('quotes cells containing commas', () => {
    expect(toCsv([['Cruz, Ben', 'x']])).toBe('"Cruz, Ben",x\r\n')
  })

  it('doubles embedded quotes', () => {
    expect(toCsv([['say "hi"']])).toBe('"say ""hi"""\r\n')
  })

  it('quotes cells containing newlines', () => {
    expect(toCsv([['line1\nline2', 'a\r\nb']])).toBe('"line1\nline2","a\r\nb"\r\n')
  })

  it('renders null and undefined as empty', () => {
    expect(toCsv([[null, undefined, 0]])).toBe(',,0\r\n')
  })
})
