/**
 * Create `public.user_push_tokens` (and `public.topic_subscriptions`) for
 * local dev when `auth` schema is missing.
 *
 * Your existing full migration_013 references `auth.users`, which can fail
 * on partially-provisioned dev databases.
 *
 * Run from repo root:
 *   MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A backend/scripts/apply-push-tokens-minimal-migration.ts
 */
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { loadEnvironment } from "../shared/config/envLoader.ts";
import { postgresService } from "../shared/services/postgresService.ts";

await loadEnvironment();

const userPushTokensTable = "public.user_push_tokens";
const topicSubscriptionsTable = "public.topic_subscriptions";

const before = await postgresService.query(
  `SELECT to_regclass('${userPushTokensTable}') AS t, to_regclass('${topicSubscriptionsTable}') AS t2`,
);

const userPushTokensExists = Boolean(before.rows[0]?.t);
const topicSubscriptionsExists = Boolean(before.rows[0]?.t2);

if (userPushTokensExists && topicSubscriptionsExists) {
  console.log("Push token tables already exist — nothing to do.");
  Deno.exit(0);
}

// Minimal schema: no FKs to auth.users (so it works without `auth` schema).
// Keep column names + unique constraint expected by the backend routes/services.
const SQL = `
BEGIN;

-- Keep update timestamps consistent with other migrations.
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Web push tokens (FCM)
CREATE TABLE IF NOT EXISTS user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  fcm_token TEXT NOT NULL,
  platform VARCHAR(20),
  device_id TEXT,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, fcm_token)
);

CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_id
  ON user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_active
  ON user_push_tokens(active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_fcm_token
  ON user_push_tokens(fcm_token);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_active
  ON user_push_tokens(user_id, updated_at DESC) WHERE active = true;

DROP TRIGGER IF EXISTS update_user_push_tokens_updated_at ON user_push_tokens;
CREATE TRIGGER update_user_push_tokens_updated_at
  BEFORE UPDATE ON user_push_tokens
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Firebase topic subscriptions
CREATE TABLE IF NOT EXISTS topic_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  topic VARCHAR(255) NOT NULL,
  subscribed_at TIMESTAMP DEFAULT NOW(),
  unsubscribed_at TIMESTAMP,
  UNIQUE(user_id, topic)
);

CREATE INDEX IF NOT EXISTS idx_topic_subscriptions_user_id
  ON topic_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_topic_subscriptions_topic
  ON topic_subscriptions(topic);
CREATE INDEX IF NOT EXISTS idx_topic_subscriptions_subscribed_at
  ON topic_subscriptions(subscribed_at DESC);

DROP TRIGGER IF EXISTS update_topic_subscriptions_updated_at ON topic_subscriptions;
-- topic_subscriptions doesn't always have an updated_at column; no trigger needed.
-- (We keep it minimal for local dev.)

COMMIT;
`;

console.log("Applying minimal push token schema (no auth.users FKs)...");
await postgresService.query(SQL);

const after = await postgresService.query(
  `SELECT to_regclass('${userPushTokensTable}') AS t, to_regclass('${topicSubscriptionsTable}') AS t2`,
);
console.log("Done. Tables:", after.rows[0]?.t ?? null, after.rows[0]?.t2 ?? null);

