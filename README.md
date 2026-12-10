# Subscription Tracker

A full-stack **Subscription Tracker** backend built with **Java 21**, **Spring Boot 3.5**, **PostgreSQL 16**, **Flyway**, and **Stateless JWT Security**. It manages recurring subscriptions, accurate billing cycle calculations, price-hike detection, cached multi-currency spend analytics, category budgets with threshold alerts, automated billing rollovers, and idempotent renewal/trial notifications.

---

## Tech Stack

- **Language & Framework:** Java 21, Spring Boot `3.5.16` (Web, Data JPA, Security, Validation, Cache, Mail)
- **Database & Migrations:** PostgreSQL 16 (`docker-compose.yml`), Flyway (`V1__init_schema.sql`, `V2__category_budgets.sql`), H2 (`test` profile in PostgreSQL compatibility mode)
- **Authentication:** Stateless JWT (`io.jsonwebtoken:jjwt-*` `0.12.6`), BCrypt password hashing, CORS configured for `http://localhost:5173`
- **Caching:** Caffeine (`exchangeRates` cache with 6-hour TTL)
- **Scheduling & Email:** Spring `@Scheduled` + `@Async` (`ThreadPoolTaskExecutor`) with `JavaMailSender` and local console HTML email simulation
- **Error Handling:** RFC 7807 `ProblemDetail` JSON responses via `GlobalExceptionHandler`

---

## Project Structure

```text
Subscription-Tracker/
├── docker-compose.yml                  # PostgreSQL 16 container (port 5432)
├── README.md
└── backend/
    ├── mvnw / mvnw.cmd                 # Maven Wrapper
    ├── pom.xml
    └── src/
        ├── main/
        │   ├── java/com/subtrack/
        │   │   ├── config/             # Caffeine cache & async/scheduler config
        │   │   ├── controller/         # Auth, User, Subscription, Currency, Analytics, Budget, Notification
        │   │   ├── dto/                # Java record request/response DTOs
        │   │   ├── entity/             # JPA entities & enums
        │   │   ├── exception/          # RFC 7807 ProblemDetail handler & exceptions
        │   │   ├── repository/         # Spring Data JPA + Specifications
        │   │   ├── scheduler/          # Daily rollover & reminder cron jobs
        │   │   ├── security/           # JWT service/filter, UserDetailsService, SecurityConfig
        │   │   ├── service/            # Business logic, FX conversion, analytics, budgets, email
        │   │   └── util/               # BillingDateCalculator
        │   └── resources/
        │       ├── application.yml
        │       └── db/migration/
        │           ├── V1__init_schema.sql
        │           └── V2__category_budgets.sql
        └── test/                       # Unit & integration tests (H2 + Flyway)
```

---

## Getting Started

### Prerequisites

- **Java 21+** (JDK 21 or newer)
- **Docker** (for running PostgreSQL 16 locally via Docker Compose)

### 1. Start PostgreSQL 16

From the repository root:

```powershell
docker compose up -d
```

This starts PostgreSQL 16 on `localhost:5432` with:
- **Database:** `subtrack_db`
- **Username:** `subtrack`
- **Password:** `subtrack_pass`

### 2. Run the Backend

From `/backend`:

```powershell
# Windows PowerShell
.\mvnw.cmd spring-boot:run

# macOS / Linux
./mvnw spring-boot:run
```

Flyway automatically applies `V1__init_schema.sql` and `V2__category_budgets.sql` on startup, and the API starts on `http://localhost:8080`.

### 3. Run the Test Suite

Tests run against an in-memory H2 database in PostgreSQL mode with Flyway migrations enabled and live FX/SMTP calls disabled:

```powershell
cd backend
.\mvnw.cmd clean test
```

---

## Configuration & Environment Variables

All settings in [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml) have local development defaults and can be overridden via environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `SERVER_PORT` | `8080` | HTTP server port |
| `DB_URL` | `jdbc:postgresql://localhost:5432/subtrack_db` | PostgreSQL JDBC URL |
| `DB_USERNAME` | `subtrack` | Database username |
| `DB_PASSWORD` | `subtrack_pass` | Database password |
| `JWT_SECRET` | *(dev Base64 key)* | Base64-encoded 256-bit+ HMAC signing secret |
| `JWT_EXPIRATION_MS` | `86400000` | JWT expiration in milliseconds (24h) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `CURRENCY_LIVE_RATES_ENABLED` | `true` | Fetch live USD FX rates from `open.er-api.com` (falls back to static rates on error) |
| `CURRENCY_API_URL` | `https://open.er-api.com/v6/latest/USD` | External FX rates endpoint |
| `CURRENCY_API_TIMEOUT_MS` | `3000` | HTTP connect/read timeout for FX API |
| `MAIL_ENABLED` | `false` | `false` logs rendered HTML emails to console (`SIMULATED_LOG`); `true` sends via SMTP |
| `MAIL_HOST` / `MAIL_PORT` | `localhost` / `1025` | SMTP host and port |
| `MAIL_USERNAME` / `MAIL_PASSWORD` | *(empty)* | SMTP credentials |
| `MAIL_SMTP_AUTH` / `MAIL_SMTP_STARTTLS` | `false` / `false` | SMTP auth and STARTTLS flags |
| `MAIL_FROM` | `noreply@subtrack.local` | Sender address for notification emails |

---

## API Endpoints

All endpoints except `/api/auth/**` require an `Authorization: Bearer <token>` header. Errors follow RFC 7807 `ProblemDetail` format.

### Authentication & User Preferences

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register a new user (`201 Created`, returns JWT + profile) |
| `POST` | `/api/auth/login` | Authenticate with email/password (`200 OK`, returns JWT + profile) |
| `GET` | `/api/users/me` | Fetch authenticated user's profile |
| `PATCH` | `/api/users/me` | Update `defaultCurrency` (3-letter ISO) and `alertLeadDays` (`0`–`90`) |

### Subscriptions & Billing History

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/subscriptions` | Create subscription, compute `nextBillingDate` if omitted, log initial `billing_history` |
| `GET` | `/api/subscriptions` | Paginated list (default sort `nextBillingDate,asc`) with optional `status`, `category`, and `search` filters |
| `GET` | `/api/subscriptions/{id}` | Get single subscription with computed `monthlyEquivalent`, `daysUntilNextBilling`, and `hasRecentPriceHike` |
| `PUT` | `/api/subscriptions/{id}` | Full update with automatic price-hike detection (`priceChanged = true` when amount increases) |
| `PATCH` | `/api/subscriptions/{id}/status` | Quick status transition (`ACTIVE`, `TRIAL`, `PAUSED`, `CANCELLED`); resuming overdue `PAUSED` recalculates forward from today |
| `POST` | `/api/subscriptions/{id}/renew` | Manual "Mark as Paid / Renew Now" (logs history, converts `TRIAL` to `ACTIVE`, advances 1 cycle) |
| `DELETE` | `/api/subscriptions/{id}` | Delete subscription (`204 No Content`) |
| `GET` | `/api/subscriptions/{id}/history` | Get `billing_history` entries sorted newest first |

### Multi-Currency & Spend Analytics

Supported currencies: `INR`, `USD`, `EUR`, `GBP`, `AUD`, `CAD`, `SGD`, `JPY`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/currencies/rates?base=INR` | Get cached relative exchange rates for the requested base currency |
| `GET` | `/api/analytics/summary?currency=` | Aggregated monthly/annual spend, 7-day & 30-day outflows, status counts, category breakdown, and 6-month cash-flow trend (3 past + 3 projected) |

### Category Budgets & Threshold Alerts

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/budgets` | List category budgets enriched with live spend, remaining amount, utilization %, and alert level (`SAFE`, `WARNING`, `EXCEEDED`) |
| `PUT` | `/api/budgets/{category}` | Create or update a category monthly budget limit and currency |
| `DELETE` | `/api/budgets/{category}` | Delete a category budget (`204 No Content`) |

### Notifications & Scheduler Controls

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/notifications/upcoming` | List subscriptions due within `alertLeadDays` (or 2 days for `TRIAL`) with `alreadyNotified` status |
| `GET` | `/api/notifications/logs` | Paginated `notification_logs` history for the authenticated user (newest first) |
| `POST` | `/api/notifications/run-check?includeRollover=false` | Manually trigger reminder check (and optional auto-rollover) for the authenticated user |

---

## Automated Scheduled Jobs

Implemented in [`SubscriptionScheduler`](backend/src/main/java/com/subtrack/scheduler/SubscriptionScheduler.java):

1. **Daily Auto-Rollover (`0 5 0 * * *` — 00:05 daily):**
   - Catches up overdue `ACTIVE` and `TRIAL` subscriptions (`nextBillingDate < today`).
   - If `autoRenew = true`, logs `BillingHistory` for each missed cycle, transitions `TRIAL` to `ACTIVE`, and advances `nextBillingDate`.
   - If `autoRenew = false`, transitions the subscription to `PAUSED`.
2. **Daily Renewal & Trial Reminders (`0 0 8 * * *` — 08:00 daily):**
   - Scans `ACTIVE` and `TRIAL` subscriptions due within the next 14 days.
   - Triggers `TRIAL_EXPIRING` within 2 days (`<= 2`) and `UPCOMING_RENEWAL` within `user.alertLeadDays`.
   - Enforces idempotency via the `notification_logs` unique constraint on `(subscription_id, alert_type, billing_date_target)` so duplicate alerts are never sent.

---

## Database Schema

Managed by Flyway in `backend/src/main/resources/db/migration/`:

- `users`: User accounts, BCrypt password hashes, `default_currency`, `alert_lead_days`
- `subscriptions`: Tenant-owned recurring subscriptions (`WEEKLY`, `MONTHLY`, `QUARTERLY`, `YEARLY`, `CUSTOM`; statuses `ACTIVE`, `TRIAL`, `PAUSED`, `CANCELLED`)
- `billing_history`: Recorded payments and price-change flags (`price_changed`)
- `notification_logs`: Sent/simulated/failed alert records with unique idempotency constraint
- `category_budgets`: Per-user category monthly spend limits
