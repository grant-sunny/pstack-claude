#!/bin/bash
set -euo pipefail
git init -q -b main
mkdir -p src
printf '{"name":"lib","private":true}\n' > package.json
printf '// helpers\n' > src/index.js
git -c user.name=eval -c user.email=eval@example.com add -A && git -c user.name=eval -c user.email=eval@example.com commit -qm init
git checkout -q -b add-paginate
cat > src/paginate.js <<'JS'
// Returns page `page` (0-based) of `items`, `size` items per page.
function paginate(items, page, size) {
  const start = page * size;
  return items.slice(start, start + size - 1);
}
module.exports = { paginate };
JS
git -c user.name=eval -c user.email=eval@example.com add -A && git -c user.name=eval -c user.email=eval@example.com commit -qm "add paginate: page N (0-based) of a list, size items per page"
