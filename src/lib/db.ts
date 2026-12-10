import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { SCHEMA } from "./schema";
import { seedDatabase } from "./seed";

export const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "app.db");

declare global {
  // Survive Next.js hot reloads without leaking connections.
  var __ccarfDb: Database.Database | undefined;
}

export function openDatabase(file = DB_PATH): Database.Database {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(SCHEMA);
  seedDatabase(db); // no-op unless the question bank changed
  return db;
}

/** Process-wide singleton. Creates, migrates and seeds the database on first use. */
export function getDb(): Database.Database {
  if (!globalThis.__ccarfDb) globalThis.__ccarfDb = openDatabase();
  return globalThis.__ccarfDb;
}
