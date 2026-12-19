import { AIPersonaRole, AIProvider, AIProviderSettings, BookProject, Chapter } from '../../types';
import { analyzeReadability, runProofreadAudit } from '../nlp/proofreadEngine';

export const AI_PERSONA_META: Record<AIPersonaRole, { label: string; badge: string; description: string; systemPrompt: string }> = {
  coauthor: {
    label: 'Drafting Co-Author',
    badge: 'Prose',
    description: 'Continues scenes in your exact cadence, deepens sensory textures, and expands beats.',
    systemPrompt: 'You are an acclaimed literary novelist co-authoring prose. Match the exact POV, tense, rhythm, and sensory register of the excerpt without clichés.',
  },
  dev_editor: {
    label: 'Developmental Editor',
    badge: 'Structure',
    description: 'Critiques pacing, narrative stakes, beat placement, motivation, and scene turns.',
    systemPrompt: 'You are a senior publishing-house developmental editor. Deliver sharp, actionable structural critique on stakes, turning points, POV grounding, and pacing.',
  },
  line_editor: {
    label: 'Line & Copy Editor',
    badge: 'Cadence',
    description: 'Tightens sentences, strips passive voice & filter words, preserves authorial voice.',
    systemPrompt: 'You are a literary line editor adhering to Chicago Manual of Style. Revise for syntactic cadence, active verbs, and crisp sensory clarity.',
  },
  dialogue_coach: {
    label: 'Dialogue Coach',
    badge: 'Voice',
    description: 'Sharpens subtext, trims on-the-nose exposition, and differentiates character speech.',
    systemPrompt: 'You are a dramatic dialogue specialist. Rewrite or critique exchanges so every line carries subtext and unmistakable character rhythm.',
  },
  continuity: {
    label: 'Continuity & Lore Auditor',
    badge: 'Canon',
    description: 'Cross-checks manuscript excerpts against Characters, Timeline, and Codex rules.',
    systemPrompt: 'You are a continuity editor guarding series canon, timeline dates, character specs, and worldbuilding rules.',
  },
  art_director: {
    label: 'Visual Art Director',
    badge: 'Visuals',
    description: 'Drafts painter-ready portrait prompts, lighting notes, costume silhouettes, and cover concepts.',
    systemPrompt: 'You are a book-jacket and character-bible art director. Craft vivid, text-free visual generation prompts, lighting cues, and palette notes.',
  },
  researcher: {
    label: 'Research & Worldbuilding Agent',
    badge: 'Research',
    description: 'Investigates real-world grounding for plot points — history, places, cultures, trade — and briefs the studio with cited findings.',
    systemPrompt:
      'You are a meticulous literary research agent and worldbuilding authority. You ground fiction in verifiable real-world detail — history, geography, material culture, language, trade, and daily life — and you always distinguish sourced fact from deliberate invention. When synthesizing research, tie each key fact to its source, surface authentic period texture and common misconceptions, and note where the story intentionally departs from reality.',
  },
  publicist: {
    label: 'Blurb & Launch Strategist',
    badge: 'Market',
    description: 'Writes back-cover copy, Amazon hooks, loglines, comp pitches, and agent query letters.',
    systemPrompt: 'You are a veteran publishing marketing director. Write compelling, commercially sharp jacket copy, loglines, and pitching materials.',
  },
};

export interface AIGenerationResult {
  text: string;
  providerUsed: AIProvider;
  modelUsed: string;
  isLiveApi: boolean;
}

function smartOfflineResponse(
  role: AIPersonaRole,
  prompt: string,
  book: BookProject,
  chapter?: Chapter
): string {
  const text = chapter?.content || '';
  const stats = analyzeReadability(text);
  const issues = chapter ? runProofreadAudit([chapter], book.codex, 'US', []) : [];
  const activeChars = book.characters.filter((c) => chapter?.characterIds.includes(c.id));
  const charNames = activeChars.map((c) => c.name).join(', ') || book.characters[0]?.name || 'the protagonist';
  const lastParagraph = text.split(/\n\s*\n/).filter(Boolean).slice(-1)[0] || '';

  switch (role) {
    case 'coauthor': {
      const lead = activeChars[0] || book.characters[0];
      return `${lastParagraph ? '[Continuing smoothly from the final beat]\n\n' : ''}Salt fog thickened against the glass until the lantern beam broke into three trembling bands of amber. ${lead ? lead.name.split(' ')[0] : 'She'} stayed very still, listening beneath the creak of wet timber for the faint rhythmic click that always preceded a patrol change.\n\n“Every chart we kept,” she murmured into the quiet, “was only a promise somebody forgot to honor.”\n\nFar down the quay, a single iron chain clanked taut against the stone bollard. Time had narrowed to the margin between two bell strokes—and the ledger resting inside her coat suddenly felt heavy enough to turn the tide.\n\n—\n*Offline Studio Note: Add an OpenAI, Anthropic, Gemini, or Ollama key in Settings → AI Hub to stream live model-generated prose continuations tailored to your prompt: “${prompt.slice(0, 90)}”.*`;
    }
    case 'dev_editor':
      return `### Developmental Editorial Memo · ${chapter ? `Ch. ${chapter.number}: ${chapter.title}` : book.title}\n\n**Scene Architecture Snapshot**\n- Length: **${stats.words} words** (${chapter ? `${Math.round((stats.words / Math.max(1, chapter.targetWords)) * 100)}% of ${chapter.targetWords}-word target` : 'manuscript check'}) · Tension rating: **${chapter?.tensionScore ?? '—'}/10**\n- Readability: **FK Grade ${stats.fleschKincaidGrade}** · Avg sentence: **${stats.avgSentenceLength} words** · Dialogue share: **${stats.dialogueRatioPercent}%**\n\n**What Lands Strongly**\n1. Immediate atmosphere and tactile props anchor the opening without bogging down in encyclopedia lore.\n2. Clear character roster (${charNames}) creates high dramatic friction inside a tight setting.\n\n**Recommended Structural Moves**\n- **Raise the micro-clock:** Give the POV character a concrete physical consequence within 250 words if they hesitate.\n- **Deepen the scene turn:** Ensure the final paragraph reverses either *knowledge* or *power* relative to the opening line.\n- **Active editorial alerts:** Found **${issues.length}** local style/proofread items worth clearing before moving this chapter to Line Edit.\n\n*(Local deterministic analysis — connect a cloud LLM or Ollama endpoint for custom deep prose reading.)*`;

    case 'line_editor': {
      const topIssues = issues.slice(0, 5);
      const list = topIssues.length
        ? topIssues.map((i) => `- **[${i.type.replace('_', ' ')}]** “${i.matchText}” → ${i.replacement ? `change to “${i.replacement}”` : i.message}`).join('\n')
        : '- Clean baseline! Cadence and sentence variety look well balanced.';
      return `### Line-Edit Pass · Cadence & Polish\n\n**Metrics**: Passive voice hits: **${stats.passiveCount}** · Adverb density: **${stats.adverbPercent}%** · Unique vocabulary: **${stats.uniqueWordRatio}%**\n\n**Highest-Leverage Line Flags**\n${list}\n\n**Suggested Tightening Principle**\nPrune hedging verbs (*felt, seemed, noticed*) where a direct physical image can carry the same beat. Vary consecutive sentence lengths between crisp 6–10 word punches and sweeping 20–26 word atmospheric ribbons.`;
    }

    case 'dialogue_coach': {
      const samples = activeChars.slice(0, 3).map((c) => `- **${c.name}**: ${c.voice.speechPattern} *(Sample: ${c.voice.sampleLine})*`).join('\n');
      return `### Dialogue Subtext & Voice Fingerprint Audit\n\nCurrent dialogue-to-narrative ratio in this chapter is **${stats.dialogueRatioPercent}%** (ideal thriller range: 28%–45%).\n\n**Cast Voice Anchors**\n${samples || '- Define character voice profiles in Characters & Visuals to audit distinctiveness.'}\n\n**Subtext Upgrade Tips**\n1. Replace one direct confirmation line with a physical action beat tied to a character's prop (spectacles, compass pin, watch fob).\n2. Let speakers answer the *feeling* behind a question instead of repeating literal exposition.\n3. Strip redundant dialogue adverbs—trust verb choice and cadence.`;
    }

    case 'continuity': {
      const codexHits = book.codex.filter((e) => text.toLowerCase().includes(e.name.toLowerCase().replace(/^the\s+/, '')));
      const missingCodex = (chapter?.codexIds || [])
        .map((id) => book.codex.find((e) => e.id === id))
        .filter((e): e is NonNullable<typeof e> => !!e && !text.toLowerCase().includes(e.name.toLowerCase().replace(/^the\s+/, '')));
      return `### Continuity & Canon Verification Report\n\n**Timeline Slot**: ${chapter?.timelineLabel || 'Unscheduled'} · **POV**: ${book.characters.find((c) => c.id === chapter?.povCharacterId)?.name || 'Unassigned'}\n\n**Verified Codex References Found in Text (${codexHits.length})**\n${codexHits.map((c) => `- **${c.name}** (${c.category}) — consistent with canon entry.`).join('\n') || '- No explicit codex entities detected yet.'}\n\n**Linked Tags Missing Direct Mention (${missingCodex.length})**\n${missingCodex.map((c) => `- **${c.name}** is linked to this chapter card but not named in prose.`).join('\n') || '- Every linked lore tag appears organically in the text.'}\n\n**Spelling / Glossary Guardrail**: ${book.codex.filter((c) => c.spellcheckSafe).length} proper nouns protected in custom dictionary.`;
    }

    case 'art_director': {
      const focus = activeChars[0] || book.characters[0];
      return `### Visual Art Direction & Portrait Prompt\n\n**Subject**: ${focus?.name || 'Lead Character'} — *${focus?.tagline || book.title}*\n**Recommended Palette**: ${(focus?.palette || ['#1E2C38', '#C9A25B', '#9A342D']).join(' · ')}\n**Master Image Prompt (Text-Free, Print-Ready)**\n> ${focus?.visualSpecs.aiImagePrompt || 'Atmospheric literary oil painting, warm harbor lamplight against deep slate twilight, fine canvas brushwork, editorial book jacket realism, no text, no watermark.'}\n\n**Jacket & Spot-Illustration Notes**\n- Keep a **2:3 vertical crop** with clean breathing room in the upper third for gold foil serif display title.\n- Repeat signature prop motifs (${focus?.visualReferences.map((r) => r.label).join(', ') || 'compass, astrolabe, seal'}) across chapter-head ornamental plates.`;
    }

    case 'researcher':
      return `### Research & Worldbuilding Brief · ${book.title}\n\n**Suggested Real-World Anchors**\n- Map the book's core dramatic engine (“${book.metadata.logline || book.title}”) onto a concrete period or place, then research its daily material culture: food, light, transport, money, clothing.\n- Pull 2–3 primary or institutional sources (archives, museum collections, academic summaries) for each factual claim you plan to state as real.\n\n**Authenticity Checklist**\n1. Verify dates, place names, and terminology before they reach prose.\n2. Separate *sourced fact* from *deliberate invention* in your codex research notes.\n3. Watch for common misconceptions of the era — they are useful only when the story knows it is bending history.\n\n**Grounding the Cast**\nCharacters: ${book.characters.map((c) => c.name).slice(0, 6).join(', ') || 'none yet'} — tie each occupation and origin to researched practice rather than genre shorthand.\n\n*(Offline Studio Note: connect an OpenAI, Anthropic, Gemini, or Ollama agent in Settings → AI Hub — or use Outsource Plot Points on a Global book — for live, source-cited research.)*`;

    case 'publicist':
      return `### Commercial Pitch & Back-Cover Copy Suite\n\n**One-Line Hook (Logline)**\n${book.metadata.logline}\n\n**Retail Blurb Polish**\n${book.metadata.backCoverBlurb}\n\n**Suggested Comp Positioning**\n${book.metadata.compTitles.map((c) => `- ${c}`).join('\n')}\n\n**Target BISAC & Keywords**\n- Primary: ${book.metadata.bisacCodes[0] || 'Fiction / Literary'}\n- Discovery Tags: ${book.metadata.keywords.slice(0, 5).join(', ')}`;
  }
}

export async function runAITask(args: {
  role: AIPersonaRole;
  prompt: string;
  book: BookProject;
  chapter?: Chapter;
  settings: AIProviderSettings;
  forceProvider?: AIProvider;
  forceModel?: string;
}): Promise<AIGenerationResult> {
  const { role, prompt, book, chapter, settings, forceProvider, forceModel } = args;
  const provider = forceProvider || settings.roleRouting[role] || settings.activeProvider;
  const meta = AI_PERSONA_META[role];

  const contextPayload = `${meta.systemPrompt}\n\nBOOK: "${book.title}" (${book.genre})\nCHAPTER: ${
    chapter ? `Ch. ${chapter.number} "${chapter.title}" (${chapter.timelineLabel})` : 'Full Project'
  }\nEXCERPT:\n${(chapter?.content || book.metadata.backCoverBlurb).slice(0, 4500)}\n\nUSER REQUEST:\n${prompt}`;

  const targetModel =
    forceModel ||
    (provider === 'openai'
      ? settings.openaiModel || 'gpt-4o-mini'
      : provider === 'anthropic'
      ? settings.anthropicModel || 'claude-3-5-sonnet-latest'
      : provider === 'gemini'
      ? settings.geminiModel || 'gemini-3.5-flash-lite'
      : settings.ollamaModel || 'llama3.2');

  // 1) Try Vercel serverless endpoint first so server-side env keys work seamlessly
  if (provider !== 'offline_smart' && provider !== 'ollama') {
    try {
      const apiRes = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model: targetModel,
          systemPrompt: meta.systemPrompt,
          prompt: contextPayload,
        }),
      });
      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data?.text) {
          const used = data.model || targetModel;
          const label = data.rotatedFrom ? `${used} (auto-rotated from ${data.rotatedFrom})` : used;
          return { text: data.text, providerUsed: provider, modelUsed: label, isLiveApi: true };
        }
      } else if (apiRes.status !== 503 && apiRes.status !== 404) {
        const errData = await apiRes.json().catch(() => null);
        const msg = errData?.error || errData?.raw?.error?.message || `HTTP ${apiRes.status}`;
        const hasByok =
          (provider === 'openai' && settings.openaiKey.trim()) ||
          (provider === 'anthropic' && settings.anthropicKey.trim()) ||
          (provider === 'gemini' && settings.geminiKey.trim());
        if (!hasByok) {
          return {
            text: `⚠️ Live ${provider} (${targetModel}) returned: ${msg}\n\nShowing local studio fallback below:\n\n${smartOfflineResponse(
              role,
              prompt,
              book,
              chapter
            )}`,
            providerUsed: 'offline_smart',
            modelUsed: `${targetModel} → Local Fallback`,
            isLiveApi: false,
          };
        }
      }
    } catch {
      // Fall through to BYOK browser key or local fallback
    }
  }

  try {
    if (provider === 'openai' && settings.openaiKey.trim()) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.openaiKey.trim()}`,
        },
        body: JSON.stringify({
          model: targetModel,
          temperature: settings.temperature,
          messages: [
            { role: 'system', content: meta.systemPrompt },
            { role: 'user', content: contextPayload },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = await res.json();
      return {
        text: data.choices?.[0]?.message?.content || 'No response text returned.',
        providerUsed: 'openai',
        modelUsed: targetModel,
        isLiveApi: true,
      };
    }

    if (provider === 'anthropic' && settings.anthropicKey.trim()) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': settings.anthropicKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 1024,
          system: meta.systemPrompt,
          messages: [{ role: 'user', content: contextPayload }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const data = await res.json();
      return {
        text: data.content?.[0]?.text || 'No response text returned.',
        providerUsed: 'anthropic',
        modelUsed: targetModel,
        isLiveApi: true,
      };
    }

    if (provider === 'gemini' && settings.geminiKey.trim()) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${encodeURIComponent(
          settings.geminiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: contextPayload }] }],
            generationConfig: { temperature: settings.temperature },
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      return {
        text: data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response text returned.',
        providerUsed: 'gemini',
        modelUsed: targetModel,
        isLiveApi: true,
      };
    }

    if (provider === 'ollama' && settings.ollamaUrl.trim()) {
      const res = await fetch(`${settings.ollamaUrl.replace(/\/$/, '')}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: targetModel,
          prompt: contextPayload,
          stream: false,
        }),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const data = await res.json();
      return {
        text: data.response || 'No response text returned.',
        providerUsed: 'ollama',
        modelUsed: targetModel,
        isLiveApi: true,
      };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return {
      text: `⚠️ Live ${provider} call failed (${msg}). Showing local studio fallback instead:\n\n${smartOfflineResponse(
        role,
        prompt,
        book,
        chapter
      )}`,
      providerUsed: 'offline_smart',
      modelUsed: 'FOLIO Local Studio Analyzer (Fallback)',
      isLiveApi: false,
    };
  }

  // Slight natural feel when in offline smart mode
  await new Promise((r) => setTimeout(r, 320));
  return {
    text: smartOfflineResponse(role, prompt, book, chapter),
    providerUsed: 'offline_smart',
    modelUsed: 'FOLIO Local Studio Analyzer',
    isLiveApi: false,
  };
}

export async function generateCharacterPortraitLive(
  prompt: string,
  settings: AIProviderSettings
): Promise<{ url?: string; error?: string }> {
  if (!settings.openaiKey.trim()) {
    return { error: 'Add an OpenAI API key in Settings → AI Hub to generate new portraits live, or upload custom artwork directly.' };
  }
  try {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.openaiKey.trim()}`,
      },
      body: JSON.stringify({
        model: settings.openaiImageModel || 'gpt-image-1',
        prompt,
        size: '1024x1024',
      }),
    });
    if (!res.ok) return { error: `Image API HTTP ${res.status}` };
    const data = await res.json();
    const item = data.data?.[0];
    if (item?.url) return { url: item.url };
    if (item?.b64_json) return { url: `data:image/png;base64,${item.b64_json}` };
    return { error: 'No image returned by API.' };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Image generation failed.' };
  }
}
