import React, { useState } from 'react';
import { Info, ThumbsUp, ThumbsDown } from 'lucide-react';
import { submitAiFeedback } from '../../services/aiApi';

const toQualityLabel = (score) => {
  if (score >= 85) return 'Great';
  if (score >= 65) return 'Good';
  return 'Fair';
};

export default function AIExplanationPanel({ explanation, breakdown, moduleName, targetId }) {
  const [feedbackSent, setFeedbackSent] = useState(null);

  const handleFeedback = async (helpful) => {
    if (!moduleName || !targetId || feedbackSent !== null) return;
    setFeedbackSent(helpful ? 'up' : 'down');
    try {
      await submitAiFeedback(moduleName, targetId, helpful);
    } catch {
      // Non-blocking feedback
    }
  };

  return (
    <div className="mt-2 p-3 rounded-xl bg-bone-white dark:bg-zinc-900/60 border border-outline-variant dark:border-zinc-800 text-xs text-secondary dark:text-zinc-300">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <p className="leading-relaxed">{explanation}</p>
        </div>
        {moduleName && targetId && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleFeedback(true)}
              disabled={feedbackSent !== null}
              aria-label="Helpful recommendation"
              className={`p-1 rounded hover:bg-surface-container dark:hover:bg-zinc-800 cursor-pointer ${
                feedbackSent === 'up' ? 'text-emerald-700 dark:text-emerald-400' : 'opacity-60'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleFeedback(false)}
              disabled={feedbackSent !== null}
              aria-label="Not helpful recommendation"
              className={`p-1 rounded hover:bg-surface-container dark:hover:bg-zinc-800 cursor-pointer ${
                feedbackSent === 'down' ? 'text-red-600 dark:text-red-400' : 'opacity-60'
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {breakdown && (
        <div className="mt-2.5 pt-2 border-t border-outline-variant/60 dark:border-zinc-800 flex flex-wrap gap-1.5 text-[11px]">
          <span className="px-2 py-0.5 rounded-md bg-surface-container dark:bg-zinc-800">
            Taste: <strong>{toQualityLabel(breakdown.preference_score)}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-surface-container dark:bg-zinc-800">
            Price Fit: <strong>{toQualityLabel(breakdown.budget_score)}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-md bg-surface-container dark:bg-zinc-800">
            Reliability: <strong>{toQualityLabel(breakdown.reliability_score)}</strong>
          </span>
        </div>
      )}
    </div>
  );
}
