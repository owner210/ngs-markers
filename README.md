# NGS Markers
c:geo-style finder for NGS survey marks. Data: public NOAA NGS Data Explorer API (no API key).

## Run locally
npm install && npm run build && npm run serve   # http://localhost:8080

## GitHub Pages
Repo Settings > Pages > Source: GitHub Actions. Push to main.

## APK (no Android Studio needed)
Actions tab > "Build Android APK" > Run workflow > download artifact (debug APK).

## APK locally
npm install && npm run build && npm run cap:add && npm run cap:sync && npm run cap:open

## If the browser blocks API calls (CORS)
Put a proxy URL in www/config.js (PROXY).
