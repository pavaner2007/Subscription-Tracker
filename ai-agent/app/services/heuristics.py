from datetime import date, datetime, timedelta
import re
from app.schemas import (
    BudgetSnapshot,
    ChatRequest,
    ChatResponse,
    OptimizationRecommendation,
    OptimizeRequest,
    OptimizeResponse,
    ParseReceiptResponse,
    SubscriptionSnapshot,
)

USD_RATES = {
    "USD": 1.0,
    "INR": 84.50,
    "EUR": 0.92,
    "GBP": 0.79,
    "AUD": 1.54,
    "CAD": 1.40,
    "SGD": 1.34,
    "JPY": 151.0,
}

BRAND_CATALOG: list[tuple[str, str, str]] = [
    ("netflix", "Netflix", "Entertainment"),
    ("spotify", "Spotify", "Entertainment"),
    ("youtube premium", "YouTube Premium", "Entertainment"),
    ("youtube music", "YouTube Music", "Entertainment"),
    ("disney", "Disney+", "Entertainment"),
    ("prime video", "Amazon Prime", "Entertainment"),
    ("chatgpt", "ChatGPT Plus", "AI & Productivity"),
    ("openai", "ChatGPT Plus", "AI & Productivity"),
    ("claude", "Claude Pro", "AI & Productivity"),
    ("notion", "Notion Plus", "AI & Productivity"),
    ("adobe", "Adobe Creative Cloud", "AI & Productivity"),
    ("figma", "Figma", "AI & Productivity"),
    ("linear", "Linear", "AI & Productivity"),
    ("slack", "Slack", "AI & Productivity"),
    ("zoom", "Zoom Pro", "AI & Productivity"),
    ("github copilot", "GitHub Copilot", "Cloud & DevTools"),
    ("github", "GitHub Pro", "Cloud & DevTools"),
    ("amazon web services", "AWS Cloud", "Cloud & DevTools"),
    ("aws", "AWS Cloud", "Cloud & DevTools"),
    ("digitalocean", "DigitalOcean", "Cloud & DevTools"),
    ("vercel", "Vercel Pro", "Cloud & DevTools"),
    ("cloudflare", "Cloudflare", "Cloud & DevTools"),
    ("cult.fit", "Cult.fit", "Fitness & Health"),
    ("cultfit", "Cult.fit", "Fitness & Health"),
    ("apple fitness", "Apple Fitness+", "Fitness & Health"),
    ("icloud", "iCloud+", "Utilities"),
    ("google one", "Google One", "Utilities"),
    ("dropbox", "Dropbox", "Utilities"),
    ("coursera", "Coursera Plus", "Education"),
    ("udemy", "Udemy", "Education"),
]


def convert_currency(amount: float, from_currency: str, to_currency: str) -> float:
    src = (from_currency or "INR").upper()
    dst = (to_currency or "INR").upper()
    if src == dst:
        return round(amount, 2)
    src_rate = USD_RATES.get(src, 1.0)
    dst_rate = USD_RATES.get(dst, 1.0)
    return round((amount / src_rate) * dst_rate, 2)


def monthly_equivalent_of(sub: SubscriptionSnapshot) -> float:
    if sub.monthlyEquivalent is not None and sub.monthlyEquivalent > 0:
        return sub.monthlyEquivalent
    cycle = (sub.billingCycle or "MONTHLY").upper()
    if cycle == "WEEKLY":
        return round(sub.amount * 52.0 / 12.0, 2)
    if cycle == "QUARTERLY":
        return round(sub.amount / 3.0, 2)
    if cycle == "YEARLY":
        return round(sub.amount / 12.0, 2)
    return round(sub.amount, 2)


def _extract_amount_and_currency(text: str) -> tuple[float, str, bool]:
    patterns = [
        (r"(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "INR"),
        (r"\$\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "USD"),
        (r"USD\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "USD"),
        (r"(?:€|EUR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "EUR"),
        (r"(?:£|GBP)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "GBP"),
        (r"(?:A\$|AUD)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "AUD"),
        (r"(?:C\$|CAD)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "CAD"),
        (r"(?:S\$|SGD)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "SGD"),
        (r"(?:¥|JPY)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", "JPY"),
    ]
    for pattern, currency in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            value = float(match.group(1).replace(",", ""))
            if value > 0:
                return round(value, 2), currency, True

    fallback_num = re.search(r"\b([0-9]{1,6}(?:\.[0-9]{2}))\b", text)
    if fallback_num:
        return round(float(fallback_num.group(1)), 2), "INR", False

    return 499.0, "INR", False


def _extract_billing_cycle(text_lower: str) -> str:
    if any(k in text_lower for k in ("annual", "yearly", "per year", "/year", "/yr", "12 months")):
        return "YEARLY"
    if any(k in text_lower for k in ("quarterly", "every 3 months", "3-month")):
        return "QUARTERLY"
    if any(k in text_lower for k in ("weekly", "per week", "/week", "/wk")):
        return "WEEKLY"
    return "MONTHLY"


def _extract_next_billing_date(text: str, cycle: str) -> str | None:
    iso_matches = re.findall(r"\b(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])\b", text)
    if iso_matches:
        return iso_matches[-1]

    named_matches = re.findall(
        r"\b([0-3]?[0-9]\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20[2-3][0-9])\b",
        text,
        flags=re.IGNORECASE,
    )
    for raw in reversed(named_matches):
        for fmt in ("%d %b %Y", "%d %B %Y"):
            try:
                return datetime.strptime(raw, fmt).date().isoformat()
            except ValueError:
                continue

    us_matches = re.findall(
        r"\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+[0-3]?[0-9],?\s+20[2-3][0-9])\b",
        text,
        flags=re.IGNORECASE,
    )
    for raw in reversed(us_matches):
        cleaned = raw.replace(",", "")
        for fmt in ("%b %d %Y", "%B %d %Y"):
            try:
                return datetime.strptime(cleaned, fmt).date().isoformat()
            except ValueError:
                continue

    today = date.today()
    if cycle == "WEEKLY":
        return (today + timedelta(days=7)).isoformat()
    if cycle == "QUARTERLY":
        return (today + timedelta(days=90)).isoformat()
    if cycle == "YEARLY":
        return (today + timedelta(days=365)).isoformat()
    return (today + timedelta(days=30)).isoformat()


def _infer_brand_and_category(text: str) -> tuple[str, str, bool]:
    lower = text.lower()
    for keyword, brand_name, category in BRAND_CATALOG:
        if keyword in lower:
            return brand_name, category, True

    from_match = re.search(
        r"(?:receipt from|payment to|subscribing to|subscription for|merchant[:\s]+)([A-Z][A-Za-z0-9 .&+-]{1,40})",
        text,
    )
    if from_match:
        name = from_match.group(1).strip(" .:-")
        return name, "Other", False

    first_line = next((line.strip() for line in text.splitlines() if line.strip()), "Subscription")
    cleaned = re.sub(r"[^A-Za-z0-9 .&+-]", "", first_line)[:40].strip() or "Subscription"
    return cleaned, "Other", False


def heuristic_parse_receipt(raw_text: str) -> ParseReceiptResponse:
    name, category, brand_matched = _infer_brand_and_category(raw_text)
    amount, currency, amount_matched = _extract_amount_and_currency(raw_text)
    cycle = _extract_billing_cycle(raw_text.lower())
    next_date = _extract_next_billing_date(raw_text, cycle)

    confidence = 0.62
    if brand_matched:
        confidence += 0.18
    if amount_matched:
        confidence += 0.14
    confidence = min(round(confidence, 2), 0.96)

    reasoning = (
        f"Heuristic parser identified '{name}' ({category}) at {currency} {amount:.2f} "
        f"billed {cycle.lower()} with next billing target {next_date}."
    )
    return ParseReceiptResponse(
        name=name,
        category=category,
        amount=amount,
        currency=currency,
        billingCycle=cycle,  # type: ignore[arg-type]
        nextBillingDate=next_date,
        confidence=confidence,
        reasoning=reasoning,
    )


def heuristic_optimize(req: OptimizeRequest) -> OptimizeResponse:
    target_currency = (req.defaultCurrency or "INR").upper()
    active_subs = [s for s in req.subscriptions if s.status in ("ACTIVE", "TRIAL")]
    recommendations: list[OptimizationRecommendation] = []

    # 1. Detect overlapping services in the same category
    by_category: dict[str, list[SubscriptionSnapshot]] = {}
    for sub in active_subs:
        by_category.setdefault(sub.category, []).append(sub)

    for category, subs in by_category.items():
        if len(subs) >= 2:
            sorted_subs = sorted(
                subs,
                key=lambda s: convert_currency(monthly_equivalent_of(s), s.currency, target_currency),
            )
            cheapest = sorted_subs[0]
            savings = convert_currency(monthly_equivalent_of(cheapest), cheapest.currency, target_currency)
            names = ", ".join(s.name for s in sorted_subs)
            recommendations.append(
                OptimizationRecommendation(
                    title=f"Consolidate overlapping {category} plans",
                    category=category,
                    estimatedMonthlySavings=savings,
                    impactLevel="HIGH" if savings >= 500 else "MEDIUM",
                    actionSuggestion=(
                        f"You have {len(subs)} active plans in {category} ({names}). "
                        f"Pausing or bundling '{cheapest.name}' saves ~{target_currency} {savings:.2f}/mo."
                    ),
                )
            )

    # 2. Budget overages / warnings
    for budget in req.budgets:
        if budget.alertLevel in ("EXCEEDED", "WARNING"):
            cat_subs = by_category.get(budget.category, [])
            if cat_subs:
                top_sub = max(
                    cat_subs,
                    key=lambda s: convert_currency(monthly_equivalent_of(s), s.currency, target_currency),
                )
                top_monthly = convert_currency(monthly_equivalent_of(top_sub), top_sub.currency, target_currency)
                est_savings = round(top_monthly * 0.25, 2)
                recommendations.append(
                    OptimizationRecommendation(
                        title=f"Bring {budget.category} back within budget ({budget.alertLevel})",
                        category=budget.category,
                        estimatedMonthlySavings=est_savings,
                        impactLevel="HIGH" if budget.alertLevel == "EXCEEDED" else "MEDIUM",
                        actionSuggestion=(
                            f"Your {budget.category} spend is at {budget.utilizationPercentage or 100:.1f}% of limit. "
                            f"Downgrading '{top_sub.name}' or switching to an annual plan could save ~{target_currency} {est_savings:.2f}/mo."
                        ),
                    )
                )

    # 3. Price-hike alerts
    for sub in active_subs:
        if sub.hasRecentPriceHike:
            monthly = convert_currency(monthly_equivalent_of(sub), sub.currency, target_currency)
            est_savings = round(monthly * 0.15, 2)
            recommendations.append(
                OptimizationRecommendation(
                    title=f"Review recent price hike on {sub.name}",
                    category=sub.category,
                    estimatedMonthlySavings=est_savings,
                    impactLevel="MEDIUM",
                    actionSuggestion=(
                        f"'{sub.name}' recently increased in price. Check annual billing or family/lite tiers "
                        f"to recover ~{target_currency} {est_savings:.2f}/mo."
                    ),
                )
            )

    # 4. Expiring trials
    for sub in active_subs:
        if sub.status == "TRIAL":
            monthly = convert_currency(monthly_equivalent_of(sub), sub.currency, target_currency)
            recommendations.append(
                OptimizationRecommendation(
                    title=f"Evaluate {sub.name} before trial converts",
                    category=sub.category,
                    estimatedMonthlySavings=monthly,
                    impactLevel="HIGH" if monthly >= 1000 else "MEDIUM",
                    actionSuggestion=(
                        f"'{sub.name}' is currently on TRIAL (next billing {sub.nextBillingDate}). "
                        f"Cancel before renewal if unused to avoid {target_currency} {monthly:.2f}/mo."
                    ),
                )
            )

    if not recommendations and active_subs:
        top_monthly_sub = max(
            [s for s in active_subs if s.billingCycle == "MONTHLY"],
            key=lambda s: convert_currency(monthly_equivalent_of(s), s.currency, target_currency),
            default=active_subs[0],
        )
        monthly = convert_currency(monthly_equivalent_of(top_monthly_sub), top_monthly_sub.currency, target_currency)
        est = round(monthly * 0.15, 2)
        recommendations.append(
            OptimizationRecommendation(
                title=f"Switch {top_monthly_sub.name} to annual billing",
                category=top_monthly_sub.category,
                estimatedMonthlySavings=est,
                impactLevel="LOW",
                actionSuggestion=(
                    f"Annual plans typically discount 15%–20%. Switching '{top_monthly_sub.name}' "
                    f"could save ~{target_currency} {est:.2f}/mo."
                ),
            )
        )

    # Deduplicate by title and cap at 5 highest-savings recommendations
    seen_titles: set[str] = set()
    unique_recs: list[OptimizationRecommendation] = []
    for rec in sorted(recommendations, key=lambda r: r.estimatedMonthlySavings, reverse=True):
        if rec.title not in seen_titles:
            seen_titles.add(rec.title)
            unique_recs.append(rec)
        if len(unique_recs) >= 5:
            break

    total_savings = round(sum(r.estimatedMonthlySavings for r in unique_recs), 2)
    return OptimizeResponse(totalPotentialMonthlySavings=total_savings, recommendations=unique_recs)


def heuristic_chat(req: ChatRequest) -> ChatResponse:
    target_currency = (req.defaultCurrency or "INR").upper()
    q = req.message.lower()
    active_subs = [s for s in req.subscriptions if s.status in ("ACTIVE", "TRIAL")]
    referenced: list[str] = []

    # Check if user asked about a specific subscription by name
    for sub in req.subscriptions:
        if sub.name.lower() in q:
            referenced.append(sub.name)

    if referenced and not any(w in q for w in ("all", "upcoming", "save", "summary", "summarize")):
        matched = [s for s in req.subscriptions if s.name in referenced]
        details = [
            f"{s.name} ({s.status}) bills {s.currency} {s.amount:.2f} {s.billingCycle.lower()} "
            f"with next billing on {s.nextBillingDate or 'N/A'}"
            for s in matched
        ]
        return ChatResponse(
            reply="Here is what I found: " + "; ".join(details) + ".",
            referencedSubscriptions=referenced,
        )

    if any(w in q for w in ("save", "cut", "reduce", "optimi", "cheaper")):
        opt = heuristic_optimize(
            OptimizeRequest(
                defaultCurrency=target_currency,
                subscriptions=req.subscriptions,
                budgets=req.budgets,
            )
        )
        if not opt.recommendations:
            return ChatResponse(
                reply="Your active subscriptions already look lean! Add category budgets on the Budgets page to track targets.",
                referencedSubscriptions=[],
            )
        top_lines = [f"• {r.title}: {r.actionSuggestion}" for r in opt.recommendations[:3]]
        refs = [
            s.name
            for s in active_subs
            if any(s.name.lower() in r.actionSuggestion.lower() or s.name.lower() in r.title.lower() for r in opt.recommendations[:3])
        ]
        return ChatResponse(
            reply=(
                f"You can potentially save up to {target_currency} {opt.totalPotentialMonthlySavings:.2f}/month:\n"
                + "\n".join(top_lines)
            ),
            referencedSubscriptions=refs,
        )

    if any(w in q for w in ("upcoming", "bill", "due", "next", "renew", "summary", "summarize")):
        sorted_due = sorted(active_subs, key=lambda s: s.nextBillingDate or "9999-12-31")[:5]
        if not sorted_due:
            return ChatResponse(
                reply="You have no upcoming active or trial renewals.",
                referencedSubscriptions=[],
            )
        total_due = sum(convert_currency(s.amount, s.currency, target_currency) for s in sorted_due)
        lines = [
            f"• {s.name} ({s.status}) — {s.currency} {s.amount:.2f} on {s.nextBillingDate}"
            for s in sorted_due
        ]
        return ChatResponse(
            reply=(
                f"Your next {len(sorted_due)} upcoming renewals total ~{target_currency} {total_due:.2f}:\n"
                + "\n".join(lines)
            ),
            referencedSubscriptions=[s.name for s in sorted_due],
        )

    if any(w in q for w in ("budget", "limit", "over", "exceed")):
        if not req.budgets:
            return ChatResponse(
                reply="You haven't configured any category budgets yet. Visit Budgets & Insights to set monthly limits.",
                referencedSubscriptions=[],
            )
        lines = [
            f"• {b.category}: {b.currency} {b.currentMonthlySpend or 0:.2f} / {b.monthlyLimit:.2f} ({b.alertLevel or 'SAFE'})"
            for b in req.budgets
        ]
        return ChatResponse(
            reply="Here is your current category budget status:\n" + "\n".join(lines),
            referencedSubscriptions=[],
        )

    if any(w in q for w in ("hike", "price", "increas")):
        hiked = [s for s in req.subscriptions if s.hasRecentPriceHike]
        if not hiked:
            return ChatResponse(
                reply="Good news — none of your subscriptions have a recent price hike flagged.",
                referencedSubscriptions=[],
            )
        return ChatResponse(
            reply="Subscriptions with recent price hikes: "
            + ", ".join(f"{s.name} ({s.currency} {s.amount:.2f})" for s in hiked)
            + ".",
            referencedSubscriptions=[s.name for s in hiked],
        )

    total_mrr = round(
        sum(convert_currency(monthly_equivalent_of(s), s.currency, target_currency) for s in active_subs),
        2,
    )
    trials = [s.name for s in active_subs if s.status == "TRIAL"]
    trial_note = f" Watch out for active trial(s): {', '.join(trials)}." if trials else ""
    return ChatResponse(
        reply=(
            f"You have {len(active_subs)} active/trial subscriptions totaling ~{target_currency} {total_mrr:.2f}/month "
            f"({target_currency} {total_mrr * 12:.2f}/year).{trial_note} "
            "Ask me where you can save money, about upcoming bills, or about your category budgets!"
        ),
        referencedSubscriptions=[s.name for s in active_subs[:5]],
    )
