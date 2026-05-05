const axios = require('axios');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; StarcallerBot/1.0; +https://github.com)',
};

const ENDPOINTS = [
  'https://www.reddit.com/user/Kaiyoko_Star/submitted.json',
  'https://www.reddit.com/r/ffxiv/search.json?q=title%3A%22Fashion+Report%22+author%3AKaiyoko_Star&sort=new&restrict_sr=1',
];

async function fetchPosts(url) {
  const { data } = await axios.get(url, {
    params: url.includes('search') ? { limit: 5 } : { limit: 5, sort: 'new' },
    headers: HEADERS,
    timeout: 8000,
  });
  return (data?.data?.children ?? []).map(p => p.data);
}

async function obtenerFashionReport() {
  for (const url of ENDPOINTS) {
    try {
      const posts = await fetchPosts(url);
      const post  = posts.find(p => p.title.toLowerCase().includes('fashion report'));
      if (!post) continue;

      let image = null;
      if (post.url && /\.(jpg|jpeg|png|gif|webp)$/i.test(post.url)) {
        image = post.url;
      } else if (post.preview?.images?.[0]?.source?.url) {
        image = post.preview.images[0].source.url.replace(/&amp;/g, '&');
      }

      const weekMatch = post.title.match(/week\s+(\d+)/i);

      return {
        id:    post.id,
        title: post.title,
        url:   `https://reddit.com${post.permalink}`,
        image,
        week:  weekMatch ? weekMatch[1] : null,
      };
    } catch (err) {
      console.error(`Fashion report fetch failed (${url}):`, err.message);
    }
  }
  return null;
}

module.exports = { obtenerFashionReport };
