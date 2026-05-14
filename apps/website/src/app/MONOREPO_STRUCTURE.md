# 🏗️ Mediloop Monorepo Structure

## Visual Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         App.tsx                              │
│                    (Main Entry Point)                        │
│                                                              │
│  • React Router                                              │
│  • QueryClient Provider                                      │
│  • AuthProvider, CartProvider, ListsProvider                 │
│  • All Routes                                                │
└──────────────────┬──────────────────┬────────────────────────┘
                   │                  │
                   ▼                  ▼
    ┌──────────────────────┐   ┌──────────────────────┐
    │  Marketing Website   │   │   Patient App        │
    │   (Public Pages)     │   │  (Authenticated)     │
    └──────────────────────┘   └──────────────────────┘
                   │                  │
                   └─────────┬────────┘
                             ▼
              ┌──────────────────────────┐
              │   Shared Components      │
              │   & Utilities            │
              └──────────────────────────┘
```

---

## Package Dependencies

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│  /packages/website/          /packages/app/            │
│  (Marketing Site)            (Patient Dashboard)        │
│                                                         │
│  ✓ Can import from:          ✓ Can import from:        │
│    - packages/ui               - packages/ui            │
│    - packages/shared           - packages/shared        │
│                                                         │
│  ✗ Cannot import from:       ✗ Cannot import from:     │
│    - packages/app              - packages/website       │
│                                                         │
└────────────┬──────────────────────┬────────────────────┘
             │                      │
             ▼                      ▼
    ┌─────────────────────────────────────────┐
    │       /packages/ui/                     │
    │       (Shared UI Components)            │
    │                                         │
    │  ✓ Can import from: (nothing)          │
    │  ✗ Cannot import from:                 │
    │    - packages/website                   │
    │    - packages/app                       │
    │    - packages/shared (avoid)            │
    └─────────────────────────────────────────┘
                      │
                      ▼
    ┌─────────────────────────────────────────┐
    │       /packages/shared/                 │
    │       (Utils, Contexts, Types)          │
    │                                         │
    │  ✓ Can import from: (nothing)          │
    │  ✗ Cannot import from:                 │
    │    - packages/ui                        │
    │    - packages/website                   │
    │    - packages/app                       │
    └─────────────────────────────────────────┘
```

---

## Directory Tree

```
mediloop/
│
├── App.tsx                          # Main entry point (stays at root)
├── styles/globals.css               # Global styles (stays at root)
│
├── packages/                        # 🆕 Monorepo packages
│   │
│   ├── ui/                          # Shared UI Component Library
│   │   └── index.ts                 # Exports all UI components
│   │       ├── Shadcn components (Button, Card, Dialog, etc.)
│   │       ├── Layout (Header, Footer)
│   │       ├── Navigation (CountrySelector, LanguageSelector)
│   │       ├── Cart UI (CartButton, CartPreview)
│   │       ├── Dialogs (AuthDialog, AddToListDialog)
│   │       └── Widgets (CookieBanner, FreshchatWidget)
│   │
│   ├── website/                     # Marketing Website
│   │   └── index.ts                 # Exports all website pages
│   │       ├── Main Pages (About, Blog, Careers, Contact)
│   │       ├── Solution Pages (ForPatients, ForProviders, etc.)
│   │       ├── Product Pages (Products, ProductDetail, Rewards)
│   │       ├── Home Sections (Hero, Features, Stats, etc.)
│   │       ├── Forms (JobApplication)
│   │       └── Admin (PressAdmin)
│   │
│   ├── app/                         # Patient Application
│   │   └── index.ts                 # Exports all app components
│   │       ├── Patient Dashboard
│   │       ├── Settings (CNSCardScanner, PersonalDetails)
│   │       └── Profile components
│   │
│   ├── shared/                      # Shared Utilities & Contexts
│   │   └── index.ts                 # Exports all shared code
│   │       ├── Contexts (Auth, Cart, Lists)
│   │       ├── Utils (articles, cart, drafts)
│   │       ├── Types (cart types)
│   │       └── Supabase client
│   │
│   └── README.md                    # Package documentation
│
├── components/                      # Actual component files (unchanged)
│   ├── ui/                         # Shadcn components
│   ├── patient-dashboard/          # Dashboard components
│   ├── settings/                   # Settings components
│   ├── admin/                      # Admin components
│   ├── cart/                       # Cart components
│   ├── figma/                      # Figma utilities
│   └── *.tsx                       # All page components
│
├── contexts/                        # Context providers
│   ├── CartContext.tsx
│   └── ListsContext.tsx
│
├── utils/                           # Utility functions
│   ├── articles.ts
│   ├── cartUtils.ts
│   ├── draftUtils.ts
│   ├── helpArticles.ts
│   └── supabase/
│
├── types/                           # Type definitions
│   └── cart.ts
│
├── supabase/                        # Backend (stays at root)
│   └── functions/server/
│       ├── index.tsx
│       ├── articles.ts
│       ├── jobs.ts
│       └── ...
│
└── lib/                            # Libraries
    └── supabase.ts
```

---

## Import Flow Examples

### Example 1: Creating a New Website Page

**1. Create the component:**
```tsx
// /components/NewServicePage.tsx
export default function NewServicePage() {
  return (
    <div className="min-h-screen">
      <h1>New Service</h1>
    </div>
  );
}
```

**2. Export from website package:**
```tsx
// /packages/website/index.ts
export { default as NewServicePage } from '../../components/NewServicePage';
```

**3. Import in App.tsx:**
```tsx
// /App.tsx
import { NewServicePage } from './packages/website';

// In Routes:
<Route path="/new-service" element={<Layout><NewServicePage /></Layout>} />
```

---

### Example 2: Creating a Shared UI Component

**1. Create the component:**
```tsx
// /components/NotificationBell.tsx
import { Bell } from 'lucide-react';

export function NotificationBell({ count }: { count: number }) {
  return (
    <button className="relative">
      <Bell className="w-6 h-6" />
      {count > 0 && (
        <span className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center">
          {count}
        </span>
      )}
    </button>
  );
}
```

**2. Export from UI package:**
```tsx
// /packages/ui/index.ts
export { NotificationBell } from '../../components/NotificationBell';
```

**3. Use in both website and app:**
```tsx
// In Header.tsx (website) OR PatientDashboardHeader.tsx (app)
import { NotificationBell } from './packages/ui';

<NotificationBell count={5} />
```

---

### Example 3: Creating a Patient App Feature

**1. Create the component:**
```tsx
// /components/patient-dashboard/AppointmentsList.tsx
export default function AppointmentsList() {
  return (
    <div>
      <h2>Your Appointments</h2>
      {/* appointment list */}
    </div>
  );
}
```

**2. Export from app package:**
```tsx
// /packages/app/index.ts
export { default as AppointmentsList } from '../../components/patient-dashboard/AppointmentsList';
```

**3. Use in dashboard:**
```tsx
// /components/patient-dashboard/PatientDashboard.tsx
import { AppointmentsList } from './packages/app';

<AppointmentsList />
```

---

## Component Categories

### 🎨 UI Package Components

**Layout:**
- Header
- HeaderWithLists
- Footer

**Navigation:**
- CountryButton
- CountrySelector
- CurrencySelector
- LanguageSelector
- SearchBar
- ScrollToTop

**Cart:**
- CartButton
- CartPreview
- CartFooter
- CartItem

**Dialogs:**
- AuthDialog
- AddToListDialog
- ReportSafetyConcernDialog

**Widgets:**
- CookieBanner
- CookieSettings
- OnboardingAlert
- FreshchatWidget
- FreshdeskWidget

**Shadcn UI:**
- All 50+ components from `/components/ui/`

---

### 🌐 Website Package Components

**Main Pages:**
- AboutPage, AboutUsPage
- BlogPage, ArticlePage
- CareersPage, JobDetailsPage, JobApplicationPage
- ContactPage
- GuidelinesPage
- HelpCenterPage, HelpArticlePage
- HowItWorksPage
- PressPage
- ProductsPage, ProductDetailPage
- SafetyPage
- WhyMedloopPage, WhyWeCarePage
- RewardsPage
- MyListsPage

**Solution Pages:**
- ForPatientsPage
- ForHealthcareProvidersPage
- ForPharmacistsPage
- ForHealthOrganizationsPage
- TeleconsultationsPage
- PrescriptionManagementPage
- MedicationDeliveryPage
- ChronicCareManagementPage
- BecomeAPartnerPage

**Home Sections:**
- HeroSection
- FeaturesSection
- StatsSection
- StepsSection
- TestimonialsSection
- FAQSection
- LocationSection
- NewsletterSection
- PartnerNetworkSection
- LoyaltyProgramSection
- DeliveryJourneyMontage

**Forms & Admin:**
- JobApplicationForm
- PressAdmin

---

### 📱 App Package Components

**Dashboard:**
- PatientDashboard
- PatientDashboardHeader
- PatientDashboardSidebar
- RightSidebar

**Settings:**
- CNSCardScanner
- PersonalDetails
- DefaultAddress
- ProfileDisplay
- ProfileForm

---

### 🔧 Shared Package

**Contexts:**
- AuthProvider / useAuth
- CartProvider / useCart
- ListsProvider / useLists

**Utilities:**
- Article utilities
- Cart utilities
- Draft utilities
- Help article utilities
- Reset articles

**Types:**
- Cart types
- Product types
- User types

**API:**
- Supabase client
- Project config

---

## Design System

### Color Palette (from globals.css)

```css
/* Primary Gradient */
--gradient-start: #14b8a6;  /* teal-500 */
--gradient-end: #06b6d4;    /* cyan-500 */

/* Usage */
.bg-gradient-to-r
.from-teal-500
.to-cyan-500
```

### Component Patterns

**Cards:**
```tsx
<div className="bg-white rounded-xl shadow-md p-6 border border-gray-100">
  {/* content */}
</div>
```

**Buttons:**
```tsx
<button className="bg-gradient-to-r from-teal-500 to-cyan-500 text-white px-6 py-3 rounded-lg">
  Action
</button>
```

**Headers:**
```tsx
<h1 className="text-4xl text-gray-900 mb-4">
  Heading
</h1>
```

---

## Migration Timeline

### ✅ Phase 1: Structure Setup (DONE)
- Create package directories
- Add barrel exports
- Update App.tsx imports
- Document structure

### 🔄 Phase 2: Gradual Adoption (Optional)
- Update imports in components as you work on them
- Move new components to appropriate packages
- Refactor duplicated code

### 🚀 Phase 3: Real Monorepo (Future)
- Choose tool (NPM/pnpm/Turborepo)
- Create package.json for each package
- Set up build pipeline
- Update all imports to use @mediloop/* syntax
- Configure separate deployments

---

## Quick Reference

**Import from UI:**
```tsx
import { Button, Card, Header, Footer } from './packages/ui';
```

**Import from Website:**
```tsx
import { BlogPage, CareersPage, HeroSection } from './packages/website';
```

**Import from App:**
```tsx
import { PatientDashboard, PersonalDetails } from './packages/app';
```

**Import from Shared:**
```tsx
import { useAuth, useCart, createClient } from './packages/shared';
```

---

**Last Updated:** November 10, 2025  
**Version:** 1.0 (Monorepo-ready)  
**Status:** ✅ Functional & Backward Compatible
