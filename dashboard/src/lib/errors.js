/** Human-readable message for a Supabase/PostgREST error. */
export function errorMessage(error) {
  if (!error) return ''
  if (error.code === '23505') return `Already exists: ${error.details || error.message}`
  if (error.code === '23503') return `In use by other records: ${error.details || error.message}`
  if (error.code === '23514') return `Invalid value: ${error.message}`
  if (error.code === '42501') return 'Permission denied.'
  return error.message || String(error)
}
