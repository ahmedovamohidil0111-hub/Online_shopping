'use strict';

/* =========================================================
   SHOPIFY — frontend (vanilla JS)
   ========================================================= */

// ---------- Yordamchi funksiyalar ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const debounce = (fn, ms = 200) => { let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); }; };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const norm = (s) => String(s ?? '').toLowerCase().replace(/[‘’'`ʻʼ]/g, '').replace(/\s+/g, ' ').trim();
const groupDigits = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const pad = (n) => String(n).padStart(2, '0');
const fmtDate = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'Hisob';

const store = {
  get(key, fallback, area = localStorage) {
    try { const raw = area.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; }
  },
  set(key, value, area = localStorage) { try { area.setItem(key, JSON.stringify(value)); } catch { /* xotira to'la yoki taqiqlangan */ } },
  remove(key, area = localStorage) { try { area.removeItem(key); } catch { /* e'tiborsiz */ } }
};
const KEYS = {
  cart: 'online-store-cart', auth: 'online-store-auth', favorites: 'shop-favorites', recent: 'shop-recent',
  theme: 'shop-theme', currency: 'shop-currency', announce: 'shop-announce-closed', view: 'shop-view',
  promo: 'shop-promo', checkout: 'shop-checkout', chat: 'shop-chat', compare: 'shop-compare', searches: 'shop-search-history'
};
const COMPARE_MAX = 4;
const SEARCH_HISTORY_MAX = 8;
// Aqlli qidiruv moduli (search.js). Yuklanmagan bo'lsa — oddiy qidiruv ishlaydi.
const smartSearch = window.ShopSearch || null;

class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data; }
}

const REGIONS = ['Toshkent shahri', 'Toshkent viloyati', 'Andijon viloyati', 'Buxoro viloyati', 'Farg‘ona viloyati', 'Jizzax viloyati', 'Xorazm viloyati',
  'Namangan viloyati', 'Navoiy viloyati', 'Qashqadaryo viloyati', 'Qoraqalpog‘iston Respublikasi', 'Samarqand viloyati', 'Sirdaryo viloyati', 'Surxondaryo viloyati'];
const STATUS = {
  Pending: { label: 'Kutilmoqda', icon: 'clock', cls: 'pending', step: 0 },
  Processing: { label: 'Tayyorlanmoqda', icon: 'package', cls: 'processing', step: 1 },
  Shipped: { label: 'Yo‘lda', icon: 'truck', cls: 'shipped', step: 2 },
  Delivered: { label: 'Yetkazildi', icon: 'check', cls: 'delivered', step: 3 },
  Cancelled: { label: 'Bekor qilingan', icon: 'x', cls: 'cancelled', step: -1 }
};
const statusBadge = (status) => {
  const s = STATUS[status] || { label: status, icon: 'info', cls: 'pending' };
  return `<span class="status status-${s.cls}">${icon(s.icon)}${escapeHtml(s.label)}</span>`;
};
const PAGE_SIZE = 12;

// ---------- Holat ----------
function normalizeCart(raw) {
  const map = new Map();
  (Array.isArray(raw) ? raw : []).forEach((item) => {
    const id = Number(item && item.productId);
    const quantity = Math.floor(Number(item && item.quantity));
    if (Number.isSafeInteger(id) && id > 0 && quantity > 0) map.set(id, Math.min(99, (map.get(id) || 0) + quantity));
  });
  return [...map].map(([productId, quantity]) => ({ productId, quantity }));
}
function validAuth(raw) {
  return raw && typeof raw.token === 'string' && raw.user && raw.user.id ? raw : null;
}

const state = {
  products: [],
  byId: new Map(),
  categories: [],
  config: { currency: { base: 'USD', usdUzs: 12100, date: null, source: 'fallback' }, delivery: { fee: 4.99, freeFrom: 50 }, assistant: { ai: false } },
  cart: normalizeCart(store.get(KEYS.cart, [])),
  favorites: new Set((store.get(KEYS.favorites, []) || []).map(Number).filter((n) => n > 0)),
  recent: (store.get(KEYS.recent, []) || []).map(Number).filter((n) => n > 0),
  auth: validAuth(store.get(KEYS.auth, null)),
  promo: store.get(KEYS.promo, null),
  currency: store.get(KEYS.currency, 'UZS') === 'USD' ? 'USD' : 'UZS',
  filters: { q: '', category: '', min: '', max: '', inStock: false, sale: false, topRated: false, sort: 'popular' },
  searchMeta: { suggestion: null, partial: false },
  searchHistory: (store.get(KEYS.searches, []) || []).filter((s) => typeof s === 'string' && s.trim()).slice(0, SEARCH_HISTORY_MAX),
  popularSearches: [],
  compare: (store.get(KEYS.compare, []) || []).map(Number).filter((n) => n > 0).slice(0, COMPARE_MAX),
  addresses: null,
  view: store.get(KEYS.view, 'grid') === 'list' ? 'list' : 'grid',
  visible: PAGE_SIZE,
  loaded: false,
  hitIds: new Set(),
  newIds: new Set(),
  modalRoute: '',
  afterLogin: null,
  retryTimer: null
};

// ---------- Server bilan aloqa ----------
async function api(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (state.auth && state.auth.token) headers.Authorization = `Bearer ${state.auth.token}`;
  let response;
  try {
    response = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('Server bilan aloqa yo‘q. Server ishlayotganini va internetni tekshiring.', 0);
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && state.auth && !path.startsWith('/api/auth/login')) sessionExpired();
  if (!response.ok) throw new ApiError(data.error || `Xatolik yuz berdi (${response.status}).`, response.status, data);
  return data;
}

// ---------- Valyuta va narxlar ----------
function convert(amount) {
  const { base, usdUzs } = state.config.currency;
  const value = Number(amount) || 0;
  if (state.currency === base) return value;
  return base === 'USD' ? value * usdUzs : value / usdUzs;
}
function toBase(displayAmount) {
  const { base, usdUzs } = state.config.currency;
  if (state.currency === base) return displayAmount;
  return base === 'USD' ? displayAmount / usdUzs : displayAmount * usdUzs;
}
function formatIn(currencyCode, value) {
  if (currencyCode === 'UZS') return `${groupDigits(Math.round(value / 100) * 100)} so‘m`;
  return `$${value.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}
const money = (amount) => formatIn(state.currency, convert(amount));
const baseMoney = (amount) => formatIn(state.config.currency.base, Number(amount) || 0);
function otherMoney(amount) {
  const other = state.currency === 'UZS' ? 'USD' : 'UZS';
  const { base, usdUzs } = state.config.currency;
  const value = Number(amount) || 0;
  const converted = other === base ? value : (base === 'USD' ? value * usdUzs : value / usdUzs);
  return formatIn(other, converted);
}
const discountPercent = (p) => (p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0);
const currencyLabel = () => (state.currency === 'UZS' ? 'so‘m' : '$');

// ---------- Rasmlar ----------
// Bazadagi rasm bo'lmasa yoki ochilmasa, nomiga (yoki kategoriyasiga) mos lokal rasm tanlanadi.
const IMAGE_DIR = '/images/products/';
const NAME_IMAGE_RULES = [
  [/earbud|airpod|\btws\b|simsiz quloqchin|беспроводн\S* наушник/i, 'earbuds'],
  [/head(set|phone)|quloqchin|naushnik|наушник|гарнитур/i, 'headset'],
  [/yoga|gilamcha|\bmat\b|коврик/i, 'yoga-mat'],
  [/bottle|shisha|butilka|flask|termos|thermos|бутыл|термос/i, 'bottle'],
  [/dumbbell|gantel|shtanga|kettlebell|гантел|штанг|гир[яи]/i, 'dumbbell'],
  [/basketbal|баскетбол/i, 'basketball'],
  [/football|soccer|futbol to|\bto.?p(i|\b)|\bball\b|мяч|футбол/i, 'football'],
  [/perfume|parfyum|parfum|atir|fragrance|духи|парфюм/i, 'perfume'],
  [/lipstick|lab bo|labbo|pomada|помад/i, 'lipstick'],
  [/mascara|\btush\b|тушь/i, 'mascara'],
  [/shampoo|shampun|sovun|soap|shower gel|шампун|мыло|гель/i, 'shampoo'],
  [/cream|krem|lotion|losyon|serum|moisturi|крем|лосьон|сыворотк/i, 'cream'],
  [/sneaker|shoe|krossov|poyabzal|oyoq kiyim|туфл|кроссов|обув|кед/i, 'sneakers'],
  [/hoodie|xudi|sweatshirt|sviter|sweater|худи|свитер|толстовк/i, 'hoodie'],
  [/jeans|\bshim(i|\b)|pants|trouser|джинсы|брюк/i, 'jeans'],
  [/jacket|coat|denim|kurtka|palto|jinsi|куртк|пальто|джинсов/i, 'denim-jacket'],
  [/dress|ko.?yla(k|g)|платье/i, 'dress'],
  [/t-?shirt|shirt|futbolka|футболк|рубашк|кофт/i, 'tshirt'],
  [/\bcap\b|kepka|shapka|beysbolka|\bhat\b|кепк|шапк|бейсболк/i, 'cap'],
  [/watch|soat|час(ы|ов)/i, 'smart-watch'],
  [/speaker|karnay|dinamik|колонк|динамик/i, 'speaker'],
  [/laptop|notebook|noutbuk|macbook|ноутбук/i, 'laptop'],
  [/tablet|planshet|ipad|планшет/i, 'tablet'],
  [/phone|telefon|smartfon|телефон|смартфон/i, 'phone'],
  [/mouse|sichqoncha|мыш/i, 'mouse'],
  [/camera|kamera|fotoapparat|камер|фотоаппарат/i, 'camera'],
  [/keyboard|klaviatura|клавиатур/i, 'keyboard'],
  [/power ?bank|quvvat|zaryad|charger|пауэр|зарядн|аккумулятор/i, 'power-bank'],
  [/wallet|purse|hamyon|кошел|портмоне/i, 'wallet'],
  [/glass|ko.?zoynak|очк/i, 'sunglasses'],
  [/backpack|bag|ryukzak|sumka|рюкзак|сумк/i, 'backpack'],
  [/lamp|chiro(q|g)|lampa|ламп|светильник|торшер/i, 'lamp'],
  [/pillow|yosti(q|g)|cushion|подушк/i, 'pillow'],
  [/\bmug\b|\bcup\b|choynak|kettle|чайник|krujka|chashka|piyola|кружк|чашк/i, 'mug'],
  [/candle|\bsham(i|\b)|свеч/i, 'candle'],
  [/plant|o.?siml(ik|ig)|\bgul\b|flower|растен|цвет(ок|ы)/i, 'plant']
];
const CATEGORY_IMAGE_RULES = [
  // Aniqroq bo'limlar birinchi ("Uy hayvonlari" ≠ "Uy uchun", "Maishiy texnika" ≠ "Elektronika")
  [/poyabzal|footwear|shoes|обув/i, 'category-shoes'],
  [/bolalar|kids|child|детск|игрушк/i, 'category-kids'],
  [/maishiy|appliance|бытов/i, 'category-appliances'],
  [/oshxona|kitchen|кухн|посуд/i, 'category-kitchen'],
  [/kitob|kanselyar|book|stationer|книг|канцел/i, 'category-books'],
  [/hayvon|\bpets?\b|зоо|животн/i, 'category-pets'],
  [/zargar|jewel|ювелир|украшен/i, 'category-jewelry'],
  [/sayohat|travel|туризм|путешеств/i, 'category-travel'],
  [/beauty|go.?zallik|kosmetik|красот|космет/i, 'category-beauty'],
  [/cloth|kiyim|fashion|apparel|moda|одежд|мода/i, 'category-clothing'],
  [/home|\buy\b|uy uchun|house|interior|ro.?zg.?or|дом|интерьер/i, 'category-home'],
  [/sport|fitness|спорт|фитнес/i, 'category-sports'],
  [/electron|elektron|gadget|gadjet|tech|texnika|электрон|техник|гаджет/i, 'category-electronics'],
  [/accessor|aksessuar|аксессуар/i, 'wallet']
];
function guessImage(p) {
  for (const text of [p.name || '', `${p.name || ''} ${p.description || ''}`]) {
    for (const [rule, file] of NAME_IMAGE_RULES) if (rule.test(text)) return `${IMAGE_DIR}${file}.jpg`;
  }
  for (const [rule, file] of CATEGORY_IMAGE_RULES) if (rule.test(p.category_name || '')) return `${IMAGE_DIR}${file}.jpg`;
  return '';
}
function productImage(p) {
  let src = String(p.image || '').trim();
  if (src && !/^(https?:)?\/\//i.test(src) && !src.startsWith('/') && !src.startsWith('data:')) src = `/${src.replace(/^\.?\//, '')}`;
  return src || guessImage(p);
}
function imgTag(p, cls = '', lazy = true) {
  const src = productImage(p);
  if (!src) return `<div class="img-fallback ${cls}">${icon('package')}</div>`;
  const fallback = guessImage(p);
  return `<img data-img class="${cls}" src="${escapeHtml(src)}" data-fallback="${escapeHtml(fallback === src ? '' : fallback)}" alt="${escapeHtml(p.name)}"${lazy ? ' loading="lazy"' : ''} decoding="async">`;
}
// Rasm ochilmasa: avval nomiga mos rasm, u ham bo'lmasa — belgi.
document.addEventListener('error', (event) => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-img')) return;
  const fallback = img.dataset.fallback;
  if (fallback) {
    img.dataset.fallback = '';
    img.src = fallback;
    return;
  }
  const box = document.createElement('div');
  box.className = `img-fallback ${img.className}`;
  box.innerHTML = icon('package');
  img.replaceWith(box);
}, true);

// Har bir kategoriyaga alohida rasm: nomiga mos rasm band bo'lsa, shu bo'limdagi mahsulot rasmi olinadi.
function categoryImages(categories) {
  const used = new Set();
  return new Map(categories.map((c) => {
    const options = [guessImage({ name: '', category_name: c.name }), ...state.products.filter((p) => p.category_id === c.id).map(productImage)].filter(Boolean);
    const img = options.find((src) => !used.has(src)) || options[0] || '';
    used.add(img);
    return [c.id, img];
  }));
}

// ---------- Mavzu (yorug' / qorong'i / tizim) ----------
const themeMedia = window.matchMedia('(prefers-color-scheme: dark)');
let themeMode = store.get(KEYS.theme, 'system');
function applyTheme(mode, save = false) {
  themeMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'system';
  const resolved = themeMode === 'system' ? (themeMedia.matches ? 'dark' : 'light') : themeMode;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeMode = themeMode;
  $('#meta-theme-color')?.setAttribute('content', resolved === 'dark' ? '#08080f' : '#f4f5fb');
  $$('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === themeMode)));
  if (save) store.set(KEYS.theme, themeMode);
}
themeMedia.addEventListener('change', () => { if (themeMode === 'system') applyTheme('system'); });

function setCurrency(code) {
  state.currency = code === 'USD' ? 'USD' : 'UZS';
  store.set(KEYS.currency, state.currency);
  // Narx filtri boshqa valyutada kiritilgan bo'lsa, tozalanadi.
  state.filters.min = '';
  state.filters.max = '';
  $('#price-min').value = '';
  $('#price-max').value = '';
  renderCurrencyUi();
  if (state.loaded) renderAll();
  if ($('#cart-drawer').open) renderCart();
  if (state.modalRoute.startsWith('product/')) openProduct(Number(state.modalRoute.split('/')[1]), { keepScroll: true });
}
function renderCurrencyUi() {
  $$('[data-currency-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.currencySet === state.currency)));
  $$('[data-currency-label]').forEach((el) => { el.textContent = currencyLabel(); });
  const { usdUzs, date, source } = state.config.currency;
  $('#rate-note').textContent = `1 USD = ${groupDigits(Math.round(usdUzs))} so‘m · ${source === 'cbu' ? `Markaziy bank kursi${date ? `, ${date}` : ''}` : 'taxminiy kurs'}`;
  const { fee, freeFrom } = state.config.delivery;
  $('#announce-text').textContent = `${money(freeFrom)} dan ortiq xaridlarda bepul yetkazib berish · 14 kun ichida qaytarish`;
  $('#faq-delivery').textContent = `Kuryer orqali 1–3 kunda yetkazamiz: ${money(fee)}, ${money(freeFrom)} dan ortiq xaridda — bepul. Topshirish punktidan olib ketish har doim bepul.`;
  $('#chip-delivery').textContent = `${money(freeFrom)} dan bepul`;
}

// ---------- Bildirishnomalar ----------
function toast(message, type = 'info', action = null) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(type === 'success' ? 'check' : type === 'error' ? 'alert' : 'info')}<span>${escapeHtml(message)}</span>`;
  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 250);
  };
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label;
    button.addEventListener('click', () => { dismiss(); action.run(); });
    el.append(button);
  }
  box.append(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  timer = setTimeout(dismiss, type === 'error' ? 5000 : 3200);
}

// ---------- Dialoglar va marshrutlar (#/product/5, #/cart ...) ----------
const modal = $('#modal');
const modalContent = $('#modal-content');
const cartDrawer = $('#cart-drawer');
const MODAL_ROUTES = new Set(['product', 'checkout', 'orders', 'profile', 'addresses', 'favorites', 'compare', 'login', 'register']);

function updateScrollLock() {
  document.documentElement.classList.toggle('has-modal', $$('dialog[open]').length > 0);
}
function showDialog(dialog) {
  if (!dialog.open) dialog.showModal();
  updateScrollLock();
}
function currentRoute() {
  const match = location.hash.match(/^#\/([a-z]+)(?:\/(\d+))?$/);
  return match ? { name: match[1], id: match[2] ? Number(match[2]) : null } : null;
}
function clearRoute() {
  if (location.hash.startsWith('#/')) history.replaceState(null, '', location.pathname + location.search);
}
function go(hash) {
  if (location.hash === hash) handleRoute();
  else location.hash = hash;
}
$$('dialog').forEach((dialog) => {
  let downOnBackdrop = false;
  dialog.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === dialog; });
  dialog.addEventListener('click', (e) => {
    if ((e.target === dialog && downOnBackdrop) || e.target.closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    updateScrollLock();
    const route = currentRoute();
    if (dialog === modal) {
      state.modalRoute = '';
      modal.dataset.size = '';
      if (route && MODAL_ROUTES.has(route.name)) clearRoute();
      renderCompareBar();
    }
    if (dialog === cartDrawer && route && route.name === 'cart') clearRoute();
  });
});
function openModal(html, size = '', route = '') {
  modal.dataset.size = size;
  state.modalRoute = route;
  modalContent.innerHTML = html;
  showDialog(modal);
  $('.modal-inner', modal).scrollTop = 0;
}
const loadingHtml = (text = 'Yuklanmoqda…') => `<div class="empty"><span class="btn btn-soft" aria-busy="true"><span class="spinner"></span> ${escapeHtml(text)}</span></div>`;
const errorHtml = (message) => `<div class="empty"><div class="empty-icon">${icon('alert')}</div><h3>Xatolik</h3><p>${escapeHtml(message)}</p></div>`;

function handleRoute() {
  const route = currentRoute();
  if (!route) {
    if (modal.open) modal.close();
    if (cartDrawer.open) cartDrawer.close();
    return;
  }
  if (route.name === 'cart') {
    if (modal.open) modal.close();
    openCart();
    return;
  }
  if (!MODAL_ROUTES.has(route.name)) { clearRoute(); return; }
  if (cartDrawer.open) cartDrawer.close();
  closeMenus();
  ({
    product: () => (route.id ? openProduct(route.id) : clearRoute()),
    checkout: openCheckout,
    orders: openOrders,
    profile: () => openProfile(),
    addresses: () => openProfile({ focus: 'addresses' }),
    favorites: openFavorites,
    compare: openCompare,
    login: () => openAuth('login'),
    register: () => openAuth('register')
  })[route.name]();
}
window.addEventListener('hashchange', handleRoute);

// ---------- Savatcha ----------
const cartQty = (id) => (state.cart.find((i) => i.productId === id) || {}).quantity || 0;
const maxQty = (p) => Math.max(0, Math.min(99, Number(p.stock) || 0));
function saveCart() { store.set(KEYS.cart, state.cart); }
function setQty(id, qty) {
  const p = state.byId.get(id);
  const limit = p ? maxQty(p) : 99;
  const quantity = Math.max(0, Math.min(limit, Math.floor(qty)));
  const row = state.cart.find((i) => i.productId === id);
  if (!quantity) state.cart = state.cart.filter((i) => i.productId !== id);
  else if (row) row.quantity = quantity;
  else state.cart.push({ productId: id, quantity });
  saveCart();
  refreshCartUi(id);
}
function addToCart(id, qty = 1, { quiet = false } = {}) {
  const p = state.byId.get(id);
  if (!p) return false;
  if (p.stock <= 0) { toast('Bu mahsulot hozircha tugagan.', 'error'); return false; }
  const current = cartQty(id);
  if (current >= maxQty(p)) { toast(`Omborda faqat ${p.stock} ta bor.`, 'info'); return false; }
  setQty(id, current + qty);
  if (!quiet) toast(`“${p.name}” savatchaga qo‘shildi.`, 'success', { label: 'Savatcha', run: () => go('#/cart') });
  return true;
}
function refreshCartUi(id) {
  renderCounts();
  const p = state.byId.get(id);
  if (p) {
    $$(`[data-cart-slot="${id}"]`).forEach((el) => { el.innerHTML = cartControl(p); });
    $$(`[data-pd-actions="${id}"]`).forEach((el) => { el.innerHTML = pdActionsHtml(p); });
  }
  if (cartDrawer.open) renderCart();
}
function cartLines() {
  return state.cart.map((item) => {
    const p = state.byId.get(item.productId);
    return p ? { p, quantity: item.quantity, total: p.price * item.quantity } : null;
  }).filter(Boolean);
}
function cartTotals(deliveryMethod = 'courier') {
  const lines = cartLines();
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const subtotal = Math.round(lines.reduce((s, l) => s + l.total, 0) * 100) / 100;
  const promo = state.promo;
  const promoValid = Boolean(promo && subtotal >= promo.min_total);
  const discount = promoValid ? Math.round(subtotal * promo.percent) / 100 : 0;
  const { fee, freeFrom } = state.config.delivery;
  const delivery = deliveryMethod === 'pickup' || !count || subtotal - discount >= freeFrom ? 0 : fee;
  return { lines, count, subtotal, discount, delivery, total: Math.round((subtotal - discount + delivery) * 100) / 100, promoValid };
}
// Katalog yangilanganda: mavjud bo'lmagan mahsulotlar olib tashlanadi, miqdor ombordagi songa moslanadi.
function pruneCart() {
  let changed = false;
  state.cart = state.cart.filter((item) => {
    const p = state.byId.get(item.productId);
    if (!p || p.stock <= 0) { changed = true; return false; }
    if (item.quantity > maxQty(p)) { item.quantity = maxQty(p); changed = true; }
    return true;
  });
  if (changed) {
    saveCart();
    toast('Savatcha yangilandi: ayrim mahsulotlar tugagan yoki miqdori kamaygan.', 'info');
  }
}

// ---------- Sevimlilar ----------
function saveFavorites() { store.set(KEYS.favorites, [...state.favorites]); }
function favButton(p, extraClass = '') {
  const on = state.favorites.has(p.id);
  return `<button class="fav-btn ${extraClass}" type="button" data-fav="${p.id}" aria-pressed="${on}" aria-label="${on ? 'Sevimlilardan olib tashlash' : 'Sevimlilarga qo‘shish'}: ${escapeHtml(p.name)}">${icon('heart')}</button>`;
}
function updateFavButtons() {
  $$('[data-fav]').forEach((b) => {
    const on = state.favorites.has(Number(b.dataset.fav));
    b.setAttribute('aria-pressed', String(on));
    const name = state.byId.get(Number(b.dataset.fav))?.name || '';
    b.setAttribute('aria-label', `${on ? 'Sevimlilardan olib tashlash' : 'Sevimlilarga qo‘shish'}: ${name}`);
  });
}
async function toggleFavorite(id, button) {
  const on = !state.favorites.has(id);
  if (on) state.favorites.add(id); else state.favorites.delete(id);
  saveFavorites();
  updateFavButtons();
  renderCounts();
  if (button) { button.classList.remove('pop'); void button.offsetWidth; button.classList.add('pop'); }
  toast(on ? 'Sevimlilarga qo‘shildi.' : 'Sevimlilardan olib tashlandi.', on ? 'success' : 'info');
  if (state.modalRoute === 'favorites') renderFavorites();
  if (state.auth) {
    try {
      if (on) await api('/api/favorites', { method: 'POST', body: { productId: id } });
      else await api(`/api/favorites/${id}`, { method: 'DELETE' });
    } catch { /* lokal saqlangan, keyingi kirishda sinxronlanadi */ }
  }
}
async function syncFavorites() {
  if (!state.auth) return;
  try {
    const local = [...state.favorites];
    const ids = local.length ? await api('/api/favorites', { method: 'POST', body: { productIds: local } }) : await api('/api/favorites');
    state.favorites = new Set(ids.map(Number));
    saveFavorites();
    renderCounts();
    updateFavButtons();
  } catch { /* tarmoq xatosi — lokal ro'yxat qoladi */ }
}

// ---------- Solishtirish (4 tagacha mahsulot) ----------
function compareButton(p, extraClass = '') {
  const on = state.compare.includes(p.id);
  return `<button class="cmp-btn ${extraClass}" type="button" data-compare="${p.id}" aria-pressed="${on}" aria-label="${on ? 'Solishtirishdan olib tashlash' : 'Solishtirishga qo‘shish'}: ${escapeHtml(p.name)}" title="Solishtirish">${icon('compare')}</button>`;
}
function toggleCompare(id) {
  const on = !state.compare.includes(id);
  if (on && state.compare.length >= COMPARE_MAX) {
    toast(`Ko‘pi bilan ${COMPARE_MAX} ta mahsulotni solishtirish mumkin.`, 'info', { label: 'Ko‘rish', run: () => go('#/compare') });
    return;
  }
  state.compare = on ? [...state.compare, id] : state.compare.filter((x) => x !== id);
  store.set(KEYS.compare, state.compare);
  updateCompareUi();
  if (on) toast('Solishtirishga qo‘shildi.', 'success', state.compare.length > 1 ? { label: 'Solishtirish', run: () => go('#/compare') } : null);
  if (state.modalRoute === 'compare') renderCompare();
}
function updateCompareUi() {
  $$('[data-compare]').forEach((b) => {
    const id = Number(b.dataset.compare);
    const on = state.compare.includes(id);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', `${on ? 'Solishtirishdan olib tashlash' : 'Solishtirishga qo‘shish'}: ${state.byId.get(id)?.name || ''}`);
  });
  renderCompareBar();
  renderCounts();
  renderAccount();
}
function renderCompareBar() {
  const bar = $('#compare-bar');
  const items = state.compare.map((id) => state.byId.get(id)).filter(Boolean);
  const show = items.length > 0 && state.modalRoute !== 'compare';
  bar.hidden = !show;
  document.documentElement.classList.toggle('has-compare', show);
  if (!show) return;
  const empty = Array.from({ length: COMPARE_MAX - items.length }, () => '<span class="compare-thumb is-empty" aria-hidden="true"></span>').join('');
  bar.innerHTML = `<div class="compare-thumbs">${items.map((p) => `<span class="compare-thumb">${imgTag(p)}<button type="button" data-compare="${p.id}" aria-label="Olib tashlash: ${escapeHtml(p.name)}">${icon('x')}</button></span>`).join('')}${empty}</div>
    <a class="btn btn-primary btn-sm" href="#/compare">${icon('compare', 'icon-sm')} Solishtirish <span class="compare-n">${items.length}</span></a>
    <button class="icon-btn icon-btn-sm" type="button" data-action="compare-clear" aria-label="Solishtirish ro‘yxatini tozalash" title="Tozalash">${icon('trash', 'icon-sm')}</button>`;
}
function openCompare() {
  openModal('<h2 class="modal-title">Mahsulotlarni solishtirish</h2><div id="compare-body"></div>', 'xl', 'compare');
  renderCompare();
  renderCompareBar();
}
function renderCompare() {
  const body = $('#compare-body');
  if (!body) return;
  const items = state.compare.map((id) => state.byId.get(id)).filter(Boolean);
  if (!items.length) {
    body.innerHTML = `<div class="empty"><div class="empty-icon">${icon('compare')}</div><h3>Solishtirish ro‘yxati bo‘sh</h3>
      <p>Mahsulot kartochkasidagi ${icon('compare', 'icon-sm')} belgisini bosing — 4 tagacha mahsulotni narxi, reytingi va xususiyatlari bo‘yicha yonma-yon ko‘rasiz.</p>
      <a class="btn btn-primary" href="#products" data-close>Katalogga o‘tish</a></div>`;
    return;
  }
  const specKeys = [...new Set(items.flatMap((p) => Object.keys(p.specs || {})))];
  const minPrice = Math.min(...items.map((p) => p.price));
  const maxRating = Math.max(...items.map((p) => (p.reviews_count ? p.rating : 0)));
  // [nomi, qiymat (taqqoslash uchun), html, eng yaxshisi]
  const rows = [
    ['Narx', (p) => p.price, (p) => `<b>${money(p.price)}</b>${p.old_price ? `<s>${money(p.old_price)}</s>` : ''}`, (p) => items.length > 1 && p.price === minPrice],
    ['Chegirma', (p) => discountPercent(p), (p) => (discountPercent(p) ? `<span class="tag tag-sale">−${discountPercent(p)}%</span>` : '—')],
    ['Reyting', (p) => (p.reviews_count ? p.rating : 0), (p) => (p.reviews_count ? `<span class="rating">${icon('star')} ${p.rating.toFixed(1)} <span>(${p.reviews_count})</span></span>` : '<span class="muted">Baho yo‘q</span>'), (p) => items.length > 1 && maxRating > 0 && p.reviews_count && p.rating === maxRating],
    ['Kategoriya', (p) => p.category_name, (p) => escapeHtml(p.category_name || '—')],
    ['Mavjudligi', (p) => (p.stock > 0 ? 1 : 0), (p) => (p.stock > 0 ? `<span class="in-stock">${icon('check', 'icon-sm')} Sotuvda bor</span>` : '<span class="muted">Tugagan</span>')],
    ...specKeys.map((key) => [key, (p) => (p.specs || {})[key] || '', (p) => escapeHtml((p.specs || {})[key] || '—')])
  ];
  const diffOnly = Boolean(store.get('shop-compare-diff', false));
  body.innerHTML = `
    <div class="compare-tools">
      <label class="switch"><input type="checkbox" id="compare-diff"${diffOnly ? ' checked' : ''}><span class="switch-track"></span>Faqat farqlarni ko‘rsatish</label>
      <button class="text-btn" type="button" data-action="compare-clear">Ro‘yxatni tozalash</button>
    </div>
    <div class="compare-wrap${diffOnly ? ' diff-only' : ''}" id="compare-wrap">
      <table class="compare-table">
        <thead><tr><th scope="col"><span class="sr-only">Xususiyat</span></th>
          ${items.map((p) => `<th scope="col"><div class="compare-head">
            <button class="icon-btn icon-btn-sm compare-remove" type="button" data-compare="${p.id}" aria-label="Olib tashlash: ${escapeHtml(p.name)}">${icon('x', 'icon-sm')}</button>
            <a href="#/product/${p.id}" class="compare-img" tabindex="-1" aria-hidden="true">${imgTag(p)}</a>
            <a href="#/product/${p.id}" class="compare-name">${escapeHtml(p.name)}</a>
            <div class="cart-slot" data-cart-slot="${p.id}">${cartControl(p)}</div></div></th>`).join('')}
          ${items.length < COMPARE_MAX ? `<th scope="col" class="compare-add"><a href="#products" data-close>${icon('plus')}<span>Mahsulot qo‘shish</span></a></th>` : ''}
        </tr></thead>
        <tbody>${rows.map(([label, value, html, best]) => {
          const same = items.length > 1 && new Set(items.map((p) => String(value(p)))).size === 1;
          return `<tr class="${same ? 'is-same' : ''}"><th scope="row">${escapeHtml(label)}</th>${items.map((p) => `<td class="${best && best(p) ? 'is-best' : ''}">${html(p)}</td>`).join('')}${items.length < COMPARE_MAX ? '<td></td>' : ''}</tr>`;
        }).join('')}</tbody>
      </table>
    </div>
    ${items.length === 1 ? '<p class="muted compare-note">Solishtirish uchun yana kamida bitta mahsulot qo‘shing.</p>' : ''}`;
  $('#compare-diff').addEventListener('change', (e) => {
    store.set('shop-compare-diff', e.target.checked);
    $('#compare-wrap').classList.toggle('diff-only', e.target.checked);
  });
}

// ---------- Hisob ----------
function setAuth(result) {
  state.auth = { token: result.token, user: result.user };
  store.set(KEYS.auth, state.auth);
  renderAccount();
}
function logout({ silent = false } = {}) {
  state.auth = null;
  state.addresses = null;
  store.remove(KEYS.auth);
  state.favorites = new Set();
  saveFavorites();
  renderAccount();
  renderCounts();
  updateFavButtons();
  if (['orders', 'profile', 'addresses', 'checkout'].includes(state.modalRoute)) modal.close();
  if (!silent) toast('Hisobdan chiqdingiz.', 'info');
}
function sessionExpired() {
  if (!state.auth) return;
  logout({ silent: true });
  toast('Sessiya muddati tugadi. Iltimos, qaytadan kiring.', 'info');
}
async function validateSession() {
  if (!state.auth) return;
  try {
    const { user } = await api('/api/auth/me');
    state.auth.user = user;
    store.set(KEYS.auth, state.auth);
    renderAccount();
    syncFavorites();
  } catch { /* 401 bo'lsa sessionExpired() allaqachon chaqirilgan */ }
}
function renderAccount() {
  const user = state.auth && state.auth.user;
  $('#account-avatar').innerHTML = user ? escapeHtml(initials(user.full_name)) : icon('user', 'icon-sm');
  $('#account-name').textContent = user ? firstName(user.full_name) : 'Kirish';
  $('#account-button').setAttribute('aria-label', user ? `Hisob: ${user.full_name}` : 'Kirish yoki ro‘yxatdan o‘tish');
  const favCount = state.favorites.size;
  $('#account-menu').innerHTML = user
    ? `<div class="menu-user"><b>${escapeHtml(user.full_name)}</b><small>${escapeHtml(user.email)}</small></div>
       <a class="menu-item" href="#/profile">${icon('user')} Profil</a>
       <a class="menu-item" href="#/orders">${icon('package')} Buyurtmalarim</a>
       <a class="menu-item" href="#/favorites">${icon('heart')} Sevimlilar${favCount ? `<span class="badge-count">${favCount}</span>` : ''}</a>
       <a class="menu-item" href="#/addresses">${icon('pin')} Manzillarim</a>
       <a class="menu-item" href="#/compare">${icon('compare')} Solishtirish${state.compare.length ? `<span class="badge-count">${state.compare.length}</span>` : ''}</a>
       <div class="menu-sep"></div>
       <button class="menu-item danger" type="button" data-action="logout">${icon('logout')} Chiqish</button>`
    : `<a class="menu-item" href="#/login">${icon('user')} Kirish</a>
       <a class="menu-item" href="#/register">${icon('sparkles')} Ro‘yxatdan o‘tish</a>
       <div class="menu-sep"></div>
       <a class="menu-item" href="#/orders">${icon('package')} Buyurtmalarim</a>
       <a class="menu-item" href="#/favorites">${icon('heart')} Sevimlilar</a>
       <a class="menu-item" href="#/compare">${icon('compare')} Solishtirish${state.compare.length ? `<span class="badge-count">${state.compare.length}</span>` : ''}</a>`;
  $('#drawer-account').innerHTML = user
    ? `<a class="drawer-user" href="#/profile" data-close><span class="avatar">${escapeHtml(initials(user.full_name))}</span><span><b>${escapeHtml(user.full_name)}</b><small>${escapeHtml(user.email)}</small></span></a>`
    : `<div class="drawer-user"><span class="avatar">${icon('user', 'icon-sm')}</span><span><b>Xush kelibsiz!</b><small><a href="#/login" data-close class="text-btn">Kirish</a> yoki <a href="#/register" data-close class="text-btn">ro‘yxatdan o‘tish</a></small></span></div>`;
}

// ---------- Hisoblagichlar ----------
function renderCounts() {
  const values = { cart: state.cart.reduce((s, i) => s + i.quantity, 0), favorites: state.favorites.size, compare: state.compare.length };
  $$('[data-count]').forEach((el) => {
    const value = values[el.dataset.count] || 0;
    const prev = el.textContent;
    el.textContent = value > 99 ? '99+' : String(value);
    el.hidden = value === 0;
    if (prev !== el.textContent && value) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  });
  $('#cart-button').setAttribute('aria-label', `Savatcha: ${values.cart} ta mahsulot`);
}

// ---------- Mahsulot kartochkasi ----------
function ratingHtml(p) {
  if (!p.reviews_count) return '';
  return `<div class="rating" aria-label="Reyting ${p.rating} / 5">${icon('star')} ${p.rating.toFixed(1)} <span>(${p.reviews_count})</span></div>`;
}
function stockNote(p) {
  if (p.stock <= 0) return '<div class="stock-note stock-out">Hozircha tugagan</div>';
  if (p.stock <= 5) return `<div class="stock-note stock-low">Faqat ${p.stock} ta qoldi</div>`;
  return '';
}
function priceHtml(p) {
  return `<div class="price${p.old_price ? ' is-sale' : ''}"><strong>${money(p.price)}</strong>${p.old_price ? `<s>${money(p.old_price)}</s>` : ''}</div>`;
}
function badgesHtml(p, { sale: withSale = true } = {}) {
  const sale = withSale ? discountPercent(p) : 0;
  return [
    sale ? `<span class="tag tag-sale">−${sale}%</span>` : '',
    state.hitIds.has(p.id) ? '<span class="tag tag-hit">Xit</span>' : '',
    state.newIds.has(p.id) ? '<span class="tag tag-new">Yangi</span>' : ''
  ].join('');
}
function cartControl(p) {
  if (p.stock <= 0) return '<span class="sold-out-btn">Tugagan</span>';
  const q = cartQty(p.id);
  if (!q) return `<button class="add-btn" type="button" data-add="${p.id}" aria-label="Savatchaga qo‘shish: ${escapeHtml(p.name)}">${icon('bag')}<span>Savatchaga</span></button>`;
  return `<div class="stepper" role="group" aria-label="${escapeHtml(p.name)}: miqdor">
    <button type="button" data-dec="${p.id}" aria-label="Kamaytirish">${icon(q === 1 ? 'trash' : 'minus')}</button>
    <output aria-live="polite">${q}</output>
    <button type="button" data-inc="${p.id}" aria-label="Ko‘paytirish"${q >= maxQty(p) ? ' disabled' : ''}>${icon('plus')}</button>
  </div>`;
}
function productCard(p, { lazy = true } = {}) {
  return `<article class="product-card${p.stock <= 0 ? ' is-out' : ''}" data-id="${p.id}">
    <div class="product-media">
      <a href="#/product/${p.id}" tabindex="-1" aria-hidden="true">${imgTag(p, '', lazy)}</a>
      <div class="product-badges">${badgesHtml(p)}</div>
      ${favButton(p)}${compareButton(p)}
    </div>
    <div class="product-body">
      <span class="product-cat">${escapeHtml(p.category_name || 'Mahsulot')}</span>
      <h3 class="product-title"><a href="#/product/${p.id}">${escapeHtml(p.name)}</a></h3>
      ${ratingHtml(p)}
      <p class="product-desc">${escapeHtml(p.description)}</p>
      ${stockNote(p)}
      <div class="product-foot">${priceHtml(p)}<div class="cart-slot" data-cart-slot="${p.id}">${cartControl(p)}</div></div>
    </div>
  </article>`;
}
const skeletonCards = (n) => Array.from({ length: n }, () => '<div class="skeleton-card" aria-hidden="true"><div class="sk-media"></div><div class="sk-body"><span class="skeleton-line short"></span><span class="skeleton-line"></span><span class="skeleton-line short"></span></div></div>').join('');

// ---------- Katalog: filtrlash va saralash ----------
function setProducts(list) {
  state.products = list.map((p) => ({
    ...p,
    price: Number(p.price) || 0,
    old_price: p.old_price != null && Number(p.old_price) > Number(p.price) ? Number(p.old_price) : null,
    stock: Number(p.stock ?? 0),
    rating: Number(p.rating || 0),
    reviews_count: Number(p.reviews_count || 0),
    sold_count: Number(p.sold_count || 0),
    specs: p.specs && typeof p.specs === 'object' ? p.specs : {},
    _search: norm(`${p.name} ${p.description || ''} ${p.category_name || ''}`)
  }));
  state.byId = new Map(state.products.map((p) => [p.id, p]));
  state.hitIds = new Set([...state.products].filter((p) => p.sold_count > 0).sort((a, b) => b.sold_count - a.sold_count).slice(0, 4).map((p) => p.id));
  const monthAgo = Date.now() - 30 * 24 * 3600 * 1000;
  state.newIds = new Set([...state.products].sort((a, b) => b.id - a.id).slice(0, 4).filter((p) => new Date(p.created_at).getTime() > monthAgo && state.products.length > 8).map((p) => p.id));
}
function mergeProduct(detail) {
  const p = state.byId.get(detail.id);
  if (!p) return;
  Object.assign(p, {
    price: Number(detail.price), old_price: detail.old_price ? Number(detail.old_price) : null, stock: Number(detail.stock),
    rating: Number(detail.rating || 0), reviews_count: Number(detail.reviews_count || 0), sold_count: Number(detail.sold_count || 0),
    specs: detail.specs && typeof detail.specs === 'object' ? detail.specs : p.specs
  });
}
const SORTERS = {
  popular: (a, b) => b.sold_count - a.sold_count || b.rating - a.rating || b.id - a.id,
  new: (a, b) => b.id - a.id,
  price_asc: (a, b) => a.price - b.price || b.id - a.id,
  price_desc: (a, b) => b.price - a.price || b.id - a.id,
  discount: (a, b) => discountPercent(b) - discountPercent(a) || b.id - a.id,
  rating: (a, b) => b.rating - a.rating || b.reviews_count - a.reviews_count || b.id - a.id,
  name: (a, b) => a.name.localeCompare(b.name, 'uz')
};
function matchesQuery(p, q) {
  return !q || q.split(' ').every((w) => p._search.includes(w));
}
// Qidiruv so'zi bo'lsa — aqlli qidiruv (search.js): kirill/lotin, sinonimlar, imlo xatolari, moslik bo'yicha tartib.
function filteredProducts() {
  const f = state.filters;
  const min = f.min !== '' && Number(f.min) >= 0 ? toBase(Number(f.min)) : null;
  const max = f.max !== '' && Number(f.max) > 0 ? toBase(Number(f.max)) : null;
  const base = state.products.filter((p) => (!f.category || p.category_id === f.category)
    && (min == null || p.price >= min - 0.005)
    && (max == null || p.price <= max + 0.005)
    && (!f.inStock || p.stock > 0)
    && (!f.sale || p.old_price)
    && (!f.topRated || (p.reviews_count > 0 && p.rating >= 4)));
  state.searchMeta = { suggestion: null, partial: false };
  const sorter = SORTERS[f.sort];
  if (!f.q.trim()) return base.sort(sorter || SORTERS.popular);
  if (!smartSearch) return base.filter((p) => matchesQuery(p, norm(f.q))).sort(sorter || SORTERS.popular);
  const found = smartSearch.search(base, f.q);
  state.searchMeta = { suggestion: found.suggestion, partial: found.partial };
  const list = found.items.map((item) => item.product);
  return sorter ? list.sort(sorter) : list; // "relevance" — moslik tartibi saqlanadi
}
function activeFilterCount() {
  const f = state.filters;
  return [f.category, f.min, f.max, f.inStock, f.sale, f.topRated].filter((v) => v !== '' && v !== false).length;
}
function searchHintHtml(list) {
  const { suggestion, partial } = state.searchMeta;
  const q = state.filters.q.trim();
  if (!q || !list.length || (!suggestion && !partial)) return '';
  if (suggestion) {
    return `${icon('sparkles', 'icon-sm')}<span>Siz buni nazarda tutdingizmi: <button class="text-btn" type="button" data-search="${escapeHtml(suggestion)}">${escapeHtml(suggestion)}</button>?</span>`;
  }
  return `${icon('info', 'icon-sm')}<span>“${escapeHtml(q)}” bo‘yicha barcha so‘zlar mos kelmadi — qisman mos mahsulotlar ko‘rsatilmoqda.</span>`;
}
function emptySearchHtml() {
  const q = state.filters.q.trim();
  const { suggestion } = state.searchMeta;
  const popular = popularSearchTerms().slice(0, 6);
  return `<div class="empty"><div class="empty-icon">${icon('search')}</div>
    <h3>${q ? `“${escapeHtml(q)}” bo‘yicha hech narsa topilmadi` : 'Hech narsa topilmadi'}</h3>
    ${suggestion ? `<p>Siz buni nazarda tutdingizmi: <button class="text-btn" type="button" data-search="${escapeHtml(suggestion)}">${escapeHtml(suggestion)}</button>?</p>` : '<p>Qidiruv so‘zini yoki filtrlarni o‘zgartirib ko‘ring. Ruscha va inglizcha nomlar ham tushuniladi.</p>'}
    ${q && popular.length ? `<div class="chip-row">${popular.map((term) => `<button class="chip" type="button" data-search="${escapeHtml(term)}">${escapeHtml(term)}</button>`).join('')}</div>` : ''}
    <button class="btn btn-soft" type="button" data-action="reset-filters">Filtrlarni tozalash</button></div>`;
}
function renderCatalog() {
  const grid = $('#product-grid');
  if (!state.loaded) return;
  const list = filteredProducts();
  const shown = list.slice(0, state.visible);
  grid.classList.toggle('is-list', state.view === 'list');
  grid.setAttribute('aria-busy', 'false');
  grid.innerHTML = shown.length ? shown.map((p) => productCard(p)).join('') : (state.products.length
    ? emptySearchHtml()
    : `<div class="empty"><div class="empty-icon">${icon('package')}</div><h3>Hozircha mahsulotlar yo‘q</h3><p>Tez orada yangi mahsulotlar qo‘shiladi.</p></div>`);
  const hint = searchHintHtml(list);
  $('#search-hint').hidden = !hint;
  $('#search-hint').innerHTML = hint;
  $('#result-count').textContent = `${list.length} ta mahsulot`;
  const rest = list.length - shown.length;
  const more = $('#load-more');
  more.hidden = rest <= 0;
  more.textContent = `Yana ko‘rsatish (${rest})`;
  renderFilterBar();
  $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  renderActiveFilters();
  renderFilterCategories();
}
function renderActiveFilters() {
  const f = state.filters;
  const chips = [];
  const cat = f.category && state.categories.find((c) => c.id === f.category);
  if (cat) chips.push(['category', cat.name]);
  if (f.q) chips.push(['q', `“${f.q}”`]);
  if (f.min !== '') chips.push(['min', `${f.min} ${currencyLabel()} dan`]);
  if (f.max !== '') chips.push(['max', `${f.max} ${currencyLabel()} gacha`]);
  if (f.inStock) chips.push(['inStock', 'Sotuvda bor']);
  if (f.sale) chips.push(['sale', 'Chegirmada']);
  if (f.topRated) chips.push(['topRated', 'Reyting 4★ va yuqori']);
  $('#active-filters').innerHTML = chips.map(([key, label]) => `<button class="chip" type="button" data-remove-filter="${key}" aria-label="Filtrni olib tashlash: ${escapeHtml(label)}">${escapeHtml(label)} ${icon('x')}</button>`).join('');
}
function setFilter(patch, { scroll = false } = {}) {
  // Qidiruvda standart tartib — "mosligi bo'yicha"; qidiruv tozalansa — "ommabop".
  if ('q' in patch && !('sort' in patch)) {
    if (patch.q && state.filters.sort === 'popular') patch.sort = 'relevance';
    if (!patch.q && state.filters.sort === 'relevance') patch.sort = 'popular';
  }
  Object.assign(state.filters, patch);
  state.visible = PAGE_SIZE;
  syncFilterInputs();
  renderCatalog();
  if (scroll) document.getElementById('products').scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}
function syncFilterInputs() {
  const f = state.filters;
  if ($('#catalog-search').value !== f.q) $('#catalog-search').value = f.q;
  $('#sort-relevance').hidden = !f.q;
  $('#sort-relevance').disabled = !f.q;
  $('#sort-select').value = f.sort === 'relevance' && !f.q ? 'popular' : f.sort;
  if ($('#price-min').value !== String(f.min)) $('#price-min').value = f.min;
  if ($('#price-max').value !== String(f.max)) $('#price-max').value = f.max;
  $('#filter-stock').checked = f.inStock;
  $('#filter-sale').checked = f.sale;
  $('#filter-rated').checked = f.topRated;
}
function resetFilters() {
  setFilter({ q: '', category: '', min: '', max: '', inStock: false, sale: false, topRated: false });
  $('#search-input').value = '';
}

// ---------- Kategoriyalar ----------
function visibleCategories() {
  const counts = new Map();
  state.products.forEach((p) => counts.set(p.category_id, (counts.get(p.category_id) || 0) + 1));
  return state.categories.map((c) => ({ ...c, count: counts.get(c.id) || 0 })).filter((c) => c.count > 0);
}
function renderCategories() {
  const cats = visibleCategories();
  const images = categoryImages(cats);
  $('#category-grid').innerHTML = cats.length
    ? cats.map((c) => {
      const img = images.get(c.id);
      return `<button class="category-tile${state.filters.category === c.id ? ' is-active' : ''}" type="button" data-category="${c.id}">
        ${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" data-img data-fallback="">` : ''}
        <span class="category-go">${icon('arrow-right', 'icon-sm')}</span>
        <b>${escapeHtml(c.name)}</b><small>${c.count} ta mahsulot</small>
      </button>`;
    }).join('')
    : '<p class="muted">Kategoriyalar hali qo‘shilmagan.</p>';
  $('#mega-categories').innerHTML = cats.map((c) => `<a class="mega-cat" href="#products" data-category-link="${c.id}" data-mega-cat="${c.id}">
      <img src="${escapeHtml(images.get(c.id))}" alt="" loading="lazy" data-img data-fallback="">
      <span><b>${escapeHtml(c.name)}</b><small>${c.count} ta mahsulot</small></span>${icon('chevron-right', 'icon-sm')}</a>`).join('');
  renderMegaPanel(megaCategory);
  $('#footer-categories').innerHTML = cats.slice(0, 8).map((c) => `<li><a href="#products" data-category-link="${c.id}">${escapeHtml(c.name)}</a></li>`).join('')
    + (cats.length > 8 ? `<li><a href="#categories">Barcha bo‘limlar (${cats.length})</a></li>` : '');
  $('#drawer-categories').innerHTML = cats.map((c) => `<a class="chip" href="#products" data-close data-category-link="${c.id}">${escapeHtml(c.name)} <small>${c.count}</small></a>`).join('');
  $('#stat-products').textContent = String(state.products.length);
  $('#stat-categories').textContent = String(cats.length);
}
// Katalog menyusi: tanlangan bo'limning ommabop mahsulotlari (sichqoncha bo'lim ustiga borganda almashadi).
let megaCategory = 0;
function renderMegaPanel(categoryId) {
  const cats = visibleCategories();
  const c = cats.find((x) => x.id === categoryId) || cats[0];
  const panel = $('#mega-panel');
  if (!c) { panel.innerHTML = ''; return; }
  megaCategory = c.id;
  $$('#mega-categories .mega-cat').forEach((el) => el.classList.toggle('is-active', Number(el.dataset.megaCat) === c.id));
  const items = state.products.filter((p) => p.category_id === c.id).sort(SORTERS.popular).slice(0, 8);
  panel.innerHTML = `<div class="mega-panel-head"><h3>${escapeHtml(c.name)}</h3>
      <a href="#products" class="link-arrow" data-category-link="${c.id}">Barchasi (${c.count}) ${icon('arrow-right', 'icon-sm')}</a></div>
    <div class="mega-products">${items.map((p) => `<a class="mega-product" href="#/product/${p.id}">
      <span class="mega-product-media">${imgTag(p)}${discountPercent(p) ? `<span class="tag tag-sale">−${discountPercent(p)}%</span>` : ''}</span>
      <span class="mega-product-name">${escapeHtml(p.name)}</span><b>${money(p.price)}</b></a>`).join('')}</div>`;
}
// Filtr menyulari qatori: tugmalarda tanlangan qiymat ko'rinadi.
function renderFilterBar() {
  const f = state.filters;
  const cat = f.category ? state.categories.find((c) => c.id === f.category) : null;
  $('#cat-dd-label').textContent = cat ? cat.name : 'Kategoriya';
  $('#cat-dd-btn').classList.toggle('is-active', Boolean(cat));
  const hasPrice = f.min !== '' || f.max !== '';
  const fmt = (v) => Number(v).toLocaleString('ru-RU').replace(/,/g, ' ');
  $('#price-dd-label').textContent = !hasPrice ? 'Narx'
    : f.min !== '' && f.max !== '' ? `${fmt(f.min)} – ${fmt(f.max)}`
      : f.min !== '' ? `${fmt(f.min)} dan` : `${fmt(f.max)} gacha`;
  $('#price-dd-btn').classList.toggle('is-active', hasPrice);
  $('#price-clear').hidden = !hasPrice;
  $('#filters-reset').hidden = !activeFilterCount();
}
function renderFilterCategories() {
  const cats = visibleCategories();
  const all = state.products.length;
  $('#filter-categories').innerHTML = [`<button class="filter-option" type="button" data-filter-category="" aria-pressed="${state.filters.category === ''}">Barchasi <small>${all}</small></button>`]
    .concat(cats.map((c) => `<button class="filter-option" type="button" data-filter-category="${c.id}" aria-pressed="${state.filters.category === c.id}">${escapeHtml(c.name)} <small>${c.count}</small></button>`)).join('');
  $$('.category-tile[data-category]').forEach((t) => t.classList.toggle('is-active', Number(t.dataset.category) === state.filters.category));
}

// ---------- Hero vitrinasi ----------
const showcase = { items: [], index: 0, timer: null, paused: false };
function renderShowcase() {
  const box = $('#showcase');
  if (!showcase.items.length) {
    const sale = state.products.filter((p) => p.old_price && p.stock > 0).sort(SORTERS.discount);
    const popular = state.products.filter((p) => p.stock > 0).sort(SORTERS.popular);
    showcase.items = [...new Map([...sale, ...popular].map((p) => [p.id, p])).values()].slice(0, 5);
  }
  if (!showcase.items.length) { box.hidden = true; return; }
  box.hidden = false;
  showcase.index %= showcase.items.length;
  const p = showcase.items[showcase.index];
  const sale = discountPercent(p);
  box.innerHTML = `
    <a class="showcase-media" href="#/product/${p.id}" aria-label="${escapeHtml(p.name)} — batafsil">${imgTag(p, '', false)}${sale ? `<span class="tag tag-sale">−${sale}%</span>` : ''}</a>
    <div class="showcase-body">
      <small>${escapeHtml(p.category_name || 'Tavsiya')}</small>
      <h3>${escapeHtml(p.name)}</h3>
      <div class="showcase-row">${priceHtml(p)}<div class="cart-slot" data-cart-slot="${p.id}">${cartControl(p)}</div></div>
    </div>
    <div class="showcase-dots">${showcase.items.map((item, i) => `<button type="button" data-showcase="${i}" aria-label="${i + 1}-tavsiya" aria-current="${i === showcase.index}"></button>`).join('')}</div>`;
}
function startShowcase() {
  clearInterval(showcase.timer);
  if (reducedMotion.matches) return;
  showcase.timer = setInterval(() => {
    if (showcase.paused || document.hidden || showcase.items.length < 2) return;
    showcase.index = (showcase.index + 1) % showcase.items.length;
    renderShowcase();
  }, 5000);
}

// ---------- Chegirmalar va yaqinda ko'rilganlar ----------
function renderDeals() {
  const deals = state.products.filter((p) => p.old_price).sort(SORTERS.discount).slice(0, 12);
  $('#deals').hidden = !deals.length;
  $('#deals-track').innerHTML = deals.map((p) => productCard(p)).join('');
}
function addRecent(id) {
  state.recent = [id, ...state.recent.filter((x) => x !== id)].slice(0, 12);
  store.set(KEYS.recent, state.recent);
  renderRecent();
  renderForYou();
}
function renderRecent() {
  const items = state.recent.map((id) => state.byId.get(id)).filter(Boolean);
  $('#recent').hidden = !items.length;
  $('#recent-track').innerHTML = items.map((p) => productCard(p)).join('');
}

// "Siz uchun": ko'rilgan, sevimli va savatchadagi mahsulotlar bo'limlariga qarab tavsiyalar.
function renderForYou() {
  const weights = new Map();
  const bump = (id, w) => {
    const p = state.byId.get(id);
    if (p && p.category_id) weights.set(p.category_id, (weights.get(p.category_id) || 0) + w);
  };
  state.recent.slice(0, 8).forEach((id, i) => bump(id, 3 - i * 0.3));
  state.favorites.forEach((id) => bump(id, 2));
  state.cart.forEach((item) => bump(item.productId, 2));
  const inCart = new Set(state.cart.map((item) => item.productId));
  const justSeen = new Set(state.recent.slice(0, 4));
  const picks = weights.size ? state.products
    .filter((p) => p.stock > 0 && !inCart.has(p.id) && weights.has(p.category_id))
    .map((p) => ({ p, score: weights.get(p.category_id) * 10 + p.sold_count + p.rating * 2 + (p.old_price ? 3 : 0) - (justSeen.has(p.id) ? 30 : 0) }))
    .sort((a, b) => b.score - a.score || b.p.id - a.p.id)
    .slice(0, 10)
    .map((x) => x.p) : [];
  $('#for-you').hidden = picks.length < 2;
  $('#for-you-track').innerHTML = picks.length < 2 ? '' : picks.map((p) => productCard(p)).join('');
}

// ---------- Yetkazib berish sanasi ----------
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
function deliveryDays(city, method = 'courier') {
  if (method === 'pickup') return [1, 2];
  if (city === 'Toshkent shahri') return [1, 1];
  if (city === 'Toshkent viloyati') return [1, 2];
  return [2, 3];
}
// "ertaga, 10-dekabr" yoki "11–12-dekabr". Soat 16:00 dan keyingi buyurtma ertangi kundan hisoblanadi.
function etaText(city, method = 'courier') {
  const [from, to] = deliveryDays(city, method);
  const start = new Date();
  if (start.getHours() >= 16) start.setDate(start.getDate() + 1);
  const at = (days) => { const d = new Date(start); d.setDate(d.getDate() + days); return d; };
  const d1 = at(from);
  const d2 = at(to);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const day = (d) => `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}`;
  if (d1.toDateString() === d2.toDateString()) return d1.toDateString() === tomorrow.toDateString() ? `ertaga, ${day(d1)}` : day(d1);
  return d1.getMonth() === d2.getMonth() ? `${d1.getDate()}–${day(d2)}` : `${day(d1)} – ${day(d2)}`;
}
const savedCity = () => (store.get(KEYS.checkout, {}) || {}).city || '';

function renderAll() {
  renderCurrencyUi();
  renderCategories();
  renderShowcase();
  renderDeals();
  renderCatalog();
  renderRecent();
  renderForYou();
  renderCompareBar();
  renderCounts();
}

// ---------- Katalogni yuklash ----------
async function loadConfig() {
  try {
    const config = await api('/api/config');
    state.config = { ...state.config, ...config };
    $('#chat-mode').textContent = state.config.assistant.ai ? 'AI yordamchi · onlayn' : 'Onlayn';
    renderCurrencyUi();
    if (state.loaded) renderAll();
  } catch { /* standart sozlamalar qoladi */ }
}
async function loadCatalog({ silent = false } = {}) {
  clearTimeout(state.retryTimer);
  if (!silent && !state.loaded) $('#product-grid').innerHTML = skeletonCards(8);
  try {
    const [products, categories] = await Promise.all([api('/api/products'), api('/api/categories')]);
    setProducts(products);
    state.categories = categories;
    const firstLoad = !state.loaded;
    state.loaded = true;
    showcase.items = [];
    pruneCart();
    renderAll();
    if (firstLoad) { startShowcase(); handleRoute(); loadPopularSearches(); }
  } catch (error) {
    if (state.loaded) { if (!silent) toast(error.message, 'error'); return; }
    const waiting = error.status === 503 || error.status === 0;
    $('#product-grid').setAttribute('aria-busy', 'false');
    $('#product-grid').innerHTML = `<div class="empty"><div class="empty-icon">${icon(waiting ? 'clock' : 'alert')}</div>
      <h3>${waiting ? 'Server ma’lumotlar bazasiga ulanmoqda…' : 'Mahsulotlarni yuklab bo‘lmadi'}</h3>
      <p>${escapeHtml(error.message)}</p>
      ${waiting ? '<p class="muted">Sahifa har 5 soniyada avtomatik qayta urinadi.</p>' : ''}
      <button class="btn btn-soft" type="button" data-action="retry-load">Qayta urinish</button></div>`;
    $('#category-grid').innerHTML = '';
    if (waiting) state.retryTimer = setTimeout(() => loadCatalog({ silent: true }), 5000);
  }
}

// ---------- Qidiruv (header) ----------
const suggest = { index: -1 };
function highlight(text, query) {
  const q = query.trim();
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return escapeHtml(text);
  return `${escapeHtml(text.slice(0, i))}<mark>${escapeHtml(text.slice(i, i + q.length))}</mark>${escapeHtml(text.slice(i + q.length))}`;
}
// Qidiruv tarixi (shu brauzerda) va ko'p qidirilganlar (serverdan, foydalanuvchiga bog'lanmagan).
function addSearchHistory(q) {
  const value = String(q || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (value.length < 2) return;
  state.searchHistory = [value, ...state.searchHistory.filter((s) => norm(s) !== norm(value))].slice(0, SEARCH_HISTORY_MAX);
  store.set(KEYS.searches, state.searchHistory);
}
function logSearch(q) {
  const value = String(q || '').trim();
  if (value.length >= 2) api('/api/search/log', { method: 'POST', body: { q: value } }).catch(() => {});
}
async function loadPopularSearches() {
  try { state.popularSearches = (await api('/api/search/popular')).map((r) => r.query).filter(Boolean); } catch { state.popularSearches = []; }
}
// Server statistikasi hali bo'lmasa — eng ko'p mahsulotli bo'limlar taklif qilinadi.
function popularSearchTerms() {
  if (state.popularSearches.length) return state.popularSearches;
  return visibleCategories().sort((a, b) => b.count - a.count).map((c) => c.name).slice(0, 6);
}
function renderSuggestStart(box) {
  const history = state.searchHistory;
  const popular = popularSearchTerms().filter((term) => !history.some((h) => norm(h) === norm(term))).slice(0, 6);
  if (!history.length && !popular.length) return false;
  box.innerHTML = `
    ${history.length ? `<div class="suggest-section"><div class="suggest-label"><span>${icon('clock', 'icon-sm')} So‘nggi qidiruvlar</span><button type="button" class="text-btn" data-action="history-clear">Tozalash</button></div>
      <div class="suggest-chips">${history.map((h) => `<span class="history-chip"><button type="button" data-search="${escapeHtml(h)}">${escapeHtml(h)}</button><button type="button" data-action="history-remove" data-q="${escapeHtml(h)}" aria-label="Tarixdan o‘chirish: ${escapeHtml(h)}">${icon('x')}</button></span>`).join('')}</div></div>` : ''}
    ${popular.length ? `<div class="suggest-section"><div class="suggest-label"><span>${icon('sparkles', 'icon-sm')} ${state.popularSearches.length ? 'Ko‘p qidiriladi' : 'Mashhur bo‘limlar'}</span></div>
      <div class="suggest-chips">${popular.map((term) => `<button type="button" class="chip" data-search="${escapeHtml(term)}">${escapeHtml(term)}</button>`).join('')}</div></div>` : ''}`;
  return true;
}
function renderSuggest() {
  const input = $('#search-input');
  const box = $('#search-suggest');
  const raw = input.value;
  const q = norm(raw);
  suggest.index = -1;
  if (!state.loaded) { hideSuggest(); return; }
  if (q.length < 2) {
    if (document.activeElement !== input || !renderSuggestStart(box)) { hideSuggest(); return; }
  } else {
    let matches;
    let suggestion = null;
    if (smartSearch) {
      const found = smartSearch.search(state.products, raw);
      matches = found.items.map((item) => item.product);
      suggestion = found.suggestion;
    } else {
      matches = state.products.filter((p) => matchesQuery(p, q)).sort(SORTERS.popular);
    }
    const cats = visibleCategories().filter((c) => (smartSearch
      ? smartSearch.search([{ name: c.name, category_name: c.name }], raw).items.length
      : norm(c.name).includes(q))).slice(0, 2);
    box.innerHTML = (matches.length || cats.length)
      ? `${suggestion ? `<button type="button" class="suggest-fix" data-search="${escapeHtml(suggestion)}">${icon('sparkles', 'icon-sm')}<span>Siz buni nazarda tutdingizmi: <b>${escapeHtml(suggestion)}</b>?</span></button>` : ''}
        ${cats.map((c) => `<a class="suggest-item suggest-cat" role="option" id="sgc-${c.id}" href="#products" data-category-link="${c.id}" aria-selected="false"><span class="suggest-cat-icon">${icon('catalog')}</span><span><b>${escapeHtml(c.name)}</b><small>Bo‘lim · ${c.count} ta mahsulot</small></span>${icon('arrow-right', 'icon-sm')}</a>`).join('')}
        ${matches.slice(0, 6).map((p) => `<a class="suggest-item" role="option" id="sg-${p.id}" href="#/product/${p.id}" aria-selected="false">${imgTag(p)}<span><b>${highlight(p.name, raw)}</b><small>${escapeHtml(p.category_name)}</small></span><strong>${money(p.price)}</strong></a>`).join('')}
        ${matches.length ? `<button type="button" class="suggest-all" data-action="search-all">Barcha natijalar (${matches.length}) ${icon('arrow-right', 'icon-sm')}</button>` : ''}`
      : `<div class="suggest-empty">“${escapeHtml(raw.trim())}” bo‘yicha hech narsa topilmadi
          ${suggestion ? `<button type="button" class="suggest-fix" data-search="${escapeHtml(suggestion)}"><span>Siz buni nazarda tutdingizmi: <b>${escapeHtml(suggestion)}</b>?</span></button>` : ''}</div>`;
  }
  box.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}
function hideSuggest() {
  $('#search-suggest').hidden = true;
  $('#search-input').setAttribute('aria-expanded', 'false');
  $('#search-input').removeAttribute('aria-activedescendant');
}
function moveSuggest(step) {
  const items = $$('.suggest-item', $('#search-suggest'));
  if (!items.length) return;
  suggest.index = (suggest.index + step + items.length) % items.length;
  items.forEach((el, i) => { el.classList.toggle('is-active', i === suggest.index); el.setAttribute('aria-selected', String(i === suggest.index)); });
  $('#search-input').setAttribute('aria-activedescendant', items[suggest.index].id);
  items[suggest.index].scrollIntoView({ block: 'nearest' });
}
// Qidiruvni bajarish: tarixga yoziladi, statistikaga yuboriladi, katalog natijalari ko'rsatiladi.
function runSearch(value) {
  const q = String(value || '').trim();
  $('#search-input').value = q;
  hideSuggest();
  $('#site-header').classList.remove('search-open');
  $('#search-input').blur();
  if (q) { addSearchHistory(q); logSearch(q); }
  if (modal.open) modal.close();
  setFilter({ q, category: '' }, { scroll: true });
}
function searchAll() {
  runSearch($('#search-input').value);
}

// ---------- Mahsulot sahifasi ----------
function pdActionsHtml(p) {
  const tools = `<div class="pd-tools">${favButton(p, 'icon-btn icon-btn-outline fav-inline')}${compareButton(p, 'icon-btn icon-btn-outline cmp-inline')}<button class="icon-btn icon-btn-outline" type="button" data-action="share" data-id="${p.id}" aria-label="Ulashish">${icon('share')}</button></div>`;
  if (p.stock <= 0) return `<button class="btn btn-soft btn-lg" type="button" disabled>Hozircha tugagan</button>${tools}`;
  const q = cartQty(p.id);
  if (q) {
    return `${cartControl(p)}<button class="btn btn-primary btn-lg" type="button" data-action="checkout">${icon('bag')} Rasmiylashtirish</button>${tools}`;
  }
  return `<button class="btn btn-primary btn-lg" type="button" data-add="${p.id}">${icon('bag')} Savatchaga qo‘shish</button>
    <button class="btn btn-ghost btn-lg" type="button" data-action="buy-now" data-id="${p.id}">Hozir xarid qilish</button>${tools}`;
}
function starsHtml(value) {
  return `<span class="stars" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => icon('star', i <= Math.round(value) ? 'on' : '')).join('')}</span>`;
}
function reviewsHtml(p, reviews) {
  if (!reviews) return `<p class="muted">Sharhlar yuklanmoqda…</p>`;
  const user = state.auth && state.auth.user;
  const mine = user ? reviews.find((r) => r.user_id === user.id) : null;
  const summary = reviews.length
    ? `<div class="review-summary"><strong>${p.rating.toFixed(1)}</strong><div>${starsHtml(p.rating)}<div class="muted">${p.reviews_count} ta sharh</div></div></div>`
    : '<p class="muted" style="margin-bottom:16px">Hali sharh yo‘q — birinchi bo‘lib baho bering!</p>';
  const form = user
    ? `<form class="review-form" id="review-form" data-id="${p.id}">
        <b>${mine ? 'Sharhingizni yangilang' : 'Baho va sharh qoldiring'}</b>
        <div class="star-input" role="radiogroup" aria-label="Baho">
          ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rating" id="rate-${n}" value="${n}"${mine && mine.rating === n ? ' checked' : ''}><label for="rate-${n}" title="${n} yulduz">${icon('star')}<span class="sr-only">${n} yulduz</span></label>`).join('')}
        </div>
        <label class="field"><span class="sr-only">Sharh</span><textarea name="comment" rows="3" maxlength="1000" placeholder="Mahsulot haqida fikringiz (ixtiyoriy)">${escapeHtml(mine ? mine.comment : '')}</textarea></label>
        <p class="form-error" role="alert"></p>
        <div class="pd-tools"><button class="btn btn-primary btn-sm" type="submit">${mine ? 'Yangilash' : 'Yuborish'}</button>${mine ? `<button class="btn btn-danger btn-sm" type="button" data-action="delete-review" data-id="${p.id}">O‘chirish</button>` : ''}</div>
      </form>`
    : `<div class="review-form"><p>Sharh yozish uchun hisobingizga kiring.</p><div><button class="btn btn-soft btn-sm" type="button" data-action="login-review" data-id="${p.id}">Kirish</button></div></div>`;
  const list = reviews.map((r) => `<article class="review"><div class="review-head"><b>${escapeHtml(r.author)}</b>${starsHtml(r.rating)}${r.verified ? `<span class="verified">${icon('check')} Xarid qilgan</span>` : ''}<small>${fmtDate(r.created_at).slice(0, 10)}</small></div>${r.comment ? `<p>${escapeHtml(r.comment)}</p>` : ''}</article>`).join('');
  return `${summary}${form}<div class="review-list">${list}</div>`;
}
function specsHtml(p) {
  const entries = Object.entries(p.specs || {});
  if (!entries.length) return '';
  return `<section class="pd-section" aria-labelledby="pd-specs-title"><h3 id="pd-specs-title">Xususiyatlar</h3>
    <dl class="specs">${entries.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}</dl></section>`;
}
// "Ko'pincha birga olinadi" — haqiqiy buyurtmalar asosida (server hisoblaydi).
function boughtTogetherHtml(p, detail) {
  const items = (detail && detail.bought_together ? detail.bought_together : [])
    .map((r) => state.byId.get(r.id)).filter((x) => x && x.stock > 0).slice(0, 4);
  if (!items.length) return '';
  const total = [p, ...items].reduce((s, x) => s + x.price, 0);
  return `<section class="pd-section" aria-labelledby="pd-together-title">
    <h3 id="pd-together-title">Ko‘pincha birga olinadi</h3>
    <div class="bundle-bar">${icon('sparkles')}<span>Shu mahsulot va yana ${items.length} ta — jami <b>${money(total)}</b></span>
      ${p.stock > 0 ? `<button class="btn btn-soft btn-sm" type="button" data-action="add-bundle" data-ids="${[p, ...items].map((x) => x.id).join(',')}">${icon('bag', 'icon-sm')} Hammasini savatchaga</button>` : ''}</div>
    <div class="scroller">${items.map((x) => productCard(x)).join('')}</div></section>`;
}
function productDetailHtml(p, detail) {
  const sale = discountPercent(p);
  const { freeFrom } = state.config.delivery;
  const related = detail && detail.related ? detail.related.map((r) => state.byId.get(r.id)).filter(Boolean) : [];
  const city = savedCity();
  const eta = city
    ? `${escapeHtml(city)}ga: <b>${etaText(city)}</b>`
    : `Toshkent bo‘ylab: <b>${etaText('Toshkent shahri')}</b> · viloyatlarga: <b>${etaText('')}</b>`;
  return `<div class="pd">
      <div class="pd-media">${imgTag(p, '', false)}<div class="product-badges">${badgesHtml(p, { sale: false })}</div></div>
      <div class="pd-info">
        <span class="product-cat">${escapeHtml(p.category_name || 'Mahsulot')}</span>
        <h2 id="pd-title">${escapeHtml(p.name)}</h2>
        ${p.reviews_count ? `<a href="#reviews" class="rating" data-action="to-reviews">${icon('star')} ${p.rating.toFixed(1)} <span>· ${p.reviews_count} ta sharh</span></a>` : ''}
        <div class="pd-price${sale ? ' is-sale' : ''}"><strong>${money(p.price)}</strong>${p.old_price ? `<s>${money(p.old_price)}</s><span class="tag tag-sale">−${sale}%</span>` : ''}<small>≈ ${otherMoney(p.price)}</small></div>
        ${p.stock > 5 ? `<div class="stock-note" style="color:var(--success)">Sotuvda bor · ${p.stock} ta</div>` : stockNote(p)}
        ${p.description ? `<p class="pd-desc">${escapeHtml(p.description)}</p>` : ''}
        <div class="pd-actions" data-pd-actions="${p.id}">${pdActionsHtml(p)}</div>
        <ul class="pd-meta">
          <li>${icon('truck')}<span>Yetkazish ${eta}<small>${money(freeFrom)} dan ortiq xaridda — bepul</small></span></li>
          <li>${icon('cash')}<span>To‘lov qo‘lga olganda: naqd yoki karta</span></li>
          <li>${icon('return')}<span>14 kun ichida qaytarish</span></li>
        </ul>
      </div>
    </div>
    ${specsHtml(p)}
    ${boughtTogetherHtml(p, detail)}
    <section class="pd-section" id="reviews" aria-label="Sharhlar"><h3>Sharhlar</h3><div id="reviews-body">${reviewsHtml(p, detail ? detail.reviews : null)}</div></section>
    ${related.length ? `<section class="pd-section"><h3>O‘xshash mahsulotlar</h3><div class="scroller">${related.map((r) => productCard(r)).join('')}</div></section>` : ''}`;
}
async function openProduct(id, { keepScroll = false } = {}) {
  const route = `product/${id}`;
  const known = state.byId.get(id);
  const scrollTop = $('.modal-inner', modal).scrollTop;
  if (!(keepScroll && state.modalRoute === route)) {
    openModal(known ? productDetailHtml(known, null) : loadingHtml(), 'wide', route);
    modal.setAttribute('aria-labelledby', 'pd-title');
  }
  if (known) addRecent(id);
  try {
    const detail = await api(`/api/products/${id}`);
    if (state.modalRoute !== route) return;
    if (!state.byId.has(id)) {
      // Katalogda hali yo'q (masalan, yangi qo'shilgan) — ro'yxatga qo'shiladi.
      setProducts([...state.products, detail]);
      addRecent(id);
    }
    mergeProduct(detail);
    modalContent.innerHTML = productDetailHtml(state.byId.get(id), detail);
    if (keepScroll) $('.modal-inner', modal).scrollTop = scrollTop;
    bindReviewForm();
  } catch (error) {
    if (state.modalRoute !== route) return;
    if (!known) modalContent.innerHTML = errorHtml(error.status === 404 ? 'Mahsulot topilmadi yoki sotuvdan olingan.' : error.message);
    else $('#reviews-body').innerHTML = `<p class="muted">Sharhlarni yuklab bo‘lmadi: ${escapeHtml(error.message)}</p>`;
  }
}
function bindReviewForm() {
  const form = $('#review-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = Number(form.dataset.id);
    const data = new FormData(form);
    const error = $('.form-error', form);
    if (!data.get('rating')) { error.textContent = 'Iltimos, yulduzcha bilan baho bering.'; return; }
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    try {
      await api(`/api/products/${id}/reviews`, { method: 'POST', body: { rating: Number(data.get('rating')), comment: data.get('comment') } });
      toast('Sharhingiz uchun rahmat!', 'success');
      await openProduct(id, { keepScroll: true });
      renderCatalog();
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
    }
  });
}
async function shareProduct(id) {
  const p = state.byId.get(id);
  const url = `${location.origin}${location.pathname}#/product/${id}`;
  try {
    if (navigator.share) { await navigator.share({ title: p ? p.name : 'SHOPIFY', url }); return; }
    await navigator.clipboard.writeText(url);
    toast('Havola nusxalandi.', 'success');
  } catch (error) {
    if (error && error.name !== 'AbortError') toast(url, 'info');
  }
}

// ---------- Savatcha paneli ----------
function openCart() {
  renderCart();
  showDialog(cartDrawer);
}
function renderCart() {
  const totals = cartTotals();
  const { freeFrom } = state.config.delivery;
  const body = $('#cart-body');
  const foot = $('#cart-foot');
  $('#cart-title').textContent = totals.count ? `Savatcha (${totals.count})` : 'Savatcha';
  if (!totals.lines.length) {
    body.innerHTML = `<div class="empty"><div class="empty-icon">${icon('bag')}</div><h3>Savatchangiz bo‘sh</h3><p>Katalogdan yoqqan mahsulotlarni qo‘shing — ular shu yerda ko‘rinadi.</p><a class="btn btn-primary" href="#products" data-close>Xaridni boshlash</a></div>`;
    foot.innerHTML = '';
    return;
  }
  const left = Math.max(0, freeFrom - (totals.subtotal - totals.discount));
  const progress = Math.min(100, Math.round(((totals.subtotal - totals.discount) / freeFrom) * 100));
  body.innerHTML = `
    <div class="free-ship">${left > 0 ? `Bepul yetkazib berishgacha yana <b>${money(left)}</b> qoldi` : `${icon('check', 'icon-sm')} <b>Bepul yetkazib berish</b> sizniki!`}
      <div class="meter" role="progressbar" aria-label="Bepul yetkazishgacha" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div></div>
    <ul class="cart-list">${totals.lines.map(({ p, quantity, total }) => `
      <li class="cart-item">
        <a href="#/product/${p.id}">${imgTag(p, 'cart-thumb')}</a>
        <div class="cart-item-info"><a href="#/product/${p.id}">${escapeHtml(p.name)}</a><small>${money(p.price)} × ${quantity}</small>
          <div class="stepper stepper-sm" role="group" aria-label="${escapeHtml(p.name)}: miqdor">
            <button type="button" data-dec="${p.id}" aria-label="Kamaytirish">${icon('minus')}</button><output>${quantity}</output>
            <button type="button" data-inc="${p.id}" aria-label="Ko‘paytirish"${quantity >= maxQty(p) ? ' disabled' : ''}>${icon('plus')}</button>
          </div></div>
        <div class="cart-item-side"><strong>${money(total)}</strong><button class="icon-btn icon-btn-sm" type="button" data-remove="${p.id}" aria-label="O‘chirish: ${escapeHtml(p.name)}">${icon('trash', 'icon-sm')}</button></div>
      </li>`).join('')}</ul>
    <div class="cart-tools"><a class="text-btn" href="#products" data-close>← Xaridni davom ettirish</a><button class="text-btn" type="button" data-action="clear-cart">Tozalash</button></div>`;
  const promo = state.promo;
  foot.innerHTML = `
    ${promo ? `<div class="promo-applied"><span>${icon('tag', 'icon-sm')} ${escapeHtml(promo.code)} · −${promo.percent}%${totals.promoValid ? '' : ` <small>(kamida ${money(promo.min_total)} xarid uchun)</small>`}</span><button class="icon-btn icon-btn-sm" type="button" data-action="remove-promo" aria-label="Promokodni olib tashlash">${icon('x', 'icon-sm')}</button></div>`
    : `<form class="promo-form" id="promo-form"><label class="sr-only" for="promo-input">Promokod</label><input id="promo-input" name="code" placeholder="Promokod" maxlength="30" autocomplete="off"><button class="btn btn-soft" type="submit">Qo‘llash</button></form>`}
    <dl class="summary">
      <div><dt>Mahsulotlar (${totals.count})</dt><dd>${money(totals.subtotal)}</dd></div>
      ${totals.discount ? `<div class="discount"><dt>Chegirma</dt><dd>−${money(totals.discount)}</dd></div>` : ''}
      <div><dt>Yetkazib berish (kuryer)</dt><dd>${totals.delivery ? money(totals.delivery) : 'Bepul'}</dd></div>
      <div class="summary-total"><dt>Jami</dt><dd>${money(totals.total)}</dd></div>
    </dl>
    <button class="btn btn-primary btn-lg btn-block" type="button" data-action="checkout">Rasmiylashtirish ${icon('arrow-right')}</button>`;
  $('#promo-form')?.addEventListener('submit', applyPromo);
}
async function applyPromo(e) {
  e.preventDefault();
  const input = $('#promo-input');
  const code = input.value.trim().toUpperCase();
  if (!code) { input.focus(); return; }
  try {
    const promo = await api(`/api/promo/${encodeURIComponent(code)}`);
    state.promo = promo;
    store.set(KEYS.promo, promo);
    toast(`Promokod qo‘llandi: −${promo.percent}%`, 'success');
  } catch (error) {
    toast(error.message, 'error');
  }
  renderCart();
}

// ---------- Buyurtmani rasmiylashtirish ----------
function formatPhone(value) {
  let digits = String(value).replace(/\D/g, '');
  if (digits.length === 9) digits = `998${digits}`;
  if (digits.length !== 12 || !digits.startsWith('998')) return value.trim();
  return `+998 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10, 12)}`;
}
const validPhone = (value) => /^\+?[\d\s()-]{7,20}$/.test(value) && (value.match(/\d/g) || []).length >= 9;
function checkoutSummaryHtml(method, city = '') {
  const t = cartTotals(method);
  return `<h3>Buyurtmangiz</h3>
    <div class="eta-note">${icon(method === 'pickup' ? 'store' : 'truck')}<span>${method === 'pickup' ? 'Punktda tayyor bo‘ladi' : 'Taxminiy yetkazish'}: <b>${etaText(city, method)}</b>${!city && method !== 'pickup' ? '<small>Aniq sana viloyatni tanlaganda ko‘rinadi</small>' : ''}</span></div>
    <div class="summary-items">${t.lines.map(({ p, quantity, total }) => `<div class="summary-item">${imgTag(p)}<span><b>${escapeHtml(p.name)}</b><small>${quantity} × ${money(p.price)}</small></span><strong>${money(total)}</strong></div>`).join('')}</div>
    <dl class="summary">
      <div><dt>Mahsulotlar (${t.count})</dt><dd>${money(t.subtotal)}</dd></div>
      ${t.discount ? `<div class="discount"><dt>Chegirma (${escapeHtml(state.promo.code)})</dt><dd>−${money(t.discount)}</dd></div>` : ''}
      <div><dt>Yetkazib berish</dt><dd>${t.delivery ? money(t.delivery) : 'Bepul'}</dd></div>
      <div class="summary-total"><dt>Jami</dt><dd>${money(t.total)}</dd></div>
    </dl>
    ${state.currency !== state.config.currency.base ? `<p class="summary-note">To‘lov summasi: ${baseMoney(t.total)} (so‘mdagi narx Markaziy bank kursi bo‘yicha taxminiy).</p>` : ''}`;
}
function openCheckout() {
  if (!state.cart.length) { toast('Savatcha bo‘sh.', 'info'); clearRoute(); return; }
  if (!state.auth) {
    state.afterLogin = () => go('#/checkout');
    openAuth('login', 'Buyurtma berish uchun hisobingizga kiring yoki ro‘yxatdan o‘ting.');
    return;
  }
  if (cartDrawer.open) cartDrawer.close();
  const saved = store.get(KEYS.checkout, {}) || {};
  const user = state.auth.user;
  const method = saved.deliveryMethod === 'pickup' ? 'pickup' : 'courier';
  const payment = saved.paymentMethod === 'card' ? 'card' : 'cash';
  const { fee, freeFrom } = state.config.delivery;
  openModal(`
    <h2 class="modal-title">Buyurtmani rasmiylashtirish</h2>
    <div class="checkout">
      <form class="form" id="checkout-form" novalidate>
        <div id="saved-addresses"></div>
        <h3>1. Qabul qiluvchi</h3>
        <div class="form-row">
          <label class="field"><span>Ism-familiya</span><input name="fullName" required minlength="2" maxlength="100" autocomplete="name" value="${escapeHtml(saved.fullName || user.full_name || '')}"></label>
          <label class="field"><span>Telefon</span><input name="phone" type="tel" inputmode="tel" required maxlength="20" placeholder="+998 90 123 45 67" autocomplete="tel" value="${escapeHtml(saved.phone || user.phone || '')}"><small>Kuryer yetkazishdan oldin qo‘ng‘iroq qiladi.</small></label>
        </div>
        <h3>2. Yetkazib berish</h3>
        <div class="choice-grid">
          <label class="choice"><input type="radio" name="deliveryMethod" value="courier"${method === 'courier' ? ' checked' : ''}><span class="choice-body">${icon('truck')}<b>Kuryer orqali</b><small>1–3 kun · ${money(fee)}, ${money(freeFrom)} dan bepul</small></span></label>
          <label class="choice"><input type="radio" name="deliveryMethod" value="pickup"${method === 'pickup' ? ' checked' : ''}><span class="choice-body">${icon('store')}<b>Topshirish punkti</b><small>O‘zingiz olib ketasiz · bepul</small></span></label>
        </div>
        <label class="field"><span>Viloyat / shahar</span><select name="city" required><option value="">Tanlang…</option>${REGIONS.map((r) => `<option${saved.city === r ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
        <div class="field-group" data-address${method === 'pickup' ? ' hidden' : ''}>
          <label class="field"><span>Manzil</span><textarea name="address" rows="2" maxlength="255" placeholder="Tuman, ko‘cha, uy va xonadon raqami" autocomplete="street-address">${escapeHtml(saved.address || '')}</textarea></label>
          <label class="check"><input type="checkbox" name="saveAddress" value="1"> Bu manzilni “Manzillarim”ga saqlash</label>
        </div>
        <h3>3. To‘lov usuli</h3>
        <div class="choice-grid">
          <label class="choice"><input type="radio" name="paymentMethod" value="cash"${payment === 'cash' ? ' checked' : ''}><span class="choice-body">${icon('cash')}<b>Naqd pul</b><small>Mahsulotni olganda</small></span></label>
          <label class="choice"><input type="radio" name="paymentMethod" value="card"${payment === 'card' ? ' checked' : ''}><span class="choice-body">${icon('card')}<b>Bank kartasi</b><small>Uzcard / Humo, olganda</small></span></label>
        </div>
        <label class="field"><span>Izoh <em>(ixtiyoriy)</em></span><textarea name="note" rows="2" maxlength="500" placeholder="Masalan: qo‘ng‘iroq qilmasdan oldin SMS yozing"></textarea></label>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-primary btn-lg btn-block" type="submit">${icon('check')} Buyurtmani tasdiqlash</button>
      </form>
      <aside class="order-summary" id="order-summary">${checkoutSummaryHtml(method, saved.city || '')}</aside>
    </div>`, 'wide', 'checkout');
  const form = $('#checkout-form');
  const refreshSummary = () => { $('#order-summary').innerHTML = checkoutSummaryHtml(form.elements.deliveryMethod.value, form.elements.city.value); };
  form.addEventListener('change', (e) => {
    if (e.target.name === 'deliveryMethod') $('[data-address]', form).hidden = e.target.value === 'pickup';
    if (e.target.name === 'deliveryMethod' || e.target.name === 'city') refreshSummary();
    if (['fullName', 'phone', 'city', 'address'].includes(e.target.name)) markPickedAddress(form);
  });
  form.addEventListener('input', debounce(() => markPickedAddress(form), 150));
  form.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-pick-address]');
    if (!chip) return;
    const a = (state.addresses || []).find((x) => x.id === Number(chip.dataset.pickAddress));
    if (!a) return;
    form.elements.fullName.value = a.full_name;
    form.elements.phone.value = a.phone;
    form.elements.city.value = REGIONS.includes(a.city) ? a.city : '';
    form.elements.address.value = a.address;
    const courier = form.querySelector('input[name="deliveryMethod"][value="courier"]');
    courier.checked = true;
    $('[data-address]', form).hidden = false;
    refreshSummary();
    markPickedAddress(form);
  });
  form.elements.phone.addEventListener('blur', () => { form.elements.phone.value = formatPhone(form.elements.phone.value); });
  form.addEventListener('submit', submitOrder);
  loadSavedAddressesInto(form);
}
async function loadAddresses({ force = false } = {}) {
  if (!state.auth) return [];
  if (!state.addresses || force) state.addresses = await api('/api/addresses');
  return state.addresses;
}
async function loadSavedAddressesInto(form) {
  try {
    const list = await loadAddresses();
    if (state.modalRoute !== 'checkout' || !form.isConnected) return;
    const box = $('#saved-addresses', form);
    if (!list.length) {
      form.elements.saveAddress.checked = true; // birinchi manzil odatda saqlab qo'yiladi
      return;
    }
    box.innerHTML = `<h3>Saqlangan manzillar</h3><div class="addr-picker" role="group" aria-label="Saqlangan manzillar">${list.map((a) => `
      <button type="button" class="addr-chip" data-pick-address="${a.id}" aria-pressed="false">
        <b>${icon('pin', 'icon-sm')} ${escapeHtml(a.label || a.city)}${a.is_default ? ' <span class="tag tag-new">Asosiy</span>' : ''}</b>
        <small>${escapeHtml(a.full_name)} · ${escapeHtml(a.phone)}</small><small>${escapeHtml([a.city, a.address].join(', '))}</small>
      </button>`).join('')}</div>`;
    // Avvalgi buyurtmadagi ma'lumot bo'lmasa — asosiy manzil avtomatik tanlanadi.
    const saved = store.get(KEYS.checkout, {}) || {};
    const preferred = list.find((a) => a.is_default) || list[0];
    if (!saved.address && preferred) $(`[data-pick-address="${preferred.id}"]`, box).click();
    else markPickedAddress(form);
  } catch { /* manzillar yuklanmasa — oddiy forma ishlaydi */ }
}
function sameAddress(a, form) {
  const f = form.elements;
  return norm(a.city) === norm(f.city.value) && norm(a.address) === norm(f.address.value);
}
function markPickedAddress(form) {
  const list = state.addresses || [];
  let match = false;
  $$('[data-pick-address]', form).forEach((chip) => {
    const a = list.find((x) => x.id === Number(chip.dataset.pickAddress));
    const on = Boolean(a && sameAddress(a, form) && norm(a.full_name) === norm(form.elements.fullName.value));
    chip.setAttribute('aria-pressed', String(on));
    if (a && sameAddress(a, form)) match = true;
  });
  // Manzil allaqachon saqlangan bo'lsa, "saqlash" belgisi kerak emas.
  const saveBox = form.elements.saveAddress.closest('.check');
  saveBox.hidden = match || list.length >= 10;
  if (saveBox.hidden) form.elements.saveAddress.checked = false;
}
async function submitOrder(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const error = $('.form-error', form);
  const data = Object.fromEntries(new FormData(form));
  data.phone = formatPhone(data.phone || '');
  form.elements.phone.value = data.phone;
  $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
  const invalid = (name, message) => { form.elements[name].setAttribute('aria-invalid', 'true'); form.elements[name].focus(); error.textContent = message; };
  if ((data.fullName || '').trim().length < 2) return invalid('fullName', 'Qabul qiluvchining ism-familiyasini kiriting.');
  if (!validPhone(data.phone)) return invalid('phone', 'Telefon raqamini to‘g‘ri kiriting (masalan, +998 90 123 45 67).');
  if (!data.city) return invalid('city', 'Viloyat yoki shaharni tanlang.');
  if (data.deliveryMethod === 'courier' && (data.address || '').trim().length < 5) return invalid('address', 'Yetkazib berish manzilini to‘liq kiriting.');
  error.textContent = '';
  const button = $('button[type="submit"]', form);
  button.disabled = true;
  button.innerHTML = '<span class="spinner"></span> Yuborilmoqda…';
  try {
    const result = await api('/api/orders', {
      method: 'POST',
      body: { items: state.cart, ...data, saveAddress: data.saveAddress === '1', promoCode: cartTotals(data.deliveryMethod).promoValid ? state.promo.code : '' }
    });
    if (result.addressSaved) state.addresses = null; // keyingi safar yangilangan ro'yxat yuklanadi
    store.set(KEYS.checkout, { fullName: data.fullName, phone: data.phone, city: data.city, address: data.address, deliveryMethod: data.deliveryMethod, paymentMethod: data.paymentMethod });
    if (state.auth && !state.auth.user.phone) { state.auth.user.phone = data.phone; store.set(KEYS.auth, state.auth); }
    state.cart = [];
    saveCart();
    state.promo = null;
    store.remove(KEYS.promo);
    renderCounts();
    modalContent.innerHTML = `<div class="success">
      <div class="success-icon">${icon('check')}</div>
      <h2>Buyurtma qabul qilindi!</h2>
      <p>Buyurtma raqami <b>№${result.orderId}</b> · jami <b>${money(result.total)}</b>. Tez orada operator siz bilan bog‘lanadi.</p>
      <div class="eta-note">${icon(data.deliveryMethod === 'pickup' ? 'store' : 'truck')}<span>${data.deliveryMethod === 'pickup' ? 'Punktda tayyor bo‘ladi' : 'Taxminiy yetkazish'}: <b>${etaText(data.city, data.deliveryMethod)}</b></span></div>
      ${result.addressSaved ? `<p class="muted">${icon('pin', 'icon-sm')} Manzil “Manzillarim”ga saqlandi.</p>` : ''}
      <div class="actions"><a class="btn btn-primary" href="#/orders">${icon('package')} Buyurtmalarim</a><button class="btn btn-ghost" type="button" data-close>Xaridni davom ettirish</button></div>
    </div>`;
    loadCatalog({ silent: true });
  } catch (err) {
    error.textContent = err.message;
    button.disabled = false;
    button.innerHTML = `${icon('check')} Buyurtmani tasdiqlash`;
    if (err.status === 409 || (err.status === 400 && /mahsulot/i.test(err.message))) {
      await loadCatalog({ silent: true });
      $('#order-summary') && ($('#order-summary').innerHTML = checkoutSummaryHtml(form.elements.deliveryMethod.value, form.elements.city.value));
    }
  }
}

// ---------- Buyurtmalarim ----------
function orderTrackHtml(status) {
  const step = STATUS[status] ? STATUS[status].step : 0;
  if (step < 0) return '';
  return `<div class="order-track" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<span class="${i <= step ? 'done' : ''}"></span>`).join('')}</div>
    <div class="order-track-labels" aria-hidden="true"><span>Qabul qilindi</span><span>Tayyorlanmoqda</span><span>Yo‘lda</span><span>Yetkazildi</span></div>`;
}
function orderCardHtml(o) {
  const items = o.items || [];
  const cancellable = ['Pending', 'Processing'].includes(o.status);
  return `<article class="order-card" data-order="${o.id}">
    <div class="order-head"><div><b>Buyurtma №${o.id}</b><br><small>${fmtDate(o.created_at)}</small></div>
      ${statusBadge(o.status)}
    </div>
    ${orderTrackHtml(o.status)}
    <div class="order-items">${items.slice(0, 8).map((i) => imgTag({ name: i.name, image: i.image, category_name: i.category_name })).join('')}</div>
    <details class="order-details"><summary>Tafsilotlar (${items.reduce((s, i) => s + i.quantity, 0)} ta mahsulot)</summary><div>
      ${items.map((i) => `<div class="order-item-line"><span>${escapeHtml(i.name)} × ${i.quantity}</span><span>${money(i.price * i.quantity)}</span></div>`).join('')}
      ${o.discount > 0 ? `<div class="order-item-line"><span>Chegirma${o.promo_code ? ` (${escapeHtml(o.promo_code)})` : ''}</span><span>−${money(o.discount)}</span></div>` : ''}
      <div class="order-item-line"><span>Yetkazib berish</span><span>${o.delivery_fee > 0 ? money(o.delivery_fee) : 'Bepul'}</span></div>
      ${o.full_name ? `<div class="order-item-line"><span>Qabul qiluvchi</span><span>${escapeHtml(o.full_name)}, ${escapeHtml(o.phone || '')}</span></div>` : ''}
      ${o.city ? `<div class="order-item-line"><span>${o.delivery_method === 'pickup' ? 'Topshirish punkti' : 'Manzil'}</span><span>${escapeHtml([o.city, o.address].filter(Boolean).join(', '))}</span></div>` : ''}
      <div class="order-item-line"><span>To‘lov</span><span>${o.payment_method === 'card' ? 'Bank kartasi' : 'Naqd pul'} (olganda)</span></div>
      ${o.note ? `<div class="order-item-line"><span>Izoh</span><span>${escapeHtml(o.note)}</span></div>` : ''}
    </div></details>
    <div class="order-foot"><strong>${money(o.total_price)}</strong>
      <div class="btns"><button class="btn btn-ghost btn-sm" type="button" data-action="print-order" data-id="${o.id}">${icon('print', 'icon-sm')} Chek</button>
        <button class="btn btn-soft btn-sm" type="button" data-action="reorder" data-id="${o.id}">${icon('return', 'icon-sm')} Qayta buyurtma</button>
        ${cancellable ? `<button class="btn btn-danger btn-sm" type="button" data-action="cancel-order" data-id="${o.id}">Bekor qilish</button>` : ''}</div>
    </div>
  </article>`;
}
let myOrders = [];
async function openOrders() {
  if (!state.auth) {
    state.afterLogin = () => go('#/orders');
    openAuth('login', 'Buyurtmalaringizni ko‘rish uchun hisobingizga kiring.');
    return;
  }
  openModal(`<h2 class="modal-title">Buyurtmalarim</h2><div id="orders-body">${loadingHtml()}</div>`, 'wide', 'orders');
  try {
    myOrders = await api('/api/orders');
    if (state.modalRoute !== 'orders') return;
    $('#orders-body').innerHTML = myOrders.length
      ? `<div class="orders-list">${myOrders.map((o) => orderCardHtml(o)).join('')}</div>`
      : `<div class="empty"><div class="empty-icon">${icon('package')}</div><h3>Hali buyurtma yo‘q</h3><p>Birinchi buyurtmangizni bering — u shu yerda ko‘rinadi.</p><a class="btn btn-primary" href="#products">Katalogga o‘tish</a></div>`;
  } catch (error) {
    if (state.modalRoute === 'orders') $('#orders-body').innerHTML = errorHtml(error.message);
  }
}
async function cancelOrder(id) {
  if (!window.confirm(`№${id} buyurtmani bekor qilasizmi?`)) return;
  try {
    await api(`/api/orders/${id}/cancel`, { method: 'POST' });
    toast('Buyurtma bekor qilindi.', 'success');
    loadCatalog({ silent: true });
    openOrders();
  } catch (error) {
    toast(error.message, 'error');
  }
}
// Buyurtma cheki: alohida chop etish sahifasi (sayt elementlari chekka chiqmaydi).
function receiptHtml(o) {
  const items = o.items || [];
  const line = (label, value, cls = '') => `<tr class="${cls}"><td colspan="3">${label}</td><td class="num">${value}</td></tr>`;
  return `<div class="receipt">
    <header class="receipt-head"><div class="logo"><span class="logo-mark">S</span><span class="logo-text">SHOP<span>IFY</span></span></div>
      <div><b>Buyurtma №${o.id}</b><small>${fmtDate(o.created_at)} · ${escapeHtml((STATUS[o.status] || { label: o.status }).label)}</small></div></header>
    <table class="receipt-table">
      <thead><tr><th>Mahsulot</th><th class="num">Soni</th><th class="num">Narxi</th><th class="num">Summa</th></tr></thead>
      <tbody>${items.map((i) => `<tr><td>${escapeHtml(i.name)}</td><td class="num">${i.quantity}</td><td class="num">${money(i.price)}</td><td class="num">${money(i.price * i.quantity)}</td></tr>`).join('')}</tbody>
      <tfoot>
        ${line('Mahsulotlar', money(o.subtotal || items.reduce((s, i) => s + i.price * i.quantity, 0)))}
        ${o.discount > 0 ? line(`Chegirma${o.promo_code ? ` (${escapeHtml(o.promo_code)})` : ''}`, `−${money(o.discount)}`) : ''}
        ${line('Yetkazib berish', o.delivery_fee > 0 ? money(o.delivery_fee) : 'Bepul')}
        ${line('<b>Jami</b>', `<b>${money(o.total_price)}</b>`, 'receipt-total')}
      </tfoot>
    </table>
    <dl class="receipt-meta">
      ${o.full_name ? `<div><dt>Qabul qiluvchi</dt><dd>${escapeHtml(o.full_name)}${o.phone ? `, ${escapeHtml(o.phone)}` : ''}</dd></div>` : ''}
      ${o.city ? `<div><dt>${o.delivery_method === 'pickup' ? 'Topshirish punkti' : 'Manzil'}</dt><dd>${escapeHtml([o.city, o.address].filter(Boolean).join(', '))}</dd></div>` : ''}
      <div><dt>To‘lov</dt><dd>${o.payment_method === 'card' ? 'Bank kartasi' : 'Naqd pul'} (mahsulotni olganda)</dd></div>
      ${state.currency !== state.config.currency.base ? `<div><dt>To‘lov summasi</dt><dd>${baseMoney(o.total_price)} (so‘mdagi summa taxminiy kurs bo‘yicha)</dd></div>` : ''}
    </dl>
    <p class="receipt-foot">Xaridingiz uchun rahmat! · ${escapeHtml(location.host)}</p>
  </div>`;
}
function printOrder(id) {
  const order = myOrders.find((o) => o.id === id);
  if (!order) return;
  $('#print-root')?.remove();
  const root = document.createElement('div');
  root.id = 'print-root';
  root.innerHTML = receiptHtml(order);
  document.body.append(root);
  document.documentElement.classList.add('is-printing');
  const done = () => {
    document.documentElement.classList.remove('is-printing');
    root.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
function reorder(id) {
  const order = myOrders.find((o) => o.id === id);
  if (!order) return;
  let added = 0;
  order.items.forEach((item) => {
    const p = state.byId.get(item.product_id);
    if (!p || p.stock <= 0) return;
    const quantity = Math.min(maxQty(p), cartQty(p.id) + item.quantity);
    if (quantity > cartQty(p.id)) { setQty(p.id, quantity); added += 1; }
  });
  if (!added) { toast('Bu buyurtmadagi mahsulotlar hozir sotuvda yo‘q.', 'info'); return; }
  toast(`${added} ta mahsulot savatchaga qo‘shildi.`, 'success');
  go('#/cart');
}

// ---------- Sevimlilar oynasi ----------
function openFavorites() {
  openModal(`<h2 class="modal-title">Sevimlilar</h2><div id="favorites-body"></div>`, 'wide', 'favorites');
  renderFavorites();
}
function renderFavorites() {
  const body = $('#favorites-body');
  if (!body) return;
  const items = [...state.favorites].map((id) => state.byId.get(id)).filter(Boolean);
  body.innerHTML = items.length
    ? `<div class="product-grid">${items.map((p) => productCard(p)).join('')}</div>`
    : `<div class="empty"><div class="empty-icon">${icon('heart')}</div><h3>Sevimlilar ro‘yxati bo‘sh</h3><p>Mahsulot kartochkasidagi yurakchani bosing — u shu yerda saqlanadi.</p><a class="btn btn-primary" href="#products">Katalogga o‘tish</a></div>`;
}

// ---------- Kirish va ro'yxatdan o'tish ----------
function passwordStrength(value) {
  if (!value) return 0;
  let score = value.length >= 8 ? 1 : 0;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 12) score += 1;
  return Math.max(1, score);
}
function openAuth(mode = 'login', message = '') {
  if (state.auth) { if (state.afterLogin) { const next = state.afterLogin; state.afterLogin = null; next(); } else clearRoute(); return; }
  const register = mode === 'register';
  openModal(`
    <span class="eyebrow">SHOPIFY hisobi</span>
    <h2 class="modal-title">${register ? 'Hisob yaratish' : 'Xush kelibsiz!'}</h2>
    ${message ? `<div class="notice notice-info" style="margin-bottom:16px">${icon('info')}<span>${escapeHtml(message)}</span></div>` : ''}
    <div class="tabs" role="tablist">
      <button class="tab" type="button" role="tab" aria-selected="${!register}" data-auth-tab="login">Kirish</button>
      <button class="tab" type="button" role="tab" aria-selected="${register}" data-auth-tab="register">Ro‘yxatdan o‘tish</button>
    </div>
    <form class="form" id="auth-form" novalidate>
      ${register ? '<label class="field"><span>To‘liq ism</span><input name="fullName" autocomplete="name" required minlength="2" maxlength="100" placeholder="Ism Familiya"></label>' : ''}
      <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required maxlength="150" placeholder="siz@misol.uz"></label>
      ${register ? '<label class="field"><span>Telefon <em>(ixtiyoriy)</em></span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="+998 90 123 45 67"></label>' : ''}
      <label class="field"><span>Parol</span>
        <span class="password-field"><input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" required minlength="8" maxlength="128"><button type="button" data-action="toggle-password" aria-label="Parolni ko‘rsatish">${icon('eye')}</button></span>
        ${register ? '<span class="strength" id="strength" aria-hidden="true"><span></span><span></span><span></span><span></span></span><small>Kamida 8 belgi. Katta-kichik harf va raqam qo‘shsangiz, yanada xavfsiz.</small>' : ''}
      </label>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit">${register ? 'Ro‘yxatdan o‘tish' : 'Kirish'}</button>
    </form>`, '', mode);
  const form = $('#auth-form');
  if (register) form.elements.password.addEventListener('input', () => { $('#strength').dataset.level = String(passwordStrength(form.elements.password.value)); });
  if (register) form.elements.phone.addEventListener('blur', () => { form.elements.phone.value = formatPhone(form.elements.phone.value); });
  setTimeout(() => (register ? form.elements.fullName : form.elements.email).focus(), 50);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const error = $('.form-error', form);
    if (register && (data.fullName || '').trim().length < 2) { error.textContent = 'Ismingizni kiriting.'; form.elements.fullName.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((data.email || '').trim())) { error.textContent = 'Email manzilini to‘g‘ri kiriting.'; form.elements.email.focus(); return; }
    if (register && data.phone && !validPhone(data.phone)) { error.textContent = 'Telefon raqamini to‘g‘ri kiriting.'; form.elements.phone.focus(); return; }
    if ((data.password || '').length < 8) { error.textContent = 'Parol kamida 8 belgidan iborat bo‘lsin.'; form.elements.password.focus(); return; }
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    error.textContent = '';
    try {
      const result = await api(`/api/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: data });
      setAuth(result);
      toast(`Xush kelibsiz, ${firstName(result.user.full_name)}!`, 'success');
      await syncFavorites();
      const next = state.afterLogin;
      state.afterLogin = null;
      if (next) next(); else modal.close();
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
    }
  });
}

// ---------- Profil ----------
function openProfile({ focus = '' } = {}) {
  if (!state.auth) {
    state.afterLogin = () => go(focus === 'addresses' ? '#/addresses' : '#/profile');
    openAuth('login', focus === 'addresses' ? 'Manzillaringizni ko‘rish uchun hisobingizga kiring.' : '');
    return;
  }
  const user = state.auth.user;
  openModal(`
    <div class="profile-head"><span class="avatar">${escapeHtml(initials(user.full_name))}</span><div><b>${escapeHtml(user.full_name)}</b><small>${escapeHtml(user.email)}</small></div></div>
    <div class="quick-links">
      <a class="quick-link" href="#/orders">${icon('package')} Buyurtmalarim</a>
      <a class="quick-link" href="#/favorites">${icon('heart')} Sevimlilar</a>
      <a class="quick-link" href="#/compare">${icon('compare')} Solishtirish</a>
    </div>
    <section class="card addr-card" id="addresses-card" aria-labelledby="addresses-title">
      <div class="card-head"><h3 id="addresses-title">${icon('pin')} Manzillarim</h3>
        <button class="btn btn-soft btn-sm" type="button" data-action="address-new">${icon('plus', 'icon-sm')} Yangi manzil</button></div>
      <div id="address-body">${loadingHtml()}</div>
    </section>
    <div class="profile-grid">
      <form class="card form" id="profile-form" novalidate>
        <h3>Shaxsiy ma’lumotlar</h3>
        <label class="field"><span>To‘liq ism</span><input name="fullName" required minlength="2" maxlength="100" value="${escapeHtml(user.full_name)}" autocomplete="name"></label>
        <label class="field"><span>Telefon</span><input name="phone" type="tel" inputmode="tel" maxlength="20" value="${escapeHtml(user.phone || '')}" placeholder="+998 90 123 45 67" autocomplete="tel"></label>
        <label class="field"><span>Email</span><input value="${escapeHtml(user.email)}" disabled></label>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-primary" type="submit">Saqlash</button>
      </form>
      <form class="card form" id="password-form" novalidate>
        <h3>Parolni o‘zgartirish</h3>
        <label class="field"><span>Joriy parol</span><input name="currentPassword" type="password" required autocomplete="current-password"></label>
        <label class="field"><span>Yangi parol</span><input name="newPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>
        <p class="form-error" role="alert"></p>
        <button class="btn btn-soft" type="submit">Parolni yangilash</button>
      </form>
    </div>
    <div style="margin-top:18px"><button class="btn btn-danger" type="button" data-action="logout">${icon('logout')} Hisobdan chiqish</button></div>`, 'wide', 'profile');
  const profileForm = $('#profile-form');
  profileForm.elements.phone.addEventListener('blur', () => { profileForm.elements.phone.value = formatPhone(profileForm.elements.phone.value); });
  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(profileForm));
    const error = $('.form-error', profileForm);
    if (data.phone && !validPhone(data.phone)) { error.textContent = 'Telefon raqamini to‘g‘ri kiriting.'; return; }
    try {
      const { user: updated } = await api('/api/auth/me', { method: 'PUT', body: data });
      state.auth.user = updated;
      store.set(KEYS.auth, state.auth);
      renderAccount();
      error.textContent = '';
      toast('Ma’lumotlar saqlandi.', 'success');
      $('.profile-head b').textContent = updated.full_name;
    } catch (err) { error.textContent = err.message; }
  });
  const passwordForm = $('#password-form');
  passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(passwordForm));
    const error = $('.form-error', passwordForm);
    if ((data.newPassword || '').length < 8) { error.textContent = 'Yangi parol kamida 8 belgidan iborat bo‘lsin.'; return; }
    try {
      await api('/api/auth/password', { method: 'PUT', body: data });
      passwordForm.reset();
      error.textContent = '';
      toast('Parol yangilandi.', 'success');
    } catch (err) { error.textContent = err.message; }
  });
  renderAddressBook();
  if (focus === 'addresses') setTimeout(() => $('#addresses-card')?.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' }), 80);
}

// ---------- Manzillarim ----------
async function renderAddressBook({ force = false } = {}) {
  const body = $('#address-body');
  if (!body) return;
  try {
    const list = await loadAddresses({ force });
    if (!$('#address-body')) return;
    $('#address-body').innerHTML = list.length
      ? `<div class="address-list">${list.map((a) => `
        <article class="address-item${a.is_default ? ' is-default' : ''}">
          <div class="address-top"><b>${escapeHtml(a.label || a.city)}</b>${a.is_default ? '<span class="tag tag-new">Asosiy</span>' : ''}</div>
          <p>${escapeHtml(a.full_name)} · ${escapeHtml(a.phone)}</p>
          <p class="muted">${escapeHtml(a.city)}, ${escapeHtml(a.address)}</p>
          <div class="address-actions">
            ${a.is_default ? '' : `<button class="text-btn" type="button" data-action="address-default" data-id="${a.id}">Asosiy qilish</button>`}
            <button class="icon-btn icon-btn-sm" type="button" data-action="address-edit" data-id="${a.id}" aria-label="Tahrirlash: ${escapeHtml(a.label || a.address)}">${icon('edit', 'icon-sm')}</button>
            <button class="icon-btn icon-btn-sm" type="button" data-action="address-delete" data-id="${a.id}" aria-label="O‘chirish: ${escapeHtml(a.label || a.address)}">${icon('trash', 'icon-sm')}</button>
          </div>
        </article>`).join('')}</div>`
      : `<p class="muted">Hali manzil saqlanmagan. Manzil qo‘shsangiz, buyurtma berishda bir bosishda tanlanadi.</p>`;
  } catch (error) {
    if ($('#address-body')) $('#address-body').innerHTML = `<p class="form-error">${escapeHtml(error.message)}</p>`;
  }
}
function addressFormHtml(a) {
  const user = state.auth.user;
  const value = (key, fallback = '') => escapeHtml(a ? a[key] : fallback);
  return `<form class="form address-form" id="address-form" novalidate data-id="${a ? a.id : ''}">
    <div class="form-row">
      <label class="field"><span>Nomi <em>(ixtiyoriy)</em></span><input name="label" maxlength="40" list="address-labels" placeholder="Uy, Ish…" value="${value('label')}"></label>
      <label class="field"><span>Viloyat / shahar</span><select name="city" required><option value="">Tanlang…</option>${REGIONS.map((r) => `<option${a && a.city === r ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
    </div>
    <datalist id="address-labels"><option value="Uy"><option value="Ish"><option value="Ota-onam"></datalist>
    <label class="field"><span>Manzil</span><textarea name="address" rows="2" maxlength="255" required placeholder="Tuman, ko‘cha, uy va xonadon raqami" autocomplete="street-address">${value('address')}</textarea></label>
    <div class="form-row">
      <label class="field"><span>Qabul qiluvchi</span><input name="fullName" required maxlength="100" autocomplete="name" value="${a ? escapeHtml(a.full_name) : escapeHtml(user.full_name)}"></label>
      <label class="field"><span>Telefon</span><input name="phone" type="tel" inputmode="tel" required maxlength="20" placeholder="+998 90 123 45 67" autocomplete="tel" value="${a ? escapeHtml(a.phone) : escapeHtml(user.phone || '')}"></label>
    </div>
    <label class="check"><input type="checkbox" name="isDefault"${a && a.is_default ? ' checked' : ''}> Asosiy manzil qilish</label>
    <p class="form-error" role="alert"></p>
    <div class="btn-row"><button class="btn btn-primary" type="submit">${icon('check', 'icon-sm')} Saqlash</button><button class="btn btn-ghost" type="button" data-action="address-cancel">Bekor qilish</button></div>
  </form>`;
}
function openAddressForm(id) {
  const a = id ? (state.addresses || []).find((x) => x.id === id) : null;
  const body = $('#address-body');
  if (!body) return;
  body.innerHTML = addressFormHtml(a);
  const form = $('#address-form');
  form.elements.phone.addEventListener('blur', () => { form.elements.phone.value = formatPhone(form.elements.phone.value); });
  setTimeout(() => (a ? form.elements.address : form.elements.city).focus(), 30);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const error = $('.form-error', form);
    data.phone = formatPhone(data.phone || '');
    form.elements.phone.value = data.phone;
    if (!data.city) { error.textContent = 'Viloyat yoki shaharni tanlang.'; form.elements.city.focus(); return; }
    if ((data.address || '').trim().length < 5) { error.textContent = 'Manzilni to‘liq kiriting (ko‘cha, uy, xonadon).'; form.elements.address.focus(); return; }
    if ((data.fullName || '').trim().length < 2) { error.textContent = 'Qabul qiluvchining ism-familiyasini kiriting.'; form.elements.fullName.focus(); return; }
    if (!validPhone(data.phone)) { error.textContent = 'Telefon raqamini to‘g‘ri kiriting (masalan, +998 90 123 45 67).'; form.elements.phone.focus(); return; }
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    try {
      const result = await api(a ? `/api/addresses/${a.id}` : '/api/addresses', { method: a ? 'PUT' : 'POST', body: { ...data, isDefault: Boolean(data.isDefault) } });
      state.addresses = result.addresses;
      toast(a ? 'Manzil yangilandi.' : 'Manzil saqlandi.', 'success');
      renderAddressBook();
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
    }
  });
}
async function addressAction(action, id) {
  try {
    if (action === 'address-delete') {
      if (!window.confirm('Bu manzilni o‘chirasizmi?')) return;
      state.addresses = (await api(`/api/addresses/${id}`, { method: 'DELETE' })).addresses;
      toast('Manzil o‘chirildi.', 'info');
    } else {
      state.addresses = (await api(`/api/addresses/${id}/default`, { method: 'POST' })).addresses;
      toast('Asosiy manzil o‘zgartirildi.', 'success');
    }
    renderAddressBook();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Yordamchi (chat) ----------
const chat = { history: store.get(KEYS.chat, [], sessionStorage) || [], busy: false };
const chatPanel = $('#chat-panel');
function openChat() {
  chatPanel.hidden = false;
  $('#chat-launcher').setAttribute('aria-expanded', 'true');
  if (!$('#chat-messages').children.length) renderChatHistory();
  if (window.matchMedia('(min-width: 681px)').matches) $('#chat-input').focus();
}
function closeChat() {
  chatPanel.hidden = true;
  $('#chat-launcher').setAttribute('aria-expanded', 'false');
}
function chatProductsHtml(ids) {
  const items = (ids || []).map((id) => state.byId.get(id)).filter(Boolean);
  if (!items.length) return '';
  return `<div class="msg-products">${items.map((p) => `<div class="mini-card">${imgTag(p)}<span><a href="#/product/${p.id}">${escapeHtml(p.name)}</a><small>${money(p.price)}</small></span><div class="cart-slot" data-cart-slot="${p.id}">${cartControl(p)}</div></div>`).join('')}</div>`;
}
function appendMessage(role, text, ids = []) {
  const box = $('#chat-messages');
  box.insertAdjacentHTML('beforeend', `<div class="msg msg-${role === 'user' ? 'user' : 'bot'}"><div class="msg-bubble">${escapeHtml(text)}</div>${role === 'user' ? '' : chatProductsHtml(ids)}</div>`);
  box.scrollTop = box.scrollHeight;
}
function renderChatHistory() {
  $('#chat-messages').innerHTML = '';
  appendMessage('assistant', 'Assalomu alaykum! 👋 Men SHOPIFY yordamchisiman. Byudjetingiz, kerakli kategoriya yoki kim uchun xarid qilayotganingizni yozing — mos mahsulotlarni topib beraman.');
  chat.history.forEach((m) => appendMessage(m.role, m.content, m.ids));
}
async function sendChat(text) {
  const message = String(text || '').trim();
  if (!message || chat.busy) return;
  chat.busy = true;
  $('#chat-send').disabled = true;
  appendMessage('user', message);
  const box = $('#chat-messages');
  box.insertAdjacentHTML('beforeend', '<div class="msg msg-bot" id="typing"><div class="msg-bubble typing" aria-label="Yozmoqda"><i></i><i></i><i></i></div></div>');
  box.scrollTop = box.scrollHeight;
  let reply = null;
  if (state.config.assistant.ai) {
    try {
      const result = await api('/api/assistant', { method: 'POST', body: { message, history: chat.history.slice(-10).map(({ role, content }) => ({ role, content })) } });
      reply = { text: result.reply, ids: result.product_ids || [] };
    } catch { reply = null; }
  }
  if (!reply) {
    await delay(450);
    reply = localAnswer(message);
  }
  $('#typing')?.remove();
  appendMessage('assistant', reply.text, reply.ids);
  chat.history.push({ role: 'user', content: message }, { role: 'assistant', content: reply.text, ids: reply.ids });
  chat.history = chat.history.slice(-30);
  store.set(KEYS.chat, chat.history, sessionStorage);
  chat.busy = false;
  $('#chat-send').disabled = false;
}

// Oddiy (qoidaga asoslangan) yordamchi — AI ulanmagan yoki javob bermaganda ishlaydi.
const STOP_WORDS = new Set(['menga', 'uchun', 'kerak', 'bormi', 'qaysi', 'nima', 'qanday', 'tavsiya', 'qiling', 'qilasiz', 'bering', 'ayting', 'kerakli', 'yaxshi',
  'eng', 'olsam', 'boladi', 'bolsa', 'mahsulot', 'mahsulotlar', 'mahsulotlarni', 'narsa', 'iltimos', 'show', 'recommend', 'please', 'want', 'need', 'the', 'for', 'and',
  'gacha', 'dollar', 'som', 'sum', 'ming', 'arzon', 'qimmat', 'chegirma', 'chegirmada', 'sovga', 'ommabop', 'mashhur', 'salom', 'bilan', 'haqida', 'dan', 'gacha', 'qilib']);
function parseBudget(q) {
  const budgetWord = /(gacha|dan arzon|dan oshmas|dan kam|under|below|less than|budget|byudjet|budjet|до |не дороже|atrofida|around|max)/.test(q);
  const { usdUzs, base } = state.config.currency;
  for (const m of q.matchAll(/(\$\s*)?(\d+(?:[.,]\d+)?)\s*(ming|mln|million|k\b)?\s*(\$|dollar\S*|usd|som\S*|sum\b|сум\S*|uzs|долл\S*)?/g)) {
    const unit = m[4] || '';
    const isDollar = Boolean(m[1]) || /\$|dollar|usd|долл/.test(unit);
    const isSom = /som|sum|сум|uzs/.test(unit);
    if (!isDollar && !isSom && !budgetWord) continue;
    let value = Number(m[2].replace(',', '.'));
    if (m[3] === 'ming' || m[3] === 'k') value *= 1000;
    else if (m[3]) value *= 1e6;
    const uzs = isSom || (!isDollar && value >= 1000);
    const usd = uzs ? value / usdUzs : value;
    return { max: base === 'USD' ? usd : usd * usdUzs, label: uzs ? `${groupDigits(Math.round(value))} so‘m` : `$${value}` };
  }
  return null;
}
function localAnswer(question) {
  const q = norm(question);
  const has = (re) => re.test(q);
  const { fee, freeFrom } = state.config.delivery;
  if (!state.products.length) return { text: 'Katalog hali yuklanmadi. Birozdan keyin qayta so‘rab ko‘ring.', ids: [] };
  if (has(/yetkaz|dostav|достав|delivery|shipping|kuryer/)) {
    return { text: `Kuryer orqali 1–3 kunda yetkazamiz: ${money(fee)}, ${money(freeFrom)} dan ortiq xaridda — bepul. Topshirish punktidan o‘zingiz olib ketsangiz, har doim bepul.`, ids: [] };
  }
  if (has(/tolov|tolash|oplat|оплат|payment|karta|naqd|uzcard|humo/)) {
    return { text: 'To‘lov mahsulot qo‘lingizga tekkanda amalga oshiriladi: naqd pul yoki Uzcard/Humo kartasi orqali. Oldindan to‘lash shart emas.', ids: [] };
  }
  if (has(/qaytar|vozvrat|возврат|return|almashtir|obmen/)) {
    return { text: 'Mahsulotni 14 kun ichida qaytarish mumkin — u ishlatilmagan va qadog‘i saqlangan bo‘lsin. Sahifa pastidagi “Aloqa” formasi orqali murojaat qiling.', ids: [] };
  }
  if (has(/buyurtma|zakaz|заказ|order/) && has(/qayer|qanday|kuzat|holat|bekor|status|track|cancel|qachon/)) {
    return { text: 'Buyurtmalaringiz Profil → “Buyurtmalarim” bo‘limida: u yerda holatini kuzatasiz va jo‘natilmaguncha bekor qila olasiz.', ids: [] };
  }
  if (has(/promo|kupon|coupon|promokod/)) {
    return { text: 'Promokodingiz bo‘lsa, savatchadagi “Promokod” maydoniga kiriting va “Qo‘llash” ni bosing — chegirma avtomatik hisoblanadi.', ids: [] };
  }
  const budget = parseBudget(q);
  const words = q.replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter((w) => w.length > 2 && !STOP_WORDS.has(w) && !/^\d/.test(w));
  const category = visibleCategories().find((c) => { const name = norm(c.name); return q.includes(name) || words.some((w) => name.startsWith(w.slice(0, 5)) && w.length >= 4); });
  let list = state.products.filter((p) => p.stock > 0);
  let intro = '';
  if (category) { list = list.filter((p) => p.category_id === category.id); intro = `“${category.name}” bo‘limidan`; }
  const stems = words.map((w) => (w.length > 5 ? w.slice(0, w.length - 2) : w));
  // Aqlli qidiruv: kirill/lotin, ruscha-inglizcha nomlar va imlo xatolari ham tushuniladi.
  const keywordHits = !words.length ? []
    : smartSearch ? smartSearch.search(list, words.join(' ')).items.map((item) => item.product)
      : list.filter((p) => stems.some((s) => p._search.includes(s)));
  if (keywordHits.length && !category) list = keywordHits;
  if (has(/sovg|gift|подар|tugilgan kun|bayram|surpriz/)) {
    list = list.filter((p) => /aksessuar|gadjet|gozallik|elektronika|accessor|gadget|beauty|electron/.test(norm(p.category_name)) || p.old_price).sort(SORTERS.popular);
    intro = 'Sovg‘a uchun ajoyib tanlovlar';
  }
  if (budget) {
    list = list.filter((p) => p.price <= budget.max + 0.005).sort((a, b) => SORTERS.popular(a, b) || b.price - a.price);
    intro = `${intro ? `${intro}, ` : ''}${budget.label} gacha`;
  }
  if (has(/chegirma|aksiya|skidk|скидк|sale|discount/)) { list = list.filter((p) => p.old_price).sort(SORTERS.discount); intro = intro || 'Hozir chegirmada'; }
  else if (has(/ommabop|mashhur|popular|xit|kop sotil|best|top/)) { list = [...list].sort(SORTERS.popular); intro = intro || 'Eng ommabop mahsulotlar'; }
  else if (has(/arzon|cheap|дешев/) && !budget) { list = [...list].sort(SORTERS.price_asc); intro = intro || 'Eng arzon variantlar'; }
  else if (has(/qimmat|premium|expensive|дорог|sifatli/)) { list = [...list].sort(SORTERS.price_desc); intro = intro || 'Premium tanlovlar'; }
  else if (!budget && !intro && keywordHits.length) intro = 'Mana sizga mos mahsulotlar';
  if (has(/^(salom|assalom|hello|hi|привет|здравств)/) && !intro) {
    return { text: 'Assalomu alaykum! Qanday mahsulot qidiryapsiz? Masalan: “50$ gacha sovg‘a”, “sport uchun nima bor?” yoki “chegirmadagi elektronika”.', ids: [] };
  }
  const picks = list.slice(0, 4);
  if (picks.length && intro) return { text: `${intro}:`, ids: picks.map((p) => p.id) };
  if (budget && !picks.length) {
    const cheapest = state.products.filter((p) => p.stock > 0).sort(SORTERS.price_asc).slice(0, 3);
    return { text: `Afsuski, ${budget.label} gacha mos mahsulot topilmadi. Eng arzon variantlarimiz:`, ids: cheapest.map((p) => p.id) };
  }
  const popular = state.products.filter((p) => p.stock > 0).sort(SORTERS.popular).slice(0, 3);
  return { text: 'Aniq mos mahsulot topa olmadim. Kategoriya, byudjet yoki mahsulot nomini yozib ko‘ring. Hozircha ommabop tanlovlar:', ids: popular.map((p) => p.id) };
}

// ---------- Menyular (dropdown, mega menyu) ----------
function setupDropdown(button, menu) {
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = menu.hidden;
    closeMenus();
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  });
}
function closeMenus() {
  [['#theme-toggle', '#settings-menu'], ['#account-button', '#account-menu'], ['#catalog-toggle', '#mega-menu'], ['#cat-dd-btn', '#cat-dd'], ['#price-dd-btn', '#price-dd']].forEach(([b, m]) => {
    $(m).hidden = true;
    $(b).setAttribute('aria-expanded', 'false');
  });
}

// ---------- Hodisalar ----------
function bindEvents() {
  setupDropdown($('#theme-toggle'), $('#settings-menu'));
  setupDropdown($('#account-button'), $('#account-menu'));
  setupDropdown($('#catalog-toggle'), $('#mega-menu'));
  setupDropdown($('#cat-dd-btn'), $('#cat-dd'));
  setupDropdown($('#price-dd-btn'), $('#price-dd'));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown, .nav-dropdown')) closeMenus();
    if (!e.target.closest('#header-search')) hideSuggest();
    if (e.target.closest('.dropdown-menu a, .mega-menu a, .mega-menu button')) closeMenus();
  });
  const showMegaCategory = (e) => {
    const cat = e.target.closest('[data-mega-cat]');
    if (cat && Number(cat.dataset.megaCat) !== megaCategory) renderMegaPanel(Number(cat.dataset.megaCat));
  };
  $('#mega-categories').addEventListener('mouseover', showMegaCategory);
  $('#mega-categories').addEventListener('focusin', showMegaCategory);

  // Umumiy tugmalar (event delegation)
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-add],[data-inc],[data-dec],[data-fav],[data-remove],[data-category],[data-category-link],[data-filter-category],[data-remove-filter],[data-open-cart],[data-open-chat],[data-scroll],[data-view],[data-theme-set],[data-currency-set],[data-showcase],[data-auth-tab],[data-compare],[data-search],[data-action]');
    if (!el) return;
    const id = Number(el.dataset.id || el.dataset.add || el.dataset.inc || el.dataset.dec || el.dataset.fav || el.dataset.remove || el.dataset.compare || 0);
    if (el.dataset.add) addToCart(id);
    else if (el.dataset.compare) { e.preventDefault(); toggleCompare(id); }
    else if (el.dataset.search !== undefined) runSearch(el.dataset.search);
    else if (el.dataset.inc) setQty(id, cartQty(id) + 1);
    else if (el.dataset.dec) setQty(id, cartQty(id) - 1);
    else if (el.dataset.fav) { e.preventDefault(); toggleFavorite(id, el); }
    else if (el.dataset.remove) setQty(id, 0);
    else if (el.dataset.category !== undefined) setFilter({ category: Number(el.dataset.category) || '' }, { scroll: true });
    else if (el.dataset.categoryLink !== undefined) setFilter({ category: Number(el.dataset.categoryLink) || '' });
    else if (el.dataset.filterCategory !== undefined) { setFilter({ category: Number(el.dataset.filterCategory) || '' }); closeMenus(); }
    else if (el.dataset.removeFilter) {
      const key = el.dataset.removeFilter;
      setFilter({ [key]: ['inStock', 'sale', 'topRated'].includes(key) ? false : '' });
      if (key === 'q') $('#search-input').value = '';
    }
    else if (el.hasAttribute('data-open-cart')) go('#/cart');
    else if (el.hasAttribute('data-open-chat')) openChat();
    else if (el.dataset.scroll) { const track = document.getElementById(el.dataset.scroll); track.scrollBy({ left: Number(el.dataset.dir) * track.clientWidth * 0.8, behavior: 'smooth' }); }
    else if (el.dataset.view) { state.view = el.dataset.view; store.set(KEYS.view, state.view); renderCatalog(); }
    else if (el.dataset.themeSet) applyTheme(el.dataset.themeSet, true);
    else if (el.dataset.currencySet) setCurrency(el.dataset.currencySet);
    else if (el.dataset.showcase) { showcase.index = Number(el.dataset.showcase); renderShowcase(); }
    else if (el.dataset.authTab) openAuth(el.dataset.authTab);
    else if (el.dataset.action) handleAction(el.dataset.action, el, id, e);
  });

  // Qidiruv
  const searchInput = $('#search-input');
  searchInput.addEventListener('input', debounce(renderSuggest, 120));
  searchInput.addEventListener('focus', renderSuggest);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveSuggest(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSuggest(-1); }
    else if (e.key === 'Escape') { hideSuggest(); searchInput.blur(); $('#site-header').classList.remove('search-open'); }
  });
  $('#header-search').addEventListener('submit', (e) => {
    e.preventDefault();
    const active = $('.suggest-item.is-active');
    if (active) active.click(); // kategoriya filtri ham, mahsulot sahifasi ham odatdagi bosish kabi ishlaydi
    else searchAll();
  });
  $('#search-suggest').addEventListener('click', (e) => {
    const item = e.target.closest('.suggest-item');
    if (!item) return;
    if (!item.dataset.categoryLink) addSearchHistory(searchInput.value);
    else { searchInput.value = ''; setFilter({ q: '' }); }
    hideSuggest();
    $('#site-header').classList.remove('search-open');
  });
  $('#search-toggle').addEventListener('click', () => {
    const open = $('#site-header').classList.toggle('search-open');
    if (open) searchInput.focus(); else hideSuggest();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !(e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) && !$$('dialog[open]').length) { e.preventDefault(); searchInput.focus(); }
    if (e.key === 'Escape') { closeMenus(); if (!chatPanel.hidden && !$$('dialog[open]').length) closeChat(); }
  });

  // Katalog boshqaruvi
  $('#catalog-search').addEventListener('input', debounce((e) => setFilter({ q: e.target.value.trim() }), 200));
  $('#catalog-search').addEventListener('change', (e) => { addSearchHistory(e.target.value); logSearch(e.target.value); });
  $('#sort-select').addEventListener('change', (e) => setFilter({ sort: e.target.value }));
  const priceChange = debounce(() => setFilter({ min: $('#price-min').value, max: $('#price-max').value }), 350);
  $('#price-min').addEventListener('input', priceChange);
  $('#price-max').addEventListener('input', priceChange);
  $('#filter-stock').addEventListener('change', (e) => setFilter({ inStock: e.target.checked }));
  $('#filter-sale').addEventListener('change', (e) => setFilter({ sale: e.target.checked }));
  $('#filter-rated').addEventListener('change', (e) => setFilter({ topRated: e.target.checked }));
  $('#filters-reset').addEventListener('click', resetFilters);
  $('#load-more').addEventListener('click', () => { state.visible += PAGE_SIZE; renderCatalog(); });
  $('#price-clear').addEventListener('click', () => { setFilter({ min: '', max: '' }); closeMenus(); });
  $('#recent-clear').addEventListener('click', () => { state.recent = []; store.set(KEYS.recent, []); renderRecent(); renderForYou(); });

  // Header, menyu, e'lon
  $('#menu-toggle').addEventListener('click', () => showDialog($('#drawer-menu')));
  $('#cart-button').addEventListener('click', () => go('#/cart'));
  $('#announce-close').addEventListener('click', () => { $('#announce').hidden = true; store.set(KEYS.announce, true); });
  $('#showcase').addEventListener('mouseenter', () => { showcase.paused = true; });
  $('#showcase').addEventListener('mouseleave', () => { showcase.paused = false; });
  $('#bottom-profile').addEventListener('click', (e) => {
    if (!state.auth) { e.preventDefault(); go('#/login'); }
  });

  // Yordamchi
  $('#chat-launcher').addEventListener('click', () => (chatPanel.hidden ? openChat() : closeChat()));
  $('#chat-close').addEventListener('click', closeChat);
  $('#chat-reset').addEventListener('click', () => { chat.history = []; store.remove(KEYS.chat, sessionStorage); renderChatHistory(); });
  $('#chat-form').addEventListener('submit', (e) => { e.preventDefault(); const input = $('#chat-input'); sendChat(input.value); input.value = ''; });
  $('#quick-prompts').addEventListener('click', (e) => { const b = e.target.closest('[data-prompt]'); if (b) sendChat(b.dataset.prompt); });

  // Aloqa va obuna formalari
  $('#contact-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const error = $('.form-error', form);
    data.phone = data.phone ? formatPhone(data.phone) : '';
    if ((data.name || '').trim().length < 2) { error.textContent = 'Ismingizni kiriting.'; form.elements.name.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((data.email || '').trim())) { error.textContent = 'Email manzilini to‘g‘ri kiriting.'; form.elements.email.focus(); return; }
    if (data.phone && !validPhone(data.phone)) { error.textContent = 'Telefon raqamini to‘g‘ri kiriting.'; form.elements.phone.focus(); return; }
    if ((data.message || '').trim().length < 5) { error.textContent = 'Xabaringizni yozing (kamida 5 belgi).'; form.elements.message.focus(); return; }
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    try {
      await api('/api/contact', { method: 'POST', body: data });
      form.reset();
      error.textContent = '';
      toast('Xabaringiz yuborildi. Rahmat!', 'success');
    } catch (err) { error.textContent = err.message; }
    button.disabled = false;
  });
  $('#subscribe-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const email = form.elements.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('Email manzilini to‘g‘ri kiriting.', 'error'); form.elements.email.focus(); return; }
    try {
      const result = await api('/api/subscribe', { method: 'POST', body: { email } });
      form.reset();
      toast(result.already ? 'Siz allaqachon obuna bo‘lgansiz.' : 'Obuna bo‘ldingiz! Rahmat.', 'success');
    } catch (err) { toast(err.message, 'error'); }
  });

  // Aylantirish: header soyasi, "yuqoriga" tugmasi, faol bo'lim
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      $('#site-header').classList.toggle('is-scrolled', y > 8);
      $('#to-top').hidden = y < 700;
      ticking = false;
    });
  }, { passive: true });
  $('#to-top').addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' }));
  const navLinks = $$('[data-nav]');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id === 'main' ? 'top' : entry.target.id;
      navLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.nav === id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['main', 'deals', 'products', 'contact'].forEach((id) => { const el = document.getElementById(id); if (el) observer.observe(el); });

  // Qurilma ekrani o'zgarganda (masalan, planshetni burish) filtr paneli joyiga qaytadi
}

async function handleAction(action, el, id, event) {
  switch (action) {
    case 'logout': closeMenus(); logout(); break;
    case 'checkout': go('#/checkout'); break;
    case 'buy-now': if (cartQty(id) || addToCart(id, 1, { quiet: true })) go('#/checkout'); break;
    case 'share': shareProduct(id); break;
    case 'to-reviews': event.preventDefault(); $('#reviews')?.scrollIntoView({ behavior: 'smooth' }); break;
    case 'login-review': state.afterLogin = () => go(`#/product/${id}`); openAuth('login'); break;
    case 'delete-review':
      if (!window.confirm('Sharhingizni o‘chirasizmi?')) break;
      try { await api(`/api/products/${id}/reviews`, { method: 'DELETE' }); toast('Sharh o‘chirildi.', 'info'); await openProduct(id, { keepScroll: true }); renderCatalog(); }
      catch (err) { toast(err.message, 'error'); }
      break;
    case 'clear-cart':
      if (window.confirm('Savatchadagi barcha mahsulotlarni o‘chirasizmi?')) {
        const ids = state.cart.map((i) => i.productId);
        state.cart = [];
        saveCart();
        ids.forEach(refreshCartUi);
        renderCart();
      }
      break;
    case 'remove-promo': state.promo = null; store.remove(KEYS.promo); renderCart(); break;
    case 'reset-filters': resetFilters(); break;
    case 'retry-load': loadCatalog(); break;
    case 'search-all': searchAll(); break;
    case 'toggle-password': {
      const input = el.previousElementSibling;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      el.innerHTML = icon(show ? 'eye-off' : 'eye');
      el.setAttribute('aria-label', show ? 'Parolni yashirish' : 'Parolni ko‘rsatish');
      break;
    }
    case 'cancel-order': cancelOrder(id); break;
    case 'reorder': reorder(id); break;
    case 'print-order': printOrder(id); break;
    case 'compare-clear':
      state.compare = [];
      store.set(KEYS.compare, []);
      updateCompareUi();
      if (state.modalRoute === 'compare') renderCompare();
      break;
    case 'add-bundle': {
      let added = 0;
      String(el.dataset.ids || '').split(',').map(Number).forEach((pid) => {
        if (!cartQty(pid) && addToCart(pid, 1, { quiet: true })) added += 1;
      });
      toast(added ? `${added} ta mahsulot savatchaga qo‘shildi.` : 'Bu mahsulotlar allaqachon savatchada.', added ? 'success' : 'info', { label: 'Savatcha', run: () => go('#/cart') });
      break;
    }
    case 'address-new': openAddressForm(0); break;
    case 'address-edit': openAddressForm(id); break;
    case 'address-cancel': renderAddressBook(); break;
    case 'address-delete':
    case 'address-default': addressAction(action, id); break;
    case 'history-remove':
      state.searchHistory = state.searchHistory.filter((s) => s !== el.dataset.q);
      store.set(KEYS.searches, state.searchHistory);
      $('#search-input').focus();
      renderSuggest();
      break;
    case 'history-clear':
      state.searchHistory = [];
      store.set(KEYS.searches, []);
      $('#search-input').focus();
      renderSuggest();
      break;
    case 'install':
      if (!installPrompt) break;
      installPrompt.prompt();
      try { await installPrompt.userChoice; } catch { /* e'tiborsiz */ }
      installPrompt = null;
      $$('[data-action="install"]').forEach((b) => { b.hidden = true; });
      break;
    default: break;
  }
}

// ---------- Ilova sifatida o'rnatish (PWA) ----------
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $$('[data-action="install"]').forEach((b) => { b.hidden = false; });
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  $$('[data-action="install"]').forEach((b) => { b.hidden = true; });
  toast('SHOPIFY ilovasi o‘rnatildi!', 'success');
});
function registerServiceWorker() {
  // Faqat xavfsiz manzilda (https yoki localhost) ishlaydi; oddiy tarmoq IP manzilida o'tkazib yuboriladi.
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}

// ---------- Ishga tushirish ----------
function init() {
  applyTheme(themeMode);
  renderCurrencyUi();
  renderAccount();
  renderCounts();
  $('#year').textContent = String(new Date().getFullYear());
  $('#announce').hidden = Boolean(store.get(KEYS.announce, false));
  bindEvents();
  if (location.hash.startsWith('#/')) handleRoute();
  loadConfig();
  loadCatalog();
  validateSession();
  registerServiceWorker();
}
init();
