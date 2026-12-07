// Bazadagi kategoriya va mahsulotlarni data/products.sql fayliga saqlaydi.
// Shu faylni loyiha bilan boshqa kompyuterga olib o'tsangiz, u yerda server
// bo'sh bazaga aynan shu mahsulotlarni avtomatik yuklaydi.
//   Ishlatish:  npm run export-data
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { connectionSettings: config, DB_NAME } = require('../db');

(async () => {
  let connection;
  try {
    connection = await mysql.createConnection({ ...config, database: DB_NAME, connectTimeout: 8000 });
    const [categories] = await connection.query('SELECT id, name FROM categories ORDER BY id');
    const [products] = await connection.query('SELECT id, name, description, price, image, category_id FROM products ORDER BY id');
    if (!products.length) throw new Error(`"${DB_NAME}" bazasida mahsulot yo'q.`);

    const v = (value) => connection.escape(value);
    let sql = `-- ${new Date().toISOString().slice(0, 10)} kuni "${DB_NAME}" bazasidan eksport qilingan.\n`;
    sql += '-- Server bu faylni bo\'sh bazaga avtomatik yuklaydi (npm start).\n\n';
    if (categories.length) {
      sql += 'INSERT INTO categories (id, name) VALUES\n'
        + categories.map(c => `  (${v(c.id)}, ${v(c.name)})`).join(',\n')
        + '\nON DUPLICATE KEY UPDATE name = VALUES(name);\n\n';
    }
    sql += 'INSERT INTO products (id, name, description, price, image, category_id) VALUES\n'
      + products.map(p => `  (${[p.id, p.name, p.description, p.price, p.image, p.category_id].map(v).join(', ')})`).join(',\n')
      + '\nON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), price = VALUES(price), image = VALUES(image), category_id = VALUES(category_id);\n';

    const file = path.join(__dirname, '..', 'data', 'products.sql');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, sql);
    console.log(`✔ ${categories.length} ta kategoriya va ${products.length} ta mahsulot saqlandi: data/products.sql`);
  } catch (err) {
    console.error('✖ Eksport qilib bo\'lmadi:', err.code || err.message);
    process.exitCode = 1;
  } finally {
    if (connection) await connection.end();
  }
})();
