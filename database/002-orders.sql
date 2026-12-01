CREATE TABLE IF NOT EXISTS orders (
 id VARCHAR(20) PRIMARY KEY,
 token_hash CHAR(64) NOT NULL,
 status ENUM('new','confirmed','shipped','delivered','cancelled') NOT NULL DEFAULT 'new',
 payment_method ENUM('cod','cashfree','razorpay') NOT NULL,
 payment_status ENUM('awaiting','paid','failed','cod_pending','cod_collected','partially_refunded','refunded') NOT NULL,
 product_id VARCHAR(64) NOT NULL, product_title VARCHAR(180) NOT NULL, unit_label VARCHAR(40) NOT NULL,
 quantity INT NOT NULL, unit_paise BIGINT NOT NULL, gst_rate DECIMAL(5,2) NOT NULL,
 subtotal_paise BIGINT NOT NULL, gst_paise BIGINT NOT NULL, shipping_paise BIGINT NOT NULL, total_paise BIGINT NOT NULL,
 refunded_paise BIGINT NOT NULL DEFAULT 0,
 customer_name VARCHAR(100) NOT NULL, phone CHAR(10) NOT NULL, email VARCHAR(254) NOT NULL,
 address VARCHAR(300) NOT NULL, city VARCHAR(80) NOT NULL, state VARCHAR(60) NOT NULL, pincode CHAR(6) NOT NULL,
 note VARCHAR(500) NOT NULL DEFAULT '', rx_required BOOLEAN NOT NULL DEFAULT FALSE,
 paid_at DATETIME NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 KEY order_status(status,created_at), KEY order_payment(payment_status,created_at), KEY order_phone(phone)
);
CREATE TABLE IF NOT EXISTS order_files (
 order_id VARCHAR(20) PRIMARY KEY, mime VARCHAR(40) NOT NULL, name VARCHAR(120) NOT NULL, bytes MEDIUMBLOB NOT NULL,
 FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS payment_attempts (
 ref VARCHAR(45) PRIMARY KEY, order_id VARCHAR(20) NOT NULL, gateway ENUM('cashfree','razorpay') NOT NULL,
 gateway_id VARCHAR(64) NULL, payment_id VARCHAR(64) NULL, amount_paise BIGINT NOT NULL,
 status ENUM('created','paid','failed') NOT NULL DEFAULT 'created',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 KEY attempt_order(order_id), KEY attempt_gateway_id(gateway_id), KEY attempt_payment(payment_id),
 FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS refunds (
 id VARCHAR(40) PRIMARY KEY, order_id VARCHAR(20) NOT NULL, attempt_ref VARCHAR(45) NULL, amount_paise BIGINT NOT NULL,
 status ENUM('initiated','pending','processed','failed','manual') NOT NULL DEFAULT 'initiated',
 gateway_refund_id VARCHAR(64) NULL, reason VARCHAR(200) NOT NULL, admin_id VARCHAR(64) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 KEY refund_order(order_id), KEY refund_gateway(gateway_refund_id),
 FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS order_events (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(20) NOT NULL, actor VARCHAR(120) NOT NULL, message VARCHAR(400) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY event_order(order_id,id),
 FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
