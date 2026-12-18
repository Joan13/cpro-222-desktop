import ar from './locales/ar.json';
import bn from './locales/bn.json';
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fa from './locales/fa.json';
import fr from './locales/fr.json';
import hi from './locales/hi.json';
import id from './locales/id.json';
import it from './locales/it.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import mr from './locales/mr.json';
import pt from './locales/pt.json';
import ru from './locales/ru.json';
import swcd from './locales/swcd.json';
import ta from './locales/ta.json';
import te from './locales/te.json';
import th from './locales/th.json';
import tr from './locales/tr.json';
import ur from './locales/ur.json';
import vi from './locales/vi.json';
import zh from './locales/zh.json';

export interface LanguageDefinition {
  code: string;
  shortCode: string;
  nativeName: string;
  englishName: string;
  intlLocale: string;
  rtl?: boolean;
  strings: Record<string, unknown>;
}

export const SUPPORTED_LANGUAGES: LanguageDefinition[] = [
  { code: 'en', shortCode: 'EN', nativeName: 'English', englishName: 'English', intlLocale: 'en', strings: en },
  { code: 'fr', shortCode: 'FR', nativeName: 'Français', englishName: 'French', intlLocale: 'fr', strings: fr },
  { code: 'swcd', shortCode: 'SW', nativeName: 'Kiswahili (RDC)', englishName: 'Swahili (DRC)', intlLocale: 'sw', strings: swcd },
  { code: 'es', shortCode: 'ES', nativeName: 'Español', englishName: 'Spanish', intlLocale: 'es', strings: es },
  { code: 'pt', shortCode: 'PT', nativeName: 'Português', englishName: 'Portuguese', intlLocale: 'pt', strings: pt },
  { code: 'de', shortCode: 'DE', nativeName: 'Deutsch', englishName: 'German', intlLocale: 'de', strings: de },
  { code: 'it', shortCode: 'IT', nativeName: 'Italiano', englishName: 'Italian', intlLocale: 'it', strings: it },
  { code: 'ar', shortCode: 'AR', nativeName: 'العربية', englishName: 'Arabic', intlLocale: 'ar', rtl: true, strings: ar },
  { code: 'fa', shortCode: 'FA', nativeName: 'فارسی', englishName: 'Persian', intlLocale: 'fa', rtl: true, strings: fa },
  { code: 'ur', shortCode: 'UR', nativeName: 'اردو', englishName: 'Urdu', intlLocale: 'ur', rtl: true, strings: ur },
  { code: 'zh', shortCode: 'ZH', nativeName: '中文', englishName: 'Chinese', intlLocale: 'zh-CN', strings: zh },
  { code: 'ja', shortCode: 'JA', nativeName: '日本語', englishName: 'Japanese', intlLocale: 'ja', strings: ja },
  { code: 'ko', shortCode: 'KO', nativeName: '한국어', englishName: 'Korean', intlLocale: 'ko', strings: ko },
  { code: 'hi', shortCode: 'HI', nativeName: 'हिन्दी', englishName: 'Hindi', intlLocale: 'hi', strings: hi },
  { code: 'bn', shortCode: 'BN', nativeName: 'বাংলা', englishName: 'Bengali', intlLocale: 'bn', strings: bn },
  { code: 'mr', shortCode: 'MR', nativeName: 'मराठी', englishName: 'Marathi', intlLocale: 'mr', strings: mr },
  { code: 'ta', shortCode: 'TA', nativeName: 'தமிழ்', englishName: 'Tamil', intlLocale: 'ta', strings: ta },
  { code: 'te', shortCode: 'TE', nativeName: 'తెలుగు', englishName: 'Telugu', intlLocale: 'te', strings: te },
  { code: 'id', shortCode: 'ID', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', intlLocale: 'id', strings: id },
  { code: 'vi', shortCode: 'VI', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', intlLocale: 'vi', strings: vi },
  { code: 'th', shortCode: 'TH', nativeName: 'ไทย', englishName: 'Thai', intlLocale: 'th', strings: th },
  { code: 'tr', shortCode: 'TR', nativeName: 'Türkçe', englishName: 'Turkish', intlLocale: 'tr', strings: tr },
  { code: 'ru', shortCode: 'RU', nativeName: 'Русский', englishName: 'Russian', intlLocale: 'ru', strings: ru },
];

export const getI18nextResources = () => {
  const resources: Record<string, { translation: Record<string, unknown> }> = {};
  for (const lang of SUPPORTED_LANGUAGES) {
    resources[lang.code] = { translation: lang.strings };
  }
  return resources;
};

export const resolveLanguageCode = (raw?: string | null): string => {
  if (!raw) {
    if (typeof navigator !== 'undefined' && navigator.language) {
      const browserBase = navigator.language.toLowerCase().split('-')[0];
      if (browserBase === 'sw') return 'swcd';
      const match = SUPPORTED_LANGUAGES.find((l) => l.code === browserBase);
      if (match) return match.code;
    }
    return 'en';
  }
  const normalized = raw.toLowerCase().trim();
  if (normalized === 'sw' || normalized === 'sw-cd') return 'swcd';
  const exact = SUPPORTED_LANGUAGES.find((l) => l.code === normalized);
  if (exact) return exact.code;
  const base = normalized.split('-')[0];
  const byBase = SUPPORTED_LANGUAGES.find((l) => l.code === base);
  return byBase ? byBase.code : 'en';
};

export const isRtlLanguage = (code: string): boolean => {
  const lang = SUPPORTED_LANGUAGES.find((l) => l.code === resolveLanguageCode(code));
  return Boolean(lang?.rtl);
};
