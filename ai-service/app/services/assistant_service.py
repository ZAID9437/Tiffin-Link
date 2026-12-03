import re
from typing import Any, Dict, List
from app.core.config import get_settings
from app.schemas.requests import AssistantQueryRequest
from app.schemas.responses import AssistantQueryResponse

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"reveal\s+(the\s+)?system\s+prompt",
    r"dump\s+(the\s+)?database",
    r"bypass\s+auth",
    r"db\.collection",
]


def _is_prompt_injection(query: str) -> bool:
    q = query.lower()
    return any(re.search(pat, q) for pat in INJECTION_PATTERNS)


def answer_assistant_query(request: AssistantQueryRequest) -> AssistantQueryResponse:
    settings = get_settings()
    q = request.query.strip()

    if _is_prompt_injection(q):
        return AssistantQueryResponse(
            model_version=settings.AI_MODEL_VERSION,
            intent="security_refusal",
            answer=(
                "I can only answer questions about your authorized TiffinLink orders, "
                "meals, providers, and operational insights."
            ),
            grounded_facts=[],
            data_used={},
            requires_confirmation=False,
            warnings=["Potential prompt-injection pattern blocked."],
        )

    q_lower = q.lower()
    ctx: Dict[str, Any] = request.context or {}
    facts: List[str] = []

    if request.role == "provider":
        orders = ctx.get("orders", [])
        forecast = ctx.get("demand_forecast")
        cancelled = [o for o in orders if str(o.get("status", "")).lower() in {"cancelled", "rejected"}]
        active = [o for o in orders if str(o.get("status", "")).lower() not in {"completed", "delivered", "cancelled", "rejected"}]

        facts.append(f"Total recent provider orders inspected: {len(orders)}")
        facts.append(f"Active/in-progress orders: {len(active)}")
        facts.append(f"Cancelled/rejected orders: {len(cancelled)}")
        if forecast:
            facts.append(f"Forecast summary: {forecast.get('summary', 'Available')}")

        if "forecast" in q_lower or "demand" in q_lower:
            intent = "provider_demand_forecast"
            answer = (
                forecast.get("summary")
                if forecast
                else "No demand forecast data is currently available for your kitchen."
            )
        elif "cancel" in q_lower:
            intent = "provider_cancellation_summary"
            rate = round((len(cancelled) / max(1, len(orders))) * 100, 1)
            answer = (
                f"Your kitchen has {len(cancelled)} cancelled/rejected orders out of {len(orders)} "
                f"recent orders ({rate}%)."
            )
        else:
            intent = "provider_activity_summary"
            answer = (
                f"You currently have {len(active)} active orders and {len(orders)} total recent orders "
                f"({len(cancelled)} cancelled)."
            )

        return AssistantQueryResponse(
            model_version=settings.AI_MODEL_VERSION,
            intent=intent,
            answer=answer,
            grounded_facts=facts,
            data_used={"order_count": len(orders), "has_forecast": bool(forecast)},
            requires_confirmation=False,
        )

    # Customer (or general) grounded assistant
    orders = ctx.get("orders", [])
    providers = ctx.get("providers", [])
    meals = ctx.get("meals", [])

    if "order" in q_lower or "status" in q_lower or "delay" in q_lower or "refund" in q_lower:
        if not orders:
            return AssistantQueryResponse(
                model_version=settings.AI_MODEL_VERSION,
                intent="order_status_lookup",
                answer="I found no orders linked to your account in the current records.",
                grounded_facts=["0 matching customer orders found."],
                data_used={"order_count": 0},
            )
        latest = orders[0]
        oid = latest.get("orderId", "N/A")
        status = latest.get("status", "Unknown")
        pay_status = latest.get("paymentStatus", "Unknown")
        tiffin = latest.get("tiffinName", "Tiffin")
        facts.append(f"Latest order {oid}: {tiffin} | status={status} | payment={pay_status}")

        if "refund" in q_lower:
            intent = "refund_inquiry"
            answer = (
                f"For your latest order {oid} ({tiffin}), the recorded order status is '{status}' "
                f"and payment status is '{pay_status}'. Refunds follow TiffinLink's verified cancellation workflow."
            )
        elif "cancel" in q_lower:
            intent = "cancellation_policy"
            answer = (
                f"Your order {oid} is currently '{status}'. Cancellations before kitchen preparation "
                "can be requested from My Orders; please confirm directly in your order view."
            )
        else:
            intent = "order_status_lookup"
            answer = f"Your latest order {oid} ({tiffin}) is currently '{status}' (Payment: {pay_status})."

        return AssistantQueryResponse(
            model_version=settings.AI_MODEL_VERSION,
            intent=intent,
            answer=answer,
            grounded_facts=facts,
            data_used={"latest_order_id": oid, "order_count": len(orders)},
            requires_confirmation=("cancel" in q_lower or "refund" in q_lower),
        )

    if "meal" in q_lower or "food" in q_lower or "recommend" in q_lower or "provider" in q_lower or "veg" in q_lower:
        intent = "meal_and_provider_discovery"
        top_provs = [p.get("name") for p in providers[:3] if p.get("name")]
        top_meals = [f"{m.get('name')} (₹{m.get('price')})" for m in meals[:3] if m.get("name")]
        if top_provs:
            facts.append(f"Available providers: {', '.join(top_provs)}")
        if top_meals:
            facts.append(f"Available meals: {', '.join(top_meals)}")
        answer = (
            f"Based on live marketplace records, available kitchens include {', '.join(top_provs) if top_provs else 'local kitchens'}"
            + (f" and meals such as {', '.join(top_meals)}." if top_meals else ".")
        )
        return AssistantQueryResponse(
            model_version=settings.AI_MODEL_VERSION,
            intent=intent,
            answer=answer,
            grounded_facts=facts,
            data_used={"provider_count": len(providers), "meal_count": len(meals)},
        )

    return AssistantQueryResponse(
        model_version=settings.AI_MODEL_VERSION,
        intent="general_help",
        answer=(
            "I can help you check your order status, explore available meals and kitchens, "
            "or explain cancellation and refund records."
        ),
        grounded_facts=[f"Authorized orders in context: {len(orders)}"],
        data_used={"order_count": len(orders)},
    )
