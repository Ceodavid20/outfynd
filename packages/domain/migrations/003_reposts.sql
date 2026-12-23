CREATE UNIQUE INDEX IF NOT EXISTS one_active_repost_per_creator
ON looks(json_extract(data, '$.postedById'), json_extract(data, '$.originalId'))
WHERE json_extract(data, '$.originalId') IS NOT NULL AND status IN ('published', 'review');
