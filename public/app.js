const $ = (selector) => document.querySelector(selector);
const money = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(Number(value) || 0);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let products = [];
let categories = [];
let selectedCategory = '';
let cart = JSON.parse(localStorage.getItem('online-store-cart') || '[]');
let auth = JSON.parse(localStorage.getItem('online-store-auth') || 'null');

// Mahsulot rasmi: bazadagi rasm bo'lmasa yoki ochilmasa, nomiga (yoki kategoriyasiga) mos lokal rasm tanlanadi.
const IMAGE_DIR = '/images/products/';
const NAME_IMAGE_RULES = [
  [/earbud|airpod|\btws\b|simsiz quloqchin|беспроводн\S* наушник/i, 'earbuds'],
  [/head(set|phone)|quloqchin|naushnik|наушник|гарнитур/i, 'headset'],
  [/yoga|gilamcha|\bmat\b|коврик/i, 'yoga-mat'],
  [/bottle|shisha|butilka|flask|termos|thermos|бутыл|термос/i, 'bottle'],
  [/dumbbell|gantel|shtanga|kettlebell|гантел|штанг|гир[яи]/i, 'dumbbell'],
  [/basketbal|баскетбол/i, 'basketball'],
  [/football|soccer|futbol|\bto.?p(i|\b)|\bball\b|мяч|футбол/i, 'football'],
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
  [/\bcap\b|kepka|shapka|\bhat\b|кепк|шапк|бейсболк/i, 'cap'],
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
// Nomiga mos rasm topilmasa, kategoriyaning umumiy rasmi ishlatiladi.
const CATEGORY_IMAGE_RULES = [
  [/beauty|go.?zallik|kosmetik|красот|космет/i, 'category-beauty'],
  [/cloth|kiyim|fashion|apparel|moda|одежд|мода/i, 'category-clothing'],
  [/home|\buy\b|house|interior|ro.?zg.?or|дом|интерьер/i, 'category-home'],
  [/sport|fitness|спорт|фитнес/i, 'category-sports'],
  [/electron|elektron|gadget|gadjet|tech|texnika|электрон|техник|гаджет/i, 'category-electronics'],
  [/accessor|aksessuar|аксессуар/i, 'wallet']
];
function guessImage(p) {
  const texts = [p.name || '', `${p.name || ''} ${p.description || ''}`];
  for (const text of texts) for (const [rule, file] of NAME_IMAGE_RULES) if (rule.test(text)) return `${IMAGE_DIR}${file}.jpg`;
  for (const [rule, file] of CATEGORY_IMAGE_RULES) if (rule.test(p.category_name || '')) return `${IMAGE_DIR}${file}.jpg`;
  return '';
}
function productImage(p) {
  let src = String(p.image || '').trim();
  if (src && !/^(https?:)?\/\//i.test(src) && !src.startsWith('/') && !src.startsWith('data:')) src = '/' + src.replace(/^\.?\//, '');
  return src || guessImage(p);
}
function imageTag(p, className = '') {
  const src = productImage(p), fallback = guessImage(p);
  if (!src) return className ? '' : '<span>✦</span>';
  return `<img ${className ? `class="${className}"` : ''} src="${escapeHtml(src)}" data-fallback="${escapeHtml(fallback)}" alt="${escapeHtml(p.name)}" loading="lazy">`;
}
function wireImageFallbacks(root) {
  root.querySelectorAll('img[data-fallback]').forEach(img => img.addEventListener('error', () => {
    const fallback = img.dataset.fallback;
    if (fallback && !img.src.endsWith(fallback)) { img.src = fallback; return; }
    if (img.classList.contains('cart-thumb')) img.remove(); else img.parentElement.innerHTML = '<span>✦</span>';
  }));
}
function saveCart() { localStorage.setItem('online-store-cart', JSON.stringify(cart)); updateCartCount(); }
function updateCartCount() { const el = $('#cart-count'); if (el) el.textContent = cart.reduce((sum, item) => sum + item.quantity, 0); }
const CATEGORY_ICONS = [[/beauty|go.?zallik|kosmetik|красот|космет/i, '💄'], [/cloth|kiyim|apparel|одежд/i, '👕'], [/fashion|moda|мода/i, '👟'], [/electron|elektron|электрон/i, '💻'], [/home|\buy\b|house|дом/i, '🏠'], [/sport|fitness|спорт/i, '⚽'], [/accessor|aksessuar|аксессуар/i, '👜'], [/gadget|gadjet|гаджет/i, '🎧'], [/book|kitob|книг/i, '📚'], [/food|oziq|еда|продукт/i, '🍎'], [/toy|o.?yinchoq|игрушк/i, '🧸']];
function categoryIcon(name, i) { const hit = CATEGORY_ICONS.find(([rule]) => rule.test(name || '')); return hit ? hit[1] : ['✦', '◆', '●', '▲'][i % 4]; }
function renderCategories() {
  const box = $('.category-list'); if (!box || !categories.length) return;
  box.innerHTML = `<button class="category-card ${selectedCategory === '' ? 'active' : ''}" data-category=""><span>✦</span><h3>Barchasi</h3><small>Hamma mahsulotlar</small></button>` + categories.map((c, i) => `<button class="category-card ${selectedCategory === c.id ? 'active' : ''}" data-category="${c.id}"><span>${categoryIcon(c.name, i)}</span><h3>${escapeHtml(c.name)}</h3><small>Kategoriyani ko‘rish</small></button>`).join('');
  box.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => { selectedCategory = button.dataset.category ? Number(button.dataset.category) : ''; renderProducts(); renderCategories(); $('#products').scrollIntoView({ behavior: 'smooth' }); }));
}
function renderProducts() {
  const container = $('#products-list'); if (!container) return;
  const query = ($('#product-search')?.value || '').trim().toLowerCase();
  const shown = products.filter(p => (!selectedCategory || Number(p.category_id) === Number(selectedCategory)) && (!query || `${p.name} ${p.description || ''} ${p.category_name || ''}`.toLowerCase().includes(query)));
  container.innerHTML = shown.length ? shown.map(p => `<article class="product-card"><div class="product-image">${imageTag(p)}</div><div class="product-info"><small>${escapeHtml(p.category_name || 'Tanlangan mahsulot')}</small><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description || '')}</p><div class="product-buy"><strong>${money(p.price)}</strong><button class="add-button" data-add="${Number(p.id)}" aria-label="Savatchaga qo‘shish">+ Savatchaga</button></div></div></article>`).join('') : `<div class="empty-state">${products.length ? 'Bu bo‘limda mahsulot topilmadi.' : 'Hozircha mahsulotlar mavjud emas. MySQL bazasidagi products jadvalini tekshiring.'}</div>`;
  wireImageFallbacks(container);
  container.querySelectorAll('[data-add]').forEach(button => button.addEventListener('click', () => addToCart(Number(button.dataset.add))));
}
function toast(message) { const el = $('#toast'); if (!el) return; el.textContent = message; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2500); }
function addToCart(id) { const product = products.find(p => Number(p.id) === id); if (!product) return; const row = cart.find(item => item.productId === id); if (row) row.quantity = Math.min(row.quantity + 1, 99); else cart.push({ productId: id, quantity: 1 }); saveCart(); toast('Mahsulot savatchaga qo‘shildi.'); }
function ensureModal() {
  if (!$('#store-modal')) document.body.insertAdjacentHTML('beforeend', '<div class="store-modal" id="store-modal" aria-hidden="true"><section class="store-dialog" role="dialog" aria-modal="true"><button class="modal-close" aria-label="Yopish">×</button><div id="modal-content"></div></section></div>');
  $('#store-modal').addEventListener('click', e => { if (e.target.id === 'store-modal' || e.target.closest('.modal-close')) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
}
function openModal(html) { ensureModal(); $('#modal-content').innerHTML = html; $('#store-modal').classList.add('open'); $('#store-modal').setAttribute('aria-hidden', 'false'); }
function closeModal() { const modal = $('#store-modal'); if (modal) { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); } }
function showCart() {
  const lines = cart.map(item => { const p = products.find(row => Number(row.id) === item.productId); return p ? `<div class="cart-row">${imageTag(p, 'cart-thumb')}<div class="cart-info"><b>${escapeHtml(p.name)}</b><small>${money(p.price)} × <button data-qty="${p.id}" data-step="-1">−</button> ${item.quantity} <button data-qty="${p.id}" data-step="1">+</button></small></div><strong>${money(p.price * item.quantity)}</strong><button class="remove-item" data-remove="${p.id}" aria-label="O‘chirish">×</button></div>` : ''; }).join('');
  const total = cart.reduce((sum, item) => { const p = products.find(row => Number(row.id) === item.productId); return sum + (p ? Number(p.price) * item.quantity : 0); }, 0);
  openModal(`<span class="eyebrow">SIZNING TANLOVINGIZ</span><h2>Savatcha</h2>${lines || '<p class="empty-state">Savatchangiz hozircha bo‘sh.</p>'}<div class="cart-total"><span>Jami</span><strong>${money(total)}</strong></div><button class="primary-btn checkout-btn" ${cart.length ? '' : 'disabled'}>Buyurtmani rasmiylashtirish</button>`);
  wireImageFallbacks($('#modal-content'));
  $('#modal-content').querySelectorAll('[data-qty]').forEach(b => b.addEventListener('click', () => { const item = cart.find(i => i.productId === Number(b.dataset.qty)); if (item) item.quantity += Number(b.dataset.step); cart = cart.filter(i => i.quantity > 0); saveCart(); showCart(); }));
  $('#modal-content').querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => { cart = cart.filter(i => i.productId !== Number(b.dataset.remove)); saveCart(); showCart(); }));
  $('.checkout-btn')?.addEventListener('click', checkout);
}
function showAuth(mode = 'login') {
  const register = mode === 'register';
  openModal(`<span class="eyebrow">SHOPIFY HISOBI</span><h2>${register ? 'Hisob yarating' : 'Tizimga kiring'}</h2><form id="auth-form" class="auth-form">${register ? '<label>To‘liq ism<input name="fullName" autocomplete="name" required minlength="2"></label>' : ''}<label>Email<input name="email" type="email" autocomplete="email" required></label><label>Parol<input name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" required minlength="8"></label><p class="form-error" id="auth-error"></p><button class="primary-btn" type="submit">${register ? 'Ro‘yxatdan o‘tish' : 'Kirish'}</button></form><button class="text-button" id="auth-switch">${register ? 'Hisobingiz bormi? Kirish' : 'Yangi foydalanuvchimisiz? Ro‘yxatdan o‘tish'}</button>`);
  $('#auth-switch').addEventListener('click', () => showAuth(register ? 'login' : 'register'));
  $('#auth-form').addEventListener('submit', async e => { e.preventDefault(); const data = Object.fromEntries(new FormData(e.currentTarget)); const error = $('#auth-error'); try { const response = await fetch(`/api/auth/${register ? 'register' : 'login'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); auth = result; localStorage.setItem('online-store-auth', JSON.stringify(auth)); closeModal(); updateAccountButton(); toast('Xush kelibsiz!'); if (cart.length) showCart(); } catch (err) { error.textContent = err.message || 'Ulanishda xatolik.'; } });
}
function updateAccountButton() { const button = $('.login-btn'); if (button) { button.textContent = auth?.user?.full_name?.split(' ')[0] || 'Hisobga kirish'; button.href = '#'; button.onclick = e => { e.preventDefault(); auth ? (localStorage.removeItem('online-store-auth'), auth = null, updateAccountButton(), toast('Hisobdan chiqdingiz.')) : showAuth(); }; } }
async function checkout() {
  if (!auth?.token) return showAuth();
  try { const response = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ items: cart }) }); const result = await response.json(); if (response.status === 401) { auth = null; localStorage.removeItem('online-store-auth'); updateAccountButton(); return showAuth(); } if (!response.ok) throw new Error(result.error); cart = []; saveCart(); openModal(`<div class="order-success">✦</div><h2>Buyurtma qabul qilindi!</h2><p>Buyurtma №${result.orderId} · ${money(result.total)}</p><button class="primary-btn" id="done-button">Davom etish</button>`); $('#done-button').addEventListener('click', closeModal); } catch (e) { toast(e.message || 'Buyurtmani yuborib bo‘lmadi.'); }
}
function wireAssistant() {
  const panel = $('#chat-panel'); $('#ai-launcher')?.addEventListener('click', () => panel?.classList.toggle('open')); $('#chat-close')?.addEventListener('click', () => panel?.classList.remove('open')); $('#open-ai-promo')?.addEventListener('click', () => panel?.classList.add('open'));
  const messages = $('#chat-messages');
  function answer(question) {
    const q = question.toLowerCase();
    const list = (items, intro) => items.length ? `${intro} ${items.slice(0, 3).map(p => `${p.name} — ${money(p.price)}`).join(', ')}. Ularni katalogda topishingiz mumkin.` : null;
    const limit = q.match(/\d+(?:[.,]\d+)?/);
    if (/under|below|less|cheap|arzon|gacha|dan past/.test(q) || limit) {
      const max = limit ? Number(limit[0].replace(',', '.')) : 40;
      return list(products.filter(p => Number(p.price) <= max).sort((a, b) => a.price - b.price), `${money(max)} gacha bo‘lgan mahsulotlar:`) || `${money(max)} gacha mahsulot topilmadi.`;
    }
    if (/popular|best|top|mashhur|ommabop/.test(q)) return list(products, 'Eng mashhur mahsulotlarimiz:');
    if (/gift|present|sovg/.test(q)) return list(products.filter(p => /accessor|gadget/i.test(p.category_name || '')), 'Sovg‘a uchun ajoyib tanlovlar:') || list(products, 'Sovg‘a uchun tavsiyalar:');
    const words = q.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 2);
    const matches = products.filter(p => { const text = `${p.name} ${p.description || ''} ${p.category_name || ''}`.toLowerCase(); return words.some(w => text.includes(w)); });
    return list(matches, 'Mana sizga mos mahsulotlar:') || 'Hozircha mos mahsulot topilmadi. Qidiruvda kategoriya yoki mahsulot nomini sinab ko‘ring.';
  }
  function send(text) { if (!messages || !text.trim()) return; messages.insertAdjacentHTML('beforeend', `<div class="message user-message"><div class="message-bubble">${escapeHtml(text)}</div></div><div class="message assistant-message"><div class="message-avatar">✦</div><div class="message-bubble">${escapeHtml(answer(text))}</div></div>`); messages.scrollTop = messages.scrollHeight; }
  $('#chat-form')?.addEventListener('submit', e => { e.preventDefault(); const input = $('#chat-input'); send(input.value); input.value = ''; });
  document.querySelectorAll('.quick-prompts [data-prompt]').forEach(b => b.addEventListener('click', () => send(b.dataset.prompt)));
}
async function init() {
  updateCartCount(); updateAccountButton(); wireAssistant();
  $('#cart-button')?.addEventListener('click', showCart); $('#product-search')?.addEventListener('input', renderProducts);
  await loadCatalog();
}
async function loadCatalog() {
  try {
    const [productResponse, categoryResponse] = await Promise.all([fetch('/api/products'), fetch('/api/categories')]);
    if (!productResponse.ok || !categoryResponse.ok) {
      const body = await (productResponse.ok ? categoryResponse : productResponse).json().catch(() => ({}));
      throw new Error(body.error || 'API so‘rovi bajarilmadi');
    }
    products = await productResponse.json(); categories = await categoryResponse.json(); renderCategories(); renderProducts();
  } catch (error) {
    console.error(error);
    const container = $('#products-list');
    const reason = error instanceof TypeError ? 'Server ishlamayapti. Terminalda npm start ni ishga tushiring.' : error.message;
    if (container) {
      container.innerHTML = `<div class="empty-state">Mahsulotlarni yuklab bo‘lmadi.<br><small>${escapeHtml(reason)}</small><br><br><button class="add-button" id="retry-load">Qayta urinish</button></div>`;
      $('#retry-load')?.addEventListener('click', () => { container.innerHTML = '<p class="loading">Yuklanmoqda...</p>'; loadCatalog(); });
    }
  }
}
document.addEventListener('DOMContentLoaded', init);
