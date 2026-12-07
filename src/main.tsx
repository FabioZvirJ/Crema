import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from '@/app/App';
import './styles/index.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root not found in document.');
}

const GelatoBench = import.meta.env.DEV
  ? React.lazy(() => import('@/features/dev/GelatoBench').then((m) => ({ default: m.GelatoBench })))
  : null;
const ScoopPortrait = import.meta.env.DEV
  ? React.lazy(() => import('@/features/dev/ScoopPortrait').then((m) => ({ default: m.ScoopPortrait })))
  : null;
const BatelBench = import.meta.env.DEV
  ? React.lazy(() => import('@/features/dev/BatelBench').then((m) => ({ default: m.BatelBench })))
  : null;
const bench = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('bench') : null;
const showBench = bench === 'gelato';
const showPortrait = bench === 'portrait';
const showBatel = bench === 'batel';

ReactDOM.createRoot(rootElement).render(
  showBench && GelatoBench ? (
    <React.Suspense fallback={null}>
      <GelatoBench />
    </React.Suspense>
  ) : showPortrait && ScoopPortrait ? (
    <React.Suspense fallback={null}>
      <ScoopPortrait />
    </React.Suspense>
  ) : showBatel && BatelBench ? (
    <React.Suspense fallback={null}>
      <BatelBench />
    </React.Suspense>
  ) : (
    <React.StrictMode>
      <App />
    </React.StrictMode>
  )
);

