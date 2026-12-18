import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import type { Persistor } from 'redux-persist';

interface StorePersistGateProps {
  persistor: Persistor;
  children: ReactNode;
}

/**
 * Native React 19 ESM PersistGate replacement that avoids CJS interop issues
 * with `redux-persist/integration/react` and guarantees the UI never hangs blank.
 */
export const StorePersistGate = ({ persistor, children }: StorePersistGateProps) => {
  const [bootstrapped, setBootstrapped] = useState<boolean>(
    () => Boolean(persistor.getState().bootstrapped)
  );

  useEffect(() => {
    if (persistor.getState().bootstrapped) {
      setBootstrapped(true);
      return;
    }

    const unsubscribe = persistor.subscribe(() => {
      if (persistor.getState().bootstrapped) {
        setBootstrapped(true);
        unsubscribe();
      }
    });

    // Safety fallback so a storage issue can never lock the app on a blank screen
    const fallbackTimer = setTimeout(() => {
      setBootstrapped(true);
    }, 1000);

    return () => {
      unsubscribe();
      clearTimeout(fallbackTimer);
    };
  }, [persistor]);

  if (!bootstrapped) {
    return null;
  }

  return <>{children}</>;
};

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || String(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Yambi Desktop ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen w-full flex items-center justify-center p-6"
          style={{
            backgroundColor: 'var(--yambi-bg, #F8FAFC)',
            color: 'var(--yambi-text, #0F172A)',
          }}
        >
          <div className="max-w-md w-full rounded-2xl border p-6 shadow-lg flex flex-col gap-3">
            <h2 className="text-lg font-bold text-red-600">Yambi</h2>
            <pre className="text-xs whitespace-pre-wrap break-words opacity-80">
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="self-start px-4 py-2 rounded-xl text-xs font-semibold bg-red-700 text-white cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
