# Mediloop Translation System (i18next)

## 📦 What Changed?

We've migrated from a custom translation implementation to **i18next**, an industry-standard i18n library. This brings:

✅ **Better maintainability** - Standard library with great docs  
✅ **Namespace support** - Split large files into smaller, focused files  
✅ **Translation tools** - Compatible with Tolgee, Weblate, Crowdin, etc.  
✅ **Better fallbacks** - Built-in English fallback for missing translations  
✅ **Type safety** - TypeScript support out of the box  

## 🚀 Current Status

### Phase 1: ✅ COMPLETE - Basic i18next Integration
- ✅ Installed i18next, react-i18next, i18next-browser-languagedetector
- ✅ Created i18n configuration (`/i18n.ts`)
- ✅ Updated LanguageContext to use i18next
- ✅ Maintained backward compatibility - all existing code still works!
- ✅ Created validation script (`/scripts/validate-translations.js`)

### Phase 2: 🚧 TODO - Split into Namespaces
Currently, all translations are in monolithic files (2700+ lines each). We need to split them into:

```
/translations
  /en
    - common.ts       (~200 lines: nav, header, footer, buttons)
    - home.ts         (~300 lines: hero, features, stats, testimonials)
    - services.ts     (~400 lines: teleconsult, prescriptions, delivery, chronic care)
    - pages.ts        (~300 lines: about, contact, how it works, why mediloop)
    - forPatients.ts  (~150 lines)
    - forProviders.ts (~150 lines)
    - forPharmacies.ts (~200 lines)
    - legal.ts        (~400 lines: privacy, terms, cookies, legal notice)
    - safety.ts       (~200 lines: safety, guidelines)
    - rewards.ts      (~150 lines)
  /fr
    - (same structure)
  /it
    - (same structure)
  /lu
    - (same structure)
  /de
    - (same structure)
```

### Phase 3: 🔮 FUTURE - Translation Management Tool
Options:
- **Tolgee** (Open-source, self-hosted, translation memory)
- **Weblate** (Open-source, translation memory, checks)
- **Crowdin** (Best UX, $40/month)
- **Lokalise** (Good for tech teams, $120/month)

## 🛠️ How to Use

### Basic Usage (Same as Before)

```tsx
import { useLanguage } from '../contexts/LanguageContext';

function MyComponent() {
  const { t, currentLanguage, setLanguage } = useLanguage();
  
  return (
    <div>
      <h1>{t('hero.slide1Title')}</h1>
      <p>{t('hero.slide1Description')}</p>
      
      {/* With parameters */}
      <p>{t('greeting', { name: 'John' })}</p>
      
      {/* Current language */}
      <p>Current: {currentLanguage.name}</p>
      
      {/* Change language */}
      <button onClick={() => setLanguage('fr')}>Français</button>
    </div>
  );
}
```

### New: Using Namespaces (After Phase 2)

```tsx
import { useNamespacedTranslation } from '../contexts/LanguageContext';

function HomePage() {
  const { t } = useNamespacedTranslation('home');
  
  return (
    <div>
      {/* No need to prefix with 'hero' anymore! */}
      <h1>{t('hero.slide1Title')}</h1>
    </div>
  );
}
```

### New: JSX Translations with Trans Component

```tsx
import { useLanguage } from '../contexts/LanguageContext';

function MyComponent() {
  const { Trans } = useLanguage();
  
  return (
    <Trans i18nKey="greeting">
      Hello <strong>{{name}}</strong>, welcome!
    </Trans>
  );
}
```

## 🔍 Validation

Run the validation script to check for issues:

```bash
node scripts/validate-translations.js
```

This checks:
- ✅ Missing keys across locales
- ✅ Extra keys not in English
- ✅ Broken placeholder syntax (`{{variable}}`)
- ✅ Mismatched braces

## 📝 Adding New Translations

### Option 1: Manual (Current)

1. Add the key to `/translations/en.ts`
2. Add the same key to `/translations/fr.ts`, `/translations/it.ts`, etc.
3. Run `node scripts/validate-translations.js` to check

### Option 2: Using a Translation Tool (Recommended for Future)

1. Add keys to English only
2. Import to Tolgee/Weblate/Crowdin
3. Translators translate in the UI
4. Export back to code
5. Auto-validation in CI

## 🧪 Testing

1. **Manual Testing:**
   - Change language in the app
   - Check that all text updates
   - Check browser console for warnings

2. **Automated Testing:**
   ```bash
   npm run validate:translations  # TODO: Add to package.json
   ```

## 🚨 Common Issues

### Issue: Translation shows key instead of text
**Solution:** Check that:
1. The key exists in the translation file
2. The key path is correct (e.g., `hero.slide1Title`, not `slide1Title`)
3. Run validation script to find missing keys

### Issue: Placeholders not working
**Solution:** Check that:
1. Placeholders use `{{variable}}` format (double braces)
2. You pass the variable in the params object: `t('greeting', { variable: 'value' })`

### Issue: Language not changing
**Solution:** Check that:
1. i18next is initialized (`import '../i18n'` in LanguageContext)
2. Language code is correct ('en', 'fr', 'it', 'lu', 'de')
3. Check browser console for errors

## 📚 Resources

- [i18next Documentation](https://www.i18next.com/)
- [react-i18next Documentation](https://react.i18next.com/)
- [i18next Best Practices](https://www.i18next.com/principles/best-practices)

## 🎯 Next Steps

1. ✅ **Done:** Install and configure i18next
2. ✅ **Done:** Create validation script
3. **TODO:** Split translations into namespaces (use `/scripts/split-translations.js`)
4. **TODO:** Update all components to use namespaced translations
5. **TODO:** Set up translation management tool (Tolgee/Crowdin)
6. **TODO:** Add CI validation to GitHub Actions
7. **TODO:** Document translation workflow for the team

---

**Last Updated:** December 27, 2024  
**Migration Status:** Phase 1 Complete ✅
