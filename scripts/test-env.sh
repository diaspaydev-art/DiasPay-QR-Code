#!/usr/bin/env bash
# Suites de test contre le projet Supabase de développement : mot de passe des comptes de test lu à UN SEUL endroit,
# E2E_STAFF_PASSWORD : celui de l’environnement s’il est fourni, sinon celui du .env.local à la racine du dépôt (lu dans
# un sous-shell : seule cette variable en est reprise). `pnpm test:supabase` suffit donc depuis la racine. Le fichier de
# l’application ne fournit que l’URL et la clé publique : une valeur E2E_STAFF_PASSWORD qu’il contiendrait est ignorée
# (signalée, jamais affichée).
#
#   scripts/test-env.sh <fichier .env.local de l’application> <commande…>
set -euo pipefail
root_env="$(cd "$(dirname "$0")/.." && pwd)/.env.local"
if [ -z "${E2E_STAFF_PASSWORD:-}" ] && [ -f "$root_env" ]; then
  E2E_STAFF_PASSWORD="$(set -a; . "$root_env"; set +a; printf '%s' "${E2E_STAFF_PASSWORD:-}")"
fi
if [ -z "${E2E_STAFF_PASSWORD:-}" ]; then
  echo "E2E_STAFF_PASSWORD absent de l’environnement et du .env.local à la racine (voir .env.example)." >&2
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
