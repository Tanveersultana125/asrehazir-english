import { HeroSection } from '../components/home/HeroSection';
import { TelanganaSection } from '../components/home/TelanganaSection';
import { NewsSection, VideoSection } from '../components/home/NewsSection';
import { Sidebar as HomeSidebar } from '../components/home/Sidebar';
import { AdBlock } from '../components/home/AdBlock';
import { LatestNewsSection } from '../components/home/LatestNewsSection';
import { RegionalAndOffbeatSection } from '../components/home/RegionalAndOffbeatSection';
import { CategoryFeatureSection, CategoryGridSection } from '../components/home/CategoryFeatureSection';
import { useNews } from '../hooks/useNews';
import { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { ARTICLES_CATEGORY, SOUTH_CATEGORIES, normalizeSection } from '../lib/newsTaxonomy';

const stripHtml = (html: string) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.body.textContent || "";
};

export function Home() {
    const { news: allNews, loading, formatTime } = useNews('All', 50);
    // Articles & Essays are kept separate: they only appear in their own block,
    // never mixed into the news blocks.
    const isArticle = (n: { section?: string; category?: string }) =>
        n.section === ARTICLES_CATEGORY || n.category === ARTICLES_CATEGORY;
    const news = allNews.filter(n => !isArticle(n));
    const articles = allNews.filter(isArticle);
    const [livePageEnabled, setLivePageEnabled] = useState(true);

    useEffect(() => {
        const unsubscribe = onSnapshot(doc(db, 'settings', 'live_config'), (snap) => {
            if (snap.exists()) {
                setLivePageEnabled(snap.data().livePageEnabled ?? true);
            }
        });
        return () => unsubscribe();
    }, []);

    if (loading) {
        return (
            <div className="flex justify-center items-center h-screen bg-white">
                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary"></div>
            </div>
        );
    }

    // Posts tagged with a Page Section (from admin) are pinned to the top of that block;
    // remaining slots are filled with the newest posts so blocks are never empty.
    const bySection = (sec: string, start: number, end: number) => {
        const tagged = news.filter(n => normalizeSection(n.section) === sec);
        let rest = news.filter(n => normalizeSection(n.section) !== sec);
        // South India only ever shows south-state news, never World/National filler
        if (sec === 'South India') {
            // Older posts were tagged "Regional" with National/World categories — keep them out too
            const isSouth = (n: { category: string }) => SOUTH_CATEGORIES.includes(n.category);
            rest = rest.filter(isSouth);
            return [...tagged.filter(isSouth), ...rest].slice(0, end - start);
        }
        return [...tagged, ...rest.slice(start)].slice(0, end - start);
    };

    // Process news into sections
    const heroNews = bySection('Top Stories', 0, 6);
    const heroLeadStory = heroNews[0] ? {
        id: heroNews[0].id,
        title: heroNews[0].title,
        category: heroNews[0].category,
        image: heroNews[0].imageUrl,
        time: formatTime(heroNews[0].createdAt),
        excerpt: stripHtml(heroNews[0].content).substring(0, 200) + '...',
        titleFont: heroNews[0].titleFont,
        contentFont: heroNews[0].contentFont
    } : null;

    const heroTopStories = heroNews.slice(1).map(item => ({
        id: item.id,
        title: item.title,
        category: item.category,
        image: item.imageUrl,
        time: formatTime(item.createdAt),
        titleFont: item.titleFont
    }));

    const latestNewsItems = bySection('Latest News', 0, 10).map(item => ({
        id: item.id,
        location: item.category,
        title: item.title,
        excerpt: stripHtml(item.content).substring(0, 120) + '...',
        titleFont: item.titleFont
    }));

    const telanganaNews = news.filter(n => n.category === 'Deccan News' || n.category === 'Hyderabad' || n.category === 'Telangana');
    const telanganaFeature = telanganaNews[0] ? {
        id: telanganaNews[0].id,
        title: telanganaNews[0].title,
        image: telanganaNews[0].imageUrl,
        category: telanganaNews[0].category,
        time: formatTime(telanganaNews[0].createdAt),
        excerpt: stripHtml(telanganaNews[0].content).substring(0, 150) + '...',
        titleFont: telanganaNews[0].titleFont
    } : null;

    const telanganaList = telanganaNews.slice(1, 7).map(item => ({
        id: item.id,
        title: item.title,
        time: formatTime(item.createdAt),
        image: item.imageUrl,
        titleFont: item.titleFont
    }));


    const regionalItems = bySection('South India', 10, 16).map(item => ({
        id: item.id,
        time: formatTime(item.createdAt),
        title: item.title,
        image: item.imageUrl,
        titleFont: item.titleFont
    }));

    const offbeatItems = news.slice(16, 18).map(item => ({
        id: item.id,
        time: formatTime(item.createdAt),
        title: item.title,
        titleFont: item.titleFont
    }));

    const worldNews = news.filter(n => n.category === 'World News' || n.category === 'International').slice(0, 2).map(item => ({
        id: item.id,
        title: item.title,
        category: item.category,
        image: item.imageUrl,
        time: formatTime(item.createdAt),
        titleFont: item.titleFont
    }));


    // Separate live news articles
    // Note: We check specifically for showInLive (new system) or isLive (legacy) 
    const liveNews = news.filter(n => (n as any).showInLive || n.isLive);

    return (
        <div className="pt-0">

            {/* === NEWS TICKER REMOVED (Now in Layout) === */}

            {/* === LIVE NEWS STRIP === */}
            {livePageEnabled && liveNews.length > 0 && (
                <div className="w-full bg-red-600 text-white px-4 py-3 flex items-center gap-4 overflow-x-auto scrollbar-hide">
                    <div className="flex-shrink-0 flex items-center gap-2 border-r border-red-400 pr-4">
                        <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping"></span>
                        <span className="text-[11px] font-black uppercase tracking-[0.25em] whitespace-nowrap">🔴 Live</span>
                    </div>
                    <div className="flex items-center gap-6">
                        {liveNews.slice(0, 5).map(item => (
                            <a key={item.id} href={`/news/${item.id}`}
                                className="text-sm font-bold whitespace-nowrap hover:text-red-200 transition-colors border-r border-red-400 pr-6 last:border-0 last:pr-0">
                                {item.title}
                            </a>
                        ))}
                    </div>
                </div>
            )}

            <div className="w-full mx-auto px-4 grid grid-cols-1 lg:grid-cols-12 gap-8 mb-12 mt-6 items-start">

                {/* === LEFT CONTENT COLUMN (8 Columns) === */}
                <div className="lg:col-span-8 flex flex-col">

                    {/* 1. Hero */}
                    {heroLeadStory && <HeroSection leadStory={heroLeadStory} />}

                    {/* 2. Articles & Essays (Moved UP) */}
                    <CategoryGridSection
                        category="Articles & Essays"
                        items={articles}
                        formatTime={formatTime}
                    />

                    {/* 3. Latest News */}
                    <div className="mb-12">
                        <AdBlock placement="between_news" className="md:hidden mb-12" label="Breaking News Ad" />
                        <LatestNewsSection items={latestNewsItems} />
                    </div>

                    {/* 4. Telangana Section */}
                    {telanganaFeature && (
                        <TelanganaSection
                            featured={telanganaFeature}
                            items={telanganaList}
                        />
                    )}

                    {/* 5. Regional (South) */}
                    <RegionalAndOffbeatSection regionalItems={regionalItems} />

                    {/* 6. India / Stats */}
                    <CategoryFeatureSection
                        tabs={['National', 'International', 'Regional']}
                        allNews={news}
                        formatTime={formatTime}
                    />

                    <AdBlock placement="between_news" className="md:hidden mb-12" label="Inside Story Ad" />

                </div>

                {/* === RIGHT SIDEBAR COLUMN (4 Columns) — Sticky === */}
                <div className="lg:col-span-4 self-start lg:sticky lg:top-[80px] max-h-screen overflow-y-auto pr-2 custom-scrollbar">
                    <HomeSidebar
                        topStories={heroTopStories}
                        offbeatItems={offbeatItems}
                    />
                </div>

            </div>

            {/* === SPORTS & ENTERTAINMENT SECTION (Full Width Layout) === */}
            <div className="w-full bg-gray-50 py-12 mb-12 transition-colors border-y border-gray-100">
                <div className="w-full mx-auto px-4">
                    <CategoryGridSection
                        category="Sports & Entertainment"
                        items={news.filter(n => n.category === 'Sports & Entertainment' || n.category === 'Entertainment' || n.category === 'Sports')}
                        formatTime={formatTime}
                    />
                </div>
            </div>

            {/* === AD BLOCK === */}
            <AdBlock className="mb-12" label="Premium Banner Ad" />

            {worldNews.length > 0 && (
                <div className="w-full mx-auto px-4 mb-12">
                    <NewsSection title="National & World" items={worldNews} />
                </div>
            )}

            <VideoSection items={news.filter(n => n.section === 'Must Watch').slice(0, 3).map(item => ({
                id: item.id,
                title: item.title,
                category: item.category,
                image: item.imageUrl || '',
                time: formatTime(item.createdAt)
            }))} />
        </div>
    );
}
