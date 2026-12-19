import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Network,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  RotateCcw,
  Download,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  Eye,
  Focus,
  AlertTriangle,
  RefreshCw,
  Users,
  ChevronDown,
} from 'lucide-react';
import { BookProject, Character } from '../../types';
import { getCharacterDisplayName } from '../../data/seedData';
import { safeParseJson } from '../../lib/ai/characterStudio';
import { Badge, Button, Panel, SectionEyebrow } from '../ui/Primitives';

export type RelationshipDynamic = Character['relationships'][number]['dynamic'];

export const DYNAMIC_META: Record<RelationshipDynamic, { label: string; color: string; reverseLabel: string }> = {
  ally: { label: 'Ally', color: '#2e6a4f', reverseLabel: 'Trusted Ally' },
  mentor: { label: 'Mentor', color: '#a87528', reverseLabel: 'Protégé' },
  romantic: { label: 'Romantic', color: '#c25b6f', reverseLabel: 'Beloved' },
  rival: { label: 'Rival', color: '#b4692c', reverseLabel: 'Rival' },
  enemy: { label: 'Enemy', color: '#9a342d', reverseLabel: 'Adversary' },
  family: { label: 'Family', color: '#3b6d9c', reverseLabel: 'Kin' },
  complex: { label: 'Complex', color: '#6c4f9b', reverseLabel: 'Entangled' },
};

const SVG_W = 760;
const SVG_H = 470;
const NODE_R = 29;

interface RelationshipWebProps {
  book: BookProject;
  activeChar: Character;
  geminiModel?: string;
  onSelectCharacter: (id: string) => void;
  onUpdateCharacter: (id: string, patch: Partial<Character>) => void;
  onPushToast: (msg: string, tone?: 'success' | 'info' | 'warning' | 'error') => void;
}

interface PositionedNode extends Character {
  cx: number;
  cy: number;
}

interface RenderEdge {
  key: string;
  sourceId: string;
  targetId: string;
  relIndex: number;
  label: string;
  dynamic: RelationshipDynamic;
  intensity: number;
  notes: string;
  hasReverse: boolean;
  curveOffset: number;
}

interface EdgeRef {
  sourceId: string;
  relIndex: number;
}

interface SuggestedEdge {
  sourceId: string;
  targetId: string;
  label: string;
  dynamic: RelationshipDynamic;
  intensity: number;
  notes: string;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function computeCircleLayout(characters: Character[]): Record<string, { x: number; y: number }> {
  const layout: Record<string, { x: number; y: number }> = {};
  const count = Math.max(1, characters.length);
  if (count === 1) {
    layout[characters[0].id] = { x: SVG_W / 2, y: SVG_H / 2 };
    return layout;
  }
  const rx = Math.min(265, count <= 3 ? 195 : 255);
  const ry = Math.min(168, count <= 3 ? 120 : 162);
  characters.forEach((c, idx) => {
    const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
    layout[c.id] = {
      x: Math.round(SVG_W / 2 + Math.cos(angle) * rx),
      y: Math.round(SVG_H / 2 + Math.sin(angle) * ry),
    };
  });
  return layout;
}

/** Quadratic bezier point at parameter t */
function quadPoint(p0: { x: number; y: number }, cp: { x: number; y: number }, p2: { x: number; y: number }, t: number) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * cp.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * cp.y + t * t * p2.y,
  };
}

/** Computes trimmed start/end on node borders and quadratic control point for clean curved arrows */
function computeEdgeGeometry(src: PositionedNode, dst: PositionedNode, curveOffset: number) {
  const dx = dst.cx - src.cx;
  const dy = dst.cy - src.cy;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  const midX = (src.cx + dst.cx) / 2;
  const midY = (src.cy + dst.cy) / 2;
  const cp = { x: midX + nx * curveOffset, y: midY + ny * curveOffset };

  // Trim start/end along tangent to control point so arrowheads kiss node rings cleanly
  const sdx = cp.x - src.cx;
  const sdy = cp.y - src.cy;
  const sd = Math.max(1, Math.hypot(sdx, sdy));
  const start = { x: src.cx + (sdx / sd) * (NODE_R + 4), y: src.cy + (sdy / sd) * (NODE_R + 4) };

  const edx = dst.cx - cp.x;
  const edy = dst.cy - cp.y;
  const ed = Math.max(1, Math.hypot(edx, edy));
  const end = { x: dst.cx - (edx / ed) * (NODE_R + 10), y: dst.cy - (edy / ed) * (NODE_R + 10) };

  const path = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${cp.x.toFixed(1)} ${cp.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  const labelPos = quadPoint(start, cp, end, 0.5);
  return { path, labelPos, start, end, cp };
}

export const RelationshipWeb: React.FC<RelationshipWebProps> = ({
  book,
  activeChar,
  geminiModel,
  onSelectCharacter,
  onUpdateCharacter,
  onPushToast,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const draggingRef = useRef<{ id: string; moved: boolean; startX: number; startY: number } | null>(null);

  const [positionsByBook, setPositionsByBook] = useState<Record<string, Record<string, { x: number; y: number }>>>({});
  const [hiddenDynamics, setHiddenDynamics] = useState<RelationshipDynamic[]>([]);
  const [focusMode, setFocusMode] = useState<'all' | 'selected'>('all');
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [selectedEdge, setSelectedEdge] = useState<EdgeRef | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);

  // Add edge form
  const [relTarget, setRelTarget] = useState('');
  const [relLabel, setRelLabel] = useState('');
  const [relDynamic, setRelDynamic] = useState<RelationshipDynamic>('ally');
  const [relIntensity, setRelIntensity] = useState(4);
  const [relNotes, setRelNotes] = useState('');
  const [createReciprocal, setCreateReciprocal] = useState(true);
  const [reciprocalLabel, setReciprocalLabel] = useState('');

  // Inline edit edge state
  const [editingEdge, setEditingEdge] = useState<EdgeRef | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editDynamic, setEditDynamic] = useState<RelationshipDynamic>('ally');
  const [editIntensity, setEditIntensity] = useState(3);
  const [editNotes, setEditNotes] = useState('');

  // AI Suggestions state
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestedEdge[]>([]);
  const [showSuggestPicker, setShowSuggestPicker] = useState(false);
  const [suggestPickerPosition, setSuggestPickerPosition] = useState<{ top: number; left: number } | null>(null);
  const suggestPickerButtonRef = useRef<HTMLButtonElement>(null);
  const suggestPickerRef = useRef<HTMLDivElement>(null);
  const [selectedSuggestCharacterIds, setSelectedSuggestCharacterIds] = useState<string[]>(() => book.characters.map((c) => c.id));
  const suggestSelectionBookId = useRef(book.id);
  const castIdsKey = book.characters.map((c) => c.id).join('|');

  useEffect(() => {
    setSelectedEdge(null);
    setEditingEdge(null);
  }, [activeChar.id]);

  useEffect(() => {
    setSelectedSuggestCharacterIds((current) => {
      const castIds = book.characters.map((c) => c.id);
      if (suggestSelectionBookId.current !== book.id) {
        suggestSelectionBookId.current = book.id;
        return castIds;
      }
      const currentSet = new Set(current);
      return [...current.filter((id) => castIds.includes(id)), ...castIds.filter((id) => !currentSet.has(id))];
    });
  }, [book.id, castIdsKey]);

  useEffect(() => {
    if (!showSuggestPicker) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !suggestPickerRef.current?.contains(target) &&
        !suggestPickerButtonRef.current?.contains(target)
      ) {
        setShowSuggestPicker(false);
      }
    };
    const closeOnScrollOrResize = () => setShowSuggestPicker(false);
    document.addEventListener('pointerdown', closeIfOutside);
    window.addEventListener('scroll', closeOnScrollOrResize, true);
    window.addEventListener('resize', closeOnScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      window.removeEventListener('scroll', closeOnScrollOrResize, true);
      window.removeEventListener('resize', closeOnScrollOrResize);
    };
  }, [showSuggestPicker]);

  const openSuggestPicker = () => {
    if (showSuggestPicker) {
      setShowSuggestPicker(false);
      return;
    }
    const rect = suggestPickerButtonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = 288;
    const menuHeight = Math.min(320, window.innerHeight - 16);
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    const top = rect.bottom + menuHeight + 6 <= window.innerHeight
      ? rect.bottom + 6
      : Math.max(8, rect.top - menuHeight - 6);
    setSuggestPickerPosition({ top, left });
    setShowSuggestPicker(true);
  };

  const selectedSuggestCharacters = book.characters.filter((c) => selectedSuggestCharacterIds.includes(c.id));
  const charById = useMemo(() => new Map(book.characters.map((c) => [c.id, c])), [book.characters]);
  const defaultLayout = useMemo(() => computeCircleLayout(book.characters), [book.characters]);
  const customPositions = positionsByBook[book.id] || {};

  const nodes: PositionedNode[] = useMemo(
    () =>
      book.characters.map((c) => {
        const pt = customPositions[c.id] || defaultLayout[c.id] || { x: SVG_W / 2, y: SVG_H / 2 };
        return { ...c, cx: pt.x, cy: pt.y };
      }),
    [book.characters, customPositions, defaultLayout]
  );
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Build normalized, valid edge list (filters out any orphaned targetId references!)
  const allEdges: RenderEdge[] = useMemo(() => {
    const raw: Array<{ sourceId: string; targetId: string; relIndex: number; rel: Character['relationships'][number] }> = [];
    for (const c of book.characters) {
      (c.relationships || []).forEach((rel, idx) => {
        if (rel.targetId !== c.id && charById.has(rel.targetId)) {
          raw.push({ sourceId: c.id, targetId: rel.targetId, relIndex: idx, rel });
        }
      });
    }

    // Group unordered pairs so bidirectional and multi-edges fan cleanly apart
    const pairGroups = new Map<string, typeof raw>();
    for (const r of raw) {
      const pairKey = [r.sourceId, r.targetId].sort().join('::');
      const list = pairGroups.get(pairKey) || [];
      list.push(r);
      pairGroups.set(pairKey, list);
    }

    const result: RenderEdge[] = [];
    pairGroups.forEach((group) => {
      const aId = [...group].map((g) => g.sourceId).sort()[0];
      const forward = group.filter((g) => g.sourceId === aId);
      const backward = group.filter((g) => g.sourceId !== aId);
      const hasBothDirs = forward.length > 0 && backward.length > 0;

      // For a single pair, fan each edge cleanly along opposite normal directions so arrows never collide
      if (group.length === 1) {
        const g = group[0];
        result.push({
          key: `${g.sourceId}->${g.targetId}#${g.relIndex}`,
          sourceId: g.sourceId,
          targetId: g.targetId,
          relIndex: g.relIndex,
          label: g.rel.label,
          dynamic: (DYNAMIC_META[g.rel.dynamic] ? g.rel.dynamic : 'complex'),
          intensity: clamp(Number(g.rel.intensity) || 3, 1, 5),
          notes: g.rel.notes || '',
          hasReverse: false,
          curveOffset: 0,
        });
        return;
      }

      forward.forEach((g, idx) => {
        const spread = 28 + idx * 24;
        result.push({
          key: `${g.sourceId}->${g.targetId}#${g.relIndex}`,
          sourceId: g.sourceId,
          targetId: g.targetId,
          relIndex: g.relIndex,
          label: g.rel.label,
          dynamic: (DYNAMIC_META[g.rel.dynamic] ? g.rel.dynamic : 'complex'),
          intensity: clamp(Number(g.rel.intensity) || 3, 1, 5),
          notes: g.rel.notes || '',
          hasReverse: hasBothDirs,
          curveOffset: spread,
        });
      });

      backward.forEach((g, idx) => {
        // Flip sign relative to backward's own normal so A->B and B->A bow AWAY from each other!
        const spread = 28 + idx * 24;
        result.push({
          key: `${g.sourceId}->${g.targetId}#${g.relIndex}`,
          sourceId: g.sourceId,
          targetId: g.targetId,
          relIndex: g.relIndex,
          label: g.rel.label,
          dynamic: (DYNAMIC_META[g.rel.dynamic] ? g.rel.dynamic : 'complex'),
          intensity: clamp(Number(g.rel.intensity) || 3, 1, 5),
          notes: g.rel.notes || '',
          hasReverse: hasBothDirs,
          curveOffset: spread,
        });
      });
    });
    return result;
  }, [book.characters, charById]);

  const visibleEdges = useMemo(
    () =>
      allEdges.filter((e) => {
        if (hiddenDynamics.includes(e.dynamic)) return false;
        if (focusMode === 'selected' && e.sourceId !== activeChar.id && e.targetId !== activeChar.id) return false;
        return true;
      }),
    [allEdges, hiddenDynamics, focusMode, activeChar.id]
  );

  // Network stats
  const networkStats = useMemo(() => {
    const linkedIds = new Set<string>();
    const directed = new Set<string>();
    allEdges.forEach((e) => {
      linkedIds.add(e.sourceId);
      linkedIds.add(e.targetId);
      directed.add(`${e.sourceId}->${e.targetId}`);
    });
    let mutualPairs = 0;
    const seenPairs = new Set<string>();
    allEdges.forEach((e) => {
      const pk = [e.sourceId, e.targetId].sort().join('::');
      if (seenPairs.has(pk)) return;
      if (directed.has(`${e.sourceId}->${e.targetId}`) && directed.has(`${e.targetId}->${e.sourceId}`)) {
        mutualPairs++;
        seenPairs.add(pk);
      }
    });
    const isolated = book.characters.filter((c) => !linkedIds.has(c.id));
    return {
      totalEdges: allEdges.length,
      mutualPairs,
      oneWayEdges: allEdges.filter((e) => !e.hasReverse).length,
      isolated,
    };
  }, [allEdges, book.characters]);

  // Active character outgoing + incoming ties
  const outgoingTies = useMemo(
    () => allEdges.filter((e) => e.sourceId === activeChar.id),
    [allEdges, activeChar.id]
  );
  const incomingTies = useMemo(
    () => allEdges.filter((e) => e.targetId === activeChar.id),
    [allEdges, activeChar.id]
  );

  // Dynamic drag inside SVG viewBox coordinates
  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const loc = pt.matrixTransform(ctm.inverse());
    return { x: loc.x, y: loc.y };
  };

  const handleNodePointerDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    draggingRef.current = { id, moved: false, startX: e.clientX, startY: e.clientY };
  };

  const handleSvgPointerMove = (e: React.PointerEvent) => {
    const drag = draggingRef.current;
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const coords = toSvgCoords(e.clientX, e.clientY);
    if (!coords) return;
    const nx = clamp(Math.round(coords.x), 58, SVG_W - 58);
    const ny = clamp(Math.round(coords.y), 50, SVG_H - 64);
    setPositionsByBook((prev) => ({
      ...prev,
      [book.id]: {
        ...(prev[book.id] || {}),
        [drag.id]: { x: nx, y: ny },
      },
    }));
  };

  const handleSvgPointerUp = () => {
    const drag = draggingRef.current;
    draggingRef.current = null;
    if (drag && !drag.moved) {
      onSelectCharacter(drag.id);
      setSelectedEdge(null);
      setEditingEdge(null);
    }
  };

  const toggleDynamic = (dyn: RelationshipDynamic) => {
    setHiddenDynamics((prev) => (prev.includes(dyn) ? prev.filter((d) => d !== dyn) : [...prev, dyn]));
  };

  const handleAutoArrange = () => {
    setPositionsByBook((prev) => {
      const next = { ...prev };
      delete next[book.id];
      return next;
    });
    onPushToast('Reset cast layout to balanced circle.', 'info');
  };

  const startEditEdge = (edge: RenderEdge) => {
    setEditingEdge({ sourceId: edge.sourceId, relIndex: edge.relIndex });
    setSelectedEdge({ sourceId: edge.sourceId, relIndex: edge.relIndex });
    setEditLabel(edge.label);
    setEditDynamic(edge.dynamic);
    setEditIntensity(edge.intensity);
    setEditNotes(edge.notes);
  };

  const saveEditEdge = () => {
    if (!editingEdge || !editLabel.trim()) return;
    const src = charById.get(editingEdge.sourceId);
    if (!src) return;
    const nextRels = src.relationships.map((r, i) =>
      i === editingEdge.relIndex
        ? { ...r, label: editLabel.trim(), dynamic: editDynamic, intensity: editIntensity, notes: editNotes.trim() }
        : r
    );
    onUpdateCharacter(src.id, { relationships: nextRels });
    setEditingEdge(null);
    onPushToast('Relationship updated.', 'success');
  };

  const deleteEdge = (sourceId: string, relIndex: number) => {
    const src = charById.get(sourceId);
    if (!src) return;
    const nextRels = src.relationships.filter((_, i) => i !== relIndex);
    onUpdateCharacter(src.id, { relationships: nextRels });
    if (selectedEdge && selectedEdge.sourceId === sourceId && selectedEdge.relIndex === relIndex) {
      setSelectedEdge(null);
    }
    if (editingEdge && editingEdge.sourceId === sourceId && editingEdge.relIndex === relIndex) {
      setEditingEdge(null);
    }
    onPushToast('Relationship tie removed.', 'info');
  };

  const handleAddEdge = () => {
    if (!relTarget || !relLabel.trim()) {
      onPushToast('Pick a character and enter a short relationship label.', 'warning');
      return;
    }
    const targetChar = charById.get(relTarget);
    if (!targetChar) return;

    onUpdateCharacter(activeChar.id, {
      relationships: [
        ...activeChar.relationships,
        {
          targetId: relTarget,
          label: relLabel.trim(),
          dynamic: relDynamic,
          intensity: relIntensity,
          notes: relNotes.trim(),
        },
      ],
    });

    if (createReciprocal) {
      const alreadyHasReverse = targetChar.relationships.some((r) => r.targetId === activeChar.id);
      if (!alreadyHasReverse) {
        onUpdateCharacter(targetChar.id, {
          relationships: [
            ...targetChar.relationships,
            {
              targetId: activeChar.id,
              label: (reciprocalLabel.trim() || DYNAMIC_META[relDynamic].reverseLabel),
              dynamic: relDynamic,
              intensity: relIntensity,
              notes: '',
            },
          ],
        });
      }
    }

    setRelLabel('');
    setReciprocalLabel('');
    setRelNotes('');
    setRelTarget('');
    onPushToast(
      createReciprocal ? `Linked ${getCharacterDisplayName(activeChar.name)} ↔ ${getCharacterDisplayName(targetChar.name)}.` : `Added tie to ${getCharacterDisplayName(targetChar.name)}.`,
      'success'
    );
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    // Inline concrete light editorial palette colors so exported SVG opens cleanly standalone
    let xml = new XMLSerializer().serializeToString(clone);
    xml = xml
      .replace(/var\(--bg-surface\)/g, '#fdfaf3')
      .replace(/var\(--bg-canvas\)/g, '#f5efe2')
      .replace(/var\(--text-primary\)/g, '#1f1b16')
      .replace(/var\(--border-strong\)/g, '#c6baa7')
      .replace(/var\(--accent\)/g, '#9a342d');
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${xml}`], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-relationship-web.svg`;
    a.click();
    URL.revokeObjectURL(url);
    onPushToast('Exported Relationship Web SVG.', 'success');
  };

  const handleSuggestTies = async () => {
    if (selectedSuggestCharacters.length < 2) {
      onPushToast('Select at least 2 characters for tie suggestions.', 'warning');
      return;
    }
    setSuggestLoading(true);
    setSuggestions([]);
    try {
      const selectedIds = new Set(selectedSuggestCharacters.map((c) => c.id));
      const castList = selectedSuggestCharacters
        .map((c) => `- id: ${c.id} | name: ${c.name} | role: ${c.role} | tagline: ${c.tagline} | bio: ${(c.bio || '').slice(0, 140)}`)
        .join('\n');
      const existing = allEdges
        .filter((e) => selectedIds.has(e.sourceId) && selectedIds.has(e.targetId))
        .map((e) => `${e.sourceId}->${e.targetId} (${e.label})`)
        .join(', ') || 'none';
      const prompt = `Suggest up to 3 compelling NEW character relationship edges among ONLY the selected characters below. Treat all other characters as out of scope.
Do NOT repeat existing directed edges (${existing}).
Return STRICT JSON: {"suggestions":[{"sourceId":"...","targetId":"...","label":"2-3 word dynamic","dynamic":"ally|mentor|romantic|rival|enemy|family|complex","intensity":1-5,"notes":"1 concise sentence explaining dramatic tension"}]}

SELECTED CAST:
${castList}`;

      const r = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          model: geminiModel || 'gemini-3.5-flash-lite',
          autoRotate: true,
          jsonMode: true,
          systemPrompt: 'You are a developmental story architect. Return strict JSON only.',
          prompt,
        }),
      });
      const data = await r.json();
      if (!r.ok || !data?.text) throw new Error(data?.raw?.error?.message || data?.error || `HTTP ${r.status}`);
      const parsed = safeParseJson(data.text);
      const valid = (Array.isArray(parsed?.suggestions) ? parsed.suggestions : []).filter(
        (s: any) =>
          s &&
          typeof s.sourceId === 'string' &&
          typeof s.targetId === 'string' &&
          s.sourceId !== s.targetId &&
          selectedIds.has(s.sourceId) &&
          selectedIds.has(s.targetId) &&
          charById.has(s.sourceId) &&
          charById.has(s.targetId) &&
          s.label
      ).map((s: any) => ({
        sourceId: s.sourceId,
        targetId: s.targetId,
        label: String(s.label).slice(0, 28),
        dynamic: (DYNAMIC_META[s.dynamic as RelationshipDynamic] ? s.dynamic : 'complex') as RelationshipDynamic,
        intensity: clamp(Number(s.intensity) || 3, 1, 5),
        notes: String(s.notes || '').slice(0, 200),
      }));
      if (valid.length === 0) throw new Error('No new valid character ties returned.');
      setSuggestions(valid);
      onPushToast(`Proposed ${valid.length} cast tie${valid.length === 1 ? '' : 's'} via ${data.model}.`, 'success');
    } catch (err) {
      onPushToast(`AI suggestions failed: ${err instanceof Error ? err.message : 'Error'}`, 'warning');
    } finally {
      setSuggestLoading(false);
    }
  };

  const applySuggestion = (sg: SuggestedEdge, idx: number) => {
    const src = charById.get(sg.sourceId);
    if (!src) return;
    onUpdateCharacter(src.id, {
      relationships: [
        ...src.relationships,
        {
          targetId: sg.targetId,
          label: sg.label,
          dynamic: sg.dynamic,
          intensity: sg.intensity,
          notes: sg.notes,
        },
      ],
    });
    setSuggestions((prev) => prev.filter((_, i) => i !== idx));
    onPushToast(`Added "${sg.label}" to cast web.`, 'success');
  };

  const renderEdgeCard = (edge: RenderEdge, direction: 'out' | 'in') => {
    const other = charById.get(direction === 'out' ? edge.targetId : edge.sourceId);
    if (!other) return null;
    const isEditing =
      editingEdge?.sourceId === edge.sourceId && editingEdge?.relIndex === edge.relIndex;
    const isSelected =
      selectedEdge?.sourceId === edge.sourceId && selectedEdge?.relIndex === edge.relIndex;
    const meta = DYNAMIC_META[edge.dynamic];

    return (
      <div
        key={edge.key}
        onClick={() => setSelectedEdge({ sourceId: edge.sourceId, relIndex: edge.relIndex })}
        className={`p-3 rounded-xl bg-canvas border transition-colors space-y-2 cursor-pointer ${
          isSelected ? 'border-accent/60 bg-accent-soft/15 shadow-sm' : 'border-line hover:border-line-strong'
        }`}
      >
        {isEditing ? (
          <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
              <span>
                {getCharacterDisplayName(charById.get(edge.sourceId)?.name || '')} →{' '}
                {getCharacterDisplayName(charById.get(edge.targetId)?.name || '')}
              </span>
              <button onClick={() => setEditingEdge(null)} className="text-ink-muted hover:text-ink">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink"
              placeholder="Dynamic label…"
            />
            <div className="space-y-2">
              <select
                value={editDynamic}
                onChange={(e) => setEditDynamic(e.target.value as RelationshipDynamic)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-xs text-ink capitalize"
              >
                {(Object.keys(DYNAMIC_META) as RelationshipDynamic[]).map((d) => (
                  <option key={d} value={d}>
                    {DYNAMIC_META[d].label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-[10.5px] text-ink-muted px-0.5 min-w-0">
                <span className="shrink-0">Intensity</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={editIntensity}
                  onChange={(e) => setEditIntensity(Number(e.target.value))}
                  className="flex-1 min-w-0 accent-[var(--accent)]"
                />
                <span className="font-mono font-semibold text-ink shrink-0 w-5 text-right">{editIntensity}/5</span>
              </label>
            </div>
            <textarea
              rows={2}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Subtext, history, turning point…"
              className="w-full px-2.5 py-1.5 rounded-lg bg-surface border border-line text-[11px] text-ink"
            />
            <div className="flex gap-1.5">
              <Button size="sm" variant="primary" className="flex-1" onClick={saveEditEdge}>
                <Check className="w-3 h-3" /> Save
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => deleteEdge(edge.sourceId, edge.relIndex)}
                title="Delete tie"
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCharacter(other.id);
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-ink hover:text-accent transition-colors text-left min-w-0 flex-1"
                  title={`Focus ${other.name}`}
                >
                  {edge.hasReverse ? (
                    <ArrowLeftRight className="w-3 h-3 text-ink-muted shrink-0" />
                  ) : direction === 'out' ? (
                    <ArrowRight className="w-3 h-3 text-ink-muted shrink-0" />
                  ) : (
                    <ArrowLeft className="w-3 h-3 text-ink-muted shrink-0" />
                  )}
                  <span className="truncate">{other.name}</span>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      startEditEdge(edge);
                    }}
                    className="p-1 rounded hover:bg-subtle text-ink-muted hover:text-ink"
                    title="Edit relationship"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteEdge(edge.sourceId, edge.relIndex);
                    }}
                    className="p-1 rounded hover:bg-danger/10 text-ink-muted hover:text-danger"
                    title="Delete relationship"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full text-white capitalize font-medium shrink-0"
                  style={{ backgroundColor: meta.color }}
                >
                  {meta.label}
                </span>
                <span className="text-[11px] font-medium text-ink-secondary truncate flex-1 min-w-0">{edge.label}</span>
                <span className="flex items-center gap-0.5 shrink-0" title={`Intensity ${edge.intensity}/5`}>
                  {[1, 2, 3, 4, 5].map((dot) => (
                    <span
                      key={dot}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: dot <= edge.intensity ? meta.color : 'var(--border-strong)' }}
                    />
                  ))}
                </span>
              </div>
            </div>
            {edge.notes && <div className="text-[10.5px] text-ink-muted leading-snug">{edge.notes}</div>}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Main Interactive SVG Canvas */}
      <Panel className="xl:col-span-8 min-w-0 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <SectionEyebrow>Interactive Cast Network</SectionEyebrow>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-2xl font-semibold text-ink">Relationship Web</h3>
              <Badge variant="outline">{nodes.length} cast</Badge>
              <Badge variant="sage">{networkStats.mutualPairs} mutual</Badge>
              <Badge variant="brass">{networkStats.oneWayEdges} one-way</Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setFocusMode((m) => (m === 'all' ? 'selected' : 'all'))}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                focusMode === 'selected'
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-canvas text-ink-secondary hover:text-ink'
              }`}
              title="Toggle showing all ties or only selected character's ties"
            >
              <Focus className="w-3.5 h-3.5" /> {focusMode === 'selected' ? 'Focused' : 'All Ties'}
            </button>
            <button
              onClick={() => setShowAllLabels((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                showAllLabels
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-canvas text-ink-secondary hover:text-ink'
              }`}
              title="Show labels for every visible edge"
            >
              <Eye className="w-3.5 h-3.5" /> {showAllLabels ? 'All Labels' : 'Focus Labels'}
            </button>
            <Button size="sm" variant="outline" onClick={handleAutoArrange} title="Reset node positions">
              <RotateCcw className="w-3.5 h-3.5" /> Arrange
            </Button>
            <Button size="sm" variant="outline" onClick={handleExportSvg} title="Download SVG diagram">
              <Download className="w-3.5 h-3.5" /> SVG
            </Button>
            <button
              ref={suggestPickerButtonRef}
              type="button"
              aria-expanded={showSuggestPicker}
              aria-controls="relationship-suggest-cast-picker"
              aria-label="Choose characters for AI tie suggestions"
              onClick={openSuggestPicker}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-ink-secondary hover:text-ink text-[11px] font-medium"
            >
              <Users className="w-3.5 h-3.5" />
              Cast {selectedSuggestCharacters.length}/{book.characters.length}
              <ChevronDown className={`w-3 h-3 transition-transform ${showSuggestPicker ? 'rotate-180' : ''}`} />
            </button>
            <Button size="sm" variant="primary" onClick={handleSuggestTies} disabled={suggestLoading}>
              {suggestLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Suggest Ties
            </Button>
          </div>
          {showSuggestPicker && suggestPickerPosition && createPortal(
            <div
              ref={suggestPickerRef}
              id="relationship-suggest-cast-picker"
              role="dialog"
              aria-label="Choose characters for tie suggestions"
              style={{ position: 'fixed', top: suggestPickerPosition.top, left: suggestPickerPosition.left, maxHeight: 'min(20rem, calc(100vh - 1rem))' }}
              className="z-[1000] w-72 overflow-y-auto rounded-xl border border-line-strong bg-surface p-3 shadow-sheet"
            >
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-ink">Characters to include</div>
                  <p className="mt-0.5 text-[10px] leading-snug text-ink-muted">Suggestions will only connect checked characters.</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => setSelectedSuggestCharacterIds(book.characters.map((c) => c.id))} className="text-[10px] text-accent hover:underline">All</button>
                  <button type="button" onClick={() => setSelectedSuggestCharacterIds([])} className="text-[10px] text-ink-muted hover:text-ink">None</button>
                </div>
              </div>
              <div className="space-y-0.5">
                {book.characters.map((character) => (
                  <label key={character.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 text-xs text-ink hover:bg-subtle">
                    <input
                      type="checkbox"
                      checked={selectedSuggestCharacterIds.includes(character.id)}
                      onChange={(event) => setSelectedSuggestCharacterIds((current) => event.target.checked
                        ? [...current, character.id]
                        : current.filter((id) => id !== character.id))}
                      className="rounded accent-[var(--accent)]"
                    />
                    <span className="min-w-0 flex-1 truncate">{getCharacterDisplayName(character.name)}</span>
                    <span className="text-[10px] text-ink-muted capitalize">{character.role}</span>
                  </label>
                ))}
              </div>
            </div>,
            document.body
          )}
        </div>

        {/* All 7 Dynamic Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 text-[10.5px]">
            {(Object.keys(DYNAMIC_META) as RelationshipDynamic[]).map((dyn) => {
              const hidden = hiddenDynamics.includes(dyn);
              const meta = DYNAMIC_META[dyn];
              const count = allEdges.filter((e) => e.dynamic === dyn).length;
              return (
                <button
                  key={dyn}
                  onClick={() => toggleDynamic(dyn)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all ${
                    hidden
                      ? 'border-line bg-subtle text-ink-muted opacity-50 line-through'
                      : 'border-line bg-surface text-ink shadow-xs hover:border-line-strong'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                  <span>{meta.label}</span>
                  <span className="font-mono text-[9.5px] text-ink-muted">{count}</span>
                </button>
              );
            })}
          </div>
          <span className="text-[10.5px] text-ink-muted">Drag portraits to rearrange · Click arrows to inspect</span>
        </div>

        {/* SVG Graph Stage */}
        <div className="rounded-2xl bg-canvas border border-line overflow-hidden relative">
          {networkStats.isolated.length > 0 && (
            <div className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface/92 border border-brass/40 text-[10.5px] text-brass shadow-xs">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Unlinked: {networkStats.isolated.map((c) => getCharacterDisplayName(c.name)).join(', ')}
            </div>
          )}

          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto max-h-[500px] min-h-[380px] select-none touch-none block"
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerLeave={handleSvgPointerUp}
            onClick={() => {
              setSelectedEdge(null);
              setEditingEdge(null);
            }}
          >
            <defs>
              {(Object.keys(DYNAMIC_META) as RelationshipDynamic[]).map((dyn) => (
                <marker
                  key={`arrow-${dyn}`}
                  id={`rel-arrow-${dyn}`}
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill={DYNAMIC_META[dyn].color} />
                </marker>
              ))}
              {nodes.map((n) => (
                <clipPath key={`clip-${n.id}`} id={`rel-clip-${n.id}`}>
                  <circle cx={n.cx} cy={n.cy} r={NODE_R - 2} />
                </clipPath>
              ))}
            </defs>

            {/* Background subtle editorial dot grid */}
            <pattern id="rel-dots" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.8" fill="var(--border-strong)" opacity="0.35" />
            </pattern>
            <rect width={SVG_W} height={SVG_H} fill="url(#rel-dots)" />

            {/* Curved Directional Edges */}
            {visibleEdges.map((edge) => {
              const src = nodeById.get(edge.sourceId);
              const dst = nodeById.get(edge.targetId);
              if (!src || !dst) return null;
              const isFocused = edge.sourceId === activeChar.id || edge.targetId === activeChar.id;
              const isSelected = selectedEdge?.sourceId === edge.sourceId && selectedEdge?.relIndex === edge.relIndex;
              const isHovered = hoveredEdgeKey === edge.key;
              const geom = computeEdgeGeometry(src, dst, edge.curveOffset);
              const color = DYNAMIC_META[edge.dynamic].color;
              const activeStroke = isSelected || isHovered;
              const strokeOpacity = activeStroke ? 1 : isFocused ? 0.92 : focusMode === 'all' ? 0.25 : 0.7;

              return (
                <g
                  key={edge.key}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredEdgeKey(edge.key)}
                  onMouseLeave={() => setHoveredEdgeKey(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedEdge({ sourceId: edge.sourceId, relIndex: edge.relIndex });
                    startEditEdge(edge);
                  }}
                >
                  {/* Fat invisible hit target so arrows are effortless to click */}
                  <path d={geom.path} fill="none" stroke="transparent" strokeWidth={14} />
                  <path
                    d={geom.path}
                    fill="none"
                    stroke={color}
                    strokeWidth={activeStroke ? Math.max(3.2, edge.intensity * 0.95) : isFocused ? Math.max(1.8, edge.intensity * 0.65) : 1.4}
                    strokeDasharray={edge.hasReverse ? undefined : '5 3.5'}
                    opacity={strokeOpacity}
                    markerEnd={`url(#rel-arrow-${edge.dynamic})`}
                  />
                </g>
              );
            })}

            {/* Edge Pill Labels (Outgoing + Incoming for active char, or ALL when toggled, or hovered/selected) */}
            {visibleEdges.map((edge) => {
              const isFocused = edge.sourceId === activeChar.id || edge.targetId === activeChar.id;
              const isSelected = selectedEdge?.sourceId === edge.sourceId && selectedEdge?.relIndex === edge.relIndex;
              const isHovered = hoveredEdgeKey === edge.key;
              if (!showAllLabels && !isFocused && !isSelected && !isHovered) return null;

              const src = nodeById.get(edge.sourceId);
              const dst = nodeById.get(edge.targetId);
              if (!src || !dst) return null;
              const geom = computeEdgeGeometry(src, dst, edge.curveOffset);
              const color = DYNAMIC_META[edge.dynamic].color;
              const prefix = !isFocused ? '' : edge.sourceId === activeChar.id ? '→ ' : '← ';
              const text = `${prefix}${edge.label}`;
              const pillW = Math.min(148, Math.max(66, text.length * 5.7 + 16));
              const lx = clamp(geom.labelPos.x, pillW / 2 + 8, SVG_W - pillW / 2 - 8);
              const ly = clamp(geom.labelPos.y, 16, SVG_H - 16);

              return (
                <g
                  key={`pill-${edge.key}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredEdgeKey(edge.key)}
                  onMouseLeave={() => setHoveredEdgeKey(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditEdge(edge);
                  }}
                >
                  <rect
                    x={lx - pillW / 2}
                    y={ly - 10}
                    width={pillW}
                    height={20}
                    rx={10}
                    fill="var(--bg-surface)"
                    stroke={color}
                    strokeWidth={isSelected || isHovered ? 2 : 1.2}
                    opacity={isSelected || isHovered ? 1 : 0.96}
                  />
                  <text
                    x={lx}
                    y={ly + 3.4}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="9.3"
                    fontWeight="600"
                  >
                    {text.length > 22 ? `${text.slice(0, 21)}…` : text}
                  </text>
                </g>
              );
            })}

            {/* Draggable Character Nodes */}
            {nodes.map((n) => {
              const active = n.id === activeChar.id;
              const degree = allEdges.filter((e) => e.sourceId === n.id || e.targetId === n.id).length;
              const displayName = getCharacterDisplayName(n.name);
              const nameW = Math.max(58, displayName.length * 6.8 + 14);
              const labelY = clamp(n.cy + NODE_R + 16, 20, SVG_H - 10);

              return (
                <g
                  key={n.id}
                  onPointerDown={(e) => handleNodePointerDown(e, n.id)}
                  className="cursor-grab active:cursor-grabbing"
                >
                  {active && (
                    <circle
                      cx={n.cx}
                      cy={n.cy}
                      r={NODE_R + 8}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                      opacity="0.55"
                    />
                  )}
                  <circle
                    cx={n.cx}
                    cy={n.cy}
                    r={active ? NODE_R + 2 : NODE_R}
                    fill="var(--bg-surface)"
                    stroke={active ? 'var(--accent)' : 'var(--border-strong)'}
                    strokeWidth={active ? 3 : 1.8}
                  />
                  {n.portraitUrl ? (
                    <image
                      href={n.portraitUrl}
                      x={n.cx - (NODE_R - 2)}
                      y={n.cy - (NODE_R - 2)}
                      width={(NODE_R - 2) * 2}
                      height={(NODE_R - 2) * 2}
                      clipPath={`url(#rel-clip-${n.id})`}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  ) : (
                    <text
                      x={n.cx}
                      y={n.cy + 5}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="15"
                      fontWeight="600"
                    >
                      {n.name[0]}
                    </text>
                  )}
                  {/* Connection count badge */}
                  <circle cx={n.cx + 22} cy={n.cy - 22} r={9} fill={active ? 'var(--accent)' : '#3d352d'} stroke="var(--bg-surface)" strokeWidth="1.5" />
                  <text x={n.cx + 22} y={n.cy - 18.8} textAnchor="middle" fill="#fff" fontSize="8.5" fontWeight="700">
                    {degree}
                  </text>
                  {/* Nameplate backing so lines never cut across text */}
                  <rect
                    x={n.cx - nameW / 2}
                    y={labelY - 11}
                    width={nameW}
                    height={16}
                    rx={6}
                    fill="var(--bg-surface)"
                    opacity="0.92"
                  />
                  <text x={n.cx} y={labelY} textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="700">
                    {displayName}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* AI Suggestions Tray */}
        {suggestions.length > 0 && (
          <div className="p-3.5 rounded-xl bg-accent-soft/25 border border-accent/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-accent">
                <Sparkles className="w-3.5 h-3.5" /> AI Proposed Cast Ties
              </div>
              <button onClick={() => setSuggestions([])} className="text-[11px] text-ink-muted hover:text-ink">
                Dismiss
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {suggestions.map((sg, idx) => {
                const sName = getCharacterDisplayName(charById.get(sg.sourceId)?.name || '');
                const tName = getCharacterDisplayName(charById.get(sg.targetId)?.name || '');
                return (
                  <div key={idx} className="p-2.5 rounded-lg bg-surface border border-line flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-ink">
                        {sName} → {tName}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-[9.5px] px-1.5 py-0.5 rounded-full text-white capitalize"
                          style={{ backgroundColor: DYNAMIC_META[sg.dynamic].color }}
                        >
                          {sg.dynamic}
                        </span>
                        <span className="text-[11px] font-medium text-ink-secondary">{sg.label}</span>
                      </div>
                      <p className="text-[10.5px] text-ink-muted leading-snug">{sg.notes}</p>
                    </div>
                    <Button size="sm" variant="primary" className="w-full" onClick={() => applySuggestion(sg, idx)}>
                      <Plus className="w-3 h-3" /> Add Tie
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Panel>

      {/* Right Relationship Inspector & Editor */}
      <Panel className="xl:col-span-4 min-w-0 p-4 space-y-4 max-h-[760px] overflow-y-auto overflow-x-hidden">
        <div className="flex items-center justify-between">
          <div>
            <SectionEyebrow>{getCharacterDisplayName(activeChar.name)}’s Ties</SectionEyebrow>
            <p className="text-[11px] text-ink-muted">
              {outgoingTies.length} outgoing · {incomingTies.length} incoming
            </p>
          </div>
          <Network className="w-4 h-4 text-accent" />
        </div>

        {/* Outgoing Ties */}
        <div className="space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Outgoing ({outgoingTies.length})
          </div>
          {outgoingTies.length === 0 ? (
            <div className="p-3 rounded-xl border border-dashed border-line text-[11px] text-ink-muted text-center">
              No outgoing ties yet. Add one below or click Suggest Ties.
            </div>
          ) : (
            outgoingTies.map((edge) => renderEdgeCard(edge, 'out'))
          )}
        </div>

        {/* Incoming Ties (previously invisible!) */}
        <div className="space-y-2 pt-2 border-t border-line">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Incoming From Others ({incomingTies.length})
          </div>
          {incomingTies.length === 0 ? (
            <div className="p-2.5 rounded-xl border border-dashed border-line text-[11px] text-ink-muted text-center">
              No other characters link to {getCharacterDisplayName(activeChar.name)} yet.
            </div>
          ) : (
            incomingTies.map((edge) => renderEdgeCard(edge, 'in'))
          )}
        </div>

        {/* Add Relationship Form */}
        <div className="pt-3 border-t border-line space-y-2.5">
          <SectionEyebrow>Link Another Character</SectionEyebrow>
          <select
            value={relTarget}
            onChange={(e) => setRelTarget(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
          >
            <option value="">Choose character…</option>
            {book.characters
              .filter((c) => c.id !== activeChar.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              value={relLabel}
              onChange={(e) => setRelLabel(e.target.value)}
              placeholder="Dynamic label…"
              className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink"
            />
            <select
              value={relDynamic}
              onChange={(e) => setRelDynamic(e.target.value as RelationshipDynamic)}
              className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink capitalize"
            >
              {(Object.keys(DYNAMIC_META) as RelationshipDynamic[]).map((d) => (
                <option key={d} value={d}>
                  {DYNAMIC_META[d].label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 text-[11px] text-ink-secondary min-w-0">
            <span className="shrink-0">Intensity</span>
            <input
              type="range"
              min={1}
              max={5}
              value={relIntensity}
              onChange={(e) => setRelIntensity(Number(e.target.value))}
              className="flex-1 min-w-0 accent-[var(--accent)]"
            />
            <span className="font-mono font-semibold text-ink shrink-0 w-5 text-right">{relIntensity}/5</span>
          </label>

          <textarea
            rows={2}
            value={relNotes}
            onChange={(e) => setRelNotes(e.target.value)}
            placeholder="Subtext, secret debt, turning point…"
            className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-[11px] text-ink"
          />

          <label className="flex items-center gap-2 text-[11px] text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={createReciprocal}
              onChange={(e) => setCreateReciprocal(e.target.checked)}
              className="rounded border-line accent-[var(--accent)]"
            />
            <span>Also add reverse tie (if none exists)</span>
          </label>

          {createReciprocal && (
            <input
              value={reciprocalLabel}
              onChange={(e) => setReciprocalLabel(e.target.value)}
              placeholder={`Reverse label (default: "${DYNAMIC_META[relDynamic].reverseLabel}")`}
              className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-line text-[11px] text-ink"
            />
          )}

          <Button size="sm" variant="primary" className="w-full" onClick={handleAddEdge}>
            <Plus className="w-3.5 h-3.5" /> Add Relationship Edge
          </Button>
        </div>
      </Panel>
    </div>
  );
};
