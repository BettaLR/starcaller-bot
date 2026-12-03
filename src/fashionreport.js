const axios = require('axios');

// Kaiyoko Star's own site. This is the JSON the site itself uses (not a documented public API),
// so it may change without notice — everything here fails soft and returns null.
const SITE    = 'https://fashionreportxiv.com/';
const API_URL = 'https://fashionreportxiv.com/api/report-state';

// Cache so /fashionreport spam doesn't hit the site: at most one request per CACHE_MS.
const CACHE_MS = 15 * 60 * 1000;
let cache = { data: null, at: 0 };

function normalizar(raw) {
  const opts = raw?.lastOptions;
  if (!opts?.week) return null;

  const limpiarDyes = (dyes) => Object.fromEntries(
    Object.entries(dyes ?? {}).filter(([k, v]) => !k.startsWith('_') && v)
  );

  return {
    id:     `week-${opts.week}`,
    week:   opts.week,
    title:  opts.reportTitle ?? 'Fashion Report',
    hints:  (opts.hints ?? []).filter(h => h?.hint && h?.slot),
    easy100: {
      items: (raw.easy100?.itemPairs ?? []).filter(i => i?.name),
      dyes:  limpiarDyes(raw.easy100?.dyes),
    },
    links: {
      site:        SITE,
      theorycraft: raw.links?.theorycraft ?? null,
      results:     raw.links?.results ?? null,
    },
  };
}

async function obtenerFashionReport({ forzar = false } = {}) {
  if (!forzar && cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;

  try {
    const { data } = await axios.get(API_URL, {
      timeout: 10000,
      headers: { 'User-Agent': 'StarcallerDiscordBot/1.0 (FC Discord bot, polls hourly)' },
    });
    const reporte = normalizar(data);
    if (!reporte) {
      console.error('Fashion report: unexpected response format from fashionreportxiv.com');
      return cache.data; // keep serving the last good one
    }
    cache = { data: reporte, at: Date.now() };
    return reporte;
  } catch (err) {
    console.error('Fashion report fetch error:', err.message);
    return cache.data;
  }
}

// Last report fetched, without making a request (used for the bot's status)
const reporteEnCache = () => cache.data;

module.exports = { obtenerFashionReport, reporteEnCache };
