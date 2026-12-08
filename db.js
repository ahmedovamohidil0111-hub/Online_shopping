require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2');
const mysqlPromise = require('mysql2/promise');

const config = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || ''
};
const DB_NAME = (process.env.DB_NAME || 'online_store').replace(/`/g, '');
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');
const DATA_FILE = path.join(__dirname, 'data', 'products.sql');

// Loyihaning eski versiyasidagi inglizcha namuna mahsulotlar. Bazada faqat shular bo'lsa
// (va ularga buyurtma berilmagan bo'lsa), ular yangi namuna yoki data/products.sql bilan almashtiriladi.
const LEGACY_SAMPLE_CATEGORIES = ['Fashion', 'Electronics', 'Accessories', 'Gadgets'];
const LEGACY_SAMPLE_IMAGES = {
  'Classic Sneakers': 'sneakers', 'Denim Jacket': 'denim-jacket', 'Cotton T-Shirt': 'tshirt', 'Smart Watch': 'smart-watch',
  'Wireless Earbuds': 'earbuds', 'Bluetooth Speaker': 'speaker', 'Leather Wallet': 'wallet', Sunglasses: 'sunglasses',
  'Travel Backpack': 'backpack', 'Power Bank 20000mAh': 'power-bank', 'Gaming Headset': 'headset', 'Mechanical Keyboard': 'keyboard'
};
const LEGACY_SAMPLE_PRODUCTS = Object.keys(LEGACY_SAMPLE_IMAGES);

// Eski bazalarga yetishmayotgan ustunlarni qo'shish (CREATE TABLE IF NOT EXISTS mavjud jadvalni o'zgartirmaydi).
// [jadval, ustun, ta'rif, ustun qo'shilgandan keyin bir marta bajariladigan so'rov]
const COLUMN_MIGRATIONS = [
  ['products', 'old_price', 'DECIMAL(10,2) DEFAULT NULL'],
  ['products', 'stock', 'INT NOT NULL DEFAULT 100'],
  ['products', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1'],
  ['products', 'updated_at', 'TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP'],
  ['products', 'specs', 'TEXT NULL'],
  ['users', 'phone', 'VARCHAR(30) DEFAULT NULL'],
  ['users', 'role', "VARCHAR(20) NOT NULL DEFAULT 'customer'"],
  ['orders', 'subtotal', 'DECIMAL(10,2) NOT NULL DEFAULT 0', 'UPDATE orders SET subtotal = total_price'],
  ['orders', 'discount', 'DECIMAL(10,2) NOT NULL DEFAULT 0'],
  ['orders', 'delivery_fee', 'DECIMAL(10,2) NOT NULL DEFAULT 0'],
  ['orders', 'promo_code', 'VARCHAR(30) DEFAULT NULL'],
  ['orders', 'full_name', 'VARCHAR(100) DEFAULT NULL'],
  ['orders', 'phone', 'VARCHAR(30) DEFAULT NULL'],
  ['orders', 'city', 'VARCHAR(80) DEFAULT NULL'],
  ['orders', 'address', 'VARCHAR(255) DEFAULT NULL'],
  ['orders', 'delivery_method', "VARCHAR(20) NOT NULL DEFAULT 'courier'"],
  ['orders', 'payment_method', "VARCHAR(20) NOT NULL DEFAULT 'cash'"],
  ['orders', 'note', 'VARCHAR(500) DEFAULT NULL'],
  ['orders', 'updated_at', 'TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP']
];

const db = mysql.createPool({
  ...config,
  database: DB_NAME,
  charset: 'utf8mb4',
  decimalNumbers: true, // DECIMAL ustunlar (narxlar) satr emas, son bo'lib keladi
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

// schema.sql dagi "-- @nom-boshlanishi ... -- @nom-oxiri" bo'limlari
function section(sql, name) {
  const match = sql.match(new RegExp(`-- @${name}-boshlanishi([\\s\\S]*?)-- @${name}-oxiri`));
  return match ? match[1] : '';
}
function withoutSections(sql) {
  return sql.replace(/-- @(\w+)-boshlanishi[\s\S]*?-- @\1-oxiri/g, '');
}
// Namuna bo'limidagi mahsulot nomlari: "(1, 'Nomi', ..." qatorlaridan olinadi
function sampleProductNames(seedSql) {
  const productsPart = seedSql.split(/INSERT IGNORE INTO products/i)[1] || '';
  return [...productsPart.matchAll(/^\s*\(\s*\d+\s*,\s*'([^']+)'/gm)].map((m) => m[1]);
}

// Bo'limdagi INSERT qatorlarining id lari: "(8, 'Poyabzal')" → 8
function sectionIds(sectionSql, table) {
  const part = (sectionSql.split(new RegExp(`INSERT IGNORE INTO ${table}`, 'i'))[1] || '').split(/INSERT IGNORE INTO/i)[0];
  return [...part.matchAll(/^\s*\(\s*(\d+)\s*,/gm)].map((m) => Number(m[1]));
}

async function scalar(connection, sql, params) {
  const [rows] = await connection.query(sql, params);
  return Number(Object.values(rows[0])[0]);
}

async function runMigrations(connection) {
  for (const [table, column, definition, afterAdd] of COLUMN_MIGRATIONS) {
    const exists = await scalar(connection,
      'SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [DB_NAME, table, column]);
    if (exists) continue;
    await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    if (afterAdd) await connection.query(afterAdd);
    console.log(`✔ Baza yangilandi: ${table}.${column} ustuni qo‘shildi.`);
  }
  // Juda eski namuna mahsulotlar rasmsiz (yoki SVG bilan) yaratilgan bo'lsa, fotosurat biriktiriladi.
  for (const [name, file] of Object.entries(LEGACY_SAMPLE_IMAGES)) {
    await connection.query(
      "UPDATE products SET image = ? WHERE name = ? AND (image IS NULL OR image = '' OR image LIKE '/images/products/%.svg')",
      [`/images/products/${file}.jpg`, name]);
  }
}

async function seedData(connection, schemaSql) {
  const seedSql = section(schemaSql, 'namuna');
  const extraSql = section(schemaSql, 'katalog2'); // kengaytirilgan katalog (yangi bo'limlar)
  const hasDataFile = fs.existsSync(DATA_FILE);
  const loadProducts = async () => {
    await connection.query(hasDataFile ? fs.readFileSync(DATA_FILE, 'utf8') : seedSql);
    if (!hasDataFile && extraSql.trim()) await connection.query(extraSql);
    console.log(hasDataFile ? '✔ data/products.sql dagi mahsulotlar bazaga yuklandi.' : '✔ Namuna mahsulotlar bazaga yuklandi.');
  };

  const total = await scalar(connection, 'SELECT COUNT(*) FROM products');
  if (total === 0) {
    await loadProducts();
  } else {
    // Bazada faqat namuna mahsulotlar bo'lsa, ularni almashtirish mumkin.
    // data/products.sql bo'lmasa — faqat eski (inglizcha) namunalar yangisiga almashtiriladi.
    const replaceable = hasDataFile
      ? [...LEGACY_SAMPLE_PRODUCTS, ...sampleProductNames(seedSql), ...sampleProductNames(extraSql)]
      : LEGACY_SAMPLE_PRODUCTS;
    const samples = await scalar(connection, 'SELECT COUNT(*) FROM products WHERE name IN (?)', [replaceable]);
    if (samples === total) {
      const ordered = await scalar(connection,
        'SELECT COUNT(*) FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE p.name IN (?)', [replaceable]);
      if (ordered > 0) {
        if (hasDataFile) {
          console.warn(`⚠  "${DB_NAME}" bazasida namuna mahsulotlarga buyurtmalar bor, shuning uchun data/products.sql yuklanmadi.`);
          console.warn('   Yangi bo‘sh baza uchun .env faylida DB_NAME ni o‘zgartiring (masalan DB_NAME=online_store2).');
        }
      } else {
        await connection.query('DELETE FROM products WHERE name IN (?)', [replaceable]);
        await connection.query(
          'DELETE FROM categories WHERE name IN (?) AND id NOT IN (SELECT category_id FROM products WHERE category_id IS NOT NULL)',
          [LEGACY_SAMPLE_CATEGORIES]);
        await loadProducts();
      }
    }
  }

  // Eski bazada faqat namuna mahsulotlar bo'lsa — kengaytirilgan katalog qo'shiladi.
  // Haqiqiy (o'zingiz qo'shgan) mahsulot yoki shu id lar band bo'lsa, hech narsa o'zgarmaydi.
  if (!hasDataFile && extraSql.trim()) {
    const extraNames = sampleProductNames(extraSql);
    const present = await scalar(connection, 'SELECT COUNT(*) FROM products WHERE name IN (?)', [extraNames]);
    const own = await scalar(connection, 'SELECT COUNT(*) FROM products WHERE name NOT IN (?)', [sampleProductNames(seedSql)]);
    const busy = await scalar(connection,
      'SELECT (SELECT COUNT(*) FROM categories WHERE id IN (?)) + (SELECT COUNT(*) FROM products WHERE id IN (?))',
      [sectionIds(extraSql, 'categories'), sectionIds(extraSql, 'products')]);
    if (present === 0 && own === 0 && busy === 0) {
      await connection.query(extraSql);
      console.log(`✔ Katalog kengaytirildi: ${sectionIds(extraSql, 'categories').length} ta yangi bo‘lim, ${extraNames.length} ta mahsulot.`);
    }
  }

  // Namuna mahsulotlar xususiyatlari (faqat id + nomi mos va xususiyati bo'sh bo'lsa yoziladi — har safar xavfsiz).
  const specsSql = section(schemaSql, 'xususiyatlar');
  if (specsSql.trim()) await connection.query(specsSql);

  if (await scalar(connection, 'SELECT COUNT(*) FROM promo_codes') === 0) {
    await connection.query(section(schemaSql, 'promo'));
  }
}

// Bazani (agar yo'q bo'lsa) yaratadi, jadvallarni tayyorlaydi, eski bazani yangilaydi
// va kerak bo'lsa namuna ma'lumotlarni yuklaydi. Har ishga tushganda xavfsiz.
async function initDatabase() {
  // mysql2/promise ulanishni kutadi: parol noto'g'ri yoki MySQL o'chiq bo'lsa darhol xato qaytaradi.
  const connection = await mysqlPromise.createConnection({ ...config, multipleStatements: true, connectTimeout: 8000, charset: 'utf8mb4' });
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.changeUser({ database: DB_NAME });
    const schemaSql = fs.readFileSync(SCHEMA_FILE, 'utf8')
      .split('\n')
      .filter((line) => !/^\s*(CREATE DATABASE|USE)\b/i.test(line))
      .join('\n');
    await connection.query(withoutSections(schemaSql));
    await runMigrations(connection);
    await seedData(connection, schemaSql);
  } finally {
    await connection.end();
  }
}

module.exports = db;
module.exports.initDatabase = initDatabase;
module.exports.DB_NAME = DB_NAME;
module.exports.connectionSettings = config;
module.exports.sampleProductNames = () => {
  const sql = fs.readFileSync(SCHEMA_FILE, 'utf8');
  return [...sampleProductNames(section(sql, 'namuna')), ...sampleProductNames(section(sql, 'katalog2'))];
};
