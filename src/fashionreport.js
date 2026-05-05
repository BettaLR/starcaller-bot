const axios = require('axios');

const REDDIT_RSS = 'https://www.reddit.com/user/Kaiyoko_Star/submitted.rss';
const RSS2JSON   = 'https://api.rss2json.com/v1/api.json';

async function obtenerFashionReport() {
  try {
    const { data } = await axios.get(RSS2JSON, {
      params: { rss_url: REDDIT_RSS, count: 10 },
      timeout: 8000,
    });

    if (data.status !== 'ok') {
      console.error('rss2json error:', data.message);
      return null;
    }

    const post = (data.items ?? []).find(
      item => item.title.toLowerCase().includes('fashion report')
    );

    if (!post) return null;

    const image = post.enclosure?.link
      || (post.thumbnail?.startsWith('http') ? post.thumbnail : null)
      || null;

    const weekMatch = post.title.match(/week\s+(\d+)/i);

    return {
      id:    post.guid ?? post.link,
      title: post.title,
      url:   post.link,
      image,
      week:  weekMatch ? weekMatch[1] : null,
    };
  } catch (err) {
    console.error('Fashion report fetch error:', err.message);
    return null;
  }
}

module.exports = { obtenerFashionReport };
