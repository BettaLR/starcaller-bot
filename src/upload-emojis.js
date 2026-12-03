// One-time setup: uploads the in-game gear slot icons as the bot's own application emojis
// (usable in every server, managed in Developer Portal → your app → Emojis).
// Safe to run again: emojis that already exist are skipped.
//
//   npm run upload-emojis
require('dotenv').config({ quiet: true });
const axios = require('axios');

const BASE  = 'https://fashionreportxiv.com';
const ICONS = {
  fr_weapon: '/slot_icons/weapon_slot.png',
  fr_head:   '/slot_icons/head_slot.png',
  fr_body:   '/slot_icons/body_slot.png',
  fr_hands:  '/slot_icons/hands_slot.png',
  fr_legs:   '/slot_icons/legs_slot.png',
  fr_feet:   '/slot_icons/feet_slot.png',
  fr_ear:    '/slot_icons/ear_slot.png',
  fr_neck:   '/slot_icons/neck_slot.png',
  fr_wrist:  '/slot_icons/wrist_slot.png',
  fr_ring:   '/slot_icons/ring_slot.png',
  fr_dye:    '/bg_icons/dye_icon.png',
};

const api = axios.create({
  baseURL: `https://discord.com/api/v10/applications/${process.env.CLIENT_ID}`,
  headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN}` },
  timeout: 15000,
});

(async () => {
  try {
    const { data } = await api.get('/emojis');
    const existentes = new Set((data.items ?? []).map(e => e.name));

    for (const [nombre, ruta] of Object.entries(ICONS)) {
      if (existentes.has(nombre)) { console.log(`= ${nombre} already exists`); continue; }
      const img = await axios.get(BASE + ruta, { responseType: 'arraybuffer', timeout: 15000 });
      const image = `data:image/png;base64,${Buffer.from(img.data).toString('base64')}`;
      await api.post('/emojis', { name: nombre, image });
      console.log(`+ ${nombre} uploaded`);
    }
    console.log('✦ Done. Restart the bot (or wait for the next deploy) so it picks up new emojis.');
  } catch (err) {
    console.error('Emoji upload failed:', err.response?.data ?? err.message);
    process.exitCode = 1;
  }
})();
