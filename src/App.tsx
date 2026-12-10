import { AuthGate } from './components/AuthGate';
import { BillsView } from './components/BillsView';
import { ConfirmModal } from './components/ConfirmModal';
import { ContractsView } from './components/ContractsView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FinanceView } from './components/FinanceView';
import { LayoutShell } from './components/LayoutShell';
import { NotificationsView } from './components/NotificationsView';
import { PrintModal } from './components/PrintModal';
import { PublicHotelView } from './components/PublicHotelView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { RepairsView } from './components/RepairsView';
import { RoomsView } from './components/RoomsView';
import { SettingsView } from './components/SettingsView';
import { TenantsView } from './components/TenantsView';
import { RentalProvider, useRental } from './context/RentalContext';

function AppContent() {
  const { accessStatus, activeView, appSurface } = useRental();

  if (appSurface === 'public') {
    return <PublicHotelView />;
  }

  if (accessStatus !== 'ready') {
    return <AuthGate />;
  }

  return (
    <>
      <LayoutShell>
        {activeView === 'dashboard' && <DashboardView />}
        {activeView === 'rooms' && <RoomsView />}
        {activeView === 'tenants' && <TenantsView />}
        {activeView === 'contracts' && <ContractsView />}
        {activeView === 'bills' && <BillsView />}
        {activeView === 'repairs' && <RepairsView />}
        {activeView === 'finance' && <FinanceView />}
        {activeView === 'notifications' && <NotificationsView />}
        {activeView === 'settings' && <SettingsView />}
      </LayoutShell>
      <ConfirmModal />
      <PrintModal />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RentalProvider>
        <AppContent />
        <OfflineIndicator />
      </RentalProvider>
    </ErrorBoundary>
  );
}
