import React, { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Facebook, Link2, Check, Share2, X as XIcon, Star } from 'lucide-react';
import { type LiveUpdate, sortNewestFirst, updateAnchor } from './liveTypes';
import { publicUrl } from '../../lib/siteUrl';

const WhatsAppIcon = ({ size = 16 }: { size?: number }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.877 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.445 0 .081 5.363.079 11.969c0 2.112.551 4.172 1.597 6.01L0 24l6.149-1.613a11.893 11.893 0 005.9 1.554h.005c6.605 0 11.97-5.364 11.972-11.97 0-3.202-1.244-6.216-3.504-8.474z" />
    </svg>
);

const formatClock = (ms: number) =>
    new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });

const formatDay = (ms: number) =>
    new Date(ms).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

const timeAgo = (ms: number, now: number) => {
    const s = Math.max(0, Math.floor((now - ms) / 1000));
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} hr ago`;
    const d = Math.floor(h / 24);
    return `${d} day${d > 1 ? 's' : ''} ago`;
};

interface UpdateShareProps {
    update: LiveUpdate;
    articleTitle: string;
}

const UpdateShare: React.FC<UpdateShareProps> = ({ update, articleTitle }) => {
    const [copied, setCopied] = useState(false);
    const url = publicUrl(`${window.location.pathname}#${updateAnchor(update.id)}`);
    const text = update.title ? `${update.title} | ${articleTitle}` : articleTitle;
    const eUrl = encodeURIComponent(url);
    const eText = encodeURIComponent(text);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = url;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const nativeShare = () => {
        if (navigator.share) navigator.share({ title: text, url }).catch(() => undefined);
    };

    const btn = 'w-8 h-8 rounded-full flex items-center justify-center border border-gray-200 text-gray-500 transition-colors';

    return (
        <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mr-1">Share</span>
            <a href={`https://api.whatsapp.com/send?text=${eText}%20${eUrl}`} target="_blank" rel="noreferrer" title="Share on WhatsApp" className={`${btn} hover:bg-[#25D366] hover:border-[#25D366] hover:text-white`}>
                <WhatsAppIcon size={15} />
            </a>
            <a href={`https://x.com/intent/tweet?text=${eText}&url=${eUrl}`} target="_blank" rel="noreferrer" title="Share on X" className={`${btn} hover:bg-black hover:border-black hover:text-white`}>
                <XIcon size={14} />
            </a>
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${eUrl}`} target="_blank" rel="noreferrer" title="Share on Facebook" className={`${btn} hover:bg-[#1877F2] hover:border-[#1877F2] hover:text-white`}>
                <Facebook size={14} />
            </a>
            <button type="button" onClick={copy} title="Copy link to this update" className={`${btn} ${copied ? 'bg-green-500 border-green-500 text-white' : 'hover:bg-gray-900 hover:border-gray-900 hover:text-white'}`}>
                {copied ? <Check size={14} /> : <Link2 size={14} />}
            </button>
            {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button type="button" onClick={nativeShare} title="Share" className={`${btn} sm:hidden hover:bg-primary hover:border-primary hover:text-white`}>
                    <Share2 size={14} />
                </button>
            )}
            {copied && <span className="text-[11px] font-bold text-green-600">Link copied</span>}
        </div>
    );
};

interface LiveBlogProps {
    articleId: string;
    articleTitle: string;
    isLive: boolean;
}

/** Subscribes to the article in real time and renders its live blog. */
const LiveBlog: React.FC<LiveBlogProps> = ({ articleId, articleTitle, isLive }) => {
    const [updates, setUpdates] = useState<LiveUpdate[]>([]);
    const [ended, setEnded] = useState(false);
    const [live, setLive] = useState(isLive);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'news', articleId), (snap) => {
            const data = snap.data();
            if (!data) return;
            setUpdates(sortNewestFirst((data.liveUpdates as LiveUpdate[]) || []));
            setEnded(!!data.liveEnded);
            setLive(!!(data.showInLive || data.isLive));
            setLoaded(true);
        });
        return () => unsub();
    }, [articleId]);

    // Render only after the first load, so existing updates aren't flagged as "new"
    if (!loaded) return null;
    return <LiveBlogView updates={updates} ended={ended} live={live} articleTitle={articleTitle} />;
};

interface LiveBlogViewProps {
    updates: LiveUpdate[]; // newest first
    ended: boolean;
    live: boolean;
    articleTitle: string;
}

/** The Hindu-style live blog: timestamped updates (newest first), key updates, per-update sharing. */
export const LiveBlogView: React.FC<LiveBlogViewProps> = ({ updates, ended, live, articleTitle }) => {
    const [now, setNow] = useState(Date.now());
    const [highlightId, setHighlightId] = useState<string | null>(null);
    const seenIds = useRef<Set<string> | null>(null);
    const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
    const scrolledToHash = useRef(false);

    // Mark updates that arrive after the page was opened
    useEffect(() => {
        if (seenIds.current) {
            const fresh = updates.filter(u => !seenIds.current!.has(u.id)).map(u => u.id);
            if (fresh.length) {
                setFreshIds(new Set(fresh));
                const t = setTimeout(() => setFreshIds(new Set()), 6000);
                seenIds.current = new Set(updates.map(u => u.id));
                return () => clearTimeout(t);
            }
        }
        seenIds.current = new Set(updates.map(u => u.id));
    }, [updates]);

    // Keep "x min ago" fresh
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 60000);
        return () => clearInterval(t);
    }, []);

    // Deep link: /news/:id#update-xxxx scrolls to and highlights that update
    useEffect(() => {
        if (scrolledToHash.current || updates.length === 0) return;
        const hash = window.location.hash.replace('#', '');
        if (!hash.startsWith('update-')) return;
        const el = document.getElementById(hash);
        if (el) {
            scrolledToHash.current = true;
            setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
            setHighlightId(hash.replace('update-', ''));
            setTimeout(() => setHighlightId(null), 4000);
        }
    }, [updates]);

    if (updates.length === 0 && !live) return null;

    const keyUpdates = updates.filter(u => u.isKey);
    const lastUpdated = updates[0]?.createdAt;
    const showLiveBadge = live && !ended;

    return (
        <section className="mt-12" aria-label="Live updates">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-gray-900 pb-3 mb-6">
                <div className="flex items-center gap-3">
                    {showLiveBadge ? (
                        <span className="inline-flex items-center gap-2 bg-red-600 text-white px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest">
                            <span className="relative flex w-2 h-2">
                                <span className="absolute inline-flex w-full h-full rounded-full bg-white opacity-75 animate-ping"></span>
                                <span className="relative inline-flex w-2 h-2 rounded-full bg-white"></span>
                            </span>
                            Live
                        </span>
                    ) : (
                        <span className="inline-flex items-center bg-gray-200 text-gray-700 px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest">
                            {ended ? 'Live ended' : 'Updates'}
                        </span>
                    )}
                    <h2 className="text-xl md:text-2xl font-black text-gray-900 font-serif">Live Updates</h2>
                </div>
                {lastUpdated && (
                    <p className="text-xs font-bold text-gray-500">
                        {updates.length} update{updates.length !== 1 ? 's' : ''} · Last updated {timeAgo(lastUpdated, now)}
                    </p>
                )}
            </div>

            {/* Key updates */}
            {keyUpdates.length > 0 && (
                <div className="mb-8 bg-amber-50/60 border border-amber-200/70 rounded-2xl p-5">
                    <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-gray-900 mb-3">
                        <Star size={15} className="text-primary" fill="currentColor" /> Key updates
                    </h3>
                    <ul className="space-y-2">
                        {keyUpdates.map(u => (
                            <li key={u.id} className="flex gap-3 text-sm">
                                <span className="shrink-0 font-bold text-primary tabular-nums">{formatClock(u.createdAt)}</span>
                                <a href={`#${updateAnchor(u.id)}`} className="font-semibold text-gray-800 hover:text-primary hover:underline">
                                    {u.title || u.body.slice(0, 110) + (u.body.length > 110 ? '…' : '')}
                                </a>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {updates.length === 0 ? (
                <p className="text-gray-500 font-medium py-8 text-center border border-dashed border-gray-200 rounded-2xl">
                    Live updates will appear here. Stay tuned.
                </p>
            ) : (
                <ol className="relative border-l-2 border-gray-200 ml-2 md:ml-3">
                    {updates.map(u => {
                        const isHighlighted = highlightId === u.id;
                        const isFresh = freshIds.has(u.id);
                        return (
                            <li key={u.id} id={updateAnchor(u.id)} className="relative pl-6 md:pl-8 pb-8 last:pb-0 scroll-mt-28">
                                <span className={`absolute -left-[7px] top-1.5 w-3 h-3 rounded-full ring-4 ring-white ${u.isKey ? 'bg-primary' : 'bg-red-600'}`}></span>
                                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
                                    <time className="text-sm font-black text-red-600 tabular-nums" dateTime={new Date(u.createdAt).toISOString()}>
                                        {formatClock(u.createdAt)} IST
                                    </time>
                                    <span className="text-xs font-semibold text-gray-400">{formatDay(u.createdAt)}</span>
                                    {isFresh && <span className="text-[10px] font-black uppercase tracking-wider bg-red-600 text-white px-2 py-0.5 rounded">New</span>}
                                    {u.isKey && <span className="text-[10px] font-black uppercase tracking-wider text-primary">Key update</span>}
                                </div>
                                <article className={`rounded-2xl border p-5 transition-all duration-700 ${isHighlighted || isFresh ? 'border-primary bg-amber-50/60 shadow-lg' : 'border-gray-100 bg-white shadow-sm'}`}>
                                    {u.title && <h3 className="text-lg md:text-xl font-bold text-gray-900 mb-2 font-serif leading-snug">{u.title}</h3>}
                                    <p className="text-base md:text-[17px] text-gray-700 leading-relaxed whitespace-pre-line">{u.body}</p>
                                    <div className="mt-4 pt-3 border-t border-gray-100">
                                        <UpdateShare update={u} articleTitle={articleTitle} />
                                    </div>
                                </article>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
};

export default LiveBlog;
