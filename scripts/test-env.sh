#!/usr/bin/env bash
# Suites de test contre le projet Supabase de développement : mot de passe des comptes de test lu à UN SEUL endroit,
# la variable d’environnement E2E_STAFF_PASSWORD fournie par celui qui lance la suite (depuis la racine :
# `( set -a; . ./.env.local; set +a; pnpm test:supabase )`). Le fichier de l’application ne fournit que l’URL et la clé
# publique : une valeur E2E_STAFF_PASSWORD qu’il contiendrait est ignorée (signalée, jamais affichée).
#
#   scripts/test-env.sh <fichier .env.local de l’application> <commande…>
set -euo pipefail
if [ -z "${E2E_STAFF_PASSWORD:-}" ]; then
  echo "E2E_STAFF_PASSWORD absent de l’environnement. Depuis la racine : ( set -a; . ./.env.local; set +a; <commande> )" >&2
  exit 2
fi
password="$E2E_STAFF_PASSWORD"
file="$1"; shift
if [ -f "$file" ]; then
  set -a; . "$file"; set +a
  if [ "${E2E_STAFF_PASSWORD:-}" != "$password" ]; then
    echo "Attention : $file définit une autre valeur de E2E_STAFF_PASSWORD ; elle est ignorée (seule compte celle de .env.local à la racine)." >&2
  fi
fi
export E2E_STAFF_PASSWORD="$password"
export SUPABASE_TEST_URL="${SUPABASE_TEST_URL:-${EXPO_PUBLIC_SUPABASE_URL:-}}"
export SUPABASE_TEST_ANON_KEY="${SUPABASE_TEST_ANON_KEY:-${EXPO_PUBLIC_SUPABASE_ANON_KEY:-}}"
exec "$@"
