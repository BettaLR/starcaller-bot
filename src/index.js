require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, ActivityType } = require('discord.js');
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

// ─── Estado interno ──────────────────────────────────────
let ultimaNoticiaId      = null;
let ultimoMantenimientoId = null;

// ─── Status rotativo del bot ─────────────────────────────
const statusList = [
  { text: 'over Eorzea',         type: ActivityType.Watching  },
  { text: 'the stars align',     type: ActivityType.Watching  },
  { text: '!ayuda',              type: ActivityType.Listening },
  { text: 'Into the Stars FC',   type: ActivityType.Watching  },
  { text: 'Patch 7.x dropping?', type: ActivityType.Watching  },
];

function rotarStatus() {
  const s = statusList[Math.floor(Math.random() * statusList.length)];
  client.user.setActivity(s.text, { type: s.type });
}

// ─── Comandos ────────────────────────────────────────────
client.on('messageCreate', async (msg) => {
  if (msg.author.bot) return;

  // !hora
  if (msg.content.startsWith('!time')) {
    const args = msg.content.split(' ').slice(1);

    if (args.length < 2) {
      return msg.reply('Usage: `!hora 9PM PST` or `!hora 21:00 EST`');
    }

    const [horaStr, zonaStr] = args;
    const zonaOrigen = ZONAS_ORIGEN[zonaStr.toUpperCase()];

    if (!zonaOrigen) {
      return msg.reply(`Zone not recognized. Available: ${Object.keys(ZONAS_ORIGEN).join(', ')}`);
    }

    let dt = DateTime.fromFormat(horaStr.toUpperCase(), 'ha',    { zone: zonaOrigen });
    if (!dt.isValid) dt = DateTime.fromFormat(horaStr.toUpperCase(), 'h:mma', { zone: zonaOrigen });
    if (!dt.isValid) dt = DateTime.fromFormat(horaStr,           'H:mm',  { zone: zonaOrigen });

    if (!dt.isValid) {
      return msg.reply('Could not parse the time. Try: `9PM`, `9:30PM` or `21:00`');
    }

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Time Converter')
      .setDescription(`**${horaStr.toUpperCase()} ${zonaStr.toUpperCase()}** around the world:`)
      .setColor(0x9b59b6)
      .setFooter({ text: 'Starcaller • Into the Stars FC' });

    for (const [nombre, { tz, abbr, bandera }] of Object.entries(zonas)) {
      const convertida = dt.setZone(tz);
      embed.addFields({
        name: `${bandera} ${nombre}`,
        value: `${convertida.toFormat('h:mm a')} **${abbr}**`,
        inline: true
      });
    }

    return msg.reply({ embeds: [embed] });
  }

  // !server
  if (msg.content === '!server') {
    const status = await obtenerStatus();

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Server Status')
      .setColor(status ? 0x2ecc71 : 0xe74c3c)
      .setFooter({ text: 'Starcaller • Into the Stars FC' });

    if (!status || status.length === 0) {
      embed.setDescription('⚠️ Could not retrieve server status at this time.');
    } else {
      for (const s of status) {
        embed.addFields({
          name: s.title,
          value: s.status ?? 'Unknown',
          inline: false
        });
      }
    }

    return msg.reply({ embeds: [embed] });
  }

  // !roll
  if (msg.content.startsWith('!roll')) {
    const args  = msg.content.split(' ');
    const sides = parseInt(args[1]) || 100;
    const result = Math.floor(Math.random() * sides) + 1;

    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Dice Roll')
      .setDescription(`🎲 ${msg.author.username} rolled a **d${sides}**\n\n# ${result}`)
      .setColor(result === sides ? 0xf1c40f : 0x9b59b6)
      .setFooter({ text: result === sides ? '✦ Critical hit! The stars favor you.' : 'Starcaller • Into the Stars FC' });

    return msg.reply({ embeds: [embed] });
  }

  // !weather — clima de Eorzea (aleatorio tematico)
  if (msg.content.startsWith('!weather')) {
    const args  = msg.content.split(' ').slice(1);
    const zona  = args.join(' ') || 'Limsa Lominsa';

    const climas = [
      'Clear Skies', 'Fair Skies', 'Clouds', 'Fog',
      'Wind', 'Gales', 'Rain', 'Showers', 'Thunder',
      'Thunderstorms', 'Dust Storms', 'Heat Waves', 'Snow', 'Blizzards',
      'Gloom', 'Astromagnetic Storm',
    ];

    const clima = climas[Math.floor(Math.random() * climas.length)];

    const iconos = {
      'Clear Skies': '☀️', 'Fair Skies': '🌤️', 'Clouds': '☁️',
      'Fog': '🌫️', 'Wind': '💨', 'Gales': '🌬️',
      'Rain': '🌧️', 'Showers': '🌦️', 'Thunder': '⛈️',
      'Thunderstorms': '🌩️', 'Dust Storms': '🌪️', 'Heat Waves': '🔥',
      'Snow': '❄️', 'Blizzards': '🌨️', 'Gloom': '😶‍🌫️',
      'Astromagnetic Storm': '🌌',
    };

    const embed = new EmbedBuilder()
      .setTitle(`✦ Starcaller — Eorzea Weather`)
      .setDescription(`${iconos[clima] ?? '🌐'} Current weather in **${zona}**:\n\n# ${clima}`)
      .setColor(0x9b59b6)
      .setFooter({ text: 'Starcaller • Into the Stars FC' });

    return msg.reply({ embeds: [embed] });
  }

  // !ayuda
  if (msg.content === '!help') {
    const embed = new EmbedBuilder()
      .setTitle('✦ Starcaller — Commands')
      .setColor(0x9b59b6)
      .setDescription('*Greetings, adventurer. Here is what I can do for you:*')
      .addFields(
        { name: '!time [time] [zone]', value: 'Convert a time across multiple zones.\nEx: `!time 9PM PST`',         inline: false },
        { name: '!server',             value: 'Check current FF14 server status.',                                   inline: false },
        { name: '!roll [sides]',       value: 'Roll a dice. Default d100.\nEx: `!roll 20`',                         inline: false },
        { name: '!weather [zone]',     value: 'Check Eorzea weather.\nEx: `!weather Ul\'dah`',                      inline: false },
        { name: '!help',               value: 'Show this menu.',                                                     inline: false },
      )
      .setFooter({ text: 'News and maintenance alerts are posted automatically • Starcaller' });

    return msg.reply({ embeds: [embed] });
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

  // Noticias generales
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

  // Mantenimiento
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
  setInterval(rotarStatus,        15 * 60 * 1000); // cambia status cada 15 min
  setInterval(verificarNoticias,  30 * 60 * 1000); // revisa noticias cada 30 min
});

client.login(process.env.DISCORD_TOKEN);

// ─── Setup mensaje de roles ──────────────────────────────
client.on('messageCreate', async (msg) => {
  if (msg.author.bot) return;
  if (msg.content !== '!setup-roles') return;
  if (!msg.member.permissions.has('Administrator')) {
    return msg.reply('You need Administrator permissions to run this command.');
  }

  const canal = client.channels.cache.get(process.env.CHANNEL_ROLES);
  if (!canal) return msg.reply('Could not find the #roles channel. Check your CHANNEL_ROLES in .env');

  const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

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
  msg.reply('✦ Role selection message posted in #roles!');
});

// ─── Manejo de botones de roles ──────────────────────────
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isButton()) return;
  if (!interaction.customId.startsWith('role_')) return;

  const roleName = interaction.customId.replace('role_', '');
  const role = interaction.guild.roles.cache.find(r => r.name === roleName);

  if (!role) {
    return interaction.reply({
      content: `⚠️ Role **${roleName}** not found. Please contact an admin.`,
      ephemeral: true
    });
  }

  const member = interaction.member;

  if (member.roles.cache.has(role.id)) {
    await member.roles.remove(role);
    return interaction.reply({
      content: `✦ Removed the **${roleName}** role.`,
      ephemeral: true
    });
  } else {
    await member.roles.add(role);
    return interaction.reply({
      content: `✦ You now have the **${roleName}** role! Beware of spoilers ahead.`,
      ephemeral: true
    });
  }
});