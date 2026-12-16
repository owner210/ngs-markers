const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '..', 'www', 'vendor');
fs.mkdirSync(path.join(out, 'images'), { recursive: true });
const src = path.join(__dirname, '..', 'node_modules', 'leaflet', 'dist');
fs.copyFileSync(path.join(src, 'leaflet.js'), path.join(out, 'leaflet.js'));
fs.copyFileSync(path.join(src, 'leaflet.css'), path.join(out, 'leaflet.css'));
for (const f of fs.readdirSync(path.join(src, 'images')))
  fs.copyFileSync(path.join(src, 'images', f), path.join(out, 'images', f));
console.log('Leaflet copied to www/vendor');
