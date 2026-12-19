// Plot point outsourcing engine — generates characters (with images), lore and
// locations from plot points. Global books are grounded in live internet references.
import { safeParseJson } from '../ai/characterStudio';
import {
  BookProject,
  Character,
  CodexEntry,
  OutsourcedItem,
  OutsourcedKind,
  OutsourceReference,
} from '../../types';

export function newOutsourceId(): string {
  return `out-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Research agent output: references + synthesized grounding for generation. */
export interface OutsourceResearch {
  references: OutsourceReference[];
  brief: string;
  keyFacts: Array<{ fact: string; sourceUrl?: string }>;
  authenticityNotes: string[];
  suggestedAngles: string[];
  queriesUsed: string[];
}

const EMPTY_RESEARCH: OutsourceResearch = {
  references: [],
  brief: '',
  keyFacts: [],
  authenticityNotes: [],
  suggestedAngles: [],
  queriesUsed: [],
};

/**
 * Run the agentic internet research pipeline (plan queries → gather sources →
 * synthesize a cited brief). Only used for global books.
 */
export async function researchPlotPoint(args: {
  query: string;
  isGlobal: boolean;
  bookTitle: string;
  bookGenre: string;
  kind: OutsourcedKind;
  agentSystemPrompt: string;
  provider: string;
  model?: string;
}): Promise<OutsourceResearch> {
  if (!args.isGlobal || !args.query.trim()) return EMPTY_RESEARCH;
  try {
    const res = await fetch('/api/ai/outsource', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'research', ...args }),
    });
    if (!res.ok) return EMPTY_RESEARCH;
    const data = await res.json();
    return {
      references: Array.isArray(data.references) ? data.references : [],
      brief: typeof data.brief === 'string' ? data.brief : '',
      keyFacts: Array.isArray(data.keyFacts) ? data.keyFacts : [],
      authenticityNotes: Array.isArray(data.authenticityNotes) ? data.authenticityNotes : [],
      suggestedAngles: Array.isArray(data.suggestedAngles) ? data.suggestedAngles : [],
      queriesUsed: Array.isArray(data.queriesUsed) ? data.queriesUsed : [],
    };
  } catch {
    return EMPTY_RESEARCH;
  }
}

interface GenerateArgs {
  kind: OutsourcedKind;
  plotPoint: string;
  book: BookProject;
  isGlobal: boolean;
  references: OutsourceReference[];
  research?: OutsourceResearch;
  agentSystemPrompt?: string;
  visualAgentPrompt?: string;
  sourceBookTitle?: string;
  provider: string;
  model?: string;
}

interface GeneratedFragments {
  name: string;
  summary: string;
  details: string;
  tags: string[];
  era: string;
  characterDraft?: Character;
  codexDraft?: Omit<CodexEntry, 'id'>;
}

function titleFromPlotPoint(plotPoint: string): string {
  const first = plotPoint.split(/[.\n;,—–-]/)[0]?.trim() || 'New Concept';
  return first.length > 48 ? `${first.slice(0, 45).trim()}…` : first;
}

function buildOfflineDraft(args: GenerateArgs): GeneratedFragments {
  const { kind, plotPoint, references } = args;
  const name = titleFromPlotPoint(plotPoint);
  const refNote = references[0]
    ? ` Grounded in real-world reference: ${references[0].title} (${references[0].url}).`
    : '';
  if (kind === 'character') {
    return {
      name,
      summary: `A figure sketched from the plot point: ${plotPoint.slice(0, 120)}`,
      details: '',
      tags: ['outsourced', 'character'],
      era: '',
      characterDraft: makeCharacterDraft(
        {
          name,
          role: 'supporting',
          tagline: plotPoint.slice(0, 110),
          age: '',
          occupation: '',
          origin: '',
          status: 'alive',
          bio: `Shaped from the plot point “${plotPoint}”.${refNote}`,
          personalityTraits: ['determined', 'observant', 'guarded'],
          flaws: ['secretive', 'impatient'],
          virtues: ['loyal', 'resourceful'],
          archetype: 'The Outsider',
          mbti: '',
          coreDesire: '',
          coreFear: '',
          ghostWound: '',
          arcSummary: '',
          speechPattern: '',
          sampleLine: '',
          hair: '',
          eyes: '',
          distinguishingMarks: '',
          wardrobeSignature: '',
          aiImagePrompt: `Oil painting character portrait inspired by: ${plotPoint.slice(0, 90)}, atmospheric rim lighting, textured canvas brushwork, no text, no watermark`,
          tags: ['outsourced', 'character'],
          era: '',
        },
        references
      ),
    };
  }
  const isLocation = kind === 'location';
  return {
    name,
    summary: plotPoint.slice(0, 140),
    details: `Shaped from the plot point “${plotPoint}”.${refNote}`,
    tags: ['outsourced', isLocation ? 'location' : 'lore'],
    era: '',
    codexDraft: makeCodexDraft(
      {
        name,
        summary: plotPoint.slice(0, 140),
        details: `Shaped from the plot point “${plotPoint}”.${refNote}`,
        tags: ['outsourced', isLocation ? 'location' : 'lore'],
        era: '',
        category: isLocation ? 'location' : 'history',
        researchNotes: refNote.trim(),
      },
      references
    ),
  };
}

export function makeCharacterDraft(
  d: any,
  references: OutsourceReference[]
): Character {
  return {
    id: newOutsourceId(),
    name: String(d.name || 'Unnamed Character'),
    aliases: Array.isArray(d.aliases) ? d.aliases.map(String) : [],
    role: ['protagonist', 'antagonist', 'mentor', 'ally', 'foil', 'supporting'].includes(d.role) ? d.role : 'supporting',
    tagline: String(d.tagline || ''),
    age: String(d.age || ''),
    occupation: String(d.occupation || ''),
    origin: String(d.origin || ''),
    status: ['alive', 'deceased', 'unknown', 'transformed'].includes(d.status) ? d.status : 'alive',
    portraitUrl: '',
    accentColor: '#9a342d',
    palette: ['#2B3A42', '#7E5A3C', '#C9A25B', '#D9CBB5', '#9A342D'],
    visualSpecs: {
      heightBuild: '',
      hair: String(d.hair || ''),
      eyes: String(d.eyes || ''),
      distinguishingMarks: String(d.distinguishingMarks || ''),
      wardrobeSignature: String(d.wardrobeSignature || ''),
      silhouetteNotes: '',
      artStylePrompt: 'Fine-art editorial oil portrait, warm chiaroscuro studio lighting',
      aiImagePrompt:
        String(d.aiImagePrompt || '') ||
        `Oil painting character portrait of ${d.name || 'a literary character'}, atmospheric twilight rim lighting, textured canvas brushwork, no text, no watermark`,
    },
    visualReferences: [],
    psychology: {
      archetype: String(d.archetype || ''),
      mbti: String(d.mbti || ''),
      enneagram: String(d.enneagram || ''),
      coreDesire: String(d.coreDesire || ''),
      coreFear: String(d.coreFear || ''),
      ghostWound: String(d.ghostWound || ''),
      misbeliefLie: String(d.misbeliefLie || ''),
      truthNeeded: String(d.truthNeeded || ''),
      arcType: 'positive',
      arcSummary: String(d.arcSummary || ''),
      moralAlignment: String(d.moralAlignment || ''),
    },
    voice: {
      speechPattern: String(d.speechPattern || ''),
      vocabularyLevel: String(d.vocabularyLevel || ''),
      verbalTics: String(d.verbalTics || ''),
      sampleLine: String(d.sampleLine || ''),
    },
    relationships: [],
    bio: String(d.bio || ''),
    notes:
      references.length > 0
        ? `Outsourced plot point (global, internet-referenced):\n${references.map((r) => `- ${r.title}: ${r.url}`).join('\n')}`
        : 'Outsourced plot point.',
  };
}

export function makeCodexDraft(d: any, references: OutsourceReference[]): Omit<CodexEntry, 'id'> {
  const category = ['location', 'faction', 'system', 'artifact', 'culture', 'history', 'glossary'].includes(d.category)
    ? d.category
    : 'history';
  return {
    name: String(d.name || 'Unnamed Entry'),
    category,
    summary: String(d.summary || ''),
    details: String(d.details || ''),
    tags: Array.isArray(d.tags) ? d.tags.map(String) : ['outsourced'],
    relatedIds: [],
    era: String(d.era || ''),
    color: '#806843',
    spellcheckSafe: true,
    researchNotes: String(d.researchNotes || '') || undefined,
    sourceUrl: references[0]?.url || undefined,
  };
}

/** Generate one outsourced item (character / lore / location) from a plot point. */
export async function generateOutsourcedItem(args: GenerateArgs): Promise<GeneratedFragments> {
  if (args.provider === 'offline') return buildOfflineDraft(args);
  try {
    const res = await fetch('/api/ai/outsource', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'generate',
        kind: args.kind,
        plotPoint: args.plotPoint,
        bookTitle: args.book.title,
        bookGenre: args.book.genre,
        isGlobal: args.isGlobal,
        references: args.references,
        researchBrief: args.research?.brief || '',
        keyFacts: args.research?.keyFacts || [],
        authenticityNotes: args.research?.authenticityNotes || [],
        agentSystemPrompt: args.agentSystemPrompt,
        visualAgentPrompt: args.visualAgentPrompt,
        sourceBookTitle: args.sourceBookTitle,
        provider: args.provider,
        model: args.model,
      }),
    });
    const data = await res.json().catch(() => ({}));
    const parsed = safeParseJson(typeof data.draft === 'string' ? data.draft : JSON.stringify(data.draft || {}));
    if (parsed && (parsed.name || parsed.summary)) {
      const name = String(parsed.name || titleFromPlotPoint(args.plotPoint));
      const summary = String(parsed.summary || '');
      const details = String(parsed.details || parsed.bio || '');
      const tags = Array.isArray(parsed.tags) ? parsed.tags.map(String) : ['outsourced'];
      const era = String(parsed.era || '');
      if (args.kind === 'character') {
        return {
          name,
          summary,
          details: String(parsed.bio || details),
          tags,
          era,
          characterDraft: makeCharacterDraft(parsed, args.references),
        };
      }
      return {
        name,
        summary,
        details,
        tags,
        era,
        codexDraft: makeCodexDraft(parsed, args.references),
      };
    }
    if (!res.ok && data.error) throw new Error(data.error);
  } catch {
    // Fall through to the offline studio fallback so the queue always fills.
  }
  return buildOfflineDraft(args);
}

/** Generate a character portrait via the serverless Character Studio (supports server-side keys). */
export async function generateCharacterImage(prompt: string): Promise<{ url?: string; error?: string }> {
  try {
    const res = await fetch('/api/ai/character-studio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'image', provider: 'gemini', prompt }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { error: data?.error || `Image API HTTP ${res.status}` };
    if (data?.url) return { url: data.url };
    return { error: 'No image returned.' };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Image generation failed.' };
  }
}

/** Read an uploaded image and compress it to a data URL suitable for storage. */
export function fileToCompressedDataUrl(file: File, maxDim = 768, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable.'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function buildOutsourcedItem(
  kind: OutsourcedKind,
  plotPoint: string,
  isGlobal: boolean,
  references: OutsourceReference[],
  generated: GeneratedFragments,
  research?: OutsourceResearch
): OutsourcedItem {
  return {
    id: newOutsourceId(),
    kind,
    plotPoint,
    name: generated.name,
    summary: generated.summary,
    status: 'pending',
    isGlobal,
    references,
    researchBrief: research?.brief || undefined,
    keyFacts: research?.keyFacts?.length ? research.keyFacts : undefined,
    authenticityNotes: research?.authenticityNotes?.length ? research.authenticityNotes : undefined,
    suggestedAngles: research?.suggestedAngles?.length ? research.suggestedAngles : undefined,
    imageSource: 'none',
    characterDraft: generated.characterDraft,
    codexDraft: generated.codexDraft,
    createdAt: new Date().toISOString(),
  };
}
