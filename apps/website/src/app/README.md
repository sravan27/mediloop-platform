# 🏥 Mediloop - E-Health Web Application

> Digitalizing the entire health cycle from patient booking to chronic disease care

[![License](https://img.shields.io/badge/license-Proprietary-blue.svg)]()
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?logo=typescript)]()
[![Supabase](https://img.shields.io/badge/Supabase-2.45-3ECF8E?logo=supabase)]()
[![Tailwind](https://img.shields.io/badge/Tailwind-4.0-38B2AC?logo=tailwind-css)]()

---

## 🚀 Quick Start

**Get up and running in 5 minutes:**

```bash
# 1. Install dependencies
npm install

# 2. Setup local Supabase (requires Docker)
npm run supabase:setup

# 3. Start development server
npm run dev
```

**Then open:** http://localhost:5173

📖 **Detailed guide:** [QUICKSTART.md](./QUICKSTART.md)

---

## ✨ What's Inside

Mediloop is a comprehensive e-health platform with three integrated portals:

### 🏥 Healthcare Portal
**For patients, doctors, and pharmacists**
- Book teleconsultations with GPs
- Manage prescriptions and pharmacy delivery
- Chronic disease care with automated reminders
- Integration with wearables and health organizations
- Access via `/#/login`

### 💼 Recruitment Portal
**For job applicants**
- Self-service candidate portal
- Track application status in real-time
- Schedule interviews
- Upload and manage documents
- Message HR team directly
- Access via `/#/recruitment/login`

### 👔 HR Portal
**For HR staff and administrators**
- Manage recruitment pipelines
- Review candidate applications
- Schedule and coordinate interviews
- Manage employee records
- Create and publish job postings
- Access via `/#/hr/login`

---

## 🎯 Key Features

- ✅ **Multi-Portal Architecture** - Separate login and dashboards for each user type
- ✅ **Role-Based Access Control** - Granular permissions system
- ✅ **Local Development** - Full Supabase stack running in Docker
- ✅ **Email Testing** - Built-in Inbucket for email verification
- ✅ **Real-Time Updates** - WebSocket-based notifications
- ✅ **Responsive Design** - Mobile-first, works on all devices
- ✅ **Healthcare Integration** - CNS (Luxembourg), Assurance Maladie (France)
- ✅ **Provider Search** - Real-time autocomplete with Overpass API
- ✅ **Shopping Cart** - E-commerce for healthcare products
- ✅ **Blog & Press** - Content management system
- ✅ **Help Center** - 42 articles with search

---

## 📚 Documentation

### Getting Started
- **[QUICKSTART.md](./QUICKSTART.md)** ⭐ - Start here! Complete setup in 5 minutes
- **[SETUP_COMPLETE.md](./SETUP_COMPLETE.md)** - Overview of recent upgrades
- **[QUICK_START.md](./QUICK_START.md)** - Original quickstart guide

### Login & Authentication
- **[LOGIN_SYSTEM_GUIDE.md](./LOGIN_SYSTEM_GUIDE.md)** - Multi-portal login system
- **[PORTAL_ACCESS_GUIDE.md](./PORTAL_ACCESS_GUIDE.md)** - How to access each portal
- **[MULTI_ROLE_ARCHITECTURE.md](./MULTI_ROLE_ARCHITECTURE.md)** - Role system architecture

### Development
- **[SUPABASE_LOCAL_SETUP.md](./SUPABASE_LOCAL_SETUP.md)** - Local Supabase guide
- **[MONOREPO_QUICKSTART.md](./MONOREPO_QUICKSTART.md)** - Project structure
- **[MONOREPO_STRUCTURE.md](./MONOREPO_STRUCTURE.md)** - Detailed architecture

### Backend & Integration
- **[HR_ENDPOINTS_STATUS.md](./HR_ENDPOINTS_STATUS.md)** - HR API endpoints
- **[FRESHDESK_QUICKSTART.md](./FRESHDESK_QUICKSTART.md)** - Customer support integration
- **[AUTH_PAGES_UPDATE.md](./AUTH_PAGES_UPDATE.md)** - Authentication system

---

## 🛠️ Tech Stack

### Frontend
- **React 18.3** - UI library
- **TypeScript 5.5** - Type safety
- **Vite 5.3** - Build tool
- **Tailwind CSS 4.0** - Styling
- **React Router 6.26** - Navigation
- **React Query** - Server state management
- **Motion** - Animations

### Backend
- **Supabase** - Backend-as-a-Service
  - PostgreSQL database
  - Authentication
  - Storage
  - Edge Functions (Deno + Hono)
- **Overpass API** - Healthcare provider search

### UI Components
- **Shadcn/ui** - Component library
- **Radix UI** - Accessible primitives
- **Lucide React** - Icons
- **Recharts** - Data visualization

### Development
- **Docker** - Local Supabase
- **Inbucket** - Email testing
- **ESLint** - Linting
- **PostCSS** - CSS processing

---

## 📁 Project Structure

```
mediloop/
├── components/              # React components
│   ├── ui/                 # Shadcn components
│   ├── patient-dashboard/  # Patient portal
│   ├── settings/           # Settings pages
│   └── ...                 # Other components
│
├── pages/                  # Portal pages
│   ├── RecruitmentDashboard.tsx
│   ├── HRDashboard.tsx
│   └── ...
│
├── packages/               # Monorepo packages
│   ├── ui/                # Shared UI components
│   ├── website/           # Public website pages
│   ├── app/               # Patient app components
│   └── shared/            # Shared utilities
│
├── supabase/
│   ├── functions/         # Edge functions
│   └── config.toml        # Local config
│
├── utils/                 # Utilities
│   └── supabase/         # Supabase config
│
└── styles/               # Global styles
```

---

## 🔑 Key Commands

### Development
```bash
npm run dev              # Start dev server
npm run build           # Build for production
npm run preview         # Preview production build
npm run lint            # Run ESLint
```

### Supabase (Local)
```bash
npm run supabase:setup    # First-time setup
npm run supabase:start    # Start all services
npm run supabase:stop     # Stop services
npm run supabase:status   # Check status
npm run supabase:studio   # Open Studio UI
npm run supabase:reset    # Reset database
```

### Console Utilities
```javascript
// In browser console
window.useLocalSupabase()        // Force local Supabase
window.useProductionSupabase()   // Force production Supabase
window.createHRUser(email, pass, name) // Create HR user
```

---

## 🌐 Important URLs

### Local Development
- **App:** http://localhost:5173
- **Healthcare Login:** http://localhost:5173/#/login
- **Recruitment Login:** http://localhost:5173/#/recruitment/login
- **HR Login:** http://localhost:5173/#/hr/login

### Supabase Services
- **Studio (Database):** http://localhost:54323
- **Inbucket (Email):** http://localhost:54324
- **API:** http://localhost:54321

---

## 🧪 Testing

### Create Test Users

**Healthcare User:**
1. Go to http://localhost:5173/#/signup
2. Fill form and select role (Patient/Doctor/Pharmacist)
3. Check email in Inbucket: http://localhost:54324
4. Verify and login

**Candidate (Job Applicant):**
1. Go to http://localhost:5173/#/careers
2. Click "Apply Now" on any job
3. Complete 7-step application form
4. Create account at final step
5. Check email in Inbucket
6. Login at http://localhost:5173/#/recruitment/login

**HR User:**
```javascript
// In browser console
await window.createHRUser('hr@test.com', 'Password123!', 'Test HR')
// Then login at http://localhost:5173/#/hr/login
```

---

## 🗄️ Database

### Local (Development)
- **Host:** localhost
- **Port:** 54322
- **Database:** postgres
- **Username:** postgres
- **Password:** postgres

### Access Studio
```bash
npm run supabase:studio
# Opens http://localhost:54323
```

### View Emails
```bash
# Open Inbucket
open http://localhost:54324
```

---

## 🔐 Authentication

### User Roles
- **Patient** - Default healthcare user
- **Doctor** - Healthcare provider (can also be patient)
- **Pharmacist** - Pharmacy staff (can also be patient)
- **Candidate** - Job applicant
- **HR** - Human resources staff
- **Superadmin** - Full system access

### Role Rules
- ✅ Doctor can also be Patient
- ✅ Pharmacist can also be Patient
- ❌ Doctor CANNOT be Pharmacist (mutually exclusive)
- ✅ Candidate role is separate from healthcare

---

## 📊 Features by Portal

### Healthcare Portal (`/#/login`)
- 📅 Book GP consultations
- 💊 Prescription management
- 🚚 Pharmacy delivery tracking
- 🩺 Chronic disease care
- ⌚ Wearable integration
- 🏥 Health organization links
- 📱 Teleconsultations
- 📋 Medical history

### Recruitment Portal (`/#/recruitment/login`)
- 📝 Track application status
- 🗓️ Schedule interviews
- 📄 Upload documents
- 💬 Message HR team
- 🔔 Real-time notifications
- 📊 Application timeline
- ✅ Interview confirmations

### HR Portal (`/#/hr/login`)
- 👥 Manage candidates
- 📢 Create job postings
- 🗓️ Interview scheduling
- 📊 Recruitment analytics
- 👔 Employee directory
- ⚙️ Organization settings
- 📧 Candidate messaging
- 🔍 Application review

---

## 🚀 Deployment

### Environment Detection
The app automatically detects the environment:
- **localhost** → Uses local Supabase
- **production domain** → Uses cloud Supabase

No configuration needed! 🎉

### Build
```bash
npm run build
# Output in /dist
```

### Preview Build
```bash
npm run preview
```

---

## 🐛 Troubleshooting

### "Cannot connect to Supabase"
```bash
# Check if Supabase is running
npm run supabase:status

# If not, start it
npm run supabase:start
```

### "Port already in use"
```bash
# Find what's using the port
lsof -i :54321

# Kill it
kill -9 <PID>
```

### "App using production instead of local"
```javascript
// In browser console
window.useLocalSupabase()
// Refresh page
```

### "Docker not running"
```bash
# Start Docker Desktop
# Wait 30 seconds, then:
npm run supabase:start
```

---

## 📈 Project Status

### Completed Features ✅
- Multi-portal login system
- Local Supabase setup
- Healthcare provider search
- Shopping cart & products
- Blog system
- Help center (42 articles)
- Careers & recruitment
- Press releases
- Cookie preferences
- Country selector
- Email verification

### In Progress 🚧
- Payment integration
- Wearable device sync
- Advanced analytics
- Mobile app (React Native)

---

## 🤝 Contributing

This is a proprietary project. For internal team members:

1. Create a feature branch
2. Make your changes
3. Test locally
4. Submit PR for review

---

## 📞 Support

### Documentation
- Check the docs in the root directory
- Review troubleshooting sections
- Search existing issues

### Team
- Slack: #mediloop-dev
- Email: dev@mediloop.com

---

## 📝 License

Proprietary - All Rights Reserved

Copyright © 2025 Mediloop. All rights reserved.

---

## 🎉 Ready to Start?

```bash
# Install dependencies
npm install

# Setup local Supabase
npm run supabase:setup

# Start developing!
npm run dev
```

**Read the [QUICKSTART.md](./QUICKSTART.md) for detailed instructions.**

---

**Built with ❤️ by the Mediloop team**

*Last updated: November 15, 2025*
