<?php
/**
 * Runtime data: a private directory, a generated secret and the rate limiter.
 * Nothing about enquiries is stored. The rate limiter keeps only hashed client
 * addresses with a salt that changes every day.
 */

declare(strict_types=1);

/**
 * Writable directory for runtime data: backend/data/, else a private folder in the
 * system temp directory, else null (callers then skip the feature or fail clearly).
 */
function ec_data_dir(): ?string
{
    static $dir = false;
    if ($dir !== false) {
        return $dir;
    }
    $dir = null;
    $primary = EC_BACKEND_DIR . '/data';
    if (ec_usable_dir($primary, false)) {
        return $dir = $primary;
    }
    $fallback = rtrim(sys_get_temp_dir(), '/\\') . '/einfachchemie-' . substr(sha1(EC_BACKEND_DIR), 0, 12);
    if (ec_usable_dir($fallback, true)) {
        return $dir = $fallback;
    }
    return $dir;
}

/** Creates the directory if needed (mode 0700). In shared temp space also checks the owner. */
function ec_usable_dir(string $path, bool $mustBeOurs): bool
{
    if (!is_dir($path)) {
        @mkdir($path, 0700, true);
    }
    if (!is_dir($path) || !is_writable($path)) {
        return false;
    }
    if ($mustBeOurs) {
        $me = function_exists('posix_geteuid') ? posix_geteuid() : getmyuid();
        if (fileowner($path) !== $me) {
            return false;
        }
    }
    return true;
}

/** Secret for withdrawal tokens, generated on first use. Null if it cannot be stored. */
function ec_secret(): ?string
{
    static $secret = false;
    if ($secret !== false) {
        return $secret;
    }
    $secret = null;
    $dir = ec_data_dir();
    if ($dir === null) {
        return null;
    }
    $file = $dir . '/secret.key';
    $read = static function () use ($file): ?string {
        $v = @file_get_contents($file);
        return is_string($v) && strlen(trim($v)) >= 64 ? trim($v) : null;
    };
    $secret = $read();
    if ($secret === null) {
        // Missing, empty or truncated file: heal it. One process at a time (lock), the new key is
        // written to a temporary file, checked, and moved into place in one step, so nobody ever
        // reads a half-written key. After the lock the file is read again: whoever was first wins.
        $lock = @fopen($dir . '/secret.lock', 'c');
        if ($lock !== false && flock($lock, LOCK_EX)) {
            $secret = $read();
            if ($secret === null) {
                $new = bin2hex(random_bytes(32));
                $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
                $old = umask(0077);
                $written = @file_put_contents($tmp, $new);
                umask($old);
                if ($written === strlen($new) && @file_get_contents($tmp) === $new && @rename($tmp, $file)) {
                    $secret = $read();
                } else {
                    @unlink($tmp);
                }
            }
            flock($lock, LOCK_UN);
        }
        if ($lock !== false) {
            fclose($lock);
        }
    }
    return $secret;
}

/**
 * Rate limit for the calling client (hashed address). Returns true if the client may proceed.
 * $record = true counts this hit in the same locked step as the check, so parallel requests
 * cannot all slip through. No storage available: the limit is skipped (returns true).
 */
function ec_rate_limit(string $bucket, bool $record): bool
{
    return ec_rate_apply([[$bucket, ec_client_ip()]], $record);
}

/** Housekeeping on every call of a handler: drops hashes older than one hour. */
function ec_rate_purge(): void
{
    ec_rate_apply(null, false);
}

/**
 * Core of the rate limiter. $checks are [bucket, subject] pairs (subject: client address,
 * recipient address or a fixed word). All pairs must be under their limit; if so and $record
 * is true, all of them are counted, otherwise none. null = only clean up.
 *
 * Every call first deletes all hashes whose newest hit is older than the longest window
 * (one hour): they no longer limit anybody and must not be kept. Only hashes of
 * (daily salt + bucket + subject) are stored, never the subject itself. When nothing is
 * left the file stays empty (no hashes, the salt is gone with the next day's start).
 *
 * @param list<array{0:string,1:string}>|null $checks
 */
function ec_rate_apply(?array $checks, bool $record): bool
{
    $cfg = ec_config()['rate'];
    $dir = ec_data_dir();
    if ($dir === null) {
        return true;
    }
    $checks = array_values(array_filter($checks ?? [], static fn(array $c): bool => isset($cfg[$c[0]]) && $c[1] !== ''));
    $path = $dir . '/ratelimit.json';
    if ($checks === [] && !is_file($path)) {
        return true;    // nothing to count, nothing to clean: do not create a file
    }
    $keep = max(array_map(static fn(array $l): int => (int) $l['window'], $cfg) ?: [3600]);
    $h = @fopen($path, 'c+');
    if ($h === false) {
        return true;
    }
    try {
        if (!flock($h, LOCK_EX)) {
            return true;
        }
        $state = json_decode((string) stream_get_contents($h), true);
        $today = ec_berlin_now()->format('Ymd');
        // New day: new random salt (old hashes would be meaningless with it).
        if (!is_array($state) || ($state['day'] ?? '') !== $today || !is_string($state['salt'] ?? null) || !is_array($state['hits'] ?? null)) {
            $state = ['day' => $today, 'salt' => bin2hex(random_bytes(16)), 'hits' => []];
        }
        $now = time();
        foreach ($state['hits'] as $k => $list) {
            $list = is_array($list) ? array_values(array_filter($list, static fn($ts) => is_int($ts) && $ts > $now - $keep)) : [];
            if ($list === []) {
                unset($state['hits'][$k]);
            } else {
                $state['hits'][$k] = $list;
            }
        }

        $allowed = true;
        $keys = [];
        foreach ($checks as [$bucket, $subject]) {
            $limit = $cfg[$bucket];
            $key = substr(hash('sha256', $state['salt'] . '|' . $bucket . '|' . $subject), 0, 32);
            $keys[] = $key;
            $recent = array_filter($state['hits'][$key] ?? [], static fn(int $ts): bool => $ts > $now - (int) $limit['window']);
            if (count($recent) >= (int) $limit['max']) {
                $allowed = false;
            }
        }
        if ($allowed && $record) {
            foreach ($keys as $key) {
                $state['hits'][$key] = array_merge($state['hits'][$key] ?? [], [$now]);
            }
        }

        rewind($h);
        ftruncate($h, 0);
        if ($state['hits'] !== []) {
            fwrite($h, json_encode($state));
            fflush($h);
        }
        return $allowed;
    } finally {
        flock($h, LOCK_UN);
        fclose($h);
    }
}
