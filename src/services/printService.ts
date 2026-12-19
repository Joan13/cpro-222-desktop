import {
  printEscPosReceipt,
  type EscPosReceiptPayload,
} from './nativeDesktopService';
import type { TThermalPrinterConfig } from '../types/types';

/**
 * Prints an HTML document using a hidden iframe so it works reliably inside
 * Tauri WKWebView (macOS), WebView2 (Windows), WebKitGTK (Linux), and browsers,
 * opening the native OS print dialog and adapting automatically to any printer
 * (58mm/80mm thermal, A4/Letter laser/inkjet, or Save as PDF).
 */
export const printHtmlDocument = (html: string): Promise<void> => {
  return new Promise((resolve) => {
    const existing = document.getElementById('yambi-print-iframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'yambi-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const cleanup = () => {
      setTimeout(() => {
        iframe.remove();
        resolve();
      }, 1000);
    };

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      iframe.remove();
      window.print();
      resolve();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    // Give the iframe a tick to lay out fonts/styles before triggering the native print dialog
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      } finally {
        cleanup();
      }
    }, 120);
  });
};

/**
 * Adaptive receipt printing:
 * 1. If a thermal ESC/POS printer is enabled in Settings, tries direct Rust ESC/POS first.
 * 2. Otherwise (or if the thermal printer is unreachable), opens the native OS Print Dialog
 *    via `printHtmlDocument` with responsive CSS that adapts to any printer size (58mm, 80mm, A4, Letter).
 */
export const printReceiptSmart = async (
  printerConfig: TThermalPrinterConfig,
  escPosPayload: EscPosReceiptPayload,
  htmlDocument: string
): Promise<void> => {
  if (printerConfig.enabled) {
    const res = await printEscPosReceipt(printerConfig, escPosPayload);
    if (res.ok) return;
  }
  await printHtmlDocument(htmlDocument);
};

export const RESPONSIVE_RECEIPT_CSS = `
  @page { margin: 6mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #111;
    background: #fff;
  }
  .receipt {
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
    padding: 8px 4px;
  }
  h1 { font-size: 18px; margin: 0 0 4px; text-align: center; }
  .sub { font-size: 12px; color: #555; text-align: center; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 8px 0; }
  td { padding: 5px 0; border-bottom: 1px dashed #ccc; vertical-align: top; }
  .row { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; padding: 5px 0; border-bottom: 1px dashed #ddd; }
  .total { font-size: 14px; font-weight: 700; border-top: 1px solid #111; border-bottom: none; padding-top: 8px; margin-top: 4px; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  @media screen {
    .receipt { max-width: 380px; }
  }
`;
