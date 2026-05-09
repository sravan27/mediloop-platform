# Legacy Supabase auth UI (archived)

These files were moved out of `src/` so the production bundle no longer pulls in
`@supabase/supabase-js` for login/signup/email verification, profile fetching,
or session refresh.

**Replacement:** `src/auth-v2/` (`LoginV2`, `SignupV2`, `VerifyEmailV2`) + Neon
JWT (`/api/auth/*`), driven by `src/providers/AuthProvider.tsx` and
`src/hooks/auth/useSessionManagement.ts` (`hydrateV2FromStorage`).

To restore any of these for comparison, copy them back under `src/` and re-wire
`AuthSystemRouter` — not recommended for production.

## Archive log

- **2026-05-07** — Slice 1 (`auth-v2` switchover): legacy V1 login / signup /
  email verification UI + hooks under `pages/`, `components/`, `hooks/`.
- **2026-05-07** — Slice 2 (`sessionUtils` / `useAuth` / `storeSession`):
  - `contexts/AuthContext.tsx` — hybrid Supabase+V2 provider replaced by
    `src/providers/AuthProvider.tsx` (V2-only). Was the only consumer of
    `useSessionManagement.updateAuthState`, which has now been removed.
  - `services/auth.ts` — Supabase wrapper (`AuthService.requestOtp`,
    `verifyOtp`, `refreshToken`, `revokeSession`, `getSession`,
    `extendSession`). All live callers are already V2 (`authClientV2` for OTP /
    password reset, `authClient` for login/logout, JWT-based session refresh).
- **2026-05-07** — Slice 4 (orphan archival, auth-residual subset):
  - `hooks/auth/useAuthLegacy.ts` — Recoil profile-repair fallback that no
    component ever imported; superseded by the V2 hydration path in
    `useSessionManagement.hydrateV2FromStorage`.
  - `hooks/auth/useVerifyRecoveryFlow.ts` — Supabase `auth.verifyOtp` recovery
    bridge that was never wired in; the V2 flow is owned by
    `src/lib/passwordReset.ts` + `OTPVerificationForm.tsx`.
- **2026-05-08** — Slice 8 (account management):
  - `components/auth/reset-password/ResetPasswordForm.tsx` — full-page
    "verify OTP + new password" combo form that no page imported. The live
    reset flow uses `OTPVerificationForm` (already V2-migrated) followed by
    `NewPasswordForm`, both wired into `src/pages/ResetPassword.tsx`. The
    archived form still calls `supabase.auth.verifyOtp({ type: 'recovery' })`
    + `supabase.auth.updateUser({ password })` and would have crashed the
    moment anyone navigated to it.
- **2026-05-09** — Slice 9-followup (signup form swap, 4 files): legacy
  `components/signup/` chain that had been silently bypassing Slice 9a's
  `workplaceKind` toggle. The active signup UI now flows through
  `auth-v2/components/SignupFormV2.tsx` → `auth-v2/components/SignupFieldsV2.tsx`
  → `usePasswordSignupV2`, which forwards `workplaceKind`, `workplaceName`
  and `pharmacyName` to `/api/auth/register`.
  - `components/signup/SignupForm.tsx` — V1 form. Used `useSignup` (which
    called `usePasswordSignupV2.signup` **without** the Slice 9a `options`
    arg, so the new tenant always landed in Neon with `tenant_type = NULL`).
  - `components/signup/RoleSelector.tsx` — only consumed by `SignupForm`.
  - `components/signup/useSignup.ts` — only consumed by `SignupForm`. The
    rate-limit + post-signup navigation logic that lived here is now
    handled by `usePasswordSignupV2` itself + the backend rate limiter.
  - `components/signup/SignupFormWithVerification.tsx` — pre-existing
    orphan in the same folder; archived alongside its peers so the empty
    `src/components/signup/` directory could go away.
