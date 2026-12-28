import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useUser } from '@clerk/react';
import { useAuth } from '@/src/contexts/AuthContext';
import { AppShell } from '@/src/components/layout/AppShell';
import { Button } from '@/src/components/ui/button';
import { Seo } from '@/src/components/seo/Seo';
import { isProfileComplete } from '@/src/lib/utils';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useUser();
  const {
    loading,
    profile,
    profileError,
    platformRole,
    accountStatus,
    retryProfileProvisioning,
    signOut,
  } = useAuth();
  const location = useLocation();
  const { pathname } = location;
  const requiresProfileSetup =
    Boolean(profile && !isProfileComplete(profile)) &&
    profile?.role !== 'admin' &&
    platformRole !== 'ADMIN' &&
    platformRole !== 'SUPER_ADMIN';
  const privatePageSeo = (
    <Seo
      title="Backbench Student Workspace"
      description="Your private Backbench student workspace."
      path={pathname}
      noIndex
    />
  );

  if (
    !isLoaded ||
    (isSignedIn && loading) ||
    (isSignedIn && !profile && !profileError && !accountStatus?.suspended)
  ) {
    return (
      <>
        {privatePageSeo}
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
          <div className="rounded-xl border border-neutral-200 bg-white px-6 py-4 text-sm text-neutral-600 shadow-sm">
            Loading workspace...
          </div>
        </div>
      </>
    );
  }

  if (!isSignedIn) {
    return <>{privatePageSeo}<Navigate to="/login" replace /></>;
  }

  if (accountStatus?.suspended) {
    return (
      <>
        {privatePageSeo}
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
          <div className="max-w-md space-y-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <div className="space-y-2">
              <h1 className="text-lg font-semibold text-neutral-950">Account suspended</h1>
              <p role="alert" className="text-sm text-neutral-600">
                Access to Backbench is suspended. Contact a platform administrator if you believe this is a mistake.
              </p>
              {accountStatus.reason && (
                <p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">
                  Reason: {accountStatus.reason}
                </p>
              )}
              {accountStatus.suspended_until && (
                <p className="text-xs text-neutral-500">
                  Suspension ends {new Date(accountStatus.suspended_until).toLocaleString()}.
                </p>
              )}
            </div>
            <Button type="button" className="w-full" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </>
    );
  }

  if (profileError === 'AGE_GATE_REQUIRED') {
    return <Navigate to="/age-check" replace state={{ from: location }} />;
  }

  if (profileError === 'AGE_RESTRICTED') {
    return (
      <>
        {privatePageSeo}
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
          <div className="max-w-md space-y-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h1 className="text-lg font-semibold text-neutral-950">Backbench is 18+ only</h1>
            <p role="alert" className="text-sm text-neutral-600">
              Backbench accounts are available only to people aged 18 or older. You cannot access
              the platform with the date of birth provided.
            </p>
            <Button type="button" className="w-full" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </>
    );
  }

  if (profileError) {
    return (
      <>
        {privatePageSeo}
        <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
          <div className="max-w-md space-y-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
            <p role="alert" className="text-sm text-red-700">{profileError}</p>
            <Button
              type="button"
              className="w-full"
              onClick={() => {
                void retryProfileProvisioning().catch((error: unknown) => {
                  console.error('Profile provisioning retry failed:', error);
                });
              }}
            >
              Retry account setup
            </Button>
          </div>
        </div>
      </>
    );
  }

  if (requiresProfileSetup && pathname !== '/profile') {
    return <Navigate to="/profile" replace state={{ from: location }} />;
  }

  if (requiresProfileSetup) {
    return <>{privatePageSeo}{children}</>;
  }

  return <>{privatePageSeo}<AppShell>{children}</AppShell></>;
}

export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useUser();

  // Public auth pages must remain accessible while Clerk initializes.
  // Only redirect after Clerk has positively confirmed an active session.
  if (isLoaded && isSignedIn) {
    return <Navigate to="/home" replace />;
  }

  return <>{children}</>;
}
