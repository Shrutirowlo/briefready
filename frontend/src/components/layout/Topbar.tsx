import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../../hooks/authContext';
import { useBriefStore } from '../../hooks/briefContext';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface TopbarProps {
  pageTitle: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenMobileMenu: () => void;
}

export function Topbar({
  pageTitle,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
}: TopbarProps) {
  const navigate = useNavigate();
  const { freelancer, profile, logout } = useAuth();
  const { activeBrief, backendHealth } = useBriefStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const displayName = profile?.fullName || freelancer?.fullName || 'Freelancer';
  const displayEmail = freelancer?.email || '';
  const photoUrl = profile?.photoUrl;
  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'FL';

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const go = (path: string) => {
    setMenuOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#D2CECB] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-2 rounded-lg border border-[#D2CECB] text-[#0C0A08] hover:bg-[#EEECE8] cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[14px] font-semibold text-[#0C0A08] truncate">{pageTitle}</span>
          {activeBrief && (
            <>
              <span className="hidden sm:inline-block text-[#D2CECB]">/</span>
              <button
                type="button"
                onClick={() => navigate('/app/analysis')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F4F2F0] hover:bg-[#EEECE8] border border-[#E5E2DF] text-[12.5px] font-medium text-[#6D6C6B] hover:text-[#0C0A08] transition-colors truncate max-w-[240px] cursor-pointer"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#1A1919] shrink-0" />
                <span className="truncate">{activeBrief.name}</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Quick Search */}
        <div className="relative hidden md:block w-56 lg:w-64">
          <Search className="h-3.5 w-3.5 text-[#6D6C6B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter briefs or decisions..."
            className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#F4F2F0] border border-[#D2CECB] text-[13px] text-[#0C0A08] placeholder:text-[#6D6C6B] focus:outline-none focus:bg-white focus:border-[#1A1919] transition-colors"
          />
        </div>

        {/* Explicit Mode Distinction */}
        <div className="hidden xl:flex">
          <Badge tone={backendHealth.activeMode === 'gemini' ? 'success' : 'neutral'} dot>
            <span className="flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[#6D6C6B]" />
              {backendHealth.activeMode === 'gemini'
                ? 'Gemini AI Connected'
                : backendHealth.connected
                ? 'Backend Demo Mode'
                : 'Local Demo Mode'}
            </span>
          </Badge>
        </div>

        {/* Primary CTA */}
        <Button
          variant="lime"
          size="md"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => navigate('/app/new')}
        >
          <span className="hidden sm:inline">Create New Brief</span>
          <span className="sm:hidden">New Brief</span>
        </Button>

        {/* Freelancer Profile Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            title={`${displayName}${displayEmail ? ` · ${displayEmail}` : ''}`}
            className="inline-flex items-center gap-1.5 h-9 pl-1 pr-2 rounded-lg bg-[#F4F2F0] hover:bg-[#EEECE8] border border-[#D2CECB] transition-colors cursor-pointer"
          >
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={displayName}
                className="h-7 w-7 rounded-md object-cover shrink-0"
              />
            ) : (
              <span className="h-7 w-7 rounded-md bg-[#1A1919] text-[#E4F222] text-[11.5px] font-semibold flex items-center justify-center shrink-0">
                {initials}
              </span>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-[#6D6C6B]" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-64 rounded-xl bg-white border border-[#D2CECB] shadow-lg py-1.5 z-50"
            >
              <div className="px-3.5 py-2.5 border-b border-[#EEECE8] flex items-center gap-2.5">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={displayName}
                    className="h-9 w-9 rounded-lg object-cover shrink-0 border border-[#E5E2DF]"
                  />
                ) : (
                  <div className="h-9 w-9 rounded-lg bg-[#1A1919] text-[#E4F222] text-[12px] font-semibold flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#0C0A08] truncate">
                    {displayName}
                  </div>
                  <div className="text-[11.5px] text-[#6D6C6B] truncate">{displayEmail}</div>
                </div>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => go('/app/profile')}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-[#0C0A08] hover:bg-[#F4F2F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <User className="h-4 w-4 text-[#6D6C6B]" />
                  <span>My Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => go('/app/settings?tab=workspace')}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-[#0C0A08] hover:bg-[#F4F2F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <Sliders className="h-4 w-4 text-[#6D6C6B]" />
                  <span>Workspace Settings</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => go('/app/settings?tab=account')}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-[#0C0A08] hover:bg-[#F4F2F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <Settings className="h-4 w-4 text-[#6D6C6B]" />
                  <span>Account Settings</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => go('/app/settings?tab=security')}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-[#0C0A08] hover:bg-[#F4F2F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <Shield className="h-4 w-4 text-[#6D6C6B]" />
                  <span>Security</span>
                </button>
              </div>

              <div className="pt-1 border-t border-[#EEECE8]">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleLogout()}
                  className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#A83834] hover:bg-[#FBEEED] flex items-center gap-2.5 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
