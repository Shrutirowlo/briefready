import React from 'react';
import { Loader2 } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { BrandLogo } from './components/ui/BrandLogo';
import { useAuth } from './hooks/authContext';
import { AuthProvider } from './hooks/useAuth';
import { BriefStoreProvider } from './hooks/useBriefStore';
import { AiAnalysisPage } from './pages/AiAnalysisPage';
import { AssumptionDebtPage } from './pages/AssumptionDebtPage';
import { ClarityLoopPage } from './pages/ClarityLoopPage';
import { ClientPortalAdminPage } from './pages/ClientPortalAdminPage';
import { ClientPortalPage } from './pages/ClientPortalPage';
import { ClientQuestionsPage } from './pages/ClientQuestionsPage';
import { ClientResponsesPage } from './pages/ClientResponsesPage';
import { CreateBriefPage } from './pages/CreateBriefPage';
import { EvidenceLedgerPage } from './pages/EvidenceLedgerPage';
import { FinalBriefPage } from './pages/FinalBriefPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HealthCheckPage } from './pages/HealthCheckPage';
import { LoginPage } from './pages/LoginPage';
import { MyBriefsPage } from './pages/MyBriefsPage';
import { MyProfilePage } from './pages/MyProfilePage';
import { OverviewPage } from './pages/OverviewPage';
import { RegisterPage } from './pages/RegisterPage';
import { ScopeNegotiatorPage } from './pages/ScopeNegotiatorPage';
import { ScopeTimeMachinePage } from './pages/ScopeTimeMachinePage';
import { SettingsPage } from './pages/SettingsPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAuthLoading } = useAuth();
  const location = useLocation();

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#F4F2F0] flex flex-col items-center justify-center gap-3 text-[#0C0A08]">
        <BrandLogo />
        <div className="flex items-center gap-2 text-[13px] text-[#6D6C6B]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0C0A08]" />
          <span>Verifying freelancer session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BriefStoreProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/app" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ForgotPasswordPage />} />

            {/* Protected Freelancer Workspace Routes */}
            <Route
              path="/app"
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route index element={<OverviewPage />} />
              <Route path="briefs" element={<MyBriefsPage />} />
              <Route path="new" element={<CreateBriefPage />} />
              <Route path="analysis" element={<AiAnalysisPage />} />
              <Route path="evidence" element={<EvidenceLedgerPage />} />
              <Route path="time-machine" element={<ScopeTimeMachinePage />} />
              <Route path="assumption-debt" element={<AssumptionDebtPage />} />
              <Route path="questions" element={<ClientQuestionsPage />} />
              <Route path="clarity-loop" element={<ClarityLoopPage />} />
              <Route path="client-portal" element={<ClientPortalAdminPage />} />
              <Route path="client-responses" element={<ClientResponsesPage />} />
              <Route path="scope-negotiator" element={<ScopeNegotiatorPage />} />
              <Route path="health-check" element={<HealthCheckPage />} />
              <Route path="final-brief" element={<FinalBriefPage />} />
              <Route path="profile" element={<MyProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Public Client One-Time Invitation Portal Routes */}
            <Route path="/client/invite/:token" element={<ClientPortalPage />} />
            <Route path="/client-portal/:token" element={<ClientPortalPage />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </BrowserRouter>
      </BriefStoreProvider>
    </AuthProvider>
  );
}

export default App;
