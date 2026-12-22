// Impostazioni, mappa iniziale: solo mappe che il menu Mappe ha davvero, e sempre una voce accesa.
import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_CHOICES, defaultMapChoice } from '../services/settingsService';

describe('mappa iniziale', () => {
  it('non offre OSM Standard, che l\'app cambierebbe subito in Montagna', () => {
    expect(DEFAULT_MAP_CHOICES.map(c => c.label)).toEqual(['Montagna', 'Satellite', 'Neve']);
    expect(DEFAULT_MAP_CHOICES.map(c => c.id)).not.toContain('standard');
  });
  it('le scelte salvate con i nomi vecchi accendono la voce giusta', () => {
    expect(['standard', 'topo', undefined, 'outdoor', 'hybrid', 'satellite', 'winter'].map(defaultMapChoice))
      .toEqual(['outdoor', 'outdoor', 'outdoor', 'outdoor', 'satellite', 'satellite', 'winter']);
  });
});
