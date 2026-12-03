import React, { useEffect, useState } from 'react';
import { TrendingUp, AlertTriangle } from 'lucide-react';
import { fetchDemandForecast } from '../../services/aiApi';

export default function AIDemandInsights({ providerId = '', horizonDays = 7 }) {
  const [forecast, setForecast] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchDemandForecast(horizonDays, providerId)
      .then((res) => {
        if (active) setForecast(res.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [providerId, horizonDays]);

  if (loading || !forecast) return null;

  return (
    <div className="p-4 rounded-2xl bg-surface-container dark:bg-zinc-900 border border-outline-variant dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <h3 className="text-sm font-semibold text-onyx-black dark:text-bone-white">
            AI Demand Forecast ({horizonDays}-Day Horizon)
          </h3>
        </div>
        <span className="text-xs px-2.5 py-0.5 rounded-full bg-bone-white dark:bg-zinc-800 border border-outline-variant dark:border-zinc-700 text-secondary dark:text-zinc-300">
          Model: {forecast.selected_model} • {forecast.historical_orders_used} orders used
        </span>
      </div>

      {forecast.insufficient_data_warning && (
        <div className="mb-3 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{forecast.insufficient_data_warning}</span>
        </div>
      )}

      <p className="text-xs text-secondary dark:text-zinc-300 mb-3">{forecast.summary}</p>

      {forecast.daily_forecasts?.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {forecast.daily_forecasts.map((day) => (
            <div
              key={day.date}
              className="p-2.5 rounded-xl bg-bone-white dark:bg-zinc-950 border border-outline-variant dark:border-zinc-800 text-xs"
            >
              <div className="font-semibold text-onyx-black dark:text-bone-white">
                {day.day_of_week.slice(0, 3)}
              </div>
              <div className="text-[11px] text-secondary dark:text-zinc-400">{day.date}</div>
              <div className="mt-1.5 text-sm font-bold text-onyx-black dark:text-bone-white">
                {day.expected_total_orders} <span className="text-[10px] font-normal">units</span>
              </div>
              <div className="text-[10px] text-secondary dark:text-zinc-400">
                Lunch {day.expected_lunch_orders} • Dinner {day.expected_dinner_orders}
              </div>
              <div className="text-[10px] text-secondary dark:text-zinc-500">
                Range: {day.lower_bound}–{day.upper_bound}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
