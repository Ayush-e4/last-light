-- The stream's title when last seen live, used to recognise the same cam if its channel
-- restarts it under a new video id.
ALTER TABLE cams ADD COLUMN title TEXT;
