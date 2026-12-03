require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, ActivityType, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { DateTime } = require('luxon');
const { zonas } = require('./zonas');
const { obtenerNoticias, obtenerMantenimiento, obtenerStatus } = require('./noticias');
const { obtenerFashionReport, reporteEnCache } = require('./fashionreport');
const { buscarPersonaje, obtenerPerfil } = require('./perfil');
const config = require('./config');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // needed for guildMemberAdd (welcome message)
  ]
});

const EPHEMERAL = MessageFlags.Ephemeral;
// ── Look & feel: Starcaller is the FC's receptionist, colors are gold ──
const COLOR = {
  oro:       0xD4AF37, // main gold
  ambar:     0xE0A526, // updates
  claro:     0xF1C75B, // notices
  brillante: 0xFFD700, // fashion report, critical rolls
  alerta:    0xE74C3C, // maintenance, server down
  ok:        0x2ECC71, // server up
};
const FC_NOMBRE  = 'Into the Stars FC';
const AUTO_TEXTO = `${FC_NOMBRE} • Pinned to the board by the front desk`;

const pie = (text) => ({ text, iconURL: client.user?.displayAvatarURL() });

// Every embed carries Starcaller's "signature" on top and the FC footer below.
function embedBase(color = COLOR.oro) {
  return new EmbedBuilder()
    .setAuthor({ name: 'Starcaller • Front Desk', iconURL: client.user?.displayAvatarURL() })
    .setColor(color)
    .setFooter(pie(FC_NOMBRE));
}

const ZONAS_ORIGEN = {
  'PST': 'America/Los_Angeles',
  'MST': 'America/Denver',
  'CST': 'America/Chicago',
  'EST': 'America/New_York',
  'GMT': 'Europe/London',
  'CET': 'Europe/Madrid',
};

// ─── Estado (custom status, rotates every 15 min) ───────
const ESTADOS_FIJOS = [
  '☕ Brewing tea at the front desk',
  "📜 Sorting the FC's paperwork",
  '🗂️ Filing adventurer records',
  '🔔 Ring the bell if you need me · /help',
  '✦ Into the Stars FC · Front Desk',
];

// Real (non-bot) members across the server(s). Members are fetched once at boot;
// joins/leaves keep the cache up to date thanks to the GuildMembers intent.
function contarAventureros() {
  let total = 0;
  for (const guild of client.guilds.cache.values()) {
    const humanos = guild.members.cache.filter(m => !m.user.bot).size;
    total += humanos || guild.memberCount;
  }
  return total;
}

// FFXIV weekly reset: Tuesday 08:00 UTC
function tiempoHastaReset() {
  const ahora = new Date();
  const reset = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate(), 8));
  reset.setUTCDate(reset.getUTCDate() + ((2 - reset.getUTCDay() + 7) % 7));
  if (reset <= ahora) reset.setUTCDate(reset.getUTCDate() + 7);
  const horas = Math.floor((reset - ahora) / 3_600_000);
  return horas >= 24 ? `${Math.floor(horas / 24)}d ${horas % 24}h` : `${horas}h`;
}

function estadosDinamicos() {
  const lista = [`⏳ Weekly reset in ${tiempoHastaReset()}`];
  const n = contarAventureros();
  if (n > 0) lista.push(`✦ Keeping watch over ${n} adventurer${n === 1 ? '' : 's'}`);
  const fr = reporteEnCache();
  if (fr) lista.push(`👗 Fashion Report week ${fr.week} is on the board`);
  return lista;
}

let ultimoEstado = null;
function rotarStatus() {
  const opciones = [...ESTADOS_FIJOS, ...estadosDinamicos()].filter(e => e !== ultimoEstado);
  ultimoEstado = opciones[Math.floor(Math.random() * opciones.length)];
  client.user.setPresence({
    activities: [{ name: 'Custom Status', type: ActivityType.Custom, state: ultimoEstado }],
  });
}

// ─── Slash Commands ──────────────────────────────────────
client.on('interactionCreate', async (interaction) => {
  try {
    await manejarInteraccion(interaction);
  } catch (err) {
    console.error(`Interaction error (${interaction.commandName ?? interaction.customId}):`, err);
    const msg = { content: '⚠️ Something went wrong. Please try again later.', flags: EPHEMERAL };
    try {
      if (interaction.deferred || interaction.replied) await interaction.editReply({ content: msg.content, embeds: [], components: [] });
      else if (interaction.isRepliable()) await interaction.reply(msg);
    } catch { /* interaction expired, nothing else to do */ }
  }
});

async function manejarInteraccion(interaction) {

  // ── Botones de roles ──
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
  if (commandName === 'config') return comandoConfig(interaction);

  const canalBot = config.canal('bot');
  if (canalBot && interaction.channelId !== canalBot) {
    return interaction.reply({
      content: `Commands can only be used in <#${canalBot}>.`,
      flags: EPHEMERAL,
    });
  }

  // ── /time ──
  if (commandName === 'time') {
    const horaStr = interaction.options.getString('time').trim();
    const zonaStr = interaction.options.getString('zone');
    const zonaOrigen = ZONAS_ORIGEN[zonaStr];

    const limpio = horaStr.toUpperCase().replace(/\s+/g, ''); // "9:30 pm" -> "9:30PM"
    let dt = DateTime.fromFormat(limpio, 'ha',    { zone: zonaOrigen });
    if (!dt.isValid) dt = DateTime.fromFormat(limpio, 'h:mma', { zone: zonaOrigen });
    if (!dt.isValid) dt = DateTime.fromFormat(limpio, 'H:mm',  { zone: zonaOrigen });

    if (!dt.isValid) {
      return interaction.reply({ content: 'Could not parse the time. Try: `9PM`, `9:30PM` or `21:00`', flags: EPHEMERAL });
    }

    const embed = embedBase()
      .setTitle('🕰️ Time Converter')
      .setDescription(`**${horaStr.toUpperCase()} ${zonaStr}** around the world:`);

    for (const [nombre, { tz, bandera }] of Object.entries(zonas)) {
      const convertida = dt.setZone(tz);
      embed.addFields({ name: `${bandera} ${nombre}`, value: `${convertida.toFormat('h:mm a')} **${convertida.offsetNameShort}**`, inline: true });
    }

    return interaction.reply({ embeds: [embed] });
  }

  // ── /server ──
  if (commandName === 'server') {
    await interaction.deferReply();
    const status = await obtenerStatus();

    const embed = embedBase()
      .setTitle('🌐 Server Status')
      .setColor(status && status.length > 0 ? COLOR.ok : COLOR.alerta);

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

    const embed = embedBase()
      .setTitle('🎲 Dice Roll')
      .setDescription(`🎲 ${interaction.user.username} rolled a **d${sides}**\n\n# ${result}`)
      .setColor(result === sides ? COLOR.brillante : COLOR.oro);
    if (result === sides) embed.setFooter(pie('✦ Critical hit! The stars favor you.'));

    return interaction.reply({ embeds: [embed] });
  }

  // ── /perfil ──
  if (commandName === 'perfil') {
    await interaction.deferReply();
    const nombre   = interaction.options.getString('name');
    const servidor = interaction.options.getString('server');

    const busqueda = await buscarPersonaje(nombre, servidor);

    if (busqueda.error === 'not_found') {
      return interaction.editReply({ content: `⚠️ Character **${nombre}**${servidor ? ` on ${servidor}` : ''} not found on the Lodestone.` });
    }
    if (busqueda.error === 'multiple') {
      return interaction.editReply({
        content: `Multiple characters found for **${nombre}**. Please add the server:\n${busqueda.resultados.map(r => `• ${r}`).join('\n')}`,
      });
    }
    if (busqueda.error === 'api_error') {
      return interaction.editReply({ content: '⚠️ Could not reach the Lodestone right now. Try again later.' });
    }

    const perfil = await obtenerPerfil(busqueda.id);
    if (!perfil) {
      return interaction.editReply({ content: '⚠️ Could not load character data. Try again later.' });
    }

    const embed = embedBase()
      .setTitle(`✦ ${perfil.nombre}`)
      .setURL(`https://na.finalfantasyxiv.com/lodestone/character/${perfil.id}/`);

    if (perfil.titulo) embed.setDescription(`*${perfil.titulo}*`);
    if (perfil.avatar) embed.setThumbnail(perfil.avatar);

    embed.addFields(
      { name: '🌍 Server', value: perfil.dc ? `${perfil.servidor} (${perfil.dc})` : (perfil.servidor || 'Unknown'), inline: true },
      { name: '🧬 Race',   value: perfil.raza || 'Unknown',                                                        inline: true },
    );

    if (perfil.job && perfil.jobNivel !== null) {
      embed.addFields({ name: '⚔️ Active Job', value: `${perfil.job} Lv.${perfil.jobNivel}`, inline: true });
    }

    if (perfil.fcNombre) {
      embed.addFields({ name: '🏰 Free Company', value: perfil.fcNombre, inline: false });
    }

    return interaction.editReply({ embeds: [embed] });
  }

  // ── /fashionreport ──
  if (commandName === 'fashionreport') {
    await interaction.deferReply();
    const reporte = await obtenerFashionReport();

    if (!reporte) {
      return interaction.editReply({ content: '⚠️ Could not load the Fashion Report right now. Try again later or check https://fashionreportxiv.com/' });
    }

    return interaction.editReply({ embeds: embedsFashion(reporte, false) });
  }

  // ── /help ──
  if (commandName === 'help') {
    const embed = embedBase()
      .setTitle('📜 How may I help you?')
      .setDescription('*Starcaller sets down her quill and smiles.*\nWelcome to the front desk, adventurer! Here is what I can do for you:')
      .addFields(
        { name: '/time [time] [zone]',  value: 'Convert a time across multiple zones.\nEx: `/time 9PM PST`',   inline: false },
        { name: '/server',              value: 'Check current FF14 server status.',                              inline: false },
        { name: '/roll [sides]',        value: 'Roll a dice. Default d100.\nEx: `/roll 20`',                    inline: false },
        { name: '/fashionreport',       value: "Show this week's Fashion Report: hints, easy 100 and dyes.",             inline: false },
        { name: '/perfil [name] [server]', value: 'Look up an FF14 character profile.\nEx: `/perfil Zenos yae Galvus Balmung`', inline: false },
        { name: '/help',                value: 'Show this menu.',                                                inline: false },
      )
      .setFooter(pie('News, maintenance and the Fashion Report are pinned to the board automatically'));

    return interaction.reply({ embeds: [embed] });
  }

  // ── /setup-roles ──
  if (commandName === 'setup-roles') {
    // Who can use this is controlled by Discord (default: Administrator; editable in
    // Server Settings → Integrations), so no extra permission check here.
    const canal = client.channels.cache.get(config.canal('roles'));
    if (!canal) return interaction.reply({ content: 'No roles channel set. Use `/config channel` to choose one.', flags: EPHEMERAL });

    const expansiones = [
      { label: 'A Realm Reborn',  emoji: '🌎', role: 'ARR Spoilers', style: ButtonStyle.Primary   },
      { label: 'Heavensward',     emoji: '🐉', role: 'HW Spoilers',  style: ButtonStyle.Primary   },
      { label: 'Stormblood',      emoji: '🌊', role: 'SB Spoilers',  style: ButtonStyle.Danger    },
      { label: 'Shadowbringers',  emoji: '🌑', role: 'ShB Spoilers', style: ButtonStyle.Secondary },
      { label: 'Endwalker',       emoji: '🌙', role: 'EW Spoilers',  style: ButtonStyle.Success   },
      { label: 'Dawntrail',       emoji: '🌅', role: 'DT Spoilers',  style: ButtonStyle.Primary   },
    ];

    // 3 buttons per row
    const rows = [];
    for (let i = 0; i < expansiones.length; i += 3) {
      rows.push(new ActionRowBuilder().addComponents(
        expansiones.slice(i, i + 3).map(exp => new ButtonBuilder()
          .setCustomId(`role_${exp.role}`)
          .setLabel(exp.label)
          .setEmoji(exp.emoji)
          .setStyle(exp.style))
      ));
    }

    const embed = embedBase()
      .setTitle('🔖 Spoiler Roles')
      .setDescription(
        `*Starcaller slides a sign-up sheet across the desk.*\n\n` +
        `Select the expansions you have completed to unlock spoiler channels.\n` +
        `Click a button again to remove the role.\n\n` +
        `**⚠️ Only select roles for content you have finished!**`
      );

    await canal.send({ embeds: [embed], components: rows });
    return interaction.reply({ content: '✦ Role selection message posted!', flags: EPHEMERAL });
  }
}

// ─── /config ─────────────────────────────────────────────
const PERMISOS_BASE = [
  [PermissionFlagsBits.ViewChannel,  'View Channel'],
  [PermissionFlagsBits.SendMessages, 'Send Messages'],
  [PermissionFlagsBits.EmbedLinks,   'Embed Links'],
];

function permisosFaltantes(canal, clave) {
  // the bot channel only receives slash-command replies, which don't need channel permissions
  if (clave === 'bot') return [];
  const requeridos = clave === 'fashion'
    ? [...PERMISOS_BASE, [PermissionFlagsBits.ReadMessageHistory, 'Read Message History']]
    : PERMISOS_BASE;
  const tiene = canal.permissionsFor(client.user);
  return requeridos.filter(([flag]) => !tiene?.has(flag)).map(([, nombre]) => nombre);
}

async function comandoConfig(interaction) {
  // Who can use /config is controlled by Discord (default: Manage Server; editable in
  // Server Settings → Integrations), so no extra permission check here.
  const sub = interaction.options.getSubcommand();

  if (sub === 'view') {
    const etiquetas = { config: '', env: ' *(from .env)*', fallback: ' *(using News channel)*', none: '' };
    const lineas = Object.entries(config.CANALES).map(([clave, def]) => {
      const id = config.canal(clave);
      const valor = id ? `<#${id}>` : (clave === 'welcome' ? '`#general` (default)' : '*not set*');
      return `**${def.label}:** ${valor}${etiquetas[config.origen(clave)]}`;
    });
    const embed = embedBase()
      .setTitle('🗂️ Front Desk Settings')
      .setDescription(lineas.join('\n') + '\n\nChange with `/config channel`, reset with `/config clear`.');
    return interaction.reply({ embeds: [embed], flags: EPHEMERAL });
  }

  const clave = interaction.options.getString('type');
  const label = config.CANALES[clave].label;

  if (sub === 'clear') {
    config.setCanal(clave, null);
    if (clave === 'fashion') ultimoFashionId = null;
    const ahora = config.canal(clave);
    return interaction.reply({
      content: `✦ **${label}** reset.${ahora ? ` Now using <#${ahora}>.` : ' It is now disabled.'}`,
      flags: EPHEMERAL,
    });
  }

  if (sub === 'channel') {
    const canal = interaction.options.getChannel('channel');
    config.setCanal(clave, canal.id);

    let msg = `✦ **${label}** will now use ${canal}.`;
    const faltan = permisosFaltantes(canal, clave);
    if (faltan.length > 0) msg += `\n⚠️ But I'm missing these permissions there: **${faltan.join(', ')}**. Please fix them or nothing will be posted.`;

    if (clave === 'fashion') {
      // check the new channel right away: posts this week's report there if it isn't already
      ultimoFashionId = null;
      verificarFashionReport();
      if (faltan.length === 0) msg += '\nThis week\'s Fashion Report will be posted there shortly if it isn\'t already.';
    }
    return interaction.reply({ content: msg, flags: EPHEMERAL });
  }
}

// ─── Bienvenida ──────────────────────────────────────────
function mencionCanal(guild, nombre) {
  const canal = guild.channels.cache.find(c => c.name === nombre);
  return canal ? `<#${canal.id}>` : `**#${nombre}**`;
}

client.on('guildMemberAdd', async (member) => {
  try {
    const canal = member.guild.channels.cache.get(config.canal('welcome'))
      ?? member.guild.channels.cache.find(c => c.name === 'general');
    if (!canal) return;

    const embed = embedBase()
      .setTitle('✦ A new adventurer at the front desk!')
      .setDescription(
        `*Starcaller looks up from her ledger and smiles.*\n\n` +
        `Welcome to **Into the Stars**, ${member}! Let me get your paperwork started. 🌟\n\n` +
        `📜 Head over to ${mencionCanal(member.guild, 'rules')} before you begin your journey.\n` +
        `🗺️ Tell us your tale in ${mencionCanal(member.guild, 'introductions')}.\n` +
        `⚔️ Check upcoming FC activities in ${mencionCanal(member.guild, 'fc-events')}.`
      )
      .setThumbnail(member.user.displayAvatarURL());

    await canal.send({ embeds: [embed] });
  } catch (err) {
    console.error('Welcome message error:', err.message);
  }
});

// ─── Anuncios automáticos ────────────────────────────────
const FUENTES = [
  {
    clave:  'topics',
    canal:  () => config.canal('news'),
    fetch:  () => obtenerNoticias('topics'),
    titulo: '📰 FF14 News',
    color:  COLOR.oro,
    vacio:  '*No description available.*',
    link:   'Read on Lodestone',
  },
  {
    clave:  'maintenance',
    canal:  () => config.canal('maintenance'),
    fetch:  obtenerMantenimiento,
    titulo: '⚠️ Maintenance Alert',
    color:  COLOR.alerta,
    vacio:  '*Check the Lodestone for details.*',
    link:   'Full details on Lodestone',
    sinImagen: true,
  },
  {
    clave:  'updates',
    canal:  () => config.canal('updates'),
    fetch:  () => obtenerNoticias('updates'),
    titulo: '🔧 FF14 Update',
    color:  COLOR.ambar,
    vacio:  '*No description available.*',
    link:   'Read on Lodestone',
  },
  {
    clave:  'notices',
    canal:  () => config.canal('notices'),
    fetch:  () => obtenerNoticias('notices'),
    titulo: '📢 FF14 Notice',
    color:  COLOR.claro,
    vacio:  '*No description available.*',
    link:   'Read on Lodestone',
  },
];

// IDs already seen per source. `null` = not seeded yet (first fetch after boot only records, doesn't post).
const vistos = Object.fromEntries(FUENTES.map(f => [f.clave, null]));

function recordar(clave, ids) {
  const set = vistos[clave] ?? new Set();
  for (const id of ids) set.add(id);
  // keep the set from growing forever
  while (set.size > 200) set.delete(set.values().next().value);
  vistos[clave] = set;
}

async function verificarFuente(fuente) {
  try {
    const canal = client.channels.cache.get(fuente.canal());
    if (!canal) return;

    const items = await fuente.fetch();
    if (!items || items.length === 0) return;

    if (vistos[fuente.clave] === null) {
      recordar(fuente.clave, items.map(i => i.id));
      return;
    }

    // items come newest-first; post oldest new item first so the channel reads in order
    const nuevos = items.filter(i => !vistos[fuente.clave].has(i.id)).reverse();
    for (const item of nuevos) {
      const desc = (item.description ?? fuente.vacio).slice(0, 3500);
      const embed = embedBase(fuente.color)
        .setTitle(fuente.titulo)
        .setDescription(`**${item.title}**\n\n${desc}\n\n[${fuente.link}](${item.url})`)
        .setTimestamp()
        .setFooter(pie(AUTO_TEXTO));
      if (item.image && !fuente.sinImagen) embed.setImage(item.image);

      await canal.send({ embeds: [embed] });
      recordar(fuente.clave, [item.id]);
    }
  } catch (err) {
    console.error(`Announcement error (${fuente.clave}):`, err.message);
  }
}

async function verificarNoticias() {
  for (const fuente of FUENTES) await verificarFuente(fuente);
}

// ─── Fashion Report automático ───────────────────────────
let ultimoFashionId = null;
let fashionEnCurso  = false; // avoids double posts if /config and the hourly check overlap

// In-game gear slot icons, uploaded as the bot's own emojis with `npm run upload-emojis`.
// Loaded by name at startup; if one is missing we fall back to a plain emoji.
let emojisApp = new Map();
async function cargarEmojis() {
  try {
    const emojis = await client.application.emojis.fetch();
    emojisApp = new Map(emojis.map(e => [e.name, e.toString()]));
  } catch (err) {
    console.error('Could not load application emojis:', err.message);
  }
}

const SLOT_ALIAS = {
  'main hand': 'weapon', 'off hand': 'weapon', ears: 'ear', earring: 'ear', earrings: 'ear',
  necklace: 'neck', wrists: 'wrist', bracelet: 'wrist', bracelets: 'wrist', rings: 'ring', left_ring: 'ring',
};
const SLOT_FALLBACK = {
  weapon: '⚔️', head: '🎩', body: '👘', hands: '🧤', legs: '👖', feet: '👢', ear: '💎', neck: '📿', wrist: '⌚', ring: '💍',
};
const slotClave = s => { const k = s.toLowerCase(); return SLOT_ALIAS[k] ?? k; };
const slotIcono = s => emojisApp.get(`fr_${slotClave(s)}`) ?? SLOT_FALLBACK[slotClave(s)] ?? '✦';
const slotNombre = s => `${slotIcono(s)} ${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const gil = n => `${Number(n).toLocaleString('en-US')} gil`;

// Short "how to get it" summary from the site's item data
function comoObtener(sections) {
  const lineas = [];
  for (const s of sections) {
    const v = s.vendors?.[0];
    const donde = v ? ` — ${v.name}${v.loc ? `, ${v.loc}` : ''}` : '';
    switch (s.type) {
      case 'market': lineas.push('**Market Board**'); break;
      case 'vendor': lineas.push(`**Vendor:** ${s.price ? gil(s.price) : ''}${donde}`); break;
      case 'quest':  lineas.push(`**Quest:** ${(s.quests ?? []).join(', ')}${s.price && v ? ` (then ${gil(s.price)} from ${v.name})` : ''}`); break;
      case 'barter': lineas.push(`**Exchange:** ${s.currencyAmount ?? ''}× ${s.currencyName ?? 'tokens'}${donde}`); break;
      case 'craft': {
        const r = s.recipes?.[0];
        if (r) lineas.push(`**Craft:** ${r.job} Lv.${r.level}`);
        break;
      }
      default: lineas.push(`**${s.type.charAt(0).toUpperCase()}${s.type.slice(1)}**`);
    }
  }
  return lineas.slice(0, 4).join('\n');
}

// One small card per Easy 100 item: icon, slot, how to get it, links
function tarjetaPrenda(it) {
  const d = it.detalle;
  const card = new EmbedBuilder().setColor(COLOR.brillante).setTitle(it.name.slice(0, 256));
  if (d?.garland) card.setURL(d.garland);
  if (d?.icon)    card.setThumbnail(d.icon);

  const partes = [slotNombre(it.slot)];
  const obtener = d ? comoObtener(d.sections) : '';
  if (obtener) partes.push(obtener);
  const links = [];
  if (d?.garland)   links.push(`[Garland Tools](${d.garland})`);
  if (d?.lodestone) links.push(`[Lodestone](${d.lodestone})`);
  if (links.length) partes.push(links.join(' • '));
  return card.setDescription(partes.join('\n\n').slice(0, 4096));
}

// Returns the list of embeds for one message: the report + one card per Easy 100 item
function embedsFashion(reporte, auto) {
  const embed = embedBase(COLOR.brillante)
    .setTitle(auto ? `Fashion Report — Week ${reporte.week} is here!` : `Fashion Report — Week ${reporte.week}`)
    .setURL(reporte.links.site)
    .setDescription(`## ${reporte.title}\nScore up to **100 points** at the Gold Saucer this week!`)
    .setFooter(pie(`Data from fashionreportxiv.com by Kaiyoko Star • ${FC_NOMBRE}`));
  if (auto) embed.setTimestamp();

  if (reporte.hints.length > 0) {
    embed.addFields({
      name:  'Hints',
      value: reporte.hints.map(h => `${slotNombre(h.slot)}: **${h.hint}**`).join('\n').slice(0, 1024),
    });
  }

  const dyes = Object.entries(reporte.easy100.dyes);
  if (dyes.length > 0) {
    const iconoTinte = emojisApp.get('fr_dye') ?? '🎨';
    embed.addFields({
      name:  'Dyes',
      value: dyes.map(([slot, dye]) => `${slotNombre(slot)}: ${iconoTinte} ${dye}`).join('\n').slice(0, 1024),
    });
  }

  if (reporte.easy100.items.length > 0) {
    embed.addFields({ name: 'Easy 100', value: 'Wear these pieces for an easy 100 points ↓' });
  }

  const links = [`[Fashion Report XIV](${reporte.links.site})`];
  if (reporte.links.theorycraft) links.push(`[Theorycraft](${reporte.links.theorycraft})`);
  if (reporte.links.results)     links.push(`[Results](${reporte.links.results})`);
  embed.addFields({ name: 'Links', value: links.join(' • ') });

  // Discord allows up to 10 embeds per message
  return [embed, ...reporte.easy100.items.slice(0, 9).map(tarjetaPrenda)];
}

async function verificarFashionReport() {
  if (fashionEnCurso) return;
  fashionEnCurso = true;
  try {
    const canal = client.channels.cache.get(config.canal('fashion'));
    if (!canal) return;

    const reporte = await obtenerFashionReport({ forzar: true });
    if (!reporte) return;

    // After a restart we don't remember what we posted, so ask the channel itself:
    // if this week's announcement is already among the bot's recent messages, don't repeat it.
    if (ultimoFashionId === null) {
      const recientes = await canal.messages.fetch({ limit: 20 });
      const yaPublicado = recientes.some(m =>
        m.author.id === client.user.id &&
        m.embeds.some(e => e.title?.includes(`Week ${reporte.week} `))
      );
      if (yaPublicado) { ultimoFashionId = reporte.id; return; }
    }
    if (reporte.id === ultimoFashionId) return;

    await canal.send({ embeds: embedsFashion(reporte, true) });
    ultimoFashionId = reporte.id;
  } catch (err) {
    console.error('verificarFashionReport error:', err.message);
  } finally {
    fashionEnCurso = false;
  }
}

// ─── Bot listo ───────────────────────────────────────────
client.once('clientReady', async () => {
  console.log(`✦ Starcaller online as ${client.user.tag}`);
  // load the member list once so the "adventurers" status counts real people
  for (const guild of client.guilds.cache.values()) {
    await guild.members.fetch().catch(err => console.error('Member fetch failed:', err.message));
  }
  await cargarEmojis();
  rotarStatus();
  // run once now so the "seen" state is seeded at boot, not 30-60 min later
  verificarNoticias();
  verificarFashionReport();
  setInterval(rotarStatus,             15 * 60 * 1000);
  setInterval(verificarNoticias,       30 * 60 * 1000);
  setInterval(verificarFashionReport,  60 * 60 * 1000);
});

// ─── Red de seguridad ────────────────────────────────────
client.on('error', err => console.error('Discord client error:', err));
process.on('unhandledRejection', err => console.error('Unhandled rejection:', err));

client.login(process.env.DISCORD_TOKEN);
