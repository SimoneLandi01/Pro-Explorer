// Esporta un file di testo (GPX, backup JSON).
// Nel browser lo scarica con un link; nell'APK il download dei link non esiste, quindi il file
// viene scritto nella cache dell'app e si apre il menu "Condividi" di Android (Drive, WhatsApp,
// File, email...), da cui l'utente sceglie dove salvarlo o a chi mandarlo.
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export type ExportResult = 'downloaded' | 'shared' | 'cancelled';

const isShareCancel = (err: unknown) =>
  /cancel/i.test(String((err as { message?: string })?.message ?? err));

export async function exportTextFile(filename: string, content: string, mimeType: string): Promise<ExportResult> {
  if (!Capacitor.isNativePlatform()) {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return 'downloaded';
  }

  const { uri } = await Filesystem.writeFile({
    path: `export/${filename}`,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  });
  try {
    await Share.share({ title: filename, files: [uri], dialogTitle: 'Salva o invia il file' });
    return 'shared';
  } catch (err) {
    if (isShareCancel(err)) return 'cancelled';
    throw err;
  }
}

/** Nome di file sicuro: minuscole, cifre e trattini bassi. */
export const safeFileName = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'file';
