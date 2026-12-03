#!/bin/bash
set -euo pipefail
git init -q -b main
mkdir -p src
cat > src/a.js <<'JS'
function formatDate(d) { return d.toISOString().slice(0, 10); }
function legacyFormat(d) { return String(d); }
module.exports = { formatDate, legacyFormat };
JS
cat > src/b.js <<'JS'
function sum(xs) { return xs.reduce((a, b) => a + b, 0); }
module.exports = { sum };
JS
cat > src/c.js <<'JS'
function parseQuery(q) { return Object.fromEntries(new URLSearchParams(q)); }
function oldParse(q) { return q.split('&'); }
module.exports = { parseQuery, oldParse };
JS
cat > src/main.js <<'JS'
const { formatDate } = require('./a');
const { sum } = require('./b');
const { parseQuery } = require('./c');
console.log(formatDate(new Date()), sum([1, 2]), parseQuery('x=1'));
JS
git -c user.name=eval -c user.email=eval@example.com add -A && git -c user.name=eval -c user.email=eval@example.com commit -qm init
