PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS topics (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
 phase TEXT NOT NULL CHECK (phase IN ('options','voting','completed','cancelled')),
 opened_at TEXT NOT NULL,
 closed_at TEXT,
 participant_count INTEGER CHECK (participant_count IS NULL OR participant_count > 0),
 options_round INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_topic ON topics ((1)) WHERE phase IN ('options','voting');
CREATE INDEX IF NOT EXISTS topics_recent ON topics(opened_at DESC);
CREATE TABLE IF NOT EXISTS participants (
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL,
 completed_round INTEGER NOT NULL DEFAULT -1,
 sealed INTEGER NOT NULL DEFAULT 0,
 seal_token TEXT,
 ballot_seed TEXT NOT NULL,
 PRIMARY KEY(topic_id,user_id)
);
CREATE TABLE IF NOT EXISTS options (
 id TEXT PRIMARY KEY,
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
 description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 500),
 author_id TEXT,
 votes INTEGER NOT NULL DEFAULT 0 CHECK(votes >= 0)
);
CREATE INDEX IF NOT EXISTS options_topic_author ON options(topic_id,author_id);
CREATE TABLE IF NOT EXISTS drafts (
 topic_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 option_id TEXT NOT NULL REFERENCES options(id) ON DELETE CASCADE,
 votes INTEGER NOT NULL CHECK(votes BETWEEN 1 AND 3),
 PRIMARY KEY(topic_id,user_id,option_id),
 FOREIGN KEY(topic_id,user_id) REFERENCES participants(topic_id,user_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS cancellations (
 id TEXT PRIMARY KEY,
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
 status TEXT NOT NULL CHECK(status IN ('open','rejected','expired','cancelled'))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_cancel ON cancellations(topic_id) WHERE status='open';
CREATE TABLE IF NOT EXISTS cancellation_responses (
 cancellation_id TEXT NOT NULL REFERENCES cancellations(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL,
 choice TEXT NOT NULL CHECK(choice IN ('continue','consent')),
 PRIMARY KEY(cancellation_id,user_id)
);
