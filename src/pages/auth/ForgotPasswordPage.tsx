import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/src/contexts/AuthContext';
import { forgotPasswordSchema } from '@/src/lib/validators';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { FormFieldError, NoticeBanner } from '@/src/components/shared/Feedback';

type ForgotFormValues = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordPage() {
  const { requestPasswordReset, isConfigured } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: ForgotFormValues) => {
    setServerError(null);
    setSentMessage(null);
    try {
      await requestPasswordReset(values.email);
      setSentMessage('Password reset instructions have been sent to your email address.');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to send reset email');
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your registered email to receive a password recovery code."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && <NoticeBanner tone="error" message={serverError} />}
        {sentMessage && <NoticeBanner tone="success" message={sentMessage} />}
        {sentMessage && (
          <Link to="/reset-password" className="block text-center text-sm font-medium text-neutral-950 hover:underline">
            I have the recovery code
          </Link>
        )}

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

        <Button type="submit" className="w-full" disabled={isSubmitting || !isConfigured}>
          {isSubmitting ? 'Sending code...' : 'Send recovery code'}
        </Button>

        <p className="text-center text-xs text-neutral-500 pt-2">
          Remembered your password?{' '}
          <Link to="/login" className="font-medium text-neutral-950 hover:underline">
            Back to login
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
