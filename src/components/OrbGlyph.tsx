import React from 'react';
import { OrbId } from '../data/talismans';

interface OrbGlyphProps {
  orbId: OrbId;
  size?: number;
  className?: string;
}

export const OrbGlyph: React.FC<OrbGlyphProps> = ({ orbId, size = 20, className = '' }) => {
  switch (orbId) {
    case 'reshaping':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#38BDF8" strokeWidth="1.75" fill="#0C2436" />
          <path d="M8.5 9.5L12 6.5L15.5 9.5L12 17.5L8.5 9.5Z" stroke="#7DD3FC" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'reforging':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#F59E0B" strokeWidth="1.75" fill="#2A1D0B" />
          <path d="M12 5.5L14.1 9.9L18.5 12L14.1 14.1L12 18.5L9.9 14.1L5.5 12L9.9 9.9L12 5.5Z" stroke="#FCD34D" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'focus':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#A78BFA" strokeWidth="1.75" fill="#1E1635" />
          <circle cx="12" cy="12" r="4.5" stroke="#C4B5FD" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="1.5" fill="#DDD6FE" />
        </svg>
      );
    case 'mutation':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#34D399" strokeWidth="1.75" fill="#0B281E" />
          <path d="M8 9C10 7.5 14 7.5 16 9M8 15C10 16.5 14 16.5 16 15M9 12H15" stroke="#6EE7B7" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'exchange':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#2DD4BF" strokeWidth="1.75" fill="#0A2826" />
          <path d="M8 10H16M16 10L13.5 7.5M16 14H8M8 14L10.5 16.5" stroke="#5EEAD4" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'attunement':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#FB7185" strokeWidth="1.75" fill="#2E1118" />
          <path d="M12 16.5V7.5M12 7.5L8.5 11M12 7.5L15.5 11" stroke="#FDA4AF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'binding':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#CBD5E1" strokeWidth="1.75" fill="#1A2230" />
          <rect x="8.5" y="11" width="7" height="5.5" rx="1.2" stroke="#F8FAFC" strokeWidth="1.5" />
          <path d="M10 11V9.5C10 8.4 10.9 7.5 12 7.5C13.1 7.5 14 8.4 14 9.5V11" stroke="#F8FAFC" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
};

interface TalismanRibbonProps {
  modCount: number;
  className?: string;
}

export const TalismanRibbon: React.FC<TalismanRibbonProps> = ({ modCount, className = '' }) => {
  const count = Math.max(1, Math.min(4, modCount));
  const colorMap: Record<number, { text: string; bar: string; label: string }> = {
    1: { text: 'text-slate-300', bar: '#94A3B8', label: 'Gray Ribbon · 1 Mod' },
    2: { text: 'text-emerald-400', bar: '#22C55E', label: 'Green Ribbon · 2 Mods' },
    3: { text: 'text-sky-400', bar: '#3B82F6', label: 'Blue Ribbon · 3 Mods' },
    4: { text: 'text-rose-400', bar: '#EF4444', label: 'Red Ribbon · 4 Mods' },
  };
  const cfg = colorMap[count];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${cfg.text} ${className}`}>
      <span className="tracking-tight" aria-label={cfg.label}>
        {'★'.repeat(count)}
      </span>
      <span className="text-slate-400">{cfg.label}</span>
    </span>
  );
};
