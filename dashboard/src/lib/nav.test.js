import { describe, expect, it } from 'vitest'
import { canAccess, navRoutes } from './nav.js'

const paths = (role) => navRoutes(role).map((r) => r.path)

describe('navRoutes', () => {
  it('admin sees every route', () => {
    expect(paths('admin')).toEqual([
      '/sections',
      '/live',
      '/history',
      '/students',
      '/enrollment',
      '/devices',
      '/teachers',
    ])
  })

  it('teacher sees only shared routes', () => {
    expect(paths('teacher')).toEqual(['/sections', '/live', '/history'])
  })

  it('unknown role is treated as non-admin', () => {
    expect(paths(null)).toEqual(['/sections', '/live', '/history'])
  })
})

describe('canAccess', () => {
  it('teacher cannot open admin pages', () => {
    expect(canAccess('teacher', '/devices')).toBe(false)
    expect(canAccess('teacher', '/students')).toBe(false)
  })

  it('teacher can open shared pages and nested paths', () => {
    expect(canAccess('teacher', '/sections')).toBe(true)
    expect(canAccess('teacher', '/sections/abc')).toBe(true)
  })

  it('admin can open admin pages', () => {
    expect(canAccess('admin', '/teachers')).toBe(true)
  })

  it('unknown paths are denied', () => {
    expect(canAccess('admin', '/nope')).toBe(false)
    expect(canAccess('admin', '/sectionsx')).toBe(false)
  })
})
