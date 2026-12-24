// Simbolo di un tipo di punto nelle liste: lo stesso della goccia e della mappa (services/mapImages.ts, poiGlyph).
import { poiGlyph } from '../services/mapImages.ts';

export function KindIcon({ kind, size = 20, className = '' }: { kind: string; size?: number; className?: string }) {
  return (
    <svg data-kind-icon={kind} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      className={`shrink-0 ${className}`} dangerouslySetInnerHTML={{ __html: poiGlyph(kind).paths }} />
  );
}
