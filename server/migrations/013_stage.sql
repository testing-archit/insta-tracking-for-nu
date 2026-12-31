-- Which letters she has opened, and her own timeline of firsts. Neither is a synced record, because only the owner may see them.
CREATE TABLE letters_opened (name TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE firsts (key TEXT PRIMARY KEY, title TEXT NOT NULL, day TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', img TEXT NOT NULL DEFAULT '', state TEXT NOT NULL, updated INTEGER NOT NULL);
