require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, ActivityType, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { DateTime } = require('luxon');
const { timezones } = require('./timezones');
const { getNews, getMaintenance, getServerStatus } = require('./lodestone');
const { getFashionReport, getCachedReport } = require('./fashionreport');
const { searchCharacter, getProfile } = require('./character');
const config = require('./config');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // needed for guildMemberAdd (welcome message) and the member count
  ]
});

const EPHEMERAL = MessageFlags.Ephemeral;

// ── Look & feel: Starcaller is the FC's receptionist, colors are gold ──
const COLOR = {
  gold:   0xD4AF37, // main gold
  amber:  0xE0A526, // updates, maintenance reminders
  light:  0xF1C75B, // notices
  bright: 0xFFD700, // fashion report, critical rolls
  alert:  0xE74C3C, // maintenance, server down
  ok:     0x2ECC71, // server up
};
const FC_NAME   = 'Into the Stars FC';
const AUTO_TEXT = `${FC_NAME} • Pinned to the board by the front desk`;

const footer = (text) => ({ text, iconURL: client.user?.displayAvatarURL() });

// Every embed carries Starcaller's "signature" on top and the FC footer below.
function baseEmbed(color = COLOR.gold) {
  return new EmbedBuilder()
    .setAuthor({ name: 'Starcaller • Front Desk', iconURL: client.user?.displayAvatarURL() })
    .setColor(color)
    .setFooter(footer(FC_NAME));
}

// /profile: embed color and icon follow the character's active job role
const JOB_ROLES = {
  tank:     { color: 0x3D6FD6, icon: '🛡️', jobs: ['Paladin', 'Warrior', 'Dark Knight', 'Gunbreaker', 'Gladiator', 'Marauder'] },
  healer:   { color: 0x3FA661, icon: '💚', jobs: ['White Mage', 'Scholar', 'Astrologian', 'Sage', 'Conjurer'] },
  crafter:  { color: 0x9B6BCC, icon: '🔨', jobs: ['Carpenter', 'Blacksmith', 'Armorer', 'Goldsmith', 'Leatherworker', 'Weaver', 'Alchemist', 'Culinarian'] },
  gatherer: { color: 0xC9A227, icon: '⛏️', jobs: ['Miner', 'Botanist', 'Fisher'] },
};
const DPS_ROLE = { color: 0xC0392B, icon: '⚔️' };
const jobRole = (job) => Object.values(JOB_ROLES).find(r => r.jobs.includes(job)) ?? (job ? DPS_ROLE : { color: COLOR.gold, icon: '⚔️' });
const CITY_ICONS = { 'Gridania': '🌳', 'Limsa Lominsa': '⚓', "Ul'dah": '🏜️' };
const GC_ICONS   = { 'Order of the Twin Adder': '🐍', 'Maelstrom': '🌊', 'Immortal Flames': '🔥' };

// Origin time zones accepted by /time
const SOURCE_ZONES = {
  'PST': 'America/Los_Angeles',
  'MST': 'America/Denver',
  'CST': 'America/Chicago',
  'EST': 'America/New_York',
  'GMT': 'Europe/London',
  'CET': 'Europe/Madrid',
};

// ─── Status (custom status, rotates every 15 min) ───────
const FIXED_STATUSES = [
  '☕ Brewing tea at the front desk',
  "📜 Sorting the FC's paperwork",
  '🗂️ Filing adventurer records',
  '🔔 Ring the bell if you need me · /help',
  '✦ Into the Stars FC · Front Desk',
];

// Real (non-bot) members across the server(s). Members are fetched once at boot;
// joins/leaves keep the cache up to date thanks to the GuildMembers intent.
function countAdventurers() {
  let total = 0;
  for (const guild of client.guilds.cache.values()) {
    const humans = guild.members.cache.filter(m => !m.user.bot).size;
    total += humans || guild.memberCount;
  }
  return total;
}

// FFXIV weekly reset: Tuesday 08:00 UTC
function timeUntilReset() {
  const now = new Date();
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 8));
  reset.setUTCDate(reset.getUTCDate() + ((2 - reset.getUTCDay() + 7) % 7));
  if (reset <= now) reset.setUTCDate(reset.getUTCDate() + 7);
  const hours = Math.floor((reset - now) / 3_600_000);
  return hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : `${hours}h`;
}

function dynamicStatuses() {
  const list = [`⏳ Weekly reset in ${timeUntilReset()}`];
  const n = countAdventurers();
  if (n > 0) list.push(`✦ Keeping watch over ${n} adventurer${n === 1 ? '' : 's'}`);
  const fr = getCachedReport();
  if (fr) list.push(`👗 Fashion Report week ${fr.week} is on the board`);
  return list;
}

let lastStatus = null;
function rotateStatus() {
  const options = [...FIXED_STATUSES, ...dynamicStatuses()].filter(s => s !== lastStatus);
  lastStatus = options[Math.floor(Math.random() * options.length)];
  client.user.setPresence({
    activities: [{ name: 'Custom Status', type: ActivityType.Custom, state: lastStatus }],
  });
}

// ─── Slash commands ──────────────────────────────────────
client.on('interactionCreate', async (interaction) => {
  try {
    await handleInteraction(interaction);
  } catch (err) {
    console.error(`Interaction error (${interaction.commandName ?? interaction.customId}):`, err);
    const msg = { content: '⚠️ Something went wrong. Please try again later.', flags: EPHEMERAL };
    try {
      if (interaction.deferred || interaction.replied) await interaction.editReply({ content: msg.content, embeds: [], components: [] });
      else if (interaction.isRepliable()) await interaction.reply(msg);
    } catch { /* interaction expired, nothing else to do */ }
  }
});

async function handleInteraction(interaction) {

  // ── Spoiler role buttons ──
  if (interaction.isButton() && interaction.customId.startsWith('role_')) {
    const roleName = interaction.customId.replace('role_', '');
    const role = interaction.guild.roles.cache.find(r => r.name === roleName);

    if (!role) {
      return interaction.reply({ content: `⚠️ Role **${roleName}** not found. Please contact an admin.`, flags: EPHEMERAL });
    }

    const member = interaction.member;
    try {
      if (member.roles.cache.has(role.id)) {
        await member.roles.remove(role);
        return interaction.reply({ content: `✦ Removed the **${roleName}** role.`, flags: EPHEMERAL });
      }
      await member.roles.add(role);
      return interaction.reply({ content: `✦ You now have the **${roleName}** role! Beware of spoilers ahead.`, flags: EPHEMERAL });
    } catch (err) {
      console.error(`Role toggle failed for ${roleName}:`, err.message);
      return interaction.reply({
        content: `⚠️ I couldn't update the **${roleName}** role. An admin needs to check that I have **Manage Roles** and that my role is above it.`,
        flags: EPHEMERAL,
      });
    }
  }

  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  // /config works from any channel, so admins can always fix a wrong setting
  if (commandName === 'config') return handleConfig(interaction);

  const botChannel = config.channel('bot');
  if (botChannel && interaction.channelId !== botChannel) {
    return interaction.reply({
      content: `Commands can only be used in <#${botChannel}>.`,
      flags: EPHEMERAL,
    });
  }

  // ── /time ──
  if (commandName === 'time') {
    const timeInput  = interaction.options.getString('time').trim();
    const zoneInput  = interaction.options.getString('zone');
    const sourceZone = SOURCE_ZONES[zoneInput];

    const cleaned = timeInput.toUpperCase().replace(/\s+/g, ''); // "9:30 pm" -> "9:30PM"
    let dt = DateTime.fromFormat(cleaned, 'ha',    { zone: sourceZone });
    if (!dt.isValid) dt = DateTime.fromFormat(cleaned, 'h:mma', { zone: sourceZone });
    if (!dt.isValid) dt = DateTime.fromFormat(cleaned, 'H:mm',  { zone: sourceZone });

    if (!dt.isValid) {
      return interaction.reply({ content: 'Could not parse the time. Try: `9PM`, `9:30PM` or `21:00`', flags: EPHEMERAL });
    }

    const embed = baseEmbed()
      .setTitle('🕰️ Time Converter')
      .setDescription(`**${timeInput.toUpperCase()} ${zoneInput}** around the world:`);

    for (const [place, { tz, flag }] of Object.entries(timezones)) {
      const converted = dt.setZone(tz);
      embed.addFields({ name: `${flag} ${place}`, value: `${converted.toFormat('h:mm a')} **${converted.offsetNameShort}**`, inline: true });
    }

    return interaction.reply({ embeds: [embed] });
  }

  // ── /server ──
  if (commandName === 'server') {
    await interaction.deferReply();
    const status = await getServerStatus();

    const embed = baseEmbed()
      .setTitle('🌐 Server Status')
      .setColor(status && status.length > 0 ? COLOR.ok : COLOR.alert);

    if (!status || status.length === 0) {
      embed.setDescription('⚠️ Could not retrieve server status at this time.');
    } else {
      for (const s of status.slice(0, 25)) { // embeds allow max 25 fields
        embed.addFields({ name: s.title, value: s.status ?? 'Unknown', inline: false });
      }
    }

    return interaction.editReply({ embeds: [embed] });
  }

  // ── /roll ──
  if (commandName === 'roll') {
    const sides = interaction.options.getInteger('sides') ?? 100;
    if (sides < 2 || sides > 1000) {
      return interaction.reply({ content: 'The dice must have between 2 and 1000 sides.', flags: EPHEMERAL });
    }
    const result = Math.floor(Math.random() * sides) + 1;

    const embed = baseEmbed()
      .setTitle('🎲 Dice Roll')
      .setDescription(`🎲 ${interaction.user.username} rolled a **d${sides}**\n\n# ${result}`)
      .setColor(result === sides ? COLOR.bright : COLOR.gold);
    if (result === sides) embed.setFooter(footer('✦ Critical hit! The stars favor you.'));

    return interaction.reply({ embeds: [embed] });
  }

  // ── /profile ──
  if (commandName === 'profile') {
    await interaction.deferReply();
    const name  = interaction.options.getString('name');
    const world = interaction.options.getString('server');

    const search = await searchCharacter(name, world);

    if (search.error === 'not_found') {
      return interaction.editReply({ content: `⚠️ Character **${name}**${world ? ` on ${world}` : ''} not found on the Lodestone.` });
    }
    if (search.error === 'multiple') {
      return interaction.editReply({
        content: `Multiple characters found for **${name}**. Please add the server:\n${search.results.map(r => `• ${r}`).join('\n')}`,
      });
    }
    if (search.error === 'api_error') {
      return interaction.editReply({ content: '⚠️ Could not reach the Lodestone right now. Try again later.' });
    }

    const profile = await getProfile(search.id);
    if (!profile) {
      return interaction.editReply({ content: '⚠️ Could not load character data. Try again later.' });
    }

    const lodestoneUrl = `https://na.finalfantasyxiv.com/lodestone/character/${profile.id}/`;
    const role = jobRole(profile.job);

    const intro = [];
    if (profile.title) intro.push(`*${profile.title}*`);
    const origin = [profile.race, profile.clan].filter(Boolean).join(' · ');
    if (origin) intro.push(`${origin}${profile.gender ? ` ${profile.gender}` : ''}`);

    const embed = baseEmbed(role.color)
      .setTitle(`✦ ${profile.name}`)
      .setURL(lodestoneUrl);
    if (intro.length)     embed.setDescription(intro.join('\n'));
    if (profile.avatar)   embed.setThumbnail(profile.avatar);
    if (profile.portrait) embed.setImage(profile.portrait);

    const fields = [
      { name: '🌍 Home World', value: profile.dc ? `${profile.server} · ${profile.dc}` : (profile.server || 'Unknown') },
    ];
    if (profile.job && profile.jobLevel !== null) fields.push({ name: `${role.icon} Active Job`, value: `${profile.job} · Lv.${profile.jobLevel}` });
    if (profile.fcName)   fields.push({ name: '🏰 Free Company', value: profile.fcName });
    if (profile.nameday)  fields.push({ name: '🎂 Nameday',       value: profile.nameday });
    if (profile.guardian) fields.push({ name: '✨ Guardian',      value: profile.guardian });
    if (profile.city)     fields.push({ name: '🏙️ City-state',    value: `${CITY_ICONS[profile.city] ?? ''} ${profile.city}`.trim() });
    if (profile.gc)       fields.push({ name: '🎖️ Grand Company', value: `${GC_ICONS[profile.gc.name] ?? ''} ${profile.gc.name}${profile.gc.rank ? `\n*${profile.gc.rank}*` : ''}`.trim() });
    embed.addFields(fields.map(f => ({ ...f, inline: true })));

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('View on Lodestone').setEmoji('📜').setURL(lodestoneUrl),
    );

    return interaction.editReply({ embeds: [embed], components: [buttons] });
  }

  // ── /fashionreport ──
  if (commandName === 'fashionreport') {
    await interaction.deferReply();
    const report = await getFashionReport();

    if (!report) {
      return interaction.editReply({ content: '⚠️ Could not load the Fashion Report right now. Try again later or check https://fashionreportxiv.com/' });
    }

    return interaction.editReply({ embeds: fashionEmbeds(report, false) });
  }

  // ── /help ──
  if (commandName === 'help') {
    const embed = baseEmbed()
      .setTitle('📜 How may I help you?')
      .setDescription('*Starcaller sets down her quill and smiles.*\nWelcome to the front desk, adventurer! Here is what I can do for you:')
      .addFields(
        { name: '/time [time] [zone]',      value: 'Convert a time across multiple zones.\nEx: `/time 9PM PST`',                           inline: false },
        { name: '/server',                  value: 'Check current FF14 server status.',                                                      inline: false },
        { name: '/roll [sides]',            value: 'Roll a dice. Default d100.\nEx: `/roll 20`',                                            inline: false },
        { name: '/fashionreport',           value: "Show this week's Fashion Report: hints, easy 100 and dyes.",                             inline: false },
        { name: '/profile [name] [server]', value: 'Look up an FF14 character profile.\nEx: `/profile Zenos yae Galvus Balmung`',           inline: false },
        { name: '/help',                    value: 'Show this menu.',                                                                        inline: false },
      )
      .setFooter(footer('News, maintenance and the Fashion Report are pinned to the board automatically'));

    return interaction.reply({ embeds: [embed] });
  }

  // ── /setup-roles ──
  if (commandName === 'setup-roles') {
    // Who can use this is controlled by Discord (default: Administrator; editable in
    // Server Settings → Integrations), so no extra permission check here.
    const channel = client.channels.cache.get(config.channel('roles'));
    if (!channel) return interaction.reply({ content: 'No roles channel set. Use `/config channel` to choose one.', flags: EPHEMERAL });

    const expansions = [
      { label: 'A Realm Reborn',  emoji: '🌎', role: 'ARR Spoilers', style: ButtonStyle.Primary   },
      { label: 'Heavensward',     emoji: '🐉', role: 'HW Spoilers',  style: ButtonStyle.Primary   },
      { label: 'Stormblood',      emoji: '🌊', role: 'SB Spoilers',  style: ButtonStyle.Danger    },
      { label: 'Shadowbringers',  emoji: '🌑', role: 'ShB Spoilers', style: ButtonStyle.Secondary },
      { label: 'Endwalker',       emoji: '🌙', role: 'EW Spoilers',  style: ButtonStyle.Success   },
      { label: 'Dawntrail',       emoji: '🌅', role: 'DT Spoilers',  style: ButtonStyle.Primary   },
    ];

    // 3 buttons per row
    const rows = [];
    for (let i = 0; i < expansions.length; i += 3) {
      rows.push(new ActionRowBuilder().addComponents(
        expansions.slice(i, i + 3).map(exp => new ButtonBuilder()
          .setCustomId(`role_${exp.role}`)
          .setLabel(exp.label)
          .setEmoji(exp.emoji)
          .setStyle(exp.style))
      ));
    }

    const embed = baseEmbed()
      .setTitle('🔖 Spoiler Roles')
      .setDescription(
        `*Starcaller slides a sign-up sheet across the desk.*\n\n` +
        `Select the expansions you have completed to unlock spoiler channels.\n` +
        `Click a button again to remove the role.\n\n` +
        `**⚠️ Only select roles for content you have finished!**`
      );

    await channel.send({ embeds: [embed], components: rows });
    return interaction.reply({ content: '✦ Role selection message posted!', flags: EPHEMERAL });
  }
}

// ─── /config ─────────────────────────────────────────────
const BASE_PERMISSIONS = [
  [PermissionFlagsBits.ViewChannel,  'View Channel'],
  [PermissionFlagsBits.SendMessages, 'Send Messages'],
  [PermissionFlagsBits.EmbedLinks,   'Embed Links'],
];

function missingPermissions(channel, key) {
  // the bot channel only receives slash-command replies, which don't need channel permissions
  if (key === 'bot') return [];
  const required = key === 'fashion' || key === 'maintenance'
    ? [...BASE_PERMISSIONS, [PermissionFlagsBits.ReadMessageHistory, 'Read Message History']]
    : BASE_PERMISSIONS;
  const has = channel.permissionsFor(client.user);
  return required.filter(([flag]) => !has?.has(flag)).map(([, name]) => name);
}

async function handleConfig(interaction) {
  // Who can use /config is controlled by Discord (default: Manage Server; editable in
  // Server Settings → Integrations), so no extra permission check here.
  const sub = interaction.options.getSubcommand();

  if (sub === 'view') {
    const labels = { config: '', env: ' *(from .env)*', fallback: ' *(using News channel)*', none: '' };
    const lines = Object.entries(config.CHANNELS).map(([key, def]) => {
      const id = config.channel(key);
      const value = id ? `<#${id}>` : (key === 'welcome' ? '`#general` (default)' : '*not set*');
      return `**${def.label}:** ${value}${labels[config.source(key)]}`;
    });
    const embed = baseEmbed()
      .setTitle('🗂️ Front Desk Settings')
      .setDescription(lines.join('\n') + '\n\nChange with `/config channel`, reset with `/config clear`.');
    return interaction.reply({ embeds: [embed], flags: EPHEMERAL });
  }

  const key   = interaction.options.getString('type');
  const label = config.CHANNELS[key].label;

  if (sub === 'clear') {
    config.setChannel(key, null);
    if (key === 'fashion') lastFashionId = null;
    const current = config.channel(key);
    return interaction.reply({
      content: `✦ **${label}** reset.${current ? ` Now using <#${current}>.` : ' It is now disabled.'}`,
      flags: EPHEMERAL,
    });
  }

  if (sub === 'channel') {
    // If the bot isn't really in this server (e.g. invited without the "bot" scope), Discord
    // hands us a partial channel with no permissionsFor(): fetch the real one or explain.
    let channel = interaction.options.getChannel('channel');
    if (typeof channel.permissionsFor !== 'function') {
      channel = await client.channels.fetch(channel.id).catch(() => null);
      if (!channel) {
        return interaction.reply({
          content: '⚠️ I can\'t see that channel. Make sure I was invited **as a bot** (not only for commands) and that I can view the channel.',
          flags: EPHEMERAL,
        });
      }
    }

    try {
      config.setChannel(key, channel.id);
    } catch (err) {
      console.error('Could not save config:', err);
      return interaction.reply({ content: '⚠️ I couldn\'t save the setting (storage error). Check the bot logs.', flags: EPHEMERAL });
    }

    let msg = `✦ **${label}** will now use ${channel}.`;
    const missing = missingPermissions(channel, key);
    if (missing.length > 0) msg += `\n⚠️ But I'm missing these permissions there: **${missing.join(', ')}**. Please fix them or nothing will be posted.`;

    if (key === 'fashion') {
      // check the new channel right away: posts this week's report there if it isn't already
      lastFashionId = null;
      checkFashionReport();
      if (missing.length === 0) msg += '\nThis week\'s Fashion Report will be posted there shortly if it isn\'t already.';
    }
    return interaction.reply({ content: msg, flags: EPHEMERAL });
  }
}

// ─── Welcome ─────────────────────────────────────────────
function channelMention(guild, name) {
  const channel = guild.channels.cache.find(c => c.name === name);
  return channel ? `<#${channel.id}>` : `**#${name}**`;
}

client.on('guildMemberAdd', async (member) => {
  try {
    const channel = member.guild.channels.cache.get(config.channel('welcome'))
      ?? member.guild.channels.cache.find(c => c.name === 'general');
    if (!channel) return;

    const embed = baseEmbed()
      .setTitle('✦ A new adventurer at the front desk!')
      .setDescription(
        `*Starcaller looks up from her ledger and smiles.*\n\n` +
        `Welcome to **Into the Stars**, ${member}! Let me get your paperwork started. 🌟\n\n` +
        `📜 Head over to ${channelMention(member.guild, 'rules')} before you begin your journey.\n` +
        `🗺️ Tell us your tale in ${channelMention(member.guild, 'introductions')}.\n` +
        `⚔️ Check upcoming FC activities in ${channelMention(member.guild, 'fc-events')}.`
      )
      .setThumbnail(member.user.displayAvatarURL());

    await channel.send({ embeds: [embed] });
  } catch (err) {
    console.error('Welcome message error:', err.message);
  }
});

// ─── Automatic announcements ─────────────────────────────
const SOURCES = [
  {
    key:     'topics',
    channel: () => config.channel('news'),
    fetch:   () => getNews('topics'),
    title:   '📰 FF14 News',
    color:   COLOR.gold,
    empty:   '*No description available.*',
    link:    'Read on Lodestone',
  },
  {
    key:     'maintenance',
    channel: () => config.channel('maintenance'),
    fetch:   getMaintenance,
    title:   '⚠️ Maintenance Alert',
    color:   COLOR.alert,
    empty:   null, // this feed has no description; the times + link say it all
    link:    'Full details on Lodestone',
    noImage: true,
    intro:   '*Starcaller pins an official notice to the board.*',
    extra:   item => maintenanceSchedule(item),
    maxLength: 700,
    onFetch: items => { latestMaintenance = items; },
  },
  {
    key:     'updates',
    channel: () => config.channel('updates'),
    fetch:   () => getNews('updates'),
    title:   '🔧 FF14 Update',
    color:   COLOR.amber,
    empty:   '*No description available.*',
    link:    'Read on Lodestone',
  },
  {
    key:     'notices',
    channel: () => config.channel('notices'),
    fetch:   () => getNews('notices'),
    title:   '📢 FF14 Notice',
    color:   COLOR.light,
    empty:   '*No description available.*',
    link:    'Read on Lodestone',
  },
];

// IDs already seen per source. `null` = not seeded yet (first fetch after boot only records, doesn't post).
const seen = Object.fromEntries(SOURCES.map(s => [s.key, null]));

function markSeen(key, ids) {
  const set = seen[key] ?? new Set();
  for (const id of ids) set.add(id);
  // keep the set from growing forever
  while (set.size > 200) set.delete(set.values().next().value);
  seen[key] = set;
}

async function checkSource(source) {
  try {
    const channel = client.channels.cache.get(source.channel());
    if (!channel) return;

    const items = await source.fetch();
    if (!items || items.length === 0) return;
    source.onFetch?.(items);

    if (seen[source.key] === null) {
      markSeen(source.key, items.map(i => i.id));
      return;
    }

    // items come newest-first; post oldest new item first so the channel reads in order
    const fresh = items.filter(i => !seen[source.key].has(i.id)).reverse();
    for (const item of fresh) {
      let desc = item.description ?? source.empty;
      const maxLength = source.maxLength ?? 3000;
      if (desc && desc.length > maxLength) desc = desc.slice(0, maxLength).replace(/\s+\S*$/, '') + '…';
      const parts = [source.intro, `**${item.title}**`, source.extra?.(item), desc, `[${source.link}](${item.url})`];
      const embed = baseEmbed(source.color)
        .setTitle(source.title)
        .setDescription(parts.filter(Boolean).join('\n\n'))
        .setTimestamp()
        .setFooter(footer(AUTO_TEXT));
      if (item.image && !source.noImage) embed.setImage(item.image);

      await channel.send({ embeds: [embed] });
      markSeen(source.key, [item.id]);
    }
  } catch (err) {
    console.error(`Announcement error (${source.key}):`, err.message);
  }
}

async function checkNews() {
  for (const source of SOURCES) await checkSource(source);
}

// ─── Maintenance: schedule and reminder ──────────────────
// Discord timestamps (<t:…>) are shown to each member in their own time zone.
const toUnix = iso => Math.floor(new Date(iso).getTime() / 1000);

function maintenanceSchedule(item) {
  if (!item.start) return null;
  const start = toUnix(item.start);
  const lines = [`**Starts:** <t:${start}:F> (<t:${start}:R>)`];
  if (item.end) lines.push(`**Ends:** <t:${toUnix(item.end)}:F> *(estimated)*`);
  return lines.join('\n');
}

const REMINDER_MINUTES = 60;  // remind this many minutes before maintenance starts
let latestMaintenance = [];
const reminded = new Set();   // start times already reminded (one reminder per maintenance window)

async function checkMaintenanceReminders() {
  try {
    const channel = client.channels.cache.get(config.channel('maintenance'));
    if (!channel) return;
    const now = Date.now();

    for (const item of latestMaintenance) {
      if (!item.start || !/world/i.test(item.title)) continue; // game-world maintenance only, not Mog Station etc.
      const start = toUnix(item.start);
      const minutesLeft = (start * 1000 - now) / 60000;
      if (minutesLeft <= 0 || minutesLeft > REMINDER_MINUTES || reminded.has(start)) continue;

      // after a restart, don't repeat a reminder that's already in the channel
      const recent = await channel.messages.fetch({ limit: 20 });
      const alreadySent = recent.some(m => m.author.id === client.user.id &&
        m.embeds.some(e => e.title?.includes('Maintenance begins soon') && e.description?.includes(`<t:${start}:`)));
      reminded.add(start);
      if (alreadySent) continue;

      const embed = baseEmbed(COLOR.amber)
        .setTitle('🔔 Maintenance begins soon!')
        .setURL(item.url)
        .setDescription([
          '*Starcaller rings the bell at the front desk.*',
          `Attention, adventurers! **${item.title}** begins <t:${start}:R>. Please finish your duties and find somewhere cozy to log out. I'll keep the lanterns lit until you return.`,
          maintenanceSchedule(item),
          `[Details on Lodestone](${item.url})`,
        ].join('\n\n'))
        .setFooter(footer(AUTO_TEXT));
      await channel.send({ embeds: [embed] });
    }
  } catch (err) {
    console.error('Maintenance reminder error:', err.message);
  }
}

// ─── Automatic Fashion Report ────────────────────────────
let lastFashionId     = null;
let fashionInProgress = false; // avoids double posts if /config and the hourly check overlap

// In-game gear slot icons, uploaded as the bot's own emojis with `npm run upload-emojis`.
// Loaded by name at startup; if one is missing we fall back to a plain emoji.
let appEmojis = new Map();
async function loadEmojis() {
  try {
    const emojis = await client.application.emojis.fetch();
    appEmojis = new Map(emojis.map(e => [e.name, e.toString()]));
  } catch (err) {
    console.error('Could not load application emojis:', err.message);
  }
}

const SLOT_ALIASES = {
  'main hand': 'weapon', 'off hand': 'weapon', ears: 'ear', earring: 'ear', earrings: 'ear',
  necklace: 'neck', wrists: 'wrist', bracelet: 'wrist', bracelets: 'wrist', rings: 'ring', left_ring: 'ring',
};
const SLOT_FALLBACK = {
  weapon: '⚔️', head: '🎩', body: '👘', hands: '🧤', legs: '👖', feet: '👢', ear: '💎', neck: '📿', wrist: '⌚', ring: '💍',
};
const slotKey   = s => { const k = s.toLowerCase(); return SLOT_ALIASES[k] ?? k; };
const slotIcon  = s => appEmojis.get(`fr_${slotKey(s)}`) ?? SLOT_FALLBACK[slotKey(s)] ?? '✦';
const slotLabel = s => `${slotIcon(s)} ${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const gil = n => `${Number(n).toLocaleString('en-US')} gil`;

// Invisible 600x1 image: forces every embed in a message to the same (full) width so they line up
const SPACER_IMAGE = 'https://bettalr.github.io/starcaller-bot/assets/spacer.png';

// Short "how to get it" summary from the site's item data
function howToObtain(sections) {
  const lines = [];
  for (const s of sections) {
    const v = s.vendors?.[0];
    const where = v ? ` — ${v.name}${v.loc ? `, ${v.loc}` : ''}` : '';
    switch (s.type) {
      case 'market': lines.push('**Market Board**'); break;
      case 'vendor': lines.push(`**Vendor:** ${s.price ? gil(s.price) : ''}${where}`); break;
      case 'quest':  lines.push(`**Quest:** ${(s.quests ?? []).join(', ')}${s.price && v ? ` (then ${gil(s.price)} from ${v.name})` : ''}`); break;
      case 'barter': lines.push(`**Exchange:** ${s.currencyAmount ?? ''}× ${s.currencyName ?? 'tokens'}${where}`); break;
      case 'craft': {
        const r = s.recipes?.[0];
        if (r) lines.push(`**Craft:** ${r.job} Lv.${r.level}`);
        break;
      }
      default: lines.push(`**${s.type.charAt(0).toUpperCase()}${s.type.slice(1)}**`);
    }
  }
  return lines.slice(0, 4).join('\n');
}

// One small card per Easy 100 item: icon, slot, how to get it, links
function itemCard(item) {
  const d = item.details;
  const card = new EmbedBuilder().setColor(COLOR.bright).setTitle(item.name.slice(0, 256));
  if (d?.garland) card.setURL(d.garland);
  if (d?.icon)    card.setThumbnail(d.icon);

  const parts = [slotLabel(item.slot)];
  const obtain = d ? howToObtain(d.sections) : '';
  if (obtain) parts.push(obtain);
  const links = [];
  if (d?.garland)   links.push(`[Garland Tools](${d.garland})`);
  if (d?.lodestone) links.push(`[Lodestone](${d.lodestone})`);
  if (links.length) parts.push(links.join(' • '));
  return card.setDescription(parts.join('\n\n').slice(0, 4096));
}

// Fashion Report judging runs from Friday 08:00 UTC until the weekly reset, Tuesday 08:00 UTC
function judgingWindow(now = DateTime.utc()) {
  let reset = now.set({ weekday: 2, hour: 8, minute: 0, second: 0, millisecond: 0 });
  if (reset <= now) reset = reset.plus({ weeks: 1 });
  const opens = reset.minus({ days: 4 });
  return { open: now >= opens, opens: Math.floor(opens.toSeconds()), closes: Math.floor(reset.toSeconds()) };
}

// Returns the list of embeds for one message: the report + one card per Easy 100 item
function fashionEmbeds(report, auto) {
  const judging = judgingWindow();
  const judgingLine = judging.open
    ? `🟢 **Judging is open!** Ends <t:${judging.closes}:R>`
    : `⏳ Judging opens <t:${judging.opens}:F> (<t:${judging.opens}:R>)`;

  const embed = baseEmbed(COLOR.bright)
    .setTitle(auto ? `👗 Fashion Report — Week ${report.week} is here!` : `👗 Fashion Report — Week ${report.week}`)
    .setURL(report.links.site)
    .setDescription([
      `## ✨ ${report.title} ✨`,
      'Masked Rose awaits at the Gold Saucer! Score up to **100 points** this week.',
      judgingLine,
    ].join('\n'))
    .setFooter(footer(`Data from fashionreportxiv.com by Kaiyoko Star • ${FC_NAME}`));
  if (auto) embed.setTimestamp();

  // Hints and dyes side by side
  if (report.hints.length > 0) {
    embed.addFields({
      name:   '💡 Hints',
      value:  report.hints.map(h => `${slotLabel(h.slot)}\n└ **${h.hint}**`).join('\n').slice(0, 1024),
      inline: true,
    });
  }

  const dyes = Object.entries(report.easy100.dyes);
  if (dyes.length > 0) {
    const dyeIcon = appEmojis.get('fr_dye') ?? '🎨';
    embed.addFields({
      name:   '🎨 Dyes',
      value:  dyes.map(([slot, dye]) => `${slotLabel(slot)}\n└ ${dyeIcon} **${dye}**`).join('\n').slice(0, 1024),
      inline: true,
    });
  }

  if (report.easy100.items.length > 0) {
    embed.addFields({ name: '👑 Easy 100', value: 'Wear these pieces for an easy **100 points** ↓' });
  }

  const links = [`[Fashion Report XIV](${report.links.site})`];
  if (report.links.theorycraft) links.push(`[Theorycraft](${report.links.theorycraft})`);
  if (report.links.results)     links.push(`[Results](${report.links.results})`);
  embed.addFields({ name: '🔗 Links', value: links.join(' • ') });

  // Discord allows up to 10 embeds per message
  const embeds = [embed, ...report.easy100.items.slice(0, 9).map(itemCard)];
  for (const e of embeds) e.setImage(SPACER_IMAGE);
  return embeds;
}

async function checkFashionReport() {
  if (fashionInProgress) return;
  fashionInProgress = true;
  try {
    const channel = client.channels.cache.get(config.channel('fashion'));
    if (!channel) return;

    const report = await getFashionReport({ force: true });
    if (!report) return;

    // After a restart we don't remember what we posted, so ask the channel itself:
    // if this week's announcement is already among the bot's recent messages, don't repeat it.
    if (lastFashionId === null) {
      const recent = await channel.messages.fetch({ limit: 20 });
      const alreadyPosted = recent.some(m =>
        m.author.id === client.user.id &&
        m.embeds.some(e => e.title?.includes(`Week ${report.week} `))
      );
      if (alreadyPosted) { lastFashionId = report.id; return; }
    }
    if (report.id === lastFashionId) return;

    await channel.send({ embeds: fashionEmbeds(report, true) });
    lastFashionId = report.id;
  } catch (err) {
    console.error('checkFashionReport error:', err.message);
  } finally {
    fashionInProgress = false;
  }
}

// ─── Ready ───────────────────────────────────────────────
client.once('clientReady', async () => {
  console.log(`✦ Starcaller online as ${client.user.tag}`);
  // load the member list once so the "adventurers" status counts real people
  for (const guild of client.guilds.cache.values()) {
    await guild.members.fetch().catch(err => console.error('Member fetch failed:', err.message));
  }
  await loadEmojis();
  rotateStatus();
  // run once now so the "seen" state is seeded at boot, not 30-60 min later
  checkNews().then(checkMaintenanceReminders);
  checkFashionReport();
  setInterval(rotateStatus,               15 * 60 * 1000);
  setInterval(checkNews,                  30 * 60 * 1000);
  setInterval(checkMaintenanceReminders,   5 * 60 * 1000);
  setInterval(checkFashionReport,         60 * 60 * 1000);
});

// ─── Safety net ──────────────────────────────────────────
client.on('error', err => console.error('Discord client error:', err));
process.on('unhandledRejection', err => console.error('Unhandled rejection:', err));

client.login(process.env.DISCORD_TOKEN);
