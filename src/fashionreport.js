const axios = require('axios');

// Kaiyoko Star's own site. This is the JSON the site itself uses (not a documented public API),
// so it may change without notice — everything here fails soft and returns null.
const SITE     = 'https://fashionreportxiv.com/';
const API_URL  = 'https://fashionreportxiv.com/api/report-state';
const ITEM_URL = 'https://fashionreportxiv.com/api/item';
const HEADERS  = { 'User-Agent': 'StarcallerDiscordBot/1.0 (FC Discord bot, polls hourly)' };

// Cache so /fashionreport spam doesn't hit the site: at most one request per CACHE_MS.
const CACHE_MS = 15 * 60 * 1000;
let cache = { data: null, at: 0 };

// Item details (icon, where to get it) never change, so each item is fetched only once.
const itemsCache = new Map();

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

async function obtenerItem(nombre) {
  if (itemsCache.has(nombre)) return itemsCache.get(nombre);
  try {
    const { data } = await axios.get(ITEM_URL, { params: { name: nombre }, timeout: 10000, headers: HEADERS });
    if (!data?.found) return null; // don't cache misses: the site may add the item later
    const item = {
      icon:      data.iconUrl ?? null,
      garland:   data.garlandUrl ?? null,
      lodestone: data.lodestoneUrl ?? null,
      sections:  Array.isArray(data.sections) ? data.sections : [],
    };
    itemsCache.set(nombre, item);
    return item;
  } catch (err) {
    console.error(`Fashion item fetch error (${nombre}):`, err.message);
    return null;
  }
}

async function obtenerFashionReport({ forzar = false } = {}) {
  if (!forzar && cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;

  try {
    const { data } = await axios.get(API_URL, { timeout: 10000, headers: HEADERS });
    const reporte = normalizar(data);
    if (!reporte) {
      console.error('Fashion report: unexpected response format from fashionreportxiv.com');
      return cache.data; // keep serving the last good one
    }
    // attach icon + acquisition info to each Easy 100 item (null if unavailable)
    await Promise.all(reporte.easy100.items.map(async (it) => { it.detalle = await obtenerItem(it.name); }));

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
