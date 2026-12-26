-- Accounts replace the shared passcode, so everyone signs in once more.
CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL CHECK (role IN ('admin', 'member')), access TEXT NOT NULL DEFAULT '[]', owner INTEGER NOT NULL DEFAULT 0,
  pass TEXT, link TEXT UNIQUE, link_until INTEGER, created INTEGER NOT NULL, joined INTEGER, seen INTEGER);
DROP TABLE sessions;
CREATE TABLE sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
DELETE FROM settings WHERE key IN ('passcode', 'invite');
ALTER TABLE push_devices ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
