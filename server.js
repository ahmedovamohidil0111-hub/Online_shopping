require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const currency = require('./services/currency');
const assistant = require('./services/assistant');
// Aqlli qidiruv: brauzer bilan bir xil modul (kirill/lotin, sinonimlar, imlo xatolari).
const smartSearch = require('./public/search');

const app = express();
// 5000-port macOS'da AirPlay tomonidan band bo'ladi, shuning uchun 3000 ishlatiladi.
const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');

let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  // .env bo'lmasa server to'xtab qolmasligi uchun vaqtinchalik kalit yaratiladi.
  // (Server qayta ishga tushganda foydalanuvchilar qaytadan kirishi kerak bo'ladi.)
  JWT_SECRET = crypto.randomBytes(48).toString('hex');
  console.warn('⚠  .env faylida JWT_SECRET topilmadi — vaqtinchalik kalit ishlatilmoqda. .env.example dan nusxa oling.');
}

const numberFromEnv = (value, fallback) => (Number.isFinite(Number(value)) && String(value).trim() !== '' ? Number(value) : fallback);
const DELIVERY = {
  fee: numberFromEnv(process.env.DELIVERY_FEE, 4.99),
  freeFrom: numberFromEnv(process.env.FREE_DELIVERY_FROM, 50)
};
const MAX_ADDRESSES = 10;
const CANCELLABLE = ['Pending', 'Processing'];
const DELIVERY_METHODS = ['courier', 'pickup'];
const PAYMENT_METHODS = ['cash', 'card'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[\d\s()-]{7,20}$/;
// Mavjud bo'lmagan email bilan kirishda ham parol tekshirilgandek vaqt sarflanadi (emailni taxmin qilishni qiyinlashtiradi).
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);

app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(cors());
app.use(express.json({ limit: '64kb' }));
app.use(express.static(PUBLIC_DIR, {
  setHeaders(res, filePath) {
    // Rasmlar brauzerda 7 kun saqlanadi; HTML/CSS/JS har safar tekshiriladi (o'zgarishlar darhol ko'rinadi).
    res.setHeader('Cache-Control', /\.(jpe?g|png|webp|gif|svg|ico)$/i.test(filePath) ? 'public, max-age=604800' : 'no-cache');
  }
}));

// ---------- Yordamchi funksiyalar ----------
const query = async (sql, params) => (await db.promise().query(sql, params))[0];
function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}
const one = (value) => (Array.isArray(value) ? value[0] : value);
const str = (value) => String(one(value) ?? '').trim();
const toId = (value) => {
  const n = Number(one(value));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const round2 = (n) => Math.round(Number(n) * 100) / 100;
const optionalNumber = (value) => {
  const s = str(value);
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const digitsCount = (s) => (String(s).match(/\d/g) || []).length;
const isValidPhone = (s) => PHONE_RE.test(s) && digitsCount(s) >= 9;
const shortName = (fullName) => {
  const [first = '', last = ''] = String(fullName || '').trim().split(/\s+/);
  return last ? `${first} ${last[0]}.` : first || 'Xaridor';
};

function rateLimit({ windowMs, max, message }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.reset < now) hits.delete(key);
  }, windowMs).unref();
  return (req, res, next) => {
    const key = req.ip || 'local';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.reset < now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    next();
  };
}
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: 'Juda ko‘p urinish. 15 daqiqadan keyin qayta urinib ko‘ring.' });
const formLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 30, message: 'Juda ko‘p so‘rov yuborildi. Birozdan keyin qayta urinib ko‘ring.' });
const assistantLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 40, message: 'Yordamchiga juda ko‘p savol yuborildi. Birozdan keyin qayta urinib ko‘ring.' });
const orderLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20, message: 'Juda ko‘p buyurtma yuborildi. Birozdan keyin qayta urinib ko‘ring.' });
const promoLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 30, message: 'Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.' });
const searchLogLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 60, message: 'Juda ko‘p so‘rov yuborildi.' });

// ---------- Foydalanuvchi ----------
const USER_FIELDS = 'id, full_name, email, phone, created_at';
function publicUser(row) {
  return { id: row.id, full_name: row.full_name, email: row.email, phone: row.phone || '', created_at: row.created_at };
}
const signToken = (user) => jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
function readToken(req) {
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try { return jwt.verify(match[1], JWT_SECRET); } catch { return null; }
}
function requireAuth(req, res, next) {
  const payload = readToken(req);
  if (!payload) return res.status(401).json({ error: 'Davom etish uchun tizimga kiring.' });
  req.user = payload;
  next();
}

// ---------- Mahsulotlar ----------
const PRODUCT_SELECT = `
  SELECT p.id, p.name, p.description, p.price, p.old_price, p.stock, p.image, p.category_id, p.is_active, p.specs, p.created_at,
         c.name AS category_name,
         COALESCE(r.avg_rating, 0) AS rating, COALESCE(r.review_total, 0) AS reviews_count, COALESCE(s.sold_total, 0) AS sold_count
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN (SELECT product_id, ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS review_total FROM reviews GROUP BY product_id) r ON r.product_id = p.id
    LEFT JOIN (SELECT oi.product_id, SUM(oi.quantity) AS sold_total
                 FROM order_items oi JOIN orders o ON o.id = oi.order_id
                WHERE o.status <> 'Cancelled' GROUP BY oi.product_id) s ON s.product_id = p.id`;
const SORTS = {
  new: 'p.id DESC',
  price_asc: 'p.price ASC, p.id DESC',
  price_desc: 'p.price DESC, p.id DESC',
  popular: 'sold_count DESC, rating DESC, p.id DESC',
  rating: 'rating DESC, reviews_count DESC, p.id DESC',
  name: 'p.name ASC',
  discount: 'CASE WHEN p.old_price > p.price THEN (p.old_price - p.price) / p.old_price ELSE 0 END DESC, p.id DESC'
};

// Xususiyatlar bazada JSON matn ko'rinishida: {"Ekran": "6,5 dyuym", ...}
function parseSpecs(value) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed)
      .filter(([k, v]) => k && v != null && String(v).trim() !== '')
      .slice(0, 20)
      .map(([k, v]) => [String(k).slice(0, 60), String(v).slice(0, 200)]));
  } catch {
    return {};
  }
}

function formatProduct(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    price: Number(row.price),
    old_price: row.old_price != null && Number(row.old_price) > Number(row.price) ? Number(row.old_price) : null,
    stock: Number(row.stock ?? 0),
    image: row.image || '',
    category_id: row.category_id,
    category_name: row.category_name || '',
    is_active: Boolean(row.is_active),
    rating: Number(row.rating || 0),
    reviews_count: Number(row.reviews_count || 0),
    sold_count: Number(row.sold_count || 0),
    specs: parseSpecs(row.specs),
    created_at: row.created_at
  };
}

// Qidiruv so'zi bo'lsa SQL LIKE emas, aqlli qidiruv ishlatiladi: "krosovka", "наушники", "kuloqchin" ham topiladi.
// Natija: { rows, total, suggestion, partial }
async function listProducts({ q, category, min, max, minRating, inStock, sale, ids, sort, limit, offset } = {}) {
  const where = ['p.is_active = 1'];
  const params = [];
  if (category) { where.push('p.category_id = ?'); params.push(category); }
  if (min != null) { where.push('p.price >= ?'); params.push(min); }
  if (max != null) { where.push('p.price <= ?'); params.push(max); }
  if (inStock) where.push('p.stock > 0');
  if (sale) where.push('p.old_price > p.price');
  if (ids && ids.length) { where.push('p.id IN (?)'); params.push(ids); }
  if (minRating) {
    where.push('p.id IN (SELECT product_id FROM reviews GROUP BY product_id HAVING ROUND(AVG(rating), 1) >= ?)');
    params.push(minRating);
  }
  const whereSql = ` WHERE ${where.join(' AND ')}`;
  const orderSql = ` ORDER BY ${SORTS[sort] || SORTS.popular}`;

  if (q) {
    const rows = (await query(`${PRODUCT_SELECT}${whereSql}${orderSql}`, params)).map(formatProduct);
    const found = smartSearch.search(rows, q);
    let matched = found.items.map((item) => item.product);
    if (sort && sort !== 'relevance') {
      const keep = new Set(matched);
      matched = rows.filter((p) => keep.has(p)); // SQL tartibi saqlanadi
    }
    const start = offset || 0;
    return {
      rows: limit ? matched.slice(start, start + limit) : matched,
      total: matched.length,
      suggestion: found.suggestion,
      partial: found.partial
    };
  }

  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM products p${whereSql}`, params);
  let sql = `${PRODUCT_SELECT}${whereSql}${orderSql}`;
  const pageParams = [...params];
  if (limit) { sql += ' LIMIT ? OFFSET ?'; pageParams.push(limit, offset || 0); }
  const rows = await query(sql, pageParams);
  return { rows: rows.map(formatProduct), total: Number(total), suggestion: null, partial: false };
}

function readProductFilters(qs) {
  const limit = Math.min(100, toId(qs.limit) || 0) || null;
  const page = toId(qs.page) || 1;
  const q = str(qs.q).slice(0, 100);
  const sort = str(qs.sort);
  const minRating = optionalNumber(qs.rating);
  return {
    q,
    category: toId(qs.category),
    min: optionalNumber(qs.min),
    max: optionalNumber(qs.max),
    minRating: minRating != null && minRating > 0 && minRating <= 5 ? minRating : null,
    inStock: ['1', 'true'].includes(str(qs.in_stock)),
    sale: ['1', 'true'].includes(str(qs.sale)),
    ids: str(qs.ids) ? str(qs.ids).split(',').map(toId).filter(Boolean).slice(0, 100) : null,
    // Qidiruvda standart tartib — mosligi bo'yicha, aks holda — yangilari.
    sort: SORTS[sort] || (sort === 'relevance' && q) ? sort : (q ? 'relevance' : 'new'),
    limit,
    offset: limit ? (page - 1) * limit : 0
  };
}

// ---------- Ma'lumotlar bazasi holati ----------
let dbReady = false;
let lastDbError = '';
let lastDbHint = '';
const DB_DOWN_CODES = new Set(['ECONNREFUSED', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ETIMEDOUT', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_NO_SUCH_TABLE', 'EHOSTUNREACH', 'ECONNRESET', 'ER_CON_COUNT_ERROR']);
function dbHint(err) {
  switch (err.code) {
    case 'ECONNREFUSED': {
      const { host, port } = db.connectionSettings;
      return `MySQL server (${host}:${port}) ishlamayapti. Loyiha papkasidagi start-db.bat ni ishga tushiring yoki XAMPP Control Panel’da MySQL → Start ni bosing.`;
    }
    case 'ER_ACCESS_DENIED_ERROR': return 'Login/parol noto‘g‘ri. .env faylidagi DB_USER va DB_PASSWORD ni tekshiring (XAMPP’da parol odatda bo‘sh).';
    case 'ER_BAD_DB_ERROR': return `"${db.DB_NAME}" bazasi topilmadi. .env faylidagi DB_NAME ni tekshiring.`;
    case 'ENOTFOUND': case 'ETIMEDOUT': case 'EHOSTUNREACH': return '.env faylidagi DB_HOST va DB_PORT ni tekshiring (XAMPP: 3306, start-db.bat: 3307).';
    default: return 'MySQL sozlamalarini (.env) tekshiring.';
  }
}

// ---------- Umumiy API (bazasiz ham ishlaydi) ----------
app.get('/api/health', (_req, res) => {
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'ok' : 'starting',
    database: dbReady ? 'connected' : 'connecting',
    ...(dbReady ? {} : { hint: lastDbHint || 'Ma’lumotlar bazasiga ulanilmoqda...' })
  });
});

app.get('/api/config', async (_req, res) => {
  const rate = await currency.getUsdRate();
  res.json({
    currency: { base: currency.BASE, usdUzs: rate.rate, date: rate.date, source: rate.source },
    delivery: DELIVERY,
    assistant: { ai: assistant.enabled },
    database: dbReady ? 'connected' : 'connecting'
  });
});

app.post('/api/assistant', assistantLimiter, async (req, res) => {
  if (!assistant.enabled) return res.status(503).json({ error: 'AI yordamchi sozlanmagan.', fallback: true });
  if (!dbReady) return res.status(503).json({ error: 'Ma’lumotlar bazasi hali tayyor emas.', fallback: true });
  const message = str(req.body.message).slice(0, 1200);
  if (!message) throw fail(400, 'Savolingizni yozing.');
  const { rows } = await listProducts({ sort: 'popular', limit: 100 });
  const result = await assistant.ask({ message, history: req.body.history, products: rows, base: currency.BASE, delivery: DELIVERY });
  if (!result) return res.status(503).json({ error: 'AI yordamchi hozir javob bera olmadi.', fallback: true });
  res.json({ reply: result.reply, product_ids: result.product_ids, source: 'ai' });
});

// Quyidagi barcha API manzillar uchun baza tayyor bo'lishi kerak.
app.use('/api', (req, res, next) => {
  if (dbReady) return next();
  res.status(503).json({ error: `Ma’lumotlar bazasiga ulanib bo‘lmadi: ${lastDbHint || 'server bazaga ulanmoqda, biroz kuting.'}` });
});

app.get('/api/products', async (req, res) => {
  const filters = readProductFilters(req.query);
  const { rows, total, suggestion, partial } = await listProducts(filters);
  res.set('X-Total-Count', String(total));
  if (suggestion) res.set('X-Search-Suggestion', encodeURIComponent(suggestion));
  if (partial) res.set('X-Search-Partial', '1');
  res.json(rows);
});

// Qidiruv: natijalar + "Siz buni nazarda tutdingizmi?" taklifi bitta javobda.
app.get('/api/search', async (req, res) => {
  const filters = readProductFilters(req.query);
  if (!filters.q) throw fail(400, 'Qidiruv so‘zini kiriting.');
  const { rows, total, suggestion, partial } = await listProducts({ ...filters, limit: filters.limit || 24 });
  res.json({ query: filters.q, total, suggestion, partial, items: rows });
});

// Ko'p qidirilgan so'zlar (faqat natija bergan so'rovlar; foydalanuvchiga bog'lanmaydi).
app.get('/api/search/popular', async (_req, res) => {
  const rows = await query(
    'SELECT display, hits FROM search_queries WHERE results > 0 ORDER BY hits DESC, last_at DESC LIMIT 8');
  res.json(rows.map((r) => ({ query: r.display, hits: Number(r.hits) })));
});

app.post('/api/search/log', searchLogLimiter, async (req, res) => {
  const display = str(req.body.q).replace(/\s+/g, ' ').slice(0, 80);
  const key = smartSearch.prep(display).slice(0, 80);
  if (key.length < 2) return res.json({ ok: false });
  // Natijalar soni serverda hisoblanadi (brauzerdan kelgan songa ishonilmaydi).
  const { total } = await listProducts({ q: display, sort: 'relevance' });
  await query(
    `INSERT INTO search_queries (query, display, hits, results) VALUES (?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE hits = hits + 1, results = VALUES(results), display = VALUES(display)`,
    [key, display, total]);
  res.json({ ok: true, results: total });
});

// "Ko'pincha birga olinadi": shu mahsulot bilan bitta buyurtmada olingan boshqa mahsulotlar.
async function boughtTogether(productId) {
  const rows = await query(
    `SELECT oi2.product_id, COUNT(DISTINCT oi2.order_id) AS together
       FROM order_items oi1
       JOIN orders o ON o.id = oi1.order_id AND o.status <> 'Cancelled'
       JOIN order_items oi2 ON oi2.order_id = oi1.order_id AND oi2.product_id <> oi1.product_id
      WHERE oi1.product_id = ?
      GROUP BY oi2.product_id
      ORDER BY together DESC, oi2.product_id DESC
      LIMIT 6`, [productId]);
  if (!rows.length) return [];
  const { rows: products } = await listProducts({ ids: rows.map((r) => r.product_id) });
  const rank = new Map(rows.map((r, i) => [r.product_id, i]));
  return products
    .filter((p) => p.stock > 0)
    .sort((a, b) => rank.get(a.id) - rank.get(b.id))
    .map((p) => ({ ...p, together: Number(rows[rank.get(p.id)].together) }));
}

app.get('/api/products/:id', async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw fail(404, 'Mahsulot topilmadi.');
  const { rows: [product] } = await listProducts({ ids: [id] });
  if (!product) throw fail(404, 'Mahsulot topilmadi yoki sotuvdan olingan.');
  const reviews = await query(
    `SELECT r.id, r.user_id, r.rating, r.comment, r.created_at, u.full_name,
            EXISTS(SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id
                    WHERE oi.product_id = r.product_id AND o.user_id = r.user_id AND o.status <> 'Cancelled') AS verified
       FROM reviews r JOIN users u ON u.id = r.user_id
      WHERE r.product_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT 50`, [id]);
  const related = product.category_id
    ? (await listProducts({ category: product.category_id, sort: 'popular', limit: 9 })).rows.filter((p) => p.id !== id).slice(0, 8)
    : [];
  res.json({
    ...product,
    reviews: reviews.map((r) => ({ id: r.id, user_id: r.user_id, rating: r.rating, comment: r.comment || '', created_at: r.created_at, author: shortName(r.full_name), verified: Boolean(r.verified) })),
    related,
    bought_together: await boughtTogether(id)
  });
});

app.post('/api/products/:id/reviews', requireAuth, async (req, res) => {
  const id = toId(req.params.id);
  const rating = Number(req.body.rating);
  const comment = str(req.body.comment);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw fail(400, 'Bahoni 1 dan 5 gacha yulduzcha bilan belgilang.');
  if (comment.length > 1000) throw fail(400, 'Sharh 1000 belgidan oshmasin.');
  const [product] = id ? await query('SELECT id FROM products WHERE id = ? AND is_active = 1', [id]) : [];
  if (!product) throw fail(404, 'Mahsulot topilmadi.');
  await query(
    `INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), created_at = CURRENT_TIMESTAMP`,
    [id, req.user.id, rating, comment || null]);
  res.status(201).json({ ok: true });
});

app.delete('/api/products/:id/reviews', requireAuth, async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw fail(404, 'Mahsulot topilmadi.');
  await query('DELETE FROM reviews WHERE product_id = ? AND user_id = ?', [id, req.user.id]);
  res.json({ ok: true });
});

app.get('/api/categories', async (_req, res) => {
  const rows = await query(
    `SELECT c.id, c.name, COUNT(p.id) AS product_count
       FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
      GROUP BY c.id, c.name ORDER BY c.name`);
  res.json(rows.map((c) => ({ id: c.id, name: c.name, product_count: Number(c.product_count) })));
});

// ---------- Promokod, aloqa, obuna ----------
async function findPromo(code) {
  const value = str(code).toUpperCase();
  if (!/^[A-Z0-9_-]{3,30}$/.test(value)) return null;
  const [row] = await query(
    'SELECT code, percent, min_total FROM promo_codes WHERE code = ? AND is_active = 1 AND (expires_at IS NULL OR expires_at > NOW()) LIMIT 1', [value]);
  return row ? { code: row.code, percent: Number(row.percent), min_total: Number(row.min_total) } : null;
}
app.get('/api/promo/:code', promoLimiter, async (req, res) => {
  const promo = await findPromo(req.params.code);
  if (!promo) throw fail(404, 'Promokod topilmadi yoki muddati o‘tgan.');
  res.json(promo);
});

app.post('/api/contact', formLimiter, async (req, res) => {
  const name = str(req.body.name);
  const email = str(req.body.email).toLowerCase();
  const phone = str(req.body.phone);
  const message = str(req.body.message);
  if (name.length < 2 || name.length > 100) throw fail(400, 'Ismingizni kiriting.');
  if (!EMAIL_RE.test(email) || email.length > 150) throw fail(400, 'Email manzilini to‘g‘ri kiriting.');
  if (phone && !isValidPhone(phone)) throw fail(400, 'Telefon raqamini to‘g‘ri kiriting (masalan, +998 90 123 45 67).');
  if (message.length < 5 || message.length > 2000) throw fail(400, 'Xabar 5 dan 2000 belgigacha bo‘lsin.');
  await query('INSERT INTO contact_messages (name, email, phone, message) VALUES (?, ?, ?, ?)', [name, email, phone || null, message]);
  res.status(201).json({ ok: true });
});

app.post('/api/subscribe', formLimiter, async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 150) throw fail(400, 'Email manzilini to‘g‘ri kiriting.');
  const result = await query('INSERT IGNORE INTO subscribers (email) VALUES (?)', [email]);
  res.status(result.affectedRows ? 201 : 200).json({ ok: true, already: !result.affectedRows });
});

// ---------- Ro'yxatdan o'tish va hisob ----------
app.post('/api/auth/register', authLimiter, async (req, res) => {
  const fullName = str(req.body.fullName);
  const email = str(req.body.email).toLowerCase();
  const password = String(req.body.password || '');
  const phone = str(req.body.phone);
  if (fullName.length < 2 || fullName.length > 100) throw fail(400, 'Ism kamida 2 ta harfdan iborat bo‘lsin.');
  if (!EMAIL_RE.test(email) || email.length > 150) throw fail(400, 'Email manzilini to‘g‘ri kiriting.');
  if (password.length < 8 || password.length > 128) throw fail(400, 'Parol kamida 8 belgidan iborat bo‘lsin.');
  if (phone && !isValidPhone(phone)) throw fail(400, 'Telefon raqamini to‘g‘ri kiriting (masalan, +998 90 123 45 67).');
  const hash = await bcrypt.hash(password, 12);
  let result;
  try {
    result = await query('INSERT INTO users (full_name, email, phone, password) VALUES (?, ?, ?, ?)', [fullName, email, phone || null, hash]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw fail(409, 'Bu email allaqachon ro‘yxatdan o‘tgan. “Kirish” ni tanlang.');
    throw error;
  }
  const [user] = await query(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [result.insertId]);
  res.status(201).json({ user: publicUser(user), token: signToken(user) });
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  const password = String(req.body.password || '');
  const [row] = email ? await query('SELECT id, full_name, email, phone, password, created_at FROM users WHERE email = ? LIMIT 1', [email]) : [];
  let valid = false;
  if (!row) {
    await bcrypt.compare(password, DUMMY_HASH);
  } else if (/^\$2[aby]\$/.test(row.password)) {
    valid = await bcrypt.compare(password, row.password);
  } else if (row.password && row.password === password) {
    // Eski (shifrlanmagan) parol — birinchi kirishda bcrypt bilan shifrlab qo'yiladi.
    valid = true;
    await query('UPDATE users SET password = ? WHERE id = ?', [await bcrypt.hash(password, 12), row.id]);
  }
  if (!valid) throw fail(401, 'Email yoki parol noto‘g‘ri.');
  res.json({ user: publicUser(row), token: signToken(row) });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const [row] = await query(`SELECT ${USER_FIELDS} FROM users WHERE id = ? LIMIT 1`, [req.user.id]);
  if (!row) throw fail(401, 'Hisob topilmadi. Qaytadan kiring.');
  res.json({ user: publicUser(row) });
});

app.put('/api/auth/me', requireAuth, async (req, res) => {
  const fullName = str(req.body.fullName);
  const phone = str(req.body.phone);
  if (fullName.length < 2 || fullName.length > 100) throw fail(400, 'Ism kamida 2 ta harfdan iborat bo‘lsin.');
  if (phone && !isValidPhone(phone)) throw fail(400, 'Telefon raqamini to‘g‘ri kiriting (masalan, +998 90 123 45 67).');
  await query('UPDATE users SET full_name = ?, phone = ? WHERE id = ?', [fullName, phone || null, req.user.id]);
  const [row] = await query(`SELECT ${USER_FIELDS} FROM users WHERE id = ?`, [req.user.id]);
  if (!row) throw fail(401, 'Hisob topilmadi. Qaytadan kiring.');
  res.json({ user: publicUser(row) });
});

app.put('/api/auth/password', requireAuth, authLimiter, async (req, res) => {
  const current = String(req.body.currentPassword || '');
  const next = String(req.body.newPassword || '');
  if (next.length < 8 || next.length > 128) throw fail(400, 'Yangi parol kamida 8 belgidan iborat bo‘lsin.');
  const [row] = await query('SELECT password FROM users WHERE id = ?', [req.user.id]);
  if (!row) throw fail(401, 'Hisob topilmadi. Qaytadan kiring.');
  const ok = /^\$2[aby]\$/.test(row.password) ? await bcrypt.compare(current, row.password) : row.password === current;
  if (!ok) throw fail(400, 'Joriy parol noto‘g‘ri.');
  await query('UPDATE users SET password = ? WHERE id = ?', [await bcrypt.hash(next, 12), req.user.id]);
  res.json({ ok: true });
});

// ---------- Sevimlilar ----------
async function favoriteIds(userId) {
  const rows = await query(
    'SELECT f.product_id FROM favorites f JOIN products p ON p.id = f.product_id WHERE f.user_id = ? AND p.is_active = 1 ORDER BY f.created_at DESC',
    [userId]);
  return rows.map((r) => r.product_id);
}
app.get('/api/favorites', requireAuth, async (req, res) => res.json(await favoriteIds(req.user.id)));
app.post('/api/favorites', requireAuth, async (req, res) => {
  const ids = [].concat(req.body.productIds ?? req.body.productId).map(toId).filter(Boolean).slice(0, 200);
  if (!ids.length) throw fail(400, 'Mahsulot tanlanmagan.');
  const existing = await query('SELECT id FROM products WHERE id IN (?) AND is_active = 1', [ids]);
  if (existing.length) await query('INSERT IGNORE INTO favorites (user_id, product_id) VALUES ?', [existing.map((p) => [req.user.id, p.id])]);
  res.json(await favoriteIds(req.user.id));
});
app.delete('/api/favorites/:productId', requireAuth, async (req, res) => {
  const id = toId(req.params.productId);
  if (id) await query('DELETE FROM favorites WHERE user_id = ? AND product_id = ?', [req.user.id, id]);
  res.json(await favoriteIds(req.user.id));
});

// ---------- Buyurtmalar ----------
const ORDER_FIELDS = 'o.id, o.user_id, o.subtotal, o.discount, o.delivery_fee, o.total_price, o.status, o.promo_code, o.full_name, o.phone, o.city, o.address, o.delivery_method, o.payment_method, o.note, o.created_at, o.updated_at';
async function attachItems(orders) {
  if (!orders.length) return orders;
  const items = await query(
    `SELECT oi.order_id, oi.product_id, oi.quantity, oi.price, p.name, p.image, c.name AS category_name
       FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id LEFT JOIN categories c ON c.id = p.category_id
      WHERE oi.order_id IN (?) ORDER BY oi.id`, [orders.map((o) => o.id)]);
  return orders.map((o) => ({
    ...o,
    items: items.filter((i) => i.order_id === o.id).map((i) => ({
      product_id: i.product_id, name: i.name || 'O‘chirilgan mahsulot', image: i.image || '', category_name: i.category_name || '',
      quantity: i.quantity, price: Number(i.price)
    }))
  }));
}

// Holatni o'zgartirish (tranzaksiya ichida). Bekor qilinsa, mahsulotlar omborga qaytariladi.
async function setOrderStatus(connection, orderId, status, { userId } = {}) {
  const [[order]] = await connection.query(
    `SELECT id, status FROM orders WHERE id = ?${userId ? ' AND user_id = ?' : ''} FOR UPDATE`, userId ? [orderId, userId] : [orderId]);
  if (!order) throw fail(404, 'Buyurtma topilmadi.');
  if (order.status === status) return order.status;
  if (order.status === 'Cancelled') throw fail(409, 'Bekor qilingan buyurtmani qayta tiklab bo‘lmaydi.');
  if (status === 'Cancelled') {
    if (userId && !CANCELLABLE.includes(order.status)) throw fail(409, 'Buyurtma jo‘natilgan — endi uni bekor qilib bo‘lmaydi.');
    await connection.query(
      'UPDATE products p JOIN order_items oi ON oi.product_id = p.id SET p.stock = p.stock + oi.quantity WHERE oi.order_id = ?', [orderId]);
  }
  await connection.query('UPDATE orders SET status = ? WHERE id = ?', [status, orderId]);
  return status;
}
async function inTransaction(work) {
  const connection = await db.promise().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

app.get('/api/orders', requireAuth, async (req, res) => {
  const orders = await query(`SELECT ${ORDER_FIELDS} FROM orders o WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 100`, [req.user.id]);
  res.json(await attachItems(orders));
});

app.post('/api/orders', requireAuth, orderLimiter, async (req, res) => {
  const body = req.body || {};
  const items = body.items;
  if (!Array.isArray(items) || !items.length || items.length > 50) throw fail(400, 'Savatchada mahsulot yo‘q.');
  const quantities = new Map();
  for (const item of items) {
    const id = Number(item && item.productId);
    const quantity = Number(item && item.quantity);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) throw fail(400, 'Mahsulot miqdori noto‘g‘ri.');
    quantities.set(id, Math.min(99, (quantities.get(id) || 0) + quantity));
  }
  const fullName = str(body.fullName);
  const phone = str(body.phone);
  const city = str(body.city);
  const address = str(body.address);
  const note = str(body.note);
  const deliveryMethod = DELIVERY_METHODS.includes(body.deliveryMethod) ? body.deliveryMethod : 'courier';
  const paymentMethod = PAYMENT_METHODS.includes(body.paymentMethod) ? body.paymentMethod : 'cash';
  if (fullName.length < 2 || fullName.length > 100) throw fail(400, 'Qabul qiluvchining ism-familiyasini kiriting.');
  if (!isValidPhone(phone)) throw fail(400, 'Telefon raqamini to‘g‘ri kiriting (masalan, +998 90 123 45 67).');
  if (!city || city.length > 80) throw fail(400, 'Viloyat yoki shaharni tanlang.');
  if (deliveryMethod === 'courier' && (address.length < 5 || address.length > 255)) throw fail(400, 'Yetkazib berish manzilini to‘liq kiriting (ko‘cha, uy, xonadon).');
  if (note.length > 500) throw fail(400, 'Izoh 500 belgidan oshmasin.');
  const promoCode = str(body.promoCode);
  const promo = promoCode ? await findPromo(promoCode) : null;
  if (promoCode && !promo) throw fail(400, 'Promokod topilmadi yoki muddati o‘tgan.');

  const ids = [...quantities.keys()];
  const order = await inTransaction(async (connection) => {
    const [products] = await connection.query('SELECT id, name, price, stock FROM products WHERE is_active = 1 AND id IN (?) FOR UPDATE', [ids]);
    if (products.length !== ids.length) throw fail(400, 'Savatchadagi ayrim mahsulotlar endi sotuvda yo‘q. Savatchani yangilang.');
    for (const p of products) {
      if (p.stock < quantities.get(p.id)) {
        throw fail(409, p.stock > 0 ? `“${p.name}” mahsulotidan omborda faqat ${p.stock} ta qoldi.` : `“${p.name}” mahsuloti tugagan.`);
      }
    }
    const subtotal = round2(products.reduce((sum, p) => sum + Number(p.price) * quantities.get(p.id), 0));
    if (promo && subtotal < promo.min_total) throw fail(400, `“${promo.code}” promokodi kamida ${promo.min_total} ${currency.BASE} lik xarid uchun amal qiladi.`);
    const discount = promo ? round2(subtotal * promo.percent / 100) : 0;
    const deliveryFee = deliveryMethod === 'pickup' || subtotal - discount >= DELIVERY.freeFrom ? 0 : DELIVERY.fee;
    const total = round2(subtotal - discount + deliveryFee);
    const [inserted] = await connection.query(
      `INSERT INTO orders (user_id, subtotal, discount, delivery_fee, total_price, status, promo_code, full_name, phone, city, address, delivery_method, payment_method, note)
       VALUES (?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, subtotal, discount, deliveryFee, total, promo ? promo.code : null, fullName, phone, city, deliveryMethod === 'courier' ? address : null, deliveryMethod, paymentMethod, note || null]);
    await connection.query('INSERT INTO order_items (order_id, product_id, quantity, price) VALUES ?',
      [products.map((p) => [inserted.insertId, p.id, quantities.get(p.id), Number(p.price)])]);
    for (const p of products) await connection.query('UPDATE products SET stock = stock - ? WHERE id = ?', [quantities.get(p.id), p.id]);
    return { orderId: inserted.insertId, status: 'Pending', subtotal, discount, deliveryFee, total };
  });
  // Telefon profilga saqlanadi (keyingi buyurtmada avtomatik to'ldiriladi).
  await query("UPDATE users SET phone = ? WHERE id = ? AND (phone IS NULL OR phone = '')", [phone, req.user.id]);
  // "Manzilni saqlash" belgilangan bo'lsa — manzillar ro'yxatiga qo'shiladi (bir xil manzil takrorlanmaydi).
  if (body.saveAddress && deliveryMethod === 'courier') {
    order.addressSaved = await inTransaction(async (connection) => {
      const [[same]] = await connection.query(
        'SELECT id FROM addresses WHERE user_id = ? AND city = ? AND address = ? LIMIT 1', [req.user.id, city, address]);
      if (same) return false;
      await insertAddress(connection, req.user.id, { label: '', fullName, phone, city, address, isDefault: false });
      return true;
    }).catch(() => false); // manzil saqlanmasa ham buyurtma qabul qilingan
  }
  res.status(201).json(order);
});

app.post('/api/orders/:id/cancel', requireAuth, async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw fail(404, 'Buyurtma topilmadi.');
  const status = await inTransaction((connection) => setOrderStatus(connection, id, 'Cancelled', { userId: req.user.id }));
  res.json({ ok: true, status });
});

// ---------- Saqlangan manzillar ----------
const ADDRESS_FIELDS = 'id, label, full_name, phone, city, address, is_default, created_at';
const formatAddress = (a) => ({ ...a, is_default: Boolean(a.is_default) });
async function listAddresses(userId) {
  const rows = await query(
    `SELECT ${ADDRESS_FIELDS} FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC`, [userId]);
  return rows.map(formatAddress);
}
function readAddressInput(body) {
  const value = {
    label: str(body.label).slice(0, 40),
    fullName: str(body.fullName),
    phone: str(body.phone),
    city: str(body.city),
    address: str(body.address),
    isDefault: body.isDefault === true || body.isDefault === 1 || body.isDefault === '1'
  };
  if (value.fullName.length < 2 || value.fullName.length > 100) throw fail(400, 'Qabul qiluvchining ism-familiyasini kiriting.');
  if (!isValidPhone(value.phone)) throw fail(400, 'Telefon raqamini to‘g‘ri kiriting (masalan, +998 90 123 45 67).');
  if (!value.city || value.city.length > 80) throw fail(400, 'Viloyat yoki shaharni tanlang.');
  if (value.address.length < 5 || value.address.length > 255) throw fail(400, 'Manzilni to‘liq kiriting (ko‘cha, uy, xonadon).');
  return value;
}
// Yangi manzil qo'shish (tranzaksiya ichida): birinchi manzil avtomatik asosiy bo'ladi.
async function insertAddress(connection, userId, a) {
  const [[{ total }]] = await connection.query('SELECT COUNT(*) AS total FROM addresses WHERE user_id = ? FOR UPDATE', [userId]);
  if (Number(total) >= MAX_ADDRESSES) throw fail(400, `Ko‘pi bilan ${MAX_ADDRESSES} ta manzil saqlash mumkin. Keraksizini o‘chiring.`);
  const makeDefault = a.isDefault || Number(total) === 0;
  if (makeDefault) await connection.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId]);
  const [result] = await connection.query(
    'INSERT INTO addresses (user_id, label, full_name, phone, city, address, is_default) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [userId, a.label || null, a.fullName, a.phone, a.city, a.address, makeDefault ? 1 : 0]);
  return result.insertId;
}

app.get('/api/addresses', requireAuth, async (req, res) => res.json(await listAddresses(req.user.id)));

app.post('/api/addresses', requireAuth, async (req, res) => {
  const input = readAddressInput(req.body || {});
  const id = await inTransaction((connection) => insertAddress(connection, req.user.id, input));
  res.status(201).json({ id, addresses: await listAddresses(req.user.id) });
});

app.put('/api/addresses/:id', requireAuth, async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw fail(404, 'Manzil topilmadi.');
  const input = readAddressInput(req.body || {});
  await inTransaction(async (connection) => {
    const [[row]] = await connection.query('SELECT id, is_default FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE', [id, req.user.id]);
    if (!row) throw fail(404, 'Manzil topilmadi.');
    if (input.isDefault) await connection.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
    await connection.query(
      'UPDATE addresses SET label = ?, full_name = ?, phone = ?, city = ?, address = ?, is_default = ? WHERE id = ?',
      [input.label || null, input.fullName, input.phone, input.city, input.address, input.isDefault || row.is_default ? 1 : 0, id]);
  });
  res.json({ addresses: await listAddresses(req.user.id) });
});

app.post('/api/addresses/:id/default', requireAuth, async (req, res) => {
  const id = toId(req.params.id);
  await inTransaction(async (connection) => {
    const [[row]] = id ? await connection.query('SELECT id FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE', [id, req.user.id]) : [[]];
    if (!row) throw fail(404, 'Manzil topilmadi.');
    await connection.query('UPDATE addresses SET is_default = (id = ?) WHERE user_id = ?', [id, req.user.id]);
  });
  res.json({ addresses: await listAddresses(req.user.id) });
});

app.delete('/api/addresses/:id', requireAuth, async (req, res) => {
  const id = toId(req.params.id);
  if (!id) throw fail(404, 'Manzil topilmadi.');
  await inTransaction(async (connection) => {
    const [[row]] = await connection.query('SELECT id, is_default FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE', [id, req.user.id]);
    if (!row) throw fail(404, 'Manzil topilmadi.');
    await connection.query('DELETE FROM addresses WHERE id = ?', [id]);
    // Asosiy manzil o'chirilsa, eng yangisi asosiy bo'ladi.
    if (row.is_default) {
      await connection.query('UPDATE addresses SET is_default = 1 WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]);
    }
  });
  res.json({ addresses: await listAddresses(req.user.id) });
});

// ---------- Xatolar ----------
app.use('/api', (_req, res) => res.status(404).json({ error: 'API manzili topilmadi.' }));
app.use((err, req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'So‘rov ma’lumotlari noto‘g‘ri formatda (JSON).' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Yuborilgan ma’lumot hajmi juda katta.' });
  if (DB_DOWN_CODES.has(err.code)) {
    console.error('✖ Baza xatosi:', err.code);
    return res.status(503).json({ error: `Ma’lumotlar bazasiga ulanib bo‘lmadi: ${dbHint(err)}` });
  }
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Bunday yozuv allaqachon mavjud.' });
  if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({ error: 'Bog‘liq ma’lumot topilmadi (hisob yoki mahsulot o‘chirilgan bo‘lishi mumkin).' });
  }
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('✖ So‘rov xatosi:', req.method, req.originalUrl, err.code || err.message);
  res.status(status).json({ error: status < 500 ? err.message : 'Serverda xatolik yuz berdi. Qayta urinib ko‘ring.' });
});

// ---------- Ishga tushirish ----------
// Bazaga ulanish: muvaffaqiyatsiz bo'lsa har 5 soniyada qayta urinadi,
// shuning uchun MySQL keyinroq yoqilsa ham serverni qayta ishga tushirish shart emas.
async function connectDatabase() {
  try {
    await db.initDatabase();
    dbReady = true;
    lastDbHint = '';
    console.log(`✔ MySQL ulandi, "${db.DB_NAME}" bazasi tayyor.`);
    console.log(assistant.enabled ? `ℹ AI yordamchi yoqilgan (${assistant.model}).` : 'ℹ AI yordamchi o‘chiq — saytda oddiy yordamchi ishlaydi (README → AI yordamchi).');
    openBrowser();
  } catch (err) {
    const code = err.code || err.message;
    lastDbHint = dbHint(err);
    if (code !== lastDbError) {
      console.error(`✖ MySQL bilan bog‘lanib bo‘lmadi (${code}).`);
      console.error(`  → ${lastDbHint}`);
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

function lanUrls(port) {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && (i.family === 'IPv4' || i.family === 4) && !i.internal)
    .map((i) => `http://${i.address}:${port}`);
}

// Port band bo'lsa keyingi bo'sh portni topadi (3000 → 3001 → ...).
let server;
function startServer(port, attemptsLeft = 10) {
  server = app.listen(port);
  server.once('listening', () => {
    if (port !== PORT) console.warn(`⚠  ${PORT}-port band edi (boshqa dastur yoki eski server ishlayapti), ${port}-port ishlatildi.`);
    siteUrl = `http://localhost:${port}`;
    console.log(`✔ Do‘kon ishga tushdi: ${siteUrl}   ← brauzerda shu manzilni oching`);
    const lan = lanUrls(port);
    if (lan.length) console.log(`  Telefon yoki boshqa qurilmadan (bir Wi‑Fi tarmog‘ida): ${lan.join('  ')}`);
    currency.getUsdRate().catch(() => {});
    connectDatabase();
    setTimeout(openBrowser, 6000).unref(); // baza ulanmasa ham 6 soniyadan keyin ochiladi (sayt sababini ko'rsatadi)
  });
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attemptsLeft > 0) return startServer(port + 1, attemptsLeft - 1);
    console.error('✖ Serverni ishga tushirib bo‘lmadi:', err.message);
    process.exit(1);
  });
}

if (require.main === module) startServer(PORT);

function shutdown() {
  if (!server) process.exit(0);
  server.close(() => db.end(() => process.exit(0)));
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

module.exports = app;
