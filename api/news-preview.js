// Serves /news/:id to link-preview crawlers (WhatsApp, Facebook, X, Telegram…)
// with Open Graph tags filled from the article, so shared links show a card.
// All requests come here, not only known crawler user-agents, because WhatsApp
// Desktop/Web fetch previews with an ordinary browser user-agent.

const PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'asre-hazirenglish';
const SITE_NAME = 'Asre Hazir';

const escapeHtml = (s = '') =>
    String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

const stripHtml = (s = '') =>
    String(s)
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();

// WhatsApp silently drops og:images larger than ~300 KB, and uploads are often
// 1 MB+ PNGs. Ask Cloudinary for a 1200x630 compressed JPG instead.
const previewImage = (url = '') =>
    /res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url)
        ? url.replace('/image/upload/', '/image/upload/w_1200,h_630,c_fill,g_auto,q_auto:good,f_jpg/')
        : url;

async function fetchArticle(id) {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/news/${encodeURIComponent(id)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const doc = await res.json();
    const f = doc.fields || {};
    const str = (k) => (f[k] && f[k].stringValue) || '';
    return {
        title: str('title'),
        subHeadline: str('subHeadline'),
        content: str('content'),
        imageUrl: str('imageUrl'),
    };
}

export default async function handler(req, res) {
    const id = String(req.query.id || '').split('/')[0];
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const origin = `https://${host}`;
    const pageUrl = `${origin}/news/${id}`;

    let article = null;
    try {
        if (id) article = await fetchArticle(id);
    } catch {
        article = null;
    }

    const title = article?.title || `${SITE_NAME} - English News`;
    const description =
        (article?.subHeadline || stripHtml(article?.content)).slice(0, 200) ||
        'Latest news from Asre Hazir';
    const image = previewImage(article?.imageUrl) || `${origin}/logo.png`;

    const tags = `
    <title>${escapeHtml(title)} - ${SITE_NAME}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(pageUrl)}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(title)}" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />`;

    // Serve the real app shell with the tags injected, so anything routed here
    // still gets a working page.
    let html = '';
    try {
        const shell = await fetch(`${origin}/index.html`);
        if (shell.ok) html = await shell.text();
    } catch {
        html = '';
    }

    if (html && html.includes('</head>')) {
        html = html
            .replace(/<title>[\s\S]*?<\/title>/i, '')
            .replace(/<meta\s+(property="og:[^"]*"|name="(description|twitter:[^"]*)")[^>]*>/gi, '')
            .replace('</head>', `${tags}\n</head>`);
    } else {
        html = `<!doctype html><html lang="en"><head><meta charset="UTF-8" />${tags}</head><body><a href="${escapeHtml(pageUrl)}">${escapeHtml(title)}</a></body></html>`;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');
    res.status(200).send(html);
}
