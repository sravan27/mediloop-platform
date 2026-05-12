# ⚡ Monorepo Quick Start Guide

**TL;DR:** Your project is now organized into packages. Import components from packages instead of individual files.

---

## 🎯 5-Minute Overview

### Before (Old Way)
```tsx
import { Button } from "./components/ui/button";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { BlogPage } from "./components/BlogPage";
import { PatientDashboard } from "./components/patient-dashboard/PatientDashboard";
import { useCart } from "./contexts/CartContext";
```

### After (New Way)
```tsx
import { Button, Header, Footer } from "./packages/ui";
import { BlogPage } from "./packages/website";
import { PatientDashboard } from "./packages/app";
import { useCart } from "./packages/shared";
```

**Benefits:** Cleaner imports, clear package boundaries, easier refactoring.

---

## 📦 The 4 Packages

| Package | Purpose | Examples |
|---------|---------|----------|
| `packages/ui` | Shared UI components | Button, Card, Header, Footer |
| `packages/website` | Marketing pages | BlogPage, CareersPage, HeroSection |
| `packages/app` | Patient dashboard | PatientDashboard, PersonalDetails |
| `packages/shared` | Utilities & contexts | useAuth, useCart, createClient |

---

## 🚀 Common Tasks

### Task 1: Import a Component

**Old:**
```tsx
import { Button } from "./components/ui/button";
```

**New:**
```tsx
import { Button } from "./packages/ui";
```

---

### Task 2: Create a New Page

**Step 1:** Create the component
```tsx
// /components/NewPage.tsx
export default function NewPage() {
  return <div>New Page</div>;
}
```

**Step 2:** Export from the website package
```tsx
// /packages/website/index.ts
export { default as NewPage } from '../../components/NewPage';
```

**Step 3:** Use it in App.tsx
```tsx
import { NewPage } from './packages/website';

<Route path="/new" element={<Layout><NewPage /></Layout>} />
```

---

### Task 3: Create a Reusable Component

**Step 1:** Create in `/components/`
```tsx
// /components/StatusBadge.tsx
export function StatusBadge({ status }: { status: string }) {
  return <span className="badge">{status}</span>;
}
```

**Step 2:** Export from UI package
```tsx
// /packages/ui/index.ts
export { StatusBadge } from '../../components/StatusBadge';
```

**Step 3:** Use anywhere
```tsx
import { StatusBadge } from './packages/ui';

<StatusBadge status="Active" />
```

---

### Task 4: Add a Patient Feature

**Step 1:** Create in `/components/patient-dashboard/`
```tsx
// /components/patient-dashboard/MedicationReminders.tsx
export default function MedicationReminders() {
  return <div>Your Medications</div>;
}
```

**Step 2:** Export from app package
```tsx
// /packages/app/index.ts
export { default as MedicationReminders } from '../../components/patient-dashboard/MedicationReminders';
```

**Step 3:** Use in dashboard
```tsx
import { MedicationReminders } from './packages/app';

<MedicationReminders />
```

---

## 🎨 Styling Guide

All components use the **teal-cyan gradient** theme:

```tsx
// Good ✅
<div className="bg-gradient-to-r from-teal-500 to-cyan-500">
  Gradient Background
</div>

// Also Good ✅
<button style={{
  background: 'linear-gradient(to right, #14b8a6, #06b6d4)'
}}>
  Gradient Button
</button>
```

**Standard Card:**
```tsx
<div className="bg-white rounded-xl shadow-md p-6 border border-gray-100">
  Card Content
</div>
```

**Standard Button:**
```tsx
<button className="bg-gradient-to-r from-teal-500 to-cyan-500 text-white px-6 py-3 rounded-lg hover:opacity-90 transition-opacity">
  Click Me
</button>
```

---

## 🛠️ Decision Tree: Which Package?

```
Creating a new component?
│
├─ Is it used in BOTH website AND app?
│  └─ YES → /packages/ui/
│
├─ Is it a public-facing page?
│  └─ YES → /packages/website/
│
├─ Is it for authenticated patients?
│  └─ YES → /packages/app/
│
└─ Is it a utility or context?
   └─ YES → /packages/shared/
```

---

## ✅ Do's and ❌ Don'ts

### ✅ DO

- Import from packages: `import { X } from './packages/ui'`
- Create components in `/components/` directory
- Export new components through package index files
- Keep styling consistent with teal-cyan theme
- Use existing UI components before creating new ones

### ❌ DON'T

- Import from `/packages/` directly (always use index.ts)
- Create files inside `/packages/` folders (use `/components/`)
- Mix website and app-specific code
- Create duplicate components
- Skip adding exports to package index files

---

## 🔍 Finding Components

**"Where is the Button component?"**
```tsx
import { Button } from './packages/ui';
```

**"Where is the BlogPage?"**
```tsx
import { BlogPage } from './packages/website';
```

**"Where is useCart?"**
```tsx
import { useCart } from './packages/shared';
```

**"Where is PatientDashboard?"**
```tsx
import { PatientDashboard } from './packages/app';
```

---

## 🐛 Troubleshooting

### Error: "Cannot find module './packages/ui'"

**Cause:** Component not exported in package index  
**Fix:** Add export to `/packages/ui/index.ts`:
```tsx
export { MyComponent } from '../../components/MyComponent';
```

---

### Error: "Circular dependency detected"

**Cause:** Lower-level package importing from higher-level  
**Fix:** Check dependency rules:
- ✅ website/app can import from ui/shared
- ❌ ui/shared cannot import from website/app

---

### Error: Type error on import

**Cause:** Type not exported properly  
**Fix:** Export types in package index:
```tsx
export type { MyType } from '../../types/myType';
```

---

## 📚 Full Documentation

For detailed information, see:
- **MONOREPO_STRUCTURE.md** - Visual diagrams and full component list
- **MONOREPO_MIGRATION_GUIDE.md** - Complete migration guide
- **packages/README.md** - Package documentation

---

## 🎓 Examples

### Example 1: Simple Page Import

```tsx
// App.tsx
import { BlogPage, CareersPage, ContactPage } from './packages/website';

<Routes>
  <Route path="/blog" element={<Layout><BlogPage /></Layout>} />
  <Route path="/careers" element={<Layout><CareersPage /></Layout>} />
  <Route path="/contact" element={<Layout><ContactPage /></Layout>} />
</Routes>
```

---

### Example 2: Mixed Package Imports

```tsx
// Some component file
import { Button, Card, Header } from './packages/ui';
import { HeroSection, StatsSection } from './packages/website';
import { useAuth, useCart } from './packages/shared';

function MyComponent() {
  const { user } = useAuth();
  const { cart } = useCart();
  
  return (
    <div>
      <Header />
      <Card>
        <HeroSection />
        <StatsSection />
        <Button>Click me</Button>
      </Card>
    </div>
  );
}
```

---

### Example 3: Creating Feature with Multiple Components

```tsx
// 1. Create components
// /components/FeatureCard.tsx
export function FeatureCard({ title }: { title: string }) {
  return <div className="card">{title}</div>;
}

// /components/FeaturePage.tsx
import { FeatureCard } from './FeatureCard';
export default function FeaturePage() {
  return <FeatureCard title="Feature" />;
}

// 2. Export from packages
// /packages/ui/index.ts
export { FeatureCard } from '../../components/FeatureCard';

// /packages/website/index.ts
export { default as FeaturePage } from '../../components/FeaturePage';

// 3. Use in App
// App.tsx
import { FeaturePage } from './packages/website';
<Route path="/feature" element={<Layout><FeaturePage /></Layout>} />
```

---

## 💡 Pro Tips

1. **Barrel Imports:** Import multiple components at once
   ```tsx
   import { Button, Card, Input, Select, Dialog } from './packages/ui';
   ```

2. **Consistent Naming:** Use same name for component and export
   ```tsx
   // Good ✅
   export { Header } from '../../components/Header';
   
   // Confusing ❌
   export { Header as MainHeader } from '../../components/Header';
   ```

3. **Type Safety:** Import types along with components
   ```tsx
   import { Button } from './packages/ui';
   import type { ButtonProps } from './packages/ui';
   ```

4. **Tree Shaking:** Only import what you need
   ```tsx
   // Good ✅
   import { Button } from './packages/ui';
   
   // Wasteful ❌
   import * as UI from './packages/ui';
   ```

---

## 🔗 Quick Links

- `/packages/ui/index.ts` - See all UI components
- `/packages/website/index.ts` - See all website pages
- `/packages/app/index.ts` - See all app features
- `/packages/shared/index.ts` - See all utilities

---

## ⚡ One-Liner Summary

**Old imports:** Deep file paths everywhere  
**New imports:** Clean package imports  
**Result:** Better organization, easier to maintain, ready for scaling

---

**That's it!** Start importing from packages and enjoy cleaner code. 🎉
