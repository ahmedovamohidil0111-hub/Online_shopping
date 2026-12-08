@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SHOPIFY - ma'lumotlar bazasi (MariaDB) - bu oynani yopmang

rem Loyiha ichidagi lokal MariaDB'ni ishga tushiradi (XAMPP shart emas).
rem Baza faqat shu kompyuterda (127.0.0.1:3307) ochiladi, tarmoqqa chiqmaydi.

set "LOCALDB=%~dp0.local-db"
set "MARIADB=%LOCALDB%\mariadb\bin"

if not exist "%MARIADB%\mariadbd.exe" (
  echo [X] .local-db\mariadb topilmadi. XAMPP ishlating yoki MariaDB ZIP versiyasini
  echo     https://mariadb.org/download/ dan yuklab, .local-db\mariadb papkasiga oching.
  pause
  exit /b 1
)

netstat -an | find "127.0.0.1:3307" | find "LISTENING" >nul
if not errorlevel 1 (
  echo [i] Ma'lumotlar bazasi allaqachon ishlayapti: 127.0.0.1:3307
  timeout /t 3 /nobreak >nul
  exit /b 0
)

if not exist "%LOCALDB%\data\mysql" (
  echo [i] Ma'lumotlar bazasi birinchi marta tayyorlanmoqda...
  "%MARIADB%\mariadb-install-db.exe" --datadir="%LOCALDB%\data" --port=3307
  if errorlevel 1 (
    echo [X] Bazani tayyorlab bo'lmadi.
    pause
    exit /b 1
  )
)

echo [i] MariaDB ishga tushdi: 127.0.0.1:3307  (to'xtatish: shu oynani yoping yoki Ctrl+C)
echo.
"%MARIADB%\mariadbd.exe" --defaults-file="%LOCALDB%\data\my.ini" --bind-address=127.0.0.1 --console
