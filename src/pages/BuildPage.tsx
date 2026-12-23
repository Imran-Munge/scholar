import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, ExternalLink, FolderGit2, Plus, Users, X } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { supabase, uploadFileToBucket } from '@/src/lib/supabase';
import { formatShortDate, isSafeHttpUrl } from '@/src/lib/utils';
import { projectSchema, teamSchema } from '@/src/lib/validators';
import type { Project, Team, TeamJoinRequest } from '@/src/types/database';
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

export function BuildPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'projects' | 'teammates'>('projects');
  const [projects, setProjects] = useState<Project[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [joinRequests, setJoinRequests] = useState<TeamJoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [projModalOpen, setProjModalOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [joinTargetTeam, setJoinTargetTeam] = useState<Team | null>(null);
  const [joinRole, setJoinRole] = useState('');
  const [joinMessage, setJoinMessage] = useState('');
  const [projectImage, setProjectImage] = useState<File | null>(null);

  const loadBuildData = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [projRes, teamRes, reqRes] = await Promise.all([
        supabase
          .from('projects')
          .select('*, profiles(id, name, username, role)')
          .order('created_at', { ascending: false }),
        supabase
          .from('teams')
          .select('*, profiles(id, name, username), projects(id, title)')
          .order('created_at', { ascending: false }),
        supabase
          .from('team_join_requests')
          .select('*, profiles(id, name, username, headline), teams(id, name, lead_id)')
          .order('created_at', { ascending: false }),
      ]);

      if (projRes.error) throw projRes.error;
      if (teamRes.error) throw teamRes.error;
      if (reqRes.error) throw reqRes.error;

      setProjects((projRes.data as Project[]) ?? []);
      setTeams((teamRes.data as Team[]) ?? []);
      setJoinRequests((reqRes.data as TeamJoinRequest[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load build workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBuildData();
  }, [loadBuildData]);

  const projForm = useForm<z.infer<typeof projectSchema>>({
    resolver: zodResolver(projectSchema) as never,
    defaultValues: { status: 'in_progress', looking_for_teammates: false },
  });

  const teamForm = useForm<z.infer<typeof teamSchema>>({
    resolver: zodResolver(teamSchema) as never,
    defaultValues: { max_members: 4 },
  });

  const handleCreateProject = async (values: z.infer<typeof projectSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      let imagePath: string | null = null;
      let imageUrl: string | null = null;
      if (projectImage) {
        const uploaded = await uploadFileToBucket('project-images', user.id, projectImage);
        imagePath = uploaded.path;
        imageUrl = uploaded.url;
      }

      const techArray = values.tech_stack
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const { error: insertErr } = await supabase.from('projects').insert({
        title: values.title,
        tagline: values.tagline,
        description: values.description,
        tech_stack: techArray,
        repo_url: values.repo_url || null,
        live_url: values.live_url || null,
        image_path: imagePath,
        image_url: imageUrl,
        owner_id: user.id,
        looking_for_teammates: values.looking_for_teammates,
        status: values.status,
      });
      if (insertErr) throw insertErr;
      projForm.reset();
      setProjectImage(null);
      setProjModalOpen(false);
      await loadBuildData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create project');
    }
  };

  const handleCreateTeam = async (values: z.infer<typeof teamSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const roles = values.roles_needed
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      const { error: insertErr } = await supabase.from('teams').insert({
        name: values.name,
        description: values.description,
        project_id: values.project_id || null,
        lead_id: user.id,
        max_members: values.max_members,
        roles_needed: roles,
        is_open: true,
      });
      if (insertErr) throw insertErr;
      teamForm.reset();
      setTeamModalOpen(false);
      await loadBuildData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create team');
    }
  };

  const handleSubmitJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user?.id || !joinTargetTeam || !joinRole.trim()) return;
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('team_join_requests').insert({
        team_id: joinTargetTeam.id,
        requester_id: user.id,
        role_applied: joinRole.trim(),
        message: joinMessage.trim() || null,
      });
      if (insertErr) throw insertErr;
      setJoinTargetTeam(null);
      setJoinRole('');
      setJoinMessage('');
      await loadBuildData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit join request');
    }
  };

  const handleDecision = async (reqId: string, status: 'accepted' | 'rejected') => {
    if (!supabase) return;
    try {
      const { error: updErr } = await supabase
        .from('team_join_requests')
        .update({ status })
        .eq('id', reqId);
      if (updErr) throw updErr;
      await loadBuildData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update request');
    }
  };

  const incomingRequests = joinRequests.filter((r) => r.teams?.lead_id === user?.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Build"
        description="Showcase engineering projects and recruit teammates for hackathons or semester builds."
        action={
          tab === 'projects' ? (
            <Dialog open={projModalOpen} onOpenChange={setProjModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  New project
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Publish project</DialogTitle>
                  <DialogDescription>
                    Upload an optional cover image to Supabase Storage and share your build.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={projForm.handleSubmit(handleCreateProject)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Project Title</Label>
                    <Input placeholder="Distributed Campus File Sync" {...projForm.register('title')} />
                    <FormFieldError message={projForm.formState.errors.title?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Tagline</Label>
                    <Input placeholder="Peer-to-peer study archive over LAN" {...projForm.register('tagline')} />
                    <FormFieldError message={projForm.formState.errors.tagline?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea placeholder="Architecture, problem solved, and roadmap..." {...projForm.register('description')} />
                    <FormFieldError message={projForm.formState.errors.description?.message} />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Tech Stack (comma-separated)</Label>
                      <Input placeholder="TypeScript, Go, Postgres" {...projForm.register('tech_stack')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Status</Label>
                      <NativeSelect {...projForm.register('status')}>
                        <option value="idea">Idea</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </NativeSelect>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Repository URL</Label>
                      <Input placeholder="https://github.com/..." {...projForm.register('repo_url')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Live Demo URL</Label>
                      <Input placeholder="https://..." {...projForm.register('live_url')} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Cover Image (optional)</Label>
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setProjectImage(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                    <input
                      type="checkbox"
                      {...projForm.register('looking_for_teammates')}
                      className="rounded border-neutral-300"
                    />
                    Open to collaborators / teammates
                  </label>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setProjModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={projForm.formState.isSubmitting}>
                      Publish project
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : (
            <Dialog open={teamModalOpen} onOpenChange={setTeamModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Create team listing
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Recruit teammates</DialogTitle>
                  <DialogDescription>
                    List open roles for a hackathon, research project, or product build.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={teamForm.handleSubmit(handleCreateTeam)} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Team Name</Label>
                    <Input placeholder="Kernel Builders" {...teamForm.register('name')} />
                    <FormFieldError message={teamForm.formState.errors.name?.message} />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Linked Project (optional)</Label>
                      <NativeSelect {...teamForm.register('project_id')}>
                        <option value="">None</option>
                        {projects
                          .filter((p) => p.owner_id === user?.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                      </NativeSelect>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Max Members</Label>
                      <Input type="number" min={2} max={20} {...teamForm.register('max_members')} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Roles Needed (comma-separated)</Label>
                    <Input placeholder="Backend Engineer, UI Designer" {...teamForm.register('roles_needed')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea placeholder="What you are building and expected commitment..." {...teamForm.register('description')} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setTeamModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={teamForm.formState.isSubmitting}>
                      Post team
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )
        }
      />

      {error && <NoticeBanner tone="error" message={error} />}

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="teammates">Find Teammates</TabsTrigger>
        </TabsList>

        <TabsContent value="projects">
          {loading ? (
            <ListSkeleton />
          ) : projects.length === 0 ? (
            <EmptyState
              icon={FolderGit2}
              title="No projects showcased yet"
              description="Publish your project to share your work and attract collaborators."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {projects.map((proj) => (
                <Card key={proj.id} className="overflow-hidden">
                  {proj.image_url && isSafeHttpUrl(proj.image_url) && (
                    <div className="h-44 w-full border-b border-neutral-200 bg-neutral-100">
                      <img
                        src={proj.image_url}
                        alt={proj.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <CardHeader className="pb-2">
                    <CardTitle>{proj.title}</CardTitle>
                    <CardDescription>
                      {proj.tagline} · {proj.status.replace('_', ' ')} · by{' '}
                      {proj.profiles?.name || 'Builder'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-neutral-600 line-clamp-3">{proj.description}</p>
                    <p className="text-xs text-neutral-500">
                      Stack: {proj.tech_stack.join(' · ')}
                    </p>
                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                      <span className="text-xs text-neutral-400">
                        {proj.looking_for_teammates ? 'Seeking collaborators' : formatShortDate(proj.created_at)}
                      </span>
                      <div className="flex items-center gap-2">
                        {isSafeHttpUrl(proj.repo_url) && (
                          <Button size="sm" variant="outline" asChild>
                            <a href={proj.repo_url!} target="_blank" rel="noopener noreferrer">
                              Code
                            </a>
                          </Button>
                        )}
                        {isSafeHttpUrl(proj.live_url) && (
                          <Button size="sm" asChild>
                            <a href={proj.live_url!} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="h-3.5 w-3.5" />
                              Demo
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="teammates" className="space-y-6">
          {incomingRequests.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Incoming Join Requests</CardTitle>
                <CardDescription>Review applicants for your teams</CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-neutral-100">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-neutral-950">
                        {req.profiles?.name || 'Applicant'} (@{req.profiles?.username}) —{' '}
                        {req.role_applied}
                      </p>
                      <p className="text-xs text-neutral-500">
                        Team: {req.teams?.name} · Status: {req.status}
                        {req.message ? ` · "${req.message}"` : ''}
                      </p>
                    </div>
                    {req.status === 'pending' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button size="sm" onClick={() => handleDecision(req.id, 'accepted')}>
                          <Check className="h-3.5 w-3.5" />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDecision(req.id, 'rejected')}
                        >
                          <X className="h-3.5 w-3.5" />
                          Decline
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {loading ? (
            <ListSkeleton />
          ) : teams.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No open team listings"
              description="Create a team listing to recruit developers, designers, or researchers."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {teams.map((team) => {
                const myReq = joinRequests.find(
                  (r) => r.team_id === team.id && r.requester_id === user?.id,
                );
                return (
                  <Card key={team.id}>
                    <CardHeader className="pb-2">
                      <CardTitle>{team.name}</CardTitle>
                      <CardDescription>
                        Lead: {team.profiles?.name || 'Student'} · Max{' '}
                        <span className="tabular-nums">{team.max_members}</span> members
                        {team.projects?.title ? ` · Project: ${team.projects.title}` : ''}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-neutral-600">{team.description}</p>
                      <p className="text-xs text-neutral-500">
                        Roles needed: {team.roles_needed.join(' · ')}
                      </p>
                      <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                        <span className="text-xs text-neutral-400">
                          {team.is_open ? 'Accepting requests' : 'Closed'}
                        </span>
                        {team.lead_id !== user?.id && (
                          myReq ? (
                            <span className="text-xs font-medium text-neutral-700">
                              Request {myReq.status}
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!team.is_open}
                              onClick={() => {
                                setJoinTargetTeam(team);
                                setJoinRole(team.roles_needed[0] || '');
                              }}
                            >
                              Request to join
                            </Button>
                          )
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Join Request Dialog */}
      <Dialog open={Boolean(joinTargetTeam)} onOpenChange={(o) => !o && setJoinTargetTeam(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Join {joinTargetTeam?.name}</DialogTitle>
            <DialogDescription>
              Tell the team lead which role you are applying for.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitJoinRequest} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Input
                value={joinRole}
                onChange={(e) => setJoinRole(e.target.value)}
                placeholder="Frontend Engineer"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Short Note</Label>
              <Textarea
                value={joinMessage}
                onChange={(e) => setJoinMessage(e.target.value)}
                placeholder="Relevant stack or past projects..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setJoinTargetTeam(null)}>
                Cancel
              </Button>
              <Button type="submit">Send request</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
