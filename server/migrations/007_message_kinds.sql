-- What a message is when it isn't text, and the emoji someone put on it. Clearing "updated" has every conversation read once more.
ALTER TABLE ig_messages ADD COLUMN kind TEXT NOT NULL DEFAULT '';
ALTER TABLE ig_messages ADD COLUMN reaction TEXT NOT NULL DEFAULT '';
UPDATE ig_threads SET updated = '';
