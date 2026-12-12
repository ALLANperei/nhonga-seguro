ALTER TABLE "transactions" ADD COLUMN "kind" varchar(30);--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "details" jsonb;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "payment_method" varchar(10);