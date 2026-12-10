CREATE TABLE category_budgets (
    id            BIGSERIAL      PRIMARY KEY,
    user_id       BIGINT         NOT NULL,
    category      VARCHAR(50)    NOT NULL,
    monthly_limit NUMERIC(12, 2) NOT NULL,
    currency      VARCHAR(3)     NOT NULL DEFAULT 'INR',
    created_at    TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_category_budgets_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT uk_category_budgets_user_category
        UNIQUE (user_id, category)
);

CREATE INDEX idx_category_budgets_user_id ON category_budgets (user_id);
