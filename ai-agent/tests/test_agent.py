from fastapi.testclient import TestClient
from app.main import app


client = TestClient(app)
HEADERS = {"X-Internal-Api-Key": "dev-agent-key"}


def test_requires_valid_internal_api_key():
    res = client.post("/agent/parse-receipt", json={"rawText": "Netflix ₹649 monthly"})
    assert res.status_code == 401

    bad = client.post(
        "/agent/parse-receipt",
        headers={"X-Internal-Api-Key": "wrong-key"},
        json={"rawText": "Netflix ₹649 monthly"},
    )
    assert bad.status_code == 401


def test_parse_receipt_heuristic():
    res = client.post(
        "/agent/parse-receipt",
        headers=HEADERS,
        json={
            "rawText": "Thank you for renewing ChatGPT Plus! Amount charged: $20.00 monthly. Next billing date: 2027-01-15."
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["name"] == "ChatGPT Plus"
    assert body["category"] == "AI & Productivity"
    assert body["amount"] == 20.0
    assert body["currency"] == "USD"
    assert body["billingCycle"] == "MONTHLY"
    assert body["nextBillingDate"] == "2027-01-15"


def test_optimize_and_chat_endpoints():
    payload = {
        "defaultCurrency": "INR",
        "subscriptions": [
            {
                "id": 1,
                "name": "Netflix",
                "category": "Entertainment",
                "amount": 649.0,
                "currency": "INR",
                "billingCycle": "MONTHLY",
                "monthlyEquivalent": 649.0,
                "nextBillingDate": "2026-12-15",
                "status": "ACTIVE",
                "autoRenew": True,
                "hasRecentPriceHike": True,
            },
            {
                "id": 2,
                "name": "Spotify Duo",
                "category": "Entertainment",
                "amount": 149.0,
                "currency": "INR",
                "billingCycle": "MONTHLY",
                "monthlyEquivalent": 149.0,
                "nextBillingDate": "2026-12-18",
                "status": "ACTIVE",
                "autoRenew": True,
                "hasRecentPriceHike": False,
            },
        ],
        "budgets": [
            {
                "category": "Entertainment",
                "monthlyLimit": 700.0,
                "currency": "INR",
                "currentMonthlySpend": 798.0,
                "utilizationPercentage": 114.0,
                "alertLevel": "EXCEEDED",
            }
        ],
    }

    opt = client.post("/agent/optimize", headers=HEADERS, json=payload)
    assert opt.status_code == 200
    opt_body = opt.json()
    assert opt_body["totalPotentialMonthlySavings"] > 0
    assert len(opt_body["recommendations"]) >= 1

    chat = client.post(
        "/agent/chat",
        headers=HEADERS,
        json={"message": "Where can I save money?", **payload},
    )
    assert chat.status_code == 200
    chat_body = chat.json()
    assert "INR" in chat_body["reply"]
    assert isinstance(chat_body["referencedSubscriptions"], list)
