import React, { useEffect, useState } from 'react';
import { ShieldAlert, Play, CheckCircle2, XCircle } from 'lucide-react';
import { fetchFraudAlerts, runFraudAnalysis, reviewFraudAlert } from '../../services/aiApi';

export default function AIFraudAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [scanning, setScanning] = useState(false);

  const loadAlerts = async () => {
    try {
      const res = await fetchFraudAlerts();
      setAlerts(res.data || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const handleScan = async () => {
    setScanning(true);
    try {
      await runFraudAnalysis();
      await loadAlerts();
    } finally {
      setScanning(false);
    }
  };

  const handleReview = async (id, status) => {
    try {
      await reviewFraudAlert(id, status);
      await loadAlerts();
    } catch {
      // ignore
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-surface-container dark:bg-zinc-900 border border-outline-variant dark:border-zinc-800">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
          <h3 className="text-sm font-semibold text-onyx-black dark:text-bone-white">
            AI Anomaly & Risk Review Queue
          </h3>
        </div>
        <button
          type="button"
          onClick={handleScan}
          disabled={scanning}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-onyx-black text-bone-white dark:bg-bone-white dark:text-onyx-black text-xs font-medium"
        >
          <Play className="w-3.5 h-3.5" />
          {scanning ? 'Scanning...' : 'Run Anomaly Scan'}
        </button>
      </div>

      {alerts.length === 0 ? (
        <p className="text-xs text-secondary dark:text-zinc-400">
          No flagged anomaly events in the review queue.
        </p>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {alerts.map((al) => (
            <div
              key={al._id}
              className="p-3 rounded-xl bg-bone-white dark:bg-zinc-950 border border-outline-variant dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-red-600 dark:text-red-400">
                    Risk {al.riskScore}
                  </span>
                  <span className="font-semibold text-onyx-black dark:text-bone-white">
                    {al.riskCategory}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-surface-container dark:bg-zinc-800 text-[11px]">
                    {al.reviewStatus}
                  </span>
                </div>
                <p className="mt-1 text-secondary dark:text-zinc-300">{al.detectionReason}</p>
                <p className="mt-0.5 text-[11px] text-secondary dark:text-zinc-500">
                  Action: {al.recommendedReviewAction}
                </p>
              </div>
              {al.reviewStatus === 'pending_review' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReview(al._id, 'confirmed_risk')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px]"
                  >
                    <CheckCircle2 className="w-3 h-3" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(al._id, 'false_positive')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-outline-variant text-[11px]"
                  >
                    <XCircle className="w-3 h-3" /> False Positive
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
