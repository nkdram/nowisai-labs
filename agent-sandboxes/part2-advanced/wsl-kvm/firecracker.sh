#!/usr/bin/env bash
# Firecracker: boot-to-userspace time and snapshot restore. Run as root inside WSL2 Ubuntu with /dev/kvm.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; W=/root/work/fc; mkdir -p $W; cd $W
[ -c /dev/kvm ] || { echo "no /dev/kvm"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq >/dev/null; apt-get install -y -qq curl squashfs-tools e2fsprogs python3 >/dev/null
ARCH="$(uname -m)"
if [ ! -x firecracker ]; then
  rel="https://github.com/firecracker-microvm/firecracker/releases"
  latest=$(basename "$(curl -fsSLI -o /dev/null -w %{url_effective} ${rel}/latest)")
  curl -fsSL "${rel}/download/${latest}/firecracker-${latest}-${ARCH}.tgz" | tar -xz
  mv release-${latest}-${ARCH}/firecracker-${latest}-${ARCH} firecracker; echo "$latest" > VERSION
fi
S3="https://s3.amazonaws.com/spec.ccfc.min"
if [ ! -f vmlinux ]; then
  P=$(curl -fsSL "$S3?list-type=2&prefix=firecracker-ci/&delimiter=/" | grep -oP "(?<=<Prefix>)firecracker-ci/[0-9]{8}-[^/]+/(?=</Prefix>)" | sort | tail -1)
  K=$(curl -fsSL "$S3?list-type=2&prefix=${P}${ARCH}/vmlinux-" | grep -oP "(?<=<Key>)(${P}${ARCH}/vmlinux-[0-9]+\.[0-9]+\.[0-9]{1,3})(?=</Key>)" | sort -V | tail -1)
  curl -fsSL -o vmlinux "$S3/$K"; echo "$K" > KERNEL
  U=$(curl -fsSL "$S3?list-type=2&prefix=${P}${ARCH}/ubuntu-" | grep -oP "(?<=<Key>)(${P}${ARCH}/ubuntu-[0-9]+\.[0-9]+\.squashfs)(?=</Key>)" | sort -V | tail -1)
  curl -fsSL -o rootfs.squashfs "$S3/$U"; echo "$U" > ROOTFS
fi
if [ ! -f rootfs.ext4 ]; then
  rm -rf sq && unsquashfs -q -d sq rootfs.squashfs
  # probe init: print a marker with uptime, then tick once a second so a snapshot can be checked for continuity
  cat > sq/probe.sh <<'P'
#!/bin/sh
mount -t proc proc /proc 2>/dev/null
echo "FC_USERSPACE_READY uptime=$(cut -d' ' -f1 /proc/uptime)"
i=0
while true; do i=$((i+1)); echo "TICK $i"; sleep 1; done
P
  chmod +x sq/probe.sh; truncate -s 512M rootfs.ext4; mkfs.ext4 -q -d sq -F rootfs.ext4; rm -rf sq
fi
echo "firecracker $(cat VERSION 2>/dev/null) kernel $(cat KERNEL) rootfs $(cat ROOTFS)"
python3 "$HERE/fc_run.py" "$W" | tee "$HERE/firecracker-out.txt"
