import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { WardProvider, useWard } from './context/WardContext';
import { RoleProvider, useRole } from './context/RoleContext';
import { AccessibilityProvider } from './context/AccessibilityContext';
import Header from './components/Header';
import CitizenGuard from './components/CitizenGuard';
import OfficerGuard from './components/OfficerGuard';
import AdminGuard from './components/AdminGuard';

// Lazy Loaded Page Components (Code-Splitting Architecture)
const RoleGateway = lazy(() => import('./pages/RoleGateway'));
const CitizenPortal = lazy(() => import('./pages/CitizenPortal'));
const FormAndIssueReporting = lazy(() => import('./pages/FormAndIssueReporting'));
const ProceduresCatalogPage = lazy(() => import('./pages/ProceduresCatalogPage'));
const WardOnboarding = lazy(() => import('./pages/WardOnboarding'));
const PerWardDashboard = lazy(() => import('./pages/PerWardDashboard'));
const ProcedureGovernancePage = lazy(() => import('./pages/ProcedureGovernancePage'));
const AdminWardReadOnlyPage = lazy(() => import('./pages/AdminWardReadOnlyPage'));
const EmergencyHelpPage = lazy(() => import('./pages/EmergencyHelpPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const RouteLoadingSpinner: React.FC = () => (
  <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] gap-3">
    <div className="w-9 h-9 border-3 border-[#00796B]/30 border-t-[#00796B] rounded-full animate-spin" />
    <span className="text-xs font-semibold text-slate-500">Đang tải phân hệ hành chính...</span>
  </div>
);

const OfficerRedirect: React.FC<{ tab?: 'INCIDENTS' | 'HITL' | 'FORMS' | 'MAP' }> = ({ tab }) => {
  const { currentWard } = useWard();
  const { officerProfile } = useRole();
  const targetWard =
    officerProfile.wardCode && officerProfile.wardCode !== 'AG_PROVINCE'
      ? officerProfile.wardCode
      : currentWard.code;
  const suffix = tab ? `?tab=${tab}` : '';
  return <Navigate to={`/officer/ward/${targetWard}${suffix}`} replace />;
};

const AppContent: React.FC = () => {
  const { role, isOfficer, isAdmin } = useRole();

  return (
    <div className={`min-h-[100dvh] w-full overflow-x-clip ${!isOfficer && !isAdmin && role ? 'bg-[#F8FAFC]' : 'bg-[#F8FAFC]'} font-sans text-[#0F172A] antialiased flex flex-col selection:bg-[#0F2942] selection:text-white`}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[10000] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#B90E23] focus:text-white focus:text-sm focus:font-bold focus:shadow-lg"
      >
        Bỏ qua điều hướng, tới nội dung chính
      </a>
      {/* Global Sticky Administrative Header (Rendered when user has active session) */}
      <Header />

      {/* Content Viewport — Natural Document Flow beneath sticky header */}
      <div id="main-content" tabIndex={-1} className="flex-1 flex flex-col min-w-0 w-full focus:outline-none">
        <Suspense fallback={<RouteLoadingSpinner />}>
          <Routes>
            {/* 1. Default Citizen Entry Point (no login required) + Dedicated Staff Login */}
            <Route
              path="/"
              element={
                <CitizenGuard>
                  <CitizenPortal />
                </CitizenGuard>
              }
            />
            <Route path="/login" element={<RoleGateway />} />
            <Route path="/gateway" element={<Navigate to="/login" replace />} />

            {/* 2. Common / Geographic Onboarding & Pre-login Emergency Help (TASK-061) */}
            <Route path="/onboarding" element={<WardOnboarding />} />
            <Route path="/emergency" element={<EmergencyHelpPage />} />

            {/* 3. Citizen Dedicated Routes (Strictly guarded by CitizenGuard) */}
            <Route
              path="/citizen"
              element={
                <CitizenGuard>
                  <CitizenPortal />
                </CitizenGuard>
              }
            />
            <Route
              path="/citizen/procedures"
              element={
                <CitizenGuard>
                  <ProceduresCatalogPage />
                </CitizenGuard>
              }
            />
            <Route
              path="/citizen/form"
              element={
                <CitizenGuard>
                  <FormAndIssueReporting />
                </CitizenGuard>
              }
            />

            {/* 4. Officer Protected Workspace (Strictly guarded by OfficerGuard - Admin NEVER enters /officer/*) */}
            <Route
              path="/officer"
              element={
                <OfficerGuard>
                  <OfficerRedirect />
                </OfficerGuard>
              }
            />
            <Route
              path="/officer/audit"
              element={
                <OfficerGuard>
                  <OfficerRedirect tab="FORMS" />
                </OfficerGuard>
              }
            />
            <Route
              path="/officer/map"
              element={
                <OfficerGuard>
                  <OfficerRedirect tab="MAP" />
                </OfficerGuard>
              }
            />
            <Route
              path="/officer/ward/:wardCode"
              element={
                <OfficerGuard>
                  <PerWardDashboard />
                </OfficerGuard>
              }
            />
            <Route
              path="/officer/procedures"
              element={
                <OfficerGuard>
                  <ProcedureGovernancePage />
                </OfficerGuard>
              }
            />

            {/* 5. Admin Dedicated Workspace (Strictly guarded by AdminGuard) */}
            <Route
              path="/admin"
              element={
                <AdminGuard>
                  <ProcedureGovernancePage />
                </AdminGuard>
              }
            />
            <Route
              path="/admin/procedures"
              element={
                <AdminGuard>
                  <ProcedureGovernancePage />
                </AdminGuard>
              }
            />
            <Route
              path="/admin/proposals"
              element={
                <AdminGuard>
                  <ProcedureGovernancePage />
                </AdminGuard>
              }
            />
            <Route
              path="/admin/wards/:wardCode"
              element={
                <AdminGuard>
                  <AdminWardReadOnlyPage />
                </AdminGuard>
              }
            />

            {/* 6. Catch-all 404 page */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <WardProvider>
        <RoleProvider>
          <AccessibilityProvider>
            <AppContent />
          </AccessibilityProvider>
        </RoleProvider>
      </WardProvider>
    </BrowserRouter>
  );
};

export default App;
