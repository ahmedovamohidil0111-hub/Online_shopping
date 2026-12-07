@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SHOPIFY online do'kon

echo.
echo  ===== SHOPIFY online do'kon =====
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js o'rnatilmagan.
  echo     https://nodejs.org saytidan LTS versiyani o'rnating, keyin shu faylni qayta oching.
  start "" https://nodejs.org
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo [i] .env fayli yaratildi. MySQL parolingiz bo'lsa, .env ichidagi DB_PASSWORD ga yozing.
)

if not exist "node_modules" (
  echo [i] Kutubxonalar o'rnatilmoqda, 1-2 daqiqa kuting...
  call npm install
  if errorlevel 1 (
    echo [X] npm install xato berdi. Internet ulanishini tekshiring.
    pause
    exit /b 1
  )
)

netstat -an | find ":3306" | find "LISTENING" >nul
if errorlevel 1 (
  if exist "C:\xampp\mysql_start.bat" (
    echo [i] MySQL ishlamayapti - XAMPP MySQL ishga tushirilmoqda...
    start "XAMPP MySQL - bu oynani yopmang" /min "C:\xampp\mysql_start.bat"
    timeout /t 6 /nobreak >nul
  ) else (
    echo [!] MySQL ishlamayapti. XAMPP Control Panel da MySQL - Start ni bosing.
    echo     Server MySQL yoqilishini kutadi va o'zi ulanadi.
  )
)

echo [i] Server ishga tushmoqda. Sayt brauzerda o'zi ochiladi.
echo [i] To'xtatish uchun shu oynani yoping yoki Ctrl+C bosing.
echo.
set OPEN_BROWSER=1
call npm start
pause
