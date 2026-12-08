import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ExternalLink } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { loginSchema } from '@/src/lib/validators';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { FormFieldError, NoticeBanner } from '@/src/components/shared/Feedback';

type LoginFormValues = z.infer<typeof loginSchema>;

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.48-1.73 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.44l2.53-2.44C16.8 4.16 14.69 3.25 12.18 3.25 7.21 3.25 3.18 7.28 3.18 12.25s4.03 9 9 9c5.19 0 8.63-3.65 8.63-8.79 0-.59-.06-1.04-.14-1.36Z"
      />
    </svg>
  );
}

function readOAuthError(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(normalized);
  } catch {
    // A malformed percent escape in an OAuth callback must never crash the login page.
    return normalized;
  }
}

export function LoginPage() {
  const { signIn, signInWithGoogle, isConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleExternalUrl, setGoogleExternalUrl] = useState<string | null>(null);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
    const oauthErr =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');

    if (oauthErr) setServerError(readOAuthError(oauthErr));
  }, [location.hash, location.search]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setGoogleExternalUrl(null);
    try {
      await signIn(values.email.trim().toLowerCase(), values.password);
      const requestedPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      const destination =
        requestedPath && requestedPath.startsWith('/') && !requestedPath.startsWith('//')
          ? requestedPath
          : '/home';
      navigate(destination, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    }
  };

  const handleGoogleLogin = async () => {
    setServerError(null);
    setGoogleExternalUrl(null);
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (res.externalUrl) setGoogleExternalUrl(res.externalUrl);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to start Google sign-in. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your email and password or continue with Google."
    >
      <div className="space-y-4">
        {serverError && <NoticeBanner tone="error" message={serverError} />}

        {googleExternalUrl && (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 space-y-2.5">
            <p className="text-xs text-neutral-700 leading-relaxed">
              Google Sign-In cannot open inside an embedded preview frame. Open Google Sign-In in a
              full browser tab to complete login:
            </p>
            <Button type="button" variant="default" className="w-full" asChild>
              <a href={googleExternalUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open Google Sign-In
              </a>
            </Button>
          </div>
        )}

        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={!isConfigured || googleLoading || isSubmitting}
          onClick={handleGoogleLogin}
        >
          <GoogleIcon />
          {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
        </Button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-neutral-200" />
          <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            or
          </span>
          <div className="flex-grow border-t border-neutral-200" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@polytechnic.edu"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              {...register('email')}
            />
            {errors.email?.message && (
              <div id="login-email-error">
                <FormFieldError message={errors.email.message} />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                to="/forgot-password"
                className="text-xs text-neutral-500 hover:text-neutral-950 transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              {...register('password')}
            />
            {errors.password?.message && (
              <div id="login-password-error">
                <FormFieldError message={errors.password.message} />
              </div>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={!isConfigured || isSubmitting || googleLoading}>
            {isSubmitting ? 'Signing in...' : 'Log in'}
          </Button>

          <p className="text-center text-xs text-neutral-500 pt-2">
            New to Scholaris?{' '}
            <Link to="/signup" className="font-medium text-neutral-950 hover:underline">
              Create an account
            </Link>
          </p>
        </form>
      </div>
    </AuthLayout>
  );
}
