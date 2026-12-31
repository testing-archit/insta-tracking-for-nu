-- Tasks one person gives another. They are kept apart from the shared records because only the people involved may see them.
CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', for_id TEXT NOT NULL, by_id TEXT NOT NULL, due TEXT NOT NULL DEFAULT '', project_id TEXT NOT NULL DEFAULT '', done INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX tasks_for ON tasks (for_id, done);
CREATE TABLE task_comments (id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE, by_id TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE task_seen (task_id TEXT NOT NULL REFERENCES tasks (id) ON DELETE CASCADE, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (task_id, user_id));
