const axios = require('axios');

const REDDIT_URL = 'https://www.reddit.com/user/Kaiyoko_Star/submitted.json';

async function obtenerFashionReport() {
  try {
    const { data } = await axios.get(REDDIT_URL, {
      params: { limit: 5, sort: 'new' },
      headers: { 'User-Agent': 'StarcallerBot/1.0 (Discord bot for FFXIV FC Into the Stars)' },
    });

    const posts = data?.data?.children ?? [];
    const post = posts
      .map(p => p.data)
      .find(p => p.title.toLowerCase().includes('fashion report'));

    if (!post) return null;

    // Prefer direct image URL; fall back to Reddit preview (HTML-decoded)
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
    console.error('Error fetching fashion report:', err.message);
    return null;
  }
}

module.exports = { obtenerFashionReport };
