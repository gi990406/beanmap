ALTER TABLE cafes
  ADD COLUMN table_count SMALLINT UNSIGNED NULL AFTER longitude,
  ADD COLUMN crowd_multiplier TINYINT UNSIGNED NOT NULL DEFAULT 2 AFTER table_count;

ALTER TABLE crowd_reports
  ADD COLUMN location_verified_at DATETIME(3) NULL AFTER crowd_level;
