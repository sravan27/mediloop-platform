/**
 * Supabase Environment Configuration
 * 
 * Simple, static configuration exports.
 * No dynamic environment detection.
 * 
 * Cache Bust: 2025-11-15-v3
 */

// Production Supabase configuration (hardcoded, no env variables)
const PRODUCTION_CONFIG = {
  projectId: "reaeyxplttbuejktjrdh",
  publicAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlYWV5eHBsdHRidWVqa3RqcmRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg0NjEwMzEsImV4cCI6MjA2NDAzNzAzMX0.7fYR9pUSjfSvLZx9WaFrz31Pr33Lsp10zYckoWbhTTo",
  url: "https://reaeyxplttbuejktjrdh.supabase.co"
} as const;

// Direct exports - no functions, no logic, just values
export const projectId = PRODUCTION_CONFIG.projectId;
export const publicAnonKey = PRODUCTION_CONFIG.publicAnonKey;
export const supabaseUrl = PRODUCTION_CONFIG.url;

// Simple getter function
export function getSupabaseConfig() {
  return PRODUCTION_CONFIG;
}
