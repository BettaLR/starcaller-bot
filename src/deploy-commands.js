require('dotenv').config();
const { REST, Routes, ApplicationCommandOptionType, ChannelType } = require('discord.js');

const CHANNEL_TYPES = [
  { name: 'News',             value: 'news' },
  { name: 'Maintenance',      value: 'maintenance' },
  { name: 'Updates',          value: 'updates' },
  { name: 'Notices',          value: 'notices' },
  { name: 'Fashion Report',   value: 'fashion' },
  { name: 'Bot commands',     value: 'bot' },
  { name: 'Spoiler roles',    value: 'roles' },
  { name: 'Welcome messages', value: 'welcome' },
];

const commands = [
  {
    name: 'config',
    description: 'Configure which channels Starcaller uses (Manage Server only)',
    default_member_permissions: '32', // Manage Server
    dm_permission: false,
    options: [
      {
        name: 'channel',
        description: 'Set the channel for a feature',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: 'type', description: 'What to configure', type: ApplicationCommandOptionType.String, required: true, choices: CHANNEL_TYPES },
          { name: 'channel', description: 'Channel to use', type: ApplicationCommandOptionType.Channel, required: true, channel_types: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
        ],
      },
      {
        name: 'clear',
        description: 'Reset a feature to its default channel',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: 'type', description: 'What to reset', type: ApplicationCommandOptionType.String, required: true, choices: CHANNEL_TYPES },
        ],
      },
      {
        name: 'view',
        description: 'Show the current channel configuration',
        type: ApplicationCommandOptionType.Subcommand,
      },
    ],
  },
  {
    name: 'time',
    description: 'Convert a time across multiple timezones',
    options: [
      {
        name: 'time',
        description: 'Time to convert (e.g. 9PM, 21:00)',
        type: ApplicationCommandOptionType.String,
        required: true,
      },
      {
        name: 'zone',
        description: 'Origin timezone (PST, MST, CST, EST, GMT, CET)',
        type: ApplicationCommandOptionType.String,
        required: true,
        choices: [
          { name: 'PST — Pacific',  value: 'PST' },
          { name: 'MST — Mountain', value: 'MST' },
          { name: 'CST — Central',  value: 'CST' },
          { name: 'EST — Eastern',  value: 'EST' },
          { name: 'GMT — London',   value: 'GMT' },
          { name: 'CET — Spain',    value: 'CET' },
        ],
      },
    ],
  },
  {
    name: 'server',
    description: 'Check current FF14 server status',
  },
  {
    name: 'roll',
    description: 'Roll a dice',
    options: [
      {
        name: 'sides',
        description: 'Number of sides (default: 100)',
        type: ApplicationCommandOptionType.Integer,
        required: false,
        min_value: 2,
        max_value: 1000,
      },
    ],
  },
  {
    name: 'profile',
    description: 'Look up an FF14 character profile from the Lodestone',
    options: [
      {
        name: 'name',
        description: 'Character name (e.g. Zenos yae Galvus)',
        type: ApplicationCommandOptionType.String,
        required: true,
      },
      {
        name: 'server',
        description: 'Character server (e.g. Balmung, Midgardsormr) — required if multiple results',
        type: ApplicationCommandOptionType.String,
        required: false,
      },
    ],
  },
  {
    name: 'fashionreport',
    description: "Show this week's Fashion Report (hints, easy 100, dyes)",
  },
  {
    name: 'help',
    description: 'Show all available commands',
  },
  {
    name: 'setup-roles',
    description: 'Post the spoiler role selection message (Admin only)',
    default_member_permissions: '8', // Administrator — hides the command from everyone else
    dm_permission: false,
  },
];

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('Registering slash commands...');
    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID),
      { body: commands }
    );
    console.log('✦ Slash commands registered successfully!');
  } catch (error) {
    console.error(error);
  }
})();