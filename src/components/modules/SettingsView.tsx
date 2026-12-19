import React, { useEffect, useRef, useState } from 'react';
import { Sun, Moon, Database, HardDrive, Cloud, Layers, Rocket, Copy, Check, Upload, RotateCcw, Sparkles, Save } from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { AI_PERSONA_META } from '../../lib/ai/aiEngine';
import { IMAGE_MODELS, TEXT_MODEL_OPTIONS, VISION_MODEL_OPTIONS } from '../../lib/ai/modelCatalog';
import { buildEnvTemplate, SUPABASE_SCHEMA_PREVIEW, testSupabaseConnection } from '../../lib/integrations/ecosystem';
import { AIPersonaRole, AIProvider } from '../../types';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';
import { GlidingTabBar, HoldToConfirmButton } from '../ui/TactileMotion';
import { getPreferredLibraryStorage, LibraryStorage, setPreferredLibraryStorage } from '../../lib/library/libraryStore';
import { useAuthStore } from '../../store/useAuthStore';
import { CloudSaveCadence, getCloudSaveCadence, saveWorkspaceNow, setCloudSaveCadence, useCloudSyncStore } from '../../lib/sync/appSync';
import { useAICredentialVaultStore } from '../../lib/auth/aiCredentialVault';

export const SettingsView: React.FC = () => {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const updateAISettings = useAppStore((s) => s.updateAISettings);
  const updateRoleRouting = useAppStore((s) => s.updateRoleRouting);
  const ecosystem = useAppStore((s) => s.ecosystem);
  const updateEcosystem = useAppStore((s) => s.updateEcosystem);
  const editorPrefs = useAppStore((s) => s.editorPrefs);
  const updateEditorPrefs = useAppStore((s) => s.updateEditorPrefs);
  const importBookJson = useAppStore((s) => s.importBookJson);
  const resetDemoData = useAppStore((s) => s.resetDemoData);
  const pushToast = useAppStore((s) => s.pushToast);
  const userId = useAuthStore((s) => s.user?.id || null);
  const adminSaveDefault = useAuthStore((s) => s.systemConfig.workspace_save_default || 'immediate');
  const cloudSaveStatus = useCloudSyncStore((s) => s.status);
  const cloudSaveMessage = useCloudSyncStore((s) => s.message);
  const credentialVaultStatus = useAICredentialVaultStore((s) => s.status);
  const credentialVaultMessage = useAICredentialVaultStore((s) => s.message);
  const book = useActiveBook();

  const [tab, setTab] = useState<'ecosystem' | 'ai' | 'workspace'>('ecosystem');
  const [supaStatus, setSupaStatus] = useState<string>('');
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [libraryStorage, setLibraryStorage] = useState<LibraryStorage>(() => getPreferredLibraryStorage());
  const [saveCadence, setSaveCadence] = useState<CloudSaveCadence>(() => userId ? getCloudSaveCadence(userId) : 'default');
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSaveCadence(userId ? getCloudSaveCadence(userId) : 'default');
  }, [userId]);

  const chooseSaveCadence = (cadence: CloudSaveCadence) => {
    if (!userId) return;
    setSaveCadence(cadence);
    setCloudSaveCadence(userId, cadence);
  };

  const adminCadenceLabel: Record<string, string> = {
    immediate: 'Automatically after a short pause',
    '1m': 'Every 1 minute',
    '5m': 'Every 5 minutes',
    '15m': 'Every 15 minutes',
    manual: 'Manual save only',
  };

  const chooseLibraryStorage = (mode: LibraryStorage) => {
    setLibraryStorage(mode);
    setPreferredLibraryStorage(mode);
  };

  const handleTestSupabase = async () => {
    setSupaStatus('Testing endpoint…');
    const res = await testSupabaseConnection(ecosystem.supabaseUrl, ecosystem.supabaseAnonKey);
    setSupaStatus(res.message);
    updateEcosystem({ supabaseConnected: res.ok });
    pushToast(res.message, res.ok ? 'success' : 'warning');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        importBookJson(parsed);
      } catch {
        pushToast('Could not parse JSON backup file.', 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="p-5 lg:p-8 max-w-[1280px] mx-auto space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionEyebrow>Connected Infrastructure & Preferences</SectionEyebrow>
          <h2 className="font-display text-4xl font-semibold text-ink">Ecosystem & Settings</h2>
          <p className="text-xs text-ink-muted mt-1">
            Configure Supabase, Google Drive, Linear, Vercel deployment, multi-provider AI keys, and studio typography.
          </p>
        </div>
        <GlidingTabBar
          layoutId="settings-tab-pill"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'ecosystem', label: 'Ecosystem Hub' },
            { id: 'ai', label: 'AI Providers' },
            { id: 'workspace', label: 'Theme & Data' },
          ]}
          className="flex p-1 bg-subtle rounded-xl border border-line text-xs"
          buttonClassName="px-3.5 py-1.5 rounded-lg font-medium"
          pillClassName="bg-surface shadow-sm rounded-lg"
          activeTextClassName="text-ink"
          inactiveTextClassName="text-ink-muted hover:text-ink"
        />
      </div>

      {tab === 'ecosystem' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Supabase */}
            <Panel className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sage-soft text-sage flex items-center justify-center">
                    <Database className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-ink leading-none">Supabase Backend</h3>
                    <p className="text-[11px] text-ink-muted mt-1">Postgres · Auth · RLS · Realtime · Storage</p>
                  </div>
                </div>
                <Badge variant={ecosystem.supabaseConnected ? 'sage' : 'outline'}>
                  {ecosystem.supabaseConnected ? 'Connected' : 'Schema Ready'}
                </Badge>
              </div>
              <div className="space-y-2.5">
                <input value={ecosystem.supabaseUrl} onChange={(e) => updateEcosystem({ supabaseUrl: e.target.value })} placeholder="https://YOUR_REF.supabase.co" className="w-full px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
                <input type="password" value={ecosystem.supabaseAnonKey} onChange={(e) => updateEcosystem({ supabaseAnonKey: e.target.value })} placeholder="Supabase Anon Public Key" className="w-full px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
              </div>
              {supaStatus && <div className="text-[11px] text-ink-secondary bg-subtle p-2.5 rounded-lg">{supaStatus}</div>}
              <Button size="sm" variant="primary" onClick={handleTestSupabase}>Test Supabase Endpoint</Button>
              <pre className="p-3 rounded-xl bg-canvas border border-line font-mono text-[10px] text-ink-muted overflow-x-auto leading-relaxed">
                {SUPABASE_SCHEMA_PREVIEW}
              </pre>
            </Panel>

            {/* Linear */}
            <Panel className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
                    <Layers className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-ink leading-none">Linear Editorial Sync</h3>
                    <p className="text-[11px] text-ink-muted mt-1">Sync Kanban cards to Linear issues via /api/linear/sync</p>
                  </div>
                </div>
                <Badge variant="brass">Team: {ecosystem.linearTeamKey || 'OMN'}</Badge>
              </div>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[10px] uppercase font-semibold text-ink-muted mb-1">Team Key</label>
                  <input value={ecosystem.linearTeamKey} onChange={(e) => updateEcosystem({ linearTeamKey: e.target.value })} placeholder="OMN" className="w-full px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-semibold text-ink-muted mb-1">Linear Personal API Key (FOLIO account vault)</label>
                  <input type="password" value={ecosystem.linearApiKey} onChange={(e) => updateEcosystem({ linearApiKey: e.target.value })} placeholder="lin_api_..." className="w-full px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
                </div>
              </div>
              <div className="text-xs text-ink-muted bg-subtle p-3 rounded-xl">
                The key is saved to your signed-in FOLIO account vault and is not included in workspace snapshots. Sign in to sync it across devices. Serverless endpoint <span className="font-mono text-ink">/api/linear/sync.ts</span> is bundled and ready for Vercel deployment. In local preview, use <strong>Production Board → Linear Sync Payload</strong> to export issues cleanly.
              </div>
            </Panel>

            {/* Google Drive */}
            <Panel className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-brass-soft text-brass flex items-center justify-center">
                    <HardDrive className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-ink leading-none">Google Drive Sync</h3>
                    <p className="text-[11px] text-ink-muted mt-1">Automated manuscript snapshots & shared editor folders</p>
                  </div>
                </div>
                <Badge variant="outline">Route Ready</Badge>
              </div>
              <input value={ecosystem.googleDriveFolderId} onChange={(e) => updateEcosystem({ googleDriveFolderId: e.target.value })} placeholder="Google Drive Target Folder ID" className="w-full px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
              <div className="text-xs text-ink-muted leading-relaxed">
                Uses <span className="font-mono text-ink">/api/drive/export.ts</span> with your <span className="font-mono">GOOGLE_CLIENT_ID</span> & <span className="font-mono">GOOGLE_CLIENT_SECRET</span> environment vars on Vercel.
              </div>
            </Panel>

            {/* Vercel */}
            <Panel className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-subtle text-ink flex items-center justify-center">
                    <Rocket className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-ink leading-none">Vercel Deployment</h3>
                    <p className="text-[11px] text-ink-muted mt-1">vercel.json + SPA rewrites + /api/* serverless routes included</p>
                  </div>
                </div>
                <Badge variant="sage">Deploy Ready</Badge>
              </div>
              <input value={ecosystem.vercelDeployUrl} onChange={(e) => updateEcosystem({ vercelDeployUrl: e.target.value })} placeholder="https://folio-studio.vercel.app" className="w-full px-3 py-2 rounded-lg bg-canvas border border-line font-mono text-xs text-ink" />
              <div className="text-xs text-ink-muted space-y-1">
                <div>1. Push repository to GitHub or deploy via Vercel connector.</div>
                <div>2. Copy the environment variables below into Vercel Project Settings.</div>
                <div>3. Verify <span className="font-mono text-ink">/api/health</span> returns HTTP 200.</div>
              </div>
            </Panel>
          </div>

          <Panel className="p-6 space-y-3">
            <div className="flex items-center justify-between">
              <SectionEyebrow>.env.local Template Generator</SectionEyebrow>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(buildEnvTemplate(ecosystem));
                  setCopiedEnv(true);
                  pushToast('Copied .env.local template.', 'success');
                  setTimeout(() => setCopiedEnv(false), 1800);
                }}
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5 text-sage" /> : <Copy className="w-3.5 h-3.5" />} Copy Env File
              </Button>
            </div>
            <pre className="p-4 rounded-xl bg-canvas border border-line font-mono text-[11px] text-ink-secondary overflow-x-auto leading-relaxed">
              {buildEnvTemplate(ecosystem)}
            </pre>
          </Panel>
        </div>
      )}

      {tab === 'ai' && (
        <div className="space-y-6">
          <Panel className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <SectionEyebrow>Bring Your Own Keys + Offline Fallback</SectionEyebrow>
                <h3 className="font-display text-2xl font-semibold text-ink">AI Provider Credentials</h3>
              </div>
              <Badge variant={credentialVaultStatus === 'error' ? 'brass' : credentialVaultStatus === 'saved' ? 'sage' : 'outline'}>
                <Sparkles className="w-3 h-3" />
                {credentialVaultStatus === 'saving' || credentialVaultStatus === 'loading'
                  ? 'Syncing account vault'
                  : credentialVaultStatus === 'saved'
                    ? 'Saved to account vault'
                    : credentialVaultStatus === 'error'
                      ? 'Vault save issue'
                      : userId ? 'Account vault ready' : 'Sign in to save across devices'}
              </Badge>
            </div>
            <p className="rounded-xl bg-subtle px-3 py-2.5 text-[11px] leading-relaxed text-ink-secondary">
              API keys save automatically to your signed-in FOLIO account, separate from your manuscript backup, and are protected by account-level database access rules. Existing browser keys are imported once when you sign in. {userId ? credentialVaultMessage : 'Sign in to make keys persist across devices. New keys entered while signed out are session-only; legacy browser keys migrate after sign-in.'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-canvas border border-accent/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-ink">OpenAI (Primary · Dossiers + Images)</div>
                  <Badge variant="accent">Primary</Badge>
                </div>
                <input type="password" value={aiSettings.openaiKey} onChange={(e) => updateAISettings({ openaiKey: e.target.value })} placeholder="sk-..." className="w-full px-3 py-1.5 rounded-lg bg-surface border border-line font-mono text-xs text-ink" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={aiSettings.openaiDossierModel || 'gpt-4o'} onChange={(e) => updateAISettings({ openaiDossierModel: e.target.value })} title="Vision / Dossier model" className="px-2 py-1.5 rounded-lg bg-surface border border-line font-mono text-[11px] text-ink">
                    {VISION_MODEL_OPTIONS.openai.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                  <select value={aiSettings.openaiImageModel || 'gpt-image-1'} onChange={(e) => updateAISettings({ openaiImageModel: e.target.value })} title="OpenAI Image model" className="px-2 py-1.5 rounded-lg bg-surface border border-line font-mono text-[11px] text-ink">
                    {IMAGE_MODELS.filter((m) => m.provider === 'openai').map((m) => <option key={m.model} value={m.model}>{m.shortLabel}</option>)}
                  </select>
                </div>
                <select value={aiSettings.openaiModel} onChange={(e) => updateAISettings({ openaiModel: e.target.value })} title="Prose / Editorial model" className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line font-mono text-[11px] text-ink">
                  {TEXT_MODEL_OPTIONS.openai.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.note}</option>)}
                </select>
                <p className="text-[10px] text-ink-muted">Also supports server-side <span className="font-mono">OPENAI_API_KEY</span> in Vercel Env Vars via <span className="font-mono">/api/ai/character-studio</span>.</p>
              </div>
              <div className="p-4 rounded-xl bg-canvas border border-line space-y-2">
                <div className="text-xs font-semibold text-ink">Anthropic Claude</div>
                <input type="password" value={aiSettings.anthropicKey} onChange={(e) => updateAISettings({ anthropicKey: e.target.value })} placeholder="sk-ant-..." className="w-full px-3 py-1.5 rounded-lg bg-surface border border-line font-mono text-xs text-ink" />
                <select value={aiSettings.anthropicModel} onChange={(e) => updateAISettings({ anthropicModel: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line font-mono text-xs text-ink">
                  {TEXT_MODEL_OPTIONS.anthropic.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.note}</option>)}
                </select>
                <p className="text-[10px] text-ink-muted">Supports server-side <span className="font-mono">ANTHROPIC_API_KEY</span> for dossiers & editorial passes.</p>
              </div>
              <div className="p-4 rounded-xl bg-canvas border border-line space-y-2">
                <div className="text-xs font-semibold text-ink">Google Gemini &amp; Nano Banana</div>
                <input type="password" value={aiSettings.geminiKey} onChange={(e) => updateAISettings({ geminiKey: e.target.value })} placeholder="AIza..." className="w-full px-3 py-1.5 rounded-lg bg-surface border border-line font-mono text-xs text-ink" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={aiSettings.geminiModel} onChange={(e) => updateAISettings({ geminiModel: e.target.value })} title="Gemini Vision / Text model" className="px-2 py-1.5 rounded-lg bg-surface border border-line font-mono text-[11px] text-ink">
                    {TEXT_MODEL_OPTIONS.gemini.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                  <select value={aiSettings.geminiImageModel || 'gemini-nano-banana-3'} onChange={(e) => updateAISettings({ geminiImageModel: e.target.value })} title="Google Nano Banana Image model" className="px-2 py-1.5 rounded-lg bg-surface border border-line font-mono text-[11px] text-ink">
                    {IMAGE_MODELS.filter((m) => m.provider === 'gemini').map((m) => <option key={m.model} value={m.model}>{m.shortLabel}</option>)}
                  </select>
                </div>
                <p className="text-[10px] text-ink-muted">Server-side <span className="font-mono">GEMINI_API_KEY</span> is live! Rotate across <span className="font-mono">gemini-3.5-flash-lite</span>, <span className="font-mono">3.1-flash-lite</span>, <span className="font-mono">3.6-flash</span> &amp; <span className="font-mono">3-flash-preview</span> on Free Tier; Nano Banana image gen requires AI Studio billing.</p>
              </div>
              <div className="p-4 rounded-xl bg-canvas border border-line space-y-2">
                <div className="text-xs font-semibold text-ink">Local Ollama (Privacy-First)</div>
                <input value={aiSettings.ollamaUrl} onChange={(e) => updateAISettings({ ollamaUrl: e.target.value })} placeholder="http://localhost:11434" className="w-full px-3 py-1.5 rounded-lg bg-surface border border-line font-mono text-xs text-ink" />
                <select value={aiSettings.ollamaModel} onChange={(e) => updateAISettings({ ollamaModel: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line font-mono text-xs text-ink">
                  {[...TEXT_MODEL_OPTIONS.ollama, ...VISION_MODEL_OPTIONS.ollama].map((m) => <option key={m.id} value={m.id}>{m.label} — {m.note}</option>)}
                </select>
                <p className="text-[10px] text-ink-muted">Runs locally with zero cloud API fees when Ollama is running on your machine.</p>
              </div>
            </div>
          </Panel>

          <Panel className="p-6 space-y-4">
            <SectionEyebrow>Per-Role Model Routing Matrix</SectionEyebrow>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(Object.keys(AI_PERSONA_META) as AIPersonaRole[]).map((role) => (
                <div key={role} className="p-3 rounded-xl bg-canvas border border-line flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">{AI_PERSONA_META[role].label}</span>
                  <select
                    value={aiSettings.roleRouting[role]}
                    onChange={(e) => updateRoleRouting(role, e.target.value as AIProvider)}
                    className="px-2 py-1 rounded bg-surface border border-line text-[11px] text-ink"
                  >
                    <option value="offline_smart">Local Fallback</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="gemini">Gemini</option>
                    <option value="ollama">Ollama</option>
                  </select>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'workspace' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Panel className="p-6 space-y-4">
            <SectionEyebrow>Appearance & Dual Theme</SectionEyebrow>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setTheme('light')}
                className={`p-4 rounded-xl border text-left transition-all ${theme === 'light' ? 'border-accent bg-accent-soft/40' : 'border-line bg-canvas'}`}
              >
                <Sun className="w-5 h-5 text-brass mb-2" />
                <div className="text-sm font-semibold text-ink">Literary Atelier</div>
                <div className="text-[11px] text-ink-muted">Warm ivory paper & oxblood</div>
              </button>
              <button
                onClick={() => setTheme('dark')}
                className={`p-4 rounded-xl border text-left transition-all ${theme === 'dark' ? 'border-accent bg-accent-soft/40' : 'border-line bg-canvas'}`}
              >
                <Moon className="w-5 h-5 text-accent mb-2" />
                <div className="text-sm font-semibold text-ink">Nocturnal Studio</div>
                <div className="text-[11px] text-ink-muted">Obsidian slate & antique brass</div>
              </button>
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Daily Word Goal</label>
              <input
                type="number"
                value={editorPrefs.dailyWordGoal}
                onChange={(e) => updateEditorPrefs({ dailyWordGoal: Math.max(100, Number(e.target.value) || 1500) })}
                className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink"
              />
            </div>
          </Panel>

          <Panel className="p-6 space-y-4">
            <SectionEyebrow>Reading Library</SectionEyebrow>
            <div>
              <h3 className="font-display text-2xl font-semibold text-ink">Default book storage</h3>
              <p className="text-xs leading-relaxed text-ink-muted mt-1">Choose where new source books are saved. You can also change this on the Reading Library shelf.</p>
            </div>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Default library storage">
              <button type="button" aria-pressed={libraryStorage === 'device'} onClick={() => chooseLibraryStorage('device')} className={`p-3 rounded-xl border text-left transition-all ${libraryStorage === 'device' ? 'border-accent bg-accent-soft/40 text-ink' : 'border-line bg-canvas text-ink-secondary'}`}>
                <HardDrive className="w-4 h-4 mb-2" />
                <span className="block text-xs font-semibold">This device</span>
                <span className="block text-[10px] mt-1 text-ink-muted">Browser-only storage</span>
                {libraryStorage === 'device' && <span className="inline-flex items-center gap-1 text-[10px] text-sage mt-2"><Check className="w-3 h-3" /> Selected</span>}
              </button>
              <button type="button" aria-pressed={libraryStorage === 'cloud'} onClick={() => chooseLibraryStorage('cloud')} className={`p-3 rounded-xl border text-left transition-all ${libraryStorage === 'cloud' ? 'border-accent bg-accent-soft/40 text-ink' : 'border-line bg-canvas text-ink-secondary'}`}>
                <Cloud className="w-4 h-4 mb-2" />
                <span className="block text-xs font-semibold">FOLIO Cloud</span>
                <span className="block text-[10px] mt-1 text-ink-muted">Private to your account</span>
                {libraryStorage === 'cloud' && <span className="inline-flex items-center gap-1 text-[10px] text-sage mt-2"><Check className="w-3 h-3" /> Selected</span>}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-ink-muted">{libraryStorage === 'cloud' ? 'Cloud is selected for new books. Sign in from the top bar to upload and sync your private shelf across devices.' : 'This device is selected for new books. They stay in this browser and are not synced to other devices.'} Existing books remain where they were saved; changing this preference does not move them.</p>
          </Panel>

          <Panel className="p-6 space-y-4">
            <SectionEyebrow>Workspace Cloud Save</SectionEyebrow>
            <div>
              <h3 className="font-display text-2xl font-semibold text-ink">Choose when to save</h3>
              <p className="text-xs leading-relaxed text-ink-muted mt-1">Changes always save locally on this device. This controls when signed-in workspace changes are uploaded to FOLIO Cloud.</p>
            </div>
            <div>
              <label htmlFor="workspace-save-cadence" className="block text-xs font-medium text-ink-secondary mb-1">Cloud save timing</label>
              <select
                id="workspace-save-cadence"
                value={saveCadence}
                disabled={!userId}
                onChange={(e) => chooseSaveCadence(e.target.value as CloudSaveCadence)}
                className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink disabled:opacity-50"
              >
                <option value="default">Use administrator default ({adminCadenceLabel[adminSaveDefault] || adminCadenceLabel.immediate})</option>
                <option value="immediate">Automatically after a short pause</option>
                <option value="1m">Every 1 minute</option>
                <option value="5m">Every 5 minutes</option>
                <option value="15m">Every 15 minutes</option>
                <option value="manual">Only when I save manually</option>
              </select>
              <p className="text-[10px] text-ink-muted mt-1">Your selection applies to this browser. Manual mode keeps edits on this device until you save to the cloud.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" size="sm" disabled={!userId || cloudSaveStatus === 'syncing' || cloudSaveStatus === 'loading'} onClick={() => saveWorkspaceNow()}>
                <Save className="w-3.5 h-3.5" /> Save to Cloud Now
              </Button>
              <span className={`text-[11px] ${cloudSaveStatus === 'error' ? 'text-danger' : cloudSaveStatus === 'pending' ? 'text-brass' : 'text-ink-muted'}`} role="status" aria-live="polite">
                {!userId ? 'Sign in to sync workspace data.' : cloudSaveStatus === 'error' ? cloudSaveMessage || 'Cloud save failed.' : cloudSaveStatus === 'pending' ? cloudSaveMessage || 'Changes are waiting to be saved.' : cloudSaveStatus === 'synced' ? 'Workspace cloud save is up to date.' : cloudSaveStatus === 'syncing' || cloudSaveStatus === 'loading' ? 'Saving workspace…' : 'Workspace cloud sync is ready.'}
              </span>
            </div>
          </Panel>

          <Panel className="p-6 space-y-4">
            <SectionEyebrow>Backup, Restore & Studio Reset</SectionEyebrow>
            <p className="text-xs text-ink-muted leading-relaxed">
              Active book: <strong className="text-ink">{book.title}</strong>. All changes persist automatically to browser storage. Import a FOLIO JSON backup or spin up a book directly from a <span className="font-mono text-ink">.docx</span>, <span className="font-mono text-ink">.epub</span>, <span className="font-mono text-ink">.md</span>, or <span className="font-mono text-ink">.txt</span> draft.
            </p>
            <input ref={importInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImportJson} />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => useStudioToolsStore.getState().openImportModal('book')}>
                <Upload className="w-3.5 h-3.5" /> Import Book (JSON / DOCX / EPUB)
              </Button>
              <HoldToConfirmButton
                variant="danger"
                size="sm"
                icon={<RotateCcw className="w-3.5 h-3.5" />}
                label="Hold to Reset Demo"
                holdingLabel="Resetting Demo…"
                doneLabel="Reset"
                onConfirm={resetDemoData}
              />
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
};
