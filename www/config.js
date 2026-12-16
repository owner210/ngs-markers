// No API key needed: the NGS Data Explorer API is public.
window.CONFIG = {
  NGS_BASE: 'https://geodesy.noaa.gov/api/nde',
  // Only set this if the browser blocks calls (CORS). Example: your Cloudflare Worker URL.
  // The proxy must accept ?url=<encoded target> and return the response with CORS headers.
  PROXY: '',
  TILE_URL: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  DATASHEET_URL: 'https://www.ngs.noaa.gov/cgi-bin/ds_mark.prl?PidBox='
};
