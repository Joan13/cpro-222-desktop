import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Printer, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import yambiLogo from '../../assets/logo_icon.png';
import { printHtmlDocument } from '../../services/printService';
import { Button } from '../ui/button';
import { TextBigYambi, TextSmallYambi, YambiText } from '../ui/YambiText';

interface ShareBusinessModalProps {
  open: boolean;
  shareKind: 'business' | 'item';
  targetId: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

const escapeHtml = (val: string): string =>
  val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const ShareBusinessModal = ({
  open,
  shareKind,
  targetId,
  title,
  subtitle,
  onClose,
}: ShareBusinessModalProps) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);

  const publicUrl =
    shareKind === 'item'
      ? `https://app.yambi.net/item/${targetId}`
      : `https://app.yambi.net/business/${targetId}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handlePrintQr = () => {
    const svgHtml = qrContainerRef.current?.innerHTML || '';
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { margin: 15mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; text-align: center; color: #111; }
    .poster { max-width: 360px; margin: 24px auto; padding: 28px; border: 2px solid #e2e8f0; border-radius: 20px; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    .sub { margin: 0 0 20px; font-size: 13px; color: #555; }
    .qr { display: inline-block; padding: 14px; background: #fff; border-radius: 14px; border: 1px solid #e2e8f0; }
    .url { margin-top: 16px; font-size: 12px; font-family: monospace; color: #0050b4; word-break: break-all; }
  </style>
</head>
<body>
  <div class="poster">
    <h1>${escapeHtml(title)}</h1>
    ${subtitle ? `<p class="sub">${escapeHtml(subtitle)}</p>` : ''}
    <div class="qr">${svgHtml}</div>
    <div class="url">${escapeHtml(publicUrl)}</div>
  </div>
</body>
</html>`;
    void printHtmlDocument(html);
  };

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
            className="w-full max-w-sm rounded-2xl border shadow-2xl p-6 flex flex-col items-center gap-4 text-center"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <div className="w-full flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <QrCode className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-accent)' }} />
                <TextBigYambi bold text={t('share')} />
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={onClose}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <div className="flex flex-col gap-0.5">
              <YambiText size="normal" bold text={title} numberLines={1} />
              {subtitle && <TextSmallYambi text={subtitle} numberLines={1} />}
            </div>

            {/* White QR Code Card with centered Yambi logo */}
            <div
              ref={qrContainerRef}
              className="p-4 rounded-2xl bg-white border shadow-sm"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <QRCodeSVG
                value={publicUrl}
                size={200}
                level="H"
                bgColor="#ffffff"
                fgColor="#111111"
                imageSettings={{
                  src: yambiLogo,
                  height: 36,
                  width: 36,
                  excavate: true,
                }}
              />
            </div>

            <div
              className="w-full px-3 py-2 rounded-xl border text-xs font-mono truncate"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
                color: 'var(--yambi-gray)',
              }}
            >
              {publicUrl}
            </div>

            <div className="w-full flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5" style={{ color: 'var(--yambi-success)' }} />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? t('copied') : t('copy_link')}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="flex-1"
                onClick={handlePrintQr}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('print')}</span>
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ShareBusinessModal;
