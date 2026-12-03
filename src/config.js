// Channel settings editable from Discord with /config.
// Saved to a JSON file (on Fly it lives on a persistent volume, see fly.toml).
// Anything not set with /config falls back to the old CHANNEL_* values in .env.
const fs   = require('fs');
const path = require('path');

const CONFIG_PATH = process.env.CONFIG_PATH || path.join(__dirname, '..', 'data', 'config.json');

// key → { label shown in Discord, env fallback, fallback to another key }
const CHANNELS = {
  news:        { label: 'News',             env: 'CHANNEL_NEWS' },
  maintenance: { label: 'Maintenance',      env: 'CHANNEL_MAINTENANCE' },
  updates:     { label: 'Updates',          env: 'CHANNEL_UPDATES', fallback: 'news' },
  notices:     { label: 'Notices',          env: 'CHANNEL_NOTICES', fallback: 'news' },
  fashion:     { label: 'Fashion Report',   env: 'CHANNEL_FASHION', fallback: 'news' },
  bot:         { label: 'Bot commands',     env: 'CHANNEL_BOT' },
  roles:       { label: 'Spoiler roles',    env: 'CHANNEL_ROLES' },
  welcome:     { label: 'Welcome messages', env: 'CHANNEL_WELCOME' },
};

let data = { channels: {} };

function load() {
  try {
    data = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    data.channels ??= {};
    console.log(`Config loaded from ${CONFIG_PATH}`);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Could not read config, using .env values:', err.message);
  }
}

function save() {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  // write to a temp file first so a crash mid-write can't corrupt the config
  const tmp = `${CONFIG_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, CONFIG_PATH);
}

// Channel ID for a key: /config value → .env value → fallback key → null
function channel(key) {
  const def = CHANNELS[key];
  const id = data.channels[key] || process.env[def.env];
  if (id) return id;
  return def.fallback ? channel(def.fallback) : null;
}

// Where the effective value comes from, for /config view
function source(key) {
  if (data.channels[key]) return 'config';
  if (process.env[CHANNELS[key].env]) return 'env';
  return CHANNELS[key].fallback && channel(key) ? 'fallback' : 'none';
}

function setChannel(key, id) {
  if (id) data.channels[key] = id;
  else delete data.channels[key];
  save();
}

load();

module.exports = { CHANNELS, channel, source, setChannel, CONFIG_PATH };
