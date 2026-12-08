import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import EpaperReader from './EpaperReader';
import AdminPanel from './components/AdminPanel';
import { AuthProvider } from './context/AuthContext';
import './index.css';

/**
 * E-paper section of the English portal, mounted at /epaper/*
 *   /epaper          -> reader
 *   /epaper/login    -> e-paper admin login
 *   /epaper/admin/*  -> e-paper admin (editions, uploads, requests)
 */
const EpaperApp = () => (
    <AuthProvider>
        <div className="epaper-root">
            <Routes>
                <Route index element={<EpaperReader />} />
                <Route path="login" element={<AdminPanel onBack={() => (window.location.href = '/epaper')} />} />
                <Route path="admin/*" element={<AdminPanel onBack={() => (window.location.href = '/epaper')} />} />
                <Route path="*" element={<Navigate to="/epaper" replace />} />
            </Routes>
        </div>
    </AuthProvider>
);

export default EpaperApp;
