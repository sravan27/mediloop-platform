import React, { createContext, useContext, ReactNode, useEffect } from 'react';
import { useTranslation, Trans as I18nTrans } from 'react-i18next';
import '../i18n'; // Initialize i18next

// Build: 2024-12-27 - Migrated to i18next for better translation management
export type LanguageCode = 'en' | 'it' | 'fr' | 'lu' | 'de' | 'es' | 'pt' | 'nl';

interface Language {
  code: LanguageCode;
  name: string;
  flag: string;
}

export const languages: Language[] = [
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'fr', name: 'Français', flag: '🇫🇷' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹' },
  { code: 'lu', name: 'Lëtzebuergesch', flag: '🇱🇺' },
  { code: 'es', name: 'Español', flag: '🇪🇸' },
  { code: 'pt', name: 'Português', flag: '🇵🇹' },
  { code: 'nl', name: 'Nederlands', flag: '🇳🇱' },
];

interface LanguageContextType {
  currentLanguage: Language;
  setLanguage: (code: LanguageCode) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  Trans: typeof I18nTrans; // Export Trans component for JSX translations
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode}) {
  const { i18n, t: i18nT } = useTranslation();
  
  // Get current language from i18next
  const getCurrentLanguage = (): Language => {
    const langCode = i18n.language as LanguageCode;
    return languages.find(l => l.code === langCode) || languages[0];
  };

  const [currentLanguage, setCurrentLanguageState] = React.useState<Language>(getCurrentLanguage);

  const setLanguage = (code: LanguageCode) => {
    i18n.changeLanguage(code);
    localStorage.setItem('mediloop_language', code);
    setCurrentLanguageState(languages.find(l => l.code === code) || languages[0]);
  };

  // Sync i18next language with localStorage on mount
  useEffect(() => {
    const savedLang = localStorage.getItem('mediloop_language') as LanguageCode | null;
    if (savedLang && savedLang !== i18n.language) {
      i18n.changeLanguage(savedLang);
      setCurrentLanguageState(languages.find(l => l.code === savedLang) || languages[0]);
    }
  }, [i18n]);

  // Update currentLanguage when i18n language changes
  useEffect(() => {
    const handleLanguageChange = () => {
      setCurrentLanguageState(getCurrentLanguage());
    };
    
    i18n.on('languageChanged', handleLanguageChange);
    return () => {
      i18n.off('languageChanged', handleLanguageChange);
    };
  }, [i18n]);

  // Wrapper function to maintain API compatibility with old code
  const t = (key: string, params?: Record<string, string | number>): string => {
    try {
      const result = i18nT(key, params);
      // If result is the same as key, translation might be missing
      if (result === key && process.env.NODE_ENV === 'development') {
        console.warn(`[i18next] Missing translation for key: ${key}`);
      }
      return result as string;
    } catch (error) {
      console.warn(`[i18next] Translation error for key: ${key}`, error);
      return key;
    }
  };

  return (
    <LanguageContext.Provider value={{ currentLanguage, setLanguage, t, Trans: I18nTrans }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

/**
 * Hook to use translations with namespace (for future use when we split translations)
 * Usage: const { t } = useNamespacedTranslation('home');
 *        t('hero.slide1Title') // Translates from home namespace
 */
export function useNamespacedTranslation(namespace: string) {
  const { t: i18nT } = useTranslation(namespace);
  
  const t = (key: string, params?: Record<string, string | number>): string => {
    try {
      return i18nT(key, params) as string;
    } catch (error) {
      console.warn(`[i18next] Translation error for key: ${key} in namespace: ${namespace}`, error);
      return key;
    }
  };
  
  return { t };
}