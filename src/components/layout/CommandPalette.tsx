import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Feather,
  Users,
  BookOpen,
  ArrowRight,
  Sparkles,
  SpellCheck,
  Moon,
  Timer,
  Replace,
  BarChart3,
  ShieldAlert,
  EyeOff,
  Volume2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useIsVerifiedAdmin } from '../../store/useAuthStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { NavModule } from '../../types';
import { OriginAwareMenu } from '../ui/TactileMotion';

export const CommandPalette: React.FC = () => {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const selectChapter = useAppStore((s) => s.selectChapter);
  const selectCharacter = useAppStore((s) => s.selectCharacter);
  const selectCodex = useAppStore((s) => s.selectCodex);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const createChapter = useAppStore((s) => s.createChapter);
  const activeChapterId = useAppStore((s) => s.activeChapterId);
  const book = useActiveBook();
  const isVerifiedAdmin = useIsVerifiedAdmin();

  const toggleFocusDock = useStudioToolsStore((s) => s.toggleFocusDock);
  const openPowerModal = useStudioToolsStore((s) => s.openPowerModal);
  const startReadAloud = useStudioToolsStore((s) => s.startReadAloud);

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const items = useMemo(() => {
    const list: Array<{ id: string; group: string; label: string; sub: string; icon: any; action: () => void }> = [];

    // Power Tools first so they appear right on open!
    list.push(
      { id: 'pt-assistive', group: 'Power Tools', label: 'Toggle Assistive Menus (⌘.)', sub: 'Tuck away AI bars, inspector & floating helpers while writing', icon: EyeOff, action: () => useStudioToolsStore.getState().toggleAssistiveMenu() },
      { id: 'pt-muse', group: 'Power Tools', label: 'FOLIO Muse AI Companion (⌘J)', sub: 'Context-aware assistant for prose, lore, pitch & tasks', icon: Sparkles, action: () => useStudioToolsStore.getState().openCompanion() },
      { id: 'pt-focus', group: 'Power Tools', label: 'Focus Sprint Timer & Soundscapes', sub: 'Pomodoro WPM tracker + Rain, Fireplace, Train, Library', icon: Timer, action: () => toggleFocusDock() },
      { id: 'pt-search', group: 'Power Tools', label: 'Global Find & Replace', sub: 'Regex, case, whole word across every chapter + auto-backup', icon: Replace, action: () => openPowerModal('search') },
      { id: 'pt-analytics', group: 'Power Tools', label: 'Voice, Pacing & Echo Radar', sub: 'Dialogue fingerprint, pacing chart, overused words', icon: BarChart3, action: () => openPowerModal('analytics') },
      { id: 'pt-continuity', group: 'Power Tools', label: 'Run AI Continuity Audit', sub: 'Scan chapter vs Cast & Codex (auto-rotating Free Tier Gemini)', icon: ShieldAlert, action: () => openPowerModal('continuity') },
      { id: 'imp-manuscript', group: 'Import', label: 'Import Manuscript Chapters (.docx / .epub / .md)', sub: 'Append chapters or replace active draft in Manuscript Studio', icon: Upload, action: () => useStudioToolsStore.getState().openImportModal('manuscript') },
      { id: 'imp-book', group: 'Import', label: 'Import Book Project (JSON / .docx / .epub)', sub: 'Restore a backup or spin up a new portfolio from any draft', icon: Upload, action: () => useStudioToolsStore.getState().openImportModal('book') },
      { id: 'imp-characters', group: 'Import', label: 'Import Cast Bible (CSV / JSON)', sub: 'Bulk-import character dossiers with CSV template', icon: Upload, action: () => useStudioToolsStore.getState().openImportModal('characters') },
      { id: 'imp-codex', group: 'Import', label: 'Import World Codex (CSV / JSON)', sub: 'Bulk-import locations, factions, systems & glossary', icon: Upload, action: () => useStudioToolsStore.getState().openImportModal('codex') },
      { id: 'imp-tasks', group: 'Import', label: 'Import Production Tasks (Linear JSON / CSV)', sub: 'Load Linear Sync payloads or task spreadsheets to Kanban', icon: Upload, action: () => useStudioToolsStore.getState().openImportModal('tasks') },
      { id: 'imp-arcs', group: 'Import', label: 'Import ARC Reviewer List (CSV / JSON)', sub: 'Bulk-import NetGalley, BookTok & press reviewers', icon: Upload, action: () => useStudioToolsStore.getState().openImportModal('arcs') },
      { id: 'imp-beats', group: 'Import', label: 'Import Story Beats Outline (CSV / JSON)', sub: 'Load beat spreadsheets into Story Architect', icon: Upload, action: () => useStudioToolsStore.getState().openImportModal('beats') },
      { id: 'nl-canon', group: 'Narrative Lab', label: 'Canon Guard (Continuity Firewall)', sub: 'Descriptor drift, deceased-cast slips, Codex casing & AI scan', icon: ShieldAlert, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('canon'); setActiveNav('narrative-lab'); } },
      { id: 'nl-chekhov', group: 'Narrative Lab', label: 'Chekhov’s Gun & Foreshadowing Ledger', sub: 'Track Plant → Echo → Payoff ribbons & dangling setups', icon: Sparkles, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('chekhov'); setActiveNav('narrative-lab'); } },
      { id: 'nl-voice', group: 'Narrative Lab', label: 'Voice DNA & Blind Dialogue Test', sub: 'Speaker fingerprints, similarity heatmap & strip-names quiz', icon: Users, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('voice'); setActiveNav('narrative-lab'); } },
      { id: 'nl-beta', group: 'Narrative Lab', label: 'Synthetic Beta-Reader Panel', sub: '5 reader personas drop candid margin reactions & resonance curve', icon: Users, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('beta'); setActiveNav('narrative-lab'); } },
      { id: 'nl-pacing', group: 'Narrative Lab', label: 'Pacing Seismograph & Scene X-Ray', sub: 'Beat curve overlay, Dialogue/Action/Exposition & dead zones', icon: BarChart3, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('pacing'); setActiveNav('narrative-lab'); } },
      { id: 'nl-table', group: 'Narrative Lab', label: 'Multi-Cast Table Read Director', sub: 'Dramatic TTS cast voices + scene-matched ambient bed', icon: Timer, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('table-read'); setActiveNav('narrative-lab'); } },
      { id: 'nl-branches', group: 'Narrative Lab', label: 'What-If Branching (Draft Multiverse)', sub: 'Git-style alternate branches, semantic diff & merge to main', icon: Replace, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('branches'); setActiveNav('narrative-lab'); } },
      { id: 'nl-sub', group: 'Narrative Lab', label: 'Live Submission Kit & Watermarked ARC PDF', sub: 'Query letter, synopsis, blurb & personalized proof PDF', icon: Feather, action: () => { useStudioToolsStore.getState().setNarrativeLabTab('submission'); setActiveNav('narrative-lab'); } },
      {
        id: 'pt-tts',
        group: 'Power Tools',
        label: 'Read-Aloud Proofreader (TTS)',
        sub: 'Listen to active chapter sentence-by-sentence',
        icon: Volume2,
        action: () => {
          const ch = book.chapters.find((c) => c.id === activeChapterId) || book.chapters[0];
          startReadAloud(ch?.content || book.metadata.backCoverBlurb || '', ch ? `Ch. ${ch.number}: ${ch.title}` : book.title);
        },
      }
    );

    const navs: Array<[NavModule, string, string]> = [
      ['dashboard', 'Studio Home', 'KPIs, daily velocity, resume writing'],
      ['portfolio', 'Book Portfolios', 'Manage shelf, customize covers, pitch & comps'],
      ['library', 'Reading Library', 'Upload, save, and read source books on this device or in private cloud storage'],
      ['manuscript', 'Manuscript Studio', 'Chapters, editor, highlight-to-AI, snapshots'],
      ['architect', 'Story & Plot Architect', 'Beat sheets, plot matrix, tension curve'],
      ['characters', 'Characters & Visuals', 'Dossiers, portraits, relationship web'],
      ['codex', 'World Codex', 'Locations, factions, magic systems, glossary'],
      ['proofread', 'Proofread & Style Lab', 'Grammar, readability, US/UK consistency'],
      ['narrative-lab', 'Narrative Lab (8 Studios)', 'Canon Guard, Chekhov, Voice DNA, Beta Panel, Pacing, Table Read, Branches, ARC'],
      ['ai-studio', 'AI Studio', 'Co-author, dev editor, blurb & visual prompts'],
      ['team', 'Team & Review Queue', 'RBAC roles, comments, tracked changes'],
      ['pipeline', 'Production Pipeline', 'Editorial Kanban board + Linear sync'],
      ['galley', 'Galley & Typeset', 'Live book-spread preview & print PDF'],
      ['publishing', 'Publishing & Export', 'ISBN, royalties, ARC list, EPUB/DOCX'],
      ['settings', 'Ecosystem & Settings', 'Supabase, Drive, Linear, AI keys, theme'],
    ];
    if (isVerifiedAdmin) navs.push(['admin', 'Admin Control Center', 'Users, RBAC, feature flags, audit logs']);

    navs.forEach(([id, label, sub]) =>
      list.push({
        id: `nav-${id}`,
        group: 'Workspaces',
        label,
        sub,
        icon: id === 'admin' ? ShieldCheck : ArrowRight,
        action: () => setActiveNav(id),
      })
    );

    book.chapters.forEach((ch) =>
      list.push({
        id: `ch-${ch.id}`,
        group: 'Chapters',
        label: `Ch. ${ch.number}: ${ch.title}`,
        sub: ch.subtitle || ch.timelineLabel,
        icon: Feather,
        action: () => {
          selectChapter(ch.id);
          setActiveNav('manuscript');
        },
      })
    );

    book.characters.forEach((c) =>
      list.push({
        id: `char-${c.id}`,
        group: 'Characters',
        label: c.name,
        sub: `${c.role} · ${c.tagline}`,
        icon: Users,
        action: () => {
          selectCharacter(c.id);
          setActiveNav('characters');
        },
      })
    );

    book.codex.forEach((e) =>
      list.push({
        id: `cx-${e.id}`,
        group: 'World Codex',
        label: e.name,
        sub: `${e.category} · ${e.summary}`,
        icon: BookOpen,
        action: () => {
          selectCodex(e.id);
          setActiveNav('codex');
        },
      })
    );

    list.push(
      { id: 'act-new-ch', group: 'Quick Actions', label: 'Add New Chapter', sub: 'Append chapter to manuscript binder', icon: Feather, action: () => { createChapter(); setActiveNav('manuscript'); } },
      { id: 'act-proof', group: 'Quick Actions', label: 'Run Full Manuscript Proofread', sub: 'Open Proofread & Style Lab', icon: SpellCheck, action: () => setActiveNav('proofread') },
      { id: 'act-ai', group: 'Quick Actions', label: 'Open AI Co-Author Suite', sub: 'Draft, critique, or compose prompts', icon: Sparkles, action: () => setActiveNav('ai-studio') },
      { id: 'act-theme', group: 'Quick Actions', label: 'Toggle Light / Dark Theme', sub: 'Switch Atelier Light ↔ Nocturnal Dark', icon: Moon, action: () => toggleTheme() }
    );

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 16);
    return list.filter((item) => `${item.label} ${item.sub} ${item.group}`.toLowerCase().includes(q)).slice(0, 20);
  }, [book, query, activeChapterId, isVerifiedAdmin, setActiveNav, selectChapter, selectCharacter, selectCodex, toggleTheme, createChapter, toggleFocusDock, openPowerModal, startReadAloud]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, open]);

  if (!open) return null;

  const runItem = (idx: number) => {
    const item = items[idx];
    if (!item) return;
    item.action();
    setOpen(false);
    setQuery('');
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setOpen(false)}
    >
      <OriginAwareMenu
        open={open}
        origin="center"
        className="w-full max-w-xl bg-surface border border-line-strong rounded-2xl shadow-sheet overflow-hidden"
      >
        <div onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runItem(selectedIdx);
              }
            }}
            placeholder="Search power tools, chapters, characters, lore, or actions…"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted outline-none"
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-subtle text-ink-muted font-mono">↑↓ · ↵</kbd>
        </div>

        <div className="max-h-[400px] overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <div className="text-center py-8 text-xs text-ink-muted">No matching tools, workspaces, chapters, or entities.</div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => runItem(idx)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors ${
                    active ? 'bg-accent-soft text-accent' : 'hover:bg-subtle'
                  }`}
                >
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${active ? 'bg-accent text-accent-ink' : 'bg-subtle text-ink-secondary'}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">{item.label}</div>
                    <div className="text-[11px] text-ink-muted truncate">{item.sub}</div>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-ink-muted shrink-0">{item.group}</span>
                </button>
              );
            })
          )}
        </div>
        </div>
      </OriginAwareMenu>
    </div>
  );
};
