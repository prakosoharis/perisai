CREATE TYPE "public"."access_action" AS ENUM('address_view', 'invoice_download', 'export', 'blocked', 'client_name_reveal', 'children_reveal', 'live_view', 'route_unlocked', 'login', 'login_failed');--> statement-breakpoint
CREATE TYPE "public"."access_outcome" AS ENUM('allowed', 'blocked');--> statement-breakpoint
CREATE TYPE "public"."booking_mode" AS ENUM('hourly', 'single_trip', 'repeat');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('requested', 'confirmed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('female', 'male');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('needs_crew', 'scheduled', 'en_route', 'handover', 'in_progress', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."rider" AS ENUM('me', 'someone_else', 'children');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('client', 'ops', 'crew');--> statement-breakpoint
CREATE TYPE "public"."service" AS ENUM('private_driver', 'secure_escort', 'close_protection');--> statement-breakpoint
CREATE TABLE "access_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_user_id" uuid,
	"actor_label" text NOT NULL,
	"action" "access_action" NOT NULL,
	"outcome" "access_outcome" DEFAULT 'allowed' NOT NULL,
	"entity_type" text,
	"entity_id" text,
	"summary" text NOT NULL,
	"ip" text
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_user_id" uuid NOT NULL,
	"service" "service" NOT NULL,
	"mode" "booking_mode" NOT NULL,
	"rider" "rider" NOT NULL,
	"passenger_name" text,
	"passenger_phone" text,
	"children" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"female_officer_requested" boolean DEFAULT false NOT NULL,
	"client_alias" text,
	"note" text,
	"recurrence" jsonb,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"estimate" integer NOT NULL,
	"status" "booking_status" DEFAULT 'requested' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"account_note" text
);
--> statement-breakpoint
CREATE TABLE "crew_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"role_title" text NOT NULL,
	"bio" text NOT NULL,
	"years_security" integer NOT NULL,
	"years_company" integer NOT NULL,
	"certifications" text[] DEFAULT '{}'::text[] NOT NULL,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"gender" "gender" NOT NULL,
	"services" "service"[] NOT NULL,
	"dress_codes" text[] DEFAULT '{}'::text[] NOT NULL,
	"children_cleared" boolean DEFAULT false NOT NULL,
	"home_area" text NOT NULL,
	"home_lat" double precision NOT NULL,
	"home_lng" double precision NOT NULL,
	"on_duty" boolean DEFAULT false NOT NULL,
	"duty_since" timestamp with time zone,
	"last_shift_end" timestamp with time zone,
	CONSTRAINT "crew_profiles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "job_crew" (
	"job_id" uuid NOT NULL,
	"crew_user_id" uuid NOT NULL,
	"pay" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assigned_by" uuid,
	CONSTRAINT "job_crew_job_id_crew_user_id_pk" PRIMARY KEY("job_id","crew_user_id")
);
--> statement-breakpoint
CREATE TABLE "job_stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"label" text NOT NULL,
	"area" text NOT NULL,
	"address" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_tags" (
	"job_id" uuid NOT NULL,
	"tag" text NOT NULL,
	CONSTRAINT "job_tags_job_id_tag_pk" PRIMARY KEY("job_id","tag")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"booking_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "job_status" DEFAULT 'needs_crew' NOT NULL,
	"pickup_area" text NOT NULL,
	"dress_code" text,
	"vehicle" text,
	"crew_needed" integer DEFAULT 1 NOT NULL,
	"languages_needed" text[] DEFAULT '{}'::text[] NOT NULL,
	"price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "preferred_crew" (
	"client_user_id" uuid NOT NULL,
	"crew_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "preferred_crew_client_user_id_crew_user_id_pk" PRIMARY KEY("client_user_id","crew_user_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"app" "role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" "role" NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"full_name" text NOT NULL,
	"display_name" text NOT NULL,
	"phone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "access_log" ADD CONSTRAINT "access_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crew_profiles" ADD CONSTRAINT "crew_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_crew" ADD CONSTRAINT "job_crew_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_crew" ADD CONSTRAINT "job_crew_crew_user_id_users_id_fk" FOREIGN KEY ("crew_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_crew" ADD CONSTRAINT "job_crew_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_stops" ADD CONSTRAINT "job_stops_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_tags" ADD CONSTRAINT "job_tags_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preferred_crew" ADD CONSTRAINT "preferred_crew_client_user_id_users_id_fk" FOREIGN KEY ("client_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preferred_crew" ADD CONSTRAINT "preferred_crew_crew_user_id_users_id_fk" FOREIGN KEY ("crew_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_log_at_idx" ON "access_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "bookings_client_idx" ON "bookings" USING btree ("client_user_id");--> statement-breakpoint
CREATE INDEX "job_crew_crew_idx" ON "job_crew" USING btree ("crew_user_id");--> statement-breakpoint
CREATE INDEX "job_stops_job_idx" ON "job_stops" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "jobs_starts_idx" ON "jobs" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");