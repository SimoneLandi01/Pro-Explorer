// Casella per un numero: apre la tastiera con le sole cifre e lascia scrivere con calma.
// Il valore si salva solo quando è nei limiti; uscendo dalla casella si sistema (prima si correggeva a ogni cifra:
// scrivendo «7» per 72 diventava subito 35).
import React, { useState } from 'react';

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  className?: string;
}

/** Numero scritto in una casella, con virgola o punto; null se non è un numero */
export const parseNumber = (text: string): number | null => {
  const v = parseFloat(text.replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};

/** Valore da salvare uscendo dalla casella: vuota = quello di prima, fuori limite = il limite */
export const settleNumber = (text: string, before: number, min: number, max: number): number => {
  const v = parseNumber(text);
  return v === null ? before : Math.max(min, Math.min(max, Math.round(v * 10) / 10));
};

export default function NumberField({ label, value, min, max, onChange, className }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null); // null: non si sta scrivendo
  return (
    <input
      type="text"
      inputMode="decimal"
      enterKeyHint="done"
      aria-label={label}
      value={draft ?? String(value).replace('.', ',')}
      onFocus={e => { setDraft(e.target.value); e.target.select(); }}
      onChange={e => {
        const text = e.target.value.replace(/[^\d.,]/g, '').slice(0, 5);
        setDraft(text);
        const v = parseNumber(text);
        if (v !== null && v >= min && v <= max) onChange(settleNumber(text, value, min, max));
      }}
      onBlur={() => {
        if (draft !== null) onChange(settleNumber(draft, value, min, max));
        setDraft(null);
      }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className={className}
    />
  );
}
