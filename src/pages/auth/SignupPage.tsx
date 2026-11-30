import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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

export function SignupPage() {
  const { signUp, isConfigured } = useAuth();
  const {
    boards,
    diplomaYears,
    loading: refLoading,
    getCollegesForBoard,
    getCoursesForCollege,
    getSemestersForYear,
  } = useReferenceData();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      username: '',
      email: '',
      password: '',
      board_id: '',
      college_id: '',
      course_id: '',
      year_id: '',
      semester_id: '',
    },
  });

  const boardId = watch('board_id');
  const collegeId = watch('college_id');
  const courseId = watch('course_id');
  const yearId = watch('year_id');
  const semesterId = watch('semester_id');

  // Default Board to MSBTE once reference data loads
  useEffect(() => {
    if (!boardId && boards.length > 0) {
      const msbte = boards.find((b) => b.code === 'MSBTE') || boards[0];
      if (msbte) setValue('board_id', msbte.id);
    }
  }, [boardId, boards, setValue]);

  const filteredColleges = useMemo(
    () => getCollegesForBoard(boardId),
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
        subtitle: [c.city, c.district ? `${c.district} Dist.` : null, c.code ? `Code ${c.code}` : null, c.type]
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
    try {
      const result = await signUp(values);
      if (result.needsEmailVerification) {
        setVerificationNotice(
          'Account created. Check your inbox to verify your email address before logging in.',
        );
      } else {
        navigate('/home');
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to create account');
    }
  };

  return (
    <AuthLayout
      title="Create your academic profile"
      subtitle="Join your Maharashtra DTE diploma peers, access curated notes, and connect with verified mentors."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && <NoticeBanner tone="error" message={serverError} />}
        {verificationNotice && <NoticeBanner tone="success" message={verificationNotice} />}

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
          <Label htmlFor="board_id">Board / System</Label>
          <NativeSelect
            id="board_id"
            disabled={refLoading}
            value={boardId}
            onChange={(e) => {
              setValue('board_id', e.target.value, { shouldValidate: true });
              setValue('college_id', '', { shouldValidate: false });
              setValue('course_id', '', { shouldValidate: false });
            }}
          >
            <option value="">{refLoading ? 'Loading boards...' : 'Select board'}</option>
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
            disabled={refLoading || !boardId}
            value={collegeId}
            onValueChange={(nextCollegeId) => {
              setValue('college_id', nextCollegeId, { shouldValidate: true });
              setValue('course_id', '', { shouldValidate: false });
            }}
            options={collegeOptions}
            placeholder={
              refLoading
                ? 'Loading colleges...'
                : !boardId
                  ? 'Select board first'
                  : 'Search by college name, city, district, or DTE code...'
            }
            searchPlaceholder="Search institute name, city, district, or code..."
            emptyMessage="No matching DTE institute found."
          />
          <FormFieldError message={errors.college_id?.message} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="course_id">Course / Department</Label>
          <SearchableCombobox
            id="course_id"
            disabled={refLoading || !collegeId}
            value={courseId}
            onValueChange={(nextCourseId) =>
              setValue('course_id', nextCourseId, { shouldValidate: true })
            }
            options={courseOptions}
            placeholder={
              !collegeId
                ? 'Select college first'
                : courseOptions.length === 0
                  ? 'No active courses mapped'
                  : 'Select course offered by your college...'
            }
            searchPlaceholder="Search course name or code (e.g. CO, ME, CE)..."
            emptyMessage="No matching course offered at this institute."
          />
          <FormFieldError message={errors.course_id?.message} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="year_id">Academic Year</Label>
            <NativeSelect
              id="year_id"
              disabled={refLoading}
              value={yearId}
              onChange={(e) => {
                setValue('year_id', e.target.value, { shouldValidate: true });
                setValue('semester_id', '', { shouldValidate: false });
              }}
            >
              <option value="">Select year</option>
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

        <Button type="submit" className="w-full" disabled={isSubmitting || !isConfigured}>
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </Button>

        <p className="text-center text-xs text-neutral-500 pt-2">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-neutral-950 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
