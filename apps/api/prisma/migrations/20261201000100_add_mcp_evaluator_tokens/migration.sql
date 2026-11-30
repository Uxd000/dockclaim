
CREATE TABLE "mcp_evaluator_tokens" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "allowed_tools" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "last_used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_evaluator_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mcp_evaluator_tokens_token_hash_key"
ON "mcp_evaluator_tokens"("token_hash");

CREATE INDEX "mcp_evaluator_tokens_organization_id_user_id_revoked_at_idx"
ON "mcp_evaluator_tokens"("organization_id", "user_id", "revoked_at");

CREATE INDEX "mcp_evaluator_tokens_expires_at_idx"
ON "mcp_evaluator_tokens"("expires_at");

ALTER TABLE "mcp_evaluator_tokens"
ADD CONSTRAINT "mcp_evaluator_tokens_organization_id_fkey"
FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "mcp_evaluator_tokens"
ADD CONSTRAINT "mcp_evaluator_tokens_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
