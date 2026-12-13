import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Search, ShieldCheck, Users, BookOpen, Flag, Activity } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase } from '@/src/lib/supabase';
import { EmptyState, NoticeBanner, PageHeader } from '@/src/components/shared/Feedback';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/src/components/ui/dialog';
import { Input, Textarea } from '@/src/components/ui/input';
import { NativeSelect } from '@/src/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';

type Summary = {
  role: string;
  total_students?: number;
  active_accounts?: number;
  suspended_accounts?: number;
  total_ambassadors?: number;
  total_notes?: number;
  total_resources?: number;
  pending_uploads?: number;
  pending_reports?: number;
  assigned_reports?: number;
  scoped_content?: number;
  recent_activity?: Array<{
    id: string;
    action: string;
    target_type: string;
    target_id: string;
    actor_name: string | null;
    created_at: string;
  }>;
  moderation_statistics?: { approved_content: number; hidden_content: number };
};

type UserRow = {
  profile_id: string;
  name: string;
  username: string;
  email: string | null;
  academic_role: string;
  platform_role: string;
  college_name: string | null;
  branch_name: string | null;
  is_suspended: boolean;
  suspension_reason: string | null;
  suspended_until: string | null;
  created_at: string;
};

type AmbassadorRow = {
  profile_id: string;
  name: string;
  username: string;
  email: string | null;
  college_id: string | null;
  college_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  notes_count: number;
  resources_count: number;
  assigned_reports: number;
};

type ReportRow = {
  report_id: string;
  reporter_name: string | null;
  target_type: string;
  target_id: string;
  target_title: string;
  reason: string;
  moderation_status: string;
  assigned_to: string | null;
  assigned_name: string | null;
  created_at: string;
};

type ContentRow = {
  content_type: string;
  content_id: string;
  title: string;
  description: string | null;
  uploader_id: string | null;
  uploader_name: string | null;
  moderation_status: string;
  file_bucket: string | null;
  file_path: string | null;
  quarantine_path: string | null;
  created_at: string;
};

type AuditRow = {
  id: string;
  actor_profile_id: string | null;
  target_profile_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  created_at: string;
};

async function callRpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleString() : 'No expiry';
}

export function AdminDashboardPage() {
  const { platformRole, hasPermission, ownerBootstrapError } = useAuth();
  const { colleges, branches, getCoursesForCollege } = useReferenceData();
  const canAdminister = hasPermission('admin.dashboard.view');
  const canViewAmbassadorDashboard = hasPermission('ambassador.dashboard.view');
  const hasDashboardAccess = canAdminister || canViewAmbassadorDashboard;
  const canModerateContent = hasPermission('admin.content.view') || hasPermission('ambassador.content.moderate');
  const canManageReports = hasPermission('admin.reports.manage') || hasPermission('ambassador.reports.handle');
  const availableTabs = useMemo(() => [
    { id: 'overview', label: 'Overview', available: canAdminister || hasPermission('ambassador.dashboard.view') },
    { id: 'users', label: 'Users', available: hasPermission('admin.users.view') },
    { id: 'ambassadors', label: 'Ambassadors', available: hasPermission('admin.ambassadors.manage') },
    { id: 'content', label: 'Content', available: canModerateContent },
    { id: 'reports', label: 'Reports', available: canManageReports },
    { id: 'audit', label: 'Audit log', available: hasPermission('admin.audit.view') },
  ].filter((tab) => tab.available), [
    canAdminister,
    canManageReports,
    canModerateContent,
    hasPermission,
  ]);
  const [tab, setTab] = useState('overview');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [ambassadors, setAmbassadors] = useState<AmbassadorRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [content, setContent] = useState<ContentRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [search, setSearch] = useState('');
  const [userStatus, setUserStatus] = useState('all');
  const [userRole, setUserRole] = useState('all');
  const [contentStatus, setContentStatus] = useState('all');
  const [reportStatus, setReportStatus] = useState('open');
  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [suspensionTarget, setSuspensionTarget] = useState<UserRow | null>(null);
  const [suspensionReason, setSuspensionReason] = useState('');
  const [suspensionHours, setSuspensionHours] = useState('');
  const [scopeTarget, setScopeTarget] = useState<AmbassadorRow | null>(null);
  const [scopeCollege, setScopeCollege] = useState('');
  const [scopeBranch, setScopeBranch] = useState('');
  const [scopeReason, setScopeReason] = useState('');
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailTitle, setDetailTitle] = useState('');

  const showError = (reason: unknown) => {
    setError(reason instanceof Error ? reason.message : 'The requested action failed.');
    setSuccess(null);
  };

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await callRpc<Summary>('admin_dashboard_summary'));
      setError(null);
    } catch (reason) {
      showError(reason);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await callRpc<UserRow[]>('admin_list_users', {
        p_search: search.trim() || null,
        p_platform_role: userRole === 'all' ? null : userRole,
        p_account_status: userStatus === 'all' ? null : userStatus,
        p_limit: 100,
        p_offset: 0,
      });
      setUsers(rows);
      setError(null);
    } catch (reason) {
      showError(reason);
    } finally {
      setLoading(false);
    }
  }, [search, userRole, userStatus]);

  const loadAmbassadors = useCallback(async () => {
    setLoading(true);
    try {
      setAmbassadors(await callRpc<AmbassadorRow[]>('admin_list_ambassadors'));
      setError(null);
    } catch (reason) {
      showError(reason);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      setReports(await callRpc<ReportRow[]>('admin_list_reports', {
        p_status: reportStatus,
        p_limit: 100,
        p_offset: 0,
      }));
      setError(null);
    } catch (reason) {
      showError(reason);
    } finally {
      setLoading(false);
    }
  }, [reportStatus]);

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      setContent(await callRpc<ContentRow[]>('admin_list_content', {
        p_content_type: 'all',
        p_status: contentStatus,
        p_search: null,
        p_limit: 100,
        p_offset: 0,
      }));
      setError(null);
    } catch (reason) {
      showError(reason);
    } finally {
      setLoading(false);
    }
  }, [contentStatus]);

  const loadAudit = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const { data, error: queryError } = await supabase
        .from('audit_events')
        .select('id, actor_profile_id, target_profile_id, action, target_type, target_id, reason, created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      setAudit((data ?? []) as AuditRow[]);
      setError(null);
    } catch (reason) {
      showError(reason);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasDashboardAccess) void loadSummary();
  }, [hasDashboardAccess, loadSummary]);

  useEffect(() => {
    if (!availableTabs.some((item) => item.id === tab)) {
      setTab(availableTabs[0]?.id ?? 'overview');
    }
  }, [availableTabs, tab]);

  useEffect(() => {
    if (tab === 'users' && hasPermission('admin.users.view')) void loadUsers();
    if (tab === 'ambassadors' && hasPermission('admin.ambassadors.manage')) void loadAmbassadors();
    if (tab === 'reports' && canManageReports) {
      void loadReports();
      if (hasPermission('admin.ambassadors.manage')) void loadAmbassadors();
    }
    if (tab === 'content' && canModerateContent) void loadContent();
    if (tab === 'audit' && hasPermission('admin.audit.view')) void loadAudit();
  }, [
    tab,
    hasPermission,
    canManageReports,
    canModerateContent,
    loadUsers,
    loadAmbassadors,
    loadReports,
    loadContent,
    loadAudit,
  ]);

  const changeRole = async (target: UserRow, nextRole: string) => {
    const reason = window.prompt(`Why should ${target.name} be changed to ${nextRole}?`);
    if (!reason?.trim()) return;
    setWorking(target.profile_id);
    try {
      await callRpc<string>('admin_change_platform_role', {
        p_target_profile_id: target.profile_id,
        p_new_role: nextRole,
        p_reason: reason.trim(),
      });
      setSuccess(`${target.name}'s platform role is now ${nextRole}.`);
      await loadUsers();
      await loadSummary();
    } catch (failure) {
      showError(failure);
    } finally {
      setWorking(null);
    }
  };

  const submitSuspension = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!suspensionTarget) return;
    setWorking(suspensionTarget.profile_id);
    try {
      await callRpc('admin_suspend_user', {
        p_target_profile_id: suspensionTarget.profile_id,
        p_reason: suspensionReason.trim(),
        p_duration_hours: suspensionHours ? Number(suspensionHours) : null,
      });
      setSuccess(`${suspensionTarget.name}'s account is suspended. Protected database access is blocked immediately.`);
      setSuspensionTarget(null);
      setSuspensionReason('');
      setSuspensionHours('');
      await loadUsers();
      await loadSummary();
    } catch (failure) {
      showError(failure);
    } finally {
      setWorking(null);
    }
  };

  const reactivateUser = async (target: UserRow) => {
    const reason = window.prompt(`Why should ${target.name}'s account be reactivated?`);
    if (!reason?.trim()) return;
    setWorking(target.profile_id);
    try {
      await callRpc('admin_reactivate_user', {
        p_target_profile_id: target.profile_id,
        p_reason: reason.trim(),
      });
      setSuccess(`${target.name}'s account has been reactivated.`);
      await loadUsers();
      await loadSummary();
    } catch (failure) {
      showError(failure);
    } finally {
      setWorking(null);
    }
  };

  const openUserDetail = async (target: UserRow) => {
    try {
      setDetailTitle(target.name);
      setDetail(await callRpc<Record<string, unknown>>('admin_get_user_detail', {
        p_profile_id: target.profile_id,
      }));
    } catch (failure) {
      showError(failure);
    }
  };

  const setAmbassadorRole = async (target: AmbassadorRow, role: string) => {
    const reason = window.prompt(`Why should ${target.name} be changed to ${role}?`);
    if (!reason?.trim()) return;
    setWorking(target.profile_id);
    try {
      await callRpc('admin_change_platform_role', {
        p_target_profile_id: target.profile_id,
        p_new_role: role,
        p_reason: reason.trim(),
      });
      setSuccess(`${target.name}'s role was updated.`);
      await loadAmbassadors();
    } catch (failure) {
      showError(failure);
    } finally {
      setWorking(null);
    }
  };

  const saveScope = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!scopeTarget || !scopeCollege || !scopeReason.trim()) return;
    setWorking(scopeTarget.profile_id);
    try {
      await callRpc('admin_set_ambassador_scope', {
        p_ambassador_profile_id: scopeTarget.profile_id,
        p_college_id: scopeCollege,
        p_branch_id: scopeBranch || null,
        p_enabled: true,
        p_reason: scopeReason.trim(),
      });
      setSuccess(`Moderation scope assigned to ${scopeTarget.name}.`);
      setScopeTarget(null);
      setScopeReason('');
      setScopeBranch('');
      await loadAmbassadors();
    } catch (failure) {
      showError(failure);
    } finally {
      setWorking(null);
    }
  };

  const revokeScope = async (target: AmbassadorRow) => {
    if (!target.college_id) return;
    const reason = window.prompt(`Why should this scope be removed from ${target.name}?`);
    if (!reason?.trim()) return;
    try {
      await callRpc('admin_set_ambassador_scope', {
        p_ambassador_profile_id: target.profile_id,
        p_college_id: target.college_id,
        p_branch_id: target.branch_id,
        p_enabled: false,
        p_reason: reason.trim(),
      });
      setSuccess('Ambassador scope was revoked.');
      await loadAmbassadors();
    } catch (failure) {
      showError(failure);
    }
  };

  const assignReport = async (report: ReportRow) => {
    const ambassador = ambassadors.find((item) => item.profile_id === selectedAssignee);
    if (!ambassador) {
      setError('Select an Ambassador with an assigned scope before assigning this report.');
      return;
    }
    const reason = window.prompt(`Assign this report to ${ambassador.name}. Why?`);
    if (!reason?.trim()) return;
    try {
      await callRpc('admin_assign_report', {
        p_report_id: report.report_id,
        p_ambassador_profile_id: ambassador.profile_id,
        p_reason: reason.trim(),
      });
      setSuccess(`Report assigned to ${ambassador.name}.`);
      await loadReports();
    } catch (failure) {
      showError(failure);
    }
  };

  const reviewReport = async (report: ReportRow, status: string) => {
    const reason = window.prompt(`Record the reason for marking this report ${status}:`);
    if (!reason?.trim()) return;
    try {
      await callRpc('admin_review_report', {
        p_report_id: report.report_id,
        p_status: status,
        p_reason: reason.trim(),
      });
      setSuccess(`Report marked ${status}.`);
      await loadReports();
      await loadSummary();
    } catch (failure) {
      showError(failure);
    }
  };

  const visibleUsers = users;
  const scopedBranches = scopeCollege ? getCoursesForCollege(scopeCollege, false) : branches;

  if (!hasDashboardAccess) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{ownerBootstrapError ? 'Owner setup needs attention' : 'Administration access required'}</CardTitle>
          <CardDescription>
            {ownerBootstrapError || 'Your account does not have permission to use this workspace.'}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform administration"
        description={`Secure management workspace · ${platformRole.replace('_', ' ')}`}
      />
      {error && <NoticeBanner tone="error" message={error} />}
      {success && <NoticeBanner tone="success" message={success} />}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Administration sections">
          {availableTabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>{item.label}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {canAdminister ? (
              <>
                <MetricCard label="Students" value={summary?.total_students} icon={Users} />
                <MetricCard label="Active accounts" value={summary?.active_accounts} icon={ShieldCheck} />
                <MetricCard label="Suspended" value={summary?.suspended_accounts} icon={Activity} />
                <MetricCard label="Ambassadors" value={summary?.total_ambassadors} icon={Users} />
                <MetricCard label="Notes" value={summary?.total_notes} icon={BookOpen} />
                <MetricCard label="Resources" value={summary?.total_resources} icon={BookOpen} />
                <MetricCard label="Pending uploads" value={summary?.pending_uploads} icon={Activity} />
                <MetricCard label="Pending reports" value={summary?.pending_reports} icon={Flag} />
              </>
            ) : (
              <>
                <MetricCard label="Assigned reports" value={summary?.assigned_reports} icon={Flag} />
                <MetricCard label="Delegated scopes" value={summary?.scoped_content} icon={BookOpen} />
              </>
            )}
          </div>
          {canAdminister && summary?.moderation_statistics && (
            <Card>
              <CardHeader>
                <CardTitle>Content moderation</CardTitle>
                <CardDescription>Platform-wide current moderation state.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <p className="rounded-lg bg-neutral-50 p-4 text-sm">
                  Approved content <strong className="ml-2">{summary.moderation_statistics.approved_content}</strong>
                </p>
                <p className="rounded-lg bg-neutral-50 p-4 text-sm">
                  Hidden content <strong className="ml-2">{summary.moderation_statistics.hidden_content}</strong>
                </p>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Recent platform activity</CardTitle>
              <CardDescription>Most recent administrative events.</CardDescription>
            </CardHeader>
            <CardContent>
              {summary?.recent_activity?.length ? (
                <div className="divide-y divide-neutral-100">
                  {summary.recent_activity.map((event) => (
                    <div key={event.id} className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <span className="font-medium text-neutral-800">{event.action.replaceAll('.', ' ')}</span>
                      <span className="text-xs text-neutral-500">
                        {event.actor_name || 'System'} · {event.target_type} · {formatDate(event.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : <EmptyState icon={Activity} title="No activity yet" description="Administrative actions will appear here." />}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>User management</CardTitle>
              <CardDescription>Search, review, assign platform roles, and suspend accounts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-[1fr_180px_180px_auto]">
                <Input
                  aria-label="Search users"
                  placeholder="Name, username, or email"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') void loadUsers(); }}
                />
                <NativeSelect aria-label="Filter by platform role" value={userRole} onChange={(event) => setUserRole(event.target.value)}>
                  <option value="all">All roles</option>
                  <option value="STUDENT">Student</option>
                  <option value="AMBASSADOR">Ambassador</option>
                  {platformRole === 'SUPER_ADMIN' && <option value="ADMIN">Admin</option>}
                </NativeSelect>
                <NativeSelect aria-label="Filter by account status" value={userStatus} onChange={(event) => setUserStatus(event.target.value)}>
                  <option value="all">All account states</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                </NativeSelect>
                <Button type="button" variant="outline" onClick={() => void loadUsers()}>
                  <Search className="h-4 w-4" /> Search
                </Button>
              </div>
              <DataTable loading={loading} empty={!visibleUsers.length} emptyLabel="No users match these filters.">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase text-neutral-500">
                    <tr><th className="p-3">User</th><th className="p-3">Academic role</th><th className="p-3">Platform role</th><th className="p-3">Status</th><th className="p-3">College / department</th><th className="p-3">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {visibleUsers.map((row) => (
                      <tr key={row.profile_id}>
                        <td className="p-3">
                          <button type="button" className="text-left font-medium text-neutral-900 underline-offset-2 hover:underline" onClick={() => void openUserDetail(row)}>
                            {row.name}
                          </button>
                          <p className="text-xs text-neutral-500">@{row.username} · {row.email || 'Email private'}</p>
                        </td>
                        <td className="p-3 capitalize">{row.academic_role}</td>
                        <td className="p-3">{row.platform_role.replace('_', ' ')}</td>
                        <td className="p-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs ${row.is_suspended ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                            {row.is_suspended ? 'Suspended' : 'Active'}
                          </span>
                          {row.suspension_reason && <p className="mt-1 max-w-48 text-xs text-neutral-500">{row.suspension_reason}</p>}
                        </td>
                        <td className="p-3 text-xs text-neutral-600">{[row.college_name, row.branch_name].filter(Boolean).join(' · ') || 'Not set'}</td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            {row.platform_role === 'STUDENT' && (
                              <Button size="sm" variant="outline" disabled={working === row.profile_id} onClick={() => void changeRole(row, 'AMBASSADOR')}>Promote</Button>
                            )}
                            {row.platform_role === 'AMBASSADOR' && (
                              <Button size="sm" variant="outline" disabled={working === row.profile_id} onClick={() => void changeRole(row, 'STUDENT')}>Revoke role</Button>
                            )}
                            {platformRole === 'SUPER_ADMIN' && row.platform_role !== 'SUPER_ADMIN' && (
                              <Button size="sm" variant="outline" disabled={working === row.profile_id} onClick={() => void changeRole(row, row.platform_role === 'ADMIN' ? 'STUDENT' : 'ADMIN')}>
                                {row.platform_role === 'ADMIN' ? 'Revoke Admin' : 'Make Admin'}
                              </Button>
                            )}
                            {row.is_suspended ? (
                              <Button size="sm" variant="outline" disabled={working === row.profile_id} onClick={() => void reactivateUser(row)}>Reactivate</Button>
                            ) : (
                              <Button size="sm" variant="outline" disabled={working === row.profile_id || row.platform_role === 'SUPER_ADMIN'} onClick={() => setSuspensionTarget(row)}>Suspend</Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
              <p className="text-xs text-neutral-500">Permanent account deletion is intentionally unavailable until the Clerk and Storage cleanup endpoint is deployed.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ambassadors" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Ambassador management</CardTitle>
              <CardDescription>Review contributions and delegate college or department moderation scopes.</CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable loading={loading} empty={!ambassadors.length} emptyLabel="No Ambassadors have been assigned yet.">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase text-neutral-500">
                    <tr><th className="p-3">Ambassador</th><th className="p-3">Assigned scope</th><th className="p-3">Contributions</th><th className="p-3">Open reports</th><th className="p-3">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {ambassadors.map((row) => (
                      <tr key={`${row.profile_id}:${row.college_id || 'none'}:${row.branch_id || 'all'}`}>
                        <td className="p-3 font-medium">{row.name}<p className="text-xs font-normal text-neutral-500">@{row.username}</p></td>
                        <td className="p-3">{row.college_name ? `${row.college_name}${row.branch_name ? ` · ${row.branch_name}` : ' · all departments'}` : 'No scope assigned'}</td>
                        <td className="p-3 text-xs">{row.notes_count} notes · {row.resources_count} resources</td>
                        <td className="p-3">{row.assigned_reports}</td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => { setScopeTarget(row); setScopeCollege(row.college_id || ''); setScopeBranch(row.branch_id || ''); }}>Assign scope</Button>
                            {row.college_id && <Button size="sm" variant="outline" onClick={() => void revokeScope(row)}>Revoke scope</Button>}
                            {platformRole === 'SUPER_ADMIN' && <Button size="sm" variant="outline" onClick={() => void setAmbassadorRole(row, 'ADMIN')}>Promote to Admin</Button>}
                            {platformRole === 'SUPER_ADMIN' && <Button size="sm" variant="outline" onClick={() => void setAmbassadorRole(row, 'STUDENT')}>Revoke Ambassador</Button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="content" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Content moderation</CardTitle>
              <CardDescription>Review submissions, uploader identity, delegated scope, and moderation state.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <NativeSelect aria-label="Filter content status" value={contentStatus} onChange={(event) => setContentStatus(event.target.value)}>
                <option value="all">All content</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="hidden">Hidden</option>
              </NativeSelect>
              <DataTable loading={loading} empty={!content.length} emptyLabel="No content matches this filter.">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase text-neutral-500">
                    <tr><th className="p-3">Content</th><th className="p-3">Uploader</th><th className="p-3">Type</th><th className="p-3">State</th><th className="p-3">Submitted</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {content.map((row) => (
                      <tr key={`${row.content_type}:${row.content_id}`}>
                        <td className="p-3 font-medium">{row.title}<p className="max-w-md truncate text-xs font-normal text-neutral-500">{row.description}</p></td>
                        <td className="p-3">{row.uploader_name || 'Unavailable'}</td>
                        <td className="p-3 capitalize">{row.content_type.replace('_', ' ')}</td>
                        <td className="p-3 capitalize">{row.moderation_status}</td>
                        <td className="p-3 text-xs text-neutral-500">{formatDate(row.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                File-based approve, hide, and delete actions are disabled until the private Storage quarantine endpoint is deployed. Hiding a database row alone does not revoke a previously public object URL.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Reports and safety</CardTitle>
              <CardDescription>Review student reports, assign scoped cases, and record decisions.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <NativeSelect aria-label="Filter report status" value={reportStatus} onChange={(event) => setReportStatus(event.target.value)}>
                {['open', 'assigned', 'under_review', 'escalated', 'resolved', 'dismissed', 'all'].map((status) => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}
              </NativeSelect>
              {hasPermission('admin.reports.manage') && (
                <NativeSelect aria-label="Ambassador to assign reports to" value={selectedAssignee} onChange={(event) => setSelectedAssignee(event.target.value)}>
                  <option value="">Select an Ambassador for assignment</option>
                  {[...new Map(ambassadors.map((item) => [item.profile_id, item])).values()].map((item) => (
                    <option key={item.profile_id} value={item.profile_id}>{item.name}</option>
                  ))}
                </NativeSelect>
              )}
              <DataTable loading={loading} empty={!reports.length} emptyLabel="No reports in this queue.">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase text-neutral-500">
                    <tr><th className="p-3">Reported item</th><th className="p-3">Reporter</th><th className="p-3">Reason</th><th className="p-3">Status</th><th className="p-3">Assignee</th><th className="p-3">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {reports.map((row) => (
                      <tr key={row.report_id}>
                        <td className="p-3 font-medium">{row.target_title}<p className="text-xs font-normal text-neutral-500">{row.target_type}</p></td>
                        <td className="p-3">{row.reporter_name || 'Unavailable'}</td>
                        <td className="max-w-56 p-3 text-xs text-neutral-600">{row.reason}</td>
                        <td className="p-3 capitalize">{row.moderation_status.replace('_', ' ')}</td>
                        <td className="p-3">{row.assigned_name || 'Unassigned'}</td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-2">
                            {hasPermission('admin.reports.manage') && <Button size="sm" variant="outline" onClick={() => void assignReport(row)}>Assign</Button>}
                            {row.moderation_status !== 'resolved' && <Button size="sm" variant="outline" onClick={() => void reviewReport(row, 'resolved')}>Resolve</Button>}
                            {hasPermission('admin.reports.manage') && row.moderation_status !== 'dismissed' && <Button size="sm" variant="outline" onClick={() => void reviewReport(row, 'dismissed')}>Dismiss</Button>}
                            {row.moderation_status !== 'escalated' && <Button size="sm" variant="outline" onClick={() => void reviewReport(row, 'escalated')}>Escalate</Button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTable>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Immutable audit history</CardTitle><CardDescription>Server-generated administrative events; records cannot be changed through the client.</CardDescription></CardHeader>
            <CardContent>
              <DataTable loading={loading} empty={!audit.length} emptyLabel="No audit events have been recorded.">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase text-neutral-500">
                    <tr><th className="p-3">Time</th><th className="p-3">Action</th><th className="p-3">Target</th><th className="p-3">Reason</th><th className="p-3">Actor ID</th></tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {audit.map((row) => <tr key={row.id}><td className="p-3 text-xs">{formatDate(row.created_at)}</td><td className="p-3">{row.action}</td><td className="p-3 text-xs">{row.target_type} · {row.target_id}</td><td className="p-3 text-xs">{row.reason || '—'}</td><td className="p-3 text-xs">{row.actor_profile_id || 'System'}</td></tr>)}
                  </tbody>
                </table>
              </DataTable>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(suspensionTarget)} onOpenChange={(open) => { if (!open) setSuspensionTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend account</DialogTitle>
            <DialogDescription>Protected database access is blocked immediately. Provide a reason and optional duration.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitSuspension} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium">
              Reason
              <Textarea required minLength={3} maxLength={1000} value={suspensionReason} onChange={(event) => setSuspensionReason(event.target.value)} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Duration
              <NativeSelect value={suspensionHours} onChange={(event) => setSuspensionHours(event.target.value)}>
                <option value="">Permanent suspension</option>
                <option value="24">24 hours</option>
                <option value="168">7 days</option>
                <option value="720">30 days</option>
                <option value="8760">1 year</option>
              </NativeSelect>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSuspensionTarget(null)}>Cancel</Button>
              <Button type="submit" variant="destructive" disabled={!suspensionReason.trim() || Boolean(working)}>Confirm suspension</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(scopeTarget)} onOpenChange={(open) => { if (!open) setScopeTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Ambassador scope</DialogTitle>
            <DialogDescription>Moderation is limited to the selected college and optional department.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveScope} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium">
              College
              <NativeSelect required value={scopeCollege} onChange={(event) => { setScopeCollege(event.target.value); setScopeBranch(''); }}>
                <option value="">Select a college</option>
                {colleges.map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}
              </NativeSelect>
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Department
              <NativeSelect value={scopeBranch} onChange={(event) => setScopeBranch(event.target.value)}>
                <option value="">All departments in this college</option>
                {scopedBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </NativeSelect>
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Reason
              <Textarea required minLength={3} maxLength={1000} value={scopeReason} onChange={(event) => setScopeReason(event.target.value)} />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setScopeTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={!scopeCollege || !scopeReason.trim() || Boolean(working)}>Save delegated scope</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detail)} onOpenChange={(open) => { if (!open) setDetail(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{detailTitle}</DialogTitle><DialogDescription>Profile activity and contribution details.</DialogDescription></DialogHeader>
          <pre className="max-h-[55vh] overflow-auto rounded-lg bg-neutral-50 p-4 text-xs text-neutral-700">{JSON.stringify(detail, null, 2)}</pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon }: { label: string; value?: number; icon: typeof Users }) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 p-4">
        <div><p className="text-xs font-medium text-neutral-500">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value ?? '—'}</p></div>
        <span className="rounded-lg bg-neutral-100 p-2 text-neutral-600"><Icon className="h-4 w-4" /></span>
      </CardContent>
    </Card>
  );
}

function DataTable({ children, loading, empty, emptyLabel }: { children: ReactNode; loading: boolean; empty: boolean; emptyLabel: string }) {
  if (loading) return <div className="rounded-lg border border-neutral-200 p-8 text-center text-sm text-neutral-500">Loading records…</div>;
  if (empty) return <EmptyState icon={Search} title="Nothing to display" description={emptyLabel} />;
  return <div className="overflow-x-auto rounded-lg border border-neutral-200">{children}</div>;
}
