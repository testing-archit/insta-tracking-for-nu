-- How a new post's numbers grow through its first four days, one row each time the usual check brings them in.
CREATE TABLE ig_pace (media_id TEXT NOT NULL, at INTEGER NOT NULL, hours REAL NOT NULL, metrics TEXT NOT NULL, PRIMARY KEY (media_id, at));
