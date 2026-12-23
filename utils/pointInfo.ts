// Testi sui dati di un punto. Regola: un dato che manca non è un «no», e una stima si chiama stima.

/** Valore di un tag OSM sì/no. undefined: OSM non lo indica (il caso più comune). */
export const yesNoTag = (value?: string): boolean | undefined =>
  value === 'yes' ? true : value === 'no' ? false : undefined;

/** Stufa o camino. OSM la descrive con due tag diversi. */
export const fireplaceFromTags = (tags?: Record<string, string>): boolean | undefined =>
  tags?.heating === 'stove' ? true : yesNoTag(tags?.fireplace);

/** Acqua e stufa: «Non indicata» quando non si sa. */
export const equipmentText = (value?: boolean): string =>
  value === undefined ? 'Non indicata' : value ? 'Presente' : 'Assente';
