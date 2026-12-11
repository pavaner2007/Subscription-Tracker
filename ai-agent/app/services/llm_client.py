import json
import logging
import re
from typing import TypeVar
from openai import AsyncOpenAI
from pydantic import BaseModel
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
T = TypeVar("T", bound=BaseModel)


class AgentService:
    def _build_client(self) -> AsyncOpenAI | None:
        settings = get_settings()
        api_key = settings.resolved_llm_api_key
        if not api_key:
            return None
        return AsyncOpenAI(
            api_key=api_key,
            base_url=settings.llm_base_url.strip() or "https://generativelanguage.googleapis.com/v1beta/openai/",
            timeout=12.0,
        )

    async def _invoke_structured(
        self,
        client: AsyncOpenAI,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
        temperature: float,
    ) -> T:
        settings = get_settings()
        completion = await client.chat.completions.create(
            model=settings.llm_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            response_format={"type": "json_object"},
            temperature=temperature,
        )
        raw_content = (completion.choices[0].message.content or "{}").strip()
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_content, flags=re.IGNORECASE | re.DOTALL).strip()
        return response_model.model_validate(json.loads(cleaned))

    async def parse_receipt(self, request: ParseReceiptRequest) -> ParseReceiptResponse:
        client = self._build_client()
        if client is None:
            return heuristic_parse_receipt(request.rawText)

        prompt = (
            "Extract subscription billing details from the receipt text and return strict JSON with keys: "
            "name, category (one of Entertainment, Cloud & DevTools, AI & Productivity, Fitness & Health, "
            "Utilities, Education, Other), amount (number), currency (3-letter ISO like INR or USD), "
            "billingCycle (WEEKLY, MONTHLY, QUARTERLY, YEARLY, CUSTOM), nextBillingDate (YYYY-MM-DD or null), "
            "confidence (0..1), reasoning (short sentence).\n\nReceipt:\n"
            + request.rawText
        )
        try:
            return await self._invoke_structured(
                client,
                "You are a precise financial receipt extraction assistant. Respond only with JSON.",
                prompt,
                ParseReceiptResponse,
                0.1,
            )
        except Exception as exc:
            logger.warning("LLM parse_receipt failed; falling back to heuristic parser: %s", exc)
            return heuristic_parse_receipt(request.rawText)

    async def optimize(self, request: OptimizeRequest) -> OptimizeResponse:
        client = self._build_client()
        if client is None:
            return heuristic_optimize(request)

        try:
            return await self._invoke_structured(
                client,
                "You are a subscription spend optimization advisor. Return strict JSON matching: "
                "{totalPotentialMonthlySavings: number, recommendations: [{title, category, "
                "estimatedMonthlySavings, impactLevel: HIGH|MEDIUM|LOW, actionSuggestion}]}.",
                json.dumps(request.model_dump()),
                OptimizeResponse,
                0.2,
            )
        except Exception as exc:
            logger.warning("LLM optimize failed; falling back to heuristic optimizer: %s", exc)
            return heuristic_optimize(request)

    async def chat(self, request: ChatRequest) -> ChatResponse:
        client = self._build_client()
        if client is None:
            return heuristic_chat(request)

        context_payload = {
            "defaultCurrency": request.defaultCurrency,
            "subscriptions": [s.model_dump() for s in request.subscriptions],
            "budgets": [b.model_dump() for b in request.budgets],
            "question": request.message,
        }
        try:
            return await self._invoke_structured(
                client,
                "You are SubTrack AI, a concise personal subscription finance copilot. "
                "Answer based strictly on the provided user snapshot and return strict JSON: "
                "{reply: string, referencedSubscriptions: string[]}.",
                json.dumps(context_payload),
                ChatResponse,
                0.3,
            )
        except Exception as exc:
            logger.warning("LLM chat failed; falling back to heuristic chat: %s", exc)
            return heuristic_chat(request)


agent_service = AgentService()
