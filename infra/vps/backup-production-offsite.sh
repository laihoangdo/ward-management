#!/usr/bin/env bash
# Daily encrypted production backup with offsite delivery; never uploads plaintext.
set -euo pipefail
umask 077
[[ ${EUID} -eq 0 ]] || exit 1
exec 8>/run/lock/police-production-offsite.lock
flock -n 8 || exit 1
backup=$(/opt/police-management/production/backup-production-local.sh)
python3 /opt/police-management/production/upload-production-backup.py "$backup"

# Local retention, only after this run's upload succeeded (set -e stops above otherwise): remove local archives older
# than 7 days that have an offsite upload receipt. The newest archive is always kept; receipts are kept as the record.
keep_days=7
archives=/var/backups/police-management
receipts=/var/lib/police-management/production-backup-receipts
newest=$(find "$archives" -maxdepth 1 -type f -name 'production-*.tar.gz.gpg' -printf '%T@ %p\n' | sort -n | tail -n 1 | cut -d ' ' -f 2-)
while IFS= read -r -d '' old; do
    [[ "$old" == "$newest" ]] && continue
    [[ -s "$receipts/$(basename -- "$old").receipt.json" ]] || continue
    rm -f -- "$old" "$old.sha256"
done < <(find "$archives" -maxdepth 1 -type f -name 'production-*.tar.gz.gpg' -mmin +$((keep_days * 1440)) -print0)
