#!/usr/bin/env bash
# Run on the VPS host as superuser. Adds a 2 GiB swapfile if missing.
set -euo pipefail

SWAPFILE=/swapfile
SIZE_GB=2

if swapon --show | grep -q "${SWAPFILE}"; then
  echo "Swap already active at ${SWAPFILE}"
  free -h
  exit 0
fi

if [[ ! -f "${SWAPFILE}" ]]; then
  fallocate -l "${SIZE_GB}G" "${SWAPFILE}" || dd if=/dev/zero of="${SWAPFILE}" bs=1M count=$((SIZE_GB * 1024))
  chmod 600 "${SWAPFILE}"
  mkswap "${SWAPFILE}"
fi

swapon "${SWAPFILE}"

if ! grep -q "${SWAPFILE}" /etc/fstab; then
  echo "${SWAPFILE} none swap sw 0 0" >> /etc/fstab
fi

echo "Swap enabled:"
free -h
