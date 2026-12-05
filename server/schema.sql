CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  login_id VARCHAR(64) NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  role ENUM('admin', 'owner', 'customer') NOT NULL DEFAULT 'customer',
  status ENUM('pending', 'active', 'suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY users_email_unique (email),
  UNIQUE KEY users_login_id_unique (login_id),
  KEY users_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS owner_business_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  file_content MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY owner_business_documents_user_unique (user_id),
  CONSTRAINT owner_business_documents_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (token_hash),
  KEY auth_sessions_expiry (expires_at),
  CONSTRAINT auth_sessions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS customer_preferences (
  user_id BIGINT UNSIGNED NOT NULL,
  coffee_tastes JSON NOT NULL,
  cafe_atmospheres JSON NOT NULL,
  completed TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT customer_preferences_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kakao_place_id VARCHAR(64) NOT NULL,
  place_name VARCHAR(180) NOT NULL,
  category VARCHAR(180) NOT NULL DEFAULT '',
  address VARCHAR(500) NOT NULL DEFAULT '',
  road_address VARCHAR(500) NOT NULL DEFAULT '',
  phone VARCHAR(80) NOT NULL DEFAULT '',
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  table_count SMALLINT UNSIGNED NULL,
  crowd_multiplier TINYINT UNSIGNED NOT NULL DEFAULT 2,
  place_url VARCHAR(1000) NOT NULL DEFAULT '',
  intro TEXT NOT NULL,
  opening_hours JSON NULL,
  tags JSON NULL,
  atmosphere_tags JSON NULL,
  status ENUM('pending', 'published', 'hidden') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY cafes_kakao_place_unique (kakao_place_id),
  KEY cafes_status_updated (status, updated_at),
  KEY cafes_name (place_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Customer crowd reports are keyed by the place search ID so they also work
-- for cafes that have not been claimed or published in BEANMAP.
CREATE TABLE IF NOT EXISTS crowd_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kakao_place_id VARCHAR(64) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  crowd_level ENUM('calm', 'moderate', 'busy') NOT NULL,
  location_verified_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY crowd_reports_user_place_unique (user_id, kakao_place_id),
  KEY crowd_reports_place_time (kakao_place_id, created_at),
  CONSTRAINT crowd_reports_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafe_memberships (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cafe_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role ENUM('owner', 'manager') NOT NULL DEFAULT 'owner',
  status ENUM('pending', 'active', 'rejected') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NOT NULL DEFAULT '',
  reviewed_by BIGINT UNSIGNED NULL,
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY cafe_memberships_cafe_user_unique (cafe_id, user_id),
  KEY cafe_memberships_user_status (user_id, status),
  KEY cafe_memberships_status_requested (status, requested_at),
  CONSTRAINT cafe_memberships_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE,
  CONSTRAINT cafe_memberships_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT cafe_memberships_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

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

CREATE TABLE IF NOT EXISTS cafe_profile_changes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cafe_id BIGINT UNSIGNED NOT NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  intro TEXT NOT NULL,
  opening_hours JSON NULL,
  tags JSON NULL,
  atmosphere_tags JSON NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NOT NULL DEFAULT '',
  reviewed_by BIGINT UNSIGNED NULL,
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY cafe_profile_changes_pending (cafe_id, status, id),
  KEY cafe_profile_changes_requester (requested_by, requested_at),
  CONSTRAINT cafe_profile_changes_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE,
  CONSTRAINT cafe_profile_changes_requester_fk FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT cafe_profile_changes_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafe_images (
  cafe_id BIGINT UNSIGNED NOT NULL,
  image_position TINYINT UNSIGNED NOT NULL,
  image_mime_type VARCHAR(100) NOT NULL,
  image_content MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (cafe_id, image_position),
  CONSTRAINT cafe_images_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafe_banner_ads (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cafe_id BIGINT UNSIGNED NOT NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  image_mime_type VARCHAR(100) NOT NULL,
  image_width SMALLINT UNSIGNED NOT NULL,
  image_height SMALLINT UNSIGNED NOT NULL,
  image_content MEDIUMBLOB NOT NULL,
  status ENUM('pending', 'approved', 'rejected', 'inactive') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NOT NULL DEFAULT '',
  reviewed_by BIGINT UNSIGNED NULL,
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY cafe_banner_ads_review_queue (status, requested_at),
  KEY cafe_banner_ads_cafe_status (cafe_id, status, id),
  KEY cafe_banner_ads_requester (requested_by, requested_at),
  CONSTRAINT cafe_banner_ads_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE,
  CONSTRAINT cafe_banner_ads_requester_fk FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT cafe_banner_ads_reviewer_fk FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS customer_reviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  target_type ENUM('cafe', 'bean', 'menu') NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  target_name VARCHAR(180) NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  content VARCHAR(1000) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY customer_reviews_user_target_unique (user_id, target_type, target_id),
  KEY customer_reviews_target_latest (target_type, target_id, created_at, id),
  CONSTRAINT customer_reviews_rating_check CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT customer_reviews_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafe_profile_change_images (
  profile_change_id BIGINT UNSIGNED NOT NULL,
  image_position TINYINT UNSIGNED NOT NULL,
  image_mime_type VARCHAR(100) NOT NULL,
  image_content MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (profile_change_id, image_position),
  CONSTRAINT cafe_profile_change_images_change_fk FOREIGN KEY (profile_change_id) REFERENCES cafe_profile_changes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS beans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_user_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(180) NOT NULL,
  product_type ENUM('beans', 'cold_brew') NOT NULL DEFAULT 'beans',
  roaster VARCHAR(180) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  aroma VARCHAR(500) NOT NULL DEFAULT '',
  flavor VARCHAR(500) NOT NULL DEFAULT '',
  notes TEXT NOT NULL,
  origin VARCHAR(180) NOT NULL DEFAULT '',
  process VARCHAR(120) NOT NULL DEFAULT '',
  roast_profile VARCHAR(120) NOT NULL DEFAULT '',
  weight_grams INT UNSIGNED NULL,
  volume_ml INT UNSIGNED NULL,
  price_krw INT UNSIGNED NULL,
  image_url VARCHAR(1000) NOT NULL DEFAULT '',
  status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY beans_owner_status (owner_user_id, status),
  KEY beans_name (name),
  CONSTRAINT beans_owner_fk FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafe_beans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cafe_id BIGINT UNSIGNED NOT NULL,
  bean_id BIGINT UNSIGNED NOT NULL,
  status ENUM('pending', 'active', 'inactive') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY cafe_beans_pair_unique (cafe_id, bean_id),
  KEY cafe_beans_bean_status (bean_id, status),
  CONSTRAINT cafe_beans_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE CASCADE,
  CONSTRAINT cafe_beans_bean_fk FOREIGN KEY (bean_id) REFERENCES beans (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafe_reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_user_id BIGINT UNSIGNED NOT NULL,
  cafe_id BIGINT UNSIGNED NOT NULL,
  pickup_at DATETIME NOT NULL,
  customer_note VARCHAR(1000) NOT NULL DEFAULT '',
  owner_note VARCHAR(1000) NOT NULL DEFAULT '',
  total_krw INT UNSIGNED NOT NULL,
  status ENUM('requested', 'accepted', 'declined', 'ready', 'completed', 'cancelled') NOT NULL DEFAULT 'requested',
  payment_status ENUM('not_configured', 'pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'not_configured',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY cafe_reservations_customer_created (customer_user_id, created_at),
  KEY cafe_reservations_cafe_status (cafe_id, status, pickup_at),
  CONSTRAINT cafe_reservations_customer_fk FOREIGN KEY (customer_user_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT cafe_reservations_cafe_fk FOREIGN KEY (cafe_id) REFERENCES cafes (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS cafe_reservation_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  product_type ENUM('beans', 'cold_brew') NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  package_amount INT UNSIGNED NULL,
  package_unit ENUM('g', 'ml') NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  unit_price_krw INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY cafe_reservation_items_product (product_id),
  CONSTRAINT cafe_reservation_items_reservation_fk FOREIGN KEY (reservation_id) REFERENCES cafe_reservations (id) ON DELETE CASCADE,
  CONSTRAINT cafe_reservation_items_product_fk FOREIGN KEY (product_id) REFERENCES beans (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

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
