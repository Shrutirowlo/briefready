import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  FileCheck2,
  FolderKanban,
  GitCompareArrows,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  Layers,
  Plus,
  RefreshCw,
  SearchCheck,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useBriefStore } from '../../hooks/briefContext';
import { BrandLogo } from '../ui/BrandLogo';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
  badge?: string | number;
}

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const { briefs, activeBrief, setActiveBriefId, getScores, backendHealth } = useBriefStore();
  const navigate = useNavigate();
  const activeScores = activeBrief ? getScores(activeBrief) : null;

  const workspaceItems: NavItem[] = [
    {
      to: '/app',
      label: 'Overview',
      icon: <LayoutDashboard className="h-4 w-4" />,
      end: true,
    },
    {
      to: '/app/briefs',
      label: 'My Briefs',
      icon: <FolderKanban className="h-4 w-4" />,
      badge: briefs.length,
    },
    {
      to: '/app/new',
      label: 'Create Brief',
      icon: <Plus className="h-4 w-4" />,
    },
  ];

  const intelligenceItems: NavItem[] = [
    {
      to: '/app/analysis',
      label: 'AI Analysis',
      icon: <Sparkles className="h-4 w-4" />,
      badge: activeScores
        ? activeScores.unclearCount + activeScores.missingCount || undefined
        : undefined,
    },
    {
      to: '/app/evidence',
      label: 'Evidence Ledger',
      icon: <SearchCheck className="h-4 w-4" />,
    },
    {
      to: '/app/time-machine',
      label: 'Scope Time Machine',
      icon: <GitCompareArrows className="h-4 w-4" />,
    },
    {
      to: '/app/assumption-debt',
      label: 'Assumption Debt',
      icon: <ShieldAlert className="h-4 w-4" />,
      badge: activeScores?.openDecisionsCount || undefined,
    },
    {
      to: '/app/questions',
      label: 'Client Questions',
      icon: <HelpCircle className="h-4 w-4" />,
    },
    {
      to: '/app/clarity-loop',
      label: 'Clarity Loop',
      icon: <RefreshCw className="h-4 w-4" />,
    },
    {
      to: '/app/scope-negotiator',
      label: 'Scope Negotiator',
      icon: <Layers className="h-4 w-4" />,
    },
    {
      to: '/app/health-check',
      label: 'Brief Health Check',
      icon: <Activity className="h-4 w-4" />,
    },
    {
      to: '/app/final-brief',
      label: 'Final Project Brief',
      icon: <FileCheck2 className="h-4 w-4" />,
    },
  ];

  const collaborationItems: NavItem[] = [
    {
      to: '/app/client-portal',
      label: 'Client Portal',
      icon: <Send className="h-4 w-4" />,
    },
    {
      to: '/app/client-responses',
      label: 'Client Responses',
      icon: <Inbox className="h-4 w-4" />,
    },
  ];

  const renderNavLink = (item: NavItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      onClick={onClose}
      className={({ isActive }) =>
        `group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
          isActive
            ? 'bg-[#1A1919] text-white'
            : 'text-[#4B4947] hover:bg-[#F4F2F0] hover:text-[#0C0A08]'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className="flex items-center gap-2.5 min-w-0">
            <span className={isActive ? 'text-[#E4F222]' : 'text-[#6D6C6B] group-hover:text-[#0C0A08]'}>
              {item.icon}
            </span>
            <span className="truncate">{item.label}</span>
          </span>
          {item.badge !== undefined && (
            <span
              className={`px-1.5 py-0.5 text-[11px] font-medium rounded tabular-nums ${
                isActive ? 'bg-[#2E2C2A] text-[#E4F222]' : 'text-[#6D6C6B]'
              }`}
            >
              {item.badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E5E2DF] w-[248px]">
      {/* Brand Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#EEECE8] shrink-0">
        <button
          type="button"
          onClick={() => {
            navigate('/app');
            onClose();
          }}
          className="text-left cursor-pointer focus:outline-none"
        >
          <BrandLogo />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="lg:hidden p-1.5 rounded-md text-[#6D6C6B] hover:bg-[#EEECE8]"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Active Project Switcher */}
      <div className="px-3 pt-3.5 pb-2">
        <label
          htmlFor="active-brief-select"
          className="block px-1 mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6D6C6B]"
        >
          Active Project
        </label>
        <div className="relative">
          <select
            id="active-brief-select"
            value={activeBrief?.id ?? ''}
            onChange={(e) => setActiveBriefId(e.target.value)}
            disabled={briefs.length === 0}
            className="w-full appearance-none bg-[#F4F2F0] hover:bg-[#EEECE8] border border-[#E5E2DF] rounded-lg pl-2.5 pr-7 py-1.5 text-[12.5px] font-medium text-[#0C0A08] focus:outline-none focus:border-[#1A1919] cursor-pointer truncate disabled:opacity-60"
          >
            {briefs.length === 0 ? (
              <option value="">No projects yet</option>
            ) : (
              briefs.map((brief) => (
                <option key={brief.id} value={brief.id}>
                  {brief.name}
                </option>
              ))
            )}
          </select>
          <ChevronDown className="h-3.5 w-3.5 text-[#6D6C6B] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        <div className="flex items-center justify-between px-1 mt-1 text-[11px] text-[#6D6C6B]">
          <span className="truncate">{activeBrief?.clientName ?? 'Create a brief to start'}</span>
          <span className="tabular-nums font-medium text-[#0C0A08]">
            {activeScores ? `${activeScores.readinessScore}% ready` : '—'}
          </span>
        </div>
      </div>

      {/* Scrollable Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-4" aria-label="Primary">
        <div>
          <div className="px-2.5 mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
            Workspace
          </div>
          <div className="space-y-0.5">{workspaceItems.map(renderNavLink)}</div>
        </div>

        <div>
          <div className="px-2.5 mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
            Intelligence
          </div>
          <div className="space-y-0.5">{intelligenceItems.map(renderNavLink)}</div>
        </div>

        <div>
          <div className="px-2.5 mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6D6C6B]">
            Client Collaboration
          </div>
          <div className="space-y-0.5">{collaborationItems.map(renderNavLink)}</div>
        </div>

        <div className="pt-1 border-t border-[#EEECE8]">
          {renderNavLink({
            to: '/app/settings',
            label: 'Settings',
            icon: <Settings className="h-4 w-4" />,
          })}
        </div>
      </nav>

      {/* Compact Engine Status Footer */}
      <div className="px-3.5 py-2.5 border-t border-[#EEECE8] shrink-0 flex items-center justify-between text-[11.5px] text-[#6D6C6B]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#0C0A08]">
          <span
            className={`h-2 w-2 rounded-full ${
              backendHealth.activeMode === 'gemini' ? 'bg-[#18A957]' : 'bg-[#E6A23C]'
            }`}
          />
          {backendHealth.activeMode === 'gemini' ? 'Gemini AI Live' : 'Demo Mode'}
        </span>
        <span className="text-[11px] font-mono">{backendHealth.connected ? 'SQLite' : 'Local'}</span>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0C0A08]/40 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
