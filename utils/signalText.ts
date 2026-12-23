// Testi della stima del segnale: sempre un motivo concreto, mai una parola vaga da sola.
import type { NetworkSignal } from '../services/signalModel.ts';
import { fmtNum } from './poiText.ts';

const OBSTACLE = { vista: 'in vista', bosco: 'bosco in mezzo', monte: 'montagna in mezzo' } as const;

export const signalReason = ({ best }: NetworkSignal): string => {
  if (!best) return 'nessuna antenna entro 20 km';
  const where = best.km < 1 ? `${Math.round(best.km * 10) * 100 || 100} m` : `${fmtNum(best.km, 1)} km`;
  return `antenna a ${where}, ${OBSTACLE[best.obstacle]}`;
};

/** Riga sotto le reti. Il 112 passa da qualunque rete, non solo dalla propria. */
export const signalSummary = (networks: NetworkSignal[], edge: boolean): string => {
  const none = networks.every(n => n.level === 'assente');
  const sos = none
    ? 'Probabile zona senza campo, anche per il 112.'
    : 'Il 112 passa da qualunque rete, anche se la tua non prende.';
  return edge ? `${sos} Vicino al confine: le antenne dall'altra parte non sono contate.` : sos;
};
