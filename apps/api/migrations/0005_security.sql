CREATE TABLE IF NOT EXISTS "securities" ("id" TEXT NOT NULL PRIMARY KEY, "two_step" INTEGER NOT NULL, "totp_secret" TEXT NOT NULL, "recovery_codes" TEXT NOT NULL, "updated_at" TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS "passkeys" ("id" TEXT NOT NULL PRIMARY KEY, "user_id" TEXT NOT NULL, "public_key" TEXT NOT NULL, "counter" REAL NOT NULL, "transports" TEXT NOT NULL, "name" TEXT NOT NULL, "backed_up" INTEGER NOT NULL, "created_at" TEXT NOT NULL, "used_at" TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS "passkeys_user_id" ON "passkeys" ("user_id");
