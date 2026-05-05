require('dotenv').config();
const { REST, Routes, ApplicationCommandOptionType } = require('discord.js');

const commands = [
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
      },
    ],
  },
  {
    name: 'weather',
    description: 'Check current Eorzea weather',
    options: [
      {
        name: 'zone',
        description: 'Eorzea zone (e.g. Ul\'dah, Limsa Lominsa)',
        type: ApplicationCommandOptionType.String,
        required: false,
      },
    ],
  },
  {
    name: 'perfil',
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
    description: 'Show the latest FF14 Fashion Report from Kaiyoko Star',
  },
  {
    name: 'help',
    description: 'Show all available commands',
  },
  {
    name: 'setup-roles',
    description: 'Post the spoiler role selection message (Admin only)',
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