import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { STUDIO_ASSETS } from '../../data/embeddedAssets';
import {
  LayoutDashboard,
  Library,
  Feather,
  GitBranch,
  Users,
  BookOpen,
  BookOpenCheck,
  Globe,
  SpellCheck,
  Compass,
  Sparkles,
  MessageSquareText,
  KanbanSquare,
  BookMarked,
  Bot,
  Rocket,
  Settings,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  Plus,
  Check,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useIsVerifiedAdmin } from '../../store/useAuthStore';
import { NavModule } from '../../types';
import { Button, Modal } from '../ui/Primitives';
import { OriginAwareMenu } from '../ui/TactileMotion';

interface NavGroup {
  label: string;
  items: Array<{ id: NavModule; label: string; icon: React.ComponentType<{ className?: string }>; badgeKey?: string }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Craft',
    items: [
      { id: 'dashboard', label: 'Studio Home', icon: LayoutDashboard },
      { id: 'portfolio', label: 'Book Portfolios', icon: Library },
      { id: 'library', label: 'Reading Library', icon: BookOpenCheck },
      { id: 'manuscript', label: 'Manuscript', icon: Feather, badgeKey: 'chapters' },
      { id: 'architect', label: 'Story Architect', icon: GitBranch },
    ],
  },
  {
    label: 'World & Cast',
    items: [
      { id: 'characters', label: 'Characters & Visuals', icon: Users, badgeKey: 'characters' },
      { id: 'codex', label: 'World Codex', icon: BookOpen, badgeKey: 'codex' },
      { id: 'outsource', label: 'Outsource Plot Points', icon: Globe, badgeKey: 'outsourced' },
    ],
  },
  {
    label: 'Editorial & AI',
    items: [
      { id: 'proofread', label: 'Proofread Lab', icon: SpellCheck },
      { id: 'narrative-lab', label: 'Narrative Lab', icon: Compass },
      { id: 'ai-studio', label: 'AI Studio', icon: Sparkles },
      { id: 'ai-author', label: 'AI Author', icon: Bot },
    ],
  },
  {
    label: 'Publishing Team',
    items: [
      { id: 'team', label: 'Team & Review', icon: MessageSquareText, badgeKey: 'openComments' },
      { id: 'pipeline', label: 'Production Board', icon: KanbanSquare, badgeKey: 'tasks' },
      { id: 'galley', label: 'Galley & Typeset', icon: BookMarked },
      { id: 'publishing', label: 'Publishing & Export', icon: Rocket },
    ],
  },
  {
    label: 'Platform',
    items: [{ id: 'settings', label: 'Ecosystem & Settings', icon: Settings }],
  },
];

export const FolioLogo: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <div className="flex items-center gap-2.5 select-none">
    <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center shrink-0 shadow-sm">
      <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 text-accent-ink" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        <path d="M9 8h7M9 12h5" />
      </svg>
    </div>
    {!compact && (
      <div className="leading-none">
        <div className="font-display text-xl font-bold tracking-[0.06em] text-ink">FOLIO</div>
        <div className="text-[9px] uppercase tracking-[0.18em] text-ink-muted mt-0.5">Publishing Suite</div>
      </div>
    )}
  </div>
);

export const Sidebar: React.FC = () => {
  const activeNav = useAppStore((s) => s.activeNav);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const books = useAppStore((s) => s.books);
  const selectBook = useAppStore((s) => s.selectBook);
  const createBook = useAppStore((s) => s.createBook);
  const activeBook = useActiveBook();
  const isVerifiedAdmin = useIsVerifiedAdmin();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [newBookOpen, setNewBookOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newGenre, setNewGenre] = useState('Literary Fiction');
  const [newAuthor, setNewAuthor] = useState(activeBook.metadata.authorName);
  const [newTarget, setNewTarget] = useState(80000);

  const openComments = activeBook.comments.filter((c) => c.status === 'open').length + activeBook.suggestions.filter((s) => s.status === 'pending').length;

  const badgeCount = (key?: string) => {
    if (key === 'chapters') return activeBook.chapters.length;
    if (key === 'characters') return activeBook.characters.length;
    if (key === 'codex') return activeBook.codex.length;
    if (key === 'outsourced') {
      const pending = (activeBook.outsourcedItems || []).filter((it) => it.status === 'pending').length;
      return pending > 0 ? pending : null;
    }
    if (key === 'openComments') return openComments > 0 ? openComments : null;
    if (key === 'tasks') return activeBook.pipelineTasks.length;
    return null;
  };

  const handleCreateBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createBook({
      title: newTitle,
      subtitle: newSubtitle,
      genre: newGenre,
      targetTotalWords: newTarget,
      authorName: newAuthor,
    });
    setNewTitle('');
    setNewSubtitle('');
    setNewBookOpen(false);
    setSwitcherOpen(false);
  };

  return (
    <>
      <aside
        className={`no-print shrink-0 border-r border-line bg-elevated flex flex-col transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        {/* Brand header */}
        <div className="h-14 px-3.5 border-b border-line flex items-center justify-between">
          <FolioLogo compact={collapsed} />
          <button
            onClick={toggleSidebar}
            className="p-1.5 rounded-lg text-ink-muted hover:bg-subtle hover:text-ink transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Book Switcher */}
        {!collapsed && (
          <div className="px-3 pt-3 pb-2 relative">
            <button
              onClick={() => setSwitcherOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-surface border border-line hover:border-line-strong transition-colors text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={activeBook.metadata.coverUrl || STUDIO_ASSETS.cover}
                  alt={activeBook.title}
                  className="w-7 h-9 rounded object-cover border border-line shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink truncate">{activeBook.title}</div>
                  <div className="text-[10px] text-ink-muted truncate">{activeBook.genre}</div>
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-ink-muted shrink-0" />
            </button>

            <OriginAwareMenu
              open={switcherOpen}
              origin="top-left"
              className="absolute left-3 right-3 top-[66px] z-30 bg-surface border border-line-strong rounded-xl shadow-sheet p-1.5"
            >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Your Books</div>
                {books.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => {
                      selectBook(b.id);
                      setSwitcherOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-subtle text-left text-xs"
                  >
                    <span className="truncate font-medium text-ink">{b.title}</span>
                    {b.id === activeBook.id && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                  </button>
                ))}
                <div className="my-1 border-t border-line" />
                <button
                  onClick={() => {
                    setActiveNav('portfolio');
                    setSwitcherOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-subtle text-ink-secondary hover:text-ink text-xs font-medium"
                >
                  <Library className="w-3.5 h-3.5" /> Manage Portfolios…
                </button>
                <button
                  onClick={() => setNewBookOpen(true)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-accent-soft text-accent text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> New Book Project
                </button>
            </OriginAwareMenu>
          </div>
        )}

        {/* Navigation groups */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-4">
          {NAV_GROUPS.map((group) => {
            const visibleItems: NavGroup['items'] =
              group.label === 'Platform' && isVerifiedAdmin
                ? [{ id: 'admin', label: 'Admin Control', icon: ShieldCheck }, ...group.items]
                : group.items;
            return (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-2.5 mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  const count = badgeCount(item.badgeKey);
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveNav(item.id)}
                      title={collapsed ? item.label : undefined}
                      className={`relative w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[12.5px] transition-colors ${
                        active
                          ? 'text-accent font-semibold'
                          : 'text-ink-secondary hover:bg-subtle/80 hover:text-ink'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-accent-soft border border-accent/20"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && count !== null && (
                        <span
                          className={`relative z-10 text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                            item.badgeKey === 'openComments'
                              ? 'bg-accent text-accent-ink font-semibold'
                              : 'bg-subtle text-ink-muted'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            );
          })}
        </nav>

        {/* Bottom quick info */}
        {!collapsed && (
          <div className="p-3 border-t border-line">
            <div className="rounded-xl bg-subtle/80 p-2.5 flex items-center justify-between text-[11px]">
              <div>
                <div className="font-medium text-ink">{activeBook.team.length} team roles</div>
                <div className="text-ink-muted">Local-first + Cloud ready</div>
              </div>
              <span className="w-2 h-2 rounded-full bg-sage" title="Auto-save active" />
            </div>
          </div>
        )}
      </aside>

      <Modal open={newBookOpen} onClose={() => setNewBookOpen(false)} title="Create New Book Project" subtitle="Start a fresh manuscript, cast, codex, and publishing pipeline.">
        <form onSubmit={handleCreateBook} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Book Title *</label>
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Salt & Observatory"
              className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Subtitle</label>
            <input
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="Optional subtitle"
              className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Genre</label>
              <input
                value={newGenre}
                onChange={(e) => setNewGenre(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Target Word Count</label>
              <input
                type="number"
                value={newTarget}
                onChange={(e) => setNewTarget(Number(e.target.value) || 80000)}
                className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Author Name</label>
            <input
              value={newAuthor}
              onChange={(e) => setNewAuthor(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setNewBookOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Book</Button>
          </div>
        </form>
      </Modal>
    </>
  );
};
