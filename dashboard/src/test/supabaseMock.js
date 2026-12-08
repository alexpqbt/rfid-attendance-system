import { vi } from 'vitest'

const BUILDER_METHODS = [
  'select', 'insert', 'update', 'delete', 'upsert',
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is', 'like', 'ilike', 'match', 'not', 'or', 'filter',
  'order', 'limit', 'range',
]

/**
 * Chainable, thenable mock of the supabase-js client.
 * Configure per test with `supabase.__configure({ session, tables, rpc })`:
 *   tables[name]: { data, error } or (query) => { data, error }
 *     query = { table, ops: [[method, ...args]], single: bool }
 *   rpc[fn]: (args) => { data, error }
 * `supabase.__emit(payload)` delivers a Realtime postgres_changes payload to matching subscriptions.
 */
export function createSupabaseMock() {
  let config = { session: null, tables: {}, rpc: {} }
  const queries = []
  const channels = []

  function resolve(query) {
    const entry = config.tables[query.table]
    const result = typeof entry === 'function' ? entry(query) : entry
    return result ?? { data: query.single ? null : [], error: null }
  }

  const from = vi.fn((table) => {
    const query = { table, ops: [], single: false }
    queries.push(query)
    const builder = {}
    for (const m of BUILDER_METHODS) {
      builder[m] = vi.fn((...args) => {
        query.ops.push([m, ...args])
        return builder
      })
    }
    builder.single = builder.maybeSingle = vi.fn(() => {
      query.single = true
      return builder
    })
    builder.then = (onFulfilled, onRejected) => Promise.resolve().then(() => resolve(query)).then(onFulfilled, onRejected)
    return builder
  })

  const channel = vi.fn((name) => {
    const ch = { name, handlers: [], subscribed: false }
    ch.on = vi.fn((type, filter, cb) => {
      ch.handlers.push({ type, filter, cb })
      return ch
    })
    ch.subscribe = vi.fn((cb) => {
      ch.subscribed = true
      cb?.('SUBSCRIBED')
      return ch
    })
    channels.push(ch)
    return ch
  })

  const client = {
    from,
    channel,
    removeChannel: vi.fn((ch) => {
      ch.subscribed = false
      return Promise.resolve('ok')
    }),
    rpc: vi.fn(async (fn, args) => {
      const handler = config.rpc[fn]
      return handler ? handler(args) : { data: null, error: { message: `rpc ${fn} not mocked` } }
    }),
    auth: {
      getSession: vi.fn(async () => ({ data: { session: config.session }, error: null })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn(async () => ({ data: { session: null, user: null }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
    },

    __configure(next = {}) {
      config = { session: null, tables: {}, rpc: {}, ...next }
      queries.length = 0
      channels.length = 0
      vi.clearAllMocks()
    },
    __queries: queries,
    __channels: channels,
    __emit(payload) {
      for (const ch of channels) {
        if (!ch.subscribed) continue
        for (const h of ch.handlers) {
          const f = h.filter ?? {}
          if (h.type !== 'postgres_changes') continue
          if (f.event && f.event !== '*' && f.event !== payload.eventType) continue
          if (f.table && f.table !== payload.table) continue
          if (f.filter) {
            const [col, rest] = f.filter.split('=')
            const value = rest.replace(/^eq\./, '')
            if (String(payload.new?.[col]) !== value) continue
          }
          h.cb(payload)
        }
      }
    },
  }
  return client
}
