#!/usr/bin/env bash
# Upload the nix build output (./result) to Namecheap cPanel.
#
# Default protocol is explicit FTPS on port 21 (lftp URL ftp:// with
# ftp:ssl-force). Namecheap calls that FTPES. lftp's ftps:// scheme is
# implicit TLS on port 990, which Namecheap shared hosting does not use.
# SFTP uses port 21098 unless CPANEL_PORT is set (Namecheap shared hosting).
# The certificate chain is verified. The hostname is not: Namecheap's FTP
# certificate is for the server name, and CPANEL_HOST is often a different
# name for the same account.
set -euo pipefail
umask 077

protocol="$(printf '%s' "${CPANEL_PROTOCOL:-ftps}" | tr '[:upper:]' '[:lower:]')"
remote_dir="${CPANEL_REMOTE_DIR:-public_html}"
host="${CPANEL_HOST:-}"
user="${CPANEL_USERNAME:-}"
password="${LFTP_PASSWORD:-}"
port="${CPANEL_PORT:-}"

missing=()
[[ -z "$host" ]] && missing+=("CPANEL_HOST")
[[ -z "$user" ]] && missing+=("CPANEL_USERNAME")
[[ -z "$password" ]] && missing+=("CPANEL_PASSWORD")
if ((${#missing[@]} > 0)); then
  echo "Missing GitHub Actions secret(s): ${missing[*]}" >&2
  echo "Add them under Settings → Secrets and variables → Actions." >&2
  exit 1
fi

case "$protocol" in
  ftp | ftps | sftp) ;;
  *)
    echo "CPANEL_PROTOCOL must be ftp, ftps, or sftp." >&2
    exit 1
    ;;
esac

if [[ -z "$port" ]]; then
  case "$protocol" in
    ftp | ftps) port=21 ;;
    sftp) port=21098 ;;
  esac
fi

if ! [[ "$port" =~ ^[0-9]+$ ]] || ((10#$port < 1 || 10#$port > 65535)); then
  echo "CPANEL_PORT must be a TCP port." >&2
  exit 1
fi

if ! [[ "$host" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]]; then
  echo "CPANEL_HOST must be a hostname or IPv4 address, without a scheme or port." >&2
  exit 1
fi

if ! [[ "$user" =~ ^[A-Za-z0-9._@+-]+$ ]]; then
  echo "CPANEL_USERNAME must be a cPanel username or an FTP username like user@domain.com." >&2
  exit 1
fi

if [[ "$password" == *$'\n'* || "$password" == *$'\r'* ]]; then
  echo "CPANEL_PASSWORD must be a single line." >&2
  exit 1
fi

# Trim one trailing slash, then refuse empty, root, or parent-directory paths.
remote_dir="${remote_dir%/}"
if [[ -z "$remote_dir" || "$remote_dir" == "/" || "$remote_dir" == -* ]]; then
  echo "CPANEL_REMOTE_DIR must be a directory such as public_html, or . if the account is already in the web root." >&2
  exit 1
fi
if ! [[ "$remote_dir" =~ ^[A-Za-z0-9._/-]+$ ]]; then
  echo "CPANEL_REMOTE_DIR contains unsupported characters." >&2
  exit 1
fi
absolute=0
[[ "$remote_dir" == /* ]] && absolute=1
IFS='/' read -ra remote_parts <<<"$remote_dir"
index=0
for part in "${remote_parts[@]}"; do
  if ((absolute == 1 && index == 0 && ${#part} == 0)); then
    index=$((index + 1))
    continue
  fi
  if [[ "$remote_dir" == "." && "$part" == "." ]]; then
    index=$((index + 1))
    continue
  fi
  if [[ -z "$part" || "$part" == "." || "$part" == ".." ]]; then
    echo "CPANEL_REMOTE_DIR must not contain empty, '.' or '..' path segments." >&2
    exit 1
  fi
  index=$((index + 1))
done

if ! command -v lftp >/dev/null 2>&1; then
  echo "lftp is not installed." >&2
  exit 1
fi

if [[ ! -e result ]]; then
  echo "nix build did not produce ./result." >&2
  exit 1
fi
local_dir="$(realpath result)"
if [[ ! -f "${local_dir}/index.html" ]]; then
  echo "Build output has no index.html (${local_dir})." >&2
  exit 1
fi

lftp_quote() {
  local value=$1
  local escaped=${value//\\/\\\\}
  escaped=${escaped//\"/\\\"}
  printf '"%s"' "$escaped"
}

script_file=""
stage=""
cleaned=0
cleanup() {
  local status=$?
  if ((cleaned == 1)); then
    exit "$status"
  fi
  cleaned=1
  if [[ -n "$script_file" ]]; then
    rm -f "$script_file"
  fi
  if [[ -n "$stage" ]]; then
    rm -rf "$stage"
  fi
  exit "$status"
}
trap cleanup EXIT

# Nix dates every output file 1970-01-01 00:00:01, and lftp stores that
# timestamp with SITE UTIME. LiteSpeed serves HTML with that date, but
# text/css with it returns 500. A stylesheet with a normal modification
# time is served. Copy the build and stamp it so the upload is current.
stage="$(mktemp -d)"
cp -a "${local_dir}/." "$stage/"
chmod -R u+w "$stage"
find "$stage" -exec touch {} +

scheme="$protocol"
if [[ "$protocol" == "ftps" ]]; then
  scheme="ftp"
fi

script_file="$(mktemp)"
{
  printf '%s\n' \
    'set cmd:fail-exit yes' \
    'set net:max-retries 2' \
    'set net:timeout 30' \
    'set net:reconnect-interval-base 5' \
    'set net:connection-limit 1' \
    'set xfer:clobber on'
  case "$protocol" in
    ftps)
      printf '%s\n' \
        'set ftp:passive-mode on' \
        'set ftp:prefer-epsv no' \
        'set ftp:ssl-force yes' \
        'set ftp:ssl-protect-data yes' \
        'set ftp:ssl-protect-list yes' \
        'set ssl:verify-certificate yes' \
        'set ssl:check-hostname no'
      ;;
    ftp)
      printf '%s\n' \
        'set ftp:passive-mode on' \
        'set ftp:prefer-epsv no' \
        'set ftp:ssl-allow no'
      ;;
    sftp)
      printf '%s\n' 'set sftp:auto-confirm yes'
      ;;
  esac
  # One -u argument, split on the first comma. The password stays in this
  # mode-600 script and is not passed on the lftp command line.
  printf 'open -u %s %s\n' "$(lftp_quote "${user},${password}")" "${scheme}://${host}:${port}"
  printf 'lcd %s\n' "$(lftp_quote "$stage")"
  if [[ "$remote_dir" != "." ]]; then
    printf 'mkdir -p -f %s\n' "$(lftp_quote "$remote_dir")"
  fi
  printf 'cd %s\n' "$(lftp_quote "$remote_dir")"
  printf '%s\n' \
    'mirror --reverse --delete --verbose --parallel=1 --no-perms --exclude-glob cgi-bin/** --exclude-glob .well-known/** --exclude-glob .htaccess --exclude-glob .ftpquota . .'
  printf '%s\n' 'bye'
} >"$script_file"

chmod 600 "$script_file"
echo "Uploading ${local_dir} via ${protocol} to ${host}:${port}/${remote_dir}"
lftp -f "$script_file"
