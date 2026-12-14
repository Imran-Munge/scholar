import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Calendar,
  Check,
  Compass,
  FolderGit2,
  Megaphone,
  Plus,
  Target,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { supabase } from '@/src/lib/supabase';
import { formatDateTime, formatShortDate } from '@/src/lib/utils';
import type { Announcement, Notification, Session, StudyPlan } from '@/src/types/database';
import { PageHeader, EmptyState, NoticeBanner } from '@/src/components/shared/Feedback';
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

export function HomePage() {
  const { profile, user, hasPermission } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [upcomingSessions, setUpcomingSessions] = useState<Session[]>([]);
  const [studyTasks, setStudyTasks] = useState<StudyPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin announcement modal state
  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(true);
  const [annSubmitting, setAnnSubmitting] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!supabase || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [annRes, notifRes, sessRes, planRes] = await Promise.all([
        supabase
          .from('announcements')
          .select('*')
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('sessions')
          .select('*, profiles(id, name, username, role, headline), subjects(*)')
          .in('status', ['upcoming', 'live'])
          .order('scheduled_at', { ascending: true })
          .limit(4),
        supabase
          .from('study_plans')
          .select('*, subjects(*)')
          .eq('user_id', user.id)
          .neq('status', 'completed')
          .order('target_date', { ascending: true })
          .limit(5),
      ]);

      if (annRes.error) throw annRes.error;
      if (notifRes.error) throw notifRes.error;
      if (sessRes.error) throw sessRes.error;
      if (planRes.error) throw planRes.error;

      setAnnouncements((annRes.data as Announcement[]) ?? []);
      setNotifications((notifRes.data as Notification[]) ?? []);
      setUpcomingSessions((sessRes.data as Session[]) ?? []);
      setStudyTasks((planRes.data as StudyPlan[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // Realtime notifications listener
  useEffect(() => {
    if (!supabase || !user?.id) return;
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const item = payload.new as Notification;
          setNotifications((prev) => [item, ...prev].slice(0, 8));
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [user?.id]);

  const handleMarkNotificationRead = async (id: string) => {
    if (!supabase) return;
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user?.id || !annTitle.trim() || !annBody.trim()) return;
    setAnnSubmitting(true);
    try {
      const { error: insertErr } = await supabase.from('announcements').insert({
        title: annTitle.trim(),
        body: annBody.trim(),
        author_id: user.id,
        is_pinned: annPinned,
      });
      if (insertErr) throw insertErr;
      setAnnTitle('');
      setAnnBody('');
      setAnnOpen(false);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish announcement');
    } finally {
      setAnnSubmitting(false);
    }
  };

  const quickModules = [
    {
      title: 'Learn',
      desc: 'Notes, lectures, previous year papers, and repeated exam questions.',
      to: '/learn',
      icon: BookOpen,
    },
    {
      title: 'Guidance',
      desc: 'Connect with verified toppers, seniors, mentors, and live sessions.',
      to: '/guidance',
      icon: Compass,
    },
    {
      title: 'Build',
      desc: 'Publish student projects and recruit teammates by role.',
      to: '/build',
      icon: FolderGit2,
    },
    {
      title: 'Practice',
      desc: 'Take timed quizzes, organize study plans, and check rankings.',
      to: '/practice',
      icon: Target,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${profile?.name || 'Student'}`}
        description={[
          profile?.colleges?.name,
          profile?.branches?.name,
          profile?.semesters?.label,
        ]
          .filter(Boolean)
          .join(' · ') || 'Your academic workspace'}
        action={
          hasPermission('admin.announcements.manage') ? (
            <Dialog open={annOpen} onOpenChange={setAnnOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  New announcement
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Publish announcement</DialogTitle>
                  <DialogDescription>
                    Broadcast an update to students across the platform.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateAnnouncement} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="ann-title">Title</Label>
                    <Input
                      id="ann-title"
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="Mid-semester schedule & paper archive"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ann-body">Message</Label>
                    <Textarea
                      id="ann-body"
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      placeholder="Share clear details for students..."
                      required
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annPinned}
                      onChange={(e) => setAnnPinned(e.target.checked)}
                      className="rounded border-neutral-300"
                    />
                    Pin to top of workspace
                  </label>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setAnnOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={annSubmitting}>
                      {annSubmitting ? 'Publishing...' : 'Publish'}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : undefined
        }
      />

      {error && <NoticeBanner tone="error" message={error} />}

      {/* Quick Workspace Navigation */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link key={mod.to} to={mod.to} className="group block">
              <Card className="h-full transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-neutral-300 group-hover:shadow-md">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm">{mod.title}</CardTitle>
                    <Icon className="h-4 w-4 text-neutral-500 group-hover:text-neutral-950 transition-colors" />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-neutral-500 leading-relaxed">{mod.desc}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Announcements + Upcoming Live Sessions */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle>Announcements</CardTitle>
                <CardDescription>Campus updates and academic notices</CardDescription>
              </div>
              <Megaphone className="h-4 w-4 text-neutral-400" />
            </CardHeader>
            <CardContent className="space-y-3">
              {loading ? (
                <p className="text-sm text-neutral-500">Loading announcements...</p>
              ) : announcements.length === 0 ? (
                <EmptyState
                  icon={Megaphone}
                  title="No announcements yet"
                  description="Academic notices and schedule updates from administrators will appear here."
                />
              ) : (
                <div className="divide-y divide-neutral-100">
                  {announcements.map((item) => (
                    <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-neutral-950">{item.title}</p>
                        <span className="text-xs text-neutral-400 tabular-nums shrink-0">
                          {item.is_pinned ? 'Pinned · ' : ''}
                          {formatShortDate(item.created_at)}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-600 leading-relaxed">{item.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle>Upcoming Live Sessions</CardTitle>
                <CardDescription>Scheduled lectures and mentorship calls</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/guidance">View all</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-sm text-neutral-500">Loading sessions...</p>
              ) : upcomingSessions.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No upcoming sessions"
                  description="Check the Guidance tab to browse recorded lectures or host a new session."
                />
              ) : (
                <div className="divide-y divide-neutral-100">
                  {upcomingSessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-medium text-neutral-950">{sess.title}</p>
                        <p className="text-xs text-neutral-500">
                          {sess.profiles?.name || 'Mentor'} · {formatDateTime(sess.scheduled_at)} ·{' '}
                          <span className="tabular-nums">{sess.duration_minutes} min</span>
                        </p>
                      </div>
                      <Button variant="secondary" size="sm" asChild>
                        <Link to="/guidance">Open</Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Study Planner Tasks + Notifications */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle>Study Tasks</CardTitle>
                <CardDescription>Pending targets in your planner</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/practice">Planner</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-sm text-neutral-500">Loading tasks...</p>
              ) : studyTasks.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="No pending study tasks"
                  description="Plan your upcoming revision topics inside Practice -> Study Planner."
                />
              ) : (
                <div className="divide-y divide-neutral-100">
                  {studyTasks.map((task) => (
                    <div key={task.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                      <p className="text-sm font-medium text-neutral-950">{task.title}</p>
                      <p className="text-xs text-neutral-500 tabular-nums">
                        Due {formatShortDate(task.target_date)} · {task.priority} priority
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle>Notifications</CardTitle>
                <CardDescription>Real-time activity alerts</CardDescription>
              </div>
              <Bell className="h-4 w-4 text-neutral-400" />
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-sm text-neutral-500">Loading notifications...</p>
              ) : notifications.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  You are all caught up.
                </p>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {notifications.map((notif) => (
                    <div key={notif.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <p
                          className={
                            notif.is_read
                              ? 'text-xs font-medium text-neutral-500'
                              : 'text-xs font-semibold text-neutral-950'
                          }
                        >
                          {notif.title}
                        </p>
                        <p className="text-xs text-neutral-500">{notif.body}</p>
                      </div>
                      {!notif.is_read && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotificationRead(notif.id)}
                          className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 shrink-0"
                          title="Mark as read"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
