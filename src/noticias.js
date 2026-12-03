const axios = require('axios');

const BASE_URL = 'https://lodestonenews.com/news';

async function obtenerNoticias(categoria = 'topics') {
  try {
    const { data } = await axios.get(`${BASE_URL}/${categoria}`, {
      params: { region: 'na' },
      timeout: 10000,
    });
    return data.slice(0, 3);
  } catch (error) {
    console.error('Error fetching news:', error.message);
    return [];
  }
}

async function obtenerMantenimiento() {
  try {
    const { data } = await axios.get(`${BASE_URL}/maintenance`, {
      params: { region: 'na' },
      timeout: 10000,
    });
    return data.slice(0, 3);
  } catch (error) {
    console.error('Error fetching maintenance:', error.message);
    return [];
  }
}

async function obtenerStatus() {
  try {
    const { data } = await axios.get(`${BASE_URL}/status`, {
      params: { region: 'na' },
      timeout: 10000,
    });
    if (!Array.isArray(data) || data.length === 0) return null;
    return data.filter(s => s && typeof s.title === 'string');
  } catch (error) {
    console.error('Error fetching status:', error.message);
    return null;
  }
}

module.exports = { obtenerNoticias, obtenerMantenimiento, obtenerStatus };