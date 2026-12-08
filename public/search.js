/* =========================================================
   Aqlli qidiruv — server (Node.js) va brauzer uchun umumiy modul.
   - o‘ / o' / o`  /  "o" — hammasi bir xil hisoblanadi
   - kirill yozuvi lotinga o‘giriladi (худи → xudi, телефон → telefon)
   - ruscha/inglizcha so‘zlar o‘zbekcha nomlarga bog‘lanadi (наушники → quloqchin)
   - kichik imlo xatolari kechiriladi (krosovka → krossovka)
   - natijalar mosligiga qarab saralanadi va "Siz buni nazarda tutdingizmi?" taklif qilinadi
   ========================================================= */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ShopSearch = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CYRILLIC = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu',
    я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h'
  };

  // Matn: kichik harf, kirill → lotin, apostroflarsiz, faqat harf/raqam va bo'sh joy.
  function normalize(text) {
    return String(text == null ? '' : text).toLowerCase()
      .replace(/[а-яёўқғҳ]/g, (ch) => (ch in CYRILLIC ? CYRILLIC[ch] : ch))
      .replace(/[‘’'`ʻʼ´]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }
  // Talaffuzi yaqin harflar birlashtiriladi: q≈k, h≈x (quloqchin / kuloqchin, xudi / hudi).
  const fold = (text) => text.replace(/q/g, 'k').replace(/h/g, 'x');
  const prep = (text) => fold(normalize(text));

  // Bir xil narsaning turli tillardagi nomlari (birinchisi — katalogdagi asosiy so'z).
  const RAW_SYNONYMS = [
    ['telefon', 'smartfon', 'phone', 'smartphone', 'mobil', 'iphone', 'android'],
    ['krossovka', 'krossovki', 'sneaker', 'sneakers', 'kedi', 'kedy', 'poyabzal', 'oyoq kiyim', 'obuv', 'shoes'],
    ['kurtka', 'jacket', 'kofta'],
    ['futbolka', 't shirt', 'tshirt', 'mayka'],
    ['xudi', 'hoodie', 'tolstovka', 'sviter', 'sweatshirt'],
    ['shim', 'jinsi', 'jeans', 'djinsi', 'dzhinsy', 'bryuki', 'pants'],
    ['koylak', 'dress', 'plate', 'platye', 'sarafan'],
    ['kepka', 'beysbolka', 'cap', 'panama'],
    ['soat', 'watch', 'chasy', 'chasi', 'smartwatch'],
    ['quloqchin', 'naushnik', 'naushniki', 'headphones', 'headphone', 'earbuds', 'airpods', 'garnitura', 'headset'],
    ['karnay', 'kolonka', 'speaker', 'dinamik'],
    ['noutbuk', 'laptop', 'notebook', 'kompyuter', 'computer', 'macbook'],
    ['planshet', 'tablet', 'ipad'],
    ['fotoapparat', 'kamera', 'camera', 'fotik'],
    ['hamyon', 'wallet', 'koshelek', 'koshelyok', 'portmone'],
    ['kozoynak', 'glasses', 'sunglasses', 'ochki'],
    ['ryukzak', 'backpack', 'sumka', 'bag', 'portfel'],
    ['power bank', 'powerbank', 'pauerbank', 'zaryadka', 'akkumulyator', 'charger'],
    ['klaviatura', 'keyboard'],
    ['sichqoncha', 'mouse', 'mish', 'mishka'],
    ['atir', 'parfyum', 'parfum', 'perfume', 'duxi', 'eau de parfum'],
    ['krem', 'cream'],
    ['lab boyogi', 'pomada', 'lipstick', 'pomadka'],
    ['tush', 'mascara'],
    ['shampun', 'shampoo'],
    ['chiroq', 'lampa', 'lamp', 'svetilnik'],
    ['yostiq', 'pillow', 'podushka'],
    ['krujka', 'mug', 'chashka', 'piyola', 'cup', 'stakan'],
    ['sham', 'candle', 'svecha'],
    ['osimlik', 'plant', 'rastenie', 'gul', 'tsvetok', 'flower'],
    ['gilamcha', 'kovrik', 'yoga mat'],
    ['gantel', 'ganteli', 'dumbbell', 'shtanga'],
    ['top', 'myach', 'ball', 'koptok'],
    ['futbol', 'football', 'soccer'],
    ['basketbol', 'basketball'],
    ['butilka', 'bottle', 'flyaga', 'shisha'],
    ['termos', 'thermos'],
    ['etik', 'botinka', 'botinki', 'sapogi', 'boots', 'boot'],
    ['shippak', 'sandal', 'sandali', 'sandalii', 'tapochki', 'tapka', 'slippers', 'sandals'],
    ['tufli', 'tuflya', 'loafers', 'oxford'],
    ['konstruktor', 'lego', 'constructor'],
    ['oyinchoq', 'igrushka', 'igrushki', 'toy', 'toys'],
    ['ayiqcha', 'ayiq', 'teddy', 'plyushevyy'],
    ['velosiped', 'bike', 'bicycle', 'velik'],
    ['choynak', 'chaynik', 'kettle'],
    ['blender', 'mikser', 'mixer'],
    ['changyutgich', 'pilesos', 'vacuum'],
    ['kofe', 'coffee', 'kofemashina', 'espresso'],
    ['fen', 'soch quritgich', 'hair dryer'],
    ['tova', 'skovoroda', 'skovorodka', 'frying pan'],
    ['pichoq', 'noj', 'noji', 'knife', 'knives'],
    ['choy', 'tea', 'chay'],
    ['tarozi', 'vesi', 'scale', 'scales'],
    ['daftar', 'tetrad', 'bloknot', 'journal', 'notepad'],
    ['qalam', 'karandash', 'karandashi', 'pencil', 'pencils'],
    ['kitob', 'kniga', 'knigi', 'book', 'books'],
    ['ruchka', 'avtoruchka', 'pen'],
    ['kanselyariya', 'kanstovari', 'kantselyariya', 'stationery'],
    ['mushuk', 'koshka', 'cat', 'pishak'],
    ['it', 'sobaka', 'dog', 'kuchuk'],
    ['uy hayvonlari', 'hayvon', 'pet', 'pets', 'zootovari'],
    ['bilaguzuk', 'braslet', 'bracelet'],
    ['marjon', 'kulon', 'ojerele', 'necklace'],
    ['sirga', 'sergi', 'earrings', 'earring'],
    ['zargarlik', 'yuvelirka', 'jewelry', 'jewellery', 'bijuteriya'],
    ['chamadon', 'chemodan', 'suitcase', 'luggage'],
    ['chodir', 'palatka', 'tent'],
    ['sayohat', 'travel', 'puteshestvie', 'turizm', 'turistik'],
    ['bolalar', 'detskiy', 'detskie', 'kids', 'children'],
    ['oshxona', 'kuxnya', 'kitchen'],
    ['maishiy texnika', 'bitovaya texnika', 'appliances'],
    ['sport', 'fitnes', 'fitness', 'trenirovka'],
    ['kiyim', 'clothes', 'odejda', 'kiyim kechak'],
    ['elektronika', 'electronics', 'texnika', 'gadjet', 'gadget'],
    ['aksessuar', 'accessories'],
    ['gozallik', 'beauty', 'kosmetika', 'cosmetics'],
    ['uy uchun', 'home', 'dom', 'interer']
  ];
  const SYNONYMS = RAW_SYNONYMS.map((group) => group.map(prep));
  // Taklifda ko'rsatish uchun: "nausxnik" (ichki shakl) → "naushnik".
  const SYNONYM_DISPLAY = new Map(RAW_SYNONYMS.flat().map((w) => [prep(w), normalize(w)]));

  // Ma'no bermaydigan so'zlar (qidiruvga ta'sir qilmaydi).
  const STOP = new Set(['va', 'uchun', 'bilan', 'menga', 'kerak', 'bor', 'bormi', 'qanday', 'qaysi', 'eng', 'arzon', 'qimmat', 'yaxshi', 'zor',
    'yangi', 'sotib', 'olish', 'olmoqchiman', 'dlya', 'i', 'the', 'for', 'and', 'a', 'na', 's', 'v', 'kupit', 'buy', 'mne', 'nujen', 'nujna']
    .map(prep));
  // O'zbekcha qo'shimchalar (kepkalar → kepka, butilkasi → butilka).
  const SUFFIXES = ['larimiz', 'laringiz', 'larini', 'lardan', 'larning', 'larga', 'larda', 'larni', 'lari', 'lar', 'ning', 'dagi', 'dan', 'ni', 'ga', 'da', 'si'].map(fold);
  function stem(word) {
    for (const s of SUFFIXES) if (word.length - s.length >= 4 && word.endsWith(s)) return word.slice(0, -s.length);
    return word;
  }
  // So'zning qidiruvdagi shakllari: o'zi, qo'shimchasiz o'zagi va q/k → g' almashuvi (chirog‘i → chiroq, ryukzagi → ryukzak).
  function wordForms(word) {
    const forms = new Set([word]);
    const base = stem(word);
    forms.add(base);
    if (/^\D{3,}gi$/.test(word)) forms.add(`${word.slice(0, -2)}k`);
    return [...forms];
  }
  // "6 soat", "7 kungacha" — vaqt birligi (soat = "hour"), mahsulot turi emas: qidiruvda hisobga olinmaydi.
  // (matn bu yerda allaqachon fold() qilingan: ch → cx, q → k)
  const UNIT_AFTER_NUMBER = /(\d) (soat|soatgacxa|kun|kungacxa|oy|oygacxa|daqika|yil)(?= |$)/g;

  // Damerau–Levenshtein masofasi (chegaradan oshsa erta to'xtaydi).
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const rows = [];
    for (let i = 0; i <= a.length; i++) rows.push([i]);
    for (let j = 1; j <= b.length; j++) rows[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let best = Infinity;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2][j - 2] + 1);
        rows[i][j] = v;
        if (v < best) best = v;
      }
      if (best > max) return max + 1;
    }
    return rows[a.length][b.length];
  }
  // Qisqa so'zlarda xato kechirilmaydi (aks holda "xudi" ≈ "xidi" kabi tasodifiy mosliklar chiqadi).
  const maxTypos = (word) => (/\d/.test(word) ? 0 : word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0);

  function specsText(specs) {
    if (!specs) return '';
    if (typeof specs === 'string') { try { specs = JSON.parse(specs); } catch { return specs; } }
    return Object.entries(specs).map(([k, v]) => `${k} ${v}`).join(' ');
  }
  // Har bir mahsulot uchun tayyorlangan indeks (bir marta hisoblanadi).
  const cache = new WeakMap();
  function indexOf(p) {
    let entry = cache.get(p);
    const key = `${p.name}|${p.category_name}|${p.description}|${typeof p.specs === 'string' ? p.specs : JSON.stringify(p.specs || '')}`;
    if (entry && entry.key === key) return entry;
    const fields = [
      [prep(p.name), 3],
      [prep(p.category_name), 2],
      [prep(p.description).replace(UNIT_AFTER_NUMBER, '$1'), 1],
      [prep(specsText(p.specs)).replace(UNIT_AFTER_NUMBER, '$1'), 1]
    ].map(([text, weight]) => {
      const words = text.split(' ').filter(Boolean);
      // O'zaklar ham qo'shiladi: "stol cxirogi" matnida "cxirok" ham topiladi.
      const extra = [...new Set(words.flatMap((w) => wordForms(w).slice(1)))].filter((f) => f.length >= 3);
      return { text: ` ${text} ${extra.length ? `| ${extra.join(' ')} ` : ''}`, words, all: [...words, ...extra], weight };
    });
    entry = { key, fields };
    cache.set(p, entry);
    return entry;
  }

  // So'rovdagi so'zlar va ularning muqobillari.
  function parseQuery(query) {
    const words = prep(query).split(' ').filter((w) => w && (w.length > 1 || /\d/.test(w)) && !STOP.has(w));
    return words.map((word) => {
      const variants = wordForms(word);
      const base = variants[1] || word;
      const forms = new Map(variants.map((v) => [v, 1]));
      const typoForms = new Set(); // imlo xatosi orqali qo'shilgan shakllar ("krosovka" → "krossovka")
      for (const group of SYNONYMS) {
        // Guruhga faqat aniq, boshlanishi yoki 1 ta harf xatosi bilan bog'lanadi ("sneakers" ≠ "speaker").
        const exact = group.some((f) => forms.has(f) || (base.length >= 4 && f.startsWith(base)));
        const typo = !exact && group.some((f) => f.length >= 6 && !f.includes(' ') && distance(base, f, 1) <= 1);
        if (!exact && !typo) continue;
        group.forEach((f) => {
          if (forms.has(f)) return;
          forms.set(f, 0.8);
          if (typo) typoForms.add(f);
        });
      }
      return { word, base, forms, typoForms };
    });
  }

  // Bitta so'zning mahsulotga mosligi: 0 — mos emas.
  function matchToken(token, entry) {
    let best = 0;
    let fuzzyOnly = true;
    for (const field of entry.fields) {
      for (const [form, factor] of token.forms) {
        const own = factor === 1; // foydalanuvchining o'z so'zi (sinonim emas)
        const numeric = /^\d+$/.test(form);
        let score = 0;
        if (field.text.includes(` ${form} `)) score = 10;
        else if (!numeric && field.text.includes(` ${form}`)) {
          // So'z boshi: "kepka" → "kepkasi" (qo'shimcha qisqa — kuchliroq), "to'p" → "to'plami" (boshqa so'z — kuchsizroq)
          const extra = Math.min(...field.all.filter((w) => w.startsWith(form)).map((w) => w.length - form.length));
          score = extra <= 3 ? 8 : 6;
        }
        if (score) {
          if (!token.typoForms.has(form)) fuzzyOnly = false;
          best = Math.max(best, score * factor * field.weight);
          continue;
        }
        // Imlo xatosi faqat foydalanuvchi yozgan so'zga kechiriladi.
        const typos = own ? maxTypos(form) : 0;
        if (!typos || form.includes(' ')) continue;
        for (const w of field.words) {
          if (w.length < 3) continue;
          if (distance(form, w, typos) <= typos || (form.length >= 6 && w.length > form.length && distance(form, w.slice(0, form.length), typos) <= typos)) {
            best = Math.max(best, 3 * factor * field.weight);
            break;
          }
        }
      }
    }
    return { score: best, fuzzyOnly: best > 0 && fuzzyOnly };
  }

  // Imlo xatosini tuzatish taklifi: katalogdagi eng yaqin so'z.
  function suggestWord(word, products) {
    const typos = maxTypos(word);
    if (!typos) return null;
    let best = null;
    let bestDistance = typos + 1;
    for (const p of products) {
      for (const field of indexOf(p).fields.slice(0, 2)) {
        for (const w of field.words) {
          if (w === word || w.length < 3) continue;
          const d = distance(word, w, typos);
          if (d < bestDistance) { best = w; bestDistance = d; }
        }
      }
    }
    return best;
  }
  // Katalogda yaqin so'z bo'lmasa — xato bilan bog'langan sinonimlardan eng yaqini ("naushnk" → "naushnik").
  function closestTypoForm(token) {
    let best = null;
    let bestDistance = Math.max(1, maxTypos(token.base)) + 1;
    for (const f of token.typoForms) {
      if (f.includes(' ')) continue;
      const d = distance(token.base, f, bestDistance - 1);
      if (d < bestDistance) { best = f; bestDistance = d; }
    }
    return best;
  }
  // Ko'rsatish uchun asl (apostrofli) so'zni topish: "koylak" → "ko‘ylak".
  function displayWord(folded, products) {
    for (const p of products) {
      for (const raw of String(p.name || '').split(/\s+/)) {
        const clean = raw.toLowerCase().replace(/[^\p{L}\p{N}‘’'`ʻʼ]+/gu, '');
        if (prep(clean) === folded) return clean;
      }
    }
    return SYNONYM_DISPLAY.get(folded) || folded;
  }

  /**
   * Mahsulotlarni qidirish.
   * @returns {{ items: Array<{product, score}>, partial: boolean, suggestion: string|null }}
   *   partial — hamma so'z mos kelmadi, faqat qisman mos natijalar
   *   suggestion — imlo xatosi bo'lsa, tuzatilgan so'rov
   */
  function search(products, query, { limit = 0 } = {}) {
    const tokens = parseQuery(query);
    if (!tokens.length) return { items: [], partial: false, suggestion: null, empty: true };
    const whole = prep(query);
    const full = [];
    const partial = [];
    const fuzzyWords = new Set(); // faqat taxminiy mos kelgan so'zlar
    const exactWords = new Set(); // kamida bitta mahsulotda aniq topilgan so'zlar
    const hits = [];
    for (const p of products) {
      const entry = indexOf(p);
      const matches = tokens.map((token) => matchToken(token, entry));
      matches.forEach((m, i) => { if (m.score) (m.fuzzyOnly ? fuzzyWords : exactWords).add(tokens[i].word); });
      if (matches.some((m) => m.score)) hits.push({ p, entry, matches });
    }
    for (const { p, entry, matches } of hits) {
      let score = 0;
      let matched = 0;
      matches.forEach((m, i) => {
        // So'z boshqa mahsulotlarda aniq topilgan bo'lsa, bu yerdagi taxminiy moslik hisobga olinmaydi
        // ("chamadon" → chamadon, "changdon" emas).
        if (!m.score || (m.fuzzyOnly && exactWords.has(tokens[i].word))) return;
        matched += 1;
        score += m.score;
      });
      if (!matched) continue;
      const name = entry.fields[0].text;
      if (whole.length >= 3 && name.includes(` ${whole}`)) score += name.startsWith(` ${whole}`) ? 15 : 8;
      (matched === tokens.length ? full : partial).push({ product: p, score: score + matched * 5 });
    }
    const byScore = (a, b) => b.score - a.score || (b.product.sold_count || 0) - (a.product.sold_count || 0) || (b.product.rating || 0) - (a.product.rating || 0);
    const items = (full.length ? full : partial).sort(byScore);

    // "Siz buni nazarda tutdingizmi?" — faqat xatoli so'zlar bo'lsa yoki natija yo'q bo'lsa.
    let suggestion = null;
    const needsFix = tokens.filter((t) => !exactWords.has(t.word) && (fuzzyWords.has(t.word) || !items.length));
    if (needsFix.length) {
      let changed = false;
      const fixed = tokens.map((t) => {
        if (!needsFix.includes(t)) return t.word;
        const w = suggestWord(t.base, products) || closestTypoForm(t);
        if (w && w !== t.word) { changed = true; return w; }
        return t.word;
      });
      if (changed) suggestion = fixed.map((w) => displayWord(w, products)).join(' ');
    }
    return { items: limit ? items.slice(0, limit) : items, total: items.length, partial: !full.length && items.length > 0, suggestion, empty: false };
  }

  return { normalize, prep, search, parseQuery, distance };
});
