import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase } from '@/src/lib/supabase';
import { repeatedQuestionSchema } from '@/src/lib/validators';
import type { RepeatedPriority, RepeatedQuestion } from '@/src/types/database';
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

const PRIORITY_LABELS: Record<RepeatedPriority, string> = {
  extremely_repeated: 'Extremely Repeated',
  frequently_asked: 'Frequently Asked',
  recently_asked: 'Recently Asked',
};

export function RepeatedQuestionsPage() {
  const { user, profile, hasPermission } = useAuth();
  const {
    branches,
    diplomaYears,
    subjects,
    getSemestersForYear,
    getSubjectsForContext,
  } = useReferenceData();
  const isAdmin = hasPermission('admin.content.moderate');

  // Server-side filters
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [examTypeFilter, setExamTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [questions, setQuestions] = useState<RepeatedQuestion[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RepeatedQuestion | null>(null);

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

  const loadRepeatedQuestions = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from('repeated_questions')
        .select('*, subjects(*)', { count: 'exact' });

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
      if (priorityFilter) query = query.eq('priority', priorityFilter);
      if (examTypeFilter) query = query.eq('exam_type', examTypeFilter);
      if (search.trim()) {
        query = query.ilike('question_text', `%${search.trim()}%`);
      }

      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error: qErr } = await query
        .order('frequency_count', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (qErr) throw qErr;
      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (page > totalPages && total > 0) {
        setPage(totalPages);
        return;
      }

      setQuestions((data as RepeatedQuestion[]) ?? []);
      setTotalCount(total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load repeated questions');
    } finally {
      setLoading(false);
    }
  }, [
    branchId,
    examTypeFilter,
    filterSubjects,
    page,
    priorityFilter,
    search,
    semesterId,
    subjectId,
    unitFilter,
    yearFilter,
  ]);

  useEffect(() => {
    void loadRepeatedQuestions();
  }, [loadRepeatedQuestions]);

  const form = useForm<z.infer<typeof repeatedQuestionSchema>>({
    resolver: zodResolver(repeatedQuestionSchema) as never,
    defaultValues: {
      unit_number: 1,
      frequency_count: 2,
      exam_type: 'previous_year',
      priority: 'frequently_asked',
    },
  });

  const openCreateModal = () => {
    setEditingItem(null);
    form.reset({
      subject_id: '',
      unit_number: 1,
      question_text: '',
      answer_summary: '',
      frequency_count: 2,
      years_asked: '',
      exam_type: 'previous_year',
      priority: 'frequently_asked',
    });
    setModalOpen(true);
  };

  const openEditModal = (item: RepeatedQuestion) => {
    setEditingItem(item);
    form.reset({
      subject_id: item.subject_id || '',
      unit_number: item.unit_number || 1,
      question_text: item.question_text,
      answer_summary: item.answer_summary || '',
      frequency_count: item.frequency_count,
      years_asked: item.years_asked.join(', '),
      exam_type: item.exam_type,
      priority: item.priority,
    });
    setModalOpen(true);
  };

  const handleSave = async (values: z.infer<typeof repeatedQuestionSchema>) => {
    if (!supabase || !user?.id || !isAdmin) return;
    setError(null);
    setSuccess(null);
    try {
      const years = values.years_asked
        .split(',')
        .map((y) => y.trim())
        .filter(Boolean);

      const payload = {
        subject_id: values.subject_id,
        unit_number: values.unit_number,
        question_text: values.question_text,
        answer_summary: values.answer_summary || null,
        frequency_count: values.frequency_count,
        years_asked: years,
        exam_type: values.exam_type,
        priority: values.priority,
      };

      if (editingItem) {
        const { error: updErr } = await supabase
          .from('repeated_questions')
          .update(payload)
          .eq('id', editingItem.id);
        if (updErr) throw updErr;
        setSuccess('Repeated question updated.');
      } else {
        const { error: insErr } = await supabase.from('repeated_questions').insert({
          ...payload,
          added_by: user.id,
        });
        if (insErr) throw insErr;
        setSuccess('Repeated question curated.');
      }

      setModalOpen(false);
      await loadRepeatedQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save repeated question');
    }
  };

  const handleDelete = async (id: string) => {
    if (!supabase || !isAdmin) return;
    setError(null);
    try {
      const { error: delErr } = await supabase.from('repeated_questions').delete().eq('id', id);
      if (delErr) throw delErr;
      setSuccess('Repeated question deleted.');
      await loadRepeatedQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete repeated question');
    }
  };

  const activeFilterCount = [
    branchId,
    yearFilter,
    semesterId,
    subjectId,
    unitFilter,
    priorityFilter,
    examTypeFilter,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setBranchId('');
    setYearFilter('');
    setSemesterId('');
    setSubjectId('');
    setUnitFilter('');
    setPriorityFilter('');
    setExamTypeFilter('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Repeated Questions"
        description="Admin-curated exam questions tracked by number of appearances, exam years, and repetition priority."
        action={
          isAdmin ? (
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add repeated question
            </Button>
          ) : undefined
        }
      />

      <LearnSubnav />

      {error && <NoticeBanner tone="error" message={error} />}
      {success && <NoticeBanner tone="success" message={success} />}

      <ResponsiveFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search repeated exam questions..."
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
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Priorities</option>
          <option value="extremely_repeated">Extremely Repeated</option>
          <option value="frequently_asked">Frequently Asked</option>
          <option value="recently_asked">Recently Asked</option>
        </NativeSelect>

        <NativeSelect
          value={examTypeFilter}
          onChange={(e) => {
            setExamTypeFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Exam Types</option>
          <option value="previous_year">Previous Year</option>
          <option value="endterm">Endterm</option>
          <option value="midterm">Midterm</option>
          <option value="model_paper">Model Paper</option>
        </NativeSelect>
      </ResponsiveFilterBar>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : questions.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No repeated questions curated yet"
          description="Admin-curated questions with verified appearance counts and years will appear here."
        />
      ) : (
        <div className="space-y-4">
          <div className="space-y-3">
            {questions.map((item) => (
              <Card key={item.id}>
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                    <span>
                      {item.subjects ? `${item.subjects.code} · ${item.subjects.name}` : 'Subject'} ·
                      Unit <span className="tabular-nums">{item.unit_number ?? '—'}</span> ·{' '}
                      {item.exam_type.replace('_', ' ')}
                    </span>

                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-neutral-950">
                        {PRIORITY_LABELS[item.priority]}
                      </span>
                      <span className="font-mono text-neutral-700 tabular-nums">
                        {item.frequency_count}x ({item.years_asked.join(', ')})
                      </span>
                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title="Edit curated question"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title="Delete curated question"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-medium text-neutral-950 leading-relaxed">
                    {item.question_text}
                  </p>

                  {item.answer_summary && (
                    <p className="text-sm text-neutral-600 pt-2 border-t border-neutral-100">
                      {item.answer_summary}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <PaginationBar
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </div>
      )}

      {isAdmin && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingItem ? 'Edit repeated question' : 'Curate repeated question'}
              </DialogTitle>
              <DialogDescription>
                Manually track exam frequency, years appeared, and priority level.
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
                  placeholder="Compare paging and segmentation with page fault handling..."
                  {...form.register('question_text')}
                />
                <FormFieldError message={form.formState.errors.question_text?.message} />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Priority</Label>
                  <NativeSelect {...form.register('priority')}>
                    <option value="extremely_repeated">Extremely Repeated</option>
                    <option value="frequently_asked">Frequently Asked</option>
                    <option value="recently_asked">Recently Asked</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Exam Type</Label>
                  <NativeSelect {...form.register('exam_type')}>
                    <option value="previous_year">Previous Year</option>
                    <option value="endterm">Endterm</option>
                    <option value="midterm">Midterm</option>
                    <option value="model_paper">Model Paper</option>
                  </NativeSelect>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Number of Appearances</Label>
                  <Input type="number" min={1} {...form.register('frequency_count')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Years Appeared (comma-separated)</Label>
                  <Input placeholder="2021, 2023, 2024, 2025" {...form.register('years_asked')} />
                  <FormFieldError message={form.formState.errors.years_asked?.message} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Answer Outline / Notes (optional)</Label>
                <Textarea placeholder="Key concepts expected in the grading rubric..." {...form.register('answer_summary')} />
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
      )}
    </div>
  );
}
