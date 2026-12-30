// Permessi dell'app, chiesti tutti insieme al primo avvio (richiesta del proprietario, 30/12/2026). Android: AppPermissionsPlugin.java,
// dall'APK 1.1.9. Chi nega usa l'app lo stesso: ogni funzione chiede di nuovo il suo quando serve.
import { Capacitor, registerPlugin } from '@capacitor/core';

export type PermissionId = 'location' | 'notifications' | 'steps' | 'battery';
/** steps manca se il telefono non conta i passi. powerSave: risparmio energetico del telefono acceso adesso */
export type PermissionStatus = Partial<Record<PermissionId, boolean>> & { powerSave?: boolean; blocked?: boolean };

export const PERMISSIONS: { id: PermissionId; label: string; why: string }[] = [
  { id: 'location', label: 'Posizione precisa', why: 'Vederti sulla mappa e registrare l\'uscita' },
  { id: 'notifications', label: 'Notifiche', why: 'Avvisi meteo, fuori percorso e uscita in corso' },
  { id: 'steps', label: 'Attività fisica', why: 'Contare i passi durante l\'uscita' },
  { id: 'battery', label: 'Batteria senza restrizioni', why: 'Scaricare mappe e ricevere avvisi anche a schermo spento' },
];

export const AppPermissions = registerPlugin<{
  status(): Promise<PermissionStatus>;
  ask(o: { what: PermissionId }): Promise<PermissionStatus>;
  openSettings(): Promise<void>;
}>('AppPermissions');
export const canAskPermissions = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('AppPermissions');

export const missing = (s: PermissionStatus): PermissionId[] => PERMISSIONS.filter(p => s[p.id] === false).map(p => p.id);
/** A schermo spento Android può fermare la rete dell'app: risparmio acceso e app non esclusa */
export const mayStopInBackground = (s: PermissionStatus): boolean => s.powerSave === true && s.battery === false;

const SEEN_KEY = 'proexplorer_permissions_seen_v1';
export const markPermissionsSeen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* memoria piena: si richiede al prossimo avvio */ } };
/** Una volta sola, e solo se manca qualcosa */
export async function shouldAskAtStart(): Promise<boolean> {
  if (!canAskPermissions() || localStorage.getItem(SEEN_KEY)) return false;
  const s = await AppPermissions.status().catch(() => null);
  return s !== null && missing(s).length > 0;
}
