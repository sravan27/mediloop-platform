# 🚀 Monorepo Cheat Sheet

**Quick reference for daily development**

---

## 📦 Import Syntax

```tsx
// UI Components
import { Button, Card, Header, Footer } from './packages/ui';

// Website Pages
import { BlogPage, CareersPage, HeroSection } from './packages/website';

// App Components
import { PatientDashboard, PersonalDetails } from './packages/app';

// Shared Utils
import { useAuth, useCart, createClient } from './packages/shared';
```

---

## 🎯 Which Package?

| I'm creating... | Package |
|----------------|---------|
| Reusable button/card/dialog | `ui` |
| Marketing page | `website` |
| Patient dashboard feature | `app` |
| Utility function | `shared` |
| Context provider | `shared` |

---

## 📝 Create Component in 3 Steps

### Step 1: Create
```tsx
// /components/MyComponent.tsx
export function MyComponent() {
  return <div>Hello</div>;
}
```

### Step 2: Export
```tsx
// /packages/ui/index.ts (or website/app)
export { MyComponent } from '../../components/MyComponent';
```

### Step 3: Use
```tsx
import { MyComponent } from './packages/ui';
```

---

## 🎨 Standard Styles

### Gradient
```tsx
className="bg-gradient-to-r from-teal-500 to-cyan-500"
```

### Card
```tsx
className="bg-white rounded-xl shadow-md p-6 border border-gray-100"
```

### Button
```tsx
className="bg-gradient-to-r from-teal-500 to-cyan-500 text-white px-6 py-3 rounded-lg hover:opacity-90"
```

---

## 🔍 Find Component

| Component | Import |
|-----------|--------|
| Button | `./packages/ui` |
| Header | `./packages/ui` |
| BlogPage | `./packages/website` |
| PatientDashboard | `./packages/app` |
| useAuth | `./packages/shared` |
| useCart | `./packages/shared` |

---

## ⚠️ Common Errors

### "Cannot find module"
**Fix:** Add export to package index.ts

### "Circular dependency"
**Fix:** Check dependency order (ui/shared can't import from website/app)

### Type error
**Fix:** Export type: `export type { MyType } from '...'`

---

## ✅ Quick Checklist

- [ ] Create component in `/components/`
- [ ] Export from package `index.ts`
- [ ] Import using package path
- [ ] Use teal-cyan colors
- [ ] Follow existing patterns

---

## 🔗 Full Docs

- **Quick Start:** `MONOREPO_QUICKSTART.md`
- **Structure:** `MONOREPO_STRUCTURE.md`
- **Migration:** `MONOREPO_MIGRATION_GUIDE.md`
- **Setup:** `MONOREPO_SETUP_COMPLETE.md`

---

**Keep this handy! 📌**
