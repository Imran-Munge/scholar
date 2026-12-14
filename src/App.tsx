import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ClerkProvider, HandleSSOCallback } from '@clerk/react';
import { AuthProvider } from '@/src/contexts/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from '@/src/components/auth/ProtectedRoute';
import { LoginPage } from '@/src/pages/auth/LoginPage';
import { SignupPage } from '@/src/pages/auth/SignupPage';
import { ForgotPasswordPage } from '@/src/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/src/pages/auth/ResetPasswordPage';
import { HomePage } from '@/src/pages/HomePage';
import { LearningHubOverviewPage } from '@/src/pages/learn/LearningHubOverviewPage';
import { NotesPage } from '@/src/pages/learn/NotesPage';
import { SessionsPage } from '@/src/pages/learn/SessionsPage';
import { QuestionPapersPage } from '@/src/pages/learn/QuestionPapersPage';
import { PreviousYearPapersPage } from '@/src/pages/learn/PreviousYearPapersPage';
import { UnitPapersPage } from '@/src/pages/learn/UnitPapersPage';
import { RepeatedQuestionsPage } from '@/src/pages/learn/RepeatedQuestionsPage';
import { ImportantQuestionsPage } from '@/src/pages/learn/ImportantQuestionsPage';
import { GuidancePage } from '@/src/pages/GuidancePage';
import { CommunityPage } from '@/src/pages/CommunityPage';
import { OpportunitiesPage } from '@/src/pages/OpportunitiesPage';
import { BuildPage } from '@/src/pages/BuildPage';
import { PracticePage } from '@/src/pages/PracticePage';
import { ProfilePage } from '@/src/pages/ProfilePage';
import { AdminDashboardPage } from '@/src/pages/admin/AdminDashboardPage';
import { AboutPage } from '@/src/pages/AboutPage';
import { ContactPage } from '@/src/pages/ContactPage';
import { PrivacyPage } from '@/src/pages/PrivacyPage';
import { PublicHomePage } from '@/src/pages/PublicHomePage';
import { TermsPage } from '@/src/pages/TermsPage';
import { Seo } from '@/src/components/seo/Seo';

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
          <Routes>
          <Route path="/" element={<PublicHomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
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

          {/* Default route */}
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
        </AuthProvider>
      </ClerkProvider>
    </BrowserRouter>
  );
}
