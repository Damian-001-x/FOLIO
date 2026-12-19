import React, { useRef, useState } from 'react';
import { Upload, FileText, FileSpreadsheet, Download, CheckCircle2, AlertTriangle, ClipboardPaste } from 'lucide-react';
import {
  BookProject,
  Character,
  CodexEntry,
  PipelineTask,
  ArcReviewer,
  StoryBeat,
  StoryFramework,
} from '../../types';
import {
  CSV_TEMPLATES,
  ImportKind,
  ParsedManuscript,
  buildBookFromManuscript,
  downloadCsvTemplate,
  parseArcImport,
  parseBeatsImport,
  parseCharactersImport,
  parseCodexImport,
  parseManuscriptFile,
  parseManuscriptText,
  parseTasksImport,
} from '../../lib/import/importers';
import { useAppStore, useActiveBook } from '../../store/useAppStore';
import { Badge, Button, Modal, SectionEyebrow } from '../ui/Primitives';
import { GlidingTabBar, ProgressBtnStatus, ProgressButton } from '../ui/TactileMotion';

interface ImportMeta {
  title: string;
  subtitle: string;
  accept: string;
  formats: string[];
  pastePlaceholder: string;
}

const META: Record<ImportKind, ImportMeta> = {
  manuscript: {
    title: 'Import Manuscript Chapters',
    subtitle: 'Drop a .docx, .epub, .pdf, .md, .txt, or .html draft. Chapters auto-split by headings.',
    accept: '.docx,.epub,.pdf,.md,.markdown,.txt,.html,.htm',
    formats: ['DOCX', 'EPUB', 'PDF', 'MD', 'TXT', 'HTML'],
    pastePlaceholder: '# Chapter 1: Arrival\nThe fog broke at dawn...\n\n# Chapter 2: The Signal\n...',
  },
  book: {
    title: 'Import Book Project',
    subtitle: 'Restore a FOLIO JSON backup or spin up a brand-new book straight from .pdf, .docx, .epub, .md, or .txt.',
    accept: '.json,.pdf,.docx,.epub,.md,.markdown,.txt,.html,.htm',
    formats: ['JSON Backup', 'PDF', 'DOCX', 'EPUB', 'MD', 'TXT'],
    pastePlaceholder: '# My Novel Title\nPaste a Markdown/text manuscript or a FOLIO .json backup…',
  },
  characters: {
    title: 'Import Cast Bible (CSV / JSON)',
    subtitle: 'Bulk-import character dossiers with roles, traits, flaws, virtues, bios, and voice lines.',
    accept: '.csv,.json,text/csv,application/json',
    formats: ['CSV', 'JSON'],
    pastePlaceholder: CSV_TEMPLATES.characters?.content || '',
  },
  codex: {
    title: 'Import World Codex (CSV / JSON)',
    subtitle: 'Bulk-import locations, factions, magic/tech systems, artifacts, history, and glossary terms.',
    accept: '.csv,.json,text/csv,application/json',
    formats: ['CSV', 'JSON'],
    pastePlaceholder: CSV_TEMPLATES.codex?.content || '',
  },
  tasks: {
    title: 'Import Production Tasks (CSV / JSON)',
    subtitle: 'Load FOLIO Linear Sync JSON payloads, issue exports, or spreadsheet task lists into Kanban.',
    accept: '.csv,.json,text/csv,application/json',
    formats: ['Linear JSON', 'CSV', 'JSON'],
    pastePlaceholder: CSV_TEMPLATES.tasks?.content || '',
  },
  arcs: {
    title: 'Import ARC Reviewer List',
    subtitle: 'Upload NetGalley, BookTok, Bookstagram, trade press, or newsletter reviewer lists.',
    accept: '.csv,.json,text/csv,application/json',
    formats: ['CSV', 'JSON'],
    pastePlaceholder: CSV_TEMPLATES.arcs?.content || '',
  },
  beats: {
    title: 'Import Story Beats Outline',
    subtitle: 'Bring in Save the Cat, Three-Act, or custom beat spreadsheets directly into Story Architect.',
    accept: '.csv,.json,text/csv,application/json',
    formats: ['CSV', 'JSON'],
    pastePlaceholder: CSV_TEMPLATES.beats?.content || '',
  },
};

type ParsedPayload =
  | { kind: 'manuscript'; data: ParsedManuscript }
  | { kind: 'book_json'; data: BookProject }
  | { kind: 'book_ms'; data: ParsedManuscript }
  | { kind: 'characters'; data: Character[] }
  | { kind: 'codex'; data: Array<Omit<CodexEntry, 'id'>> }
  | { kind: 'tasks'; data: Array<Omit<PipelineTask, 'id'>> }
  | { kind: 'arcs'; data: Array<Omit<ArcReviewer, 'id'>> }
  | { kind: 'beats'; data: Array<Omit<StoryBeat, 'id'>> };

export const ImportDialog: React.FC<{
  open: boolean;
  kind: ImportKind;
  onClose: () => void;
  onImported?: () => void;
}> = ({ open, kind, onClose, onImported }) => {
  const book = useActiveBook();
  const importBookJson = useAppStore((s) => s.importBookJson);
  const importChapters = useAppStore((s) => s.importChapters);
  const importCharacters = useAppStore((s) => s.importCharacters);
  const importCodexEntries = useAppStore((s) => s.importCodexEntries);
  const importPipelineTasks = useAppStore((s) => s.importPipelineTasks);
  const importArcReviewers = useAppStore((s) => s.importArcReviewers);
  const importBeats = useAppStore((s) => s.importBeats);
  const pushToast = useAppStore((s) => s.pushToast);

  const fileRef = useRef<HTMLInputElement>(null);
  const [sourceTab, setSourceTab] = useState<'file' | 'paste'>('file');
  const [pasteText, setPasteText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState<ParsedPayload | null>(null);
  const [chapterMode, setChapterMode] = useState<'append' | 'replace_active'>('append');
  const [status, setStatus] = useState<ProgressBtnStatus>('idle');

  const meta = META[kind];

  const resetAndClose = () => {
    setSourceTab('file');
    setPasteText('');
    setFileName('');
    setError('');
    setParsed(null);
    setStatus('idle');
    setDragActive(false);
    setChapterMode('append');
    onClose();
  };

  const parseRawText = (text: string, label: string) => {
    setError('');
    setFileName(label);
    try {
      if (!text.trim()) throw new Error('File or pasted text is empty.');
      if (kind === 'manuscript') {
        const ms = parseManuscriptText(text, label.replace(/\.[^.]+$/, '') || 'Imported Draft');
        if (ms.chapters.length === 0) throw new Error('No readable prose found.');
        setParsed({ kind: 'manuscript', data: ms });
        return;
      }
      if (kind === 'book') {
        if (text.trim().startsWith('{')) {
          const obj = JSON.parse(text);
          if (obj && Array.isArray(obj.chapters)) {
            setParsed({ kind: 'book_json', data: obj as BookProject });
            return;
          }
        }
        const ms = parseManuscriptText(text, label.replace(/\.[^.]+$/, '') || 'Imported Book');
        if (ms.chapters.length === 0) throw new Error('Could not find chapters or a valid FOLIO JSON book.');
        setParsed({ kind: 'book_ms', data: ms });
        return;
      }
      if (kind === 'characters') {
        const list = parseCharactersImport(text, label);
        if (list.length === 0) throw new Error('No characters found. Expected a "name" column or JSON array.');
        setParsed({ kind: 'characters', data: list });
        return;
      }
      if (kind === 'codex') {
        const list = parseCodexImport(text, label);
        if (list.length === 0) throw new Error('No codex entries found. Expected a "name" column or JSON array.');
        setParsed({ kind: 'codex', data: list });
        return;
      }
      if (kind === 'tasks') {
        const list = parseTasksImport(text, label, book.team[0]?.id || '');
        if (list.length === 0) throw new Error('No tasks found. Expected "title" column or Linear Sync JSON.');
        setParsed({ kind: 'tasks', data: list });
        return;
      }
      if (kind === 'arcs') {
        const list = parseArcImport(text, label);
        if (list.length === 0) throw new Error('No ARC reviewers found. Expected a "name" column.');
        setParsed({ kind: 'arcs', data: list });
        return;
      }
      if (kind === 'beats') {
        const list = parseBeatsImport(text, label, book.activeFramework as StoryFramework);
        if (list.length === 0) throw new Error('No story beats found. Expected a "label" or "title" column.');
        setParsed({ kind: 'beats', data: list });
      }
    } catch (e) {
      setParsed(null);
      setError(e instanceof Error ? e.message : 'Unable to parse input.');
    }
  };

  const handleFile = async (file: File) => {
    setError('');
    setFileName(file.name);
    try {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (kind === 'manuscript' || (kind === 'book' && ext !== 'json')) {
        const ms = await parseManuscriptFile(file);
        setParsed(kind === 'book' ? { kind: 'book_ms', data: ms } : { kind: 'manuscript', data: ms });
        return;
      }
      const text = await file.text();
      parseRawText(text, file.name);
    } catch (e) {
      setParsed(null);
      setError(e instanceof Error ? e.message : 'Failed to read file.');
    }
  };

  const countLabel = (): string => {
    if (!parsed) return 'Import';
    if (parsed.kind === 'manuscript') return chapterMode === 'replace_active' ? 'Replace Active Chapter' : `Import ${parsed.data.chapters.length} Chapters`;
    if (parsed.kind === 'book_json') return 'Import Book Portfolio';
    if (parsed.kind === 'book_ms') return `Create Book (${parsed.data.chapters.length} ch)`;
    return `Import ${parsed.data.length} ${kind === 'arcs' ? 'Reviewers' : kind === 'beats' ? 'Beats' : kind === 'codex' ? 'Entries' : kind === 'tasks' ? 'Tasks' : 'Characters'}`;
  };

  const commitImport = () => {
    if (!parsed) return;
    setStatus('working');
    try {
      if (parsed.kind === 'manuscript') {
        importChapters(parsed.data.chapters, chapterMode);
      } else if (parsed.kind === 'book_json') {
        importBookJson(parsed.data);
      } else if (parsed.kind === 'book_ms') {
        const created = buildBookFromManuscript(parsed.data, book.metadata.authorName || 'Author');
        importBookJson(created);
      } else if (parsed.kind === 'characters') {
        importCharacters(parsed.data);
      } else if (parsed.kind === 'codex') {
        importCodexEntries(parsed.data);
      } else if (parsed.kind === 'tasks') {
        importPipelineTasks(parsed.data);
      } else if (parsed.kind === 'arcs') {
        importArcReviewers(parsed.data);
      } else if (parsed.kind === 'beats') {
        importBeats(parsed.data);
      }
      setStatus('done');
      onImported?.();
      setTimeout(resetAndClose, 520);
    } catch (e) {
      setStatus('idle');
      pushToast(e instanceof Error ? e.message : 'Import failed.', 'error');
    }
  };

  return (
    <Modal open={open} onClose={resetAndClose} title={meta.title} maxWidth="max-w-2xl">
      <div className="space-y-4">
        <p className="text-xs text-ink-secondary leading-relaxed">{meta.subtitle}</p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <GlidingTabBar
            layoutId={`import-src-${kind}`}
            value={sourceTab}
            onChange={setSourceTab}
            tabs={[
              { id: 'file', label: 'Upload File', icon: Upload },
              { id: 'paste', label: 'Paste Text / CSV', icon: ClipboardPaste },
            ]}
            className="flex p-1 bg-subtle rounded-xl border border-line text-xs"
            buttonClassName="px-3 py-1 rounded-lg font-medium"
            pillClassName="bg-surface shadow-sm rounded-lg"
            activeTextClassName="text-ink"
            inactiveTextClassName="text-ink-muted hover:text-ink"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {meta.formats.map((f) => (
              <Badge key={f} variant="outline">{f}</Badge>
            ))}
            {CSV_TEMPLATES[kind] && (
              <button
                type="button"
                onClick={() => downloadCsvTemplate(kind)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-accent/30 bg-accent-soft/60 text-accent text-[11px] font-medium hover:bg-accent-soft transition-colors"
              >
                <Download className="w-3 h-3" /> CSV Template
              </button>
            )}
          </div>
        </div>

        {sourceTab === 'file' ? (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            onClick={() => fileRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-7 text-center transition-all ${
              dragActive
                ? 'border-accent bg-accent-soft/45 scale-[1.01]'
                : 'border-line-strong bg-canvas hover:border-accent/45 hover:bg-subtle/40'
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept={meta.accept}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = '';
              }}
            />
            {kind === 'manuscript' || kind === 'book' ? (
              <FileText className="w-7 h-7 mx-auto text-accent mb-2 opacity-85" />
            ) : (
              <FileSpreadsheet className="w-7 h-7 mx-auto text-accent mb-2 opacity-85" />
            )}
            <div className="text-xs font-semibold text-ink">
              {fileName ? `Loaded: ${fileName}` : 'Drop file here or click to browse'}
            </div>
            <div className="text-[11px] text-ink-muted mt-1">
              Parsed 100% locally in your browser — nothing leaves your device.
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={meta.pastePlaceholder}
              className="w-full px-3 py-2.5 rounded-xl bg-canvas border border-line font-mono text-[11.5px] text-ink outline-none focus:border-accent/50"
            />
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => parseRawText(pasteText, 'pasted-input')}>
                Preview Parsed Items
              </Button>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-danger-soft border border-danger/25 text-danger text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Live Preview */}
        {parsed && (
          <div className="rounded-2xl border border-sage/30 bg-sage-soft/25 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sage text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Ready to import</span>
              </div>
              {parsed.kind === 'manuscript' && (
                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChapterMode('append')}
                    className={`px-2 py-0.5 rounded-md border ${chapterMode === 'append' ? 'bg-surface border-accent/40 text-accent font-medium' : 'border-transparent text-ink-muted'}`}
                  >
                    Append chapters
                  </button>
                  <button
                    type="button"
                    onClick={() => setChapterMode('replace_active')}
                    className={`px-2 py-0.5 rounded-md border ${chapterMode === 'replace_active' ? 'bg-surface border-accent/40 text-accent font-medium' : 'border-transparent text-ink-muted'}`}
                  >
                    Replace active chapter
                  </button>
                </div>
              )}
            </div>

            {parsed.kind === 'manuscript' || parsed.kind === 'book_ms' ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink">
                  <span className="font-semibold">{parsed.data.title}</span>
                  <Badge variant="sage">{parsed.data.format}</Badge>
                  <Badge>{parsed.data.chapters.length} chapters</Badge>
                  <Badge variant="brass">{parsed.data.totalWords.toLocaleString()} words</Badge>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                  {parsed.data.chapters.slice(0, 12).map((ch, i) => (
                    <div key={i} className="flex items-center justify-between text-[11px] bg-surface/80 border border-line rounded-lg px-2.5 py-1">
                      <span className="truncate font-medium text-ink">{i + 1}. {ch.title}</span>
                      <span className="text-ink-muted font-mono shrink-0 ml-2">{ch.wordCount.toLocaleString()} w</span>
                    </div>
                  ))}
                  {parsed.data.chapters.length > 12 && (
                    <div className="text-[10.5px] text-ink-muted px-2">+{parsed.data.chapters.length - 12} more chapters</div>
                  )}
                </div>
              </div>
            ) : parsed.kind === 'book_json' ? (
              <div className="text-xs text-ink space-y-1">
                <div className="font-semibold">{parsed.data.title}</div>
                <div className="text-[11px] text-ink-secondary">
                  {parsed.data.chapters.length} chapters · {parsed.data.characters?.length || 0} cast · {parsed.data.codex?.length || 0} codex entries
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <SectionEyebrow>Preview ({parsed.data.length} records)</SectionEyebrow>
                <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                  {parsed.data.slice(0, 10).map((item: any, i: number) => (
                    <div key={i} className="flex items-center justify-between gap-2 text-[11px] bg-surface/80 border border-line rounded-lg px-2.5 py-1.5">
                      <span className="font-medium text-ink truncate">{item.name || item.title || item.label}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {(item.role || item.category || item.stage || item.platform || item.act) && (
                          <Badge variant="outline" className="capitalize">
                            {item.role || item.category || item.stage || item.platform || item.act}
                          </Badge>
                        )}
                        {item.priority && <Badge variant="brass">{item.priority}</Badge>}
                      </div>
                    </div>
                  ))}
                  {parsed.data.length > 10 && (
                    <div className="text-[10.5px] text-ink-muted px-2">+{parsed.data.length - 10} more records</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
          <Button variant="ghost" size="sm" onClick={resetAndClose}>Cancel</Button>
          <ProgressButton
            status={status}
            disabled={!parsed}
            onClick={commitImport}
            idleLabel={countLabel()}
            workingLabel="Importing…"
            doneLabel="Imported"
            icon={<Upload className="w-3.5 h-3.5" />}
            size="sm"
          />
        </div>
      </div>
    </Modal>
  );
};
