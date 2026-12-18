import { AIProvider, AIProviderSettings, Character } from '../../types';
import { PhotoAnalysis } from '../colorExtract';

export const PORTRAIT_STYLES = [
  {
    id: 'oil',
    label: 'Literary Oil Painting',
    prompt: 'Fine-art classical oil painting portrait, rich impasto canvas brushwork, warm museum chiaroscuro lighting, editorial book jacket realism, no text, no watermark.',
  },
  {
    id: 'cinematic',
    label: 'Cinematic Realism',
    prompt: 'Photorealistic 35mm cinema still portrait, shallow depth of field, atmospheric volumetric lighting, Kodak Portra tonal richness, sharp editorial focus, no text.',
  },
  {
    id: 'charcoal',
    label: 'Charcoal & Ink Plate',
    prompt: 'Expressive fine-art charcoal and sepia ink illustration on cotton rag paper, cross-hatched shadow depth, antique publishing frontispiece style, no text.',
  },
  {
    id: 'watercolor',
    label: 'Atmospheric Watercolor',
    prompt: 'Delicate literary watercolor and gouache portrait, translucent pigment washes, textured cold-press paper edges, luminous editorial illustration, no text.',
  },
  {
    id: 'noir',
    label: 'Graphic Novel Noir',
    prompt: 'Dramatic stylized graphic-novel portrait, bold ink silhouettes, high-contrast directional rim light, limited jewel-tone accent palette, no speech bubbles, no text.',
  },
  {
    id: 'engraving',
    label: 'Classical Woodcut',
    prompt: '19th-century literary copperplate engraving portrait, crisp linework, warm ivory ground, subtle brass tint accents, collector-edition illustration, no text.',
  },
] as const;

export interface DossierDraft {
  tagline: string;
  age: string;
  occupation: string;
  palette: string[];
  visualSpecs: Partial<Character['visualSpecs']>;
  psychology: Partial<Character['psychology']>;
  voice: Partial<Character['voice']>;
  personalityTraits: string[];
  flaws: string[];
  virtues: string[];
  bio: string;
  providerUsed: AIProvider;
  modelUsed: string;
  isLiveApi: boolean;
  note?: string;
}

const DOSSIER_JSON_PROMPT = `Analyze the attached character reference photo (and context) and respond with STRICT JSON ONLY (no markdown fences) matching this exact structure:
{
  "tagline": "One vivid dramatic hook line (max 14 words)",
  "age": "Estimated age range",
  "occupation": "Fitting literary occupation/archetype",
  "palette": ["#HEX1", "#HEX2", "#HEX3", "#HEX4", "#HEX5"],
  "visualSpecs": {
    "heightBuild": "...",
    "hair": "...",
    "eyes": "...",
    "distinguishingMarks": "...",
    "wardrobeSignature": "...",
    "silhouetteNotes": "...",
    "artStylePrompt": "...",
    "aiImagePrompt": "Detailed text-free portrait generation prompt preserving the person's facial identity, hair, age, and mood"
  },
  "psychology": {
    "archetype": "...",
    "mbti": "4-letter type",
    "enneagram": "e.g. Type 5w4",
    "coreDesire": "...",
    "coreFear": "...",
    "ghostWound": "...",
    "misbeliefLie": "...",
    "truthNeeded": "...",
    "arcType": "positive",
    "arcSummary": "...",
    "moralAlignment": "..."
  },
  "personalityTraits": ["Trait1", "Trait2", "Trait3", "Trait4"],
  "flaws": ["Flaw1", "Flaw2", "Flaw3"],
  "virtues": ["Virtue1", "Virtue2"],
  "voice": {
    "speechPattern": "...",
    "vocabularyLevel": "...",
    "verbalTics": "...",
    "sampleLine": "One memorable in-character spoken quote"
  },
  "bio": "2 concise atmospheric backstory paragraphs"
}`;

function repairJsonString(raw: string): string {
  // Strip markdown code fences and grab outer JSON object
  let s = raw.replace(/^\uFEFF/, '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) s = fenced[1].trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return s;
  s = s.slice(start, end + 1);

  // Remove trailing commas before closing } or ]
  s = s.replace(/,\s*([}\]])/g, '$1');

  // Escape unescaped literal control chars (\n, \r, \t) inside quoted strings
  let out = '';
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (escaped) {
        out += ch;
        escaped = false;
      } else if (ch === '\\') {
        out += ch;
        escaped = true;
      } else if (ch === '"') {
        // Heuristic: only close the string if the next non-whitespace char is a valid JSON delimiter
        let j = i + 1;
        while (j < s.length && /\s/.test(s[j])) j++;
        const next = s[j];
        if (!next || next === ',' || next === '}' || next === ']' || next === ':') {
          inStr = false;
          out += ch;
        } else {
          // Inner unescaped quote inside string value — escape it!
          out += '\\"';
        }
      } else if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '\\r';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') inStr = true;
      out += ch;
    }
  }
  return out;
}

export function safeParseJson(raw: string): any {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('Model did not return valid JSON.');
  const slice = cleaned.slice(start, end + 1);

  // Attempt 1: strict parse
  try {
    return JSON.parse(slice);
  } catch {
    // Attempt 2: repair trailing commas, literal newlines & unescaped inner quotes
    const repaired = repairJsonString(raw);
    try {
      return JSON.parse(repaired);
    } catch {
      // Attempt 3: normalize missing commas between quoted properties/objects
      const commaFixed = repaired
        .replace(/"\s*\n\s*"/g, '",\n"')
        .replace(/}\s*\n\s*"/g, '},\n"')
        .replace(/]\s*\n\s*"/g, '],\n"');
      return JSON.parse(commaFixed);
    }
  }
}

function buildLocalDossierFallback(
  char: Character,
  hint: string,
  genre: string,
  stylePrompt: string,
  photo?: PhotoAnalysis
): DossierDraft {
  const palette = photo?.palette || char.palette;
  const mood = photo?.lightingMood || 'Warm gallery lighting with expressive shadows';
  const traitSet = photo?.contrast === 'chiaroscuro'
    ? ['Guarded', 'Incisive', 'Quietly defiant', 'Observant']
    : photo?.warmth === 'warm'
    ? ['Persuasive', 'Resilient', 'Perceptive', 'Grounded']
    : ['Composed', 'Analytical', 'Self-contained', 'Steady'];

  return {
    tagline: hint.trim()
      ? `${char.name} — ${hint.trim().slice(0, 72)}`
      : `A ${photo?.contrast === 'chiaroscuro' ? 'guarded' : 'sharp-eyed'} figure shaped by ${genre.toLowerCase()} secrets.`,
    age: char.age || 'Late 20s – mid 30s (refine from reference)',
    occupation: char.occupation || (hint.trim().slice(0, 36) || 'Investigator / Archivist'),
    palette,
    visualSpecs: {
      heightBuild: char.visualSpecs.heightBuild || 'Poised, alert posture matching uploaded reference proportions.',
      hair: char.visualSpecs.hair || 'Styled per uploaded reference photo; catch rim-light along edges.',
      eyes: char.visualSpecs.eyes || 'Direct, watchful gaze reflecting guarded intelligence.',
      distinguishingMarks: char.visualSpecs.distinguishingMarks || 'Subtle micro-expression tension around brow and jaw.',
      wardrobeSignature: char.visualSpecs.wardrobeSignature || `Layered textures echoing dominant palette (${palette[0]}, ${palette[2]}).`,
      silhouetteNotes: `${photo?.aspectLabel || 'Portrait plate'} · ${mood}.`,
      artStylePrompt: stylePrompt,
      aiImagePrompt: `Preserve exact likeness, facial geometry, age, and expression of the uploaded reference photo for ${char.name}${hint ? ` (${hint})` : ''}. Color palette: ${palette.join(', ')}. Lighting: ${mood}. Style: ${stylePrompt}`,
    },
    psychology: {
      archetype: char.psychology.archetype || (char.role === 'antagonist' ? 'The Architect' : 'The Reluctant Seeker'),
      mbti: char.psychology.mbti || (photo?.contrast === 'chiaroscuro' ? 'INTJ' : 'INFJ'),
      enneagram: char.psychology.enneagram || (photo?.warmth === 'warm' ? 'Type 4w5' : 'Type 5w6'),
      coreDesire: char.psychology.coreDesire || 'Uncover the truth behind an unresolved betrayal before it repeats.',
      coreFear: char.psychology.coreFear || 'Losing control of their own narrative and trusting the wrong ally.',
      ghostWound: char.psychology.ghostWound || 'A public failure or quiet loss years before Chapter 1.',
      misbeliefLie: char.psychology.misbeliefLie || '“If I stay detached enough, nothing left can break me.”',
      truthNeeded: char.psychology.truthNeeded || 'Courage requires being witnessed honestly by another person.',
      arcType: char.psychology.arcType || 'positive',
      arcSummary: char.psychology.arcSummary || 'Moves from guarded self-reliance to deliberate, costly loyalty by Act III.',
      moralAlignment: char.psychology.moralAlignment || 'Pragmatic / Neutral Good',
    },
    personalityTraits: traitSet,
    flaws: ['Withholds vulnerability under stress', 'Assumes hidden motives before evidence', 'Over-corrects mistakes alone'],
    virtues: ['Reads rooms instantly', 'Remembers details everyone else dismisses'],
    voice: {
      speechPattern: char.voice.speechPattern || 'Measured cadence; short decisive answers when cornered.',
      vocabularyLevel: char.voice.vocabularyLevel || 'Precise and sensory with dry understatement.',
      verbalTics: char.voice.verbalTics || 'Pauses half a beat before answering direct questions.',
      sampleLine: char.voice.sampleLine || '“I don’t need you to believe me yet. Just watch who leaves the room first.”',
    },
    bio: char.bio || `Derived directly from your uploaded reference photo's lighting (${mood}) and ${genre} story context. Add an OpenAI (primary), Anthropic, or Gemini key in Settings → AI Providers to analyze facial details, costume eras, and micro-expressions with full multimodal Vision.`,
    providerUsed: 'offline_smart',
    modelUsed: 'Canvas Palette + Local Dossier Designer',
    isLiveApi: false,
    note: 'Instant offline draft created from your photo’s real color histogram & lighting mood. Connect OpenAI (recommended) in Settings → AI Providers or Vercel Env Vars for full Vision photo analysis.',
  };
}

const GEMINI_FREE_VISION_ROTATION = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-3-flash-preview',
];

/** Downscale large uploaded photos cleanly to <=1024px JPEG so Vision payloads stay tiny & fast. */
async function compressImageForVision(dataUrl: string, maxDim = 1024, quality = 0.82): Promise<string> {
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/')) return dataUrl;
  // Already compact (< 250 KB base64) — skip re-encode
  if (dataUrl.length < 340_000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function designDossierFromPhoto(args: {
  char: Character;
  photoDataUrl: string;
  hint: string;
  genre: string;
  bookTitle: string;
  stylePrompt: string;
  provider: AIProvider;
  settings: AIProviderSettings;
  photoAnalysis?: PhotoAnalysis;
}): Promise<DossierDraft> {
  const { char, photoDataUrl, hint, genre, bookTitle, stylePrompt, provider, settings, photoAnalysis } = args;
  const visionDataUrl = await compressImageForVision(photoDataUrl);
  const userText = `Book: "${bookTitle}" (${genre}).\nCharacter Name: ${char.name} (Role: ${char.role}).\nAuthor Hint: ${hint || 'Design an original literary dossier from the visual cues in the photo.'}\nPreferred Visual Style: ${stylePrompt}\n\n${DOSSIER_JSON_PROMPT}`;

  // 1) Try Vercel serverless proxy first (uses server env OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY)
  if (provider !== 'offline_smart' && provider !== 'ollama') {
    try {
      const apiRes = await fetch('/api/ai/character-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dossier',
          provider,
          model:
            provider === 'openai'
              ? settings.openaiDossierModel || 'gpt-4o'
              : provider === 'anthropic'
              ? settings.anthropicModel || 'claude-3-5-sonnet-latest'
              : settings.geminiModel || 'gemini-3.5-flash-lite',
          imageDataUrl: visionDataUrl,
          prompt: userText,
        }),
      });
      if (apiRes.ok) {
        const payload = await apiRes.json();
        if (payload?.text) {
          const parsed = safeParseJson(payload.text);
          const used = payload.model || provider;
          return {
            ...buildLocalDossierFallback(char, hint, genre, stylePrompt, photoAnalysis),
            ...parsed,
            palette: Array.isArray(parsed.palette) && parsed.palette.length >= 3 ? parsed.palette.slice(0, 5) : (photoAnalysis?.palette || char.palette),
            providerUsed: provider,
            modelUsed: payload.rotatedFrom ? `${used} (auto-rotated)` : used,
            isLiveApi: true,
          };
        }
      }
    } catch {
      // Fall through to BYOK browser key or local analyzer
    }
  }

  // 2) Direct BYOK browser key calls
  try {
    if (provider === 'openai' && settings.openaiKey.trim()) {
      const model = settings.openaiDossierModel || 'gpt-4o';
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.openaiKey.trim()}` },
        body: JSON.stringify({
          model,
          temperature: 0.75,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are a master literary character designer and visual art director.' },
            {
              role: 'user',
              content: [
                { type: 'text', text: userText },
                { type: 'image_url', image_url: { url: visionDataUrl } },
              ],
            },
          ],
        }),
      });
      if (!r.ok) throw new Error(`OpenAI HTTP ${r.status}`);
      const data = await r.json();
      const parsed = safeParseJson(data.choices?.[0]?.message?.content || '{}');
      return {
        ...buildLocalDossierFallback(char, hint, genre, stylePrompt, photoAnalysis),
        ...parsed,
        providerUsed: 'openai',
        modelUsed: model,
        isLiveApi: true,
      };
    }

    if (provider === 'anthropic' && settings.anthropicKey.trim()) {
      const match = visionDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (!match) throw new Error('Invalid image encoding for Claude Vision.');
      const model = settings.anthropicModel || 'claude-3-5-sonnet-latest';
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': settings.anthropicKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1400,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } },
                { type: 'text', text: userText },
              ],
            },
          ],
        }),
      });
      if (!r.ok) throw new Error(`Anthropic HTTP ${r.status}`);
      const data = await r.json();
      const parsed = safeParseJson(data.content?.[0]?.text || '{}');
      return {
        ...buildLocalDossierFallback(char, hint, genre, stylePrompt, photoAnalysis),
        ...parsed,
        providerUsed: 'anthropic',
        modelUsed: model,
        isLiveApi: true,
      };
    }

    if (provider === 'gemini' && settings.geminiKey.trim()) {
      const match = visionDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      if (!match) throw new Error('Invalid image encoding for Gemini Vision.');
      const primary = settings.geminiModel || 'gemini-3.5-flash-lite';
      const chain = [primary, ...GEMINI_FREE_VISION_ROTATION.filter((m) => m !== primary)];
      const bodyStr = JSON.stringify({
        systemInstruction: {
          parts: [{ text: 'Return ONLY a single valid JSON object. Escape double quotes inside strings (or use single quotes inside spoken lines). No markdown fences, no trailing commas.' }],
        },
        contents: [
          {
            parts: [
              { text: userText },
              { inline_data: { mime_type: match[1], data: match[2] } },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.55,
          maxOutputTokens: 2048,
        },
      });
      let lastErr = 'Gemini Vision unavailable';
      for (const candidate of chain) {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent?key=${encodeURIComponent(
            settings.geminiKey.trim()
          )}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: bodyStr }
        );
        if (r.ok) {
          const data = await r.json();
          const parsed = safeParseJson(data.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
          return {
            ...buildLocalDossierFallback(char, hint, genre, stylePrompt, photoAnalysis),
            ...parsed,
            palette: Array.isArray(parsed.palette) && parsed.palette.length >= 3 ? parsed.palette.slice(0, 5) : (photoAnalysis?.palette || char.palette),
            providerUsed: 'gemini',
            modelUsed: candidate !== primary ? `${candidate} (auto-rotated)` : candidate,
            isLiveApi: true,
          };
        }
        lastErr = `Gemini HTTP ${r.status} (${candidate})`;
        if (![429, 503, 500, 404].includes(r.status)) break;
        await new Promise((d) => setTimeout(d, 400));
      }
      throw new Error(lastErr);
    }

    if (provider === 'ollama' && settings.ollamaUrl.trim()) {
      const rawB64 = visionDataUrl.includes(',') ? visionDataUrl.split(',')[1] : visionDataUrl;
      const model = settings.ollamaModel || 'llava';
      const r = await fetch(`${settings.ollamaUrl.replace(/\/$/, '')}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt: userText, images: [rawB64], stream: false }),
      });
      if (!r.ok) throw new Error(`Ollama HTTP ${r.status}`);
      const data = await r.json();
      const parsed = safeParseJson(data.response || '{}');
      return {
        ...buildLocalDossierFallback(char, hint, genre, stylePrompt, photoAnalysis),
        ...parsed,
        providerUsed: 'ollama',
        modelUsed: model,
        isLiveApi: true,
      };
    }
  } catch (err) {
    const draft = buildLocalDossierFallback(char, hint, genre, stylePrompt, photoAnalysis);
    return {
      ...draft,
      note: `Live ${provider} Vision failed (${err instanceof Error ? err.message : 'Network error'}). Applied instant local palette & dossier scaffold instead.`,
    };
  }

  // 3) Smooth offline fallback
  await new Promise((r) => setTimeout(r, 420));
  return buildLocalDossierFallback(char, hint, genre, stylePrompt, photoAnalysis);
}

/** Generate or transform a character portrait using OpenAI (primary), Google Gemini/Imagen, or prompt-only copy. */
export async function generatePortraitFromPhoto(args: {
  prompt: string;
  editInstructions?: string;
  referencePhotoUrl?: string;
  stylePrompt: string;
  settings: AIProviderSettings;
  imageProviderOverride?: 'openai' | 'gemini' | 'prompt_only';
  imageModelOverride?: string;
}): Promise<{ url?: string; modelUsed?: string; promptUsed?: string; error?: string; copiedPrompt?: boolean }> {
  const { prompt, editInstructions, referencePhotoUrl, stylePrompt, settings, imageProviderOverride, imageModelOverride } = args;
  const trimmedEdit = editInstructions?.trim();
  const fullPrompt = [
    trimmedEdit
      ? `EXACT REQUESTED EDITS (apply these changes precisely while keeping the character's identity, proportions, and unmentioned details consistent):\n${trimmedEdit}`
      : '',
    prompt.trim(),
    `Art direction: ${stylePrompt}`,
  ]
    .filter(Boolean)
    .join('\n\n')
    .trim();

  const imgProvider = imageProviderOverride || settings.imageProvider || 'openai';
  if (imgProvider === 'prompt_only') {
    try {
      await navigator.clipboard?.writeText(fullPrompt);
    } catch {
      // Clipboard optional
    }
    return {
      copiedPrompt: true,
      promptUsed: fullPrompt,
      modelUsed: 'Prompt Only',
      error: 'Prompt-Only mode active: full art-direction + edit prompt copied to clipboard. Paste into any image generator, or switch to OpenAI / Gemini above.',
    };
  }

  const model =
    imageModelOverride ||
    (imgProvider === 'gemini' ? settings.geminiImageModel || 'gemini-nano-banana-3' : settings.openaiImageModel || 'gpt-image-1');

  // 1) Try Vercel serverless endpoint first (keeps server API keys protected)
  let serverError = '';
  let serverStatus = 0;
  try {
    const apiRes = await fetch('/api/ai/character-studio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'image',
        provider: imgProvider,
        model,
        prompt: fullPrompt,
        imageDataUrl: referencePhotoUrl || undefined,
      }),
    });
    serverStatus = apiRes.status;
    if (apiRes.ok) {
      const data = await apiRes.json();
      if (data?.url) return { url: data.url, modelUsed: data.model || model, promptUsed: fullPrompt };
    } else {
      const errBody = await apiRes.json().catch(() => null);
      if (errBody?.error) serverError = String(errBody.error);
    }
  } catch {
    // Fall through to BYOK browser key
  }

  // 2) Direct BYOK Gemini Imagen / Flash Image
  if (imgProvider === 'gemini') {
    if (!settings.geminiKey.trim()) {
      if (serverError && serverStatus !== 503 && serverStatus !== 404) {
        return { error: `Gemini (HTTP ${serverStatus}): ${serverError}`, promptUsed: fullPrompt };
      }
      return {
        promptUsed: fullPrompt,
        error: `Add GEMINI_API_KEY in Vercel Project Settings or Settings → AI Providers to render live with ${model}.`,
      };
    }
    try {
      if (model.startsWith('imagen-')) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(
            settings.geminiKey.trim()
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ instances: [{ prompt: fullPrompt }], parameters: { sampleCount: 1, aspectRatio: '1:1' } }),
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || `Imagen HTTP ${res.status}`);
        const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
        const mime = data?.predictions?.[0]?.mimeType || 'image/png';
        if (b64) return { url: `data:${mime};base64,${b64}`, modelUsed: model, promptUsed: fullPrompt };
        return { error: 'Imagen did not return image bytes.', promptUsed: fullPrompt };
      }
      const parts: any[] = [{ text: fullPrompt }];
      const match = referencePhotoUrl ? referencePhotoUrl.match(/^data:(image\/[a-zA-Z0-9+]+);base64,(.+)$/) : null;
      if (match) parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          settings.geminiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `Gemini Image HTTP ${res.status}`);
      const resParts: any[] = data?.candidates?.[0]?.content?.parts || [];
      const imgPart = resParts.find((pt) => pt?.inlineData?.data || pt?.inline_data?.data);
      const b64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
      const mime = imgPart?.inlineData?.mimeType || imgPart?.inline_data?.mime_type || 'image/png';
      if (b64) return { url: `data:${mime};base64,${b64}`, modelUsed: model, promptUsed: fullPrompt };
      return { error: 'Gemini did not return an image.', promptUsed: fullPrompt };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Gemini image generation failed.', promptUsed: fullPrompt };
    }
  }

  // 3) Direct BYOK OpenAI key
  if (!settings.openaiKey.trim()) {
    if (serverError && serverStatus !== 503 && serverStatus !== 404) {
      return { error: `OpenAI (HTTP ${serverStatus}): ${serverError}`, promptUsed: fullPrompt };
    }
    return {
      promptUsed: fullPrompt,
      error:
        `Add your OPENAI_API_KEY in Vercel Project Settings (recommended) or Settings → AI Providers to render portraits live with ${model}. Your custom prompt and color palette are ready to copy in the meantime!`,
    };
  }

  try {
    const canEdit = model !== 'dall-e-3';
    if (canEdit && referencePhotoUrl && referencePhotoUrl.startsWith('data:image/')) {
      const blob = await (await fetch(referencePhotoUrl)).blob();
      const form = new FormData();
      form.append('model', model);
      form.append('prompt', fullPrompt);
      form.append('size', '1024x1024');
      form.append('image', new File([blob], 'reference.png', { type: blob.type || 'image/png' }));

      const res = await fetch('https://api.openai.com/v1/images/edits', {
        method: 'POST',
        headers: { Authorization: `Bearer ${settings.openaiKey.trim()}` },
        body: form,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.error?.message || `OpenAI Image Edit HTTP ${res.status}`);
      }
      const data = await res.json();
      const item = data.data?.[0];
      if (item?.b64_json) return { url: `data:image/png;base64,${item.b64_json}`, modelUsed: model, promptUsed: fullPrompt };
      if (item?.url) return { url: item.url, modelUsed: model, promptUsed: fullPrompt };
    }

    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.openaiKey.trim()}`,
      },
      body: JSON.stringify({ model, prompt: fullPrompt, size: '1024x1024' }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => null);
      throw new Error(d?.error?.message || `OpenAI Image HTTP ${res.status}`);
    }
    const data = await res.json();
    const item = data.data?.[0];
    if (item?.b64_json) return { url: `data:image/png;base64,${item.b64_json}`, modelUsed: model, promptUsed: fullPrompt };
    if (item?.url) return { url: item.url, modelUsed: model, promptUsed: fullPrompt };
    return { error: 'OpenAI did not return image bytes.', promptUsed: fullPrompt };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'OpenAI image generation failed.', promptUsed: fullPrompt };
  }
}
