-- Posts held back while posting is paused, and the first comment that follows a post.
ALTER TABLE publish_attempts ADD COLUMN held INTEGER NOT NULL DEFAULT 0;
ALTER TABLE publish_attempts ADD COLUMN comment_state TEXT NOT NULL DEFAULT '';
ALTER TABLE publish_attempts ADD COLUMN comment_error TEXT NOT NULL DEFAULT '';
