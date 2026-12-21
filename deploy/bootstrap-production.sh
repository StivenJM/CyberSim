#!/usr/bin/env bash
set -euo pipefail

site=${1:-}
if [[ ! "$site" =~ ^https://[A-Za-z0-9][A-Za-z0-9.-]*$ ]]; then
  echo 'Uso: bash deploy/bootstrap-production.sh https://HOST_O_IP' >&2
  exit 1
fi
directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
output="$directory/env/production"
if [[ -e "$output" || -L "$output" ]]; then
  echo 'El entorno ya existe; no se regeneran sus credenciales.' >&2
  exit 1
fi
command -v openssl >/dev/null
umask 077
set -o noclobber
host=${site#https://}
content=$(while IFS= read -r line || [[ -n "$line" ]]; do
  line=${line%$'\r'}
  case "$line" in
    SITE_ADDRESS=*|FRONTEND_URL=*) printf '%s=%s\n' "${line%%=*}" "$site" ;;
    SITE_HOST=*) printf 'SITE_HOST=%s\n' "$host" ;;
    *=CAMBIAR_48_BYTES)
      secret=$(openssl rand -hex 48) || exit 1
      printf '%s=%s\n' "${line%%=*}" "$secret" ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$directory/env/production.example")
printf '%s\n' "$content" > "$output"
echo 'Entorno creado. Completa los proveedores externos necesarios en deploy/env/production.'
