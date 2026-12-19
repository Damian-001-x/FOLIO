# FOLIO — Live Ecosystem Manifest

Updated: 2026-12-19 · Source snapshot v5.14.

## Source and production

- Source snapshot: **FOLIO Publishing Suite v5.14**, including per-account cross-device workspace sync and configurable cloud-save timing.
- Production URL: https://folio-publishing-suite.vercel.app
- Production deployment: `dpl_9sbMnoTsHRhhwNMrN5ZxSVLxthBK` — READY / PROMOTED.
- Google Drive source package: `FOLIO-Deploy-Package-v5.14.zip` (`1IwlA0OMubKWTtlTtIyWBEA6UfSG_w2t7`), shared as anyone-with-link viewer.
- Vercel project: `folio-publishing-suite` (`prj_57D9znAFTQ9jxdmDA0BiYzWSesGO`)
- Google Drive source folder: `1a1sAqDp3C4m_ReGWWY0n5P3VXSdoCMfc`
- `bootstrap.mjs` downloads the pinned deployment package and performs install/build. It is separate from the package ZIP.

## Connected services

| Service | Resource | Identifier / observed state |
|---|---|---|
| Linear | FOLIO — The Glass Meridian, Omniverse.x (`OMN`) | `3827cacc-cdb4-4c2f-a3b2-dca97879d311` |
| Supabase | `folio-publishing-suite`, region `eu-west-1` | `lplvedazmkylwaxrffgg` — ACTIVE_HEALTHY |
| Vercel | `folio-publishing-suite` | `prj_57D9znAFTQ9jxdmDA0BiYzWSesGO` |
| Google Drive | FOLIO — Manuscript Studio folder | `1a1sAqDp3C4m_ReGWWY0n5P3VXSdoCMfc` |

## Shipped feature summary

- v5.6: plot-point outsourcing, review/approval, and internet-grounded research.
- v5.7: research grounding fix.
- v5.8: PDFs in the Reading Library.
- v5.9: PDF manuscript and book-project import.
- v5.10: Research & Worldbuilding Agent, provider routing, and AI run history.
- v5.11: Fandom wiki sourcing alongside Wikipedia.
- v5.12: “Use Gemini” toggle routes the Outsource research and generation pipeline to Gemini; when off, it follows the Research Agent provider routing.
- v5.13: per-user Supabase workspace snapshots with RLS, revision-checked writes, Realtime revision signals, and local credential protection. Reading Library binary files retain their explicit device/cloud storage choice.
- v5.14: users can choose cloud-save cadence or manual save; admins configure the default cadence.

## Supabase migrations

Applied to the live project:

- `20261216124331` — `initial_folio_schema`
- `20261216133835` — `auth_admin_rbac`
- `20261216133849` — `admin_pending_invites`
- `20261216133853` — `fix_invite_flag`
- `20261218064133` — `reader_library`
- `20261219191238` — `global_books_outsource`
- `20261219191246` — `user_workspace_cloud_sync`
- `20261219192634` — `workspace_save_timing`

The v5.13 migrations add `library_books.is_global` and the per-user workspace snapshot/sync-signal tables. The v5.14 migration adds an administrator-configurable default cloud-save cadence. Workspace snapshots exclude BYOK credentials; RLS scopes records to the signed-in user.

## Linear editorial queue (observed)

| Issue | State | Due | Summary |
|---|---|---|---|
| OMN-110 | Todo | 2027-01-10 | Complete Chapter 6 full climax draft |
| OMN-111 | In Progress | 2026-12-22 | Reconcile Halcyon timeline continuity |
| OMN-112 | In Review | 2026-12-28 | Chapter 1 house-style and US spelling pass |
| OMN-113 | Backlog | 2027-02-15 | Confirm galley spine width and ISBN barcode |

## Deployment safeguards

- Keep provider credentials only in the hosting environment; never copy their values into source or this manifest.
- The package ZIP must be shared as “anyone with the link: viewer” for the bootstrap download to work.
- Keep `bootstrap.mjs` separate from the ZIP, as the extractor is not included in the package.
- Verify a release by deployment status/promoted alias, new app bundle markers, and `/api/health` before considering it live.
