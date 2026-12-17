// Character lookups, scraped from the official Lodestone
const axios   = require('axios');
const cheerio = require('cheerio');

const BASE    = 'https://na.finalfantasyxiv.com/lodestone/character';
const HEADERS = {
  'User-Agent':      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept':          'text/html,application/xhtml+xml',
};

async function searchCharacter(name, world) {
  try {
    const params = { q: name };
    if (world) params.worldname = world.charAt(0).toUpperCase() + world.slice(1).toLowerCase();

    const { data } = await axios.get(BASE, { params, headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(data);

    const results = [];
    $('.entry').each((_, el) => {
      const href      = $(el).find('a[href*="/lodestone/character/"]').first().attr('href') ?? '';
      const idMatch   = href.match(/character\/(\d+)/);
      const charName  = $(el).find('.entry__name').text().trim();
      const charWorld = $(el).find('.entry__world').text().trim();
      if (idMatch && charName) results.push({ id: idMatch[1], charName, world: charWorld });
    });

    if (results.length === 0) return { error: 'not_found' };

    // Lodestone search is a partial match: prefer exact name matches
    const wanted = name.trim().toLowerCase();
    const exact  = results.filter(r => r.charName.toLowerCase() === wanted);

    if (world)                return { id: (exact[0] ?? results[0]).id };
    if (exact.length === 1)   return { id: exact[0].id };
    if (results.length === 1) return { id: results[0].id };

    const list = exact.length > 1 ? exact : results;
    return {
      error:   'multiple',
      results: list.slice(0, 5).map(r => `${r.charName} — ${r.world}`),
    };
  } catch (err) {
    console.error('Error searching character:', err.message);
    return { error: 'api_error' };
  }
}

async function getProfile(id) {
  try {
    const { data } = await axios.get(`${BASE}/${id}/`, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(data);

    const name     = $('.frame__chara__name').text().trim();
    const worldStr = $('.frame__chara__world').text().trim();
    const title    = $('.frame__chara__title').text().trim() || null;
    const avatar   = $('.frame__chara__face img, .character__detail__image img').first().attr('src') ?? null;
    const portrait = $('.character__detail__image img').first().attr('src') ?? null; // full-body render

    // Profile blocks, keyed by their title: "Race/Clan/Gender", "Nameday", "Guardian",
    // "City-state", "Grand Company". Each title is followed by its value.
    const blocks = {};
    $('.character-block__title').each((_, el) => {
      const value = $(el).nextAll('.character-block__name, .character-block__birth').first();
      value.find('br').replaceWith('\n'); // "Miqo'te<br>Seeker of the Sun / ♀"
      blocks[$(el).text().trim()] = value.text().trim();
    });

    const [race = null, clanLine = ''] = (blocks['Race/Clan/Gender'] ?? '').split('\n').map(s => s.trim());
    const [clan, gender] = clanLine.split('/').map(s => s.trim());
    const [gcName, gcRank] = (blocks['Grand Company'] ?? '').split('/').map(s => s.trim());

    // Active job — level text is "LEVEL 100", so extract the digits
    const levelText  = $('.character__class__data p').first().text().trim();
    const levelMatch = levelText.match(/\d+/);
    const jobLevel   = levelMatch ? parseInt(levelMatch[0], 10) : null;

    // The profile header only shows the active job's icon, not its name.
    // Look up that same icon on the /class_job/ page to get the name.
    const jobIcon = $('.character__class_icon img').first().attr('src') ?? null;
    const job     = jobIcon ? await getJobName(id, jobIcon) : null;

    const fcName = $('.character__freecompany__name h4').text().trim() || null;

    // Server and data center from a world string like "Gilgamesh [Aether]"
    const serverMatch = worldStr.match(/^(.+?)\s*[\[(]/);
    const dcMatch     = worldStr.match(/[\[(](.+?)[\])]/);

    return {
      id:     parseInt(id, 10),
      name,
      server: serverMatch ? serverMatch[1].trim() : worldStr,
      dc:     dcMatch ? dcMatch[1].trim() : null,
      race:     race || null,
      clan:     clan || null,
      gender:   gender || null,
      nameday:  blocks['Nameday'] || null,
      guardian: blocks['Guardian'] || null,
      city:     blocks['City-state'] || null,
      gc:       gcName ? { name: gcName, rank: gcRank || null } : null,
      avatar,
      portrait,
      title,
      job,
      jobLevel,
      fcName,
    };
  } catch (err) {
    console.error('Error fetching profile:', err.message);
    return null;
  }
}

async function getJobName(id, iconSrc) {
  try {
    const { data } = await axios.get(`${BASE}/${id}/class_job/`, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(data);
    const file = iconSrc.split('?')[0];
    const icon = $('.character__job__icon img').filter((_, el) => ($(el).attr('src') ?? '').split('?')[0] === file).first();
    return icon.closest('li').find('.character__job__name').text().trim() || null;
  } catch (err) {
    console.error('Error fetching job name:', err.message);
    return null;
  }
}

module.exports = { searchCharacter, getProfile };
