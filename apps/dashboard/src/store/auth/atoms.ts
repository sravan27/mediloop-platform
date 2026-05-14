import { atom } from "recoil";
import { UserProfile } from "@/types/user";

/**
 * Minimal authenticated-user identity stored in Recoil.
 *
 * Slice 3 of the Supabase → Neon migration replaced the `User` shape from
 * `@supabase/supabase-js` with this local interface. Every live consumer only
 * reads `.id` (and occasionally `.email`); the rich Supabase fields
 * (`user_metadata`, `app_metadata`, `aud`, `email_confirmed_at`, …) were never
 * referenced anywhere in the codebase, so we keep the surface deliberately
 * small. Anything richer should live on `UserProfile` instead.
 */
export interface AuthUser {
  id: string;
  email?: string;
}

export interface AuthState {
  user: AuthUser | null;
  profile: UserProfile | null;
  isLoading: boolean;
  permissions: string[];
}

export const authState = atom<AuthState>({
  key: "authState",
  default: {
    user: null,
    profile: null,
    isLoading: true,
    permissions: [],
  },
});
