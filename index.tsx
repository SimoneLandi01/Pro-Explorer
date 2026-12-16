import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import { lazy, Suspense } from 'react';

// ?maplibre=1 apre la pagina di prova della nuova mappa (MapLibre GL)
const MapLibreSpike = lazy(() => import('./components/MapLibreSpike.tsx'));
const isMapLibreSpike = new URLSearchParams(location.search).has('maplibre');
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { confirmAppStarted } from './services/appUpdater.ts';

// APK Android: il tasto Indietro chiude prima i pannelli aperti (voci nella cronologia, vedi App.tsx);
// senza pannelli manda l'app in background, come le altre app Android
if (Capacitor.isNativePlatform()) {
  NativeApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      NativeApp.minimizeApp();
    }
  });
}

// Conferma che questa versione parte: senza, l'aggiornamento automatico torna alla precedente
confirmAppStarted();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    {isMapLibreSpike ? (
      <Suspense fallback={null}><MapLibreSpike /></Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>
);