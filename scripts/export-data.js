// Bazadagi kategoriya va mahsulotlarni data/products.sql fayliga saqlaydi.
// Shu faylni loyiha bilan boshqa kompyuterga olib o'tsangiz, u yerda server
// bo'sh bazaga aynan shu mahsulotlarni avtomatik yuklaydi.
//   Ishlatish:  npm run export-data
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const db = require('../db');

const { connectionSettings: config, DB_NAME } = db;
// Eski bazalarda ayrim ustunlar bo'lmasligi mumkin — faqat mavjudlari eksport qilinadi.
const PRODUCT_COLUMNS = ['id', 'name', 'description', 'price', 'old_price', 'stock', 'image', 'category_id', 'is_active'];

(async () => {
  let connection;
  try {
    connection = await mysql.createConnection({ ...config, database: DB_NAME, connectTimeout: 8000, charset: 'utf8mb4' });
    const [categories] = await connection.query('SELECT id, name FROM categories ORDER BY id');
    const [products] = await connection.query('SELECT * FROM products ORDER BY id');
    if (!products.length) throw new Error(`"${DB_NAME}" bazasida mahsulot yo'q.`);
    const columns = PRODUCT_COLUMNS.filter((column) => column in products[0]);

    const v = (value) => connection.escape(value);
    let sql = `-- ${new Date().toISOString().slice(0, 10)} kuni "${DB_NAME}" bazasidan eksport qilingan.\n`;
    sql += '-- Server bu faylni bo\'sh bazaga avtomatik yuklaydi (npm start).\n\n';
    if (categories.length) {
      sql += 'INSERT INTO categories (id, name) VALUES\n'
        + categories.map((c) => `  (${v(c.id)}, ${v(c.name)})`).join(',\n')
        + '\nON DUPLICATE KEY UPDATE name = VALUES(name);\n\n';
    }
    sql += `INSERT INTO products (${columns.join(', ')}) VALUES\n`
      + products.map((p) => `  (${columns.map((column) => v(p[column])).join(', ')})`).join(',\n')
      + `\nON DUPLICATE KEY UPDATE ${columns.filter((column) => column !== 'id').map((column) => `${column} = VALUES(${column})`).join(', ')};\n`;

    const file = path.join(__dirname, '..', 'data', 'products.sql');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, sql);
    console.log(`✔ ${categories.length} ta kategoriya va ${products.length} ta mahsulot saqlandi: data/products.sql`);
  } catch (err) {
    console.error('✖ Eksport qilib bo\'lmadi:', err.code || err.message);
    process.exitCode = 1;
  } finally {
    if (connection) await connection.end();
    db.end();
  }
})();
