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

// WhatsApp silently drops og:images larger than ~300 KB and shows the card late
// when the image is slow. Ask Cloudinary for a small (~60-80 KB) 800x420 JPG with
// a plain centre crop, which it builds far faster than the AI g_auto crop.
// Keep in sync with PREVIEW_TRANSFORM in src/lib/sharePreview.ts (it pre-warms it).
const PREVIEW_TRANSFORM = 'w_800,h_420,c_fill,g_center,q_auto:eco,f_jpg';
const previewImage = (url = '') =>
    /res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url)
        ? url.replace('/image/upload/', `/image/upload/${PREVIEW_TRANSFORM}/`)
        : url;

async function fetchArticle(id) {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/news/${encodeURIComponent(id)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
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

// The app shell only changes on deploy, and a new deploy starts new instances,
// so keep it in memory instead of downloading it on every request.
let shellCache = '';
async function getShell(origin) {
    if (shellCache) return shellCache;
    try {
        const r = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(3000) });
        if (r.ok) {
            const text = await r.text();
            if (text.includes('</head>')) shellCache = text;
            return text;
        }
    } catch {
        /* fall back to a minimal page */
    }
    return '';
}

export default async function handler(req, res) {
    const id = String(req.query.id || '').split('/')[0];
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const origin = `https://${host}`;
    const pageUrl = `${origin}/news/${id}`;

    // Fetch the article and the app shell at the same time, not one after the other.
    const [article, shell] = await Promise.all([
        id ? fetchArticle(id).catch(() => null) : null,
        getShell(origin),
    ]);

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
    ${article?.imageUrl ? '<meta property="og:image:type" content="image/jpeg" />' : ''}
    <meta property="og:image:width" content="800" />
    <meta property="og:image:height" content="420" />
    <meta property="og:image:alt" content="${escapeHtml(title)}" />
    <meta property="og:url" content="${escapeHtml(pageUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />`;

    // Every visitor to /news/:id comes through here (WhatsApp Desktop/Web use a
    // normal browser user-agent), so always serve the real app shell with tags.
    let html = shell;
    if (html && html.includes('</head>')) {
        html = html
            .replace(/<title>[\s\S]*?<\/title>/i, '')
            .replace(/<meta\s+(property="og:[^"]*"|name="(description|twitter:[^"]*)")[^>]*>/gi, '')
            .replace('</head>', `${tags}\n</head>`);
    } else {
        html = `<!doctype html><html lang="en"><head><meta charset="UTF-8" />${tags}</head><body><a href="${escapeHtml(pageUrl)}">${escapeHtml(title)}</a></body></html>`;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // Cache a real card at the edge (served stale while refreshing) so shares are
    // instant; a fallback card (article missing / Firestore slow) only briefly.
    res.setHeader(
        'Cache-Control',
        article?.title
            ? 'public, s-maxage=3600, stale-while-revalidate=86400'
            : 'public, s-maxage=60'
    );
    res.status(200).send(html);
}
