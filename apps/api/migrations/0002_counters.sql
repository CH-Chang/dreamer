CREATE TABLE "counters" ("id" TEXT NOT NULL PRIMARY KEY, "count" INTEGER NOT NULL, "expires_at" INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX "counters_expires_at" ON "counters" ("expires_at");
INSERT INTO "counters" ("id", "count", "expires_at")
SELECT "kind" || ':' || "user_id" || ':' || strftime('%Y-%m-%d', "created_at", '+8 hours'), COUNT(*),
  MIN(strftime('%s', "created_at", '+8 hours', 'start of day', '+1 day', '-8 hours')) * 1000
FROM "artworks"
WHERE "mode" = 'system' AND "operation" <> ''
  AND strftime('%Y-%m-%d', "created_at", '+8 hours') = strftime('%Y-%m-%d', 'now', '+8 hours')
GROUP BY 1;
INSERT INTO "counters" ("id", "count", "expires_at")
SELECT "kind" || ':' || "user_id" || ':' || strftime('%Y-%m', "created_at", '+8 hours'), COUNT(*),
  MIN(strftime('%s', "created_at", '+8 hours', 'start of month', '+1 month', '-8 hours')) * 1000
FROM "artworks"
WHERE "mode" = 'system' AND "operation" <> ''
  AND strftime('%Y-%m', "created_at", '+8 hours') = strftime('%Y-%m', 'now', '+8 hours')
GROUP BY 1;
