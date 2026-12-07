require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const app = express();
const crypto = require('crypto');
// 5000-port macOS'da AirPlay tomonidan band bo'ladi, shuning uchun 3000 ishlatiladi.
const PORT = Number(process.env.PORT || 3000);
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  // .env bo'lmasa server to'xtab qolmasligi uchun vaqtinchalik kalit yaratiladi.
  // (Server qayta ishga tushganda foydalanuvchilar qaytadan kirishi kerak bo'ladi.)
  JWT_SECRET = crypto.randomBytes(48).toString('hex');
  console.warn('⚠  .env faylida JWT_SECRET topilmadi — vaqtinchalik kalit ishlatilmoqda. .env.example dan nusxa oling.');
}

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}
function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  try {
    if (!token) throw new Error('missing token');
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Davom etish uchun tizimga kiring.' });
  }
}

app.get('/api/health', asyncRoute(async (_req, res) => {
  await db.promise().query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
}));
app.get('/api/products', asyncRoute(async (_req, res) => {
  const [rows] = await db.promise().query(
    `SELECT p.id, p.name, p.description, p.price, p.image, p.category_id,
            c.name AS category_name
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
      ORDER BY p.id DESC`
  );
  res.json(rows);
}));
app.get('/api/categories', asyncRoute(async (_req, res) => {
  const [rows] = await db.promise().query('SELECT id, name FROM categories ORDER BY name');
  res.json(rows);
}));

app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const fullName = String(req.body.fullName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (fullName.length < 2 || fullName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Ism, email yoki parol talablarga mos emas. Parol kamida 8 belgidan iborat bo‘lsin.' });
  }
  const hash = await bcrypt.hash(password, 12);
  const [result] = await db.promise().query('INSERT INTO users (full_name, email, password) VALUES (?, ?, ?)', [fullName, email, hash]);
  const user = { id: result.insertId, full_name: fullName, email };
  res.status(201).json({ user, token: jwt.sign({ id: user.id, email }, JWT_SECRET, { expiresIn: '7d' }) });
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const [rows] = await db.promise().query('SELECT id, full_name, email, password FROM users WHERE email = ? LIMIT 1', [email]);
  const userRow = rows[0];
  if (!userRow) return res.status(401).json({ error: 'Email yoki parol noto‘g‘ri.' });
  let valid = false;
  if (/^\$2[aby]\$/.test(userRow.password)) valid = await bcrypt.compare(password, userRow.password);
  else if (userRow.password === password) {
    valid = true;
    const hash = await bcrypt.hash(password, 12);
    await db.promise().query('UPDATE users SET password = ? WHERE id = ?', [hash, userRow.id]);
  }
  if (!valid) return res.status(401).json({ error: 'Email yoki parol noto‘g‘ri.' });
  const user = { id: userRow.id, full_name: userRow.full_name, email: userRow.email };
  res.json({ user, token: jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' }) });
}));
app.get('/api/auth/me', requireAuth, asyncRoute(async (req, res) => {
  const [rows] = await db.promise().query('SELECT id, full_name, email FROM users WHERE id = ? LIMIT 1', [req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
  res.json({ user: rows[0] });
}));

app.post('/api/orders', requireAuth, asyncRoute(async (req, res) => {
  const items = req.body.items;
  if (!Array.isArray(items) || !items.length || items.length > 50) return res.status(400).json({ error: 'Savatchada mahsulot yo‘q.' });
  const quantities = new Map();
  for (const item of items) {
    const id = Number(item.productId), quantity = Number(item.quantity);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) return res.status(400).json({ error: 'Mahsulot miqdori noto‘g‘ri.' });
    quantities.set(id, Math.min(99, (quantities.get(id) || 0) + quantity));
  }
  const ids = [...quantities.keys()];
  const connection = await db.promise().getConnection();
  try {
    await connection.beginTransaction();
    const [products] = await connection.query(`SELECT id, price FROM products WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
    if (products.length !== ids.length) { const e = new Error('Savatchadagi ayrim mahsulotlar topilmadi.'); e.status = 400; throw e; }
    const byId = new Map(products.map(p => [Number(p.id), Number(p.price)]));
    const total = ids.reduce((sum, id) => sum + byId.get(id) * quantities.get(id), 0);
    const [order] = await connection.query('INSERT INTO orders (user_id, total_price, status) VALUES (?, ?, ?)', [req.user.id, total.toFixed(2), 'Pending']);
    for (const id of ids) await connection.query('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)', [order.insertId, id, quantities.get(id), byId.get(id).toFixed(2)]);
    await connection.commit();
    res.status(201).json({ orderId: order.insertId, total: Number(total.toFixed(2)), status: 'Pending' });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}));

app.use('/api', (_req, res) => res.status(404).json({ error: 'API manzili topilmadi.' }));
app.use((err, _req, res, _next) => {
  console.error('Request failed:', err.code || err.message);
  if (DB_DOWN_CODES.has(err.code)) return res.status(503).json({ error: `Ma’lumotlar bazasiga ulanib bo‘lmadi: ${dbHint(err)}` });
  const status = err.status || (err.code === 'ER_DUP_ENTRY' ? 409 : 500);
  res.status(status).json({ error: err.code === 'ER_DUP_ENTRY' ? 'Bu email allaqachon ro‘yxatdan o‘tgan.' : (status < 500 ? err.message : 'Serverda xatolik yuz berdi. Qayta urinib ko‘ring.') });
});

const DB_DOWN_CODES = new Set(['ECONNREFUSED', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ETIMEDOUT', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_NO_SUCH_TABLE', 'EHOSTUNREACH']);
function dbHint(err) {
  switch (err.code) {
    case 'ECONNREFUSED': return 'MySQL server ishlamayapti. XAMPP Control Panel’da MySQL → Start ni bosing.';
    case 'ER_ACCESS_DENIED_ERROR': return 'Login/parol noto‘g‘ri. .env faylidagi DB_USER va DB_PASSWORD ni tekshiring (XAMPP’da parol odatda bo‘sh).';
    case 'ER_BAD_DB_ERROR': return `"${db.DB_NAME}" bazasi topilmadi. .env faylidagi DB_NAME ni tekshiring.`;
    case 'ENOTFOUND': case 'ETIMEDOUT': case 'EHOSTUNREACH': return '.env faylidagi DB_HOST va DB_PORT ni tekshiring (odatda 127.0.0.1 va 3306).';
    default: return 'MySQL sozlamalarini (.env) tekshiring.';
  }
}

// Bazaga ulanish: muvaffaqiyatsiz bo'lsa har 5 soniyada qayta urinadi,
// shuning uchun MySQL keyinroq yoqilsa ham serverni qayta ishga tushirish shart emas.
let dbReady = false;
let lastDbError = '';
async function connectDatabase() {
  try {
    await db.initDatabase();
    dbReady = true;
    console.log(`✔ MySQL ulandi, "${db.DB_NAME}" bazasi tayyor.`);
    openBrowser();
  } catch (err) {
    const code = err.code || err.message;
    if (code !== lastDbError) {
      console.error(`✖ MySQL bilan bog‘lanib bo‘lmadi (${code}).`);
      console.error(`  → ${dbHint(err)}`);
      console.error('  Server har 5 soniyada qayta ulanishga urinadi...');
      lastDbError = code;
    }
    setTimeout(connectDatabase, 5000).unref();
  }
}

// start.bat orqali ishga tushirilganda (OPEN_BROWSER=1) sayt brauzerda avtomatik ochiladi.
let siteUrl = '';
let browserOpened = false;
function openBrowser() {
  if (browserOpened || !siteUrl || process.env.OPEN_BROWSER !== '1') return;
  browserOpened = true;
  const { exec } = require('child_process');
  const command = process.platform === 'win32' ? `start "" "${siteUrl}"` : process.platform === 'darwin' ? `open "${siteUrl}"` : `xdg-open "${siteUrl}"`;
  exec(command, () => {});
}

// Port band bo'lsa keyingi bo'sh portni topadi (3000 → 3001 → ...).
let server;
function startServer(port, attemptsLeft = 10) {
  server = app.listen(port);
  server.once('listening', () => {
    if (port !== PORT) console.warn(`⚠  ${PORT}-port band edi (boshqa dastur yoki eski server ishlayapti), ${port}-port ishlatildi.`);
    siteUrl = `http://localhost:${port}`;
    console.log(`✔ Do‘kon ishga tushdi: ${siteUrl}   ← brauzerda shu manzilni oching`);
    connectDatabase();
    setTimeout(openBrowser, 6000).unref(); // baza ulanmasa ham 6 soniyadan keyin ochiladi (sayt sababini ko'rsatadi)
  });
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attemptsLeft > 0) return startServer(port + 1, attemptsLeft - 1);
    console.error('✖ Serverni ishga tushirib bo‘lmadi:', err.message);
    process.exit(1);
  });
}
startServer(PORT);

async function shutdown() {
  if (!server) process.exit(0);
  server.close(() => db.end(() => process.exit(0)));
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
