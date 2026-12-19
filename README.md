# FOLIO — Publishing & Narrative Intelligence Suite

**Write. Sculpt. Proof. Publish.**

**Live website:** [folio-publishing-suite.vercel.app](https://folio-publishing-suite.vercel.app)

FOLIO is an end-to-end flagship software platform built for novelists, co-authors, developmental editors, line editors, proofreaders, art directors, typesetters, and publishing teams. This checkout is synchronized to the **v5.14** source package from Google Drive.

---

## Core Modules

1. **Studio Home** — Book cover showcase, word-count progress, daily writing velocity chart, active review queue highlights, and visual cast strip.
2. **Manuscript Studio** — 3-pane writing IDE with Parts/Chapters binder (reorder, create, delete, filter), adjustable serif/sans/mono typography, `@mention` insertion, smart typography polish, split-pane Character/Codex reference view, version snapshots with restore, tracked changes (accept/reject live!), margin comments, live proof flags, and an inline AI Co-Author drawer.
3. **Story & Plot Architect** — Switchable beat sheet frameworks (**Save the Cat**, **Classic Three-Act**, **Hero's Journey**, **Seven-Point Story**), editable **Threads × Chapters Plot Matrix**, and interactive **Tension Curve** chart.
4. **Character Dossiers & Visual Design Studio** — Deep psychological profiles (MBTI, Enneagram, Desire/Fear/Ghost/Lie/Truth/Arc), voice fingerprints, custom portrait uploads, live OpenAI Image Generation hook, interactive **5-Swatch Color Palette** editor, physical & silhouette specifications, moodboard prop/costume/lighting reference cards, copyable AI image prompt composer, **Interactive SVG Relationship Web**, and standalone HTML dossier export.
5. **Worldbuilding Codex** — Categorized encyclopedia (Locations, Factions, Magic & Systems, Artifacts, Culture, History, Glossary) with pronunciation/era fields, manuscript appearance scanner, and custom spellcheck-safe dictionary flags.
6. **Proofread & Style Lab** — Zero-latency deterministic client-side NLP engine measuring Flesch Reading Ease, Flesch-Kincaid Grade, Gunning Fog, SMOG, dialogue ratio, sentence-length rhythm histogram, passive voice, adverbs, filter words, echoed words, clichés, US/UK spelling drift, double spaces, and typography normalization — with 1-click fixes & Kanban escalation.
7. **AI Co-Author & Editorial Suite** — 8 specialized personas, including the Research & Worldbuilding Agent, with per-role model routing to **OpenAI**, **Anthropic**, **Google Gemini**, **Ollama**, or the instant **Local Studio Fallback**.
8. **Plot Point Outsourcing** — Draft characters, lore, and locations from plot points; review and approve suggestions; import accepted material into the Cast Bible and World Codex. Global-book research can use cited Wikipedia and Fandom sources. The composer can route through Gemini or the configured Research Agent provider.
9. **Team & Review Queue** — 8 publishing-team roles with RBAC permission matrix, live persona switcher, consolidated tracked changes approval queue, and threaded margin comments.
10. **Production Pipeline** — Multi-stage editorial Kanban board (`Concept → Outline → Drafting → Dev Edit → Revision → Line Edit → Proof/Galley → Typeset → Ready to Print → Published`) with Linear issue-key support and JSON sync payload exporter.
11. **Galley & Typeset Previewer** — Live facing-page book spread simulator supporting 5 trim sizes, paper stock tints, serif body fonts, leading, drop caps, running headers, ornamental dividers, page count estimation, spine-width calculator, and print-ready HTML/PDF export.
12. **Publishing Command & Export Hub** — GS1 **ISBN-13 checksum validator** & draft generator, BISAC codes, blurb/logline/query composer, interactive **Royalty & Advance Forecast** calculator, ARC reviewer tracker, pre-launch checklist, and real client-side exporters for **EPUB3 (`.epub`)**, **Word (`.docx`)**, **Print Galley (`.html`)**, **Markdown (`.md`)**, **Plain Text (`.txt`)**, and **Full Project JSON Backup**.
13. **Ecosystem & Settings** — Dual theme (**Literary Atelier Light** / **Nocturnal Dark Studio**), AI provider credentials & routing matrix, and integration setup for **Supabase**, **Google Drive**, **Linear**, and **Vercel**.

---

## Ecosystem Architecture

- **Local-First Preview**: Works out of the box with auto-persisting browser storage and a pre-seeded demo novel (*The Glass Meridian*) complete with bespoke fine-art oil portraits and cover illustration.
- **Supabase (`supabase/migrations/`)**: Multi-tenant Postgres schema and timestamped migrations for authentication/RBAC, editorial data, private `folio-library` storage, and per-user workspace snapshots.
- **Cross-device workspace sync (v5.14)**: Signed-in users sync manuscripts, chapters, characters, codex, editorial data, and preferences through a per-user RLS-protected Supabase workspace row with Realtime updates. Users can choose the cloud-save cadence (automatic, 1/5/15 minutes, or manual); administrators set the default and users may override it. API credentials stay local to each browser. Concurrent edits to the same book use latest-book-update wins; this is not a multi-author CRDT editor.
- **Reading Library files**: Source books still use the Reading Library's explicit `This device` / `Cloud` choice. Only Cloud shelf files sync across devices; switching the preference does not move existing files.
- **Vercel Serverless Routes (`/api/*`)**:
  - `/api/health` — deployment health check
  - `/api/ai/generate` — server-side AI proxy (keeps provider keys secret in production)
  - `/api/ai/outsource` — agent-planned research, cited brief synthesis, and plot-point draft generation
  - `/api/linear/sync` — GraphQL issue creation/sync for Linear teams
  - `/api/drive/export` — Google Drive manuscript backup hook
- **Environment Template**: Copy `.env.example` to `.env.local` (or generate pre-filled inside **Ecosystem & Settings**).

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```
