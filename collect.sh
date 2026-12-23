#!/bin/sh
# Run via DSM Task Scheduler as the same account as the project. No root required.
set -eu
umask 077
cd "$(dirname "$0")"
dest=./telemetry
mkdir -p "$dest"
tmp=$(mktemp "$dest/.snapshot.XXXXXX")
trap 'rm -f "$tmp"' EXIT
{
 date +timestamp=%s
 awk -F= '$1 ~ /^(productversion|buildnumber|smallfixnumber)$/ {gsub(/"/,"",$2); if ($2 ~ /^[0-9.]+$/) print $1 "=" $2}' /etc.defaults/VERSION
 awk '{print "uptime=" int($1)}' /proc/uptime
 awk '/^MemTotal:/{t=$2}/^MemAvailable:/{a=$2}END{if(t && a)print "memory=" int(100*(t-a)/t) "\nram=" t}' /proc/meminfo
 sample(){ awk '/^cpu /{print $2+$3+$4+$5+$6+$7+$8+$9,$5+$6;exit}' /proc/stat; }
 traffic(){ awk 'NR>2 && $1!="lo:" {r+=$2;t+=$10} END{if(NR>2)printf "%.0f %.0f",r,t}' /proc/net/dev; }
 if [ -r /proc/net/dev ]; then before=$(traffic); fi
 a=$(sample); sleep 1; b=$(sample)
 if [ -n "${before:-}" ]; then
   echo "$before $(traffic)" | awk 'NF==4 && $3>=$1 && $4>=$2 {printf "rx=%.0f\ntx=%.0f\n",$3-$1,$4-$2}'
 fi
 # Optional, existing access only. Never grant Docker access just for this task.
 if [ "${COLLECT_CONTAINERS:-0}" = 1 ] && command -v docker >/dev/null &&
    inventory=$(docker ps -a --format '{{.Names}},{{.State}},{{.Status}}' 2>/dev/null); then
   echo containers=ok
   printf '%s\n' "$inventory" | awk -F, '$1~/^[a-zA-Z0-9_.-]+$/ && $2~/^[a-z]+$/ {
     split($3,a,/ [(]/); print "container=" $1 "," $2 "," ($2=="running"?a[1]:"")
   }'
   if command -v timeout >/dev/null; then
     timeout 10 docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' 2>/dev/null |
       awk -F, '{split($3,m," / ");print "usage=" $1 "," $2 "," m[1]}'
   fi
 fi
 echo "$a $b" | awk '$3>$1 {print "cpu=" int(100*(1-($4-$2)/($3-$1))+.5)}'
 for vol in /volume[0-9]*; do
   [ -d "$vol" ] || continue
   df -Pk "$vol" | awk 'NR==2 && $NF ~ /^\/volume[0-9]+$/ {print "volume=" $NF "," $2 "," $3 "," $4}'
 done
 for proto in tcp tcp6 udp udp6; do
   [ -r /proc/net/$proto ] || continue
   awk -v p="$proto" 'NR>1 && ((p~/tcp/ && $4=="0A")||(p~/udp/ && $4=="07")) {split($2,v,":");if(!(length(v[1])==8 && v[1]~/7F$/) && v[1]!="00000000000000000000000001000000")print "socket=" p "," v[2]}' /proc/net/$proto
   echo "read=$proto"
 done
 for pkg in /var/packages/*/INFO; do
   [ -r "$pkg" ] || continue
   awk -F= '$1=="package"{n=$2}$1=="version"{v=$2}END{gsub(/"/,"",n);gsub(/"/,"",v);if(n~/^[a-zA-Z0-9_.+-]+$/ && v~/^[a-zA-Z0-9_.+-]+$/)print "package=" n "," v}' "$pkg"
 done
} > "$tmp"
if [ "${1:-}" = "--dry-run" ]; then cat "$tmp"; else mv "$tmp" "$dest/device.txt"; fi
