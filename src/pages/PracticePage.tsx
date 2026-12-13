import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Award, Calendar, CheckCircle2, Circle, Plus, Target, Trash2 } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase } from '@/src/lib/supabase';
import { formatShortDate } from '@/src/lib/utils';
import { studyPlanSchema } from '@/src/lib/validators';
import type { Profile, Quiz, QuizAttempt, QuizQuestion, StudyPlan } from '@/src/types/database';

type PublicQuizQuestion = Omit<QuizQuestion, 'correct_option_index'>;
import { EmptyState, FormFieldError, ListSkeleton, NoticeBanner, PageHeader } from '@/src/components/shared/Feedback';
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

export function PracticePage() {
  const { user, profile, refreshProfile, hasPermission } = useAuth();
  const { subjects } = useReferenceData();
  const [tab, setTab] = useState<'quizzes' | 'study-planner' | 'leaderboards'>('quizzes');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [leaderboard, setLeaderboard] = useState<Profile[]>([]);

  // Active quiz runner state
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<PublicQuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Study planner modal
  const [planModalOpen, setPlanModalOpen] = useState(false);

  // Quiz builder modal (for mentors/toppers/admins)
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizSubject, setNewQuizSubject] = useState('');
  const [newQuizDuration, setNewQuizDuration] = useState(15);
  const [draftQuestion, setDraftQuestion] = useState('');
  const [draftOptA, setDraftOptA] = useState('');
  const [draftOptB, setDraftOptB] = useState('');
  const [draftOptC, setDraftOptC] = useState('');
  const [draftOptD, setDraftOptD] = useState('');
  const [draftCorrect, setDraftCorrect] = useState(0);

  const canCreateQuiz =
    hasPermission('admin.content.moderate') ||
    (profile?.is_verified === true && (profile.role === 'mentor' || profile.role === 'topper'));

  const loadPractice = useCallback(async () => {
    if (!supabase || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [quizRes, attRes, planRes, lbRes] = await Promise.all([
        supabase
          .from('quizzes')
          .select('*, subjects(*)')
          .eq('is_published', true)
          .order('created_at', { ascending: false }),
        supabase
          .from('quiz_attempts')
          .select('*, quizzes(id, title)')
          .eq('user_id', user.id)
          .order('completed_at', { ascending: false }),
        supabase
          .from('study_plans')
          .select('*, subjects(*)')
          .eq('user_id', user.id)
          .order('target_date', { ascending: true }),
        supabase
          .from('profiles')
          .select('id, name, username, role, college_id, branch_id, semester_id, headline, bio, avatar_path, avatar_url, github_url, linkedin_url, portfolio_url, points, is_verified, created_at, updated_at, board_id, course_id, year_id, colleges(*), branches!profiles_branch_id_fkey(*)')
          .order('points', { ascending: false })
          .limit(25),
      ]);

      if (quizRes.error) throw quizRes.error;
      if (attRes.error) throw attRes.error;
      if (planRes.error) throw planRes.error;
      if (lbRes.error) throw lbRes.error;

      setQuizzes((quizRes.data as Quiz[]) ?? []);
      setAttempts((attRes.data as QuizAttempt[]) ?? []);
      setStudyPlans((planRes.data as StudyPlan[]) ?? []);
      setLeaderboard((lbRes.data as unknown as Profile[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load practice tools');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadPractice();
  }, [loadPractice]);

  const planForm = useForm<z.infer<typeof studyPlanSchema>>({
    resolver: zodResolver(studyPlanSchema) as never,
    defaultValues: { priority: 'medium' },
  });

  const handleCreateStudyPlan = async (values: z.infer<typeof studyPlanSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('study_plans').insert({
        user_id: user.id,
        title: values.title,
        subject_id: values.subject_id || null,
        target_date: values.target_date,
        priority: values.priority,
        notes: values.notes || null,
        status: 'pending',
      });
      if (insertErr) throw insertErr;
      planForm.reset();
      setPlanModalOpen(false);
      await loadPractice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add study plan');
    }
  };

  const handleTogglePlanStatus = async (plan: StudyPlan) => {
    if (!supabase) return;
    const nextStatus =
      plan.status === 'pending'
        ? 'in_progress'
        : plan.status === 'in_progress'
          ? 'completed'
          : 'pending';
    await supabase.from('study_plans').update({ status: nextStatus }).eq('id', plan.id);
    await loadPractice();
  };

  const handleDeletePlan = async (planId: string) => {
    if (!supabase) return;
    await supabase.from('study_plans').delete().eq('id', planId);
    await loadPractice();
  };

  const handleStartQuiz = async (quiz: Quiz) => {
    if (!supabase) return;
    setError(null);
    const { data, error: qErr } = await supabase
      .from('quiz_questions')
      .select('id, quiz_id, question_text, options, marks, order_index, created_at')
      .eq('quiz_id', quiz.id)
      .order('order_index', { ascending: true });
    if (qErr) {
      setError(qErr.message);
      return;
    }
    setActiveQuiz(quiz);
    setActiveQuestions((data as PublicQuizQuestion[]) ?? []);
    setAnswers({});
  };

  const handleSubmitQuiz = async () => {
    if (!supabase || !user?.id || !activeQuiz) return;
    setSubmittingQuiz(true);
    try {
      const { error: insertErr } = await supabase.from('quiz_attempts').insert({
        quiz_id: activeQuiz.id,
        user_id: user.id,
        answers,
      });
      if (insertErr) throw insertErr;

      // The database grades the attempt and awards points atomically.
      await refreshProfile();

      setActiveQuiz(null);
      setActiveQuestions([]);
      await loadPractice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit quiz attempt');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user?.id || !newQuizTitle.trim() || !draftQuestion.trim()) return;
    setError(null);
    try {
      const { data: createdQuiz, error: quizErr } = await supabase
        .from('quizzes')
        .insert({
          title: newQuizTitle.trim(),
          subject_id: newQuizSubject || null,
          created_by: user.id,
          duration_minutes: newQuizDuration,
          total_marks: 10,
          is_published: true,
        })
        .select('*')
        .single();
      if (quizErr) throw quizErr;

      const options = [draftOptA, draftOptB, draftOptC, draftOptD].map((o) => o.trim()).filter(Boolean);
      const { error: qErr } = await supabase.from('quiz_questions').insert({
        quiz_id: (createdQuiz as Quiz).id,
        question_text: draftQuestion.trim(),
        options: options.length >= 2 ? options : ['Option A', 'Option B'],
        correct_option_index: draftCorrect,
        marks: 10,
        order_index: 1,
      });
      if (qErr) throw qErr;

      setNewQuizTitle('');
      setDraftQuestion('');
      setDraftOptA('');
      setDraftOptB('');
      setDraftOptC('');
      setDraftOptD('');
      setQuizModalOpen(false);
      await loadPractice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create quiz');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Practice"
        description="Test subject mastery with quizzes, organize revision in your study planner, and view peer rankings."
        action={
          tab === 'study-planner' ? (
            <Dialog open={planModalOpen} onOpenChange={setPlanModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Add study task
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>New study task</DialogTitle>
                  <DialogDescription>Schedule a topic or revision milestone.</DialogDescription>
                </DialogHeader>
                <form onSubmit={planForm.handleSubmit(handleCreateStudyPlan)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Task Title</Label>
                    <Input placeholder="Revise B+ Trees & Indexing" {...planForm.register('title')} />
                    <FormFieldError message={planForm.formState.errors.title?.message} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Subject (optional)</Label>
                      <NativeSelect {...planForm.register('subject_id')}>
                        <option value="">General</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} · {s.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Priority</Label>
                      <NativeSelect {...planForm.register('priority')}>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </NativeSelect>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Target Date</Label>
                    <Input type="date" {...planForm.register('target_date')} />
                    <FormFieldError message={planForm.formState.errors.target_date?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Notes (optional)</Label>
                    <Textarea placeholder="Chapters or problem sets to complete..." {...planForm.register('notes')} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setPlanModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={planForm.formState.isSubmitting}>
                      Save task
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : tab === 'quizzes' && canCreateQuiz ? (
            <Dialog open={quizModalOpen} onOpenChange={setQuizModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Create quiz
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create practice quiz</DialogTitle>
                  <DialogDescription>Publish a practice quiz for students.</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateQuiz} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Quiz Title</Label>
                    <Input
                      value={newQuizTitle}
                      onChange={(e) => setNewQuizTitle(e.target.value)}
                      placeholder="Operating Systems Deadlock Quiz"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Subject</Label>
                      <NativeSelect
                        value={newQuizSubject}
                        onChange={(e) => setNewQuizSubject(e.target.value)}
                      >
                        <option value="">General</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} · {s.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Duration (min)</Label>
                      <Input
                        type="number"
                        value={newQuizDuration}
                        onChange={(e) => setNewQuizDuration(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Question 1</Label>
                    <Textarea
                      value={draftQuestion}
                      onChange={(e) => setDraftQuestion(e.target.value)}
                      placeholder="Which condition is NOT necessary for a deadlock?"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={draftOptA}
                      onChange={(e) => setDraftOptA(e.target.value)}
                      placeholder="Option A"
                      required
                    />
                    <Input
                      value={draftOptB}
                      onChange={(e) => setDraftOptB(e.target.value)}
                      placeholder="Option B"
                      required
                    />
                    <Input
                      value={draftOptC}
                      onChange={(e) => setDraftOptC(e.target.value)}
                      placeholder="Option C"
                    />
                    <Input
                      value={draftOptD}
                      onChange={(e) => setDraftOptD(e.target.value)}
                      placeholder="Option D"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Correct Option Index (0 = A, 1 = B, 2 = C, 3 = D)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={3}
                      value={draftCorrect}
                      onChange={(e) => setDraftCorrect(Number(e.target.value))}
                    />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setQuizModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit">Publish quiz</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : undefined
        }
      />

      {error && <NoticeBanner tone="error" message={error} />}

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="quizzes">Quizzes</TabsTrigger>
          <TabsTrigger value="study-planner">Study Planner</TabsTrigger>
          <TabsTrigger value="leaderboards">Leaderboards</TabsTrigger>
        </TabsList>

        <TabsContent value="quizzes" className="space-y-6">
          {activeQuiz ? (
            <Card>
              <CardHeader className="border-b border-neutral-100">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <CardTitle>{activeQuiz.title}</CardTitle>
                    <CardDescription>
                      {activeQuestions.length} questions · {activeQuiz.duration_minutes} minutes
                    </CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setActiveQuiz(null)}>
                    Exit quiz
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-5 space-y-6">
                {activeQuestions.length === 0 ? (
                  <p className="text-sm text-neutral-500">This quiz has no questions yet.</p>
                ) : (
                  activeQuestions.map((q, idx) => (
                    <div key={q.id} className="space-y-2.5 pb-4 border-b border-neutral-100 last:border-0">
                      <p className="text-sm font-medium text-neutral-950">
                        <span className="tabular-nums mr-1.5">{idx + 1}.</span>
                        {q.question_text}{' '}
                        <span className="text-xs text-neutral-400 tabular-nums">({q.marks} pts)</span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => {
                          const selected = answers[q.id] === optIdx;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                              className={`text-left rounded-lg border px-3.5 py-2.5 text-sm transition-all cursor-pointer ${
                                selected
                                  ? 'border-neutral-950 bg-neutral-900 text-white'
                                  : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
                {activeQuestions.length > 0 && (
                  <Button onClick={handleSubmitQuiz} disabled={submittingQuiz}>
                    {submittingQuiz ? 'Submitting...' : 'Submit answers'}
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              {loading ? (
                <ListSkeleton />
              ) : quizzes.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="No quizzes published yet"
                  description="Verified mentors and toppers can create subject quizzes for peer practice."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {quizzes.map((quiz) => (
                    <Card key={quiz.id}>
                      <CardHeader className="pb-2">
                        <CardTitle>{quiz.title}</CardTitle>
                        <CardDescription>
                          {quiz.subjects?.name || 'General'} ·{' '}
                          <span className="tabular-nums">
                            {quiz.duration_minutes} min · {quiz.total_marks} marks
                          </span>
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="flex items-center justify-between pt-2 border-t border-neutral-100">
                        <span className="text-xs text-neutral-500">
                          {formatShortDate(quiz.created_at)}
                        </span>
                        <Button size="sm" onClick={() => handleStartQuiz(quiz)}>
                          Start quiz
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {attempts.length > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">Your Recent Quiz Attempts</CardTitle>
                  </CardHeader>
                  <CardContent className="divide-y divide-neutral-100">
                    {attempts.map((att) => (
                      <div key={att.id} className="py-2.5 flex items-center justify-between text-sm">
                        <span className="font-medium text-neutral-900">
                          {att.quizzes?.title || 'Quiz'}
                        </span>
                        <span className="text-xs text-neutral-600 tabular-nums">
                          {att.score} / {att.total_marks} · {formatShortDate(att.completed_at)}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="study-planner">
          {loading ? (
            <ListSkeleton />
          ) : studyPlans.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="Your study planner is clear"
              description="Add revision milestones, subject targets, and exam deadlines."
            />
          ) : (
            <div className="space-y-3">
              {studyPlans.map((plan) => (
                <Card key={plan.id}>
                  <CardContent className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePlanStatus(plan)}
                        className="mt-0.5 text-neutral-700 hover:text-neutral-950 cursor-pointer shrink-0"
                        title="Cycle status"
                      >
                        {plan.status === 'completed' ? (
                          <CheckCircle2 className="h-5 w-5 text-neutral-950" />
                        ) : (
                          <Circle className="h-5 w-5 text-neutral-400" />
                        )}
                      </button>
                      <div className="min-w-0 space-y-0.5">
                        <p
                          className={`text-sm font-medium ${
                            plan.status === 'completed'
                              ? 'line-through text-neutral-400'
                              : 'text-neutral-950'
                          }`}
                        >
                          {plan.title}
                        </p>
                        <p className="text-xs text-neutral-500 tabular-nums">
                          {[
                            plan.subjects?.code,
                            `Target: ${formatShortDate(plan.target_date)}`,
                            `${plan.priority} priority`,
                            plan.status.replace('_', ' '),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePlan(plan.id)}
                      className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 shrink-0"
                      title="Delete task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="leaderboards">
          {loading ? (
            <ListSkeleton />
          ) : leaderboard.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No leaderboard rankings yet"
              description="Complete quizzes and contribute notes to earn academic points."
            />
          ) : (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>Academic Leaderboard</CardTitle>
                <CardDescription>Ranked by verified points and quiz performance</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ol className="divide-y divide-neutral-100 xl:hidden">
                  {leaderboard.map((row, idx) => (
                    <li key={row.id} className="flex items-start justify-between gap-3 px-4 py-4">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-medium text-neutral-950">
                          {row.name}
                        </p>
                        <p className="mt-1 break-all text-xs text-neutral-500">@{row.username}</p>
                        <p className="mt-1 break-words text-xs text-neutral-600">
                          {[row.colleges?.short_name || row.colleges?.name, row.branches?.code]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </p>
                        <span className="mt-2 inline-flex max-w-full break-words rounded-md bg-neutral-100 px-2 py-1 text-[11px] font-medium capitalize text-neutral-700">
                          {row.role}
                        </span>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[11px] text-neutral-500">
                          Rank #{idx + 1}
                        </p>
                        <p className="mt-1 font-mono text-lg font-semibold text-neutral-950 tabular-nums">
                          {row.points}
                        </p>
                        <p className="text-[11px] text-neutral-500">points</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="hidden xl:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-y border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                        <th className="w-16 px-4 py-3">Rank</th>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">College / Branch</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3 text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {leaderboard.map((row, idx) => (
                        <tr key={row.id} className="transition-colors hover:bg-neutral-50/80">
                          <td className="px-4 py-3 font-mono text-xs text-neutral-600 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="px-4 py-3 font-medium text-neutral-950">
                            {row.name}{' '}
                            <span className="text-xs font-normal text-neutral-500">
                              @{row.username}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-neutral-600">
                            {[row.colleges?.short_name || row.colleges?.name, row.branches?.code]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-neutral-600">{row.role}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-neutral-950 tabular-nums">
                            {row.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
