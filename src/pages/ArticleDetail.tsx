import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db } from '../lib/firebase';
import { doc, getDoc, collection, query, where, limit, getDocs, onSnapshot } from 'firebase/firestore';
import { Calendar, Share2, Facebook, Twitter, Link2, ArrowLeft, Clock, Bookmark, BookmarkCheck } from 'lucide-react';
import type { NewsArticle } from '../hooks/useNews';
import Toast from '../components/ui/Toast';
import { useAuth } from '../context/AuthContext';
import { saveNewsArticle, unsaveNewsArticle, isNewsSaved } from '../lib/savedNews';
import DOMPurify from 'dompurify';
import LiveBlog from '../components/live/LiveBlog';
import SocialShare from '../components/SocialShare';
import { useMetaTags } from '../hooks/useMetaTags';
import { AdBlock } from '../components/home/AdBlock';
import { publicUrl } from '../lib/siteUrl';
import { warmSharePreview } from '../lib/sharePreview';

const getCategoryPath = (category: string) => {
    const cat = category.toLowerCase();
    if (cat.includes('world') || cat.includes('international')) return '/world';
    if (cat.includes('national') || cat.includes('india')) return '/national';
    if (cat.includes('deccan') || cat.includes('hyderabad') || cat.includes('telangana')) return '/deccan';
    if (cat.includes('essays') || cat.includes('article') || cat.includes('business')) return '/articles-essays';
    if (cat.includes('sports') || cat.includes('entertainment')) return '/sports-entertainment';
    if (cat.includes('crime') || cat.includes('accident')) return '/crime-accidents';
    return '/';
};

// Helper to render content with ads between paragraphs
const renderContentWithAds = (content: string, fontClass: string, postAdImageUrl?: string, postAdLink?: string) => {
    if (!content) return null;

    // Pasted text often joins every word with non-breaking spaces (&nbsp;), which turns a
    // whole paragraph into one "word" that the browser can only cut mid-word. Use normal spaces.
    const sanitized = DOMPurify.sanitize(content).replace(/&nbsp;| /g, ' ');
    // Split into top-level blocks (paragraphs with any attributes, headings, lists, ...)
    // using the browser's parser, so no markup is lost or shown as text.
    const doc = new DOMParser().parseFromString(sanitized, 'text/html');
    // Text pasted from Word / websites carries its own layout (left alignment, indents, margins,
    // font sizes) that makes lines uneven. Drop those so every article uses the same clean layout;
    // colours, bold, italics and the editor's center/right alignment are kept.
    const layoutProps = ['text-align', 'text-indent', 'margin', 'margin-left', 'margin-right', 'margin-top',
        'margin-bottom', 'padding', 'padding-left', 'padding-right', 'line-height', 'font-size', 'font-family',
        'letter-spacing', 'word-spacing', 'white-space', 'width', 'max-width'];
    doc.body.querySelectorAll<HTMLElement>('[style]').forEach(el => {
        layoutProps.forEach(p => el.style.removeProperty(p));
        if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
    });
    doc.body.querySelectorAll('.ql-align-left, .ql-align-justify').forEach(el => {
        el.classList.remove('ql-align-left', 'ql-align-justify');
    });
    const escapeText = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const paragraphs = Array.from(doc.body.childNodes)
        .map(node => {
            if (node.nodeType === Node.ELEMENT_NODE) {
                const el = node as Element;
                // Inline elements and <br> at the top level become their own paragraph
                if (el.tagName === 'BR') return '';
                const isBlock = /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|FIGURE|IMG|IFRAME|TABLE|PRE|HR|VIDEO)$/.test(el.tagName);
                return isBlock ? el.outerHTML : `<p>${el.outerHTML}</p>`;
            }
            const text = (node.textContent || '').trim();
            return text ? `<p>${escapeText(text)}</p>` : '';
        })
        // Skip empty paragraphs (<p><br></p>) that only add uneven gaps
        .filter(html => html && !/^<p[^>]*>(\s|<br\s*\/?>)*<\/p>$/i.test(html));

    if (paragraphs.length === 0) {
        return <div className={`article-content text-gray-800 leading-relaxed mb-6 text-base md:text-xl ${fontClass}`} dangerouslySetInnerHTML={{ __html: sanitized }} />;
    }

    // Determine where to split (after 2 paragraphs if possible, else after 1)
    const splitIndex = paragraphs.length >= 3 ? 2 : 1;
    const firstPart = paragraphs.slice(0, splitIndex).join('');
    const secondPart = paragraphs.slice(splitIndex).join('');

    return (
        <div className={`article-content text-gray-800 leading-relaxed mb-6 text-base md:text-xl ${fontClass}`}>
            <div dangerouslySetInnerHTML={{ __html: firstPart }} />
            <div className="my-10">
                {postAdImageUrl ? (
                    <AdBlock
                        placement="custom"
                        customImage={postAdImageUrl}
                        customLink={postAdLink}
                        className="!my-0"
                        label="Featured Partner"
                    />
                ) : (
                    <AdBlock placement="between_news" className="!my-0" label="In-Article Ad" />
                )}
            </div>
            {secondPart && <div dangerouslySetInnerHTML={{ __html: secondPart }} />}
        </div>
    );
};

const ArticleDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const { user } = useAuth();
    const [article, setArticle] = useState<NewsArticle | null>(null);
    const [relatedNews, setRelatedNews] = useState<NewsArticle[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const [isSaved, setIsSaved] = useState(false);
    const [saving, setSaving] = useState(false);
    const [livePageEnabled, setLivePageEnabled] = useState(true);

    useEffect(() => {
        const unsubscribe = onSnapshot(doc(db, 'settings', 'live_config'), (snap) => {
            if (snap.exists()) {
                setLivePageEnabled(snap.data().livePageEnabled ?? true);
            }
        });
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        const fetchArticle = async () => {
            if (!id) return;
            setLoading(true);
            try {
                const docRef = doc(db, 'news', id);
                const docSnap = await getDoc(docRef);

                if (docSnap.exists()) {
                    const data = docSnap.data();
                    const fetchedArticle = {
                        id: docSnap.id,
                        ...data
                    } as NewsArticle;
                    setArticle(fetchedArticle);
                    warmSharePreview(docSnap.id, (data as any).imageUrl);

                    // Fetch related news from same category
                    const relatedQuery = query(
                        collection(db, 'news'),
                        where('category', '==', data.category),
                        limit(4)
                    );
                    const relatedSnap = await getDocs(relatedQuery);
                    const related = relatedSnap.docs
                        .map(doc => ({ id: doc.id, ...doc.data() } as NewsArticle))
                        .filter(item => item.id !== id);
                    setRelatedNews(related);
                } else {
                    setError('Article not found');
                }
            } catch (err: any) {
                console.error("Error fetching article:", err);
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchArticle();
        window.scrollTo(0, 0);
    }, [id]);

    useMetaTags({
        title: article?.title ? `${article.title} - Asre Hazir` : 'Asre Hazir News',
        description: article?.content?.replace(/<[^>]*>/g, '').slice(0, 160),
        image: article?.imageUrl,
        url: publicUrl()
    });

    useEffect(() => {
        const handleScroll = () => {
            const progress = document.getElementById('reading-progress');
            if (progress) {
                const winScroll = document.body.scrollTop || document.documentElement.scrollTop;
                const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
                const scrolled = (winScroll / height) * 100;
                progress.style.width = scrolled + "%";
            }
        };

        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const formatTime = (createdAt: any) => {
        if (!createdAt) return 'Recent';
        const date = createdAt.toDate ? createdAt.toDate() : new Date(createdAt);
        return date.toLocaleDateString('en-US', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const handleShare = (platform: string) => {
        const url = publicUrl();
        const title = article?.title || 'Asre Hazir News';

        if (platform === 'facebook') {
            window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank');
        } else if (platform === 'twitter') {
            window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`, '_blank');
        } else if (platform === 'copy') {
            navigator.clipboard.writeText(url);
            setToast({ message: 'Link copied to clipboard!', type: 'success' });
        }
    };

    const handleSaveArticle = async () => {
        if (!user) {
            setToast({ message: 'Please login to save articles', type: 'error' });
            return;
        }

        if (!article || !id) return;

        setSaving(true);
        try {
            if (isSaved) {
                await unsaveNewsArticle(user.uid, id);
                setIsSaved(false);
                setToast({ message: 'Article removed from saved', type: 'success' });
            } else {
                await saveNewsArticle(
                    user.uid,
                    id,
                    article.title,
                    article.imageUrl,
                    article.category
                );
                setIsSaved(true);
                setToast({ message: 'Article saved successfully!', type: 'success' });
            }
        } catch (error: any) {
            console.error('Error saving article:', error);
            if (error.message.includes('already saved')) {
                setToast({ message: 'Article already saved', type: 'error' });
            } else {
                setToast({ message: 'Failed to save article', type: 'error' });
            }
        } finally {
            setSaving(false);
        }
    };

    // Check if article is saved
    useEffect(() => {
        const checkSavedStatus = async () => {
            if (user && id) {
                const saved = await isNewsSaved(user.uid, id);
                setIsSaved(saved);
            }
        };
        checkSavedStatus();
    }, [user, id]);

    if (loading) {
        return (
            <div className="flex justify-center items-center min-h-screen bg-white">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (error || !article) {
        return (
            <div className="flex flex-col justify-center items-center min-h-screen bg-white px-4">
                <h2 className="text-2xl font-serif font-bold text-gray-900 mb-4">{error || 'Article not found'}</h2>
                <Link to="/" className="text-primary hover:underline flex items-center gap-2">
                    <ArrowLeft size={18} /> Back to Home
                </Link>
            </div>
        );
    }

    return (
        <article className="bg-white transition-colors duration-300 min-h-screen pb-20">
            {/* Progression Bar (Standard for premium blogs) */}
            <div className="hidden md:block fixed top-0 left-0 w-full h-1 bg-gray-100 z-50">
                <div className="h-full bg-primary w-0 transition-all duration-300" id="reading-progress"></div>
            </div>

            {/* Header / Breadcrumb */}
            <div className="max-w-4xl mx-auto px-4 pt-8 pb-4">
                <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] font-black text-primary mb-6">
                    <Link to="/" className="hover:text-black transition-colors">Home</Link>
                    <span>/</span>
                    <Link to={getCategoryPath(article.category)} className="hover:text-black transition-colors">{article.category}</Link>
                    <span>/</span>
                    <span className="text-gray-400 truncate max-w-[150px]">{article.subCategory || 'Latest'}</span>
                </div>

                {/* LIVE Badge */}
                {livePageEnabled && (article.showInLive || article.isLive) && (
                    <div className="flex items-center gap-2 mb-4">
                        <span className="inline-flex items-center gap-2 bg-red-600 text-white px-4 py-1.5 rounded-full text-[11px] font-black uppercase tracking-[0.3em] shadow-lg shadow-red-600/30 animate-pulse">
                            <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
                            Live
                        </span>
                        <span className="text-xs text-red-600 font-bold">Updating Live</span>
                    </div>
                )}

                <h1 className={`text-2xl sm:text-3xl md:text-5xl lg:text-6xl font-black text-gray-900 leading-[1.15] mb-4 md:mb-6 tracking-tight ${article.titleFont || 'font-serif'}`}>
                    {article.title}
                </h1>

                {article.subHeadline && (
                    <p className="text-lg md:text-2xl text-gray-600 font-serif italic mb-8 leading-relaxed border-l-4 border-primary pl-6 py-2">
                        {article.subHeadline}
                    </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-6 pb-8 border-b border-gray-100">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-primary to-primary/80 flex items-center justify-center text-white font-black text-lg shadow-lg">
                            {article.author?.[0] || 'A'}
                        </div>
                        <div>
                            <div className="text-sm font-black text-gray-900 uppercase tracking-wider">{article.author || 'Asre Hazir Desk'}</div>
                            <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
                                <span className="flex items-center gap-1"><Calendar size={12} /> {formatTime(article.createdAt)}</span>
                                <span className="flex items-center gap-1"><Clock size={12} /> 4 min read</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button onClick={() => handleShare('facebook')} className="p-2.5 rounded-full bg-gray-50 text-gray-600 hover:bg-primary hover:text-white transition-all shadow-sm">
                            <Facebook size={18} />
                        </button>
                        <button onClick={() => handleShare('twitter')} className="p-2.5 rounded-full bg-gray-50 text-gray-600 hover:bg-primary hover:text-white transition-all shadow-sm">
                            <Twitter size={18} />
                        </button>
                        <button onClick={() => handleShare('copy')} className="p-2.5 rounded-full bg-gray-50 text-gray-600 hover:bg-primary hover:text-white transition-all shadow-sm">
                            <Link2 size={18} />
                        </button>
                        <div className="w-[1px] h-6 bg-gray-200 mx-2"></div>
                        <button
                            onClick={handleSaveArticle}
                            disabled={saving}
                            className={`p-2.5 rounded-full transition-all ${isSaved
                                ? 'bg-primary text-white hover:bg-black'
                                : 'bg-gray-50 text-gray-600 hover:text-primary'
                                }`}
                            title={isSaved ? 'Remove from saved' : 'Save article'}
                        >
                            {saving ? (
                                <div className="w-[18px] h-[18px] border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                            ) : isSaved ? (
                                <BookmarkCheck size={18} />
                            ) : (
                                <Bookmark size={18} />
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Featured Image */}
            <div className="max-w-6xl mx-auto px-0 md:px-4 mb-12">
                <div className="relative w-full bg-gray-100 md:rounded-3xl overflow-hidden shadow-2xl">
                    {article.imageUrl ? (
                        <>
                            <img
                                src={article.imageUrl}
                                alt={article.title}
                                className="w-full h-auto object-contain max-h-[600px]"
                                style={{ width: '100%', height: 'auto' }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent pointer-events-none"></div>
                        </>
                    ) : (
                        <div className="flex items-center justify-center bg-gray-200 h-64">
                            <p className="text-gray-500 text-center p-4">
                                Image unavailable
                            </p>
                        </div>
                    )}
                </div>

            </div>

            {/* Content Body */}
            <div className="max-w-4xl mx-auto px-4">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                    {/* Main Content */}
                    <div className="lg:col-span-12">
                        <div className="prose prose-lg max-w-none">
                            {renderContentWithAds(article.content, article.contentFont || 'font-sans', article.postAdImageUrl, article.postAdLink)}
                        </div>

                        {/* Live blog: timestamped updates with per-update sharing */}
                        <LiveBlog articleId={article.id} articleTitle={article.title} isLive={!!(article.showInLive || article.isLive)} />

                        {/* Social Share Section (Dynamic) */}
                        <SocialShare url={publicUrl()} title={article.title} />

                        {/* Article Footer */}
                        <div className="mt-16 pt-8 border-t border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div className="flex flex-wrap gap-2">
                                {article.hashtags && article.hashtags.length > 0 ? (
                                    article.hashtags.map(tag => (
                                        <Link
                                            key={tag.trim()}
                                            to={`/search?q=${encodeURIComponent(tag.trim())}`}
                                            className="px-3 py-1 bg-primary/5 text-primary text-[10px] font-black uppercase tracking-widest rounded-full hover:bg-primary hover:text-white transition-all transform hover:-translate-y-0.5"
                                        >
                                            #{tag.trim()}
                                        </Link>
                                    ))
                                ) : (
                                    ['News', article.category, article.subCategory].filter(Boolean).map(tag => (
                                        <span key={tag} className="px-3 py-1 bg-gray-100 text-gray-600 text-[10px] font-black uppercase tracking-widest rounded-full">
                                            #{tag}
                                        </span>
                                    ))
                                )}
                            </div>

                            <div className="flex items-center gap-4">
                                <span className="text-xs font-black uppercase tracking-widest text-gray-400">Share Story:</span>
                                <div className="flex gap-2">
                                    <button onClick={() => handleShare('facebook')} className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-50 text-gray-400 hover:bg-blue-600 hover:text-white transition-all"><Facebook size={16} /></button>
                                    <button onClick={() => handleShare('twitter')} className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-50 text-gray-400 hover:bg-black hover:text-white transition-all">
                                        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
                                    </button>
                                    <button onClick={() => handleShare('copy')} className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-50 text-gray-400 hover:bg-primary hover:text-white transition-all"><Share2 size={16} /></button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Related News Section */}
            {relatedNews.length > 0 && (
                <div className="max-w-6xl mx-auto px-4 mt-24">
                    <div className="flex items-center justify-between mb-10">
                        <h2 className="text-2xl font-serif font-black text-gray-900 uppercase tracking-tight italic underline decoration-primary decoration-4 underline-offset-8">
                            More from {article.category}
                        </h2>
                        <Link to={getCategoryPath(article.category)} className="text-xs font-black uppercase tracking-[0.2em] text-primary hover:text-black transition-colors">
                            View All Stories
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        {relatedNews.slice(0, 3).map((item) => (
                            <Link key={item.id} to={`/news/${item.id}`} className="group block">
                                <div className="aspect-video rounded-2xl overflow-hidden mb-4 bg-gray-100">
                                    <img
                                        src={item.imageUrl}
                                        alt={item.title}
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                    />
                                </div>
                                <h3 className="font-serif font-bold text-lg text-gray-900 group-hover:text-primary transition-colors line-clamp-2 leading-tight">
                                    {item.title}
                                </h3>
                                <div className="mt-2 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                    {formatTime(item.createdAt)}
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            )}

            {/* Toast Notification */}
            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}
        </article>
    );
};

export default ArticleDetail;

