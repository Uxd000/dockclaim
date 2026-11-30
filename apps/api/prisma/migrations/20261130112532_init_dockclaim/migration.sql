-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER');

-- CreateEnum
CREATE TYPE "SupplierStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'SUPPLIER_RESPONDED', 'RESOLVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AuditActorType" AS ENUM ('HUMAN', 'MCP', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CLAIM_CREATED', 'CLAIM_UPDATED', 'CLAIM_ASSIGNED', 'CLAIM_SUBMITTED', 'CLAIM_STATUS_CHANGED', 'SUPPLIER_RESPONSE_RECORDED', 'CLAIM_RESOLVED', 'CLAIM_REJECTED');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "normalized_name" VARCHAR(180) NOT NULL,
    "contact_name" VARCHAR(120),
    "email" VARCHAR(255),
    "phone" VARCHAR(30),
    "status" "SupplierStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claims" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "claim_number" VARCHAR(32) NOT NULL,
    "supplier_id" UUID NOT NULL,
    "purchase_order_number" VARCHAR(80) NOT NULL,
    "item_description" VARCHAR(200) NOT NULL,
    "ordered_quantity" INTEGER NOT NULL,
    "good_quantity" INTEGER NOT NULL,
    "damaged_quantity" INTEGER NOT NULL,
    "missing_quantity" INTEGER NOT NULL,
    "discrepancy_quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "claim_value" DECIMAL(14,2) NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'DRAFT',
    "assignee_id" UUID,
    "created_by_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128),
    "requested_remedy" VARCHAR(500),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_sequences" (
    "organization_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "claim_sequences_pkey" PRIMARY KEY ("organization_id","year")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "claim_id" UUID NOT NULL,
    "actor_type" "AuditActorType" NOT NULL,
    "actor_user_id" UUID,
    "action" "AuditAction" NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_organization_id_idx" ON "users"("organization_id");

-- CreateIndex
CREATE INDEX "suppliers_organization_id_status_idx" ON "suppliers"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_organization_id_normalized_name_key" ON "suppliers"("organization_id", "normalized_name");

-- CreateIndex
CREATE INDEX "claims_organization_id_status_created_at_idx" ON "claims"("organization_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "claims_organization_id_assignee_id_idx" ON "claims"("organization_id", "assignee_id");

-- CreateIndex
CREATE INDEX "claims_organization_id_purchase_order_number_idx" ON "claims"("organization_id", "purchase_order_number");

-- CreateIndex
CREATE INDEX "claims_supplier_id_idx" ON "claims"("supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "claims_organization_id_claim_number_key" ON "claims"("organization_id", "claim_number");

-- CreateIndex
CREATE UNIQUE INDEX "claims_organization_id_idempotency_key_key" ON "claims"("organization_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "audit_events_claim_id_created_at_idx" ON "audit_events"("claim_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_organization_id_created_at_idx" ON "audit_events"("organization_id", "created_at");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_sequences" ADD CONSTRAINT "claim_sequences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE "claims"
ADD CONSTRAINT "claims_nonnegative_quantities_check"
CHECK (
  "ordered_quantity" >= 0
  AND "good_quantity" >= 0
  AND "damaged_quantity" >= 0
  AND "missing_quantity" >= 0
  AND "unit_price" >= 0
);

ALTER TABLE "claims"
ADD CONSTRAINT "claims_quantity_limit_check"
CHECK (
  "good_quantity"
  + "damaged_quantity"
  + "missing_quantity"
  <= "ordered_quantity"
);

ALTER TABLE "claims"
ADD CONSTRAINT "claims_discrepancy_calculation_check"
CHECK (
  "discrepancy_quantity" =
  "damaged_quantity" + "missing_quantity"
);

ALTER TABLE "claims"
ADD CONSTRAINT "claims_value_calculation_check"
CHECK (
  "claim_value" =
  ("damaged_quantity" + "missing_quantity") * "unit_price"
);