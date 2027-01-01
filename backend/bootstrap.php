<?php
/**
 * Loads configuration and helpers. Included by public/anfrage.php and public/widerruf.php.
 * Everything here is written for PHP 8.1+ (the hosting plan runs 8.1 or newer).
 */

declare(strict_types=1);

define('EC_BACKEND_DIR', __DIR__);

foreach (['util', 'store', 'mail', 'page', 'anfrage', 'widerruf'] as $ec_part) {
    require __DIR__ . '/lib/' . $ec_part . '.php';
}
unset($ec_part);
