import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Briefcase,
  Compass,
  FolderGit2,
  Home,
  LogOut,
  MessageSquare,
  Shield,
  Target,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { cn, getInitials } from '@/src/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { Button } from '@/src/components/ui/button';

const NAV_ITEMS = [
  { label: 'Home', to: '/home', icon: Home },
  { label: 'Learn', to: '/learn', icon: BookOpen },
  { label: 'Guidance', to: '/guidance', icon: Compass },
  { label: 'Community', to: '/community', icon: Users },
  { label: 'Opportunities', to: '/opportunities', icon: Briefcase },
  { label: 'Build', to: '/build', icon: FolderGit2 },
  { label: 'Practice', to: '/practice', icon: Target },
  { label: 'Reviews', to: '/reviews', icon: MessageSquare },
  { label: 'Profile', to: '/profile', icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, user, signOut, platformRole, hasPermission, ownerBootstrapError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [signingOut, setSigningOut] = useState(false);
  const mobileNavItemsRef = useRef<HTMLDivElement | null>(null);
  const navItems =
    hasPermission('admin.dashboard.view')
      || hasPermission('ambassador.dashboard.view')
      || Boolean(ownerBootstrapError)
      ? [...NAV_ITEMS, { label: 'Administration', to: '/admin', icon: Shield }]
      : NAV_ITEMS;

  const isDirectChat = location.pathname.startsWith('/community') && new URLSearchParams(location.search).has('conversation');

  const currentSection =
    navItems.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Workspace';

  useEffect(() => {
    const scrollActiveLinkIntoView = () => {
      const nav = mobileNavItemsRef.current;
      const activeLink = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!nav || !activeLink || nav.clientWidth === 0) return;

      const navRect = nav.getBoundingClientRect();
      const activeRect = activeLink.getBoundingClientRect();
      nav.scrollTo({
        left:
          nav.scrollLeft +
          activeRect.left -
          navRect.left -
          (nav.clientWidth - activeRect.width) / 2,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    };

    scrollActiveLinkIntoView();
    window.addEventListener('resize', scrollActiveLinkIntoView);
    return () => {
      window.removeEventListener('resize', scrollActiveLinkIntoView);
    };
  }, [location.pathname, navItems.length]);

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
            aria-label="Backbench home"
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <img src="/android-chrome-192x192.png" alt="" className="h-10 w-10 rounded-md object-cover" />
            <span className="flex flex-col">
              <span className="text-lg font-semibold tracking-tight text-neutral-950">Backbench</span>
              <span className="text-[10px] leading-3 text-neutral-500">From Backbench to Big Things.</span>
            </span>
          </NavLink>
        </div>

        <nav className="p-3 space-y-1" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'app-nav-link flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap',
                    isActive
                      ? 'bg-neutral-950 text-white shadow-[0_2px_8px_rgba(0,0,0,0.16)]'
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
    <div className={isDirectChat ? "flex h-[100dvh] min-h-0 overflow-hidden bg-[#FAFAFA] text-neutral-950" : "flex min-h-screen bg-[#FAFAFA] text-neutral-950"}>
      {/* Desktop Sidebar */}
      {!isDirectChat && <aside className="app-shell-sidebar sticky top-0 h-dvh w-64 shrink-0 overflow-y-auto border-r border-neutral-200 bg-white">
        {SidebarContent}
      </aside>}

      {/* Main Content Area */}
      <div className={isDirectChat ? "flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden" : "flex min-w-0 flex-1 flex-col"}>
        {/* Clean Top Header Bar */}
        {!isDirectChat && <header className="app-shell-header sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <NavLink
              to="/home"
              aria-label="Backbench home"
              className="app-shell-brand flex shrink-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
            >
              <img src="/android-chrome-192x192.png" alt="" className="h-8 w-8 rounded-md object-cover" />
              <span className="text-base font-semibold tracking-tight text-neutral-950">Backbench</span>
            </NavLink>
            <div className="flex min-w-0 flex-1 items-center text-sm">
              <span className="hidden truncate border-l border-neutral-200 pl-3 font-medium text-neutral-700 sm:inline">
                {currentSection}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden max-w-56 truncate text-xs text-neutral-600 xl:inline">
              {profile?.colleges?.short_name || profile?.colleges?.name || 'Academic Network'}
              {profile?.semesters?.label ? ` · ${profile.semesters.label}` : ''}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/profile')}
              aria-label="Open profile"
              className="app-shell-header-profile min-h-11 px-3"
            >
              <User className="h-4 w-4" />
              <span>Profile</span>
            </Button>
          </div>
        </header>}

        <main className={isDirectChat
          ? "app-shell-main h-full min-h-0 min-w-0 w-full max-w-none flex-1 overflow-hidden p-0"
          : "app-shell-main flex-1 min-w-0 px-4 pt-6 sm:px-6 lg:px-8 lg:pb-6 max-w-6xl w-full mx-auto"}>
          {children}
        </main>
      </div>

      {!isDirectChat && <nav className="mobile-bottom-nav" aria-label="Primary navigation">
        <div ref={mobileNavItemsRef} className="mobile-bottom-nav-items">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/home'}
                className={({ isActive }) =>
                  cn('mobile-bottom-nav-link', isActive && 'is-active')
                }
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>}
    </div>
  );
}
