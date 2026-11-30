import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import type {
  Board,
  Branch,
  College,
  CollegeCourse,
  DiplomaYear,
  Semester,
  Subject,
} from '@/src/types/database';

export interface UseReferenceDataOptions {
  includeInactive?: boolean;
}

export interface ReferenceDataState {
  boards: Board[];
  colleges: College[];
  branches: Branch[];
  courses: Branch[];
  collegeCourses: CollegeCourse[];
  diplomaYears: DiplomaYear[];
  semesters: Semester[];
  subjects: Subject[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  getCollegesForBoard: (boardId?: string | null) => College[];
  getCoursesForCollege: (collegeId?: string | null, fallbackAllWhenEmpty?: boolean) => Branch[];
  getSemestersForYear: (yearId?: string | null) => Semester[];
  getSubjectsForContext: (params: {
    boardId?: string | null;
    courseId?: string | null;
    semesterId?: string | null;
  }) => Subject[];
}

async function fetchAllRows<T>(
  table: string,
  selectExpr: string,
  orderCol: string,
  onlyActive: boolean,
): Promise<T[]> {
  if (!supabase) return [];
  const PAGE = 1000;
  let from = 0;
  const all: T[] = [];

  while (true) {
    let query = supabase.from(table).select(selectExpr).order(orderCol, { ascending: true });
    if (onlyActive) {
      query = query.eq('is_active', true);
    }
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) throw error;
    const rows = (data as T[]) ?? [];
    all.push(...rows);
    if (rows.length < PAGE) break;
    from += PAGE;
  }

  return all;
}

export function useReferenceData(options?: UseReferenceDataOptions): ReferenceDataState {
  const includeInactive = Boolean(options?.includeInactive);

  const [boards, setBoards] = useState<Board[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [collegeCourses, setCollegeCourses] = useState<CollegeCourse[]>([]);
  const [diplomaYears, setDiplomaYears] = useState<DiplomaYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const onlyActive = !includeInactive;

      const [boardRows, collegeRows, branchRows, ccRows, yearRows, semRows, subRows] =
        await Promise.all([
          fetchAllRows<Board>('boards', '*', 'name', onlyActive),
          fetchAllRows<College>('colleges', '*, boards(*)', 'name', onlyActive),
          fetchAllRows<Branch>('branches', '*', 'name', onlyActive),
          fetchAllRows<CollegeCourse>('college_courses', '*', 'college_id', onlyActive),
          fetchAllRows<DiplomaYear>('diploma_years', '*', 'year_number', onlyActive),
          fetchAllRows<Semester>('semesters', '*, diploma_years(*)', 'number', onlyActive),
          fetchAllRows<Subject>('subjects', '*, boards(*), branches(*), semesters(*)', 'code', onlyActive),
        ]);

      setBoards(boardRows);
      setColleges(collegeRows);
      setBranches(branchRows);
      setCollegeCourses(ccRows);
      setDiplomaYears(yearRows);
      setSemesters(semRows);
      setSubjects(subRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reference data');
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    void load();
  }, [load]);

  const collegeCoursesMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const cc of collegeCourses) {
      if (!includeInactive && !cc.is_active) continue;
      if (!map.has(cc.college_id)) map.set(cc.college_id, new Set());
      map.get(cc.college_id)!.add(cc.course_id);
    }
    return map;
  }, [collegeCourses, includeInactive]);

  const getCollegesForBoard = useCallback(
    (boardId?: string | null) => {
      if (!boardId) return colleges;
      const selectedBoard = boards.find((b) => b.id === boardId);
      if (selectedBoard?.code === 'AUTONOMOUS') {
        // Autonomous polytechnics in Maharashtra may be tagged with Autonomous type under MSBTE or Autonomous board
        return colleges.filter(
          (c) => c.board_id === boardId || (c.type || '').toLowerCase().includes('autonomous'),
        );
      }
      return colleges.filter((c) => !c.board_id || c.board_id === boardId);
    },
    [boards, colleges],
  );

  const getCoursesForCollege = useCallback(
    (collegeId?: string | null, fallbackAllWhenEmpty = true) => {
      if (!collegeId) {
        return fallbackAllWhenEmpty ? branches : [];
      }
      const allowedIds = collegeCoursesMap.get(collegeId);
      if (!allowedIds || allowedIds.size === 0) return [];
      return branches.filter((b) => allowedIds.has(b.id));
    },
    [branches, collegeCoursesMap],
  );

  const getSemestersForYear = useCallback(
    (yearId?: string | null) => {
      if (!yearId) return semesters;
      return semesters.filter((s) => s.year_id === yearId);
    },
    [semesters],
  );

  const getSubjectsForContext = useCallback(
    ({
      boardId,
      courseId,
      semesterId,
    }: {
      boardId?: string | null;
      courseId?: string | null;
      semesterId?: string | null;
    }) => {
      return subjects.filter((sub) => {
        if (boardId && sub.board_id && sub.board_id !== boardId) return false;
        if (courseId && sub.branch_id && sub.branch_id !== courseId) return false;
        if (semesterId && sub.semester_id && sub.semester_id !== semesterId) return false;
        return true;
      });
    },
    [subjects],
  );

  return {
    boards,
    colleges,
    branches,
    courses: branches,
    collegeCourses,
    diplomaYears,
    semesters,
    subjects,
    loading,
    error,
    reload: load,
    getCollegesForBoard,
    getCoursesForCollege,
    getSemestersForYear,
    getSubjectsForContext,
  };
}
