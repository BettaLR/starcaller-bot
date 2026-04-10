require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, ActivityType, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { DateTime } = require('luxon');
const { zonas } = require('./zonas');
const { obtenerNoticias, obtenerMantenimiento, obtenerStatus } = require('./noticias');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ]
});

const ZONAS_ORIGEN = {
  'PST': 'America/Los_Angeles',
  'MST': 'America/Denver',
  'CST': 'America/Chicago',
  'EST': 'America/New_York',
  'GMT': 'Europe/London',
  'CET': 'Europe/Madrid',
};

let ultimaNoticiaId       = null;
let ultimoMantenimientoId = null;

const statusList = [
  { text: 'over Eorzea',         type: ActivityType.Watching  },
  { text: 'the stars align',     type: ActivityType.Watching  },
  { text: '/help',               type: ActivityType.Listening },
  { text: 'Into the Stars FC',   type: ActivityType.Watching  },
  { text: 'Patch 7.x dropping?', type: ActivityType.Watching  },
];

function rotarStatus() {
  const s = statusList[Math.floor(Math.random() * statusList.length)];
  client.user.setActivity(s.text, { type: s.type });
}

// ─── Slash Commands ──────────────────────────────────────
client.on('interactionCreate', async (interaction) => {

  // ── Botones de roles ──
  if (interaction.isButton() && interaction.customId.startsWith('role_')) {
    const roleName = interaction.customId.replace('role_', '');
    const role = interaction.guild.roles.cache.find(r => r.name === roleName);

    if (!role) {
      return interaction.reply({ content: `⚠️ Role **${roleName}** not found. Please contact an admin.`, ephemeral: true });
    }

    const member = interaction.member;
    if (member.roles.cache.has(role.id)) {
      await member.roles.remove(role);
      return interaction.reply({ content: `✦ Removed the **${roleName}** role.`, ephemeral: true });
    } else {
      await member.roles.add(role);
      return interaction.reply({ content: `✦ You now have the **${roleName}** role! Beware of spoilers ahead.`, ephemeral: true });
    }
  }

  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  // ── /time ──
  if (commandName === 'time') {
    const horaStr = interaction.options.getString('time');
    const zonaStr = interaction.options.getString('zone');
    const zonaOrigen = ZONAS_ORIGEN[zonaStr];

    let dt = DateTime.fromFormat(horaStr.toUpperCase(), 'ha',    { zone: zonaOrigen });
    if (!dt.isValid) dt = DateTime.fromFormat(horaStr.toUpperCase(), 'h:mma', { zone: zonaOrigen });
    if (!dt.isValid) dt = DateTime.fromFormat(horaStr,           'H:mm',  { zone: zonaOrigen });

    if (!dt.isValid) {
      return interaction.reply({ content: 'Could not parse the time. Try: `9PM`, `9:30PM` or `21:00`', ephemeral: true });
    }

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Time Converter')
      .setDescription(`**${horaStr.toUpperCase()} ${zonaStr}** around the world:`)
      .setColor(0x9b59b6)
      .setFooter({ text: 'Starcaller • Into the Stars FC' });

    for (const [nombre, { tz, abbr, bandera }] of Object.entries(zonas)) {
      const convertida = dt.setZone(tz);
      embed.addFields({ name: `${bandera} ${nombre}`, value: `${convertida.toFormat('h:mm a')} **${abbr}**`, inline: true });
    }

    return interaction.reply({ embeds: [embed] });
  }

  // ── /server ──
  if (commandName === 'server') {
    await interaction.deferReply();
    const status = await obtenerStatus();

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Server Status')
      .setColor(status && status.length > 0 ? 0x2ecc71 : 0xe74c3c)
      .setFooter({ text: 'Starcaller • Into the Stars FC' });

    if (!status || status.length === 0) {
      embed.setDescription('⚠️ Could not retrieve server status at this time.');
    } else {
      for (const s of status) {
        embed.addFields({ name: s.title, value: s.status ?? 'Unknown', inline: false });
      }
    }

    return interaction.editReply({ embeds: [embed] });
  }

  // ── /roll ──
  if (commandName === 'roll') {
    const sides  = interaction.options.getInteger('sides') || 100;
    const result = Math.floor(Math.random() * sides) + 1;

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Dice Roll')
      .setDescription(`🎲 ${interaction.user.username} rolled a **d${sides}**\n\n# ${result}`)
      .setColor(result === sides ? 0xf1c40f : 0x9b59b6)
      .setFooter({ text: result === sides ? '✦ Critical hit! The stars favor you.' : 'Starcaller • Into the Stars FC' });

    return interaction.reply({ embeds: [embed] });
  }

  // ── /weather ──
  if (commandName === 'weather') {
    const zona = interaction.options.getString('zone') || 'Limsa Lominsa';

    const climas = [
      'Clear Skies', 'Fair Skies', 'Clouds', 'Fog', 'Wind', 'Gales',
      'Rain', 'Showers', 'Thunder', 'Thunderstorms', 'Dust Storms',
      'Heat Waves', 'Snow', 'Blizzards', 'Gloom', 'Astromagnetic Storm',
    ];

    const iconos = {
      'Clear Skies': '☀️', 'Fair Skies': '🌤️', 'Clouds': '☁️',
      'Fog': '🌫️', 'Wind': '💨', 'Gales': '🌬️', 'Rain': '🌧️',
      'Showers': '🌦️', 'Thunder': '⛈️', 'Thunderstorms': '🌩️',
      'Dust Storms': '🌪️', 'Heat Waves': '🔥', 'Snow': '❄️',
      'Blizzards': '🌨️', 'Gloom': '😶‍🌫️', 'Astromagnetic Storm': '🌌',
    };

    const clima = climas[Math.floor(Math.random() * climas.length)];

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Eorzea Weather')
      .setDescription(`${iconos[clima]} Current weather in **${zona}**:\n\n# ${clima}`)
      .setColor(0x9b59b6)
      .setFooter({ text: 'Starcaller • Into the Stars FC' });

    return interaction.reply({ embeds: [embed] });
  }

  // ── /help ──
  if (commandName === 'help') {
    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Commands')
      .setColor(0x9b59b6)
      .setDescription('*Greetings, adventurer. Here is what I can do for you:*')
      .addFields(
        { name: '/time [time] [zone]', value: 'Convert a time across multiple zones.\nEx: `/time 9PM PST`',   inline: false },
        { name: '/server',             value: 'Check current FF14 server status.',                             inline: false },
        { name: '/roll [sides]',       value: 'Roll a dice. Default d100.\nEx: `/roll 20`',                   inline: false },
        { name: '/weather [zone]',     value: 'Check Eorzea weather.\nEx: `/weather Ul\'dah`',                inline: false },
        { name: '/help',               value: 'Show this menu.',                                               inline: false },
      )
      .setFooter({ text: 'News and maintenance alerts are posted automatically • Starcaller' });

    return interaction.reply({ embeds: [embed] });
  }

  // ── /setup-roles ──
  if (commandName === 'setup-roles') {
    if (!interaction.member.permissions.has('Administrator')) {
      return interaction.reply({ content: 'You need Administrator permissions to run this command.', ephemeral: true });
    }

    const canal = client.channels.cache.get(process.env.CHANNEL_ROLES);
    if (!canal) return interaction.reply({ content: 'Could not find the roles channel. Check your CHANNEL_ROLES.', ephemeral: true });

    const expansiones = [
      { label: 'A Realm Reborn',  emoji: '🌎', role: 'ARR Spoilers', style: ButtonStyle.Primary   },
      { label: 'Heavensward',     emoji: '🐉', role: 'HW Spoilers',  style: ButtonStyle.Primary   },
      { label: 'Stormblood',      emoji: '🌊', role: 'SB Spoilers',  style: ButtonStyle.Danger    },
      { label: 'Shadowbringers',  emoji: '🌑', role: 'ShB Spoilers', style: ButtonStyle.Secondary },
      { label: 'Endwalker',       emoji: '🌙', role: 'EW Spoilers',  style: ButtonStyle.Success   },
      { label: 'Dawntrail',       emoji: '🌅', role: 'DT Spoilers',  style: ButtonStyle.Primary   },
    ];

    const rows = [];
    let currentRow = new ActionRowBuilder();
    let count = 0;

    for (const exp of expansiones) {
      const button = new ButtonBuilder()
        .setCustomId(`role_${exp.role}`)
        .setLabel(exp.label)
        .setEmoji(exp.emoji)
        .setStyle(exp.style);

      currentRow.addComponents(button);
      count++;

      if (count % 3 === 0) {
        rows.push(currentRow);
        currentRow = new ActionRowBuilder();
      }
    }

    if (currentRow.components.length > 0) rows.push(currentRow);

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Spoiler Roles')
      .setDescription(
        `*The stars hold many secrets, adventurer...*\n\n` +
        `Select the expansions you have completed to unlock spoiler channels.\n` +
        `Click a button again to remove the role.\n\n` +
        `**⚠️ Only select roles for content you have finished!**`
      )
      .setColor(0x9b59b6)
      .setFooter({ text: 'Starcaller • Into the Stars FC' });

    await canal.send({ embeds: [embed], components: rows });
    return interaction.reply({ content: '✦ Role selection message posted!', ephemeral: true });
  }
});

// ─── Bienvenida ──────────────────────────────────────────
client.on('guildMemberAdd', async (member) => {
  const canal = member.guild.channels.cache.find(c => c.name === 'general');
  if (!canal) return;

  const embed = new EmbedBuilder()
    .setTitle('✦ A new soul arrives in Eorzea...')
    .setDescription(
      `The aether stirs as **${member.user.username}** steps through the aetheryte.\n\n` +
      `Welcome to **Into the Stars** — glad to have you with us, adventurer! 🌟\n\n` +
      `📜 Head over to <#${member.guild.channels.cache.find(c => c.name === 'rules')?.id ?? 'rules'}> before you begin your journey.\n` +
      `🗺️ Tell us your tale in <#${member.guild.channels.cache.find(c => c.name === 'introductions')?.id ?? 'introductions'}>.\n` +
      `⚔️ Check upcoming FC activities in <#${member.guild.channels.cache.find(c => c.name === 'fc-events')?.id ?? 'fc-events'}>.`
    )
    .setColor(0x9b59b6)
    .setThumbnail(member.user.displayAvatarURL())
    .setFooter({ text: 'Starcaller • Into the Stars FC' });

  canal.send({ embeds: [embed] });
});

// ─── Anuncios automáticos ────────────────────────────────
async function verificarNoticias() {
  const canalNews        = client.channels.cache.get(process.env.CHANNEL_NEWS);
  const canalMaintenance = client.channels.cache.get(process.env.CHANNEL_MAINTENANCE);

  if (canalNews) {
    const noticias = await obtenerNoticias('topics');
    if (noticias.length > 0) {
      const reciente = noticias[0];
      if (ultimaNoticiaId === null) {
        ultimaNoticiaId = reciente.id;
      } else if (reciente.id !== ultimaNoticiaId) {
        ultimaNoticiaId = reciente.id;
        const embed = new EmbedBuilder()
          .setTitle('✦ New FF14 News')
          .setDescription(`**${reciente.title}**\n\n${reciente.description ?? '*No description available.*'}\n\n[Read on Lodestone](${reciente.url})`)
          .setColor(0x9b59b6)
          .setTimestamp()
          .setFooter({ text: 'Starcaller • Auto Announcement' });
        if (reciente.image) embed.setImage(reciente.image);
        canalNews.send({ embeds: [embed] });
      }
    }
  }

  if (canalMaintenance) {
    const mantenimientos = await obtenerMantenimiento();
    if (mantenimientos.length > 0) {
      const reciente = mantenimientos[0];
      if (ultimoMantenimientoId === null) {
        ultimoMantenimientoId = reciente.id;
      } else if (reciente.id !== ultimoMantenimientoId) {
        ultimoMantenimientoId = reciente.id;
        const embed = new EmbedBuilder()
          .setTitle('⚠️ Maintenance Alert')
          .setDescription(
            `**${reciente.title}**\n\n` +
            `${reciente.description ?? '*Check the Lodestone for details.*'}\n\n` +
            `[Full details on Lodestone](${reciente.url})`
          )
          .setColor(0xe74c3c)
          .setTimestamp()
          .setFooter({ text: 'Starcaller • Auto Announcement' });
        canalMaintenance.send({ embeds: [embed] });
      }
    }
  }
}

// ─── Bot listo ───────────────────────────────────────────
client.once('ready', () => {
  console.log(`✦ Starcaller online as ${client.user.tag}`);
  rotarStatus();
  setInterval(rotarStatus,       15 * 60 * 1000);
  setInterval(verificarNoticias, 30 * 60 * 1000);
});

client.login(process.env.DISCORD_TOKEN);