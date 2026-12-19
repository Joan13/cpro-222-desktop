import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RefreshCw, Search, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { resolveLanguageCode } from '../../lang/languages';
import apiClient from '../../services/api';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import SubscriberRowItem, {
  type TBusinessSubscriber,
} from '../lists/SubscriberRowItem';
import { Button } from '../ui/button';
import { Spinner } from '../ui/spinner';
import { YambiBadge } from '../ui/YambiCard';
import { TextBigYambi, TextSmallYambi } from '../ui/YambiText';

interface BusinessSubscribersModalProps {
  open: boolean;
  businessId: string | null;
  businessName?: string;
  onClose: () => void;
}

export const BusinessSubscribersModal = ({
  open,
  businessId,
  businessName,
  onClose,
}: BusinessSubscribersModalProps) => {
  const { t } = useTranslation();
  const { langApp } = useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [subscribers, setSubscribers] = useState<TBusinessSubscriber[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchSubscribers = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    try {
      const res = await apiClient.post(
        '/yambi/API/get_subscriptions',
        { business_id: businessId },
        { timeout: 12000 }
      );
      if (res.data?.success === '1' && Array.isArray(res.data?.subscriptions)) {
        setSubscribers(res.data.subscriptions as TBusinessSubscriber[]);
      }
    } catch (err) {
      console.warn('[BusinessSubscribersModal] fetch failed:', err);
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    if (open && businessId) {
      setSearch('');
      void fetchSubscribers();
    }
  }, [open, businessId, fetchSubscribers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter(
      (s) =>
        (s.user_names || '').toLowerCase().includes(q) ||
        (s.username || '').toLowerCase().includes(q) ||
        (s.phone_number || '').toLowerCase().includes(q)
    );
  }, [search, subscribers]);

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
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[85vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <div
              className="flex items-center justify-between px-5 py-4 border-b shrink-0"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-accent)' }} />
                <TextBigYambi
                  bold
                  text={businessName ? `${t('subscribers')} · ${businessName}` : t('subscribers')}
                  numberLines={1}
                />
                <YambiBadge tone="primary">{subscribers.length}</YambiBadge>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={loading}
                  onClick={() => void fetchSubscribers()}
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </Button>
                <Button type="button" variant="ghost" size="icon" onClick={onClose}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <div className="px-5 pt-3 pb-2 shrink-0">
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yambi-gray)' }} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('search')}
                  className="w-full bg-transparent text-xs outline-none"
                  style={{ color: 'var(--yambi-text)' }}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-4">
              {loading ? (
                <div className="py-12 flex items-center justify-center">
                  <Spinner className="w-5 h-5" />
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-12 text-center">
                  <TextSmallYambi text={t('subscribers')} />
                </div>
              ) : (
                <div className="divide-y divide-[var(--yambi-border)]">
                  {filtered.map((sub, idx) => (
                    <SubscriberRowItem
                      key={sub._id || sub.user_id || sub.phone_number || idx}
                      subscriber={sub}
                      lang={lang}
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default BusinessSubscribersModal;
