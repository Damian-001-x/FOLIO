export type ThemeMode = 'light' | 'dark';

export type NavModule =
  | 'dashboard'
  | 'portfolio'
  | 'library'
  | 'manuscript'
  | 'architect'
  | 'characters'
  | 'codex'
  | 'outsource'
  | 'proofread'
  | 'narrative-lab'
  | 'ai-studio'
  | 'ai-author'
  | 'team'
  | 'pipeline'
  | 'galley'
  | 'publishing'
  | 'admin'
  | 'settings';

export type TeamRole =
  | 'author'
  | 'dev_editor'
  | 'line_editor'
  | 'copyeditor'
  | 'proofreader'
  | 'art_director'
  | 'typesetter'
  | 'publisher';

export interface TeamMember {
  id: string;
  name: string;
  initials: string;
  role: TeamRole;
  roleLabel: string;
  email: string;
  color: string;
  permissions: string[];
  status: 'online' | 'reviewing' | 'offline';
  bio: string;
}

export type ChapterStatus =
  | 'concept'
  | 'outline'
  | 'drafting'
  | 'first_draft'
  | 'dev_edit'
  | 'revision'
  | 'line_edit'
  | 'copyedit'
  | 'proofread'
  | 'typeset'
  | 'ready'
  | 'published';

export interface Snapshot {
  id: string;
  timestamp: string;
  label: string;
  authorId: string;
  content: string;
  wordCount: number;
}

export interface EditorialComment {
  id: string;
  chapterId: string;
  authorId: string;
  excerpt: string;
  body: string;
  category: 'developmental' | 'line' | 'copyedit' | 'proofread' | 'continuity' | 'art';
  severity: 'info' | 'suggestion' | 'warning' | 'blocker';
  status: 'open' | 'resolved';
  createdAt: string;
  replies: Array<{ id: string; authorId: string; body: string; createdAt: string }>;
}

export interface TrackedSuggestion {
  id: string;
  chapterId: string;
  authorId: string;
  originalText: string;
  suggestedText: string;
  rationale: string;
  category: 'line' | 'copyedit' | 'proofread' | 'ai';
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface Scene {
  id: string;
  title: string;
  summary: string;
  content: string;
  status: ChapterStatus;
  povCharacterId?: string;
  settingId?: string;
  timelineLabel?: string;
  targetWords: number;
  labelColor: string;
  tensionScore: number; // 1–10
  notes: string;
  characterIds: string[];
  codexIds: string[];
  updatedAt: string;
}

export interface Chapter {
  id: string;
  partTitle: string;
  number: number;
  title: string;
  subtitle?: string;
  povCharacterId?: string;
  settingId?: string;
  timelineLabel: string;
  targetWords: number;
  status: ChapterStatus;
  tensionScore: number; // 1–10 for pacing curve
  synopsis: string;
  notes: string;
  content: string;
  scenes?: Scene[];
  labelColor?: string;
  characterIds: string[];
  codexIds: string[];
  snapshots: Snapshot[];
  updatedAt: string;
  assigneeId?: string;
}

export type StoryFramework = 'save_the_cat' | 'three_act' | 'heros_journey' | 'seven_point';

export interface StoryBeat {
  id: string;
  framework: StoryFramework;
  order: number;
  act: string;
  label: string;
  targetPercent: number;
  description: string;
  linkedChapterId?: string;
  completed: boolean;
}

export interface PlotTimelineEvent {
  id: string;
  threadId: string;
  chapterId: string;
  title: string;
  description: string;
  color?: string;
  characterIds: string[];
  order: number;
}

export interface PlotThread {
  id: string;
  name: string;
  color: string;
  type: 'main' | 'subplot' | 'character' | 'mystery' | 'theme';
  description: string;
  cells: Record<string, string>; // chapterId -> cell note
}

export interface VisualReference {
  id: string;
  label: string;
  caption: string;
  category: 'costume' | 'prop' | 'expression' | 'lighting' | 'environment';
  paletteHex: string;
  imageUrl?: string;
}

export interface Character {
  id: string;
  name: string;
  aliases: string[];
  role: 'protagonist' | 'antagonist' | 'mentor' | 'ally' | 'foil' | 'supporting';
  tagline: string;
  age: string;
  occupation: string;
  origin: string;
  status: 'alive' | 'deceased' | 'unknown' | 'transformed';
  portraitUrl: string;
  referencePhotoUrl?: string;
  portraitGallery?: Array<{
    id: string;
    url: string;
    style: string;
    provider: string;
    prompt: string;
    createdAt: string;
  }>;
  personalityTraits?: string[];
  flaws?: string[];
  virtues?: string[];
  accentColor: string;
  palette: string[]; // 5 hex swatches for Visual Dossier
  visualSpecs: {
    heightBuild: string;
    hair: string;
    eyes: string;
    distinguishingMarks: string;
    wardrobeSignature: string;
    silhouetteNotes: string;
    artStylePrompt: string;
    aiImagePrompt: string;
  };
  visualReferences: VisualReference[];
  psychology: {
    archetype: string;
    mbti: string;
    enneagram: string;
    coreDesire: string;
    coreFear: string;
    ghostWound: string;
    misbeliefLie: string;
    truthNeeded: string;
    arcType: 'positive' | 'negative' | 'flat';
    arcSummary: string;
    moralAlignment: string;
  };
  voice: {
    speechPattern: string;
    vocabularyLevel: string;
    verbalTics: string;
    sampleLine: string;
  };
  relationships: Array<{
    targetId: string;
    label: string;
    dynamic: 'ally' | 'rival' | 'romantic' | 'mentor' | 'enemy' | 'family' | 'complex';
    intensity: number; // 1–5
    notes: string;
  }>;
  bio: string;
  notes: string;
}

export type CodexCategory =
  | 'location'
  | 'faction'
  | 'system'
  | 'artifact'
  | 'culture'
  | 'history'
  | 'glossary';

export interface CodexEntry {
  id: string;
  name: string;
  category: CodexCategory;
  summary: string;
  details: string;
  tags: string[];
  relatedIds: string[];
  pronunciation?: string;
  era?: string;
  color: string;
  spellcheckSafe: boolean;
  imageUrl?: string;
  researchNotes?: string;
  sourceUrl?: string;
}

export type OutsourcedKind = 'character' | 'lore' | 'location';

export interface OutsourceReference {
  title: string;
  url: string;
  extract: string;
  /** Where the reference came from: encyclopedia or fan wiki. */
  source?: 'wikipedia' | 'fandom';
  /** Human label for the source wiki, e.g. "Witcher Wiki". */
  sourceLabel?: string;
}

export interface OutsourcedItem {
  id: string;
  kind: OutsourcedKind;
  plotPoint: string;
  name: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  isGlobal: boolean;
  references: OutsourceReference[];
  /** Research agent synthesis grounded in the references. */
  researchBrief?: string;
  keyFacts?: Array<{ fact: string; sourceUrl?: string }>;
  authenticityNotes?: string[];
  suggestedAngles?: string[];
  imageUrl?: string;
  imageSource?: 'ai' | 'upload' | 'none';
  characterDraft?: Character;
  codexDraft?: Omit<CodexEntry, 'id'>;
  createdAt: string;
}

export interface PipelineTask {
  id: string;
  title: string;
  description: string;
  stage: ChapterStatus;
  priority: 'urgent' | 'high' | 'medium' | 'low';
  assigneeId: string;
  chapterId?: string;
  dueDate: string;
  tags: string[];
  linearIssueKey?: string;
}

export interface ArcReviewer {
  id: string;
  name: string;
  platform: 'NetGalley' | 'Bookstagram' | 'BookTok' | 'Editorial' | 'Trade Press' | 'Newsletter';
  email: string;
  status: 'invited' | 'sent' | 'reading' | 'reviewed' | 'declined';
  rating?: number;
  pullQuote?: string;
}

export interface PublishingChecklistItem {
  id: string;
  phase: 'Editorial' | 'Production' | 'Distribution' | 'Marketing';
  label: string;
  done: boolean;
  ownerRole: TeamRole;
}

export interface PublishingMetadata {
  title: string;
  subtitle: string;
  seriesName: string;
  seriesVolume: string;
  authorName: string;
  imprint: string;
  coverUrl: string;
  coverThemeColor: string;
  isbn13: string;
  isbn10: string;
  asin: string;
  lccn: string;
  bisacCodes: string[];
  keywords: string[];
  language: string;
  targetAudience: string;
  compTitles: string[];
  edition: string;
  copyrightYear: number;
  pubDate: string;
  rightsTerritory: string;
  logline: string;
  backCoverBlurb: string;
  authorBio: string;
  queryLetter: string;
  dedication: string;
  epigraph: string;
  acknowledgments: string;
  trimSize: '5x8' | '5.5x8.5' | '6x9' | 'a5' | 'hardcover_6x9';
  interiorFont: 'eb_garamond' | 'newsreader' | 'lora' | 'georgia';
  interiorFontSize: number;
  lineHeight: number;
  dropCaps: boolean;
  runningHeaders: boolean;
  ornamentalBreaks: boolean;
  paperStock: 'cream' | 'white' | 'groundwood';
  listPricePrint: number;
  listPriceEbook: number;
  listPriceAudio: number;
  projectedPrintUnits: number;
  projectedEbookUnits: number;
  projectedAudioUnits: number;
  advanceAmount: number;
  royaltyRatePrint: number;
  royaltyRateEbook: number;
  royaltyRateAudio: number;
  arcReviewers: ArcReviewer[];
  checklist: PublishingChecklistItem[];
}

export interface ProofreadIssue {
  id: string;
  chapterId: string;
  chapterTitle: string;
  type:
    | 'passive_voice'
    | 'adverb'
    | 'filter_word'
    | 'echo'
    | 'long_sentence'
    | 'spelling_variant'
    | 'typography'
    | 'cliche'
    | 'pov_shift'
    | 'double_word';
  severity: 'error' | 'warning' | 'style';
  matchText: string;
  replacement?: string;
  context: string;
  message: string;
  index: number;
}

export type AIProvider = 'offline_smart' | 'openai' | 'anthropic' | 'gemini' | 'ollama';

export type AIPersonaRole =
  | 'coauthor'
  | 'dev_editor'
  | 'line_editor'
  | 'dialogue_coach'
  | 'continuity'
  | 'art_director'
  | 'researcher'
  | 'publicist';

export interface AIRunRecord {
  id: string;
  timestamp: string;
  provider: AIProvider;
  model: string;
  role: AIPersonaRole;
  chapterId?: string;
  prompt: string;
  output: string;
  applied: boolean;
}

export interface AIProviderSettings {
  activeProvider: AIProvider;
  dossierProvider?: AIProvider;
  imageProvider?: 'openai' | 'gemini' | 'prompt_only';
  /** When on, plot point outsourcing (research + generation) runs on Gemini. */
  outsourceUseGemini?: boolean;
  openaiKey: string;
  openaiModel: string;
  openaiDossierModel?: string;
  openaiImageModel: string;
  anthropicKey: string;
  anthropicModel: string;
  geminiKey: string;
  geminiModel: string;
  geminiImageModel?: string;
  ollamaUrl: string;
  ollamaModel: string;
  roleRouting: Record<AIPersonaRole, AIProvider>;
  temperature: number;
}

export interface EcosystemSettings {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseConnected: boolean;
  googleDriveFolderId: string;
  googleDriveConnected: boolean;
  linearApiKey: string;
  linearTeamKey: string;
  linearConnected: boolean;
  vercelDeployUrl: string;
  lastCloudSync?: string;
}

export interface EditorPreferences {
  fontFamily: 'newsreader' | 'eb_garamond' | 'lora' | 'inter' | 'mono';
  fontSize: number;
  lineHeight: number;
  measureWidth: 'narrow' | 'medium' | 'wide';
  typewriterMode: boolean;
  spellcheckHighlight: boolean;
  mentionHighlight: boolean;
  dailyWordGoal: number;
  wordsWrittenToday: number;
  sessionTargetWords?: number;
  sessionStartedWords?: number;
  sessionStartedAt?: string;
}

export interface WordVelocityPoint {
  date: string;
  words: number;
  goal: number;
}

export interface WritingActivityDay {
  wordsAdded: number;
  wordsRemoved: number;
  edits: number;
}

export interface AIAuthorReviewItem {
  id: string;
  kind: 'outline' | 'chapter_draft';
  status: 'pending' | 'approved' | 'rejected';
  title: string;
  summary: string;
  createdAt: string;
  reviewedAt?: string;
  provider?: string;
  model?: string;
  aiRunId?: string;
  outlineMode?: 'start' | 'fill' | 'continue';
  proposedChapters?: Array<{
    number: number;
    title: string;
    synopsis: string;
    timelineLabel?: string;
    targetWords?: number;
    tensionScore?: number;
  }>;
  chapterId?: string;
  chapterNumber?: number;
  baseContentHash?: string;
  draftText?: string;
}

export interface BookProject {
  id: string;
  title: string;
  subtitle: string;
  genre: string;
  targetTotalWords: number;
  portfolioStatus?: 'concept' | 'drafting' | 'revising' | 'on_submission' | 'published' | 'archived';
  portfolioThemes?: string[];
  coverStyle?: 'photo_overlay' | 'minimal_typographic' | 'classic_band' | 'split_arch';
  pitchDeckNote?: string;
  createdAt: string;
  updatedAt: string;
  chapters: Chapter[];
  /** AI Author plans and prose stay out of the manuscript until explicitly approved. */
  aiAuthorReviewItems?: AIAuthorReviewItem[];
  characters: Character[];
  codex: CodexEntry[];
  storyBeats: StoryBeat[];
  plotThreads: PlotThread[];
  timelineEvents?: PlotTimelineEvent[];
  comments: EditorialComment[];
  suggestions: TrackedSuggestion[];
  pipelineTasks: PipelineTask[];
  team: TeamMember[];
  metadata: PublishingMetadata;
  velocity: WordVelocityPoint[];
  aiHistory: AIRunRecord[];
  activeFramework: StoryFramework;
  /** Global books are internet-referenced: outsourced plot points are grounded in live web sources. */
  isGlobal?: boolean;
  outsourcedItems?: OutsourcedItem[];
}

export interface AppState {
  theme: ThemeMode;
  activeNav: NavModule;
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  focusMode: boolean;
  activeRole: TeamRole;
  books: BookProject[];
  /** Cloud-sync tombstones prevent an offline device from resurrecting a deleted portfolio. */
  deletedBookTombstones: Record<string, string>;
  activeBookId: string;
  activeChapterId: string;
  activeSceneId?: string;
  activeCharacterId: string;
  activeCodexId: string;
  lastSavedAt: string;
  ignoredProofIssueIds: string[];
  aiSettings: AIProviderSettings;
  ecosystem: EcosystemSettings;
  editorPrefs: EditorPreferences;
  writingActivity: Record<string, WritingActivityDay>;
  toastQueue: Array<{ id: string; message: string; tone: 'success' | 'info' | 'warning' | 'error' }>;
}
