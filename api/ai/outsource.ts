// Vercel Serverless Function: Plot Point Outsourcing — agent-linked research
// action 'research'  — AGENTIC internet research: an LLM plans targeted queries,
//                      real sources are gathered (Wikipedia), then the research
//                      agent synthesizes a cited brief for the generation step.
// action 'generate'  — generate a character / lore / location draft as JSON,
//                      grounded in the research brief + references, guided by
//                      the studio's AI agent system prompts.

const GEMINI_FREE_ROTATION = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3-flash-preview',
];

// Wikimedia requires a descriptive User-Agent; generic fetch UAs get 429/403.
const WIKI_UA = 'FOLIO-Outsource/1.0 (https://folio-publishing-suite.vercel.app; literary research assistant)';

interface Ref {
  title: string;
  url: string;
  extract: string;
  source?: 'wikipedia' | 'fandom';
  sourceLabel?: string;
}

// Fandom wiki slugs tried when the research agent proposes none (or all fail).
const FALLBACK_FANDOM_WIKIS = ['elderscrolls', 'witcher', 'forgottenrealms'];

interface KeyFact {
  fact: string;
  sourceUrl?: string;
}

// ───────────────────────────── LLM plumbing ─────────────────────────────

async function callGeminiOnce(model: string, systemPrompt: string, userPrompt: string, apiKey: string, json: boolean, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [{ text: userPrompt }] }],
          generationConfig: {
            ...(json ? { responseMimeType: 'application/json' } : {}),
            temperature: 0.5,
            maxOutputTokens: 2048,
          },
        }),
        signal: ctrl.signal,
      },
    );
    const data = await r.json().catch(() => ({}));
    return { status: r.status, ok: r.ok, text: data?.candidates?.[0]?.content?.parts?.[0]?.text || '' };
  } finally {
    clearTimeout(timer);
  }
}

interface ChatArgs {
  system: string;
  user: string;
  provider: string;
  model?: string;
  json?: boolean;
}

/**
 * One chat completion against the configured provider.
 * Returns null when no provider is usable — callers fall back gracefully.
 */
async function chatCompletion(args: ChatArgs): Promise<string | null> {
  const { system, user, provider, model, json } = args;

  if (provider === 'openai' && process.env.OPENAI_API_KEY) {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        temperature: 0.5,
        ...(json ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    }).catch(() => null);
    if (!r?.ok) return null;
    const data = await r.json().catch(() => ({}));
    return data.choices?.[0]?.message?.content || null;
  }

  if (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: model || 'claude-3-5-sonnet-latest',
        max_tokens: 2048,
        system: json ? `${system}\nRespond with a single valid JSON object only.` : system,
        messages: [{ role: 'user', content: user }],
      }),
    }).catch(() => null);
    if (!r?.ok) return null;
    const data = await r.json().catch(() => ({}));
    return data.content?.[0]?.text || null;
  }

  if (process.env.GEMINI_API_KEY) {
    const legacyMap: Record<string, string> = {
      'gemini-2.0-flash': 'gemini-3.5-flash-lite',
      'gemini-2.5-flash': 'gemini-3.5-flash-lite',
      'gemini-2.5-pro': 'gemini-3.8-flash',
    };
    const primary = legacyMap[model || ''] || model || 'gemini-3.5-flash-lite';
    const chain = [primary, ...GEMINI_FREE_ROTATION.filter((m) => m !== primary)];
    for (const candidate of chain) {
      try {
        const out = await callGeminiOnce(candidate, system, user, process.env.GEMINI_API_KEY, Boolean(json));
        if (out.ok && out.text) return out.text;
        if (![429, 503, 500, 404].includes(out.status)) return null;
      } catch {
        // Try the next model in the rotation.
      }
    }
    return null;
  }

  return null;
}

function safeParseJson(text: string | null): any | null {
  if (!text) return null;
  const direct = (() => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  })();
  if (direct) return direct;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      return null;
    }
  }
  const brace = text.match(/\{[\s\S]*\}/);
  if (brace) {
    try {
      return JSON.parse(brace[0]);
    } catch {
      return null;
    }
  }
  return null;
}

// ───────────────────────────── Wikipedia plumbing ─────────────────────────────

async function wikiSearch(query: string): Promise<Array<{ title: string; description: string }>> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=3`,
      { headers: { Accept: 'application/json', 'User-Agent': WIKI_UA } },
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (Array.isArray(data?.pages) ? data.pages : []).map((page: any) => ({
      title: String(page?.title || '').trim(),
      description: String(page?.description || ''),
    })).filter((p: any) => p.title);
  } catch {
    return [];
  }
}

async function wikiExtract(title: string): Promise<Ref | null> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}`,
      { headers: { Accept: 'application/json', 'User-Agent': WIKI_UA } },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages || {};
    const page: any = Object.values(pages)[0];
    if (!page?.title) return null;
    const pageTitle = String(page.title);
    return {
      title: pageTitle,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`,
      extract: String(page.extract || '').slice(0, 1200),
    };
  } catch {
    return null;
  }
}

async function gatherReferences(queries: string[]): Promise<Ref[]> {
  const refs: Ref[] = [];
  const seen = new Set<string>();
  for (const query of queries) {
    const hits = await wikiSearch(query);
    for (const hit of hits) {
      if (refs.length >= 5) break;
      if (seen.has(hit.title)) continue;
      seen.add(hit.title);
      const ref = await wikiExtract(hit.title);
      if (ref && ref.extract.trim()) refs.push({ ...ref, source: 'wikipedia', sourceLabel: 'Wikipedia' });
      else refs.push({ title: hit.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`, extract: hit.description, source: 'wikipedia', sourceLabel: 'Wikipedia' });
    }
    if (refs.length >= 5) break;
  }
  return refs;
}

// ───────────────────────────── Fandom plumbing ─────────────────────────────

/** Fandom wiki slugs are MediaWiki instances ({slug}.fandom.com) — but not TextExtracts. */
async function fandomSiteInfo(slug: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://${slug}.fandom.com/api.php?action=query&format=json&meta=siteinfo&siprop=general`,
      { headers: { Accept: 'application/json', 'User-Agent': WIKI_UA } },
    );
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    const name = String(data?.query?.general?.sitename || '').trim();
    return name || null;
  } catch {
    return null;
  }
}

async function fandomSearch(slug: string, query: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://${slug}.fandom.com/api.php?action=query&format=json&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3`,
      { headers: { Accept: 'application/json', 'User-Agent': WIKI_UA } },
    );
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    return (data?.query?.search || []).map((hit: any) => String(hit?.title || '').trim()).filter(Boolean);
  } catch {
    return [];
  }
}

/** Fetch a Fandom article as clean text via the REST HTML route + tag strip. */
async function fandomPageText(slug: string, title: string): Promise<string> {
  try {
    const res = await fetch(
      `https://${slug}.fandom.com/rest.php/v1/page/${encodeURIComponent(title.replace(/ /g, '_'))}/html`,
      { headers: { Accept: 'text/html', 'User-Agent': WIKI_UA } },
    );
    if (!res.ok) return '';
    const html = await res.text();
    let text = html
      .replace(/<(script|style|aside|figure|table|ref|sup)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return text.slice(0, 1200);
  } catch {
    return '';
  }
}

/**
 * Gather lore references from Fandom wikis — comparable-universe texture,
 * tropes, and franchise worldbuilding parallels for fiction research.
 * Up to `maxRefs` articles across verified wikis.
 */
async function gatherFandomRefs(slugs: string[], query: string, maxRefs = 3): Promise<Ref[]> {
  const refs: Ref[] = [];
  for (const slug of slugs) {
    if (refs.length >= maxRefs) break;
    const label = await fandomSiteInfo(slug);
    if (!label) continue; // slug does not resolve to a wiki — try the next
    const titles = await fandomSearch(slug, query.slice(0, 200));
    for (const title of titles) {
      if (refs.length >= maxRefs) break;
      const extract = await fandomPageText(slug, title);
      if (extract.trim().length < 120) continue;
      refs.push({
        title,
        url: `https://${slug}.fandom.com/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        extract,
        source: 'fandom',
        sourceLabel: label,
      });
      break; // one strong article per wiki
    }
  }
  return refs;
}

// ───────────────────────────── Agent steps ─────────────────────────────

const RESEARCH_AGENT_HINT =
  'You are the Research & Worldbuilding Agent of a literary studio. You ground fiction in verifiable real-world detail and always distinguish sourced fact from invention.';

async function planQueries(
  query: string,
  bookTitle: string,
  bookGenre: string,
  agentSystem: string,
  provider: string,
  model?: string
): Promise<{ queries: string[]; fandomWikis: string[] }> {
  const fallback = [
    query,
    `${query} ${bookTitle || ''} ${bookGenre || ''}`.trim(),
    `${query} history culture daily life`,
    `${query} geography trade terminology`,
  ].filter((q) => q.trim());
  const raw = await chatCompletion({
    system:
      `${agentSystem || RESEARCH_AGENT_HINT} Plan focused web research. Respond with a single JSON object ` +
      `{"queries": string[3-5], "fandomWikis": string[2-4]} — "queries" are short web search queries (no commentary). ` +
      `"fandomWikis" are Fandom wiki subdomain slugs ({slug}.fandom.com) whose fictional lore could inform comparable ` +
      `worldbuilding, magic/tech systems, cultures, or character archetypes — e.g. "witcher", "harrypotter", ` +
      `"elderscrolls", "starwars", "cosmere", "wheeloftime". Only real, well-known slugs.`,
    user: `Book: "${bookTitle || 'Untitled'}" (${bookGenre || 'Fiction'})\nPlot point to research (${query.length} chars): ${query.slice(0, 400)}`,
    provider,
    model,
    json: true,
  }).catch(() => null);
  const parsed = safeParseJson(raw);
  const planned = Array.isArray(parsed?.queries) ? parsed.queries.map((q: any) => String(q).trim()).filter(Boolean) : [];
  const fandomWikis = (Array.isArray(parsed?.fandomWikis) ? parsed.fandomWikis : [])
    .map((slug: any) =>
      String(slug || '')
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\.fandom\.com.*$/, '')
        .replace(/[^a-z0-9-]/g, '')
        .trim()
    )
    .filter((slug: string) => slug.length >= 3 && slug.length <= 40)
    .slice(0, 4);
  return {
    queries: (planned.length ? planned : fallback).slice(0, 5),
    fandomWikis: (fandomWikis.length ? fandomWikis : FALLBACK_FANDOM_WIKIS).slice(0, 4),
  };
}

async function synthesizeResearch(
  query: string,
  refs: Ref[],
  agentSystem: string,
  provider: string,
  model?: string
): Promise<{ brief: string; keyFacts: KeyFact[]; authenticityNotes: string[]; suggestedAngles: string[] }> {
  // Deterministic fallback — always available even with no LLM key.
  const fallback = () => ({
    brief:
      `Research findings for “${query.slice(0, 120)}”:\n` +
      refs.map((r) => `• ${r.title}: ${r.extract.split(/(?<=\.)\s/)[0] || r.extract.slice(0, 160)}`).join('\n'),
    keyFacts: refs.map((r) => ({ fact: r.extract.split(/(?<=\.)\s/)[0] || r.extract.slice(0, 160), sourceUrl: r.url })).filter((k) => k.fact),
    authenticityNotes: ['Verify dates and place names against the cited sources before publication.'],
    suggestedAngles: [],
  });

  if (!refs.length) {
    return {
      brief: `No external sources were found for “${query.slice(0, 120)}”. The draft is grounded in general worldbuilding craft only — verify key claims before publication.`,
      keyFacts: [],
      authenticityNotes: ['No internet sources found for this plot point — treat details as invention.'],
      suggestedAngles: [],
    };
  }

  const raw = await chatCompletion({
    system:
      `${agentSystem || RESEARCH_AGENT_HINT} Synthesize a research brief STRICTLY from the supplied source extracts. ` +
      `Respond with a single JSON object: {"brief": string (120-220 words), "keyFacts": [{"fact": string, "sourceUrl": string}], ` +
      `"authenticityNotes": string[2-4], "suggestedAngles": string[2-4]}. Every keyFact must be supported by one of the sources; ` +
      `use its url as sourceUrl. Sources marked Fandom describe fictional universes — treat them as inspiration for trope and ` +
      `genre texture (cite them as such), never as real-world fact.`,
    user:
      `Plot point: ${query.slice(0, 400)}\n\nSOURCE EXTRACTS:\n` +
      refs.map((r) => `- [${r.source === 'fandom' ? `Fandom · ${r.sourceLabel || 'fan wiki'}` : 'Wikipedia'}] "${r.title}" (${r.url}): ${r.extract.slice(0, 900)}`).join('\n'),
    provider,
    model,
    json: true,
  }).catch(() => null);
  const parsed = safeParseJson(raw);
  if (!parsed || typeof parsed.brief !== 'string' || !parsed.brief.trim()) return fallback();
  return {
    brief: String(parsed.brief).slice(0, 1600),
    keyFacts: (Array.isArray(parsed.keyFacts) ? parsed.keyFacts : [])
      .map((k: any) => ({ fact: String(k?.fact || '').slice(0, 240), sourceUrl: String(k?.sourceUrl || '') || undefined }))
      .filter((k: KeyFact) => k.fact)
      .slice(0, 8),
    authenticityNotes: (Array.isArray(parsed.authenticityNotes) ? parsed.authenticityNotes : []).map((n: any) => String(n).slice(0, 240)).filter(Boolean).slice(0, 5),
    suggestedAngles: (Array.isArray(parsed.suggestedAngles) ? parsed.suggestedAngles : []).map((n: any) => String(n).slice(0, 240)).filter(Boolean).slice(0, 5),
  };
}

// ───────────────────────────── Generate ─────────────────────────────

function buildSystemPrompt(kind: string, isGlobal: boolean, agentSystemPrompt?: string, visualAgentPrompt?: string): string {
  const base =
    (agentSystemPrompt ? `${agentSystemPrompt}\n\n` : '') +
    'You are FOLIO, a master literary worldbuilding assistant. ' +
    'Return ONLY a single valid JSON object. No markdown fences, no commentary. ' +
    'Escape all double quotes inside string values.';
  if (kind === 'character') {
    return `${base}${visualAgentPrompt ? `\n${visualAgentPrompt}` : ''}\nDesign a rich literary character dossier fragment with exactly these keys:
{"name": string, "role": "protagonist"|"antagonist"|"mentor"|"ally"|"foil"|"supporting", "tagline": string, "age": string, "occupation": string, "origin": string, "status": "alive"|"deceased"|"unknown"|"transformed", "bio": string (120-200 words), "personalityTraits": string[4], "flaws": string[3], "virtues": string[3], "archetype": string, "mbti": string, "coreDesire": string, "coreFear": string, "ghostWound": string, "arcSummary": string, "speechPattern": string, "sampleLine": string (a line of dialogue), "hair": string, "eyes": string, "distinguishingMarks": string, "wardrobeSignature": string, "aiImagePrompt": string (a text-free portrait painting prompt, 25-60 words), "summary": string (one sentence), "tags": string[4], "era": string}`;
  }
  if (kind === 'location') {
    return `${base} Design a vivid story location entry with exactly these keys:
{"name": string, "summary": string (one sentence), "details": string (150-250 words of evocative worldbuilding covering geography, atmosphere, culture and story potential), "tags": string[4], "era": string, "category": "location", "researchNotes": string (2-3 sentences of real-world grounding)}`;
  }
  return `${base} Design a world lore entry (history, culture, faction, system, artifact or glossary) with exactly these keys:
{"name": string, "summary": string (one sentence), "details": string (150-250 words of lore: origins, how it works, why it matters to a story), "tags": string[4], "era": string, "category": "history"|"culture"|"faction"|"system"|"artifact"|"glossary", "researchNotes": string (2-3 sentences of real-world grounding)}`;
}

function buildUserPrompt(args: any): string {
  const { kind, plotPoint, bookTitle, bookGenre, isGlobal, references, sourceBookTitle, researchBrief, keyFacts, authenticityNotes } = args;
  const parts: string[] = [];
  parts.push(`BOOK: "${bookTitle || 'Untitled project'}" (${bookGenre || 'Fiction'})`);
  if (sourceBookTitle) parts.push(`SOURCE BOOK: "${sourceBookTitle}"`);
  parts.push(`PLOT POINT TO OUTSOURCE (${kind}): ${plotPoint}`);
  if (researchBrief) {
    parts.push(`RESEARCH AGENT BRIEF (ground the design in this, and reflect it in researchNotes):\n${researchBrief}`);
  }
  if (Array.isArray(keyFacts) && keyFacts.length) {
    parts.push('VERIFIED KEY FACTS (stay faithful to these; name-check the real places, eras or practices where relevant):');
    for (const fact of keyFacts as KeyFact[]) {
      parts.push(`- ${fact.fact}${fact.sourceUrl ? ` (${fact.sourceUrl})` : ''}`);
    }
  }
  if (Array.isArray(authenticityNotes) && authenticityNotes.length) {
    parts.push(`AUTHENTICITY NOTES:\n${(authenticityNotes as string[]).map((n) => `- ${n}`).join('\n')}`);
  }
  if (isGlobal && Array.isArray(references) && references.length > 0) {
    parts.push('Supporting source extracts:');
    for (const r of references as Ref[]) {
      parts.push(`- "${r.title}" (${r.url}): ${String(r.extract || '').slice(0, 700)}`);
    }
  } else if (isGlobal) {
    parts.push('This is a GLOBAL book. Ground the design in real-world knowledge (authentic geography, history, culture).');
  } else {
    parts.push('This is a private fictional project — invent freely, no real-world grounding required.');
  }
  return parts.join('\n\n');
}

interface GenerateResult {
  status: number;
  body: any;
}

async function generateDraft(args: any): Promise<GenerateResult> {
  const systemPrompt = buildSystemPrompt(String(args.kind || 'lore'), Boolean(args.isGlobal), args.agentSystemPrompt, args.visualAgentPrompt);
  const userPrompt = buildUserPrompt(args);
  const provider = String(args.provider || 'gemini');
  const model = String(args.model || '');

  if (provider === 'offline') {
    return {
      status: 503,
      body: { error: 'Offline studio selected — use the built-in offline drafts.' },
    };
  }

  const text = await chatCompletion({ system: systemPrompt, user: userPrompt, provider, model: model || undefined, json: true }).catch(() => null);
  if (text) return { status: 200, body: { draft: text } };

  // No provider produced output — surface a useful error for the client fallback.
  const missing =
    provider === 'openai' ? 'OPENAI_API_KEY'
    : provider === 'anthropic' ? 'ANTHROPIC_API_KEY'
    : 'GEMINI_API_KEY';
  return {
    status: 503,
    body: { error: `The ${provider} agent produced no output (check ${missing} in Vercel). Falling back to offline studio drafts.` },
  };
}

// ───────────────────────────── Handler ─────────────────────────────

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const action = String(body.action || '');

  if (action === 'research') {
    const query = String(body.query || '').trim();
    if (!query) return res.status(400).json({ error: 'query is required' });
    const agentSystemPrompt = String(body.agentSystemPrompt || RESEARCH_AGENT_HINT);
    const provider = String(body.provider || 'gemini');
    const model = body.model ? String(body.model) : undefined;

    // Agent step 1 — plan targeted research queries + candidate Fandom wikis.
    const plan = await planQueries(query, String(body.bookTitle || ''), String(body.bookGenre || ''), agentSystemPrompt, provider, model);
    // Agent step 2 — gather real sources: encyclopedia facts + fan-wiki lore.
    const wikiRefs = await gatherReferences(plan.queries);
    const fandomRefs = await gatherFandomRefs(plan.fandomWikis, plan.queries[0] || query);
    const references = [...wikiRefs, ...fandomRefs].slice(0, 8);
    // Agent step 3 — synthesize a cited research brief.
    const synthesis = await synthesizeResearch(query, references, agentSystemPrompt, provider, model);

    return res.status(200).json({
      references,
      queriesUsed: plan.queries,
      fandomWikis: plan.fandomWikis,
      brief: synthesis.brief,
      keyFacts: synthesis.keyFacts,
      authenticityNotes: synthesis.authenticityNotes,
      suggestedAngles: synthesis.suggestedAngles,
    });
  }

  if (action === 'generate') {
    if (!String(body.plotPoint || '').trim()) return res.status(400).json({ error: 'plotPoint is required' });
    const result = await generateDraft(body);
    return res.status(result.status).json(result.body);
  }

  return res.status(400).json({ error: `Unknown action: ${action}` });
}
