import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getI18nextResources, isRtlLanguage, resolveLanguageCode } from './languages';

const resources = getI18nextResources();

i18n.use(initReactI18next).init({
  debug: false,
  resources,
  lng: resolveLanguageCode(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export const applyAppLanguage = (langCode?: string | null): string => {
  const resolved = resolveLanguageCode(langCode);
  if (i18n.language !== resolved) {
    void i18n.changeLanguage(resolved);
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = resolved;
    document.documentElement.dir = isRtlLanguage(resolved) ? 'rtl' : 'ltr';
  }
  return resolved;
};

export default i18n;
