# FOLIO — Publishing & Narrative Intelligence Suite

**Write. Sculpt. Proof. Publish.**

FOLIO is a writing and publishing workspace for novelists and editorial teams. It brings manuscript drafting, story planning, character and worldbuilding references, editorial review, AI-assisted tools, and publishing exports into one studio.

## Stack

- React 18, TypeScript, Vite, Tailwind CSS, and Zustand
- Supabase Auth, Postgres with Row Level Security, Realtime, and Storage
- Vercel static hosting and serverless routes under `api/`
- Optional OpenAI, Anthropic, Gemini, Linear, and Google Drive integrations

## Local development

Requirements: Node.js 20 or newer and npm.

```bash
cp .env.example .env.local
npm ci
npm run dev
```

Vite prints the local URL when the dev server starts. `npm run build` performs the TypeScript build and creates the production bundle in `dist/`. `npm run lint` runs the TypeScript checker.

## Configuration

Use `.env.example` as a template. Set the public Supabase URL and publishable/anon key for the target project. Server-only keys must never be prefixed with `VITE_` or committed to Git.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Browser + server routes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Browser + server routes | Public Supabase key; database access is constrained by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server routes only | Privileged admin operations; keep secret |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` | Server routes | Optional AI providers |
| `LINEAR_API_KEY`, `LINEAR_TEAM_KEY` | Server route | Optional task sync |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_DRIVE_FOLDER_ID` | Server route | Optional Drive export |

For local use, keep secrets in the ignored `.env.local`. In Vercel, configure them in **Project Settings → Environment Variables**. The existing Vercel project already has its Supabase connection values; provider integrations require valid keys from their respective account owners.

## Supabase

The SQL source of truth is under `supabase/migrations/`. It includes the FOLIO multi-tenant schema, auth/admin RBAC and invite support, and the private Reader Library table and Storage bucket. The migration history is timestamped to match the existing hosted project; the Reader Library migration is idempotent.

To work with the hosted project, install the Supabase CLI, authenticate, and link the project using its ref from the Supabase dashboard:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase migration list
```

Review the migration list before applying changes. For a new or linked environment, apply only migrations reported as pending after reviewing them:

```bash
npx supabase db push
```

Never put a service-role key in browser code or a `VITE_` variable. Keep RLS enabled for user-owned data.

## Vercel deployment

The Vercel project uses the Vite preset with the repository root as its root directory:

- Install: `npm ci`
- Build: `npm run build`
- Output: `dist`
- Serverless functions: `api/**/*.ts`

Connect the GitHub repository `Damian-001-x/FOLIO` in the existing `folio-publishing-suite` Vercel project's **Settings → Git**. Set `main` as the production branch; pull requests and other branches can use Preview deployments. Keep the existing Vercel environment variables in Vercel, not in this repository.

## Serverless routes

- `GET /api/health` — deployment health check
- `/api/ai/generate` and `/api/ai/character-studio` — server-side AI proxy
- `/api/admin/manage` — server-verified admin operations
- `/api/linear/sync` — Linear issue integration
- `/api/drive/export` — Google Drive export integration

## Repository hygiene

- `.env.local`, build output, dependencies, and Vercel local state are ignored.
- GitHub Actions runs `npm ci` and `npm run build` for pushes and pull requests.
- Do not commit API keys, service-role keys, user manuscripts, or generated deployment bundles.
