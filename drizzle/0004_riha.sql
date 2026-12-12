ALTER TYPE "public"."pay_provider" ADD VALUE IF NOT EXISTS 'riha';--> statement-breakpoint
CREATE TABLE "gateway_checkouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"buyer_id" uuid NOT NULL,
	"session_id" varchar(80) NOT NULL,
	"url" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"status" varchar(20) DEFAULT 'open' NOT NULL,
	"failure_code" varchar(40),
	"livemode" boolean NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gateway_events" (
	"id" varchar(80) PRIMARY KEY NOT NULL,
	"type" varchar(60) NOT NULL,
	"livemode" boolean NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "destination_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "gateway_payment_id" varchar(60);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "gateway_fee_cents" bigint;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "allow_manual_payments" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "gateway_checkouts" ADD CONSTRAINT "gateway_checkouts_tx_id_transactions_id_fk" FOREIGN KEY ("tx_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gateway_checkouts" ADD CONSTRAINT "gateway_checkouts_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gateway_checkouts" ADD CONSTRAINT "gateway_checkouts_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gw_session_uq" ON "gateway_checkouts" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "gw_invoice_idx" ON "gateway_checkouts" USING btree ("invoice_id");