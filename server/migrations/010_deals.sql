-- How often a media kit was opened, by day and link. Only a count: no address, device or anything about who looked.
CREATE TABLE kit_views (day TEXT NOT NULL, link TEXT NOT NULL, kit TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, link, kit));
