import React from 'react';
import {
  ShieldAlert,
  Link2,
  Fingerprint,
  Users,
  Activity,
  Mic,
  GitBranch,
  Send,
} from 'lucide-react';
import { useActiveBook } from '../../store/useAppStore';
import { NarrativeLabTab, useStudioToolsStore } from '../../store/useStudioToolsStore';
import { Badge, SectionEyebrow } from '../ui/Primitives';
import { GlidingTabBar } from '../ui/TactileMotion';
import { CanonGuardPanel, ChekhovLedgerPanel } from './narrative/CanonAndChekhovPanels';
import { BetaReaderPanel, VoiceDNAPanel } from './narrative/VoiceAndBetaPanels';
import { PacingSeismographPanel, TableReadPanel } from './narrative/PacingAndTableReadPanels';
import { BranchesPanel, SubmissionAndArcPanel } from './narrative/BranchesAndSubmissionPanels';

const TABS: Array<{ id: NarrativeLabTab; label: string; short: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'canon', label: 'Canon Guard', short: 'Canon', icon: ShieldAlert },
  { id: 'chekhov', label: 'Chekhov Ledger', short: 'Chekhov', icon: Link2 },
  { id: 'voice', label: 'Voice DNA', short: 'Voice DNA', icon: Fingerprint },
  { id: 'beta', label: 'Beta Panel', short: 'Beta Panel', icon: Users },
  { id: 'pacing', label: 'Pacing X-Ray', short: 'Pacing', icon: Activity },
  { id: 'table-read', label: 'Table Read', short: 'Table Read', icon: Mic },
  { id: 'branches', label: 'Branches', short: 'Branches', icon: GitBranch },
  { id: 'submission', label: 'Submission & ARC', short: 'ARC & Query', icon: Send },
];

export const NarrativeLabView: React.FC = () => {
  const book = useActiveBook();
  const tab = useStudioToolsStore((s) => s.narrativeLabTab);
  const setTab = useStudioToolsStore((s) => s.setNarrativeLabTab);

  if (!book) return null;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionEyebrow>FOLIO v5.3 · Narrative Intelligence Suite</SectionEyebrow>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink mt-1">
            Narrative Lab
          </h1>
          <p className="text-xs text-ink-secondary mt-1 max-w-2xl">
            Eight story-level intelligence studios unified over <span className="font-medium text-ink">{book.title}</span> — continuity firewall, foreshadowing ledger, dialogue voice DNA, synthetic beta readers, pacing seismograph, multi-cast table read, git-style draft branching, and watermarked ARC submissions.
          </p>
        </div>
        <Badge variant="sage">8 Studios · Live + Offline</Badge>
      </div>

      {/* Tap Pill Glide 8-studio tab rail */}
      <GlidingTabBar
        layoutId="narrative-lab-pill"
        value={tab}
        onChange={setTab}
        tabs={TABS.map((t) => ({ id: t.id, label: t.label, shortLabel: t.short, icon: t.icon }))}
        className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-subtle/80 border border-line"
        buttonClassName="px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium"
      />

      <div>
        {tab === 'canon' && <CanonGuardPanel book={book} />}
        {tab === 'chekhov' && <ChekhovLedgerPanel book={book} />}
        {tab === 'voice' && <VoiceDNAPanel book={book} />}
        {tab === 'beta' && <BetaReaderPanel book={book} />}
        {tab === 'pacing' && <PacingSeismographPanel book={book} />}
        {tab === 'table-read' && <TableReadPanel book={book} />}
        {tab === 'branches' && <BranchesPanel book={book} />}
        {tab === 'submission' && <SubmissionAndArcPanel book={book} />}
      </div>
    </div>
  );
};
