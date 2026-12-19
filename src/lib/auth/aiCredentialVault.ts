import { create } from 'zustand';
import type { AIProviderSettings, EcosystemSettings } from '../../types';
import { getSupabase } from './supabaseClient';

export interface AICredentialVaultValues {
  openaiKey: string;
  anthropicKey: string;
  geminiKey: string;
  linearApiKey: string;
}

type VaultStatus = 'idle' | 'loading' | 'saving' | 'saved' | 'error' | 'not-signed-in';

interface AICredentialVaultState {
  status: VaultStatus;
  message: string;
  set: (status: VaultStatus, message?: string) => void;
}

export const useAICredentialVaultStore = create<AICredentialVaultState>((set) => ({
  status: 'idle',
  message: '',
  set: (status, message = '') => set({ status, message }),
}));

const EMPTY_CREDENTIALS: AICredentialVaultValues = {
  openaiKey: '',
  anthropicKey: '',
  geminiKey: '',
  linearApiKey: '',
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingCredentials: AICredentialVaultValues | null = null;
let saveGeneration = 0;

function hasAnyCredential(values: AICredentialVaultValues): boolean {
  return Object.values(values).some((value) => value.trim().length > 0);
}

export function getCredentialsFromSettings(
  aiSettings: AIProviderSettings,
  ecosystem: EcosystemSettings
): AICredentialVaultValues {
  return {
    openaiKey: aiSettings.openaiKey || '',
    anthropicKey: aiSettings.anthropicKey || '',
    geminiKey: aiSettings.geminiKey || '',
    linearApiKey: ecosystem.linearApiKey || '',
  };
}

async function currentUserId(): Promise<string | null> {
  const { data, error } = await getSupabase().auth.getUser();
  if (error) throw error;
  return data.user?.id || null;
}

async function writeCredentials(values: AICredentialVaultValues, expectedUserId?: string): Promise<void> {
  const userId = await currentUserId();
  if (!userId || (expectedUserId && userId !== expectedUserId)) {
    throw new Error('Sign in to FOLIO to save provider keys to your account.');
  }
  const { error } = await getSupabase().from('user_ai_credentials').upsert({
    user_id: userId,
    openai_key: values.openaiKey,
    anthropic_key: values.anthropicKey,
    gemini_key: values.geminiKey,
    linear_api_key: values.linearApiKey,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) throw error;
}

/** Load a user's account vault. A one-time import migrates keys from legacy localStorage. */
export async function loadAccountAICredentials(options: {
  userId: string;
  allowLegacyImport: boolean;
  legacyValues: AICredentialVaultValues;
}): Promise<AICredentialVaultValues> {
  useAICredentialVaultStore.getState().set('loading', 'Loading account API keys…');
  const { data, error } = await getSupabase()
    .from('user_ai_credentials')
    .select('openai_key,anthropic_key,gemini_key,linear_api_key')
    .eq('user_id', options.userId)
    .maybeSingle();
  if (error) throw error;

  if (data) {
    const values: AICredentialVaultValues = {
      openaiKey: data.openai_key || '',
      anthropicKey: data.anthropic_key || '',
      geminiKey: data.gemini_key || '',
      linearApiKey: data.linear_api_key || '',
    };
    useAICredentialVaultStore.getState().set('saved', 'Loaded from your FOLIO account vault.');
    return values;
  }

  const imported = options.allowLegacyImport ? options.legacyValues : EMPTY_CREDENTIALS;
  if (hasAnyCredential(imported)) {
    await writeCredentials(imported, options.userId);
    useAICredentialVaultStore.getState().set('saved', 'Imported existing browser keys into your FOLIO account vault.');
    return imported;
  }

  useAICredentialVaultStore.getState().set('saved', 'No provider keys saved yet.');
  return EMPTY_CREDENTIALS;
}

/** Debounced per-account save; the key never enters localStorage or workspace snapshots. */
export function queueAccountAICredentialsSave(
  userId: string,
  aiSettings: AIProviderSettings,
  ecosystem: EcosystemSettings
): void {
  pendingCredentials = getCredentialsFromSettings(aiSettings, ecosystem);
  const request = ++saveGeneration;
  useAICredentialVaultStore.getState().set('saving', 'Saving keys to your FOLIO account vault…');
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const values = pendingCredentials || EMPTY_CREDENTIALS;
    void writeCredentials(values, userId).then(() => {
      if (request === saveGeneration) {
        useAICredentialVaultStore.getState().set('saved', 'Saved to your FOLIO account vault.');
      }
    }).catch((error) => {
      if (request === saveGeneration) {
        const message = error instanceof Error ? error.message : 'Could not save API keys to your account.';
        useAICredentialVaultStore.getState().set('error', message);
      }
    });
  }, 900);
}

export async function flushAccountAICredentialsSave(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!pendingCredentials) return;
  const values = pendingCredentials;
  pendingCredentials = null;
  const request = ++saveGeneration;
  try {
    await writeCredentials(values);
    if (request === saveGeneration) useAICredentialVaultStore.getState().set('saved', 'Saved to your FOLIO account vault.');
  } catch (error) {
    if (request === saveGeneration) {
      useAICredentialVaultStore.getState().set('error', error instanceof Error ? error.message : 'Could not save API keys to your account.');
    }
    throw error;
  }
}

export function clearPendingAccountAICredentialsSave(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  pendingCredentials = null;
  saveGeneration += 1;
}
