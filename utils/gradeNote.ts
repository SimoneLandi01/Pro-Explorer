/** Da dove viene il grado CAI / SAC di una traccia (difetto 154): `fromMapPct` = parte del percorso col grado scritto nella mappa.
 *  Dove la pendenza o il tipo di sentiero lo cambiano conta come stima: perciò non si dice mai che la mappa «non dà» il grado.
 *  undefined = analisi salvata prima della 1.9.21, che non lo ricordava. '' = viene dalla mappa ovunque. */
export const gradeSourceNote = (fromMapPct?: number): string => {
  if (fromMapPct === undefined) return 'Stima: grado e fondo possono essere ricavati da pendenza, quota e tipo di sentiero, non dalla mappa.';
  if (fromMapPct >= 100) return '';
  if (fromMapPct <= 0) return 'Stima: il grado è ricavato da pendenza, quota e tipo di sentiero, non dalla mappa.';
  return `Stima: il grado viene dalla mappa solo per una parte del percorso (${fromMapPct}%). Il resto è ricavato da pendenza, quota e tipo di sentiero.`;
};
