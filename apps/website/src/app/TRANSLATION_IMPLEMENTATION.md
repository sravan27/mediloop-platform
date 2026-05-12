# Translation Implementation Guide

## ✅ What's Been Set Up

### 1. Translation Infrastructure
- **LanguageContext** (`/contexts/LanguageContext.tsx`) - React Context for managing language state
- **Translation Files** in `/translations/`:
  - `en.ts` - English (default)
  - `fr.ts` - French  
  - `de.ts` - German
  - `pt.ts` - Portuguese
  - `lu.ts` - Luxembourgish
- **LanguageProvider** - Wraps entire app in `App.tsx`
- **LanguageSelector** - Updated to use the context

### 2. Features
- **Persistent Language Selection** - Saved to `localStorage`
- **Dynamic Translation Loading** - Translations loaded on language change
- **Parameter Substitution** - Support for dynamic values like `{{name}}`
- **Fallback to English** - If translation missing

---

## 🚀 How to Use Translations in Components

### Basic Usage

```tsx
import { useLanguage } from '../contexts/LanguageContext';

function MyComponent() {
  const { t } = useLanguage();
  
  return (
    <div>
      <h1>{t('hero.title')}</h1>
      <p>{t('hero.subtitle')}</p>
      <button>{t('common.getStarted')}</button>
    </div>
  );
}
```

### With Parameters

```tsx
function WelcomeMessage() {
  const { t } = useLanguage();
  const userName = "John";
  
  return (
    <h2>{t('dashboard.welcome', { name: userName })}</h2>
    // Output: "Welcome back, John" (or translated version)
  );
}
```

### Get Current Language

```tsx
function LanguageInfo() {
  const { currentLanguage } = useLanguage();
  
  return (
    <div>
      Current: {currentLanguage.name} {currentLanguage.flag}
    </div>
  );
}
```

---

## 📝 Translation Keys Available

### Common Actions
- `common.learnMore`, `common.getStarted`, `common.bookNow`
- `common.login`, `common.signup`, `common.logout`
- `common.save`, `common.cancel`, `common.delete`, `common.edit`

### Navigation
- `nav.home`, `nav.about`, `nav.services`, `nav.careers`
- `nav.forPatients`, `nav.forDoctors`, `nav.forPharmacists`

### Hero Section
- `hero.title`, `hero.subtitle`, `hero.cta`

### Features
- `features.title`
- `features.teleconsultations.title`, `features.teleconsultations.description`
- `features.prescriptionManagement.title`, etc.

### Authentication
- `auth.loginTitle`, `auth.signupTitle`
- `auth.email`, `auth.password`, `auth.fullName`

### Dashboard
- `dashboard.welcome`, `dashboard.upcomingAppointments`
- `dashboard.bookConsultation`, `dashboard.refillPrescription`

### Footer
- `footer.tagline`, `footer.company`, `footer.legal`
- `footer.newsletter`, `footer.subscribe`

### HR & Recruitment
- `hr.dashboard`, `hr.jobs`, `hr.candidates`
- `recruitment.dashboard`, `recruitment.appliedJobs`

---

## 🔧 Components That Need Translation

### Priority 1: User-Facing Pages
- [ ] `/components/Header.tsx` - Navigation menu
- [ ] `/components/Footer.tsx` - Footer links and text
- [ ] `/components/HeroSection.tsx` - Main hero text
- [ ] `/components/FeaturesSection.tsx` - Feature cards
- [ ] `/components/AuthDialog.tsx` - Login/Signup forms
- [ ] `/components/ContactPage.tsx` - Contact form

### Priority 2: Service Pages
- [ ] `/components/TeleconsultationsPage.tsx`
- [ ] `/components/PrescriptionManagementPage.tsx`
- [ ] `/components/MedicationDeliveryPage.tsx`
- [ ] `/components/ChronicCareManagementPage.tsx`

### Priority 3: Dashboard & Apps
- [ ] `/pages/UserDashboard.tsx`
- [ ] `/components/patient-dashboard/PatientDashboard.tsx`
- [ ] `/pages/HRDashboard.tsx`
- [ ] `/pages/RecruitmentDashboard.tsx`

### Priority 4: Static Pages
- [ ] `/components/AboutPage.tsx`
- [ ] `/components/AboutUsPage.tsx`
- [ ] `/components/HowItWorksPage.tsx`
- [ ] `/components/CareersPage.tsx`

---

## 📚 Example: Translating the Header

### Before:
```tsx
<NavigationMenuItem>
  <NavigationMenuLink href="#/about">
    About
  </NavigationMenuLink>
</NavigationMenuItem>
```

### After:
```tsx
import { useLanguage } from '../contexts/LanguageContext';

function Header() {
  const { t } = useLanguage();
  
  return (
    <NavigationMenuItem>
      <NavigationMenuLink href="#/about">
        {t('nav.about')}
      </NavigationMenuLink>
    </NavigationMenuItem>
  );
}
```

---

## ➕ Adding New Translation Keys

### 1. Add to English file (`/translations/en.ts`):
```ts
export default {
  // ... existing keys
  myNewSection: {
    title: 'My New Title',
    description: 'My description with {{param}}',
  },
};
```

### 2. Add to ALL other language files (`fr.ts`, `de.ts`, `pt.ts`, `lu.ts`):
```ts
export default {
  // ... existing keys
  myNewSection: {
    title: 'Mon nouveau titre', // French
    description: 'Ma description avec {{param}}',
  },
};
```

### 3. Use in component:
```tsx
const { t } = useLanguage();
return <h1>{t('myNewSection.title')}</h1>;
```

---

## 🌍 Language Support

| Code | Language | Flag | Status |
|------|----------|------|--------|
| `en` | English | 🇬🇧 | ✅ Complete |
| `fr` | Français | 🇫🇷 | ✅ Complete |
| `de` | Deutsch | 🇩🇪 | ✅ Complete |
| `pt` | Português | 🇵🇹 | ✅ Complete |
| `lu` | Lëtzebuergesch | 🇱🇺 | ✅ Complete |

---

## 🐛 Troubleshooting

### Translation key not found
- Check console for warning: `Translation key not found: your.key`
- Verify the key exists in ALL translation files
- Check for typos in the key path

### Language not persisting
- Check browser console for localStorage errors
- Verify `LanguageProvider` wraps your app in `App.tsx`

### Translations not updating
- Hard refresh the page (`Ctrl+Shift+R`)
- Clear localStorage: `localStorage.removeItem('mediloop_language')`

---

## 📋 Next Steps

1. **Start with high-visibility components**: Header, Footer, Hero
2. **Test each language** after implementing translations
3. **Add new keys as needed** when translating new components
4. **Keep translation files in sync** - all files must have the same structure

---

## 💡 Tips

- Use descriptive key names: `auth.loginButton` not `btn1`
- Group related translations: `dashboard.*`, `auth.*`, etc.
- Keep translations concise for UI elements
- Test with longer German text (typically 30% longer than English)
- Luxembourgish uses unique characters - test rendering

---

**Ready to translate!** Start by importing `useLanguage` in any component and replacing hard-coded text with `t('key.path')`. 🎉
