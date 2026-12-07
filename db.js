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
const DB_NAME = process.env.DB_NAME || 'online_store';
// schema.sql dagi namuna ma'lumotlar (data/products.sql bo'lsa, ular haqiqiy mahsulotlarga almashtiriladi)
const SAMPLE_CATEGORIES = ['Fashion', 'Electronics', 'Accessories', 'Gadgets'];
const SAMPLE_PRODUCTS = ['Classic Sneakers', 'Denim Jacket', 'Cotton T-Shirt', 'Smart Watch', 'Wireless Earbuds', 'Bluetooth Speaker',
  'Leather Wallet', 'Sunglasses', 'Travel Backpack', 'Power Bank 20000mAh', 'Gaming Headset', 'Mechanical Keyboard'];

const db = mysql.createPool({
  ...config,
  database: DB_NAME,
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

// Bazani (agar yo'q bo'lsa) yaratadi va schema.sql dagi jadvallar hamda namuna
// ma'lumotlarni yuklaydi. Har ishga tushganda xavfsiz: IF NOT EXISTS / INSERT IGNORE.
async function initDatabase() {
  // mysql2/promise ulanishni kutadi: parol noto'g'ri yoki MySQL o'chiq bo'lsa darhol xato qaytaradi.
  const connection = await mysqlPromise.createConnection({ ...config, multipleStatements: true, connectTimeout: 8000 });
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.changeUser({ database: DB_NAME });
    let schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
      .split('\n')
      .filter(line => !/^\s*(CREATE DATABASE|USE)\b/i.test(line))
      .join('\n');
    // `npm run export-data` bilan saqlangan haqiqiy mahsulotlar bo'lsa, namuna o'rniga ular yuklanadi.
    const dataFile = path.join(__dirname, 'data', 'products.sql');
    if (fs.existsSync(dataFile)) {
      schema = schema.replace(/-- @namuna-boshlanishi[\s\S]*-- @namuna-oxiri/, '');
      const [[{ count }]] = await connection.query('SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = ? AND table_name = ?', [DB_NAME, 'products']);
      const isNew = Number(count) === 0;
      await connection.query(schema);
      const [[{ total }]] = await connection.query('SELECT COUNT(*) AS total FROM products');
      const [[{ samples }]] = await connection.query('SELECT COUNT(*) AS samples FROM products WHERE name IN (?)', [SAMPLE_PRODUCTS]);
      // Mahsulotlar faqat bo'sh (yoki faqat namuna mahsulotlari bor) bazaga yuklanadi:
      // haqiqiy ma'lumotlar ustidan hech qachon yozilmaydi.
      if (isNew || Number(total) === 0 || Number(total) === Number(samples)) {
        const [[{ ordered }]] = await connection.query('SELECT COUNT(*) AS ordered FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE p.name IN (?)', [SAMPLE_PRODUCTS]);
        if (Number(ordered) > 0) {
          console.warn(`⚠  "${DB_NAME}" bazasida namuna mahsulotlarga buyurtmalar bor, shuning uchun data/products.sql yuklanmadi.`);
          console.warn('   Yangi bo‘sh baza uchun .env faylida DB_NAME ni o‘zgartiring (masalan DB_NAME=online_store2).');
        } else {
          await connection.query('DELETE FROM products WHERE name IN (?)', [SAMPLE_PRODUCTS]);
          await connection.query('DELETE FROM categories WHERE name IN (?) AND id NOT IN (SELECT category_id FROM products WHERE category_id IS NOT NULL)', [SAMPLE_CATEGORIES]);
          await connection.query(fs.readFileSync(dataFile, 'utf8'));
          console.log('✔ data/products.sql dagi mahsulotlar bazaga yuklandi.');
        }
      }
    } else {
      await connection.query(schema);
    }
  } finally {
    await connection.end();
  }
}

module.exports = db;
module.exports.initDatabase = initDatabase;
module.exports.DB_NAME = DB_NAME;
module.exports.connectionSettings = config;
