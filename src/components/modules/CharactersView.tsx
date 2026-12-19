import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Trash2,
  Download,
  Palette,
  Upload,
  Sparkles,
  Copy,
  Brain,
  Mic,
  Network,
  UserCircle2,
  Check,
  Wand2,
  ImagePlus,
  X,
  ArrowLeftRight,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useAuthStore, useIsVerifiedAdmin } from '../../store/useAuthStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { AIProvider, Character } from '../../types';
import { exportCharacterDossierHtml } from '../../lib/export/exporters';
import { analyzePhotoOnCanvas, compressUploadedImage, PhotoAnalysis } from '../../lib/colorExtract';
import { designDossierFromPhoto, generatePortraitFromPhoto, PORTRAIT_STYLES } from '../../lib/ai/characterStudio';
import { stageAIAuthorContext } from '../../lib/ai/authorContext';
import { getActiveImageModel, IMAGE_MODELS, VISION_MODEL_OPTIONS } from '../../lib/ai/modelCatalog';
import { RelationshipWeb } from '../studio/RelationshipWeb';
import { Badge, Button, Modal, Panel, SectionEyebrow } from '../ui/Primitives';
import { LiquidHeartButton, VelocityTiltCard } from '../ui/TactileMotion';

type CharTab = 'visual' | 'profile' | 'voice' | 'graph';

const DOSSIER_PROVIDERS: Array<{ id: AIProvider; label: string; tag: string }> = [
  { id: 'openai', label: 'OpenAI · gpt-4o', tag: 'Primary' },
  { id: 'anthropic', label: 'Claude Vision', tag: 'Toggle' },
  { id: 'gemini', label: 'Gemini Vision', tag: 'Toggle' },
  { id: 'ollama', label: 'Ollama Local', tag: 'Private' },
  { id: 'offline_smart', label: 'Local Canvas', tag: 'Instant' },
];

export const CharactersView: React.FC = () => {
  const book = useActiveBook();
  const isVerifiedAdmin = useIsVerifiedAdmin();
  const enabledImageModels = useAuthStore((s) => s.systemConfig.enabled_image_models);
  const visibleImageModels = isVerifiedAdmin
    ? IMAGE_MODELS
    : IMAGE_MODELS.filter((im) => enabledImageModels.includes(im.model));
  const activeCharacterId = useAppStore((s) => s.activeCharacterId);
  const selectCharacter = useAppStore((s) => s.selectCharacter);
  const createCharacter = useAppStore((s) => s.createCharacter);
  const updateCharacter = useAppStore((s) => s.updateCharacter);
  const deleteCharacter = useAppStore((s) => s.deleteCharacter);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const updateAISettings = useAppStore((s) => s.updateAISettings);
  const pushToast = useAppStore((s) => s.pushToast);

  const [tab, setTab] = useState<CharTab>('visual');
  const [newName, setNewName] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [photoAnalysis, setPhotoAnalysis] = useState<PhotoAnalysis | null>(null);
  const [photoHint, setPhotoHint] = useState('');
  const [selectedStyleId, setSelectedStyleId] = useState<string>(PORTRAIT_STYLES[0].id);
  const [showingReference, setShowingReference] = useState(false);
  const [designingDossier, setDesigningDossier] = useState(false);
  const [generatingImg, setGeneratingImg] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editInstructions, setEditInstructions] = useState('');
  const [askBeforeRender, setAskBeforeRender] = useState(true);
  const [lastAtelierNote, setLastAtelierNote] = useState<string>('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Add chips state
  const [traitDraft, setTraitDraft] = useState('');
  const [flawDraft, setFlawDraft] = useState('');
  const [virtueDraft, setVirtueDraft] = useState('');

  // Moodboard adders
  const [refLabel, setRefLabel] = useState('');
  const [refCaption, setRefCaption] = useState('');
  const [refCat, setRefCat] = useState<'costume' | 'prop' | 'expression' | 'lighting' | 'environment'>('costume');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const heartedIds = useStudioToolsStore((s) => s.heartedIds);
  const toggleHeart = useStudioToolsStore((s) => s.toggleHeart);
  const char = book.characters.find((c) => c.id === activeCharacterId) || book.characters[0];
  const dossierProvider = aiSettings.dossierProvider || 'openai';
  const activeStyle = PORTRAIT_STYLES.find((s) => s.id === selectedStyleId) || PORTRAIT_STYLES[0];
  const activeImageModel = getActiveImageModel(
    aiSettings.imageProvider,
    aiSettings.openaiImageModel,
    aiSettings.geminiImageModel
  );
  const visionModels = dossierProvider !== 'offline_smart' ? VISION_MODEL_OPTIONS[dossierProvider] : [];
  const currentDossierModel =
    dossierProvider === 'openai'
      ? aiSettings.openaiDossierModel || 'gpt-4o'
      : dossierProvider === 'anthropic'
      ? aiSettings.anthropicModel || 'claude-3-5-sonnet-latest'
      : dossierProvider === 'gemini'
      ? aiSettings.geminiModel || 'gemini-3.5-flash-lite'
      : dossierProvider === 'ollama'
      ? aiSettings.ollamaModel || 'llava'
      : 'local-canvas';

  const setDossierModel = (nextModel: string) => {
    if (dossierProvider === 'openai') updateAISettings({ openaiDossierModel: nextModel });
    else if (dossierProvider === 'anthropic') updateAISettings({ anthropicModel: nextModel });
    else if (dossierProvider === 'gemini') updateAISettings({ geminiModel: nextModel });
    else if (dossierProvider === 'ollama') updateAISettings({ ollamaModel: nextModel });
  };

  const selectImageModel = (provider: 'openai' | 'gemini' | 'prompt_only', model: string) => {
    if (provider === 'openai') updateAISettings({ imageProvider: 'openai', openaiImageModel: model });
    else if (provider === 'gemini') updateAISettings({ imageProvider: 'gemini', geminiImageModel: model });
    else updateAISettings({ imageProvider: 'prompt_only' });
  };

  const ingestPhotoFile = async (file: File) => {
    if (!char || !file.type.startsWith('image/')) {
      pushToast('Please drop or select an image file (JPG, PNG, WebP).', 'warning');
      return;
    }
    try {
      const compressed = await compressUploadedImage(file, 920, 0.84);
      const analysis = await analyzePhotoOnCanvas(compressed);
      setPhotoAnalysis(analysis);
      setShowingReference(true);
      updateCharacter(char.id, {
        referencePhotoUrl: compressed,
        portraitUrl: char.portraitUrl || compressed,
        palette: analysis.palette,
      });
      setLastAtelierNote(
        `Photo ingested! Extracted 5 dominant swatches & lighting mood: "${analysis.lightingMood}". Click Design Dossier or Generate Portrait below.`
      );
      pushToast('Reference photo analyzed — palette extracted live!', 'success');
    } catch (e) {
      pushToast(`Could not process photo: ${e instanceof Error ? e.message : 'Error'}`, 'error');
    }
  };

  const handleDesignDossier = async () => {
    if (!char) return;
    const sourcePhoto = char.referencePhotoUrl || char.portraitUrl;
    if (!sourcePhoto) {
      pushToast('Upload a reference photo first so the system can design the dossier from it.', 'warning');
      return;
    }
    setDesigningDossier(true);
    setLastAtelierNote('');
    const analysis = photoAnalysis || (await analyzePhotoOnCanvas(sourcePhoto).catch(() => undefined));
    if (analysis) setPhotoAnalysis(analysis);

    const draft = await designDossierFromPhoto({
      char,
      photoDataUrl: sourcePhoto,
      hint: photoHint,
      genre: book.genre,
      bookTitle: book.title,
      stylePrompt: activeStyle.prompt,
      provider: dossierProvider,
      settings: aiSettings,
      photoAnalysis: analysis,
    });

    updateCharacter(char.id, {
      tagline: draft.tagline || char.tagline,
      age: draft.age || char.age,
      occupation: draft.occupation || char.occupation,
      palette: draft.palette || char.palette,
      bio: draft.bio || char.bio,
      personalityTraits: draft.personalityTraits || char.personalityTraits,
      flaws: draft.flaws || char.flaws,
      virtues: draft.virtues || char.virtues,
      visualSpecs: { ...char.visualSpecs, ...draft.visualSpecs },
      psychology: { ...char.psychology, ...draft.psychology },
      voice: { ...char.voice, ...draft.voice },
    });

    setDesigningDossier(false);
    setLastAtelierNote(
      draft.isLiveApi
        ? `✨ Full dossier designed live via ${draft.modelUsed} (${draft.providerUsed})!`
        : draft.note || 'Updated dossier from photo histogram & context.'
    );
    pushToast(
      draft.isLiveApi ? `Dossier designed by ${draft.modelUsed}!` : 'Offline dossier scaffold applied from photo palette.',
      draft.isLiveApi ? 'success' : 'info'
    );
  };

  const runPortraitRender = async (customEdits?: string) => {
    if (!char) return;
    setEditModalOpen(false);
    setGeneratingImg(true);
    setLastAtelierNote('');
    const trimmedEdits = customEdits?.trim() || '';
    const res = await generatePortraitFromPhoto({
      prompt: char.visualSpecs.aiImagePrompt,
      editInstructions: trimmedEdits || undefined,
      referencePhotoUrl: char.referencePhotoUrl,
      stylePrompt: activeStyle.prompt,
      settings: aiSettings,
      imageProviderOverride: activeImageModel.provider,
      imageModelOverride: activeImageModel.model,
    });
    setGeneratingImg(false);
    if (res.copiedPrompt) {
      setLastAtelierNote(res.error || 'Prompt copied to clipboard.');
      pushToast('Copied full art-direction + edit prompt!', 'success');
      return;
    }
    if (res.url) {
      const nextGallery = [
        {
          id: `pg-${Date.now()}`,
          url: res.url,
          style: activeStyle.label,
          provider: res.modelUsed || 'gpt-image-1',
          prompt: trimmedEdits
            ? `[Edits: ${trimmedEdits}] ${char.visualSpecs.aiImagePrompt}`
            : char.visualSpecs.aiImagePrompt,
          createdAt: new Date().toISOString(),
        },
        ...(char.portraitGallery || []),
      ].slice(0, 8);
      updateCharacter(char.id, { portraitUrl: res.url, portraitGallery: nextGallery });
      setShowingReference(false);
      setLastAtelierNote(
        trimmedEdits
          ? `✨ Portrait rendered with your exact edits via OpenAI ${res.modelUsed || 'gpt-image-1'} (${activeStyle.label})!`
          : `✨ Portrait rendered live via OpenAI ${res.modelUsed || 'gpt-image-1'} (${activeStyle.label})!`
      );
      pushToast(
        trimmedEdits ? 'Rendered portrait with custom edits!' : 'Generated live AI portrait from reference!',
        'success'
      );
    } else {
      setLastAtelierNote(res.error || 'Could not generate portrait.');
      pushToast(res.error?.includes('HTTP 429') ? 'OpenAI billing credits exhausted.' : 'Could not render portrait — see Atelier note.', 'warning');
    }
  };

  const handleGeneratePortrait = () => {
    if (!char) return;
    if (askBeforeRender) {
      setEditModalOpen(true);
    } else {
      runPortraitRender(editInstructions);
    }
  };

  const updateNested = <K extends 'visualSpecs' | 'psychology' | 'voice'>(
    group: K,
    field: keyof Character[K],
    value: string
  ) => {
    if (!char) return;
    updateCharacter(char.id, { [group]: { ...char[group], [field]: value } } as any);
  };

  const addChip = (field: 'personalityTraits' | 'flaws' | 'virtues', raw: string, reset: (v: string) => void) => {
    if (!char || !raw.trim()) return;
    const current = char[field] || [];
    updateCharacter(char.id, { [field]: [...current, raw.trim()] } as any);
    reset('');
  };

  const removeChip = (field: 'personalityTraits' | 'flaws' | 'virtues', idx: number) => {
    if (!char) return;
    const current = char[field] || [];
    updateCharacter(char.id, { [field]: current.filter((_, i) => i !== idx) } as any);
  };

  const activePlateUrl = showingReference && char?.referencePhotoUrl ? char.referencePhotoUrl : char?.portraitUrl;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden bg-canvas">
      {/* Left Cast Gallery */}
      <aside className="w-72 shrink-0 border-r border-line bg-elevated flex flex-col">
        <div className="p-3.5 border-b border-line space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionEyebrow>Cast Bible ({book.characters.length})</SectionEyebrow>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" onClick={() => {
                stageAIAuthorContext(book.id, 'Focus on the Cast Bible only. Suggest useful character additions or targeted edits to existing dossiers, preserving established arcs, relationships, and facts. Avoid duplicates and keep every proposal reviewable; do not change anything directly.');
                setActiveNav('ai-author');
              }} title="Ask AI Author for reviewable character proposals">
                <Sparkles className="h-3 w-3" /> AI Author
              </Button>
              <button
                type="button"
                onClick={() => useStudioToolsStore.getState().openImportModal('characters')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-line bg-surface text-ink-secondary text-[10.5px] font-medium hover:text-accent hover:border-accent/40 transition-colors"
                title="Import characters from CSV or JSON"
              >
                <Upload className="w-3 h-3" /> Import
              </button>
            </div>
          </div>
          <div className="flex gap-1.5">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newName.trim()) {
                  createCharacter(newName);
                  setNewName('');
                }
              }}
              placeholder="New character name…"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
            />
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                if (!newName.trim()) return;
                createCharacter(newName);
                setNewName('');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {book.characters.map((c) => {
            const active = c.id === char?.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  selectCharacter(c.id);
                  setShowingReference(false);
                  setPhotoAnalysis(null);
                  setLastAtelierNote('');
                }}
                className={`tactile-card w-full flex items-center gap-3 p-2 rounded-xl border text-left ${
                  active ? 'bg-surface border-accent/45 shadow-sm' : 'border-transparent hover:bg-subtle/70'
                }`}
              >
                <div className="w-11 h-14 rounded-lg overflow-hidden border border-line bg-subtle shrink-0">
                  {c.portraitUrl ? (
                    <img src={c.portraitUrl} alt={c.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-display text-lg text-ink-muted">
                      {c.name[0]}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-ink truncate">{c.name}</div>
                  <div className="text-[10px] capitalize text-accent font-medium mt-0.5">{c.role}</div>
                  <div className="flex gap-1 mt-1.5">
                    {c.palette.slice(0, 5).map((hex, i) => (
                      <span key={i} className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Dossier Area */}
      {!char ? (
        <div className="flex-1 flex items-center justify-center text-sm text-ink-muted">
          Create your first character to open their visual & psychological dossier.
        </div>
      ) : (
        <main className="flex-1 overflow-y-auto p-5 lg:p-8 space-y-6 animate-fade-in">
          {/* Header Hero */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-5">
              <VelocityTiltCard maxTilt={6} className="w-20 h-24 shrink-0">
                <div className="w-20 h-24 rounded-2xl overflow-hidden border-2 border-line shadow-sheet bg-subtle">
                  {char.portraitUrl ? (
                    <img src={char.portraitUrl} alt={char.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-display text-3xl text-ink-muted">{char.name[0]}</div>
                  )}
                </div>
              </VelocityTiltCard>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <Badge variant="accent" className="capitalize">{char.role}</Badge>
                  <Badge variant="outline" className="capitalize">{char.status}</Badge>
                  {char.psychology.mbti && <Badge variant="brass">{char.psychology.mbti}</Badge>}
                  {char.referencePhotoUrl && <Badge variant="sage">Ref Photo Linked</Badge>}
                  <LiquidHeartButton
                    active={heartedIds.includes(`char:${char.id}`)}
                    onToggle={() => toggleHeart(`char:${char.id}`)}
                    size="sm"
                    label={heartedIds.includes(`char:${char.id}`) ? 'Favorite' : undefined}
                  />
                </div>
                <input
                  value={char.name}
                  onChange={(e) => updateCharacter(char.id, { name: e.target.value })}
                  className="font-display text-4xl font-semibold text-ink bg-transparent outline-none leading-tight"
                />
                <input
                  value={char.tagline}
                  onChange={(e) => updateCharacter(char.id, { tagline: e.target.value })}
                  className="block w-full font-serif italic text-sm text-ink-secondary bg-transparent outline-none mt-0.5"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportCharacterDossierHtml(char, book.title);
                  pushToast(`Exported HTML dossier for ${char.name}.`, 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" /> Export Dossier
              </Button>
              <Button variant="danger" size="sm" onClick={() => deleteCharacter(char.id)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Animated Sub-tabs */}
          <div className="flex flex-wrap gap-1 p-1 bg-subtle rounded-xl border border-line w-fit">
            {[
              { id: 'visual' as const, label: 'Photo Atelier & Visuals', icon: Palette },
              { id: 'profile' as const, label: 'Traits, Flaws & Backstory', icon: Brain },
              { id: 'voice' as const, label: 'Voice & Dialogue', icon: Mic },
              { id: 'graph' as const, label: 'Relationship Web', icon: Network },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`relative flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                    active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="char-tab-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      className="absolute inset-0 bg-surface rounded-lg shadow-sm border border-line"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* PHOTO ATELIER & VISUAL DESIGN STUDIO */}
          {tab === 'visual' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Left: Interactive Portrait Plate + Dropzone + Gallery */}
              <Panel className="xl:col-span-5 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <SectionEyebrow>Master Character Plate</SectionEyebrow>
                  {char.referencePhotoUrl && (
                    <button
                      onClick={() => setShowingReference((v) => !v)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-line text-[10px] font-medium text-ink hover:border-accent transition-colors"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      {showingReference ? 'Showing Ref Photo' : 'Compare Ref Photo'}
                    </button>
                  )}
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) ingestPhotoFile(file);
                  }}
                  className={`aspect-[3/4] w-full rounded-2xl overflow-hidden border-2 border-dashed bg-subtle shadow-editorial relative transition-all ${
                    dragOver ? 'border-accent scale-[1.01] drop-target-active' : 'border-line'
                  }`}
                >
                  <AnimatePresence mode="wait">
                    {activePlateUrl ? (
                      <motion.img
                        key={activePlateUrl.slice(0, 40) + String(showingReference)}
                        initial={{ opacity: 0, scale: 1.03 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3 }}
                        src={activePlateUrl}
                        alt={char.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-ink-muted gap-2.5 p-6 text-center">
                        <UserCircle2 className="w-12 h-12 opacity-40" />
                        <span className="text-xs font-medium text-ink">Drag & drop a character photo here</span>
                        <span className="text-[11px]">Extract real color palettes, design a full literary dossier, or paint a stylized portrait with OpenAI.</span>
                      </div>
                    )}
                  </AnimatePresence>

                  {(designingDossier || generatingImg) && (
                    <div className="absolute inset-0 bg-canvas/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center">
                      <div className="w-10 h-10 rounded-full bg-accent text-accent-ink flex items-center justify-center animate-pulse-ring">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-semibold text-ink">
                        {generatingImg ? 'Painting portrait with OpenAI gpt-image-1…' : `Designing dossier via ${dossierProvider}…`}
                      </div>
                    </div>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) ingestPhotoFile(f);
                  }}
                />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" className="flex-1 min-w-[116px] justify-center" onClick={() => fileInputRef.current?.click()}>
                    <ImagePlus className="w-3.5 h-3.5 shrink-0" /> Upload Photo
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="flex-1 min-w-[136px] justify-center"
                    disabled={generatingImg}
                    onClick={handleGeneratePortrait}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{generatingImg ? 'Rendering…' : activeImageModel.provider === 'prompt_only' ? 'Copy Prompt' : `Render (${activeImageModel.shortLabel})`}</span>
                  </Button>
                </div>

                {/* Portrait History Gallery */}
                {(char.portraitGallery?.length || 0) > 0 && (
                  <div className="pt-2 border-t border-line">
                    <SectionEyebrow className="mb-2">Generated Plates ({char.portraitGallery!.length})</SectionEyebrow>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {char.portraitGallery!.map((g) => (
                        <button
                          key={g.id}
                          onClick={() => {
                            updateCharacter(char.id, { portraitUrl: g.url });
                            setShowingReference(false);
                          }}
                          className={`w-12 h-16 rounded-lg overflow-hidden border-2 shrink-0 transition-transform hover:scale-105 ${
                            char.portraitUrl === g.url && !showingReference ? 'border-accent' : 'border-line'
                          }`}
                          title={`${g.style} · ${g.provider}`}
                        >
                          <img src={g.url} alt={g.style} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Palette Swatches */}
                <div className="pt-3 border-t border-line">
                  <div className="flex items-center justify-between mb-2">
                    <SectionEyebrow>Extracted Color Palette</SectionEyebrow>
                    {photoAnalysis && <Badge variant="brass">{photoAnalysis.warmth}</Badge>}
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {char.palette.map((hex, idx) => (
                      <label key={idx} className="group cursor-pointer text-center">
                        <input
                          type="color"
                          value={hex}
                          onChange={(e) => {
                            const next = [...char.palette];
                            next[idx] = e.target.value;
                            updateCharacter(char.id, { palette: next });
                          }}
                          className="sr-only"
                        />
                        <div
                          className="w-full aspect-square rounded-xl border border-black/15 shadow-sm transition-transform group-hover:scale-105"
                          style={{ backgroundColor: hex }}
                        />
                        <div className="text-[9.5px] font-mono text-ink-muted mt-1 uppercase">{hex}</div>
                      </label>
                    ))}
                  </div>
                </div>
              </Panel>

              {/* Right: Photo-to-Dossier Engine + Specs + Moodboard */}
              <div className="xl:col-span-7 space-y-5">
                {/* NEW: Photo-to-Dossier AI Atelier Card */}
                <Panel className="p-5 space-y-4 border-accent/25 bg-gradient-to-br from-surface to-elevated">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <SectionEyebrow>Photo-to-Dossier & Image Engine</SectionEyebrow>
                        <Badge variant="accent">OpenAI Primary</Badge>
                      </div>
                      <h3 className="font-display text-2xl font-semibold text-ink mt-0.5">AI Character Atelier</h3>
                    </div>
                    <Badge variant="outline">Active: {activeImageModel.shortLabel}</Badge>
                  </div>

                  {/* Dossier Model Toggle Bar + Exact Model Dropdown */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Dossier Designer Model (Toggle Anytime)
                      </div>
                      {visionModels.length > 0 && (
                        <select
                          value={currentDossierModel}
                          onChange={(e) => setDossierModel(e.target.value)}
                          className="px-2 py-1 rounded-lg bg-canvas border border-line font-mono text-[10.5px] text-ink"
                          title="Choose exact vision/dossier model variant"
                        >
                          {visionModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label} — {m.note}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DOSSIER_PROVIDERS.map((p) => {
                        const active = dossierProvider === p.id;
                        return (
                          <button
                            key={p.id}
                            onClick={() => updateAISettings({ dossierProvider: p.id })}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-all flex items-center gap-1.5 ${
                              active
                                ? 'bg-accent text-accent-ink border-accent shadow-sm'
                                : 'bg-canvas border-line text-ink-secondary hover:border-line-strong hover:text-ink'
                            }`}
                          >
                            <span>{p.label}</span>
                            <span className={`text-[9px] px-1 rounded ${active ? 'bg-white/20' : 'bg-subtle text-ink-muted'}`}>
                              {p.tag}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Image Generator Model Toggle Bar */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Image Generator Model (Toggle Anytime)
                      </div>
                      <span className="text-[10px] text-ink-muted">
                        {activeImageModel.supportsEdit ? 'Supports photo editing' : activeImageModel.provider === 'prompt_only' ? 'Copies prompt locally' : 'Text-to-image only'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {IMAGE_MODELS.map((im) => {
                        const active = activeImageModel.provider === im.provider && activeImageModel.model === im.model;
                        return (
                          <button
                            key={`${im.provider}:${im.model}`}
                            onClick={() => selectImageModel(im.provider, im.model)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-all flex items-center gap-1.5 ${
                              active
                                ? 'bg-ink text-canvas border-ink shadow-sm'
                                : 'bg-canvas border-line text-ink-secondary hover:border-line-strong hover:text-ink'
                            }`}
                          >
                            <span>{im.shortLabel}</span>
                            <span className={`text-[9px] px-1 rounded ${active ? 'bg-white/20' : 'bg-subtle text-ink-muted'}`}>
                              {im.tag}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Style Preset Grid */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Portrait Art Style</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {PORTRAIT_STYLES.map((st) => (
                        <button
                          key={st.id}
                          onClick={() => setSelectedStyleId(st.id)}
                          className={`px-2.5 py-2 rounded-lg border text-left text-[11px] transition-all ${
                            selectedStyleId === st.id
                              ? 'border-accent bg-accent-soft text-accent font-semibold'
                              : 'border-line bg-canvas text-ink-secondary hover:border-line-strong'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <input
                      value={photoHint}
                      onChange={(e) => setPhotoHint(e.target.value)}
                      placeholder="Optional story hint (e.g. 'exiled naval cartographer, cynical, hides a burn scar on left wrist')…"
                      className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="primary" size="sm" disabled={designingDossier} onClick={handleDesignDossier}>
                        <Wand2 className="w-3.5 h-3.5" />
                        {designingDossier ? 'Designing Dossier…' : 'Design Dossier from Photo'}
                      </Button>
                      <Button variant="outline" size="sm" disabled={generatingImg} onClick={handleGeneratePortrait}>
                        <Upload className="w-3.5 h-3.5" />
                        {generatingImg ? 'Painting…' : 'Render Portrait from Photo'}
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10.5px] text-ink-muted">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={askBeforeRender}
                          onChange={(e) => setAskBeforeRender(e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        Ask what to edit before AI renders (or let me skip)
                      </label>
                      {editInstructions.trim() && (
                        <button
                          onClick={() => setEditModalOpen(true)}
                          className="text-accent hover:underline truncate max-w-[240px]"
                          title={editInstructions}
                        >
                          Edit note: “{editInstructions.trim()}”
                        </button>
                      )}
                    </div>
                  </div>

                  {lastAtelierNote && (
                    <div className="p-3 rounded-xl bg-subtle border border-line text-[11.5px] text-ink-secondary leading-relaxed animate-fade-in">
                      {lastAtelierNote}
                    </div>
                  )}
                </Panel>

                <Panel className="p-5 space-y-4">
                  <SectionEyebrow>Physical & Silhouette Specifications</SectionEyebrow>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {[
                      ['heightBuild', 'Height & Build'],
                      ['hair', 'Hair & Styling'],
                      ['eyes', 'Eyes & Gaze'],
                      ['distinguishingMarks', 'Scars / Marks / Tells'],
                      ['wardrobeSignature', 'Signature Wardrobe'],
                      ['silhouetteNotes', 'Silhouette / Illustrator Notes'],
                    ].map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">{label}</label>
                        <textarea
                          rows={2}
                          value={(char.visualSpecs as any)[key] || ''}
                          onChange={(e) => updateNested('visualSpecs', key as any, e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed"
                        />
                      </div>
                    ))}
                  </div>
                </Panel>

                <Panel className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <SectionEyebrow>Portrait Prompt Composer</SectionEyebrow>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${char.visualSpecs.aiImagePrompt}\nStyle: ${activeStyle.prompt}`);
                        setCopiedPrompt(true);
                        pushToast('Copied prompt + style preset to clipboard.', 'success');
                        setTimeout(() => setCopiedPrompt(false), 1800);
                      }}
                    >
                      {copiedPrompt ? <Check className="w-3.5 h-3.5 text-sage" /> : <Copy className="w-3.5 h-3.5" />} Copy Prompt
                    </Button>
                  </div>
                  <textarea
                    rows={3}
                    value={char.visualSpecs.aiImagePrompt}
                    onChange={(e) => updateNested('visualSpecs', 'aiImagePrompt', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-canvas border border-line font-mono text-xs text-ink leading-relaxed"
                  />
                </Panel>

                <Panel className="p-5 space-y-3">
                  <SectionEyebrow>Moodboard & Props ({char.visualReferences.length})</SectionEyebrow>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {char.visualReferences.map((ref) => (
                      <div key={ref.id} className="flex gap-3 p-3 rounded-xl bg-canvas border border-line">
                        <div className="w-9 h-9 rounded-lg shrink-0 border border-black/10" style={{ backgroundColor: ref.paletteHex }} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink truncate">{ref.label}</span>
                            <Badge variant="outline" className="capitalize">{ref.category}</Badge>
                          </div>
                          <p className="text-[11px] text-ink-muted mt-0.5 leading-snug">{ref.caption}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-line">
                    <input value={refLabel} onChange={(e) => setRefLabel(e.target.value)} placeholder="Reference…" className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                    <input value={refCaption} onChange={(e) => setRefCaption(e.target.value)} placeholder="Fabric / prop note…" className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                    <div className="flex gap-1.5">
                      <select value={refCat} onChange={(e) => setRefCat(e.target.value as any)} className="flex-1 px-2 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink">
                        <option value="costume">Costume</option>
                        <option value="prop">Prop</option>
                        <option value="lighting">Lighting</option>
                        <option value="expression">Expr.</option>
                        <option value="environment">Env.</option>
                      </select>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          if (!refLabel.trim()) return;
                          updateCharacter(char.id, {
                            visualReferences: [
                              ...char.visualReferences,
                              { id: `vr-${Date.now()}`, label: refLabel, caption: refCaption, category: refCat, paletteHex: char.palette[2] || '#a87528' },
                            ],
                          });
                          setRefLabel('');
                          setRefCaption('');
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </Panel>
              </div>
            </div>
          )}

          {/* PROFILE, TRAITS, FLAWS & BACKSTORY */}
          {tab === 'profile' && (
            <div className="space-y-6">
              {/* Interactive Trait / Flaw / Virtue Tag Banks */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { field: 'personalityTraits' as const, label: 'Personality Traits', tone: 'brass' as const, val: traitDraft, set: setTraitDraft, placeholder: 'Add trait (e.g. Stoic)…' },
                  { field: 'flaws' as const, label: 'Flaws & Blind Spots', tone: 'danger' as const, val: flawDraft, set: setFlawDraft, placeholder: 'Add flaw (e.g. Prideful)…' },
                  { field: 'virtues' as const, label: 'Strengths & Virtues', tone: 'sage' as const, val: virtueDraft, set: setVirtueDraft, placeholder: 'Add strength…' },
                ].map((bank) => (
                  <Panel key={bank.field} className="p-4 space-y-3">
                    <SectionEyebrow>{bank.label}</SectionEyebrow>
                    <div className="flex flex-wrap gap-1.5 min-h-[36px]">
                      {(char[bank.field] || []).map((item, idx) => (
                        <span key={idx} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                          bank.tone === 'danger'
                            ? 'bg-danger-soft text-danger border-danger/20'
                            : bank.tone === 'sage'
                            ? 'bg-sage-soft text-sage border-sage/20'
                            : 'bg-brass-soft text-brass border-brass/20'
                        }`}>
                          {item}
                          <button onClick={() => removeChip(bank.field, idx)} className="opacity-60 hover:opacity-100">
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        value={bank.val}
                        onChange={(e) => bank.set(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addChip(bank.field, bank.val, bank.set);
                        }}
                        placeholder={bank.placeholder}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
                      />
                      <Button size="sm" variant="outline" onClick={() => addChip(bank.field, bank.val, bank.set)}>
                        <Plus className="w-3 h-3" />
                      </Button>
                    </div>
                  </Panel>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Panel className="p-5 space-y-4">
                  <SectionEyebrow>Identity & Backstory</SectionEyebrow>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Role</label>
                      <select value={char.role} onChange={(e) => updateCharacter(char.id, { role: e.target.value as any })} className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink">
                        <option value="protagonist">Protagonist</option>
                        <option value="antagonist">Antagonist</option>
                        <option value="mentor">Mentor</option>
                        <option value="ally">Ally</option>
                        <option value="foil">Foil</option>
                        <option value="supporting">Supporting</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Age</label>
                      <input value={char.age} onChange={(e) => updateCharacter(char.id, { age: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Occupation</label>
                      <input value={char.occupation} onChange={(e) => updateCharacter(char.id, { occupation: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Origin / Homeland</label>
                      <input value={char.origin} onChange={(e) => updateCharacter(char.id, { origin: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">Backstory & Biography</label>
                    <textarea rows={6} value={char.bio} onChange={(e) => updateCharacter(char.id, { bio: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed" />
                  </div>
                </Panel>

                <Panel className="p-5 space-y-3.5">
                  <SectionEyebrow>Psychological Architecture & Arc</SectionEyebrow>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-ink-muted mb-1">MBTI</label>
                      <input value={char.psychology.mbti} onChange={(e) => updateNested('psychology', 'mbti', e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-ink-muted mb-1">Enneagram</label>
                      <input value={char.psychology.enneagram} onChange={(e) => updateNested('psychology', 'enneagram', e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink" />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-ink-muted mb-1">Arc Type</label>
                      <select value={char.psychology.arcType} onChange={(e) => updateNested('psychology', 'arcType', e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink">
                        <option value="positive">Positive</option>
                        <option value="negative">Negative</option>
                        <option value="flat">Flat</option>
                      </select>
                    </div>
                  </div>
                  {[
                    ['archetype', 'Archetype'],
                    ['coreDesire', 'Core Desire (Want)'],
                    ['coreFear', 'Core Fear'],
                    ['ghostWound', 'Ghost / Formative Wound'],
                    ['misbeliefLie', 'The Lie Believed'],
                    ['truthNeeded', 'The Truth Needed'],
                    ['arcSummary', 'Full Transformation Arc'],
                  ].map(([k, label]) => (
                    <div key={k}>
                      <label className="block text-[10px] font-semibold uppercase text-ink-muted mb-1">{label}</label>
                      <textarea rows={k === 'archetype' ? 1 : 2} value={(char.psychology as any)[k] || ''} onChange={(e) => updateNested('psychology', k as any, e.target.value)} className="w-full px-3 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink leading-relaxed" />
                    </div>
                  ))}
                </Panel>
              </div>
            </div>
          )}

          {/* VOICE & DIALOGUE */}
          {tab === 'voice' && (
            <Panel className="p-6 max-w-3xl space-y-5">
              <SectionEyebrow>Voice Fingerprint & Dialogue DNA</SectionEyebrow>
              <div className="p-5 rounded-2xl bg-subtle/70 border border-line">
                <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold mb-1.5">Signature Line</div>
                <textarea rows={2} value={char.voice.sampleLine} onChange={(e) => updateNested('voice', 'sampleLine', e.target.value)} className="w-full font-serif italic text-xl text-ink bg-transparent outline-none resize-none" />
              </div>
              <div className="space-y-4">
                {[
                  ['speechPattern', 'Speech Pattern & Rhythm'],
                  ['vocabularyLevel', 'Lexicon / Vocabulary Register'],
                  ['verbalTics', 'Verbal Tics & Physical Tells'],
                ].map(([k, label]) => (
                  <div key={k}>
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">{label}</label>
                    <textarea rows={2} value={(char.voice as any)[k] || ''} onChange={(e) => updateNested('voice', k as any, e.target.value)} className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed" />
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* INTERACTIVE RELATIONSHIP WEB */}
          {tab === 'graph' && (
            <RelationshipWeb
              book={book}
              activeChar={char}
              geminiModel={aiSettings.geminiModel}
              onSelectCharacter={selectCharacter}
              onUpdateCharacter={updateCharacter}
              onPushToast={pushToast}
            />
          )}
        </main>
      )}

      {/* Pre-Render Directed Image Edit Modal (or Skip) */}
      <Modal
        open={editModalOpen && Boolean(char)}
        onClose={() => setEditModalOpen(false)}
        title="What should AI edit in this image?"
        subtitle={`Optional instructions sent to ${activeImageModel.label} (${activeStyle.label}) — or skip to render as-is.`}
        maxWidth="max-w-xl"
      >
        {char && (
          <div className="space-y-4">
            <div className="flex items-start gap-3.5 p-3 rounded-xl bg-subtle/70 border border-line">
              <div className="w-16 h-20 rounded-lg overflow-hidden border border-line bg-canvas shrink-0">
                {(char.referencePhotoUrl || char.portraitUrl) ? (
                  <img
                    src={char.referencePhotoUrl || char.portraitUrl}
                    alt={char.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-display text-xl text-ink-muted">
                    {char.name[0]}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-ink">{char.name}</div>
                  <select
                    value={`${activeImageModel.provider}:${activeImageModel.model}`}
                    onChange={(e) => {
                      const [prov, mod] = e.target.value.split(':');
                      selectImageModel(prov as 'openai' | 'gemini' | 'prompt_only', mod);
                    }}
                    className="px-2 py-1 rounded-lg bg-canvas border border-line font-mono text-[10.5px] text-ink"
                    title="Switch image model before rendering"
                  >
                    {visibleImageModels.map((im) => (
                      <option key={`${im.provider}:${im.model}`} value={`${im.provider}:${im.model}`}>
                        {im.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-[11px] text-ink-muted">
                  Style preset: <span className="text-ink font-medium">{activeStyle.label}</span>
                  {char.referencePhotoUrl && activeImageModel.supportsEdit ? ' · Editing uploaded photo' : ' · Generating from dossier prompt'}
                </div>
                <div className="text-[10.5px] text-ink-muted leading-snug">
                  Leave blank or press <span className="font-semibold text-ink">Skip & Render As-Is</span> to apply only the base portrait prompt and art style.
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Exact Edit Instructions (optional)
                </label>
                {editInstructions.trim() && (
                  <button
                    onClick={() => setEditInstructions('')}
                    className="text-[10.5px] text-ink-muted hover:text-danger transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                autoFocus
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                placeholder="e.g. Keep her exact face, change jacket to dark navy wool trench coat, add faint scar on left eyebrow, switch lighting to rainy twilight harbor, remove background clutter…"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-line text-xs text-ink leading-relaxed focus:outline-none focus:border-accent"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Quick Edit Chips</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Rainy twilight lighting',
                  'Remove background clutter',
                  'Add subtle scar on cheek',
                  'Darker moody rim light',
                  'Formal evening wardrobe',
                  'Age 10 years older',
                  'Guarded, stoic expression',
                  'Warm golden-hour glow',
                ].map((chip) => (
                  <button
                    key={chip}
                    onClick={() =>
                      setEditInstructions((prev) => (prev.trim() ? `${prev.trim().replace(/\.$/, '')}; ${chip.toLowerCase()}.` : `${chip}.`))
                    }
                    className="px-2 py-1 rounded-full bg-canvas border border-line text-[10.5px] text-ink-secondary hover:border-accent hover:text-accent transition-colors"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line">
              <Button variant="ghost" size="sm" onClick={() => setEditModalOpen(false)}>
                Cancel
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => runPortraitRender('')}>
                  Skip & Render As-Is
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!editInstructions.trim()}
                  onClick={() => runPortraitRender(editInstructions)}
                >
                  <Sparkles className="w-3.5 h-3.5" /> Apply Edits & Render
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
