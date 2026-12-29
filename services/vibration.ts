// Vibrazione breve quando si sceglie un punto sulla mappa (richiesta 36). Un comando solo per tutta l'app:
// la scelta sta in Impostazioni › Mappa (vibrateOnPoint) e la passa App.tsx.
let enabled = true;
export const setPointVibration = (on: boolean) => { enabled = on; };

const buzz = (): boolean => {
  try { return navigator.vibrate?.(40) !== false; } catch { return true; } // il telefono non vibra: la scheda si apre lo stesso
};

let last = 0;
export const vibrateOnPoint = () => {
  // Una scelta sola, un colpetto solo: tenendo premuto su un rifugio la chiedono sia il gesto sia la scheda che si apre
  if (!enabled || Date.now() - last < 300) return;
  last = Date.now();
  if (buzz()) return;
  // Dopo l'avvio Android System WebView rifiuta finché il dito non si è alzato una volta:
  // se il primo gesto è una pressione prolungata, il colpetto arriva appena si alza il dito (difetto 169)
  const asked = Date.now();
  window.addEventListener('touchend', () => { if (enabled && Date.now() - asked < 5000) buzz(); }, { once: true, capture: true });
};
