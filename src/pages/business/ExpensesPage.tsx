import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Plus, RefreshCw, TrendingDown, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ExpenseRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, TextSmallYambi } from '../../components/ui/YambiText';
import { renderCurrency } from '../../config/Constants';
import {
  createExpenseOfflineFirst,
  deleteExpenseLocal,
  getExpensesFromSqlite,
} from '../../db/repositories/businessManagementRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TExpense } from '../../types/types';

const CURRENCY_OPTIONS = [1, 2, 3, 4, 5, 6];

export const ExpensesPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [expenses, setExpenses] = useState<TExpense[]>([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [currencyCode, setCurrencyCode] = useState<number>(2);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getExpensesFromSqlite(
        activeBusinessId,
        activeSalesPointId
      );
      setExpenses(list);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeSalesPointId]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  const totalAmount = useMemo(
    () => expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0),
    [expenses]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount) || 0;
    if (!activeBusinessId || !title.trim() || numAmount <= 0) return;

    setSaving(true);
    try {
      await createExpenseOfflineFirst({
        businessId: activeBusinessId,
        salesPointId: activeSalesPointId,
        title,
        category,
        amount: numAmount,
        currency: String(currencyCode),
        notes,
        operatorPhone: user.phone_number,
      });
      setTitle('');
      setCategory('');
      setAmount('');
      setNotes('');
      setModalOpen(false);
      await loadExpenses();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteExpenseLocal(id);
      await loadExpenses();
    },
    [loadExpenses]
  );

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <TrendingDown className="w-4 h-4" style={{ color: 'var(--yambi-error)' }} />
          <TextBigYambi bold text={t('expenses')} />
          <YambiBadge tone="error">
            -{totalAmount.toLocaleString()} {expenses[0]?.currency || 'USD'}
          </YambiBadge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadExpenses()}
          >
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>{t('refresh')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!activeBusinessId}
            onClick={() => setModalOpen(true)}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add')}</span>
          </Button>
        </div>
      </YambiCard>

      <YambiCard>
        {expenses.length === 0 ? (
          <div className="py-12 text-center">
            <TextSmallYambi text={t('expenses')} />
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--yambi-border)' }}>
            {expenses.map((exp) => (
              <ExpenseRowItem
                key={exp._id}
                expense={exp}
                lang={lang}
                onDelete={(id) => void handleDelete(id)}
              />
            ))}
          </div>
        )}
      </YambiCard>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleSave(e)}
              className="w-full max-w-md rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi bold text={t('expenses')} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex flex-col gap-3">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('enter_title')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={t('enter_amount')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline" className="w-full justify-between">
                        <span>{renderCurrency(currencyCode)}</span>
                        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {CURRENCY_OPTIONS.map((code) => (
                        <DropdownMenuItem
                          key={code}
                          onSelect={() => setCurrencyCode(code)}
                        >
                          {renderCurrency(code)}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={t('category')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('enter_description')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                >
                  {t('cancel')}
                </Button>
                <Button type="submit" size="sm" loading={saving}>
                  {t('save')}
                </Button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ExpensesPage;
