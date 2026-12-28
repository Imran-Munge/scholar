import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useUser } from '@clerk/react';
import { useAuth } from '@/src/contexts/AuthContext';
import { isAtLeast18 } from '@/src/lib/validators';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NoticeBanner } from '@/src/components/shared/Feedback';

export function AgeGatePage() {
  const { isLoaded, isSignedIn } = useUser();
  const { saveDateOfBirth, signOut, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [restricted, setRestricted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (profile) navigate('/home', { replace: true });
  }, [navigate, profile]);

  if (!isLoaded || loading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-neutral-500">Checking account...</div>;
  }
  if (!isSignedIn) {
    return <Navigate to="/login" replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!isAtLeast18(dateOfBirth)) {
      setRestricted(true);
      setError('Backbench is only available to people aged 18 or older.');
      return;
    }

    setSubmitting(true);
    try {
      await saveDateOfBirth(dateOfBirth);
      navigate('/home', { replace: true });
    } catch (submissionError) {
      const message = submissionError instanceof Error ? submissionError.message : 'Unable to confirm age eligibility.';
      setError(message);
      if (message.toLowerCase().includes('18 or older')) setRestricted(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Confirm you're 18 or older"
      subtitle="Backbench is exclusively for adults. Enter your date of birth to continue."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <NoticeBanner tone="error" message={error} />}
        <div className="space-y-1.5">
          <Label htmlFor="age-gate-date-of-birth">Date of birth</Label>
          <Input
            id="age-gate-date-of-birth"
            type="date"
            autoComplete="bday"
            value={dateOfBirth}
            onChange={(event) => setDateOfBirth(event.target.value)}
            required
            disabled={submitting || restricted}
          />
          <p className="text-xs text-neutral-500">
            Your date of birth is used for the 18+ eligibility check and is not displayed on your profile.
          </p>
        </div>
        {!restricted ? (
          <Button type="submit" className="w-full" disabled={submitting || !dateOfBirth}>
            {submitting ? 'Checking age...' : 'Continue'}
          </Button>
        ) : (
          <Button type="button" className="w-full" variant="outline" onClick={() => void signOut()}>
            Sign out
          </Button>
        )}
      </form>
    </AuthLayout>
  );
}
