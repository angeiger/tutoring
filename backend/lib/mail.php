<?php
/** Plain-text mail: header encoding, sending via mail(), or the dev log. */

declare(strict_types=1);

/** RFC 2047 encoded words (UTF-8, base64), split at character boundaries. Pure ASCII stays as is. */
function ec_mime_header(string $value): string
{
    if (preg_match('/^[\x20-\x7E]*$/', $value) === 1) {
        return $value;
    }
    $words = [];
    $cur = '';
    foreach (preg_split('//u', $value, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $ch) {
        if (strlen($cur) + strlen($ch) > 42) {
            $words[] = $cur;
            $cur = '';
        }
        $cur .= $ch;
    }
    if ($cur !== '') {
        $words[] = $cur;
    }
    return implode("\r\n ", array_map(static fn(string $w) => '=?UTF-8?B?' . base64_encode($w) . '?=', $words));
}

/**
 * Sends one plain-text mail, or in dev mode appends it to backend/dev-mail.log.
 *
 * $to, $replyTo and every header value must be single-line; this is enforced here as a
 * last line of defence against header injection, whatever the callers validated before.
 *
 * @param array<string,string> $extraHeaders
 */
function ec_send_mail(string $to, string $subject, string $body, ?string $replyTo = null, array $extraHeaders = []): bool
{
    $cfg = ec_config();
    $single = [$to, $subject, $replyTo ?? '', $cfg['sender'], $cfg['sender_name']];
    foreach ($extraHeaders as $k => $v) {
        $single[] = $k;
        $single[] = $v;
    }
    foreach ($single as $v) {
        if (preg_match('/[\x00-\x1F\x7F]/', $v) === 1) {
            error_log('einfachchemie: refused mail with control characters in a header value');
            return false;
        }
    }
    if (filter_var($to, FILTER_VALIDATE_EMAIL) === false || ($replyTo !== null && filter_var($replyTo, FILTER_VALIDATE_EMAIL) === false)) {
        return false;
    }

    $body = str_replace(["\r\n", "\r"], "\n", $body);

    if (ec_is_dev()) {
        $entry = '=== ' . ec_berlin_now()->format('c') . " ===\n"
            . 'To: ' . $to . "\n"
            . 'Subject: ' . $subject . "\n"
            . ($replyTo !== null ? 'Reply-To: ' . $replyTo . "\n" : '')
            . "\n" . $body . "\n\n";
        return @file_put_contents(EC_BACKEND_DIR . '/dev-mail.log', $entry, FILE_APPEND | LOCK_EX) !== false;
    }

    $headers = [
        'From: ' . $cfg['sender_name'] . ' <' . $cfg['sender'] . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: quoted-printable',
    ];
    if ($replyTo !== null) {
        $headers[] = 'Reply-To: ' . $replyTo;
    }
    foreach ($extraHeaders as $k => $v) {
        $headers[] = $k . ': ' . $v;
    }
    if (!function_exists('mail')) {
        error_log('einfachchemie: mail() is not available on this server');
        return false;
    }
    // Envelope sender fixed by us; never derived from user input.
    return @mail(
        $to,
        ec_mime_header($subject),
        quoted_printable_encode(str_replace("\n", "\r\n", $body)),
        implode("\r\n", $headers),
        '-f' . $cfg['sender']
    );
}
