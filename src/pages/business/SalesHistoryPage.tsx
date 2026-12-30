import { useCallback, useEffect, useMemo, useState } from 'react';
import { Layers, Receipt, RefreshCw, Search, ShoppingCart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import GroupedReceiptDetailModal from '../../components/business/GroupedReceiptDetailModal';
import SaleDetailModal from '../../components/business/SaleDetailModal';
import { GroupedReceiptRowItem, SaleRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DateRangePicker,
  type DateRangeValue,
} from '../../components/ui/DatePicker';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { getSalesHistoryFromSqlite } from '../../db/repositories/businessManagementRepo';
import {
  getGroupedTransactionsFromSqlite,
  type GroupedReceiptWithItems,
  type ReceiptPaymentStatus,
} from '../../db/repositories/groupedTransactionsRepo';
import {
  computeSalePaymentSummary,
  getPaymentsBySaleIdsFromSqlite,
  type SalePaymentRow,
} from '../../db/repositories/paymentsRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { syncAllBusinessDataFromServer } from '../../services/businessSyncService';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  selectApp,
  setActiveBusinessSection,
  setActiveModule,
} from '../../store/reducers/appSlice';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TSale } from '../../types/types';

export const SalesHistoryPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { text_business_search, connected } = useAppSelector(selectApp);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [viewMode, setViewMode] = useState<'sales' | 'grouped'>('sales');
  const [sales, setSales] = useState<TSale[]>([]);
  const [groupedReceipts, setGroupedReceipts] = useState<
    GroupedReceiptWithItems[]
  >([]);
  const [paymentsBySaleId, setPaymentsBySaleId] = useState<
    Map<string, SalePaymentRow[]>
  >(new Map());
  const [selectedSale, setSelectedSale] = useState<TSale | null>(null);
  const [selectedReceipt, setSelectedReceipt] =
    useState<GroupedReceiptWithItems | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeValue>({ from: '', to: '' });
  const [loading, setLoading] = useState(false);

  const handleSelectSale = useCallback((sale: TSale) => {
    setSelectedSale(sale);
  }, []);

  const handleSelectReceipt = useCallback((receipt: GroupedReceiptWithItems) => {
    setSelectedReceipt(receipt);
  }, []);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const [localSales, localGrouped] = await Promise.all([
        getSalesHistoryFromSqlite(activeBusinessId, activeSalesPointId),
        getGroupedTransactionsFromSqlite(activeBusinessId, activeSalesPointId),
      ]);
      const localPayments = await getPaymentsBySaleIdsFromSqlite(
        localSales.map((s) => s._id)
      );
      setSales(localSales);
      setGroupedReceipts(localGrouped);
      setPaymentsBySaleId(localPayments);

      if (connected && user.phone_number) {
        const synced = await syncAllBusinessDataFromServer(user.phone_number);
        if (synced) {
          const [updatedSales, updatedGrouped] = await Promise.all([
            getSalesHistoryFromSqlite(activeBusinessId, activeSalesPointId),
            getGroupedTransactionsFromSqlite(activeBusinessId, activeSalesPointId),
          ]);
          const updatedPayments = await getPaymentsBySaleIdsFromSqlite(
            updatedSales.map((s) => s._id)
          );
          setSales(updatedSales);
          setGroupedReceipts(updatedGrouped);
          setPaymentsBySaleId(updatedPayments);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeSalesPointId, connected, user.phone_number]);

  useEffect(() => {
    void loadSales();
  }, [loadSales]);

  useEffect(() => {
    const onSyncUpdated = () => {
      void (async () => {
        const [localSales, localGrouped] = await Promise.all([
          getSalesHistoryFromSqlite(activeBusinessId, activeSalesPointId),
          getGroupedTransactionsFromSqlite(activeBusinessId, activeSalesPointId),
        ]);
        const localPayments = await getPaymentsBySaleIdsFromSqlite(
          localSales.map((s) => s._id)
        );
        setSales(localSales);
        setGroupedReceipts(localGrouped);
        setPaymentsBySaleId(localPayments);
      })();
    };
    window.addEventListener('yambi:sync-data-updated', onSyncUpdated);
    return () => {
      window.removeEventListener('yambi:sync-data-updated', onSyncUpdated);
    };
  }, [activeBusinessId, activeSalesPointId]);

  // Compute exact payment status ('paid' | 'partial' | 'debt') per sale:
  // - Fully paid (sale or its parent receipt) -> 'paid' (no badge)
  // - Single-transaction receipt (or standalone sale) with 0 paid -> 'debt'
  // - Multi-item receipt not fully paid -> 'partial' (or 'debt' only if 0 paid on whole receipt)
  // - Partially paid -> 'partial'
  const saleStatusMap = useMemo(() => {
    const receiptBySaleId = new Map<string, GroupedReceiptWithItems>();
    for (const r of groupedReceipts) {
      for (const txId of r.transactionIds) {
        receiptBySaleId.set(txId, r);
      }
    }

    const map = new Map<string, ReceiptPaymentStatus>();
    for (const s of sales) {
      const parentReceipt = receiptBySaleId.get(s._id);
      if (parentReceipt && parentReceipt.sales.length > 1) {
        if (parentReceipt.paymentStatus === 'paid') {
          map.set(s._id, 'paid');
        } else if (parentReceipt.paymentStatus === 'partial') {
          map.set(s._id, 'partial');
        } else {
          // Multi-item receipt not paid at all: mark as partial if any line paid, else debt
          map.set(s._id, 'debt');
        }
        continue;
      }

      const summary = computeSalePaymentSummary(
        s,
        paymentsBySaleId.get(s._id) || []
      );
      if (summary.isPaid) {
        map.set(s._id, 'paid');
      } else if (summary.paidAmount > 0.009) {
        map.set(s._id, 'partial');
      } else {
        map.set(s._id, 'debt');
      }
    }
    return map;
  }, [groupedReceipts, paymentsBySaleId, sales]);

  const query = (localSearch || text_business_search).trim().toLowerCase();

  const matchesDateRange = useCallback(
    (iso?: string) => {
      if (!dateRange.from && !dateRange.to) return true;
      const start = dateRange.from || dateRange.to;
      const end = dateRange.to || dateRange.from;
      const day = (iso || '').slice(0, 10);
      if (!day) return false;
      return day >= start && day <= end;
    },
    [dateRange.from, dateRange.to]
  );

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      if (!matchesDateRange(s.createdAt)) return false;
      if (!query) return true;
      return (
        (s.item_name || '').toLowerCase().includes(query) ||
        (s.buyer_name || '').toLowerCase().includes(query) ||
        (s.buyer_phone || '').toLowerCase().includes(query) ||
        (s.payment_method || '').toLowerCase().includes(query)
      );
    });
  }, [matchesDateRange, query, sales]);

  const filteredReceipts = useMemo(() => {
    return groupedReceipts.filter((r) => {
      if (!matchesDateRange(r.createdAt)) return false;
      if (!query) return true;
      return (
        (r.receipt_number || '').toLowerCase().includes(query) ||
        (r.buyer_name || '').toLowerCase().includes(query) ||
        (r.buyer_phone || '').toLowerCase().includes(query) ||
        r.sales.some((s) => (s.item_name || '').toLowerCase().includes(query))
      );
    });
  }, [groupedReceipts, matchesDateRange, query]);

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        {/* Search + Grouped Receipts Toggle right next to it */}
        <div className="flex items-center gap-2.5 flex-1 min-w-[260px] flex-wrap">
          <div
            className="flex-1 min-w-[200px] flex items-center gap-2 px-3.5 py-2.5 rounded-xl border"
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
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={t('search')}
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: 'var(--yambi-text)' }}
            />
          </div>

          <Button
            type="button"
            size="sm"
            variant={viewMode === 'grouped' ? 'default' : 'outline'}
            onClick={() =>
              setViewMode((prev) => (prev === 'grouped' ? 'sales' : 'grouped'))
            }
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t('grouped_receipts')}</span>
            <YambiBadge
              tone={viewMode === 'grouped' ? 'default' : 'primary'}
              className={viewMode === 'grouped' ? 'bg-white/20 text-white' : ''}
            >
              {filteredReceipts.length}
            </YambiBadge>
          </Button>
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
            onClick={() => void loadSales()}
          >
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>{t('refresh')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              dispatch(setActiveModule('business'));
              dispatch(setActiveBusinessSection('pos'));
            }}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>{t('new_sale')}</span>
          </Button>
        </div>
      </YambiCard>

      <YambiCard>
        {viewMode === 'grouped' ? (
          filteredReceipts.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
              <Layers
                className="w-9 h-9 opacity-35"
                style={{ color: 'var(--yambi-gray)' }}
              />
              <TextBigYambi text={t('grouped_receipts')} />
              <TextSmallYambi text={t('business_overview')} />
            </div>
          ) : (
            <div className="divide-y divide-[var(--yambi-border)]">
              {filteredReceipts.map((receipt) => (
                <GroupedReceiptRowItem
                  key={receipt._id}
                  receipt={receipt}
                  lang={lang}
                  onSelect={handleSelectReceipt}
                />
              ))}
            </div>
          )
        ) : filteredSales.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
            <Receipt
              className="w-9 h-9 opacity-35"
              style={{ color: 'var(--yambi-gray)' }}
            />
            <TextBigYambi text={t('sales')} />
            <TextSmallYambi text={t('business_overview')} />
          </div>
        ) : (
          <div className="divide-y divide-[var(--yambi-border)]">
            {filteredSales.map((sale) => (
              <SaleRowItem
                key={sale._id}
                sale={sale}
                paymentStatus={saleStatusMap.get(sale._id) ?? 'paid'}
                onSelect={handleSelectSale}
              />
            ))}
          </div>
        )}
      </YambiCard>

      {viewMode === 'sales' && filteredSales.length > 0 && (
        <div className="flex justify-end px-2">
          <YambiText
            size="small"
            color="gray"
            text={`${t('total_sales')}: ${filteredSales.length}`}
          />
        </div>
      )}

      <SaleDetailModal
        sale={selectedSale}
        onClose={() => setSelectedSale(null)}
        onDeleted={() => void loadSales()}
      />

      <GroupedReceiptDetailModal
        receipt={selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
        onDeleted={() => void loadSales()}
      />
    </div>
  );
};

export default SalesHistoryPage;
