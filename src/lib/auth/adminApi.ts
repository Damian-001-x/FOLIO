import { AuditLogEntry, SystemSettings, UserProfile, UserSystemRole, UserAccountStatus } from './supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  pendingUsers: number;
  suspendedUsers: number;
  adminCount: number;
  superAdminCount: number;
  cloudBooksCount: number;
  aiRunsCount: number;
}

export interface AdminEnvHealth {
  supabaseConfigured: boolean;
  openaiConfigured: boolean;
  anthropicConfigured: boolean;
  geminiConfigured: boolean;
  linearConfigured: boolean;
  linearTeamKey: string | null;
  googleDriveConfigured: boolean;
  googleOauthConfigured: boolean;
}

async function callAdmin<T = any>(payload: Record<string, any>): Promise<T> {
  const token = useAuthStore.getState().session?.access_token;
  if (!token) {
    throw new Error('Active administrator session required.');
  }
  const res = await fetch('/api/admin/manage', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `Admin API returned HTTP ${res.status}`);
  }
  return data as T;
}

export const adminApi = {
  overview: () =>
    callAdmin<{ ok: true; stats: AdminOverviewStats; envHealth: AdminEnvHealth; settings: SystemSettings | null; actor: UserProfile }>({
      action: 'overview',
    }),
  listUsers: () => callAdmin<{ ok: true; users: UserProfile[] }>({ action: 'list_users' }),
  createUser: (input: {
    email: string;
    password: string;
    full_name: string;
    role: UserSystemRole;
    email_confirm: boolean;
    is_super_admin?: boolean;
  }) => callAdmin<{ ok: true; userId: string; email: string; role: string }>({ action: 'create_user', ...input }),
  updateUser: (input: {
    userId: string;
    role?: UserSystemRole;
    status?: UserAccountStatus;
    ai_daily_quota?: number;
    full_name?: string;
    notes?: string;
    is_super_admin?: boolean;
  }) => callAdmin<{ ok: true; profile: UserProfile }>({ action: 'update_user', ...input }),
  deleteUser: (userId: string) => callAdmin<{ ok: true; deletedId: string }>({ action: 'delete_user', userId }),
  sendRecovery: (email: string) => callAdmin<{ ok: true; email: string }>({ action: 'send_recovery', email }),
  updateSettings: (settings: Partial<SystemSettings>) =>
    callAdmin<{ ok: true; settings: SystemSettings }>({ action: 'update_settings', settings }),
  listAuditLogs: (limit = 120) => callAdmin<{ ok: true; logs: AuditLogEntry[] }>({ action: 'list_audit_logs', limit }),
};
