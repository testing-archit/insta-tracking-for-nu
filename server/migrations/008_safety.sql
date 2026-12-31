-- Two-step sign-in, the list of signed-in devices, the activity log, recently deleted records, and uploads that carry on later.
ALTER TABLE users ADD COLUMN totp TEXT;
ALTER TABLE users ADD COLUMN totp_new TEXT;
ALTER TABLE users ADD COLUMN totp_last INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN recovery TEXT NOT NULL DEFAULT '[]';
ALTER TABLE sessions ADD COLUMN device TEXT NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN started INTEGER;
ALTER TABLE sessions ADD COLUMN seen INTEGER;
CREATE TABLE activity (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, user_id TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', what TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '');
CREATE INDEX activity_at ON activity(at);
CREATE TABLE deleted_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL DEFAULT '');
CREATE TABLE file_copies (id TEXT PRIMARY KEY, how TEXT NOT NULL, at INTEGER NOT NULL);
ALTER TABLE files ADD COLUMN print TEXT NOT NULL DEFAULT '';
ALTER TABLE files ADD COLUMN added_by TEXT NOT NULL DEFAULT '';
