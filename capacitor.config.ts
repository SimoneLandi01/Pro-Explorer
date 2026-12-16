import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'it.mountpro.explorer',
  appName: 'Pro Explorer',
  webDir: 'dist',
  plugins: {
    // Aggiornamenti automatici della parte web (services/appUpdater.ts, scripts/publish-update.mjs).
    // Nessun server Capgo: controllo e download sono nostri (release GitHub), statistiche spente.
    CapacitorUpdater: {
      autoUpdate: false,
      updateUrl: '',
      channelUrl: '',
      statsUrl: '',
      appReadyTimeout: 15000,
      autoDeletePrevious: true,
      autoDeleteFailed: true,
      // Solo i pacchetti firmati con keys/live-update-private.pem (fuori dal repo) vengono installati
      publicKey: "-----BEGIN RSA PUBLIC KEY-----\nMIIBCgKCAQEAstXA7If3PRqIVZ4rr8V0EJNnTquYacrArZ/lZLGqmjbe37m1cH0x\nTPIdphxbnO5gtpWGehkulYRcyi709t9xsN1gn+Nr8w5xXEOLDczwLyDMvw8FQFir\nkHGewkNFZ5WLKPg560de4rrVBI4Rt2EgGWmU7DS++3aV826plvjkB+JQOTRp144I\niwPOxNoQ7KXsvEysZKn5QdDH2Fv0vMHQmE7SssKjGIs/9ftp5zSD/Tp5il6OoEvo\nF0JoUoKmcqMEX0h5V8xTS+wqvbqP+zKAyuQGCt9tnrEriy9kwaCqIG9ui17kUSUA\nj7tA5YMWqGupyR4CIRW9C0RtIr2jjpNUuQIDAQAB\n-----END RSA PUBLIC KEY-----\n",
    },
  },
};

export default config;
