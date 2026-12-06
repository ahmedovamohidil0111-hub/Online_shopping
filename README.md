# SHOPIFY — Online do'kon

Node.js + Express + MySQL asosidagi online do'kon: mahsulotlar katalogi, kategoriyalar, qidiruv,
savatcha, ro'yxatdan o'tish / kirish (JWT + bcrypt), buyurtma berish va AI yordamchi.

## Talablar
- [Node.js](https://nodejs.org) 18 yoki undan yangi
- MySQL 8 (yoki XAMPP / OpenServer / MariaDB) — ishga tushirilgan bo'lishi kerak

## Ishga tushirish

1. Kutubxonalarni o'rnating:
   ```bash
   npm install
   ```
2. `.env.example` faylidan nusxa olib, nomini `.env` qiling va MySQL parolingizni yozing:
   ```bash
   cp .env.example .env
   ```
   (Windows'da: `copy .env.example .env`)
3. MySQL ishlayotganiga ishonch hosil qiling.
4. Serverni ishga tushiring:
   ```bash
   npm start
   ```
5. Brauzerda oching: **http://localhost:3000**

Server birinchi ishga tushganda `online_store` bazasini, jadvallarni va namuna mahsulotlarni
`schema.sql` asosida **avtomatik** yaratadi. Qo'lda yaratish shart emas.

## Tez-tez uchraydigan xatolar
| Terminaldagi xabar | Sababi / yechimi |
|---|---|
| `MySQL server ishlamayapti` (ECONNREFUSED) | MySQL / XAMPP'ni ishga tushiring |
| `Login/parol noto'g'ri` (ER_ACCESS_DENIED) | `.env` dagi `DB_USER`, `DB_PASSWORD` ni tekshiring |
| `3000-port band` | `.env` da `PORT=3001` qilib, `http://localhost:3001` ni oching |

## Tuzilma
```
server.js      Express server va API
db.js          MySQL ulanishi va bazani avtomatik yaratish
schema.sql     Jadvallar va namuna ma'lumotlar
public/        Frontend (index.html, style.css, app.js)
```

## API
| Metod | Manzil | Tavsif |
|---|---|---|
| GET  | `/api/health` | Server va baza holati |
| GET  | `/api/products` | Mahsulotlar ro'yxati |
| GET  | `/api/categories` | Kategoriyalar |
| POST | `/api/auth/register` | Ro'yxatdan o'tish |
| POST | `/api/auth/login` | Kirish |
| GET  | `/api/auth/me` | Joriy foydalanuvchi (token kerak) |
| POST | `/api/orders` | Buyurtma berish (token kerak) |

## Rasmlar
Mahsulot fotosuratlari [Unsplash](https://unsplash.com) saytidan olingan
([Unsplash License](https://unsplash.com/license) — bepul foydalanish mumkin) va
`public/images/products/` papkasida saqlangan, shuning uchun sayt internetsiz ham ishlaydi.

Bazadagi mahsulotda rasm bo'lmasa yoki rasm manzili ochilmasa, sayt mahsulot nomiga qarab
(o'zbek, ingliz yoki rus tilida: "krem", "futbolka", "noutbuk", "yostiq"...) mos rasmni o'zi tanlaydi.
Nomga mos rasm topilmasa, kategoriyaning umumiy rasmi (Beauty, Clothing, Electronics, Home, Sports) ko'rsatiladi.
O'z rasmingizni qo'yish uchun faylni `public/images/products/` ga joylab, `products.image` ustuniga
`/images/products/fayl-nomi.jpg` deb yozing.
