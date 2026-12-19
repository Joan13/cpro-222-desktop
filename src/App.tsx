import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { Button } from './components/ui/button';
import { YambiCard } from './components/ui/YambiCard';
import { TextSmallYambi, TextTitleYambi } from './components/ui/YambiText';
import DesktopShell from './layouts/DesktopShell';
import { BUSINESS_SECTIONS } from './modules/registry';
import SignInPage from './pages/auth/SignInPage';
import ArticlesPage from './pages/business/ArticlesPage';
import BusinessesPage from './pages/business/BusinessesPage';
import CatalogsPage from './pages/business/CatalogsPage';
import ExpensesPage from './pages/business/ExpensesPage';
import InventoryMovementsPage from './pages/business/InventoryMovementsPage';
import PosCheckoutPage from './pages/business/PosCheckoutPage';
import ReportsPage from './pages/business/ReportsPage';
import ReservationsPage from './pages/business/ReservationsPage';
import SalesHistoryPage from './pages/business/SalesHistoryPage';
import StaffPage from './pages/business/StaffPage';
import SubscriptionsPage from './pages/business/SubscriptionsPage';
import HomeDashboardPage from './pages/home/HomeDashboardPage';
import SettingsPage from './pages/settings/SettingsPage';
import { useAppDispatch, useAppSelector } from './store/app/hooks';
import {
  selectApp,
  setActiveBusinessSection,
  setActiveModule,
} from './store/reducers/appSlice';
import { selectIsAuthenticated } from './store/reducers/userSlice';

const BusinessSectionPlaceholder = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { activeBusinessSection } = useAppSelector(selectApp);
  const meta = BUSINESS_SECTIONS.find((s) => s.id === activeBusinessSection);
  const Icon = meta?.icon;

  return (
    <YambiCard
      padding="lg"
      className="flex flex-col items-center justify-center text-center gap-4 min-h-[360px]"
    >
      {Icon && (
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{
            backgroundColor: 'var(--yambi-like-border)',
            color: 'var(--yambi-btn-bg)',
          }}
        >
          <Icon className="w-7 h-7" />
        </div>
      )}
      <TextTitleYambi text={meta ? t(meta.labelKey) : t('business')} />
      <TextSmallYambi text={t('business_overview')} />
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          dispatch(setActiveModule('home'));
          dispatch(setActiveBusinessSection('overview'));
        }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{t('home')}</span>
      </Button>
    </YambiCard>
  );
};

const MainWorkspace = () => {
  const { activeModule, activeBusinessSection } = useAppSelector(selectApp);

  const renderContent = () => {
    if (activeModule === 'settings') {
      return <SettingsPage />;
    }
    if (
      activeModule === 'home' ||
      (activeModule === 'business' && activeBusinessSection === 'overview')
    ) {
      return <HomeDashboardPage />;
    }
    if (activeModule === 'business') {
      switch (activeBusinessSection) {
        case 'pos':
          return <PosCheckoutPage />;
        case 'articles':
          return <ArticlesPage />;
        case 'sales':
          return <SalesHistoryPage />;
        case 'reservations':
          return <ReservationsPage />;
        case 'inventory':
          return <InventoryMovementsPage />;
        case 'expenses':
          return <ExpensesPage />;
        case 'catalogs':
          return <CatalogsPage />;
        case 'staff':
          return <StaffPage />;
        case 'reports':
          return <ReportsPage />;
        case 'subscriptions':
          return <SubscriptionsPage />;
        case 'businesses':
          return <BusinessesPage />;
        default:
          return <BusinessSectionPlaceholder />;
      }
    }
    return <BusinessSectionPlaceholder />;
  };

  return <DesktopShell>{renderContent()}</DesktopShell>;
};

export function App() {
  const isAuthenticated = useAppSelector(selectIsAuthenticated);

  return (
    <Routes>
      <Route
        path="/signin"
        element={isAuthenticated ? <Navigate to="/" replace /> : <SignInPage />}
      />
      <Route
        path="/*"
        element={
          isAuthenticated ? (
            <MainWorkspace />
          ) : (
            <Navigate to="/signin" replace />
          )
        }
      />
    </Routes>
  );
}

export default App;
