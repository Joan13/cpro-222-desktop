import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2, LogOut, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  checkUnsyncedBeforeLogout,
  performLogout,
} from '../../services/authService';
import { useAppDispatch } from '../../store/app/hooks';

interface LogoutConfirmModalProps {
  open: boolean;
  onClose: () => void;
}

export const LogoutConfirmModal = ({
  open,
  onClose,
}: LogoutConfirmModalProps) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [pendingCount, setPendingCount] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void checkUnsyncedBeforeLogout().then((count) => {
      if (active) setPendingCount(count);
    });
    return () => {
      active = false;
    };
  }, [open]);

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await performLogout(dispatch);
      onClose();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !isLoggingOut && onClose()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border shadow-2xl p-6 flex flex-col gap-5"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
              color: 'var(--yambi-text)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--yambi-like-border)',
                    color: 'var(--yambi-error)',
                  }}
                >
                  <LogOut className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold">{t('signout')}</h3>
              </div>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={onClose}
                className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
                style={{ color: 'var(--yambi-gray)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm leading-relaxed" style={{ color: 'var(--yambi-gray)' }}>
              {t('signout_text')}
            </p>

            {pendingCount > 0 && (
              <div
                className="flex items-start gap-2.5 p-3 rounded-xl border text-xs font-medium"
                style={{
                  borderColor: 'var(--yambi-error)',
                  color: 'var(--yambi-error)',
                }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {pendingCount} — {t('waiting_for_network')}
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold border hover:opacity-80 transition-opacity cursor-pointer"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                  color: 'var(--yambi-text)',
                }}
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => void handleConfirmLogout()}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--yambi-error)',
                  color: '#FFFFFF',
                }}
              >
                {isLoggingOut && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('confirm')}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default LogoutConfirmModal;
