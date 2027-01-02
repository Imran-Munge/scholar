import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Bookmark, Download, Eye, FileText, Flag, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { verifyAndOpenDownload } from '@/src/lib/learningUtils';
import { supabase } from '@/src/lib/supabase';
import { deleteEducationalFile, getEducationalFileDownloadUrl, uploadEducationalFile } from '@/src/lib/storage';
import { formatShortDate, isSafeHttpUrl } from '@/src/lib/utils';
import { questionPaperSchema, validateLearningFile } from '@/src/lib/validators';
import type { QuestionPaper } from '@/src/types/database';
import { AdSlot } from '@/src/components/ads/AdSlot';
import { LearnSubnav } from '@/src/components/learn/LearnSubnav';
import { PaginationBar } from '@/src/components/learn/PaginationBar';
import { ReportDialog } from '@/src/components/learn/ReportDialog';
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
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NativeSelect } from '@/src/components/ui/select';

const PAGE_SIZE = 12;

export function QuestionPapersPage() {
  const { user, profile, hasPermission } = useAuth();
  const {
    boards,
    diplomaYears,
    semesters,
    subjects,
    getCollegesForBoard,
    getCoursesForCollege,
    getSemestersForYear,
    getSubjectsForContext,
  } = useReferenceData();
  const isAdmin = hasPermission('admin.content.moderate');

  // Server-side filters
  const [search, setSearch] = useState('');
  const [boardId, setBoardId] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [academicYearFilter, setAcademicYearFilter] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [examYearFilter, setExamYearFilter] = useState('');
  const [examTypeFilter, setExamTypeFilter] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalYearId, setModalYearId] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: string;
    id: string;
    title: string;
  } | null>(null);

  const filterColleges = useMemo(
    () => getCollegesForBoard(boardId || null),
    [boardId, getCollegesForBoard],
  );
  const filterCourses = useMemo(
    () => getCoursesForCollege(collegeId || null, true),
    [collegeId, getCoursesForCollege],
  );
  const filterSemesters = useMemo(
    () => getSemestersForYear(academicYearFilter || null),
    [academicYearFilter, getSemestersForYear],
  );
  const filterSubjects = useMemo(
    () =>
      getSubjectsForContext({
        boardId: boardId || null,
        courseId: branchId || null,
        semesterId: semesterId || null,
      }),
    [boardId, branchId, getSubjectsForContext, semesterId],
  );

  const collegeFilterOptions = useMemo(
    () =>
      filterColleges.map((c) => ({
        value: c.id,
        label: c.name,
        subtitle: [c.code, c.city || c.district, c.type].filter(Boolean).join(' · '),
        keywords: [c.code, c.city, c.district, c.type].filter(Boolean).join(' '),
      })),
    [filterColleges],
  );
  const courseFilterOptions = useMemo(
    () =>
      filterCourses.map((b) => ({
        value: b.id,
        label: `${b.code} — ${b.name}`,
        subtitle: b.category || undefined,
        keywords: `${b.code} ${b.name} ${b.category || ''}`,
      })),
    [filterCourses],
  );
  const subjectFilterOptions = useMemo(
    () =>
      filterSubjects.map((s) => ({
        value: s.id,
        label: `${s.code} · ${s.name}`,
        keywords: `${s.code} ${s.name}`,
      })),
    [filterSubjects],
  );

  const loadBookmarks = useCallback(async () => {
    if (!supabase || !user?.id) return;
    const { data, error: bmErr } = await supabase
      .from('learning_bookmarks')
      .select('target_id')
      .eq('user_id', user.id)
      .eq('target_type', 'question_paper');
    if (bmErr) {
      setError(bmErr.message);
      return;
    }
    setBookmarkedIds(new Set((data ?? []).map((r) => r.target_id as string)));
  }, [user?.id]);

  const loadPapers = useCallback(async () => {
    if (!supabase || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let bookmarkIds: string[] | null = null;
      if (bookmarkedOnly) {
        const { data: bmRows, error: bmErr } = await supabase
          .from('learning_bookmarks')
          .select('target_id')
          .eq('user_id', user.id)
          .eq('target_type', 'question_paper');
        if (bmErr) throw bmErr;
        bookmarkIds = (bmRows ?? []).map((r) => r.target_id as string);
        if (bookmarkIds.length === 0) {
          setPapers([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
      }

      let query = supabase
        .from('question_papers')
        .select(
          '*, colleges(*), boards(*), branches(*), semesters(*), subjects(*), profiles(id, name, username)',
          { count: 'exact' },
        );

      if (boardId) query = query.eq('board_id', boardId);
      if (collegeId) query = query.eq('college_id', collegeId);
      if (branchId) query = query.eq('branch_id', branchId);
      if (semesterId) {
        query = query.eq('semester_id', semesterId);
      } else if (academicYearFilter) {
        const yearSemIds = getSemestersForYear(academicYearFilter).map((s) => s.id);
        if (yearSemIds.length === 0) {
          setPapers([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
        query = query.in('semester_id', yearSemIds);
      }
      if (subjectId) query = query.eq('subject_id', subjectId);
      if (unitFilter) query = query.eq('unit_number', Number(unitFilter));
      if (examYearFilter) query = query.eq('exam_year', Number(examYearFilter));
      if (examTypeFilter) query = query.eq('exam_type', examTypeFilter);
      if (bookmarkIds) query = query.in('id', bookmarkIds);
      if (search.trim()) {
        query = query.ilike('title', `%${search.trim()}%`);
      }

      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error: qErr } = await query
        .order('exam_year', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (qErr) throw qErr;
      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (page > totalPages && total > 0) {
        setPage(totalPages);
        return;
      }

      setPapers((data as QuestionPaper[]) ?? []);
      setTotalCount(total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load question papers');
    } finally {
      setLoading(false);
    }
  }, [
    academicYearFilter,
    boardId,
    bookmarkedOnly,
    branchId,
    collegeId,
    examTypeFilter,
    examYearFilter,
    getSemestersForYear,
    page,
    search,
    semesterId,
    subjectId,
    unitFilter,
    user?.id,
  ]);

  useEffect(() => {
    void loadBookmarks();
  }, [loadBookmarks]);

  useEffect(() => {
    void loadPapers();
  }, [loadPapers]);

  const form = useForm<z.infer<typeof questionPaperSchema>>({
    resolver: zodResolver(questionPaperSchema) as never,
    defaultValues: {
      exam_type: 'previous_year',
      exam_year: new Date().getFullYear(),
      board_id: profile?.board_id || '',
      college_id: profile?.college_id || '',
      branch_id: profile?.branch_id || '',
      semester_id: profile?.semester_id || '',
    },
  });

  const modalBoardId = form.watch('board_id') || '';
  const modalCollegeId = form.watch('college_id') || '';
  const modalBranchId = form.watch('branch_id') || '';
  const modalSemesterId = form.watch('semester_id') || '';

  const modalColleges = useMemo(
    () => getCollegesForBoard(modalBoardId || null),
    [getCollegesForBoard, modalBoardId],
  );
  const modalCourses = useMemo(
    () => getCoursesForCollege(modalCollegeId || null, true),
    [getCoursesForCollege, modalCollegeId],
  );
  const modalSemesters = useMemo(
    () => getSemestersForYear(modalYearId || null),
    [getSemestersForYear, modalYearId],
  );
  const modalSubjects = useMemo(
    () =>
      getSubjectsForContext({
        boardId: modalBoardId || null,
        courseId: modalBranchId || null,
        semesterId: modalSemesterId || null,
      }),
    [getSubjectsForContext, modalBoardId, modalBranchId, modalSemesterId],
  );

  const modalCollegeOptions = useMemo(
    () =>
      modalColleges.map((c) => ({
        value: c.id,
        label: c.name,
        subtitle: [c.code, c.city || c.district, c.type].filter(Boolean).join(' · '),
        keywords: [c.code, c.city, c.district, c.type].filter(Boolean).join(' '),
      })),
    [modalColleges],
  );
  const modalCourseOptions = useMemo(
    () =>
      modalCourses.map((b) => ({
        value: b.id,
        label: `${b.code} — ${b.name}`,
        subtitle: b.category || undefined,
        keywords: `${b.code} ${b.name} ${b.category || ''}`,
      })),
    [modalCourses],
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

  const openUploadModal = () => {
    const initSem = profile?.semester_id || '';
    const initYear = profile?.year_id || semesters.find((s) => s.id === initSem)?.year_id || '';
    setModalYearId(initYear);
    setSelectedFile(null);
    setFileError(null);
    form.reset({
      title: '',
      exam_type: 'previous_year',
      exam_year: new Date().getFullYear(),
      exam_session: '',
      board_id: profile?.board_id || '',
      college_id: profile?.college_id || '',
      branch_id: profile?.branch_id || '',
      semester_id: initSem,
      subject_id: '',
    });
    setModalOpen(true);
  };

  const handleUploadPaper = async (values: z.infer<typeof questionPaperSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    setSuccess(null);

    const validationMsg = validateLearningFile(selectedFile);
    if (validationMsg) {
      setFileError(validationMsg);
      return;
    }

    try {
      const uploaded = await uploadEducationalFile('question-papers', selectedFile!);
      const subjectObj = subjects.find((s) => s.id === values.subject_id);
      const { error: insErr } = await supabase.from('question_papers').insert({
        title: values.title,
        college_id: values.college_id || null,
        board_id: values.board_id || null,
        branch_id: values.branch_id || subjectObj?.branch_id || null,
        semester_id: values.semester_id || subjectObj?.semester_id || null,
        subject_id: values.subject_id,
        unit_number: values.unit_number ? Number(values.unit_number) : null,
        exam_year: values.exam_year,
        exam_session: values.exam_session || null,
        exam_type: values.exam_type,
        file_path: uploaded.path,
        file_url: '',
        file_name: selectedFile!.name,
        file_provider: 'backblaze',
        file_object_key: uploaded.object_key,
        storage_file_id: uploaded.storage_file_id,
        uploaded_by: user.id,
      });
      if (insErr) throw insErr;

      form.reset();
      setSelectedFile(null);
      setFileError(null);
      setModalOpen(false);
      setSuccess('Question paper uploaded to Storage.');
      await loadPapers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload question paper');
    }
  };

  const handleToggleBookmark = async (paperId: string) => {
    if (!supabase || !user?.id) return;
    setError(null);
    const isBookmarked = bookmarkedIds.has(paperId);
    try {
      if (isBookmarked) {
        const { error: delErr } = await supabase
          .from('learning_bookmarks')
          .delete()
          .eq('user_id', user.id)
          .eq('target_type', 'question_paper')
          .eq('target_id', paperId);
        if (delErr) throw delErr;
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          next.delete(paperId);
          return next;
        });
      } else {
        const { error: insErr } = await supabase.from('learning_bookmarks').insert({
          user_id: user.id,
          target_type: 'question_paper',
          target_id: paperId,
        });
        if (insErr) throw insErr;
        setBookmarkedIds((prev) => new Set(prev).add(paperId));
      }
      if (bookmarkedOnly) await loadPapers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update bookmark');
    }
  };

  const handleDownloadPaper = async (paper: QuestionPaper) => {
    if (!supabase) return;
    setError(null);
    try {
      if (paper.file_provider === 'backblaze') {
        const download = await getEducationalFileDownloadUrl('question_paper', paper.id);
        await verifyAndOpenDownload(download.url, download.file_name || paper.file_name || undefined);
      } else {
        if (!paper.file_url) throw new Error('Legacy file URL is unavailable.');
        await verifyAndOpenDownload(paper.file_url, paper.file_name || undefined);
      }
      const { error: rpcErr } = await supabase.rpc('increment_question_paper_downloads', {
        p_paper_id: paper.id,
      });
      if (!rpcErr) {
        setPapers((prev) =>
          prev.map((p) =>
            p.id === paper.id ? { ...p, downloads_count: p.downloads_count + 1 } : p,
          ),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download question paper');
    }
  };

  const handleDeletePaper = async (paper: QuestionPaper) => {
    if (!supabase) return;
    setError(null);
    try {
      if (paper.file_provider === 'backblaze') {
        await deleteEducationalFile('question_paper', paper.id);
        setSuccess('Question paper deleted.');
        await loadPapers();
        return;
      }
      const { error: delErr } = await supabase.from('question_papers').delete().eq('id', paper.id);
      if (delErr) throw delErr;
      if (paper.file_path) {
        await supabase.storage.from('question-papers').remove([paper.file_path]);
      }
      setSuccess('Question paper deleted.');
      await loadPapers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete paper');
    }
  };

  const activeFilterCount = [
    boardId,
    collegeId,
    branchId,
    academicYearFilter,
    semesterId,
    subjectId,
    unitFilter,
    examYearFilter,
    examTypeFilter,
    bookmarkedOnly ? '1' : '',
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setBoardId('');
    setCollegeId('');
    setBranchId('');
    setAcademicYearFilter('');
    setSemesterId('');
    setSubjectId('');
    setUnitFilter('');
    setExamYearFilter('');
    setExamTypeFilter('');
    setBookmarkedOnly(false);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Question Paper Hub"
        description="Browse Previous Year Papers, Unit Papers, Model Papers, and semester exams."
        action={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={bookmarkedOnly ? 'default' : 'outline'}
              onClick={() => {
                setBookmarkedOnly((prev) => !prev);
                setPage(1);
              }}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Bookmarked
            </Button>
            <Button size="sm" onClick={openUploadModal}>
              <Plus className="h-4 w-4" />
              Upload paper
            </Button>
          </div>
        }
      />

      <LearnSubnav />

      <nav aria-label="Question paper categories" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-neutral-500">Explore:</span>
        {[
          ['Previous Year', '/learn/previous-year-papers'],
          ['Unit Papers', '/learn/unit-papers'],
          ['Repeated Questions', '/learn/repeated-questions'],
          ['Important Questions', '/learn/important-questions'],
        ].map(([label, to]) => (
          <Link
            key={to}
            to={to}
            className="rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-neutral-700 transition-colors hover:border-neutral-400 hover:text-neutral-950"
          >
            {label}
          </Link>
        ))}
      </nav>

      {error && <NoticeBanner tone="error" message={error} />}
      {success && <NoticeBanner tone="success" message={success} />}

      <ResponsiveFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search question papers by title..."
        activeFilterCount={activeFilterCount}
        onReset={resetFilters}
      >
        <NativeSelect
          value={boardId}
          onChange={(e) => {
            setBoardId(e.target.value);
            setCollegeId('');
            setBranchId('');
            setSubjectId('');
            setPage(1);
          }}
        >
          <option value="">All Boards</option>
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.code} — {b.name}
            </option>
          ))}
        </NativeSelect>

        <SearchableCombobox
          value={collegeId}
          onValueChange={(val) => {
            setCollegeId(val);
            if (val) {
              const allowed = new Set(getCoursesForCollege(val, false).map((c) => c.id));
              if (branchId && !allowed.has(branchId)) {
                setBranchId('');
                setSubjectId('');
              }
            }
            setPage(1);
          }}
          options={collegeFilterOptions}
          placeholder="All Colleges / Institutes"
          searchPlaceholder="Search college, city, district, or code..."
          allowClear
          clearLabel="All Colleges"
        />

        <SearchableCombobox
          value={branchId}
          onValueChange={(val) => {
            setBranchId(val);
            setSubjectId('');
            setPage(1);
          }}
          options={courseFilterOptions}
          placeholder={collegeId ? 'Offered Courses' : 'All Courses / Branches'}
          searchPlaceholder="Search course..."
          allowClear
          clearLabel={collegeId ? 'All Offered Courses' : 'All Courses'}
        />

        <NativeSelect
          value={academicYearFilter}
          onChange={(e) => {
            setAcademicYearFilter(e.target.value);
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
          options={subjectFilterOptions}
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

        <Input
          type="number"
          placeholder="Exam Year (e.g. 2025)"
          value={examYearFilter}
          onChange={(e) => {
            setExamYearFilter(e.target.value);
            setPage(1);
          }}
        />

        <NativeSelect
          value={examTypeFilter}
          onChange={(e) => {
            setExamTypeFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Exam Types</option>
          <option value="previous_year">Previous Year Paper</option>
          <option value="unit_paper">Unit Paper</option>
          <option value="model_paper">Model Paper</option>
          <option value="midterm">Midterm</option>
          <option value="endterm">Endterm</option>
        </NativeSelect>
      </ResponsiveFilterBar>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : papers.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No question papers found"
          description="Try clearing filters or upload a verified question paper."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {papers.map((qp, index) => {
              const isOwner = qp.uploaded_by === user?.id;
              const isBookmarked = bookmarkedIds.has(qp.id);
              return (
                <Fragment key={qp.id}>
                <Card>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <CardTitle>{qp.title}</CardTitle>
                        <CardDescription>
                          {[
                            qp.subjects ? `${qp.subjects.code} · ${qp.subjects.name}` : null,
                            qp.exam_type.replace('_', ' '),
                            `${qp.exam_year}${qp.exam_session ? ` (${qp.exam_session})` : ''}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(qp.id)}
                          className={`rounded-md p-1.5 cursor-pointer ${
                            isBookmarked
                              ? 'bg-neutral-900 text-white'
                              : 'text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950'
                          }`}
                          title={isBookmarked ? 'Remove bookmark' : 'Bookmark paper'}
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              type: 'question_paper',
                              id: qp.id,
                              title: qp.title,
                            })
                          }
                          className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                          title="Report paper"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-neutral-500">
                      {[
                        qp.boards?.code,
                        qp.colleges?.short_name || qp.colleges?.name,
                        qp.branches?.code,
                        qp.semesters?.name || qp.semesters?.label,
                        qp.unit_number ? `Unit ${qp.unit_number}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || formatShortDate(qp.created_at)}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                      <span className="text-xs text-neutral-500 tabular-nums">
                        {qp.downloads_count} downloads · {qp.file_name}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {(isOwner || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => handleDeletePaper(qp)}
                            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                            title="Delete paper"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {qp.file_provider === 'backblaze' ? (
                          <>
                            <Button size="sm" variant="outline" onClick={() => handleDownloadPaper(qp)}>
                              <Eye className="h-3.5 w-3.5" />
                              View
                            </Button>
                            <Button type="button" size="sm" onClick={() => handleDownloadPaper(qp)}>
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </Button>
                          </>
                        ) : isSafeHttpUrl(qp.file_url) && (
                          <>
                            <Button size="sm" variant="outline" asChild>
                              <a href={qp.file_url} target="_blank" rel="noopener noreferrer">
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </a>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleDownloadPaper(qp)}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
                {index === Math.min(3, papers.length - 1) && <AdSlot placement="question-papers" />}
                </Fragment>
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

      {/* Upload Question Paper Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload question paper</DialogTitle>
            <DialogDescription>
              Store PDF or scanned exam papers in Supabase Storage with PostgreSQL metadata.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(handleUploadPaper)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input placeholder="Operating Systems End-Sem 2025" {...form.register('title')} />
              <FormFieldError message={form.formState.errors.title?.message} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Board</Label>
                <NativeSelect
                  value={modalBoardId}
                  onChange={(e) => {
                    form.setValue('board_id', e.target.value);
                    form.setValue('college_id', '');
                    form.setValue('branch_id', '');
                    setModalYearId('');
                    form.setValue('semester_id', '');
                    form.setValue('subject_id', '');
                  }}
                >
                  <option value="">Select board</option>
                  {boards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>College</Label>
                <SearchableCombobox
                  value={modalCollegeId}
                  onValueChange={(val) => {
                    form.setValue('college_id', val);
                    if (val) {
                      const allowed = new Set(getCoursesForCollege(val, false).map((c) => c.id));
                      if (modalBranchId && !allowed.has(modalBranchId)) {
                        form.setValue('branch_id', '');
                        form.setValue('subject_id', '');
                      }
                    }
                  }}
                  options={modalCollegeOptions}
                  placeholder="Select college"
                  searchPlaceholder="Search college, city, or code..."
                  allowClear
                  clearLabel="Any College"
                />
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
                  options={modalCourseOptions}
                  placeholder={modalCollegeId ? 'Offered Course' : 'Any Course'}
                  searchPlaceholder="Search course..."
                  allowClear
                  clearLabel="Any Course"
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
                  <option value="">Any Semester</option>
                  {modalSemesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name || s.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Subject</Label>
                <SearchableCombobox
                  value={form.watch('subject_id') || ''}
                  onValueChange={(val) => form.setValue('subject_id', val, { shouldValidate: true })}
                  options={modalSubjectOptions}
                  placeholder={
                    subjects.length === 0
                      ? 'No subjects configured yet'
                      : 'Select subject'
                  }
                  searchPlaceholder="Search subject..."
                  emptyMessage="No subjects matching selected context."
                />
                <FormFieldError message={form.formState.errors.subject_id?.message} />
              </div>
              <div className="space-y-1.5">
                <Label>Exam Type</Label>
                <NativeSelect {...form.register('exam_type')}>
                  <option value="previous_year">Previous Year Paper</option>
                  <option value="unit_paper">Unit Paper</option>
                  <option value="model_paper">Model Paper</option>
                  <option value="midterm">Midterm</option>
                  <option value="endterm">Endterm</option>
                </NativeSelect>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Exam Year</Label>
                <Input type="number" {...form.register('exam_year')} />
              </div>
              <div className="space-y-1.5">
                <Label>Exam Session</Label>
                <Input placeholder="Winter / Summer" {...form.register('exam_session')} />
              </div>
              <div className="space-y-1.5">
                <Label>Unit (optional)</Label>
                <Input type="number" min={1} max={10} {...form.register('unit_number')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Paper File (PDF / Image, max 15 MB)</Label>
              <Input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedFile(file);
                  setFileError(file ? validateLearningFile(file) : null);
                }}
              />
              <FormFieldError message={fileError ?? undefined} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Uploading...' : 'Upload paper'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ReportDialog
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onReported={() => setSuccess('Report submitted for review.')}
      />
    </div>
  );
}
