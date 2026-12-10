/**
 * npm run seed
 *
 * Creates the SQLite database (data/app.db) if needed and (re)seeds domains, scenarios,
 * tasks and the question bank. Safe to run repeatedly — user accounts and progress are kept.
 * The app also runs this automatically on first start, so this script is mostly for CI/deploys.
 */
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { DB_PATH } from "../src/lib/db";
import { SCHEMA } from "../src/lib/schema";
import { seedDatabase } from "../src/lib/seed";

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(SCHEMA);

const force = process.argv.includes("--force");
const result = seedDatabase(db, { force });
const count = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;

console.log(`Database: ${DB_PATH}`);
console.log(result.seeded ? `Seeded.${result.removed ? ` Removed ${result.removed} retired question(s).` : ""}` : "Already up to date (use --force to re-seed).");
console.log(`  domains ${count("domains")} · scenarios ${count("scenarios")} · tasks ${count("tasks")} · questions ${count("questions")} · users ${count("users")}`);
db.close();
