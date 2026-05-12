# 📦 i18next Installation Instructions

## ⚡ Quick Start (3 Steps)

### Step 1: Install Dependencies
```bash
npm install
```

This installs:
- `i18next` - Core translation engine
- `react-i18next` - React bindings  
- `i18next-browser-languagedetector` - Auto language detection

### Step 2: Start the App
```bash
npm run dev
```

### Step 3: Test
1. Open browser to `http://localhost:5173`
2. Check that the app loads
3. Try switching languages
4. Look for console errors (should be none)

**✅ Done! If the app works, migration is successful!**

---

## 🧪 Verification Steps

### Test 1: Language Switching
1. Click on the language selector (flag icon)
2. Select "Français"
3. Verify text changes to French
4. Select "Deutsch"
5. Verify text changes to German

**Expected:** Language changes smoothly, no errors in console

### Test 2: Translations Display
1. Check the home page
2. Verify all sections have text (not keys like "hero.title")
3. Navigate to About, Contact, etc.
4. Verify all pages show translations

**Expected:** All text displays correctly, no raw keys visible

### Test 3: Run Validation
```bash
npm run validate:translations
```

**Expected output:**
```
🔍 Validating translations...

✓ Loaded EN
✓ Loaded FR  
✓ Loaded IT
✓ Loaded LU
✓ Loaded DE

📊 Total keys in EN (reference): 487

Checking FR...
  ✓ All keys match EN

Checking IT...
  ✓ All keys match EN

...

✅ All validations passed!
```

---

## 🐛 Troubleshooting

### Problem: `npm install` fails

**Solution 1: Clear cache and reinstall**
```bash
npm cache clean --force
rm -rf node_modules package-lock.json
npm install
```

**Solution 2: Use specific Node version**
```bash
# Make sure you're using Node 18 or 20
node --version

# If not, install Node 20:
nvm install 20
nvm use 20
npm install
```

**Solution 3: Check npm registry**
```bash
npm config get registry
# Should be: https://registry.npmjs.org/

# If not, reset it:
npm config set registry https://registry.npmjs.org/
npm install
```

---

### Problem: App won't start after `npm install`

**Error: "Cannot find module 'i18next'"**

**Solution:**
```bash
# Verify i18next is installed
npm list i18next

# If not listed, install manually:
npm install i18next react-i18next i18next-browser-languagedetector

# Then try starting again:
npm run dev
```

**Error: "Module parse failed: Unexpected token"**

**Solution:**
```bash
# Clear Vite cache
rm -rf node_modules/.vite
npm run dev:clean
```

---

### Problem: Translations not showing (shows keys instead)

**Symptoms:**
- You see "hero.title" instead of "Healthcare Reimagined"
- Console shows warnings about missing translations

**Solution 1: Check i18n.ts is imported**
```tsx
// In /contexts/LanguageContext.tsx, verify this line exists:
import '../i18n'; // Initialize i18next
```

**Solution 2: Check translation files exist**
```bash
ls translations/
# Should show: en.ts, fr.ts, it.ts, lu.ts, de-full.ts
```

**Solution 3: Rebuild**
```bash
npm run clean
npm install
npm run dev
```

---

### Problem: Language doesn't change when selected

**Solution 1: Clear localStorage**
```javascript
// In browser console:
localStorage.clear()
location.reload()
```

**Solution 2: Check i18next initialization**
```javascript
// In browser console:
import('../i18n').then(i18n => console.log(i18n.default.language))
// Should show current language code
```

**Solution 3: Check LanguageContext**
Verify `/contexts/LanguageContext.tsx` has:
```tsx
import '../i18n';
// ... 
const { i18n, t: i18nT } = useTranslation();
```

---

### Problem: Console shows i18next warnings

**Warning: "i18next::translator: missingKey en translation hero.someKey"**

This is normal! It means:
- The key exists in your code
- But not in the translation file
- i18next is falling back to showing the key

**Solution:**
1. Run validation to find all missing keys:
   ```bash
   npm run validate:translations
   ```
2. Add the missing key to `/translations/en.ts`
3. Add to other language files
4. Validate again

---

## 🔍 Validation Explained

### What does validation check?

```bash
npm run validate:translations
```

**Checks:**
1. ✅ All translation files exist and load
2. ✅ All languages have the same keys as English
3. ✅ No extra keys in other languages
4. ✅ Placeholder syntax is correct (`{{variable}}`)
5. ✅ No mismatched braces

**Output if there are issues:**
```
Checking FR...
  ⚠️  Missing 3 keys:
     - hero.newFeature
     - contact.phoneNumber
     - footer.newsletter
```

**What to do:**
1. Add the missing keys to the language file
2. Run validation again
3. Repeat until all checks pass

---

## 📋 Post-Installation Checklist

After installation, verify:

- [ ] `npm install` completed without errors
- [ ] `npm run dev` starts the app
- [ ] App loads in browser (http://localhost:5173)
- [ ] Language switching works
- [ ] No console errors
- [ ] `npm run validate:translations` passes
- [ ] All pages show translations (not keys)

If all checked ✅ → **Installation successful!**

---

## 🎓 Next Steps

### 1. Read the Documentation
- [ ] `/MIGRATION-GUIDE-i18next.md` - Understand what changed
- [ ] `/translations/README-i18next.md` - Full technical docs
- [ ] `/translations/HOW-TO-ADD-TRANSLATIONS.md` - How to add translations
- [ ] `/translations/QUICK-REFERENCE.md` - Quick commands

### 2. Share with Team
- Share `/translations/HOW-TO-ADD-TRANSLATIONS.md` with content team
- Share `/translations/QUICK-REFERENCE.md` with all developers
- Share `/MIGRATION-GUIDE-i18next.md` with tech lead

### 3. Optional: Set Up CI Validation
If using GitHub, the workflow is already created:
- `.github/workflows/validate-translations.yml`
- Auto-validates translations on every PR
- Prevents broken translations from merging

---

## 📞 Still Having Issues?

### Check these files:
1. `/MIGRATION-GUIDE-i18next.md` - Complete troubleshooting
2. `/translations/README-i18next.md` - Technical details
3. Browser console - Look for error messages
4. Run validation - `npm run validate:translations`

### Common issue patterns:

**Pattern 1: Installation Issues**
→ Node version, npm cache, package conflicts
→ Solution: Clean install

**Pattern 2: Runtime Issues**  
→ Missing imports, wrong paths
→ Solution: Check file imports

**Pattern 3: Translation Issues**
→ Missing keys, typos
→ Solution: Run validation

---

## ✅ Success Criteria

**You know installation worked when:**

1. ✅ `npm install` exits with code 0
2. ✅ `npm run dev` starts without errors
3. ✅ Browser shows app, not error page
4. ✅ Language switcher works
5. ✅ Validation passes: `npm run validate:translations`
6. ✅ No console errors when using the app

**If all 6 are true → Migration complete! 🎉**

---

## 🚀 Performance Note

i18next is:
- ✅ Lightweight (~10kb gzipped)
- ✅ Fast (no noticeable performance impact)
- ✅ Lazy-loadable (for future optimization)
- ✅ Tree-shakeable (Vite removes unused code)

**No performance degradation expected.**

---

## 📊 What's Different?

**Code-wise:** Nothing! Same API:
```tsx
const { t, setLanguage, currentLanguage } = useLanguage();
```

**Under the hood:** Now powered by i18next instead of custom code

**Benefits:**
- Better error messages
- Automatic fallbacks
- Professional tooling support
- Validation script
- Future-proof scaling

---

**Installation Guide Version:** 1.0  
**Date:** December 27, 2024  
**Status:** Ready for Installation

**🎉 Good luck! The migration is designed to be smooth and backward-compatible!**
