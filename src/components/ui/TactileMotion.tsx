import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
import { Bookmark, Check, Heart, Loader2 } from 'lucide-react';

// Shared literary spring curves
export const EDITORIAL_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.7 };
export const SQUASH_SPRING = { type: 'spring' as const, stiffness: 560, damping: 24, mass: 0.65 };

/**
 * 1. Toggle Squash
 * Spring-driven switch whose thumb stretches horizontally mid-flight and snaps into place.
 */
export interface SquashToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export const SquashToggle: React.FC<SquashToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  size = 'md',
  ariaLabel,
  className = '',
}) => {
  const [pressing, setPressing] = useState(false);
  const [sqKey, setSqKey] = useState(0);

  const trackW = size === 'sm' ? 'w-9 h-5' : 'w-11 h-6';
  const thumbSz = size === 'sm' ? 14 : 18;
  const travel = size === 'sm' ? 16 : 20;

  const trigger = () => {
    if (disabled) return;
    setSqKey((k) => k + 1);
    onChange(!checked);
  };

  const switchEl = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label || 'Toggle'}
      disabled={disabled}
      onPointerDown={() => !disabled && setPressing(true)}
      onPointerUp={() => setPressing(false)}
      onPointerLeave={() => setPressing(false)}
      onPointerCancel={() => setPressing(false)}
      onClick={trigger}
      className={`relative inline-flex ${trackW} shrink-0 items-center rounded-full border p-[2px] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:cursor-not-allowed ${
        checked
          ? 'bg-accent border-accent'
          : 'bg-subtle border-line-strong hover:border-ink-muted/60'
      } ${className}`}
    >
      <motion.span
        key={sqKey}
        initial={sqKey > 0 ? { scaleX: 1.34, scaleY: 0.8 } : false}
        animate={{
          x: checked ? travel : 0,
          scaleX: pressing ? 1.24 : 1,
          scaleY: pressing ? 0.86 : 1,
        }}
        transition={SQUASH_SPRING}
        style={{
          width: thumbSz,
          height: thumbSz,
          transformOrigin: checked ? 'right center' : 'left center',
        }}
        className={`block rounded-full shadow-sm ${
          checked ? 'bg-accent-ink' : 'bg-surface border border-line/80'
        }`}
      />
    </button>
  );

  if (!label && !description) return switchEl;
  return (
    <div className="flex items-start justify-between gap-3 w-full">
      <div className="min-w-0">
        {label && <div className="text-xs font-semibold text-ink">{label}</div>}
        {description && <div className="text-[11px] text-ink-muted mt-0.5 leading-snug">{description}</div>}
      </div>
      <div className="pt-0.5 shrink-0">{switchEl}</div>
    </div>
  );
};

/**
 * 2. Hold to Confirm
 * Press-and-hold destructive confirm button with smooth ink fill sweep and zero modal friction.
 */
export interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  label?: string;
  holdingLabel?: string;
  doneLabel?: string;
  durationMs?: number;
  icon?: React.ReactNode;
  variant?: 'danger' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'icon';
  title?: string;
  disabled?: boolean;
  className?: string;
}

export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  label = 'Hold to Delete',
  holdingLabel = 'Keep holding…',
  doneLabel = 'Done',
  durationMs = 850,
  icon,
  variant = 'danger',
  size = 'sm',
  title,
  disabled = false,
  className = '',
}) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const cancelHold = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setHolding(false);
    setProgress(0);
  };

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const beginHold = (e?: React.SyntheticEvent) => {
    if (e) e.stopPropagation();
    if (disabled || confirmed || holding) return;
    setHolding(true);
    startRef.current = performance.now();
    const tick = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / durationMs);
      setProgress(pct);
      if (pct >= 1) {
        rafRef.current = null;
        setHolding(false);
        setProgress(0);
        setConfirmed(true);
        onConfirm();
        setTimeout(() => setConfirmed(false), 1200);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const baseTone =
    variant === 'outline'
      ? 'border border-line-strong text-ink-secondary hover:text-danger hover:border-danger/45 bg-surface'
      : variant === 'ghost'
        ? 'text-ink-muted hover:text-danger hover:bg-danger-soft/60 border border-transparent'
        : 'bg-danger-soft text-danger border border-danger/25';

  const pad =
    size === 'icon'
      ? 'px-2 py-1.5 rounded-lg text-[10.5px] gap-1'
      : size === 'md'
        ? 'px-3.5 py-2 rounded-lg text-xs font-medium gap-1.5'
        : 'px-2.5 py-1.5 rounded-lg text-[11px] font-medium gap-1.5';

  return (
    <motion.button
      type="button"
      disabled={disabled}
      title={title || 'Press and hold to confirm'}
      aria-label={label}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      onPointerDown={beginHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          beginHold(e);
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') cancelHold();
      }}
      className={`relative inline-flex items-center justify-center overflow-hidden select-none whitespace-nowrap transition-colors disabled:opacity-50 ${baseTone} ${pad} ${
        holding ? 'ring-1 ring-danger/50' : ''
      } ${className}`}
    >
      {/* Filling progress sweep */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 bg-danger/90 transition-none"
        style={{ width: `${progress * 100}%` }}
      />
      <span
        className={`relative z-10 inline-flex items-center gap-1.5 transition-colors ${
          progress > 0.42 ? 'text-white' : confirmed ? 'text-sage' : ''
        }`}
      >
        {confirmed ? (
          <>
            <Check className="w-3.5 h-3.5" />
            {size !== 'icon' && <span>{doneLabel}</span>}
          </>
        ) : (
          <>
            {icon}
            {size !== 'icon' && <span>{holding ? holdingLabel : label}</span>}
            {size === 'icon' && holding && <span className="font-mono text-[9.5px]">Hold</span>}
          </>
        )}
      </span>
    </motion.button>
  );
};

/**
 * 3. Magnetic Button
 * Subtle spring-clamped pointer attraction for primary studio actions (disabled on touch devices).
 */
export const MagneticButton: React.FC<{
  children: React.ReactNode;
  maxOffset?: number;
  className?: string;
}> = ({ children, maxOffset = 4.5, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 300, damping: 20, mass: 0.5 });
  const sy = useSpring(my, { stiffness: 300, damping: 20, mass: 0.5 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    mx.set(Math.max(-maxOffset, Math.min(maxOffset, dx * maxOffset)));
    my.set(Math.max(-maxOffset, Math.min(maxOffset, dy * maxOffset)));
  };

  const reset = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      onPointerCancel={reset}
      style={{ x: sx, y: sy }}
      className={`inline-flex ${className}`}
    >
      {children}
    </motion.div>
  );
};

/**
 * 4. Tap Pill Glide
 * Shared-element spring-gliding active pill for tab rails and segmented switchers.
 */
export interface GlidingTabOption<T extends string> {
  id: T;
  label: React.ReactNode;
  shortLabel?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}

export function GlidingTabBar<T extends string>({
  tabs,
  value,
  onChange,
  layoutId,
  className = '',
  buttonClassName = '',
  pillClassName = 'bg-surface shadow-sm border border-accent/25 rounded-xl',
  activeTextClassName = 'text-accent',
  inactiveTextClassName = 'text-ink-secondary hover:text-ink',
}: {
  tabs: Array<GlidingTabOption<T>>;
  value: T;
  onChange: (id: T) => void;
  layoutId: string;
  className?: string;
  buttonClassName?: string;
  pillClassName?: string;
  activeTextClassName?: string;
  inactiveTextClassName?: string;
}) {
  return (
    <div className={className}>
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`relative inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${buttonClassName} ${
              active ? activeTextClassName : inactiveTextClassName
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={EDITORIAL_SPRING}
                className={`absolute inset-0 ${pillClassName}`}
              />
            )}
            {Icon && <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />}
            {t.shortLabel ? (
              <>
                <span className="relative z-10 hidden sm:inline">{t.label}</span>
                <span className="relative z-10 sm:hidden">{t.shortLabel}</span>
              </>
            ) : (
              <span className="relative z-10">{t.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 5. Skeleton Handoff
 * Smooth crossfade between editorial shimmer skeletons and live loaded content.
 */
export const EditorialCardSkeleton: React.FC<{ lines?: number; count?: number; className?: string }> = ({
  lines = 3,
  count = 2,
  className = '',
}) => (
  <div className={`grid gap-3 md:grid-cols-2 ${className}`}>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-2xl border border-line bg-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="h-4 w-24 rounded-full ai-shimmer" />
          <div className="h-4 w-14 rounded-full ai-shimmer" />
        </div>
        <div className="h-4 w-3/4 rounded-md ai-shimmer" />
        {Array.from({ length: lines }).map((__, j) => (
          <div
            key={j}
            className="h-3 rounded-md ai-shimmer"
            style={{ width: j === lines - 1 ? '62%' : '100%' }}
          />
        ))}
      </div>
    ))}
  </div>
);

export const ProseSkeleton: React.FC<{ lines?: number; className?: string }> = ({ lines = 6, className = '' }) => (
  <div className={`rounded-xl border border-line bg-canvas p-4 space-y-2.5 ${className}`}>
    {Array.from({ length: lines }).map((_, i) => (
      <div
        key={i}
        className="h-3.5 rounded-md ai-shimmer"
        style={{ width: i === lines - 1 ? '54%' : i === 2 ? '88%' : '100%' }}
      />
    ))}
  </div>
);

export const SkeletonHandoff: React.FC<{
  loading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  idKey?: string;
}> = ({ loading, skeleton, children, idKey = 'content' }) => (
  <AnimatePresence mode="wait" initial={false}>
    {loading ? (
      <motion.div
        key="skeleton"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
      >
        {skeleton}
      </motion.div>
    ) : (
      <motion.div
        key={idKey}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);

/**
 * 6. Button to Progress
 * CTA pill that morphs smoothly into a live progress track and settles on a sage confirmation state.
 */
export type ProgressBtnStatus = 'idle' | 'working' | 'done';

export const ProgressButton: React.FC<{
  status: ProgressBtnStatus;
  onClick: () => void;
  idleLabel: string;
  workingLabel?: string;
  doneLabel?: string;
  progress?: number; // 0-100 optional determinate fill
  icon?: React.ReactNode;
  size?: 'sm' | 'md';
  variant?: 'primary' | 'outline';
  disabled?: boolean;
  className?: string;
}> = ({
  status,
  onClick,
  idleLabel,
  workingLabel = 'Working…',
  doneLabel = 'Done',
  progress,
  icon,
  size = 'md',
  variant = 'primary',
  disabled = false,
  className = '',
}) => {
  const tone =
    status === 'done'
      ? 'bg-sage text-white border border-sage shadow-sm'
      : variant === 'outline'
        ? 'bg-surface border border-line-strong text-ink hover:bg-subtle'
        : 'bg-accent text-accent-ink border border-accent hover:bg-accent-hover shadow-sm';

  const pad = size === 'sm' ? 'px-3 py-1.5 text-xs rounded-lg gap-1.5' : 'px-4 py-2 text-xs font-medium rounded-xl gap-2';

  return (
    <motion.button
      type="button"
      disabled={disabled || status === 'working'}
      onClick={onClick}
      layout
      whileTap={status === 'idle' && !disabled ? { scale: 0.97 } : undefined}
      transition={EDITORIAL_SPRING}
      className={`relative inline-flex items-center justify-center overflow-hidden whitespace-nowrap transition-colors disabled:cursor-not-allowed ${tone} ${pad} ${className}`}
    >
      {status === 'working' && (
        <motion.span
          aria-hidden
          initial={{ width: progress !== undefined ? `${progress}%` : '18%' }}
          animate={
            progress !== undefined
              ? { width: `${Math.max(8, Math.min(100, progress))}%` }
              : { width: ['18%', '82%', '96%'] }
          }
          transition={
            progress !== undefined
              ? { duration: 0.25 }
              : { duration: 1.5, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' }
          }
          className="pointer-events-none absolute inset-y-0 left-0 bg-white/25"
        />
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={status}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.14 }}
          className="relative z-10 inline-flex items-center gap-1.5"
        >
          {status === 'working' && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
          {status === 'done' && <Check className="w-3.5 h-3.5 shrink-0" />}
          {status === 'idle' && icon}
          <span>{status === 'working' ? workingLabel : status === 'done' ? doneLabel : idleLabel}</span>
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
};

/**
 * 7. Origin Aware Menu
 * Anchored popover/dropdown that expands cleanly out of its trigger corner.
 */
const ORIGIN_MAP = {
  'top-right': { origin: 'top right', x: 4, y: -6 },
  'top-left': { origin: 'top left', x: -4, y: -6 },
  'bottom-left': { origin: 'bottom left', x: -4, y: 6 },
  'bottom-right': { origin: 'bottom right', x: 4, y: 6 },
  center: { origin: 'center top', x: 0, y: -8 },
} as const;

export const OriginAwareMenu: React.FC<{
  open: boolean;
  origin?: keyof typeof ORIGIN_MAP;
  className?: string;
  children: React.ReactNode;
}> = ({ open, origin = 'top-right', className = '', children }) => {
  const cfg = ORIGIN_MAP[origin];
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92, x: cfg.x, y: cfg.y }}
          animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, x: cfg.x * 0.6, y: cfg.y * 0.6 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: cfg.origin }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * 8. Search Expand
 * Expanding search trigger pill with smooth width spring and keycap morph (never causes header overflow).
 */
export const SearchExpandButton: React.FC<{
  onClick: () => void;
  placeholder?: string;
  shortcut?: string;
  className?: string;
}> = ({ onClick, placeholder = 'Jump to chapter, cast, lore…', shortcut = '⌘K', className = '' }) => {
  const [engaged, setEngaged] = useState(false);
  return (
    <motion.button
      type="button"
      onClick={onClick}
      onHoverStart={() => setEngaged(true)}
      onHoverEnd={() => setEngaged(false)}
      onFocus={() => setEngaged(true)}
      onBlur={() => setEngaged(false)}
      animate={{ width: engaged ? 228 : 168 }}
      transition={EDITORIAL_SPRING}
      className={`hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-subtle/85 border text-xs transition-colors shrink-0 ${
        engaged
          ? 'border-accent/45 bg-surface text-ink shadow-sm'
          : 'border-line text-ink-muted hover:border-line-strong'
      } ${className}`}
    >
      <motion.svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={{ scale: engaged ? 1.1 : 1, rotate: engaged ? -8 : 0 }}
        transition={EDITORIAL_SPRING}
        className={`w-3.5 h-3.5 shrink-0 ${engaged ? 'text-accent' : ''}`}
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </motion.svg>
      <span className="flex-1 text-left truncate">{placeholder}</span>
      <motion.kbd
        animate={{ scale: engaged ? 1.06 : 1 }}
        transition={EDITORIAL_SPRING}
        className={`px-1.5 py-0.5 rounded border text-[10px] font-mono shrink-0 ${
          engaged
            ? 'bg-accent-soft border-accent/30 text-accent'
            : 'bg-surface border-line text-ink-muted'
        }`}
      >
        {shortcut}
      </motion.kbd>
    </motion.button>
  );
};

/**
 * 9. Velocity Tilt
 * Physics-based pointer & velocity card tilt (clamped softly to preserve editorial calm).
 */
export const VelocityTiltCard: React.FC<{
  children: React.ReactNode;
  maxTilt?: number;
  className?: string;
  onClick?: () => void;
}> = ({ children, maxTilt = 5, className = '', onClick }) => {
  const ref = useRef<HTMLDivElement>(null);
  const lastX = useRef<number | null>(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const sheenX = useMotionValue(50);

  const springRx = useSpring(rx, { stiffness: 260, damping: 22, mass: 0.55 });
  const springRy = useSpring(ry, { stiffness: 260, damping: 22, mass: 0.55 });
  const sheenBg = useTransform(
    sheenX,
    (v) => `radial-gradient(circle at ${v}% 24%, rgba(255,250,240,0.22), transparent 62%)`,
  );

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const vx = lastX.current !== null ? Math.max(-14, Math.min(14, e.clientX - lastX.current)) : 0;
    lastX.current = e.clientX;
    ry.set((px - 0.5) * 2 * maxTilt + vx * 0.14);
    rx.set((0.5 - py) * 2 * maxTilt);
    sheenX.set(px * 100);
  };

  const reset = () => {
    lastX.current = null;
    rx.set(0);
    ry.set(0);
    sheenX.set(50);
  };

  return (
    <div style={{ perspective: 900 }} className={className}>
      <motion.div
        ref={ref}
        onClick={onClick}
        onPointerMove={onMove}
        onPointerLeave={reset}
        onPointerCancel={reset}
        style={{ rotateX: springRx, rotateY: springRy, transformStyle: 'preserve-3d' }}
        className="relative h-full w-full"
      >
        {children}
        <motion.div
          aria-hidden
          style={{ background: sheenBg }}
          className="pointer-events-none absolute inset-0 rounded-xl opacity-80 mix-blend-soft-light"
        />
      </motion.div>
    </div>
  );
};

/**
 * 10. Liquid Heart (plus editorial Ink Bookmark alternative)
 * Burgundy oxblood liquid-ink burst on favorite/resonance actions.
 */
const DROP_ANGLES = [0, 60, 120, 180, 240, 300];

export const LiquidHeartButton: React.FC<{
  active: boolean;
  onToggle: () => void;
  variant?: 'heart' | 'bookmark';
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({ active, onToggle, variant = 'heart', label, size = 'sm', className = '' }) => {
  const [burstKey, setBurstKey] = useState(0);
  const iconSz = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!active) setBurstKey((k) => k + 1);
    onToggle();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={active}
      title={label || (variant === 'bookmark' ? (active ? 'Remove ink bookmark' : 'Bookmark') : (active ? 'Remove heart' : 'Resonated'))}
      className={`relative inline-flex items-center justify-center rounded-full border transition-colors ${
        size === 'sm' ? 'h-7 px-2 gap-1 text-[10.5px]' : 'h-8 px-2.5 gap-1.5 text-xs'
      } ${
        active
          ? 'bg-accent-soft border-accent/40 text-accent font-medium'
          : 'bg-surface border-line text-ink-muted hover:text-accent hover:border-accent/35'
      } ${className}`}
    >
      {/* Liquid ink droplet burst */}
      <AnimatePresence>
        {burstKey > 0 && active && (
          <span key={burstKey} aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
            <motion.span
              initial={{ scale: 0.4, opacity: 0.7 }}
              animate={{ scale: 2.1, opacity: 0 }}
              transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
              className="absolute w-4 h-4 rounded-full border border-accent"
            />
            {DROP_ANGLES.map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const dist = idx % 2 === 0 ? 15 : 11;
              return (
                <motion.span
                  key={deg}
                  initial={{ x: 0, y: 0, scale: 0.9, opacity: 1 }}
                  animate={{
                    x: Math.cos(rad) * dist,
                    y: Math.sin(rad) * dist,
                    scale: 0,
                    opacity: 0,
                  }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute w-1.5 h-1.5 rounded-full bg-accent"
                />
              );
            })}
          </span>
        )}
      </AnimatePresence>

      <motion.span
        key={`${active}-${burstKey}`}
        initial={active ? { scale: 0.65 } : false}
        animate={active ? { scale: [1, 1.38, 0.88, 1.12, 1] } : { scale: 1 }}
        transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 inline-flex"
      >
        {variant === 'bookmark' ? (
          <Bookmark className={`${iconSz} ${active ? 'fill-accent text-accent' : ''}`} />
        ) : (
          <Heart className={`${iconSz} ${active ? 'fill-accent text-accent' : ''}`} />
        )}
      </motion.span>
      {label && <span className="relative z-10">{label}</span>}
    </button>
  );
};
