import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

/**
 * Logo v2 pour le reçu PDF (expo-print n’a pas accès aux assets de l’application : l’image est incluse en data URI).
 * Sur le web, l’adresse servie par Metro suffit (le reçu s’ouvre dans une fenêtre du même site).
 * En cas d’échec, `undefined` : le reçu garde le nom de la marque en texte, jamais une image cassée.
 */
export async function receiptLogoSrc(): Promise<string | undefined> {
  try {
    const asset = Asset.fromModule(require('../../../assets/brand/logo.png'));
    await asset.downloadAsync();
    if (Platform.OS === 'web') return asset.uri;
    if (!asset.localUri) return undefined;
    return `data:image/png;base64,${await new File(asset.localUri).base64()}`;
  } catch {
    return undefined;
  }
}
