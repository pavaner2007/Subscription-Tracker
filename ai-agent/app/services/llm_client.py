import json
import logging
from openai import AsyncOpenAI
from app.config import get_settings
from app.schemas import (
    ChatRequest,
    ChatResponse,
    OptimizeRequest,
    OptimizeResponse,
    ParseReceiptRequest,
    ParseReceiptResponse,
)
from app.services.heuristics import heuristic_chat, heuristic_optimize, heuristic_parse_receipt

logger = logging.getLogger(__name__)


class AgentService:
    def _build_client(self) -> AsyncOpenAI | None:
        settings = get_settings()
        if not settings.llm_api_key.strip():
            return None
        return AsyncOpenAI(
            api_key=settings.llm_api_key.strip(),
            base_url=settings.llm_base_url.strip() or "https://api.openai.com/v1",
            timeout=12.0,
        )

    async def parse_receipt(self, request: ParseReceiptRequest) -> ParseReceiptResponse:
        client = self._build_client()
        if client is None:
            return heuristic_parse_receipt(request.rawText)

        settings = get_settings()
        prompt = (
            "Extract subscription billing details from the receipt text and return strict JSON with keys: "
            "name, category (one of Entertainment, Cloud & DevTools, AI & Productivity, Fitness & Health, "
            "Utilities, Education, Other), amount (number), currency (3-letter ISO like INR or USD), "
            "billingCycle (WEEKLY, MONTHLY, QUARTERLY, YEARLY, CUSTOM), nextBillingDate (YYYY-MM-DD or null), "
            "confidence (0..1), reasoning (short sentence).\n\nReceipt:\n"
            + request.rawText
        )
        try:
            completion = await client.chat.completions.create(
                model=settings.llm_model,
                messages=[
                    {"role": "system", "content": "You are a precise financial receipt extraction assistant. Respond only with JSON."},
                    {"role": "user", "content": prompt},
                ],
                response_format={"type": "json_object"},
                temperature=0.1,
            )
            content = completion.choices[0].message.content or "{}"
            return ParseReceiptResponse.model_validate(json.loads(content))
        except Exception as exc:
            logger.warning("LLM parse_receipt failed; falling back to heuristic parser: %s", exc)
            return heuristic_parse_receipt(request.rawText)

    async def optimize(self, request: OptimizeRequest) -> OptimizeResponse:
        client = self._build_client()
        if client is None:
            return heuristic_optimize(request)

        settings = get_settings()
        snapshot = request.model_dump()
        try:
            completion = await client.chat.completions.create(
                model=settings.llm_model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are a subscription spend optimization advisor. Return strict JSON matching: "
                            "{totalPotentialMonthlySavings: number, recommendations: [{title, category, "
                            "estimatedMonthlySavings, impactLevel: HIGH|MEDIUM|LOW, actionSuggestion}]}."
                        ),
                    },
                    {"role": "user", "content": json.dumps(snapshot)},
                ],
                response_format={"type": "json_object"},
                temperature=0.2,
            )
            content = completion.choices[0].message.content or "{}"
            return OptimizeResponse.model_validate(json.loads(content))
        except Exception as exc:
            logger.warning("LLM optimize failed; falling back to heuristic optimizer: %s", exc)
            return heuristic_optimize(request)

    async def chat(self, request: ChatRequest) -> ChatResponse:
        client = self._build_client()
        if client is None:
            return heuristic_chat(request)

        settings = get_settings()
        context_payload = {
            "defaultCurrency": request.defaultCurrency,
            "subscriptions": [s.model_dump() for s in request.subscriptions],
            "budgets": [b.model_dump() for b in request.budgets],
            "question": request.message,
        }
        try:
            completion = await client.chat.completions.create(
                model=settings.llm_model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "You are SubTrack AI, a concise personal subscription finance copilot. "
                            "Answer based strictly on the provided user snapshot and return strict JSON: "
                            "{reply: string, referencedSubscriptions: string[]}."
                        ),
                    },
                    {"role": "user", "content": json.dumps(context_payload)},
                ],
                response_format={"type": "json_object"},
                temperature=0.3,
            )
            content = completion.choices[0].message.content or "{}"
            return ChatResponse.model_validate(json.loads(content))
        except Exception as exc:
            logger.warning("LLM chat failed; falling back to heuristic chat: %s", exc)
            return heuristic_chat(request)


agent_service = AgentService()
