import React, { Suspense, useEffect } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Megaphone, ShieldOff } from 'lucide-react';
import { useAppStore } from './store/useAppStore';
import { useAuthStore, useIsVerifiedAdmin } from './store/useAuthStore';
import { useStudioToolsStore } from './store/useStudioToolsStore';
import { Sidebar, FolioLogo } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { CommandPalette } from './components/layout/CommandPalette';
import { FocusDock } from './components/studio/FocusDock';
import { ReadAloudBar } from './components/studio/ReadAloudBar';
import { GlobalStudioModal } from './components/studio/GlobalStudioModal';
import { ImportDialog } from './components/modals/ImportDialog';
import { AICompanion } from './components/studio/AICompanion';
import { ToastContainer, Panel } from './components/ui/Primitives';
import { AuthGate, AccountStatusScreen } from './components/auth/AuthGate';
// Keep heavyweight workspaces out of the initial bundle; modules load on first visit.
const DashboardView = React.lazy(() => import('./components/modules/DashboardView').then((m) => ({ default: m.DashboardView })));
const PortfolioView = React.lazy(() => import('./components/modules/PortfolioView').then((m) => ({ default: m.PortfolioView })));
const LibraryView = React.lazy(() => import('./components/modules/LibraryView').then((m) => ({ default: m.LibraryView })));
const ManuscriptView = React.lazy(() => import('./components/modules/ManuscriptView').then((m) => ({ default: m.ManuscriptView })));
const ArchitectView = React.lazy(() => import('./components/modules/ArchitectView').then((m) => ({ default: m.ArchitectView })));
const CharactersView = React.lazy(() => import('./components/modules/CharactersView').then((m) => ({ default: m.CharactersView })));
const CodexView = React.lazy(() => import('./components/modules/CodexView').then((m) => ({ default: m.CodexView })));
const OutsourceView = React.lazy(() => import('./components/modules/OutsourceView'));
const ProofreadView = React.lazy(() => import('./components/modules/ProofreadView').then((m) => ({ default: m.ProofreadView })));
const NarrativeLabView = React.lazy(() => import('./components/modules/NarrativeLabView').then((m) => ({ default: m.NarrativeLabView })));
const AIStudioView = React.lazy(() => import('./components/modules/AIStudioView').then((m) => ({ default: m.AIStudioView })));
const AIAuthorView = React.lazy(() => import('./components/modules/AIAuthorView').then((m) => ({ default: m.AIAuthorView })));
const TeamReviewView = React.lazy(() => import('./components/modules/TeamReviewView').then((m) => ({ default: m.TeamReviewView })));
const PipelineView = React.lazy(() => import('./components/modules/PipelineView').then((m) => ({ default: m.PipelineView })));
const GalleyView = React.lazy(() => import('./components/modules/GalleyView').then((m) => ({ default: m.GalleyView })));
const PublishingView = React.lazy(() => import('./components/modules/PublishingView').then((m) => ({ default: m.PublishingView })));
const AdminView = React.lazy(() => import('./components/modules/AdminView').then((m) => ({ default: m.AdminView })));
const SettingsView = React.lazy(() => import('./components/modules/SettingsView').then((m) => ({ default: m.SettingsView })));
import { startAppCloudSync } from './lib/sync/appSync';

const FeatureDisabledNotice: React.FC<{ title: string }> = ({ title }) => (
  <div className="p-8 max-w-lg mx-auto">
    <Panel className="p-8 text-center">
      <div className="w-11 h-11 rounded-2xl bg-subtle text-ink-muted border border-line mx-auto flex items-center justify-center mb-3">
        <ShieldOff className="w-5 h-5" />
      </div>
      <h2 className="font-display text-xl font-semibold text-ink">{title} Disabled</h2>
      <p className="text-xs text-ink-secondary mt-2">
        Your workspace administrator has temporarily disabled this module. Contact an admin if you need access restored.
      </p>
    </Panel>
  </div>
);

export function App() {
  const theme = useAppStore((s) => s.theme);
  const activeNav = useAppStore((s) => s.activeNav);
  const focusMode = useAppStore((s) => s.focusMode);

  const { initializing, initialize, session, profile, systemConfig, demoMode, recoveryMode } = useAuthStore();
  const isVerifiedAdmin = useIsVerifiedAdmin();
  const importModalOpen = useStudioToolsStore((s) => s.importModalOpen);
  const importModalKind = useStudioToolsStore((s) => s.importModalKind);
  const closeImportModal = useStudioToolsStore((s) => s.closeImportModal);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (initializing || !session || demoMode) return;
    return startAppCloudSync(session.user.id);
  }, [initializing, session?.user.id, demoMode]);

  // Global shortcut: Cmd/Ctrl + . toggles assistive menus away while writing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '.') {
        e.preventDefault();
        const st = useStudioToolsStore.getState();
        const nextHidden = !st.assistiveMenuHidden;
        st.toggleAssistiveMenu();
        useAppStore.getState().pushToast(
          nextHidden ? 'Assistive menus hidden (⌘. to restore).' : 'Assistive menus restored.',
          'info'
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (initializing) {
    return (
      <div className="h-screen w-screen bg-canvas text-ink flex flex-col items-center justify-center gap-4">
        <FolioLogo />
        <div className="text-xs text-ink-muted animate-pulse">Preparing secure workspace…</div>
      </div>
    );
  }

  // Password recovery links always route straight to the Set New Password screen
  if (recoveryMode) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthGate />
        <ToastContainer />
      </MotionConfig>
    );
  }

  // Gate unauthenticated visitors (unless they chose Demo Preview while enabled & not in maintenance)
  const canUseDemo = demoMode && systemConfig.feature_flags.demo_preview && !systemConfig.maintenance_mode;
  if (!session && !canUseDemo) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthGate />
        <ToastContainer />
      </MotionConfig>
    );
  }

  // Enforce server-side account status for signed-in users
  if (session && profile?.status === 'suspended') {
    return <AccountStatusScreen kind="suspended" />;
  }
  if (session && profile?.status === 'pending') {
    return <AccountStatusScreen kind="pending" />;
  }
  // Enforce maintenance mode for non-admins
  if (systemConfig.maintenance_mode && !isVerifiedAdmin) {
    return <AccountStatusScreen kind="maintenance" />;
  }

  const flags = systemConfig.feature_flags;

  const renderModule = () => {
    if (!isVerifiedAdmin) {
      if (activeNav === 'ai-studio' && !flags.ai_studio) return <FeatureDisabledNotice title="AI Studio" />;
      if (activeNav === 'characters' && !flags.character_atelier) return <FeatureDisabledNotice title="Character Atelier" />;
      if (activeNav === 'team' && !flags.team_review) return <FeatureDisabledNotice title="Team & Review" />;
    }

    switch (activeNav) {
      case 'dashboard':
        return <DashboardView />;
      case 'portfolio':
        return <PortfolioView />;
      case 'library':
        return <LibraryView />;
      case 'manuscript':
        return <ManuscriptView />;
      case 'architect':
        return <ArchitectView />;
      case 'characters':
        return <CharactersView />;
      case 'codex':
        return <CodexView />;
      case 'outsource':
        return <OutsourceView />;
      case 'proofread':
        return <ProofreadView />;
      case 'narrative-lab':
        return <NarrativeLabView />;
      case 'ai-studio':
        return <AIStudioView />;
      case 'ai-author':
        return <AIAuthorView />;
      case 'team':
        return <TeamReviewView />;
      case 'pipeline':
        return <PipelineView />;
      case 'galley':
        return <GalleyView />;
      case 'publishing':
        return <PublishingView />;
      case 'admin':
        return <AdminView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen flex overflow-hidden bg-canvas text-ink">
        {!focusMode && <Sidebar />}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          <TopBar />
          {systemConfig.announcement_enabled && systemConfig.announcement_text.trim() && (
            <div
              className={`no-print px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 border-b ${
                systemConfig.announcement_tone === 'warning'
                  ? 'bg-brass-soft border-brass/30 text-ink'
                  : systemConfig.announcement_tone === 'success'
                    ? 'bg-sage-soft border-sage/30 text-sage'
                    : 'bg-accent-soft border-accent/20 text-accent'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5 shrink-0" />
              <span>{systemConfig.announcement_text}</span>
            </div>
          )}
          <div className="flex-1 overflow-y-auto relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeNav}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="min-h-full"
              >
                <Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-xs text-ink-muted"><span className="animate-pulse">Opening workspace…</span></div>}>
                  {renderModule()}
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <CommandPalette />
        <FocusDock />
        <ReadAloudBar />
        <GlobalStudioModal />
        <ImportDialog
          open={importModalOpen}
          kind={importModalKind}
          onClose={closeImportModal}
          onImported={() => {
            const target: Record<string, any> = {
              manuscript: 'manuscript',
              book: 'portfolio',
              characters: 'characters',
              codex: 'codex',
              tasks: 'pipeline',
              arcs: 'publishing',
              beats: 'architect',
            };
            if (target[importModalKind]) useAppStore.getState().setActiveNav(target[importModalKind]);
          }}
        />
        <AICompanion />
        <ToastContainer />
      </div>
    </MotionConfig>
  );
}

export default App;
