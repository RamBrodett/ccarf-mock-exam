# Architect Prep

Mock-exam practice for the **Claude Certified Architect – Foundations** exam. Built with Next.js 16, SQLite
(`better-sqlite3`) and no external services.

## Run it

```powershell
npm install
npm run dev
```

Open <http://localhost:3000>, create an account, and start practising. The database (`data/app.db`) is created
and seeded automatically the first time the app starts.

For a production build: `npm run build` then `npm start`. If you serve it over HTTPS, set `COOKIE_SECURE=true`
so the session cookie is marked secure.

## The two modes

| | Study mode | Practice exam |
|---|---|---|
| Feedback | After each answer: the correct answer, why it is right, and why each other option is wrong | None while you work |
| Timer | Pauses the moment you check an answer and restarts on the next question | One continuous countdown (120 min for 60 questions) that auto-submits at zero |
| At the end | Session summary and review | Score, estimated scaled score vs the 720 pass mark, every mistake with the correct answer and reasoning |
| Questions | Random; unseen and previously missed ones come first. Choose all domains, one domain, or your weak spots | Random, split by the official domain weights (60 questions → 16 / 11 / 12 / 12 / 9) |

Exam answers never leave the server until you submit, so they can't be read from the browser while you work.

## Progress and hotspots

Every answer is saved per user. **Home** shows readiness (weighted by the official domain weights) and one
strip per domain. **Progress** shows:

- accuracy per domain and per task statement (all 30 from the exam guide), rated *Strong* (80%+),
  *Developing* (60–79%) or *Needs work* (under 60%); a topic needs 3 answers before it is rated
- a trend arrow comparing your latest answers with earlier ones (needs about 11 answers in that area)
- accuracy over time, practice-exam scores against the pass line, and full session history

"Study my weak spots" builds a session from the six task statements where you score lowest.

## Accounts

Username + password. Usernames are unique, case-insensitively (`Ada` and `ada` are the same name), enforced by
a unique index in SQLite. Passwords are hashed with **scrypt** and a per-user salt; only the hash is stored.
Sessions use a random token in an HTTP-only cookie; the database stores only its SHA-256 hash.

## Questions and seeding

The bank has **162 questions** covering all 30 task statements: the 12 sample questions printed in the exam
guide, plus 150 original scenario questions written from the guide's task statements. They live in
`src/data/questions/` and are written into SQLite by the seeder.

```powershell
npm run seed                 # create/update reference data and questions (safe to repeat; keeps user progress)
npm run seed -- --force      # re-seed even if nothing changed
npm run validate:questions   # structural checks on the question files
npm run db:reset -- --yes    # DESTRUCTIVE: delete all users and progress, rebuild from seed
npm run test:smoke           # headless checks of auth, grading, exam secrecy, timers and stats
```

To add or edit questions, change the files in `src/data/questions/`, run `npm run validate:questions`, and
restart — the app re-seeds itself when the bank changes. See `src/data/types.ts` for the format.

## Things to know

- **Scores are estimates.** The real exam's scaled score uses equating across exam forms that isn't published.
  Here, percent correct is mapped onto 100–1000 (so the 720 pass mark is about 69%).
- **The 150 original questions were written from the exam guide, not from the real exam bank**, and the guide
  is their only source. Read the explanation and "Exam guide" reference on anything surprising, and check it
  against the guide. Report or fix any question you disagree with.
- The SQLite file is local to the machine. Back up `data/app.db` if you want to keep your progress.
