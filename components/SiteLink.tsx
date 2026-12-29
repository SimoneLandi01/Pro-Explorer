import React from 'react';
import { useOnline } from '../hooks/useOnline.ts';
import { NEEDS_NET, OFF_LOOK } from './PanelUi.tsx';

/** Pulsante o scritta che apre un sito. Senza rete resta al suo posto, grigio e con il motivo (richiesta 24).
 *  Telefono, SMS e note di licenza non passano da qui. */
export default function SiteLink({ children, className = '', ...link }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  if (useOnline()) return <a {...link} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
  const { href, title, ...rest } = link;
  return (
    <span {...rest} role="link" aria-disabled="true" className={`${className} ${OFF_LOOK}`}>
      {children} <span className="whitespace-nowrap text-[10px] font-normal">{NEEDS_NET}</span>
    </span>
  );
}
