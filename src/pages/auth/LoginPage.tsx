import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/src/contexts/AuthContext';
import { loginSchema } from '@/src/lib/validators';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { FormFieldError, NoticeBanner } from '@/src/components/shared/Feedback';

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { signIn, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await signIn(values.email, values.password);
      navigate('/home');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in');
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your university email and password."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && <NoticeBanner tone="error" message={serverError} />}

        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            {...register('email')}
          />
          <FormFieldError message={errors.email?.message} />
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
            {...register('password')}
          />
          <FormFieldError message={errors.password?.message} />
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting || !isConfigured}>
          {isSubmitting ? 'Signing in...' : 'Log in'}
        </Button>

        <p className="text-center text-xs text-neutral-500 pt-2">
          New to Scholaris?{' '}
          <Link to="/signup" className="font-medium text-neutral-950 hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
