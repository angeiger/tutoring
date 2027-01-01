<?php
/** Small helpers: configuration, text cleaning, time, client address. */

declare(strict_types=1);

/** Configuration: config.php merged with the optional, git-ignored config.local.php. */
function ec_config(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $cfg = require EC_BACKEND_DIR . '/config.php';
        $local = EC_BACKEND_DIR . '/config.local.php';
        if (is_file($local)) {
            $override = require $local;
            if (is_array($override)) {
                $cfg = array_replace_recursive($cfg, $override);
            }
        }
    }
    return $cfg;
}

/**
 * Dev mode = do not send mails, write them to backend/dev-mail.log.
 * Automatic only when the request is for localhost AND comes from a loopback address:
 * a forged Host header alone must never switch a live server into dev mode.
 */
function ec_is_dev(): bool
{
    $env = getenv('EINFACHCHEMIE_DEV');
    if ($env === '1' || $env === '0') {
        return $env === '1';
    }
    $cfg = ec_config()['dev_mode'];
    if (is_bool($cfg)) {
        return $cfg;
    }
    $addr = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $loopback = $addr === '::1' || str_starts_with($addr, '127.');
    // Both the server's idea of its name and the Host header must be local.
    $isLocal = static function (string $h): bool {
        $h = strtolower($h);
        $h = preg_replace('/:\d+$/', '', $h) ?? $h;   // strip the port (for "[::1]:8000" this leaves "[::1]")
        return in_array($h, ['localhost', '127.0.0.1', '::1', '[::1]'], true);
    };
    $localHost = $isLocal((string) ($_SERVER['SERVER_NAME'] ?? ''))
        && $isLocal((string) ($_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? ''));
    return $localHost && $loopback;
}

/** Number of Unicode code points (no mbstring needed). Input must be valid UTF-8. */
function ec_length(string $s): int
{
    return strlen(preg_replace('/[\x80-\xBF]/', '', $s) ?? $s);
}

function ec_is_utf8(string $s): bool
{
    return preg_match('//u', $s) === 1;
}

/** Trim ASCII and Unicode white space (including non-breaking spaces). */
function ec_trim(string $s): string
{
    return preg_replace('/^[\s\x{00A0}\x{200B}]+|[\s\x{00A0}\x{200B}]+$/u', '', $s) ?? $s;
}

/** Line breaks and other control characters, including the Unicode line separators. */
function ec_has_control_chars(string $s): bool
{
    return preg_match('/[\x00-\x1F\x7F\x{0085}\x{2028}\x{2029}]/u', $s) === 1;
}

function ec_has_line_break(string $s): bool
{
    return preg_match('/[\r\n\x{0085}\x{2028}\x{2029}]/u', $s) === 1;
}

/** Raw POST value: string, or null when absent or not a plain string (arrays are rejected). */
function ec_post(string $key): ?string
{
    $v = $_POST[$key] ?? null;
    return is_string($v) ? $v : null;
}

/** Escape for HTML text and attribute values. */
function ec_h(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function ec_berlin_now(): DateTimeImmutable
{
    return new DateTimeImmutable('now', new DateTimeZone('Europe/Berlin'));
}

/** "01.01.2027, 14:23:05 Uhr (MEZ)" */
function ec_format_time(DateTimeImmutable $t): string
{
    $zone = $t->format('I') === '1' ? 'MESZ' : 'MEZ';
    return $t->format('d.m.Y, H:i:s') . ' Uhr (' . $zone . ')';
}

/** Client address; IPv6 is reduced to its /64 prefix. Empty string if unknown. */
function ec_client_ip(): string
{
    $addr = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $bin = @inet_pton($addr);
    if ($bin !== false && strlen($bin) === 16) {
        return bin2hex(substr($bin, 0, 8));
    }
    return $addr;
}
