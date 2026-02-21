import { createClient, SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { config } from '../config';
import { logger } from '../config/logger';

let supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!supabase) {
    if (!config.supabase.url || !config.supabase.serviceRoleKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
    }
    supabase = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    logger.info('Supabase client initialized');
  }
  return supabase;
}

export function assertNoError(error: PostgrestError | null, context?: string): void {
  if (error) {
    logger.error('Supabase error', { error, context });
    throw new Error(context ? `${context}: ${error.message}` : error.message);
  }
}

export { getSupabase };
