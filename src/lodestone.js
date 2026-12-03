// Official FFXIV news, maintenance and server status, via the lodestonenews.com feed
const axios = require('axios');

const BASE_URL = 'https://lodestonenews.com/news';
const REQUEST  = { params: { region: 'na' }, timeout: 10000 };

async function getNews(category = 'topics') {
  try {
    const { data } = await axios.get(`${BASE_URL}/${category}`, REQUEST);
    return data.slice(0, 3);
  } catch (error) {
    console.error(`Error fetching news (${category}):`, error.message);
    return [];
  }
}

async function getMaintenance() {
  try {
    const { data } = await axios.get(`${BASE_URL}/maintenance`, REQUEST);
    return data.slice(0, 3);
  } catch (error) {
    console.error('Error fetching maintenance:', error.message);
    return [];
  }
}

async function getServerStatus() {
  try {
    const { data } = await axios.get(`${BASE_URL}/status`, REQUEST);
    if (!Array.isArray(data) || data.length === 0) return null;
    return data.filter(s => s && typeof s.title === 'string');
  } catch (error) {
    console.error('Error fetching status:', error.message);
    return null;
  }
}

module.exports = { getNews, getMaintenance, getServerStatus };
