import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Briefcase, ExternalLink, Plus, Search, Trophy } from 'lucide-react';
import { AdSlot } from '@/src/components/ads/AdSlot';
import { useAuth } from '@/src/contexts/AuthContext';
import { supabase } from '@/src/lib/supabase';
import { formatShortDate, isSafeHttpUrl } from '@/src/lib/utils';
import { hackathonSchema, internshipSchema } from '@/src/lib/validators';
import type { Hackathon, Internship } from '@/src/types/database';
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

export function OpportunitiesPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'internships' | 'hackathons'>('internships');
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [internships, setInternships] = useState<Internship[]>([]);
  const [hackathons, setHackathons] = useState<Hackathon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intModalOpen, setIntModalOpen] = useState(false);
  const [hackModalOpen, setHackModalOpen] = useState(false);

  const loadOpportunities = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [intRes, hackRes] = await Promise.all([
        supabase
          .from('internships')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
        supabase
          .from('hackathons')
          .select('*')
          .eq('is_active', true)
          .order('start_date', { ascending: true }),
      ]);
      if (intRes.error) throw intRes.error;
      if (hackRes.error) throw hackRes.error;
      setInternships((intRes.data as Internship[]) ?? []);
      setHackathons((hackRes.data as Hackathon[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load opportunities');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  const intForm = useForm<z.infer<typeof internshipSchema>>({
    resolver: zodResolver(internshipSchema) as never,
    defaultValues: { mode: 'remote' },
  });

  const hackForm = useForm<z.infer<typeof hackathonSchema>>({
    resolver: zodResolver(hackathonSchema) as never,
    defaultValues: { mode: 'online' },
  });

  const handleCreateInternship = async (values: z.infer<typeof internshipSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('internships').insert({
        title: values.title,
        company: values.company,
        location: values.location,
        stipend: values.stipend || null,
        duration: values.duration || null,
        mode: values.mode,
        apply_url: values.apply_url,
        deadline: values.deadline || null,
        description: values.description || null,
        posted_by: user.id,
      });
      if (insertErr) throw insertErr;
      intForm.reset();
      setIntModalOpen(false);
      await loadOpportunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish internship');
    }
  };

  const handleCreateHackathon = async (values: z.infer<typeof hackathonSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('hackathons').insert({
        title: values.title,
        organizer: values.organizer,
        mode: values.mode,
        prize_pool: values.prize_pool || null,
        start_date: values.start_date,
        end_date: values.end_date,
        registration_deadline: values.registration_deadline || null,
        registration_url: values.registration_url,
        description: values.description || null,
        posted_by: user.id,
      });
      if (insertErr) throw insertErr;
      hackForm.reset();
      setHackModalOpen(false);
      await loadOpportunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish hackathon');
    }
  };

  const filteredInternships = useMemo(() => {
    const q = search.trim().toLowerCase();
    return internships.filter((item) => {
      const matchesMode = !modeFilter || item.mode === modeFilter;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.company.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q);
      return matchesMode && matchesSearch;
    });
  }, [internships, modeFilter, search]);

  const filteredHackathons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hackathons.filter((item) => {
      const matchesMode = !modeFilter || item.mode === modeFilter;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.organizer.toLowerCase().includes(q);
      return matchesMode && matchesSearch;
    });
  }, [hackathons, modeFilter, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities"
        description="Verified student internships and upcoming hackathons with direct application links."
        action={
          tab === 'internships' ? (
            <Dialog open={intModalOpen} onOpenChange={setIntModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Post internship
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Post internship opportunity</DialogTitle>
                  <DialogDescription>Share verified student roles with peers.</DialogDescription>
                </DialogHeader>
                <form onSubmit={intForm.handleSubmit(handleCreateInternship)} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Role Title</Label>
                      <Input placeholder="Software Engineering Intern" {...intForm.register('title')} />
                      <FormFieldError message={intForm.formState.errors.title?.message} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Company</Label>
                      <Input placeholder="Acme Systems" {...intForm.register('company')} />
                      <FormFieldError message={intForm.formState.errors.company?.message} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label>Location</Label>
                      <Input placeholder="Bengaluru / Remote" {...intForm.register('location')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Mode</Label>
                      <NativeSelect {...intForm.register('mode')}>
                        <option value="remote">Remote</option>
                        <option value="onsite">Onsite</option>
                        <option value="hybrid">Hybrid</option>
                      </NativeSelect>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Stipend</Label>
                      <Input placeholder="25,000 / mo" {...intForm.register('stipend')} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Duration</Label>
                      <Input placeholder="3 months" {...intForm.register('duration')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Deadline</Label>
                      <Input type="date" {...intForm.register('deadline')} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Apply URL</Label>
                    <Input placeholder="https://company.com/careers/intern" {...intForm.register('apply_url')} />
                    <FormFieldError message={intForm.formState.errors.apply_url?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea placeholder="Eligibility, skills, and role overview..." {...intForm.register('description')} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIntModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={intForm.formState.isSubmitting}>
                      Publish role
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          ) : (
            <Dialog open={hackModalOpen} onOpenChange={setHackModalOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Post hackathon
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Post hackathon</DialogTitle>
                  <DialogDescription>List campus, national, or online hackathons.</DialogDescription>
                </DialogHeader>
                <form onSubmit={hackForm.handleSubmit(handleCreateHackathon)} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Hackathon Title</Label>
                      <Input placeholder="BuildIndia 2026" {...hackForm.register('title')} />
                      <FormFieldError message={hackForm.formState.errors.title?.message} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Organizer</Label>
                      <Input placeholder="IIT Delhi ACM" {...hackForm.register('organizer')} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Mode</Label>
                      <NativeSelect {...hackForm.register('mode')}>
                        <option value="online">Online</option>
                        <option value="offline">Offline</option>
                        <option value="hybrid">Hybrid</option>
                      </NativeSelect>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Prize Pool</Label>
                      <Input placeholder="INR 2,50,000" {...hackForm.register('prize_pool')} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label>Start Date</Label>
                      <Input type="date" {...hackForm.register('start_date')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>End Date</Label>
                      <Input type="date" {...hackForm.register('end_date')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Reg. Deadline</Label>
                      <Input type="date" {...hackForm.register('registration_deadline')} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Registration URL</Label>
                    <Input placeholder="https://hackathon.org/register" {...hackForm.register('registration_url')} />
                    <FormFieldError message={hackForm.formState.errors.registration_url?.message} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea placeholder="Tracks, team size, and judging criteria..." {...hackForm.register('description')} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setHackModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={hackForm.formState.isSubmitting}>
                      Publish hackathon
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )
        }
      />

      {error && <NoticeBanner tone="error" message={error} />}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by role, company, organizer, or location..."
            className="pl-9"
          />
        </div>
        <NativeSelect
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="sm:w-48"
        >
          <option value="">All modes</option>
          {tab === 'internships' ? (
            <>
              <option value="remote">Remote</option>
              <option value="onsite">Onsite</option>
              <option value="hybrid">Hybrid</option>
            </>
          ) : (
            <>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="hybrid">Hybrid</option>
            </>
          )}
        </NativeSelect>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as 'internships' | 'hackathons');
          setModeFilter('');
        }}
      >
        <TabsList>
          <TabsTrigger value="internships">Internships</TabsTrigger>
          <TabsTrigger value="hackathons">Hackathons</TabsTrigger>
        </TabsList>

        <TabsContent value="internships">
          {loading ? (
            <ListSkeleton />
          ) : filteredInternships.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No internships listed"
              description="Post a verified internship role or adjust your search filters."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredInternships.map((item, index) => (
                <Fragment key={item.id}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle>{item.title}</CardTitle>
                    <CardDescription>
                      {item.company} · {item.location} · {item.mode}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {item.description && (
                      <p className="text-sm text-neutral-600 line-clamp-2">{item.description}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                      <span className="text-xs text-neutral-500 tabular-nums">
                        {[
                          item.stipend,
                          item.duration,
                          item.deadline ? `Apply by ${formatShortDate(item.deadline)}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Open'}
                      </span>
                      {isSafeHttpUrl(item.apply_url) && (
                        <Button size="sm" asChild>
                          <a href={item.apply_url} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" />
                            Apply
                          </a>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
                {index === Math.min(3, filteredInternships.length - 1) && <AdSlot placement="opportunities" />}
                </Fragment>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="hackathons">
          {loading ? (
            <ListSkeleton />
          ) : filteredHackathons.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No hackathons listed"
              description="Add an upcoming campus or online hackathon for students to join."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredHackathons.map((item, index) => (
                <Fragment key={item.id}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle>{item.title}</CardTitle>
                    <CardDescription>
                      {item.organizer} · {item.mode} ·{' '}
                      <span className="tabular-nums">
                        {formatShortDate(item.start_date)} – {formatShortDate(item.end_date)}
                      </span>
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {item.description && (
                      <p className="text-sm text-neutral-600 line-clamp-2">{item.description}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                      <span className="text-xs text-neutral-500 tabular-nums">
                        {[
                          item.prize_pool ? `Prize: ${item.prize_pool}` : null,
                          item.registration_deadline
                            ? `Reg by ${formatShortDate(item.registration_deadline)}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Registration open'}
                      </span>
                      {isSafeHttpUrl(item.registration_url) && (
                        <Button size="sm" asChild>
                          <a href={item.registration_url} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" />
                            Register
                          </a>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
                {index === Math.min(3, filteredHackathons.length - 1) && <AdSlot placement="opportunities" />}
                </Fragment>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
