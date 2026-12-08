// Ixtiyoriy AI yordamchi — Claude (Anthropic) API orqali.
// Yoqish: `ant auth login` qilib .env ga AI_ASSISTANT=on yozing, yoki .env ga ANTHROPIC_API_KEY=... qo'ying.
// Sozlanmagan bo'lsa yoki API xato bersa, saytdagi oddiy (qoidaga asoslangan) yordamchi ishlaydi.
const Anthropic = require('@anthropic-ai/sdk');

const AnthropicClient = Anthropic.default || Anthropic;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

// Bo'sh ANTHROPIC_API_KEY= qatori boshqa kirish usullarini (ant auth login) to'sib qo'ymasligi uchun olib tashlanadi.
if (process.env.ANTHROPIC_API_KEY !== undefined && !process.env.ANTHROPIC_API_KEY.trim()) delete process.env.ANTHROPIC_API_KEY;
const flag = String(process.env.AI_ASSISTANT || '').trim().toLowerCase();
const enabled = !['0', 'off', 'false', 'no'].includes(flag)
  && (Boolean(process.env.ANTHROPIC_API_KEY) || ['1', 'on', 'true', 'yes'].includes(flag));

const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: 'Xaridorga qisqa javob (1–4 gap), Markdown’siz.' },
    product_ids: { type: 'array', items: { type: 'integer' }, description: 'Javobda tavsiya qilingan mahsulotlar id raqamlari, ko‘pi bilan 4 ta.' }
  },
  required: ['reply', 'product_ids'],
  additionalProperties: false
};

let client = null;
function getClient() {
  if (!client) client = new AnthropicClient({ timeout: 30000, maxRetries: 1 });
  return client;
}

function catalogText(products) {
  return products.map((p) => [
    `#${p.id}`,
    p.name,
    p.category_name || '-',
    `${p.price}${p.old_price > p.price ? ` (avval ${p.old_price})` : ''}`,
    p.stock > 0 ? `omborda ${p.stock} ta` : 'tugagan',
    p.reviews_count ? `reyting ${p.rating}/5 (${p.reviews_count} ta sharh)` : 'sharh yo‘q',
    String(p.description || '').replace(/\s+/g, ' ').slice(0, 160)
  ].join(' | ')).join('\n');
}

function systemPrompt({ products, base, delivery }) {
  return [
    'Sen SHOPIFY online do‘konining xarid bo‘yicha yordamchisisan.',
    'Xaridorga katalogdan mos mahsulot tanlashda, mahsulotlarni solishtirishda, sovg‘a tanlashda va do‘kon qoidalari bo‘yicha savollarda yordam berasan.',
    'Faqat quyidagi katalogdagi mahsulotlarni tavsiya qil. Katalogda yo‘q mahsulot, narx, chegirma yoki xususiyatni o‘ylab topma; bilmasang, ochiq ayt.',
    'Tugagan mahsulotni tavsiya qilsang, tugaganini ayt.',
    'Xaridor qaysi tilda yozsa, o‘sha tilda javob ber (odatda o‘zbek tilida, lotin yozuvida). Qisqa yoz: 1–4 gap, ro‘yxat va Markdown ishlatma.',
    'Javobda tilga olgan mahsulotlaringning id raqamlarini product_ids ga yoz (eng mosi birinchi, ko‘pi bilan 4 ta). Mahsulot tavsiya qilmasang, bo‘sh ro‘yxat qaytar.',
    '',
    'Do‘kon qoidalari:',
    `- Narxlar ${base} da. Saytda ular so‘mda ham ko‘rsatiladi (Markaziy bank kursi bo‘yicha).`,
    `- Kuryer orqali yetkazib berish ${delivery.fee} ${base}; ${delivery.freeFrom} ${base} dan ortiq xaridda bepul. Topshirish punktidan olib ketish bepul.`,
    '- To‘lov mahsulot qo‘lga tekkanda: naqd pul yoki bank kartasi (Uzcard/Humo).',
    '- Buyurtma berish uchun saytda ro‘yxatdan o‘tish kerak. Buyurtmani "Buyurtmalarim" bo‘limidan kuzatish va jo‘natilmaguncha bekor qilish mumkin.',
    '- Mahsulotni 14 kun ichida qaytarish mumkin.',
    '',
    'Katalog (id | nom | kategoriya | narx | ombor | reyting | tavsif):',
    catalogText(products)
  ].join('\n');
}

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  const items = history.slice(-10)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1200) }));
  while (items.length && items[0].role !== 'user') items.shift();
  return items;
}

const warned = new Set();
function warnOnce(key, message) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
}
function logError(error) {
  if (error instanceof AnthropicClient.AuthenticationError) warnOnce('auth', '✖ AI yordamchi: Claude API kaliti noto‘g‘ri yoki muddati o‘tgan (ANTHROPIC_API_KEY / ant auth login).');
  else if (error instanceof AnthropicClient.PermissionDeniedError) warnOnce('perm', '✖ AI yordamchi: bu kalitga tanlangan modeldan foydalanishga ruxsat yo‘q.');
  else if (error instanceof AnthropicClient.RateLimitError) console.warn('ℹ AI yordamchi: so‘rovlar limiti tugadi (429), oddiy yordamchi ishlatildi.');
  else if (error instanceof AnthropicClient.APIConnectionError) console.warn('ℹ AI yordamchi: Anthropic serveriga ulanib bo‘lmadi (internetni tekshiring).');
  else if (error instanceof AnthropicClient.APIError) console.warn(`ℹ AI yordamchi: API xatosi ${error.status}: ${error.message}`);
  else if (error instanceof SyntaxError) console.warn('ℹ AI yordamchi: javobni o‘qib bo‘lmadi.');
  else console.warn('ℹ AI yordamchi xatosi:', error.message);
}

// Javob: { reply, product_ids } yoki null (unda sayt oddiy yordamchiga o'tadi).
async function ask({ message, history, products, base, delivery }) {
  if (!enabled) return null;
  const validIds = new Set(products.map((p) => Number(p.id)));
  try {
    const response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 4096,
      // Model xavfsizlik sababli rad etsa, so'rov Anthropic tavsiya qilgan zaxira modelda qayta bajariladi.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema: REPLY_SCHEMA } },
      system: systemPrompt({ products, base, delivery }),
      messages: [...cleanHistory(history), { role: 'user', content: message }]
    });
    if (response.stop_reason === 'refusal') {
      return { reply: 'Bu savolga javob bera olmayman. Mahsulot tanlashda yordam beraymi?', product_ids: [] };
    }
    const text = response.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
    const data = JSON.parse(text);
    const reply = String(data.reply || '').trim().slice(0, 1500);
    if (!reply) return null;
    const ids = (Array.isArray(data.product_ids) ? data.product_ids : []).map(Number).filter((id) => validIds.has(id));
    return { reply, product_ids: [...new Set(ids)].slice(0, 4) };
  } catch (error) {
    logError(error);
    return null;
  }
}

module.exports = { enabled, model: MODEL, ask };
