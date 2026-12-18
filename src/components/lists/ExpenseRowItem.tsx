import { memo } from 'react';
import { ReceiptText, Trash2 } from 'lucide-react';
import { getDateFormat, renderCurrency } from '../../config/Constants';
import type { TExpense } from '../../types/types';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface ExpenseRowItemProps {
  expense: TExpense;
  lang: string;
  onDelete?: (id: string) => void;
}

export const ExpenseRowItem = memo(function ExpenseRowItem({
  expense,
  lang,
  onDelete,
}: ExpenseRowItemProps) {
  const currency = renderCurrency(expense.currency);

  return (
    <div className="py-3 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--yambi-like-border)',
            color: 'var(--yambi-error)',
          }}
        >
          <ReceiptText className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex flex-col">
          <div className="flex items-center gap-2">
            <YambiText
              size="normal"
              weight="semibold"
              text={expense.title}
              numberLines={1}
            />
            {expense.category && (
              <YambiBadge tone="default">{expense.category}</YambiBadge>
            )}
          </div>
          <TextSmallYambi
            text={`${expense.notes || ''}${
              expense.createdAt
                ? `${expense.notes ? ' · ' : ''}${getDateFormat(expense.createdAt, lang, 1)}`
                : ''
            }`}
            numberLines={1}
          />
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <YambiText
          size="normal"
          bold
          color="error"
          className="font-mono"
          text={`-${expense.amount.toLocaleString()} ${currency}`}
        />
        {onDelete && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onDelete(expense._id)}
          >
            <Trash2
              className="w-3.5 h-3.5"
              style={{ color: 'var(--yambi-gray)' }}
            />
          </Button>
        )}
      </div>
    </div>
  );
});

export default ExpenseRowItem;
