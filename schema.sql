-- SHOPIFY online do'kon uchun MySQL sxemasi.
-- Server (npm start) bu faylni avtomatik bajaradi, lekin uni MySQL Workbench
-- yoki terminal orqali qo'lda ham ishga tushirish mumkin:
--   mysql -u root -p < schema.sql

CREATE DATABASE IF NOT EXISTS online_store CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE online_store;

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL,
  image VARCHAR(500) DEFAULT NULL,
  category_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  total_price DECIMAL(10,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- @namuna-boshlanishi
-- Namuna ma'lumotlar (INSERT IGNORE: qayta ishga tushirilganda takrorlanmaydi).
-- data/products.sql mavjud bo'lsa, server bu qismni o'tkazib, o'sha fayldagi mahsulotlarni yuklaydi.
INSERT IGNORE INTO categories (id, name) VALUES
  (1, 'Fashion'),
  (2, 'Electronics'),
  (3, 'Accessories'),
  (4, 'Gadgets');

INSERT IGNORE INTO products (id, name, description, price, image, category_id) VALUES
  (1,  'Classic Sneakers',    'Kundalik kiyish uchun qulay va yengil krossovka.',        49.99, '/images/products/sneakers.jpg', 1),
  (2,  'Denim Jacket',        'Zamonaviy bichimdagi klassik jinsi kurtka.',              59.90, '/images/products/denim-jacket.jpg', 1),
  (3,  'Cotton T-Shirt',      '100% paxtadan tikilgan oddiy futbolka.',                  14.50, '/images/products/tshirt.jpg', 1),
  (4,  'Smart Watch',         'Yurak urishi, qadamlar va bildirishnomalarni kuzatadi.',  89.00, '/images/products/smart-watch.jpg', 2),
  (5,  'Wireless Earbuds',    'Shovqinni kamaytiruvchi simsiz quloqchinlar.',            39.99, '/images/products/earbuds.jpg', 2),
  (6,  'Bluetooth Speaker',   'Suvga chidamli, 12 soat ishlaydigan ixcham karnay.',      34.00, '/images/products/speaker.jpg', 2),
  (7,  'Leather Wallet',      'Tabiiy charmdan tayyorlangan hamyon.',                    24.90, '/images/products/wallet.jpg', 3),
  (8,  'Sunglasses',          'UV400 himoyali zamonaviy quyosh ko‘zoynagi.',             19.99, '/images/products/sunglasses.jpg', 3),
  (9,  'Travel Backpack',     'Noutbuk bo‘limi bor keng va mustahkam ryukzak.',          45.00, '/images/products/backpack.jpg', 3),
  (10, 'Power Bank 20000mAh', 'Ikki qurilmani bir vaqtda tez quvvatlaydi.',              29.99, '/images/products/power-bank.jpg', 4),
  (11, 'Gaming Headset',      'Yumshoq yostiqchali, surround ovozli o‘yin quloqchini.',           54.90, '/images/products/headset.jpg', 4),
  (12, 'Mechanical Keyboard', 'RGB yoritgichli mexanik klaviatura.',                     69.00, '/images/products/keyboard.jpg', 4);

-- Avval rasmsiz (yoki SVG rasm bilan) yaratilgan namuna mahsulotlarga fotosurat biriktirish
UPDATE products SET image = '/images/products/sneakers.jpg' WHERE id = 1 AND name = 'Classic Sneakers' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/denim-jacket.jpg' WHERE id = 2 AND name = 'Denim Jacket' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/tshirt.jpg' WHERE id = 3 AND name = 'Cotton T-Shirt' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/smart-watch.jpg' WHERE id = 4 AND name = 'Smart Watch' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/earbuds.jpg' WHERE id = 5 AND name = 'Wireless Earbuds' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/speaker.jpg' WHERE id = 6 AND name = 'Bluetooth Speaker' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/wallet.jpg' WHERE id = 7 AND name = 'Leather Wallet' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/sunglasses.jpg' WHERE id = 8 AND name = 'Sunglasses' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/backpack.jpg' WHERE id = 9 AND name = 'Travel Backpack' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/power-bank.jpg' WHERE id = 10 AND name = 'Power Bank 20000mAh' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/headset.jpg' WHERE id = 11 AND name = 'Gaming Headset' AND (image IS NULL OR image LIKE '/images/products/%.svg');
UPDATE products SET image = '/images/products/keyboard.jpg' WHERE id = 12 AND name = 'Mechanical Keyboard' AND (image IS NULL OR image LIKE '/images/products/%.svg');

-- Quloqchin tavsifini rasmga moslash
UPDATE products SET description = 'Yumshoq yostiqchali, surround ovozli o‘yin quloqchini.' WHERE id = 11 AND name = 'Gaming Headset' AND description = 'Mikrofonli, surround ovozli o‘yin quloqchini.';
-- @namuna-oxiri
