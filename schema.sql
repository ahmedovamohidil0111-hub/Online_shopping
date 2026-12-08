-- SHOPIFY online do'kon uchun MySQL / MariaDB sxemasi.
-- Server (npm start) bu faylni avtomatik bajaradi: jadvallarni yaratadi, eski bazaga
-- yetishmayotgan ustunlarni qo'shadi va baza bo'sh bo'lsagina namuna ma'lumotlarni yuklaydi.
-- Qo'lda ishga tushirish ham mumkin:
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
  old_price DECIMAL(10,2) DEFAULT NULL,
  stock INT NOT NULL DEFAULT 100,
  image VARCHAR(500) DEFAULT NULL,
  category_id INT DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  specs TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(30) DEFAULT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
  total_price DECIMAL(10,2) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  promo_code VARCHAR(30) DEFAULT NULL,
  full_name VARCHAR(100) DEFAULT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  city VARCHAR(80) DEFAULT NULL,
  address VARCHAR(255) DEFAULT NULL,
  delivery_method VARCHAR(20) NOT NULL DEFAULT 'courier',
  payment_method VARCHAR(20) NOT NULL DEFAULT 'cash',
  note VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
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

-- Sevimli mahsulotlar (yurakcha)
CREATE TABLE IF NOT EXISTS favorites (
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_favorites_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Mahsulot sharhlari va baholari (har bir foydalanuvchi bitta mahsulotga bitta sharh)
CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  user_id INT NOT NULL,
  rating TINYINT NOT NULL,
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reviews_product_user (product_id, user_id),
  CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- "Aloqa" formasidan kelgan xabarlar
CREATE TABLE IF NOT EXISTS contact_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Yangiliklarga obuna bo'lganlar
CREATE TABLE IF NOT EXISTS subscribers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(150) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Promokodlar (foiz chegirma)
CREATE TABLE IF NOT EXISTS promo_codes (
  code VARCHAR(30) PRIMARY KEY,
  percent INT NOT NULL,
  min_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  expires_at DATETIME DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Xaridorning saqlangan manzillari (buyurtma berishda tanlanadi)
CREATE TABLE IF NOT EXISTS addresses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  label VARCHAR(40) DEFAULT NULL,
  full_name VARCHAR(100) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  city VARCHAR(80) NOT NULL,
  address VARCHAR(255) NOT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_addresses_user (user_id),
  CONSTRAINT fk_addresses_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Qidiruv so'rovlari statistikasi ("Ko'p qidirilganlar" uchun, foydalanuvchiga bog'lanmagan)
CREATE TABLE IF NOT EXISTS search_queries (
  query VARCHAR(80) PRIMARY KEY,
  display VARCHAR(80) NOT NULL,
  hits INT NOT NULL DEFAULT 1,
  results INT NOT NULL DEFAULT 0,
  last_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- @namuna-boshlanishi
-- Namuna kategoriya va mahsulotlar. Server ularni faqat products jadvali bo'sh bo'lganda yuklaydi
-- (data/products.sql bo'lsa, uning o'rniga o'sha fayldagi haqiqiy mahsulotlar yuklanadi).
-- Narxlar USD da (.env dagi BASE_CURRENCY=USD).
INSERT IGNORE INTO categories (id, name) VALUES
  (1, 'Kiyim-kechak'),
  (2, 'Elektronika'),
  (3, 'Aksessuarlar'),
  (4, 'Gadjetlar'),
  (5, 'Go‘zallik'),
  (6, 'Uy uchun'),
  (7, 'Sport');

INSERT IGNORE INTO products (id, name, description, price, old_price, stock, image, category_id) VALUES
  (1,  'Klassik krossovka',        'Kundalik kiyish uchun yengil va qulay krossovka. Nafas oluvchi to‘r mato, yumshoq taglik.', 49.99, 64.99, 24, '/images/products/sneakers.jpg', 1),
  (2,  'Jinsi kurtka',             'Zamonaviy bichimdagi klassik jinsi kurtka. Bahor va kuz uchun ideal.',                   59.90, NULL,  15, '/images/products/denim-jacket.jpg', 1),
  (3,  'Paxta futbolka',           '100% paxtadan tikilgan oddiy va yumshoq futbolka. Yuvilganda shaklini yo‘qotmaydi.',     14.50, NULL,  80, '/images/products/tshirt.jpg', 1),
  (4,  'Oversize xudi',            'Issiq ichki qatlamli, keng bichimdagi xudi. Unisex.',                                    34.90, 42.00, 30, '/images/products/hoodie.jpg', 1),
  (5,  'Slim jinsi shim',          'Cho‘ziluvchan matodan tikilgan, tor bichimli jinsi shim.',                               39.00, NULL,  40, '/images/products/jeans.jpg', 1),
  (6,  'Yozgi ko‘ylak',            'Yengil, havo o‘tkazuvchan matodan yozgi ko‘ylak.',                                       44.90, 54.90,  4, '/images/products/dress.jpg', 1),
  (7,  'Beysbolka',                'Sozlanadigan tasmali paxta beysbolka.',                                                  12.99, NULL,  60, '/images/products/cap.jpg', 1),
  (8,  'Aqlli soat',               'Yurak urishi, qadamlar, uyqu va bildirishnomalarni kuzatadi. 7 kungacha quvvat.',        89.00, 109.00, 18, '/images/products/smart-watch.jpg', 2),
  (9,  'Simsiz quloqchinlar',      'Shovqinni kamaytiruvchi TWS quloqchinlar, 30 soatgacha ishlaydi.',                       39.99, 49.99, 35, '/images/products/earbuds.jpg', 2),
  (10, 'Bluetooth karnay',         'Suvga chidamli, 12 soat ishlaydigan ixcham karnay.',                                     34.00, NULL,  22, '/images/products/speaker.jpg', 2),
  (11, 'Smartfon Pro 128 GB',      '6.5" AMOLED ekran, 50 MP kamera, 5000 mAh batareya.',                                   299.00, 349.00, 9, '/images/products/phone.jpg', 2),
  (12, 'Noutbuk 15.6"',            'Intel Core i5, 16 GB RAM, 512 GB SSD. O‘qish va ish uchun.',                            749.00, NULL,   6, '/images/products/laptop.jpg', 2),
  (13, 'Planshet 10.9"',           'Yorqin ekranli planshet: o‘qish, video va chizish uchun.',                             259.00, 289.00, 11, '/images/products/tablet.jpg', 2),
  (14, 'Raqamli fotoapparat',      '24 MP sensor, 4K video, almashtiriladigan obyektiv.',                                   489.00, NULL,   3, '/images/products/camera.jpg', 2),
  (15, 'Charm hamyon',             'Tabiiy charmdan tayyorlangan ixcham hamyon.',                                            24.90, NULL,  45, '/images/products/wallet.jpg', 3),
  (16, 'Quyosh ko‘zoynagi',        'UV400 himoyali zamonaviy quyosh ko‘zoynagi.',                                            19.99, 27.99, 50, '/images/products/sunglasses.jpg', 3),
  (17, 'Sayohat ryukzagi',         'Noutbuk bo‘limi bor keng va mustahkam ryukzak, suv o‘tkazmaydi.',                        45.00, NULL,  20, '/images/products/backpack.jpg', 3),
  (18, 'Power bank 20000 mAh',     'Ikki qurilmani bir vaqtda tez quvvatlaydi (PD 22.5 W).',                                 29.99, NULL,  55, '/images/products/power-bank.jpg', 4),
  (19, 'O‘yin quloqchini',         'Yumshoq yostiqchali, surround ovozli o‘yin quloqchini.',                                 54.90, 64.90, 14, '/images/products/headset.jpg', 4),
  (20, 'Mexanik klaviatura',       'RGB yoritgichli mexanik klaviatura, almashtiriladigan tugmalar.',                        69.00, NULL,  12, '/images/products/keyboard.jpg', 4),
  (21, 'Simsiz sichqoncha',        'Jim bosiladigan tugmalar, 12 oy ishlaydigan batareya.',                                  19.90, NULL,  70, '/images/products/mouse.jpg', 4),
  (22, 'Atir — Eau de Parfum',     'Gulli-yog‘ochli, uzoq saqlanadigan xushbo‘y atir, 50 ml.',                               59.00, 72.00, 16, '/images/products/perfume.jpg', 5),
  (23, 'Namlovchi yuz kremi',      'Gialuron kislotali, kunlik namlovchi krem, 50 ml.',                                      17.50, NULL,  40, '/images/products/cream.jpg', 5),
  (24, 'Mat lab bo‘yog‘i',         'Uzoq turadigan, labni quritmaydigan mat pomada.',                                        11.90, NULL,  65, '/images/products/lipstick.jpg', 5),
  (25, 'Hajm beruvchi tush',       'Kipriklarga hajm va uzunlik beradi, suvga chidamli.',                                     9.90, 12.90, 58, '/images/products/mascara.jpg', 5),
  (26, 'Tabiiy shampun',           'Sulfatsiz, barcha soch turlari uchun shampun, 400 ml.',                                   8.50, NULL,  90, '/images/products/shampoo.jpg', 5),
  (27, 'Stol chirog‘i',            'Yorug‘ligi sozlanadigan LED stol chirog‘i, ko‘zni charchatmaydi.',                       27.00, NULL,  26, '/images/products/lamp.jpg', 6),
  (28, 'Yumshoq yostiq',           'Gipoallergen to‘ldirgichli dekorativ yostiq.',                                           15.90, NULL,  38, '/images/products/pillow.jpg', 6),
  (29, 'Keramik krujka',           'Qo‘lda bo‘yalgan keramik krujka, 350 ml.',                                                7.50, NULL, 100, '/images/products/mug.jpg', 6),
  (30, 'Xushbo‘y sham',            'Soya mumidan tayyorlangan, 40 soat yonadigan xushbo‘y sham.',                             9.90, NULL,  44, '/images/products/candle.jpg', 6),
  (31, 'Uy o‘simligi',             'Parvarishi oson, havoni tozalovchi uy o‘simligi (tuvagi bilan).',                        18.00, NULL,   0, '/images/products/plant.jpg', 6),
  (32, 'Yoga gilamchasi',          'Sirpanmaydigan, 6 mm qalinlikdagi yoga gilamchasi.',                                     22.00, 29.00, 33, '/images/products/yoga-mat.jpg', 7),
  (33, 'Gantel to‘plami 2×5 kg',   'Rezina qoplamali gantellar — uyda mashq qilish uchun.',                                   45.00, NULL,  10, '/images/products/dumbbell.jpg', 7),
  (34, 'Futbol to‘pi',             'Rasmiy o‘lchamdagi (5) mustahkam futbol to‘pi.',                                         19.90, NULL,  48, '/images/products/football.jpg', 7),
  (35, 'Basketbol to‘pi',          'Zal va ko‘cha uchun 7-o‘lchamli basketbol to‘pi.',                                       24.90, NULL,  27, '/images/products/basketball.jpg', 7),
  (36, 'Sport butilkasi',          'BPA’siz, 750 ml, issiq-sovuqni saqlaydigan butilka.',                                    11.90, 15.90, 75, '/images/products/bottle.jpg', 7),
  (37, 'Sport kepkasi',            'Yengil yozgi sport kepkasi, terni tez quritadi.',                                               9.90, NULL,  52, '/images/products/cap.jpg', 7);
-- @namuna-oxiri

-- @katalog2-boshlanishi
-- Kengaytirilgan katalog: 8 ta yangi bo'lim va 33 ta mahsulot (narxlar USD da).
-- Yangi bazaga namuna bilan birga yuklanadi. Eski bazada faqat namuna mahsulotlar bo'lsa,
-- server ularni o'zi qo'shib qo'yadi (haqiqiy mahsulotlar bor bazaga tegilmaydi).
INSERT IGNORE INTO categories (id, name) VALUES
  (8, 'Poyabzal'),
  (9, 'Bolalar uchun'),
  (10, 'Maishiy texnika'),
  (11, 'Oshxona'),
  (12, 'Kitob va kanselyariya'),
  (13, 'Uy hayvonlari'),
  (14, 'Soat va zargarlik'),
  (15, 'Sayohat');

INSERT IGNORE INTO products (id, name, description, price, old_price, stock, image, category_id) VALUES
  (38, 'Charm tufli',               'Tabiiy charmdan klassik tufli. Ofis va tantanali kunlar uchun.',                          69.00, 85.00,  14, '/images/products/shoes-leather.jpg', 8),
  (39, 'Qishki etik',               'Ichi mo‘ynali, suv o‘tkazmaydigan qishki etik. Sovuqda ham oyoqni issiq saqlaydi.',       79.90, NULL,   12, '/images/products/winter-boots.jpg', 8),
  (40, 'Yugurish krossovkasi',      'Amortizatsiyali yengil taglik va nafas oluvchi mato. Yugurish va mashg‘ulotlar uchun.',     59.90, 74.90,  26, '/images/products/running-shoes.jpg', 8),
  (41, 'Yozgi shippak',             'Yumshoq taglikli, yengil va qulay yozgi shippak.',                                          15.90, NULL,   60, '/images/products/sandals.jpg', 8),
  (42, 'Konstruktor to‘plami',      '1000 dan ortiq rangli detal. Tasavvur va mayda motorikani rivojlantiradi. 6+ yosh.',        34.90, 44.90,  30, '/images/products/blocks-toy.jpg', 9),
  (43, 'Yumshoq ayiqcha',           'Gipoallergen to‘ldirgichli yumshoq ayiqcha, 40 sm.',                                       16.90, NULL,   45, '/images/products/teddy-bear.jpg', 9),
  (44, 'Bolalar velosipedi 16"',    'Yordamchi g‘ildiraklari bor, 4–7 yoshli bolalar uchun mustahkam velosiped.',               119.00, 139.00,  7, '/images/products/kids-bike.jpg', 9),
  (45, 'Yog‘och piramida',          'Ekologik toza yog‘ochdan rangli piramida o‘yinchoq. 1+ yosh.',                               9.90, NULL,   55, '/images/products/wooden-toys.jpg', 9),
  (46, 'Elektr choynak 1.7 L',      'Tez qaynatadi (2200 Vt), qaynagach o‘zi o‘chadi. Zanglamaydigan ichki qism.',                32.00, 39.00,  28, '/images/products/kettle.jpg', 10),
  (47, 'Blender',                   'Smuzi, sharbat va sous uchun 1000 Vt quvvatli blender, 1.5 L idish.',                        49.00, NULL,   19, '/images/products/blender.jpg', 10),
  (48, 'Robot changyutgich',        'Uyni o‘zi tozalaydi: aqlli navigatsiya, 120 daqiqa ishlaydi, telefondan boshqariladi.',     219.00, 259.00,  8, '/images/products/robot-vacuum.jpg', 10),
  (49, 'Kofe mashinasi',            'Espresso va kapuchino: 15 bar bosim, sut ko‘pirtirgich.',                                   179.00, NULL,    6, '/images/products/coffee-machine.jpg', 10),
  (50, 'Soch quritgich (fen)',      'Ionlash funksiyali 1800 Vt soch quritgich, 3 xil harorat rejimi.',                           29.90, 36.90,  34, '/images/products/hair-dryer.jpg', 10),
  (51, 'Yopishmaydigan tova 28 sm', 'Granit qoplamali tova, barcha turdagi plitalarga mos.',                                      24.90, NULL,   40, '/images/products/frying-pan.jpg', 11),
  (52, 'Oshxona pichoqlari to‘plami', 'Zanglamaydigan po‘latdan 5 ta pichoq va qayrog‘ich.',                                      39.90, 49.90,  22, '/images/products/knife-set.jpg', 11),
  (53, 'Choy to‘plami',             'Sopol choynak va 4 ta piyola. Sovg‘a uchun ajoyib tanlov.',                                  27.50, NULL,   18, '/images/products/tea-set.jpg', 11),
  (54, 'Elektron oshxona tarozisi', '5 kg gacha o‘lchaydi, 1 g aniqlik, idish og‘irligini ayirish funksiyasi.',                     14.90, NULL,   50, '/images/products/kitchen-scale.jpg', 11),
  (55, 'Kundalik daftar A5',        'Qattiq muqovali, 192 varaqli chiziqli daftar.',                                               7.90, NULL,  120, '/images/products/notebook.jpg', 12),
  (56, 'Rangli qalamlar 36 ta',     'Yorqin, oson charxlanadigan rangli qalamlar to‘plami.',                                       8.90, 11.90,  85, '/images/products/pencils.jpg', 12),
  (57, 'Badiiy kitoblar to‘plami',  'O‘zbek mumtoz adabiyotidan 5 ta tanlangan asar, qattiq muqovada.',                           29.00, NULL,   25, '/images/products/books.jpg', 12),
  (58, 'Avtoruchka',                'Metall korpusli klassik avtoruchka, sovg‘a qutisi bilan.',                                   18.50, NULL,   36, '/images/products/fountain-pen.jpg', 12),
  (59, 'Mushuk uchun yotoq',        'Yumshoq, yuviladigan yotoq — mushuk va kichik itlar uchun.',                                21.90, 26.90,  20, '/images/products/cat-bed.jpg', 13),
  (60, 'It uchun o‘yinchoq',        'Chaynashga chidamli, xavfsiz materialdan tayyorlangan o‘yinchoq.',                            6.90, NULL,   70, '/images/products/dog-toy.jpg', 13),
  (61, 'Yem idishi',                'Zanglamaydigan po‘latdan, sirpanmaydigan tagli yem idishi.',                                  8.50, NULL,   64, '/images/products/pet-bowl.jpg', 13),
  (62, 'It bo‘yinbog‘i va tasmasi', 'Mustahkam neylon tasma (1.5 m) va sozlanadigan bo‘yinbog‘.',                                 12.90, NULL,   42, '/images/products/dog-leash.jpg', 13),
  (63, 'Klassik qo‘l soati',        'Charm tasmali, zanglamaydigan po‘lat korpusli kvars soat.',                                   79.00, 99.00,  15, '/images/products/wrist-watch.jpg', 14),
  (64, 'Kumush bilaguzuk',          '925 probali kumushdan nozik bilaguzuk.',                                                      34.90, NULL,   23, '/images/products/bracelet.jpg', 14),
  (65, 'Bezakli marjon',            'Toshlar bilan bezatilgan marjon, sovg‘a qutisi bilan.',                                       45.00, 55.00,   9, '/images/products/necklace.jpg', 14),
  (66, 'Nafis sirg‘alar',           'Tosh bezakli nafis sirg‘alar, kundalik va bayramona libos uchun.',                            24.90, NULL,   31, '/images/products/earrings.jpg', 14),
  (67, 'Chamadon 24"',              'Polikarbonat korpus, 4 ta aylanuvchi g‘ildirak, kodli qulf.',                                 89.00, 109.00, 11, '/images/products/suitcase.jpg', 15),
  (68, 'Sayohat yostig‘i',          'Bo‘yin uchun xotira ko‘pikli yostiq. Samolyot va avtobusda qulay.',                           13.90, NULL,   48, '/images/products/neck-pillow.jpg', 15),
  (69, 'Termos 1 L',                'Issiqni 24 soat, sovuqni 36 soatgacha saqlaydi.',                                             19.90, 24.90,  37, '/images/products/thermos.jpg', 15),
  (70, 'Turistik chodir',           '3 kishilik, suv o‘tkazmaydigan chodir, 5 daqiqada o‘rnatiladi.',                              99.00, NULL,    5, '/images/products/tent.jpg', 15);
-- @katalog2-oxiri

-- @xususiyatlar-boshlanishi
-- Namuna mahsulotlarning xususiyatlari (JSON). Faqat id va nomi mos kelgan, xususiyati bo'sh mahsulotga yoziladi.
UPDATE products SET specs = '{"Material":"To‘r mato, sintetik charm","Taglik":"Yengil EVA","O‘lchamlar":"36–45","Rang":"Oq, ko‘p rangli"}' WHERE id = 1 AND name = 'Klassik krossovka' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"100% paxta (denim)","O‘lchamlar":"S–XXL","Rang":"Ko‘k","Mavsum":"Bahor, kuz"}' WHERE id = 2 AND name = 'Jinsi kurtka' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"100% paxta","Zichlik":"180 g/m²","O‘lchamlar":"XS–XXL","Rang":"Oq"}' WHERE id = 3 AND name = 'Paxta futbolka' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"80% paxta, 20% poliester","Ichki qatlam":"Issiq flis","O‘lchamlar":"S–XXL","Bichim":"Oversize, unisex"}' WHERE id = 4 AND name = 'Oversize xudi' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"98% paxta, 2% elastan","Bichim":"Slim","O‘lchamlar":"28–36","Rang":"To‘q ko‘k"}' WHERE id = 5 AND name = 'Slim jinsi shim' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Viskoza","O‘lchamlar":"XS–L","Rang":"Qizil","Mavsum":"Yoz"}' WHERE id = 6 AND name = 'Yozgi ko‘ylak' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Paxta","O‘lcham":"Sozlanadigan (54–60 sm)","Rang":"Oq"}' WHERE id = 7 AND name = 'Beysbolka' AND specs IS NULL;
UPDATE products SET specs = '{"Ekran":"1,4 dyuym AMOLED","Batareya":"7 kungacha","Himoya":"IP68, suv o‘tkazmaydi","Funksiyalar":"Puls, qadamlar, uyqu, bildirishnomalar"}' WHERE id = 8 AND name = 'Aqlli soat' AND specs IS NULL;
UPDATE products SET specs = '{"Ulanish":"Bluetooth 5.3","Ishlash vaqti":"6 soat (g‘ilof bilan 24 soat)","Shovqinni pasaytirish":"Bor","Zaryadlash":"USB-C"}' WHERE id = 9 AND name = 'Simsiz quloqchinlar' AND specs IS NULL;
UPDATE products SET specs = '{"Quvvat":"10 Vt","Ulanish":"Bluetooth 5.0","Ishlash vaqti":"12 soat","Himoya":"IPX5, suv sachrashidan"}' WHERE id = 10 AND name = 'Bluetooth karnay' AND specs IS NULL;
UPDATE products SET specs = '{"Ekran":"6,5 dyuym AMOLED","Xotira":"128 GB","Operativ xotira":"8 GB","Kamera":"50 MP","Batareya":"5000 mAh"}' WHERE id = 11 AND name = 'Smartfon Pro 128 GB' AND specs IS NULL;
UPDATE products SET specs = '{"Ekran":"15,6 dyuym, Full HD","Protsessor":"8 yadroli","Operativ xotira":"16 GB","Xotira":"512 GB SSD","Og‘irligi":"1,7 kg"}' WHERE id = 12 AND name = 'Noutbuk 15.6"' AND specs IS NULL;
UPDATE products SET specs = '{"Ekran":"10,9 dyuym","Xotira":"64 GB","Batareya":"7600 mAh","Ulanish":"Wi‑Fi"}' WHERE id = 13 AND name = 'Planshet 10.9"' AND specs IS NULL;
UPDATE products SET specs = '{"Matritsa":"24 MP","Video":"4K","Ekran":"3 dyuym, buriladigan","Ulanish":"Wi‑Fi, Bluetooth"}' WHERE id = 14 AND name = 'Raqamli fotoapparat' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Tabiiy charm","Bo‘limlar":"6 ta karta, 2 ta pul uchun","Rang":"Jigarrang"}' WHERE id = 15 AND name = 'Charm hamyon' AND specs IS NULL;
UPDATE products SET specs = '{"Himoya":"UV400","Ramka":"Metall","Linza":"Polarizatsiyalangan"}' WHERE id = 16 AND name = 'Quyosh ko‘zoynagi' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"30 litr","Material":"Suv o‘tkazmaydigan neylon","Noutbuk bo‘limi":"15,6 dyuymgacha"}' WHERE id = 17 AND name = 'Sayohat ryukzagi' AND specs IS NULL;
UPDATE products SET specs = '{"Sig‘imi":"20000 mAh","Chiqishlar":"USB-C, 2 × USB-A","Tez zaryadlash":"22,5 Vt","Og‘irligi":"350 g"}' WHERE id = 18 AND name = 'Power bank 20000 mAh' AND specs IS NULL;
UPDATE products SET specs = '{"Ulanish":"Simli: 3,5 mm va USB","Mikrofon":"Buriladigan, shovqin filtri","Ovoz":"Virtual 7.1","Yoritish":"RGB"}' WHERE id = 19 AND name = 'O‘yin quloqchini' AND specs IS NULL;
UPDATE products SET specs = '{"Kalitlar":"Mexanik, qizil","Tugmalar soni":"87 (TKL)","Yoritish":"RGB","Ulanish":"USB-C"}' WHERE id = 20 AND name = 'Mexanik klaviatura' AND specs IS NULL;
UPDATE products SET specs = '{"Ulanish":"2,4 GHz va Bluetooth","Sezgirlik":"4000 DPI gacha","Batareya":"AA, 12 oygacha"}' WHERE id = 21 AND name = 'Simsiz sichqoncha' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"50 ml","Turi":"Eau de Parfum","Notalar":"Gulli-yog‘ochli"}' WHERE id = 22 AND name = 'Atir — Eau de Parfum' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"50 ml","Teri turi":"Barcha turlar","Tarkibi":"Gialuron kislota"}' WHERE id = 23 AND name = 'Namlovchi yuz kremi' AND specs IS NULL;
UPDATE products SET specs = '{"Turi":"Mat","Rang":"Qizil-pushti","Chidamlilik":"8 soatgacha"}' WHERE id = 24 AND name = 'Mat lab bo‘yog‘i' AND specs IS NULL;
UPDATE products SET specs = '{"Effekt":"Hajm va uzunlik","Rang":"Qora","Suvga chidamli":"Ha"}' WHERE id = 25 AND name = 'Hajm beruvchi tush' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"400 ml","Soch turi":"Barcha turlar","Tarkibi":"O‘simlik ekstraktlari, sulfatsiz"}' WHERE id = 26 AND name = 'Tabiiy shampun' AND specs IS NULL;
UPDATE products SET specs = '{"Yorug‘lik":"LED, 3 rejim","Quvvat":"8 Vt","Balandligi":"45 sm"}' WHERE id = 27 AND name = 'Stol chirog‘i' AND specs IS NULL;
UPDATE products SET specs = '{"O‘lchami":"50 × 70 sm","To‘ldirgich":"Gipoallergen tola","G‘ilof":"Paxta"}' WHERE id = 28 AND name = 'Yumshoq yostiq' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"350 ml","Material":"Keramika","Mikroto‘lqinli pech":"Mos keladi"}' WHERE id = 29 AND name = 'Keramik krujka' AND specs IS NULL;
UPDATE products SET specs = '{"Yonish vaqti":"40 soat","Hidi":"Vanil","Material":"Soya mumi"}' WHERE id = 30 AND name = 'Xushbo‘y sham' AND specs IS NULL;
UPDATE products SET specs = '{"Turi":"Sukkulent","Balandligi":"20 sm","Parvarish":"Oson, haftasiga 1 marta sug‘orish"}' WHERE id = 31 AND name = 'Uy o‘simligi' AND specs IS NULL;
UPDATE products SET specs = '{"O‘lchami":"183 × 61 sm","Qalinligi":"6 mm","Material":"TPE, sirpanmaydi"}' WHERE id = 32 AND name = 'Yoga gilamchasi' AND specs IS NULL;
UPDATE products SET specs = '{"Og‘irligi":"2 × 5 kg","Material":"Rezina qoplama","Dastasi":"Sirpanmaydigan"}' WHERE id = 33 AND name = 'Gantel to‘plami 2×5 kg' AND specs IS NULL;
UPDATE products SET specs = '{"O‘lchami":"5","Material":"PU","Turi":"Maydon va zal uchun"}' WHERE id = 34 AND name = 'Futbol to‘pi' AND specs IS NULL;
UPDATE products SET specs = '{"O‘lchami":"7","Material":"Kompozit charm","Turi":"Ichki va tashqi maydon"}' WHERE id = 35 AND name = 'Basketbol to‘pi' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"750 ml","Material":"Tritan, BPA-siz","Qopqog‘i":"Bir tugmada ochiladi"}' WHERE id = 36 AND name = 'Sport butilkasi' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Nafas oluvchi poliester","O‘lcham":"Sozlanadigan","Rang":"Qora"}' WHERE id = 37 AND name = 'Sport kepkasi' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Tabiiy charm","Taglik":"Rezina","O‘lchamlar":"39–45","Rang":"To‘q ko‘k"}' WHERE id = 38 AND name = 'Charm tufli' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Nubuk charm","Ichki qatlam":"Sun’iy mo‘yna","Himoya":"Suv o‘tkazmaydi","O‘lchamlar":"38–46"}' WHERE id = 39 AND name = 'Qishki etik' AND specs IS NULL;
UPDATE products SET specs = '{"Taglik":"Amortizatsiyali EVA","Ustki qism":"To‘r mato","Og‘irligi":"260 g","O‘lchamlar":"36–45"}' WHERE id = 40 AND name = 'Yugurish krossovkasi' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Tekstil, EVA","O‘lchamlar":"36–44","Mavsum":"Yoz"}' WHERE id = 41 AND name = 'Yozgi shippak' AND specs IS NULL;
UPDATE products SET specs = '{"Detallar soni":"1000+","Yosh":"6+","Material":"Xavfsiz ABS plastik"}' WHERE id = 42 AND name = 'Konstruktor to‘plami' AND specs IS NULL;
UPDATE products SET specs = '{"Balandligi":"40 sm","To‘ldirgich":"Gipoallergen tola","Yosh":"0+"}' WHERE id = 43 AND name = 'Yumshoq ayiqcha' AND specs IS NULL;
UPDATE products SET specs = '{"G‘ildirak":"16 dyuym","Yosh":"4–7","Tormoz":"Oldi va orqa","Qo‘shimcha":"Yordamchi g‘ildiraklar"}' WHERE id = 44 AND name = 'Bolalar velosipedi 16"' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Yog‘och","Halqalar":"7 ta","Yosh":"1+"}' WHERE id = 45 AND name = 'Yog‘och piramida' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"1,7 L","Quvvat":"2200 Vt","Material":"Zanglamaydigan po‘lat","Himoya":"Avtomatik o‘chish"}' WHERE id = 46 AND name = 'Elektr choynak 1.7 L' AND specs IS NULL;
UPDATE products SET specs = '{"Quvvat":"1000 Vt","Idish":"1,5 L, shisha","Tezliklar":"5 ta + impuls"}' WHERE id = 47 AND name = 'Blender' AND specs IS NULL;
UPDATE products SET specs = '{"Ishlash vaqti":"120 daqiqa","Boshqaruv":"Ilova va pult","Changdon":"0,5 L","Rejimlar":"Quruq va nam tozalash"}' WHERE id = 48 AND name = 'Robot changyutgich' AND specs IS NULL;
UPDATE products SET specs = '{"Bosim":"15 bar","Suv idishi":"1,2 L","Funksiyalar":"Espresso, kapuchino, sut ko‘pirtirish"}' WHERE id = 49 AND name = 'Kofe mashinasi' AND specs IS NULL;
UPDATE products SET specs = '{"Quvvat":"1800 Vt","Rejimlar":"3 harorat, 2 tezlik","Ionlash":"Bor"}' WHERE id = 50 AND name = 'Soch quritgich (fen)' AND specs IS NULL;
UPDATE products SET specs = '{"Diametri":"28 sm","Qoplama":"Granit, yopishmaydi","Plitalar":"Gaz, elektr, induksion"}' WHERE id = 51 AND name = 'Yopishmaydigan tova 28 sm' AND specs IS NULL;
UPDATE products SET specs = '{"Soni":"5 ta pichoq + qayrog‘ich","Material":"Zanglamaydigan po‘lat","Dastasi":"Sirpanmaydigan"}' WHERE id = 52 AND name = 'Oshxona pichoqlari to‘plami' AND specs IS NULL;
UPDATE products SET specs = '{"Tarkibi":"Choynak va 4 ta piyola","Material":"Sopol","Choynak hajmi":"0,8 L"}' WHERE id = 53 AND name = 'Choy to‘plami' AND specs IS NULL;
UPDATE products SET specs = '{"Chegara":"5 kg","Aniqlik":"1 g","Quvvat":"2 × AAA batareya"}' WHERE id = 54 AND name = 'Elektron oshxona tarozisi' AND specs IS NULL;
UPDATE products SET specs = '{"Format":"A5","Varaqlar":"192","Muqova":"Qattiq","Sahifa":"Chiziqli"}' WHERE id = 55 AND name = 'Kundalik daftar A5' AND specs IS NULL;
UPDATE products SET specs = '{"Soni":"36 rang","Turi":"Yog‘och, oltiburchak","Yosh":"3+"}' WHERE id = 56 AND name = 'Rangli qalamlar 36 ta' AND specs IS NULL;
UPDATE products SET specs = '{"Kitoblar soni":"5","Muqova":"Qattiq","Til":"O‘zbek (lotin)"}' WHERE id = 57 AND name = 'Badiiy kitoblar to‘plami' AND specs IS NULL;
UPDATE products SET specs = '{"Korpus":"Metall","Siyoh":"Ko‘k, almashtiriladigan","Qadoq":"Sovg‘a qutisi"}' WHERE id = 58 AND name = 'Avtoruchka' AND specs IS NULL;
UPDATE products SET specs = '{"O‘lchami":"50 × 40 sm","Material":"Yumshoq plyush","Parvarish":"Kir yuvish mashinasida yuviladi"}' WHERE id = 59 AND name = 'Mushuk uchun yotoq' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Tabiiy kauchuk","O‘lchami":"O‘rta zotlar uchun"}' WHERE id = 60 AND name = 'It uchun o‘yinchoq' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"0,7 L","Material":"Zanglamaydigan po‘lat","Tagi":"Sirpanmaydigan rezina"}' WHERE id = 61 AND name = 'Yem idishi' AND specs IS NULL;
UPDATE products SET specs = '{"Tasma uzunligi":"1,5 m","Bo‘yinbog‘":"30–50 sm, sozlanadi","Material":"Neylon"}' WHERE id = 62 AND name = 'It bo‘yinbog‘i va tasmasi' AND specs IS NULL;
UPDATE products SET specs = '{"Mexanizm":"Kvars","Korpus":"Zanglamaydigan po‘lat, 42 mm","Tasma":"Tabiiy charm","Suvga chidamlilik":"3 ATM"}' WHERE id = 63 AND name = 'Klassik qo‘l soati' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Kumush, 925 proba","Uzunligi":"18 sm + 3 sm sozlanadi"}' WHERE id = 64 AND name = 'Kumush bilaguzuk' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Zargarlik qotishmasi","Bezak":"Sun’iy toshlar","Uzunligi":"45 sm"}' WHERE id = 65 AND name = 'Bezakli marjon' AND specs IS NULL;
UPDATE products SET specs = '{"Material":"Kumush rangli qotishma","Bezak":"Kristall","Mahkamlash":"Ilmoqli"}' WHERE id = 66 AND name = 'Nafis sirg‘alar' AND specs IS NULL;
UPDATE products SET specs = '{"O‘lchami":"24 dyuym (65 L)","Korpus":"Polikarbonat","G‘ildiraklar":"4 ta, 360°","Qulf":"Kodli"}' WHERE id = 67 AND name = 'Chamadon 24"' AND specs IS NULL;
UPDATE products SET specs = '{"To‘ldirgich":"Xotira ko‘pigi","G‘ilof":"Yuviladigan","Qo‘shimcha":"Ko‘z bog‘ich va quloq tiqinlari"}' WHERE id = 68 AND name = 'Sayohat yostig‘i' AND specs IS NULL;
UPDATE products SET specs = '{"Hajmi":"1 L","Issiqlik":"24 soat","Sovuqlik":"36 soat","Material":"Zanglamaydigan po‘lat"}' WHERE id = 69 AND name = 'Termos 1 L' AND specs IS NULL;
UPDATE products SET specs = '{"Sig‘imi":"3 kishi","Suv o‘tkazmaslik":"3000 mm","Og‘irligi":"2,6 kg","O‘rnatish":"5 daqiqa"}' WHERE id = 70 AND name = 'Turistik chodir' AND specs IS NULL;
-- @xususiyatlar-oxiri

-- @promo-boshlanishi
-- Namuna promokodlar (promo_codes jadvali bo'sh bo'lsagina yuklanadi).
INSERT IGNORE INTO promo_codes (code, percent, min_total) VALUES
  ('YANGI10', 10, 0),
  ('TALABA15', 15, 30);
-- @promo-oxiri
