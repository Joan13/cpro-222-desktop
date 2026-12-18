import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { HashRouter } from 'react-router-dom';
import './lang/i18n';
import './index.css';
import { persistor, store } from './store/app/store';
import { AppErrorBoundary, StorePersistGate } from './components/StorePersistGate';
import ThemeSync from './components/ThemeSync';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <Provider store={store}>
        <StorePersistGate persistor={persistor}>
          <HashRouter>
            <ThemeSync />
            <App />
          </HashRouter>
        </StorePersistGate>
      </Provider>
    </AppErrorBoundary>
  </StrictMode>
);
