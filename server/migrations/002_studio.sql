CREATE INDEX items_kind ON items(kind);
CREATE TABLE versions (id INTEGER PRIMARY KEY, project_id TEXT NOT NULL, at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', data TEXT NOT NULL);
CREATE INDEX versions_project ON versions(project_id, at);
CREATE TABLE files (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, received INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'uploading', error TEXT NOT NULL DEFAULT '', info TEXT NOT NULL DEFAULT '{}', made_from TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL);
CREATE TABLE jobs (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0,
  run_at INTEGER NOT NULL, progress REAL NOT NULL DEFAULT 0, result TEXT NOT NULL DEFAULT 'null', error TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX jobs_due ON jobs(status, run_at);
CREATE INDEX jobs_subject ON jobs(subject, created);
CREATE TABLE ai_usage (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, feature TEXT NOT NULL, model TEXT NOT NULL, tokens_in INTEGER NOT NULL, tokens_out INTEGER NOT NULL, usd REAL NOT NULL, ok INTEGER NOT NULL);
CREATE INDEX ai_usage_at ON ai_usage(at);
CREATE TABLE ig_media (id TEXT PRIMARY KEY, data TEXT NOT NULL, metrics TEXT NOT NULL DEFAULT '{}', fetched INTEGER NOT NULL);
CREATE TABLE ig_history (media_id TEXT NOT NULL, day TEXT NOT NULL, metrics TEXT NOT NULL, PRIMARY KEY (media_id, day));
CREATE TABLE ig_comments (id TEXT PRIMARY KEY, media_id TEXT NOT NULL, data TEXT NOT NULL, replied INTEGER NOT NULL DEFAULT 0, fetched INTEGER NOT NULL);
CREATE TABLE publish_attempts (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, state TEXT NOT NULL, fingerprint TEXT NOT NULL, snapshot TEXT NOT NULL, run_at INTEGER NOT NULL,
  container_id TEXT NOT NULL DEFAULT '', media_id TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', log TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL, updated INTEGER NOT NULL);
-- The database itself refuses a second live or finished attempt for the same project.
CREATE UNIQUE INDEX publish_once ON publish_attempts(project_id) WHERE state NOT IN ('failed', 'cancelled');
