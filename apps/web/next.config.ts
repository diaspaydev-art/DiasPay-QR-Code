import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { assertBuildEnv } from './src/lib/buildEnv';
import { STATIC_SECURITY_HEADERS } from './src/lib/security';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Paquets du monorepo publiés en TypeScript.
  transpilePackages: ['@diaspay/domain', '@diaspay/ui-tokens', '@diaspay/api-client'],
  // En-têtes fixes sur toutes les réponses ; la CSP à nonce est posée par le proxy (src/proxy.ts).
  async headers() {
    return [{ source: '/:path*', headers: [...STATIC_SECURITY_HEADERS] }];
  },
};

// Pendant `next build` seulement (les fichiers .env sont déjà chargés) : variables publiques obligatoires.
export default function nextConfig(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) assertBuildEnv(process.env);
  return config;
}
