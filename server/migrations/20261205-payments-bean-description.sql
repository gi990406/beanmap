CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_reference VARCHAR(120) NOT NULL,
  customer_user_id BIGINT UNSIGNED NULL,
  provider VARCHAR(80) NOT NULL,
  provider_transaction_id VARCHAR(180) NOT NULL,
  amount_krw INT UNSIGNED NOT NULL,
  status ENUM('pending', 'approved', 'cancelled', 'refund_requested', 'refunded', 'failed') NOT NULL,
  admin_note VARCHAR(1000) NOT NULL DEFAULT '',
  provider_payload JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY payments_provider_transaction_unique (provider, provider_transaction_id),
  KEY payments_status_created (status, created_at),
  KEY payments_order_reference (order_reference),
  CONSTRAINT payments_customer_fk FOREIGN KEY (customer_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

SET @beanmap_column_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'beans' AND COLUMN_NAME = 'description'
);
SET @beanmap_sql = IF(@beanmap_column_exists = 0,
  'ALTER TABLE beans ADD COLUMN description TEXT NULL AFTER roaster',
  'SELECT 1'
);
PREPARE beanmap_migration_stmt FROM @beanmap_sql;
EXECUTE beanmap_migration_stmt;
DEALLOCATE PREPARE beanmap_migration_stmt;

UPDATE beans SET description = '' WHERE description IS NULL;

SET @beanmap_description_type = (
  SELECT DATA_TYPE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'beans' AND COLUMN_NAME = 'description'
);
SET @beanmap_description_nullable = (
  SELECT IS_NULLABLE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'beans' AND COLUMN_NAME = 'description'
);
SET @beanmap_sql = IF(@beanmap_description_type <> 'text' OR @beanmap_description_nullable <> 'NO',
  'ALTER TABLE beans MODIFY COLUMN description TEXT NOT NULL',
  'SELECT 1'
);
PREPARE beanmap_migration_stmt FROM @beanmap_sql;
EXECUTE beanmap_migration_stmt;
DEALLOCATE PREPARE beanmap_migration_stmt;
