import React, { createContext, useContext, useState, ReactNode } from 'react';
import { translations } from '../translations';

// Build: 2024-12-27 - Added German (DE) language support
// BACKUP OF OLD IMPLEMENTATION - DO NOT USE
// This file is kept for reference only. The new implementation uses i18next.
export type LanguageCode = 'en' | 'it' | 'fr' | 'lu' | 'de'; // | 'pt' | 'nl' | 'es';

interface Language {
  code: LanguageCode;
  name: string;
  flag: string;
}

export const languages: Language[] = [
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹' },
  { code: 'fr', name: 'Français', flag: '🇫🇷' },
  { code: 'lu', name: 'Lëtzebuergesch', flag: '🇱🇺' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪' },
  // { code: 'pt', name: 'Português', flag: '🇵🇹' },
  // { code: 'nl', name: 'Nederlands', flag: '🇳🇱' },
  // { code: 'es', name: 'Español', flag: '🇪🇸' },
];

interface LanguageContextType {
  currentLanguage: Language;
  setLanguage: (code: LanguageCode) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [currentLanguage, setCurrentLanguage] = useState<Language>(() => {
    const savedLang = localStorage.getItem('mediloop_language');
    return languages.find(l => l.code === savedLang) || languages[0]; // Fallback to first available language
  });

  const setLanguage = (code: LanguageCode) => {
    const lang = languages.find(l => l.code === code);
    if (lang) {
      setCurrentLanguage(lang);
      localStorage.setItem('mediloop_language', code);
    }
  };

  const t = (key: string, params?: Record<string, string | number>): string => {
    const currentTranslations = translations[currentLanguage.code];
    
    if (!currentTranslations) {
      console.warn('[TRANSLATION] No translations for:', currentLanguage.code);
      return key;
    }

    const keys = key.split('.');
    let value: any = currentTranslations;

    for (const k of keys) {
      if (value && typeof value === 'object') {
        value = value[k];
      } else {
        // Key not found in current language, try English fallback
        const englishTranslations = translations['en'];
        let englishValue: any = englishTranslations;
        
        for (const fallbackKey of keys) {
          if (englishValue && typeof englishValue === 'object') {
            englishValue = englishValue[fallbackKey];
          } else {
            return key;
          }
        }
        
        if (typeof englishValue === 'string') {
          // Use English translation as fallback
          value = englishValue;
          break;
        }
        
        return key;
      }
    }

    if (typeof value !== 'string') {
      return key;
    }

    if (params) {
      return Object.entries(params).reduce((acc, [paramKey, paramValue]) => {
        return acc.replace(new RegExp(`{{${paramKey}}}`, 'g'), String(paramValue));
      }, value);
    }

    return value;
  };

  return (
    <LanguageContext.Provider value={{ currentLanguage, setLanguage, t }}>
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
