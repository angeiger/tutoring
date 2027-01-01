<?php
/** Enquiry form: POST /anfrage.php */

declare(strict_types=1);

/**
 * Validates the POST data. Returns [clean values, error messages].
 *
 * @return array{0: array<string,string>, 1: list<string>}
 */
function ec_validate_enquiry(): array
{
    $cfg = ec_config();
    $errors = [];
    $v = [];

    // name (required)
    $name = ec_post('name');
    if ($name === null || !ec_is_utf8($name)) {
        $errors[] = 'Bitte gib deinen Namen an.';
        $name = '';
    } elseif (ec_has_control_chars($name)) {
        $errors[] = 'Im Namen sind keine Zeilenumbrüche oder Steuerzeichen erlaubt.';
        $name = '';
    } else {
        $name = ec_trim($name);
        if ($name === '') {
            $errors[] = 'Bitte gib deinen Namen an.';
        } elseif (ec_length($name) > $cfg['name_max_chars']) {
            $errors[] = 'Der Name ist zu lang (höchstens ' . $cfg['name_max_chars'] . ' Zeichen).';
        }
    }
    $v['name'] = $name;

    // email (required)
    $email = ec_post('email');
    if ($email === null || !ec_is_utf8($email)) {
        $errors[] = 'Bitte gib deine E-Mail-Adresse an.';
        $email = '';
    } elseif (ec_has_control_chars($email)) {
        $errors[] = 'In der E-Mail-Adresse sind keine Zeilenumbrüche oder Steuerzeichen erlaubt.';
        $email = '';
    } else {
        $email = ec_trim($email);
        if ($email === '') {
            $errors[] = 'Bitte gib deine E-Mail-Adresse an.';
        } elseif (!ec_is_plain_email($email)) {
            $errors[] = 'Die E-Mail-Adresse sieht nicht vollständig aus. Bitte prüfe sie.';
        }
    }
    $v['email'] = $email;

    // Selects: required role, optional others; only known values pass.
    $v['rolle'] = ec_choice('rolle', $cfg['roles'], true, 'Bitte wähle, wer du bist.', $errors);
    $v['interesse'] = ec_choice('interesse', $cfg['interests'], false, 'Bitte wähle eine der Möglichkeiten bei „Interesse“.', $errors);
    $v['ort'] = ec_choice('ort', $cfg['places'], false, 'Bitte wähle eine der Möglichkeiten bei „Bevorzugt“.', $errors);
    $v['gefunden'] = ec_choice('gefunden', $cfg['sources'], false, 'Bitte wähle eine der Möglichkeiten bei „Wie hast du von mir erfahren?“.', $errors);

    // plz: only relevant for house visits, ignored otherwise (the field is hidden with JavaScript).
    $v['plz'] = '';
    if ($v['ort'] === 'hausbesuch') {
        $plz = ec_post('plz');
        $plz = $plz === null ? '' : ec_trim($plz);
        if ($plz !== '' && preg_match('/^\d{5}$/', $plz) !== 1) {
            $errors[] = 'Die Postleitzahl besteht aus 5 Ziffern.';
        } else {
            $v['plz'] = $plz;
        }
    }

    // nachricht (optional): line breaks normalised before counting; browsers send CRLF.
    $msg = ec_post('nachricht');
    $v['nachricht'] = '';
    if ($msg !== null && $msg !== '') {
        if (!ec_is_utf8($msg)) {
            $errors[] = 'Die Nachricht enthält Zeichen, die nicht gelesen werden können.';
        } else {
            $msg = str_replace(["\r\n", "\r"], "\n", $msg);
            $msg = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $msg) ?? '';
            $msg = ec_trim($msg);
            if (ec_length($msg) > $cfg['message_max_chars']) {
                $errors[] = 'Die Nachricht ist zu lang (höchstens ' . $cfg['message_max_chars'] . ' Zeichen).';
            } else {
                $v['nachricht'] = $msg;
            }
        }
    }

    // src: marketing tag. A bad value must never block an enquiry, so it is just dropped.
    $src = ec_post('src');
    $src = $src === null ? '' : strtolower(trim($src));
    $v['src'] = preg_match('/^[a-z0-9-]{1,40}$/', $src) === 1 ? $src : '';

    return [$v, $errors];
}

/** Conservative address check: one address, no display name, no double quotes, no whitespace. An apostrophe is allowed in the local part (o'brien@…). */
function ec_is_plain_email(string $email): bool
{
    return strlen($email) <= 254
        && preg_match('/^[^\s<>",;()\[\]\\\\@]+@[^\s<>"\',;()\[\]\\\\@]+$/', $email) === 1
        && filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

/**
 * One select value. Empty is fine for optional fields; anything outside the whitelist is an error.
 *
 * @param array<string,string> $allowed
 * @param list<string> $errors
 */
function ec_choice(string $field, array $allowed, bool $required, string $message, array &$errors): string
{
    $raw = ec_post($field);
    if ($raw === null || $raw === '') {
        if ($raw === null && isset($_POST[$field])) {
            $errors[] = $message;      // an array or similar
        } elseif ($required) {
            $errors[] = $message;
        }
        return '';
    }
    if (!array_key_exists($raw, $allowed)) {
        $errors[] = $message;
        return '';
    }
    return $raw;
}

/** Build the plain-text mail body for an enquiry. */
function ec_enquiry_body(array $v): string
{
    $cfg = ec_config();
    $row = static fn(string $label, string $value): string => str_pad($label . ':', 13) . ($value === '' ? '–' : $value) . "\n";
    return "Neue Anfrage über einfachchemie.de\n\n"
        . $row('Name', $v['name'])
        . $row('E-Mail', $v['email'])
        . $row('Ich bin', $cfg['roles'][$v['rolle']] ?? '')
        . $row('Interesse', $cfg['interests'][$v['interesse']] ?? '')
        . $row('Bevorzugt', $cfg['places'][$v['ort']] ?? '')
        . $row('PLZ', $v['plz'])
        . $row('Gefunden', $cfg['sources'][$v['gefunden']] ?? '')
        . $row('src', $v['src'])
        . $row('Eingang', ec_format_time(ec_berlin_now()))
        . "\nNachricht:\n" . ($v['nachricht'] === '' ? '–' : $v['nachricht']) . "\n";
}

function ec_handle_enquiry(): never
{
    $cfg = ec_config();
    ec_rate_purge();

    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        ec_error_page(405, 'Diese Adresse nimmt nur Anfragen aus dem Formular entgegen.', [], '/#anfrage', 'Zum Anfrageformular', ['Allow: POST']);
    }

    // Honeypot: bots fill every field. They get the normal success page and nothing is sent.
    $trap = ec_post('website');
    if ($trap !== null && $trap !== '') {
        header('Location: /danke/', true, 303);
        exit;
    }

    [$v, $errors] = ec_validate_enquiry();
    if ($errors !== []) {
        ec_error_page(422, 'Deine Anfrage ist noch nicht vollständig:', $errors);
    }

    // Fill time: `t` = milliseconds between page load and submit, set by formular.ts.
    // Missing = JavaScript is off, which is allowed. Present but too small or not a number = too fast.
    $t = ec_post('t');
    if ($t !== null && $t !== '') {
        if (preg_match('/^\d{1,12}$/', $t) !== 1 || (int) $t < $cfg['min_fill_seconds'] * 1000) {
            ec_error_page(422, 'Das Formular wurde sehr schnell abgeschickt. Bitte warte einen Moment und sende es noch einmal.');
        }
    }

    // Counted before sending, in one locked step: parallel requests cannot all slip through.
    if (!ec_rate_limit('anfrage', true)) {
        ec_error_page(429, 'Von deinem Anschluss kamen gerade mehrere Anfragen. Bitte versuche es später noch einmal.', [], '/#anfrage', 'Zurück zum Formular', ['Retry-After: 3600']);
    }

    $interest = $cfg['interests'][$v['interesse']] ?? '';
    $subject = $interest !== '' ? 'Anfrage: ' . $interest . ' – ' . $v['name'] : 'Anfrage – ' . $v['name'];

    $sent = ec_send_mail($cfg['recipient'], $subject, ec_enquiry_body($v), $v['email']);
    if (!$sent) {
        error_log('einfachchemie: enquiry mail could not be sent');
        ec_error_page(500, 'Deine Anfrage konnte leider nicht gesendet werden. Das liegt an uns, nicht an dir.');
    }

    header('Location: /danke/', true, 303);
    exit;
}
