import { createSupabaseMock } from '../test/supabaseMock.js'

// Used by vi.mock('../supabaseClient') / vi.mock('./supabaseClient') in tests.
export const supabase = createSupabaseMock()
