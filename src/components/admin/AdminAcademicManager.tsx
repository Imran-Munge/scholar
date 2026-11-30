import { useMemo, useState } from 'react';
import { Ban, Pencil, Plus, RotateCcw, Search } from 'lucide-react';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase } from '@/src/lib/supabase';
import type { Board, Branch, College, DiplomaYear, Semester, Subject } from '@/src/types/database';
import { NoticeBanner } from '@/src/components/shared/Feedback';
import { SearchableCombobox } from '@/src/components/shared/SearchableCombobox';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NativeSelect } from '@/src/components/ui/select';

type EntitySection =
  | 'boards'
  | 'colleges'
  | 'courses'
  | 'mappings'
  | 'years_semesters'
  | 'subjects';

export function AdminAcademicManager() {
  const {
    boards,
    colleges,
    branches,
    collegeCourses,
    diplomaYears,
    semesters,
    subjects,
    loading,
    reload,
  } = useReferenceData({ includeInactive: true });

  const [section, setSection] = useState<EntitySection>('colleges');
  const [search, setSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Boards form state
  const [editingBoard, setEditingBoard] = useState<Board | null>(null);
  const [boardName, setBoardName] = useState('');
  const [boardCode, setBoardCode] = useState('');
  const [boardState, setBoardState] = useState('Maharashtra');
  const [boardCountry, setBoardCountry] = useState('India');

  // Colleges form state
  const [editingCollege, setEditingCollege] = useState<College | null>(null);
  const [collegeBoardId, setCollegeBoardId] = useState('');
  const [collegeCode, setCollegeCode] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [collegeCity, setCollegeCity] = useState('');
  const [collegeDistrict, setCollegeDistrict] = useState('');
  const [collegeState, setCollegeState] = useState('Maharashtra');
  const [collegeType, setCollegeType] = useState('Government');

  // Courses form state
  const [editingCourse, setEditingCourse] = useState<Branch | null>(null);
  const [courseName, setCourseName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseCategory, setCourseCategory] = useState('Computer & IT');

  // College-Course mapping state
  const [selectedCollegeForMap, setSelectedCollegeForMap] = useState('');
  const [selectedCourseToMap, setSelectedCourseToMap] = useState('');
  const [mappingDuration, setMappingDuration] = useState(3);

  // Year & Semester form state
  const [editingYear, setEditingYear] = useState<DiplomaYear | null>(null);
  const [yearName, setYearName] = useState('');
  const [yearNumber, setYearNumber] = useState(1);
  const [yearDurationLabel, setYearDurationLabel] = useState('');

  const [editingSem, setEditingSem] = useState<Semester | null>(null);
  const [semYearId, setSemYearId] = useState('');
  const [semNumber, setSemNumber] = useState(1);
  const [semName, setSemName] = useState('');

  // Subjects form state
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subBoardId, setSubBoardId] = useState('');
  const [subCourseId, setSubCourseId] = useState('');
  const [subSemesterId, setSubSemesterId] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subCredits, setSubCredits] = useState(4);

  const collegeOptions = useMemo(
    () =>
      colleges.map((c) => ({
        value: c.id,
        label: `${c.code ? `[${c.code}] ` : ''}${c.name}`,
        subtitle: [c.city, c.district, c.is_active ? 'Active' : 'Inactive'].filter(Boolean).join(' · '),
        keywords: `${c.code || ''} ${c.city || ''} ${c.district || ''}`,
      })),
    [colleges],
  );

  const courseOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: `${b.short_name || b.code} — ${b.name}`,
        subtitle: `${b.category || b.degree_type} · ${b.is_active ? 'Active' : 'Inactive'}`,
        keywords: `${b.code} ${b.short_name || ''} ${b.category || ''}`,
      })),
    [branches],
  );

  const filteredColleges = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = !q
      ? colleges
      : colleges.filter((c) =>
          `${c.name} ${c.code || ''} ${c.city || ''} ${c.district || ''} ${c.type || ''}`
            .toLowerCase()
            .includes(q),
        );
    return list.slice(0, 60);
  }, [colleges, search]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return !q
      ? branches
      : branches.filter((b) =>
          `${b.name} ${b.code} ${b.short_name || ''} ${b.category || ''}`.toLowerCase().includes(q),
        );
  }, [branches, search]);

  const selectedCollegeMappings = useMemo(
    () =>
      collegeCourses
        .filter((cc) => cc.college_id === selectedCollegeForMap)
        .map((cc) => ({
          ...cc,
          course: branches.find((b) => b.id === cc.course_id) || null,
        })),
    [branches, collegeCourses, selectedCollegeForMap],
  );

  const toggleActive = async (
    table: 'boards' | 'colleges' | 'branches' | 'college_courses' | 'diploma_years' | 'semesters' | 'subjects',
    id: string,
    nextActive: boolean,
    label: string,
  ) => {
    if (!supabase) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { error } = await supabase.from(table).update({ is_active: nextActive }).eq('id', id);
      if (error) throw error;
      setStatusMsg(`${label} ${nextActive ? 'restored' : 'deactivated'}.`);
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update status');
    }
  };

  const handleSaveBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !boardName.trim() || !boardCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = {
        name: boardName.trim(),
        code: boardCode.trim().toUpperCase(),
        state: boardState.trim() || null,
        country: boardCountry.trim() || 'India',
      };
      if (editingBoard) {
        const { error } = await supabase.from('boards').update(payload).eq('id', editingBoard.id);
        if (error) throw error;
        setStatusMsg('Board updated.');
      } else {
        const { error } = await supabase.from('boards').insert({ ...payload, is_active: true });
        if (error) throw error;
        setStatusMsg('Board added.');
      }
      setEditingBoard(null);
      setBoardName('');
      setBoardCode('');
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save board');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !collegeName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = {
        board_id: collegeBoardId || boards.find((b) => b.code === 'MSBTE')?.id || null,
        code: collegeCode.trim() || null,
        name: collegeName.trim(),
        city: collegeCity.trim() || null,
        district: collegeDistrict.trim() || null,
        state: collegeState.trim() || 'Maharashtra',
        type: collegeType.trim() || null,
      };
      if (editingCollege) {
        const { error } = await supabase
          .from('colleges')
          .update(payload)
          .eq('id', editingCollege.id);
        if (error) throw error;
        setStatusMsg('College updated.');
      } else {
        const { error } = await supabase.from('colleges').insert({ ...payload, is_active: true });
        if (error) throw error;
        setStatusMsg('College added.');
      }
      setEditingCollege(null);
      setCollegeCode('');
      setCollegeName('');
      setCollegeCity('');
      setCollegeDistrict('');
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save college');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !courseName.trim() || !courseCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const normalizedCode = courseCode.trim().toUpperCase();
      const payload = {
        name: courseName.trim(),
        code: normalizedCode,
        short_name: normalizedCode,
        category: courseCategory.trim() || 'Engineering & Technology',
        degree_type: 'Diploma',
      };
      if (editingCourse) {
        const { error } = await supabase
          .from('branches')
          .update(payload)
          .eq('id', editingCourse.id);
        if (error) throw error;
        setStatusMsg('Course updated.');
      } else {
        const { error } = await supabase.from('branches').insert({ ...payload, is_active: true });
        if (error) throw error;
        setStatusMsg('Course added.');
      }
      setEditingCourse(null);
      setCourseName('');
      setCourseCode('');
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save course');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedCollegeForMap || !selectedCourseToMap) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { error } = await supabase.from('college_courses').upsert(
        {
          college_id: selectedCollegeForMap,
          course_id: selectedCourseToMap,
          duration_years: mappingDuration,
          is_active: true,
        },
        { onConflict: 'college_id,course_id' },
      );
      if (error) throw error;
      setSelectedCourseToMap('');
      setStatusMsg('Course linked to college.');
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to map course to college');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !yearName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = {
        name: yearName.trim(),
        year_number: Number(yearNumber),
        duration_label: yearDurationLabel.trim() || `Year ${yearNumber}`,
      };
      if (editingYear) {
        const { error } = await supabase
          .from('diploma_years')
          .update(payload)
          .eq('id', editingYear.id);
        if (error) throw error;
        setStatusMsg('Academic year updated.');
      } else {
        const { error } = await supabase
          .from('diploma_years')
          .insert({ ...payload, is_active: true });
        if (error) throw error;
        setStatusMsg('Academic year added.');
      }
      setEditingYear(null);
      setYearName('');
      setYearDurationLabel('');
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save academic year');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !semName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const num = Number(semNumber);
      const payload = {
        year_id: semYearId || null,
        number: num,
        semester_number: num,
        label: semName.trim(),
        name: semName.trim(),
      };
      if (editingSem) {
        const { error } = await supabase
          .from('semesters')
          .update(payload)
          .eq('id', editingSem.id);
        if (error) throw error;
        setStatusMsg('Semester updated.');
      } else {
        const { error } = await supabase.from('semesters').insert({ ...payload, is_active: true });
        if (error) throw error;
        setStatusMsg('Semester added.');
      }
      setEditingSem(null);
      setSemName('');
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save semester');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !subName.trim() || !subCode.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = {
        board_id: subBoardId || boards.find((b) => b.code === 'MSBTE')?.id || null,
        branch_id: subCourseId || null,
        semester_id: subSemesterId || null,
        code: subCode.trim().toUpperCase(),
        name: subName.trim(),
        credits: Number(subCredits) || 4,
      };
      if (editingSubject) {
        const { error } = await supabase
          .from('subjects')
          .update(payload)
          .eq('id', editingSubject.id);
        if (error) throw error;
        setStatusMsg('Subject updated.');
      } else {
        const { error } = await supabase.from('subjects').insert({ ...payload, is_active: true });
        if (error) throw error;
        setStatusMsg('Subject added.');
      }
      setEditingSubject(null);
      setSubCode('');
      setSubName('');
      await reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save subject');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: EntitySection; label: string }[] = [
    { id: 'boards', label: `Boards (${boards.length})` },
    { id: 'colleges', label: `Colleges (${colleges.length})` },
    { id: 'courses', label: `Courses (${branches.length})` },
    { id: 'mappings', label: `College Courses (${collegeCourses.length})` },
    { id: 'years_semesters', label: 'Years & Semesters' },
    { id: 'subjects', label: `Subjects (${subjects.length})` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSection(t.id);
              setSearch('');
            }}
            className={`tactile-button rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
              section === t.id
                ? 'border-neutral-900 bg-neutral-900 text-white'
                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {errorMsg && <NoticeBanner tone="error" message={errorMsg} />}
      {statusMsg && <NoticeBanner tone="success" message={statusMsg} />}
      {loading && <p className="text-xs text-neutral-500">Syncing academic reference records...</p>}

      {section === 'boards' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{editingBoard ? 'Edit board' : 'Add board'}</CardTitle>
              <CardDescription>Supports state-level technical boards and autonomous systems.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveBoard} className="space-y-3">
                <div className="space-y-1">
                  <Label>Board Name</Label>
                  <Input value={boardName} onChange={(e) => setBoardName(e.target.value)} placeholder="Maharashtra State Board of Technical Education" required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Code</Label>
                    <Input value={boardCode} onChange={(e) => setBoardCode(e.target.value)} placeholder="MSBTE" required />
                  </div>
                  <div className="space-y-1">
                    <Label>State</Label>
                    <Input value={boardState} onChange={(e) => setBoardState(e.target.value)} placeholder="Maharashtra" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Country</Label>
                  <Input value={boardCountry} onChange={(e) => setBoardCountry(e.target.value)} placeholder="India" />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving}>
                    <Plus className="h-3.5 w-3.5" />
                    {editingBoard ? 'Update board' : 'Add board'}
                  </Button>
                  {editingBoard && (
                    <Button type="button" size="sm" variant="outline" onClick={() => { setEditingBoard(null); setBoardName(''); setBoardCode(''); }}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">Registered Boards</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-neutral-100">
              {boards.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-neutral-950">
                      {b.code} — {b.name}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {[b.state, b.country, b.is_active ? 'Active' : 'Inactive'].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBoard(b);
                        setBoardName(b.name);
                        setBoardCode(b.code);
                        setBoardState(b.state || '');
                        setBoardCountry(b.country || 'India');
                      }}
                      className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                      title="Edit board"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleActive('boards', b.id, !b.is_active, b.code)}
                    >
                      {b.is_active ? <Ban className="h-3 w-3" /> : <RotateCcw className="h-3 w-3" />}
                      {b.is_active ? 'Deactivate' : 'Restore'}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {section === 'colleges' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{editingCollege ? 'Edit college' : 'Add college'}</CardTitle>
              <CardDescription>Manage official DTE institute codes, districts, and types.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveCollege} className="space-y-3">
                <div className="space-y-1">
                  <Label>Board</Label>
                  <NativeSelect value={collegeBoardId} onChange={(e) => setCollegeBoardId(e.target.value)}>
                    <option value="">Default (MSBTE)</option>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>DTE Code</Label>
                    <Input value={collegeCode} onChange={(e) => setCollegeCode(e.target.value)} placeholder="06006" />
                  </div>
                  <div className="space-y-1">
                    <Label>Type</Label>
                    <NativeSelect value={collegeType} onChange={(e) => setCollegeType(e.target.value)}>
                      <option value="Government">Government</option>
                      <option value="Government · Autonomous">Government · Autonomous</option>
                      <option value="Government-Aided">Government-Aided</option>
                      <option value="Government-Aided · Autonomous">Government-Aided · Autonomous</option>
                      <option value="Un-Aided">Un-Aided</option>
                      <option value="Un-Aided · Autonomous">Un-Aided · Autonomous</option>
                      <option value="University">University</option>
                    </NativeSelect>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Institute Name</Label>
                  <Input value={collegeName} onChange={(e) => setCollegeName(e.target.value)} placeholder="Government Polytechnic, Pune" required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>City / Taluka</Label>
                    <Input value={collegeCity} onChange={(e) => setCollegeCity(e.target.value)} placeholder="Pune" />
                  </div>
                  <div className="space-y-1">
                    <Label>District</Label>
                    <Input value={collegeDistrict} onChange={(e) => setCollegeDistrict(e.target.value)} placeholder="Pune" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>State</Label>
                  <Input value={collegeState} onChange={(e) => setCollegeState(e.target.value)} placeholder="Maharashtra" />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving}>
                    <Plus className="h-3.5 w-3.5" />
                    {editingCollege ? 'Update college' : 'Add college'}
                  </Button>
                  {editingCollege && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingCollege(null);
                        setCollegeCode('');
                        setCollegeName('');
                        setCollegeCity('');
                        setCollegeDistrict('');
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <CardTitle className="text-sm">Institutes ({colleges.length})</CardTitle>
                <div className="relative w-full sm:w-72">
                  <Search className="h-3.5 w-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by name, code, city, district..."
                    className="pl-8 h-9 text-xs"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-neutral-100 max-h-[480px] overflow-y-auto">
              {filteredColleges.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-950 truncate">
                      {c.code ? `[${c.code}] ` : ''}
                      {c.name}
                    </p>
                    <p className="text-xs text-neutral-500 truncate">
                      {[c.city, c.district, c.type, c.is_active ? 'Active' : 'Inactive']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCollege(c);
                        setCollegeBoardId(c.board_id || '');
                        setCollegeCode(c.code || '');
                        setCollegeName(c.name);
                        setCollegeCity(c.city || '');
                        setCollegeDistrict(c.district || '');
                        setCollegeState(c.state || 'Maharashtra');
                        setCollegeType(c.type || 'Government');
                      }}
                      className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                      title="Edit college"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleActive('colleges', c.id, !c.is_active, c.name)}
                    >
                      {c.is_active ? 'Deactivate' : 'Restore'}
                    </Button>
                  </div>
                </div>
              ))}
              {colleges.length > 60 && !search.trim() && (
                <p className="pt-3 text-xs text-neutral-500">
                  Showing first 60 of {colleges.length} institutes. Search by name, code, city, or district.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {section === 'courses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{editingCourse ? 'Edit course' : 'Add course'}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveCourse} className="space-y-3">
                <div className="space-y-1">
                  <Label>Course / Department Name</Label>
                  <Input value={courseName} onChange={(e) => setCourseName(e.target.value)} placeholder="Computer Engineering" required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Short Code</Label>
                    <Input value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="CO" required />
                  </div>
                  <div className="space-y-1">
                    <Label>Category</Label>
                    <Input value={courseCategory} onChange={(e) => setCourseCategory(e.target.value)} placeholder="Computer & IT" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving}>
                    <Plus className="h-3.5 w-3.5" />
                    {editingCourse ? 'Update course' : 'Add course'}
                  </Button>
                  {editingCourse && (
                    <Button type="button" size="sm" variant="outline" onClick={() => { setEditingCourse(null); setCourseName(''); setCourseCode(''); }}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <CardTitle className="text-sm">Courses ({branches.length})</CardTitle>
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search course name or code..."
                  className="sm:w-64 h-9 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-neutral-100 max-h-[480px] overflow-y-auto">
              {filteredCourses.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-neutral-950">
                      {b.short_name || b.code} — {b.name}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {[b.category, b.degree_type, b.is_active ? 'Active' : 'Inactive'].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourse(b);
                        setCourseName(b.name);
                        setCourseCode(b.code);
                        setCourseCategory(b.category || '');
                      }}
                      className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleActive('branches', b.id, !b.is_active, b.name)}
                    >
                      {b.is_active ? 'Deactivate' : 'Restore'}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {section === 'mappings' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">College-Course Offerings</CardTitle>
            <CardDescription>
              Select a college to inspect, add, deactivate, or restore its offered diploma courses.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div className="md:col-span-2 space-y-1">
                <Label>Select College</Label>
                <SearchableCombobox
                  value={selectedCollegeForMap}
                  onValueChange={setSelectedCollegeForMap}
                  options={collegeOptions}
                  placeholder="Search college by name, DTE code, city, or district..."
                  searchPlaceholder="Search institute..."
                />
              </div>
              <div className="space-y-1">
                <Label>Duration (Years)</Label>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={mappingDuration}
                  onChange={(e) => setMappingDuration(Number(e.target.value) || 3)}
                />
              </div>
            </div>

            {selectedCollegeForMap && (
              <>
                <form onSubmit={handleAddMapping} className="flex flex-col sm:flex-row gap-2 items-end">
                  <div className="flex-1 w-full space-y-1">
                    <Label>Add Course Offering to Selected College</Label>
                    <SearchableCombobox
                      value={selectedCourseToMap}
                      onValueChange={setSelectedCourseToMap}
                      options={courseOptions}
                      placeholder="Select course to link..."
                      searchPlaceholder="Search course..."
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={saving || !selectedCourseToMap}>
                    <Plus className="h-3.5 w-3.5" />
                    Link course
                  </Button>
                </form>

                <div className="divide-y divide-neutral-100 border-t border-neutral-100 pt-2">
                  {selectedCollegeMappings.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-3">No courses mapped to this institute yet.</p>
                  ) : (
                    selectedCollegeMappings.map((m) => (
                      <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-neutral-950">
                            {m.course ? `${m.course.short_name || m.course.code} — ${m.course.name}` : m.course_id}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {m.duration_years} years · {m.is_active ? 'Active' : 'Inactive'}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toggleActive(
                              'college_courses',
                              m.id,
                              !m.is_active,
                              m.course?.name || 'Mapping',
                            )
                          }
                        >
                          {m.is_active ? 'Deactivate' : 'Restore'}
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {section === 'years_semesters' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Diploma Years</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleSaveYear} className="space-y-2 border-b border-neutral-100 pb-4">
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    value={yearName}
                    onChange={(e) => setYearName(e.target.value)}
                    placeholder="First Year"
                    required
                  />
                  <Input
                    type="number"
                    min={1}
                    max={4}
                    value={yearNumber}
                    onChange={(e) => setYearNumber(Number(e.target.value) || 1)}
                    required
                  />
                  <Input
                    value={yearDurationLabel}
                    onChange={(e) => setYearDurationLabel(e.target.value)}
                    placeholder="Year 1 (Sem 1–2)"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving}>
                    {editingYear ? 'Update year' : 'Add year'}
                  </Button>
                  {editingYear && (
                    <Button type="button" size="sm" variant="outline" onClick={() => { setEditingYear(null); setYearName(''); }}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
              <div className="divide-y divide-neutral-100">
                {diplomaYears.map((y) => (
                  <div key={y.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-neutral-950">
                        Year {y.year_number} — {y.name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {y.duration_label} · {y.is_active ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingYear(y);
                          setYearName(y.name);
                          setYearNumber(y.year_number);
                          setYearDurationLabel(y.duration_label);
                        }}
                        className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleActive('diploma_years', y.id, !y.is_active, y.name)}
                      >
                        {y.is_active ? 'Deactivate' : 'Restore'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Semesters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleSaveSemester} className="space-y-2 border-b border-neutral-100 pb-4">
                <div className="grid grid-cols-3 gap-2">
                  <NativeSelect value={semYearId} onChange={(e) => setSemYearId(e.target.value)}>
                    <option value="">Year...</option>
                    {diplomaYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </NativeSelect>
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={semNumber}
                    onChange={(e) => setSemNumber(Number(e.target.value) || 1)}
                    required
                  />
                  <Input
                    value={semName}
                    onChange={(e) => setSemName(e.target.value)}
                    placeholder="Semester 1"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving}>
                    {editingSem ? 'Update semester' : 'Add semester'}
                  </Button>
                  {editingSem && (
                    <Button type="button" size="sm" variant="outline" onClick={() => { setEditingSem(null); setSemName(''); }}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
              <div className="divide-y divide-neutral-100">
                {semesters.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-neutral-950">
                        {s.name || s.label} (#{s.semester_number || s.number})
                      </p>
                      <p className="text-xs text-neutral-500">
                        {s.diploma_years?.name || 'Unmapped'} · {s.is_active ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSem(s);
                          setSemYearId(s.year_id || '');
                          setSemNumber(s.semester_number || s.number);
                          setSemName(s.name || s.label);
                        }}
                        className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          toggleActive('semesters', s.id, !s.is_active, s.name || s.label)
                        }
                      >
                        {s.is_active ? 'Deactivate' : 'Restore'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {section === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{editingSubject ? 'Edit subject' : 'Add official subject'}</CardTitle>
              <CardDescription>Link verified MSBTE / DTE syllabus subjects to Board, Course, and Semester.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveSubject} className="space-y-3">
                <div className="space-y-1">
                  <Label>Board</Label>
                  <NativeSelect value={subBoardId} onChange={(e) => setSubBoardId(e.target.value)}>
                    <option value="">Default (MSBTE)</option>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label>Course / Department</Label>
                  <SearchableCombobox
                    value={subCourseId}
                    onValueChange={setSubCourseId}
                    options={courseOptions}
                    placeholder="Select course..."
                    searchPlaceholder="Search course..."
                  />
                </div>
                <div className="space-y-1">
                  <Label>Semester</Label>
                  <NativeSelect value={subSemesterId} onChange={(e) => setSubSemesterId(e.target.value)}>
                    <option value="">Select semester...</option>
                    {semesters.filter((s) => s.is_active).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name || s.label}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Subject Code</Label>
                    <Input value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="313301" required />
                  </div>
                  <div className="space-y-1">
                    <Label>Credits</Label>
                    <Input type="number" min={1} max={10} value={subCredits} onChange={(e) => setSubCredits(Number(e.target.value) || 4)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Subject Name</Label>
                  <Input value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Data Structure Using C" required />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={saving}>
                    <Plus className="h-3.5 w-3.5" />
                    {editingSubject ? 'Update subject' : 'Add subject'}
                  </Button>
                  {editingSubject && (
                    <Button type="button" size="sm" variant="outline" onClick={() => { setEditingSubject(null); setSubCode(''); setSubName(''); }}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">Registered Subjects ({subjects.length})</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-neutral-100">
              {subjects.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4">
                  No official subjects seeded yet. Add verified MSBTE syllabus subjects using the form on the left.
                </p>
              ) : (
                subjects.map((sub) => (
                  <div key={sub.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-neutral-950">
                        {sub.code} — {sub.name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {[
                          sub.boards?.code,
                          sub.branches?.short_name || sub.branches?.code,
                          sub.semesters?.name || sub.semesters?.label,
                          sub.is_active ? 'Active' : 'Inactive',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubject(sub);
                          setSubBoardId(sub.board_id || '');
                          setSubCourseId(sub.branch_id || '');
                          setSubSemesterId(sub.semester_id || '');
                          setSubCode(sub.code);
                          setSubName(sub.name);
                          setSubCredits(sub.credits);
                        }}
                        className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleActive('subjects', sub.id, !sub.is_active, sub.code)}
                      >
                        {sub.is_active ? 'Deactivate' : 'Restore'}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
