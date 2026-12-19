import { memo } from 'react';
import { CloudOff, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getDateFormat, renderCurrency } from '../../config/Constants';
import type { TExpense } from '../../types/types';
import {
  getExpenseCategoryColor,
  getExpenseCategoryIcon,
  type TExpenseCategoryOption,
} from '../../utils/expenseCategories';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface ExpenseRowItemProps {
  expense: TExpense;
  lang: string;
  categories?: TExpenseCategoryOption[];
  onSelect?: (expense: TExpense) => void;
  onDelete?: (expense: TExpense) => void;
}

export const ExpenseRowItem = memo(function ExpenseRowItem({
  expense,
  lang,
  categories,
  onSelect,
  onDelete,
}: ExpenseRowItemProps) {
  const { t } = useTranslation();
  const currency = renderCurrency(expense.currency_code || expense.currency);
  const qty = Math.max(1, Number(expense.quantity) || 1);
  const totalAmount = (Number(expense.amount) || 0) * qty;
  const isDebt = expense.debt === 1;
  const isDeleted = expense.expense_active === 2;
  const paymentType = expense.payment_type ?? (isDebt ? 0 : 1);

  const catOption =
    expense.category_id && categories
      ? categories.find((c) => c.id === expense.category_id)
      : undefined;
  const categoryLabel =
    catOption?.name ||
    (expense.category && !/^\d+$/.test(expense.category) ? expense.category : '');
  const catColor = getExpenseCategoryColor(expense.category_id, 'var(--yambi-error)');
  const CatIcon = getExpenseCategoryIcon(expense.category_id);

  const paymentLabel =
    paymentType === 1
      ? t('cash')
      : paymentType === 2
      ? t('card')
      : paymentType === 3
      ? t('bank')
      : '';

  return (
    <div
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onClick={() => onSelect?.(expense)}
      onKeyDown={(e) => {
        if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelect(expense);
        }
      }}
      className={`py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-4 transition-colors ${
        onSelect ? 'cursor-pointer hover:bg-[var(--yambi-like-border)]/50' : ''
      } ${isDeleted ? 'opacity-60' : ''}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: `${catColor}18`,
            borderColor: `${catColor}35`,
            color: catColor,
          }}
        >
          <CatIcon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <YambiText
              size="normal"
              weight="semibold"
              text={expense.title}
              numberLines={1}
            />
            {isDeleted && <YambiBadge tone="error">{t('deleted')}</YambiBadge>}
            {categoryLabel && <YambiBadge tone="default">{categoryLabel}</YambiBadge>}
            {qty > 1 && <YambiBadge tone="primary">×{qty}</YambiBadge>}
            {isDebt ? (
              <YambiBadge tone="error">{t('debt')}</YambiBadge>
            ) : (
              paymentLabel && <YambiBadge tone="default">{paymentLabel}</YambiBadge>
            )}
            {expense.wallet && expense.wallet > 1 && (
              <YambiBadge tone="default">
                {t('wallet')} {expense.wallet}
              </YambiBadge>
            )}
            {expense.uploaded === 0 && (
              <span
                className="inline-flex items-center"
                style={{ color: 'var(--yambi-gray)' }}
              >
                <CloudOff className="w-3.5 h-3.5" />
              </span>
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
        <div className="text-right">
          <YambiText
            size="normal"
            bold
            color={isDeleted ? 'gray' : 'error'}
            className={`font-mono ${isDeleted ? 'line-through' : ''}`}
            text={`${totalAmount.toLocaleString()} ${currency}`}
          />
          {qty > 1 && (
            <TextSmallYambi
              className="font-mono"
              text={`${(Number(expense.amount) || 0).toLocaleString()} × ${qty}`}
            />
          )}
        </div>
        {onDelete && !isDeleted && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(expense);
            }}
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
