<?php
/**
 * Configuration for the PHP handlers (anfrage.php, widerruf.php).
 *
 * This file is public in the repository: it must never contain secrets.
 * Server-specific overrides go into backend/config.local.php (git-ignored),
 * which returns an array that is merged over the values below.
 * Secrets that the handlers generate themselves live in backend/data/ (git-ignored).
 */

declare(strict_types=1);

return [
    // Where the enquiries and withdrawals go, and which sender the server uses.
    'recipient'   => 'kontakt@einfachchemie.de',
    'sender'      => 'kontakt@einfachchemie.de',
    'sender_name' => 'Einfach Chemie',

    // null = automatic: dev mode only for localhost AND a loopback client address.
    // true/false force it. The environment variable EINFACHCHEMIE_DEV=1|0 wins over this.
    // In dev mode mails are not sent but appended to backend/dev-mail.log.
    'dev_mode' => null,

    // Enquiry form.
    'message_max_chars' => 2000,
    'name_max_chars'    => 100,
    'min_fill_seconds'  => 3,     // `t` younger than this is rejected; a missing `t` is accepted (no JavaScript)

    // Rate limit per client (hashed address, daily rotating salt): max hits per window.
    'rate' => [
        'anfrage'  => ['max' => 5,  'window' => 3600],
        'widerruf' => ['max' => 10, 'window' => 3600],
        // Confirmation mails of the withdrawal only (the withdrawal itself always reaches us):
        // per recipient address and in total. Keep every window at one hour: the clean-up
        // rule (hashes older than one hour are deleted) relies on it.
        'confirmation_recipient' => ['max' => 3,  'window' => 3600],
        'confirmation_total'     => ['max' => 30, 'window' => 3600],
    ],

    // Withdrawal: step 2 needs a token from step 1.
    'withdrawal_token_ttl'     => 3600,  // seconds a token stays valid
    'withdrawal_token_min_age' => 0,     // a legal right must not be blocked by a timer; only tokens from the future are 'early'
    'contract_max_chars'       => 200,

    // Allowed values and their labels (the labels appear in the mail).
    'roles' => [
        'oberstufe'  => 'Schüler:in Oberstufe',
        'pharmazie'  => 'Pharmazie',
        'medizin'    => 'Medizin',
        'biologie'   => 'Biologie',
        'elternteil' => 'Elternteil',
        'sonstiges'  => 'Sonstiges',
    ],
    'interests' => [
        'probestunde'  => 'Kostenlose Probestunde',
        'einzelstunde' => 'Einzelstunde',
        'wochengruppe' => 'Wochengruppe',
        'crashkurs'    => 'Klausur-Crashkurs',
        'osterkurs'    => 'Abitur-Osterkurs',
        'frage'        => 'Allgemeine Frage',
    ],
    'places' => [
        'online'     => 'online',
        'frankfurt'  => 'in Frankfurt',
        'hausbesuch' => 'Hausbesuch',
        'egal'       => 'egal',
    ],
    'sources' => [
        'fachschaft' => 'Fachschaft',
        'flyer'      => 'Flyer/Aushang',
        'instagram'  => 'Instagram',
        'freunde'    => 'Freunde/Empfehlung',
        'google'     => 'Google',
        'sonstiges'  => 'Sonstiges',
    ],
];
