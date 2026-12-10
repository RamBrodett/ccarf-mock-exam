/** SQLite schema. Applied idempotently every time the database is opened. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  -- COLLATE NOCASE makes "Ada" and "ada" the same username.
  username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  -- scrypt$<N>$<r>$<p>$<salt b64>$<hash b64>   (never the plain password)
  password_hash TEXT    NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT    PRIMARY KEY,           -- sha256 of the cookie token
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- ---- reference data (seeded) ------------------------------------------------
CREATE TABLE IF NOT EXISTS domains (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL,
  short_name TEXT    NOT NULL,
  weight     INTEGER NOT NULL,              -- percent of scored content
  blurb      TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS scenarios (
  id          INTEGER PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id        TEXT    PRIMARY KEY,            -- "1.3"
  domain_id INTEGER NOT NULL REFERENCES domains(id),
  title     TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id          TEXT    PRIMARY KEY,
  scenario_id INTEGER NOT NULL REFERENCES scenarios(id),
  domain_id   INTEGER NOT NULL REFERENCES domains(id),
  task_id     TEXT    NOT NULL REFERENCES tasks(id),
  difficulty  INTEGER NOT NULL,
  stem        TEXT    NOT NULL,
  options     TEXT    NOT NULL,             -- JSON string[4]
  answer      INTEGER NOT NULL,             -- index into options
  explanation TEXT    NOT NULL,
  why_not     TEXT    NOT NULL,             -- JSON (string|null)[4]
  basis       TEXT    NOT NULL,
  source      TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_questions_domain   ON questions(domain_id);
CREATE INDEX IF NOT EXISTS idx_questions_task     ON questions(task_id);
CREATE INDEX IF NOT EXISTS idx_questions_scenario ON questions(scenario_id);

-- ---- user progress -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS attempts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode          TEXT    NOT NULL CHECK (mode IN ('study','exam')),
  status        TEXT    NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted')),
  title         TEXT    NOT NULL,
  started_at    INTEGER NOT NULL,
  finished_at   INTEGER,
  time_limit_ms INTEGER,                    -- exam only
  active_ms     INTEGER NOT NULL DEFAULT 0, -- study: running total of un-paused time
  total         INTEGER NOT NULL,
  correct       INTEGER,                    -- filled when submitted
  scope         TEXT    NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, started_at);

CREATE TABLE IF NOT EXISTS attempt_questions (
  attempt_id   INTEGER NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  question_id  TEXT    NOT NULL REFERENCES questions(id),
  position     INTEGER NOT NULL,
  option_order TEXT    NOT NULL,            -- JSON: display slot -> original option index
  selected     INTEGER,                     -- display slot chosen, as shown to the user (NULL = unanswered)
  is_correct   INTEGER,                     -- NULL until graded
  flagged      INTEGER NOT NULL DEFAULT 0,
  time_ms      INTEGER NOT NULL DEFAULT 0,
  answered_at  INTEGER,
  PRIMARY KEY (attempt_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_aq_question ON attempt_questions(question_id);
`;
