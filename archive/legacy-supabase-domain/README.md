# Legacy Supabase domain orphans (archived)

These files were moved out of `src/` because they had **zero live importers
anywhere in the codebase** — they had been silently orphaned by previous
refactors but kept compiling against `@/lib/supabase`. Archiving them shrinks
the migration surface for the Supabase → Neon work without changing any
runtime behavior, since none of these files were reachable from a route, a
sidebar, or any live component before this slice.

This is a sibling folder to `archive/legacy-supabase-auth/` so the two clean
sweeps stay distinguishable: that one collects the V1 auth UI replaced by
`src/auth-v2/`; this one collects domain-layer dead code.

To restore any file, copy it back under `src/` (mirroring the original path
inside this folder) and re-add its missing call site — but every entry below
was a leaf node at the time of archival, so a blind restore will compile but
remain unreachable.

## Archive log

### 2026-05-07 — Slice 4 (24 files)

The audit was the explore-agent triage of every remaining `@/lib/supabase`
consumer. Each file below was confirmed orphan by `git grep` against `src/`
(excluding `archive/` and tests), and by reading `src/AppRoutes.tsx` for
route-level reachability. None of them is dynamically imported via
`React.lazy` or `import()` (verified).

#### Activity-feed dead hooks

The activity feed currently runs through `src/hooks/activity/index.ts` +
`useActivities.ts` + `useActivitiesFetch.ts` (still LIVE, will move in a
later slice). These three hooks were duplicate implementations nobody
consumed:

- `hooks/activity/useActivitySubscription.ts` — Supabase realtime
  `postgres_changes` channel for `public.activities`. **Important
  consequence:** this was the codebase's only realtime subscription, so the
  later "activity feed" migration slice does **not** need a Neon realtime
  replacement.
- `hooks/activity/useActivityReadOperations.ts` — duplicate of the
  `mark_activity_read` / `mark_all_activities_read` RPC wrappers that still
  live (also as orphan candidates) in `hooks/activity/index.ts`.
- `hooks/activity/useDoctorActivity.ts` — doctor-side activity logging
  helper; only self-exports, no callers.

#### `PatientDashboard` mutual orphan clique

`/patient-dashboard` was never registered in `AppRoutes.tsx`. The patient
dashboard surface is served by `src/pages/Dashboard.tsx` + role-based
`DashboardRouter` (LIVE). Everything below is the dead branch:

- `pages/PatientDashboard.tsx` — unrouted page.
- `components/DoctorSearch.tsx` — only consumer was `PatientDashboard`. NOT
  the same as the LIVE `src/components/doctor/finder/DoctorSearch.tsx` (the
  search-bar inside `/find-doctor`), which stays in `src/`.
- `hooks/useDoctorSearch.ts` — duplicate of the LIVE `useDoctorFinder.ts`;
  only consumer was the orphan `DoctorSearch.tsx`. Was refactored to
  `fetchDoctorDirectoryNeon` in slice 3 before we noticed it was orphan;
  archiving cleans up the duplicate.
- `hooks/usePharmacyState.ts` — only consumer was the orphan
  `DoctorSearch.tsx`.
- `hooks/patient/usePatientDashboardStats.ts` — only consumer was the
  orphan `PatientDashboard.tsx`. The `src/hooks/patient/` directory was
  removed once empty.

#### Unrouted pages and their helpers

Each of these pages exports a `default` React component but has no `<Route>`
in `AppRoutes.tsx`. They have been silently 404-ing since at least the start
of this migration. They have **non-archive callers via string links** that
already fall through to the catch-all `NotFound` route — those broken links
are documented below for follow-up but were left untouched in slice 4 to
keep this slice purely subtractive.

- `pages/SearchPharmacy.tsx` — `/search-pharmacy` not routed. Linked from
  `home/GetStartedSteps.tsx` (home CTA), `settings/PharmacySelection.tsx`,
  and `settings/pharmacy/DefaultPharmacyDisplay.tsx` — all currently 404.
- `pages/SearchPharmacyTest.tsx` — manual probe; no importers, no route.
- `pages/ManageBoostsPage.tsx` + `router/roles/ProtectedManageBoostsPage.tsx`
  — `/manage-boosts` not routed. Linked from
  `loyalty/subscription/SubscriptionTab.tsx` (`navigate('/manage-boosts')`),
  currently 404.
- `pages/pharmacy/OrdersPage.tsx` — `/pharmacy/orders` not routed. Linked
  from `sidebar/sections/PlatformSection.tsx` (pharmacist sidebar entry),
  currently 404.
- `pages/pharmacy/PrescriptionDetail.tsx` — duplicate of the LIVE
  `src/pages/PrescriptionDetail.tsx` which is wired into `AppRoutes.tsx` at
  both `/prescriptions/:id` and `/pharmacy/prescriptions/:id`.
- `pages/BecomeTransporter.tsx` — `/become-transporter` not routed; only
  self-referencing return URL.
- `components/pharmacy/profile/PharmacyImageUpload.tsx` — Supabase storage
  uploader; no importers.

#### Other dead modules

- `hooks/useCart.ts` — third dead duplicate of `useCart`. The two LIVE
  copies live in `src/contexts/CartContext.tsx` and
  `src/providers/CartProvider.tsx` (the seven cart consumers all use the
  context one).
- `hooks/usePharmacyMetadata.ts` — `from('pharmacy_metadata')` reader; no
  importers.
- `hooks/useTenantSupabase.ts` — Supabase RPC wrapper for `set_active_tenant`
  / `get_active_tenant`; never adopted.
- `components/settings/profile/canvas/hooks/useSaveCanvas.ts` — old
  stamp/signature canvas persistence path. The LIVE replacement is
  `useR2SaveCanvas.ts` (R2-backed). The empty `canvas/hooks/` directory
  was kept because peer files outside `hooks/` still live there.

#### Utility orphans

- `utils/referralProcessing.ts` — referral payout orchestration helper; no
  importers.
- `utils/doctorConnectionNotifications.ts` — superseded by
  `utils/notificationHelpers.ts`. The doc reference in
  `docs/auth-v2-migration-checklist.md` was the only remaining mention.

## Broken-link landscape (deferred — NOT changed in slice 4)

Slice 4 was kept purely subtractive. Several LIVE components still link or
navigate to routes that have no `<Route>` in `AppRoutes.tsx`. Each currently
falls through to the catch-all `*` → `NotFound` page, so archiving the
target pages above does **not** regress UX (it was already broken):

| Broken route | Live referrer(s) |
|---|---|
| `/search-pharmacy` | `components/home/GetStartedSteps.tsx`, `components/settings/PharmacySelection.tsx`, `components/settings/pharmacy/DefaultPharmacyDisplay.tsx` |
| `/manage-boosts` | `components/loyalty/subscription/SubscriptionTab.tsx` |
| `/pharmacy/orders` | `components/sidebar/sections/PlatformSection.tsx` (pharmacist) |
| `/orders` | `components/sidebar/sections/PlatformSection.tsx` (patient) |
| `/teleconsultations` | `components/sidebar/sections/PlatformSection.tsx` (doctor) |
| `/appointments` | `components/sidebar/sections/PlatformSection.tsx` (patient + doctor) |
| `/activity` | `components/sidebar/sections/PlatformSection.tsx` (all roles) |
| `/my-orders` | conditional logic in `components/dashboard/views/OrdersView.tsx` |

These will be addressed in their respective domain slices (sidebar /
settings / loyalty) where we either retarget them to a working
`/dashboard?...` URL, build the missing destination, or remove the entry.

### 2026-05-09 — Slice 9e (1 file)

`components/settings/pharmacy/PharmacySelection.tsx` — only "live" reference
was a `default` import in `src/auth-v2/pages/SignupV2.tsx` that was never
rendered (the JSX uses `WorkplaceSelection` for both pharmacist and doctor
post-signup). Confirmed by `git grep PharmacySelection src/` after the
import removal: zero remaining references inside `src/`. This file talks
to Supabase tables (`pharmacies`, `user_pharmacies`) that don't exist in
Neon, so the dead import would have crashed at runtime if the JSX ever
flipped to render it.

Note: there are still two LIVE `PharmacySelection` siblings that we
intentionally **did not** archive:
- `src/components/settings/PharmacySelection.tsx` — default-pharmacy
  picker rendered by `Profile.tsx` and `dashboard/views/ProfileView.tsx`.
  Half-migrated: still calls `supabase.auth.getSession()` /
  `from('user_pharmacies')`. Migration target for a follow-up slice.
- `src/components/prescription/PharmacySelectionSection.tsx` — patient
  prescription pharmacy picker rendered by `ViewPrescription.tsx`.
  Pure UI wrapper; no direct Supabase dependency.

### 2026-05-09 — Slice 9-followup (1 file)

`components/settings/workplace/WorkplaceSelection.tsx` — Supabase-backed
"step 2" the legacy signup flow showed pharmacists and doctors after
registration so they could pick a workplace from a `workplaces` table.
After Slice 9a the new tenant is created server-side at registration
time (with the right `tenant_type` for cabinet/clinic/pharmacy), so
step 2 became redundant — and the Supabase tables it queried
(`workplaces`, `user_workplaces`) don't exist on Neon, so the step had
been actively broken for the entire migration. The follow-up that
swapped `auth-v2/pages/SignupV2.tsx` to render the new
`SignupFormV2` (email → `SignupFieldsV2`) removed the only call site,
making this file orphan and safe to archive.
