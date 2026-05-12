# 🏗️ Mediloop Architecture

## System Overview

```
┌──────────────────────────────────────────────────────────────────────┐
│                         MEDILOOP PLATFORM                             │
│                    React + TypeScript + Tailwind                     │
└──────────────────────────────────────────────────────────────────────┘
                                   │
                    ┌──────────────┴──────────────┐
                    │   Smart Environment         │
                    │   Detection & Routing       │
                    └──────────────┬──────────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                           │
        ▼                          ▼                           ▼
┌───────────────┐          ┌───────────────┐         ┌───────────────┐
│ 🏥 Healthcare │          │ 💼 Recruitment │         │  👔 HR Portal  │
│    Portal     │          │     Portal     │         │               │
├───────────────┤          ├───────────────┤         ├───────────────┤
│ /#/login      │          │ /#/recruitment│         │  /#/hr/login  │
│               │          │    /login     │         │               │
│ • Patients    │          │ • Candidates  │         │ • HR Staff    │
│ • Doctors     │          │ • Job Apps    │         │ • Superadmin  │
│ • Pharmacists │          │               │         │               │
└───────┬───────┘          └───────┬───────┘         └───────┬───────┘
        │                          │                         │
        └──────────────────────────┼─────────────────────────┘
                                   │
                    ┌──────────────┴──────────────┐
                    │   Role-Based Access         │
                    │   Control Layer             │
                    └──────────────┬──────────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                           │
        ▼                          ▼                           ▼
┌───────────────┐          ┌───────────────┐         ┌───────────────┐
│  🏠 LOCAL     │          │  ☁️ PRODUCTION │         │  📧 SERVICES  │
│  Supabase     │          │    Supabase   │         │               │
│  (Docker)     │          │    (Cloud)    │         │ • Email       │
│               │          │               │         │ • Storage     │
│ • PostgreSQL  │          │ • PostgreSQL  │         │ • Realtime    │
│ • Auth        │          │ • Auth        │         │ • Edge Funcs  │
│ • Storage     │          │ • Storage     │         │               │
│ • Studio      │          │ • Production  │         │               │
│ • Inbucket    │          │   Deployment  │         │               │
└───────────────┘          └───────────────┘         └───────────────┘
```

---

## Authentication Flow

```
                         ┌─────────────────┐
                         │   User Visits   │
                         │   Login Page    │
                         └────────┬────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │   Which Login Page?       │
                    └─────────────┬─────────────┘
                                  │
        ┌─────────────────────────┼─────────────────────────┐
        │                         │                          │
        ▼                         ▼                          ▼
┌───────────────┐         ┌───────────────┐        ┌───────────────┐
│  /#/login     │         │ /#/recruitment│        │  /#/hr/login  │
│  Healthcare   │         │    /login     │        │   HR Portal   │
└───────┬───────┘         └───────┬───────┘        └───────┬───────┘
        │                         │                        │
        │ Submit credentials      │                        │
        └─────────────────────────┼────────────────────────┘
                                  │
                         ┌────────▼────────┐
                         │  Supabase Auth  │
                         │  Validates      │
                         └────────┬────────┘
                                  │
                         ┌────────▼────────┐
                         │  Check Roles    │
                         │  in metadata    │
                         └────────┬────────┘
                                  │
        ┌─────────────────────────┼─────────────────────────┐
        │                         │                          │
        ▼                         ▼                          ▼
┌───────────────┐         ┌───────────────┐        ┌───────────────┐
│ Has patient/  │         │ Has candidate │        │  Has hr/      │
│ doctor/pharm? │         │    role?      │        │  superadmin?  │
└───────┬───────┘         └───────┬───────┘        └───────┬───────┘
        │                         │                        │
        │ ✅ Valid               │ ✅ Valid              │ ✅ Valid
        │                         │                        │
        ▼                         ▼                        ▼
┌───────────────┐         ┌───────────────┐        ┌───────────────┐
│  /dashboard   │         │ /recruitment/ │        │ /hr/dashboard │
│  Healthcare   │         │   dashboard   │        │               │
└───────────────┘         └───────────────┘        └───────────────┘
```

---

## User Role System

```
┌────────────────────────────────────────────────────────────────┐
│                        USER ROLES                               │
└────────────────────────────────────────────────────────────────┘

HEALTHCARE ROLES                    RECRUITMENT ROLES
┌──────────────┐                    ┌──────────────┐
│   Patient    │                    │  Candidate   │
└──────┬───────┘                    └──────────────┘
       │                                   │
       │ Can also be:                     │ Job applicant
       │                                   │
┌──────▼───────┐  ❌ Mutually             │ Separate from
│   Doctor     │     Exclusive             │ healthcare
└──────┬───────┘                           │
       │                                   │
       │ Can also be:                     │
       │                                   │
┌──────▼───────┐                          │
│ Pharmacist   │                          │
└──────────────┘                          │
                                          │
       HR ROLES                           │
┌──────────────┐                          │
│   HR Staff   │◄─────────────────────────┘
└──────┬───────┘       Can also manage
       │               candidates
       │
┌──────▼───────┐
│  Superadmin  │
└──────────────┘

ROLE RULES:
✅ Doctor → can be Patient
✅ Pharmacist → can be Patient
❌ Doctor ✗ Pharmacist (mutually exclusive)
✅ Candidate → separate identity
✅ HR → can review candidates
✅ Superadmin → full access
```

---

## Environment Detection

```
┌────────────────────────────────────────────────────────────────┐
│               APPLICATION STARTUP                               │
└────────────────────────────┬───────────────────────────────────┘
                             │
                    ┌────────▼────────┐
                    │ Check hostname  │
                    └────────┬────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                  │
    ┌───────▼────────┐              ┌────────▼────────┐
    │  localhost or  │              │  Production     │
    │  127.0.0.1?    │              │  Domain?        │
    └───────┬────────┘              └────────┬────────┘
            │                                 │
            │ YES                             │ YES
            │                                 │
    ┌───────▼────────┐              ┌────────▼────────┐
    │ Check localStorage            │ Use Production  │
    │ override?       │              │ Supabase       │
    └───────┬────────┘              └────────┬────────┘
            │                                 │
    ┌───────▼────────┐                      │
    │ Use Local      │                      │
    │ Supabase       │                      │
    └───────┬────────┘                      │
            │                                 │
            └─────────────┬───────────────────┘
                          │
                 ┌────────▼────────┐
                 │ Connect to      │
                 │ appropriate     │
                 │ Supabase        │
                 └────────┬────────┘
                          │
                 ┌────────▼────────┐
                 │ App Ready! 🚀   │
                 └─────────────────┘

CONSOLE OVERRIDES:
window.useLocalSupabase()       → Force local
window.useProductionSupabase()  → Force production
```

---

## Job Application Flow

```
┌────────────────────────────────────────────────────────────────┐
│            CANDIDATE RECRUITMENT JOURNEY                        │
└────────────────────────────────────────────────────────────────┘

1. DISCOVERY
   ┌─────────────┐
   │  Visit      │
   │ /#/careers  │
   └──────┬──────┘
          │
          ▼
   ┌─────────────┐
   │ Browse Jobs │
   └──────┬──────┘
          │
          ▼

2. APPLICATION
   ┌─────────────┐
   │ Click Apply │
   └──────┬──────┘
          │
          ▼
   ┌─────────────────────┐
   │ 7-Step Application  │
   │                     │
   │ 1. Personal Info    │
   │ 2. Documents        │
   │ 3. Background       │
   │ 4. Diversity        │
   │ 5. About You        │
   │ 6. Review           │
   │ 7. Create Account   │
   └──────┬──────────────┘
          │
          ▼

3. ACCOUNT CREATION
   ┌─────────────────────┐
   │ Backend Creates:    │
   │ • User account      │
   │ • Candidate role    │
   │ • Application data  │
   └──────┬──────────────┘
          │
          ▼
   ┌─────────────────────┐
   │ Email Sent          │
   │ (Verification)      │
   └──────┬──────────────┘
          │
          ▼

4. VERIFICATION
   ┌─────────────────────┐
   │ Check Email in      │
   │ Inbucket (local)    │
   │ or Inbox (prod)     │
   └──────┬──────────────┘
          │
          ▼
   ┌─────────────────────┐
   │ Click Verify Link   │
   └──────┬──────────────┘
          │
          ▼

5. LOGIN
   ┌─────────────────────┐
   │ Redirect to:        │
   │ /#/recruitment/     │
   │       login         │
   └──────┬──────────────┘
          │
          ▼
   ┌─────────────────────┐
   │ Login with          │
   │ credentials         │
   └──────┬──────────────┘
          │
          ▼

6. PORTAL ACCESS
   ┌─────────────────────┐
   │ Candidate Portal    │
   │                     │
   │ • Track apps        │
   │ • Schedule          │
   │ • Documents         │
   │ • Messages          │
   └─────────────────────┘
```

---

## Data Flow

```
┌────────────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                             │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Components → Contexts → Hooks → API Calls                    │
│                                                                 │
└────────────────────────┬───────────────────────────────────────┘
                         │
                         │ HTTP/WebSocket
                         │
┌────────────────────────▼───────────────────────────────────────┐
│                 SUPABASE BACKEND                                │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐        │
│  │   PostgREST  │  │    GoTrue    │  │   Realtime   │        │
│  │  (REST API)  │  │    (Auth)    │  │  (WebSocket) │        │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘        │
│         │                 │                   │                 │
│         └─────────────────┼───────────────────┘                │
│                           │                                     │
│  ┌────────────────────────▼────────────────────────┐          │
│  │           PostgreSQL Database                    │          │
│  │                                                  │          │
│  │  • kv_store_0d065801 (key-value storage)       │          │
│  │  • auth.users (user accounts)                   │          │
│  │  • User metadata (roles, profiles)              │          │
│  │  • Application data                             │          │
│  │  • Job postings                                 │          │
│  │  • Interview schedules                          │          │
│  └──────────────────────────────────────────────────┘          │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐        │
│  │   Storage    │  │ Edge Functions│  │   Inbucket   │        │
│  │   (Files)    │  │  (Deno+Hono) │  │   (Email)    │        │
│  └──────────────┘  └──────────────┘  └──────────────┘        │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Edge Functions Architecture

```
┌────────────────────────────────────────────────────────────────┐
│          SUPABASE EDGE FUNCTIONS (Deno + Hono)                 │
└────────────────────────────────────────────────────────────────┘

/supabase/functions/server/
│
├── index.tsx                    # Main Hono app
│   ├── CORS middleware
│   ├── Logger middleware
│   └── Route registration
│
├── recruitment.ts               # Recruitment API
│   ├── POST /recruitment/applications/submit
│   │   └── Create user + application
│   ├── GET  /recruitment/applications
│   └── PUT  /recruitment/applications/:id
│
├── hr.ts                        # HR API
│   ├── GET  /hr/candidates
│   ├── GET  /hr/jobs
│   ├── POST /hr/jobs
│   ├── PUT  /hr/jobs/:id
│   └── POST /hr/interviews
│
├── jobs.ts                      # Public jobs API
│   ├── GET  /jobs
│   └── GET  /jobs/:id
│
├── providers.ts                 # Healthcare providers
│   ├── GET  /providers/search
│   │   └── Overpass API integration
│   └── GET  /providers/autocomplete
│
├── articles.ts                  # Blog system
├── press.ts                     # Press releases
├── lists.ts                     # Shopping lists
├── reviews.ts                   # Product reviews
├── helpArticles.ts              # Help center
└── jobApplicationDrafts.ts      # Draft saving

All routes prefixed with: /make-server-0d065801
```

---

## Frontend Package Structure

```
┌────────────────────────────────────────────────────────────────┐
│                  MONOREPO-READY STRUCTURE                       │
└────────────────────────────────────────────────────────────────┘

/packages/
│
├── ui/                          # Shared UI Components
│   ├── Header
│   ├── Footer
│   ├── Buttons, Cards, etc.
│   └── Shadcn components
│
├── website/                     # Public Website
│   ├── Home page sections
│   ├── Marketing pages
│   ├── Blog
│   ├── Careers
│   └── Press
│
├── app/                         # Patient App
│   ├── Patient Dashboard
│   ├── Settings
│   └── Medical features
│
└── shared/                      # Shared Logic
    ├── AuthContext
    ├── CartContext
    ├── ListsContext
    └── Utilities

/components/                     # Actual implementations
/pages/                         # Portal pages
/utils/                         # Helper functions
```

---

## Security Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                     SECURITY LAYERS                             │
└────────────────────────────────────────────────────────────────┘

1. AUTHENTICATION
   ┌─────────────────────────────────────┐
   │ Supabase Auth (GoTrue)              │
   │ • Email/Password                    │
   │ • Email verification                │
   │ • JWT tokens                        │
   └─────────────────────────────────────┘

2. AUTHORIZATION
   ┌─────────────────────────────────────┐
   │ Role-Based Access Control           │
   │ • User metadata roles               │
   │ • Portal-specific validation        │
   │ • Route protection                  │
   └─────────────────────────────────────┘

3. API SECURITY
   ┌─────────────────────────────────────┐
   │ Edge Function Protection            │
   │ • Bearer token validation           │
   │ • Role checking                     │
   │ • CORS policies                     │
   └─────────────────────────────────────┘

4. DATA SECURITY
   ┌─────────────────────────────────────┐
   │ Database Protection                 │
   │ • Row Level Security (RLS)          │
   │ • Encrypted at rest                 │
   │ • Secure connections (TLS)          │
   └─────────────────────────────────────┘

5. FRONTEND SECURITY
   ┌─────────────────────────────────────┐
   │ Client-Side Protection              │
   │ • Environment variable hiding       │
   │ • XSS prevention                    │
   │ • CSRF tokens                       │
   └─────────────────────────────────────┘
```

---

## Deployment Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                    DEPLOYMENT FLOW                              │
└────────────────────────────────────────────────────────────────┘

DEVELOPMENT                 PRODUCTION
┌──────────────┐           ┌──────────────┐
│   localhost  │           │  Vercel/     │
│   :5173      │           │  Netlify     │
│              │           │              │
│  npm run dev │           │  npm run     │
│              │           │  build       │
└──────┬───────┘           └──────┬───────┘
       │                          │
       │ Auto-detect              │ Auto-detect
       │                          │
┌──────▼───────┐           ┌──────▼───────┐
│  🏠 LOCAL    │           │ ☁️ CLOUD     │
│  Supabase    │           │ Supabase     │
│  Docker      │           │ Production   │
│              │           │              │
│ localhost:   │           │ reaeyxpltt   │
│  54321       │           │ buejktjrdh   │
│              │           │ .supabase.co │
└──────────────┘           └──────────────┘

Build Process:
1. npm run build
2. TypeScript compilation
3. Vite bundling
4. Asset optimization
5. Deploy to CDN
```

---

## Performance Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                  PERFORMANCE OPTIMIZATIONS                      │
└────────────────────────────────────────────────────────────────┘

FRONTEND
┌─────────────────────────────────────┐
│ • Code splitting (React.lazy)       │
│ • Image optimization                │
│ • Lazy loading                      │
│ • Memoization (useMemo, useCallback)│
│ • React Query caching               │
└─────────────────────────────────────┘

BACKEND
┌─────────────────────────────────────┐
│ • Database indexing                 │
│ • Connection pooling                │
│ • Edge function caching             │
│ • CDN for static assets             │
│ • Geolocation-based routing         │
└─────────────────────────────────────┘

LOCAL DEVELOPMENT
┌─────────────────────────────────────┐
│ • No network latency                │
│ • Instant database queries          │
│ • Hot module replacement (HMR)      │
│ • Fast iteration cycles             │
└─────────────────────────────────────┘
```

---

## Summary

**Mediloop is a modern, scalable e-health platform with:**

✅ **Three Integrated Portals** - Healthcare, Recruitment, HR
✅ **Smart Environment Detection** - Seamless local/production switching
✅ **Role-Based Access Control** - Granular permissions
✅ **Local Development** - Full Supabase stack in Docker
✅ **Modern Tech Stack** - React, TypeScript, Tailwind, Supabase
✅ **Secure by Design** - Multiple security layers
✅ **Performance Optimized** - Code splitting, caching, CDN
✅ **Developer Friendly** - Great DX with hot reload and local testing

**Ready to build the future of healthcare!** 🚀

---

*For more details, see:*
- [README.md](./README.md) - Project overview
- [QUICKSTART.md](./QUICKSTART.md) - Getting started
- [LOGIN_SYSTEM_GUIDE.md](./LOGIN_SYSTEM_GUIDE.md) - Login architecture
- [SUPABASE_LOCAL_SETUP.md](./SUPABASE_LOCAL_SETUP.md) - Local setup
