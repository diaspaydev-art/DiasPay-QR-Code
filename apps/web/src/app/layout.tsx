import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Inter } from 'next/font/google';
import localFont from 'next/font/local';

import { t } from '@/i18n';
import { tokensCss } from '@/lib/tokens';
import './globals.css';

const inter = Inter({ subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--font-inter' });
// Titres (charte v2) : Poppins, SIL OFL 1.1, fichiers embarqués (src/app/fonts, licence à côté) : aucun appel réseau.
const poppins = localFont({
  src: [
    { path: './fonts/Poppins-SemiBold.woff2', weight: '600', style: 'normal' },
    { path: './fonts/Poppins-Bold.woff2', weight: '700', style: 'normal' },
    { path: './fonts/Poppins-BoldItalic.woff2', weight: '700', style: 'italic' },
  ],
  display: 'swap',
  variable: '--font-poppins',
});

export const metadata: Metadata = {
  title: t('app.titleShort'),
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce posé par le proxy (CSP stricte) : seule la feuille des variables de la charte est en ligne.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="fr" className={`${inter.variable} ${poppins.variable}`}>
      <head>
        <style nonce={nonce} dangerouslySetInnerHTML={{ __html: tokensCss() }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
