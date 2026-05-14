import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// Import existing monolithic translation files
import en from './translations/en';
import fr from './translations/fr';
import it from './translations/it';
import lu from './translations/lu';
import de from './translations/de-full';
import es from './translations/es';
import pt from './translations/pt';
import nl from './translations/nl';

// Configure i18next with existing translations
// We're using the monolithic files as a single "translation" namespace for now
// Later we can split into proper namespaces (common, home, services, etc.)
i18n
  .use(LanguageDetector) // Detect user language
  .use(initReactI18next) // Pass i18n instance to react-i18next
  .init({
    resources: {
      en: { translation: en },
      fr: { translation: fr },
      it: { translation: it },
      lu: { translation: lu },
      de: { translation: de },
      es: { translation: es },
      pt: { translation: pt },
      nl: { translation: nl },
    },
    fallbackLng: 'en', // Fallback to English if translation missing
    defaultNS: 'translation', // Default namespace
    
    detection: {
      // Language detection order
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'mediloop_language',
    },

    interpolation: {
      escapeValue: false, // React already escapes values
      // Support old placeholder format: {{paramName}}
      prefix: '{{',
      suffix: '}}',
    },

    react: {
      useSuspense: false, // Disable suspense for now
    },
    
    // Enable fallback to English for missing keys
    saveMissing: false,
    
    // Logging (disable in production)
    debug: false,
  });

export default i18n;