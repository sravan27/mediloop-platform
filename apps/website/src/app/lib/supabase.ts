// Re-export the real Supabase client from utils
// This file exists for backwards compatibility with older imports

import { getSupabaseClient } from '../utils/supabase/client';

export { createClient } from '@supabase/supabase-js';

// Export the singleton instance
export const supabase = getSupabaseClient();
