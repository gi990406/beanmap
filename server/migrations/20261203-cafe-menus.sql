CREATE TABLE IF NOT EXISTS cafe_menus (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cafe_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  price_krw INT UNSIGNED NULL,
  image_mime_type VARCHAR(100) NULL,
  image_content MEDIUMBLOB NULL,
  status ENUM('published', 'hidden', 'inactive') NOT NULL DEFAULT 'published',
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY cafe_menus_public_order (cafe_id, status, sort_order, name),
  CONSTRAINT cafe_menus_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
