import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Calendar,
  ExternalLink,
  Eye,
  EyeOff,
  Link2Off,
  Pencil,
  Plus,
  Trash2,
  Video,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { getEffectiveSessionStatus } from '@/src/lib/learningUtils';
import { supabase } from '@/src/lib/supabase';
import { formatShortDate, isSafeHttpUrl } from '@/src/lib/utils';
import { sessionSchema } from '@/src/lib/validators';
import type { Session } from '@/src/types/database';
import { LearnSubnav } from '@/src/components/learn/LearnSubnav';
import { PaginationBar } from '@/src/components/learn/PaginationBar';
import { ResponsiveFilterBar } from '@/src/components/learn/ResponsiveFilterBar';
import {
  EmptyState,
  FormFieldError,
  ListSkeleton,
  NoticeBanner,
  PageHeader,
} from '@/src/components/shared/Feedback';
import { SearchableCombobox } from '@/src/components/shared/SearchableCombobox';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input, Textarea } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NativeSelect } from '@/src/components/ui/select';

const PAGE_SIZE = 12;

const SESSION_TYPE_LABELS: Record<string, string> = {
  lecture: 'Live Lecture',
  live_session: 'Live Session',
  topper_session: 'Topper Session',
  mentor_session: 'Mentor Session',
  guidance_session: 'Guidance Session',
  mentorship: 'Mentorship',
};

const STATUS_LABELS: Record<string, string> = {
  upcoming: 'Upcoming',
  live: 'Live',
  completed: 'Completed',
};

export function SessionsPage() {
  const { user, profile, hasPermission } = useAuth();
  const {
    branches,
    diplomaYears,
    semesters,
    getSemestersForYear,
    getSubjectsForContext,
  } = useReferenceData();
  const isAdmin = hasPermission('admin.content.moderate');

  // Server-side filters
  const [search, setSearch] = useState('');
  const [sessionType, setSessionType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [branchId, setBranchId] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [page, setPage] = useState(1);

  const [sessions, setSessions] = useState<Session[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalYearId, setModalYearId] = useState('');
  const [editingSession, setEditingSession] = useState<Session | null>(null);

  const filterSemesters = useMemo(
    () => getSemestersForYear(yearFilter || null),
    [getSemestersForYear, yearFilter],
  );
  const filterSubjects = useMemo(
    () =>
      getSubjectsForContext({
        courseId: branchId || null,
        semesterId: semesterId || null,
      }),
    [branchId, getSubjectsForContext, semesterId],
  );

  const courseOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: `${b.code} — ${b.name}`,
        subtitle: b.category || undefined,
        keywords: `${b.code} ${b.name} ${b.category || ''}`,
      })),
    [branches],
  );
  const filterSubjectOptions = useMemo(
    () =>
      filterSubjects.map((s) => ({
        value: s.id,
        label: `${s.code} · ${s.name}`,
        keywords: `${s.code} ${s.name}`,
      })),
    [filterSubjects],
  );

  const loadSessions = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from('sessions')
        .select('*, subjects(*), branches(*), semesters(*), profiles(id, name, username, role, headline)', {
          count: 'exact',
        });

      if (!isAdmin) {
        query = query.eq('is_published', true);
      }
      if (sessionType) query = query.eq('session_type', sessionType);
      if (branchId) query = query.eq('branch_id', branchId);
      if (semesterId) {
        query = query.eq('semester_id', semesterId);
      } else if (yearFilter) {
        const yearSemIds = getSemestersForYear(yearFilter).map((s) => s.id);
        if (yearSemIds.length === 0) {
          setSessions([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
        query = query.in('semester_id', yearSemIds);
      }
      if (subjectId) query = query.eq('subject_id', subjectId);

      if (search.trim()) {
        const term = search.trim();
        query = query.or(
          `title.ilike.%${term}%,description.ilike.%${term}%,instructor_name.ilike.%${term}%`,
        );
      }

      query = query
        .order('session_date', { ascending: true, nullsFirst: false })
        .order('scheduled_at', { ascending: true });

      if (statusFilter) {
        // Status filter evaluates effective status using date/time window as well as explicit status
        const { data, error: qErr } = await query;
        if (qErr) throw qErr;
        const nowMs = Date.now();
        const filtered = ((data as Session[]) ?? []).filter(
          (sess) => getEffectiveSessionStatus(sess, nowMs) === statusFilter,
        );
        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (page > totalPages && total > 0) {
          setPage(totalPages);
          return;
        }
        const from = (page - 1) * PAGE_SIZE;
        setSessions(filtered.slice(from, from + PAGE_SIZE));
        setTotalCount(total);
      } else {
        const from = (page - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data, count, error: qErr } = await query.range(from, to);

        if (qErr) throw qErr;
        const total = count ?? 0;
        const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (page > totalPages && total > 0) {
          setPage(totalPages);
          return;
        }
        setSessions((data as Session[]) ?? []);
        setTotalCount(total);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load lectures & sessions');
    } finally {
      setLoading(false);
    }
  }, [
    branchId,
    getSemestersForYear,
    isAdmin,
    page,
    search,
    semesterId,
    sessionType,
    statusFilter,
    subjectId,
    yearFilter,
  ]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const form = useForm<z.infer<typeof sessionSchema>>({
    resolver: zodResolver(sessionSchema) as never,
    defaultValues: {
      session_type: 'lecture',
      status: 'upcoming',
      is_published: true,
      instructor_name: profile?.name || '',
    },
  });

  const modalBranchId = form.watch('branch_id') || '';
  const modalSemesterId = form.watch('semester_id') || '';

  const modalSemesters = useMemo(
    () => getSemestersForYear(modalYearId || null),
    [getSemestersForYear, modalYearId],
  );
  const modalSubjects = useMemo(
    () =>
      getSubjectsForContext({
        courseId: modalBranchId || null,
        semesterId: modalSemesterId || null,
      }),
    [getSubjectsForContext, modalBranchId, modalSemesterId],
  );
  const modalSubjectOptions = useMemo(
    () =>
      modalSubjects.map((s) => ({
        value: s.id,
        label: `${s.code} · ${s.name}`,
        keywords: `${s.code} ${s.name}`,
      })),
    [modalSubjects],
  );

  const openCreateModal = () => {
    setEditingSession(null);
    setModalYearId('');
    form.reset({
      title: '',
      description: '',
      instructor_name: profile?.name || '',
      session_type: 'lecture',
      branch_id: '',
      semester_id: '',
      subject_id: '',
      session_date: new Date().toISOString().slice(0, 10),
      start_time: '18:00',
      end_time: '19:00',
      meeting_url: '',
      google_classroom_url: '',
      status: 'upcoming',
      is_published: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (sess: Session) => {
    setEditingSession(sess);
    const inferredYear =
      semesters.find((s) => s.id === (sess.semester_id || ''))?.year_id || '';
    setModalYearId(inferredYear);
    form.reset({
      title: sess.title,
      description: sess.description || '',
      instructor_name: sess.instructor_name || sess.profiles?.name || '',
      session_type: sess.session_type,
      branch_id: sess.branch_id || '',
      semester_id: sess.semester_id || '',
      subject_id: sess.subject_id || '',
      session_date: sess.session_date || sess.scheduled_at.slice(0, 10),
      start_time: sess.start_time?.slice(0, 5) || '18:00',
      end_time: sess.end_time?.slice(0, 5) || '19:00',
      meeting_url: sess.meeting_url || '',
      google_classroom_url: sess.google_classroom_url || '',
      status: sess.status === 'recorded' ? 'completed' : sess.status,
      is_published: sess.is_published,
    });
    setModalOpen(true);
  };

  const handleSaveSession = async (values: z.infer<typeof sessionSchema>) => {
    if (!supabase || !user?.id || !isAdmin) return;
    setError(null);
    setSuccess(null);

    try {
      const startIso = new Date(`${values.session_date}T${values.start_time}:00`).toISOString();
      const [sh, sm] = values.start_time.split(':').map(Number);
      const [eh, em] = values.end_time.split(':').map(Number);
      const durationMinutes = Math.max(15, eh * 60 + em - (sh * 60 + sm));

      const payload = {
        title: values.title,
        description: values.description || null,
        instructor_name: values.instructor_name,
        session_type: values.session_type,
        branch_id: values.branch_id || null,
        semester_id: values.semester_id || null,
        subject_id: values.subject_id || null,
        session_date: values.session_date,
        start_time: values.start_time,
        end_time: values.end_time,
        scheduled_at: startIso,
        duration_minutes: durationMinutes,
        meeting_url: values.meeting_url || null,
        google_classroom_url: values.google_classroom_url || null,
        status: values.status,
        is_published: values.is_published,
      };

      if (editingSession) {
        const { error: updErr } = await supabase
          .from('sessions')
          .update(payload)
          .eq('id', editingSession.id);
        if (updErr) throw updErr;
        setSuccess('Session updated.');
      } else {
        const { error: insErr } = await supabase.from('sessions').insert({
          ...payload,
          host_id: user.id,
        });
        if (insErr) throw insErr;
        setSuccess('Session created.');
      }

      setModalOpen(false);
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save session');
    }
  };

  const handleTogglePublish = async (sess: Session) => {
    if (!supabase || !isAdmin) return;
    setError(null);
    try {
      const { error: updErr } = await supabase
        .from('sessions')
        .update({ is_published: !sess.is_published })
        .eq('id', sess.id);
      if (updErr) throw updErr;
      setSuccess(sess.is_published ? 'Session unpublished.' : 'Session published.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update publication status');
    }
  };

  const handleRemoveMeetingLink = async (sess: Session) => {
    if (!supabase || !isAdmin) return;
    setError(null);
    try {
      const { error: updErr } = await supabase
        .from('sessions')
        .update({ meeting_url: null, status: 'completed' })
        .eq('id', sess.id);
      if (updErr) throw updErr;
      setSuccess('External Google Meet link removed and session marked completed.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove meeting link');
    }
  };

  const handleDeleteSession = async (id: string) => {
    if (!supabase || !isAdmin) return;
    setError(null);
    try {
      const { error: delErr } = await supabase.from('sessions').delete().eq('id', id);
      if (delErr) throw delErr;
      setSuccess('Session deleted.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete session');
    }
  };

  const activeFilterCount = [
    sessionType,
    statusFilter,
    branchId,
    yearFilter,
    semesterId,
    subjectId,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setSessionType('');
    setStatusFilter('');
    setBranchId('');
    setYearFilter('');
    setSemesterId('');
    setSubjectId('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lectures & Sessions"
        description="Live lectures, topper sessions, mentor sessions, and guidance calls hosted via external Google Meet and Classroom links."
        action={
          isAdmin ? (
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Create session
            </Button>
          ) : undefined
        }
      />

      <LearnSubnav />

      {error && <NoticeBanner tone="error" message={error} />}
      {success && <NoticeBanner tone="success" message={success} />}

      <ResponsiveFilterBar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search sessions by title, topic, or instructor..."
        activeFilterCount={activeFilterCount}
        onReset={resetFilters}
      >
        <NativeSelect
          value={sessionType}
          onChange={(e) => {
            setSessionType(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Session Types</option>
          <option value="lecture">Live Lectures</option>
          <option value="topper_session">Topper Sessions</option>
          <option value="mentor_session">Mentor Sessions</option>
          <option value="guidance_session">Guidance Sessions</option>
        </NativeSelect>

        <NativeSelect
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All States</option>
          <option value="upcoming">Upcoming</option>
          <option value="live">Live</option>
          <option value="completed">Completed</option>
        </NativeSelect>

        <SearchableCombobox
          value={branchId}
          onValueChange={(val) => {
            setBranchId(val);
            setSubjectId('');
            setPage(1);
          }}
          options={courseOptions}
          placeholder="All Courses / Branches"
          searchPlaceholder="Search course..."
          allowClear
          clearLabel="All Courses"
        />

        <NativeSelect
          value={yearFilter}
          onChange={(e) => {
            setYearFilter(e.target.value);
            setSemesterId('');
            setSubjectId('');
            setPage(1);
          }}
        >
          <option value="">All Years</option>
          {diplomaYears.map((y) => (
            <option key={y.id} value={y.id}>
              {y.name}
            </option>
          ))}
        </NativeSelect>

        <NativeSelect
          value={semesterId}
          onChange={(e) => {
            setSemesterId(e.target.value);
            setSubjectId('');
            setPage(1);
          }}
        >
          <option value="">All Semesters</option>
          {filterSemesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name || s.label}
            </option>
          ))}
        </NativeSelect>

        <SearchableCombobox
          value={subjectId}
          onValueChange={(val) => {
            setSubjectId(val);
            setPage(1);
          }}
          options={filterSubjectOptions}
          placeholder="All Subjects"
          searchPlaceholder="Search subject..."
          emptyMessage="No subjects added for this filter yet."
          allowClear
          clearLabel="All Subjects"
          className="sm:col-span-2 md:col-span-3"
        />
      </ResponsiveFilterBar>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={Video}
          title="No sessions scheduled"
          description="Upcoming live lectures, topper sessions, and mentor guidance calls will appear here."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sessions.map((sess) => {
              const effectiveStatus = getEffectiveSessionStatus(sess);
              const displayDate = sess.session_date || sess.scheduled_at;
              const timeRange =
                sess.start_time && sess.end_time
                  ? `${sess.start_time.slice(0, 5)} – ${sess.end_time.slice(0, 5)}`
                  : `${sess.duration_minutes} min`;

              return (
                <Card key={sess.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <CardTitle>{sess.title}</CardTitle>
                        <CardDescription>
                          {SESSION_TYPE_LABELS[sess.session_type] || sess.session_type} ·{' '}
                          {sess.instructor_name || sess.profiles?.name || 'Instructor'}
                          {!sess.is_published ? ' · Unpublished' : ''}
                        </CardDescription>
                      </div>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide shrink-0 ${
                          effectiveStatus === 'live'
                            ? 'border-neutral-950 bg-neutral-950 text-white'
                            : effectiveStatus === 'upcoming'
                              ? 'border-neutral-300 bg-white text-neutral-900'
                              : 'border-neutral-200 bg-neutral-100 text-neutral-600'
                        }`}
                      >
                        {STATUS_LABELS[effectiveStatus] || effectiveStatus}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    {sess.description && (
                      <p className="text-sm text-neutral-600">{sess.description}</p>
                    )}

                    <div className="text-xs text-neutral-500 space-y-1">
                      <p className="flex items-center gap-1.5 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-neutral-400" />
                        <span>
                          {formatShortDate(displayDate)} · {timeRange}
                        </span>
                      </p>
                      <p>
                        {[
                          sess.subjects ? `${sess.subjects.code} · ${sess.subjects.name}` : null,
                          sess.branches?.code,
                          sess.semesters?.name || sess.semesters?.label,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Open to all courses'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
                      <div className="flex flex-wrap items-center gap-2">
                        {isSafeHttpUrl(sess.meeting_url) && effectiveStatus !== 'completed' && (
                          <Button size="sm" asChild>
                            <a href={sess.meeting_url!} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="h-3.5 w-3.5" />
                              Google Meet
                            </a>
                          </Button>
                        )}
                        {isSafeHttpUrl(sess.google_classroom_url) && (
                          <Button size="sm" variant="outline" asChild>
                            <a
                              href={sess.google_classroom_url!}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Classroom
                            </a>
                          </Button>
                        )}
                        {(!isSafeHttpUrl(sess.meeting_url) || effectiveStatus === 'completed') &&
                          !isSafeHttpUrl(sess.google_classroom_url) && (
                            <span className="text-xs text-neutral-400">
                              {effectiveStatus === 'completed'
                                ? 'Session ended'
                                : 'Link added before start'}
                            </span>
                          )}
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(sess)}
                            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title={sess.is_published ? 'Unpublish' : 'Publish'}
                          >
                            {sess.is_published ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {sess.meeting_url && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMeetingLink(sess)}
                              className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                              title="Remove meeting link & mark completed"
                            >
                              <Link2Off className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(sess)}
                            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title="Edit session"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(sess.id)}
                            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title="Delete session"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <PaginationBar
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Admin Create / Edit Session Dialog */}
      {isAdmin && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingSession ? 'Edit session' : 'Create session'}</DialogTitle>
              <DialogDescription>
                Schedule a lecture, topper, mentor, or guidance session using Google Meet or Classroom links.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(handleSaveSession)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input placeholder="DBMS Normalization & Indexing Deep Dive" {...form.register('title')} />
                <FormFieldError message={form.formState.errors.title?.message} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Session Type</Label>
                  <NativeSelect {...form.register('session_type')}>
                    <option value="lecture">Live Lecture</option>
                    <option value="topper_session">Topper Session</option>
                    <option value="mentor_session">Mentor Session</option>
                    <option value="guidance_session">Guidance Session</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Instructor</Label>
                  <Input placeholder="Dr. Kavita Rao / Senior Topper" {...form.register('instructor_name')} />
                  <FormFieldError message={form.formState.errors.instructor_name?.message} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>Course / Branch</Label>
                  <SearchableCombobox
                    value={modalBranchId}
                    onValueChange={(val) => {
                      form.setValue('branch_id', val);
                      form.setValue('subject_id', '');
                    }}
                    options={courseOptions}
                    placeholder="All Courses"
                    searchPlaceholder="Search course..."
                    allowClear
                    clearLabel="All Courses"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Academic Year</Label>
                  <NativeSelect
                    value={modalYearId}
                    onChange={(e) => {
                      setModalYearId(e.target.value);
                      form.setValue('semester_id', '');
                      form.setValue('subject_id', '');
                    }}
                  >
                    <option value="">All Years</option>
                    {diplomaYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Semester</Label>
                  <NativeSelect
                    value={modalSemesterId}
                    onChange={(e) => {
                      form.setValue('semester_id', e.target.value);
                      form.setValue('subject_id', '');
                    }}
                  >
                    <option value="">All Semesters</option>
                    {modalSemesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name || s.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Subject (optional)</Label>
                <SearchableCombobox
                  value={form.watch('subject_id') || ''}
                  onValueChange={(val) => form.setValue('subject_id', val)}
                  options={modalSubjectOptions}
                  placeholder="General / All Subjects"
                  searchPlaceholder="Search subject..."
                  emptyMessage="No subjects added for this selection yet."
                  allowClear
                  clearLabel="General"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Date</Label>
                  <Input type="date" {...form.register('session_date')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Start Time</Label>
                  <Input type="time" {...form.register('start_time')} />
                </div>
                <div className="space-y-1.5">
                  <Label>End Time</Label>
                  <Input type="time" {...form.register('end_time')} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Google Meet URL</Label>
                  <Input placeholder="https://meet.google.com/..." {...form.register('meeting_url')} />
                  <FormFieldError message={form.formState.errors.meeting_url?.message} />
                </div>
                <div className="space-y-1.5">
                  <Label>Google Classroom URL</Label>
                  <Input
                    placeholder="https://classroom.google.com/..."
                    {...form.register('google_classroom_url')}
                  />
                  <FormFieldError message={form.formState.errors.google_classroom_url?.message} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-center">
                <div className="space-y-1.5">
                  <Label>State</Label>
                  <NativeSelect {...form.register('status')}>
                    <option value="upcoming">Upcoming</option>
                    <option value="live">Live</option>
                    <option value="completed">Completed</option>
                  </NativeSelect>
                </div>
                <label className="flex items-center gap-2 text-xs text-neutral-700 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    {...form.register('is_published')}
                    className="rounded border-neutral-300"
                  />
                  Publish to students
                </label>
              </div>

              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea placeholder="Session agenda and topics..." {...form.register('description')} />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? 'Saving...' : 'Save session'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
