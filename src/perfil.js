const axios = require('axios');

const API = 'https://xivapi.com';

const RAZAS = {
  1: 'Hyur', 2: 'Elezen', 3: 'Lalafell', 4: "Miqo'te",
  5: 'Roegadyn', 6: 'Au Ra', 7: 'Hrothgar', 8: 'Viera',
};

async function buscarPersonaje(nombre, servidor) {
  try {
    const params = { name: nombre };
    if (servidor) params.server = servidor.charAt(0).toUpperCase() + servidor.slice(1).toLowerCase();

    const { data } = await axios.get(`${API}/character/search`, { params });
    const resultados = data?.Results ?? [];

    if (resultados.length === 0) return { error: 'not_found' };

    if (resultados.length > 1 && !servidor) {
      return {
        error: 'multiple',
        resultados: resultados.slice(0, 5).map(r => `${r.Name} — ${r.Server}`),
      };
    }

    return { id: resultados[0].ID, server: resultados[0].Server };
  } catch (err) {
    console.error('Error searching character:', err.message);
    return { error: 'api_error' };
  }
}

async function obtenerPerfil(id) {
  try {
    const { data } = await axios.get(`${API}/character/${id}`);
    const c = data?.Character;
    if (!c) return null;

    const acj = c.ActiveClassJob;
    const jobNombre = acj?.Job?.Abbreviation ?? acj?.Class?.Abbreviation ?? null;
    const jobNivel  = acj?.Level ?? null;

    return {
      id:       c.ID,
      nombre:   c.Name,
      servidor: c.Server,
      dc:       c.DC ?? null,
      raza:     RAZAS[c.Race] ?? 'Unknown',
      avatar:   c.Avatar ?? null,
      titulo:   c.Title?.Name ?? null,
      job:      jobNombre,
      jobNivel,
      fcId:     c.FreeCompanyId   ?? null,
      fcNombre: c.FreeCompanyName ?? null,
    };
  } catch (err) {
    console.error('Error fetching profile:', err.message);
    return null;
  }
}

async function obtenerRangoFC(fcId, charId) {
  try {
    const { data } = await axios.get(`${API}/freecompany/${fcId}/members`);
    const miembros = data?.FreeCompanyMembers ?? [];
    const miembro  = miembros.find(m => m.ID === charId);
    return miembro?.Rank ?? null;
  } catch (err) {
    console.error('Error fetching FC rank:', err.message);
    return null;
  }
}

module.exports = { buscarPersonaje, obtenerPerfil, obtenerRangoFC };
