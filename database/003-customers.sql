-- Also applied automatically at server start (src/lib/schema.ts, same version name).
CREATE TABLE IF NOT EXISTS customers (
 id VARCHAR(64) PRIMARY KEY, name VARCHAR(100) NOT NULL, email VARCHAR(254) NOT NULL UNIQUE,
 phone CHAR(10) NOT NULL, password_hash VARCHAR(300) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS customer_sessions (
 token_hash CHAR(64) PRIMARY KEY, customer_id VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL,
 KEY customer_session_expiry(expires_at),
 FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS customer_orders (
 order_id VARCHAR(20) PRIMARY KEY, customer_id VARCHAR(64) NOT NULL, KEY customer_order(customer_id),
 FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
 FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS password_resets (
 token_hash CHAR(64) PRIMARY KEY, customer_id VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL,
 used BOOLEAN NOT NULL DEFAULT FALSE, KEY reset_customer(customer_id),
 FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
);
