import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, ExternalLink, HelpCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase } from '@/src/lib/supabase';
import { isSafeHttpUrl } from '@/src/lib/utils';
import { importantQuestionSchema } from '@/src/lib/validators';
import type { ExamImportance, ImportantQuestion } from '@/src/types/database';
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
import { Card, CardContent } from '@/src/components/ui/card';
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

const IMPORTANCE_LABELS: Record<ExamImportance, string> = {
  essential: 'Essential',
  high: 'High Importance',
  moderate: 'Moderate',
};

export function ImportantQuestionsPage() {
  const { user, profile, hasPermission } = useAuth();
  const {
    branches,
    diplomaYears,
    subjects,
    getSemestersForYear,
    getSubjectsForContext,
  } = useReferenceData();

  const isAdmin = hasPermission('admin.content.moderate');
  const isVerifiedEducator =
    isAdmin ||
    ((profile?.role === 'topper' || profile?.role === 'mentor') && Boolean(profile?.is_verified));

  // Server-side filters
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [importanceFilter, setImportanceFilter] = useState('');
  const [moderationView, setModerationView] = useState<'approved' | 'pending'>('approved');
  const [page, setPage] = useState(1);

  const [questions, setQuestions] = useState<ImportantQuestion[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ImportantQuestion | null>(null);

  const filterSemesters = useMemo(
    () => getSemestersForYear(yearFilter || null),
    [getSemestersForYear, yearFilter],
  );
  const filterSubjects = useMemo(() => {
    const base = getSubjectsForContext({
      courseId: branchId || null,
      semesterId: semesterId || null,
    });
    if (!semesterId && yearFilter) {
      const yearSemSet = new Set(filterSemesters.map((s) => s.id));
      return base.filter((s) => !s.semester_id || yearSemSet.has(s.semester_id));
    }
    return base;
  }, [branchId, filterSemesters, getSubjectsForContext, semesterId, yearFilter]);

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
  const allSubjectOptions = useMemo(
    () =>
      subjects.map((s) => ({
        value: s.id,
        label: `${s.code} · ${s.name}`,
        keywords: `${s.code} ${s.name}`,
      })),
    [subjects],
  );

  const loadQuestions = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from('important_questions')
        .select('*, subjects(*), profiles!important_questions_added_by_fkey(id, name, username, role, is_verified)', {
          count: 'exact',
        });

      if (moderationView === 'pending') {
        query = query.eq('is_approved', false);
      } else {
        query = query.eq('is_approved', true);
      }

      if (subjectId) {
        query = query.eq('subject_id', subjectId);
      } else if (branchId || yearFilter || semesterId) {
        const matchedIds = filterSubjects.map((s) => s.id);
        if (matchedIds.length === 0) {
          setQuestions([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
        query = query.in('subject_id', matchedIds);
      }
      if (unitFilter) query = query.eq('unit_number', Number(unitFilter));
      if (difficultyFilter) query = query.eq('difficulty', difficultyFilter);
      if (importanceFilter) query = query.eq('exam_importance', importanceFilter);
      if (search.trim()) {
        query = query.ilike('question_text', `%${search.trim()}%`);
      }

      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error: qErr } = await query
        .order('marks_weightage', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (qErr) throw qErr;
      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (page > totalPages && total > 0) {
        setPage(totalPages);
        return;
      }

      setQuestions((data as ImportantQuestion[]) ?? []);
      setTotalCount(total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load important questions');
    } finally {
      setLoading(false);
    }
  }, [
    branchId,
    difficultyFilter,
    filterSubjects,
    importanceFilter,
    moderationView,
    page,
    search,
    semesterId,
    subjectId,
    unitFilter,
    yearFilter,
  ]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const form = useForm<z.infer<typeof importantQuestionSchema>>({
    resolver: zodResolver(importantQuestionSchema) as never,
    defaultValues: {
      unit_number: 1,
      marks_weightage: 10,
      difficulty: 'medium',
      exam_importance: 'high',
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    form.reset({
      subject_id: '',
      unit_number: 1,
      question_text: '',
      marks_weightage: 10,
      difficulty: 'medium',
      exam_importance: isAdmin ? 'high' : 'moderate',
      solution_notes: '',
      reference_url: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (item: ImportantQuestion) => {
    setEditingItem(item);
    form.reset({
      subject_id: item.subject_id || '',
      unit_number: item.unit_number || 1,
      question_text: item.question_text,
      marks_weightage: item.marks_weightage,
      difficulty: item.difficulty,
      exam_importance: item.exam_importance,
      solution_notes: item.solution_notes || '',
      reference_url: item.reference_url || '',
    });
    setModalOpen(true);
  };

  const canModerateTarget = (item: ImportantQuestion) =>
    isAdmin || (isVerifiedEducator && item.added_by !== user?.id);

  const handleSave = async (values: z.infer<typeof importantQuestionSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    setSuccess(null);

    try {
      const canSetImportance = editingItem ? canModerateTarget(editingItem) : isAdmin;

      const basePayload = {
        subject_id: values.subject_id,
        unit_number: values.unit_number,
        question_text: values.question_text,
        marks_weightage: values.marks_weightage,
        difficulty: values.difficulty,
        exam_importance: canSetImportance
          ? values.exam_importance
          : editingItem?.exam_importance || 'moderate',
        solution_notes: values.solution_notes || null,
        reference_url: values.reference_url || null,
      };

      if (editingItem) {
        const updatePayload =
          isAdmin
            ? basePayload
            : isVerifiedEducator && editingItem.added_by !== user.id
              ? {
                  ...basePayload,
                  is_approved: editingItem.is_approved,
                  approved_by: editingItem.is_approved
                    ? editingItem.approved_by || user.id
                    : null,
                }
              : {
                  ...basePayload,
                  is_approved: false,
                  approved_by: null,
                };

        const { error: updErr } = await supabase
          .from('important_questions')
          .update(updatePayload)
          .eq('id', editingItem.id);
        if (updErr) throw updErr;
        setSuccess('Important question updated.');
      } else {
        // Non-admins cannot self-approve per database RLS (005_learning_hub_audit_and_dte_schema.sql)
        const { error: insErr } = await supabase.from('important_questions').insert({
          ...basePayload,
          added_by: user.id,
          is_approved: isAdmin,
          approved_by: isAdmin ? user.id : null,
        });
        if (insErr) throw insErr;
        setSuccess(
          isAdmin
            ? 'Important question published.'
            : 'Question submitted for peer or admin approval.',
        );
      }

      setModalOpen(false);
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save question');
    }
  };

  const handleApprove = async (item: ImportantQuestion) => {
    if (!supabase || !user?.id || !canModerateTarget(item)) return;
    setError(null);
    try {
      const { error: updErr } = await supabase
        .from('important_questions')
        .update({ is_approved: true, approved_by: user.id })
        .eq('id', item.id);
      if (updErr) throw updErr;
      setSuccess('Question approved and marked officially important.');
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve question');
    }
  };

  const handleDelete = async (id: string) => {
    if (!supabase) return;
    setError(null);
    try {
      const { error: delErr } = await supabase.from('important_questions').delete().eq('id', id);
      if (delErr) throw delErr;
      setSuccess('Question removed.');
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete question');
    }
  };

  const activeFilterCount = [
    branchId,
    yearFilter,
    semesterId,
    subjectId,
    unitFilter,
    difficultyFilter,
    importanceFilter,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setBranchId('');
    setYearFilter('');
    setSemesterId('');
    setSubjectId('');
    setUnitFilter('');
    setDifficultyFilter('');
    setImportanceFilter('');
    setPage(1);
  };

  const modalCanEditImportance = editingItem ? canModerateTarget(editingItem) : isAdmin;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Important Questions"
        description="High-weightage exam questions vetted by admins, verified toppers, and verified mentors (peer/admin moderation enforced)."
        action={
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            {isAdmin ? 'Add important question' : 'Suggest question'}
          </Button>
        }
      />

      <LearnSubnav />

      {error && <NoticeBanner tone="error" message={error} />}
      {success && <NoticeBanner tone="success" message={success} />}

      {/* Moderation Switch: Approved vs Pending Review */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setModerationView('approved');
            setPage(1);
          }}
          className={`tactile-button rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
            moderationView === 'approved'
              ? 'border-neutral-900 bg-neutral-900 text-white'
              : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          Officially Approved
        </button>
        <button
          type="button"
          onClick={() => {
            setModerationView('pending');
            setPage(1);
          }}
          className={`tactile-button rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
            moderationView === 'pending'
              ? 'border-neutral-900 bg-neutral-900 text-white'
              : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          {isVerifiedEducator ? 'Pending Moderation' : 'My Pending Suggestions'}
        </button>
      </div>

      <ResponsiveFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search important questions..."
        activeFilterCount={activeFilterCount}
        onReset={resetFilters}
      >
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
        />

        <NativeSelect
          value={unitFilter}
          onChange={(e) => {
            setUnitFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Units</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((u) => (
            <option key={u} value={u}>
              Unit {u}
            </option>
          ))}
        </NativeSelect>

        <NativeSelect
          value={difficultyFilter}
          onChange={(e) => {
            setDifficultyFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </NativeSelect>

        <NativeSelect
          value={importanceFilter}
          onChange={(e) => {
            setImportanceFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Importance Levels</option>
          <option value="essential">Essential</option>
          <option value="high">High Importance</option>
          <option value="moderate">Moderate</option>
        </NativeSelect>
      </ResponsiveFilterBar>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : questions.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title={
            moderationView === 'pending'
              ? 'No questions pending moderation'
              : 'No important questions approved yet'
          }
          description={
            isVerifiedEducator
              ? 'Suggest or peer-approve high-weightage exam questions for students.'
              : 'Approved questions from admins, verified toppers, and verified mentors will appear here.'
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="space-y-3">
            {questions.map((item) => {
              const isOwner = item.added_by === user?.id;
              const canApproveThis = !item.is_approved && canModerateTarget(item);
              const canEditThis =
                isAdmin || (isVerifiedEducator && !isOwner) || (isOwner && !item.is_approved);

              return (
                <Card key={item.id}>
                  <CardContent className="p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                      <span>
                        {item.subjects ? `${item.subjects.code} · ${item.subjects.name}` : 'Subject'} ·
                        Unit <span className="tabular-nums">{item.unit_number ?? '—'}</span> ·{' '}
                        {item.difficulty}
                      </span>

                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-neutral-950">
                          {item.is_approved
                            ? IMPORTANCE_LABELS[item.exam_importance]
                            : 'Pending Approval'}
                        </span>
                        <span className="font-mono text-neutral-700 tabular-nums">
                          {item.marks_weightage} marks
                        </span>
                      </div>
                    </div>

                    <p className="text-sm font-medium text-neutral-950 leading-relaxed">
                      {item.question_text}
                    </p>

                    {item.solution_notes && (
                      <p className="text-sm text-neutral-600 pt-2 border-t border-neutral-100">
                        {item.solution_notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                      <span className="text-xs text-neutral-500">
                        Submitted by {item.profiles?.name || 'Educator'} (
                        {item.profiles?.role || 'student'})
                        {!item.is_approved && isOwner && isVerifiedEducator && !isAdmin
                          ? ' · Requires peer or admin approval'
                          : ''}
                      </span>

                      <div className="flex items-center gap-2">
                        {isSafeHttpUrl(item.reference_url) && (
                          <Button size="sm" variant="outline" asChild>
                            <a
                              href={item.reference_url!}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Reference
                            </a>
                          </Button>
                        )}
                        {canApproveThis && (
                          <Button size="sm" onClick={() => handleApprove(item)}>
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                        )}
                        {canEditThis && (
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title="Edit question"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {(isAdmin || isOwner) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title="Delete question"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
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

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingItem
                ? 'Edit important question'
                : isAdmin
                  ? 'Add important question'
                  : 'Suggest important question'}
            </DialogTitle>
            <DialogDescription>
              {isAdmin
                ? 'Admins can publish officially important questions directly.'
                : 'Submissions enter pending moderation until approved by an admin or another verified topper/mentor.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(handleSave)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Subject</Label>
                <SearchableCombobox
                  value={form.watch('subject_id') || ''}
                  onValueChange={(val) =>
                    form.setValue('subject_id', val, { shouldValidate: true })
                  }
                  options={allSubjectOptions}
                  placeholder={
                    subjects.length === 0 ? 'No subjects configured yet' : 'Select subject'
                  }
                  searchPlaceholder="Search subject..."
                  emptyMessage="No subjects added yet. Add subjects in Profile -> Academic Data."
                />
                <FormFieldError message={form.formState.errors.subject_id?.message} />
              </div>
              <div className="space-y-1.5">
                <Label>Unit</Label>
                <Input type="number" min={1} max={10} {...form.register('unit_number')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Question</Label>
              <Textarea
                placeholder="Derive Master Theorem cases and solve T(n) = 2T(n/2) + n log n..."
                {...form.register('question_text')}
              />
              <FormFieldError message={form.formState.errors.question_text?.message} />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Marks</Label>
                <Input type="number" min={1} max={100} {...form.register('marks_weightage')} />
              </div>
              <div className="space-y-1.5">
                <Label>Difficulty</Label>
                <NativeSelect {...form.register('difficulty')}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>Exam Importance</Label>
                <NativeSelect
                  disabled={!modalCanEditImportance}
                  {...form.register('exam_importance')}
                >
                  <option value="essential">Essential</option>
                  <option value="high">High</option>
                  <option value="moderate">Moderate</option>
                </NativeSelect>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Explanation / Solution Notes (optional)</Label>
              <Textarea
                placeholder="Key steps, formulas, or textbook chapter..."
                {...form.register('solution_notes')}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Reference URL (optional)</Label>
              <Input
                placeholder="https://..."
                {...form.register('reference_url')}
              />
              <FormFieldError message={form.formState.errors.reference_url?.message} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Saving...' : 'Save question'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
