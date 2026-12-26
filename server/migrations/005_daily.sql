-- One row per day with every account number Instagram gave for it, and stories kept after they expire.
CREATE TABLE ig_daily (day TEXT PRIMARY KEY, metrics TEXT NOT NULL, fetched INTEGER NOT NULL);
CREATE TABLE ig_stories (id TEXT PRIMARY KEY, data TEXT NOT NULL, metrics TEXT NOT NULL DEFAULT '{}', at INTEGER NOT NULL);
