import { create } from 'zustand';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabase } from '../auth/supabaseClient';
import { useAuthStore } from '../../store/useAuthStore';
import {
  clearPendingAccountAICredentialsSave,
  getCredentialsFromSettings,
  loadAccountAICredentials,
  queueAccountAICredentialsSave,
  type AICredentialVaultValues,
} from '../auth/aiCredentialVault';
import {
  APP_STORAGE_KEY,
  applySyncedAppSnapshot,
  getAppDataSnapshot,
  hasSavedLocalAppData,
  persistAppSnapshot,
  useAppStore,
  type PersistedAppSnapshot,
} from '../../store/useAppStore';

export type CloudSyncStatus = 'idle' | 'loading' | 'pending' | 'syncing' | 'synced' | 'error';
export type CloudSaveCadence = 'default' | 'immediate' | '1m' | '5m' | '15m' | 'manual';
type EffectiveSaveCadence = Exclude<CloudSaveCadence, 'default'>;

interface CloudSyncState {
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  message: string | null;
  set: (patch: Partial<Omit<CloudSyncState, 'set'>>) => void;
}

export const useCloudSyncStore = create<CloudSyncState>((set) => ({
  status: 'idle',
  lastSyncedAt: null,
  message: null,
  set: (patch) => set(patch),
}));

interface WorkspacePayload {
  schemaVersion: 1;
  updatedAt: string;
  clientId: string;
  workspace: PersistedAppSnapshot;
}

interface WorkspaceRow {
  payload: WorkspacePayload;
  revision: number;
  client_id: string;
  updated_at: string;
}

const OWNER_KEY = 'folio_workspace_sync_owner_v1';
const CLIENT_ID_KEY = 'folio_workspace_sync_client_v1';
const META_PREFIX = 'folio_workspace_sync_meta_v1:';
const PUSH_DEBOUNCE_MS = 900;
const SAVE_CADENCE_KEY = 'folio_workspace_save_cadence_v1:';

let currentUserId: string | null = null;
let selectedSaveCadence: CloudSaveCadence = 'default';
let clientId = '';
let revision = 0;
let isReady = false;
let applyingRemote = false;
let isDirty = false;
let changeSequence = 0;
let flushRunning = false;
let pendingUpdatedAt = '';
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let catchupTimer: ReturnType<typeof setInterval> | null = null;
let stopStoreSubscription: (() => void) | null = null;
let channel: RealtimeChannel | null = null;
let generation = 0;

const SAVE_CADENCE_VALUES: EffectiveSaveCadence[] = ['immediate', '1m', '5m', '15m', 'manual'];

function effectiveSaveCadence(): EffectiveSaveCadence {
  if (selectedSaveCadence !== 'default') return selectedSaveCadence;
  const configured = useAuthStore.getState().systemConfig.workspace_save_default;
  return SAVE_CADENCE_VALUES.includes(configured as EffectiveSaveCadence)
    ? configured as EffectiveSaveCadence
    : 'immediate';
}

function readSaveCadence(userId: string): CloudSaveCadence {
  try {
    const value = localStorage.getItem(`${SAVE_CADENCE_KEY}${userId}`) as CloudSaveCadence | null;
    return value && (value === 'default' || SAVE_CADENCE_VALUES.includes(value as EffectiveSaveCadence)) ? value : 'default';
  } catch {
    return 'default';
  }
}

export function getCloudSaveCadence(userId: string): CloudSaveCadence {
  return readSaveCadence(userId);
}

export function setCloudSaveCadence(userId: string, cadence: CloudSaveCadence): void {
  if (cadence !== 'default' && !SAVE_CADENCE_VALUES.includes(cadence)) return;
  selectedSaveCadence = cadence;
  try {
    localStorage.setItem(`${SAVE_CADENCE_KEY}${userId}`, cadence);
  } catch {
    // Saving locally remains available if browser storage is restricted.
  }
  if (currentUserId === userId && isDirty) schedulePush();
}

export function saveWorkspaceNow(): void {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = null;
  if (isReady && currentUserId && isDirty) void flushWorkspace();
}

function status(status: CloudSyncStatus, message: string | null = null, lastSyncedAt?: string | null) {
  useCloudSyncStore.getState().set({
    status,
    message,
    ...(lastSyncedAt !== undefined ? { lastSyncedAt } : {}),
  });
}

function cleanWorkspace(snapshot: PersistedAppSnapshot): PersistedAppSnapshot {
  return {
    ...snapshot,
    deletedBookTombstones: snapshot.deletedBookTombstones || {},
    aiSettings: {
      ...snapshot.aiSettings,
      // BYOK secrets use the account credential vault, never the general workspace snapshot.
      openaiKey: '',
      anthropicKey: '',
      geminiKey: '',
    },
    ecosystem: {
      ...snapshot.ecosystem,
      supabaseAnonKey: '',
      linearApiKey: '',
    },
  };
}

function makePayload(updatedAt = new Date().toISOString()): WorkspacePayload {
  return {
    schemaVersion: 1,
    updatedAt,
    clientId,
    workspace: cleanWorkspace(getAppDataSnapshot()),
  };
}

function payloadFromUnknown(value: unknown): WorkspacePayload | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<WorkspacePayload>;
  const workspace = candidate.workspace as Partial<PersistedAppSnapshot> | undefined;
  if (candidate.schemaVersion !== 1 || !workspace || !Array.isArray(workspace.books)) return null;
  if (!workspace.aiSettings || !workspace.ecosystem || !workspace.editorPrefs) return null;
  return {
    schemaVersion: 1,
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date(0).toISOString(),
    clientId: typeof candidate.clientId === 'string' ? candidate.clientId : '',
    workspace: cleanWorkspace(workspace as PersistedAppSnapshot),
  };
}

function bookTimestamp(book: any): number {
  const value = Date.parse(book?.updatedAt || book?.createdAt || '');
  return Number.isFinite(value) ? value : 0;
}

function mergePayloads(remote: WorkspacePayload, local: WorkspacePayload): WorkspacePayload {
  const books = new Map<string, PersistedAppSnapshot['books'][number]>();
  const tombstones = { ...(remote.workspace.deletedBookTombstones || {}) };
  for (const [id, removedAt] of Object.entries(local.workspace.deletedBookTombstones || {})) {
    const existing = tombstones[id];
    if (!existing || Date.parse(removedAt) > Date.parse(existing)) tombstones[id] = removedAt;
  }
  for (const book of remote.workspace.books) books.set(book.id, book);
  for (const book of local.workspace.books) {
    const existing = books.get(book.id);
    if (!existing || bookTimestamp(book) > bookTimestamp(existing)) books.set(book.id, book);
  }

  const mergedBooks = [...books.values()].filter((book) => {
    const removedAt = Date.parse(tombstones[book.id] || '');
    return !Number.isFinite(removedAt) || bookTimestamp(book) > removedAt;
  }).sort((a, b) => bookTimestamp(b) - bookTimestamp(a));
  const localIsNewer = Date.parse(local.updatedAt) > Date.parse(remote.updatedAt);
  const chosen = localIsNewer ? local : remote;
  const activeBookId = mergedBooks.some((book) => book.id === chosen.workspace.activeBookId)
    ? chosen.workspace.activeBookId
    : mergedBooks[0]?.id || '';
  const activeBook = mergedBooks.find((book) => book.id === activeBookId);

  return {
    ...chosen,
    updatedAt: localIsNewer ? local.updatedAt : remote.updatedAt,
    workspace: {
      ...chosen.workspace,
      books: mergedBooks,
      deletedBookTombstones: tombstones,
      activeBookId,
      activeChapterId: activeBook?.chapters.some((chapter) => chapter.id === chosen.workspace.activeChapterId)
        ? chosen.workspace.activeChapterId
        : activeBook?.chapters[0]?.id || '',
      activeCharacterId: activeBook?.characters.some((item) => item.id === chosen.workspace.activeCharacterId)
        ? chosen.workspace.activeCharacterId
        : activeBook?.characters[0]?.id || '',
      activeCodexId: activeBook?.codex.some((item) => item.id === chosen.workspace.activeCodexId)
        ? chosen.workspace.activeCodexId
        : activeBook?.codex[0]?.id || '',
    },
  };
}

function workspaceJson(payload: WorkspacePayload): string {
  return JSON.stringify(payload.workspace);
}

function localMetaKey(userId: string) {
  return `${META_PREFIX}${userId}`;
}

function readLocalUpdatedAt(userId: string): string {
  try {
    return localStorage.getItem(localMetaKey(userId)) || new Date(0).toISOString();
  } catch {
    return new Date(0).toISOString();
  }
}

function writeLocalOwner(userId: string, updatedAt: string) {
  try {
    localStorage.setItem(OWNER_KEY, userId);
    localStorage.setItem(localMetaKey(userId), updatedAt);
  } catch {
    // App state continues to work locally if browser storage is unavailable.
  }
}

function ensureClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `device-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `device-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

async function fetchWorkspace(userId: string, requestGeneration: number): Promise<WorkspaceRow | null> {
  const { data, error } = await getSupabase()
    .from('user_workspace_state')
    .select('payload,revision,client_id,updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (requestGeneration !== generation) return null;
  if (error) throw error;
  if (!data) return null;
  const row = data as WorkspaceRow;
  if (!payloadFromUnknown(row.payload)) throw new Error('Cloud workspace data is not in a supported format.');
  return row;
}

function applyPayload(payload: WorkspacePayload) {
  applyingRemote = true;
  try {
    applySyncedAppSnapshot(payload.workspace);
    writeLocalOwner(currentUserId || '', payload.updatedAt);
  } finally {
    applyingRemote = false;
  }
}

function queueWorkspaceSave(delay: number, resetTimer: boolean, allowManual = false) {
  if (!isReady || !currentUserId || !isDirty) return;
  if (effectiveSaveCadence() === 'manual' && !allowManual) {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = null;
    status('pending', 'Changes are saved on this device. Use Save now to sync them to your account.');
    return;
  }
  if (pushTimer && !resetTimer) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void flushWorkspace();
  }, delay);
  status('pending', 'Cloud save is scheduled.');
}

function cadenceDelay(): number {
  switch (effectiveSaveCadence()) {
    case '1m': return 60_000;
    case '5m': return 5 * 60_000;
    case '15m': return 15 * 60_000;
    case 'manual': return 0;
    default: return PUSH_DEBOUNCE_MS;
  }
}

function schedulePush(delay?: number) {
  if (!isReady || !currentUserId) return;
  isDirty = true;
  changeSequence += 1;
  pendingUpdatedAt = new Date().toISOString();
  writeLocalOwner(currentUserId, pendingUpdatedAt);
  const cadence = effectiveSaveCadence();
  // Immediate mode is a trailing debounce; longer intervals are measured from the first unsaved edit.
  queueWorkspaceSave(delay ?? cadenceDelay(), cadence === 'immediate' || delay !== undefined);
}

function subscribeToLocalChanges() {
  stopStoreSubscription?.();
  stopStoreSubscription = useAppStore.subscribe((state, previous) => {
    if (!isReady || applyingRemote || !currentUserId) return;
    const credentialsChanged = state.aiSettings.openaiKey !== previous.aiSettings.openaiKey
      || state.aiSettings.anthropicKey !== previous.aiSettings.anthropicKey
      || state.aiSettings.geminiKey !== previous.aiSettings.geminiKey
      || state.ecosystem.linearApiKey !== previous.ecosystem.linearApiKey;
    if (credentialsChanged) queueAccountAICredentialsSave(currentUserId, state.aiSettings, state.ecosystem);
    const changed = state.theme !== previous.theme
      || state.activeRole !== previous.activeRole
      || state.books !== previous.books
      || state.deletedBookTombstones !== previous.deletedBookTombstones
      || state.activeBookId !== previous.activeBookId
      || state.activeChapterId !== previous.activeChapterId
      || state.activeSceneId !== previous.activeSceneId
      || state.activeCharacterId !== previous.activeCharacterId
      || state.activeCodexId !== previous.activeCodexId
      || state.ignoredProofIssueIds !== previous.ignoredProofIssueIds
      || state.aiSettings !== previous.aiSettings
      || state.ecosystem !== previous.ecosystem
      || state.editorPrefs !== previous.editorPrefs
      || state.writingActivity !== previous.writingActivity;
    if (!changed) return;
    persistAppSnapshot(state);
    schedulePush();
  });
}

async function reconcileRemoteRow(row: WorkspaceRow, requestGeneration: number) {
  if (requestGeneration !== generation || !currentUserId) return;
  const remote = payloadFromUnknown(row.payload);
  if (!remote) throw new Error('Cloud workspace data is not in a supported format.');
  revision = Number(row.revision) || 0;
  const local = makePayload(pendingUpdatedAt || readLocalUpdatedAt(currentUserId));
  const merged = isDirty ? mergePayloads(remote, local) : remote;
  const remoteJson = workspaceJson(remote);
  const mergedJson = workspaceJson(merged);
  if (mergedJson !== workspaceJson(makePayload())) applyPayload(merged);
  if (mergedJson !== remoteJson) {
    isDirty = true;
    schedulePush();
  } else {
    isDirty = false;
    status('synced', null, row.updated_at);
  }
}

async function flushWorkspace(): Promise<void> {
  if (!isReady || !currentUserId || !isDirty) return;
  if (flushRunning) {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { void flushWorkspace(); }, 300);
    return;
  }
  flushRunning = true;
  const requestGeneration = generation;
  const sequenceAtStart = changeSequence;
  const payload = makePayload(pendingUpdatedAt || new Date().toISOString());
  status('syncing');
  try {
    const { data, error } = await getSupabase().rpc('save_user_workspace_state', {
      p_payload: payload,
      p_expected_revision: revision,
      p_client_id: clientId,
    });
    if (requestGeneration !== generation) return;
    if (error) throw error;
    const newRevision = typeof data === 'number' ? data : Number(data);
    if (!Number.isFinite(newRevision) || newRevision < 1) {
      const latest = await fetchWorkspace(currentUserId, requestGeneration);
      if (requestGeneration !== generation) return;
      if (!latest) throw new Error('Cloud sync conflict could not be resolved.');
      revision = Number(latest.revision) || 0;
      const remote = payloadFromUnknown(latest.payload);
      if (!remote) throw new Error('Cloud workspace data is not in a supported format.');
      const merged = mergePayloads(remote, payload);
      applyPayload(merged);
      isDirty = workspaceJson(merged) !== workspaceJson(remote);
      if (isDirty) {
        if (pushTimer) clearTimeout(pushTimer);
        pushTimer = setTimeout(() => { void flushWorkspace(); }, 250);
      } else {
        status('synced', null, latest.updated_at);
      }
      return;
    }
    revision = newRevision;
    if (sequenceAtStart === changeSequence) {
      isDirty = false;
      status('synced', null, new Date().toISOString());
    } else {
      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = setTimeout(() => { void flushWorkspace(); }, 250);
    }
  } catch (error) {
    if (requestGeneration === generation) {
      const message = error instanceof Error ? error.message : 'Could not save the cloud workspace.';
      status('error', message);
    }
  } finally {
    flushRunning = false;
  }
}

async function handleRealtimeRow(value: unknown, requestGeneration: number) {
  if (requestGeneration !== generation || !currentUserId || !value || typeof value !== 'object') return;
  const row = value as WorkspaceRow;
  const incomingRevision = Number(row.revision) || 0;
  if (incomingRevision <= revision) return;
  revision = incomingRevision;
  const remote = payloadFromUnknown(row.payload);
  if (!remote) {
    status('error', 'Received unsupported cloud workspace data.');
    return;
  }
  if (row.client_id === clientId) {
    if (!isDirty) status('synced', null, row.updated_at);
    return;
  }
  try {
    await reconcileRemoteRow(row, requestGeneration);
  } catch (error) {
    status('error', error instanceof Error ? error.message : 'Could not apply a cloud update.');
  }
}

async function syncWorkspaceForUser(userId: string, requestGeneration: number) {
  status('loading');
  clientId = ensureClientId();
  const supabase = getSupabase();
  const originalLocal = (() => {
    try { return localStorage.getItem(APP_STORAGE_KEY); } catch { return null; }
  })();
  const localOwner = (() => {
    try { return localStorage.getItem(OWNER_KEY); } catch { return null; }
  })();
  const ownerMismatch = Boolean(localOwner && localOwner !== userId);

  if (ownerMismatch && originalLocal) {
    try {
      const backup = JSON.parse(originalLocal);
      if (backup.aiSettings) {
        backup.aiSettings.openaiKey = '';
        backup.aiSettings.anthropicKey = '';
        backup.aiSettings.geminiKey = '';
      }
      if (backup.ecosystem) backup.ecosystem.linearApiKey = '';
      localStorage.setItem(`${APP_STORAGE_KEY}_backup_${localOwner}_${Date.now()}`, JSON.stringify(backup));
    } catch { /* best-effort account-switch backup */ }
  }

  // Move legacy browser-only BYOK keys to this authenticated account before workspace hydration.
  const legacyCredentials: AICredentialVaultValues = getCredentialsFromSettings(
    useAppStore.getState().aiSettings,
    useAppStore.getState().ecosystem,
  );
  const accountCredentials = await loadAccountAICredentials({
    userId,
    allowLegacyImport: !ownerMismatch,
    legacyValues: legacyCredentials,
  });
  if (requestGeneration !== generation) return;
  useAppStore.getState().updateAISettings({
    openaiKey: accountCredentials.openaiKey,
    anthropicKey: accountCredentials.anthropicKey,
    geminiKey: accountCredentials.geminiKey,
  });
  useAppStore.getState().updateEcosystem({ linearApiKey: accountCredentials.linearApiKey });

  let row = await fetchWorkspace(userId, requestGeneration);
  if (requestGeneration !== generation) return;

  if (ownerMismatch && !row) {
    applyingRemote = true;
    try { useAppStore.getState().resetDemoData(); } finally { applyingRemote = false; }
  }

  if (row) {
    revision = Number(row.revision) || 0;
    const remote = payloadFromUnknown(row.payload)!;
    const canMergeLocal = !ownerMismatch && hasSavedLocalAppData();
    const local = canMergeLocal
      ? makePayload(readLocalUpdatedAt(userId))
      : null;
    const merged = local ? mergePayloads(remote, local) : remote;
    applyPayload(merged);
    isDirty = workspaceJson(merged) !== workspaceJson(remote);
    status(isDirty ? 'syncing' : 'synced', null, row.updated_at);
    writeLocalOwner(userId, merged.updatedAt);
    if (isDirty) schedulePush(250);
  } else {
    // First sign-in on this account: preserve the existing local workspace by uploading it.
    const initial = makePayload(readLocalUpdatedAt(userId));
    applyPayload(initial);
    revision = 0;
    isDirty = true;
    isReady = true;
    subscribeToLocalChanges();
    writeLocalOwner(userId, initial.updatedAt);
    if (effectiveSaveCadence() === 'manual') {
      status('pending', 'This is the first cloud save for this account. Review your workspace, then choose Save now to upload it.');
    } else {
      await flushWorkspace();
      if (requestGeneration !== generation) return;
    }
  }

  isReady = true;
  subscribeToLocalChanges();
  channel = supabase
    .channel(`folio-workspace-${userId}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'user_workspace_sync_signal',
      filter: `user_id=eq.${userId}`,
    }, () => {
      // Fetch the snapshot over REST; Realtime carries only a small revision signal.
      void fetchWorkspace(userId, requestGeneration).then((latest) => {
        if (latest && requestGeneration === generation && Number(latest.revision) > revision) {
          void handleRealtimeRow(latest, requestGeneration);
        }
      }).catch((error) => {
        if (requestGeneration === generation) status('error', error instanceof Error ? error.message : 'Cloud sync refresh failed.');
      });
    })
    .subscribe((channelStatus) => {
      if (requestGeneration !== generation) return;
      if (channelStatus === 'SUBSCRIBED') {
        // Close the gap between the initial read and establishing the Realtime subscription.
        void fetchWorkspace(userId, requestGeneration).then((latest) => {
          if (latest && requestGeneration === generation && Number(latest.revision) > revision) {
            void handleRealtimeRow(latest, requestGeneration);
          }
        }).catch((error) => {
          if (requestGeneration === generation) status('error', error instanceof Error ? error.message : 'Cloud sync refresh failed.');
        });
      } else if (channelStatus === 'CHANNEL_ERROR' || channelStatus === 'TIMED_OUT') {
        status('error', 'Live sync connection interrupted; local changes are still saved on this device.');
      }
    });

  // Realtime is the fast path. Periodic reads recover from temporarily dropped subscriptions.
  catchupTimer = setInterval(() => {
    void fetchWorkspace(userId, requestGeneration).then((latest) => {
      if (latest && requestGeneration === generation && Number(latest.revision) > revision) {
        void handleRealtimeRow(latest, requestGeneration);
      }
    }).catch(() => {
      // Don't interrupt writing for a transient background refresh failure.
    });
  }, 20_000);
}

export function startAppCloudSync(userId: string | null): () => void {
  if (!userId) {
    stopAppCloudSync();
    return () => {};
  }
  if (currentUserId === userId && isReady) return () => stopAppCloudSync();
  stopAppCloudSync();
  currentUserId = userId;
  selectedSaveCadence = readSaveCadence(userId);
  const requestGeneration = generation;
  void syncWorkspaceForUser(userId, requestGeneration).catch((error) => {
    if (requestGeneration === generation) {
      status('error', error instanceof Error ? error.message : 'Cloud workspace sync failed.');
    }
  });
  return () => {
    if (currentUserId === userId) stopAppCloudSync();
  };
}

export function stopAppCloudSync(): void {
  const hadAccountSession = Boolean(currentUserId);
  generation += 1;
  currentUserId = null;
  selectedSaveCadence = 'default';
  isReady = false;
  isDirty = false;
  flushRunning = false;
  revision = 0;
  if (pushTimer) clearTimeout(pushTimer);
  if (catchupTimer) clearInterval(catchupTimer);
  pushTimer = null;
  catchupTimer = null;
  stopStoreSubscription?.();
  stopStoreSubscription = null;
  if (channel) void getSupabase().removeChannel(channel);
  channel = null;
  clearPendingAccountAICredentialsSave();
  if (hadAccountSession) {
    const state = useAppStore.getState();
    if (state.aiSettings.openaiKey || state.aiSettings.anthropicKey || state.aiSettings.geminiKey) {
      state.updateAISettings({ openaiKey: '', anthropicKey: '', geminiKey: '' });
    }
    if (state.ecosystem.linearApiKey) state.updateEcosystem({ linearApiKey: '' });
  }
  status('idle');
}
