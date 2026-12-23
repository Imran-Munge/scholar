import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Award, Calendar, Compass, ExternalLink, MessageSquare, Plus, Users } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase } from '@/src/lib/supabase';
import { formatDateTime, getInitials, isSafeHttpUrl } from '@/src/lib/utils';
import { sessionSchema } from '@/src/lib/validators';
import type { Profile, Session } from '@/src/types/database';
import { EmptyState, FormFieldError, ListSkeleton, NoticeBanner, PageHeader } from '@/src/components/shared/Feedback';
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

export function GuidancePage() {
  const { user, profile, hasPermission } = useAuth();
  const { subjects } = useReferenceData();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'toppers' | 'live-sessions' | 'mentors'>('toppers');
  const [toppers, setToppers] = useState<Profile[]>([]);
  const [mentors, setMentors] = useState<Profile[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const canHostSession =
    profile?.role === 'mentor'
    || profile?.role === 'topper'
    || hasPermission('admin.content.moderate');

  const loadGuidance = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [topperRes, mentorRes, sessRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, name, username, role, college_id, branch_id, semester_id, headline, bio, avatar_path, avatar_url, github_url, linkedin_url, portfolio_url, points, is_verified, created_at, updated_at, board_id, course_id, year_id, colleges(*), branches!profiles_branch_id_fkey(*), semesters(*)')
          .eq('role', 'topper')
          .order('points', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, name, username, role, college_id, branch_id, semester_id, headline, bio, avatar_path, avatar_url, github_url, linkedin_url, portfolio_url, points, is_verified, created_at, updated_at, board_id, course_id, year_id, colleges(*), branches!profiles_branch_id_fkey(*), semesters(*)')
          .eq('role', 'mentor')
          .order('points', { ascending: false }),
        supabase
          .from('sessions')
          .select('*, profiles(id, name, username, role, headline), subjects(*)')
          .in('session_type', ['live_session', 'mentorship'])
          .order('scheduled_at', { ascending: true }),
      ]);

      if (topperRes.error) throw topperRes.error;
      if (mentorRes.error) throw mentorRes.error;
      if (sessRes.error) throw sessRes.error;

      setToppers((topperRes.data as unknown as Profile[]) ?? []);
      setMentors((mentorRes.data as unknown as Profile[]) ?? []);
      setSessions((sessRes.data as Session[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load guidance directory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGuidance();
  }, [loadGuidance]);

  const form = useForm<z.infer<typeof sessionSchema>>({
    resolver: zodResolver(sessionSchema) as never,
    defaultValues: {
      session_type: 'guidance_session',
      status: 'upcoming',
      is_published: true,
      instructor_name: profile?.name || '',
      session_date: new Date().toISOString().slice(0, 10),
      start_time: '18:00',
      end_time: '19:00',
    },
  });

  const handleCreateSession = async (values: z.infer<typeof sessionSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const startIso = new Date(`${values.session_date}T${values.start_time}:00`).toISOString();
      const [sh, sm] = values.start_time.split(':').map(Number);
      const [eh, em] = values.end_time.split(':').map(Number);
      const durationMinutes = Math.max(15, eh * 60 + em - (sh * 60 + sm));

      const { error: insertErr } = await supabase.from('sessions').insert({
        title: values.title,
        description: values.description || null,
        host_id: user.id,
        instructor_name: values.instructor_name,
        session_type: values.session_type,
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
      });
      if (insertErr) throw insertErr;
      form.reset();
      setModalOpen(false);
      await loadGuidance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule session');
    }
  };

  const handleStartDirectMessage = (peerId: string) => {
    navigate(`/community?tab=messages&peer=${peerId}`);
  };

  const renderPeerCard = (person: Profile) => (
    <Card key={person.id}>
      <CardContent className="p-5 flex flex-col justify-between gap-4 h-full">
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <Avatar className="h-11 w-11">
              {person.avatar_url && <AvatarImage src={person.avatar_url} alt={person.name} />}
              <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-950 truncate">{person.name}</p>
              <p className="text-xs text-neutral-500 truncate">
                @{person.username} · {person.role}
                {person.is_verified ? ' · Verified' : ''}
              </p>
              <p className="text-xs text-neutral-500 mt-0.5 truncate">
                {[person.colleges?.short_name || person.colleges?.name, person.branches?.code]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          {person.headline && (
            <p className="text-xs font-medium text-neutral-900">{person.headline}</p>
          )}
          {person.bio && <p className="text-sm text-neutral-600 line-clamp-3">{person.bio}</p>}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-neutral-100">
          <span className="text-xs text-neutral-500 tabular-nums">{person.points} pts</span>
          {person.id !== user?.id && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleStartDirectMessage(person.id)}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Message 1-to-1
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guidance"
        description="Connect directly with verified toppers, seniors, and mentors or join live academic sessions."
        action={
          canHostSession ? (
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Schedule session
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Schedule guidance session</DialogTitle>
                  <DialogDescription>
                    Host a live session, lecture, or mentorship AMA for students.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={form.handleSubmit(handleCreateSession)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Session Title</Label>
                    <Input placeholder="How to Ace Semester 4 DBMS & OS" {...form.register('title')} />
                    <FormFieldError message={form.formState.errors.title?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Instructor</Label>
                    <Input placeholder="Your Name" {...form.register('instructor_name')} />
                    <FormFieldError message={form.formState.errors.instructor_name?.message} />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Type</Label>
                      <NativeSelect {...form.register('session_type')}>
                        <option value="guidance_session">Guidance Session</option>
                        <option value="topper_session">Topper Session</option>
                        <option value="mentor_session">Mentor Session</option>
                        <option value="lecture">Live Lecture</option>
                      </NativeSelect>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Subject (optional)</Label>
                      <NativeSelect {...form.register('subject_id')}>
                        <option value="">General</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} · {s.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label>Date</Label>
                      <Input type="date" {...form.register('session_date')} />
                      <FormFieldError message={form.formState.errors.session_date?.message} />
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
                  <div className="space-y-1.5">
                    <Label>Google Meet Link (optional)</Label>
                    <Input placeholder="https://meet.google.com/..." {...form.register('meeting_url')} />
                    <FormFieldError message={form.formState.errors.meeting_url?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea placeholder="Agenda and prerequisites..." {...form.register('description')} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                      {form.formState.isSubmitting ? 'Scheduling...' : 'Publish session'}
                    </Button>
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
          <TabsTrigger value="toppers">Topper & Seniors</TabsTrigger>
          <TabsTrigger value="live-sessions">Live Sessions</TabsTrigger>
          <TabsTrigger value="mentors">Mentors</TabsTrigger>
        </TabsList>

        <TabsContent value="toppers">
          {loading ? (
            <ListSkeleton />
          ) : toppers.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No verified toppers listed yet"
              description="Students who verify their academic ranking in Profile -> Verification will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {toppers.map(renderPeerCard)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="live-sessions">
          {loading ? (
            <ListSkeleton />
          ) : sessions.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No live sessions scheduled"
              description="Verified mentors and toppers can schedule live Q&A or exam prep sessions."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sessions.map((sess) => (
                <Card key={sess.id}>
                  <CardHeader className="pb-2">
                    <CardTitle>{sess.title}</CardTitle>
                    <CardDescription>
                      Hosted by {sess.profiles?.name || 'Mentor'} · {formatDateTime(sess.scheduled_at)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {sess.description && (
                      <p className="text-sm text-neutral-600">{sess.description}</p>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                      <span className="text-xs text-neutral-500 tabular-nums">
                        {sess.session_type.replace('_', ' ')} · {sess.duration_minutes} min ·{' '}
                        {sess.status}
                      </span>
                      {isSafeHttpUrl(sess.meeting_url) && (
                        <Button size="sm" asChild>
                          <a href={sess.meeting_url!} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" />
                            Join session
                          </a>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="mentors">
          {loading ? (
            <ListSkeleton />
          ) : mentors.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No verified mentors listed yet"
              description="Verified industry and senior mentors will appear here for 1-to-1 guidance."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {mentors.map(renderPeerCard)}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
