from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List
import numpy as np
from sklearn.ensemble import IsolationForest

from app.core.config import get_settings
from app.schemas.requests import FraudAnalysisRequest
from app.schemas.responses import FlaggedAnomaly, FraudAnalysisResponse


def analyze_anomalies(request: FraudAnalysisRequest) -> FraudAnalysisResponse:
    settings = get_settings()
    now_iso = datetime.now(timezone.utc).isoformat()
    flagged: List[FlaggedAnomaly] = []
    warnings: List[str] = []

    orders = request.orders
    reviews = request.reviews
    total_records = len(orders) + len(reviews)

    if total_records == 0:
        return FraudAnalysisResponse(
            model_version=settings.AI_MODEL_VERSION,
            records_analyzed=0,
            anomaly_count=0,
            flagged_events=[],
            warnings=["No order or review records supplied for anomaly analysis."],
        )

    # 1. Rule-based behavioral checks (human-review only, never auto-ban)
    cancellations_by_customer: Dict[str, List[str]] = defaultdict(list)
    orders_by_customer: Dict[str, List[str]] = defaultdict(list)
    failed_payments_by_customer: Dict[str, List[str]] = defaultdict(list)

    for ord_ev in orders:
        cid = ord_ev.customer_id or "anonymous"
        orders_by_customer[cid].append(ord_ev.order_id)
        if str(ord_ev.status).lower() in {"cancelled", "rejected"}:
            cancellations_by_customer[cid].append(ord_ev.order_id)
        if str(ord_ev.payment_status).lower() in {"failed", "payment_failed"}:
            failed_payments_by_customer[cid].append(ord_ev.order_id)

    for cid, cancel_ids in cancellations_by_customer.items():
        if cid != "anonymous" and len(cancel_ids) >= 3:
            total_c = len(orders_by_customer[cid])
            ratio = len(cancel_ids) / max(1, total_c)
            if ratio >= 0.5:
                flagged.append(
                    FlaggedAnomaly(
                        risk_score=round(min(95.0, 55.0 + ratio * 35.0), 1),
                        risk_category="repeated_cancellations",
                        detection_reason=(
                            f"Customer {cid} has {len(cancel_ids)} cancellations out of "
                            f"{total_c} orders ({int(ratio * 100)}%)."
                        ),
                        event_reference=cancel_ids[-1],
                        entity_id=cid,
                        timestamp=now_iso,
                        recommended_review_action="Queue for support review; verify kitchen/delivery issues before any restriction.",
                        detector="rule_engine",
                    )
                )

    for cid, fail_ids in failed_payments_by_customer.items():
        if cid != "anonymous" and len(fail_ids) >= 3:
            flagged.append(
                FlaggedAnomaly(
                    risk_score=72.0,
                    risk_category="payment_failure_pattern",
                    detection_reason=f"Customer {cid} has {len(fail_ids)} failed payment attempts.",
                    event_reference=fail_ids[-1],
                    entity_id=cid,
                    timestamp=now_iso,
                    recommended_review_action="Review gateway failure logs; confirm no card-testing behavior.",
                    detector="rule_engine",
                )
            )

    # 2. Statistical Isolation Forest on order amounts when >= 10 orders exist
    if len(orders) >= 10:
        amounts = np.array([[float(o.total_amount)] for o in orders])
        iso = IsolationForest(contamination=0.1, random_state=42)
        preds = iso.fit_predict(amounts)
        scores = iso.decision_function(amounts)
        for idx, pred in enumerate(preds):
            if pred == -1:
                ord_ev = orders[idx]
                # Higher risk score for more negative decision score
                raw_risk = max(50.0, min(95.0, 65.0 + abs(float(scores[idx])) * 100.0))
                flagged.append(
                    FlaggedAnomaly(
                        risk_score=round(raw_risk, 1),
                        risk_category="abnormal_order_value",
                        detection_reason=(
                            f"Order {ord_ev.order_id} amount (₹{ord_ev.total_amount:.0f}) "
                            "is a statistical outlier relative to marketplace order values."
                        ),
                        event_reference=ord_ev.order_id,
                        entity_id=ord_ev.customer_id or ord_ev.provider_id or "unknown",
                        timestamp=ord_ev.created_at or now_iso,
                        recommended_review_action="Flag for manual admin verification; do not auto-reject legitimate bulk orders.",
                        detector="isolation_forest",
                    )
                )
    else:
        warnings.append(
            f"Only {len(orders)} orders provided; Isolation Forest requires >= 10 orders. Using rule-based checks only."
        )

    # 3. Suspicious review burst check (multiple 1-star reviews by same customer)
    low_reviews_by_cust: Dict[str, int] = defaultdict(int)
    for rev in reviews:
        if rev.customer_id and rev.rating <= 1.5:
            low_reviews_by_cust[rev.customer_id] += 1
    for cid, count in low_reviews_by_cust.items():
        if count >= 3:
            flagged.append(
                FlaggedAnomaly(
                    risk_score=64.0,
                    risk_category="suspicious_review_activity",
                    detection_reason=f"Customer {cid} submitted {count} minimum-rating (<=1.5★) reviews.",
                    event_reference=cid,
                    entity_id=cid,
                    timestamp=now_iso,
                    recommended_review_action="Review linked orders to confirm genuine delivery/food complaints.",
                    detector="rule_engine",
                )
            )

    flagged.sort(key=lambda x: x.risk_score, reverse=True)

    return FraudAnalysisResponse(
        model_version=settings.AI_MODEL_VERSION,
        records_analyzed=total_records,
        anomaly_count=len(flagged),
        flagged_events=flagged,
        warnings=warnings,
    )
