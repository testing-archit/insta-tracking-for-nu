-- When a post was first noticed after connecting. 0 means it was already there.
ALTER TABLE ig_media ADD COLUMN seen INTEGER NOT NULL DEFAULT 0;
CREATE TABLE ig_days (day TEXT PRIMARY KEY, followers INTEGER NOT NULL);
CREATE TABLE ig_mentions (id TEXT PRIMARY KEY, kind TEXT NOT NULL, media_id TEXT NOT NULL, comment_id TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, at INTEGER NOT NULL, replied INTEGER NOT NULL DEFAULT 0);
CREATE TABLE ig_threads (person TEXT PRIMARY KEY, username TEXT NOT NULL DEFAULT '', conversation TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '');
CREATE TABLE ig_messages (id TEXT PRIMARY KEY, person TEXT NOT NULL, mine INTEGER NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX ig_messages_person ON ig_messages(person, at);
