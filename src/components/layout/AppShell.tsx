import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Briefcase,
  Compass,
  FolderGit2,
  Home,
  LogOut,
  Menu,
  Shield,
  Target,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { cn, getInitials } from '@/src/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { Button } from '@/src/components/ui/button';
import { SiteFooter } from '@/src/components/layout/SiteFooter';

const NAV_ITEMS = [
  { label: 'Home', to: '/home', icon: Home },
  { label: 'Learn', to: '/learn', icon: BookOpen },
  { label: 'Guidance', to: '/guidance', icon: Compass },
  { label: 'Community', to: '/community', icon: Users },
  { label: 'Opportunities', to: '/opportunities', icon: Briefcase },
  { label: 'Build', to: '/build', icon: FolderGit2 },
  { label: 'Practice', to: '/practice', icon: Target },
  { label: 'Profile', to: '/profile', icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, user, signOut, platformRole, hasPermission, ownerBootstrapError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const navItems =
    hasPermission('admin.dashboard.view')
      || hasPermission('ambassador.dashboard.view')
      || Boolean(ownerBootstrapError)
      ? [...NAV_ITEMS, { label: 'Administration', to: '/admin', icon: Shield }]
      : NAV_ITEMS;

  const currentSection =
    navItems.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Workspace';

  useEffect(() => {
    if (!mobileOpen) return;

    document.getElementById('app-navigation-drawer')?.querySelector<HTMLElement>('a')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      menuTriggerRef.current?.focus();
    };
  }, [mobileOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login');
    } finally {
      setSigningOut(false);
    }
  };

  const displayName = profile?.name || user?.email?.split('@')[0] || 'Student';
  const displayUsername = profile?.username ? `@${profile.username}` : user?.email || '';
  const displayRole = platformRole === 'SUPER_ADMIN'
    ? 'Super Admin'
    : platformRole === 'ADMIN'
      ? 'Admin'
      : platformRole === 'AMBASSADOR'
        ? 'Ambassador'
        : profile?.role
          ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
          : 'Student';

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex h-16 items-center justify-between px-5 border-b border-neutral-200">
          <NavLink
            to="/home"
            onClick={() => setMobileOpen(false)}
            aria-label="Backbench home"
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <img src="/android-chrome-192x192.png" alt="" className="h-10 w-10 rounded-md object-cover" />
            <span className="flex flex-col">
              <span className="text-lg font-semibold tracking-tight text-neutral-950">Backbench</span>
              <span className="text-[10px] leading-3 text-neutral-500">From Backbench to Big Things.</span>
            </span>
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'app-nav-link flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap',
                    isActive
                      ? 'bg-neutral-900 text-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-neutral-200 space-y-3">
        <NavLink
          to="/profile"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-2.5 transition-colors hover:bg-neutral-100"
        >
          <Avatar className="h-9 w-9">
            {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt={displayName} />}
            <AvatarFallback>{getInitials(displayName)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-neutral-950">{displayName}</p>
            <p className="truncate text-[11px] text-neutral-500">
              {displayUsername} · {displayRole}
            </p>
          </div>
        </NavLink>

        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start"
          onClick={handleSignOut}
          disabled={signingOut}
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{signingOut ? 'Signing out...' : 'Log out'}</span>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-neutral-950 flex">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-neutral-200 bg-white lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-neutral-950/35"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            id="app-navigation-drawer"
            className="relative z-10 h-dvh w-64 max-w-[82vw] overflow-y-auto border-r border-neutral-200 bg-white shadow-xl"
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Header Bar */}
        <header className="app-shell-header sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={menuTriggerRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen}
              aria-controls="app-navigation-drawer"
              className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 shadow-[0_2px_0_rgba(23,23,23,0.12)] hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 flex-1 items-center text-sm">
              <span className="truncate font-medium text-neutral-900">{currentSection}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden max-w-56 truncate text-xs text-neutral-600 sm:inline">
              {profile?.colleges?.short_name || profile?.colleges?.name || 'Academic Network'}
              {profile?.semesters?.label ? ` · ${profile.semesters.label}` : ''}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/profile')}
              aria-label="Open profile"
              className="min-h-11 px-3"
            >
              <User className="h-4 w-4 sm:hidden" />
              <span className="hidden sm:inline">Profile</span>
            </Button>
          </div>
        </header>

        <main className="app-shell-main flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
