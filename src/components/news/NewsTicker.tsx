
import React, { useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';

interface NewsItem {
    id: string;
    title: string;
    section?: string;
}

// The ticker carries its own layout rules (inline + scoped <style>) so global
// width caps like `* { max-width: 100% }` can never squash headlines onto each other.
const TICKER_CSS = `
@keyframes ah-ticker-scroll {
  from { transform: translate3d(0, 0, 0); }
  to   { transform: translate3d(-50%, 0, 0); }
}
.ah-ticker-track {
  display: flex !important;
  flex-wrap: nowrap !important;
  width: max-content !important;
  max-width: none !important;
  animation: ah-ticker-scroll var(--ah-ticker-duration, 80s) linear infinite;
  will-change: transform;
}
.ah-ticker-track * {
  max-width: none !important;
  flex-shrink: 0 !important;
  white-space: nowrap !important;
  overflow-wrap: normal !important;
  word-wrap: normal !important;
}
.ah-ticker-viewport:hover .ah-ticker-track { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .ah-ticker-track { animation-duration: 240s; }
}
`;

export const NewsTicker: React.FC = () => {
    const [posts, setPosts] = useState<NewsItem[]>([]);

    useEffect(() => {
        const q = query(
            collection(db, 'news'),
            orderBy('createdAt', 'desc'),
            limit(20)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetchedPosts = snapshot.docs
                .map(doc => ({
                    id: doc.id,
                    title: String(doc.data().title || '').trim(),
                    section: doc.data().section
                } as NewsItem))
                .filter(p => p.title);
            // Posts marked "Breaking News" in admin come first
            const breaking = fetchedPosts.filter(p => p.section === 'Breaking News');
            const others = fetchedPosts.filter(p => p.section !== 'Breaking News');
            setPosts([...breaking, ...others].slice(0, 10));
        });

        return () => unsubscribe();
    }, []);

    const displayPosts = posts.length > 0 ? posts : [
        { id: '1', title: 'Welcome to Asre Hazir English Portal' },
        { id: '2', title: 'Check back for the latest news and updates' }
    ];

    // Each half of the loop must be wider than the screen, so repeat short lists
    const baseChars = displayPosts.reduce((n, p) => n + p.title.length, 0) || 1;
    const repeat = Math.max(1, Math.ceil(400 / baseChars));
    const loopPosts = Array.from({ length: repeat }, (_, r) =>
        displayPosts.map(p => ({ ...p, key: `${r}-${p.id}` }))
    ).flat();

    // Keep a steady reading speed however many / long the headlines are (~70px per second)
    const totalChars = baseChars * repeat;
    const duration = Math.max(30, Math.round((totalChars * 7.5 + loopPosts.length * 46) / 70));

    const renderGroup = (copy: number) => (
        <div
            key={copy}
            aria-hidden={copy > 0}
            style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}
        >
            {loopPosts.map((post) => (
                <div key={`${copy}-${post.key}`} style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                    <Link
                        to={`/news/${post.id}`}
                        tabIndex={copy > 0 ? -1 : undefined}
                        className="text-[13px] font-semibold text-gray-800 hover:text-primary transition-colors"
                        style={{ whiteSpace: 'nowrap', flexShrink: 0, padding: '0 20px' }}
                    >
                        {post.title}
                    </Link>
                    <span
                        aria-hidden="true"
                        className="bg-primary"
                        style={{ width: 6, height: 6, borderRadius: 9999, flexShrink: 0, opacity: 0.8 }}
                    />
                </div>
            ))}
        </div>
    );

    return (
        <div className="w-full bg-white border-b border-gray-100 overflow-hidden flex items-stretch h-10 relative z-50">
            <style>{TICKER_CSS}</style>

            {/* BREAKING Label */}
            <div className="flex-shrink-0 bg-primary text-white px-4 flex items-center gap-2 z-10 shadow-lg">
                <Zap size={14} fill="currentColor" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em] whitespace-nowrap">
                    Breaking
                </span>
            </div>

            {/* Scrolling Track */}
            <div
                className="ah-ticker-viewport flex-1 overflow-hidden relative flex items-center"
                style={{
                    minWidth: 0,
                    WebkitMaskImage: 'linear-gradient(to right, transparent 0, #000 24px, #000 calc(100% - 24px), transparent 100%)',
                    maskImage: 'linear-gradient(to right, transparent 0, #000 24px, #000 calc(100% - 24px), transparent 100%)'
                }}
            >
                <div
                    className="ah-ticker-track"
                    style={{ ['--ah-ticker-duration' as string]: `${duration}s` } as React.CSSProperties}
                >
                    {renderGroup(0)}
                    {renderGroup(1)}
                </div>
            </div>
        </div>
    );
};
