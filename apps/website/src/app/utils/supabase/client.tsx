import { createClient } from '@supabase/supabase-js';

// Version marker to confirm new file is loaded
console.log('🆕 Supabase client.tsx v2.0 loaded - ', new Date().toISOString());

// Hardcoded configuration for Figma environment compatibility
const SUPABASE_PROJECT_ID = "reaeyxplttbuejktjrdh";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlYWV5eHBsdHRidWVqa3RqcmRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg0NjEwMzEsImV4cCI6MjA2NDAzNzAzMX0.7fYR9pUSjfSvLZx9WaFrz31Pr33Lsp10zYckoWbhTTo";
const SUPABASE_URL = "https://reaeyxplttbuejktjrdh.supabase.co";

// Log configuration on module load
console.log('🔧 Supabase client module loaded');
console.log('📍 SUPABASE_URL:', SUPABASE_URL);
console.log('🔑 SUPABASE_ANON_KEY length:', SUPABASE_ANON_KEY?.length);

// Singleton Supabase client
let supabaseClient: ReturnType<typeof createClient> | null = null;

export function getSupabaseClient() {
  if (!supabaseClient) {
    console.log('🔨 Creating new Supabase client...');
    console.log('   URL:', SUPABASE_URL);
    console.log('   URL type:', typeof SUPABASE_URL);
    console.log('   URL is string:', typeof SUPABASE_URL === 'string');
    console.log('   Key length:', SUPABASE_ANON_KEY?.length);
    
    // Validate URL format
    if (!SUPABASE_URL || typeof SUPABASE_URL !== 'string') {
      throw new Error(`Invalid Supabase URL: "${SUPABASE_URL}"`);
    }
    
    // Validate URL pattern
    if (!SUPABASE_URL.startsWith('https://') || !SUPABASE_URL.includes('.supabase.co')) {
      throw new Error(`Malformed Supabase URL: "${SUPABASE_URL}". Expected format: https://<project-id>.supabase.co`);
    }
    
    if (!SUPABASE_ANON_KEY || typeof SUPABASE_ANON_KEY !== 'string') {
      throw new Error('Supabase anon key is missing or invalid');
    }
    
    try {
      supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        }
      });
      console.log('✅ Supabase client created successfully');
    } catch (error) {
      console.error('❌ Failed to create Supabase client:', error);
      throw error;
    }
  }
  return supabaseClient;
}

// Export the config values for other modules
export const projectId = SUPABASE_PROJECT_ID;
export const publicAnonKey = SUPABASE_ANON_KEY;
export const supabaseUrl = SUPABASE_URL;

// Log exports
console.log('📤 Exported projectId:', projectId);
console.log('📤 Exported supabaseUrl:', supabaseUrl);