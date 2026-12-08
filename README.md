# SHOPIFY — Online do'kon

Node.js + Express + MySQL asosidagi to'liq online do'kon: katalog, filtrlar, savatcha, promokodlar,
buyurtma berish va kuzatish, sevimlilar, solishtirish, saqlangan manzillar, sharhlar va AI yordamchi.
Hozircha faqat **xaridor (sotib oluvchi) paneli** bor — sotuvchi/admin paneli keyingi bosqichda qo'shiladi.
Sayt telefon, planshet va kompyuterga moslashgan, yorug' / qorong'i / tizim rejimlari bor.

## Imkoniyatlar

**Xaridor uchun**
- **Katalog: 15 ta bo'lim, 70 ta mahsulot**, hammasi rasm va xususiyatlar bilan:
  - kiyim-kechak, poyabzal, elektronika, gadjetlar, maishiy texnika, oshxona;
  - uy uchun, go'zallik, sport, bolalar uchun, kitob va kanselyariya;
  - uy hayvonlari, soat va zargarlik, aksessuarlar, sayohat.
- **Ixcham header**: logotip, **"Katalog"** tugmasi, keng qidiruv va belgilar.
  "Katalog" bitta katta menyuni ochadi:
  - chapda barcha bo'limlar (rasm bilan);
  - o'rtada tanlangan bo'limning ommabop mahsulotlari;
  - o'ngda tezkor havolalar: chegirmalar, sevimlilar, solishtirish, buyurtmalar, yordam, AI yordamchi.
- **Aqlli qidiruv** (`public/search.js`, brauzer va server bir xil algoritmni ishlatadi):
  - xatolarni kechiradi: "krosovka" → krossovka, "naushnk" → naushnik;
  - lotin va kirill: "наушники" → naushnik;
  - sinonimlar (o'zbek / rus / ingliz): "telefon", "smartfon", "phone";
  - o'zbekcha qo'shimchalar: "chiroqlar", "chirog'i" → chiroq;
  - natija bo'lmasa "Siz buni nazarda tutdingizmi?" taklifi va ommabop so'rovlar chiqadi.
- Qidiruv oynasi:
  - yozayotganda mahsulotlar va bo'limlar ko'rinadi;
  - qidiruv tarixi saqlanadi;
  - ommabop so'rovlar bazadan olinadi (`search_queries` jadvali);
  - `/` tugmasi bilan tezkor qidiruv ochiladi.
- Katalog: kategoriyalar, narx oralig'i, "sotuvda bor", "chegirmada", "reytingi 4★ va yuqori"
  filtrlari, mosligi bo'yicha va yana 7 xil saralash, setka / ro'yxat ko'rinishi.
- "Siz uchun" bo'limi: ko'rilgan, sevimli va savatdagi mahsulotlar kategoriyalariga qarab tavsiyalar.
- Mahsulot sahifasi:
  - rasm, narx (so'm va dollarda), ombordagi soni;
  - **xususiyatlar jadvali**;
  - yetkazish sanasi ("ertaga, 10-dekabr");
  - sharhlar va yulduzcha baholar ("Xarid qilgan" belgisi bilan);
  - "Ko'pincha birga olinadi" — haqiqiy buyurtmalardan hisoblanadi, bir bosishda hammasini savatga qo'shish mumkin;
  - o'xshash mahsulotlar va ulashish havolasi (`#/product/5`).
- **Solishtirish** (`#/compare`):
  - 4 tagacha mahsulot;
  - narx, chegirma, reyting va barcha xususiyatlar yonma-yon;
  - eng yaxshi qiymat belgilanadi;
  - "faqat farqlarni ko'rsatish" rejimi bor.
- Savatcha: miqdorni o'zgartirish, bepul yetkazishgacha qolgan summa, promokod.
- Buyurtma: 14 ta viloyat, kuryer yoki topshirish punkti, naqd yoki karta (olganda to'lanadi), izoh, taxminiy yetkazish sanasi.
- **Manzillarim** (`#/addresses`):
  - 10 tagacha manzil saqlanadi;
  - asosiy manzil tanlanadi;
  - buyurtma berishda bir bosishda tanlanadi;
  - yangi manzilni buyurtma paytida saqlash mumkin.
- Buyurtmalarim:
  - holatini kuzatish (Kutilmoqda → Tayyorlanmoqda → Yo'lda → Yetkazildi);
  - jo'natilmaguncha bekor qilish, qayta buyurtma;
  - **chekni chop etish / PDF**.
- Sevimlilar (hisobga kirganda serverda saqlanadi), yaqinda ko'rilganlar, profil va parolni o'zgartirish.
- Ilova sifatida o'rnatish (PWA): menyuda "Ilovani o'rnatish" tugmasi chiqadi (https yoki localhost'da),
  internet uzilsa ham sahifa va rasmlar keshdan ochiladi.
- Valyuta: so'm yoki dollar. Kurs har 6 soatda Markaziy bank saytidan olinadi
  ([cbu.uz](https://cbu.uz/uz/arkhiv-kursov-valyut/veb-masteram/)); internet bo'lmasa, `.env` dagi zaxira kurs ishlatiladi.
- Yorug' / qorong'i / tizim rejimi (tanlov saqlanadi, sahifa ochilganda "miltillamaydi").
- Yordamchi chat: byudjet, kategoriya, sovg'a, yetkazish, to'lov va qaytarish haqidagi savollarga javob beradi.
- Aloqa formasi, yangiliklarga obuna, xaritada manzil.

**Xavfsizlik**: parollar bcrypt bilan saqlanadi, JWT (7 kun), so'rovlar soni cheklangan
(ro'yxatdan o'tish, kirish, formalar, buyurtmalar, qidiruv statistikasi), narx va ombor tekshiruvi serverda
tranzaksiya ichida, xavfsizlik sarlavhalari qo'yilgan.

## Talablar
- [Node.js](https://nodejs.org) 18 yoki undan yangi
- MySQL 8 yoki MariaDB: XAMPP / OpenServer yoki loyiha ichidagi lokal MariaDB (`start-db.bat`)

## Ishga tushirish

### Eng oson yo'l (Windows): `start.bat`
1. [Node.js](https://nodejs.org) (LTS) va [XAMPP](https://www.apachefriends.org) o'rnatilgan bo'lsin.
2. Loyiha papkasidagi **`start.bat`** faylini ikki marta bosing.

`start.bat` quyidagilarni o'zi qiladi:
- Node.js borligini tekshiradi;
- `.env` faylini yaratadi va kutubxonalarni o'rnatadi;
- bazani yoqadi: `.local-db` papkasi bo'lsa — `start-db.bat` orqali lokal MariaDB (port 3307),
  bo'lmasa — XAMPP MySQL (port 3306);
- serverni ishga tushiradi va saytni brauzerda ochadi.

### Lokal MariaDB (XAMPP'siz)
1. [MariaDB ZIP](https://mariadb.org/download/) versiyasini yuklab, `.local-db\mariadb` papkasiga oching.
2. **`start-db.bat`** ni ikki marta bosing. Baza `127.0.0.1:3307` da ochiladi, faqat shu kompyuterdan ulanish mumkin.
   Bu oynani yopmang.
3. `.env` da `DB_PORT=3307` bo'lsin, keyin `start.bat` yoki `npm start`.

### Qo'lda (har qanday tizim)
```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm start
```
Brauzerda terminalda ko'rsatilgan manzilni oching (odatda **http://localhost:3000**).
Terminal bir xil Wi-Fi'dagi telefondan ochish uchun manzilni ham ko'rsatadi (masalan, `http://192.168.1.5:3000`).

Server birinchi ishga tushganda bazani, jadvallarni va namuna mahsulotlarni **avtomatik** yaratadi.
Eski versiyadagi baza bo'lsa, yetishmayotgan ustunlar va jadvallar o'zi qo'shiladi, mavjud ma'lumotlar o'chmaydi.
3000-port band bo'lsa, keyingi bo'sh port ishlatiladi. MySQL ulanmasa, server har 5 soniyada qayta urinadi.

## Buyurtma holatlari
Sotuvchi paneli hali yo'q, shuning uchun yangi buyurtmalar **"Kutilmoqda"** holatida qoladi.
Holatni bazada o'zgartirish mumkin:
`UPDATE orders SET status = 'Shipped' WHERE id = 5;`
Holatlar: `Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`. Bekor qilinganda mahsulotlarni omborga qaytarish uchun saytdagi "Bekor qilish" tugmasidan foydalaning.
Mahsulot xususiyatlari `products.specs` ustunida JSON ko'rinishida saqlanadi:
`{"Xotira": "128 GB", "Rang": "Qora"}`.

## Promokodlar
Namuna sifatida ikkita promokod qo'shilgan (`promo_codes` jadvali):

| Kod | Chegirma | Shart |
|---|---|---|
| `YANGI10` | 10% | — |
| `TALABA15` | 15% | kamida $30 xarid |

Yangisini qo'shish: `INSERT INTO promo_codes (code, percent, min_total) VALUES ('BAHOR20', 20, 0);`

## AI yordamchi (ixtiyoriy)
Sozlanmasa ham sayt ishlaydi: chatda oddiy (qoidaga asoslangan) yordamchi javob beradi.
Claude AI'ni ulash uchun:

1. Terminalda `ant auth login` qiling (brauzer orqali Claude Console hisobiga kirish) va `.env` ga
   `AI_ASSISTANT=on` yozing;
2. yoki Claude Console'dan API kalit olib, `.env` ga `ANTHROPIC_API_KEY=...` yozing.

Serverni qayta ishga tushiring — chat sarlavhasida "AI yordamchi · onlayn" yozuvi chiqadi.
AI faqat katalogdagi mahsulotlarni tavsiya qiladi. API javob bermasa, sayt avtomatik ravishda oddiy yordamchiga o'tadi.

## Sozlamalar (`.env`)
| O'zgaruvchi | Standart | Tavsif |
|---|---|---|
| `PORT` | 3000 | Server porti |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | 127.0.0.1, 3306, root, —, online_store | Baza ulanishi (lokal MariaDB: port 3307) |
| `JWT_SECRET` | — | Kirish tokenlari uchun maxfiy kalit (albatta yozing) |
| `BASE_CURRENCY` | USD | Bazadagi narxlar valyutasi (USD yoki UZS) |
| `USD_UZS_RATE` | 12100 | Zaxira kurs |
| `CURRENCY_API` | on | `off` — kursni internetdan olmaslik |
| `DELIVERY_FEE`, `FREE_DELIVERY_FROM` | 4.99, 50 | Kuryer narxi va bepul yetkazish chegarasi |
| `AI_ASSISTANT`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | — | AI yordamchi |

## Mahsulotlarni boshqa kompyuterga ko'chirish
1. Mahsulotlar **bor** kompyuterda (MySQL yoqilgan bo'lsin): `npm run export-data` —
   `data/products.sql` fayli yaratiladi.
2. Shu faylni loyiha bilan birga boshqa kompyuterga o'tkazing.
3. U yerda `start.bat` (yoki `npm start`) — server bo'sh bazaga aynan shu mahsulotlarni yuklaydi.

## Tez-tez uchraydigan xatolar
| Xabar | Sababi / yechimi |
|---|---|
| `MySQL server ishlamayapti` (ECONNREFUSED) | `start-db.bat` ni yoki XAMPP MySQL'ni ishga tushiring, `.env` dagi `DB_PORT` ni tekshiring |
| `Login/parol noto'g'ri` (ER_ACCESS_DENIED) | `.env` dagi `DB_USER`, `DB_PASSWORD` ni tekshiring |
| `3000-port band edi ... 3001-port ishlatildi` | Terminaldagi yangi manzilni oching. Eski serverlarni yopish: `taskkill /F /IM node.exe` |
| Saytda "Server ma'lumotlar bazasiga ulanmoqda…" | MySQL yoqilishini kuting, sahifa o'zi yangilanadi |
| "Ilovani o'rnatish" tugmasi chiqmaydi | PWA faqat `https` yoki `localhost` da ishlaydi; telefonda IP orqali ochilganda o'rnatilmaydi |

## Tuzilma
```
start.bat            Windows uchun bir bosishda ishga tushirish
start-db.bat         Loyiha ichidagi lokal MariaDB (127.0.0.1:3307)
server.js            Express server va barcha API
db.js                MySQL ulanishi, bazani yaratish va yangilash (migratsiya)
schema.sql           Jadvallar, namuna mahsulotlar va promokodlar
services/currency.js Markaziy bank kursi
services/assistant.js Claude AI yordamchi
scripts/             export-data.js, ensure-deps.js
public/              Frontend: index.html, style.css, app.js, rasmlar
public/search.js     Aqlli qidiruv (brauzer va server uchun umumiy)
public/sw.js         Service worker (PWA, oflayn kesh)
```

## API
`🔒` — token kerak (`Authorization: Bearer ...`).

| Metod | Manzil | Tavsif |
|---|---|---|
| GET | `/api/health` | Server va baza holati |
| GET | `/api/config` | Valyuta kursi, yetkazish narxi, AI holati |
| GET | `/api/products` | Mahsulotlar (`q`, `category`, `min`, `max`, `in_stock`, `sale`, `rating`, `ids`, `sort`, `limit`, `page`) |
| GET | `/api/search?q=` | Aqlli qidiruv: natijalar, `suggestion` ("nazarda tutdingizmi"), `partial` |
| GET | `/api/search/popular` | Ommabop so'rovlar |
| POST | `/api/search/log` | Qidiruvni statistikaga yozish |
| GET | `/api/products/:id` | Mahsulot, xususiyatlar, sharhlar, o'xshash va "birga olinadi" mahsulotlar |
| POST / DELETE | `/api/products/:id/reviews` | Sharh qoldirish / o'chirish 🔒 |
| GET | `/api/categories` | Kategoriyalar (mahsulotlar soni bilan) |
| GET | `/api/promo/:code` | Promokodni tekshirish |
| POST | `/api/contact`, `/api/subscribe` | Aloqa xabari, obuna |
| POST | `/api/assistant` | AI yordamchi |
| POST | `/api/auth/register`, `/api/auth/login` | Ro'yxatdan o'tish, kirish |
| GET / PUT | `/api/auth/me` | Profil 🔒 |
| PUT | `/api/auth/password` | Parolni o'zgartirish 🔒 |
| GET / POST / DELETE | `/api/favorites` | Sevimlilar 🔒 |
| GET / POST | `/api/orders` | Buyurtmalarim / buyurtma berish 🔒 |
| POST | `/api/orders/:id/cancel` | Buyurtmani bekor qilish 🔒 |
| GET / POST | `/api/addresses` | Manzillarim / yangi manzil 🔒 |
| PUT / DELETE | `/api/addresses/:id` | Manzilni tahrirlash / o'chirish 🔒 |
| POST | `/api/addresses/:id/default` | Asosiy manzil qilish 🔒 |

## Rasmlar
Mahsulot fotosuratlari [Unsplash](https://unsplash.com) saytidan olingan
([Unsplash License](https://unsplash.com/license)) va `public/images/products/` papkasida saqlangan,
shuning uchun sayt internetsiz ham ishlaydi. Mahsulotda rasm bo'lmasa yoki ochilmasa, sayt nomiga qarab
(o'zbek, ingliz yoki rus tilida) mos rasmni o'zi tanlaydi.

## Jamoa
| GitHub | Yo'nalish |
|---|---|
| [ahmedovamohidil0111-hub](https://github.com/ahmedovamohidil0111-hub) | Backend, ma'lumotlar bazasi — **teamlead** |
| [250022-dotcom](https://github.com/250022-dotcom) | Frontend |
