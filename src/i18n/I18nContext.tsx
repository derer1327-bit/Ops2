import {createContext, useContext, useEffect, useState, type ReactNode} from 'react';
import {TRANSLATIONS, type Language, type TranslationKey} from './translations';

interface I18nContextValue {
  lang: Language;
  dir: 'ltr' | 'rtl';
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey, fallback?: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  dir: 'ltr',
  setLang: () => {},
  toggleLang: () => {},
  t: (key, fallback) => fallback || TRANSLATIONS.en[key] || key,
});

const STORAGE_KEY = 'opslydesk_ui_lang';

export function I18nProvider({children}: {children: ReactNode}) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  });

  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage availability errors
    }
  }, [lang, dir]);

  function setLang(next: Language) {
    setLangState(next);
  }

  function toggleLang() {
    setLangState((prev) => (prev === 'en' ? 'ar' : 'en'));
  }

  function t(key: TranslationKey, fallback?: string): string {
    return TRANSLATIONS[lang][key] || TRANSLATIONS.en[key] || fallback || key;
  }

  return (
    <I18nContext.Provider value={{lang, dir, setLang, toggleLang, t}}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
