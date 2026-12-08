// O'zbekiston Markaziy banki (cbu.uz) rasmiy kursi: 1 USD = ? so'm.
// Kurs 6 soat keshlanadi. Internet bo'lmasa yoki sayt javob bermasa, .env dagi USD_UZS_RATE ishlatiladi.
const CBU_URL = 'https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/';
const CACHE_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000;

const BASE = String(process.env.BASE_CURRENCY || 'USD').trim().toUpperCase() === 'UZS' ? 'UZS' : 'USD';
const fallbackRate = Number(process.env.USD_UZS_RATE) > 0 ? Number(process.env.USD_UZS_RATE) : 12100;

let state = { rate: fallbackRate, date: null, source: 'fallback' };
let nextFetchAt = 0;
let inFlight = null;

async function fetchRate() {
  const response = await fetch(CBU_URL, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const [row] = await response.json();
  const rate = Number(row && row.Rate);
  if (!(rate > 1000 && rate < 1000000)) throw new Error('kurs noto‘g‘ri formatda');
  return { rate, date: row.Date || null, source: 'cbu' };
}

async function getUsdRate() {
  if (process.env.CURRENCY_API === 'off' || Date.now() < nextFetchAt) return state;
  if (!inFlight) {
    inFlight = fetchRate()
      .then((fresh) => { state = fresh; nextFetchAt = Date.now() + CACHE_MS; })
      .catch((err) => {
        nextFetchAt = Date.now() + RETRY_MS;
        if (state.source === 'fallback') console.warn(`ℹ Markaziy bank kursini olib bo‘lmadi (${err.message}). Zaxira kurs ishlatilmoqda: ${state.rate} so‘m.`);
      })
      .finally(() => { inFlight = null; });
  }
  await inFlight;
  return state;
}

module.exports = { BASE, getUsdRate };
