# 🚀 Monorepo Migration Guide

## Overview

Your Mediloop project is now **monorepo-ready**! The code is organized into logical packages that separate concerns and make it easy to share components between your marketing website and patient app.

---

## ✅ What's Been Done

### 1. **Package Structure Created**
```
/packages/
├── ui/          # Shared component library
├── website/     # Marketing website
├── app/         # Patient application
└── shared/      # Shared utilities & contexts
```

### 2. **Barrel Exports Added**
Each package has an `index.ts` that exports all its components:
- `/packages/ui/index.ts` - UI components
- `/packages/website/index.ts` - Website pages
- `/packages/app/index.ts` - App screens
- `/packages/shared/index.ts` - Utilities & contexts

### 3. **App.tsx Updated**
The main entry point now imports from the monorepo packages instead of individual files.

**Before:**
```tsx
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { BlogPage } from "./components/BlogPage";
```

**After:**
```tsx
import { Header, Footer } from "./packages/ui";
import { BlogPage } from "./packages/website";
```

---

## 📦 Package Breakdown

### `/packages/ui` - Shared UI Library
**Purpose:** Components used across website AND app

**Contains:**
- Shadcn/ui components (Button, Card, Dialog, etc.)
- Layout (Header, Footer, HeaderWithLists)
- Navigation (CountrySelector, LanguageSelector)
- Cart UI (CartButton, CartPreview)
- Dialogs (AuthDialog, AddToListDialog)
- Widgets (CookieBanner, FreshchatWidget)

**When to add here:**
- Component is used in both website and app
- Component is purely UI (no business logic)
- Component follows the teal-cyan design system

---

### `/packages/website` - Marketing Website
**Purpose:** Public-facing pages and content

**Contains:**
- Main pages (About, Blog, Careers, Contact)
- Solution pages (ForPatients, ForProviders, etc.)
- Product pages (Products, ProductDetail, Rewards)
- Home sections (Hero, Features, Stats)
- Forms (JobApplication)
- Admin (PressAdmin)

**When to add here:**
- Page is public-facing (no authentication required)
- Component is marketing/content-focused
- Component is specific to website (not reused in app)

---

### `/packages/app` - Patient Application
**Purpose:** Authenticated patient features

**Contains:**
- Patient Dashboard
- Settings (CNSCardScanner, PersonalDetails, Profile)
- Future: Appointments, Prescriptions, Health Records

**When to add here:**
- Component requires authentication
- Component is patient-specific functionality
- Component is NOT used on the marketing website

---

### `/packages/shared` - Shared Code
**Purpose:** Utilities, contexts, and types used everywhere

**Contains:**
- Contexts (AuthContext, CartContext, ListsContext)
- Utilities (articles, cart, drafts)
- Types (cart types, etc.)
- Supabase client

**When to add here:**
- Code is used by multiple packages
- Global state/context
- Type definitions
- API clients

---

## 🎯 How to Use This Structure

### Creating a New Component

**Step 1: Decide which package it belongs to**
```
Is it reusable UI? → /packages/ui/
Is it a website page? → /packages/website/
Is it an app feature? → /packages/app/
Is it a utility? → /packages/shared/
```

**Step 2: Create the component in `/components/`**
```tsx
// /components/NewFeature.tsx
export default function NewFeature() {
  return <div>My new feature</div>;
}
```

**Step 3: Export it from the appropriate package**
```tsx
// /packages/website/index.ts
export { default as NewFeature } from '../../components/NewFeature';
```

**Step 4: Import it using the package**
```tsx
// /App.tsx or any other file
import { NewFeature } from './packages/website';
```

---

### Importing Components

**Old Way (Still Works):**
```tsx
import { Button } from "./components/ui/button";
import { Header } from "./components/Header";
import { BlogPage } from "./components/BlogPage";
```

**New Way (Recommended):**
```tsx
import { Button, Header } from "./packages/ui";
import { BlogPage } from "./packages/website";
```

**Benefits:**
- ✅ Clear which package a component belongs to
- ✅ Easier to refactor and move code
- ✅ Prevents circular dependencies
- ✅ Prepares for real monorepo migration

---

## 🔄 Current State vs. Future State

### Current (Figma Make Environment)
```tsx
// All components still in /components/
// Packages use relative imports
import { Button } from '../../components/ui/button';
```

### Future (Real Monorepo)
```tsx
// Each package is a separate npm package
import { Button } from '@mediloop/ui';
import { BlogPage } from '@mediloop/website';
```

---

## 🚀 Migrating to a Real Monorepo

When you're ready to move to production, follow these steps:

### Step 1: Choose Your Tool
- **NPM Workspaces** (Simple, built-in)
- **pnpm Workspaces** (Faster, efficient)
- **Turborepo** (Best performance, caching)

### Step 2: Create Package Structure

**Option A: NPM Workspaces**
```json
// Root package.json
{
  "name": "mediloop",
  "private": true,
  "workspaces": [
    "packages/*"
  ]
}
```

```json
// packages/ui/package.json
{
  "name": "@mediloop/ui",
  "version": "1.0.0",
  "main": "./index.ts",
  "dependencies": {
    "react": "^18.0.0"
  }
}
```

**Option B: Turborepo**
```json
// turbo.json
{
  "$schema": "https://turbo.build/schema.json",
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    }
  }
}
```

### Step 3: Update Import Paths

**Find/Replace across entire project:**
```
Find:    import { Button } from './packages/ui'
Replace: import { Button } from '@mediloop/ui'

Find:    import { BlogPage } from './packages/website'
Replace: import { BlogPage } from '@mediloop/website'
```

### Step 4: Configure TypeScript

```json
// tsconfig.json
{
  "compilerOptions": {
    "paths": {
      "@mediloop/ui": ["./packages/ui"],
      "@mediloop/website": ["./packages/website"],
      "@mediloop/app": ["./packages/app"],
      "@mediloop/shared": ["./packages/shared"]
    }
  }
}
```

### Step 5: Set Up Build Pipeline

```json
// package.json scripts
{
  "scripts": {
    "build": "turbo run build",
    "dev": "turbo run dev --parallel",
    "deploy:website": "cd packages/website && npm run deploy",
    "deploy:app": "cd packages/app && npm run deploy"
  }
}
```

---

## 🎨 Design System Consistency

All components follow the **teal-cyan gradient** theme:

**Colors (from `/styles/globals.css`):**
```css
--gradient-start: #14b8a6; /* teal-500 */
--gradient-end: #06b6d4;   /* cyan-500 */
```

**When creating new components:**
1. Use existing UI components from `/packages/ui`
2. Follow card, button, and header patterns
3. Apply gradient classes: `.from-teal-500 .to-cyan-500`
4. Use inline styles when Tailwind v4 has issues

**Style Inheritance:**
- Website pages → Use website package components
- App screens → Use app package components
- Both → Use UI package components

---

## 📁 File Organization Rules

### DO ✅
- Create components in `/components/` directory
- Export them through appropriate `/packages/*/index.ts`
- Import using package paths
- Keep related components together
- Follow naming conventions

### DON'T ❌
- Create files directly in `/packages/` folders
- Skip adding exports to package index files
- Mix website and app-specific code
- Create duplicate components

---

## 🧪 Testing the Structure

**Verify imports work:**
```tsx
// This should work without errors
import { Button, Card, Header } from './packages/ui';
import { BlogPage, CareersPage } from './packages/website';
import { PatientDashboard } from './packages/app';
import { useAuth, useCart } from './packages/shared';
```

**Check for circular dependencies:**
- UI should NOT import from website or app
- Shared should NOT import from UI, website, or app
- Website and app CAN import from UI and shared

---

## 🐛 Troubleshooting

### Issue: "Cannot find module"
**Solution:** Make sure the component is exported in the package's `index.ts`

### Issue: Circular dependency error
**Solution:** Check that lower-level packages (ui, shared) aren't importing from higher-level ones (website, app)

### Issue: Type errors after import
**Solution:** Ensure types are exported properly:
```tsx
export type { MyType } from './types';
```

---

## 📊 Benefits Recap

✅ **Clear Separation** - Website vs App code is distinct  
✅ **Shared Components** - No duplication of UI code  
✅ **Better Organization** - Easy to find and maintain code  
✅ **Team Collaboration** - Different teams can own packages  
✅ **Independent Deployment** - Deploy website and app separately  
✅ **Performance** - Website stays lightweight  
✅ **Future-Proof** - Easy to migrate to real monorepo  

---

## 📝 Next Steps

1. ✅ **Done:** Package structure created
2. ✅ **Done:** App.tsx updated to use packages
3. 🔄 **Optional:** Update other files to import from packages
4. 🔄 **When ready:** Migrate to real monorepo (NPM/pnpm/Turborepo)
5. 🔄 **Future:** Set up separate deployments for website and app

---

## 💡 Questions?

**"Should I update all imports now?"**
No - the old imports still work. Update gradually as you work on files.

**"Can I still create components the old way?"**
Yes - just remember to export them through the appropriate package.

**"When should I migrate to a real monorepo?"**
When you're ready to deploy separately or when team collaboration requires it.

**"Will this break anything?"**
No - all existing imports still work. This is purely additive.

---

**Created:** November 10, 2025  
**Structure:** Monorepo-ready for easy migration  
**Compatibility:** 100% backward compatible
