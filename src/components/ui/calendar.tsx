import * as React from 'react';
import { DayPicker } from 'react-day-picker';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

/**
 * Reusable shadcn Calendar component powered by react-day-picker v9
 * and themed with Yambi CSS custom properties (`--yambi-*`).
 */
export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('p-1 select-none', className)}
      classNames={{
        months: 'flex flex-col sm:flex-row gap-4 relative',
        month: 'flex flex-col gap-3',
        month_caption: 'flex justify-center pt-1 relative items-center h-8',
        caption_label: 'text-sm font-semibold text-[var(--yambi-text)]',
        nav: 'flex items-center justify-between absolute inset-x-0 top-1 z-10',
        button_previous:
          'h-7 w-7 rounded-lg border border-[var(--yambi-border)] bg-[var(--yambi-bg)] text-[var(--yambi-text)] inline-flex items-center justify-center hover:opacity-80 cursor-pointer transition-opacity',
        button_next:
          'h-7 w-7 rounded-lg border border-[var(--yambi-border)] bg-[var(--yambi-bg)] text-[var(--yambi-text)] inline-flex items-center justify-center hover:opacity-80 cursor-pointer transition-opacity',
        month_grid: 'w-full border-collapse',
        weekdays: 'flex',
        weekday:
          'text-[var(--yambi-gray)] rounded-md w-9 font-medium text-[11px] text-center',
        week: 'flex w-full mt-1.5',
        day: 'h-9 w-9 text-center text-xs p-0 relative flex items-center justify-center',
        day_button:
          'h-8 w-8 rounded-lg font-medium text-xs inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--yambi-like-border)] text-[var(--yambi-text)]',
        selected:
          '[&>button]:bg-[var(--yambi-btn-bg)] [&>button]:text-[var(--yambi-btn-fg)] [&>button]:font-bold [&>button]:hover:opacity-90',
        today:
          '[&>button]:border [&>button]:border-[var(--yambi-btn-bg)] [&>button]:font-bold',
        outside: '[&>button]:opacity-35',
        disabled: '[&>button]:opacity-25 [&>button]:cursor-not-allowed',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          ),
      }}
      {...props}
    />
  );
}

Calendar.displayName = 'Calendar';

export default Calendar;
