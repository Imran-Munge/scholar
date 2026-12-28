import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ExternalLink } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { signupSchema } from '@/src/lib/validators';
import { AuthLayout } from './AuthLayout';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NativeSelect } from '@/src/components/ui/select';
import { FormFieldError, NoticeBanner } from '@/src/components/shared/Feedback';
import { SearchableCombobox } from '@/src/components/shared/SearchableCombobox';

type SignupFormValues = z.infer<typeof signupSchema>;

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

export function SignupPage() {
  const {
    signUp,
    verifySignUpEmailCode,
    resendSignUpEmailCode,
    signInWithGoogle,
    isConfigured,
  } = useAuth();
  const {
    boards,
    colleges,
    diplomaYears,
    loading: refLoading,
    error: refError,
    getCollegesForBoard,
    getCoursesForCollege,
    getSemestersForYear,
  } = useReferenceData();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationLoading, setVerificationLoading] = useState(false);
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
    if (oauthErr) {
      setServerError(oauthErr);
    }
  }, [location.hash, location.search]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      username: '',
      email: '',
      password: '',
      date_of_birth: '',
      board_id: '',
      college_id: '',
      course_id: '',
      year_id: '',
      semester_id: '',
    },
  });

  const boardId = watch('board_id') || '';
  const collegeId = watch('college_id');
  const courseId = watch('course_id');
  const yearId = watch('year_id');
  const semesterId = watch('semester_id');

  // Auto-select board on initial load when only one active board exists
  const [boardInitialized, setBoardInitialized] = useState(false);
  useEffect(() => {
    if (!boardInitialized && boards.length > 0) {
      if (boards.length === 1 && !boardId) {
        setValue('board_id', boards[0].id);
      }
      setBoardInitialized(true);
    }
  }, [boardId, boardInitialized, boards, setValue]);

  const filteredColleges = useMemo(
    () => getCollegesForBoard(boardId || null),
    [boardId, getCollegesForBoard],
  );

  const filteredCourses = useMemo(
    () => getCoursesForCollege(collegeId, false),
    [collegeId, getCoursesForCollege],
  );

  const filteredSemesters = useMemo(
    () => getSemestersForYear(yearId),
    [getSemestersForYear, yearId],
  );

  const collegeOptions = useMemo(
    () =>
      filteredColleges.map((c) => ({
        value: c.id,
        label: c.name,
        subtitle: [
          c.city,
          c.district ? `${c.district} Dist.` : null,
          c.code ? `Code ${c.code}` : null,
          c.type,
        ]
          .filter(Boolean)
          .join(' · '),
        keywords: `${c.code || ''} ${c.city || ''} ${c.district || ''} ${c.short_name || ''} ${c.type || ''}`,
      })),
    [filteredColleges],
  );

  const courseOptions = useMemo(
    () =>
      filteredCourses.map((b) => ({
        value: b.id,
        label: `${b.short_name || b.code} — ${b.name}`,
        subtitle: b.category || b.degree_type,
        keywords: `${b.code} ${b.short_name || ''} ${b.category || ''}`,
      })),
    [filteredCourses],
  );

  const onSubmit = async (values: SignupFormValues) => {
    setServerError(null);
    setVerificationNotice(null);
    setGoogleExternalUrl(null);

    if (boards.length > 0 && !values.board_id) {
      setError('board_id', { message: 'Select your board' });
      return;
    }

    try {
      const result = await signUp(values);
      resetField('password');
      if (result.needsEmailVerification) {
        setNeedsEmailVerification(true);
        setVerificationNotice(
          'Check your inbox for the verification code to finish creating your account.',
        );
      } else {
        navigate('/home');
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to create account');
    }
  };

  const handleVerifyEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setVerificationLoading(true);
    try {
      await verifySignUpEmailCode(verificationCode.trim());
      navigate('/home');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to verify your email address');
    } finally {
      setVerificationLoading(false);
    }
  };

  const handleResendVerificationCode = async () => {
    setServerError(null);
    try {
      await resendSignUpEmailCode();
      setVerificationNotice('A new verification code has been sent to your inbox.');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to resend verification code');
    }
  };

  const handleGoogleSignup = async () => {
    setServerError(null);
    setGoogleExternalUrl(null);
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (res.externalUrl) {
        setGoogleExternalUrl(res.externalUrl);
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to start Google sign-in');
    } finally {
      setGoogleLoading(false);
    }
  };

  const showEmptySeedNotice =
    isConfigured && !refLoading && !refError && colleges.length === 0;

  return (
    <AuthLayout
      title="Create your academic profile"
      subtitle="Join your peers, access curated notes, and connect with verified mentors."
    >
      <div className="space-y-4">
        {serverError && <NoticeBanner tone="error" message={serverError} />}
        {verificationNotice && <NoticeBanner tone="success" message={verificationNotice} />}
        {needsEmailVerification && (
          <form onSubmit={handleVerifyEmail} className="space-y-3 rounded-lg border border-neutral-200 p-4">
            <div className="space-y-1.5">
              <Label htmlFor="verificationCode">Email verification code</Label>
              <Input
                id="verificationCode"
                autoComplete="one-time-code"
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value)}
              />
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={verificationLoading || !verificationCode.trim()}
            >
              {verificationLoading ? 'Verifying...' : 'Verify email and create account'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={verificationLoading}
              onClick={handleResendVerificationCode}
            >
              Resend code
            </Button>
          </form>
        )}
        {refError && (
          <NoticeBanner
            tone="error"
            title="Unable to load college & course lists"
            message={`${refError}. Ensure database migrations 001–006 have been executed in Supabase SQL Editor.`}
          />
        )}
        {showEmptySeedNotice && (
          <NoticeBanner
            tone="info"
            title="Academic reference data not seeded yet"
            message="Run supabase/migrations/005_learning_hub_audit_and_dte_schema.sql and 006_dte_maharashtra_seed.sql in your Supabase SQL Editor to populate boards, colleges, courses, years, and semesters."
          />
        )}
        {googleExternalUrl && (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 space-y-2.5">
            <p className="text-xs text-neutral-700 leading-relaxed">
              Google Sign-In cannot open inside an embedded preview frame. Open Google Sign-In in a
              full browser tab to continue:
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
          disabled={googleLoading || isSubmitting || needsEmailVerification}
          onClick={handleGoogleSignup}
        >
          <GoogleIcon />
          {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
        </Button>

        <p className="text-center text-xs text-neutral-500">
          Backbench is exclusively for adults aged 18 and above. Google sign-up will ask for your
          date of birth before app access is enabled.
        </p>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-neutral-200" />
          <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
            or create account with email
          </span>
          <div className="flex-grow border-t border-neutral-200" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" placeholder="Aarav Deshmukh" {...register('name')} />
              <FormFieldError message={errors.name?.message} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="username">Username</Label>
              <Input id="username" placeholder="aarav_co" {...register('username')} />
              <FormFieldError message={errors.username?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="aarav@polytechnic.edu"
              {...register('email')}
            />
            <FormFieldError message={errors.email?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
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
            <Label htmlFor="date_of_birth">Date of birth</Label>
            <Input
              id="date_of_birth"
              type="date"
              autoComplete="bday"
              {...register('date_of_birth')}
            />
            <FormFieldError message={errors.date_of_birth?.message} />
            <p className="text-xs text-neutral-500">
              You must be at least 18 years old to create a Backbench account.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="board_id">Board / System</Label>
            <NativeSelect
              id="board_id"
              disabled={refLoading}
              value={boardId}
              onChange={(e) => {
                setValue('board_id', e.target.value, { shouldValidate: true });
                setValue('college_id', '', { shouldValidate: false });
                setValue('course_id', '', { shouldValidate: false });
                setValue('year_id', '', { shouldValidate: false });
                setValue('semester_id', '', { shouldValidate: false });
              }}
            >
              <option value="">
                {refLoading
                  ? 'Loading boards...'
                  : boards.length === 0
                    ? 'No boards loaded — configure Supabase & run seed SQL'
                    : 'Select board'}
              </option>
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </NativeSelect>
            <FormFieldError message={errors.board_id?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="college_id">College / Polytechnic</Label>
            <SearchableCombobox
              id="college_id"
              disabled={refLoading || (boards.length > 0 && !boardId)}
              value={collegeId}
              onValueChange={(nextCollegeId) => {
                setValue('college_id', nextCollegeId, { shouldValidate: true });
                setValue('course_id', '', { shouldValidate: false });
                setValue('year_id', '', { shouldValidate: false });
                setValue('semester_id', '', { shouldValidate: false });
                if (!boardId && nextCollegeId) {
                  const picked = colleges.find((c) => c.id === nextCollegeId);
                  if (picked?.board_id) {
                    setValue('board_id', picked.board_id, { shouldValidate: true });
                  }
                }
              }}
              options={collegeOptions}
              placeholder={
                refLoading
                  ? 'Loading colleges...'
                  : boards.length > 0 && !boardId
                    ? 'Select board first'
                    : collegeOptions.length === 0
                      ? 'No colleges loaded — configure Supabase & run seed SQL'
                      : 'Search by college name, city, district, or code...'
              }
              searchPlaceholder="Search institute name, city, district, or code..."
              emptyMessage={
                colleges.length === 0
                  ? 'No colleges found. Configure Supabase and run seed SQL.'
                  : 'No matching institute found.'
              }
            />
            <FormFieldError message={errors.college_id?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="course_id">Course / Department</Label>
            <SearchableCombobox
              id="course_id"
              disabled={refLoading || !collegeId}
              value={courseId}
              onValueChange={(nextCourseId) => {
                setValue('course_id', nextCourseId, { shouldValidate: true });
                setValue('year_id', '', { shouldValidate: false });
                setValue('semester_id', '', { shouldValidate: false });
              }}
              options={courseOptions}
              placeholder={
                !collegeId
                  ? 'Select college first'
                  : courseOptions.length === 0
                    ? 'No active courses mapped'
                    : 'Select course offered by your college...'
              }
              searchPlaceholder="Search course name or code..."
              emptyMessage="No matching course offered at this institute."
            />
            <FormFieldError message={errors.course_id?.message} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="year_id">Academic Year</Label>
              <NativeSelect
                id="year_id"
                disabled={refLoading || !courseId}
                value={yearId}
                onChange={(e) => {
                  setValue('year_id', e.target.value, { shouldValidate: true });
                  setValue('semester_id', '', { shouldValidate: false });
                }}
              >
                <option value="">
                  {refLoading ? 'Loading years...' : !courseId ? 'Select course first' : 'Select year'}
                </option>
                {diplomaYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </NativeSelect>
              <FormFieldError message={errors.year_id?.message} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="semester_id">Semester</Label>
              <NativeSelect
                id="semester_id"
                disabled={refLoading || !yearId}
                value={semesterId}
                onChange={(e) => setValue('semester_id', e.target.value, { shouldValidate: true })}
              >
                <option value="">{yearId ? 'Select semester' : 'Select year first'}</option>
                {filteredSemesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name || s.label}
                  </option>
                ))}
              </NativeSelect>
              <FormFieldError message={errors.semester_id?.message} />
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting || googleLoading || needsEmailVerification}>
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>

          <p className="text-center text-xs text-neutral-500 pt-2">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-neutral-950 hover:underline">
              Log in
            </Link>
          </p>
        </form>
      </div>
    </AuthLayout>
  );
}