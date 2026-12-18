import React from 'react';
import { BookProject } from '../../types';
import { STUDIO_ASSETS } from '../../data/embeddedAssets';

interface BookJacketPreviewProps {
  book: BookProject;
  className?: string;
  compact?: boolean;
}

export const BookJacketPreview: React.FC<BookJacketPreviewProps> = ({
  book,
  className = '',
  compact = false,
}) => {
  const style = book.coverStyle || 'photo_overlay';
  const accent = book.metadata.coverThemeColor || '#9a342d';
  const coverUrl = book.metadata.coverUrl || STUDIO_ASSETS.cover;
  const imprint = book.metadata.imprint || 'FOLIO Press';
  const author = book.metadata.authorName || 'Author';
  const seriesLine = book.metadata.seriesName
    ? `${book.metadata.seriesName}${book.metadata.seriesVolume ? ` · #${book.metadata.seriesVolume}` : ''}`
    : book.genre;

  if (style === 'minimal_typographic') {
    return (
      <div
        className={`relative aspect-[2/3] rounded-xl overflow-hidden shadow-sheet border border-black/15 flex flex-col justify-between text-center select-none ${
          compact ? 'p-2.5' : 'p-4'
        } ${className}`}
        style={{ backgroundColor: accent }}
      >
        <div className="absolute inset-2 rounded-lg border border-amber-100/35 pointer-events-none" />
        <div className={`relative z-10 uppercase tracking-[0.2em] text-amber-100/85 font-medium truncate ${compact ? 'text-[6.5px]' : 'text-[8.5px]'}`}>
          {seriesLine}
        </div>
        <div className="relative z-10 px-1 space-y-1.5">
          <div className={`font-display font-semibold text-[#fdf8ee] leading-[1.05] ${compact ? 'text-xs' : 'text-xl'}`}>
            {book.title}
          </div>
          {!compact && book.subtitle && (
            <div className="font-serif italic text-[10px] text-[#fdf8ee]/80 line-clamp-2">{book.subtitle}</div>
          )}
          <div className="mx-auto w-8 h-px bg-amber-200/60 mt-1.5" />
        </div>
        <div className="relative z-10 space-y-0.5">
          <div className={`uppercase tracking-[0.16em] text-[#fdf8ee]/95 font-medium truncate ${compact ? 'text-[7px]' : 'text-[9.5px]'}`}>
            {author}
          </div>
          {!compact && (
            <div className="text-[7px] uppercase tracking-[0.22em] text-amber-100/65 truncate">{imprint}</div>
          )}
        </div>
      </div>
    );
  }

  if (style === 'classic_band') {
    return (
      <div
        className={`relative aspect-[2/3] rounded-xl overflow-hidden shadow-sheet border border-black/15 flex flex-col justify-between select-none bg-[#f8f2e4] ${className}`}
      >
        <div className={`relative ${compact ? 'h-[52%]' : 'h-[55%]'} overflow-hidden`}>
          <img src={coverUrl} alt={`${book.title} Cover`} className="w-full h-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 h-3" style={{ backgroundColor: accent }} />
        </div>
        <div className={`flex-1 flex flex-col justify-between text-center ${compact ? 'p-2' : 'p-3.5'}`}>
          <div>
            <div className={`font-display font-bold text-[#1f1b16] leading-tight line-clamp-2 ${compact ? 'text-[11px]' : 'text-base'}`}>
              {book.title}
            </div>
            {!compact && (
              <div className="text-[8.5px] uppercase tracking-[0.16em] text-[#6d6256] mt-1 truncate">
                {book.genre}
              </div>
            )}
          </div>
          <div className="space-y-0.5">
            <div className={`uppercase tracking-[0.14em] font-semibold truncate ${compact ? 'text-[6.5px]' : 'text-[9px]'}`} style={{ color: accent }}>
              {author}
            </div>
            {!compact && (
              <div className="text-[6.5px] uppercase tracking-[0.22em] text-[#847768] truncate">{imprint}</div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (style === 'split_arch') {
    return (
      <div
        className={`relative aspect-[2/3] rounded-xl overflow-hidden shadow-sheet border border-white/15 flex flex-col justify-between text-center select-none ${
          compact ? 'p-2' : 'p-3.5'
        } ${className}`}
        style={{ background: `linear-gradient(165deg, ${accent} 0%, #1c1917 100%)` }}
      >
        <div className="space-y-0.5">
          <div className={`uppercase tracking-[0.18em] text-amber-200/85 truncate ${compact ? 'text-[6px]' : 'text-[8px]'}`}>
            {imprint}
          </div>
          <div className={`font-display font-semibold text-[#fdf8ee] leading-tight line-clamp-2 ${compact ? 'text-[11px]' : 'text-base'}`}>
            {book.title}
          </div>
        </div>
        <div className={`relative mx-auto w-[80%] ${compact ? 'h-[48%]' : 'h-[50%]'} rounded-t-full overflow-hidden border border-amber-100/40 shadow-inner`}>
          <img src={coverUrl} alt={`${book.title} Cover`} className="w-full h-full object-cover" />
        </div>
        <div className={`uppercase tracking-[0.16em] text-[#fdf8ee]/90 font-medium truncate ${compact ? 'text-[6.5px]' : 'text-[9px]'}`}>
          {author}
        </div>
      </div>
    );
  }

  // Default: photo_overlay
  return (
    <div
      className={`relative aspect-[2/3] rounded-xl overflow-hidden shadow-sheet border border-white/25 group select-none ${className}`}
    >
      <img
        src={coverUrl}
        alt={`${book.title} Jacket`}
        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <div
        className="absolute inset-0 flex flex-col justify-between text-center"
        style={{
          padding: compact ? '0.625rem' : '0.9rem',
          background: `linear-gradient(to bottom, ${accent}55 0%, transparent 32%, transparent 56%, rgba(12,10,9,0.82) 100%)`,
        }}
      >
        <span className={`uppercase tracking-[0.2em] text-amber-100/95 font-medium truncate drop-shadow ${compact ? 'text-[6px]' : 'text-[8px]'}`}>
          {imprint}
        </span>
        <div>
          <div className={`font-display font-semibold text-white leading-tight drop-shadow line-clamp-2 ${compact ? 'text-xs' : 'text-base'}`}>
            {book.title}
          </div>
          <div className={`tracking-[0.14em] uppercase text-white/85 mt-1 truncate ${compact ? 'text-[6.5px]' : 'text-[9px]'}`}>
            {author}
          </div>
        </div>
      </div>
    </div>
  );
};
