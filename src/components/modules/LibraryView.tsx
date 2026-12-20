import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownAZ, ArrowLeft, Bookmark, BookOpen, BookOpenCheck, Check, ChevronDown,
  Cloud, Download, FileText, Globe, HardDrive, Headphones, Library, Loader2, LockKeyhole,
  Minus, MoreHorizontal, PanelRightClose, Plus, Search, Settings2, ShieldCheck,
  SlidersHorizontal, Sparkles, Upload, X, Trash2, Clock3,
} from 'lucide-react';
import { parseManuscriptFile } from '../../lib/import/importers';
import { useAuthStore } from '../../store/useAuthStore';
import { useAppStore } from '../../store/useAppStore';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';
import {
  deleteCloudBook, deleteDeviceBook, formatFileSize, getCloudBookBlob, getDeviceBookBlob,
  LibraryBook, LibraryStorage, listCloudBooks, listDeviceBooks, saveCloudBook, saveDeviceBook,
  updateCloudBook, getPreferredLibraryStorage, setPreferredLibraryStorage,
} from '../../lib/library/libraryStore';

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ACCEPT = '.pdf,.epub,.docx,.md,.markdown,.txt,.html,.htm';
const SUPPORTED = ['pdf', 'epub', 'docx', 'md', 'markdown', 'txt', 'html', 'htm'];
const COVER_STYLES = [
  'from-[#263c38] via-[#435a4c] to-[#a67f50]',
  'from-[#342b3e] via-[#6c4c61] to-[#c18f74]',
  'from-[#1e3449] via-[#3e6680] to-[#d0a46d]',
  'from-[#493931] via-[#85644a] to-[#d0b17a]',
  'from-[#26333e] via-[#49515e] to-[#b08b5e]',
];

type ReaderDocument = { title: string; author: string; chapters: Array<{ title: string; content: string }> };

function coverClass(book: LibraryBook) {
  let n = 0;
  for (const ch of book.id) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return COVER_STYLES[n % COVER_STYLES.length];
}

function prettyFormat(book: LibraryBook) {
  const ext = book.fileName.split('.').pop()?.toUpperCase() || 'BOOK';
  return ext === 'MARKDOWN' ? 'MD' : ext;
}

function excerptFromBook(book: LibraryBook) {
  const words = book.title.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 3).map((word) => word[0]).join('').toUpperCase() || 'F';
}

export const LibraryView: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const pushToast = useAppStore((s) => s.pushToast);
  const fileInput = useRef<HTMLInputElement>(null);
  const readerScrollRef = useRef<HTMLDivElement>(null);
  const saveProgressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [storage, setStorage] = useState<LibraryStorage>(() => getPreferredLibraryStorage());
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'reading' | 'finished'>('all');
  const [sort, setSort] = useState<'recent' | 'title'>('recent');
  const [activeBook, setActiveBook] = useState<LibraryBook | null>(null);
  const [readerDoc, setReaderDoc] = useState<ReaderDocument | null>(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [readerLoading, setReaderLoading] = useState(false);
  const [fontSize, setFontSize] = useState(19);
  const [noteDraft, setNoteDraft] = useState('');
  const [menuBookId, setMenuBookId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const chooseStorage = (mode: LibraryStorage) => {
    setStorage(mode);
    setPreferredLibraryStorage(mode);
  };

  const reload = useCallback(async (mode = storage) => {
    if (mode === 'cloud' && !session?.user?.id) {
      setBooks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setBooks(mode === 'device' ? await listDeviceBooks() : await listCloudBooks());
    } catch (error) {
      setBooks([]);
      pushToast(`Could not open ${mode === 'device' ? 'device' : 'cloud'} library: ${error instanceof Error ? error.message : 'Please try again.'}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [storage, pushToast, session?.user?.id]);

  useEffect(() => { void reload(storage); }, [storage, reload]);

  const filteredBooks = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return books.filter((book) => {
      const matchesText = !needle || `${book.title} ${book.author} ${book.fileName}`.toLocaleLowerCase().includes(needle);
      const matchesFilter = filter === 'all' || (filter === 'finished' ? book.isFinished : !book.isFinished);
      return matchesText && matchesFilter;
    }).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : b.updatedAt.localeCompare(a.updatedAt));
  }, [books, query, filter, sort]);

  const saveBook = async (book: LibraryBook, blob?: Blob) => {
    const next = { ...book, updatedAt: new Date().toISOString() };
    if (next.storage === 'device') {
      const data = blob || await getDeviceBookBlob(next.id);
      await saveDeviceBook(next, data);
    } else {
      await updateCloudBook(next);
    }
    setBooks((current) => current.map((item) => item.id === next.id ? next : item));
    setActiveBook(next);
    return next;
  };

  const addBook = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!SUPPORTED.includes(ext)) {
      pushToast('Choose a PDF, EPUB, DOCX, Markdown, TXT, or HTML book file.', 'warning');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      pushToast('This file is over the 50 MB library limit.', 'warning');
      return;
    }
    if (storage === 'cloud' && !session?.user?.id) {
      pushToast('Sign in to your FOLIO account to save books to your private cloud library.', 'warning');
      return;
    }
    setUploading(true);
    try {
      let parsed: ReaderDocument | null = null;
      let pdfMeta: { title: string; author: string } | null = null;
      if (ext !== 'pdf') {
        const result = await parseManuscriptFile(file);
        parsed = { title: result.title, author: result.author, chapters: result.chapters.map((chapter) => ({ title: chapter.title, content: chapter.content })) };
      } else {
        const { readPdfMetadata } = await import('../../lib/import/pdf');
        pdfMeta = await readPdfMetadata(file).catch(() => null);
      }
      const base = file.name.replace(/\.(pdf|epub|docx|md|markdown|txt|html?)$/i, '').replace(/[_-]+/g, ' ').trim();
      const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `library-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const book: LibraryBook = {
        id,
        title: parsed?.title && !/^untitled|^imported draft$/i.test(parsed.title) ? parsed.title : (pdfMeta?.title || base || 'Untitled book'),
        author: parsed?.author && parsed.author !== 'Author' ? parsed.author : (pdfMeta?.author || 'Unknown author'),
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSize: file.size,
        storage,
        progress: 0,
        isFinished: false,
        isGlobal: false,
        note: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (storage === 'device') await saveDeviceBook(book, file);
      else await saveCloudBook(book, file, session!.user.id);
      setBooks((current) => [book, ...current]);
      setReaderDoc(parsed);
      pushToast(`“${book.title}” is on your ${storage === 'device' ? 'device' : 'cloud'} shelf.`, 'success');
    } catch (error) {
      pushToast(`Could not save this book: ${error instanceof Error ? error.message : 'Unsupported or damaged file.'}`, 'error');
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const openBook = async (book: LibraryBook) => {
    setReaderLoading(true);
    setActiveBook(book);
    setReaderDoc(null);
    setPdfUrl((old) => { if (old) URL.revokeObjectURL(old); return ''; });
    setNoteDraft(book.note || '');
    try {
      const blob = book.storage === 'device' ? await getDeviceBookBlob(book.id) : await getCloudBookBlob(book);
      const ext = book.fileName.split('.').pop()?.toLowerCase();
      const file = new File([blob], book.fileName, { type: book.fileType });
      if (ext === 'pdf') {
        // Extract real text so the PDF reads like every other book; fall back to
        // the native viewer for scanned or encrypted files with no text layer.
        let handled = false;
        try {
          const { parsePdfFile } = await import('../../lib/import/pdf');
          const parsed = await parsePdfFile(file);
          if (parsed.chapters.some((chapter) => chapter.content.trim())) {
            setReaderDoc({ title: parsed.title || book.title, author: parsed.author || book.author, chapters: parsed.chapters.map((chapter) => ({ title: chapter.title, content: chapter.content })) });
            handled = true;
          }
        } catch {
          // Parsing failed — use the browser's own PDF viewer below.
        }
        if (!handled) setPdfUrl(URL.createObjectURL(blob));
      } else {
        const parsed = await parseManuscriptFile(file);
        setReaderDoc({ title: parsed.title || book.title, author: parsed.author || book.author, chapters: parsed.chapters.map((chapter) => ({ title: chapter.title, content: chapter.content })) });
      }
      if (!book.isFinished && book.progress === 0) {
        const updated = { ...book, progress: 1, updatedAt: new Date().toISOString() };
        setBooks((current) => current.map((item) => item.id === book.id ? updated : item));
        setActiveBook(updated);
        if (updated.storage === 'cloud') void updateCloudBook(updated).catch(() => {});
        else void getDeviceBookBlob(updated.id).then((blob) => saveDeviceBook(updated, blob)).catch(() => {});
      }
    } catch (error) {
      pushToast(`Could not open “${book.title}”: ${error instanceof Error ? error.message : 'Try re-uploading the file.'}`, 'error');
      setActiveBook(null);
    } finally {
      setReaderLoading(false);
    }
  };

  const closeReader = () => {
    setActiveBook(null);
    setReaderDoc(null);
    setPdfUrl((old) => { if (old) URL.revokeObjectURL(old); return ''; });
  };

  const setProgress = (value: number) => {
    if (!activeBook) return;
    const progress = Math.max(0, Math.min(100, Math.round(value)));
    const next = { ...activeBook, progress, isFinished: progress >= 100 };
    setActiveBook(next);
    setBooks((current) => current.map((item) => item.id === next.id ? next : item));
    if (saveProgressTimer.current) clearTimeout(saveProgressTimer.current);
    saveProgressTimer.current = setTimeout(() => {
      void saveBook(next).catch((error) => pushToast(`Reading progress could not be saved: ${error instanceof Error ? error.message : 'Please retry.'}`, 'error'));
    }, 500);
  };

  const deleteBook = async (book: LibraryBook) => {
    if (!window.confirm(`Remove “${book.title}” from your ${book.storage === 'device' ? 'device' : 'cloud'} library?`)) return;
    try {
      if (book.storage === 'device') await deleteDeviceBook(book.id); else await deleteCloudBook(book);
      setBooks((current) => current.filter((item) => item.id !== book.id));
      if (activeBook?.id === book.id) closeReader();
      pushToast('Book removed from your library.', 'success');
    } catch (error) {
      pushToast(`Could not remove this book: ${error instanceof Error ? error.message : 'Please retry.'}`, 'error');
    }
  };

  const saveNote = async () => {
    if (!activeBook) return;
    try {
      await saveBook({ ...activeBook, note: noteDraft });
      pushToast('Reading note saved.', 'success');
    } catch (error) {
      pushToast(`Note could not be saved: ${error instanceof Error ? error.message : 'Please retry.'}`, 'error');
    }
  };

  const onReaderScroll = () => {
    const el = readerScrollRef.current;
    if (!el || !readerDoc || activeBook?.isFinished) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max > 0) setProgress(Math.max(activeBook?.progress || 1, Math.round((el.scrollTop / max) * 100)));
  };

  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); if (saveProgressTimer.current) clearTimeout(saveProgressTimer.current); }, [pdfUrl]);

  const formatCount = (n: number) => n.toLocaleString();

  return (
    <div className="min-h-full px-4 sm:px-6 lg:px-9 py-7 lg:py-9 max-w-[1500px] mx-auto">
      <input ref={fileInput} className="hidden" type="file" accept={ACCEPT} onChange={(event) => { const file = event.target.files?.[0]; if (file) void addBook(file); }} />
      <AnimatePresence>
        {activeBook && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] bg-[#191816] text-[#eae4da] flex flex-col">
            <header className="h-14 shrink-0 px-4 sm:px-7 border-b border-white/10 flex items-center justify-between gap-3 bg-[#211f1c]">
              <div className="flex items-center gap-3 min-w-0">
                <button onClick={closeReader} className="p-2 rounded-lg hover:bg-white/10 text-white/70" aria-label="Back to library"><ArrowLeft className="w-4 h-4" /></button>
                <span className="w-px h-6 bg-white/15" />
                <div className="min-w-0"><p className="font-display text-sm sm:text-base truncate text-white">{activeBook.title}</p><p className="text-[10px] text-white/50 truncate">{activeBook.author} · {prettyFormat(activeBook)}</p></div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeBook.storage === 'cloud' ? <Cloud className="w-3.5 h-3.5 text-sky-300" /> : <HardDrive className="w-3.5 h-3.5 text-amber-200" />}
                {!pdfUrl && <><button onClick={() => setFontSize((v) => Math.max(15, v - 1))} title="Decrease type size" className="p-2 rounded-lg hover:bg-white/10"><Minus className="w-4 h-4" /></button><button onClick={() => setFontSize((v) => Math.min(27, v + 1))} title="Increase type size" className="p-2 rounded-lg hover:bg-white/10"><Plus className="w-4 h-4" /></button></>}
                <button onClick={() => { void saveBook({ ...activeBook, isFinished: !activeBook.isFinished, progress: activeBook.isFinished ? activeBook.progress : 100 }).then((next) => setProgress(next.progress)); }} className="hidden sm:inline-flex items-center gap-1.5 text-[11px] border border-white/15 rounded-lg px-3 py-2 hover:bg-white/10">{activeBook.isFinished ? <><Check className="w-3.5 h-3.5" /> Finished</> : <><Bookmark className="w-3.5 h-3.5" /> Mark finished</>}</button>
                <button onClick={closeReader} className="p-2 rounded-lg hover:bg-white/10 text-white/60" aria-label="Close reader"><X className="w-4 h-4" /></button>
              </div>
            </header>
            <div className="h-1 bg-white/10 shrink-0"><div className="h-full bg-[#c79c65] transition-all" style={{ width: `${activeBook.progress}%` }} /></div>
            <div className="flex-1 min-h-0 flex">
              <main ref={readerScrollRef} onScroll={onReaderScroll} className="flex-1 overflow-y-auto">
                {readerLoading ? <div className="h-full flex items-center justify-center text-white/60 gap-2 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Opening your book…</div> : pdfUrl ? <iframe src={pdfUrl} title={`Read ${activeBook.title}`} className="w-full h-full min-h-[70vh] bg-[#292724]" /> : readerDoc ? (
                  <article className="max-w-[760px] mx-auto px-6 sm:px-12 py-14 sm:py-20 font-serif" style={{ fontSize: `${fontSize}px`, lineHeight: 1.95 }}>
                    <div className="mb-16 pb-10 border-b border-white/10 text-center">
                      <p className="text-[10px] uppercase tracking-[0.22em] text-[#c79c65] mb-5">{prettyFormat(activeBook)} · FOLIO READER</p>
                      <h1 className="font-display text-4xl sm:text-5xl leading-tight text-[#f5efe5]">{readerDoc.title || activeBook.title}</h1>
                      <p className="mt-4 text-sm text-white/55">{readerDoc.author || activeBook.author}</p>
                    </div>
                    {readerDoc.chapters.map((chapter, index) => (
                      <section key={`${index}-${chapter.title}`} className="mb-14">
                        {chapter.title && !/^untitled chapter$/i.test(chapter.title) && <h2 className="font-display text-2xl text-[#e9d4b7] mb-7">{chapter.title}</h2>}
                        {chapter.content.split(/\n\s*\n/).filter((p) => p.trim()).map((paragraph, pIndex) => <p key={pIndex} className="mb-5 whitespace-pre-wrap text-[#e5dfd6]/95">{paragraph.trim()}</p>)}
                      </section>
                    ))}
                    {!readerDoc.chapters.length && <p className="text-sm text-white/65">No readable text was found in this file.</p>}
                    <div className="text-center pt-8 pb-24 text-[10px] uppercase tracking-[0.2em] text-white/30">End of source</div>
                  </article>
                ) : null}
              </main>
              <aside className="hidden xl:flex w-[310px] shrink-0 border-l border-white/10 bg-[#211f1c] flex-col p-5 gap-5 overflow-y-auto">
                <div><SectionEyebrow>Reading desk</SectionEyebrow><h2 className="font-display text-xl mt-2 text-white">Keep your place.</h2><p className="text-xs leading-relaxed text-white/50 mt-1">Your reading progress and private notes stay with this copy.</p></div>
                <div className="rounded-xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="flex items-center justify-between text-xs mb-3"><span className="text-white/55">Progress</span><strong className="text-[#dfbc8b]">{activeBook.progress}%</strong></div>
                  <input aria-label="Reading progress" type="range" min="0" max="100" value={activeBook.progress} onChange={(e) => setProgress(Number(e.target.value))} className="w-full accent-[#c79c65]" />
                  <div className="flex justify-between text-[10px] text-white/35 mt-1"><span>Start</span><span>Finish</span></div>
                </div>
                <button
                  type="button"
                  onClick={() => void saveBook({ ...activeBook, isGlobal: !activeBook.isGlobal })}
                  className={`rounded-xl border p-4 text-left transition-colors ${activeBook.isGlobal ? 'border-[#c79c65]/60 bg-[#c79c65]/10' : 'border-white/10 bg-white/[0.035] hover:bg-white/[0.06]'}`}
                >
                  <span className="flex items-start gap-2.5">
                    <span className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${activeBook.isGlobal ? 'bg-[#c79c65] border-[#c79c65] text-[#211f1c]' : 'border-white/25'}`}>
                      {activeBook.isGlobal && <Check className="w-3 h-3" />}
                    </span>
                    <span>
                      <span className="flex items-center gap-1.5 text-xs font-medium text-white/85"><Globe className="w-3.5 h-3.5" /> Global book</span>
                      <span className="block text-[10px] leading-relaxed text-white/45 mt-1">Internet-referenced: plot point outsourcing for this book is grounded in real web sources.</span>
                    </span>
                  </span>
                </button>
                <div className="flex-1 flex flex-col min-h-[180px]"><label className="text-[11px] font-medium text-white/70 mb-2">Private reading note</label><textarea value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="A thought, quote, or idea to revisit…" className="flex-1 min-h-[150px] resize-none rounded-xl border border-white/10 bg-black/15 p-3 text-xs leading-relaxed text-white placeholder:text-white/30 outline-none focus:border-[#c79c65]/60" /><button onClick={() => void saveNote()} className="mt-2 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 text-xs text-white/80">Save note</button></div>
                <div className="flex items-center gap-2 text-[10px] text-white/35"><ShieldCheck className="w-3.5 h-3.5" /> {activeBook.storage === 'cloud' ? 'Private to your FOLIO account' : 'Stored only in this browser'}</div>
              </aside>
            </div>
            <footer className="xl:hidden h-12 px-4 border-t border-white/10 flex items-center gap-3 bg-[#211f1c]"><span className="text-[10px] text-white/45">Reading progress</span><input aria-label="Reading progress" type="range" min="0" max="100" value={activeBook.progress} onChange={(e) => setProgress(Number(e.target.value))} className="flex-1 accent-[#c79c65]" /><span className="text-[11px] tabular-nums text-[#dfbc8b]">{activeBook.progress}%</span><button onClick={() => void saveBook({ ...activeBook, isFinished: !activeBook.isFinished, progress: activeBook.isFinished ? activeBook.progress : 100 }).then((next) => setProgress(next.progress))} className="text-[10px] px-2 py-1 rounded bg-white/10">{activeBook.isFinished ? 'Finished' : 'Finish'}</button></footer>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-7">
        <div><SectionEyebrow>Reading room · source library</SectionEyebrow><div className="flex items-center gap-3 mt-2"><div className="w-10 h-10 rounded-xl bg-[#ebe2d3] text-[#66543d] flex items-center justify-center"><Library className="w-5 h-5" /></div><div><h1 className="font-display text-3xl sm:text-[38px] font-semibold tracking-tight text-ink">Reading Library</h1><p className="text-xs text-ink-secondary mt-1">A considered shelf for the books that inform your work.</p></div></div></div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-subtle border border-line rounded-xl" role="tablist" aria-label="Library storage location">
            <button type="button" role="tab" aria-selected={storage === 'device'} aria-pressed={storage === 'device'} onClick={() => chooseStorage('device')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-medium transition-colors ${storage === 'device' ? 'bg-surface text-ink shadow-sm ring-1 ring-line-strong' : 'text-ink-muted hover:text-ink'}`}><HardDrive className="w-3.5 h-3.5" /> This device{storage === 'device' && <Check className="w-3 h-3 text-sage" />}</button>
            <button type="button" role="tab" aria-selected={storage === 'cloud'} aria-pressed={storage === 'cloud'} onClick={() => chooseStorage('cloud')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-medium transition-colors ${storage === 'cloud' ? 'bg-surface text-ink shadow-sm ring-1 ring-line-strong' : 'text-ink-muted hover:text-ink'}`}><Cloud className="w-3.5 h-3.5" /> Cloud{storage === 'cloud' && <Check className="w-3 h-3 text-sage" />}</button>
          </div>
          <Button variant="primary" size="md" onClick={() => fileInput.current?.click()} disabled={uploading || (storage === 'cloud' && !session?.user?.id)}><Upload className="w-4 h-4" /> {uploading ? 'Saving…' : storage === 'cloud' && !session?.user?.id ? 'Sign in for cloud' : 'Add a book'}</Button>
        </div>
        <p role="status" className="text-[11px] text-ink-muted -mt-2">New books save to <strong className="text-ink-secondary">{storage === 'device' ? 'This device' : 'Cloud'}</strong>. Changing this shelf does not move books already stored elsewhere.</p>
        <p className="text-[10px] text-ink-muted -mt-1">Supports PDF, EPUB, DOCX, Markdown, TXT, and HTML · up to 50 MB each.</p>
      </div>

      <Panel className="relative overflow-hidden mb-7 border-[#d6c7af] dark:border-line bg-[#f4efe6] dark:bg-surface">
        <div className="absolute -right-8 -top-12 w-64 h-64 rounded-full bg-[#d7c6a7]/20 blur-2xl pointer-events-none" />
        <div className="relative p-5 sm:p-7 flex flex-col md:flex-row md:items-center gap-5">
          <div className="flex-1"><div className="flex items-center gap-2 text-[#806843] dark:text-brass"><Sparkles className="w-4 h-4" /><span className="text-[10px] uppercase tracking-[.18em] font-semibold">A private reference shelf</span></div><h2 className="font-display text-2xl sm:text-[28px] text-[#332e27] dark:text-ink mt-2">Read deeply. Keep the thread.</h2><p className="text-xs sm:text-sm leading-relaxed text-[#71685b] dark:text-ink-secondary mt-2 max-w-[700px]">Bring your own source books, settle into a quiet reader, and leave a note for the next time an idea finds its way back.</p></div>
          <div className="shrink-0 flex items-center gap-2 sm:gap-3">
            <div className="px-3.5 py-3 rounded-xl border border-[#d6c7af] dark:border-line bg-white/45 dark:bg-subtle/50"><div className="text-[10px] uppercase tracking-wider text-[#91816a] dark:text-ink-muted">On this shelf</div><div className="font-display text-2xl text-[#3e382f] dark:text-ink mt-0.5">{books.length}<span className="text-xs font-sans text-[#91816a] ml-1">books</span></div></div>
            <div className="px-3.5 py-3 rounded-xl border border-[#d6c7af] dark:border-line bg-white/45 dark:bg-subtle/50"><div className="text-[10px] uppercase tracking-wider text-[#91816a] dark:text-ink-muted">In progress</div><div className="font-display text-2xl text-[#3e382f] dark:text-ink mt-0.5">{books.filter((book) => book.progress > 0 && !book.isFinished).length}<span className="text-xs font-sans text-[#91816a] ml-1">books</span></div></div>
          </div>
        </div>
      </Panel>

      <div onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }} onDrop={(e) => { e.preventDefault(); setDragOver(false); const file = e.dataTransfer.files?.[0]; if (file) void addBook(file); }} className={`rounded-2xl transition-all ${dragOver ? 'ring-2 ring-accent ring-offset-4 ring-offset-canvas' : ''}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2"><BookOpenCheck className="w-4 h-4 text-ink-muted" /><h2 className="font-display text-xl font-semibold text-ink">Your shelf</h2><span className="text-[10px] text-ink-muted rounded-full bg-subtle px-2 py-0.5">{filteredBooks.length}</span></div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative"><Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a title or author…" className="w-[190px] sm:w-[220px] rounded-lg border border-line bg-surface py-2 pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted outline-none focus:border-accent/50" /></div>
            <select value={filter} onChange={(e) => setFilter(e.target.value as any)} aria-label="Filter library" className="rounded-lg border border-line bg-surface px-2.5 py-2 text-xs text-ink-secondary"><option value="all">All books</option><option value="reading">In progress</option><option value="finished">Finished</option></select>
            <button onClick={() => setSort((value) => value === 'recent' ? 'title' : 'recent')} title={sort === 'recent' ? 'Sort by title' : 'Sort by recent'} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs text-ink-secondary hover:text-ink">{sort === 'recent' ? <Clock3 className="w-3.5 h-3.5" /> : <ArrowDownAZ className="w-3.5 h-3.5" />}{sort === 'recent' ? 'Recent' : 'A–Z'}</button>
          </div>
        </div>

        {storage === 'cloud' && !session?.user?.id && <div className="flex items-start gap-3 rounded-xl border border-sky-200/70 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/20 p-3.5 mb-4"><LockKeyhole className="w-4 h-4 text-sky-700 dark:text-sky-300 mt-0.5 shrink-0" /><div><p className="text-xs font-semibold text-sky-900 dark:text-sky-100">Sign in to use your private cloud shelf</p><p className="text-[11px] text-sky-800/75 dark:text-sky-200/65 mt-0.5">Cloud books are private to your account and sync across devices. Device books remain available without signing in.</p></div></div>}
        {dragOver && <div className="mb-4 rounded-xl border-2 border-dashed border-accent bg-accent-soft/70 p-4 text-center text-xs font-medium text-accent">Drop the book here to add it to your {storage === 'device' ? 'device' : 'cloud'} library</div>}

        {loading ? <div className="min-h-[220px] flex items-center justify-center gap-2 text-xs text-ink-muted"><Loader2 className="w-4 h-4 animate-spin" /> Setting your shelf…</div> : filteredBooks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface/40 px-5 py-14 text-center">
            <div className="relative mx-auto mb-4 w-[90px] h-[68px]"><div className="absolute left-4 top-2 w-11 h-[58px] rounded-r-md bg-[#d8c7a9] rotate-[-13deg] shadow-sm" /><div className="absolute left-8 top-0 w-11 h-[60px] rounded-r-md bg-[#7c8a77] rotate-[8deg] shadow-md flex items-center justify-center"><BookOpen className="w-5 h-5 text-white/80" /></div></div>
            <h3 className="font-display text-2xl text-ink">{query ? 'No matching books' : storage === 'device' ? 'Your reading shelf is waiting.' : 'Your cloud shelf is quiet.'}</h3><p className="max-w-md mx-auto text-xs leading-relaxed text-ink-muted mt-2">{query ? 'Try a different title or author, or clear the search.' : storage === 'device' ? 'Drop in a source book you own or have permission to use. Files stay in this browser until you remove them.' : 'Add a book to keep it privately in your FOLIO account and carry it between devices.'}</p>
            {!query && <Button variant="outline" className="mt-5" onClick={() => fileInput.current?.click()} disabled={uploading || (storage === 'cloud' && !session?.user?.id)}><Upload className="w-3.5 h-3.5" /> Add your first book</Button>}
            <p className="text-[10px] text-ink-muted mt-4">PDF · EPUB · DOCX · Markdown · TXT · HTML <span className="mx-1.5">·</span> Up to 50 MB per file</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 sm:gap-x-5 gap-y-7">
            {filteredBooks.map((book, index) => (
              <motion.article key={book.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.035, 0.2) }} className="group min-w-0">
                <div className="relative aspect-[.74] max-h-[310px] rounded-xl overflow-hidden shadow-[0_9px_24px_rgba(35,28,18,.12)] border border-black/10 cursor-pointer transition-transform duration-300 group-hover:-translate-y-1.5 group-hover:shadow-[0_17px_32px_rgba(35,28,18,.18)]" onClick={() => void openBook(book)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') void openBook(book); }} aria-label={`Read ${book.title}`}>
                  <div className={`absolute inset-0 bg-gradient-to-br ${coverClass(book)}`} />
                  <div className="absolute inset-[8px] rounded-lg border border-white/20" />
                  <div className="absolute top-0 left-0 bottom-0 w-[13px] bg-black/15 border-r border-white/10" />
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-white drop-shadow-sm"><span className="text-[8px] sm:text-[9px] tracking-[.23em] uppercase text-white/70 mb-4">{prettyFormat(book)} · READING EDITION</span><span className="font-display text-lg sm:text-[22px] leading-tight font-semibold line-clamp-4">{book.title}</span><span className="w-7 h-px bg-white/55 my-4" /><span className="text-[10px] sm:text-xs tracking-wide text-white/80 line-clamp-2">{book.author}</span><span className="absolute bottom-7 font-display text-xl opacity-45">{excerptFromBook(book)}</span></div>
                  <div className="absolute left-4 right-0 bottom-0 h-[3px] bg-black/15"><div className="h-full bg-[#e6c18b] transition-all" style={{ width: `${book.progress}%` }} /></div>
                  <button onClick={(e) => { e.stopPropagation(); setMenuBookId((id) => id === book.id ? null : book.id); }} aria-label={`More options for ${book.title}`} className="absolute z-10 right-2 top-2 p-1.5 rounded-lg bg-black/25 text-white/85 opacity-100 sm:opacity-0 group-hover:opacity-100 hover:bg-black/45"><MoreHorizontal className="w-4 h-4" /></button>
                  {menuBookId === book.id && <div className="absolute z-20 right-2 top-10 w-36 p-1 rounded-lg bg-surface border border-line shadow-sheet" onClick={(e) => e.stopPropagation()}><button onClick={() => { setMenuBookId(null); setEditingId(book.id); }} className="w-full text-left rounded-md px-2 py-1.5 text-[11px] hover:bg-subtle">Edit book details</button><button onClick={() => { setMenuBookId(null); void deleteBook(book); }} className="w-full text-left rounded-md px-2 py-1.5 text-[11px] text-danger hover:bg-danger-soft">Remove from shelf</button></div>}
                  {book.isFinished && <span className="absolute left-3 top-3 rounded-full bg-[#263d32]/85 px-2 py-1 text-[9px] uppercase tracking-wider text-white flex items-center gap-1"><Check className="w-3 h-3" /> Read</span>}
                </div>
                <div className="flex items-start justify-between gap-2 mt-2.5"><button onClick={() => void openBook(book)} className="min-w-0 text-left"><h3 className="text-xs font-semibold text-ink truncate hover:text-accent">{book.title}</h3><p className="text-[10px] text-ink-muted truncate mt-0.5">{book.author}</p></button>{book.storage === 'cloud' ? <Cloud className="w-3 h-3 mt-0.5 shrink-0 text-sky-600" /> : <HardDrive className="w-3 h-3 mt-0.5 shrink-0 text-ink-muted" />}</div>
                <div className="flex items-center justify-between mt-2 text-[9px] text-ink-muted"><span>{formatFileSize(book.fileSize)} · {prettyFormat(book)}</span><span>{book.progress ? `${book.progress}%` : 'Not started'}</span></div>
              </motion.article>
            ))}
            <button onClick={() => fileInput.current?.click()} disabled={uploading || (storage === 'cloud' && !session?.user?.id)} className="min-h-[230px] rounded-xl border border-dashed border-line-strong bg-surface/35 hover:bg-subtle/60 hover:border-accent/45 transition-colors flex flex-col items-center justify-center text-center p-4 text-ink-muted"><div className="w-9 h-9 rounded-full bg-subtle flex items-center justify-center mb-2"><Plus className="w-4 h-4" /></div><span className="text-xs font-medium text-ink-secondary">Add to shelf</span><span className="text-[10px] mt-1">Drop a book or browse files</span></button>
          </div>
        )}
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-7 pt-4 border-t border-line text-[10px] text-ink-muted"><span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Respect copyright. Add only files you own or have permission to store.</span><span className="flex items-center gap-1.5">{storage === 'device' ? <HardDrive className="w-3 h-3" /> : <LockKeyhole className="w-3 h-3" />}{storage === 'device' ? 'Device shelf · browser storage' : 'Cloud shelf · private, account-scoped storage'} · 50 MB max</span></div>

      {editingId && (() => { const editing = books.find((item) => item.id === editingId); if (!editing) return null; return <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setEditingId(null)}><div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}><Panel className="p-5"><div className="flex items-center justify-between mb-4"><div><SectionEyebrow>Book details</SectionEyebrow><h3 className="font-display text-xl mt-1">Make it yours</h3></div><button onClick={() => setEditingId(null)} className="p-1.5 text-ink-muted"><X className="w-4 h-4" /></button></div><label className="block text-[11px] text-ink-secondary mb-1">Title</label><input id="library-edit-title" defaultValue={editing.title} className="w-full border border-line rounded-lg bg-surface px-3 py-2 text-sm mb-3" /><label className="block text-[11px] text-ink-secondary mb-1">Author</label><input id="library-edit-author" defaultValue={editing.author} className="w-full border border-line rounded-lg bg-surface px-3 py-2 text-sm mb-4" /><div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button><Button variant="primary" onClick={() => { const title = (document.getElementById('library-edit-title') as HTMLInputElement)?.value.trim(); const author = (document.getElementById('library-edit-author') as HTMLInputElement)?.value.trim(); void saveBook({ ...editing, title: title || editing.title, author: author || 'Unknown author' }).then(() => { setEditingId(null); pushToast('Book details saved.', 'success'); }).catch((error) => pushToast(error.message, 'error')); }}>Save details</Button></div></Panel></div></div>; })()}
    </div>
  );
};
