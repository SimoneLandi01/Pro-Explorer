import React, { useRef, useState } from 'react';

// Cursore (input range) che non cambia valore quando si scorre la pagina col dito sopra di esso
// (problema 23, 21/12/2026). Durante un tocco il valore resta solo "in prova": si salva quando
// il dito si alza o appena il gesto risulta orizzontale (da lì cambia dal vivo). Se il gesto è verticale (scorrimento) o il
// browser lo prende per scorrere la pagina (touchcancel), il valore torna com'era.
// Con mouse e tastiera il valore cambia subito come in un cursore normale.

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: number;
  onValueChange: (v: number) => void;
};

const SafeRange: React.FC<Props> = ({ value, onValueChange, style, ...rest }) => {
  const [draft, setDraft] = useState<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const decided = useRef<'h' | 'v' | null>(null);

  const reset = () => {
    start.current = null;
    decided.current = null;
    setDraft(null);
  };

  return (
    <input
      {...rest}
      type="range"
      value={draft ?? value}
      style={{ touchAction: 'pan-y', ...style }}
      onTouchStart={e => {
        const t = e.touches[0];
        start.current = { x: t.clientX, y: t.clientY };
        decided.current = null;
      }}
      onTouchMove={e => {
        if (!start.current || decided.current) return;
        const t = e.touches[0];
        const dx = Math.abs(t.clientX - start.current.x);
        const dy = Math.abs(t.clientY - start.current.y);
        if (dx < 8 && dy < 8) return;
        decided.current = dy > dx ? 'v' : 'h';
        if (decided.current === 'v') setDraft(null);
        // Gesto orizzontale: da qui il valore cambia dal vivo
        else if (draft !== null) { onValueChange(draft); setDraft(null); }
      }}
      onTouchEnd={() => {
        // Tocco breve senza movimento o trascinamento orizzontale: il valore si salva
        if (decided.current !== 'v' && draft !== null && draft !== value) onValueChange(draft);
        reset();
      }}
      onTouchCancel={reset}
      onChange={e => {
        const v = Number(e.target.value);
        if (start.current && decided.current !== 'h') {
          if (decided.current !== 'v') setDraft(v);
        } else {
          onValueChange(v);
        }
      }}
    />
  );
};

export default SafeRange;
