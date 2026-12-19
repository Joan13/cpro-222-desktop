import { invoke } from '@tauri-apps/api/core';
import {
  isTauriDesktop,
  printEscPosReceipt,
  type EscPosReceiptPayload,
} from './nativeDesktopService';
import type { TThermalPrinterConfig } from '../types/types';

/**
 * Triggers the native OS Print Dialog on Tauri Desktop (via Rust `WebviewWindow::print()`,
 * which invokes NSPrintOperation on macOS WKWebView and native Print on Windows WebView2)
 * or falls back to `window.print()` in a regular browser.
 */
export const triggerNativePrintDialog = async (): Promise<void> => {
  if (isTauriDesktop()) {
    try {
      await invoke('print_current_webview');
      return;
    } catch (err) {
      console.warn('[printService] Native webview print failed, falling back:', err);
    }
  }
  window.print();
};

/**
 * Extracts the inner HTML of `<body>...</body>` and `<style>...</style>` from a full HTML
 * receipt document, injects it into `#yambi-print-root`, activates `@media print` isolation
 * via `body.yambi-printing-receipt`, and opens the native OS Print Dialog so the receipt
 * adapts automatically to whichever printer the user chooses (58mm, 80mm, A4, Letter, PDF).
 */
export const printHtmlDocument = async (html: string): Promise<void> => {
  const existing = document.getElementById('yambi-print-root');
  if (existing) existing.remove();

  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  const innerBody = bodyMatch ? bodyMatch[1] : html;
  const scopedStyles = styleMatch
    ? styleMatch[1].replace(/\bbody\b/g, '#yambi-print-root')
    : '';

  const container = document.createElement('div');
  container.id = 'yambi-print-root';
  container.innerHTML = `${scopedStyles ? `<style>${scopedStyles}</style>` : ''}${innerBody}`;
  document.body.appendChild(container);
  document.body.classList.add('yambi-printing-receipt');

  const cleanup = () => {
    document.body.classList.remove('yambi-printing-receipt');
    container.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  // Allow browser/WebView to commit the DOM node before opening native print dialog
  await new Promise((r) => setTimeout(r, 60));

  try {
    await triggerNativePrintDialog();
  } finally {
    // Safety cleanup in case WKWebView doesn't fire `afterprint`
    setTimeout(cleanup, 1500);
  }
};

/**
 * Adaptive receipt printing:
 * 1. If a thermal ESC/POS printer is enabled in Settings, tries direct Rust ESC/POS first.
 * 2. Otherwise (or if the thermal printer is unreachable), opens the native OS Print Dialog
 *    via `printHtmlDocument` + Rust `print_current_webview`, adapting to any installed printer.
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
  .receipt {
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
    padding: 8px 4px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #111;
    background: #fff;
  }
  .receipt h1 { font-size: 18px; margin: 0 0 4px; text-align: center; }
  .receipt .sub { font-size: 12px; color: #555; text-align: center; margin-bottom: 8px; }
  .receipt table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 8px 0; }
  .receipt td { padding: 5px 0; border-bottom: 1px dashed #ccc; vertical-align: top; }
  .receipt .row { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; padding: 5px 0; border-bottom: 1px dashed #ddd; }
  .receipt .total { font-size: 14px; font-weight: 700; border-top: 1px solid #111; border-bottom: none; padding-top: 8px; margin-top: 4px; }
  .receipt .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
`;
