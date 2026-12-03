#!/bin/bash
set -euo pipefail
git init -q -b main
mkdir -p src test
printf '{"name":"blog","private":true}\n' > package.json
printf '# blog\n' > README.md
git -c user.name=eval -c user.email=eval@example.com add -A && git -c user.name=eval -c user.email=eval@example.com commit -qm init
