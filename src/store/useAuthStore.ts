import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import {
  DEFAULT_SYSTEM_SETTINGS,
  getSupabase,
  SystemSettings,
  UserProfile,
} from '../lib/auth/supabaseClient';
import { flushAccountAICredentialsSave } from '../lib/auth/aiCredentialVault';

const DEMO_SESSION_KEY = 'folio_demo_mode_v1';

function readDemoFlag(): boolean {
  try {
    return sessionStorage.getItem(DEMO_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDemoFlag(on: boolean) {
  try {
    if (on) sessionStorage.setItem(DEMO_SESSION_KEY, '1');
    else sessionStorage.removeItem(DEMO_SESSION_KEY);
  } catch {
    // ignore storage quota/privacy mode issues
  }
}

interface AuthResult {
  ok: boolean;
  message?: string;
  needsEmailConfirmation?: boolean;
}

interface AuthState {
  initializing: boolean;
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  systemConfig: SystemSettings;
  hasAnyUser: boolean | null;
  demoMode: boolean;
  recoveryMode: boolean;
  authNotice: { tone: 'info' | 'success' | 'error'; text: string } | null;
  initialize: () => Promise<void>;
  fetchPublicSystemConfig: () => Promise<void>;
  refreshProfile: (userId?: string) => Promise<UserProfile | null>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (fullName: string, email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  resendVerification: (email: string) => Promise<AuthResult>;
  updateOwnName: (fullName: string) => Promise<AuthResult>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  setSystemConfigLocal: (next: SystemSettings) => void;
  clearNotice: () => void;
}

let authSubscriptionAttached = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  initializing: true,
  session: null,
  user: null,
  profile: null,
  systemConfig: DEFAULT_SYSTEM_SETTINGS,
  hasAnyUser: null,
  demoMode: readDemoFlag(),
  recoveryMode: false,
  authNotice: null,

  clearNotice: () => set({ authNotice: null }),

  setSystemConfigLocal: (next) => set({ systemConfig: next }),

  fetchPublicSystemConfig: async () => {
    try {
      const sb = getSupabase();
      const [settingsRes, anyUserRes] = await Promise.all([
        sb.from('system_settings').select('*').eq('id', 1).maybeSingle(),
        sb.rpc('has_any_user'),
      ]);
      if (settingsRes.data) {
        const s = settingsRes.data as Partial<SystemSettings>;
        set({
          systemConfig: {
            ...DEFAULT_SYSTEM_SETTINGS,
            ...s,
            enabled_ai_providers: Array.isArray(s.enabled_ai_providers)
              ? s.enabled_ai_providers
              : DEFAULT_SYSTEM_SETTINGS.enabled_ai_providers,
            enabled_image_models: Array.isArray(s.enabled_image_models)
              ? s.enabled_image_models
              : DEFAULT_SYSTEM_SETTINGS.enabled_image_models,
            feature_flags: {
              ...DEFAULT_SYSTEM_SETTINGS.feature_flags,
              ...(s.feature_flags || {}),
            },
          },
        });
      }
      if (typeof anyUserRes.data === 'boolean') {
        set({ hasAnyUser: anyUserRes.data });
      }
    } catch {
      // Fallback safely to defaults if network drops temporarily
    }
  },

  refreshProfile: async (explicitUserId) => {
    const uid = explicitUserId || get().user?.id;
    if (!uid) {
      set({ profile: null });
      return null;
    }
    try {
      const sb = getSupabase();
      const { data, error } = await sb
        .from('profiles')
        .select('id,email,full_name,avatar_url,role,is_super_admin,status,ai_daily_quota,notes,last_seen_at,created_at,updated_at')
        .eq('id', uid)
        .maybeSingle();
      if (error || !data) {
        set({ profile: null });
        return null;
      }
      const profile = data as UserProfile;
      set({ profile });
      return profile;
    } catch {
      return null;
    }
  },

  initialize: async () => {
    const sb = getSupabase();

    // Detect Supabase recovery hash callback early
    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      set({ recoveryMode: true });
    }

    await get().fetchPublicSystemConfig();

    try {
      const { data } = await sb.auth.getSession();
      const session = data.session || null;
      set({ session, user: session?.user || null });
      if (session?.user) {
        writeDemoFlag(false);
        set({ demoMode: false });
        await get().refreshProfile(session.user.id);
      }
    } catch {
      // remain unauthenticated cleanly
    } finally {
      set({ initializing: false });
    }

    if (!authSubscriptionAttached) {
      authSubscriptionAttached = true;
      sb.auth.onAuthStateChange(async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          set({ recoveryMode: true, session, user: session?.user || null });
          return;
        }
        set({ session: session || null, user: session?.user || null });
        if (session?.user) {
          writeDemoFlag(false);
          set({ demoMode: false });
          await get().refreshProfile(session.user.id);
          await get().fetchPublicSystemConfig();
        } else {
          set({ profile: null });
        }
      });
    }
  },

  signIn: async (email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { ok: false, message: 'Enter both your email and password.' };
    }
    const sb = getSupabase();
    const { data, error } = await sb.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) {
      const msg = error.message.toLowerCase().includes('email not confirmed')
        ? 'Your email is not confirmed yet. Check your inbox for the verification link or click "Resend confirmation".'
        : error.message.toLowerCase().includes('banned')
          ? 'This account has been suspended by an administrator.'
          : error.message;
      set({ authNotice: { tone: 'error', text: msg } });
      return { ok: false, message: msg };
    }
    writeDemoFlag(false);
    set({
      session: data.session,
      user: data.user,
      demoMode: false,
      recoveryMode: false,
      authNotice: null,
    });
    await get().refreshProfile(data.user.id);
    await get().fetchPublicSystemConfig();
    return { ok: true };
  },

  signUp: async (fullName, email, password) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    if (!cleanName) return { ok: false, message: 'Please enter your full name.' };
    if (!cleanEmail || !cleanEmail.includes('@')) return { ok: false, message: 'Please enter a valid email address.' };
    if (password.length < 8) return { ok: false, message: 'Use a password with at least 8 characters.' };

    const sb = getSupabase();
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : 'https://folio-publishing-suite.vercel.app';
    const { data, error } = await sb.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: { full_name: cleanName },
      },
    });
    if (error) {
      set({ authNotice: { tone: 'error', text: error.message } });
      return { ok: false, message: error.message };
    }
    // Supabase returns obfuscated empty identities array if email is already registered with confirmation enabled
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      const msg = 'An account with this email already exists. Try signing in or resetting your password.';
      set({ authNotice: { tone: 'error', text: msg } });
      return { ok: false, message: msg };
    }
    if (!data.session) {
      const msg = `Verification link sent to ${cleanEmail}. Confirm your email to activate your account${get().hasAnyUser === false ? ' as Super Admin' : ''}.`;
      set({ authNotice: { tone: 'success', text: msg } });
      return { ok: true, needsEmailConfirmation: true, message: msg };
    }
    writeDemoFlag(false);
    set({ session: data.session, user: data.user, demoMode: false, authNotice: null });
    if (data.user) await get().refreshProfile(data.user.id);
    await get().fetchPublicSystemConfig();
    return { ok: true };
  },

  signOut: async () => {
    const sb = getSupabase();
    await flushAccountAICredentialsSave().catch(() => {});
    await sb.auth.signOut().catch(() => {});
    writeDemoFlag(false);
    set({
      session: null,
      user: null,
      profile: null,
      demoMode: false,
      recoveryMode: false,
      authNotice: null,
    });
    await get().fetchPublicSystemConfig();
  },

  requestPasswordReset: async (email) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, message: 'Enter your account email first.' };
    }
    const sb = getSupabase();
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : 'https://folio-publishing-suite.vercel.app';
    const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    if (error) {
      set({ authNotice: { tone: 'error', text: error.message } });
      return { ok: false, message: error.message };
    }
    const msg = `If an account exists for ${cleanEmail}, a password reset link has been sent.`;
    set({ authNotice: { tone: 'success', text: msg } });
    return { ok: true, message: msg };
  },

  updatePassword: async (newPassword) => {
    if (newPassword.length < 8) {
      return { ok: false, message: 'Password must be at least 8 characters.' };
    }
    const sb = getSupabase();
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) {
      set({ authNotice: { tone: 'error', text: error.message } });
      return { ok: false, message: error.message };
    }
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    set({
      recoveryMode: false,
      authNotice: { tone: 'success', text: 'Your password has been updated. Welcome back.' },
    });
    await get().refreshProfile();
    return { ok: true };
  },

  resendVerification: async (email) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, message: 'Enter your email address above first.' };
    }
    const sb = getSupabase();
    const { error } = await sb.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : 'https://folio-publishing-suite.vercel.app',
      },
    });
    if (error) {
      set({ authNotice: { tone: 'error', text: error.message } });
      return { ok: false, message: error.message };
    }
    const msg = `Fresh confirmation link sent to ${cleanEmail}.`;
    set({ authNotice: { tone: 'success', text: msg } });
    return { ok: true, message: msg };
  },

  updateOwnName: async (fullName) => {
    const user = get().user;
    if (!user) return { ok: false, message: 'Not signed in.' };
    const clean = fullName.trim().slice(0, 120);
    if (!clean) return { ok: false, message: 'Display name cannot be empty.' };
    const sb = getSupabase();
    const { error } = await sb.from('profiles').update({ full_name: clean }).eq('id', user.id);
    if (error) return { ok: false, message: error.message };
    await get().refreshProfile(user.id);
    return { ok: true, message: 'Profile name updated.' };
  },

  enterDemoMode: () => {
    if (!get().systemConfig.feature_flags.demo_preview) return;
    writeDemoFlag(true);
    set({ demoMode: true, authNotice: null });
  },

  exitDemoMode: () => {
    writeDemoFlag(false);
    set({ demoMode: false });
  },
}));

export function useIsVerifiedAdmin(): boolean {
  const profile = useAuthStore((s) => s.profile);
  const demoMode = useAuthStore((s) => s.demoMode);
  const session = useAuthStore((s) => s.session);
  return Boolean(session && !demoMode && profile && profile.role === 'admin' && profile.status === 'active');
}
