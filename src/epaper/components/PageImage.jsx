import React, { useState } from 'react';
import { ImageOff, RotateCw, Newspaper } from 'lucide-react';

/**
 * <img> that swaps to `fallback` when the image can't be loaded
 * (missing file, network error, storage unavailable) instead of a broken-image icon.
 */
export const SafeImg = ({ src, fallback, ...props }) => {
    const [failed, setFailed] = useState(false);
    if (!src || failed) return fallback;
    return <img src={src} onError={() => setFailed(true)} {...props} />;
};

/**
 * Full newspaper page: shimmer skeleton while loading, a clean
 * "temporarily unavailable" card with retry if it fails.
 */
const PageImage = ({ src, pageNumber, eager = false }) => {
    const [status, setStatus] = useState('loading'); // loading | loaded | error
    const [attempt, setAttempt] = useState(0);

    const retry = () => {
        setStatus('loading');
        setAttempt(a => a + 1);
    };

    // Cache-bust on retry so the browser actually re-requests the file
    const url = src && attempt > 0 ? `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}` : src;

    if (!src || status === 'error') {
        return (
            <div className="w-full aspect-[1/1.414] flex flex-col items-center justify-center gap-5 bg-gradient-to-b from-[#FBF8F3] to-[#F3EDE3] text-center px-8">
                <div className="w-16 h-16 lg:w-20 lg:h-20 rounded-2xl bg-white shadow-sm border border-[#AA792D]/15 flex items-center justify-center">
                    <ImageOff size={28} className="text-[#AA792D]" />
                </div>
                <div className="space-y-2 max-w-sm">
                    <h3 className="text-sm lg:text-base font-black uppercase tracking-wide text-[#2B2523]">
                        Page {pageNumber} is temporarily unavailable
                    </h3>
                    <p className="text-xs lg:text-sm text-gray-500 leading-relaxed">
                        We're having trouble loading this page right now. Please try again in a few minutes.
                    </p>
                </div>
                {src && (
                    <button
                        onClick={retry}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#AA792D] text-white text-[11px] font-black uppercase tracking-widest shadow-lg shadow-[#AA792D]/20 hover:bg-[#946826] active:scale-95 transition-all"
                    >
                        <RotateCw size={14} /> Try again
                    </button>
                )}
            </div>
        );
    }

    return (
        <div className="relative w-full">
            {status === 'loading' && (
                <div className="w-full aspect-[1/1.414] bg-[#F5F2EC] overflow-hidden relative flex items-center justify-center">
                    <div className="absolute inset-0 -translate-x-full animate-[epaper-shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                    <div className="flex flex-col items-center gap-3 text-[#AA792D]/50">
                        <Newspaper size={36} />
                        <span className="text-[10px] font-black uppercase tracking-[0.3em]">Loading page {pageNumber}</span>
                    </div>
                </div>
            )}
            <img
                key={attempt}
                src={url}
                alt={`Page ${pageNumber}`}
                className={`w-full h-auto block transition-opacity duration-500 ${status === 'loaded' ? 'opacity-100' : 'opacity-0 absolute inset-0 pointer-events-none'}`}
                loading={eager ? 'eager' : 'lazy'}
                onLoad={() => setStatus('loaded')}
                onError={() => setStatus('error')}
            />
        </div>
    );
};

export default PageImage;
