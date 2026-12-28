import postgres from "postgres";

import { SERVER_ENV } from "@/core/envFlags.server";

let sql: postgres.Sql | undefined;

/**
 * The dashboard's Postgres database, or undefined when DATABASE_URL is not set.
 * Its tables are created by hand from the SQL files in `db/`.
 */
export function getDb(): postgres.Sql | undefined {
  if (!SERVER_ENV.DATABASE_URL) return undefined;

  // One connection per serverless instance. `prepare: false` works behind transaction-mode
  // connection pooling.
  sql ??= postgres(SERVER_ENV.DATABASE_URL, {
    max: 1,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return sql;
}
