import React, { useEffect, useState } from 'react';
import { Truck, Clock } from 'lucide-react';
import { fetchDeliveryRecommendations } from '../../services/aiApi';

export default function AIDeliveryRecommendations() {
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    fetchDeliveryRecommendations()
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!data) return null;

  return (
    <div className="p-4 rounded-2xl bg-surface-container dark:bg-zinc-900 border border-outline-variant dark:border-zinc-800">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <h3 className="text-sm font-semibold text-onyx-black dark:text-bone-white">
            AI Delivery Intelligence
          </h3>
        </div>
        <span className="text-xs text-secondary dark:text-zinc-400">
          ETA Model: {data.eta_model_used}
        </span>
      </div>

      {data.batch_suggestions?.length > 0 && (
        <div className="mb-3 space-y-1.5">
          {data.batch_suggestions.map((b) => (
            <div
              key={b.batch_id}
              className="p-2.5 rounded-xl bg-bone-white dark:bg-zinc-950 border border-outline-variant dark:border-zinc-800 text-xs"
            >
              <strong>Batch Suggestion ({b.batch_id}):</strong> {b.reason}
            </div>
          ))}
        </div>
      )}

      {data.assignments?.length === 0 ? (
        <p className="text-xs text-secondary dark:text-zinc-400">
          No pending delivery requests awaiting assignment right now.
        </p>
      ) : (
        <div className="space-y-2">
          {data.assignments.map((plan) => (
            <div
              key={plan.request_id}
              className="p-3 rounded-xl bg-bone-white dark:bg-zinc-950 border border-outline-variant dark:border-zinc-800 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-onyx-black dark:text-bone-white">
                  Order {plan.order_id}
                </span>
                <span className="inline-flex items-center gap-1 text-secondary dark:text-zinc-400">
                  <Clock className="w-3 h-3" /> Est. {plan.estimated_delivery_min} min (Delay risk: {plan.delay_risk})
                </span>
              </div>
              {plan.recommended_drivers?.[0] && (
                <p className="mt-1 text-secondary dark:text-zinc-300">
                  Top Driver: <strong>{plan.recommended_drivers[0].name}</strong> ({plan.recommended_drivers[0].suitability_score}%) — {plan.recommended_drivers[0].explanation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
