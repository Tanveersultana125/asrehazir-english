import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';

/**
 * Single source of truth for Page Sections and News Categories.
 * Used by the admin Add form, the admin Edit modal and the portal homepage,
 * so whatever is picked in admin lands in the same-named block on the portal.
 */

export interface CategoryDoc {
    id: string;
    name: string;
    subCategories: string[];
    order: number;
}

// Fallback categories — matches the navbar exactly.
// Used when Firestore rules are not yet configured or the collection is empty.
export const FALLBACK_CATEGORIES: CategoryDoc[] = [
    { id: 'f1', name: 'World News', subCategories: ['Top Stories', 'Middle East', 'International', 'Diplomacy'], order: 1 },
    { id: 'f2', name: 'National News', subCategories: ['Top Stories', 'South India', 'Politics', 'Governance', 'States'], order: 2 },
    { id: 'f3', name: 'Hyderabad', subCategories: ['Local News', 'Crime', 'Politics', 'Business', 'Events'], order: 3 },
    { id: 'f4', name: 'Telangana', subCategories: ['Local News', 'Politics', 'Development', 'Agriculture'], order: 4 },
    { id: 'f5', name: 'Andhra Pradesh', subCategories: ['Local News', 'Politics', 'Development', 'Business'], order: 5 },
    { id: 'f6', name: 'Photos', subCategories: ['Top Stories', 'Politics', 'Sports', 'Entertainment', 'Events'], order: 6 },
    { id: 'f7', name: 'Videos', subCategories: ['News', 'Events', 'Interviews', 'Viral'], order: 7 },
    { id: 'f8', name: 'Articles & Essays', subCategories: ['Editorial', 'Analysis', 'Opinion', 'Special Reports'], order: 8 },
    { id: 'f9', name: 'Sports & Entertainment', subCategories: ['Cricket', 'Cinema', 'OTT', 'Lifestyle'], order: 9 },
    { id: 'f10', name: 'Crime & Accidents', subCategories: ['Local Crime', 'Investigation', 'Security', 'Accidents'], order: 10 },
];

export const ARTICLES_CATEGORY = 'Articles & Essays';

// South Indian states / regions — only these are offered when "South India" is the Page Section
export const SOUTH_CATEGORIES = [
    'Hyderabad', 'Deccan News', 'Telangana', 'Andhra Pradesh',
    'Karnataka', 'Tamil Nadu', 'Kerala', 'Puducherry',
];

export interface PageSection {
    name: string;
    /** Where the post shows up on the portal (shown as a hint in admin) */
    where: string;
    /** Restrict News Category to these; undefined = all news categories (Articles excluded) */
    categories?: string[];
}

// Names match the block headings on the portal homepage
export const PAGE_SECTIONS: PageSection[] = [
    { name: 'Top Stories', where: 'Homepage hero & "Top Stories" (first block)' },
    { name: 'Breaking News', where: 'Scrolling "Breaking" ticker at the top of every page' },
    { name: 'Latest News', where: 'Homepage "Latest News" list' },
    { name: 'South India', where: 'Homepage "South India" block', categories: SOUTH_CATEGORIES },
    { name: 'Must Watch', where: 'Homepage "Must Watch" video strip', categories: ['Videos'] },
    { name: 'Articles & Essays', where: 'Homepage "Articles & Essays" block (separate from news)', categories: [ARTICLES_CATEGORY] },
];

/** Older posts were saved with "Regional" for the block that the portal titles "South India" */
export const normalizeSection = (section?: string) =>
    section === 'Regional' ? 'South India' : (section || 'Top Stories');

/** News categories allowed for a given Page Section */
export const categoriesForSection = (section: string, all: CategoryDoc[]): CategoryDoc[] => {
    const def = PAGE_SECTIONS.find(s => s.name === section);
    if (def?.categories) {
        const allowed = all.filter(c => def.categories!.includes(c.name));
        return allowed.length ? allowed : all;
    }
    return all.filter(c => c.name !== ARTICLES_CATEGORY);
};

/** Live categories from Firestore merged with the fallback list */
export function useNewsCategories() {
    const [categories, setCategories] = useState<CategoryDoc[]>(FALLBACK_CATEGORIES);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const unsub = onSnapshot(
            query(collection(db, 'categories_english'), orderBy('order', 'asc')),
            (snap) => {
                const dbCats = snap.docs.map(d => ({ id: d.id, ...d.data() })) as CategoryDoc[];
                const merged = [...FALLBACK_CATEGORIES];
                dbCats.forEach(dbCat => {
                    const idx = merged.findIndex(m => m.name === dbCat.name);
                    if (idx > -1) {
                        const subs = Array.from(new Set([...merged[idx].subCategories, ...(dbCat.subCategories || [])]));
                        merged[idx] = { ...dbCat, subCategories: subs };
                    } else {
                        merged.push({ ...dbCat, subCategories: dbCat.subCategories || [] });
                    }
                });
                setCategories(merged.sort((a, b) => a.order - b.order));
                setLoading(false);
            },
            () => {
                // Permission denied or network issue — keep fallback
                setCategories(FALLBACK_CATEGORIES);
                setLoading(false);
            }
        );
        return () => unsub();
    }, []);

    return { categories, loading };
}
