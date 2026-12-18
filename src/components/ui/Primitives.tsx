import React from 'react';
import { X, CheckCircle2, Info, AlertTriangle, AlertCircle } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: 'default' | 'accent' | 'brass' | 'sage' | 'danger' | 'outline';
  className?: string;
}> = ({ children, variant = 'default', className = '' }) => {
  const styles: Record<string, string> = {
    default: 'bg-subtle text-ink-secondary',
    accent: 'bg-accent-soft text-accent font-medium',
    brass: 'bg-brass-soft text-brass font-medium',
    sage: 'bg-sage-soft text-sage font-medium',
    danger: 'bg-danger-soft text-danger font-medium',
    outline: 'border border-line text-ink-secondary',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] leading-4 ${styles[variant]} ${className}`}>
      {children}
    </span>
  );
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
    size?: 'sm' | 'md' | 'lg';
  }
> = ({ variant = 'secondary', size = 'md', className = '', children, ...props }) => {
  const variants = {
    primary: 'bg-accent text-accent-ink hover:bg-accent-hover shadow-sm',
    secondary: 'bg-subtle text-ink hover:bg-line/70',
    outline: 'border border-line-strong text-ink hover:bg-subtle',
    ghost: 'text-ink-secondary hover:bg-subtle hover:text-ink',
    danger: 'bg-danger-soft text-danger hover:bg-danger hover:text-white',
  };
  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'px-3.5 py-2 text-xs font-medium rounded-lg gap-2',
    lg: 'px-5 py-2.5 text-sm font-medium rounded-xl gap-2',
  };
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
};

export const Panel: React.FC<{
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}> = ({ children, className = '', style }) => (
  <div style={style} className={`bg-surface border border-line rounded-2xl shadow-editorial ${className}`}>
    {children}
  </div>
);

export const SectionEyebrow: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted ${className}`}>{children}</div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4 animate-fade-in" onClick={onClose}>
      <div
        className={`w-full ${maxWidth} bg-surface border border-line rounded-2xl shadow-sheet overflow-hidden max-h-[88vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-line">
          <div>
            <h3 className="font-display text-2xl font-semibold leading-tight text-ink">{title}</h3>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:bg-subtle hover:text-ink transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const toastQueue = useAppStore((s) => s.toastQueue);
  const dismissToast = useAppStore((s) => s.dismissToast);
  if (!toastQueue.length) return null;

  const iconFor = (tone: string) => {
    if (tone === 'success') return <CheckCircle2 className="w-4 h-4 text-sage shrink-0" />;
    if (tone === 'warning') return <AlertTriangle className="w-4 h-4 text-brass shrink-0" />;
    if (tone === 'error') return <AlertCircle className="w-4 h-4 text-danger shrink-0" />;
    return <Info className="w-4 h-4 text-accent shrink-0" />;
  };

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] flex flex-col items-center gap-2 pointer-events-none">
      {toastQueue.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-center gap-2.5 bg-elevated border border-line-strong text-ink text-xs px-3.5 py-2.5 rounded-xl shadow-sheet animate-fade-in"
        >
          {iconFor(t.tone)}
          <span className="max-w-[260px]">{t.message}</span>
          <button onClick={() => dismissToast(t.id)} className="text-ink-muted hover:text-ink ml-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
