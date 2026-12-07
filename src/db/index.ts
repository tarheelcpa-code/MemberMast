import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

type DB = NeonHttpDatabase<typeof schema>;
let _db: DB | undefined;

function getDb(): DB {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. Add it to your environment variables.");
    if (/@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) {
      // Local development against a plain Postgres server.
      _db = drizzlePg({ client: new Pool({ connectionString: url }), schema }) as unknown as DB;
    } else {
      // Neon over HTTPS: no connection pool to manage and works on any host
      // that allows outbound HTTPS (including Hostinger).
      _db = drizzle({ client: neon(url), schema });
    }
  }
  return _db;
}

/** Lazily-connected Drizzle client (so builds succeed without a database). */
export const db = new Proxy({} as DB, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export * from "./schema";
