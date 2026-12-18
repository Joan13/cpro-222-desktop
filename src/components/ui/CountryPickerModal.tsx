import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import countries from '../../assets/countries_en';
import type { TCountry } from '../../types/types';
import { Button } from './button';
import { TextBigYambi, YambiText } from './YambiText';

export const countryCodeToFlagEmoji = (code: string): string => {
  if (!code || code.length !== 2) return '🌍';
  const upper = code.toUpperCase();
  return String.fromCodePoint(
    ...[...upper].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)
  );
};

interface CountryPickerModalProps {
  open: boolean;
  selectedCode: string;
  onSelect: (country: TCountry) => void;
  onClose: () => void;
}

export const CountryPickerModal = ({
  open,
  selectedCode,
  onSelect,
  onClose,
}: CountryPickerModalProps) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialling_code.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[78vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-5 py-3.5 border-b"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <TextBigYambi bold text={t('auth_select_country')} />
              <Button type="button" variant="ghost" size="icon" onClick={onClose}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Search */}
            <div
              className="px-4 py-3 border-b"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <Search
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--yambi-gray)' }}
                />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('search')}
                  className="w-full bg-transparent text-sm outline-none"
                  style={{ color: 'var(--yambi-text)' }}
                />
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-0.5">
              {filtered.map((country) => {
                const active = country.code === selectedCode;
                return (
                  <Button
                    key={`${country.code}-${country.dialling_code}`}
                    type="button"
                    variant={active ? 'secondary' : 'ghost'}
                    onClick={() => {
                      onSelect(country);
                      setQuery('');
                      onClose();
                    }}
                    className="w-full justify-between px-3 py-2.5 h-auto"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="text-lg leading-none">
                        {countryCodeToFlagEmoji(country.code)}
                      </span>
                      <YambiText
                        size="normal"
                        weight="medium"
                        text={country.name}
                        numberLines={1}
                      />
                    </span>
                    <YambiText
                      size="small"
                      color="gray"
                      weight="semibold"
                      text={country.dialling_code}
                      className="font-mono shrink-0 ml-2"
                    />
                  </Button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CountryPickerModal;
