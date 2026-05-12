# 📝 How to Add New Translations

## Quick Guide for Adding Translation Keys

### Step 1: Add to English (Reference Language)

Open `/translations/en.ts` and add your key in the appropriate section:

```typescript
export default {
  // ... existing code ...
  
  myNewSection: {
    myNewKey: 'My new English text',
    anotherKey: 'Text with {{placeholder}}',
  },
  
  // ... existing code ...
};
```

### Step 2: Add to All Other Languages

Add the **same key** to:
- `/translations/fr.ts` (French)
- `/translations/it.ts` (Italian)
- `/translations/lu.ts` (Luxembourgish)
- `/translations/de-full.ts` (German)

**Example for French:**
```typescript
export default {
  // ... existing code ...
  
  myNewSection: {
    myNewKey: 'Mon nouveau texte français',
    anotherKey: 'Texte avec {{placeholder}}',
  },
  
  // ... existing code ...
};
```

### Step 3: Validate

Run the validation script to check for missing keys:

```bash
npm run validate:translations
```

This will tell you if you missed any keys in any language.

### Step 4: Use in Your Component

```tsx
import { useLanguage } from '../contexts/LanguageContext';

function MyComponent() {
  const { t } = useLanguage();
  
  return (
    <div>
      <h1>{t('myNewSection.myNewKey')}</h1>
      <p>{t('myNewSection.anotherKey', { placeholder: 'value' })}</p>
    </div>
  );
}
```

---

## 📋 Translation Guidelines

### 1. Key Naming Convention

✅ **Good:**
```typescript
{
  hero: {
    title: 'Welcome',
    subtitle: 'Get started today',
  }
}
```

❌ **Bad:**
```typescript
{
  'hero-title': 'Welcome',  // Don't use dashes
  HeroSubtitle: 'Get started',  // Don't use PascalCase
}
```

**Rules:**
- Use `camelCase` for keys
- Use nested objects for organization
- Be descriptive: `bookAppointment` not `btn1`

### 2. Placeholders

Use `{{variableName}}` for dynamic content:

```typescript
// Translation file
greeting: 'Hello {{name}}, you have {{count}} messages'

// Component
t('greeting', { name: 'John', count: 5 })
// Result: "Hello John, you have 5 messages"
```

### 3. Organizing Keys

Group related translations together:

```typescript
{
  hero: {
    // All hero section translations
  },
  features: {
    // All feature translations
  },
  footer: {
    // All footer translations
  }
}
```

### 4. Pluralization (Advanced)

For handling singular/plural:

```typescript
// Translation file
items: 'You have {{count}} item',
items_plural: 'You have {{count}} items',

// Component
t('items', { count: 1 })  // "You have 1 item"
t('items', { count: 5 })  // "You have 5 items"
```

---

## 🎯 Common Use Cases

### Simple Text
```typescript
// Translation
welcome: 'Welcome to Mediloop'

// Usage
<h1>{t('welcome')}</h1>
```

### With Variables
```typescript
// Translation
greeting: 'Hello, {{name}}!'

// Usage
<p>{t('greeting', { name: user.name })}</p>
```

### With Multiple Variables
```typescript
// Translation
appointment: 'Your appointment with {{doctor}} is on {{date}} at {{time}}'

// Usage
<p>{t('appointment', { 
  doctor: 'Dr. Smith', 
  date: 'Jan 5', 
  time: '3:00 PM' 
})}</p>
```

### Conditional Text
```typescript
// Translation
status: {
  active: 'Your account is active',
  inactive: 'Your account is inactive',
  pending: 'Your account is pending',
}

// Usage
<p>{t(`status.${accountStatus}`)}</p>
```

---

## ⚠️ Common Mistakes

### Mistake 1: Forgetting a Language
❌ Added key to `en.ts` but forgot `fr.ts`

**Solution:** Always run `npm run validate:translations` after adding keys

### Mistake 2: Typo in Key Name
❌ Translation: `bookAppointment`, Usage: `t('bookApointment')`

**Solution:** Copy-paste keys from translation file, or use TypeScript types (future feature)

### Mistake 3: Wrong Placeholder Syntax
❌ `'Hello {name}'` or `'Hello ${name}'`  
✅ `'Hello {{name}}'`

**Solution:** Always use double curly braces `{{variable}}`

### Mistake 4: Nested Objects Too Deep
❌ `hero.section1.subsection.title.main.text` (too deep!)  
✅ `hero.section1Title` (better)

**Solution:** Keep nesting to 2-3 levels max

---

## 🔍 Finding Existing Keys

### Method 1: Search the Translation File
Open `/translations/en.ts` and use Ctrl+F / Cmd+F to search for keywords

### Method 2: Use Your IDE
Search across all translation files for a word to see where it's used

### Method 3: Check Component Code
Look at similar components to see what keys they use

---

## 🚀 Pro Tips

### Tip 1: Reuse Keys When Possible
Don't create duplicate keys for the same text:

✅ **Good:**
```typescript
common: {
  save: 'Save',
  cancel: 'Cancel',
}
```

Then use `t('common.save')` everywhere instead of creating `editForm.save`, `createForm.save`, etc.

### Tip 2: Keep Translations Short
❌ `hero.slide1.mainTitle.primaryText.leftSide`  
✅ `hero.slide1Title`

### Tip 3: Use Descriptive Names
❌ `text1`, `btn2`, `msg3`  
✅ `welcomeMessage`, `bookButton`, `errorNotification`

### Tip 4: Document Complex Keys
```typescript
// Translation file with comments
{
  // Used in Hero section slide 1
  hero: {
    slide1Title: 'Welcome',
    // {{doctorName}} is the doctor's full name
    slide1Subtitle: 'Book with {{doctorName}}',
  }
}
```

---

## 📊 Current Translation Stats

Run this to see stats:
```bash
npm run validate:translations
```

**Current Structure:**
- **EN**: ~2,700 lines (reference)
- **FR**: ~2,700 lines
- **IT**: ~2,700 lines
- **LU**: ~2,700 lines
- **DE**: ~1,750 lines

---

## 🎓 Need Help?

1. **Check existing translations:** Look at `/translations/en.ts` for examples
2. **Run validation:** `npm run validate:translations`
3. **Read the docs:** `/translations/README-i18next.md`
4. **Check migration guide:** `/MIGRATION-GUIDE-i18next.md`

---

**Last Updated:** December 27, 2024  
**Version:** 1.0 (i18next migration)
