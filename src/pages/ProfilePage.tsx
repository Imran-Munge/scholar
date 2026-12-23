import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Award, Check, FileCheck, Plus, ShieldCheck, Upload, X } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase, uploadFileToBucket } from '@/src/lib/supabase';
import { formatShortDate, getInitials, isProfileComplete, isSafeHttpUrl } from '@/src/lib/utils';
import {
  achievementSchema,
  certificateSchema,
  profileUpdateSchema,
  verificationSchema,
} from '@/src/lib/validators';
import type {
  Achievement,
  Certificate,
  Project,
  UserBadge,
  VerificationRequest,
} from '@/src/types/database';
import { EmptyState, FormFieldError, ListSkeleton, NoticeBanner, PageHeader } from '@/src/components/shared/Feedback';
import { SearchableCombobox } from '@/src/components/shared/SearchableCombobox';
import { AdminAcademicManager } from '@/src/components/admin/AdminAcademicManager';
import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/src/components/ui/dialog';
import { Input, Textarea } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NativeSelect } from '@/src/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const asUuidOrNull = (val?: string | null) => (val && UUID_REGEX.test(val) ? val : null);

function getProfileSaveErrorMessage(error: unknown): string {
  const value = error as {
    message?: unknown;
    details?: unknown;
    hint?: unknown;
    code?: unknown;
  } | null;
  const message = [value?.message, value?.details, value?.hint]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' · ');
  const code = typeof value?.code === 'string' ? ` (code: ${value.code})` : '';
  return message
    ? `Unable to save profile: ${message}${code}`
    : error instanceof Error
      ? `Unable to save profile: ${error.message}`
      : 'Unable to save profile. Please check your connection and try again.';
}

function isRetryableProfileSaveError(error: unknown): boolean {
  const value = error as { message?: unknown; status?: unknown } | null;
  const message = String(value?.message ?? error ?? '').toLowerCase();
  const status = Number(value?.status ?? 0);
  return /load failed|failed to fetch|networkerror|network request failed|fetch failed|timed out|timeout/.test(message)
    || status === 408
    || status === 429
    || status >= 500;
}

async function retryProfileSave<T extends { error: unknown }>(
  operation: () => PromiseLike<T>,
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const result = await operation();
      if (!result.error) return result;
      if (!isRetryableProfileSaveError(result.error) || attempt === 2) {
        throw result.error;
      }
    } catch (error) {
      if (!isRetryableProfileSaveError(error) || attempt === 2) throw error;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 400 * 2 ** attempt));
  }
  throw new Error('Unable to save profile after retrying the network request.');
}

export function ProfilePage() {
  const { user, profile, refreshProfile, hasPermission, platformRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isOnboarding =
    Boolean(profile && !isProfileComplete(profile)) &&
    profile?.role !== 'admin' &&
    platformRole !== 'ADMIN' &&
    platformRole !== 'SUPER_ADMIN';
  const {
    boards,
    colleges,
    diplomaYears,
    semesters,
    loading: refLoading,
    error: referenceError,
    getCollegesForBoard,
    getCoursesForCollege,
    getSemestersForYear,
  } = useReferenceData();
  const [tab, setTab] = useState<'portfolio' | 'achievements' | 'verification' | 'academics'>('portfolio');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [badges, setBadges] = useState<UserBadge[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequest[]>([]);
  const [adminQueue, setAdminQueue] = useState<VerificationRequest[]>([]);

  const [achModalOpen, setAchModalOpen] = useState(false);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [certFile, setCertFile] = useState<File | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  const loadProfileData = useCallback(async () => {
    const client = supabase;
    if (isOnboarding || !client || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [projRes, badgeRes, achRes, certRes, verRes] = await Promise.all([
        client
          .from('projects')
          .select('*')
          .eq('owner_id', user.id)
          .order('created_at', { ascending: false }),
        client.from('user_badges').select('*, badges(*)').eq('user_id', user.id),
        client
          .from('achievements')
          .select('*')
          .eq('user_id', user.id)
          .order('achieved_on', { ascending: false }),
        client
          .from('certificates')
          .select('*')
          .eq('user_id', user.id)
          .order('issued_on', { ascending: false }),
        client
          .from('verification_requests')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
      ]);

      if (projRes.error) throw projRes.error;
      if (badgeRes.error) throw badgeRes.error;
      if (achRes.error) throw achRes.error;
      if (certRes.error) throw certRes.error;
      if (verRes.error) throw verRes.error;

      setProjects((projRes.data as Project[]) ?? []);
      setBadges((badgeRes.data as UserBadge[]) ?? []);
      setAchievements((achRes.data as Achievement[]) ?? []);
      const certificateRows = (certRes.data as Certificate[]) ?? [];
      const signedCertificates = await Promise.all(
        certificateRows.map(async (certificate) => {
          const { data, error: signedUrlError } = await client.storage
            .from('certificates')
            .createSignedUrl(certificate.file_path, 60 * 60);
          return {
            ...certificate,
            file_url: signedUrlError ? '' : data.signedUrl,
          };
        }),
      );
      setCertificates(signedCertificates);
      setVerifications((verRes.data as VerificationRequest[]) ?? []);

      if (hasPermission('admin.users.view')) {
        const queueRes = await client
          .from('verification_requests')
          .select('*, profiles!verification_requests_user_id_fkey(id, name, username, role)')
          .eq('status', 'pending')
          .order('created_at', { ascending: true });
        if (!queueRes.error) {
          setAdminQueue((queueRes.data as VerificationRequest[]) ?? []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile data');
    } finally {
      setLoading(false);
    }
  }, [hasPermission, isOnboarding, user?.id]);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  const resolvedBoardId =
    profile?.board_id ||
    profile?.colleges?.board_id ||
    colleges.find((c) => c.id === profile?.college_id)?.board_id ||
    (boards.length === 1 ? boards[0].id : '');

  const resolvedYearId =
    profile?.year_id ||
    profile?.semesters?.year_id ||
    semesters.find((s) => s.id === profile?.semester_id)?.year_id ||
    '';

  const profileForm = useForm<z.infer<typeof profileUpdateSchema>>({
    resolver: zodResolver(profileUpdateSchema) as never,
    defaultValues: {
      name: '',
      username: '',
      headline: '',
      bio: '',
      board_id: '',
      college_id: '',
      course_id: '',
      year_id: '',
      semester_id: '',
      github_url: '',
      linkedin_url: '',
      portfolio_url: '',
    },
  });

  useEffect(() => {
    if (!profile || profileForm.formState.isDirty) return;
    profileForm.reset({
      name: profile.name || '',
      username: profile.username || '',
      headline: profile.headline || '',
      bio: profile.bio || '',
      board_id: resolvedBoardId,
      college_id: profile.college_id || '',
      course_id: profile.course_id || profile.branch_id || '',
      year_id: resolvedYearId,
      semester_id: profile.semester_id || '',
      github_url: profile.github_url || '',
      linkedin_url: profile.linkedin_url || '',
      portfolio_url: profile.portfolio_url || '',
    });
  }, [profile, profileForm, resolvedBoardId, resolvedYearId]);

  const selectedBoardId = profileForm.watch('board_id');
  const selectedCollegeId = profileForm.watch('college_id');
  const selectedCourseId = profileForm.watch('course_id');
  const selectedYearId = profileForm.watch('year_id');
  const selectedSemesterId = profileForm.watch('semester_id');

  const collegeOptions = useMemo(
    () =>
      getCollegesForBoard(selectedBoardId).map((c) => ({
        value: c.id,
        label: c.name,
        subtitle: [c.city, c.district ? `${c.district} Dist.` : null, c.code ? `Code ${c.code}` : null]
          .filter(Boolean)
          .join(' · '),
        keywords: `${c.code || ''} ${c.city || ''} ${c.district || ''} ${c.type || ''}`,
      })),
    [getCollegesForBoard, selectedBoardId],
  );

  const courseOptions = useMemo(
    () =>
      getCoursesForCollege(selectedCollegeId, false).map((b) => ({
        value: b.id,
        label: `${b.short_name || b.code} — ${b.name}`,
        subtitle: b.category || b.degree_type,
        keywords: `${b.code} ${b.short_name || ''} ${b.category || ''}`,
      })),
    [getCoursesForCollege, selectedCollegeId],
  );

  const filteredSemesters = useMemo(
    () => getSemestersForYear(selectedYearId),
    [getSemestersForYear, selectedYearId],
  );

  const achForm = useForm<z.infer<typeof achievementSchema>>({
    resolver: zodResolver(achievementSchema) as never,
  });

  const certForm = useForm<z.infer<typeof certificateSchema>>({
    resolver: zodResolver(certificateSchema) as never,
  });

  const verForm = useForm<z.infer<typeof verificationSchema>>({
    resolver: zodResolver(verificationSchema) as never,
    defaultValues: { requested_role: 'topper' },
  });

  const handleSaveProfile = async (values: z.infer<typeof profileUpdateSchema>) => {
    setError(null);
    setSuccessMsg(null);
    const client = supabase;
    if (!client || !user?.id) {
      setError('Your profile could not be saved because the account service is unavailable. Please try again.');
      return;
    }
    const profileClient = client;

    if (isOnboarding) {
      const requiredFields = [
        ['college_id', values.college_id, 'Select your college'],
        ['course_id', values.course_id, 'Select your course or department'],
        ['year_id', values.year_id, 'Select your academic year'],
        ['semester_id', values.semester_id, 'Select your semester'],
      ] as const;
      const missingFields = requiredFields.filter(([, value]) => !value?.trim());
      for (const [field, , message] of missingFields) {
        profileForm.setError(field, { type: 'required', message });
      }
      if (!isProfileComplete(values)) {
        setError('Complete your name, username, college, course, academic year, and semester to continue.');
        return;
      }
    }

    try {
      const { data: savedProfile, error: updErr } = await retryProfileSave(() =>
        profileClient
          .from('profiles')
          .update({
            name: values.name,
            username: values.username,
            headline: values.headline || null,
            bio: values.bio || null,
            board_id: asUuidOrNull(values.board_id),
            college_id: asUuidOrNull(values.college_id),
            course_id: asUuidOrNull(values.course_id),
            branch_id: asUuidOrNull(values.course_id),
            year_id: asUuidOrNull(values.year_id),
            semester_id: asUuidOrNull(values.semester_id),
            github_url: values.github_url || null,
            linkedin_url: values.linkedin_url || null,
            portfolio_url: values.portfolio_url || null,
          })
          .eq('id', user.id)
          .select('id')
          .maybeSingle(),
      );
      if (updErr) throw updErr;
      if (!savedProfile) {
        throw new Error(
          'No profile row was updated. Your session-to-profile mapping or profile update permissions may be out of sync. Please sign out and sign in again; if this continues, contact support.',
        );
      }
      await refreshProfile();
      profileForm.reset(values);
      setSuccessMsg('Profile saved.');
      if (isOnboarding) {
        const from = (
          location.state as {
            from?: { pathname?: string; search?: string; hash?: string };
          } | null
        )?.from;
        const destination =
          from?.pathname?.startsWith('/') &&
          !from.pathname.startsWith('//') &&
          from.pathname !== '/profile'
            ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
            : '/home';
        navigate(destination, { replace: true });
      }
    } catch (err) {
      setError(getProfileSaveErrorMessage(err));
    }
  };

  const handleAvatarUpload = async (file: File | null) => {
    if (!file || !supabase || !user?.id) return;
    setAvatarUploading(true);
    setError(null);
    try {
      const uploaded = await uploadFileToBucket('profile-images', user.id, file);
      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          avatar_path: uploaded.path,
          avatar_url: uploaded.url,
        })
        .eq('id', user.id);
      if (updErr) throw updErr;
      await refreshProfile();
      setSuccessMsg('Profile photo updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload avatar');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleAddAchievement = async (values: z.infer<typeof achievementSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('achievements').insert({
        user_id: user.id,
        title: values.title,
        issuer_or_event: values.issuer_or_event,
        description: values.description || null,
        achieved_on: values.achieved_on || null,
        proof_url: values.proof_url || null,
      });
      if (insertErr) throw insertErr;
      achForm.reset();
      setAchModalOpen(false);
      await loadProfileData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save achievement');
    }
  };

  const handleUploadCertificate = async (values: z.infer<typeof certificateSchema>) => {
    if (!supabase || !user?.id) return;
    if (!certFile) {
      setError('Attach your certificate file (PDF or image).');
      return;
    }
    setError(null);
    try {
      const uploaded = await uploadFileToBucket('certificates', user.id, certFile);
      const { error: insertErr } = await supabase.from('certificates').insert({
        user_id: user.id,
        title: values.title,
        issuing_organization: values.issuing_organization,
        issued_on: values.issued_on || null,
        credential_id: values.credential_id || null,
        file_path: uploaded.path,
        file_url: uploaded.url,
      });
      if (insertErr) throw insertErr;
      certForm.reset();
      setCertFile(null);
      setCertModalOpen(false);
      await loadProfileData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload certificate');
    }
  };

  const handleSubmitVerification = async (values: z.infer<typeof verificationSchema>) => {
    if (!supabase || !user?.id) return;
    if (!proofFile) {
      setError('Upload an academic transcript, ID card, or credential proof.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    try {
      const uploaded = await uploadFileToBucket('verification-proofs', user.id, proofFile);
      const { error: insertErr } = await supabase.from('verification_requests').insert({
        user_id: user.id,
        requested_role: values.requested_role,
        proof_file_path: uploaded.path,
        proof_file_url: uploaded.url,
        notes: values.notes,
        status: 'pending',
      });
      if (insertErr) throw insertErr;
      verForm.reset();
      setProofFile(null);
      setSuccessMsg('Verification request submitted for admin review.');
      await loadProfileData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit verification request');
    }
  };

  const handleAdminReview = async (
    req: VerificationRequest,
    decision: 'approved' | 'rejected',
  ) => {
    if (!supabase || !user?.id) return;
    const reason = window.prompt('Enter a reason for this verification decision:');
    if (!reason?.trim()) return;
    setError(null);
    try {
      const { error: reviewError } = await supabase.rpc('admin_review_profile_verification', {
        p_request_id: req.id,
        p_decision: decision,
        p_reason: reason.trim(),
      });
      if (reviewError) throw reviewError;
      await loadProfileData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update verification status');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isOnboarding ? 'Complete your profile' : 'Profile'}
        description={
          isOnboarding
            ? 'Add your academic details to get started. You can add portfolio links and other details later.'
            : 'Manage your academic portfolio, achievements, certificates, and role verification.'
        }
      />

      {error && <NoticeBanner tone="error" message={error} />}
      {isOnboarding && referenceError && (
        <NoticeBanner
          tone="error"
          title="Academic details could not be loaded"
          message={`${referenceError}. Please try again before completing your profile.`}
        />
      )}
      {successMsg && <NoticeBanner tone="success" message={successMsg} />}

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        {!isOnboarding && (
          <TabsList>
            <TabsTrigger value="portfolio">Portfolio</TabsTrigger>
            <TabsTrigger value="achievements">Achievements</TabsTrigger>
            <TabsTrigger value="verification">Verification</TabsTrigger>
            {hasPermission('admin.academics.manage') && (
              <TabsTrigger value="academics">Academic Data</TabsTrigger>
            )}
          </TabsList>
        )}

        <TabsContent value="portfolio" className="space-y-6">
          <div
            className={
              isOnboarding ? 'grid grid-cols-1 gap-6' : 'grid grid-cols-1 lg:grid-cols-3 gap-6'
            }
          >
            {/* Avatar & Badges */}
            <div className={isOnboarding ? 'hidden' : 'space-y-6'}>
              <Card>
                <CardContent className="p-6 flex flex-col items-center text-center space-y-4">
                  <Avatar className="h-20 w-20">
                    {profile?.avatar_url && (
                      <AvatarImage src={profile.avatar_url} alt={profile.name} />
                    )}
                    <AvatarFallback className="text-lg">
                      {getInitials(profile?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-base font-semibold text-neutral-950">{profile?.name}</p>
                    <p className="text-xs text-neutral-500">
                      @{profile?.username} · {profile?.role}
                      {profile?.is_verified ? ' · Verified' : ''}
                    </p>
                    <p className="text-xs font-mono text-neutral-600 mt-1 tabular-nums">
                      {profile?.points ?? 0} points
                    </p>
                  </div>
                  <label className="w-full">
                    <span className="tactile-button inline-flex w-full items-center justify-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      {avatarUploading ? 'Uploading...' : 'Change profile photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={avatarUploading}
                      onChange={(e) => handleAvatarUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Earned Badges</CardTitle>
                </CardHeader>
                <CardContent>
                  {badges.length === 0 ? (
                    <p className="text-xs text-neutral-500">
                      No badges awarded yet. Contribute notes, quizzes, or projects to earn badges.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {badges.map((ub) => (
                        <div key={ub.id} className="border-b border-neutral-100 pb-2 last:border-0">
                          <p className="text-xs font-semibold text-neutral-950">
                            {ub.badges?.name}
                          </p>
                          <p className="text-xs text-neutral-500">{ub.badges?.description}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Edit Profile Form */}
            <Card className={isOnboarding ? '' : 'lg:col-span-2'}>
              <CardHeader>
                <CardTitle>{isOnboarding ? 'Your academic details' : 'Academic Portfolio Details'}</CardTitle>
                <CardDescription>
                  {isOnboarding
                    ? 'Your college and current course help us tailor your Backbench workspace.'
                    : 'Keep your college, branch, semester, and external portfolio links up to date.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={profileForm.handleSubmit(handleSaveProfile)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Full Name</Label>
                      <Input {...profileForm.register('name')} />
                      <FormFieldError message={profileForm.formState.errors.name?.message} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Username</Label>
                      <Input {...profileForm.register('username')} />
                      <FormFieldError message={profileForm.formState.errors.username?.message} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Headline</Label>
                    <Input
                      placeholder="3rd Year CSE · Systems & Distributed Computing"
                      {...profileForm.register('headline')}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Bio</Label>
                    <Textarea
                      placeholder="Interests, coursework focus, or mentorship topics..."
                      {...profileForm.register('bio')}
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Board / System</Label>
                        <NativeSelect
                          disabled={refLoading}
                          value={selectedBoardId || ''}
                          onChange={(e) => {
                            profileForm.setValue('board_id', e.target.value, { shouldDirty: true });
                            profileForm.setValue('college_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('course_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('year_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('semester_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                          }}
                        >
                          <option value="">{refLoading ? 'Loading boards...' : 'Select board'}</option>
                          {boards.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.code} — {b.name}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>

                      <div className="space-y-1.5">
                        <Label>College / Polytechnic</Label>
                        <SearchableCombobox
                          disabled={refLoading || (boards.length > 0 && !selectedBoardId)}
                          value={selectedCollegeId || ''}
                          onValueChange={(next) => {
                            profileForm.setValue('college_id', next, { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('course_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('year_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('semester_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                          }}
                          options={collegeOptions}
                          allowClear
                          clearLabel="Clear college"
                          placeholder={
                            refLoading
                              ? 'Loading colleges...'
                              : boards.length > 0 && !selectedBoardId
                                ? 'Select board first'
                                : 'Search college by name, city, district, or code...'
                          }
                          searchPlaceholder="Search institute..."
                        />
                        <FormFieldError message={profileForm.formState.errors.college_id?.message} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label>Course / Department</Label>
                        <SearchableCombobox
                          disabled={refLoading || !selectedCollegeId}
                          value={selectedCourseId || ''}
                          onValueChange={(next) => {
                            profileForm.setValue('course_id', next, { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('year_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('semester_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                          }}
                          options={courseOptions}
                          allowClear
                          clearLabel="Clear course"
                          placeholder={
                            selectedCollegeId ? 'Select offered course...' : 'Select college first'
                          }
                          searchPlaceholder="Search course..."
                        />
                        <FormFieldError message={profileForm.formState.errors.course_id?.message} />
                      </div>

                      <div className="space-y-1.5">
                        <Label>Academic Year</Label>
                        <NativeSelect
                          disabled={refLoading || !selectedCourseId}
                          value={selectedYearId || ''}
                          onChange={(e) => {
                            profileForm.setValue('year_id', e.target.value, { shouldDirty: true, shouldValidate: isOnboarding });
                            profileForm.setValue('semester_id', '', { shouldDirty: true, shouldValidate: isOnboarding });
                          }}
                        >
                          <option value="">
                            {selectedCourseId ? 'Select year' : 'Select course first'}
                          </option>
                          {diplomaYears.map((y) => (
                            <option key={y.id} value={y.id}>
                              {y.name}
                            </option>
                          ))}
                        </NativeSelect>
                        <FormFieldError message={profileForm.formState.errors.year_id?.message} />
                      </div>

                      <div className="space-y-1.5">
                        <Label>Semester</Label>
                        <NativeSelect
                          disabled={refLoading || !selectedYearId}
                          value={selectedSemesterId || ''}
                          onChange={(e) =>
                            profileForm.setValue('semester_id', e.target.value, {
                              shouldDirty: true,
                              shouldValidate: isOnboarding,
                            })
                          }
                        >
                          <option value="">
                            {selectedYearId ? 'Select semester' : 'Select year first'}
                          </option>
                          {filteredSemesters.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name || s.label}
                            </option>
                          ))}
                        </NativeSelect>
                        <FormFieldError message={profileForm.formState.errors.semester_id?.message} />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label>GitHub URL</Label>
                      <Input placeholder="https://github.com/..." {...profileForm.register('github_url')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>LinkedIn URL</Label>
                      <Input placeholder="https://linkedin.com/in/..." {...profileForm.register('linkedin_url')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Website / Portfolio</Label>
                      <Input placeholder="https://..." {...profileForm.register('portfolio_url')} />
                    </div>
                  </div>

                  <Button type="submit" disabled={profileForm.formState.isSubmitting}>
                    {profileForm.formState.isSubmitting
                      ? 'Saving...'
                      : isOnboarding
                        ? 'Complete profile and continue'
                        : 'Save changes'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {!isOnboarding && projects.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Your Published Projects</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {projects.map((p) => (
                  <div key={p.id} className="rounded-lg border border-neutral-200 p-4 space-y-1">
                    <p className="text-sm font-semibold text-neutral-950">{p.title}</p>
                    <p className="text-xs text-neutral-500">
                      {p.tagline} · {p.status.replace('_', ' ')}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {!isOnboarding && <TabsContent value="achievements" className="space-y-6">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Dialog open={achModalOpen} onOpenChange={setAchModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline">
                  <Plus className="h-4 w-4" />
                  Add achievement
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Record achievement</DialogTitle>
                  <DialogDescription>
                    Add hackathon wins, scholarships, or academic honors.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={achForm.handleSubmit(handleAddAchievement)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Title</Label>
                    <Input placeholder="1st Place — National Systems Hackathon" {...achForm.register('title')} />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Issuer / Event</Label>
                      <Input placeholder="ACM India" {...achForm.register('issuer_or_event')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date</Label>
                      <Input type="date" {...achForm.register('achieved_on')} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Proof URL (optional)</Label>
                    <Input placeholder="https://..." {...achForm.register('proof_url')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea placeholder="Context or team contribution..." {...achForm.register('description')} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setAchModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={achForm.formState.isSubmitting}>
                      Save achievement
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={certModalOpen} onOpenChange={setCertModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Upload certificate
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Upload certificate</DialogTitle>
                  <DialogDescription>
                    Stored securely in the Supabase certificates bucket.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={certForm.handleSubmit(handleUploadCertificate)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Certificate Title</Label>
                    <Input placeholder="Distributed Systems Specialization" {...certForm.register('title')} />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Issuing Organization</Label>
                      <Input placeholder="NPTEL / Coursera" {...certForm.register('issuing_organization')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Issued On</Label>
                      <Input type="date" {...certForm.register('issued_on')} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Credential ID (optional)</Label>
                    <Input placeholder="CERT-2026-8841" {...certForm.register('credential_id')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Certificate File (PDF / Image)</Label>
                    <Input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setCertModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={certForm.formState.isSubmitting}>
                      Upload certificate
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {loading ? (
            <ListSkeleton />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Achievements</CardTitle>
                </CardHeader>
                <CardContent>
                  {achievements.length === 0 ? (
                    <EmptyState
                      icon={Award}
                      title="No achievements added"
                      description="Document competitions, honors, and academic milestones."
                    />
                  ) : (
                    <div className="divide-y divide-neutral-100">
                      {achievements.map((a) => (
                        <div key={a.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                          <p className="text-sm font-medium text-neutral-950">{a.title}</p>
                          <p className="text-xs text-neutral-500">
                            {a.issuer_or_event}
                            {a.achieved_on ? ` · ${formatShortDate(a.achieved_on)}` : ''}
                          </p>
                          {a.description && (
                            <p className="text-xs text-neutral-600">{a.description}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Certificates</CardTitle>
                </CardHeader>
                <CardContent>
                  {certificates.length === 0 ? (
                    <EmptyState
                      icon={FileCheck}
                      title="No certificates uploaded"
                      description="Upload verified certificates to display on your portfolio."
                    />
                  ) : (
                    <div className="divide-y divide-neutral-100">
                      {certificates.map((c) => (
                        <div
                          key={c.id}
                          className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-neutral-950 truncate">
                              {c.title}
                            </p>
                            <p className="text-xs text-neutral-500">
                              {c.issuing_organization}
                              {c.issued_on ? ` · ${formatShortDate(c.issued_on)}` : ''}
                            </p>
                          </div>
                          {isSafeHttpUrl(c.file_url) && (
                            <Button size="sm" variant="outline" asChild>
                              <a href={c.file_url} target="_blank" rel="noopener noreferrer">
                                View
                              </a>
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>}

        {!isOnboarding && <TabsContent value="verification" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Request Role Verification</CardTitle>
                <CardDescription>
                  Apply for verified Topper or Mentor status by uploading academic or industry proof.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={verForm.handleSubmit(handleSubmitVerification)}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label>Requested Role</Label>
                    <NativeSelect {...verForm.register('requested_role')}>
                      <option value="topper">Topper / Academic Senior</option>
                      <option value="mentor">Mentor</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Supporting Context</Label>
                    <Textarea
                      placeholder="Summarize your CGPA rank, semester honors, or mentoring background..."
                      {...verForm.register('notes')}
                    />
                    <FormFieldError message={verForm.formState.errors.notes?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Proof Document (Private Bucket)</Label>
                    <Input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <Button type="submit" disabled={verForm.formState.isSubmitting}>
                    Submit verification request
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Your Verification History</CardTitle>
                <CardDescription>
                  Current account role: <span className="font-semibold text-neutral-950">{profile?.role}</span>
                </CardDescription>
              </CardHeader>
              <CardContent>
                {verifications.length === 0 ? (
                  <EmptyState
                    icon={ShieldCheck}
                    title="No verification requests"
                    description="Submit proof on the left to request Topper or Mentor verification."
                  />
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {verifications.map((v) => (
                      <div key={v.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-neutral-950">
                            Requested: {v.requested_role}
                          </span>
                          <span className="text-neutral-600 font-medium">
                            Status: {v.status}
                          </span>
                        </div>
                        {v.notes && <p className="text-xs text-neutral-500">{v.notes}</p>}
                        <p className="text-[11px] text-neutral-400">
                          Submitted {formatShortDate(v.created_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Admin Review Panel */}
          {hasPermission('admin.users.view') && (
            <Card>
              <CardHeader>
                <CardTitle>Admin Verification Queue</CardTitle>
                <CardDescription>
                  Approve or decline pending mentor and topper requests.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {adminQueue.length === 0 ? (
                  <p className="text-sm text-neutral-500">No pending verification requests.</p>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {adminQueue.map((req) => (
                      <div
                        key={req.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="text-sm font-medium text-neutral-950">
                            {req.profiles?.name || 'User'} (@{req.profiles?.username}) →{' '}
                            {req.requested_role}
                          </p>
                          <p className="text-xs text-neutral-500">{req.notes}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button size="sm" onClick={() => handleAdminReview(req, 'approved')}>
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAdminReview(req, 'rejected')}
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>}

        {!isOnboarding && hasPermission('admin.academics.manage') && (
          <TabsContent value="academics" className="space-y-6">
            <AdminAcademicManager />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
