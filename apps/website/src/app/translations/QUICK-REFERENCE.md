# 🚀 i18next Quick Reference Card

## 📦 Installation (First Time Only)

```bash
npm install
npm run dev
```

---

## 🔍 Validate Translations

**Before committing translation changes:**

```bash
npm run validate:translations
```

This checks for:
- ❌ Missing keys
- ❌ Broken placeholders
- ❌ Inconsistencies

---

## ➕ Adding a New Translation

### 1️⃣ Add to English (Reference)
```typescript
// translations/en.ts
export default {
  mySection: {
    myNewKey: 'Hello {{name}}!',
  }
};
```

### 2️⃣ Add to All Other Languages
```typescript
// translations/fr.ts
mySection: {
  myNewKey: 'Bonjour {{name}} !',
}

// translations/de-full.ts
mySection: {
  myNewKey: 'Hallo {{name}}!',
}

// translations/it.ts  
mySection: {
  myNewKey: 'Ciao {{name}}!',
}

// translations/lu.ts
mySection: {
  myNewKey: 'Moien {{name}}!',
}
```

### 3️⃣ Validate
```bash
npm run validate:translations
```

### 4️⃣ Use in Component
```tsx
import { useLanguage } from '../contexts/LanguageContext';

function MyComponent() {
  const { t } = useLanguage();
  return <h1>{t('mySection.myNewKey', { name: 'John' })}</h1>;
}
```

---

## 🎯 Common Usage Patterns

### Simple Text
```tsx
const { t } = useLanguage();
<h1>{t('hero.title')}</h1>
```

### With Variables
```tsx
<p>{t('greeting', { name: 'John', age: 25 })}</p>
// Translation: "Hello {{name}}, you are {{age}} years old"
```

### Change Language
```tsx
const { setLanguage } = useLanguage();
<button onClick={() => setLanguage('fr')}>Français</button>
```

### Get Current Language
```tsx
const { currentLanguage } = useLanguage();
<p>Current: {currentLanguage.name}</p> // "English", "Français", etc.
```

---

## ⚠️ Common Mistakes

### ❌ Wrong Placeholder Syntax
```typescript
// WRONG:
'Hello {name}'
'Hello ${name}'

// CORRECT:
'Hello {{name}}'
```

### ❌ Forgot a Language
```bash
# Added to en.ts, forgot fr.ts
# FIX: Run validation to catch this
npm run validate:translations
```

### ❌ Typo in Key
```tsx
// Translation: bookAppointment
// Usage: t('bookApointment') // typo!
// FIX: Copy-paste keys from translation file
```

---

## 🛠️ Useful Commands

```bash
# Validate all translations
npm run validate:translations

# Start dev server
npm run dev

# Build for production
npm run build

# Split translations (future use)
npm run split:translations
```

---

## 📁 File Locations

| File | Purpose |
|------|---------|
| `/translations/en.ts` | English (reference) |
| `/translations/fr.ts` | French |
| `/translations/de-full.ts` | German |
| `/translations/it.ts` | Italian |
| `/translations/lu.ts` | Luxembourgish |

---

## 🆘 Help Resources

| Question | Document |
|----------|----------|
| How do I add translations? | `/translations/HOW-TO-ADD-TRANSLATIONS.md` |
| What changed in migration? | `/MIGRATION-GUIDE-i18next.md` |
| Full i18next docs | `/translations/README-i18next.md` |
| High-level overview | `/I18NEXT-MIGRATION-SUMMARY.md` |

---

## 🐛 Quick Troubleshooting

### App won't start?
```bash
rm -rf node_modules package-lock.json
npm install
npm run dev
```

### Translation not showing?
1. Check key exists in translation file
2. Check for typos in key name
3. Run `npm run validate:translations`
4. Check browser console for errors

### Language not changing?
1. Clear localStorage: `localStorage.clear()`
2. Refresh browser
3. Try again

---

## ✅ Pre-Commit Checklist

Before committing translation changes:

- [ ] Added key to ALL 5 languages (en, fr, de, it, lu)
- [ ] Ran `npm run validate:translations` ✅
- [ ] Tested in browser (language switching works)
- [ ] No console errors
- [ ] Placeholders use `{{variable}}` syntax

---

## 📞 Need More Help?

Run validation for detailed error messages:
```bash
npm run validate:translations
```

Or read the full docs:
- `/translations/HOW-TO-ADD-TRANSLATIONS.md`
- `/MIGRATION-GUIDE-i18next.md`

---

**Last Updated:** December 27, 2024  
**Version:** i18next 23.7.0
