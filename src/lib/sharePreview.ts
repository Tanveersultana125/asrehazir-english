import { SITE_URL } from './siteUrl';

// Must match previewImage() in api/news-preview.js, so the image we warm here is
// the exact one WhatsApp asks for.
const PREVIEW_TRANSFORM = 'w_800,h_420,c_fill,g_center,q_auto:eco,f_jpg';

export const previewImage = (url = '') =>
    /res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url)
        ? url.replace('/image/upload/', `/image/upload/${PREVIEW_TRANSFORM}/`)
        : url;

const warmed = new Set<string>();

// Cloudinary builds a resized image the first time it is requested, and the
// preview function may be asleep. Doing both now means that when the link is
// shared, WhatsApp gets the card and image straight away instead of waiting.
export const warmSharePreview = (id?: string, imageUrl?: string) => {
    if (!id || warmed.has(id)) return;
    warmed.add(id);
    try {
        if (imageUrl) {
            const img = new Image();
            img.src = previewImage(imageUrl);
        }
        fetch(`${SITE_URL}/news/${encodeURIComponent(id)}`, { mode: 'no-cors' }).catch(() => {});
    } catch {
        /* warming is best-effort */
    }
};
