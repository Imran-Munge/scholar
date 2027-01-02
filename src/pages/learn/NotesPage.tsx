import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Bookmark,
  BookOpen,
  Check,
  Download,
  Eye,
  Flag,
  Pencil,
  Plus,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { verifyAndOpenDownload } from '@/src/lib/learningUtils';
import { supabase } from '@/src/lib/supabase';
import { deleteEducationalFile, getEducationalFileDownloadUrl, uploadEducationalFile } from '@/src/lib/storage';
import { formatFileSize, formatShortDate, isSafeHttpUrl } from '@/src/lib/utils';
import { noteSchema, validateLearningFile } from '@/src/lib/validators';
import type { Note } from '@/src/types/database';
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
import { Input, Textarea } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NativeSelect } from '@/src/components/ui/select';

type NoteSection =
  | 'all'
  | 'trending'
  | 'useful'
  | 'recent'
  | 'topper'
  | 'downloaded'
  | 'bookmarked';

const PAGE_SIZE = 12;

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

function isPreviewableNoteFile(note: Pick<Note, 'file_name' | 'file_path' | 'file_url'>): boolean {
  return [note.file_name, note.file_path, note.file_url].some(
    (value) => typeof value === 'string' && /\.(?:pdf|doc|docx|ppt|pptx|png|jpe?g|webp)(?:$|[?#])/i.test(value.trim()),
  );
}

export function NotesPage() {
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

  // Server-side filter state
  const [section, setSection] = useState<NoteSection>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [noteTypeFilter, setNoteTypeFilter] = useState<'' | 'theory' | 'practical'>('');
  const [boardId, setBoardId] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timeoutId);
  }, [search]);

  // Data state
  const [notes, setNotes] = useState<Note[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [usefulVotedIds, setUsefulVotedIds] = useState<Set<string>>(new Set());
  const [usefulVotePendingIds, setUsefulVotePendingIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Modal & moderation state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [modalYearId, setModalYearId] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [docxPreviewNote, setDocxPreviewNote] = useState<Note | null>(null);
  const [docxPreviewLoading, setDocxPreviewLoading] = useState(false);
  const [docxPreviewError, setDocxPreviewError] = useState<string | null>(null);
  const docxPreviewContainerRef = useRef<HTMLDivElement>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: string;
    id: string;
    title: string;
  } | null>(null);

  // Cascading filter lists
  const filterColleges = useMemo(
    () => getCollegesForBoard(boardId || null),
    [boardId, getCollegesForBoard],
  );
  const filterCourses = useMemo(
    () => getCoursesForCollege(collegeId || null, true),
    [collegeId, getCoursesForCollege],
  );
  const filterSemesters = useMemo(
    () => getSemestersForYear(yearFilter || null),
    [getSemestersForYear, yearFilter],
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
        label: `${s.code} · ${s.name} · ${s.assessment_type === 'practical' ? 'Practical' : s.assessment_type === 'theory_practical' ? 'Theory + Practical' : s.assessment_type === 'self_learning' ? 'Self-learning' : s.assessment_type === 'theory' ? 'Theory' : 'Assessment pending'}${s.is_elective ? ` · ${s.elective_group || 'Elective'}` : ''}`,
        keywords: `${s.code} ${s.name} ${s.assessment_type || ''} ${s.course_category || ''} ${s.elective_group || ''}`,
      })),
    [filterSubjects],
  );

  const loadUserInteractions = useCallback(async () => {
    if (!supabase || !user?.id) return;
    const [{ data: usefulRows, error: usefulError }, bmRes] = await Promise.all([
      supabase.rpc('get_my_note_useful_votes'),
      supabase
        .from('learning_bookmarks')
        .select('target_id')
        .eq('user_id', user.id)
        .eq('target_type', 'note'),
    ]);
    if (bmRes.error) {
      setError(bmRes.error.message);
    } else {
      setBookmarkedIds(new Set((bmRes.data ?? []).map((r) => r.target_id as string)));
    }
    if (usefulError) {
      setError(getErrorMessage(usefulError, 'Unable to load your usefulness votes.'));
    } else {
      setUsefulVotedIds(new Set((usefulRows ?? []).map((row: { note_id: string }) => row.note_id)));
    }
  }, [user?.id]);

  const loadNotes = useCallback(async () => {
    if (!supabase || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      let bookmarkFilterIds: string[] | null = null;
      if (section === 'bookmarked') {
        const { data: bmRows, error: bmErr } = await supabase
          .from('learning_bookmarks')
          .select('target_id')
          .eq('user_id', user.id)
          .eq('target_type', 'note');
        if (bmErr) throw bmErr;
        bookmarkFilterIds = (bmRows ?? []).map((r) => r.target_id as string);
        if (bookmarkFilterIds.length === 0) {
          setNotes([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
      }

      let query = supabase
        .from('notes')
        .select(
          'id,title,description,college_id,board_id,subject_id,branch_id,semester_id,author_id,unit_number,topic,note_type,file_path,file_url,file_name,file_size,file_provider,file_object_key,storage_file_id,is_verified,is_topper_recommended,useful_count,downloads_count,created_at,updated_at,colleges(id,name,short_name),boards(id,code),branches(id,code),semesters(id,name,label),subjects(id,code,name,assessment_type),profiles(id,name)',
          { count: 'exact' },
        );

      if (collegeId) query = query.eq('college_id', collegeId);
      if (boardId) query = query.eq('board_id', boardId);
      if (branchId) query = query.eq('branch_id', branchId);
      if (semesterId) {
        query = query.eq('semester_id', semesterId);
      } else if (yearFilter) {
        const yearSemIds = getSemestersForYear(yearFilter).map((s) => s.id);
        if (yearSemIds.length === 0) {
          setNotes([]);
          setTotalCount(0);
          setLoading(false);
          return;
        }
        query = query.in('semester_id', yearSemIds);
      }
      if (subjectId) query = query.eq('subject_id', subjectId);
      if (noteTypeFilter) query = query.eq('note_type', noteTypeFilter);
      if (unitFilter) query = query.eq('unit_number', Number(unitFilter));
      if (topicFilter.trim()) query = query.ilike('topic', `%${topicFilter.trim()}%`);

      if (debouncedSearch.trim()) {
        const term = debouncedSearch.trim();
        query = query.or(
          `title.ilike.%${term}%,description.ilike.%${term}%,topic.ilike.%${term}%`,
        );
      }

      if (section === 'topper') {
        query = query.eq('is_topper_recommended', true);
      }
      if (section === 'trending') {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        query = query
          .gte('created_at', sevenDaysAgo)
          .order('downloads_count', { ascending: false })
          .order('useful_count', { ascending: false });
      } else if (section === 'useful') {
        query = query.order('useful_count', { ascending: false });
      } else if (section === 'downloaded') {
        query = query.order('downloads_count', { ascending: false });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      if (bookmarkFilterIds) {
        query = query.in('id', bookmarkFilterIds);
      }

      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error: queryErr } = await query.range(from, to);

      if (queryErr) throw queryErr;
      const total = count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (page > totalPages && total > 0) {
        setPage(totalPages);
        return;
      }

      setNotes((data as unknown as Note[]) ?? []);
      setTotalCount(total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notes');
    } finally {
      setLoading(false);
    }
  }, [
    boardId,
    branchId,
    collegeId,
    debouncedSearch,
    getSemestersForYear,
    noteTypeFilter,
    page,
    section,
    semesterId,
    subjectId,
    topicFilter,
    unitFilter,
    user?.id,
    yearFilter,
  ]);

  useEffect(() => {
    void loadUserInteractions();
  }, [loadUserInteractions]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const form = useForm<z.infer<typeof noteSchema>>({
    resolver: zodResolver(noteSchema) as never,
    defaultValues: {
      college_id: profile?.college_id || '',
      branch_id: profile?.branch_id || '',
      semester_id: profile?.semester_id || '',
      board_id: profile?.board_id || '',
      subject_id: '',
      note_type: 'theory',
      title: '',
      description: '',
      topic: '',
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
        label: `${s.code} · ${s.name} · ${s.assessment_type === 'practical' ? 'Practical' : s.assessment_type === 'theory_practical' ? 'Theory + Practical' : 'Theory'}`,
        keywords: `${s.code} ${s.name} ${s.assessment_type || ''}`,
      })),
    [modalSubjects],
  );

  const openCreateModal = () => {
    setEditingNote(null);
    setSelectedFile(null);
    setFileError(null);
    setUploadProgress(null);
    const initialSemId = profile?.semester_id || '';
    const inferredYearId =
      profile?.year_id || semesters.find((s) => s.id === initialSemId)?.year_id || '';
    setModalYearId(inferredYearId);
    form.reset({
      college_id: profile?.college_id || '',
      branch_id: profile?.branch_id || '',
      semester_id: initialSemId,
      board_id: profile?.board_id || '',
      subject_id: '',
      note_type: 'theory',
      title: '',
      description: '',
      topic: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (note: Note) => {
    setEditingNote(note);
    setSelectedFile(null);
    setFileError(null);
    setUploadProgress(null);
    const inferredYearId =
      semesters.find((s) => s.id === (note.semester_id || ''))?.year_id || '';
    setModalYearId(inferredYearId);
    form.reset({
      title: note.title,
      description: note.description || '',
      college_id: note.college_id || '',
      board_id: note.board_id || '',
      branch_id: note.branch_id || '',
      semester_id: note.semester_id || '',
      subject_id: note.subject_id || '',
      note_type: note.note_type || 'theory',
      unit_number: note.unit_number ?? '',
      topic: note.topic || '',
    });
    setModalOpen(true);
  };

  const handleSaveNote = async (values: z.infer<typeof noteSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    setSuccess(null);
    setFileError(null);

    if (!editingNote || selectedFile) {
      const validationMsg = validateLearningFile(selectedFile);
      if (validationMsg) {
        setFileError(validationMsg);
        return;
      }
    }

    try {
      let filePath = editingNote?.file_path || '';
      let fileUrl = editingNote?.file_url || '';
      let fileName = editingNote?.file_name || '';
      let fileSize = editingNote?.file_size || null;
      let uploadedStorageFileId: string | null = editingNote?.storage_file_id ?? null;
      let uploadedObjectKey: string | null = editingNote?.file_object_key ?? null;

      if (selectedFile) {
        setUploadProgress('Uploading file to Backblaze...');
        const uploaded = await uploadEducationalFile('notes', selectedFile);
        filePath = uploaded.path;
        fileUrl = '';
        fileName = selectedFile.name;
        fileSize = selectedFile.size;
        uploadedStorageFileId = uploaded.storage_file_id;
        uploadedObjectKey = uploaded.object_key;
      }

      setUploadProgress('Saving note metadata...');
      const subjectObj = subjects.find((s) => s.id === values.subject_id);
      const payload = {
        title: values.title,
        description: values.description || null,
        college_id: values.college_id || null,
        board_id: values.board_id || null,
        branch_id: values.branch_id || subjectObj?.branch_id || null,
        semester_id: values.semester_id || subjectObj?.semester_id || null,
        subject_id: values.subject_id,
        note_type: values.note_type,
        unit_number: values.unit_number ? Number(values.unit_number) : null,
        topic: values.topic || null,
        file_path: filePath,
        file_url: fileUrl,
        file_name: fileName,
        file_size: fileSize,
        file_provider: selectedFile ? 'backblaze' : editingNote?.file_provider ?? 'supabase',
        file_object_key: selectedFile ? uploadedObjectKey : editingNote?.file_object_key ?? null,
        storage_file_id: selectedFile ? uploadedStorageFileId : editingNote?.storage_file_id ?? null,
      };

      if (editingNote) {
        const { error: updErr } = await supabase
          .from('notes')
          .update(payload)
          .eq('id', editingNote.id);
        if (updErr) throw updErr;
        setSuccess('Note updated successfully.');
      } else {
        const { error: insErr } = await supabase.from('notes').insert({
          ...payload,
          author_id: user.id,
        });
        if (insErr) throw insErr;
        setSuccess('Note uploaded and published.');
      }

      setModalOpen(false);
      setSelectedFile(null);
      setUploadProgress(null);
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save note');
      setUploadProgress(null);
    }
  };

  const handleDeleteNote = async (note: Note) => {
    if (!supabase) return;
    setError(null);
    setSuccess(null);
    try {
      if (note.file_provider === 'backblaze') {
        await deleteEducationalFile('note', note.id);
        setSuccess('Note removed.');
        await loadNotes();
        return;
      }
      const { error: delErr } = await supabase.from('notes').delete().eq('id', note.id);
      if (delErr) throw delErr;
      if (note.file_path) {
        await supabase.storage.from('notes').remove([note.file_path]);
      }
      setSuccess('Note removed.');
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete note');
    }
  };

  useEffect(() => {
    if (!docxPreviewNote || !supabase) return;
    const controller = new AbortController();
    const container = docxPreviewContainerRef.current;
    if (!container) return;

    let active = true;
    setDocxPreviewLoading(true);
    setDocxPreviewError(null);
    container.replaceChildren();

    const renderDocument = async () => {
      try {
        const url = docxPreviewNote.file_provider === 'backblaze' || docxPreviewNote.file_path
          ? (await getEducationalFileDownloadUrl('note', docxPreviewNote.id)).url
          : docxPreviewNote.file_url;
        if (!url || !isSafeHttpUrl(url)) {
          throw new Error('The document preview link is unavailable or invalid.');
        }

        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`Unable to load document (HTTP ${response.status}).`);
        const documentData = await response.arrayBuffer();
        if (!active) return;

        // Load the renderer only for DOCX previews; it is not part of the app's startup bundle.
        const rendererUrl = 'https://esm.sh/docx-preview@0.3.6';
        const renderer = await import(/* @vite-ignore */ rendererUrl) as {
          renderAsync: (
            data: ArrayBuffer,
            bodyContainer: HTMLElement,
            styleContainer?: HTMLElement,
            options?: Record<string, unknown>,
          ) => Promise<void>;
        };
        if (!active || !docxPreviewContainerRef.current) return;
        await renderer.renderAsync(documentData, docxPreviewContainerRef.current, undefined, {
          className: 'backbench-docx-preview',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
          renderHeaders: true,
          renderFooters: true,
        });
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        setDocxPreviewError(getErrorMessage(
          err,
          'Unable to preview this DOCX. Please use Download instead.',
        ));
      } finally {
        if (active) setDocxPreviewLoading(false);
      }
    };

    void renderDocument();
    return () => {
      active = false;
      controller.abort();
      container.replaceChildren();
    };
  }, [docxPreviewNote]);

  const handlePreviewNote = async (note: Note) => {
    if (!supabase) return;
    setError(null);

    const extension = (note.file_name || note.file_path || note.file_url || '')
      .split(/[?#]/, 1)[0]
      .split('.')
      .pop()
      ?.toLowerCase();
    if (extension === 'docx') {
      setDocxPreviewNote(note);
      return;
    }

    // Open synchronously during the click so browsers do not block the tab
    // while the authenticated URL is being issued.
    const previewTab = window.open('about:blank', '_blank');
    if (!previewTab) {
      setError('Your browser blocked the preview tab. Allow pop-ups for Backbench and try again.');
      return;
    }
    previewTab.opener = null;
    previewTab.document.title = 'Opening file preview…';

    try {
      const url = note.file_provider === 'backblaze' || note.file_path
        ? (await getEducationalFileDownloadUrl('note', note.id)).url
        : note.file_url;
      if (!url || !isSafeHttpUrl(url)) {
        throw new Error('The file preview link is unavailable or invalid.');
      }
      const officeOrPdf = ['pdf', 'doc', 'ppt', 'pptx'].includes(extension || '');
      // Google Docs Viewer renders document formats in-browser. The source URL
      // is a short-lived, read-authorized URL; Google will fetch the document.
      const viewerUrl = officeOrPdf
        ? `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(url)}`
        : url;
      previewTab.location.replace(viewerUrl);
    } catch (err) {
      previewTab.close();
      setError(getErrorMessage(err, 'Unable to open this file.'));
    }
  };

  const handleDownloadNote = async (note: Note) => {
    if (!supabase) return;
    setError(null);
    try {
      const url = note.file_provider === 'backblaze' || note.file_path
        ? (await getEducationalFileDownloadUrl('note', note.id)).url
        : note.file_url;
      if (!url || !isSafeHttpUrl(url)) {
        throw new Error('The file download link is unavailable or invalid.');
      }
      await verifyAndOpenDownload(url, note.file_name || undefined);
      const { error: rpcErr } = await supabase.rpc('increment_note_downloads', {
        p_note_id: note.id,
      });
      if (!rpcErr) {
        setNotes((prev) =>
          prev.map((n) =>
            n.id === note.id ? { ...n, downloads_count: n.downloads_count + 1 } : n,
          ),
        );
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to download note file'));
    }
  };

  const handleToggleBookmark = async (noteId: string) => {
    if (!supabase || !user?.id) return;
    setError(null);
    const isBookmarked = bookmarkedIds.has(noteId);
    try {
      if (isBookmarked) {
        const { error: delErr } = await supabase
          .from('learning_bookmarks')
          .delete()
          .eq('user_id', user.id)
          .eq('target_type', 'note')
          .eq('target_id', noteId);
        if (delErr) throw delErr;
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          next.delete(noteId);
          return next;
        });
      } else {
        const { error: insErr } = await supabase.from('learning_bookmarks').insert({
          user_id: user.id,
          target_type: 'note',
          target_id: noteId,
        });
        if (insErr) throw insErr;
        setBookmarkedIds((prev) => new Set(prev).add(noteId));
      }
      if (section === 'bookmarked') {
        await loadNotes();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update bookmark');
    }
  };

  const handleToggleUseful = async (noteId: string) => {
    if (!supabase || !user?.id || usefulVotePendingIds.has(noteId)) return;
    setError(null);
    setUsefulVotePendingIds((prev) => new Set(prev).add(noteId));
    try {
      const { data, error: voteError } = await supabase.rpc('toggle_note_useful_vote', {
        p_note_id: noteId,
      });
      if (voteError) throw voteError;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result || typeof result.voted !== 'boolean') {
        throw new Error('The server returned an invalid vote response. Please refresh and try again.');
      }
      setUsefulVotedIds((prev) => {
        const next = new Set(prev);
        if (result.voted) next.add(noteId);
        else next.delete(noteId);
        return next;
      });
      setNotes((prev) =>
        prev.map((note) => note.id === noteId
          ? { ...note, useful_count: Number(result.useful_count) || 0 }
          : note),
      );
    } catch (err) {
      const message = getErrorMessage(err, 'Unable to update usefulness vote.');
      await Promise.all([loadUserInteractions(), loadNotes()]);
      setError(message);
    } finally {
      setUsefulVotePendingIds((prev) => {
        const next = new Set(prev);
        next.delete(noteId);
        return next;
      });
    }
  };

  const handleAdminToggleRecommended = async (note: Note) => {
    if (!supabase || !isAdmin) return;
    setError(null);
    try {
      const { error: updErr } = await supabase
        .from('notes')
        .update({ is_topper_recommended: !note.is_topper_recommended })
        .eq('id', note.id);
      if (updErr) throw updErr;
      setNotes((prev) =>
        prev.map((n) =>
          n.id === note.id
            ? { ...n, is_topper_recommended: !note.is_topper_recommended }
            : n,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to moderate note');
    }
  };

  const activeFilterCount = [
    collegeId,
    boardId,
    branchId,
    noteTypeFilter,
    yearFilter,
    semesterId,
    subjectId,
    unitFilter,
    topicFilter,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setNoteTypeFilter('');
    setBoardId('');
    setCollegeId('');
    setBranchId('');
    setYearFilter('');
    setSemesterId('');
    setSubjectId('');
    setUnitFilter('');
    setTopicFilter('');
    setPage(1);
  };

  const sections: { id: NoteSection; label: string }[] = [
    { id: 'all', label: 'All Notes' },
    { id: 'trending', label: 'Trending This Week' },
    { id: 'useful', label: 'Most Useful' },
    { id: 'recent', label: 'Recently Added' },
    { id: 'topper', label: 'Topper Recommended' },
    { id: 'downloaded', label: 'Most Downloaded' },
    { id: 'bookmarked', label: 'Bookmarked' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notes"
        description="Curated study notes stored in Supabase Storage with PostgreSQL server-side filtering."
        action={
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Upload note
          </Button>
        }
      />

      <LearnSubnav />

      {error && <NoticeBanner tone="error" message={error} />}
      {success && <NoticeBanner tone="success" message={success} />}

      {/* Ranking / Collection Sections */}
      <div className="flex flex-wrap items-center gap-1.5">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setSection(s.id);
              setPage(1);
            }}
            className={`tactile-button rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
              section === s.id
                ? 'border-neutral-900 bg-neutral-900 text-white'
                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Responsive Server-Side Cascading Filter Bar */}
      <ResponsiveFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search notes by title, description, or topic..."
        activeFilterCount={activeFilterCount}
        onReset={resetFilters}
      >
        <NativeSelect
          value={boardId}
          onChange={(e) => {
            const nextBoard = e.target.value;
            setBoardId(nextBoard);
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
          searchPlaceholder="Search course code or name..."
          allowClear
          clearLabel={collegeId ? 'All Offered Courses' : 'All Courses'}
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
          options={subjectFilterOptions}
          placeholder="All Subjects"
          searchPlaceholder="Search subject code or name..."
          emptyMessage="No subjects added for this filter yet."
          allowClear
          clearLabel="All Subjects"
        />

        <NativeSelect
          value={noteTypeFilter}
          onChange={(e) => {
            setNoteTypeFilter(e.target.value as '' | 'theory' | 'practical');
            setPage(1);
          }}
        >
          <option value="">All Types</option>
          <option value="theory">Theory</option>
          <option value="practical">Practical</option>
        </NativeSelect>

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
          value={topicFilter}
          onChange={(e) => {
            setTopicFilter(e.target.value);
            setPage(1);
          }}
          placeholder="Filter by topic..."
        />
      </ResponsiveFilterBar>

      {/* Notes Grid */}
      {loading ? (
        <ListSkeleton rows={4} />
      ) : notes.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No matching notes found"
          description="Try clearing your active filters or upload the first note for this subject."
          action={
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Upload note
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {notes.map((note, index) => {
              const isOwner = note.author_id === user?.id;
              const isBookmarked = bookmarkedIds.has(note.id);
              const isUsefulVoted = usefulVotedIds.has(note.id);

              return (
                <Fragment key={note.id}>
                <Card className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <CardTitle>{note.title}</CardTitle>
                        <CardDescription>
                          {[
                            note.subjects ? `${note.subjects.code} · ${note.subjects.name}` : null,
                            note.unit_number ? `Unit ${note.unit_number}` : null,
                            note.topic || null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(note.id)}
                          className={`rounded-md p-1.5 transition-colors cursor-pointer ${
                            isBookmarked
                              ? 'bg-neutral-900 text-white'
                              : 'text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950'
                          }`}
                          title={isBookmarked ? 'Remove bookmark' : 'Bookmark note'}
                        >
                          <Bookmark className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({ type: 'note', id: note.id, title: note.title })
                          }
                          className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                          title="Report note"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <span className="inline-flex w-fit rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                      {note.note_type === 'practical' ? 'Practical' : 'Theory'}
                    </span>
                    {note.description && (
                      <p className="text-sm text-neutral-600 line-clamp-2">{note.description}</p>
                    )}

                    <p className="text-xs text-neutral-500">
                      {[
                        note.colleges?.short_name || note.colleges?.name,
                        note.boards?.code,
                        note.branches?.code,
                        note.semesters?.name || note.semesters?.label,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'General Curriculum'}
                    </p>

                    <p className="text-xs text-neutral-500">
                      Uploaded by {note.profiles?.name || 'Student'} on{' '}
                      {formatShortDate(note.created_at)}
                      {note.is_topper_recommended ? ' · Topper Recommended' : ''}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={isUsefulVoted ? 'default' : 'outline'}
                          disabled={usefulVotePendingIds.has(note.id)}
                          onClick={() => handleToggleUseful(note.id)}
                          className="h-8 px-2.5 text-xs tabular-nums"
                        >
                          <ThumbsUp className="h-3 w-3" />
                          Useful ({note.useful_count})
                        </Button>
                        <span className="text-xs text-neutral-500 tabular-nums">
                          {note.downloads_count} downloads
                          {note.file_size ? ` · ${formatFileSize(note.file_size)}` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isAdmin && (
                          <Button
                            type="button"
                            size="sm"
                            variant={note.is_topper_recommended ? 'secondary' : 'ghost'}
                            onClick={() => handleAdminToggleRecommended(note)}
                            className="h-8 px-2.5 text-xs"
                            title="Toggle Topper Recommended"
                          >
                            <Check className="h-3 w-3" />
                            Rec
                          </Button>
                        )}
                        {(isOwner || isAdmin) && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(note)}
                              className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                              title="Edit note"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(note)}
                              className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                              title="Delete note"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {isPreviewableNoteFile(note) &&
                          (note.file_provider === 'backblaze' || Boolean(note.file_path) || isSafeHttpUrl(note.file_url)) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 px-3 text-xs"
                            onClick={() => handlePreviewNote(note)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Button>
                        )}
                        {(note.file_provider === 'backblaze' || Boolean(note.file_path) || isSafeHttpUrl(note.file_url)) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            className="h-8 px-3 text-xs"
                            onClick={() => handleDownloadNote(note)}
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
                {index === Math.min(3, notes.length - 1) && <AdSlot placement="notes" />}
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

      {/* Upload / Edit Note Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingNote ? 'Edit note' : 'Upload study note'}</DialogTitle>
            <DialogDescription>
              Allowed files: PDF, DOC, DOCX, PPT, PPTX, PNG, JPG, WEBP up to 15 MB.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(handleSaveNote)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input placeholder="Unit 2: Deadlock Prevention & Recovery" {...form.register('title')} />
              <FormFieldError message={form.formState.errors.title?.message} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Board (optional)</Label>
                <NativeSelect
                  value={modalBoardId}
                  onChange={(e) => {
                    const nextBoard = e.target.value;
                    form.setValue('board_id', nextBoard);
                    form.setValue('college_id', '');
                    form.setValue('branch_id', '');
                    setModalYearId('');
                    form.setValue('semester_id', '');
                    form.setValue('subject_id', '');
                  }}
                >
                  <option value="">All Boards</option>
                  {boards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>College (optional)</Label>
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
                  placeholder="Any College"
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

            <div className="space-y-1.5">
              <Label>Subject</Label>
              <SearchableCombobox
                value={form.watch('subject_id') || ''}
                onValueChange={(val) => form.setValue('subject_id', val, { shouldValidate: true })}
                options={modalSubjectOptions}
                placeholder={modalSubjects.length === 0 ? 'No subjects for this branch and semester' : 'Select subject'}
                searchPlaceholder="Search subject code or name..."
                emptyMessage="No MSBTE subjects found for this branch and semester yet."
              />
              <FormFieldError message={form.formState.errors.subject_id?.message} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Unit Number (optional)</Label>
                <Input type="number" min={1} max={10} placeholder="1–10" {...form.register('unit_number')} />
              </div>
              <div className="space-y-1.5">
                <Label>Topic (optional)</Label>
                <Input placeholder="Banker's Algorithm" {...form.register('topic')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Note Type</Label>
              <NativeSelect {...form.register('note_type')}>
                <option value="theory">Theory</option>
                <option value="practical">Practical</option>
              </NativeSelect>
              <p className="text-xs text-neutral-500">Choose how students should find and filter this note.</p>
              <FormFieldError message={form.formState.errors.note_type?.message} />
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea placeholder="Key derivations, diagrams, or exam tips included..." {...form.register('description')} />
            </div>

            <div className="space-y-1.5">
              <Label>
                {editingNote ? 'Replace File (optional)' : 'Document / Image File (required)'}
              </Label>
              <Input
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedFile(file);
                  setFileError(file ? validateLearningFile(file) : null);
                }}
              />
              <FormFieldError message={fileError ?? undefined} />
              {uploadProgress && (
                <p className="text-xs text-neutral-600">{uploadProgress}</p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting
                  ? 'Saving...'
                  : editingNote
                    ? 'Save changes'
                    : 'Upload note'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>



      <Dialog
        open={Boolean(docxPreviewNote)}
        onOpenChange={(open) => {
          if (!open) {
            setDocxPreviewNote(null);
            setDocxPreviewError(null);
          }
        }}
      >
        <DialogContent className="flex h-[92vh] max-h-[92vh] w-[calc(100%-1rem)] max-w-5xl flex-col gap-3 overflow-hidden p-4 sm:p-6">
          <DialogHeader className="shrink-0 pr-8">
            <DialogTitle>{docxPreviewNote?.title || 'Document preview'}</DialogTitle>
            <DialogDescription>
              DOCX preview · Your document stays in Backbench.
            </DialogDescription>
          </DialogHeader>
          {docxPreviewLoading && (
            <div className="flex min-h-24 items-center justify-center text-sm text-neutral-500">
              Loading document preview…
            </div>
          )}
          {docxPreviewError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {docxPreviewError}
            </div>
          )}
          <div
            ref={docxPreviewContainerRef}
            className="min-h-0 flex-1 overflow-auto rounded-lg border border-neutral-200 bg-neutral-100 p-2 sm:p-4 [&_.docx-wrapper]:!bg-neutral-100 [&_.docx]:!shadow-md"
          />
          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={() => setDocxPreviewNote(null)}>
              Close
            </Button>
            {docxPreviewNote && (
              <Button type="button" onClick={() => void handleDownloadNote(docxPreviewNote)}>
                <Download className="h-4 w-4" />
                Download DOCX
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReportDialog
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onReported={() => setSuccess('Report submitted for administrator review.')}
      />
    </div>
  );
}
