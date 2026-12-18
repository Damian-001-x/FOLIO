import { AIProvider } from '../../types';

export type ImageProviderId = 'openai' | 'gemini' | 'prompt_only';

export interface ModelOption {
  id: string;
  label: string;
  note: string;
}

export interface ImageModelOption {
  provider: ImageProviderId;
  model: string;
  label: string;
  shortLabel: string;
  tag: string;
  supportsEdit: boolean;
}

export const IMAGE_MODELS: ImageModelOption[] = [
  {
    provider: 'openai',
    model: 'gpt-image-1',
    label: 'OpenAI · gpt-image-1',
    shortLabel: 'gpt-image-1',
    tag: 'Primary',
    supportsEdit: true,
  },
  {
    provider: 'openai',
    model: 'gpt-image-1-mini',
    label: 'OpenAI · gpt-image-1-mini',
    shortLabel: 'gpt-image-1-mini',
    tag: 'Fast',
    supportsEdit: true,
  },
  {
    provider: 'openai',
    model: 'dall-e-3',
    label: 'OpenAI · DALL·E 3',
    shortLabel: 'dall-e-3',
    tag: 'Art',
    supportsEdit: false,
  },
  {
    provider: 'openai',
    model: 'dall-e-2',
    label: 'OpenAI · DALL·E 2',
    shortLabel: 'dall-e-2',
    tag: 'Edit',
    supportsEdit: true,
  },
  {
    provider: 'gemini',
    model: 'gemini-nano-banana-3',
    label: 'Google · Nano Banana 3',
    shortLabel: 'nano-banana-3',
    tag: 'Toggle',
    supportsEdit: true,
  },
  {
    provider: 'gemini',
    model: 'gemini-3.1-flash-lite-image',
    label: 'Google · Nano Banana 2 Lite',
    shortLabel: 'banana-2-lite',
    tag: 'Fast',
    supportsEdit: true,
  },
  {
    provider: 'gemini',
    model: 'gemini-3.1-flash-image',
    label: 'Google · Nano Banana 2',
    shortLabel: 'banana-2',
    tag: 'Multi-Ref',
    supportsEdit: true,
  },
  {
    provider: 'gemini',
    model: 'gemini-3-pro-image',
    label: 'Google · Nano Banana Pro',
    shortLabel: 'banana-pro',
    tag: 'Pro',
    supportsEdit: true,
  },
  {
    provider: 'prompt_only',
    model: 'prompt_only',
    label: 'Prompt Only (Copy)',
    shortLabel: 'Prompt Only',
    tag: 'Free',
    supportsEdit: false,
  },
];

export const VISION_MODEL_OPTIONS: Record<Exclude<AIProvider, 'offline_smart'>, ModelOption[]> = {
  openai: [
    { id: 'gpt-4o', label: 'gpt-4o', note: 'Balanced multimodal flagship' },
    { id: 'gpt-4.1', label: 'gpt-4.1', note: 'High precision reasoning & vision' },
    { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini', note: 'Fast & low cost' },
    { id: 'gpt-4o-mini', label: 'gpt-4o-mini', note: 'Lightweight & economical' },
  ],
  anthropic: [
    { id: 'claude-sonnet-4-20250514', label: 'claude-sonnet-4', note: 'Latest literary vision model' },
    { id: 'claude-3-7-sonnet-latest', label: 'claude-3.7-sonnet', note: 'Nuanced narrative analysis' },
    { id: 'claude-3-5-sonnet-latest', label: 'claude-3.5-sonnet', note: 'Classic editorial vision' },
  ],
  gemini: [
    { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite', note: 'Free Tier · live default (~500 RPD)' },
    { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite', note: 'Free Tier · fast backup (~500 RPD)' },
    { id: 'gemini-3.6-flash', label: 'gemini-3.6-flash', note: 'Free Tier · richer vision (~20 RPD)' },
    { id: 'gemini-3-flash-preview', label: 'gemini-3-flash-preview', note: 'Free Tier · Flash backup (~20 RPD)' },
    { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash', note: 'Free Tier · flagship flash (higher latency)' },
    { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen', note: 'Free Tier · heavy reasoning (busy spikes)' },
  ],
  ollama: [
    { id: 'llava', label: 'llava', note: 'Local private vision' },
    { id: 'llama3.2-vision', label: 'llama3.2-vision', note: 'Local Meta vision' },
    { id: 'qwen2.5vl', label: 'qwen2.5vl', note: 'High-detail local VL' },
  ],
};

export const TEXT_MODEL_OPTIONS: Record<Exclude<AIProvider, 'offline_smart'>, ModelOption[]> = {
  openai: [
    { id: 'gpt-4o-mini', label: 'gpt-4o-mini', note: 'Fast editorial passes' },
    { id: 'gpt-4o', label: 'gpt-4o', note: 'Flagship prose & critique' },
    { id: 'gpt-4.1', label: 'gpt-4.1', note: 'Long-context continuity' },
    { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini', note: 'Fast long-context' },
    { id: 'o4-mini', label: 'o4-mini', note: 'Deep plot & logic audits' },
  ],
  anthropic: [
    { id: 'claude-sonnet-4-20250514', label: 'claude-sonnet-4', note: 'Best-in-class prose voice' },
    { id: 'claude-3-7-sonnet-latest', label: 'claude-3.7-sonnet', note: 'Expressive literary style' },
    { id: 'claude-3-5-sonnet-latest', label: 'claude-3.5-sonnet', note: 'Sharp structural editing' },
    { id: 'claude-3-5-haiku-latest', label: 'claude-3.5-haiku', note: 'Fast copy passes' },
  ],
  gemini: [
    { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite', note: 'Free Tier · live default (~500 RPD)' },
    { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite', note: 'Free Tier · fast backup (~500 RPD)' },
    { id: 'gemini-3.6-flash', label: 'gemini-3.6-flash', note: 'Free Tier · stronger polish (~20 RPD)' },
    { id: 'gemini-3-flash-preview', label: 'gemini-3-flash-preview', note: 'Free Tier · Flash backup (~20 RPD)' },
    { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash', note: 'Free Tier · flagship flash (higher latency)' },
    { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen', note: 'Free Tier · heavy reasoning (busy spikes)' },
  ],
  ollama: [
    { id: 'llama3.2', label: 'llama3.2', note: 'Local private drafting' },
    { id: 'qwen2.5:14b', label: 'qwen2.5:14b', note: 'Strong local reasoning' },
    { id: 'mistral', label: 'mistral', note: 'Fast local prose' },
  ],
};

export function getActiveImageModel(imageProvider?: ImageProviderId, openaiImageModel?: string, geminiImageModel?: string): ImageModelOption {
  const provider = imageProvider || 'openai';
  if (provider === 'prompt_only') return IMAGE_MODELS[IMAGE_MODELS.length - 1];
  const targetModel = provider === 'gemini' ? geminiImageModel || 'gemini-nano-banana-3' : openaiImageModel || 'gpt-image-1';
  return IMAGE_MODELS.find((m) => m.provider === provider && m.model === targetModel) || IMAGE_MODELS[0];
}
