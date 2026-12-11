# SubTrack — Full-Stack Subscription & Spend Intelligence Platform

**SubTrack** is a full-stack recurring subscription management and spend intelligence platform built with **Java 21**, **Spring Boot 3.5**, **PostgreSQL 16**, **Flyway**, **React 19**, **TypeScript**, and **Tailwind CSS v4**.

It helps users track multi-currency subscriptions, detect silent price hikes, enforce category budgets with threshold alerts, visualize upcoming renewals on an interactive cash-flow calendar, and automate daily billing rollovers with idempotent HTML email reminders.

---

## Key Features

- **Stateless JWT Authentication & Preferences:** Registration/login with BCrypt, JWT Bearer auth, customizable `defaultCurrency` and `alertLeadDays`, and RFC 7807 `ProblemDetail` error handling.
- **Subscription Lifecycle & Price-Hike Detection:** Full CRUD, 1-click service presets with live monthly/annualized cost previews, billing history tracking, automatic price-hike flagging on amount increases, quick status toggles (`ACTIVE`, `TRIAL`, `PAUSED`, `CANCELLED`), manual renewal (`Mark Paid`), and **CSV export**.
- **Cached Multi-Currency Analytics:** Caffeine-cached live FX rates (`open.er-api.com`) with built-in static fallback across `INR`, `USD`, `EUR`, `GBP`, `AUD`, `CAD`, `SGD`, and `JPY`; MRR/annual projections, 7-day & 30-day outflows, category breakdowns, and 6-month cash-flow forecasts.
- **Category Budgets & Optimization Insights:** Per-category monthly spend limits with `SAFE` (< 80%), `WARNING` (80%–99.9%), and `EXCEEDED` (>= 100%) threshold alerts alongside price-hike, expiring-trial, and paused-plan insights.
- **Automated Rollovers & Idempotent Reminders:** Spring `@Scheduled` + `@Async` jobs for daily billing rollovers (`00:05`) and renewal / 48-hour trial guard reminders (`08:00`) backed by unique `notification_logs` idempotency constraints and responsive HTML email templates (SMTP or local console simulation).
- **Interactive Dashboard, Calendar & OpenAPI Docs:** Dark/light SaaS UI with Recharts visualizations, a 7-column Mon–Sun renewal calendar with day-level drawers, and interactive Swagger UI at `/swagger-ui.html`.
- **AI Agent Copilot (`/ai-agent` FastAPI):** Receipt/invoice email parsing to auto-fill subscriptions, AI spend optimization insights, and a conversational *"Ask SubTrack AI"* copilot — powered by OpenAI-compatible LLMs with a deterministic built-in heuristic fallback when `LLM_API_KEY` is omitted.

---

## Architecture Overview

```text
┌──────────────────────────────┐        /api/*         ┌──────────────────────────────┐
│  React 19 + TypeScript SPA   │ ────────────────────▶ │  Spring Boot 3.5 REST API    │
│  Vite / Tailwind v4 / Nginx  │  JWT Bearer + Axios   │  Security • JPA • Caffeine   │
│  • Dashboard & Calendar      │                       │  Scheduler • OpenAPI • Mail  │
│  • Receipt Paste Auto-Fill   │                       │  • /api/ai/* (RestClient)    │
│  • AI Optimizer & Copilot    │                       └──────┬────────────────┬──────┘
└──────────────────────────────┘                              │                │
                                             Flyway V1 & V2   │                │ RestClient (15s timeout)
                                                              ▼                │ X-Internal-Api-Key
                                                ┌─────────────────────────┐    │
                                                │      PostgreSQL 16      │    ▼
                                                │  users, subscriptions,  │  ┌──────────────────────────────┐
                                                │  billing_history,       │  │  FastAPI AI Agent (/ai-agent)│
                                                │  notification_logs,     │  │  • POST /agent/parse-receipt │
                                                │  category_budgets       │  │  • POST /agent/optimize      │
                                                └─────────────────────────┘  │  • POST /agent/chat          │
                                                                             └──────────────┬───────────────┘
                                                                                            │
                                                                             ┌──────────────▼───────────────┐
                                                                             │  Google Gemini / OpenAI LLM  │
                                                                             │  + Deterministic Heuristic   │
                                                                             │    Offline Fallback          │
                                                                             └──────────────────────────────┘
```

### AI Integration Flow

1. **Client -> Spring Boot (`/api/ai/*`):** React sends JWT-authenticated requests from **Paste Email Receipt to Auto-Fill** (`POST /api/ai/parse-receipt`), **AI Savings Optimizer** (`GET /api/ai/optimize`), and **Ask SubTrack AI** (`POST /api/ai/chat`).
2. **Tenant-Safe Enrichment (`/backend`):** `AiAssistantService` enriches `/optimize` and `/chat` requests with the authenticated user's live subscriptions, normalized monthly equivalents, price-hike flags, and category budget status from PostgreSQL, then forwards the snapshot to FastAPI over `RestClient` with `X-Internal-Api-Key`.
3. **LLM + Heuristic Resilience (`/ai-agent`):** FastAPI validates payloads with Pydantic v2 and calls the configured OpenAI-compatible provider (**Google Gemini** `gemini-2.5-flash` or **OpenAI** `gpt-4o-mini`). If `LLM_API_KEY` / `GEMINI_API_KEY` is blank or an upstream call fails, it falls back seamlessly to a deterministic heuristic engine.

### Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Java 21, Spring Boot `3.5.16` (Web, Data JPA, Security, Validation, Cache, Mail), JJWT `0.12.6`, Caffeine, Springdoc OpenAPI `2.8.8` |
| **Database** | PostgreSQL 16, Flyway (`V1__init_schema.sql`, `V2__category_budgets.sql`), H2 (tests & optional `dev` profile) |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Axios, React Router, Lucide Icons |
| **AI Agent** | Python 3.12, FastAPI, Pydantic v2, OpenAI SDK, Uvicorn, deterministic heuristic fallback |
| **DevOps** | Multi-stage Dockerfiles (`/backend`, `/frontend`, `/ai-agent`), Nginx reverse proxy, Docker Compose 4-service orchestration |

---

## Quickstart with Docker Compose (Recommended)

Run the full 4-service stack (`postgres`, `ai-agent`, `backend`, `frontend`) with one command from the repository root:

```powershell
docker compose up --build -d
```

Once healthy:
- **Frontend App:** http://localhost:5173
- **Backend API:** http://localhost:8080/api
- **Swagger UI:** http://localhost:8080/swagger-ui.html
- **AI Agent Docs:** http://localhost:8000/docs

### Demo Account

On startup (non-test profiles), [`DataSeeder`](backend/src/main/java/com/subtrack/config/DataSeeder.java) idempotently seeds a realistic dataset for quick exploration (10 multi-currency subscriptions, 4 months of billing history including a price hike, an expiring trial, and 3 category budgets across `SAFE`, `WARNING`, and `EXCEEDED` states):

- **Email:** `demo@subtrack.io`
- **Password:** `Demo@1234`

You can also click **Fill Demo Credentials** directly on the `/login` page.

---

## Local Development (Without Docker for App Servers)

### 1. Start PostgreSQL

Start PostgreSQL 16 only (or use the `dev` H2 profile below):

```powershell
docker compose up -d postgres
```

### 2. Run Backend (`/backend`)

```powershell
cd backend

# Using PostgreSQL (default profile)
.\mvnw.cmd spring-boot:run

# Or using local file-backed H2 in PostgreSQL compatibility mode (no Postgres required)
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

### 3. Run AI Agent (`/ai-agent`)

```powershell
cd ai-agent
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 4. Run Frontend (`/frontend`)

```powershell
cd frontend
npm install
npm run dev
```

Frontend runs at http://localhost:5173 (or specify `-- --port 5174` if 5173 is in use).

---

## Verification Commands

### Backend Tests

```powershell
cd backend
.\mvnw.cmd clean test
```

### Frontend Typecheck & Production Build

```powershell
cd frontend
npm run build
```

### AI Agent Tests

```powershell
cd ai-agent
pytest -v
```

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `DB_URL` | `jdbc:postgresql://localhost:5432/subtrack_db` | JDBC URL |
| `DB_USERNAME` | `subtrack` | Database username |
| `DB_PASSWORD` | `subtrack_pass` | Database password |
| `JWT_SECRET` | *(dev Base64 key)* | Base64-encoded 256-bit+ HMAC secret |
| `JWT_EXPIRATION_MS` | `86400000` | JWT TTL in ms (24h) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Allowed frontend origins |
| `CURRENCY_LIVE_RATES_ENABLED` | `true` | Fetch live FX rates from `open.er-api.com` |
| `MAIL_ENABLED` | `false` | `false` logs HTML emails to console; `true` sends via SMTP |
| `AGENT_SERVICE_URL` | `http://localhost:8000` | Base URL for the FastAPI AI agent service |
| `AGENT_API_KEY` | `dev-agent-key` | Shared `X-Internal-Api-Key` between `/backend` and `/ai-agent` |
| `LLM_API_KEY` / `GEMINI_API_KEY` | *(empty)* | Gemini or OpenAI API key (empty uses offline heuristic engine) |
| `LLM_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai/` | OpenAI-compatible LLM endpoint |
| `LLM_MODEL` | `gemini-2.5-flash` | LLM model name |
| `VITE_API_BASE_URL` | `http://localhost:8080/api` | Frontend Axios base URL (`/api` inside Nginx Docker build) |
