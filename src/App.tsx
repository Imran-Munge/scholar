import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ClerkProvider, HandleSSOCallback } from '@clerk/react';
import { AuthProvider } from '@/src/contexts/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from '@/src/components/auth/ProtectedRoute';
import { Seo } from '@/src/components/seo/Seo';
import { LoginPage } from '@/src/pages/auth/LoginPage';


const SignupPage = lazy(() => import('@/src/pages/auth/SignupPage').then((m) => ({ default: m.SignupPage })));
const ForgotPasswordPage = lazy(() => import('@/src/pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('@/src/pages/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const HomePage = lazy(() => import('@/src/pages/HomePage').then((m) => ({ default: m.HomePage })));
const LearningHubOverviewPage = lazy(() => import('@/src/pages/learn/LearningHubOverviewPage').then((m) => ({ default: m.LearningHubOverviewPage })));
const NotesPage = lazy(() => import('@/src/pages/learn/NotesPage').then((m) => ({ default: m.NotesPage })));
const SessionsPage = lazy(() => import('@/src/pages/learn/SessionsPage').then((m) => ({ default: m.SessionsPage })));
const QuestionPapersPage = lazy(() => import('@/src/pages/learn/QuestionPapersPage').then((m) => ({ default: m.QuestionPapersPage })));
const PreviousYearPapersPage = lazy(() => import('@/src/pages/learn/PreviousYearPapersPage').then((m) => ({ default: m.PreviousYearPapersPage })));
const UnitPapersPage = lazy(() => import('@/src/pages/learn/UnitPapersPage').then((m) => ({ default: m.UnitPapersPage })));
const RepeatedQuestionsPage = lazy(() => import('@/src/pages/learn/RepeatedQuestionsPage').then((m) => ({ default: m.RepeatedQuestionsPage })));
const ImportantQuestionsPage = lazy(() => import('@/src/pages/learn/ImportantQuestionsPage').then((m) => ({ default: m.ImportantQuestionsPage })));
const GuidancePage = lazy(() => import('@/src/pages/GuidancePage').then((m) => ({ default: m.GuidancePage })));
const CommunityPage = lazy(() => import('@/src/pages/CommunityPage').then((m) => ({ default: m.CommunityPage })));
const OpportunitiesPage = lazy(() => import('@/src/pages/OpportunitiesPage').then((m) => ({ default: m.OpportunitiesPage })));
const BuildPage = lazy(() => import('@/src/pages/BuildPage').then((m) => ({ default: m.BuildPage })));
const PracticePage = lazy(() => import('@/src/pages/PracticePage').then((m) => ({ default: m.PracticePage })));
const ProfilePage = lazy(() => import('@/src/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AdminDashboardPage = lazy(() => import('@/src/pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const AboutPage = lazy(() => import('@/src/pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('@/src/pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const PrivacyPage = lazy(() => import('@/src/pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })));
const PublicHomePage = lazy(() => import('@/src/pages/PublicHomePage').then((m) => ({ default: m.PublicHomePage })));
const TermsPage = lazy(() => import('@/src/pages/TermsPage').then((m) => ({ default: m.TermsPage })));
const ReviewsPage = lazy(() => import('@/src/pages/ReviewsPage').then((m) => ({ default: m.ReviewsPage })));
const NotFoundPage = lazy(() => import('@/src/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

class AppRuntimeBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Backbench failed to render:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-[#FAFAFA] px-6 py-10">
          <section className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Backbench</p>
            <h1 className="mt-3 text-xl font-semibold text-neutral-950">This page could not be loaded</h1>
            <p className="mt-2 text-sm leading-6 text-neutral-600">
              Something went wrong while starting the app. Reload the page to try again. If this keeps happening,
              contact the Backbench team with the browser console error.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-11 rounded-lg bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500 focus-visible:ring-offset-2"
            >
              Reload Backbench
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

function MissingClerkConfiguration({ productionKeyRequired }: { productionKeyRequired: boolean }) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#FAFAFA] px-6 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Backbench setup</p>
        <h1 className="mt-3 text-xl font-semibold text-neutral-950">Authentication is not configured</h1>
        <p className="mt-2 text-sm leading-6 text-neutral-600">
          {productionKeyRequired ? 'This production deployment is using a development Clerk key. Replace it with the production publishable key. Add' : 'The Clerk publishable key is missing from this deployment. Add'}
          <code className="mx-1 rounded bg-neutral-100 px-1.5 py-0.5">VITE_CLERK_PUBLISHABLE_KEY</code>
          to the Cloudflare Pages Production environment variables, then trigger a new deployment.
        </p>
      </section>
    </main>
  );
}

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] px-6" role="status">
      <p className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-600 shadow-sm">
        Loading Backbench...
      </p>
    </div>
  );
}

function SSOCallbackPage() {
  const navigate = useNavigate();

  return (
    <>
      <Seo
        title="Signing in | Backbench"
        description="Completing your Backbench sign-in."
        path="/sso-callback"
        noIndex
      />
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const destination = decorateUrl('/home');
          if (destination.startsWith('http')) {
            window.location.href = destination;
            return;
          }
          navigate(destination);
        }}
        navigateToSignIn={() => navigate('/login')}
        navigateToSignUp={() => navigate('/signup')}
      />
    </>
  );
}

export default function App() {
  const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() || '';
  const productionKeyRequired = import.meta.env.PROD && !clerkPublishableKey.startsWith('pk_live_');

  if (!clerkPublishableKey || productionKeyRequired) {
    return <MissingClerkConfiguration productionKeyRequired={Boolean(productionKeyRequired)} />;
  }

  return (
    <AppRuntimeBoundary>
      <BrowserRouter>
      <ClerkProvider
        publishableKey={clerkPublishableKey}
      >
        <AuthProvider>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
          <Route path="/" element={<PublicHomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          {/* Public authentication routes */}
          <Route path="/sso-callback" element={<SSOCallbackPage />} />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <PublicOnlyRoute>
                <SignupPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PublicOnlyRoute>
                <ForgotPasswordPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected application routes */}
          <Route
            path="/home"
            element={
              <ProtectedRoute>
                <HomePage />
              </ProtectedRoute>
            }
          />

          {/* Learning Hub Routes */}
          <Route
            path="/learn"
            element={
              <ProtectedRoute>
                <LearningHubOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/learn/notes"
            element={
              <ProtectedRoute>
                <NotesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/learn/sessions"
            element={
              <ProtectedRoute>
                <SessionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/learn/question-papers"
            element={
              <ProtectedRoute>
                <QuestionPapersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/learn/previous-year-papers"
            element={
              <ProtectedRoute>
                <PreviousYearPapersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/learn/unit-papers"
            element={
              <ProtectedRoute>
                <UnitPapersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/learn/repeated-questions"
            element={
              <ProtectedRoute>
                <RepeatedQuestionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/learn/important-questions"
            element={
              <ProtectedRoute>
                <ImportantQuestionsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/guidance"
            element={
              <ProtectedRoute>
                <GuidancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/community"
            element={
              <ProtectedRoute>
                <CommunityPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/opportunities"
            element={
              <ProtectedRoute>
                <OpportunitiesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/build"
            element={
              <ProtectedRoute>
                <BuildPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/practice"
            element={
              <ProtectedRoute>
                <PracticePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </ClerkProvider>
      </BrowserRouter>
    </AppRuntimeBoundary>
  );
}
