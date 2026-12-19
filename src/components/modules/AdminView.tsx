import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Settings2,
  Cpu,
  ToggleLeft,
  History,
  RefreshCw,
  UserPlus,
  Search,
  Crown,
  Ban,
  CheckCircle2,
  Trash2,
  KeyRound,
  AlertTriangle,
  Download,
  Lock,
  Activity,
  Database,
  Server,
  Sparkles,
  Megaphone,
  Save,
} from 'lucide-react';
import { useAuthStore, useIsVerifiedAdmin } from '../../store/useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import {
  AuditLogEntry,
  DEFAULT_SYSTEM_SETTINGS,
  FeatureFlags,
  SystemSettings,
  UserAccountStatus,
  UserProfile,
  UserSystemRole,
} from '../../lib/auth/supabaseClient';
import { adminApi, AdminEnvHealth, AdminOverviewStats } from '../../lib/auth/adminApi';
import { IMAGE_MODELS } from '../../lib/ai/modelCatalog';
import { Button, Modal, Panel } from '../ui/Primitives';
import {
  EditorialCardSkeleton,
  GlidingTabBar,
  ProgressButton,
  SkeletonHandoff,
  SquashToggle,
} from '../ui/TactileMotion';

type AdminTab = 'overview' | 'users' | 'system' | 'ai' | 'flags' | 'audit';

const PROSE_PROVIDERS: Array<{ id: string; label: string; desc: string }> = [
  { id: 'openai', label: 'OpenAI (GPT-4o / 4.1)', desc: 'Primary cloud drafting, editing & vision dossiers' },
  { id: 'anthropic', label: 'Anthropic Claude', desc: 'Sonnet 4 / 3.7 long-form literary voice' },
  { id: 'gemini', label: 'Google Gemini', desc: 'Gemini 2.5 Pro / Flash fast synthesis' },
  { id: 'ollama', label: 'Ollama (Local GPU)', desc: 'Private on-device model endpoints' },
  { id: 'offline_smart', label: 'Local Deterministic Engine', desc: 'Zero-key offline analyzer & scaffolding' },
];

const FEATURE_FLAG_META: Array<{ key: keyof FeatureFlags; label: string; desc: string }> = [
  { key: 'ai_studio', label: 'AI Co-Author Studio', desc: 'Allow non-admins to open AI Studio prose & editing tools.' },
  { key: 'character_atelier', label: 'Character Visual Atelier', desc: 'Enable portrait rendering & AI dossier generation.' },
  { key: 'demo_preview', label: 'Public Demo Preview', desc: 'Show "Preview Demo Studio" button on the sign-in screen.' },
  { key: 'team_review', label: 'Team & Review Queue', desc: 'Collaborative comments, suggestions & editorial review.' },
  { key: 'exports', label: 'Manuscript Exports', desc: 'Allow Print PDF, EPUB3, DOCX & JSON downloads.' },
  { key: 'cloud_sync', label: 'Cloud Ecosystem Sync', desc: 'Supabase, Linear & Google Drive integration actions.' },
];

const ROLE_OPTIONS: UserSystemRole[] = ['admin', 'author', 'editor', 'reviewer', 'reader'];

function badgeTone(role: string) {
  if (role === 'admin') return 'bg-accent-soft text-accent border-accent/25';
  if (role === 'editor') return 'bg-brass-soft text-brass border-brass/25';
  if (role === 'reviewer') return 'bg-sage-soft text-sage border-sage/25';
  return 'bg-subtle text-ink-secondary border-line';
}

function statusTone(status: string) {
  if (status === 'active') return 'bg-sage-soft text-sage border-sage/25';
  if (status === 'pending') return 'bg-brass-soft text-brass border-brass/25';
  return 'bg-danger-soft text-danger border-danger/25';
}

export const AdminView: React.FC = () => {
  const isVerifiedAdmin = useIsVerifiedAdmin();
  const { profile, systemConfig, setSystemConfigLocal, fetchPublicSystemConfig } = useAuthStore();
  const pushToast = useAppStore((s) => s.pushToast);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [envHealth, setEnvHealth] = useState<AdminEnvHealth | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [draft, setDraft] = useState<SystemSettings>(systemConfig || DEFAULT_SYSTEM_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserSystemRole>('author');
  const [newConfirm, setNewConfirm] = useState(true);
  const [newSuper, setNewSuper] = useState(false);
  const [creating, setCreating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);

  const loadAll = useCallback(async () => {
    if (!isVerifiedAdmin) return;
    setLoading(true);
    setApiError(null);
    try {
      const [ov, us, lg] = await Promise.all([
        adminApi.overview(),
        adminApi.listUsers(),
        adminApi.listAuditLogs(120),
      ]);
      setStats(ov.stats);
      setEnvHealth(ov.envHealth);
      if (ov.settings) {
        const merged: SystemSettings = {
          ...DEFAULT_SYSTEM_SETTINGS,
          ...ov.settings,
          feature_flags: {
            ...DEFAULT_SYSTEM_SETTINGS.feature_flags,
            ...(ov.settings.feature_flags || {}),
          },
        };
        setDraft(merged);
        setSystemConfigLocal(merged);
      }
      setUsers(us.users);
      setLogs(lg.logs);
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Unable to reach /api/admin/manage');
    } finally {
      setLoading(false);
    }
  }, [isVerifiedAdmin, setSystemConfigLocal]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Hard security guard in UI (backend independently enforces JWT + admin role)
  if (!isVerifiedAdmin) {
    return (
      <div className="p-8 max-w-xl mx-auto">
        <Panel className="p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-danger-soft text-danger border border-danger/30 mx-auto flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="font-display text-2xl font-semibold text-ink">Administrator Access Required</h2>
          <p className="text-sm text-ink-secondary mt-2">
            This control center is strictly restricted to verified active administrators. Sign in with an admin account to manage users, AI policies, feature flags, and system logs.
          </p>
        </Panel>
      </div>
    );
  }

  const handleMaintenanceModeChange = async (maintenanceMode: boolean) => {
    const previousMaintenanceMode = draft.maintenance_mode;
    setDraft((current) => ({ ...current, maintenance_mode: maintenanceMode }));
    setSavingSettings(true);
    try {
      const result = await adminApi.updateSettings({
        maintenance_mode: maintenanceMode,
        maintenance_message: draft.maintenance_message,
      });
      if (!result.settings || result.settings.maintenance_mode !== maintenanceMode) {
        throw new Error('The server did not confirm the maintenance mode change.');
      }

      const persisted: SystemSettings = {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...result.settings,
        feature_flags: {
          ...DEFAULT_SYSTEM_SETTINGS.feature_flags,
          ...(result.settings.feature_flags || {}),
        },
      };
      setSystemConfigLocal(persisted);
      setDraft((current) => ({
        ...current,
        maintenance_mode: persisted.maintenance_mode,
        maintenance_message: persisted.maintenance_message,
      }));
      pushToast(
        maintenanceMode
          ? 'Maintenance mode is active and will remain on until an administrator turns it off.'
          : 'Maintenance mode has been turned off.',
        'success',
      );
    } catch (e) {
      setDraft((current) => ({ ...current, maintenance_mode: previousMaintenanceMode }));
      pushToast(e instanceof Error ? e.message : 'Could not save maintenance mode.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await adminApi.updateSettings({
        site_name: draft.site_name,
        allow_signups: draft.allow_signups,
        require_approval: draft.require_approval,
        maintenance_mode: draft.maintenance_mode,
        maintenance_message: draft.maintenance_message,
        announcement_enabled: draft.announcement_enabled,
        announcement_text: draft.announcement_text,
        announcement_tone: draft.announcement_tone,
        default_signup_role: draft.default_signup_role,
        workspace_save_default: draft.workspace_save_default,
        default_ai_provider: draft.default_ai_provider,
        enabled_ai_providers: draft.enabled_ai_providers,
        enabled_image_models: draft.enabled_image_models,
        feature_flags: draft.feature_flags,
      });
      if (res.settings) {
        setSystemConfigLocal(res.settings);
        setDraft(res.settings);
      }
      await fetchPublicSystemConfig();
      pushToast('System settings published and audited.', 'success');
      const lg = await adminApi.listAuditLogs(120);
      setLogs(lg.logs);
    } catch (e) {
      pushToast(e instanceof Error ? e.message : 'Could not save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await adminApi.createUser({
        email: newEmail,
        full_name: newName,
        password: newPassword,
        role: newRole,
        email_confirm: newConfirm,
        is_super_admin: newSuper,
      });
      pushToast(`Account created for ${newEmail} (${newRole}).`, 'success');
      setCreateOpen(false);
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      setNewRole('author');
      setNewSuper(false);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not create user.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateUser = async (userId: string, patch: { role?: UserSystemRole; status?: UserAccountStatus; ai_daily_quota?: number; is_super_admin?: boolean }, label: string) => {
    try {
      await adminApi.updateUser({ userId, ...patch });
      pushToast(label, 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    try {
      await adminApi.deleteUser(deleteTarget.id);
      pushToast(`Deleted account ${deleteTarget.email}.`, 'info');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleSendRecovery = async (email: string) => {
    try {
      await adminApi.sendRecovery(email);
      pushToast(`Password recovery email sent to ${email}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not send recovery link.', 'error');
    }
  };

  const toggleProvider = (id: string) => {
    setDraft((prev) => {
      const has = prev.enabled_ai_providers.includes(id);
      const next = has ? prev.enabled_ai_providers.filter((x) => x !== id) : [...prev.enabled_ai_providers, id];
      return { ...prev, enabled_ai_providers: next.length ? next : [id] };
    });
  };

  const toggleImageModel = (id: string) => {
    setDraft((prev) => {
      const has = prev.enabled_image_models.includes(id);
      const next = has ? prev.enabled_image_models.filter((x) => x !== id) : [...prev.enabled_image_models, id];
      return { ...prev, enabled_image_models: next.length ? next : [id] };
    });
  };

  const exportAuditCsv = () => {
    const rows = [
      ['timestamp', 'actor_email', 'action', 'target_type', 'target_id', 'details'].join(','),
      ...logs.map((l) =>
        [
          l.created_at,
          l.actor_email || '',
          l.action,
          l.target_type || '',
          l.target_id || '',
          `"${JSON.stringify(l.details || {}).replace(/"/g, '""')}"`,
        ].join(','),
      ),
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `folio-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    pushToast('Audit log CSV downloaded.', 'success');
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    const matchQ = !q || u.email.toLowerCase().includes(q) || (u.full_name || '').toLowerCase().includes(q);
    const matchRole = roleFilter === 'all' || u.role === roleFilter || u.status === roleFilter;
    return matchQ && matchRole;
  });

  const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'users', label: `Users (${users.length})`, icon: Users },
    { id: 'system', label: 'Access & Site', icon: Settings2 },
    { id: 'ai', label: 'AI Policies', icon: Cpu },
    { id: 'flags', label: 'Feature Flags', icon: ToggleLeft },
    { id: 'audit', label: 'Audit Log', icon: History },
  ];

  return (
    <div className="p-5 lg:p-8 max-w-[1440px] mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-accent-soft text-accent border border-accent/20 text-[10px] font-bold uppercase tracking-wider mb-2">
            <ShieldCheck className="w-3 h-3" />
            {profile?.is_super_admin ? 'Super Admin Control Center' : 'Administrator Control Center'}
          </div>
          <h2 className="font-display text-3xl font-semibold text-ink">System Governance &amp; Access</h2>
          <p className="text-xs text-ink-muted mt-1">
            Every action is verified server-side via Supabase JWT + Postgres RLS and recorded in the immutable audit log.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {(tab === 'system' || tab === 'ai' || tab === 'flags') && (
            <ProgressButton
              status={savingSettings ? 'working' : 'idle'}
              onClick={handleSaveSettings}
              idleLabel="Save & Publish"
              workingLabel="Publishing…"
              doneLabel="Published"
              icon={<Save className="w-3.5 h-3.5" />}
            />
          )}
          {tab === 'users' && (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <UserPlus className="w-3.5 h-3.5" />
              Add User
            </Button>
          )}
        </div>
      </div>

      {apiError && (
        <div className="p-3.5 rounded-xl bg-danger-soft border border-danger/30 text-danger text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{apiError}</span>
        </div>
      )}

      {/* Navigation Tabs — Tap Pill Glide */}
      <GlidingTabBar
        layoutId="admin-tab-pill"
        value={tab}
        onChange={setTab}
        tabs={TABS}
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-line"
        buttonClassName="shrink-0 px-3.5 py-2 rounded-t-xl text-xs font-semibold"
        pillClassName="bg-accent-soft/65 border-b-2 border-accent rounded-t-xl"
        activeTextClassName="text-accent"
        inactiveTextClassName="text-ink-muted hover:text-ink"
      />

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <SkeletonHandoff
          loading={loading && !stats}
          idKey="admin-overview"
          skeleton={<EditorialCardSkeleton count={4} lines={2} />}
        >
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Accounts', val: stats?.totalUsers ?? '—', sub: `${stats?.activeUsers ?? 0} active` },
              { label: 'Pending Approval', val: stats?.pendingUsers ?? '—', sub: `${stats?.suspendedUsers ?? 0} suspended` },
              { label: 'Active Admins', val: stats?.adminCount ?? '—', sub: `${stats?.superAdminCount ?? 0} super admin` },
              { label: 'Audit Events', val: logs.length, sub: `${stats?.cloudBooksCount ?? 0} cloud books` },
            ].map((kpi) => (
              <Panel key={kpi.label} className="p-4">
                <div className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold">{kpi.label}</div>
                <div className="font-display text-3xl font-bold text-ink mt-1 tabular-nums">{kpi.val}</div>
                <div className="text-[11px] text-ink-secondary mt-1">{kpi.sub}</div>
              </Panel>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Panel className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <Server className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold text-ink">Server Key &amp; Service Health</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { label: 'Supabase Auth & RLS', ok: envHealth?.supabaseConfigured ?? true, hint: 'Service Role bound' },
                  { label: 'OpenAI Proxy Key', ok: envHealth?.openaiConfigured ?? false, hint: 'OPENAI_API_KEY' },
                  { label: 'Anthropic Proxy Key', ok: envHealth?.anthropicConfigured ?? false, hint: 'ANTHROPIC_API_KEY' },
                  { label: 'Google Gemini / Imagen Key', ok: envHealth?.geminiConfigured ?? false, hint: 'GEMINI_API_KEY' },
                  { label: 'Linear Sync Key', ok: envHealth?.linearConfigured ?? false, hint: envHealth?.linearTeamKey || 'LINEAR_API_KEY' },
                  { label: 'Google Drive Backup', ok: envHealth?.googleDriveConfigured ?? false, hint: 'GOOGLE_DRIVE_FOLDER_ID' },
                ].map((svc) => (
                  <div key={svc.label} className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-subtle/60 border border-line">
                    <div>
                      <div className="font-medium text-ink">{svc.label}</div>
                      <div className="text-[10px] text-ink-muted">{svc.hint}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        svc.ok
                          ? 'bg-sage-soft text-sage border-sage/25'
                          : 'bg-brass-soft text-brass border-brass/25'
                      }`}
                    >
                      {svc.ok ? 'Bound' : 'Missing'}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[10.5px] text-ink-muted mt-3">
                Secret values are never exposed to the browser — this view displays binding booleans only.
              </p>
            </Panel>

            <Panel className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <Database className="w-4 h-4 text-accent" />
                <h3 className="text-sm font-semibold text-ink">Current Governance Snapshot</h3>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-2 border-b border-line">
                  <span className="text-ink-secondary">Public Registration</span>
                  <span className="font-semibold text-ink">{draft.allow_signups ? 'Open' : 'Paused'}</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-line">
                  <span className="text-ink-secondary">Admin Approval Required</span>
                  <span className="font-semibold text-ink">{draft.require_approval ? 'Yes' : 'No'}</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-line">
                  <span className="text-ink-secondary">Default New User Role</span>
                  <span className="font-semibold uppercase text-ink">{draft.default_signup_role}</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-line">
                  <span className="text-ink-secondary">Maintenance Mode</span>
                  <span className={`font-semibold ${draft.maintenance_mode ? 'text-danger' : 'text-sage'}`}>
                    {draft.maintenance_mode ? 'ACTIVE' : 'Off'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-line">
                  <span className="text-ink-secondary">Enabled Prose Providers</span>
                  <span className="font-semibold text-ink">{draft.enabled_ai_providers.length} / {PROSE_PROVIDERS.length}</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-ink-secondary">Enabled Image Models</span>
                  <span className="font-semibold text-ink">{draft.enabled_image_models.length} / {IMAGE_MODELS.length}</span>
                </div>
              </div>
            </Panel>
          </div>
        </div>
        </SkeletonHandoff>
      )}

      {/* TAB: USERS & ROLES */}
      {tab === 'users' && (
        <Panel className="overflow-hidden">
          <div className="p-4 border-b border-line flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name or email…"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {['all', 'admin', 'author', 'editor', 'pending', 'suspended'].map((f) => (
                <button
                  key={f}
                  onClick={() => setRoleFilter(f)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize border transition-colors ${
                    roleFilter === f
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-subtle/60 text-ink-secondary border-line hover:text-ink'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-subtle/70 text-ink-muted uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Email</th>
                  <th className="py-3 px-3">AI Quota / day</th>
                  <th className="py-3 px-3">Last Sign-In</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === profile?.id;
                  return (
                    <tr key={u.id} className="hover:bg-subtle/35 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-accent-soft text-accent font-bold flex items-center justify-center shrink-0">
                            {(u.full_name || u.email).slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-ink flex items-center gap-1.5">
                              <span>{u.full_name || '—'}</span>
                              {u.is_super_admin && (
                                <span title="Super Admin" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-brass-soft text-brass text-[9px] font-bold uppercase">
                                  <Crown className="w-2.5 h-2.5" /> Super
                                </span>
                              )}
                              {isSelf && <span className="text-[10px] text-ink-muted">(You)</span>}
                            </div>
                            <div className="text-[11px] text-ink-muted">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={u.role}
                          disabled={isSelf || (u.is_super_admin && !profile?.is_super_admin)}
                          onChange={(e) =>
                            handleUpdateUser(u.id, { role: e.target.value as UserSystemRole }, `Updated ${u.email} to ${e.target.value}.`)
                          }
                          className={`px-2 py-1 rounded-lg border text-[11px] font-semibold capitalize bg-surface ${badgeTone(u.role)} disabled:opacity-60`}
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize border ${statusTone(u.status)}`}>
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-ink-secondary">
                        {u.email_confirmed ? (
                          <span className="text-sage font-medium">Verified</span>
                        ) : (
                          <span className="text-brass font-medium">Unverified</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          defaultValue={u.ai_daily_quota}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            if (val !== u.ai_daily_quota) {
                              handleUpdateUser(u.id, { ai_daily_quota: val }, `Quota updated to ${val}/day for ${u.email}.`);
                            }
                          }}
                          className="w-20 px-2 py-1 rounded-lg bg-canvas border border-line text-xs text-ink tabular-nums"
                        />
                      </td>
                      <td className="py-3 px-3 text-ink-muted whitespace-nowrap">
                        {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : 'Never'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          {u.status === 'pending' && (
                            <button
                              onClick={() => handleUpdateUser(u.id, { status: 'active' }, `Approved ${u.email}.`)}
                              className="p-1.5 rounded-lg text-sage hover:bg-sage-soft"
                              title="Approve user"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {!isSelf && u.status === 'active' && !u.is_super_admin && (
                            <button
                              onClick={() => handleUpdateUser(u.id, { status: 'suspended' }, `Suspended ${u.email}.`)}
                              className="p-1.5 rounded-lg text-brass hover:bg-brass-soft"
                              title="Suspend user"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          )}
                          {u.status === 'suspended' && (
                            <button
                              onClick={() => handleUpdateUser(u.id, { status: 'active' }, `Reactivated ${u.email}.`)}
                              className="p-1.5 rounded-lg text-sage hover:bg-sage-soft"
                              title="Reactivate user"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleSendRecovery(u.email)}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-subtle"
                            title="Send password reset link"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          {!isSelf && !u.is_super_admin && (
                            <button
                              onClick={() => setDeleteTarget(u)}
                              className="p-1.5 rounded-lg text-danger hover:bg-danger-soft"
                              title="Delete account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-ink-muted">
                      No matching user accounts found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* TAB: SYSTEM & ACCESS CONTROLS */}
      {tab === 'system' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Panel className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink">Identity &amp; Registration Policies</h3>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Workspace / Site Name</label>
              <input
                value={draft.site_name}
                onChange={(e) => setDraft({ ...draft, site_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Default Role for New Sign-Ups</label>
              <select
                value={draft.default_signup_role}
                onChange={(e) => setDraft({ ...draft, default_signup_role: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink capitalize"
              >
                <option value="author">Author</option>
                <option value="editor">Editor</option>
                <option value="reviewer">Reviewer</option>
                <option value="reader">Reader</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Default cloud workspace save timing</label>
              <select
                value={draft.workspace_save_default}
                onChange={(e) => setDraft({ ...draft, workspace_save_default: e.target.value as SystemSettings['workspace_save_default'] })}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink"
              >
                <option value="immediate">Automatically after a short pause</option>
                <option value="1m">Every 1 minute</option>
                <option value="5m">Every 5 minutes</option>
                <option value="15m">Every 15 minutes</option>
                <option value="manual">Manual save only</option>
              </select>
              <p className="text-[10px] text-ink-muted mt-1">Users may override this default in their workspace settings.</p>
            </div>
            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-subtle/60 border border-line cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-ink">Allow Public Registration</div>
                <div className="text-[11px] text-ink-muted">When off, only admins can invite/create new accounts.</div>
              </div>
              <input
                type="checkbox"
                checked={draft.allow_signups}
                onChange={(e) => setDraft({ ...draft, allow_signups: e.target.checked })}
                className="w-4 h-4 accent-accent mt-0.5"
              />
            </label>
            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-subtle/60 border border-line cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-ink">Require Admin Approval</div>
                <div className="text-[11px] text-ink-muted">New sign-ups enter Pending state until manually approved.</div>
              </div>
              <input
                type="checkbox"
                checked={draft.require_approval}
                onChange={(e) => setDraft({ ...draft, require_approval: e.target.checked })}
                className="w-4 h-4 accent-accent mt-0.5"
              />
            </label>
          </Panel>

          <Panel className="p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-accent" />
              Maintenance &amp; Global Announcements
            </h3>
            <label className="flex items-start justify-between gap-4 p-3 rounded-xl bg-danger-soft/50 border border-danger/25 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-ink">Maintenance Mode</div>
                <div className="text-[11px] text-ink-muted">Saves immediately, locks out non-admin users, and stays on until an admin turns it off. Admins stay signed in.</div>
              </div>
              <input
                type="checkbox"
                checked={draft.maintenance_mode}
                onChange={(e) => void handleMaintenanceModeChange(e.target.checked)}
                disabled={savingSettings}
                className="w-4 h-4 accent-accent mt-0.5 disabled:opacity-50"
              />
            </label>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Maintenance Message</label>
              <textarea
                rows={2}
                value={draft.maintenance_message}
                onChange={(e) => setDraft({ ...draft, maintenance_message: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
              />
            </div>

            <div className="border-t border-line pt-4 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-semibold text-ink">Show Global Announcement Banner</span>
                <input
                  type="checkbox"
                  checked={draft.announcement_enabled}
                  onChange={(e) => setDraft({ ...draft, announcement_enabled: e.target.checked })}
                  className="w-4 h-4 accent-accent"
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={draft.announcement_text}
                  onChange={(e) => setDraft({ ...draft, announcement_text: e.target.value })}
                  placeholder="e.g. Copyedit deadline moved to Friday 5 PM."
                  className="col-span-2 px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                />
                <select
                  value={draft.announcement_tone}
                  onChange={(e) => setDraft({ ...draft, announcement_tone: e.target.value as any })}
                  className="px-2.5 py-2 rounded-xl bg-canvas border border-line text-xs text-ink capitalize"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="success">Success</option>
                </select>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* TAB: AI POLICIES */}
      {tab === 'ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Panel className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent" />
              Enabled Prose / Editorial Providers
            </h3>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">System Default Provider</label>
              <select
                value={draft.default_ai_provider}
                onChange={(e) => setDraft({ ...draft, default_ai_provider: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
              >
                {PROSE_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 pt-1">
              {PROSE_PROVIDERS.map((p) => {
                const enabled = draft.enabled_ai_providers.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-xl border transition-colors ${
                      enabled ? 'bg-accent-soft/40 border-accent/25' : 'bg-subtle/40 border-line opacity-80'
                    }`}
                  >
                    <SquashToggle
                      size="sm"
                      checked={enabled}
                      onChange={() => toggleProvider(p.id)}
                      label={p.label}
                      description={p.desc}
                    />
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-ink">Enabled Image Generation Models</h3>
            <p className="text-[11px] text-ink-muted">
              Control which portrait &amp; visual models appear system-wide in the Character Atelier and pre-render modal.
            </p>
            <div className="space-y-2">
              {IMAGE_MODELS.map((m) => {
                const enabled = draft.enabled_image_models.includes(m.model);
                return (
                  <div
                    key={m.model}
                    className={`flex items-start justify-between gap-3 p-2.5 rounded-xl border transition-colors ${
                      enabled ? 'bg-accent-soft/40 border-accent/25' : 'bg-subtle/40 border-line opacity-80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink flex items-center gap-2">
                        <span>{m.label}</span>
                        <span className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted">
                          {m.provider}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-ink-muted mt-0.5">
                        {m.tag} · {m.supportsEdit ? 'Supports photo editing' : 'Text-to-image / prompt'}
                      </div>
                    </div>
                    <SquashToggle
                      size="sm"
                      checked={enabled}
                      onChange={() => toggleImageModel(m.model)}
                      ariaLabel={`Toggle ${m.label}`}
                    />
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}

      {/* TAB: FEATURE FLAGS */}
      {tab === 'flags' && (
        <Panel className="p-5">
          <h3 className="text-sm font-semibold text-ink mb-4">System-Wide Feature Flags</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {FEATURE_FLAG_META.map((f) => {
              const on = Boolean(draft.feature_flags[f.key]);
              return (
                <div
                  key={f.key}
                  className={`p-4 rounded-xl border transition-colors ${
                    on ? 'bg-sage-soft/40 border-sage/25' : 'bg-subtle/40 border-line'
                  }`}
                >
                  <SquashToggle
                    checked={on}
                    onChange={(next) =>
                      setDraft({
                        ...draft,
                        feature_flags: { ...draft.feature_flags, [f.key]: next },
                      })
                    }
                    label={f.label}
                    description={f.desc}
                  />
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-ink-muted mt-4">
            Click <strong>Save &amp; Publish</strong> above to push flag updates live to all sessions. Verified Admins always retain access to disabled modules for testing.
          </p>
        </Panel>
      )}

      {/* TAB: AUDIT LOG */}
      {tab === 'audit' && (
        <Panel className="overflow-hidden">
          <div className="p-4 border-b border-line flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-ink">Immutable Security &amp; System Audit Log</h3>
              <p className="text-[11px] text-ink-muted">Latest {logs.length} recorded registrations, role changes, suspensions, and configuration updates.</p>
            </div>
            <Button variant="secondary" onClick={exportAuditCsv}>
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-subtle/70 text-ink-muted uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-subtle/35">
                    <td className="py-2.5 px-4 text-ink-muted whitespace-nowrap tabular-nums">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-ink font-medium">{log.actor_email || 'system'}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-subtle border border-line font-mono text-[10.5px] text-ink">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-ink-secondary">{log.target_type || '—'}</td>
                    <td className="py-2.5 px-4 font-mono text-[10.5px] text-ink-muted max-w-[340px] truncate">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-ink-muted">
                      No audit events yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add New User Account"
        subtitle="Creates a user directly via Supabase Admin API — works even when public registration is paused."
      >
        <form onSubmit={handleCreateUser} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Full Name *</label>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Maya Patel"
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Email Address *</label>
            <input
              required
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="maya@imprint.com"
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Temporary Password (min 8 chars) *</label>
            <input
              required
              type="text"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Share securely with the user"
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Role</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserSystemRole)}
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink capitalize"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2.5 text-xs text-ink-secondary cursor-pointer">
            <input type="checkbox" checked={newConfirm} onChange={(e) => setNewConfirm(e.target.checked)} className="accent-accent" />
            <span>Auto-confirm email address so the user can sign in immediately</span>
          </label>
          {profile?.is_super_admin && newRole === 'admin' && (
            <label className="flex items-center gap-2.5 text-xs text-brass cursor-pointer">
              <input type="checkbox" checked={newSuper} onChange={(e) => setNewSuper(e.target.checked)} className="accent-accent" />
              <span>Grant Super Admin privileges</span>
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? 'Creating…' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete User Account"
        subtitle="This permanently removes the user from Supabase Auth and cascades their profile."
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-secondary">
            Permanently delete <strong className="text-ink">{deleteTarget?.email}</strong>? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" className="!bg-danger hover:!bg-danger/90 !text-white" onClick={handleDeleteUser}>
              Delete Permanently
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
