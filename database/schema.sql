CREATE DATABASE IF NOT EXISTS bida_manager
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bida_manager;

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'VIP-1', 100000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'VIP-1');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'VIP-2', 100000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'VIP-2');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'VIP-3', 100000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'VIP-3');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'VIP-4', 100000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'VIP-4');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'VIP-5', 100000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'VIP-5');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'VIP-6', 100000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'VIP-6');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'A-1', 60000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'A-1');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'A-2', 60000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'A-2');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'A-3', 60000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'A-3');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'A-4', 60000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'A-4');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'A-5', 60000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'A-5');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'B-1', 50000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'B-1');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'B-2', 50000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'B-2');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'B-3', 50000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'B-3');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'B-4', 50000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'B-4');

INSERT INTO billiard_tables (name, hourly_rate, status)
SELECT 'B-5', 50000, 'available'
WHERE NOT EXISTS (SELECT 1 FROM billiard_tables WHERE name = 'B-5');

UPDATE users
SET password_hash = '$2a$10$lv.dHH4m.Ka9GPbAJ.ZQZu6GTIioPt5wW1F8Nep.5UAMQwRKO4p5O'
WHERE username = 'admin';

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role ENUM('admin', 'staff') NOT NULL DEFAULT 'staff',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS billiard_tables (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  hourly_rate DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('available', 'playing', 'maintenance') NOT NULL DEFAULT 'available',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(30),
  note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  stock INT NOT NULL DEFAULT 0,
  unit VARCHAR(50) DEFAULT 'item',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  table_id INT NOT NULL,
  customer_id INT NULL,
  user_id INT NOT NULL,
  start_time DATETIME NOT NULL,
  end_time DATETIME NULL,
  table_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  product_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('open', 'closed') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (table_id) REFERENCES billiard_tables(id),
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS session_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

INSERT INTO products (name, price, stock, unit)
SELECT 'Nước suối', 10000, 100, 'chai'
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Nước suối');

INSERT INTO products (name, price, stock, unit)
SELECT 'Sting', 15000, 100, 'lon'
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Sting');

CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  position VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employee_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  table_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_employee_table (employee_id, table_id),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES billiard_tables(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS salaries (
  employee_id INT PRIMARY KEY,
  base_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  hours_worked DECIMAL(12,2) NOT NULL DEFAULT 0,
  bonus DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  position VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employee_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  table_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_employee_table (employee_id, table_id),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES billiard_tables(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS salaries (
  employee_id INT PRIMARY KEY,
  base_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  hours_worked DECIMAL(12,2) NOT NULL DEFAULT 0,
  bonus DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);
