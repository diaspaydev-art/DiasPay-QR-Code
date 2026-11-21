import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { safeName } from './fileName';

/**
 * Lot C (T3, décision 4) : un PDF s’ouvre dans le lecteur du téléphone, sans paquet supplémentaire. Le fichier est copié dans
 * le cache de l’application (l’adresse signée, valable une minute, n’est jamais confiée au navigateur), puis proposé au système
 * (« Ouvrir avec… »). Web : nouvel onglet.
 */
export async function openInPhoneReader(url: string, name: string, mimeType: string): Promise<void> {
  if (Platform.OS === 'web') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  let uri = url;
  if (!url.startsWith('file:')) {
    const dir = new Directory(Paths.cache, 'pieces');
    if (!dir.exists) dir.create({ intermediates: true });
    const target = new File(dir, safeName(name, mimeType));
    if (target.exists) target.delete();
    uri = (await File.downloadFileAsync(url, target)).uri;
  }
  await Sharing.shareAsync(uri, { mimeType, ...(mimeType === 'application/pdf' ? { UTI: 'com.adobe.pdf' } : {}) });
}
