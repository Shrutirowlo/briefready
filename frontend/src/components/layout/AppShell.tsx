import { useState } from 'react';
import { AlertTriangle, FolderKanban, Loader2, Plus, X } from 'lucide-react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useBriefStore } from '../../hooks/briefContext';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ToastContainer } from '../ui/Toast';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

const ROUTE_TITLES: Record<string, string> = {
  '/app': 'Overview',
  '/app/briefs': 'My Briefs',
  '/app/new': 'Create New Brief',
  '/app/analysis': 'AI Analysis Dashboard',
  '/app/evidence': 'Evidence Ledger',
  '/app/time-machine': 'Scope Time Machine',
  '/app/assumption-debt': 'Assumption Debt',
  '/app/questions': 'Client Question Intelligence',
  '/app/clarity-loop': 'Clarity Loop — Requirement Resolution',
  '/app/client-portal': 'Client Portal Invitations',
  '/app/client-responses': 'Client Responses',
  '/app/scope-negotiator': 'Scope Negotiator',
  '/app/health-check': 'Brief Health Check',
  '/app/final-brief': 'Final Project Brief',
  '/app/settings': 'Settings',
  '/app/profile': 'My Profile',
};

const BRIEF_DEPENDENT_ROUTES = new Set([
  '/app/analysis',
  '/app/evidence',
  '/app/time-machine',
  '/app/assumption-debt',
  '/app/questions',
  '/app/clarity-loop',
  '/app/scope-negotiator',
  '/app/health-check',
  '/app/final-brief',
]);

export interface AppShellOutletContext {
  searchQuery: string;
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { toasts, dismissToast, isLoading, apiError, clearApiError, activeBrief, resetDemoData } =
    useBriefStore();

  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Overview';
  const needsActiveBrief = BRIEF_DEPENDENT_ROUTES.has(location.pathname) && !activeBrief;

  return (
    <div className="min-h-screen flex bg-[#F4F2F0] text-[#0C0A08]">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          pageTitle={pageTitle}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {apiError && (
            <div className="mb-4 rounded-xl bg-[#FBEEED] border border-[#F2C6C4] px-4 py-3 flex items-center justify-between gap-3 text-[13px] text-[#A83834] no-print">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={clearApiError}
                className="p-1 rounded hover:bg-[#F2C6C4]/40 cursor-pointer"
                aria-label="Dismiss API error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {isLoading ? (
            <div className="mb-4 rounded-xl bg-white border border-[#D2CECB] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[#6D6C6B] no-print">
              <Loader2 className="h-4 w-4 animate-spin text-[#0C0A08]" />
              <span>Syncing workspace briefs from SQLite database...</span>
            </div>
          ) : null}
          {!isLoading && needsActiveBrief ? (
            <Card padding="lg" className="max-w-xl mx-auto mt-8 text-center space-y-4">
              <div className="h-11 w-11 rounded-xl bg-[#F4F2F0] border border-[#D2CECB] flex items-center justify-center mx-auto">
                <FolderKanban className="h-5 w-5 text-[#0C0A08]" />
              </div>
              <div>
                <h2 className="text-[18px] font-semibold text-[#0C0A08]">
                  Your workspace has no projects yet
                </h2>
                <p className="text-[13.5px] text-[#6D6C6B] mt-1">
                  Create your first project brief from an unstructured client request, or load sample projects into your isolated workspace.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Button
                  variant="lime"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => navigate('/app/new')}
                >
                  Create New Brief
                </Button>
                <Button variant="secondary" onClick={() => void resetDemoData()}>
                  Load Sample Projects
                </Button>
              </div>
            </Card>
          ) : (
            <Outlet context={{ searchQuery } satisfies AppShellOutletContext} />
          )}
        </main>
      </div>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
