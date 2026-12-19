// Vercel Serverless Function — Server-Verified Admin Control API
// Requires Authorization: Bearer <supabase_access_token> for an active admin profile.
// Never trusts client role claims; verifies JWT via Supabase Auth + checks public.profiles with service role key.

const VALID_ROLES = new Set(['admin', 'author', 'editor', 'reviewer', 'reader']);
const VALID_STATUSES = new Set(['active', 'suspended', 'pending']);
const VALID_TONES = new Set(['info', 'warning', 'success']);

interface AdminActor {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_super_admin: boolean;
  status: string;
}

function getEnv() {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
  return { supabaseUrl, serviceKey, anonKey };
}

async function sbFetch(url: string, serviceKey: string, init?: RequestInit) {
  const headers: Record<string, string> = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) || {}),
  };
  const res = await fetch(url, { ...init, headers });
  const contentRange = res.headers.get('content-range');
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data, contentRange };
}

function parseExactCount(contentRange: string | null, fallbackData: any): number {
  if (contentRange) {
    const slashIdx = contentRange.lastIndexOf('/');
    if (slashIdx !== -1) {
      const total = Number(contentRange.slice(slashIdx + 1));
      if (Number.isFinite(total)) return total;
    }
  }
  return Array.isArray(fallbackData) ? fallbackData.length : 0;
}

async function writeAudit(
  supabaseUrl: string,
  serviceKey: string,
  actor: AdminActor,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, any>,
) {
  try {
    await sbFetch(`${supabaseUrl}/rest/v1/audit_logs`, serviceKey, {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        actor_id: actor.id,
        actor_email: actor.email,
        action,
        target_type: targetType,
        target_id: targetId,
        details,
      }),
    });
  } catch {
    // Audit write failures should not crash critical security actions like suspending a user.
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const { supabaseUrl, serviceKey, anonKey } = getEnv();
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({
      error: 'Server admin credentials are not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).',
    });
  }

  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Missing Authorization Bearer token.' });
  }

  // 1. Validate JWT directly with Supabase Auth
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: anonKey || serviceKey,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) {
    return res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
  }
  const authUser = await userRes.json();
  if (!authUser?.id) {
    return res.status(401).json({ error: 'Authenticated user could not be verified.' });
  }

  // 2. Verify active admin role in public.profiles using service role
  const actorRes = await sbFetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=id,email,full_name,role,is_super_admin,status&limit=1`,
    serviceKey,
  );
  const actor: AdminActor | undefined = actorRes.ok && Array.isArray(actorRes.data) ? actorRes.data[0] : undefined;
  if (!actor || actor.role !== 'admin' || actor.status !== 'active') {
    return res.status(403).json({ error: 'Forbidden: active Administrator role required.' });
  }

  let body: any = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const action = String(body.action || '');

  try {
    if (action === 'overview') {
      const [profilesR, booksR, aiRunsR, settingsR] = await Promise.all([
        sbFetch(`${supabaseUrl}/rest/v1/profiles?select=role,status,is_super_admin`, serviceKey),
        sbFetch(`${supabaseUrl}/rest/v1/books?select=id`, serviceKey, {
          headers: { Prefer: 'count=exact', Range: '0-0' },
        }),
        sbFetch(`${supabaseUrl}/rest/v1/ai_runs?select=id`, serviceKey, {
          headers: { Prefer: 'count=exact', Range: '0-0' },
        }),
        sbFetch(`${supabaseUrl}/rest/v1/system_settings?id=eq.1&select=*`, serviceKey),
      ]);

      const profiles: any[] = Array.isArray(profilesR.data) ? profilesR.data : [];
      const stats = {
        totalUsers: profiles.length,
        activeUsers: profiles.filter((p) => p.status === 'active').length,
        pendingUsers: profiles.filter((p) => p.status === 'pending').length,
        suspendedUsers: profiles.filter((p) => p.status === 'suspended').length,
        adminCount: profiles.filter((p) => p.role === 'admin' && p.status === 'active').length,
        superAdminCount: profiles.filter((p) => p.is_super_admin && p.status === 'active').length,
        cloudBooksCount: parseExactCount(booksR.contentRange, booksR.data),
        aiRunsCount: parseExactCount(aiRunsR.contentRange, aiRunsR.data),
      };

      const envHealth = {
        supabaseConfigured: Boolean(supabaseUrl && serviceKey && anonKey),
        openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
        anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        linearConfigured: Boolean(process.env.LINEAR_API_KEY),
        linearTeamKey: process.env.LINEAR_TEAM_KEY || null,
        googleDriveConfigured: Boolean(process.env.GOOGLE_DRIVE_FOLDER_ID),
        googleOauthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      };

      const settings = Array.isArray(settingsR.data) ? settingsR.data[0] : null;
      return res.status(200).json({ ok: true, stats, envHealth, settings, actor });
    }

    if (action === 'list_users') {
      const [profilesR, authUsersR] = await Promise.all([
        sbFetch(
          `${supabaseUrl}/rest/v1/profiles?select=id,email,full_name,avatar_url,role,is_super_admin,status,ai_daily_quota,notes,last_seen_at,created_at,updated_at&order=created_at.asc`,
          serviceKey,
        ),
        sbFetch(`${supabaseUrl}/auth/v1/admin/users?page=1&per_page=200`, serviceKey),
      ]);

      if (!profilesR.ok) {
        return res.status(502).json({ error: 'Failed to load user profiles.', details: profilesR.data });
      }
      const authList: any[] = Array.isArray(authUsersR.data?.users) ? authUsersR.data.users : [];
      const authMap = new Map(authList.map((u: any) => [u.id, u]));

      const users = (profilesR.data || []).map((p: any) => {
        const au = authMap.get(p.id);
        return {
          ...p,
          email_confirmed: Boolean(au?.email_confirmed_at || au?.confirmed_at),
          email_confirmed_at: au?.email_confirmed_at || au?.confirmed_at || null,
          last_sign_in_at: au?.last_sign_in_at || null,
          banned_until: au?.banned_until || null,
        };
      });

      return res.status(200).json({ ok: true, users });
    }

    if (action === 'create_user') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = String(body.full_name || '').trim();
      const role = VALID_ROLES.has(body.role) ? body.role : 'author';
      const emailConfirm = body.email_confirm !== false;
      const makeSuperAdmin = Boolean(body.is_super_admin) && actor.is_super_admin && role === 'admin';

      if (!email || !email.includes('@')) {
        return res.status(400).json({ error: 'A valid email address is required.' });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: 'Temporary password must be at least 8 characters.' });
      }

      // Reserve invite entry so handle_new_user() bypasses allow_signups=false and assigns exact role atomically
      await sbFetch(`${supabaseUrl}/rest/v1/admin_pending_invites`, serviceKey, {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          email,
          assigned_role: role,
          make_super_admin: makeSuperAdmin,
          expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        }),
      });

      const createR = await sbFetch(`${supabaseUrl}/auth/v1/admin/users`, serviceKey, {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          email_confirm: emailConfirm,
          user_metadata: { full_name: fullName || email.split('@')[0] },
        }),
      });

      if (!createR.ok) {
        // Clean up unused invite entry
        await sbFetch(
          `${supabaseUrl}/rest/v1/admin_pending_invites?email=eq.${encodeURIComponent(email)}`,
          serviceKey,
          { method: 'DELETE' },
        );
        return res.status(createR.status || 400).json({
          error: createR.data?.msg || createR.data?.message || createR.data?.error_description || 'Could not create user.',
        });
      }

      const createdId = createR.data?.id || createR.data?.user?.id || null;
      await writeAudit(supabaseUrl, serviceKey, actor, 'admin.user_created', 'profile', createdId, {
        email,
        role,
        email_confirm: emailConfirm,
        is_super_admin: makeSuperAdmin,
      });

      return res.status(200).json({ ok: true, userId: createdId, email, role });
    }

    if (action === 'update_user') {
      const targetId = String(body.userId || '').trim();
      if (!targetId) return res.status(400).json({ error: 'userId is required.' });

      const targetR = await sbFetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}&select=*&limit=1`,
        serviceKey,
      );
      const target = Array.isArray(targetR.data) ? targetR.data[0] : null;
      if (!target) return res.status(404).json({ error: 'Target user not found.' });

      const patch: Record<string, any> = {};
      if (typeof body.full_name === 'string') patch.full_name = body.full_name.trim().slice(0, 120);
      if (typeof body.notes === 'string') patch.notes = body.notes.slice(0, 1000);
      if (typeof body.ai_daily_quota === 'number' && Number.isFinite(body.ai_daily_quota)) {
        patch.ai_daily_quota = Math.max(0, Math.min(100000, Math.round(body.ai_daily_quota)));
      }
      if (body.role !== undefined) {
        if (!VALID_ROLES.has(body.role)) return res.status(400).json({ error: 'Invalid role value.' });
        if (targetId === actor.id && body.role !== 'admin') {
          return res.status(400).json({ error: 'You cannot remove your own Administrator role.' });
        }
        patch.role = body.role;
      }
      if (body.status !== undefined) {
        if (!VALID_STATUSES.has(body.status)) return res.status(400).json({ error: 'Invalid status value.' });
        if (targetId === actor.id && body.status !== 'active') {
          return res.status(400).json({ error: 'You cannot suspend or deactivate your own account.' });
        }
        patch.status = body.status;
      }
      if (body.is_super_admin !== undefined) {
        if (!actor.is_super_admin) {
          return res.status(403).json({ error: 'Only a Super Admin can grant or revoke Super Admin privileges.' });
        }
        patch.is_super_admin = Boolean(body.is_super_admin);
        if (patch.is_super_admin) patch.role = 'admin';
      }

      if (Object.keys(patch).length === 0) {
        return res.status(400).json({ error: 'No valid fields provided to update.' });
      }

      const updR = await sbFetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}`,
        serviceKey,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        },
      );
      if (!updR.ok) {
        return res.status(400).json({
          error: updR.data?.message || 'Could not update user profile (check Super Admin protection rules).',
        });
      }

      // Sync GoTrue ban status so suspended users cannot refresh existing tokens
      if (patch.status === 'suspended') {
        await sbFetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(targetId)}`, serviceKey, {
          method: 'PUT',
          body: JSON.stringify({ ban_duration: '876000h' }),
        });
      } else if (patch.status === 'active' && target.status === 'suspended') {
        await sbFetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(targetId)}`, serviceKey, {
          method: 'PUT',
          body: JSON.stringify({ ban_duration: 'none' }),
        });
      }

      await writeAudit(supabaseUrl, serviceKey, actor, 'admin.user_updated', 'profile', targetId, {
        target_email: target.email,
        patch,
      });

      return res.status(200).json({ ok: true, profile: Array.isArray(updR.data) ? updR.data[0] : null });
    }

    if (action === 'delete_user') {
      const targetId = String(body.userId || '').trim();
      if (!targetId) return res.status(400).json({ error: 'userId is required.' });
      if (targetId === actor.id) {
        return res.status(400).json({ error: 'You cannot delete your own active Admin account.' });
      }

      const targetR = await sbFetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(targetId)}&select=id,email,is_super_admin,status&limit=1`,
        serviceKey,
      );
      const target = Array.isArray(targetR.data) ? targetR.data[0] : null;
      if (!target) return res.status(404).json({ error: 'Target user not found.' });
      if (target.is_super_admin) {
        return res.status(403).json({ error: 'Cannot delete a Super Admin account. Revoke Super Admin status first.' });
      }

      const delR = await sbFetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(targetId)}`, serviceKey, {
        method: 'DELETE',
      });
      if (!delR.ok) {
        return res.status(delR.status || 400).json({ error: delR.data?.message || 'Failed to delete user.' });
      }

      await writeAudit(supabaseUrl, serviceKey, actor, 'admin.user_deleted', 'profile', targetId, {
        deleted_email: target.email,
      });

      return res.status(200).json({ ok: true, deletedId: targetId });
    }

    if (action === 'send_recovery') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) return res.status(400).json({ error: 'Valid email is required.' });
      const redirectTo = 'https://folio-publishing-suite.vercel.app';
      const recR = await fetch(`${supabaseUrl}/auth/v1/recover`, {
        method: 'POST',
        headers: {
          apikey: anonKey || serviceKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, redirect_to: redirectTo }),
      });
      if (!recR.ok) {
        const errText = await recR.text();
        return res.status(recR.status || 400).json({ error: `Recovery email failed: ${errText}` });
      }
      await writeAudit(supabaseUrl, serviceKey, actor, 'admin.password_recovery_sent', 'user', email, { email });
      return res.status(200).json({ ok: true, email });
    }

    if (action === 'update_settings') {
      const s = body.settings || {};
      const patch: Record<string, any> = { updated_by: actor.id, updated_at: new Date().toISOString() };
      if (typeof s.site_name === 'string') patch.site_name = s.site_name.trim().slice(0, 80) || 'FOLIO Publishing Suite';
      if (typeof s.allow_signups === 'boolean') patch.allow_signups = s.allow_signups;
      if (typeof s.require_approval === 'boolean') patch.require_approval = s.require_approval;
      if (typeof s.maintenance_mode === 'boolean') patch.maintenance_mode = s.maintenance_mode;
      if (typeof s.maintenance_message === 'string') patch.maintenance_message = s.maintenance_message.slice(0, 400);
      if (typeof s.announcement_enabled === 'boolean') patch.announcement_enabled = s.announcement_enabled;
      if (typeof s.announcement_text === 'string') patch.announcement_text = s.announcement_text.slice(0, 300);
      if (typeof s.announcement_tone === 'string' && VALID_TONES.has(s.announcement_tone)) {
        patch.announcement_tone = s.announcement_tone;
      }
      if (typeof s.default_signup_role === 'string' && ['author', 'editor', 'reviewer', 'reader'].includes(s.default_signup_role)) {
        patch.default_signup_role = s.default_signup_role;
      }
      if (typeof s.workspace_save_default === 'string' && ['immediate', '1m', '5m', '15m', 'manual'].includes(s.workspace_save_default)) {
        patch.workspace_save_default = s.workspace_save_default;
      }
      if (typeof s.default_ai_provider === 'string' && ['openai', 'anthropic', 'gemini', 'ollama', 'offline_smart'].includes(s.default_ai_provider)) {
        patch.default_ai_provider = s.default_ai_provider;
      }
      if (Array.isArray(s.enabled_ai_providers)) {
        patch.enabled_ai_providers = s.enabled_ai_providers.filter((x: any) => typeof x === 'string');
      }
      if (Array.isArray(s.enabled_image_models)) {
        patch.enabled_image_models = s.enabled_image_models.filter((x: any) => typeof x === 'string');
      }
      if (s.feature_flags && typeof s.feature_flags === 'object') {
        patch.feature_flags = s.feature_flags;
      }

      const updR = await sbFetch(`${supabaseUrl}/rest/v1/system_settings?id=eq.1`, serviceKey, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      });
      if (!updR.ok) {
        return res.status(400).json({ error: updR.data?.message || 'Could not update system settings.' });
      }
      await writeAudit(supabaseUrl, serviceKey, actor, 'admin.settings_updated', 'system_settings', '1', patch);
      return res.status(200).json({ ok: true, settings: Array.isArray(updR.data) ? updR.data[0] : null });
    }

    if (action === 'list_audit_logs') {
      const limit = Math.max(10, Math.min(250, Number(body.limit) || 100));
      const logR = await sbFetch(
        `${supabaseUrl}/rest/v1/audit_logs?select=*&order=created_at.desc&limit=${limit}`,
        serviceKey,
      );
      if (!logR.ok) {
        return res.status(502).json({ error: 'Could not read audit logs.' });
      }
      return res.status(200).json({ ok: true, logs: Array.isArray(logR.data) ? logR.data : [] });
    }

    return res.status(400).json({ error: `Unknown admin action: ${action}` });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Unexpected server error.' });
  }
}
