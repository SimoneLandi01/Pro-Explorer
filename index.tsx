import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import { lazy, Suspense } from 'react';

// ?maplibre=1 apre la pagina di prova della nuova mappa (MapLibre GL)
const MapLibreSpike = lazy(() => import('./components/MapLibreSpike.tsx'));
const isMapLibreSpike = new URLSearchParams(location.search).has('maplibre');
import { confirmAppStarted } from './services/appUpdater.ts';

// Il tasto Indietro di Android è gestito in App.tsx: chiude i pannelli aperti (voci nella cronologia)
// e, senza pannelli, chiede conferma prima di uscire (21/12/2026).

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