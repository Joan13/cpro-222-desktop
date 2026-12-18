import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Copy, Minus, Square, X } from 'lucide-react';
import { isTauriRuntime } from '../../db/client';

export const isMacOS = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  return /mac|darwin/i.test(navigator.userAgent || navigator.platform || '');
};

/**
 * Integrated Minimize / Maximize / Close window buttons for Windows & Linux
 * (on macOS, native traffic lights are overlaid on the top-left via `titleBarStyle: "Overlay"`).
 */
export const WindowControls = () => {
  const [isMaximized, setIsMaximized] = useState(false);
  const inTauri = isTauriRuntime();
  const mac = isMacOS();

  useEffect(() => {
    if (!inTauri || mac) return;
    const win = getCurrentWindow();
    let unlisten: (() => void) | undefined;

    void win.isMaximized().then(setIsMaximized).catch(() => {});
    void win
      .onResized(() => {
        void win.isMaximized().then(setIsMaximized).catch(() => {});
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [inTauri, mac]);

  // Only render custom right-side buttons on Windows / Linux inside Tauri
  if (!inTauri || mac) {
    return null;
  }

  const handleMinimize = () => {
    void getCurrentWindow().minimize().catch(() => {});
  };

  const handleToggleMaximize = () => {
    void getCurrentWindow()
      .toggleMaximize()
      .then(() => getCurrentWindow().isMaximized())
      .then(setIsMaximized)
      .catch(() => {});
  };

  const handleClose = () => {
    void getCurrentWindow().close().catch(() => {});
  };

  return (
    <div className="flex items-center gap-1 ml-2 pl-2 border-l border-[var(--yambi-border)] shrink-0">
      <button
        type="button"
        onClick={handleMinimize}
        aria-label="Minimize"
        className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--yambi-like-border)] cursor-pointer"
        style={{ color: 'var(--yambi-text)' }}
      >
        <Minus className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={handleToggleMaximize}
        aria-label={isMaximized ? 'Restore' : 'Maximize'}
        className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--yambi-like-border)] cursor-pointer"
        style={{ color: 'var(--yambi-text)' }}
      >
        {isMaximized ? (
          <Copy className="w-3 h-3" />
        ) : (
          <Square className="w-3 h-3" />
        )}
      </button>

      <button
        type="button"
        onClick={handleClose}
        aria-label="Close"
        className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-red-600 hover:text-white cursor-pointer"
        style={{ color: 'var(--yambi-text)' }}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export default WindowControls;
