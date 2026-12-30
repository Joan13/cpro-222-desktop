import { invoke } from '@tauri-apps/api/core';
import type { TThermalPrinterConfig } from '../types/types';

export interface EscPosReceiptLine {
  name: string;
  qty_price: string;
  total: string;
}

export interface EscPosKeyValue {
  label: string;
  value: string;
}

export interface EscPosReceiptPayload {
  title: string;
  subtitle?: string;
  receipt_number: string;
  date_str: string;
  buyer_name?: string;
  buyer_phone?: string;
  payment_method: string;
  lines: EscPosReceiptLine[];
  totals: EscPosKeyValue[];
  footer?: string;
}

export interface BackupFileInfo {
  filename: string;
  path: string;
  size_bytes: number;
  modified_epoch_ms: number;
}

export interface DatabaseInfo {
  db_path: string;
  db_exists: boolean;
  db_size_bytes: number;
  backups_dir: string;
  backups: BackupFileInfo[];
}

export const isTauriDesktop = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const listSystemPrinters = async (): Promise<string[]> => {
  if (!isTauriDesktop()) return [];
  try {
    const res = await invoke<{ printers: string[] }>('list_system_printers');
    return res?.printers || [];
  } catch {
    return [];
  }
};

export const printEscPosReceipt = async (
  config: TThermalPrinterConfig,
  receipt: EscPosReceiptPayload
): Promise<{ ok: boolean; message: string }> => {
  if (!isTauriDesktop()) {
    return { ok: false, message: 'Thermal printing requires Tauri desktop runtime.' };
  }
  try {
    const msg = await invoke<string>('print_escpos_receipt', {
      request: {
        mode: config.mode,
        host: config.host,
        port: config.port,
        printer_name: config.printerName,
        paper_width_mm: config.paperWidthMm,
        open_drawer: config.openDrawer,
        ...receipt,
      },
    });
    return { ok: true, message: msg };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
};

export const openCashDrawer = async (
  config: TThermalPrinterConfig
): Promise<{ ok: boolean; message: string }> => {
  if (!isTauriDesktop()) {
    return { ok: false, message: 'Cash drawer requires Tauri desktop runtime.' };
  }
  try {
    const msg = await invoke<string>('open_cash_drawer', {
      request: {
        mode: config.mode,
        host: config.host,
        port: config.port,
        printer_name: config.printerName,
      },
    });
    return { ok: true, message: msg };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
};

export const getDatabaseInfo = async (): Promise<DatabaseInfo | null> => {
  if (!isTauriDesktop()) return null;
  try {
    return await invoke<DatabaseInfo>('get_database_info');
  } catch {
    return null;
  }
};

export const createDatabaseBackup = async (
  label = 'manual'
): Promise<BackupFileInfo | null> => {
  if (!isTauriDesktop()) return null;
  return invoke<BackupFileInfo>('create_database_backup', { label });
};

export const restoreDatabaseBackup = async (
  filename: string
): Promise<string> => {
  if (!isTauriDesktop()) {
    throw new Error('Restore requires Tauri desktop runtime.');
  }
  return invoke<string>('restore_database_backup', { filename });
};

export const deleteDatabaseBackup = async (filename: string): Promise<void> => {
  if (!isTauriDesktop()) return;
  await invoke('delete_database_backup', { filename });
};

/**
 * Exports a CSV string natively on Tauri Desktop (saves to Downloads and reveals in Finder/Explorer),
 * or falls back to a browser `<a download>` when running outside Tauri.
 */
export const exportCsvFile = async (
  filename: string,
  content: string
): Promise<{ ok: boolean; path?: string; message?: string }> => {
  if (isTauriDesktop()) {
    try {
      const savedPath = await invoke<string>('export_csv_file', {
        filename,
        content,
      });
      return { ok: true, path: savedPath };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  try {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, path: filename };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

/**
 * Exports a data URL image (PNG / JPEG) natively on Tauri Desktop (saves directly to Downloads
 * and reveals in Finder / Explorer), or falls back to `<a download>` in a standard browser.
 */
export const exportImageDataUrl = async (
  filename: string,
  dataUrl: string
): Promise<{ ok: boolean; path?: string; message?: string }> => {
  const commaIdx = dataUrl.indexOf(',');
  const base64Content = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

  if (isTauriDesktop()) {
    try {
      const savedPath = await invoke<string>('export_binary_file', {
        filename,
        base64Content,
      });
      return { ok: true, path: savedPath };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  try {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, path: filename };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
};

/**
 * Fetches a remote image natively via Rust (bypassing WebView CORS limits) and returns a `data:` URL.
 */
export const fetchImageAsDataUrl = async (url: string): Promise<string | null> => {
  if (!url || url.startsWith('data:')) return url || null;
  if (isTauriDesktop()) {
    try {
      return await invoke<string>('fetch_remote_image_data_url', { url });
    } catch {
      return null;
    }
  }
  return null;
};
