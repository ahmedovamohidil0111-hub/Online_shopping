# SHOPIFY — Online do'kon

Node.js + Express + MySQL asosidagi online do'kon: mahsulotlar katalogi, kategoriyalar, qidiruv,
savatcha, ro'yxatdan o'tish / kirish (JWT + bcrypt), buyurtma berish va AI yordamchi.

## Talablar
- [Node.js](https://nodejs.org) 18 yoki undan yangi
- MySQL 8 (yoki XAMPP / OpenServer / MariaDB) — ishga tushirilgan bo'lishi kerak

## Ishga tushirish

### Eng oson yo'l (Windows): `start.bat`
1. [Node.js](https://nodejs.org) (LTS) va [XAMPP](https://www.apachefriends.org) o'rnatilgan bo'lsin.
2. Loyiha papkasidagi **`start.bat`** faylini ikki marta bosing.

`start.bat` o'zi:
- Node.js borligini tekshiradi;
- `.env` faylini yaratadi (`.env.example` dan);
- kutubxonalarni o'rnatadi (`npm install`, faqat birinchi marta);
- XAMPP MySQL ishlamayotgan bo'lsa, uni yoqadi;
- serverni ishga tushiradi va saytni brauzerda ochadi.

MySQL parolingiz bo'lsa, `.env` faylidagi `DB_PASSWORD=` qatoriga yozing (XAMPP'da odatda bo'sh).

### Qo'lda (har qanday tizim)
```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm start
```
Brauzerda terminalda ko'rsatilgan manzilni oching (odatda **http://localhost:3000**).

Server birinchi ishga tushganda bazani, jadvallarni va mahsulotlarni **avtomatik** yaratadi.
3000-port band bo'lsa, keyingi bo'sh port (3001, 3002...) ishlatiladi. MySQL ulanmasa,
server har 5 soniyada qayta urinadi — MySQL'ni keyin yoqsangiz ham bo'ladi.

## Mahsulotlarni boshqa kompyuterga ko'chirish
Mahsulotlar MySQL bazasida saqlanadi va loyiha fayllari bilan birga ko'chmaydi.
Ularni boshqa kompyuterga o'tkazish uchun:

1. Mahsulotlar **bor** kompyuterda (server ishlamasa ham bo'ladi, MySQL yoqilgan bo'lsin):
   ```bash
   npm run export-data
   ```
   Natijada `data/products.sql` fayli yaratiladi.
2. Shu faylni loyiha bilan birga boshqa kompyuterga o'tkazing (GitHub'ga yuklang yoki
   `data` papkasini nusxalang).
3. Boshqa kompyuterda `start.bat` (yoki `npm start`) — server bo'sh bazaga aynan shu
   mahsulotlarni avtomatik yuklaydi. Bazada haqiqiy mahsulotlar bo'lsa, ular o'zgartirilmaydi.

## Tez-tez uchraydigan xatolar
| Terminaldagi xabar | Sababi / yechimi |
|---|---|
| `MySQL server ishlamayapti` (ECONNREFUSED) | MySQL / XAMPP'ni ishga tushiring |
| `Login/parol noto'g'ri` (ER_ACCESS_DENIED) | `.env` dagi `DB_USER`, `DB_PASSWORD` ni tekshiring |
| `3000-port band edi ... 3001-port ishlatildi` | Hammasi joyida: terminaldagi yangi manzilni oching. Eski serverlarni yopish: `taskkill /F /IM node.exe` |
| Saytda boshqa (namuna) mahsulotlar chiqyapti | `.env` dagi `DB_NAME` mahsulotlaringiz turgan baza nomiga tengmi? Yoki mahsulotlarni yuqoridagidek ko'chiring |

## Tuzilma
```
start.bat      Windows uchun bir bosishda ishga tushirish
server.js      Express server va API
db.js          MySQL ulanishi va bazani avtomatik yaratish
schema.sql     Jadvallar va namuna ma'lumotlar
scripts/       export-data.js — mahsulotlarni data/products.sql ga saqlash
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
