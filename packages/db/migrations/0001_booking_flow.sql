CREATE SEQUENCE "public"."job_code_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1000 CACHE 1;--> statement-breakpoint
CREATE TABLE "client_places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_user_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"label" text NOT NULL,
	"address" text NOT NULL,
	"area" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "request_id" text;--> statement-breakpoint
ALTER TABLE "client_places" ADD CONSTRAINT "client_places_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_places_client_idx" ON "client_places" USING btree ("client_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_client_request_idx" ON "bookings" USING btree ("client_user_id","request_id");