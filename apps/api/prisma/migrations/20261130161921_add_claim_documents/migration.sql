
-- ============================================================
-- ADD DOCUMENT AUDIT ACTIONS
-- ============================================================

ALTER TYPE "AuditAction"
ADD VALUE 'CLAIM_DOCUMENT_CREATED';

ALTER TYPE "AuditAction"
ADD VALUE 'CLAIM_DOCUMENT_VERSION_CREATED';


-- ============================================================
-- ADD IDEMPOTENCY REQUEST FINGERPRINT
-- ============================================================

ALTER TABLE "claims"
ADD COLUMN "idempotency_request_hash" CHAR(64);


-- ============================================================
-- CREATE CLAIM DOCUMENTS
-- ============================================================

CREATE TABLE "claim_documents" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "claim_id" UUID NOT NULL,
    "current_version_number" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "claim_documents_pkey" PRIMARY KEY ("id")
);


-- ============================================================
-- CREATE CLAIM DOCUMENT VERSIONS
-- ============================================================

CREATE TABLE "claim_document_versions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,

    "subject" VARCHAR(250) NOT NULL,
    "recipient_name" VARCHAR(180),
    "recipient_email" VARCHAR(255),

    "opening_statement" TEXT NOT NULL,
    "incident_description" TEXT NOT NULL,
    "discrepancy_summary" TEXT NOT NULL,
    "requested_resolution_text" TEXT NOT NULL,
    "closing_statement" TEXT NOT NULL,

    "evidence_checklist" TEXT[] DEFAULT ARRAY[]::TEXT[],

    "actor_type" "AuditActorType" NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_document_versions_pkey" PRIMARY KEY ("id")
);


-- ============================================================
-- CREATE INDEXES
-- ============================================================

CREATE UNIQUE INDEX "claim_documents_claim_id_key"
ON "claim_documents"("claim_id");

CREATE INDEX "claim_documents_organization_id_idx"
ON "claim_documents"("organization_id");

CREATE INDEX "claim_document_versions_organization_id_created_at_idx"
ON "claim_document_versions"("organization_id", "created_at");

CREATE UNIQUE INDEX "claim_document_versions_document_id_version_number_key"
ON "claim_document_versions"("document_id", "version_number");


-- ============================================================
-- ADD FOREIGN KEYS
-- ============================================================

ALTER TABLE "claim_documents"
ADD CONSTRAINT "claim_documents_organization_id_fkey"
FOREIGN KEY ("organization_id")
REFERENCES "organizations"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "claim_documents"
ADD CONSTRAINT "claim_documents_claim_id_fkey"
FOREIGN KEY ("claim_id")
REFERENCES "claims"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "claim_document_versions"
ADD CONSTRAINT "claim_document_versions_organization_id_fkey"
FOREIGN KEY ("organization_id")
REFERENCES "organizations"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "claim_document_versions"
ADD CONSTRAINT "claim_document_versions_document_id_fkey"
FOREIGN KEY ("document_id")
REFERENCES "claim_documents"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "claim_document_versions"
ADD CONSTRAINT "claim_document_versions_created_by_id_fkey"
FOREIGN KEY ("created_by_id")
REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;


-- ============================================================
-- ENFORCE EXACT DELIVERY QUANTITY RECONCILIATION
-- ============================================================

-- Remove the previous less-than-or-equal constraint if present.
ALTER TABLE "claims"
DROP CONSTRAINT IF EXISTS "claims_quantity_limit_check";

-- Remove an existing reconciliation constraint if present.
ALTER TABLE "claims"
DROP CONSTRAINT IF EXISTS "claims_quantity_reconciliation_check";

-- Require every expected delivery unit to be accounted for.
ALTER TABLE "claims"
ADD CONSTRAINT "claims_quantity_reconciliation_check"
CHECK (
    "good_quantity"
    + "damaged_quantity"
    + "missing_quantity"
    = "ordered_quantity"
);
