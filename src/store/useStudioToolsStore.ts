import { create } from 'zustand';
import type { ImportKind } from '../lib/import/importers';

export type PowerModalTab = 'search' | 'analytics' | 'continuity';
export type CompanionMode = 'muse' | 'coach' | 'line_polish' | 'worldbuilder' | 'publicist';
export type NarrativeLabTab =
  | 'canon'
  | 'chekhov'
  | 'voice'
  | 'beta'
  | 'pacing'
  | 'table-read'
  | 'branches'
  | 'submission';

interface OpenCompanionOpts {
  mode?: CompanionMode;
  prompt?: string;
}

export interface WritingSprint {
  bookId: string;
  startedAt: number;
  durationSeconds: number;
  startingWords: number;
  wordTarget: number;
  status: 'running' | 'paused' | 'complete';
  pausedSecondsRemaining?: number;
}

const ASSISTIVE_KEY = 'folio_assistive_hidden_v1';
const REACTIONS_KEY = 'folio_tactile_reactions_v1';

function loadStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveStringList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function loadAssistiveHidden(): boolean {
  try {
    return localStorage.getItem(ASSISTIVE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveAssistiveHidden(hidden: boolean) {
  try {
    localStorage.setItem(ASSISTIVE_KEY, hidden ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

interface StudioToolsState {
  focusDockOpen: boolean;
  setFocusDockOpen: (open: boolean) => void;
  toggleFocusDock: () => void;

  powerModalOpen: boolean;
  powerModalTab: PowerModalTab;
  openPowerModal: (tab?: PowerModalTab) => void;
  closePowerModal: () => void;

  importModalOpen: boolean;
  importModalKind: ImportKind;
  openImportModal: (kind: ImportKind) => void;
  closeImportModal: () => void;

  readAloudOpen: boolean;
  readAloudText: string;
  readAloudLabel: string;
  startReadAloud: (text: string, label?: string) => void;
  closeReadAloud: () => void;

  companionOpen: boolean;
  companionMode: CompanionMode;
  companionSeedPrompt: string;
  setCompanionMode: (mode: CompanionMode) => void;
  openCompanion: (opts?: OpenCompanionOpts) => void;
  closeCompanion: () => void;
  toggleCompanion: () => void;
  clearCompanionSeed: () => void;

  assistiveMenuHidden: boolean;
  setAssistiveMenuHidden: (hidden: boolean) => void;
  toggleAssistiveMenu: () => void;

  narrativeLabTab: NarrativeLabTab;
  setNarrativeLabTab: (tab: NarrativeLabTab) => void;

  heartedIds: string[];
  toggleHeart: (id: string) => void;

  writingSprint: WritingSprint | null;
  startWritingSprint: (sprint: Omit<WritingSprint, 'startedAt' | 'status' | 'pausedSecondsRemaining'>) => void;
  pauseWritingSprint: (secondsRemaining: number) => void;
  resumeWritingSprint: () => void;
  completeWritingSprint: () => void;
  clearWritingSprint: () => void;
}

export const useStudioToolsStore = create<StudioToolsState>((set) => ({
  focusDockOpen: false,
  setFocusDockOpen: (open) => set((s) => ({ focusDockOpen: open, assistiveMenuHidden: open ? false : s.assistiveMenuHidden })),
  toggleFocusDock: () =>
    set((s) => {
      const next = !s.focusDockOpen;
      if (next) saveAssistiveHidden(false);
      return { focusDockOpen: next, assistiveMenuHidden: next ? false : s.assistiveMenuHidden };
    }),

  powerModalOpen: false,
  powerModalTab: 'search',
  openPowerModal: (tab = 'search') => set({ powerModalOpen: true, powerModalTab: tab }),
  closePowerModal: () => set({ powerModalOpen: false }),

  importModalOpen: false,
  importModalKind: 'manuscript',
  openImportModal: (kind) => set({ importModalOpen: true, importModalKind: kind }),
  closeImportModal: () => set({ importModalOpen: false }),

  readAloudOpen: false,
  readAloudText: '',
  readAloudLabel: 'Active Scene',
  startReadAloud: (text, label = 'Active Scene') => {
    saveAssistiveHidden(false);
    set({ readAloudOpen: true, readAloudText: text, readAloudLabel: label, assistiveMenuHidden: false });
  },
  closeReadAloud: () => set({ readAloudOpen: false }),

  companionOpen: false,
  companionMode: 'muse',
  companionSeedPrompt: '',
  setCompanionMode: (mode) => set({ companionMode: mode }),
  openCompanion: (opts) => {
    saveAssistiveHidden(false);
    set((s) => ({
      companionOpen: true,
      assistiveMenuHidden: false,
      companionMode: opts?.mode ?? s.companionMode,
      companionSeedPrompt: opts?.prompt ?? '',
    }));
  },
  closeCompanion: () => set({ companionOpen: false }),
  toggleCompanion: () =>
    set((s) => {
      const next = !s.companionOpen;
      if (next) saveAssistiveHidden(false);
      return { companionOpen: next, assistiveMenuHidden: next ? false : s.assistiveMenuHidden };
    }),
  clearCompanionSeed: () => set({ companionSeedPrompt: '' }),

  assistiveMenuHidden: loadAssistiveHidden(),
  setAssistiveMenuHidden: (hidden) => {
    saveAssistiveHidden(hidden);
    set((s) => ({
      assistiveMenuHidden: hidden,
      ...(hidden ? { companionOpen: false, focusDockOpen: false, readAloudOpen: false } : {}),
    }));
  },
  toggleAssistiveMenu: () =>
    set((s) => {
      const next = !s.assistiveMenuHidden;
      saveAssistiveHidden(next);
      return {
        assistiveMenuHidden: next,
        ...(next ? { companionOpen: false, focusDockOpen: false, readAloudOpen: false } : {}),
      };
    }),

  narrativeLabTab: 'canon',
  setNarrativeLabTab: (narrativeLabTab) => set({ narrativeLabTab }),

  heartedIds: loadStringList(REACTIONS_KEY),
  toggleHeart: (id) =>
    set((s) => {
      const next = s.heartedIds.includes(id)
        ? s.heartedIds.filter((x) => x !== id)
        : [...s.heartedIds, id];
      saveStringList(REACTIONS_KEY, next);
      return { heartedIds: next };
    }),

  writingSprint: null,
  startWritingSprint: (sprint) => set({ writingSprint: { ...sprint, startedAt: Date.now(), status: 'running' } }),
  pauseWritingSprint: (secondsRemaining) => set((s) => s.writingSprint
    ? { writingSprint: { ...s.writingSprint, durationSeconds: Math.max(0, secondsRemaining), status: 'paused', pausedSecondsRemaining: Math.max(0, secondsRemaining) } }
    : {}),
  resumeWritingSprint: () => set((s) => s.writingSprint
    ? { writingSprint: { ...s.writingSprint, startedAt: Date.now(), status: 'running', pausedSecondsRemaining: undefined } }
    : {}),
  completeWritingSprint: () => set((s) => s.writingSprint
    ? { writingSprint: { ...s.writingSprint, status: 'complete', pausedSecondsRemaining: 0 } }
    : {}),
  clearWritingSprint: () => set({ writingSprint: null }),
}));
