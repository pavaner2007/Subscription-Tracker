CREATE TABLE users (
    id               BIGSERIAL    PRIMARY KEY,
    full_name        VARCHAR(100) NOT NULL,
    email            VARCHAR(150) NOT NULL,
    password_hash    VARCHAR(255) NOT NULL,
    default_currency VARCHAR(3)   NOT NULL DEFAULT 'INR',
    alert_lead_days  INT          NOT NULL DEFAULT 3,
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_users_email UNIQUE (email)
);

CREATE TABLE subscriptions (
    id                BIGSERIAL      PRIMARY KEY,
    user_id           BIGINT         NOT NULL,
    name              VARCHAR(120)   NOT NULL,
    category          VARCHAR(50)    NOT NULL,
    amount            NUMERIC(12, 2) NOT NULL,
    currency          VARCHAR(3)     NOT NULL DEFAULT 'INR',
    billing_cycle     VARCHAR(20)    NOT NULL,
    custom_cycle_days INT,
    start_date        DATE           NOT NULL,
    next_billing_date DATE           NOT NULL,
    status            VARCHAR(20)    NOT NULL,
    auto_renew        BOOLEAN        NOT NULL DEFAULT TRUE,
    notes             TEXT,
    created_at        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_subscriptions_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT chk_subscriptions_billing_cycle
        CHECK (billing_cycle IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'CUSTOM')),
    CONSTRAINT chk_subscriptions_status
        CHECK (status IN ('ACTIVE', 'TRIAL', 'PAUSED', 'CANCELLED'))
);

CREATE INDEX idx_subscriptions_user_id ON subscriptions (user_id);
CREATE INDEX idx_subscriptions_next_billing_date ON subscriptions (next_billing_date);

CREATE TABLE billing_history (
    id              BIGSERIAL      PRIMARY KEY,
    subscription_id BIGINT         NOT NULL,
    billed_date     DATE           NOT NULL,
    amount_paid     NUMERIC(12, 2) NOT NULL,
    currency        VARCHAR(3)     NOT NULL,
    price_changed   BOOLEAN        NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_billing_history_subscription
        FOREIGN KEY (subscription_id) REFERENCES subscriptions (id) ON DELETE CASCADE
);

CREATE INDEX idx_billing_history_subscription_id ON billing_history (subscription_id);

CREATE TABLE notification_logs (
    id                  BIGSERIAL   PRIMARY KEY,
    subscription_id     BIGINT      NOT NULL,
    alert_type          VARCHAR(30) NOT NULL,
    billing_date_target DATE        NOT NULL,
    sent_at             TIMESTAMP   NOT NULL,
    status              VARCHAR(20) NOT NULL,
    CONSTRAINT fk_notification_logs_subscription
        FOREIGN KEY (subscription_id) REFERENCES subscriptions (id) ON DELETE CASCADE,
    CONSTRAINT uk_notification_logs_idempotency
        UNIQUE (subscription_id, alert_type, billing_date_target)
);
