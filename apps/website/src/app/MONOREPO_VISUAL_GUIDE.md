# 📊 Monorepo Visual Guide

**Visual diagrams to understand the structure at a glance**

---

## 🏗️ High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│                          App.tsx                                │
│                      (Entry Point)                              │
│                                                                 │
│  • React Router                                                 │
│  • QueryClient                                                  │
│  • Providers: Auth, Cart, Lists                                 │
│  • All Routes                                                   │
│                                                                 │
└────────────┬───────────────────────────┬────────────────────────┘
             │                           │
             ▼                           ▼
    ┌────────────────┐          ┌────────────────┐
    │   Website      │          │   Patient App  │
    │   (Public)     │          │  (Auth)        │
    └────────┬───────┘          └────────┬───────┘
             │                           │
             └───────────┬───────────────┘
                         ▼
              ┌──────────────────────┐
              │   Shared UI & Utils  │
              └──────────────────────┘
```

---

## 📦 Package Dependencies Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    LEVEL 3: Application                     │
│                                                             │
│  ┌──────────────────┐              ┌──────────────────┐   │
│  │  packages/       │              │  packages/       │   │
│  │  website/        │              │  app/            │   │
│  │                  │              │                  │   │
│  │  Marketing Site  │              │  Patient App     │   │
│  └────────┬─────────┘              └────────┬─────────┘   │
│           │                                 │             │
│           │    Can import from ↓            │             │
└───────────┼─────────────────────────────────┼─────────────┘
            │                                 │
            ▼                                 ▼
┌─────────────────────────────────────────────────────────────┐
│                    LEVEL 2: UI Layer                        │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              packages/ui/                            │  │
│  │                                                      │  │
│  │  Shared Components: Button, Card, Header, etc.      │  │
│  └──────────────────────┬───────────────────────────────┘  │
│                         │                                  │
│                         │    Can import from ↓             │
└─────────────────────────┼──────────────────────────────────┘
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    LEVEL 1: Foundation                      │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              packages/shared/                        │  │
│  │                                                      │  │
│  │  Utils, Contexts, Types, API Clients                │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Dependency Rule:** ⬆️ Higher levels can import from lower levels, but NOT vice versa

---

## 🎯 Component Distribution

```
┌────────────────────────────────────────────────────────────────┐
│                     Total: 100+ Components                     │
└────────────────────────────────────────────────────────────────┘
              │
              ├─ packages/ui/ (50+ components)
              │  │
              │  ├─ Shadcn (40+ primitives)
              │  │  ├─ Button, Card, Dialog
              │  │  ├─ Input, Select, Checkbox
              │  │  ├─ Table, Tabs, Accordion
              │  │  └─ ...more
              │  │
              │  ├─ Layout (3)
              │  │  ├─ Header
              │  │  ├─ HeaderWithLists
              │  │  └─ Footer
              │  │
              │  ├─ Navigation (5)
              │  │  ├─ CountrySelector
              │  │  ├─ LanguageSelector
              │  │  ├─ CurrencySelector
              │  │  ├─ SearchBar
              │  │  └─ ScrollToTop
              │  │
              │  ├─ Cart (4)
              │  │  ├─ CartButton
              │  │  ├─ CartPreview
              │  │  ├─ CartFooter
              │  │  └─ CartItem
              │  │
              │  └─ Widgets (6)
              │     ├─ CookieBanner
              │     ├─ AuthDialog
              │     ├─ FreshchatWidget
              │     └─ ...more
              │
              ├─ packages/website/ (40+ pages & sections)
              │  │
              │  ├─ Main Pages (15)
              │  │  ├─ BlogPage, ArticlePage
              │  │  ├─ CareersPage, JobDetailsPage
              │  │  ├─ ContactPage, AboutUsPage
              │  │  └─ ...more
              │  │
              │  ├─ Solution Pages (10)
              │  │  ├─ ForPatientsPage
              │  │  ├─ ForProvidersPage
              │  │  ├─ TeleconsultationsPage
              │  │  └─ ...more
              │  │
              │  └─ Home Sections (10)
              │     ├─ HeroSection
              │     ├─ FeaturesSection
              │     ├─ StatsSection
              │     └─ ...more
              │
              ├─ packages/app/ (9 components)
              │  │
              │  ├─ Dashboard (4)
              │  │  ├─ PatientDashboard
              │  │  ├─ PatientDashboardHeader
              │  │  ├─ PatientDashboardSidebar
              │  │  └─ RightSidebar
              │  │
              │  └─ Settings (5)
              │     ├─ PersonalDetails
              │     ├─ CNSCardScanner
              │     ├─ ProfileDisplay
              │     └─ ...more
              │
              └─ packages/shared/ (utilities & contexts)
                 │
                 ├─ Contexts (3)
                 │  ├─ AuthContext
                 │  ├─ CartContext
                 │  └─ ListsContext
                 │
                 ├─ Utils (5)
                 │  ├─ articles
                 │  ├─ cartUtils
                 │  ├─ draftUtils
                 │  └─ ...more
                 │
                 └─ API
                    └─ Supabase client
```

---

## 🎨 Design System Hierarchy

```
┌─────────────────────────────────────────────────────────────┐
│                     Global Styles                           │
│                  /styles/globals.css                        │
│                                                             │
│  • CSS Variables                                            │
│  • Teal-Cyan Gradient: #14b8a6 → #06b6d4                   │
│  • Typography defaults                                      │
│  • Tailwind v4 setup                                        │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                 Shadcn Base Components                      │
│                  /components/ui/*                           │
│                                                             │
│  • Button, Card, Dialog, Input, etc.                        │
│  • Use global CSS variables                                 │
│  • Exported via /packages/ui/                               │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│              Composite UI Components                        │
│              /components/Header, Footer, etc.               │
│                                                             │
│  • Use Shadcn components                                    │
│  • Apply gradient styles                                    │
│  • Exported via /packages/ui/                               │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                   Page Components                           │
│            /components/BlogPage, CareersPage, etc.          │
│                                                             │
│  • Use composite components                                 │
│  • Use Shadcn components                                    │
│  • Follow gradient theme                                    │
│  • Exported via /packages/website/ or /packages/app/        │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔄 Data Flow

```
┌─────────────────────────────────────────────────────────────┐
│                         User                                │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                      App.tsx                                │
│                   (React Router)                            │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                   Context Providers                         │
│              (Auth, Cart, Lists)                            │
└────────────────────────┬────────────────────────────────────┘
                         │
           ┌─────────────┼─────────────┐
           │             │             │
           ▼             ▼             ▼
    ┌──────────┐  ┌──────────┐  ┌──────────┐
    │ Website  │  │   App    │  │   UI     │
    │ Pages    │  │  Pages   │  │  Comps   │
    └────┬─────┘  └────┬─────┘  └────┬─────┘
         │             │             │
         └─────────────┼─────────────┘
                       │
                       ▼
              ┌────────────────┐
              │  Supabase      │
              │  Backend       │
              └────────────────┘
```

---

## 📂 File Organization Map

```
/
│
├── App.tsx ─────────────────┐
│                            │ Imports from all packages
├── styles/                  │
│   └── globals.css          │
│                            │
├── packages/ ◄──────────────┘
│   ├── ui/
│   │   └── index.ts ──────┐
│   │                      │ Re-exports from /components/
│   ├── website/           │
│   │   └── index.ts ──────┤
│   │                      │
│   ├── app/               │
│   │   └── index.ts ──────┤
│   │                      │
│   └── shared/            │
│       └── index.ts ──────┤
│                          │
├── components/ ◄───────────┘
│   ├── ui/              (Shadcn primitives)
│   ├── patient-dashboard/
│   ├── settings/
│   ├── admin/
│   ├── cart/
│   └── *.tsx            (All page components)
│
├── contexts/
├── utils/
├── types/
├── lib/
└── supabase/
```

---

## 🚦 Import Decision Tree

```
                    Creating a component?
                            │
                            │
        ┌───────────────────┴────────────────────┐
        │                                        │
    Used in BOTH                              Used in ONE
    website + app?                            location only?
        │                                        │
        ▼                                        │
   ┌─────────┐                    ┌─────────────┴──────────────┐
   │ UI comp │                    │                            │
   │         │               Public page?                App feature?
   │ Button  │                    │                            │
   │ Card    │                    ▼                            ▼
   │ Header  │            ┌──────────────┐           ┌──────────────┐
   └─────────┘            │   Website    │           │     App      │
        │                 │              │           │              │
        │                 │  BlogPage    │           │  Dashboard   │
        │                 │  HeroSection │           │  Settings    │
        │                 └──────────────┘           └──────────────┘
        │                        │                           │
        ▼                        ▼                           ▼
   Export via           Export via                  Export via
   packages/ui/         packages/website/           packages/app/
```

---

## 🔗 Import Relationship Graph

```
App.tsx
  │
  ├─► packages/ui ──────────┐
  │     │                   │
  │     └─► Toaster         │
  │     └─► Header          │
  │     └─► Footer          │
  │                         │
  ├─► packages/website ─────┤
  │     │                   │
  │     ├─► BlogPage ───────┼─► packages/ui (Button, Card)
  │     ├─► CareersPage ────┼─► packages/shared (useAuth)
  │     └─► HeroSection ────┤
  │                         │
  ├─► packages/app ─────────┤
  │     │                   │
  │     ├─► Dashboard ──────┼─► packages/ui (Dialog, Tabs)
  │     └─► Settings ───────┼─► packages/shared (useCart)
  │                         │
  └─► packages/shared ──────┘
        │
        ├─► contexts/
        ├─► utils/
        └─► types/
```

---

## 🎯 Component Categories Visual

```
┌─────────────────────────────────────────────────────────┐
│                    Component Types                      │
└─────────────────────────────────────────────────────────┘

┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│   Primitive  │  │  Composite   │  │    Page      │
│              │  │              │  │              │
│   Button     │  │   Header     │  │   BlogPage   │
│   Card       │  │   Footer     │  │   Dashboard  │
│   Input      │  │   CartButton │  │   Careers    │
│   Dialog     │  │   SearchBar  │  │   About      │
└──────┬───────┘  └──────┬───────┘  └──────┬───────┘
       │                 │                 │
       └────────┬────────┴────────┬────────┘
                │                 │
                ▼                 ▼
         packages/ui/      packages/website/
                              packages/app/
```

---

## 🔄 Development Workflow

```
1. Identify Need
   │
   ├─► New page? ──────────────► Create in /components/
   │                              Export via packages/website/
   │
   ├─► New UI component? ──────► Create in /components/
   │                              Export via packages/ui/
   │
   └─► New utility? ───────────► Create in /utils/
                                  Export via packages/shared/

2. Create Component
   │
   └─► Write component in /components/directory

3. Export
   │
   └─► Add export to appropriate packages/*/index.ts

4. Import & Use
   │
   └─► Import from package path in other files
```

---

## 📊 Package Size Overview

```
packages/ui/          ████████████████████████████  50+ components
packages/website/     ████████████████████████      40+ pages
packages/app/         ████                          9 components
packages/shared/      ██████                        15+ utilities
```

---

## 🎨 Theme Propagation

```
/styles/globals.css
    │
    ├─► --gradient-start: #14b8a6
    ├─► --gradient-end: #06b6d4
    │
    ▼
All Components Use:
    │
    ├─► className="from-teal-500 to-cyan-500"
    │
    └─► style={{ background: 'linear-gradient(...)' }}
```

---

## 🏁 Quick Reference Paths

| Need | Path |
|------|------|
| Import UI component | `./packages/ui` |
| Import page | `./packages/website` or `./packages/app` |
| Import utility | `./packages/shared` |
| Create component | `/components/` |
| Add export | `/packages/*/index.ts` |
| Global styles | `/styles/globals.css` |

---

**Visual guide complete! Use these diagrams to quickly understand the structure. 📊**
