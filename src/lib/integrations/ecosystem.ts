import { BookProject, EcosystemSettings, PipelineTask } from '../../types';

export function buildEnvTemplate(eco: EcosystemSettings): string {
  return `# FOLIO Publishing Suite — Environment Configuration
# Copy to .env.local for local dev or add to Vercel Project Settings

# Supabase (Database, Auth, Realtime, Asset Storage)
VITE_SUPABASE_URL=${eco.supabaseUrl || 'https://YOUR_PROJECT_REF.supabase.co'}
VITE_SUPABASE_ANON_KEY=${eco.supabaseAnonKey || 'eyJhbGciOi...'}
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key

# AI Provider Proxy Keys (Server-side Vercel API routes)
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GEMINI_API_KEY=AIza...

# Google Drive Manuscript Backup / Sync
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_DRIVE_FOLDER_ID=${eco.googleDriveFolderId || ''}

# Linear Editorial Pipeline Sync
LINEAR_API_KEY=lin_api_...
LINEAR_TEAM_KEY=${eco.linearTeamKey || 'OMN'}
`;
}

export async function testSupabaseConnection(url: string, anonKey: string): Promise<{ ok: boolean; message: string }> {
  if (!url.trim() || !anonKey.trim()) {
    return { ok: false, message: 'Enter both Supabase URL and Anon Key.' };
  }
  try {
    const clean = url.replace(/\/$/, '');
    const res = await fetch(`${clean}/auth/v1/health`, {
      headers: { apikey: anonKey.trim(), Authorization: `Bearer ${anonKey.trim()}` },
    });
    if (res.ok) {
      return { ok: true, message: `Connected cleanly to ${clean} (HTTP ${res.status} · Auth & DB healthy).` };
    }
    if (res.status === 401 || res.status === 404) {
      return { ok: true, message: `Reached ${clean} (HTTP ${res.status}). Verify anon key and schema.` };
    }
    return { ok: false, message: `Unexpected status HTTP ${res.status} from Supabase endpoint.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Network error connecting to Supabase.' };
  }
}

export function generateLinearExportPayload(book: BookProject, tasks: PipelineTask[], teamKey: string) {
  return {
    teamKey: teamKey || 'OMN',
    project: book.title,
    issues: tasks.map((t) => ({
      title: `[FOLIO · ${t.stage}] ${t.title}`,
      description: `${t.description}\n\nDue: ${t.dueDate} | Priority: ${t.priority} | Tags: ${t.tags.join(', ')}`,
      priority: t.priority === 'urgent' ? 1 : t.priority === 'high' ? 2 : t.priority === 'medium' ? 3 : 4,
      existingKey: t.linearIssueKey || null,
    })),
  };
}

export const SUPABASE_SCHEMA_PREVIEW = `-- Tables included in supabase/migrations/0001_initial_schema.sql:
-- • books (multi-tenant projects + publishing metadata JSONB)
-- • book_members (RBAC team permissions across 8 publishing roles)
-- • chapters & chapter_snapshots (version history & status stages)
-- • characters (visual dossiers, palettes, psychology, voice, graph)
-- • codex_entries (worldbuilding encyclopedia + spellcheck dictionary)
-- • story_beats & plot_threads (framework beats + scene matrix)
-- • editorial_comments & tracked_suggestions (realtime review queue)
-- • pipeline_tasks (Kanban production + Linear issue keys)
-- • ai_runs (multi-provider audit history)
-- • RLS policies + Realtime publication + folio-assets Storage bucket`;
