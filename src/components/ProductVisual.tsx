import { useEffect, useState } from 'react';
import {
  Cpu,
  HardDrive,
  Headphones,
  Keyboard,
  Package,
  Wrench,
  Zap,
} from 'lucide-react';
import type { AccentTone } from '../types';

interface ProductVisualProps {
  src?: string;
  alt: string;
  category?: string;
  sku?: string;
  accentTone?: AccentTone;
  className?: string;
  compact?: boolean;
  onLoadError?: () => void;
}

const TONE_CLASSES: Record<AccentTone, { bg: string; icon: string; ring: string }> = {
  amber: {
    bg: 'from-[#161B2E] via-[#131929] to-[#231B12]',
    icon: 'text-amber-400/90',
    ring: 'border-amber-500/20',
  },
  sky: {
    bg: 'from-[#11192D] via-[#0F172A] to-[#0E2438]',
    icon: 'text-sky-400/90',
    ring: 'border-sky-500/20',
  },
  slate: {
    bg: 'from-[#151C2C] via-[#101624] to-[#1A2336]',
    icon: 'text-slate-300/90',
    ring: 'border-slate-500/20',
  },
  emerald: {
    bg: 'from-[#111B2B] via-[#0F1826] to-[#102624]',
    icon: 'text-emerald-400/90',
    ring: 'border-emerald-500/20',
  },
  indigo: {
    bg: 'from-[#13182E] via-[#111729] to-[#1C1D38]',
    icon: 'text-indigo-300/90',
    ring: 'border-indigo-400/20',
  },
};

function CategoryGlyph({
  category,
  className,
}: {
  category?: string;
  className: string;
}) {
  const lower = (category || '').toLowerCase();
  if (lower.includes('power') || lower.includes('charg') || lower.includes('cable')) {
    return <Zap className={className} strokeWidth={1.5} />;
  }
  if (lower.includes('tool') || lower.includes('gear') || lower.includes('repair')) {
    return <Wrench className={className} strokeWidth={1.5} />;
  }
  if (lower.includes('audio') || lower.includes('head') || lower.includes('desk')) {
    return <Headphones className={className} strokeWidth={1.5} />;
  }
  if (lower.includes('storage') || lower.includes('ssd') || lower.includes('drive')) {
    return <HardDrive className={className} strokeWidth={1.5} />;
  }
  if (lower.includes('key') || lower.includes('pc') || lower.includes('build')) {
    return <Keyboard className={className} strokeWidth={1.5} />;
  }
  if (lower.includes('chip') || lower.includes('electro') || lower.includes('tech')) {
    return <Cpu className={className} strokeWidth={1.5} />;
  }
  return <Package className={className} strokeWidth={1.5} />;
}

export function ProductVisual({
  src,
  alt,
  category,
  sku,
  accentTone = 'amber',
  className = '',
  compact = false,
  onLoadError,
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const tone = TONE_CLASSES[accentTone] || TONE_CLASSES.amber;
  const cleanSrc = src?.trim();

  if (cleanSrc && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#101829] ${className}`}>
        <img
          src={cleanSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => {
            setFailed(true);
            onLoadError?.();
          }}
          className="w-full h-full object-cover transition-transform duration-300 ease-out"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${tone.bg} flex flex-col items-center justify-center select-none ${className}`}
      role="img"
      aria-label={alt}
    >
      <div
        className={`rounded-2xl border ${tone.ring} bg-[#0A101D]/60 flex items-center justify-center ${
          compact ? 'w-10 h-10' : 'w-16 h-16'
        }`}
      >
        <CategoryGlyph
          category={category}
          className={`${tone.icon} ${compact ? 'w-5 h-5' : 'w-8 h-8'}`}
        />
      </div>
      {!compact && sku && (
        <span className="mt-3 font-mono text-[11px] tracking-wider text-slate-400">
          {sku}
        </span>
      )}
    </div>
  );
}
