import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SupabasePublicConfig } from "./config.ts";

export function createSupabaseBrowserClient(
  config: SupabasePublicConfig,
): SupabaseClient | null {
  if (!config.isConfigured) return null;
  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export async function getBrowserSession(client: SupabaseClient) {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function getBrowserUser(client: SupabaseClient) {
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function signInWithPassword(
  client: SupabaseClient,
  email: string,
  password: string,
) {
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

export async function signInWithMagicLink(
  client: SupabaseClient,
  email: string,
  emailRedirectTo: string,
) {
  const { data, error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo },
  });
  if (error) throw error;
  return data;
}

export async function signOutBrowser(client: SupabaseClient) {
  const { error } = await client.auth.signOut();
  if (error) throw error;
}
