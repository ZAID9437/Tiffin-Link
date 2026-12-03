import React, { useEffect, useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { fetchMealRecommendations } from '../../services/aiApi';
import AIExplanationPanel from './AIExplanationPanel';

export default function AIMealSuggestions({ limit = 4, budget = '' }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    fetchMealRecommendations(limit, budget)
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [limit, budget]);

  if (!data || !data.recommendations?.length) return null;

  return (
    <section className="mb-6 p-4 rounded-2xl bg-surface-container dark:bg-zinc-900 border border-outline-variant dark:border-zinc-800">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <h3 className="text-sm font-semibold text-onyx-black dark:text-bone-white">
            {data.is_cold_start ? 'Suggested Tiffins for You' : 'Personalized Meal Picks'}
          </h3>
        </div>
        <span className="text-xs text-secondary dark:text-zinc-400">
          {data.is_cold_start ? 'Cold-start preference match' : `Based on ${data.customer_order_count} past orders`}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {data.recommendations.map((meal) => (
          <div
            key={meal.item_id}
            className="p-3 rounded-xl bg-bone-white dark:bg-zinc-950 border border-outline-variant dark:border-zinc-800"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-onyx-black dark:text-bone-white">{meal.name}</h4>
                <p className="text-xs text-secondary dark:text-zinc-400">
                  {meal.provider_name} • {meal.category}
                </p>
              </div>
              <span className="text-xs font-bold text-onyx-black dark:text-bone-white">
                ₹{meal.price}
              </span>
            </div>
            <AIExplanationPanel
              explanation={meal.explanation}
              moduleName="meal_recommendations"
              targetId={meal.item_id}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
