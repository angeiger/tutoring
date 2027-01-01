<?php
/**
 * Withdrawal handler (POST only, two steps). The logic lives in backend/, outside the document root.
 * If the host's open_basedir blocks ../backend, the same files may sit in ./_private instead.
 */

declare(strict_types=1);

ini_set('display_errors', '0');

foreach ([__DIR__ . '/../backend/bootstrap.php', __DIR__ . '/_private/bootstrap.php'] as $ec_boot) {
    if (@is_file($ec_boot)) {
        define('EC_DOCROOT', __DIR__);
        require $ec_boot;
        ec_handle_withdrawal();
    }
}

// Backend not found: plain answer that still names the way around the form.
http_response_code(500);
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
echo "Dein Widerruf wurde nicht gesendet, weil der Server ihn gerade nicht verarbeiten kann. Du kannst ihn per E-Mail erklären: kontakt@einfachchemie.de\n";
