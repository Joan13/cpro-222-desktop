import { Check, ChevronDown, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  SUPPORTED_LANGUAGES,
  resolveLanguageCode,
} from '../../lang/languages';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  selectPersistedApp,
  setLanguageApp,
} from '../../store/reducers/persistedAppSlice';
import { Button } from './button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { YambiText } from './YambiText';

interface LanguageDropdownProps {
  align?: 'start' | 'center' | 'end';
  compact?: boolean;
}

/**
 * Reusable 23-language selector built on shadcn DropdownMenu + Button + YambiText.
 */
export const LanguageDropdown = ({
  align = 'end',
  compact = false,
}: LanguageDropdownProps) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { langApp } = useAppSelector(selectPersistedApp);

  const activeCode = resolveLanguageCode(langApp || undefined);
  const activeLang =
    SUPPORTED_LANGUAGES.find((l) => l.code === activeCode) ||
    SUPPORTED_LANGUAGES[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={compact ? 'sm' : 'default'}
          aria-label={t('language')}
          className="justify-between gap-2"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yambi-gray)' }} />
            <YambiText
              size={compact ? 'small' : 'normal'}
              weight="medium"
              text={activeLang.nativeName}
              numberLines={1}
            />
          </span>
          <ChevronDown
            className="w-3.5 h-3.5 shrink-0 opacity-70"
            style={{ color: 'var(--yambi-gray)' }}
          />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align}
        className="w-60 max-h-80 overflow-y-auto"
      >
        <DropdownMenuLabel>{t('language')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isSelected = lang.code === activeCode;
          return (
            <DropdownMenuItem
              key={lang.code}
              onSelect={() => dispatch(setLanguageApp(lang.code))}
              className="flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md shrink-0"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--yambi-btn-bg)'
                      : 'var(--yambi-like-border)',
                    color: isSelected
                      ? 'var(--yambi-btn-fg)'
                      : 'var(--yambi-gray)',
                  }}
                >
                  {lang.shortCode}
                </span>
                <YambiText
                  size="small"
                  weight={isSelected ? 'semibold' : 'normal'}
                  text={lang.nativeName}
                  numberLines={1}
                />
              </div>
              {isSelected && (
                <Check
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--yambi-btn-bg)' }}
                />
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default LanguageDropdown;
