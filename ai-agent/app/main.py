from fastapi import Depends, FastAPI
from app.schemas import (
    ChatRequest,
    ChatResponse,
    OptimizeRequest,
    OptimizeResponse,
    ParseReceiptRequest,
    ParseReceiptResponse,
)
from app.security import verify_internal_api_key
from app.services.llm_client import agent_service

app = FastAPI(
    title="SubTrack AI Agent Service",
    version="1.0.0",
    description="FastAPI microservice for receipt parsing, spend optimization, and conversational insights.",
)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/agent/parse-receipt", response_model=ParseReceiptResponse)
async def parse_receipt(
    request: ParseReceiptRequest,
    _: str = Depends(verify_internal_api_key),
) -> ParseReceiptResponse:
    return await agent_service.parse_receipt(request)


@app.post("/agent/optimize", response_model=OptimizeResponse)
async def optimize_spend(
    request: OptimizeRequest,
    _: str = Depends(verify_internal_api_key),
) -> OptimizeResponse:
    return await agent_service.optimize(request)


@app.post("/agent/chat", response_model=ChatResponse)
async def chat_with_copilot(
    request: ChatRequest,
    _: str = Depends(verify_internal_api_key),
) -> ChatResponse:
    return await agent_service.chat(request)
