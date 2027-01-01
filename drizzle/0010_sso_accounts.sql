ALTER TABLE "admins" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "admins" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "oidc_issuer" text;--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "oidc_subject" text;--> statement-breakpoint
CREATE UNIQUE INDEX "admins_oidc_unique" ON "admins" USING btree ("oidc_issuer","oidc_subject");--> statement-breakpoint
ALTER TABLE "admins" ADD CONSTRAINT "admins_has_login" CHECK (("admins"."email" IS NOT NULL AND "admins"."password_hash" IS NOT NULL) OR ("admins"."oidc_issuer" IS NOT NULL AND "admins"."oidc_subject" IS NOT NULL));