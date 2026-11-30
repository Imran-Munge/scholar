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
    if (orderCol !== 'id') {
      query = query.order('id', { ascending: true });
    }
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

async function fetchResilientRows<T>(
  table: string,
  selectExpr: string,
  fallbackSelectExpr: string,
  orderCol: string,
  onlyActive: boolean,
): Promise<{ rows: T[]; error: string | null }> {
  try {
    const rows = await fetchAllRows<T>(table, selectExpr, orderCol, onlyActive);
    return { rows, error: null };
  } catch (firstErr) {
    // Fallback if is_active column or join relationship doesn't exist yet in an older DB
    try {
      const rows = await fetchAllRows<T>(table, fallbackSelectExpr, orderCol, false);
      return { rows, error: null };
    } catch {
      return {
        rows: [],
        error: firstErr instanceof Error ? firstErr.message : `Unable to load ${table}`,
      };
    }
  }
}

function buildFallbackDiplomaYears(): DiplomaYear[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'year-1',
      name: 'First Year',
      year_number: 1,
      duration_label: 'Year 1 (Semesters 1–2)',
      is_lateral_entry: false,
      is_active: true,
      created_at: now,
    },
    {
      id: 'year-2',
      name: 'Second Year',
      year_number: 2,
      duration_label: 'Year 2 (Semesters 3–4)',
      is_lateral_entry: false,
      is_active: true,
      created_at: now,
    },
    {
      id: 'year-3',
      name: 'Third Year',
      year_number: 3,
      duration_label: 'Year 3 (Semesters 5–6)',
      is_lateral_entry: false,
      is_active: true,
      created_at: now,
    },
  ];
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

      const [boardRes, collegeRes, branchRes, ccRes, yearRes, semRes, subRes] =
        await Promise.all([
          fetchResilientRows<Board>('boards', '*', '*', 'name', onlyActive),
          fetchResilientRows<College>('colleges', '*, boards(*)', '*', 'name', onlyActive),
          fetchResilientRows<Branch>('branches', '*', '*', 'name', onlyActive),
          fetchResilientRows<CollegeCourse>('college_courses', '*', '*', 'college_id', onlyActive),
          fetchResilientRows<DiplomaYear>('diploma_years', '*', '*', 'year_number', onlyActive),
          fetchResilientRows<Semester>('semesters', '*, diploma_years(*)', '*', 'number', onlyActive),
          fetchResilientRows<Subject>(
            'subjects',
            '*, boards(*), branches(*), semesters(*)',
            '*',
            'code',
            onlyActive,
          ),
        ]);

      setBoards(boardRes.rows);
      setColleges(collegeRes.rows);
      setBranches(branchRes.rows);
      setCollegeCourses(ccRes.rows);

      // If diploma_years table isn't migrated yet, derive year buckets from semester numbers
      if (yearRes.rows.length > 0) {
        setDiplomaYears([...yearRes.rows].sort((a, b) => a.year_number - b.year_number));
        setSemesters([...semRes.rows].sort((a, b) => a.number - b.number));
      } else if (semRes.rows.length > 0) {
        const syntheticYears = buildFallbackDiplomaYears();
        setDiplomaYears(syntheticYears);
        setSemesters(
          [...semRes.rows]
            .sort((a, b) => a.number - b.number)
            .map((sem) => {
              if (sem.year_id) return sem;
              const yrNum = Math.min(3, Math.max(1, Math.ceil(sem.number / 2)));
              const matchedYear = syntheticYears.find((y) => y.year_number === yrNum);
              return { ...sem, year_id: matchedYear?.id ?? null };
            }),
        );
      } else {
        setDiplomaYears([]);
        setSemesters([]);
      }

      setSubjects(subRes.rows);

      // Report only core reference errors (colleges/branches/semesters) so non-blocking tables
      // like subjects (authenticated-only on signup) or optional tables don't mask dropdowns.
      const criticalErrors = [collegeRes.error, branchRes.error, semRes.error].filter(Boolean);
      if (criticalErrors.length > 0) {
        setError(criticalErrors.join(' · '));
      }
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
      return colleges.filter((c) => !c.board_id || c.board_id === boardId);
    },
    [colleges],
  );

  const getCoursesForCollege = useCallback(
    (collegeId?: string | null, fallbackAllWhenEmpty = true) => {
      if (!collegeId) {
        return fallbackAllWhenEmpty ? branches : [];
      }
      // If college_courses isn't populated yet in PostgreSQL, allow active branches instead of locking the dropdown
      if (collegeCourses.length === 0) {
        return branches;
      }
      const allowedIds = collegeCoursesMap.get(collegeId);
      if (!allowedIds || allowedIds.size === 0) return [];
      return branches.filter((b) => allowedIds.has(b.id));
    },
    [branches, collegeCourses.length, collegeCoursesMap],
  );

  const getSemestersForYear = useCallback(
    (yearId?: string | null) => {
      if (!yearId) return semesters;
      const matched = semesters.filter((s) => s.year_id === yearId);
      if (matched.length > 0) return matched;
      // Fallback match by year number if year_id is synthetic
      const yr = diplomaYears.find((y) => y.id === yearId);
      if (!yr) return semesters;
      return semesters.filter((s) => Math.ceil(s.number / 2) === yr.year_number);
    },
    [diplomaYears, semesters],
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
