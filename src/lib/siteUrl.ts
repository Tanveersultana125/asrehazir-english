// Shared links must always point at the live site: a localhost or preview URL
// can't be opened by WhatsApp/Facebook, so the preview card would show no image.
export const SITE_URL = 'https://www.asrehazir.com';

export const publicUrl = (path: string = window.location.pathname + window.location.search + window.location.hash) =>
    `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
