SET @beanmap_column_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cafes' AND COLUMN_NAME = 'table_count'
);
SET @beanmap_sql = IF(@beanmap_column_exists = 0,
  'ALTER TABLE cafes ADD COLUMN table_count SMALLINT UNSIGNED NULL AFTER longitude',
  'SELECT 1'
);
PREPARE beanmap_migration_stmt FROM @beanmap_sql;
EXECUTE beanmap_migration_stmt;
DEALLOCATE PREPARE beanmap_migration_stmt;

SET @beanmap_column_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cafes' AND COLUMN_NAME = 'crowd_multiplier'
);
SET @beanmap_sql = IF(@beanmap_column_exists = 0,
  'ALTER TABLE cafes ADD COLUMN crowd_multiplier TINYINT UNSIGNED NOT NULL DEFAULT 2 AFTER table_count',
  'SELECT 1'
);
PREPARE beanmap_migration_stmt FROM @beanmap_sql;
EXECUTE beanmap_migration_stmt;
DEALLOCATE PREPARE beanmap_migration_stmt;

SET @beanmap_column_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'crowd_reports' AND COLUMN_NAME = 'location_verified_at'
);
SET @beanmap_sql = IF(@beanmap_column_exists = 0,
  'ALTER TABLE crowd_reports ADD COLUMN location_verified_at DATETIME(3) NULL AFTER crowd_level',
  'SELECT 1'
);
PREPARE beanmap_migration_stmt FROM @beanmap_sql;
EXECUTE beanmap_migration_stmt;
DEALLOCATE PREPARE beanmap_migration_stmt;
