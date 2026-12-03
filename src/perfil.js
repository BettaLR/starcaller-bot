const axios   = require('axios');
const cheerio = require('cheerio');

const BASE    = 'https://na.finalfantasyxiv.com/lodestone/character';
const HEADERS = {
  'User-Agent':      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept':          'text/html,application/xhtml+xml',
};

async function buscarPersonaje(nombre, servidor) {
  try {
    const params = { q: nombre };
    if (servidor) params.worldname = servidor.charAt(0).toUpperCase() + servidor.slice(1).toLowerCase();

    const { data } = await axios.get(BASE, { params, headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(data);

    const resultados = [];
    $('.entry').each((_, el) => {
      const href     = $(el).find('a[href*="/lodestone/character/"]').first().attr('href') ?? '';
      const idMatch  = href.match(/character\/(\d+)/);
      const charName = $(el).find('.entry__name').text().trim();
      const world    = $(el).find('.entry__world').text().trim();
      if (idMatch && charName) resultados.push({ id: idMatch[1], charName, world });
    });

    if (resultados.length === 0) return { error: 'not_found' };

    // Lodestone search is a partial match: prefer exact name matches
    const buscado = nombre.trim().toLowerCase();
    const exactos = resultados.filter(r => r.charName.toLowerCase() === buscado);

    if (servidor) return { id: (exactos[0] ?? resultados[0]).id };
    if (exactos.length === 1)    return { id: exactos[0].id };
    if (resultados.length === 1) return { id: resultados[0].id };

    const lista = exactos.length > 1 ? exactos : resultados;
    return {
      error:      'multiple',
      resultados: lista.slice(0, 5).map(r => `${r.charName} — ${r.world}`),
    };
  } catch (err) {
    console.error('Error searching character:', err.message);
    return { error: 'api_error' };
  }
}

async function obtenerPerfil(id) {
  try {
    const { data } = await axios.get(`${BASE}/${id}/`, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(data);

    const nombre = $('.frame__chara__name').text().trim();
    const mundo  = $('.frame__chara__world').text().trim();
    const titulo = $('.frame__chara__title').text().trim() || null;
    const avatar = $('.frame__chara__face img, .character__detail__image img').first().attr('src') ?? null;

    // Race/Clan/Gender — first block looks like "Miqo'te<br>Seeker of the Sun / ♀".
    // Turn <br> into a newline so race and clan don't get glued together.
    const bloqueRaza = $('.character-block__name').first();
    bloqueRaza.find('br').replaceWith('\n');
    const raza = bloqueRaza.text().split('\n')[0].trim() || null;

    // Active job — level text is "LEVEL 100", so extract the digits
    const jobNivelText = $('.character__class__data p').first().text().trim();
    const nivelMatch   = jobNivelText.match(/\d+/);
    const jobNivel     = nivelMatch ? parseInt(nivelMatch[0], 10) : null;
    // The profile header only shows the active job's icon, not its name.
    // Look up that same icon on the /class_job/ page to get the name.
    const iconoJob = $('.character__class_icon img').first().attr('src') ?? null;
    const job      = iconoJob ? await obtenerNombreJob(id, iconoJob) : null;

    const fcNombre = $('.character__freecompany__name h4').text().trim() || null;

    // Server and DC from world string e.g. "Gilgamesh [Aether]"
    const servidorMatch = mundo.match(/^(.+?)\s*[\[(]/);
    const dcMatch       = mundo.match(/[\[(](.+?)[\])]/);

    return {
      id:       parseInt(id, 10),
      nombre,
      servidor: servidorMatch ? servidorMatch[1].trim() : mundo,
      dc:       dcMatch ? dcMatch[1].trim() : null,
      raza,
      avatar,
      titulo,
      job,
      jobNivel,
      fcNombre,
    };
  } catch (err) {
    console.error('Error fetching profile:', err.message);
    return null;
  }
}

async function obtenerNombreJob(id, iconoSrc) {
  try {
    const { data } = await axios.get(`${BASE}/${id}/class_job/`, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(data);
    const archivo = iconoSrc.split('?')[0];
    const icono = $('.character__job__icon img').filter((_, el) => ($(el).attr('src') ?? '').split('?')[0] === archivo).first();
    return icono.closest('li').find('.character__job__name').text().trim() || null;
  } catch (err) {
    console.error('Error fetching job name:', err.message);
    return null;
  }
}

module.exports = { buscarPersonaje, obtenerPerfil };
