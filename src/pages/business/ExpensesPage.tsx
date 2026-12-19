import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  CreditCard,
  DollarSign,
  Landmark,
  MapPin,
  Plus,
  RefreshCw,
  Tag,
  TrendingDown,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ExpenseRowItem } from '../../components/lists';
import { ExpenseDetailModal } from '../../components/modals/ExpenseDetailModal';
import { Button } from '../../components/ui/button';
import {
  DateRangePicker,
  type DateRangeValue,
} from '../../components/ui/DatePicker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { Switch } from '../../components/ui/switch';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, TextSmallYambi, YambiText } from '../../components/ui/YambiText';
import { GLOBAL_CURRENCIES, renderCurrency } from '../../config/Constants';
import {
  createExpenseOfflineFirst,
  deleteExpenseLocal,
  getBusinessUsersFromSqlite,
  getExpensesFromSqlite,
  syncExpensesFromServer,
} from '../../db/repositories/businessManagementRepo';
import {
  getBusinessesFromSqlite,
  getSellsPointsFromSqlite,
} from '../../db/repositories/businessRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectApp } from '../../store/reducers/appSlice';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusiness, TExpense, TSellsPoint } from '../../types/types';
import {
  getExpenseCategoryColor,
  getExpenseCategoryIcon,
  type TExpenseCategoryOption,
} from '../../utils/expenseCategories';

const WALLETS = Array.from({ length: 10 }, (_, i) => i + 1);

export const ExpensesPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);
  const { connected, socketConnected } = useAppSelector(selectApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [expenses, setExpenses] = useState<TExpense[]>([]);
  const [businesses, setBusinesses] = useState<TBusiness[]>([]);
  const [salesPoints, setSalesPoints] = useState<TSellsPoint[]>([]);
  const [dateRange, setDateRange] = useState<DateRangeValue>({ from: '', to: '' });
  const [loading, setLoading] = useState(false);

  // Add / Edit Expense Modal state (full parity with Yambi Mobile AddExpense.tsx)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<TExpense | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<TExpense | null>(null);
  const [allSalesPoints, setAllSalesPoints] = useState<TSellsPoint[]>([]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [currencyCode, setCurrencyCode] = useState<number>(1);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [wallet, setWallet] = useState<number>(1);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [selectedSalesPointId, setSelectedSalesPointId] = useState<string>('');
  const [paymentType, setPaymentType] = useState<number>(1); // 1=cash, 2=card, 3=bank, 0=debt
  const [debt, setDebt] = useState<boolean>(false);
  const [description, setDescription] = useState('');
  const [validationError, setValidationError] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal state
  const [pendingDelete, setPendingDelete] = useState<TExpense | null>(null);
  const [deleting, setDeleting] = useState(false);

  const expenseCategories = useMemo<TExpenseCategoryOption[]>(() => {
    const raw = t('expenses_categories', { returnObjects: true });
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is TExpenseCategoryOption =>
        Boolean(item && typeof item === 'object' && 'id' in item && 'name' in item)
      )
      .map((item) => ({
        id: Number(item.id),
        name: String(item.name || ''),
        items: String(item.items || ''),
      }));
  }, [t]);

  const loadExpenses = useCallback(
    async (withServerSync = false) => {
      setLoading(true);
      try {
        // Determine if current user is system admin or business owner (level 1)
        const [bizList, activeSpList, staffList] = await Promise.all([
          getBusinessesFromSqlite(),
          activeBusinessId
            ? getSellsPointsFromSqlite(activeBusinessId)
            : Promise.resolve([]),
          getBusinessUsersFromSqlite(activeBusinessId),
        ]);
        const activeBiz = bizList.find((b) => b._id === activeBusinessId);
        const myKeys = new Set(
          [user.phone_number, user.user_id].filter(Boolean)
        );
        const isAdminOrOwner =
          user.user_level === 2 ||
          Boolean(activeBiz?.business_owner && myKeys.has(activeBiz.business_owner)) ||
          staffList.some(
            (s) =>
              s.level === 1 &&
              s.active !== 2 &&
              (myKeys.has(s.user_id) || (s.phone_number ? myKeys.has(s.phone_number) : false))
          );

        // Offline-first: ALWAYS read local SQLite immediately first
        const localList = await getExpensesFromSqlite(
          activeBusinessId,
          activeSalesPointId,
          isAdminOrOwner
        );
        setExpenses(localList);
        setBusinesses(bizList);
        setAllSalesPoints(activeSpList);

        // Background server sync only when online
        if (withServerSync && connected && activeBusinessId) {
          const synced = await syncExpensesFromServer({
            businessId: activeBusinessId,
            salesPointId: activeSalesPointId,
            phoneNumber: user.phone_number,
            userId: user.user_id,
          });
          if (synced) {
            const refreshed = await getExpensesFromSqlite(
              activeBusinessId,
              activeSalesPointId,
              isAdminOrOwner
            );
            setExpenses(refreshed);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [
      activeBusinessId,
      activeSalesPointId,
      connected,
      user.phone_number,
      user.user_id,
      user.user_level,
    ]
  );

  useEffect(() => {
    void loadExpenses(true);
  }, [loadExpenses]);

  // Refresh local upload status badges once socket reconnects and flushes outbox
  useEffect(() => {
    if (!socketConnected) return;
    const timer = setTimeout(() => {
      void loadExpenses(false);
    }, 1200);
    return () => clearTimeout(timer);
  }, [socketConnected, loadExpenses]);

  // Load sales points whenever modal's selectedBusinessId changes
  useEffect(() => {
    if (!selectedBusinessId) {
      setSalesPoints([]);
      return;
    }
    let cancelled = false;
    void getSellsPointsFromSqlite(selectedBusinessId).then((pts) => {
      if (!cancelled) setSalesPoints(pts);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedBusinessId]);

  const filteredExpenses = useMemo(() => {
    if (!dateRange.from && !dateRange.to) return expenses;
    const start = dateRange.from || dateRange.to;
    const end = dateRange.to || dateRange.from;
    return expenses.filter((exp) => {
      const day = (exp.createdAt || '').slice(0, 10);
      if (!day) return false;
      return day >= start && day <= end;
    });
  }, [dateRange.from, dateRange.to, expenses]);

  // Group totals strictly per currency (never mix currencies, exclude deleted expenses)
  const totalsByCurrency = useMemo(() => {
    const map = new Map<string, number>();
    for (const exp of filteredExpenses) {
      if (exp.expense_active === 2) continue;
      const cur = renderCurrency(exp.currency_code || exp.currency);
      const qty = Math.max(1, Number(exp.quantity) || 1);
      const lineTotal = (Number(exp.amount) || 0) * qty;
      map.set(cur, (map.get(cur) || 0) + lineTotal);
    }
    return Array.from(map.entries());
  }, [filteredExpenses]);

  const openAddModal = () => {
    setEditingExpense(null);
    setTitle('');
    setAmount('');
    setQuantity('1');
    setCurrencyCode(1);
    setCategoryId(0);
    setWallet(1);
    setSelectedBusinessId(activeBusinessId || '');
    setSelectedSalesPointId(activeSalesPointId || '');
    setPaymentType(1);
    setDebt(false);
    setDescription('');
    setValidationError('');
    setModalOpen(true);
  };

  const openEditModal = useCallback((expense: TExpense) => {
    setSelectedExpense(null);
    setEditingExpense(expense);
    setTitle(expense.title || '');
    setAmount(String(expense.amount ?? ''));
    setQuantity(String(Math.max(1, Number(expense.quantity) || 1)));
    setCurrencyCode(expense.currency_code || 1);
    setCategoryId(expense.category_id || 0);
    setWallet(Math.max(1, Number(expense.wallet) || 1));
    setSelectedBusinessId(expense.business_id || activeBusinessId || '');
    setSelectedSalesPointId(expense.sales_point_id || '');
    const isDebt = expense.debt === 1;
    setDebt(isDebt);
    setPaymentType(isDebt ? 0 : expense.payment_type || 1);
    setDescription(expense.notes || '');
    setValidationError('');
    setModalOpen(true);
  }, [activeBusinessId]);

  const handleSelectExpense = useCallback((expense: TExpense) => {
    setSelectedExpense(expense);
  }, []);

  const selectedCategory = useMemo(
    () => expenseCategories.find((c) => c.id === categoryId) || null,
    [expenseCategories, categoryId]
  );

  const selectedBusiness = useMemo(
    () => businesses.find((b) => b._id === selectedBusinessId) || null,
    [businesses, selectedBusinessId]
  );

  const selectedSalesPoint = useMemo(
    () => salesPoints.find((sp) => sp._id === selectedSalesPointId) || null,
    [salesPoints, selectedSalesPointId]
  );

  const parsedAmount = parseFloat(amount || '0') || 0;
  const parsedQty = parseInt(quantity || '1', 10) || 0;
  const calculatedTotal = parsedAmount * Math.max(1, parsedQty);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !title.trim() ||
      parsedAmount <= 0 ||
      parsedQty <= 0 ||
      categoryId <= 0
    ) {
      setValidationError(t('fields_error_validation'));
      return;
    }

    const effectiveBusinessId = selectedBusinessId || activeBusinessId || '';
    if (!effectiveBusinessId) {
      setValidationError(t('fields_error_validation'));
      return;
    }

    setValidationError('');
    setSaving(true);
    try {
      await createExpenseOfflineFirst({
        _id: editingExpense?._id,
        createdAt: editingExpense?.createdAt,
        businessId: effectiveBusinessId,
        salesPointId: selectedSalesPointId || '',
        title: title.trim(),
        categoryId,
        categoryName: selectedCategory?.name || String(categoryId),
        amount: parsedAmount,
        quantity: parsedQty,
        currencyCode,
        paymentType: debt ? 0 : paymentType,
        debt: debt ? 1 : 0,
        wallet,
        notes: description.trim(),
        operatorPhone: user.phone_number,
      });
      setModalOpen(false);
      setEditingExpense(null);
      await loadExpenses(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestDelete = useCallback((expense: TExpense) => {
    setPendingDelete(expense);
  }, []);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const deletedId = pendingDelete._id;
      await deleteExpenseLocal(deletedId, user.phone_number);
      setPendingDelete(null);
      setSelectedExpense((prev) => (prev?._id === deletedId ? null : prev));
      await loadExpenses(false);
    } finally {
      setDeleting(false);
    }
  };

  const SelectedCatIcon = getExpenseCategoryIcon(categoryId);
  const selectedCatColor = getExpenseCategoryColor(categoryId);

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <TrendingDown className="w-4 h-4" style={{ color: 'var(--yambi-error)' }} />
          <TextBigYambi bold text={t('expenses')} />
          {totalsByCurrency.length > 0 ? (
            totalsByCurrency.map(([cur, total]) => (
              <YambiBadge key={cur} tone="error">
                {total.toLocaleString()} {cur}
              </YambiBadge>
            ))
          ) : (
            <YambiBadge tone="default">0</YambiBadge>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <DateRangePicker
            value={dateRange}
            onChange={setDateRange}
            placeholder={t('filter_by_date')}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadExpenses(true)}
          >
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>{t('refresh')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!activeBusinessId}
            onClick={openAddModal}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add_expense')}</span>
          </Button>
        </div>
      </YambiCard>

      <YambiCard>
        {filteredExpenses.length === 0 ? (
          <div className="py-12 text-center">
            <TextSmallYambi text={t('expenses')} />
          </div>
        ) : (
          <div className="divide-y divide-[var(--yambi-border)]">
            {filteredExpenses.map((exp) => (
              <ExpenseRowItem
                key={exp._id}
                expense={exp}
                lang={lang}
                categories={expenseCategories}
                onSelect={handleSelectExpense}
                onDelete={handleRequestDelete}
              />
            ))}
          </div>
        )}
      </YambiCard>

      {/* Add Expense Modal — Full parity with Yambi Mobile AddExpense.tsx */}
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
              className="w-full max-w-xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              {/* Header */}
              <div
                className="flex items-center justify-between px-6 py-4 border-b shrink-0"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <TrendingDown className="w-5 h-5" style={{ color: 'var(--yambi-error)' }} />
                  <TextBigYambi
                    bold
                    text={editingExpense ? t('edit') : t('add_expense')}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {/* Scrollable Form Body */}
              <div className="overflow-y-auto px-6 py-4 flex flex-col gap-4">
                {validationError && (
                  <div
                    className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs"
                    style={{
                      backgroundColor: 'rgba(239, 68, 68, 0.1)',
                      borderColor: 'var(--yambi-error)',
                      color: 'var(--yambi-error)',
                    }}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{validationError}</span>
                  </div>
                )}

                {/* Section 1: Montant, Quantité & Devise */}
                <div
                  className="rounded-2xl border p-4 flex flex-col gap-3"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2 flex flex-col gap-1.5">
                      <TextSmallYambi text={`${t('amount')} *`} />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={amount}
                        onChange={(e) => {
                          setAmount(e.target.value);
                          if (validationError) setValidationError('');
                        }}
                        placeholder="0.00"
                        className="w-full px-3.5 py-2.5 rounded-xl border text-base font-semibold font-mono outline-none"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: 'var(--yambi-border)',
                          color: 'var(--yambi-text)',
                        }}
                      />
                    </div>
                    <div className="col-span-1 flex flex-col gap-1.5">
                      <TextSmallYambi text={`${t('quantity')} *`} />
                      <input
                        type="number"
                        step="1"
                        min="1"
                        required
                        value={quantity}
                        onChange={(e) => {
                          setQuantity(e.target.value.replace(/[^0-9]/g, ''));
                          if (validationError) setValidationError('');
                        }}
                        placeholder="1"
                        className="w-full px-3.5 py-2.5 rounded-xl border text-base font-semibold font-mono text-center outline-none"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: 'var(--yambi-border)',
                          color: 'var(--yambi-text)',
                        }}
                      />
                    </div>
                  </div>

                  {/* Currency Dropdown */}
                  <div className="flex flex-col gap-1.5">
                    <TextSmallYambi text={`${t('currency')} *`} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-between h-11 rounded-xl"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <DollarSign
                              className="w-4 h-4 shrink-0"
                              style={{ color: 'var(--yambi-accent)' }}
                            />
                            <span className="font-semibold truncate">
                              {renderCurrency(currencyCode)}
                            </span>
                          </span>
                          <ChevronDown className="w-4 h-4 opacity-70 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="start"
                        className="w-80 max-h-64 overflow-y-auto"
                      >
                        {GLOBAL_CURRENCIES.map((code, idx) => {
                          const isSelected = currencyCode === code;
                          return (
                            <DropdownMenuItem
                              key={code}
                              onSelect={() => setCurrencyCode(code)}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="flex items-center gap-2 truncate">
                                <span
                                  className="text-xs font-mono opacity-60 w-6"
                                >
                                  {idx + 1}.
                                </span>
                                <span className="truncate">
                                  {renderCurrency(code)}
                                </span>
                              </span>
                              {isSelected && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: 'var(--yambi-accent)' }}
                                />
                              )}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {/* Live Calculated Total Preview when Quantity > 1 */}
                  {parsedAmount > 0 && parsedQty > 1 && (
                    <div
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--yambi-like-border)',
                        borderColor: 'var(--yambi-accent)',
                      }}
                    >
                      <YambiText size="small" color="gray" bold text={t('total')} />
                      <YambiText
                        size="normal"
                        color="high"
                        bold
                        className="font-mono"
                        text={`${calculatedTotal.toLocaleString()} ${renderCurrency(currencyCode)}`}
                      />
                    </div>
                  )}
                </div>

                {/* Section 2: Détails & Classification */}
                <div
                  className="rounded-2xl border p-4 flex flex-col gap-3"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  {/* Title */}
                  <div className="flex flex-col gap-1.5">
                    <TextSmallYambi text={`${t('title')} *`} />
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (validationError) setValidationError('');
                      }}
                      placeholder={t('enter_expense_title')}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                        color: 'var(--yambi-text)',
                      }}
                    />
                  </div>

                  {/* Category Dropdown */}
                  <div className="flex flex-col gap-1.5">
                    <TextSmallYambi text={`${t('category')} *`} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-between h-11 rounded-xl"
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            {categoryId > 0 ? (
                              <span
                                className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: `${selectedCatColor}22`,
                                  color: selectedCatColor,
                                }}
                              >
                                <SelectedCatIcon className="w-3.5 h-3.5" />
                              </span>
                            ) : (
                              <Tag
                                className="w-4 h-4 shrink-0"
                                style={{ color: 'var(--yambi-accent)' }}
                              />
                            )}
                            <span
                              className="truncate"
                              style={{
                                fontWeight: categoryId > 0 ? 600 : 400,
                                color:
                                  categoryId > 0
                                    ? 'var(--yambi-text)'
                                    : 'var(--yambi-gray)',
                              }}
                            >
                              {selectedCategory?.name || t('select_category')}
                            </span>
                          </span>
                          <ChevronDown className="w-4 h-4 opacity-70 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="start"
                        className="w-[420px] max-h-72 overflow-y-auto"
                      >
                        {expenseCategories.map((cat) => {
                          const isSelected = categoryId === cat.id;
                          const color = getExpenseCategoryColor(cat.id);
                          const Icon = getExpenseCategoryIcon(cat.id);
                          return (
                            <DropdownMenuItem
                              key={cat.id}
                              onSelect={() => {
                                setCategoryId(cat.id);
                                if (validationError) setValidationError('');
                              }}
                              className="flex items-center gap-3 py-2"
                            >
                              <span
                                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: `${color}1F`,
                                  color,
                                }}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium truncate">
                                  {cat.name}
                                </div>
                                {cat.items && (
                                  <div
                                    className="text-xs truncate"
                                    style={{ color: 'var(--yambi-gray)' }}
                                  >
                                    {cat.items}
                                  </div>
                                )}
                              </div>
                              {isSelected && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color }}
                                />
                              )}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {/* Wallet Dropdown */}
                  <div className="flex flex-col gap-1.5">
                    <TextSmallYambi text={t('wallet')} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-between h-11 rounded-xl"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Wallet
                              className="w-4 h-4 shrink-0"
                              style={{ color: 'var(--yambi-accent)' }}
                            />
                            <span className="font-semibold truncate">
                              {`${t('wallet')} ${wallet}${wallet === 1 ? ` (${t('primary')})` : ''}`}
                            </span>
                          </span>
                          <ChevronDown className="w-4 h-4 opacity-70 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="start"
                        className="w-72 max-h-64 overflow-y-auto"
                      >
                        {WALLETS.map((w) => (
                          <DropdownMenuItem
                            key={w}
                            onSelect={() => setWallet(w)}
                            className="flex items-center justify-between"
                          >
                            <span>
                              {`${t('wallet')} ${w}${w === 1 ? ` (${t('primary')})` : ''}`}
                            </span>
                            {wallet === w && (
                              <Check
                                className="w-4 h-4"
                                style={{ color: 'var(--yambi-accent)' }}
                              />
                            )}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {/* Business & Sales Point Dropdowns */}
                  {businesses.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1.5">
                        <TextSmallYambi text={t('business')} />
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              className="w-full justify-between h-11 rounded-xl"
                            >
                              <span className="flex items-center gap-2 truncate">
                                <Building2
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: 'var(--yambi-accent)' }}
                                />
                                <span className="truncate">
                                  {selectedBusiness?.business_name ||
                                    t('select_business')}
                                </span>
                              </span>
                              <ChevronDown className="w-4 h-4 opacity-70 shrink-0" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="w-64 max-h-60 overflow-y-auto"
                          >
                            {businesses.map((b) => (
                              <DropdownMenuItem
                                key={b._id}
                                onSelect={() => {
                                  setSelectedBusinessId(b._id);
                                  setSelectedSalesPointId('');
                                }}
                                className="flex items-center justify-between"
                              >
                                <span className="truncate">{b.business_name}</span>
                                {selectedBusinessId === b._id && (
                                  <Check
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: 'var(--yambi-accent)' }}
                                  />
                                )}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <TextSmallYambi text={t('sales_point')} />
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              className="w-full justify-between h-11 rounded-xl"
                            >
                              <span className="flex items-center gap-2 truncate">
                                <MapPin
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: 'var(--yambi-accent)' }}
                                />
                                <span className="truncate">
                                  {selectedSalesPoint?.sells_point_name ||
                                    t('none')}
                                </span>
                              </span>
                              <ChevronDown className="w-4 h-4 opacity-70 shrink-0" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="w-64 max-h-60 overflow-y-auto"
                          >
                            <DropdownMenuItem
                              onSelect={() => setSelectedSalesPointId('')}
                              className="flex items-center justify-between italic"
                            >
                              <span>{t('none')}</span>
                              {!selectedSalesPointId && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: 'var(--yambi-accent)' }}
                                />
                              )}
                            </DropdownMenuItem>
                            {salesPoints.map((sp) => (
                              <DropdownMenuItem
                                key={sp._id}
                                onSelect={() => setSelectedSalesPointId(sp._id)}
                                className="flex items-center justify-between"
                              >
                                <span className="truncate">
                                  {sp.sells_point_name}
                                </span>
                                {selectedSalesPointId === sp._id && (
                                  <Check
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: 'var(--yambi-accent)' }}
                                  />
                                )}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Mode de Paiement, Dette & Description */}
                <div
                  className="rounded-2xl border p-4 flex flex-col gap-3"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <TextSmallYambi text={t('payment_type')} />
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 1, label: t('cash'), Icon: DollarSign },
                      { id: 2, label: t('card'), Icon: CreditCard },
                      { id: 3, label: t('bank'), Icon: Landmark },
                    ].map(({ id, label, Icon }) => {
                      const isSelected = !debt && paymentType === id;
                      return (
                        <Button
                          key={id}
                          type="button"
                          variant={isSelected ? 'default' : 'outline'}
                          size="sm"
                          disabled={debt}
                          onClick={() => setPaymentType(id)}
                          className="h-10 rounded-xl justify-center gap-1.5"
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{label}</span>
                        </Button>
                      );
                    })}
                  </div>

                  {/* Debt Switch */}
                  <div
                    className="flex items-center justify-between py-3 border-y"
                    style={{ borderColor: 'var(--yambi-border)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <AlertCircle
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: debt ? 'var(--yambi-error)' : 'var(--yambi-gray)',
                        }}
                      />
                      <YambiText
                        size="normal"
                        color={debt ? 'error' : 'default'}
                        bold={debt}
                        text={t('debt')}
                      />
                    </div>
                    <Switch
                      checked={debt}
                      onCheckedChange={(checked) => {
                        setDebt(checked);
                        setPaymentType(checked ? 0 : 1);
                      }}
                    />
                  </div>

                  {/* Description */}
                  <div className="flex flex-col gap-1.5">
                    <TextSmallYambi text={t('description')} />
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={t('enter_description')}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none resize-none"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                        color: 'var(--yambi-text)',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div
                className="flex items-center justify-end gap-2 px-6 py-4 border-t shrink-0"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                >
                  {t('cancel')}
                </Button>
                <Button type="submit" size="sm" loading={saving}>
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>{t('save')}</span>
                </Button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expense Detail Modal — View, Print, Edit, Delete */}
      <ExpenseDetailModal
        expense={selectedExpense}
        lang={lang}
        businessName={
          selectedExpense
            ? businesses.find((b) => b._id === selectedExpense.business_id)
                ?.business_name
            : undefined
        }
        salesPointName={
          selectedExpense?.sales_point_id
            ? allSalesPoints.find(
                (sp) => sp._id === selectedExpense.sales_point_id
              )?.sells_point_name
            : undefined
        }
        categories={expenseCategories}
        onClose={() => setSelectedExpense(null)}
        onEdit={openEditModal}
        onDelete={handleRequestDelete}
      />

      {/* Delete Expense Confirmation Modal */}
      <AnimatePresence>
        {pendingDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !deleting && setPendingDelete(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border shadow-2xl p-5 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi bold text={t('delete')} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={deleting}
                  onClick={() => setPendingDelete(null)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <YambiText
                size="normal"
                color="gray"
                text={`${pendingDelete.title} (${(
                  (Number(pendingDelete.amount) || 0) *
                  Math.max(1, Number(pendingDelete.quantity) || 1)
                ).toLocaleString()} ${renderCurrency(
                  pendingDelete.currency_code || pendingDelete.currency
                )})`}
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={deleting}
                  onClick={() => setPendingDelete(null)}
                >
                  {t('cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  loading={deleting}
                  onClick={() => void handleConfirmDelete()}
                >
                  {t('confirm_action')}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ExpensesPage;
