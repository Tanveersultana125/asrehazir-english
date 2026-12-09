// A single entry in an article's live blog. Stored as an array field
// (`liveUpdates`) on the news document, so the existing `news` security
// rules (public read, admin write) already cover it.
export interface LiveUpdate {
    id: string;
    title?: string;
    body: string;
    createdAt: number; // epoch ms (serverTimestamp() is not allowed inside arrays)
    editedAt?: number;
    isKey?: boolean; // shown in the "Key updates" summary
}

export const sortNewestFirst = (updates: LiveUpdate[] = []) =>
    [...updates].sort((a, b) => b.createdAt - a.createdAt);

export const updateAnchor = (id: string) => `update-${id}`;

export const newUpdateId = () =>
    (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
