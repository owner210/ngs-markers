window.CONFIG = {
  // Official NOAA NGS Data Explorer API (no key needed)
  API: 'https://geodesy.noaa.gov/api/nde',
  // Only fill this in if the browser blocks the API (CORS). Examples:
  //   'https://corsproxy.io/?url='   (the NGS URL gets appended, URL-encoded)
  PROXY: '',
  TILE_URL: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  DATASHEET_URL: 'https://www.ngs.noaa.gov/cgi-bin/ds_mark.prl?PidBox='
};
