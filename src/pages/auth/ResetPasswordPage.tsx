import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/src/contexts/AuthContext';
import { resetPasswordSchema } from '@/src/lib/validators';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { FormFieldError, NoticeBanner } from '@/src/components/shared/Feedback';

type ResetFormValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordPage() {
  const { updatePassword, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetFormValues>({
    resolver: zodResolver(resetPasswordSchema),
  });

  const onSubmit = async (values: ResetFormValues) => {
    setServerError(null);
    setSuccessMsg(null);
    try {
      await updatePassword(values.code, values.password);
      setSuccessMsg('Password updated successfully. Redirecting to workspace...');
      setTimeout(() => navigate('/home'), 1200);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to update password');
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password for your Backbench account."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && <NoticeBanner tone="error" message={serverError} />}
        {successMsg && <NoticeBanner tone="success" message={successMsg} />}

        <div className="space-y-1.5">
          <Label htmlFor="code">Password recovery code</Label>
          <Input
            id="code"
            autoComplete="one-time-code"
            {...register('code')}
          />
          <FormFieldError message={errors.code?.message} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">New Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            {...register('password')}
          />
          <FormFieldError message={errors.password?.message} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm Password</Label>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter password"
            {...register('confirmPassword')}
          />
          <FormFieldError message={errors.confirmPassword?.message} />
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting || !isConfigured}>
          {isSubmitting ? 'Updating...' : 'Update password'}
        </Button>

        <p className="text-center text-xs text-neutral-500 pt-2">
          <Link to="/login" className="font-medium text-neutral-950 hover:underline">
            Return to login
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
