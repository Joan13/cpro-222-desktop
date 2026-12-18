import { useCallback, useEffect, useMemo, useState } from 'react';
import { Receipt, RefreshCw, Search, ShoppingCart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import SaleDetailModal from '../../components/business/SaleDetailModal';
import { SaleRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { getSalesHistoryFromSqlite } from '../../db/repositories/businessManagementRepo';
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
  const { activeBusinessId, activeSalesPointId } =
    useAppSelector(selectPersistedApp);

  const [sales, setSales] = useState<TSale[]>([]);
  const [selectedSale, setSelectedSale] = useState<TSale | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSelectSale = useCallback((sale: TSale) => {
    setSelectedSale(sale);
  }, []);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const localList = await getSalesHistoryFromSqlite(
        activeBusinessId,
        activeSalesPointId
      );
      setSales(localList);

      if (connected && user.phone_number) {
        const synced = await syncAllBusinessDataFromServer(user.phone_number);
        if (synced) {
          const updated = await getSalesHistoryFromSqlite(
            activeBusinessId,
            activeSalesPointId
          );
          setSales(updated);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeSalesPointId, connected, user.phone_number]);

  useEffect(() => {
    void loadSales();
  }, [loadSales]);

  const query = (localSearch || text_business_search).trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!query) return sales;
    return sales.filter(
      (s) =>
        (s.item_name || '').toLowerCase().includes(query) ||
        (s.buyer_name || '').toLowerCase().includes(query) ||
        (s.buyer_phone || '').toLowerCase().includes(query) ||
        (s.payment_method || '').toLowerCase().includes(query)
    );
  }, [query, sales]);

  const totalRevenue = useMemo(
    () => filtered.reduce((acc, s) => acc + (Number(s.total_price) || 0), 0),
    [filtered]
  );

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div
          className="flex-1 min-w-[220px] flex items-center gap-2 px-3.5 py-2.5 rounded-xl border"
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

        <div className="flex items-center gap-2.5 flex-wrap">
          <YambiBadge tone="success">
            {totalRevenue.toLocaleString()} {filtered[0]?.currency || 'USD'}
          </YambiBadge>
          <YambiBadge tone="default">{filtered.length}</YambiBadge>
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
        {filtered.length === 0 ? (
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
            {filtered.map((sale) => (
              <SaleRowItem
                key={sale._id}
                sale={sale}
                onSelect={handleSelectSale}
              />
            ))}
          </div>
        )}
      </YambiCard>

      {filtered.length > 0 && (
        <div className="flex justify-end px-2">
          <YambiText
            size="small"
            color="gray"
            text={`${t('total_sales')}: ${filtered.length}`}
          />
        </div>
      )}

      <SaleDetailModal
        sale={selectedSale}
        onClose={() => setSelectedSale(null)}
        onDeleted={() => void loadSales()}
      />
    </div>
  );
};

export default SalesHistoryPage;
