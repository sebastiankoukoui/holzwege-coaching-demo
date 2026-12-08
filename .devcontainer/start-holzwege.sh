#!/usr/bin/env bash
set -eu
port=8778
if python src/holzwege/server.py --check-port "$port"; then
    exit 0
fi
nohup python -u src/holzwege/server.py --port "$port" > /tmp/holzwege-preview.log 2>&1 < /dev/null &
server_pid=$!
for attempt in {1..30}; do
    if python src/holzwege/server.py --check-port "$port"; then
        exit 0
    fi
    if ! kill -0 "$server_pid" 2>/dev/null; then
        break
    fi
    sleep 1
done
cat /tmp/holzwege-preview.log >&2
exit 1
