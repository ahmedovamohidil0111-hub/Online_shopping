require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2');

const config = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || ''
};
const DB_NAME = process.env.DB_NAME || 'online_store';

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
  const connection = await mysql.createConnection({ ...config, multipleStatements: true }).promise();
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.changeUser({ database: DB_NAME });
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
      .split('\n')
      .filter(line => !/^\s*(CREATE DATABASE|USE)\b/i.test(line))
      .join('\n');
    await connection.query(schema);
  } finally {
    await connection.end();
  }
}

module.exports = db;
module.exports.initDatabase = initDatabase;
module.exports.DB_NAME = DB_NAME;
