const WEATHER_ICONS = {
  'Clear Skies':        '☀️',
  'Fair Skies':         '🌤️',
  'Clouds':             '☁️',
  'Fog':                '🌫️',
  'Wind':               '💨',
  'Gales':              '🌬️',
  'Rain':               '🌧️',
  'Showers':            '🌦️',
  'Thunder':            '⛈️',
  'Thunderstorms':      '🌩️',
  'Dust Storms':        '🌪️',
  'Heat Waves':         '🔥',
  'Snow':               '❄️',
  'Blizzards':          '🌨️',
  'Gloom':              '😶‍🌫️',
  'Astromagnetic Storm':'🌌',
};

// Weather tables: each entry is { rate (exclusive upper bound 0-100), weather }
const WEATHER_TABLES = {
  // ── A Realm Reborn ──────────────────────────────────────
  'Limsa Lominsa': [
    { rate: 20,  weather: 'Clear Skies' },
    { rate: 50,  weather: 'Fair Skies'  },
    { rate: 70,  weather: 'Clouds'      },
    { rate: 80,  weather: 'Fog'         },
    { rate: 90,  weather: 'Rain'        },
    { rate: 100, weather: 'Showers'     },
  ],
  "Ul'dah": [
    { rate: 40,  weather: 'Clear Skies' },
    { rate: 60,  weather: 'Fair Skies'  },
    { rate: 85,  weather: 'Clouds'      },
    { rate: 95,  weather: 'Fog'         },
    { rate: 100, weather: 'Rain'        },
  ],
  'Gridania': [
    { rate: 30,  weather: 'Clear Skies' },
    { rate: 60,  weather: 'Fair Skies'  },
    { rate: 70,  weather: 'Rain'        },
    { rate: 80,  weather: 'Fog'         },
    { rate: 90,  weather: 'Clouds'      },
    { rate: 100, weather: 'Thunder'     },
  ],
  'Mor Dhona': [
    { rate: 15,  weather: 'Clouds'      },
    { rate: 30,  weather: 'Fog'         },
    { rate: 60,  weather: 'Gloom'       },
    { rate: 75,  weather: 'Rain'        },
    { rate: 90,  weather: 'Showers'     },
    { rate: 100, weather: 'Thunder'     },
  ],
  // ── Heavensward ─────────────────────────────────────────
  'Foundation': [
    { rate: 60,  weather: 'Clouds'      },
    { rate: 75,  weather: 'Fog'         },
    { rate: 85,  weather: 'Snow'        },
    { rate: 92,  weather: 'Blizzards'   },
    { rate: 100, weather: 'Thunder'     },
  ],
  'Idyllshire': [
    { rate: 10,  weather: 'Clear Skies' },
    { rate: 30,  weather: 'Clouds'      },
    { rate: 60,  weather: 'Fog'         },
    { rate: 75,  weather: 'Rain'        },
    { rate: 90,  weather: 'Showers'     },
    { rate: 100, weather: 'Thunder'     },
  ],
  // ── Stormblood ──────────────────────────────────────────
  'Kugane': [
    { rate: 10,  weather: 'Rain'        },
    { rate: 20,  weather: 'Fog'         },
    { rate: 40,  weather: 'Clouds'      },
    { rate: 80,  weather: 'Fair Skies'  },
    { rate: 100, weather: 'Clear Skies' },
  ],
  // ── Shadowbringers ──────────────────────────────────────
  'The Crystarium': [
    { rate: 20,  weather: 'Clear Skies' },
    { rate: 60,  weather: 'Fair Skies'  },
    { rate: 75,  weather: 'Clouds'      },
    { rate: 85,  weather: 'Fog'         },
    { rate: 95,  weather: 'Rain'        },
    { rate: 100, weather: 'Showers'     },
  ],
  'Eulmore': [
    { rate: 30,  weather: 'Clear Skies' },
    { rate: 60,  weather: 'Fair Skies'  },
    { rate: 75,  weather: 'Clouds'      },
    { rate: 85,  weather: 'Fog'         },
    { rate: 95,  weather: 'Gloom'       },
    { rate: 100, weather: 'Rain'        },
  ],
  // ── Endwalker ───────────────────────────────────────────
  'Old Sharlayan': [
    { rate: 20,  weather: 'Clear Skies' },
    { rate: 50,  weather: 'Fair Skies'  },
    { rate: 70,  weather: 'Clouds'      },
    { rate: 80,  weather: 'Fog'         },
    { rate: 90,  weather: 'Rain'        },
    { rate: 100, weather: 'Snow'        },
  ],
  'Labyrinthos': [
    { rate: 15,  weather: 'Clear Skies' },
    { rate: 60,  weather: 'Fair Skies'  },
    { rate: 80,  weather: 'Clouds'      },
    { rate: 90,  weather: 'Fog'         },
    { rate: 100, weather: 'Rain'        },
  ],
  // ── Dawntrail ───────────────────────────────────────────
  'Tuliyollal': [
    { rate: 20,  weather: 'Clear Skies' },
    { rate: 50,  weather: 'Fair Skies'  },
    { rate: 70,  weather: 'Clouds'      },
    { rate: 80,  weather: 'Fog'         },
    { rate: 90,  weather: 'Rain'        },
    { rate: 100, weather: 'Showers'     },
  ],
};

const ALIASES = {
  'limsa':            'Limsa Lominsa',
  'limsa lominsa':    'Limsa Lominsa',
  "ul'dah":           "Ul'dah",
  'uldah':            "Ul'dah",
  'ul dah':           "Ul'dah",
  'gridania':         'Gridania',
  'mor dhona':        'Mor Dhona',
  'mordhona':         'Mor Dhona',
  'foundation':       'Foundation',
  'ishgard':          'Foundation',
  'idyllshire':       'Idyllshire',
  'kugane':           'Kugane',
  'crystarium':       'The Crystarium',
  'the crystarium':   'The Crystarium',
  'eulmore':          'Eulmore',
  'old sharlayan':    'Old Sharlayan',
  'sharlayan':        'Old Sharlayan',
  'labyrinthos':      'Labyrinthos',
  'tuliyollal':       'Tuliyollal',
};

// Eorzea weather seed algorithm — deterministic, changes every 1400 real seconds (8 Eorzea hours)
function getTarget(date = new Date()) {
  const unix = Math.floor(date.getTime() / 1000);
  const bell = Math.floor(unix / 175);
  const inc  = (bell + 8 - (bell % 8)) % 24;
  const days = Math.floor(unix / 4200);
  const base = days * 100 + inc;
  const s1   = ((base << 11) ^ base) >>> 0;
  const s2   = ((s1   >>> 8) ^ s1)   >>> 0;
  return s2 % 100;
}

function msUntilNext(date = new Date()) {
  const unix = Math.floor(date.getTime() / 1000);
  return (1400 - (unix % 1400)) * 1000;
}

function getWeather(zoneName, date = new Date()) {
  const normalized = zoneName.toLowerCase().trim();
  const key =
    ALIASES[normalized] ??
    Object.keys(WEATHER_TABLES).find(k => k.toLowerCase() === normalized) ??
    null;

  if (!key) return null;

  const target  = getTarget(date);
  const table   = WEATHER_TABLES[key];
  const entry   = table.find(e => target < e.rate) ?? table[table.length - 1];
  const minutes = Math.ceil(msUntilNext(date) / 60000);

  return {
    zone:             key,
    weather:          entry.weather,
    icon:             WEATHER_ICONS[entry.weather] ?? '🌀',
    minutesUntilNext: minutes,
  };
}

const KNOWN_ZONES = Object.keys(WEATHER_TABLES);

module.exports = { getWeather, KNOWN_ZONES };
