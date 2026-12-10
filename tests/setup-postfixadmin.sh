#!/usr/bin/env bash
# Set up a throwaway PostfixAdmin with SQLite for tests/e2e.mjs and serve it
# on http://127.0.0.1:8089. Requires git, composer, sqlite3 and PHP with pdo_sqlite.
set -euo pipefail

target="${1:-$(dirname "$0")/.postfixadmin}"

if [ ! -d "$target" ]; then
	git clone --depth 1 -q https://github.com/postfixadmin/postfixadmin.git "$target"
fi

cd "$target"
composer install --no-dev --no-interaction -q
mkdir -p templates_c
rm -f test.db
touch test.db

cat > config.local.php <<'EOF'
<?php
$CONF['configured'] = true;
$CONF['database_type'] = 'sqlite';
$CONF['database_name'] = __DIR__ . '/test.db';
$CONF['setup_password'] = password_hash('setup-pass-123', PASSWORD_DEFAULT);
$CONF['encrypt'] = 'php_crypt';
$CONF['emailcheck_resolve_domain'] = 'NO';
EOF

(cd public && php upgrade.php > /dev/null)
scripts/postfixadmin-cli domain add example.com --aliases 0 --mailboxes 0 > /dev/null
scripts/postfixadmin-cli domain add example.org --aliases 0 --mailboxes 0 > /dev/null
scripts/postfixadmin-cli admin add admin@example.com --password 'Secret-pass-123' --password2 'Secret-pass-123' --superadmin 1 --active 1 > /dev/null
scripts/postfixadmin-cli admin add domadmin@example.org --password 'Domain-pass-123' --password2 'Domain-pass-123' --superadmin 0 --active 1 --domains example.org > /dev/null
scripts/postfixadmin-cli alias add existing@example.com --goto 'someone@example.net' --active 1 > /dev/null

echo "PostfixAdmin running on http://127.0.0.1:8089 (Ctrl+C to stop)"
exec php -S 127.0.0.1:8089 -t public
