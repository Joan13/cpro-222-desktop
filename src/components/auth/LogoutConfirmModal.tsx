import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, LogOut, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/button';
import { TextBigYambi, YambiText } from '../ui/YambiText';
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
                <TextBigYambi bold text={t('signout')} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isLoggingOut}
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            <YambiText
              as="p"
              size="normal"
              color="gray"
              text={t('signout_text')}
              className="leading-relaxed"
            />

            {pendingCount > 0 && (
              <div
                className="flex items-start gap-2.5 p-3 rounded-xl border"
                style={{ borderColor: 'var(--yambi-error)' }}
              >
                <AlertTriangle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--yambi-error)' }}
                />
                <YambiText
                  size="small"
                  color="error"
                  weight="medium"
                  text={`${pendingCount} — ${t('waiting_for_network')}`}
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoggingOut}
                onClick={onClose}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                loading={isLoggingOut}
                onClick={() => void handleConfirmLogout()}
              >
                {t('confirm_action')}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default LogoutConfirmModal;
