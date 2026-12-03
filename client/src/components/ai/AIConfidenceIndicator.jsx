import React from 'react';
import { Sparkles } from 'lucide-react';

export default function AIConfidenceIndicator({ confidence = 0.5, isFallback = false }) {
  const pct = Math.round((Number(confidence) || 0) * 100);
  const label = isFallback
    ? 'Popular Kitchen'
    : pct >= 80
      ? 'Top Pick'
      : pct >= 55
        ? 'Good Match'
        : 'New Kitchen';

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border border-outline-variant bg-surface-container text-onyx-black dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700"
      title={`Data completeness: ${pct}%`}
    >
      <Sparkles className="w-3 h-3 text-amber-700 dark:text-amber-400" />
      <span>{label}</span>
    </span>
  );
}
