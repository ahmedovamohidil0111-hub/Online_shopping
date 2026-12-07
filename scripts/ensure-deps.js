// `npm start` dan oldin avtomatik ishlaydi (prestart):
// Node.js versiyasini tekshiradi va kutubxonalar o'rnatilmagan bo'lsa, `npm install` ni o'zi bajaradi.
const { spawnSync } = require('child_process');
const path = require('path');

const major = Number(process.versions.node.split('.')[0]);
if (major < 18) {
  console.error(`✖ Node.js ${process.versions.node} juda eski. https://nodejs.org dan LTS (18 yoki yangi) versiyani o'rnating.`);
  process.exit(1);
}

const pkg = require(path.join(__dirname, '..', 'package.json'));
const missing = Object.keys(pkg.dependencies || {}).filter((name) => {
  try { require.resolve(name, { paths: [path.join(__dirname, '..')] }); return false; } catch { return true; }
});

if (missing.length) {
  console.log(`ℹ Kutubxonalar o'rnatilmagan (${missing.join(', ')}). npm install bajarilmoqda, biroz kuting...`);
  const result = spawnSync('npm', ['install'], { cwd: path.join(__dirname, '..'), stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    console.error('✖ npm install xato berdi. Internet ulanishini tekshirib, qayta urinib ko\'ring.');
    process.exit(1);
  }
}
