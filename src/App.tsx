/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import MainPortalPage from './pages/main/MainPortalPage';

const DemerPage = lazy(() => import('./pages/demer/DemerPage'));
const Line1KgPage = lazy(() => import('./pages/1kg/Line1KgPage'));

type AppRoute = '/' | '/demer' | '/1kg';

function normalizeRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (clean === '/demer') return '/demer';
  if (clean === '/1kg') return '/1kg';
  return '/';
}

const PageLoadingFallback: React.FC<{ label: string; bgClass: string }> = ({ label, bgClass }) => (
  <div className={`min-h-screen flex items-center justify-center p-6 ${bgClass}`}>
    <div className="rounded-3xl border border-white/80 bg-white/85 backdrop-blur-xl px-6 py-4 text-sm font-bold text-slate-700 shadow-lg">
      {label}
    </div>
  </div>
);

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => normalizeRoute(window.location.pathname));

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    if (normalizeRoute(window.location.pathname) !== nextRoute) {
      window.history.pushState(null, '', nextRoute);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  if (route === '/demer') {
    return (
      <Suspense fallback={<PageLoadingFallback label="กำลังเปิดหน้า Demer Packing Form..." bgClass="bg-sky-50" />}>
        <DemerPage onBackToMain={() => navigate('/')} />
      </Suspense>
    );
  }

  if (route === '/1kg') {
    return (
      <Suspense fallback={<PageLoadingFallback label="กำลังเปิดหน้า Smart Packing Form (1Kg)..." bgClass="bg-pink-50" />}>
        <Line1KgPage onBackToMain={() => navigate('/')} />
      </Suspense>
    );
  }

  return (
    <MainPortalPage
      onOpenDemer={() => navigate('/demer')}
      onOpen1Kg={() => navigate('/1kg')}
    />
  );
}
