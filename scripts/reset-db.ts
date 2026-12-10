/**
 * npm run db:reset
 *
 * DESTRUCTIVE: deletes data/app.db (all users and progress) and rebuilds it from the seed data.
 * Requires --yes so it can't be run by accident.
 */
import fs from "node:fs";
import { DB_PATH, openDatabase } from "../src/lib/db";

if (!process.argv.includes("--yes")) {
  console.error(`This deletes ${DB_PATH} including every user account and all progress.\nRe-run with --yes to confirm:  npm run db:reset -- --yes`);
  process.exit(1);
}
for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(DB_PATH + suffix, { force: true });
const db = openDatabase();
const n = (db.prepare("SELECT COUNT(*) AS n FROM questions").get() as { n: number }).n;
console.log(`Database rebuilt at ${DB_PATH} with ${n} seeded questions.`);
db.close();
