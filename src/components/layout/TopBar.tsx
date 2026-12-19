import React, { useState } from 'react';
import {
  Search,
  Sun,
  Moon,
  Maximize2,
  Minimize2,
  Download,
  ChevronDown,
  Check,
  ShieldCheck,
  LogOut,
  LogIn,
  UserCog,
  Timer,
  Replace,
  BarChart3,
  Volume2,
  Sparkles,
  Eye,
  EyeOff,
  Cloud,
  CloudOff,
  RefreshCw,
  Save,
} from 'lucide-react';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { useAuthStore, useIsVerifiedAdmin } from '../../store/useAuthStore';
import { useStudioToolsStore } from '../../store/useStudioToolsStore';
import { NavModule, TeamRole } from '../../types';
import { Button, Modal } from '../ui/Primitives';
import { MagneticButton, OriginAwareMenu, SearchExpandButton } from '../ui/TactileMotion';
import { exportDocx, exportEpub3, exportJsonBackup, exportMarkdown, exportPrintHtml, exportPrintPdf } from '../../lib/export/exporters';
import { saveWorkspaceNow, useCloudSyncStore } from '../../lib/sync/appSync';

const MODULE_TITLES: Record<NavModule, string> = {
  dashboard: 'Studio Home',
  portfolio: 'Book Portfolios',
  library: 'Reading Library',
  manuscript: 'Manuscript Studio',
  architect: 'Story & Plot Architect',
  characters: 'Character Dossiers & Visual Studio',
  codex: 'Worldbuilding Codex',
  outsource: 'Outsource Plot Points',
  proofread: 'Proofread & Style Lab',
  'narrative-lab': 'Narrative Intelligence Lab',
  'ai-studio': 'AI Co-Author & Editorial Suite',
  'ai-author': 'AI Author Control Room',
  team: 'Publishing Team & Review Queue',
  pipeline: 'Production Pipeline',
  galley: 'Galley Proof & Typesetting',
  publishing: 'Publishing Command & Export',
  admin: 'Admin Control Center',
  settings: 'Ecosystem & Settings',
};

export const TopBar: React.FC = () => {
  const activeNav = useAppStore((s) => s.activeNav);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const focusMode = useAppStore((s) => s.focusMode);
  const toggleFocusMode = useAppStore((s) => s.toggleFocusMode);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const activeRole = useAppStore((s) => s.activeRole);
  const setActiveRole = useAppStore((s) => s.setActiveRole);
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const activeBook = useActiveBook();

  const { session, profile, demoMode, systemConfig, signOut, exitDemoMode, updateOwnName, updatePassword } = useAuthStore();
  const syncStatus = useCloudSyncStore((s) => s.status);
  const syncMessage = useCloudSyncStore((s) => s.message);
  const syncLastSyncedAt = useCloudSyncStore((s) => s.lastSyncedAt);
  const isVerifiedAdmin = useIsVerifiedAdmin();
  const toggleFocusDock = useStudioToolsStore((s) => s.toggleFocusDock);
  const focusDockOpen = useStudioToolsStore((s) => s.focusDockOpen);
  const openPowerModal = useStudioToolsStore((s) => s.openPowerModal);
  const startReadAloud = useStudioToolsStore((s) => s.startReadAloud);
  const companionOpen = useStudioToolsStore((s) => s.companionOpen);
  const toggleCompanion = useStudioToolsStore((s) => s.toggleCompanion);
  const assistiveMenuHidden = useStudioToolsStore((s) => s.assistiveMenuHidden);
  const toggleAssistiveMenu = useStudioToolsStore((s) => s.toggleAssistiveMenu);

  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [newPw, setNewPw] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  const canExport = isVerifiedAdmin || systemConfig.feature_flags.exports;

  const currentMember = activeBook.team.find((t) => t.role === activeRole) || activeBook.team[0];
  const syncLabel = syncStatus === 'synced' ? 'Synced' : syncStatus === 'pending' ? 'Save now' : syncStatus === 'syncing' || syncStatus === 'loading' ? 'Syncing' : syncStatus === 'error' ? 'Retry save' : 'Cloud sync';
  const syncTitle = syncStatus === 'error'
    ? `Cloud sync issue: ${syncMessage || 'Click to retry.'}`
    : syncStatus === 'pending'
      ? syncMessage || 'Click to save pending workspace changes to your account.'
      : syncStatus === 'synced' && syncLastSyncedAt
        ? `Cloud workspace synced · ${new Date(syncLastSyncedAt).toLocaleTimeString()}`
        : 'FOLIO workspace cloud sync';

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      if (editName.trim() && editName.trim() !== (profile?.full_name || '')) {
        const res = await updateOwnName(editName);
        if (!res.ok) throw new Error(res.message);
      }
      if (newPw) {
        const res = await updatePassword(newPw);
        if (!res.ok) throw new Error(res.message);
        setNewPw('');
      }
      pushToast('Account settings updated.', 'success');
      setAccountModalOpen(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update account.', 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleExport = async (kind: 'pdf' | 'epub' | 'docx' | 'html' | 'md' | 'json') => {
    setExportMenuOpen(false);
    try {
      if (kind === 'pdf') {
        exportPrintPdf(activeBook);
        pushToast('Print-ready PDF compiled and downloaded.', 'success');
      } else if (kind === 'epub') {
        await exportEpub3(activeBook);
        pushToast('Valid EPUB3 package downloaded.', 'success');
      } else if (kind === 'docx') {
        await exportDocx(activeBook);
        pushToast('Formatted DOCX manuscript downloaded.', 'success');
      } else if (kind === 'html') {
        exportPrintHtml(activeBook);
        pushToast('Print-ready galley HTML downloaded.', 'success');
      } else if (kind === 'md') {
        exportMarkdown(activeBook);
        pushToast('Markdown manuscript downloaded.', 'success');
      } else {
        exportJsonBackup(activeBook);
        pushToast('Full FOLIO project JSON backup saved.', 'success');
      }
    } catch (e) {
      pushToast(`Export failed: ${e instanceof Error ? e.message : 'Unknown error'}`, 'error');
    }
  };

  return (
    <header className="no-print h-14 shrink-0 border-b border-line bg-surface/90 backdrop-blur px-3 lg:px-5 flex items-center justify-between gap-2 z-20 overflow-x-clip">
      {/* Left breadcrumb */}
      <div className="flex items-center gap-2 min-w-0 flex-1 max-w-[260px]">
        <span className="text-xs text-ink-muted hidden 2xl:inline truncate max-w-[140px]">{activeBook.title}</span>
        <span className="text-ink-muted/50 hidden 2xl:inline">/</span>
        <h1 className="text-sm font-semibold text-ink whitespace-nowrap truncate">{MODULE_TITLES[activeNav]}</h1>
      </div>

      {/* Center Command Search — Search Expand */}
      <SearchExpandButton
        onClick={() => setCommandPaletteOpen(true)}
        placeholder="Search studio…"
        shortcut="⌘K"
      />
      <button
        onClick={() => setCommandPaletteOpen(true)}
        className="xl:hidden p-1.5 rounded-xl bg-subtle/80 border border-line hover:border-line-strong text-ink-secondary hover:text-ink transition-colors shrink-0"
        title="Command Palette (⌘K)"
      >
        <Search className="w-4 h-4" />
      </button>

      {/* Right actions */}
      <div className="flex items-center gap-1 xl:gap-1.5 shrink-0">
        {session && !demoMode && (
          <button
            type="button"
            aria-live="polite"
            aria-label={syncLabel}
            title={syncTitle}
            onClick={() => (syncStatus === 'pending' || syncStatus === 'error') && saveWorkspaceNow()}
            disabled={syncStatus === 'syncing' || syncStatus === 'loading'}
            className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[10px] disabled:cursor-default ${syncStatus === 'error' ? 'border-danger/30 text-danger' : syncStatus === 'pending' ? 'border-brass/30 text-brass hover:bg-brass-soft/30' : syncStatus === 'synced' ? 'border-sage/25 text-sage' : 'border-line text-ink-muted'}`}
          >
            {syncStatus === 'error'
              ? <CloudOff className="w-3.5 h-3.5" />
              : syncStatus === 'pending'
                ? <Save className="w-3.5 h-3.5" />
                : syncStatus === 'syncing' || syncStatus === 'loading'
                  ? <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  : <Cloud className="w-3.5 h-3.5" />}
            <span className="hidden 2xl:inline">{syncLabel}</span>
          </button>
        )}
        {/* Active Role Persona Switcher */}
        <div className="relative">
          <button
            onClick={() => {
              setRoleMenuOpen((v) => !v);
              setExportMenuOpen(false);
            }}
            className="flex items-center gap-2 px-2 py-1 rounded-xl border border-line hover:border-line-strong bg-elevated transition-colors"
            title="Switch active publishing-team persona"
          >
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
              style={{ backgroundColor: currentMember?.color || '#9a342d' }}
            >
              {currentMember?.initials || 'EV'}
            </span>
            <span className="hidden xl:block text-left leading-tight pr-0.5 whitespace-nowrap">
              <span className="block text-[11px] font-semibold text-ink">{currentMember?.name}</span>
              <span className="block text-[9.5px] text-ink-muted">{currentMember?.roleLabel}</span>
            </span>
            <ChevronDown className="w-3 h-3 text-ink-muted hidden sm:block" />
          </button>

          <OriginAwareMenu
            open={roleMenuOpen}
            origin="top-right"
            className="absolute right-0 top-11 z-40 w-64 bg-surface border border-line-strong rounded-xl shadow-sheet p-1.5"
          >
              <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Active Team Persona
              </div>
              {activeBook.team.map((tm) => (
                <button
                  key={tm.id}
                  onClick={() => {
                    setActiveRole(tm.role as TeamRole);
                    setRoleMenuOpen(false);
                    pushToast(`Switched active view to ${tm.name} (${tm.roleLabel})`, 'info');
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-subtle text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                      style={{ backgroundColor: tm.color }}
                    >
                      {tm.initials}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-ink truncate">{tm.name}</div>
                      <div className="text-[10px] text-ink-muted truncate">{tm.roleLabel}</div>
                    </div>
                  </div>
                  {tm.role === activeRole && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                </button>
              ))}
          </OriginAwareMenu>
        </div>

        {/* Quick Export */}
        {canExport && (
        <div className="relative">
          <MagneticButton maxOffset={3.5}>
            <button
              onClick={() => {
                setExportMenuOpen((v) => !v);
                setRoleMenuOpen(false);
                setAccountMenuOpen(false);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-accent text-accent-ink hover:bg-accent-hover text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
          </MagneticButton>

          <OriginAwareMenu
            open={exportMenuOpen}
            origin="top-right"
            className="absolute right-0 top-11 z-40 w-56 bg-surface border border-line-strong rounded-xl shadow-sheet p-1.5"
          >
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Download Manuscript</div>
              {[
                { key: 'pdf' as const, label: 'Print-Ready PDF (.pdf)', sub: 'Trim size + TOC + folios' },
                { key: 'epub' as const, label: 'EPUB3 eBook (.epub)', sub: 'Valid zipped package' },
                { key: 'docx' as const, label: 'Microsoft Word (.docx)', sub: 'Submission formatted' },
                { key: 'html' as const, label: 'Print Galley (.html)', sub: 'Trim-size @page CSS' },
                { key: 'md' as const, label: 'Markdown (.md)', sub: 'Plain portable source' },
                { key: 'json' as const, label: 'Project Backup (.json)', sub: 'All data & dossiers' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => handleExport(opt.key)}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-subtle transition-colors"
                >
                  <div className="text-xs font-medium text-ink">{opt.label}</div>
                  <div className="text-[10px] text-ink-muted">{opt.sub}</div>
                </button>
              ))}
          </OriginAwareMenu>
        </div>
        )}

        {/* Authenticated User / Demo Account Menu */}
        <div className="relative">
          {demoMode && !session ? (
            <button
              onClick={() => exitDemoMode()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-brass/35 bg-brass-soft text-brass hover:opacity-90 text-[11px] font-semibold transition-opacity whitespace-nowrap shrink-0"
              title="Demo Preview mode — sign in or register for full account & admin control"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          ) : (
            <button
              onClick={() => {
                setAccountMenuOpen((v) => !v);
                setRoleMenuOpen(false);
                setExportMenuOpen(false);
              }}
              className="flex items-center gap-2 px-2 py-1 rounded-xl border border-line hover:border-line-strong bg-elevated transition-colors"
              title="Your FOLIO account"
            >
              <span className="w-6 h-6 rounded-full bg-accent text-accent-ink flex items-center justify-center text-[10px] font-bold shrink-0">
                {(profile?.full_name || profile?.email || 'U').slice(0, 2).toUpperCase()}
              </span>
              <span className="hidden 2xl:block text-left leading-tight pr-0.5">
                <span className="block text-[11px] font-semibold text-ink max-w-[110px] truncate">
                  {profile?.full_name || profile?.email}
                </span>
                <span className="block text-[9px] uppercase tracking-wider text-accent font-bold">
                  {profile?.is_super_admin ? 'Super Admin' : profile?.role || 'Member'}
                </span>
              </span>
            </button>
          )}

          <OriginAwareMenu
            open={accountMenuOpen && Boolean(session)}
            origin="top-right"
            className="absolute right-0 top-11 z-40 w-60 bg-surface border border-line-strong rounded-xl shadow-sheet p-1.5"
          >
              <div className="px-2.5 py-2 border-b border-line mb-1">
                <div className="text-xs font-semibold text-ink truncate">{profile?.full_name || 'Account'}</div>
                <div className="text-[10.5px] text-ink-muted truncate">{profile?.email}</div>
                <div className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-accent-soft text-accent text-[9.5px] font-bold uppercase tracking-wider">
                  {profile?.is_super_admin ? 'Super Admin' : profile?.role || 'author'}
                </div>
              </div>
              {isVerifiedAdmin && (
                <button
                  onClick={() => {
                    setActiveNav('admin');
                    setAccountMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-accent-soft text-accent text-xs font-semibold"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Admin Control Center
                </button>
              )}
              <button
                onClick={() => {
                  setEditName(profile?.full_name || '');
                  setNewPw('');
                  setAccountModalOpen(true);
                  setAccountMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-subtle text-ink text-xs font-medium"
              >
                <UserCog className="w-3.5 h-3.5" /> Profile &amp; Password
              </button>
              <div className="my-1 border-t border-line" />
              <button
                onClick={() => {
                  setAccountMenuOpen(false);
                  signOut();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-danger-soft text-danger text-xs font-medium"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
          </OriginAwareMenu>
        </div>

        {assistiveMenuHidden ? (
          <button
            onClick={() => {
              toggleAssistiveMenu();
              pushToast('Assistive menus restored.', 'info');
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-accent/35 bg-accent-soft/75 text-accent hover:bg-accent-soft text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            title="Show assistive menus & AI tools (⌘.)"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Show Assistive</span>
          </button>
        ) : (
        <>
        <MagneticButton maxOffset={3.5}>
          <button
            onClick={toggleCompanion}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              companionOpen
                ? 'bg-accent text-accent-ink border-accent shadow-xs'
                : 'bg-accent-soft/70 text-accent border-accent/25 hover:bg-accent-soft'
            }`}
            title="Open FOLIO Muse AI Companion (⌘J)"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">Muse</span>
          </button>
        </MagneticButton>

        <button
          onClick={() => openPowerModal('search')}
          className="hidden sm:inline-flex p-1.5 xl:p-2 rounded-xl text-ink-secondary hover:bg-subtle hover:text-ink transition-colors"
          title="Global Find & Replace across all chapters"
        >
          <Replace className="w-4 h-4" />
        </button>

        <button
          onClick={() => openPowerModal('analytics')}
          className="hidden sm:inline-flex p-1.5 xl:p-2 rounded-xl text-ink-secondary hover:bg-subtle hover:text-ink transition-colors"
          title="Pacing, Voice Fingerprint & Echo Radar Analytics"
        >
          <BarChart3 className="w-4 h-4" />
        </button>

        <button
          onClick={() => {
            const activeChId = useAppStore.getState().activeChapterId;
            const ch = activeBook.chapters.find((c) => c.id === activeChId) || activeBook.chapters[0];
            startReadAloud(ch?.content || activeBook.metadata.backCoverBlurb || '', ch ? `Ch. ${ch.number}: ${ch.title}` : activeBook.title);
          }}
          className="hidden lg:inline-flex p-1.5 xl:p-2 rounded-xl text-ink-secondary hover:bg-subtle hover:text-ink transition-colors"
          title="Read-Aloud Proofreader (TTS)"
        >
          <Volume2 className="w-4 h-4" />
        </button>

        <button
          onClick={toggleFocusDock}
          className={`p-1.5 xl:p-2 rounded-xl transition-colors ${focusDockOpen ? 'bg-accent-soft text-accent' : 'text-ink-secondary hover:bg-subtle hover:text-ink'}`}
          title="Focus Sprint Timer & Offline Ambient Soundscapes"
        >
          <Timer className="w-4 h-4" />
        </button>

        <button
          onClick={() => {
            toggleAssistiveMenu();
            pushToast('Assistive menus hidden (⌘. to restore).', 'info');
          }}
          className="hidden sm:inline-flex p-1.5 xl:p-2 rounded-xl text-ink-secondary hover:bg-subtle hover:text-ink transition-colors"
          title="Hide assistive menus while writing (⌘.)"
        >
          <EyeOff className="w-4 h-4" />
        </button>
        </>
        )}

        <button
          onClick={toggleFocusMode}
          className="p-1.5 xl:p-2 rounded-xl text-ink-secondary hover:bg-subtle hover:text-ink transition-colors"
          title={focusMode ? 'Exit focus mode' : 'Distraction-free focus mode'}
        >
          {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>

        <button
          onClick={toggleTheme}
          className="p-1.5 xl:p-2 rounded-xl text-ink-secondary hover:bg-subtle hover:text-ink transition-colors"
          title={`Switch to ${theme === 'light' ? 'Nocturnal Dark' : 'Literary Atelier Light'} theme`}
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </div>

      <Modal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title="Profile & Password"
        subtitle={profile?.email || 'Manage your FOLIO credentials'}
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">Display Name</label>
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">New Password (leave blank to keep current)</label>
            <input
              type="password"
              minLength={8}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-line text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setAccountModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={savingAccount}>
              {savingAccount ? 'Saving…' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>
    </header>
  );
};
