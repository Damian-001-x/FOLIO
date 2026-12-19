import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type UserSystemRole = 'admin' | 'author' | 'editor' | 'reviewer' | 'reader';
export type UserAccountStatus = 'active' | 'suspended' | 'pending';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  role: UserSystemRole;
  is_super_admin: boolean;
  status: UserAccountStatus;
  ai_daily_quota: number;
  notes?: string;
  last_seen_at?: string | null;
  created_at: string;
  updated_at?: string;
  email_confirmed?: boolean;
  last_sign_in_at?: string | null;
  banned_until?: string | null;
}

export interface FeatureFlags {
  ai_studio: boolean;
  character_atelier: boolean;
  cloud_sync: boolean;
  exports: boolean;
  demo_preview: boolean;
  team_review: boolean;
}

export interface SystemSettings {
  id: number;
  site_name: string;
  allow_signups: boolean;
  require_approval: boolean;
  maintenance_mode: boolean;
  maintenance_message: string;
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_tone: 'info' | 'warning' | 'success';
  default_signup_role: Exclude<UserSystemRole, 'admin'>;
  workspace_save_default: 'immediate' | '1m' | '5m' | '15m' | 'manual';
  default_ai_provider: string;
  enabled_ai_providers: string[];
  enabled_image_models: string[];
  feature_flags: FeatureFlags;
  updated_by?: string | null;
  updated_at?: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id?: string | null;
  actor_email?: string | null;
  action: string;
  target_type?: string | null;
  target_id?: string | null;
  details: Record<string, any>;
  created_at: string;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  id: 1,
  site_name: 'FOLIO Publishing Suite',
  allow_signups: true,
  require_approval: false,
  maintenance_mode: false,
  maintenance_message: 'FOLIO is undergoing scheduled maintenance. Please check back shortly.',
  announcement_enabled: false,
  announcement_text: '',
  announcement_tone: 'info',
  default_signup_role: 'author',
  workspace_save_default: 'immediate',
  default_ai_provider: 'openai',
  enabled_ai_providers: ['openai', 'anthropic', 'gemini', 'ollama', 'offline_smart'],
  enabled_image_models: [
    'gpt-image-1',
    'gpt-image-1-mini',
    'dall-e-3',
    'dall-e-2',
    'gemini-nano-banana-3',
    'gemini-3.1-flash-lite-image',
    'gemini-3.1-flash-image',
    'gemini-3-pro-image',
    'prompt_only',
  ],
  feature_flags: {
    ai_studio: true,
    character_atelier: true,
    cloud_sync: true,
    exports: true,
    demo_preview: true,
    team_review: true,
  },
};

// Public anon endpoint & publishable anon JWT (strictly enforced by Postgres RLS).
const FALLBACK_SUPABASE_URL = 'https://lplvedazmkylwaxrffgg.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxwbHZlZGF6bWt5bHdheHJmZmdnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0MjE2MzgsImV4cCI6MjExMjk5NzYzOH0.eXNCBMLAnI_sre38blolP8_dIn0_NwDm83v7_Ny1AlQ';

const envUrl = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
const envAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string | undefined;

export const SUPABASE_URL = (envUrl || FALLBACK_SUPABASE_URL).replace(/\/$/, '');
export const SUPABASE_ANON_KEY = envAnonKey || FALLBACK_SUPABASE_ANON_KEY;

let clientSingleton: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!clientSingleton) {
    clientSingleton = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'folio_supabase_auth_v1',
      },
    });
  }
  return clientSingleton;
}
