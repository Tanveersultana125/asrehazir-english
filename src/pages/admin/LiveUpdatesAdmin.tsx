import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, onSnapshot, runTransaction, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { ArrowLeft, ExternalLink, Pencil, Radio, Send, Star, Trash2, X } from 'lucide-react';
import { type LiveUpdate, newUpdateId, sortNewestFirst } from '../../components/live/liveTypes';

const fmt = (ms: number) =>
    new Date(ms).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });

const LiveUpdatesAdmin: React.FC = () => {
    const { id = '' } = useParams();
    const [title, setTitle] = useState('');
    const [updates, setUpdates] = useState<LiveUpdate[]>([]);
    const [isLive, setIsLive] = useState(false);
    const [ended, setEnded] = useState(false);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    const [heading, setHeading] = useState('');
    const [body, setBody] = useState('');
    const [isKey, setIsKey] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const unsub = onSnapshot(doc(db, 'news', id), (snap) => {
            if (!snap.exists()) { setNotFound(true); setLoading(false); return; }
            const d = snap.data();
            setTitle(d.title || '');
            setUpdates(sortNewestFirst(d.liveUpdates || []));
            setIsLive(!!(d.showInLive || d.isLive));
            setEnded(!!d.liveEnded);
            setLoading(false);
        }, (e) => { setError(e.message); setLoading(false); });
        return () => unsub();
    }, [id]);

    const resetForm = () => { setHeading(''); setBody(''); setIsKey(false); setEditingId(null); };

    // Read-modify-write inside a transaction so two editors can't overwrite each other
    const mutate = async (fn: (list: LiveUpdate[]) => LiveUpdate[], extra: Record<string, unknown> = {}) => {
        setBusy(true); setError('');
        try {
            await runTransaction(db, async (tx) => {
                const ref = doc(db, 'news', id);
                const snap = await tx.get(ref);
                const current = (snap.data()?.liveUpdates as LiveUpdate[]) || [];
                tx.update(ref, { liveUpdates: fn(current), liveUpdatedAt: serverTimestamp(), ...extra });
            });
            return true;
        } catch (e: any) {
            setError(e?.message || 'Could not save. Check your admin permissions.');
            return false;
        } finally {
            setBusy(false);
        }
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const text = body.trim();
        if (!text) { setError('Please write the update text.'); return; }
        const t = heading.trim();
        const ok = editingId
            ? await mutate(list => list.map(u => u.id === editingId
                ? { ...u, title: t || '', body: text, isKey, editedAt: Date.now() }
                : u))
            : await mutate(
                list => [...list, { id: newUpdateId(), title: t, body: text, isKey, createdAt: Date.now() }],
                // Posting an update turns the live blog on (it shows on the Live page too)
                { isLive: true, showInLive: true, liveEnded: false }
            );
        if (ok) resetForm();
    };

    const startEdit = (u: LiveUpdate) => {
        setEditingId(u.id); setHeading(u.title || ''); setBody(u.body); setIsKey(!!u.isKey);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const remove = async (uid: string) => {
        await mutate(list => list.filter(u => u.id !== uid));
        setConfirmDeleteId(null);
        if (editingId === uid) resetForm();
    };

    const setStatus = async (next: { isLive: boolean; liveEnded: boolean }) => {
        setBusy(true); setError('');
        try {
            await updateDoc(doc(db, 'news', id), { isLive: next.isLive, showInLive: next.isLive, liveEnded: next.liveEnded });
        } catch (e: any) {
            setError(e?.message || 'Could not update status.');
        } finally {
            setBusy(false);
        }
    };

    if (loading) return <div className="p-20 text-center text-gray-400 font-bold">Loading…</div>;
    if (notFound) return (
        <div className="p-20 text-center space-y-4">
            <p className="text-gray-500 font-bold">Article not found.</p>
            <Link to="/admin/manage" className="text-primary font-bold underline">Back to Manage News</Link>
        </div>
    );

    return (
        <div className="max-w-4xl mx-auto space-y-8 pb-20">
            <div className="space-y-3">
                <Link to="/admin/manage" className="inline-flex items-center gap-2 text-sm font-bold text-gray-500 hover:text-primary">
                    <ArrowLeft size={16} /> Manage News
                </Link>
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                        <p className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-red-600 mb-1">
                            <Radio size={14} /> Live blog
                        </p>
                        <h1 className="text-2xl md:text-3xl font-black text-gray-900 leading-tight">{title}</h1>
                    </div>
                    <a href={`/news/${id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold hover:bg-gray-200">
                        <ExternalLink size={15} /> View live page
                    </a>
                </div>
            </div>

            {/* Status */}
            <div className="flex flex-wrap items-center gap-3 p-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
                <span className="text-sm font-bold text-gray-600 mr-auto">
                    Status:{' '}
                    {isLive && !ended ? <span className="text-red-600">● LIVE</span> : ended ? <span className="text-gray-500">Live ended</span> : <span className="text-gray-500">Not live</span>}
                </span>
                {(!isLive || ended) && (
                    <button disabled={busy} onClick={() => setStatus({ isLive: true, liveEnded: false })} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50">
                        Go live
                    </button>
                )}
                {isLive && !ended && (
                    <button disabled={busy} onClick={() => setStatus({ isLive: true, liveEnded: true })} className="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-black disabled:opacity-50">
                        End live
                    </button>
                )}
                {isLive && (
                    <button disabled={busy} onClick={() => setStatus({ isLive: false, liveEnded: false })} className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold hover:bg-gray-200 disabled:opacity-50">
                        Remove from Live page
                    </button>
                )}
            </div>

            {/* Composer */}
            <form onSubmit={submit} className="p-6 bg-white rounded-2xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-lg font-black text-gray-900">{editingId ? 'Edit update' : 'Post a new update'}</h2>
                    {editingId && (
                        <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-sm font-bold text-gray-500 hover:text-gray-900">
                            <X size={15} /> Cancel edit
                        </button>
                    )}
                </div>
                <input
                    value={heading}
                    onChange={e => setHeading(e.target.value)}
                    placeholder="Headline (optional)"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none font-bold"
                />
                <textarea
                    value={body}
                    onChange={e => setBody(e.target.value)}
                    placeholder="What's happening? Write the update…"
                    rows={5}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none leading-relaxed"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer select-none">
                        <input type="checkbox" checked={isKey} onChange={e => setIsKey(e.target.checked)} className="w-4 h-4 accent-[#AA792D]" />
                        <Star size={15} className="text-primary" /> Key update (shown in the summary at the top)
                    </label>
                    <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 disabled:opacity-50">
                        <Send size={16} /> {busy ? 'Saving…' : editingId ? 'Save changes' : 'Post update'}
                    </button>
                </div>
                {error && <p className="text-sm font-bold text-red-600">{error}</p>}
            </form>

            {/* Existing updates */}
            <div className="space-y-3">
                <h2 className="text-lg font-black text-gray-900">Posted updates ({updates.length})</h2>
                {updates.length === 0 && <p className="text-gray-400 font-medium">No updates yet.</p>}
                {updates.map(u => (
                    <div key={u.id} className={`p-5 bg-white rounded-2xl border shadow-sm ${editingId === u.id ? 'border-primary' : 'border-gray-100'}`}>
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 space-y-1">
                                <p className="text-xs font-bold text-red-600">
                                    {fmt(u.createdAt)} IST
                                    {u.isKey && <span className="ml-2 text-primary">★ Key</span>}
                                    {u.editedAt && <span className="ml-2 text-gray-400">(edited)</span>}
                                </p>
                                {u.title && <p className="font-bold text-gray-900">{u.title}</p>}
                                <p className="text-sm text-gray-600 whitespace-pre-line">{u.body}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button onClick={() => startEdit(u)} title="Edit" className="p-2 rounded-lg bg-gray-50 text-gray-500 hover:text-primary"><Pencil size={15} /></button>
                                {confirmDeleteId === u.id ? (
                                    <>
                                        <button disabled={busy} onClick={() => remove(u.id)} className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold">Delete</button>
                                        <button onClick={() => setConfirmDeleteId(null)} className="px-3 py-2 rounded-lg bg-gray-100 text-gray-600 text-xs font-bold">Keep</button>
                                    </>
                                ) : (
                                    <button onClick={() => setConfirmDeleteId(u.id)} title="Delete" className="p-2 rounded-lg bg-gray-50 text-gray-500 hover:text-red-600"><Trash2 size={15} /></button>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default LiveUpdatesAdmin;
