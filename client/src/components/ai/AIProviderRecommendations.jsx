import React, { useEffect, useState } from 'react';
import { Sparkles, MapPin, RefreshCw } from 'lucide-react';
import { fetchSmartProviderMatches } from '../../services/aiApi';
import AIConfidenceIndicator from './AIConfidenceIndicator';
import AIExplanationPanel from './AIExplanationPanel';

export default function AIProviderRecommendations({ dietary = '', budget = null, onSelectProvider }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadMatches = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchSmartProviderMatches({
        dietary,
        budget: budget ? Number(budget) : undefined
      });
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Unable to load AI provider matches');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, [dietary, budget]);

  if (error || !data || !data.recommendations?.length) return null;

  const topOrderable = data.recommendations.filter((r) => r.is_orderable).slice(0, 3);
  if (!topOrderable.length) return null;

  return (
    <section className="mb-6 p-4 rounded-2xl bg-surface-container dark:bg-zinc-900 border border-outline-variant dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <h3 className="text-sm font-semibold text-onyx-black dark:text-bone-white">
            AI Smart Kitchen Matches
          </h3>
          {data.fallback_used && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
              Quick Match
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={loadMatches}
          disabled={loading}
          className="inline-flex items-center gap-1 text-xs text-secondary dark:text-zinc-300 hover:underline"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {topOrderable.map((prov) => (
          <div
            key={prov.provider_id}
            className="p-3.5 rounded-xl bg-bone-white dark:bg-zinc-950 border border-outline-variant dark:border-zinc-800 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold text-sm text-onyx-black dark:text-bone-white">
                  {prov.name}
                </h4>
                <span
                  className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[#18181B] text-[#FAF8F5] dark:bg-amber-400 dark:text-[#18181B] shrink-0"
                  title="Overall AI match score based on your taste, budget, distance, and kitchen reliability"
                >
                  {Math.round(prov.suitability_score)}% Match
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                <AIConfidenceIndicator confidence={prov.confidence} isFallback={data.fallback_used} />
                {prov.distance_km !== null && prov.distance_km !== undefined && (
                  <span className="inline-flex items-center gap-1 text-xs text-secondary dark:text-zinc-400">
                    <MapPin className="w-3 h-3" />
                    {prov.distance_km} km
                  </span>
                )}
              </div>
              <AIExplanationPanel
                explanation={prov.explanation}
                breakdown={prov.breakdown}
                moduleName="provider_matching"
                targetId={prov.provider_id}
              />
            </div>

            {onSelectProvider && (
              <button
                type="button"
                onClick={() => onSelectProvider(prov.provider_id)}
                className="mt-3 w-full py-2 px-3 rounded-lg bg-[#18181B] text-[#FAF8F5] dark:bg-amber-400 dark:text-[#18181B] text-xs font-semibold hover:opacity-90 transition cursor-pointer"
              >
                View Kitchen Menu
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
