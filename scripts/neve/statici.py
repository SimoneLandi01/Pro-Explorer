"""Una volta sola, sul computer: bosco e acqua (ESA WorldCover, classi 10 e 80) e piste (dati OSM) su griglia da 20 m, in un solo file da pubblicare.
I tre .npy (bosco 0-100, pista 0-16, acqua sì/no) li crea la prova in maps-build/neve. Poi:
  node scripts/publish-map.mjs mappe-neve-statici-2 <file neve-statici-N.npz> --note "Bosco e piste per la neve stimata" """
import sys, numpy as np
from comune import DATI, NX, NY
r = sys.argv[1]; bosco, pista, acqua = (np.load(f'{r}/{k}.npy') for k in ('bosco', 'pista', 'acqua')); assert bosco.shape == pista.shape == acqua.shape == (NY, NX)
np.savez_compressed(f'{DATI}/neve-statici.npz', bosco=bosco, pista=pista, acqua=acqua); print(f'{DATI}/neve-statici.npz')
