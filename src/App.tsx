import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ClerkProvider, HandleSSOCallback } from '@clerk/react';
import { AuthProvider } from '@/src/contexts/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from '@/src/components/auth/ProtectedRoute';
import { Seo } from '@/src/components/seo/Seo';
const LoginPage = lazy(() => import('@/src/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('@/src/pages/auth/SignupPage').then((m) => ({ default: m.SignupPage })));
const AgeGatePage = lazy(() => import('@/src/pages/auth/AgeGatePage').then((m) => ({ default: m.AgeGatePage })));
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
  return (
    <BrowserRouter>
      <ClerkProvider
        publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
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
          <Route path="/age-check" element={<AgeGatePage />} />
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
  );
}
