CREATE TYPE "public"."commission_payer" AS ENUM('seller', 'buyer', 'split');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('open', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."pay_provider" AS ENUM('mpesa', 'emola', 'mcash');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('submitted', 'confirmed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."payout_kind" AS ENUM('release', 'refund');--> statement-breakpoint
CREATE TYPE "public"."tx_role" AS ENUM('buyer', 'seller');--> statement-breakpoint
CREATE TYPE "public"."tx_status" AS ENUM('invitation_pending', 'negotiation', 'awaiting_payment', 'payment_under_review', 'execution', 'delivery_submitted', 'release_pending', 'completed', 'refund_pending', 'refunded', 'dispute_open', 'cancelled');--> statement-breakpoint
CREATE TABLE "agreements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"amount_cents" bigint NOT NULL,
	"commission_bps" integer NOT NULL,
	"commission_payer" "commission_payer" NOT NULL,
	"delivery_terms" text NOT NULL,
	"delivery_days" integer NOT NULL,
	"special_terms" text DEFAULT '' NOT NULL,
	"created_by" uuid NOT NULL,
	"buyer_accepted_at" timestamp with time zone,
	"seller_accepted_at" timestamp with time zone,
	"rejected_at" timestamp with time zone,
	"rejected_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agreement_amount_pos" CHECK ("agreements"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_id" uuid NOT NULL,
	"opened_by" uuid NOT NULL,
	"reason" varchar(60) NOT NULL,
	"details" text NOT NULL,
	"previous_status" "tx_status" NOT NULL,
	"status" "dispute_status" DEFAULT 'open' NOT NULL,
	"decision" "payout_kind",
	"decision_note" text,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_id" uuid NOT NULL,
	"uploader_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"mime" varchar(40) NOT NULL,
	"size" integer NOT NULL,
	"sha256" char(64) NOT NULL,
	"data_b64" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_id" uuid NOT NULL,
	"agreement_id" uuid NOT NULL,
	"total_cents" bigint NOT NULL,
	"commission_cents" bigint NOT NULL,
	"seller_receives_cents" bigint NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"tx_id" uuid,
	"text" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_destinations" (
	"id" serial PRIMARY KEY NOT NULL,
	"provider" "pay_provider" NOT NULL,
	"number" varchar(20) NOT NULL,
	"holder_name" varchar(120) DEFAULT '' NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"active" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"provider" "pay_provider" NOT NULL,
	"destination_id" integer NOT NULL,
	"provider_ref" varchar(40) NOT NULL,
	"amount_cents" bigint NOT NULL,
	"paid_at_text" varchar(40) NOT NULL,
	"receipt_file_id" uuid,
	"status" "payment_status" DEFAULT 'submitted' NOT NULL,
	"submitted_by" uuid NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_id" uuid NOT NULL,
	"kind" "payout_kind" NOT NULL,
	"amount_cents" bigint NOT NULL,
	"commission_cents" bigint DEFAULT 0 NOT NULL,
	"provider" "pay_provider" NOT NULL,
	"to_number" varchar(20) NOT NULL,
	"reference" varchar(60) NOT NULL,
	"note" text,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"commission_bps" integer DEFAULT 2000 NOT NULL,
	"commission_payer" "commission_payer" DEFAULT 'seller' NOT NULL,
	"payment_deadline_hours" integer DEFAULT 48 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_singleton" CHECK ("platform_settings"."id" = 1),
	CONSTRAINT "settings_bps" CHECK ("platform_settings"."commission_bps" between 0 and 5000)
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" varchar(24) NOT NULL,
	"listing_id" uuid,
	"buyer_id" uuid,
	"seller_id" uuid,
	"created_by" uuid NOT NULL,
	"title" varchar(120) NOT NULL,
	"description" text NOT NULL,
	"status" "tx_status" DEFAULT 'invitation_pending' NOT NULL,
	"invite_token_hash" char(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tx_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"tx_id" uuid NOT NULL,
	"actor_id" uuid,
	"type" varchar(40) NOT NULL,
	"body" text NOT NULL,
	"file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "pin_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "google_sub" varchar(64);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "contact_phone" varchar(20);--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_uploader_id_users_id_fk" FOREIGN KEY ("uploader_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_destination_id_payment_destinations_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."payment_destinations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_receipt_file_id_files_id_fk" FOREIGN KEY ("receipt_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_seller_id_users_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tx_events" ADD CONSTRAINT "tx_events_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agreement_version_uq" ON "agreements" USING btree ("tx_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_agreement_uq" ON "invoices" USING btree ("agreement_id");--> statement-breakpoint
CREATE INDEX "notif_user_idx" ON "notifications" USING btree ("user_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_ref_uq" ON "payments" USING btree ("provider",upper("provider_ref")) WHERE "payments"."status" <> 'rejected';--> statement-breakpoint
CREATE INDEX "payment_status_idx" ON "payments" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "payout_tx_uq" ON "payouts" USING btree ("tx_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tx_ref_uq" ON "transactions" USING btree ("ref");--> statement-breakpoint
CREATE UNIQUE INDEX "tx_invite_uq" ON "transactions" USING btree ("invite_token_hash");--> statement-breakpoint
CREATE INDEX "tx_buyer_idx" ON "transactions" USING btree ("buyer_id");--> statement-breakpoint
CREATE INDEX "tx_seller_idx" ON "transactions" USING btree ("seller_id");--> statement-breakpoint
CREATE INDEX "tx_status_idx" ON "transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "tx_events_tx_idx" ON "tx_events" USING btree ("tx_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_google_sub_uq" ON "users" USING btree ("google_sub");--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "tx_ref_seq" START 1;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION nhonga_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Registo só de acrescento: % não permitido em %', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER tx_events_append_only BEFORE UPDATE OR DELETE ON "tx_events" FOR EACH ROW EXECUTE FUNCTION nhonga_append_only();
--> statement-breakpoint
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON "audit_logs" FOR EACH ROW EXECUTE FUNCTION nhonga_append_only();
--> statement-breakpoint
CREATE TRIGGER payouts_append_only BEFORE UPDATE OR DELETE ON "payouts" FOR EACH ROW EXECUTE FUNCTION nhonga_append_only();
--> statement-breakpoint
INSERT INTO "platform_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;
