import { useState } from 'react';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { getDateFormat } from '../../config/Constants';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { Button } from './button';
import { Calendar } from './calendar';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { YambiText } from './YambiText';

interface DatePickerProps {
  /** ISO date string `YYYY-MM-DD` or empty string */
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

const parseIsoDate = (iso?: string): Date | undefined => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return undefined;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
};

const formatDateToIso = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Reusable Yambi DatePicker built on shadcn Calendar + Popover + Button + YambiText.
 * Formats the displayed date in the user's active Yambi language (23 locales).
 */
export const DatePicker = ({
  value,
  onChange,
  placeholder = 'YYYY-MM-DD',
  clearable = true,
  disabled = false,
  className,
}: DatePickerProps) => {
  const [open, setOpen] = useState(false);
  const { langApp } = useAppSelector(selectPersistedApp);
  const activeLang = resolveLanguageCode(langApp || undefined);

  const selectedDate = parseIsoDate(value);
  const displayLabel = value ? getDateFormat(value, activeLang) : '';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className={`w-full justify-between font-normal px-3 h-10 ${className || ''}`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <CalendarIcon
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: 'var(--yambi-gray)' }}
            />
            <YambiText
              size="small"
              color={displayLabel ? 'default' : 'gray'}
              weight={displayLabel ? 'medium' : 'normal'}
              text={displayLabel || placeholder}
              numberLines={1}
            />
          </span>

          {clearable && value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-0.5 rounded hover:opacity-75 shrink-0"
              style={{ color: 'var(--yambi-gray)' }}
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          defaultMonth={selectedDate}
          onSelect={(day) => {
            if (day) {
              onChange(formatDateToIso(day));
              setOpen(false);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
};

export interface DateRangeValue {
  /** ISO date string `YYYY-MM-DD` or empty string */
  from: string;
  /** ISO date string `YYYY-MM-DD` or empty string */
  to: string;
}

interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (range: DateRangeValue) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Reusable Yambi DateRangePicker built on shadcn Calendar (`mode="range"`) + Popover.
 * Supports picking either a single day (`from` only) or a start→end range (`from`..`to`).
 */
export const DateRangePicker = ({
  value,
  onChange,
  placeholder = 'YYYY-MM-DD',
  clearable = true,
  disabled = false,
  className,
}: DateRangePickerProps) => {
  const [open, setOpen] = useState(false);
  const { langApp } = useAppSelector(selectPersistedApp);
  const activeLang = resolveLanguageCode(langApp || undefined);

  const fromDate = parseIsoDate(value.from);
  const toDate = parseIsoDate(value.to);

  const displayLabel = value.from
    ? value.to && value.to !== value.from
      ? `${getDateFormat(value.from, activeLang)} → ${getDateFormat(value.to, activeLang)}`
      : getDateFormat(value.from, activeLang)
    : '';

  const hasValue = Boolean(value.from || value.to);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className={`justify-between font-normal px-3 h-9 gap-2 ${className || ''}`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <CalendarIcon
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color: hasValue ? 'var(--yambi-accent)' : 'var(--yambi-gray)',
              }}
            />
            <YambiText
              size="small"
              color={displayLabel ? 'default' : 'gray'}
              weight={displayLabel ? 'medium' : 'normal'}
              text={displayLabel || placeholder}
              numberLines={1}
            />
          </span>

          {clearable && hasValue && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange({ from: '', to: '' });
              }}
              className="p-0.5 rounded hover:opacity-75 shrink-0"
              style={{ color: 'var(--yambi-gray)' }}
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-0">
        <Calendar
          mode="range"
          numberOfMonths={2}
          selected={fromDate ? { from: fromDate, to: toDate } : undefined}
          defaultMonth={fromDate}
          onSelect={(range) => {
            if (!range || !range.from) {
              onChange({ from: '', to: '' });
              return;
            }
            const nextFrom = formatDateToIso(range.from);
            const nextTo = range.to ? formatDateToIso(range.to) : '';
            onChange({ from: nextFrom, to: nextTo });
          }}
        />
      </PopoverContent>
    </Popover>
  );
};

export default DatePicker;
