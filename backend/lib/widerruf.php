<?php
/**
 * Withdrawal (Widerruf): POST /widerruf.php in two steps.
 *   schritt=1  name, vertrag, email  ->  summary page with a signed, time-limited token
 *   schritt=2  same fields + token   ->  mail to us, confirmation mail to the sender
 * A withdrawal must never get lost silently: every refusal names the e-mail address.
 */

declare(strict_types=1);

const EC_WITHDRAWAL_PAGE = '/widerruf/#widerrufen';

/**
 * @return array{0: array<string,string>, 1: list<string>}
 */
function ec_validate_withdrawal(): array
{
    $cfg = ec_config();
    $errors = [];
    $v = [];

    foreach (['name' => ['Bitte gib deinen Namen an.', $cfg['name_max_chars'], 'Der Name'],
              'vertrag' => ['Bitte nenne den Vertrag, den du widerrufst (zum Beispiel Kursname und Datum).', $cfg['contract_max_chars'], 'Die Angabe zum Vertrag']] as $field => [$missing, $max, $label]) {
        $raw = ec_post($field);
        $value = '';
        if ($raw === null || !ec_is_utf8($raw)) {
            $errors[] = $missing;
        } elseif (ec_has_control_chars($raw)) {
            $errors[] = $label . ' darf keine Zeilenumbrüche oder Steuerzeichen enthalten.';
        } else {
            $value = ec_trim($raw);
            if ($value === '') {
                $errors[] = $missing;
            } elseif (ec_length($value) > $max) {
                $errors[] = $label . ' ist zu lang (höchstens ' . $max . ' Zeichen).';
                $value = '';
            } elseif (preg_match('~://|\bwww\.|\b(?:[a-z0-9-]+\.)+[a-z]{2,}/~i', $value) === 1) {
                // The confirmation goes to the address given here; do not let it carry links.
                $errors[] = $label . ' darf keine Links enthalten.';
                $value = '';
            }
        }
        $v[$field] = $value;
    }

    $email = ec_post('email');
    $v['email'] = '';
    if ($email === null || !ec_is_utf8($email) || ec_trim($email) === '') {
        $errors[] = 'Bitte gib deine E-Mail-Adresse an, damit wir den Eingang bestätigen können.';
    } elseif (ec_has_control_chars($email)) {
        $errors[] = 'In der E-Mail-Adresse sind keine Zeilenumbrüche oder Steuerzeichen erlaubt.';
    } elseif (!ec_is_plain_email(ec_trim($email))) {
        $errors[] = 'Die E-Mail-Adresse sieht nicht vollständig aus. Bitte prüfe sie.';
    } else {
        $v['email'] = ec_trim($email);
    }

    return [$v, $errors];
}

/** HMAC over the normalised fields and the issue time. */
function ec_token_signature(int $issued, array $v, string $secret): string
{
    return hash_hmac('sha256', json_encode(['widerruf-1', $issued, $v['name'], $v['vertrag'], $v['email']], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $secret);
}

function ec_issue_token(array $v, string $secret): string
{
    $issued = time();
    return $issued . '.' . ec_token_signature($issued, $v, $secret);
}

/** @return string|null  null = valid; otherwise the reason: 'invalid', 'expired', 'early' */
function ec_check_token(string $token, array $v, string $secret): ?string
{
    if (preg_match('/^(\d{1,12})\.([0-9a-f]{64})$/', $token, $m) !== 1) {
        return 'invalid';
    }
    $issued = (int) $m[1];
    if (!hash_equals(ec_token_signature($issued, $v, $secret), $m[2])) {
        return 'invalid';
    }
    $age = time() - $issued;
    if ($age > ec_config()['withdrawal_token_ttl'] || $age < -60) {
        return 'expired';
    }
    if ($age < ec_config()['withdrawal_token_min_age']) {
        return 'early';
    }
    return null;
}

/**
 * Every refusal of a withdrawal: says clearly that nothing was sent and names the mail address.
 * $historyBack = false for step 2: the page before is a POST result that the browser cannot restore.
 */
function ec_withdrawal_error(int $status, string $intro, array $messages = [], array $headers = [], bool $historyBack = true): never
{
    ec_error_page(
        $status,
        'Dein Widerruf wurde noch nicht gesendet. ' . $intro,
        $messages,
        EC_WITHDRAWAL_PAGE,
        'Zurück zum Widerruf',
        $headers,
        'Du kannst deinen Widerruf jederzeit auch per E-Mail erklären: ',
        $historyBack
    );
}

function ec_handle_withdrawal(): never
{
    $cfg = ec_config();
    ec_rate_purge();

    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        ec_error_page(405, 'Diese Adresse nimmt nur Eingaben aus dem Widerrufsformular entgegen.', [], EC_WITHDRAWAL_PAGE, 'Zum Widerruf', ['Allow: POST'], 'Du kannst deinen Widerruf auch per E-Mail erklären: ');
    }

    $trap = ec_post('website');
    if ($trap !== null && $trap !== '') {
        ec_withdrawal_error(422, 'Unser Spamschutz hat die Eingabe abgelehnt. Wenn du kein Programm bist: Es tut uns leid, bitte sende das Formular noch einmal ab, ohne das versteckte Feld auszufüllen.');
    }

    $step = ec_post('schritt');
    if ($step !== '1' && $step !== '2') {
        ec_withdrawal_error(422, 'Die Eingabe war nicht vollständig. Bitte beginne beim Widerrufsformular.');
    }

    $back = $step === '1';

    [$v, $errors] = ec_validate_withdrawal();
    if ($errors !== []) {
        ec_withdrawal_error(422, 'Bitte korrigiere Folgendes:', $errors, [], $back);
    }

    $secret = ec_secret();
    if ($secret === null) {
        error_log('einfachchemie: no writable data directory for the withdrawal secret');
        ec_withdrawal_error(500, 'Das liegt an uns, nicht an dir: Der Server kann den Widerruf gerade nicht bearbeiten.', [], [], $back);
    }

    if ($step === '1') {
        ec_withdrawal_step_one($v, $secret);
    }
    ec_withdrawal_step_two($v, $secret);
}

function ec_withdrawal_step_one(array $v, string $secret): never
{
    // The template already carries schritt=2; these are the values the token is bound to.
    $hidden = '';
    foreach (['name' => $v['name'], 'vertrag' => $v['vertrag'], 'email' => $v['email'], 'token' => ec_issue_token($v, $secret)] as $k => $val) {
        $hidden .= '<input type="hidden" name="' . $k . '" value="' . ec_h($val) . '">';
    }
    $summary = '<dl class="zusammenfassung">'
        . '<dt>Name</dt><dd>' . ec_h($v['name']) . '</dd>'
        . '<dt>Vertrag</dt><dd>' . ec_h($v['vertrag']) . '</dd>'
        . '<dt>E-Mail für die Bestätigung</dt><dd>' . ec_h($v['email']) . '</dd>'
        . '</dl>';

    $html = ec_render_template('/widerruf/bestaetigen/index.html', ['ZUSAMMENFASSUNG' => $summary, 'FELDER' => $hidden]);
    if ($html === null) {
        // Emergency page with its own working form, so the withdrawal is still possible.
        $html = ec_emergency_page('Widerruf bestätigen',
            '<p>Bitte prüfe deine Angaben:</p>' . $summary
            . '<form method="post" action="/widerruf.php"><input type="hidden" name="schritt" value="2">' . $hidden
            . '<button type="submit">Widerruf bestätigen</button></form>');
    }
    ec_respond(200, $html);
}

function ec_withdrawal_step_two(array $v, string $secret): never
{
    $cfg = ec_config();

    $token = ec_post('token');
    $why = $token === null ? 'invalid' : ec_check_token($token, $v, $secret);
    if ($why === 'invalid') {
        ec_withdrawal_error(422, 'Die Bestätigung gehört nicht zu dieser Eingabe. Bitte beginne noch einmal beim Widerrufsformular.', [], [], false);
    }
    if ($why === 'expired') {
        ec_withdrawal_error(422, 'Die Bestätigung ist abgelaufen. Bitte fülle das Widerrufsformular noch einmal aus.', [], [], false);
    }
    if ($why === 'early') {
        ec_withdrawal_error(422, 'Die Bestätigung ist noch nicht gültig. Bitte beginne noch einmal beim Widerrufsformular.', [], [], false);
    }

    // Counted before sending, in one locked step: parallel requests cannot all slip through.
    if (!ec_rate_limit('widerruf', true)) {
        ec_withdrawal_error(429, 'Von deinem Anschluss kamen gerade mehrere Widerrufe. Bitte versuche es in einer Stunde noch einmal.', [], ['Retry-After: 3600'], false);
    }

    $when = ec_berlin_now();
    $time = ec_format_time($when);

    $toUs = "Widerruf über einfachchemie.de\n\n"
        . "Name:         {$v['name']}\n"
        . "Vertrag:      {$v['vertrag']}\n"
        . "E-Mail:       {$v['email']}\n"
        . "Eingang:      {$time}\n";
    if (!ec_send_mail($cfg['recipient'], 'Widerruf – ' . $v['name'], $toUs, $v['email'])) {
        error_log('einfachchemie: withdrawal mail could not be sent');
        ec_withdrawal_error(500, 'Das liegt an uns, nicht an dir: Der Versand hat nicht geklappt.', [], [], false);
    }

    // Fixed text; only name, contract, e-mail and time are inserted, each on its own line
    // (the confirmation must restate the declaration, § 356a Abs. 4 BGB).
    $confirmation = "Hallo {$v['name']},\n\n"
        . "dein Widerruf ist bei uns eingegangen. Diese E-Mail bestätigt den Eingang und gibt deine Erklärung wieder.\n\n"
        . "Name:      {$v['name']}\n"
        . "Vertrag:   {$v['vertrag']}\n"
        . "E-Mail:    {$v['email']}\n"
        . "Eingang:   {$time}\n\n"
        . "Du hast den Vertrag widerrufen. Wenn etwas nicht stimmt, antworte einfach auf diese E-Mail.\n\n"
        . "Einfach Chemie\n" . $cfg['recipient'] . "\n";
    // The confirmation goes to an address the sender chose, so it is capped: per recipient and in
    // total per hour. Above the cap the withdrawal still reaches us; only the confirmation is skipped.
    $confirmed = false;
    if (ec_rate_apply([['confirmation_recipient', strtolower($v['email'])], ['confirmation_total', '*']], true)) {
        $confirmed = ec_send_mail($v['email'], 'Eingangsbestätigung deines Widerrufs', $confirmation, $cfg['recipient'], ['Auto-Submitted' => 'auto-generated']);
        if (!$confirmed) {
            error_log('einfachchemie: withdrawal confirmation could not be sent');
        }
    } else {
        error_log('einfachchemie: withdrawal confirmation skipped (cap reached)');
    }

    // Nothing here may promise a confirmation mail unless it was sent.
    $lead = '<p class="vorspann">Eingegangen am <strong class="zahl">' . ec_h($time) . '</strong>.</p>';
    $note = $confirmed
        ? '<p>Die Bestätigung mit deinen Angaben schicke ich dir per E-Mail. Sie sollte gleich ankommen. Schau sonst bitte im Spam-Ordner nach oder schreib an ' . ec_mailto_link() . '.</p>'
        : '<p class="hinweis">Die Bestätigung per E-Mail konnte nicht gesendet werden. Dein Widerruf ist trotzdem bei uns angekommen. Mach am besten einen Screenshot dieser Seite.</p>';
    $html = ec_render_template('/widerruf/gesendet/index.html', ['UEBERSCHRIFT' => 'Dein Widerruf ist eingegangen', 'EINGANG' => $lead, 'HINWEIS' => $note]);
    if ($html === null) {
        $html = ec_emergency_page('Dein Widerruf ist eingegangen', $lead . $note);
    }
    ec_respond(200, $html);
}
