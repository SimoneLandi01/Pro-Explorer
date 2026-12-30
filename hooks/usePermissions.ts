// Stato dei permessi, riletto quando si torna nell'app dalle pagine di Android
import { useCallback, useEffect, useState } from 'react';
import { AppPermissions, canAskPermissions, missing, type PermissionId, type PermissionStatus } from '../services/appPermissions.ts';

export function usePermissions() {
  const [status, setStatus] = useState<PermissionStatus>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!canAskPermissions()) return;
    const read = () => { if (!document.hidden) AppPermissions.status().then(setStatus).catch(() => {}); };
    read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('focus', read);
    return () => { document.removeEventListener('visibilitychange', read); window.removeEventListener('focus', read); };
  }, []);

  /** Un permesso toccato da solo: se Android non mostra più la domanda si apre la sua pagina */
  const ask = useCallback(async (what: PermissionId) => {
    setBusy(true);
    try {
      const s = await AppPermissions.ask({ what });
      setStatus(s);
      if (s.blocked && s[what] === false) await AppPermissions.openSettings();
    } catch (e) { console.warn('Permesso non chiesto:', e); } finally { setBusy(false); }
  }, []);
  /** Tutti quelli che mancano, uno dopo l'altro: un no non ferma gli altri */
  const askAll = useCallback(async () => {
    setBusy(true);
    try {
      let s = await AppPermissions.status();
      for (const what of missing(s)) s = await AppPermissions.ask({ what });
      setStatus(s);
      return missing(s).length === 0;
    } catch (e) { console.warn('Permessi non chiesti:', e); return false; } finally { setBusy(false); }
  }, []);
  return { status, busy, ask, askAll };
}
