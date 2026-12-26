ALTER TABLE "messages" ADD COLUMN "once" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "messages" ADD COLUMN "opened_at" TEXT NOT NULL DEFAULT '';
ALTER TABLE "messages" ADD COLUMN "opened_by" TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS "messages_user_id_once_url" ON "messages" ("user_id", "once", "url");
